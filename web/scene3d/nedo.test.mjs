import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createNedoGraph, loadNedo, offsetInstances, predictNedo } from './nedo.mjs'
import { createFluid, stepFluid } from './nedo_fluid.mjs'
import { createContacts, solveContacts } from './nedo_contacts.mjs'
import { packModelTRS } from './transforms.mjs'

const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, `${x} differs from ${y}`)
const flow = n => Float32Array.from({ length: 3 * n }, (_, i) =>
  Math.cos(i * 0.57) + 0.65 * Math.sin(i * 1.217))

test('rejects missing or modified checkpoints before decoding', async () => {
  await assert.rejects(loadNedo(new ArrayBuffer(16)), /ArrayBuffer/)
  await assert.rejects(loadNedo(new ArrayBuffer(93056)), /checkpoint/)
})

test('CSR bounds, instance layout and atomic failure', () => {
  assert.throws(() => createNedoGraph(null, [0, 1], [1], [0]), /neighbor/)
  assert.throws(() => createNedoGraph(null, [0, 2, 1], [0], [0, 0]), /offsets/)
  const rows = new Float32Array(40)
  for (const i of [0, 20]) {
    packModelTRS([1, 2, 3], [0, 0.1, 0.4], [1, 1, 1], rows, i)
    rows.set([1, 0.5, 0.1, 1], i + 16)
  }
  const expected = rows.slice()
  const delta = Float32Array.of(2, 4, 6, 1, NaN, 1)
  assert.throws(() => offsetInstances(rows, delta, 0.5), /displacement/)
  assert.deepEqual(rows, expected)
  delta.fill(0, 3)
  offsetInstances(rows, delta, 0.5)
  expected.set([2, 4, 6], 12)
  assert.deepEqual(rows, expected)
})

test('periodic transport shifts a shear wave by one cell without divergence', () => {
  const s = createFluid(null, 4, 4, 1)
  const v = new Float32Array(48)
  for (let i = 0; i < 16; ++i) v.set([1, i % 4, 0], 3 * i)
  const { before, after } = stepFluid(s, v, 1, 8)
  assert.equal(before + after, 0)
  for (let i = 0; i < 16; ++i) near(v[3 * i + 1], (i + 3) % 4)
  assert.throws(() => stepFluid(s, v, -1, 1))
  assert.throws(() => stepFluid(s, v.subarray(3), 0, 1))
  assert.throws(() => createFluid(null, 1, 4, 0))
})

test('3D pressure removes a pure gradient and leaves uniform flow unchanged', () => {
  const s = createFluid(null, 4, 4, 4)
  const v = new Float32Array(192)
  for (let i = 0; i < 64; ++i) v.set([2, 3, 1 + (-1) ** Math.floor(i / 16)], i * 3)
  const r = stepFluid(s, v, 0, 1)
  near(r.after, 0)
  for (let i = 0; i < 64; ++i) assert.deepEqual([...v.slice(3 * i, 3 * i + 3)], [2, 3, 1])
  const before = v.slice()
  stepFluid(s, v, 0.75, 2)
  assert.deepEqual(v, before)
})

test('off-center contact conserves linear momentum and generates angular velocity', () => {
  const row = [0, 1, 0, 1, 0, 1, 0, 0, -1, 0, 0]
  const s = createContacts(null, [1, 1, 1, 1], row)
  const v = Float32Array.of(0, 1, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0)
  const result = solveContacts(s, v, 1)
  near(result.residual, 0)
  near(v[1] + v[7], 0)
  near(v[1], 0.5)
  near(v[5], -0.5)
  near(v[11], -0.5)
  v[1] = -1
  const separating = v.slice()
  solveContacts(s, v, 1)
  assert.deepEqual(v, separating)
  assert.throws(() => createContacts(null, [0, 0, 0, 0], row))
  assert.throws(() => createContacts(null, [1, 1], row))
  assert.throws(() => solveContacts(s, v, 0))
})

// Exercise the residual path in CI even without a model. With zero
// logits the sigmoid gate leaves exactly -gradient/4 on free nodes.
test('residual head respects pins, copied topology and isolated nodes', () => {
  const h = 8
  function zero(input, output) {
    return {
      w: new Float32Array(input*h), b: new Float32Array(h),
      out: new Float32Array(output*h), bias: new Float32Array(output)
    }
  }
  const model = {
    width: h, limit: 2, encoder: zero(31, h), layers: [zero(3*h, h)],
    direction: zero(h, 5), scale: zero(h, 1)
  }
  const pins = [0, 1, 0]
  const s = createNedoGraph(model, [0,1,2,2], [1,0], pins)
  pins.fill(1)
  const dx = predictNedo(s, Float32Array.of(4,-4,8, 4,-4,8, 8,8,4))
  assert.deepEqual([...dx], [-1,1,-2, 0,0,0, -2,-2,-1])
  assert.throws(() => predictNedo(s, dx), /separate/)
})

const modelDir = process.env.NEDO_MODEL_DIR
for (const width of [32, 96]) {
  test(`Eos v4 Q8 width ${width} graph, pressure refinement and contacts`, { skip: !modelDir }, async () => {
    const file = join(modelDir, `eos-nedo-v4-${width}-q8.mll`)
    const model = await loadNedo(Uint8Array.from(readFileSync(file)).buffer)
    assert.equal(model.width, width)
    const pins = [1,0,0,0,0,0,0,0,0,0,1]
    const graph = createNedoGraph(model, [0,1,3,5,7,9,11,13,15,17,19,20],
      [1,0,2,1,3,2,4,3,5,4,6,5,7,6,8,7,9,8,10,9], pins)
    const g = Float32Array.from({length:33}, (_,i) => i < 3 || i >= 30 ? 0 : Math.sin(i * 0.78) * 0.1)
    const dx = predictNedo(graph, g)
    const reference = width === 32 ? [0.06283276, -0.03455775, -0.0913259] : [0.014991, -0.00233753, -0.13417467]
    reference.forEach((x, j) => near(dx[15+j], x))
    for (const j of [0,1,2,30,31,32]) assert.equal(dx[j], 0)
    assert.throws(() => predictNedo(graph, g.fill(NaN)), /gradient/)
    assert.ok(predictNedo(graph, g.fill(0)).every(x => x === 0))

    for (const [w,h,d,b] of [[8,8,1,1], [4,4,4,1], [8,8,8,2]]) {
      const v = flow(w*h*d)
      const base = stepFluid(createFluid(null, w,h,d), v.slice(), 0.1, 8)
      const r = stepFluid(createFluid(model, w,h,d,b), v, 0.1, 8)
      assert.ok(r.after < base.after && r.learnedReduction > 0)
    }
    assert.throws(() => createFluid(model, 8, 8, 1, 3))
    for (const count of [2, 3]) {
      const rows = [], masses = [0, 0], v = new Float32Array(6 * (count + 1))
      for (let i = 0; i < count; ++i) {
        rows.push(i, i+1, 0,1,0, 0.1,0,0, -0.1,0,0)
        masses.push(1,1)
        v[6 * (i+1) + 1] = -1
      }
      const reference = v.slice()
      solveContacts(createContacts(null, masses, rows), reference, 2)
      const s = createContacts(model, masses, rows)
      const r = solveContacts(s, v, 2)
      assert.equal(r.learned, count === 2)
      if (!r.learned) assert.deepEqual(v, reference)
      assert.ok(r.residual <= r.baseline && s.impulse.every(x => x >= 0))
      const energy = a => a.reduce((sum,x) => sum + x*x, 0)
      assert.ok(energy(v) <= energy(reference) + 1e-6)
      assert.ok(v.slice(0,6).every(x => x === 0))
    }
  })
}
