import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  validateSelenaGraphPlan,
  computeGraphDispatch,
  createSelenaGraphExecutor,
} from './selena_graph.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');

function hasTool(name) {
  const args = name === 'kuda' ? ['version'] : ['--version'];
  const r = spawnSync(name, args, { stdio: 'ignore' });
  if (r.status === 0) return name;
  if (name === 'naga') {
    const p = path.join(os.homedir(), '.cargo', 'bin', 'naga');
    return fs.existsSync(p) ? p : null;
  }
  return null;
}

const KUDA_BIN = hasTool('kuda');
const NAGA_BIN = hasTool('naga');

function createMockDevice() {
  const log = {
    buffers: [],
    textures: [],
    bgls: [],
    pls: [],
    pipelines: [],
    bindGroups: [],
    computePasses: [],
    renderPasses: [],
  };
  const device = {
    createBuffer: (desc) => {
      const b = { ...desc, destroyed: false, destroy() { this.destroyed = true; } };
      log.buffers.push(b);
      return b;
    },
    createTexture: (desc) => {
      const t = {
        ...desc,
        destroyed: false,
        createView: () => ({ label: `${desc.label}-view` }),
        destroy() { this.destroyed = true; },
      };
      log.textures.push(t);
      return t;
    },
    createSampler: (desc) => ({ ...desc }),
    createShaderModule: (desc) => ({ ...desc }),
    createBindGroupLayout: (desc) => {
      const l = { ...desc, __kind: 'bgl' };
      log.bgls.push(l);
      return l;
    },
    createPipelineLayout: (desc) => {
      const pl = { ...desc, __kind: 'pl' };
      log.pls.push(pl);
      return pl;
    },
    createComputePipeline: (desc) => {
      const p = { ...desc, kind: 'compute', getBindGroupLayout: (i) => desc.layout.bindGroupLayouts[i] };
      log.pipelines.push(p);
      return p;
    },
    createRenderPipeline: (desc) => {
      const p = { ...desc, kind: 'render', getBindGroupLayout: (i) => desc.layout.bindGroupLayouts[i] };
      log.pipelines.push(p);
      return p;
    },
    createBindGroup: (desc) => {
      log.bindGroups.push(desc);
      return desc;
    },
    createCommandEncoder: () => ({
      beginComputePass: (desc) => {
        const rec = { label: desc.label, dispatches: [], bindGroups: [] };
        let active = null;
        log.computePasses.push(rec);
        return {
          setPipeline: (p) => { active = p; },
          setBindGroup: (slot, bg) => {
            assert.equal(bg.layout, active.getBindGroupLayout(slot), `compute layout mismatch in ${desc.label}`);
            rec.bindGroups.push(bg);
          },
          dispatchWorkgroups: (x, y, z) => rec.dispatches.push([x, y, z]),
          end: () => {},
        };
      },
      beginRenderPass: (desc) => {
        const rec = {
          label: desc.label,
          loadOps: desc.colorAttachments.map((a) => a.loadOp),
          depthLoadOp: desc.depthStencilAttachment?.depthLoadOp ?? null,
          bindGroups: [],
          vertexBuffers: [],
          draws: [],
          indirectDraws: [],
        };
        let active = null;
        log.renderPasses.push(rec);
        return {
          setPipeline: (p) => { active = p; },
          setBindGroup: (slot, bg) => {
            assert.equal(bg.layout, active.getBindGroupLayout(slot), `render layout mismatch in ${desc.label}`);
            rec.bindGroups.push(bg);
          },
          setVertexBuffer: (slot, buf) => {
            rec.vertexBuffers.push({ slot, buf: buf?.label ?? buf });
          },
          setIndexBuffer: () => {},
          draw: (v, i = 1) => rec.draws.push({ type: 'draw', v, i }),
          drawIndexed: (idx, i = 1) => rec.draws.push({ type: 'drawIndexed', idx, i }),
          drawIndexedIndirect: (buf, off) => rec.indirectDraws.push({ buf: buf.label, off }),
          drawIndirect: (buf, off) => rec.indirectDraws.push({ buf: buf.label, off }),
          end: () => {},
        };
      },
    }),
  };
  return { device, log };
}

test('validateSelenaGraphPlan validates v1 schema and rejects invalid plans', () => {
  const valid = {
    kind: 'graph', version: 1, name: 'Test', maxSide: 1024, budgetBytes: 1024 * 1024,
    shaders: [{ alias: 's', plan: 's/plan.json', compute: true, target: 'surface' }],
    uniforms: [{ name: 'u', shader: 's' }],
    textures: [{ name: 'swapchain', format: 'surface', external: false, sampled: false, repeat: false }],
    buffers: [{ name: 'b', type: 'u32', mode: 'upload', count: 4, bytes: 16, instance: false, indirect: false }],
    passes: [{
      name: 'p', index: 0, kind: 'compute', shader: 's', pipeline: 0,
      once: false, conditional: false, alternate: false, needs: [], materials: ['u'],
      inputs: [{ field: 'b', binding: 1, writable: false, buffer: 'b' }],
      dispatch: [1, 1, 1], tiled: [false, false, false],
    }],
  };
  assert.equal(validateSelenaGraphPlan(valid), valid);
  assert.throws(() => validateSelenaGraphPlan({ ...valid, kind: 'shader' }));
  assert.throws(() => validateSelenaGraphPlan({ ...valid, version: 2 }));
  assert.throws(() => validateSelenaGraphPlan({ ...valid, maxSide: 0 }));
  assert.throws(() => validateSelenaGraphPlan({ ...valid, budgetBytes: -1 }));
  assert.throws(() => validateSelenaGraphPlan({ ...valid, passes: [{ ...valid.passes[0], shader: 'missing' }] }));
  assert.throws(() => validateSelenaGraphPlan({ ...valid, buffers: [{ ...valid.buffers[0], bytes: 17 * 1024 * 1024 }] }));
  // Indirect draw sizes depend on indexing and honor the exact byte limit.
  const indexed = { ...valid.passes[0], kind: 'render', indexed: true, arguments: 'b', indirectCount: 2 };
  const sized = { ...valid, passes: [indexed], buffers: [{ ...valid.buffers[0], bytes: 40 }] };
  assert.equal(validateSelenaGraphPlan(sized), sized);
  assert.throws(() => validateSelenaGraphPlan({ ...sized, buffers: [{ ...sized.buffers[0], bytes: 39 }] }),
    /smaller than 2 \* 20 B/);
  assert.throws(() => validateSelenaGraphPlan({ ...valid, passes: [{ ...indexed, inputs: [{ alternate: 'missing' }] }] }),
    /alternate buffer 'missing' not declared/);
  // Aggregate buffer bytes and targetBytes + bufferBytes checked against budgetBytes.
  assert.throws(() => validateSelenaGraphPlan({ ...valid, budgetBytes: 8 }));
  assert.throws(() => validateSelenaGraphPlan({ ...valid, budgetBytes: 100, targetBytes: 90 }));
  // Indirect buffer size and count validated.
  assert.throws(() => validateSelenaGraphPlan({
    ...valid,
    buffers: [{ name: 'args', type: 'u32', mode: 'storage', count: 4, bytes: 16, instance: false, indirect: true }],
    passes: [{ ...valid.passes[0], kind: 'render', indexed: false, arguments: 'args', indirectCount: 2, inputs: [] }],
  }));
});

test('Physical texture slot aliasing, once caching, conditional gating + alternate buffer, tiles(n), indirect, load/clear, resize & destroy', () => {
  const { device, log } = createMockDevice();
  const plan = {
    kind: 'graph', version: 1, name: 'AliasTest', maxSide: 1024, budgetBytes: 16 * 1024 * 1024,
    shaders: [
      { alias: 'comp', plan: 'comp/plan.json', compute: true, target: 'rgba16float' },
      { alias: 'rend', plan: 'rend/plan.json', compute: false, target: 'rgba16float' },
      { alias: 'post', plan: 'post/plan.json', compute: false, target: 'surface' },
    ],
    uniforms: [{ name: 'view', shader: 'rend' }],
    textures: [
      { name: 'swapchain', format: 'surface', external: false, sampled: false, repeat: false },
      { name: 'tmpA', format: 'rgba16float', external: false, sampled: true, repeat: false, physical: 0 },
      { name: 'tmpB', format: 'rgba16float', external: false, sampled: true, repeat: false, physical: 0 },
      { name: 'depth', format: 'depth32float', external: false, sampled: false, repeat: false, physical: 1 },
      { name: 'fixedLut', format: 'rgba16float', external: false, sampled: true, repeat: false, physical: 2, width: 64, height: 64 },
    ],
    buffers: [
      { name: 'fallback', type: 'u32', mode: 'upload', count: 4, bytes: 16, instance: false, indirect: false },
      { name: 'condBuf', type: 'u32', mode: 'storage', count: 4, bytes: 16, instance: false, indirect: false },
      { name: 'poses', type: 'vec4', mode: 'storage', count: 8, bytes: 128, instance: true, indirect: false },
      { name: 'draws', type: 'u32', mode: 'storage', count: 5, bytes: 20, instance: false, indirect: true },
    ],
    passes: [
      {
        name: 'initOnce', index: 0, kind: 'compute', shader: 'comp', pipeline: 0,
        once: true, conditional: false, alternate: false, needs: [], materials: ['view'],
        inputs: [], dispatch: [2, 1, 1], tiled: [false, false, false],
      },
      {
        name: 'optionalGen', index: 1, kind: 'compute', shader: 'comp', pipeline: 0,
        once: false, conditional: true, alternate: false, needs: [], materials: ['view'],
        inputs: [{ field: 'out', binding: 1, writable: true, buffer: 'condBuf' }],
        dispatch: [16, 16, 1], tiled: [true, true, false],
      },
      {
        name: 'consumeCond', index: 2, kind: 'compute', shader: 'comp', pipeline: 0,
        once: false, conditional: false, alternate: true, needs: [1], materials: ['view'],
        inputs: [{ field: 'data', binding: 1, writable: false, buffer: 'condBuf', alternate: 'fallback' }],
        dispatch: [1, 1, 1], tiled: [false, false, false],
      },
      {
        name: 'shade', index: 3, kind: 'render', shader: 'rend', pipeline: 3,
        once: false, conditional: false, alternate: false, needs: [2], materials: ['view'],
        inputs: [], colors: ['tmpA'], depth: 'depth', load: false, clear: [0, 0, 0, 1],
        indexed: true, instances: 'poses', arguments: 'draws', indirectCount: 1,
      },
      {
        name: 'overlay', index: 4, kind: 'render', shader: 'rend', pipeline: 3,
        once: false, conditional: false, alternate: false, needs: [3], materials: ['view'],
        inputs: [], colors: ['tmpB'], depth: 'depth', load: true, clear: [0, 0, 0, 1],
        indexed: false,
      },
      {
        name: 'finish', index: 5, kind: 'post', shader: 'post', pipeline: 5,
        once: false, conditional: false, alternate: false, needs: [4], materials: ['view'],
        inputs: [{ field: 'selScene', binding: 1, writable: false, texture: 'tmpB', samplerBinding: 2 }],
        colors: ['swapchain'], load: false, indexed: false,
      },
    ],
  };

  const bundles = {
    comp: { wgsl: '@compute @workgroup_size(1) fn main() {}' },
    rend: { wgsl: 'fn vertexMain() {} fn fragmentMain() {}' },
    post: { wgsl: 'fn vertexMain() {} fn fragmentMain() {}' },
  };
  const exec = createSelenaGraphExecutor(device, plan, bundles, { width: 500, height: 300 });
  const stats = exec.getStats();
  // 4 logical non-swapchain targets share 3 physical slots (tmpA & tmpB alias slot 0!)
  assert.equal(stats.logicalTextureCount, 4);
  assert.equal(stats.physicalTextureCount, 3);
  assert.equal(log.textures.length, 3);
  // Shared pipeline owners: 0 (initOnce+optionalGen+consumeCond), 3 (shade+overlay), 5 (finish)
  assert.equal(stats.pipelineCount, 3);
  assert.equal(log.pipelines.some((p) => p.layout === 'auto'), false);

  // Check tiles(16) on 500x300 -> ceil(500/16)=32, ceil(300/16)=19
  assert.deepEqual(computeGraphDispatch(plan.passes[1], 500, 300), [32, 19, 1]);

  // Frame 1 (gate enabled): runs all 6 passes including initOnce & optionalGen
  const enc1 = device.createCommandEncoder();
  const r1 = exec.execute(enc1, {
    swapchainView: { label: 'swap' },
    gates: { optionalGen: true },
    mesh: { indexBuffer: { label: 'idx' }, indexFormat: 'uint16', indexCount: 12 },
  });
  assert.equal(r1.executedPasses, 6);
  assert.equal(r1.skippedOnce, 0);
  assert.equal(r1.skippedGated, 0);
  assert.deepEqual(log.computePasses[1].dispatches[0], [32, 19, 1]);
  assert.deepEqual(log.renderPasses[0].loadOps, ['clear']);
  assert.deepEqual(log.renderPasses[1].loadOps, ['load']);
  assert.equal(log.renderPasses[0].indirectDraws.length, 1);
  assert.equal(log.renderPasses[0].indirectDraws[0].buf, 'selena-buf-draws');

  // Frame 2 (gate disabled): skips initOnce (once) & optionalGen (gated), binds fallback buffer in consumeCond!
  log.computePasses.length = 0;
  log.renderPasses.length = 0;
  const enc2 = device.createCommandEncoder();
  const r2 = exec.execute(enc2, { swapchainView: { label: 'swap' }, gates: { optionalGen: false } });
  assert.equal(r2.executedPasses, 4);
  assert.equal(r2.skippedOnce, 1);
  assert.equal(r2.skippedGated, 1);
  const consumeBG = log.computePasses[0].bindGroups[0];
  assert.equal(consumeBG.entries.find((e) => e.binding === 1).resource.buffer.label, 'selena-buf-fallback');

  // resetOnce() re-enables initOnce on Frame 3
  exec.resetOnce();
  const r3 = exec.execute(device.createCommandEncoder(), { swapchainView: { label: 'swap' }, gates: { optionalGen: true } });
  assert.equal(r3.skippedOnce, 0);

  // resize() preserves fixedLut (64x64) and replaces resizable slots
  const fixedTex = log.textures.find((t) => t.label === 'selena-phys-2');
  const sharedTex = log.textures.find((t) => t.label === 'selena-phys-0');
  exec.resize(2048, 1200); // clamped to maxSide=1024
  assert.equal(exec.getStats().width, 1024);
  assert.equal(exec.getStats().height, 1024);
  assert.equal(fixedTex.destroyed, false);
  assert.equal(sharedTex.destroyed, true);

  // destroy() destroys every allocated texture & buffer
  exec.destroy();
  assert.ok(log.textures.every((t) => t.destroyed));
  assert.ok(log.buffers.every((b) => b.destroyed));
});

test('Non-indexed indirect stride=16, per-batch materials, direct VB bind, reflected uniform size, resize once-invalidation, and failed encode safety', () => {
  const { device, log } = createMockDevice();
  const plan = {
    kind: 'graph', version: 1, name: 'Hardening', maxSide: 512, budgetBytes: 16 * 1024 * 1024,
    shaders: [
      { alias: 'rend', plan: 'rend/plan.json', compute: false, target: 'rgba16float' },
    ],
    uniforms: [
      { name: 'matA', shader: 'rend' },
      { name: 'matB', shader: 'rend' },
    ],
    textures: [
      { name: 'swapchain', format: 'surface', external: false, sampled: false, repeat: false },
      { name: 'rt', format: 'rgba16float', external: false, sampled: true, repeat: false, physical: 0 },
    ],
    buffers: [
      { name: 'drawsNonIdx', type: 'u32', mode: 'storage', count: 8, bytes: 32, instance: false, indirect: true },
    ],
    passes: [
      {
        name: 'bakeOnce', index: 0, kind: 'render', shader: 'rend', pipeline: 0,
        once: true, conditional: false, alternate: false, needs: [], materials: ['matA'],
        inputs: [], colors: ['rt'], load: false, clear: [0, 0, 0, 1], indexed: false,
      },
      {
        name: 'batchDraw', index: 1, kind: 'render', shader: 'rend', pipeline: 0,
        once: false, conditional: false, alternate: false, needs: [0], materials: ['matA', 'matB'],
        inputs: [], colors: ['swapchain'], load: false, clear: [0, 0, 0, 1],
        indexed: false, arguments: 'drawsNonIdx', indirectCount: 2,
      },
    ],
  };
  const bundles = {
    rend: {
      plan: {
        render: {
          source: '@vertex fn vertexMain() {} @fragment fn fragmentMain() {}',
          vertex: 'vertexMain',
          fragment: 'fragmentMain',
          buffers: [{ name: 'vertices', arrayStride: 32, stepMode: 'vertex', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }],
        },
        layout: { uniformBlock: { size: 176 } },
      },
    },
  };
  const exec = createSelenaGraphExecutor(device, plan, bundles, { width: 256, height: 256 });
  // Reflected uniform size 176 (aligned to 16), not default 256.
  assert.equal(exec.uniformBuffers.get('matA').size, 176);
  // Reflected vertex entry & vertex buffer layout populated.
  const pipe = log.pipelines[0];
  assert.equal(pipe.vertex.entryPoint, 'vertexMain');
  assert.equal(pipe.fragment.entryPoint, 'fragmentMain');
  assert.equal(pipe.vertex.buffers.length, 1);
  assert.equal(pipe.vertex.buffers[0].arrayStride, 32);

  // Failed encode (missing swapchainView) must NOT mark bakeOnce as completed!
  assert.throws(() => exec.execute(device.createCommandEncoder(), { mesh: { vertexBuffers: [{ label: 'vb0' }] } }));
  assert.equal(exec.getStats().completedOnceCount, 0);

  // Valid frame executes both passes; direct draw binds vb0; indirect uses stride 16 (0 & 16) + binds matA then matB.
  log.renderPasses.length = 0;
  const r1 = exec.execute(device.createCommandEncoder(), {
    swapchainView: { label: 'swap' },
    mesh: { vertexBuffers: [{ label: 'vb0' }], vertexCount: 6 },
  });
  assert.equal(r1.executedPasses, 2);
  assert.deepEqual(log.renderPasses[0].vertexBuffers, [{ slot: 0, buf: 'vb0' }]);
  assert.deepEqual(log.renderPasses[1].indirectDraws.map((d) => d.off), [0, 16]);
  assert.equal(log.renderPasses[1].bindGroups.length, 2);
  assert.equal(log.renderPasses[1].bindGroups[0].entries[0].resource.buffer.label, 'selena-u-matA');
  assert.equal(log.renderPasses[1].bindGroups[1].entries[0].resource.buffer.label, 'selena-u-matB');

  // Frame 2 skips bakeOnce.
  const r2 = exec.execute(device.createCommandEncoder(), { swapchainView: { label: 'swap' } });
  assert.equal(r2.skippedOnce, 1);

  // resize() invalidates bakeOnce for replaced rt slot and removes destroyed texture wrappers.
  exec.resize(300, 200);
  assert.equal(exec.getStats().completedOnceCount, 0);
  const r3 = exec.execute(device.createCommandEncoder(), { swapchainView: { label: 'swap' } });
  assert.equal(r3.skippedOnce, 0);
  assert.equal(r3.executedPasses, 2);
  exec.destroy();
  assert.ok(log.textures.every((t) => t.destroyed));
});

test('Real scene3d/shaders/sample_graph.sel compiles via kuda selena, passes naga, and executes in selena_graph.mjs', { skip: !KUDA_BIN || !NAGA_BIN }, () => {
  const graphPath = path.join(REPO_ROOT, 'scene3d/shaders/sample_graph.sel');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shimu-sample-graph-'));
  try {
    execFileSync(KUDA_BIN, ['selena', '--check', graphPath], { stdio: 'pipe' });
    const planText = execFileSync(KUDA_BIN, ['selena', '--plan', graphPath], { encoding: 'utf8' });
    const plan = JSON.parse(planText);
    validateSelenaGraphPlan(plan);
    assert.equal(plan.name, 'SampleFrame');
    assert.equal(plan.passes.length, 3);

    const outDir = path.join(tmpDir, 'out');
    execFileSync(KUDA_BIN, ['selena', '-o', outDir, graphPath], { stdio: 'pipe' });

    // Validate every emitted WGSL file with naga.
    const wgslFiles = [];
    const walk = (d) => {
      for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
        const fp = path.join(d, ent.name);
        if (ent.isDirectory()) walk(fp);
        else if (ent.name.endsWith('.wgsl')) wgslFiles.push(fp);
      }
    };
    walk(outDir);
    assert.ok(wgslFiles.length >= 2, `expected emitted WGSL files, got ${wgslFiles.length}`);
    for (const fp of wgslFiles) {
      execFileSync(NAGA_BIN, [fp], { stdio: 'pipe' });
    }

    const shaderBundles = {
      sample_pass: {
        plan: JSON.parse(fs.readFileSync(path.join(outDir, 'sample_pass/plan.json'), 'utf8')),
      },
      sample_resolve: {
        plan: JSON.parse(fs.readFileSync(path.join(outDir, 'sample_resolve/plan.json'), 'utf8')),
      },
    };
    const { device, log } = createMockDevice();
    const exec = createSelenaGraphExecutor(device, plan, shaderBundles, { width: 1280, height: 720 });
    // Verify real emitted entry points & vertex buffer layouts matched reflection.
    const shadePipe = log.pipelines.find((p) => p.label === 'selena-pipe-shade');
    assert.equal(shadePipe.vertex.entryPoint, 'vertexMain');
    assert.equal(shadePipe.fragment.entryPoint, 'fragmentMain');
    assert.equal(shadePipe.vertex.buffers.length, 2);
    assert.equal(exec.uniformBuffers.get('view').size, 176);
    const res = exec.execute(device.createCommandEncoder(), {
      swapchainView: { label: 'swap' },
      mesh: { vertexBuffers: [{ label: 'vb0' }], indexBuffer: { label: 'idx' }, indexFormat: 'uint16', indexCount: 6 },
    });
    assert.equal(res.executedPasses, 3);
    assert.deepEqual(log.computePasses.map((p) => p.label), ['arrange']);
    assert.deepEqual(log.renderPasses.map((p) => p.label), ['shade', 'finish']);
    assert.ok(log.renderPasses[0].vertexBuffers.some((v) => v.slot === 0 && v.buf === 'vb0'));
    assert.ok(log.renderPasses[0].vertexBuffers.some((v) => v.slot === 1 && v.buf === 'selena-buf-poses'));
    exec.destroy();
    assert.ok(log.textures.every((t) => t.destroyed));
    assert.ok(log.buffers.every((b) => b.destroyed));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
