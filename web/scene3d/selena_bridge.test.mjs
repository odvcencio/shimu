import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  BVH_NODE_FLOATS,
  BVH_TRI_FLOATS,
  createSelenaBVHBuffers,
  createSelenaPassPipeline,
  packSelenaFiberUniforms,
  packSelenaVolumeUniforms,
} from './selena_bridge.mjs';

const SAMPLE_COMPUTE_WGSL = `
@group(0) @binding(0) var<storage, read> nodes: array<vec4<f32>>;
@group(0) @binding(1) var<storage, read> tris: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read_write> outHits: array<vec4<f32>>;

@compute @workgroup_size(64)
fn cs_main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= arrayLength(&outHits)) { return; }
  let n0 = nodes[0];
  let t0 = tris[0];
  outHits[idx] = n0 + t0;
}
`;

function makeMockDevice() {
  const buffers = [];
  const writes = [];
  const bgls = [];
  const layouts = [];
  const pipelines = [];
  const device = {
    queue: {
      writeBuffer(buf, offset, data) {
        writes.push({ buf, offset, byteLength: data.byteLength });
      },
    },
    createBuffer(desc) {
      const b = { ...desc, destroyed: false, destroy() { this.destroyed = true; } };
      buffers.push(b);
      return b;
    },
    createBindGroupLayout(desc) {
      bgls.push(desc);
      return { __bgl: bgls.length - 1, desc };
    },
    createPipelineLayout(desc) {
      layouts.push(desc);
      return { __layout: layouts.length - 1, desc };
    },
    createShaderModule(desc) {
      return { __module: true, desc };
    },
    createComputePipeline(desc) {
      pipelines.push({ kind: 'compute', desc });
      return { __pipe: 'compute', desc };
    },
    createRenderPipeline(desc) {
      pipelines.push({ kind: 'render', desc });
      return { __pipe: 'render', desc };
    },
    createBindGroup(desc) {
      return { __bg: true, desc };
    },
  };
  return { device, buffers, writes, bgls, layouts, pipelines };
}

test('createSelenaBVHBuffers validates strides, finite values, refits, and destroys', () => {
  const mock = makeMockDevice();
  const nodes = new Float32Array(BVH_NODE_FLOATS * 2);
  nodes[0] = -1; nodes[1] = -1; nodes[2] = -1; nodes[3] = 0;
  nodes[4] = 1; nodes[5] = 1; nodes[6] = 1; nodes[7] = 1;
  const tris = new Float32Array(BVH_TRI_FLOATS);
  tris[3] = 7; // face ID in .w

  const bvh = createSelenaBVHBuffers(mock.device, nodes, tris);
  assert.equal(bvh.nodeCount, 2);
  assert.equal(bvh.triangleCount, 1);
  assert.equal(mock.buffers[0].size, 64);
  assert.equal(mock.buffers[1].size, 48);

  // Refit with same capacity reuses buffers; larger capacity reallocates cleanly.
  bvh.refit(nodes, tris);
  assert.equal(mock.buffers.length, 2);
  const bigger = new Float32Array(BVH_NODE_FLOATS * 4);
  bvh.refit(bigger, tris);
  assert.equal(bvh.nodeCount, 4);
  assert.equal(mock.buffers[0].destroyed, true);

  bvh.destroy();
  assert.equal(bvh.nodeBuffer.destroyed, true);
  assert.equal(bvh.triangleBuffer.destroyed, true);

  assert.throws(() => createSelenaBVHBuffers(mock.device, new Float32Array(7), tris), RangeError);
  const bad = new Float32Array(BVH_NODE_FLOATS);
  bad[0] = NaN;
  assert.throws(() => createSelenaBVHBuffers(mock.device, bad, tris), RangeError);
});

test('packSelenaFiberUniforms and packSelenaVolumeUniforms clamp and reject NaN/Inf', () => {
  const fib = packSelenaFiberUniforms({
    sigmaA: [-0.2, 0.64, 1.3],
    optics: [1.55, 0.001, 2.0, 0.035],
    h: 1.5,
  });
  assert.equal(fib[0], 0);
  assert.equal(fib[3], 1);
  assert.ok(Math.abs(fib[4] - 1.55) < 1e-6);
  assert.ok(Math.abs(fib[5] - 0.02) < 1e-6);
  assert.equal(fib[6], 1);
  assert.throws(() => packSelenaFiberUniforms({ sigmaA: [NaN, 0.5, 0.5] }), RangeError);

  const vol = packSelenaVolumeUniforms({
    absorption: [0.03, -1, 0.05],
    scattering: [0.25, 0.35, 0.47],
    emission: [0.1, 0.2, 0.3],
    density: 2.0,
    g: 1.5,
    mediumDepth: 6.0,
  });
  assert.equal(vol[1], 0);
  assert.ok(Math.abs(vol[7] - 0.999) < 1e-6);
  assert.equal(vol[11], 6.0);
  assert.throws(() => packSelenaVolumeUniforms({ density: Infinity }), RangeError);
});

test('createSelenaPassPipeline builds explicit layouts (zero layout:auto) and sample WGSL passes naga', () => {
  const mock = makeMockDevice();
  const defaults = new Float32Array([1, 2, 3, 4]);
  const res = createSelenaPassPipeline(mock.device, {
    plan: {
      name: 'arena-rays',
      kind: 'compute',
      entryPoint: 'cs_main',
      groups: [{
        group: 0,
        entries: [
          { binding: 0, type: 'read-only-storage' },
          { binding: 1, type: 'read-only-storage' },
          { binding: 2, type: 'storage' },
        ],
      }],
    },
    wgsl: SAMPLE_COMPUTE_WGSL,
    defaults,
  });
  assert.equal(res.kind, 'compute');
  assert.notEqual(mock.pipelines[0].desc.layout, 'auto');
  assert.equal(mock.bgls[0].entries.length, 3);
  assert.equal(res.uniformBuffer.size, 16);
  res.destroy();
  assert.equal(mock.buffers[0].destroyed, true);

  // Validate sample WGSL with real naga when available.
  const dir = mkdtempSync(join(tmpdir(), 'selena-bridge-'));
  try {
    const file = join(dir, 'sample.wgsl');
    writeFileSync(file, SAMPLE_COMPUTE_WGSL);
    execFileSync('naga', [file], { stdio: 'pipe' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Selena v1 plans supply stage sources, nested groups, entries and vertex attributes', () => {
  const mock = makeMockDevice();
  const compute = {
    source: SAMPLE_COMPUTE_WGSL.replace('cs_main', 'traceArena'),
    kernels: [{ name: 'traceArena', workgroupSize: [64, 1, 1] }],
    groups: [[{ binding: 0, kind: 'read-only-storage' }, { binding: 1, kind: 'read-only-storage' }, { binding: 2, kind: 'storage' }]],
  };
  const plan = { schema: 'selena.kuda.v1', layout: { kind: 'compute' }, compute };
  const result = createSelenaPassPipeline(mock.device, { plan });
  assert.equal(result.kind, 'compute');
  assert.equal(mock.pipelines[0].desc.compute.entryPoint, 'traceArena');
  assert.deepEqual(mock.bgls[0].entries.map(e => e.buffer.type), ['read-only-storage', 'read-only-storage', 'storage']);
  const render = {
    source: '@vertex fn vertexMain() {} @fragment fn fragmentMain() {}',
    vertex: 'vertexMain', fragment: 'fragmentMain',
    buffers: [{ arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }],
    groups: [[{ binding: 0, kind: 'uniform' }, { binding: 1, kind: 'texture-cube' }]],
  };
  createSelenaPassPipeline(mock.device, { plan: { schema: 'selena.kuda.v1', layout: { kind: 'surface' }, render } });
  assert.equal(mock.pipelines[1].desc.vertex.entryPoint, 'vertexMain');
  assert.equal(mock.pipelines[1].desc.fragment.entryPoint, 'fragmentMain');
  assert.equal(mock.pipelines[1].desc.vertex.buffers, render.buffers);
  assert.equal(mock.bgls[1].entries[1].texture.viewDimension, 'cube');
});

test('BVH inputs need whole floats and shrinking must remove obsolete shader-visible nodes', () => {
  const { device } = makeMockDevice();
  const tris = new Float32Array(12);
  assert.throws(() => createSelenaBVHBuffers(device, new Uint8Array(33), tris), RangeError);
  const bvh = createSelenaBVHBuffers(device, new Float32Array(24), tris);
  bvh.refit(new Float32Array(8), tris);
  assert.equal(bvh.nodeBuffer.size, 32);
  assert.throws(() => packSelenaVolumeUniforms({ density: 1e100 }), RangeError);
});
