import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

import {
  SHADERS,
  STAGE_MAGIC,
  STAGE_VERSION,
  STAGE_HEADER_SIZE,
  COMMAND_HEADER_SIZE,
  KIND_CAMERA,
  KIND_MODEL,
  hashName,
  createStageRenderer,
} from './gpu.mjs';

function resolveNagaBin() {
  const which = spawnSync('naga', ['--version'], { stdio: 'ignore' });
  if (which.status === 0) return 'naga';
  const cargoNaga = path.join(os.homedir(), '.cargo', 'bin', 'naga');
  return fs.existsSync(cargoNaga) ? cargoNaga : null;
}

const NAGA_BIN = resolveNagaBin();

function createMockGPU() {
  const log = {
    pipelines: [],
    passes: [],
  };

  const makeMockBuffer = (desc) => ({ ...desc, destroy() {} });
  const makeMockTexture = (desc) => ({
    ...desc,
    createView(viewDesc) { return { label: `${desc.label}-view`, viewDesc }; },
    destroy() {},
  });

  const device = {
    createBuffer: makeMockBuffer,
    createTexture: makeMockTexture,
    createSampler: (desc) => ({ ...desc }),
    createShaderModule: (desc) => ({ ...desc }),
    createBindGroupLayout: (desc) => ({ ...desc, __kind: 'bgl' }),
    createPipelineLayout: (desc) => ({ ...desc, __kind: 'pl' }),
    createRenderPipeline: (desc) => {
      const pipe = {
        ...desc,
        getBindGroupLayout: (idx) => desc.layout.bindGroupLayouts[idx],
      };
      log.pipelines.push(pipe);
      return pipe;
    },
    createComputePipeline: (desc) => {
      const pipe = {
        ...desc,
        getBindGroupLayout: (idx) => desc.layout.bindGroupLayouts[idx],
      };
      log.pipelines.push(pipe);
      return pipe;
    },
    createBindGroup: (desc) => desc,
    addEventListener: () => {},
    removeEventListener: () => {},
    queue: {
      writeBuffer: () => {},
      writeTexture: () => {},
      copyExternalImageToTexture: () => {},
      submit: () => {},
    },
    createCommandEncoder: (desc) => ({
      beginComputePass: () => ({
        setPipeline: () => {},
        setBindGroup: () => {},
        dispatchWorkgroups: () => {},
        end: () => {},
      }),
      beginRenderPass: (pDesc) => {
        const passRec = { label: pDesc.label, pipelines: [], draws: [] };
        let activePipe = null;
        log.passes.push(passRec);
        return {
          setPipeline: (p) => { activePipe = p; passRec.pipelines.push(p.label); },
          setBindGroup: (slot, bg) => {
            assert.equal(bg.layout, activePipe.getBindGroupLayout(slot));
          },
          setVertexBuffer: () => {},
          setIndexBuffer: () => {},
          draw: (v, i = 1) => passRec.draws.push({ type: 'draw', v, i }),
          drawIndexed: (idx, i = 1) => passRec.draws.push({ type: 'drawIndexed', idx, i }),
          end: () => {},
        };
      },
      finish: () => ({ label: desc?.label || 'cmd' }),
    }),
  };

  const context = {
    configure() {},
    getCurrentTexture() {
      return { createView: () => ({ label: 'swapchain-view' }) };
    },
  };

  return { device, context, log };
}

function encodeModelsFrame(ids) {
  const modelSize = 84;
  const total = STAGE_HEADER_SIZE + (COMMAND_HEADER_SIZE + 36) + ids.length * (COMMAND_HEADER_SIZE + modelSize);
  const buf = new Uint8Array(total);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, STAGE_MAGIC, true);
  dv.setUint16(4, STAGE_VERSION, true);
  dv.setUint16(6, 0, true);
  dv.setUint32(8, 1, true);
  dv.setUint16(12, 1 + ids.length, true);
  dv.setUint16(14, 0, true);

  let off = STAGE_HEADER_SIZE;
  dv.setUint8(off, KIND_CAMERA);
  dv.setUint16(off + 2, 36, true);
  let p = off + COMMAND_HEADER_SIZE;
  dv.setFloat32(p + 0, 0, true); dv.setFloat32(p + 4, 2, true); dv.setFloat32(p + 8, 6, true);
  dv.setFloat32(p + 12, 0, true); dv.setFloat32(p + 16, 1, true); dv.setFloat32(p + 20, 0, true);
  dv.setFloat32(p + 24, 45, true); dv.setFloat32(p + 28, 0.1, true); dv.setFloat32(p + 32, 100, true);
  off = p + 36;

  for (const id of ids) {
    dv.setUint8(off, KIND_MODEL);
    dv.setUint16(off + 2, modelSize, true);
    p = off + COMMAND_HEADER_SIZE;
    dv.setUint32(p + 0, hashName(id), true);
    dv.setUint32(p + 4, 1, true);
    dv.setFloat32(p + 32, 1, true); dv.setFloat32(p + 36, 1, true); dv.setFloat32(p + 40, 1, true);
    dv.setFloat32(p + 44, 1, true);
    off = p + modelSize;
  }
  return buf;
}

test('PBR_WGSL flips back-facing normals and uses rim-tinted crisp morph pulse', () => {
  const wgsl = SHADERS.pbr;
  assert.match(wgsl, /@builtin\(front_facing\)\s+frontFacing\s*:\s*bool/);
  assert.match(wgsl, /select\(-in\.worldNrm,\s*in\.worldNrm,\s*frontFacing\)/);
  assert.match(wgsl, /smoothstep\(0\.74,\s*0\.96,\s*veinVal\)/);
  assert.match(wgsl, /select\(vec3<f32>\(1\.0,\s*0\.36,\s*0\.08\),\s*uModel\.rimColorFlags\.rgb,\s*rimLuma\s*>\s*0\.04\)/);

  if (NAGA_BIN) {
    const tmp = path.join(os.tmpdir(), `shimu-pbr-ds-${process.pid}.wgsl`);
    fs.writeFileSync(tmp, wgsl, 'utf8');
    try {
      execFileSync(NAGA_BIN, [tmp], { stdio: 'pipe' });
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
});

test('createStageRenderer creates and selects double-sided PBR pipelines', async () => {
  const { device, context, log } = createMockGPU();
  const canvas = { width: 320, height: 240, getContext: () => context };
  const renderer = await createStageRenderer({ canvas, device, context });

  const pipeByLabel = new Map(log.pipelines.map((p) => [p.label, p]));
  assert.equal(pipeByLabel.get('pipe-pbr-static')?.primitive?.cullMode, 'back');
  assert.equal(pipeByLabel.get('pipe-pbr-skinned')?.primitive?.cullMode, 'back');
  assert.equal(pipeByLabel.get('pipe-pbr-skinned-u8')?.primitive?.cullMode, 'back');
  assert.equal(pipeByLabel.get('pipe-pbr-static-double')?.primitive?.cullMode, 'none');
  assert.equal(pipeByLabel.get('pipe-pbr-skinned-double')?.primitive?.cullMode, 'none');
  assert.equal(pipeByLabel.get('pipe-pbr-skinned-u8-double')?.primitive?.cullMode, 'none');

  const baseGeom = {
    vertexCount: 3,
    positions: new Float32Array(9),
    normals: new Float32Array(9),
    uvs: new Float32Array(6),
    indices: new Uint16Array([0, 1, 2]),
  };

  renderer.registerMesh('static_single', { ...baseGeom });
  renderer.registerMesh('static_double', { ...baseGeom, doubleSided: true });
  renderer.registerMesh('static_mat_double', { ...baseGeom, material: { doubleSided: true } });
  renderer.registerMesh('skinned_u16_single', {
    ...baseGeom,
    skinned: true,
    joints: new Uint16Array(12),
    weights: new Float32Array(12),
  });
  renderer.registerMesh('skinned_u16_double', {
    ...baseGeom,
    skinned: true,
    doubleSided: true,
    joints: new Uint16Array(12),
    weights: new Float32Array(12),
  });
  renderer.registerMesh('skinned_u8_double', {
    ...baseGeom,
    skinned: true,
    jointsFormat: 'uint8x4',
    joints: new Uint8Array(12),
    weights: new Float32Array(12),
    material: { doubleSided: true },
  });

  const ids = [
    'static_single',
    'static_double',
    'static_mat_double',
    'skinned_u16_single',
    'skinned_u16_double',
    'skinned_u8_double',
  ];
  renderer.render({ stageBytes: encodeModelsFrame(ids), jointPalettes: new Float32Array(128 * 16) });

  const mainPass = log.passes.find((p) => p.label === 'main-hdr');
  assert.ok(mainPass);
  const pbrPipelines = mainPass.pipelines.filter((p) => p.startsWith('pipe-pbr-'));
  assert.deepEqual(pbrPipelines, [
    'pipe-pbr-static',
    'pipe-pbr-static-double',
    'pipe-pbr-static-double',
    'pipe-pbr-skinned',
    'pipe-pbr-skinned-double',
    'pipe-pbr-skinned-u8-double',
  ]);

  renderer.destroy();
});
