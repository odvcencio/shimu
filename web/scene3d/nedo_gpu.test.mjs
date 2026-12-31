import { createNedoGraph, loadNedo, predictNedo } from './nedo.mjs'
import { createNedoGPU, bindNedoGPU, encodeNedo, destroyNedoGPU } from './nedo_gpu.mjs'
import {
  createFluidGPU, encodeFluidGPU, createContactPairsGPU,
  encodeContactPairsGPU, destroySolverGPU
} from './nedo_solvers_gpu.mjs'

function check(ok, message) {
  if (!ok) throw new Error(message)
}

async function read(device, output, encode) {
  const staging = device.createBuffer({
    size: output.size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST
  })
  try {
    const encoder = device.createCommandEncoder()
    const pass = encoder.beginComputePass()
    encode(pass)
    pass.end()
    encoder.copyBufferToBuffer(output, 0, staging, 0, output.size)
    device.queue.submit([encoder.finish()])
    await staging.mapAsync(GPUMapMode.READ)
    const result = new Float32Array(staging.getMappedRange()).slice()
    check(result.every(Number.isFinite), 'nonfinite GPU result')
    return result
  } finally {
    staging.destroy()
  }
}

// Call from a WebGPU page with either supported ArrayBuffer.
export async function checkNedoGPU(device, bytes) {
  const model = await loadNedo(bytes)
  device.pushErrorScope('validation')
  const host = createNedoGPU(device, model)
  let error = 0
  try {
    for (const n of [11, 64, 137]) {
      const pins = new Uint8Array(n), rows = [0], edges = []
      pins[0] = pins[n - 1] = 1
      for (let i = 0; i < n; ++i) {
        if (i > 0 && i !== 5) edges.push(i - 1)
        if (i < n - 1 && i !== 5) edges.push(i + 1)
        rows.push(edges.length)
      }
      const graph = createNedoGraph(model, rows, edges, pins)
      const s = bindNedoGPU(host, graph)
      try {
        for (const amp of [0.1, 0, 1]) {
          const g = Float32Array.from({length: 3*n}, (_, i) => amp * Math.sin(0.78*i))
          const reference = predictNedo(graph, g)
          device.queue.writeBuffer(s.gradient, 0, g)
          const got = await read(device, s.step, pass => encodeNedo(s, pass))
          for (let j = 0; j < got.length; j++) {
            if (pins[Math.floor(j/3)] || !amp) check(got[j] === 0, 'pin or zero input moved')
            error = Math.max(error, Math.abs(got[j] - reference[j]))
          }
        }
        check(error < 0.00015, 'GPU graph diverged from CPU')
      } finally {
        destroyNedoGPU(s)
      }
    }

    // A periodic shear travels one cell under unit X velocity.
    // Test both ping-pong parities.
    let jacobi
    for (const mode of ['none', 'coarse', 'nedo']) {
      const s = createFluidGPU(device, mode === 'nedo' ? host : null, 8, 1, mode)
      try {
        const v = new Float32Array(512 * 4)
        for (let i = 0; i < 512; i++) v.set([1, i%8, 0], 4*i)
        device.queue.writeBuffer(s.velocity, 0, v)
        for (const iterations of [3, 4]) {
          const out = await read(device, s.flow, pass => encodeFluidGPU(s, pass, iterations))
          for (let i = 0; i < 512; i++) {
            check(out[4*i] === 1 && out[4*i+1] === (i+7)%8, 'transport mismatch')
          }
        }

        // Use a divergent field to exercise the correction and line search.
        // Compare with the same four uncorrected pressure sweeps.
        for (let i = 0; i < 512; ++i) {
          v.set([Math.sin(i*0.77), Math.cos(i*0.08), 0], 4*i)
        }
        device.queue.writeBuffer(s.velocity, 0, v)
        const u = await read(device, s.flow, pass => encodeFluidGPU(s, pass, 4))
        let sum = 0
        for (let i = 0; i < 512; ++i) {
          let div = 0
          for (let j = 0, stride = 1; j < 3; j++, stride *= 8) {
            const prev = i + (Math.floor(i/stride)%8 ? -1 : 7) * stride
            div += u[4*i+j] - u[4*prev+j]
          }
          sum += div*div
        }
        if (mode === 'none') jacobi = sum
        check(sum > 0 && sum <= jacobi * 1.00001, 'pressure correction regressed')
      } finally {
        destroySolverGPU(s)
      }
    }

    const rows = new Float32Array(16 * 4)
    for (let i = 0; i < 4; ++i) {
      rows.set([1.01, 2.02, -0.99, 0, i&1 ? -1 : 2, i&2 ? -1 : 2, 0, 0,
        0, 1, 0, 0, 0, 1, 0, 0], 16*i)
    }
    let baseline
    for (const [net, count] of [[null, 0], [null, 2], [host, 2]]) {
      const s = createContactPairsGPU(device, net, 4, count)
      try {
        device.queue.writeBuffer(s.pairs, 0, rows)
        const x = await read(device, s.solution, pass => encodeContactPairsGPU(s, pass))
        for (let i = 0; i < 4; ++i) {
          const p = x[4*i], q = x[4*i+1]
          const r = Math.min(p, (rows[16*i+4]+1.01*p-0.99*q)/1.01)
          const t = Math.min(q, (rows[16*i+5]+2.02*q-0.99*p)/2.02)
          check(p >= 0 && q >= 0 && Math.abs(x[4*i+2] - r*r-t*t) < 1e-5, 'impulse mismatch')
          if (!count) check(r*r+t*t < 1e-10, 'incorrect active set')
          if (net) check(x[4*i+2] <= baseline[4*i+2], 'contact refinement regressed')
        }
        baseline = x
      } finally {
        destroySolverGPU(s)
      }
    }
  } finally {
    destroyNedoGPU(host)
    const validation = await device.popErrorScope()
    check(!validation, validation?.message)
  }
  return { width: model.width, maxError: error }
}

if (typeof process !== 'undefined' && process.versions?.node) {
  const { default: test } = await import('node:test')
  const { default: assert } = await import('node:assert/strict')
  const { spawnSync } = await import('node:child_process')
  const { fileURLToPath } = await import('node:url')
  test('solver dimensions and inference modes fail before allocating', () => {
    assert.throws(() => createFluidGPU(null, null, 12, 0, 'none'), /power of two/)
    assert.throws(() => createFluidGPU(null, null, 8, 0, 'nedo'), /network/)
    assert.throws(() => createFluidGPU(null, null, 8, NaN, 'none'), /time step/)
    assert.throws(() => createContactPairsGPU(null, {}, 1, 0), /direct solve/)
    assert.throws(() => createContactPairsGPU(null, null, 0, 1), /pair count/)
  })
  for (const module of ['nedo', 'nedo_pairs', 'nedo_fluid']) {
    test('validate ' + module + ' WGSL', t => {
      const path = fileURLToPath(new URL('./shaders/' + module + '.wgsl', import.meta.url))
      const r = spawnSync('naga', [path], {encoding: 'utf8'})
      if (r.error?.code === 'ENOENT') return t.skip('naga unavailable')
      assert.equal(r.status, 0, r.stderr)
    })
  }
}
