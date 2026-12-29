import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

import {
  SHADERS,
  SHADER_STRIDES,
  STAGE_MAGIC,
  STAGE_VERSION,
  STAGE_HEADER_SIZE,
  KIND_CAMERA,
  KIND_MODEL,
  KIND_LIGHT,
  KIND_UNIFORMS,
  KIND_RIBBON,
  KIND_BURST,
  KIND_DECAL,
  KIND_POSTFX,
  KIND_MORPH,
  MORPH_MAX_WEIGHTS,
  KIND_ATMOSPHERE,
  ATMOSPHERE_SIZE,
  generateProceduralBrdfLut,
  generateProceduralFoundryCubeMip,
  hashName,
  decodeStageFrame,
  parseKtx2Header,
  vkFormatToWebGPU,
  decodeKtx2,
  packLookAt,
  packModelTRS,
  createStageRenderer,
} from './gpu.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HDRI_DIR = process.env.SHIMU_TEST_HDRI_DIR || '';

function resolveNagaBin() {
  const which = spawnSync('naga', ['--version'], { stdio: 'ignore' });
  if (which.status === 0) return 'naga';
  const cargoNaga = path.join(os.homedir(), '.cargo', 'bin', 'naga');
  return fs.existsSync(cargoNaga) ? cargoNaga : null;
}

const NAGA_BIN = resolveNagaBin();
const KTX2_MAGIC = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a];

function buildSyntheticKtx2({ vkFormat, typeSize, width, height, faces = 1, levels = 1, supercompression = 0, bpp }) {
  const levelPayloads = [];
  const levelUncompSizes = [];
  for (let lv = 0; lv < levels; lv++) {
    const mw = Math.max(1, width >> lv);
    const mh = Math.max(1, height >> lv);
    const raw = new Uint8Array(mw * mh * bpp * faces);
    for (let i = 0; i < raw.length; i++) raw[i] = (i * 31 + lv * 17) & 0xff;
    levelUncompSizes.push(raw.byteLength);
    levelPayloads.push(supercompression === 3 ? deflateSync(raw) : raw);
  }
  const indexStart = 80;
  const headerLen = indexStart + levels * 24;
  let totalPayload = 0;
  for (const p of levelPayloads) totalPayload += p.byteLength;
  const buf = new Uint8Array(headerLen + totalPayload);
  const dv = new DataView(buf.buffer);
  buf.set(KTX2_MAGIC, 0);
  dv.setUint32(12, vkFormat, true);
  dv.setUint32(16, typeSize, true);
  dv.setUint32(20, width, true);
  dv.setUint32(24, height, true);
  dv.setUint32(28, 0, true);
  dv.setUint32(32, 0, true);
  dv.setUint32(36, faces, true);
  dv.setUint32(40, levels, true);
  dv.setUint32(44, supercompression, true);
  let cursor = headerLen;
  for (let lv = 0; lv < levels; lv++) {
    const p = levelPayloads[lv];
    const idxOff = indexStart + lv * 24;
    dv.setBigUint64(idxOff, BigInt(cursor), true);
    dv.setBigUint64(idxOff + 8, BigInt(p.byteLength), true);
    dv.setBigUint64(idxOff + 16, BigInt(levelUncompSizes[lv]), true);
    buf.set(p, cursor);
    cursor += p.byteLength;
  }
  return buf;
}

function loadOrBuildKtx2Fixtures() {
  if (HDRI_DIR && fs.existsSync(HDRI_DIR)) {
    return {
      brdf: fs.readFileSync(path.join(HDRI_DIR, 'arena-brdf.ktx2')),
      irradiance: fs.readFileSync(path.join(HDRI_DIR, 'arena-irradiance.ktx2')),
      radiance: fs.readFileSync(path.join(HDRI_DIR, 'arena-radiance.ktx2')),
    };
  }
  return {
    brdf: buildSyntheticKtx2({ vkFormat: 83, typeSize: 2, width: 64, height: 64, faces: 1, levels: 1, supercompression: 0, bpp: 4 }),
    irradiance: buildSyntheticKtx2({ vkFormat: 97, typeSize: 2, width: 16, height: 16, faces: 6, levels: 1, supercompression: 3, bpp: 8 }),
    radiance: buildSyntheticKtx2({ vkFormat: 97, typeSize: 2, width: 64, height: 64, faces: 6, levels: 7, supercompression: 3, bpp: 8 }),
  };
}

// ---------------------------------------------------------------------------
// Minimal KST1 encoder helper (test-only)
// ---------------------------------------------------------------------------
function buildKst1Frame(tick, commands) {
  let payloadTotal = 0;
  for (const c of commands) payloadTotal += 4 + c.payload.byteLength;
  const buf = new ArrayBuffer(STAGE_HEADER_SIZE + payloadTotal);
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  dv.setUint32(0, STAGE_MAGIC, true);
  dv.setUint16(4, STAGE_VERSION, true);
  dv.setUint16(6, 0, true);
  dv.setUint32(8, tick >>> 0, true);
  dv.setUint16(12, commands.length, true);
  dv.setUint16(14, 0, true);
  let off = STAGE_HEADER_SIZE;
  for (const c of commands) {
    dv.setUint8(off, c.kind);
    dv.setUint8(off + 1, 0);
    dv.setUint16(off + 2, c.payload.byteLength, true);
    u8.set(c.payload, off + 4);
    off += 4 + c.payload.byteLength;
  }
  return u8;
}

function makePayload(size, writer) {
  const ab = new ArrayBuffer(size);
  writer(new DataView(ab));
  return new Uint8Array(ab);
}

// ---------------------------------------------------------------------------
// Mock WebGPU device for pass wiring & diagnostics verification
// ---------------------------------------------------------------------------
function createMockGPU() {
  const log = {
    buffers: [],
    textures: [],
    writes: [],
    texWrites: [],
    shaders: [],
    pipelines: [],
    bindGroups: [],
    passes: [],
    computePasses: [],
    draws: [],
    submits: 0,
    removedListeners: 0,
    destroyed: 0,
  };

  const makeMockBuffer = (desc) => {
    const obj = {
      ...desc,
      destroyed: false,
      destroy() { this.destroyed = true; log.destroyed++; },
    };
    log.buffers.push(obj);
    return obj;
  };
  const makeMockTexture = (desc) => {
    const obj = {
      ...desc,
      destroyed: false,
      createView(viewDesc) { return { label: `${desc.label}-view`, viewDesc }; },
      destroy() { this.destroyed = true; log.destroyed++; },
    };
    log.textures.push(obj);
    return obj;
  };

  const device = {
    createBuffer: makeMockBuffer,
    createTexture: makeMockTexture,
    createSampler: (desc) => ({ ...desc }),
    createShaderModule: (desc) => {
      log.shaders.push(desc);
      return { ...desc };
    },
    createBindGroupLayout: (desc) => ({ ...desc, __kind: 'bgl' }),
    createPipelineLayout: (desc) => ({ ...desc, __kind: 'pl' }),
    createRenderPipeline: (desc) => {
      const pipe = {
        ...desc,
        getBindGroupLayout: (idx) => {
          if (desc.layout && desc.layout !== 'auto') {
            return desc.layout.bindGroupLayouts[idx];
          }
          // Under layout:'auto', every pipeline produces a UNIQUE layout object.
          return { pipe: desc.label, group: idx, __autoUnique: true };
        },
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
    createBindGroup: (desc) => {
      log.bindGroups.push(desc);
      return desc;
    },
    addEventListener: () => {},
    removeEventListener: () => { log.removedListeners++; },
    queue: {
      writeBuffer: (buf, offset, data, dataOffset, size) => {
        log.writes.push({ label: buf.label, offset, size });
      },
      writeTexture: (dst, data, layout, size) => {
        log.texWrites.push({ label: dst.texture.label, mip: dst.mipLevel ?? 0, size, bytesPerRow: layout.bytesPerRow });
      },
      copyExternalImageToTexture: (src, dst, size) => {
        log.texWrites.push({ label: dst.texture.label, external: true, size });
      },
      submit: (cmds) => {
        log.submits += cmds.length;
      },
    },
    createCommandEncoder: (desc) => ({
      beginComputePass: (cDesc) => {
        const passRec = { label: cDesc.label, pipelines: [], dispatches: [] };
        let activePipe = null;
        log.computePasses.push(passRec);
        return {
          setPipeline: (p) => { activePipe = p; passRec.pipelines.push(p.label); },
          setBindGroup: (slot, bg) => {
            if (!activePipe) throw new Error(`compute setBindGroup(${slot}) with no active pipeline`);
            const expected = activePipe.getBindGroupLayout(slot);
            if (bg.layout !== expected) {
              throw new Error(`Compute BindGroupLayout mismatch in '${cDesc.label}' slot ${slot}`);
            }
          },
          dispatchWorkgroups: (x, y = 1, z = 1) => passRec.dispatches.push([x, y, z]),
          end: () => {},
        };
      },
      beginRenderPass: (pDesc) => {
        const passRec = { label: pDesc.label, draws: [], pipelines: [] };
        let activePipe = null;
        log.passes.push(passRec);
        return {
          setPipeline: (p) => {
            activePipe = p;
            passRec.pipelines.push(p.label);
          },
          setBindGroup: (slot, bg) => {
            if (!activePipe) throw new Error(`setBindGroup(${slot}) with no active pipeline in ${pDesc.label}`);
            const expectedLayout = activePipe.getBindGroupLayout(slot);
            if (bg.layout !== expectedLayout) {
              throw new Error(
                `BindGroupLayout mismatch in pass '${pDesc.label}' pipe '${activePipe.label}' slot ${slot}: ` +
                `got '${bg.layout?.label || bg.layout?.pipe}', expected '${expectedLayout?.label || expectedLayout?.pipe}'`
              );
            }
          },
          setVertexBuffer: () => {},
          setIndexBuffer: () => {},
          draw: (vertCount, instCount = 1) => {
            passRec.draws.push({ type: 'draw', vertCount, instCount });
            log.draws.push({ pass: pDesc.label, vertCount, instCount });
          },
          drawIndexed: (idxCount, instCount = 1) => {
            passRec.draws.push({ type: 'drawIndexed', idxCount, instCount });
            log.draws.push({ pass: pDesc.label, idxCount, instCount });
          },
          end: () => {},
        };
      },
      finish: () => ({ label: desc?.label || 'cmd' }),
    }),
  };

  const context = {
    configured: false,
    configure() { this.configured = true; },
    getCurrentTexture() {
      return { createView: () => ({ label: 'swapchain-view' }) };
    },
  };

  return { device, context, log };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
test('WGSL shader modules are complete, balanced, and obey strict uniform control flow', () => {
  const expectedKeys = [
    'shadow', 'pbr', 'foundrySteel', 'arenaFloor', 'surgeVfx',
    'contactShadow', 'contactInk', 'emberCompute', 'emberRender',
    'ribbon', 'particle', 'decal', 'bloom', 'post', 'fxaaPost',
  ];
  assert.deepEqual(Object.keys(SHADERS), expectedKeys);

  const nonUniformForbidden = /\b(textureSample|textureSampleLevel|textureSampleCompare|textureSampleCompareLevel|fwidth|dpdx|dpdy)\s*\(/;

  for (const [name, code] of Object.entries(SHADERS)) {
    assert.ok(typeof code === 'string' && code.length > 100, `${name} shader too short`);

    // Strip line comments for structural & control-flow scan.
    const clean = code.replace(/\/\/[^\n]*/g, '');
    let braces = 0;
    let parens = 0;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (ch === '{') braces++;
      else if (ch === '}') braces--;
      else if (ch === '(') parens++;
      else if (ch === ')') parens--;
      assert.ok(braces >= 0, `${name} unmatched closing brace`);
      assert.ok(parens >= 0, `${name} unmatched closing paren`);
    }
    assert.equal(braces, 0, `${name} unbalanced braces`);
    assert.equal(parens, 0, `${name} unbalanced parens`);

    // Verify no derivative or textureSample calls appear inside any if/else/switch block.
    const lines = clean.split('\n');
    const blockStack = [];
    let pendingBranch = false;
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      if (/\b(if|else|switch)\b/.test(line)) pendingBranch = true;
      const inBranch = blockStack.some((b) => b === 'branch');
      if (inBranch && nonUniformForbidden.test(line)) {
        assert.fail(`${name}:${li + 1} non-uniform control flow op inside branch: ${line.trim()}`);
      }
      for (let ci = 0; ci < line.length; ci++) {
        if (line[ci] === '{') {
          blockStack.push(pendingBranch ? 'branch' : 'normal');
          pendingBranch = false;
        } else if (line[ci] === '}') {
          blockStack.pop();
        }
      }
    }
  }

  // Verify FoundryFilm keeps all 9 authored uniform semantics in POST_WGSL.
  for (const sym of ['strength', 'shockCenter', 'shockRadius', 'shockStrength', 'beastPulse', 'beastTint', 'speedLines', 'impactFlash', 'heatTime']) {
    assert.ok(SHADERS.post.includes(sym), `POST_WGSL missing FoundryFilm uniform ${sym}`);
  }
  assert.ok(SHADERS.post.includes('agxTonemap'));
  assert.ok(SHADERS.surgeVfx.includes('fn fs_surge_vortex'));
  assert.ok(SHADERS.surgeVfx.includes('fn fs_surge_ring'));
  assert.ok(SHADERS.surgeVfx.includes('fn fs_furnace_shaft'));

  // Verify SHADOW_WGSL ModelUniforms matches PBR_WGSL byte-for-byte with skinMeta.x at byte 192 (float[48]).
  assert.ok(SHADERS.shadow.includes('struct ModelUniforms'));
  assert.ok(SHADERS.shadow.includes('uModel.skinMeta.x'));
  const shadowStructMatch = SHADERS.shadow.match(/struct ModelUniforms\s*\{([\s\S]*?)\}/);
  assert.ok(shadowStructMatch);
  const shadowFields = [...shadowStructMatch[1].matchAll(/^\s*(\w+)\s*:\s*(mat4x4<f32>|vec4<f32>|vec4<u32>)/gm)].map((m) => [m[1], m[2]]);
  let byteOff = 0;
  let skinMetaOff = -1;
  for (const [field, type] of shadowFields) {
    if (field === 'skinMeta') skinMetaOff = byteOff;
    byteOff += type === 'mat4x4<f32>' ? 64 : 16;
  }
  assert.equal(skinMetaOff, 192, 'SHADOW_WGSL skinMeta must sit at byte 192 (float[48])');
  assert.ok(byteOff <= SHADER_STRIDES.MODEL_UNIFORM_BYTES);
});

test('Buffer stride math matches shimu/scene3d/particles & Kuda wasm32 ABI', () => {
  assert.equal(SHADER_STRIDES.PARTICLE_FLOATS, 12);
  assert.equal(SHADER_STRIDES.PARTICLE_BYTES, 48);
  assert.equal(SHADER_STRIDES.MAX_PARTICLES * SHADER_STRIDES.PARTICLE_BYTES, 49152);

  assert.equal(SHADER_STRIDES.RIBBON_VERT_FLOATS, 9);
  assert.equal(SHADER_STRIDES.RIBBON_VERT_BYTES, 36);
  assert.equal(SHADER_STRIDES.MAX_RIBBON_VERTS, 4 * (16 - 1) * 6);
  assert.equal(SHADER_STRIDES.MAX_RIBBON_VERTS * SHADER_STRIDES.RIBBON_VERT_BYTES, 12960);

  assert.equal(SHADER_STRIDES.DECAL_FLOATS, 8);
  assert.equal(SHADER_STRIDES.DECAL_BYTES, 32);
  assert.equal(SHADER_STRIDES.MAX_DECALS * SHADER_STRIDES.DECAL_BYTES, 1024);

  assert.equal(SHADER_STRIDES.JOINT_FLOATS, 16);
  assert.equal(SHADER_STRIDES.JOINT_BYTES, 64);
  assert.equal(SHADER_STRIDES.MAX_JOINTS * SHADER_STRIDES.JOINT_BYTES, 8192);

  // Uniform block byte sizes must be 16-byte aligned and hold full struct layouts.
  assert.equal(SHADER_STRIDES.FRAME_UNIFORM_BYTES, 768); // 64 header floats + 8 * 16 light floats
  assert.equal(SHADER_STRIDES.FRAME_UNIFORM_BYTES % 16, 0);
  assert.equal(SHADER_STRIDES.SURGE_UNIFORM_BYTES, 256); // 3 * mat4 + 4 * vec4
  assert.equal(SHADER_STRIDES.MODEL_UNIFORM_BYTES % 16, 0);
  assert.equal(SHADER_STRIDES.POST_UNIFORM_BYTES % 16, 0);
  assert.equal(SHADER_STRIDES.BLOOM_UNIFORM_BYTES % 16, 0);
});

test('Zero GLB JSON parsing, zero SLERP math, and zero particle physics live in gpu.mjs', () => {
  const raw = fs.readFileSync(path.join(__dirname, 'gpu.mjs'), 'utf8');
  const code = raw.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal(/JSON\.parse/.test(code), false, 'gpu.mjs must not parse JSON');
  assert.equal(/\bslerp\b/i.test(code), false, 'gpu.mjs must not implement SLERP');
  assert.equal(/\bgravity\b.*\bdt\b/i.test(code), false, 'gpu.mjs must not step particle physics');
});

test('FNV-1a-32 hashName matches standard test vectors', () => {
  assert.equal(hashName(''), 0x811c9dc5);
  assert.equal(hashName('a'), 0xe40c292c);
  assert.equal(hashName('foobar'), 0xbf9cf968);
  assert.equal(hashName(0x12345678), 0x12345678);
});

test('KST1 frame decoder parses all 8 command kinds and rejects malformed frames', () => {
  const p1Hash = hashName('fighter-p1');
  const postHash = hashName('foundry-film');
  const ribbonHash = hashName('ribbon-p1-strike');

  const bytes = buildKst1Frame(42, [
    {
      kind: KIND_CAMERA,
      payload: makePayload(36, (dv) => {
        dv.setFloat32(0, 0, true); dv.setFloat32(4, 1.8, true); dv.setFloat32(8, 7.2, true);
        dv.setFloat32(12, 0, true); dv.setFloat32(16, 1.0, true); dv.setFloat32(20, 0, true);
        dv.setFloat32(24, 38, true); dv.setFloat32(28, 0.1, true); dv.setFloat32(32, 120, true);
      }),
    },
    {
      kind: KIND_MODEL,
      payload: makePayload(84, (dv) => {
        dv.setUint32(0, p1Hash, true);
        dv.setUint32(4, 1, true);
        dv.setFloat32(8, -1.5, true); dv.setFloat32(12, 0, true); dv.setFloat32(16, 0, true);
        dv.setFloat32(20, 0, true); dv.setFloat32(24, 1.57, true); dv.setFloat32(28, 0, true);
        dv.setFloat32(32, 1, true); dv.setFloat32(36, 1, true); dv.setFloat32(40, 1, true);
        dv.setFloat32(44, 0.95, true);
        dv.setUint32(48, 3, true); dv.setFloat32(52, 0.25, true); dv.setUint32(56, 1, true);
        dv.setUint32(60, 4, true); dv.setFloat32(64, 0.1, true); dv.setUint32(68, 0, true);
        dv.setFloat32(72, 0.5, true); dv.setFloat32(76, 0.02, true); dv.setUint32(80, 0, true);
      }),
    },
    {
      kind: KIND_LIGHT,
      payload: makePayload(56, (dv) => {
        dv.setUint32(0, hashName('key-light'), true);
        dv.setUint32(4, 0, true);
        dv.setFloat32(20, -0.46, true); dv.setFloat32(24, -0.87, true); dv.setFloat32(28, -0.54, true);
        dv.setFloat32(32, 1, true); dv.setFloat32(36, 0.9, true); dv.setFloat32(40, 0.78, true);
        dv.setFloat32(44, 2.75, true); dv.setFloat32(48, 30, true); dv.setFloat32(52, 0, true);
      }),
    },
    {
      kind: KIND_UNIFORMS,
      payload: makePayload(8 + 12 * 4, (dv) => {
        dv.setUint32(0, 1, true);
        dv.setUint32(4, postHash, true);
        const vals = [0.62, 0.5, 0.5, 0.3, 0.04, 0.8, 1.0, 0.5, 0.2, 0.7, 0.5, 1.25];
        vals.forEach((v, i) => dv.setFloat32(8 + i * 4, v, true));
      }),
    },
    {
      kind: KIND_RIBBON,
      payload: makePayload(28 + 2 * 12, (dv) => {
        dv.setUint32(0, ribbonHash, true);
        dv.setFloat32(4, 0.22, true);
        dv.setFloat32(8, 1, true); dv.setFloat32(12, 0.6, true); dv.setFloat32(16, 0.2, true); dv.setFloat32(20, 0.9, true);
        dv.setUint32(24, 2, true);
        dv.setFloat32(28, 0, true); dv.setFloat32(32, 1, true); dv.setFloat32(36, 0, true);
        dv.setFloat32(40, 1, true); dv.setFloat32(44, 1.2, true); dv.setFloat32(48, 0, true);
      }),
    },
    {
      kind: KIND_BURST,
      payload: makePayload(88, (dv) => {
        dv.setUint32(0, 3, true); dv.setUint32(4, 24, true); dv.setUint32(8, 1, true);
        dv.setFloat32(24, 0.5, true); dv.setFloat32(28, 0.8, true);
      }),
    },
    {
      kind: KIND_DECAL,
      payload: makePayload(28, (dv) => {
        dv.setUint32(0, 2, true);
        dv.setFloat32(4, 0.5, true); dv.setFloat32(8, 0, true); dv.setFloat32(12, -0.2, true);
        dv.setFloat32(16, 1.4, true); dv.setFloat32(20, 0.3, true); dv.setFloat32(24, 0.8, true);
      }),
    },
    {
      kind: KIND_POSTFX,
      payload: makePayload(24, (dv) => {
        dv.setFloat32(0, 0.9, true); dv.setFloat32(4, 0.45, true); dv.setFloat32(8, 1.1, true);
        dv.setFloat32(12, 1.05, true); dv.setFloat32(16, 1.02, true); dv.setFloat32(20, 0.28, true);
      }),
    },
  ]);

  const f = decodeStageFrame(bytes);
  assert.equal(f.error, null);
  assert.equal(f.tick, 42);
  assert.equal(f.opCount, 8);
  assert.equal(f.camera.fov, 38);
  assert.equal(f.models.length, 1);
  assert.equal(f.models[0].idHash, p1Hash);
  assert.equal(f.models[0].visible, true);
  assert.equal(f.models[0].clipA, 3);
  assert.equal(f.models[0].loopA, true);
  assert.equal(f.lights.length, 1);
  assert.equal(f.lights[0].kind, 0);
  assert.equal(f.uniforms.length, 1);
  assert.equal(f.uniforms[0].targetKind, 1);
  assert.equal(f.uniforms[0].values.length, 12);
  assert.equal(f.ribbons.length, 1);
  assert.equal(f.ribbons[0].ptCount, 2);
  assert.equal(f.bursts.length, 1);
  assert.equal(f.bursts[0].additive, true);
  assert.equal(f.decals.length, 1);
  assert.equal(f.decals[0].frame, 2);
  assert.ok(Math.abs(f.postfx.bloomThresh - 0.9) < 1e-5);

  // Malformed cases
  assert.ok(decodeStageFrame(new Uint8Array(8)).error);
  const badMagic = bytes.slice();
  badMagic[0] ^= 0xff;
  assert.ok(decodeStageFrame(badMagic).error);
  const truncated = bytes.slice(0, bytes.length - 4);
  assert.ok(decodeStageFrame(truncated).error);
  const trailing = new Uint8Array(bytes.length + 4);
  trailing.set(bytes);
  assert.ok(decodeStageFrame(trailing).error);
});

test('KTX2 decompression checks actual output length and preserves raw views', async () => {
  const options = { vkFormat: 37, typeSize: 1, width: 4, height: 2, bpp: 4 };
  const raw = buildSyntheticKtx2(options);
  const padded = new Uint8Array(raw.length + 24);
  padded.set(raw, 13);
  const decoded = await decodeKtx2(padded.subarray(13, 13 + raw.length));
  assert.equal(decoded.mips[0].buffer, padded.buffer);
  assert.deepEqual(decoded.mips[0], raw.subarray(104));

  const compressed = buildSyntheticKtx2({ ...options, supercompression: 3 });
  const view = new DataView(compressed.buffer);
  view.setUint32(20, 2, true);
  view.setBigUint64(96, 16n, true);
  await assert.rejects(decodeKtx2(compressed), /decompressed level exceeds 16 bytes/);
  view.setUint32(20, 8, true);
  view.setBigUint64(96, 64n, true);
  await assert.rejects(decodeKtx2(compressed), /inflated length=32 != expected=64/);
});

test('decodeKtx2 decodes raw and ZLIB-supercompressed KTX2 IBL textures', async () => {
  const { brdf: brdfBytes, irradiance: irrBytes, radiance: radBytes } = loadOrBuildKtx2Fixtures();
  const brdfHdr = parseKtx2Header(brdfBytes);
  assert.equal(brdfHdr.vkFormat, 83);
  assert.equal(brdfHdr.supercompression, 0);
  const brdf = await decodeKtx2(brdfBytes);
  assert.equal(brdf.format, 'rg16float');
  assert.equal(brdf.width, 64);
  assert.equal(brdf.height, 64);
  assert.equal(brdf.mips[0].byteLength, 64 * 64 * 4);

  const irr = await decodeKtx2(irrBytes);
  assert.equal(irr.format, 'rgba16float');
  assert.equal(irr.faces, 6);
  assert.equal(irr.mips.length, 1);
  assert.equal(irr.mips[0].byteLength, 16 * 16 * 8 * 6);

  const rad = await decodeKtx2(radBytes);
  assert.equal(rad.format, 'rgba16float');
  assert.equal(rad.faces, 6);
  assert.equal(rad.mips.length, 7);
  assert.equal(rad.mips[0].byteLength, 64 * 64 * 8 * 6);
  assert.equal(rad.mips[6].byteLength, 1 * 1 * 8 * 6);
});

test('Mock-device renderer wires shadow/main/bloom/post passes, KTX2 upload, and diagnostics', async () => {
  const { device, context, log } = createMockGPU();
  const win = {};
  const mockCanvas = { width: 1280, height: 720, dataset: {} };
  const renderer = await createStageRenderer({
    canvas: mockCanvas,
    device,
    context,
    format: 'bgra8unorm',
    width: 1280,
    height: 720,
    targetWindow: win,
  });

  assert.equal(context.configured, true);
  assert.equal(win.__shimuStage.ready, true);
  assert.equal(mockCanvas.dataset.shimuReady, 'true');
  assert.equal(win.__shimuStage.width, 1280);
  assert.equal(win.__shimuStage.height, 720);

  // Check FRAME_UNIFORM_BYTES buffer allocation
  const frameBufRec = log.buffers.find((b) => b.label === 'frame-uniforms');
  assert.equal(frameBufRec.size, 768);

  // Upload KTX2 IBL fixtures (synthetic in CI, real files when SHIMU_TEST_HDRI_DIR is set)
  const ktx2 = loadOrBuildKtx2Fixtures();
  await renderer.uploadKtx2('brdf', ktx2.brdf);
  await renderer.uploadKtx2('irradiance', ktx2.irradiance);
  await renderer.uploadKtx2('radiance', ktx2.radiance);

  // Verify static PBR & shadow bind groups omit uJoints (layout: 'auto' safety)
  const p1Id = renderer.registerMesh('fighter-p1', {
    vertexCount: 3,
    indexCount: 3,
    skinned: true,
    castShadow: true,
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1]),
    joints: new Uint16Array(12),
    weights: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'pbr', baseColor: [1, 0.8, 0.6, 1] },
  });
  const staticId = renderer.registerMesh('foundry', {
    vertexCount: 3,
    indexCount: 3,
    skinned: false,
    castShadow: true,
    positions: new Float32Array([-5, 0, -5, 5, 0, -5, 0, 0, 5]),
    normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'pbr' },
  });
  const steelId = renderer.registerMesh('floor', {
    vertexCount: 3,
    indexCount: 3,
    skinned: false,
    castShadow: false,
    positions: new Float32Array([-10, 0, -10, 10, 0, -10, 0, 0, 10]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'steel' },
  });
  const vortexId = renderer.registerMesh('surge-pillar-p1', {
    vertexCount: 3,
    indexCount: 3,
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 2, 0]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'surgeVortex' },
  });

  // Verify static bind group has NO binding 1 (uJoints), skinned DOES (explicit shared layouts).
  const staticShadowBG = log.bindGroups.find((bg) => bg.layout.label === 'bgl-shadow-model-static');
  const skinnedShadowBG = log.bindGroups.find((bg) => bg.layout.label === 'bgl-shadow-model-skinned');
  assert.equal(staticShadowBG.entries.some((e) => e.binding === 1), false);
  assert.equal(skinnedShadowBG.entries.some((e) => e.binding === 1), true);

  const staticPbrBG = log.bindGroups.find((bg) => bg.layout.label === 'bgl-pbr-model-static');
  const skinnedPbrBG = log.bindGroups.find((bg) => bg.layout.label === 'bgl-pbr-model-skinned');
  assert.equal(staticPbrBG.entries.some((e) => e.binding === 1), false);
  assert.equal(skinnedPbrBG.entries.some((e) => e.binding === 1), true);

  // Confirm ZERO pipelines use layout: 'auto'.
  assert.equal(log.pipelines.some((p) => p.layout === 'auto'), false);

  const mkModel = (hash) => makePayload(84, (dv) => {
    dv.setUint32(0, hash, true); dv.setUint32(4, 1, true);
    dv.setFloat32(32, 1, true); dv.setFloat32(36, 1, true); dv.setFloat32(40, 1, true);
    dv.setFloat32(44, 1, true);
  });
  const stageBytes = buildKst1Frame(7, [
    {
      kind: KIND_CAMERA,
      payload: makePayload(36, (dv) => {
        dv.setFloat32(4, 1.8, true); dv.setFloat32(8, 7.2, true);
        dv.setFloat32(16, 1.0, true);
        dv.setFloat32(24, 38, true); dv.setFloat32(28, 0.1, true); dv.setFloat32(32, 120, true);
      }),
    },
    { kind: KIND_MODEL, payload: mkModel(p1Id) },
    { kind: KIND_MODEL, payload: mkModel(staticId) },
    { kind: KIND_MODEL, payload: mkModel(steelId) },
    { kind: KIND_MODEL, payload: mkModel(vortexId) },
    {
      kind: KIND_LIGHT,
      payload: makePayload(56, (dv) => {
        dv.setUint32(0, hashName('key-light'), true); dv.setUint32(4, 0, true);
        dv.setFloat32(24, -1, true); dv.setFloat32(32, 1, true); dv.setFloat32(36, 1, true); dv.setFloat32(40, 1, true);
        dv.setFloat32(44, 2.5, true); dv.setFloat32(48, 30, true);
      }),
    },
    {
      kind: KIND_UNIFORMS,
      payload: makePayload(8 + 12 * 4, (dv) => {
        dv.setUint32(0, 1, true); dv.setUint32(4, hashName('foundry-film'), true);
        dv.setFloat32(8, 0.72, true); dv.setFloat32(44, 0.5, true);
      }),
    },
    {
      kind: KIND_POSTFX,
      payload: makePayload(24, (dv) => {
        dv.setFloat32(0, 0.92, true); dv.setFloat32(4, 0.42, true); dv.setFloat32(8, 1.08, true);
        dv.setFloat32(12, 1.04, true); dv.setFloat32(16, 1.03, true); dv.setFloat32(20, 0.24, true);
      }),
    },
  ]);

  const joints = new Float32Array(16 * 2);
  joints[0] = joints[5] = joints[10] = joints[15] = 1;
  joints[16] = joints[21] = joints[26] = joints[31] = 1;

  const particles = new Float32Array(12 * 4);
  const ribbons = new Float32Array(9 * 6);
  const decals = new Float32Array(8 * 2);

  const diag = renderer.render({
    stageBytes,
    jointPalettes: { [p1Id]: joints },
    particles,
    ribbons,
    decals,
  });

  // Verify pass order (FXAA enabled by default)
  assert.deepEqual(
    log.passes.map((p) => p.label),
    ['shadow-0', 'shadow-1', 'main-hdr', 'bloom-thresh', 'bloom-h', 'bloom-v', 'post-composite', 'fxaa-post'],
  );
  assert.equal(log.submits, 1);

  // Expected draws: 2 shadow * 2 casters (4) + main (3 opaque + 1 decal + 1 vortex + 1 ember + 1 ribbon + 2 particle = 9) + 3 bloom + 1 post + 1 fxaa = 18
  assert.equal(diag.drawCalls, 18);
  assert.equal(diag.frameCount, 1);
  assert.equal(diag.tick, 7);
  assert.equal(diag.activeModels, 4);
  assert.equal(diag.activeLights, 1);
  assert.equal(diag.activeParticles, 4);
  assert.equal(diag.activeRibbonVerts, 6);
  assert.equal(diag.activeDecals, 2);
  assert.equal(diag.fxaaEnabled, true);
  assert.equal(diag.lastError, null);
  assert.deepEqual(win.__shimuStage, diag);
  assert.equal(mockCanvas.dataset.shimuFrameCount, '1');
  assert.equal(mockCanvas.dataset.shimuDrawCalls, '18');
  assert.equal(mockCanvas.dataset.shimuActiveModels, '4');
  assert.equal(mockCanvas.dataset.shimuActiveLights, '1');
  assert.equal(mockCanvas.dataset.shimuActiveParticles, '4');
  assert.equal(mockCanvas.dataset.shimuActiveContactInks, '0');
  assert.equal(mockCanvas.dataset.shimuFxaa, 'true');
  assert.equal(mockCanvas.dataset.shimuComputeEmbers, '256');
  assert.equal(mockCanvas.dataset.shimuLastError, '');

  // Verify joint buffer was written at offset 0 for numeric hash key
  assert.ok(log.writes.some((w) => w.label === 'joint-palettes' && w.offset === 0 && w.size === joints.byteLength));

  // Verify packModelTRS identity sanity (normalize IEEE -0)
  const m = new Float32Array(16);
  packModelTRS([1, 2, 3], [0, 0, 0], [2, 3, 4], m);
  assert.deepEqual(Array.from(m, (v) => (v === 0 ? 0 : v)), [2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 4, 0, 1, 2, 3, 1]);

  // Resize + dispose
  renderer.resize(640, 360);
  assert.equal(win.__shimuStage.width, 640);
  assert.equal(win.__shimuStage.height, 360);
  renderer.dispose();
  assert.equal(win.__shimuStage.ready, false);
  assert.ok(log.destroyed > 0);
});

test('uint8x4 JOINTS_0 (glTF 5121) and multi-primitive submeshes wire to u8 pipelines', async () => {
  const { device, context, log } = createMockGPU();
  const win = {};
  const renderer = await createStageRenderer({
    device,
    context,
    format: 'bgra8unorm',
    width: 640,
    height: 360,
    targetWindow: win,
  });

  // Matches real fighter GLBs: JOINTS_0 = UNSIGNED_BYTE (5121), multi-primitive submeshes.
  const fighterId = renderer.registerMesh('fighter-p2', {
    submeshes: [
      {
        vertexCount: 3,
        indexCount: 3,
        skinned: true,
        castShadow: true,
        positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
        normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
        uvs: new Float32Array([0, 0, 1, 0, 0, 1]),
        joints: new Uint8Array(12),
        jointsComponentType: 5121,
        weights: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
        indices: new Uint16Array([0, 1, 2]),
        material: { kind: 'pbr' },
      },
      {
        vertexCount: 3,
        indexCount: 3,
        skinned: true,
        castShadow: true,
        positions: new Float32Array([0, 1, 0, 1, 1, 0, 0, 2, 0]),
        joints: new Uint8Array(12),
        weights: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
        indices: new Uint16Array([0, 1, 2]),
        material: { kind: 'pbr' },
      },
    ],
  });

  const stageBytes = buildKst1Frame(1, [
    {
      kind: KIND_MODEL,
      payload: makePayload(84, (dv) => {
        dv.setUint32(0, fighterId, true);
        dv.setUint32(4, 1, true);
        dv.setFloat32(32, 1, true); dv.setFloat32(36, 1, true); dv.setFloat32(40, 1, true);
        dv.setFloat32(44, 1, true);
      }),
    },
  ]);

  const diag = renderer.render({ stageBytes });
  assert.equal(diag.activeModels, 1);
  // 2 submeshes * (shadow-0 + shadow-1 + main-hdr) = 6 + 1 ember + 3 bloom + 1 post + 1 fxaa = 12
  assert.equal(diag.drawCalls, 12);

  const shadow0 = log.passes.find((p) => p.label === 'shadow-0');
  const mainHdr = log.passes.find((p) => p.label === 'main-hdr');
  assert.deepEqual(shadow0.pipelines, ['pipe-shadow-skinned-u8', 'pipe-shadow-skinned-u8']);
  assert.deepEqual(mainHdr.pipelines, ['pipe-pbr-skinned-u8', 'pipe-pbr-skinned-u8', 'pipe-ember-render']);

  // Verify u8 pipeline stride is 4 bytes (uint8x4).
  const u8Pipe = log.pipelines.find((p) => p.label === 'pipe-pbr-skinned-u8');
  assert.equal(u8Pipe.vertex.buffers[3].arrayStride, 4);
  assert.equal(u8Pipe.vertex.buffers[3].attributes[0].format, 'uint8x4');
});

test('6-float furnace-shaft KST1 uniform (0x249c8dea) maps cleanly to furnaceShaft meshes', async () => {
  const { device, context, log } = createMockGPU();
  const captured = new Map();
  device.queue.writeBuffer = (buf, offset, data, dataOffset, size) => {
    if (buf.label.endsWith('-u')) {
      captured.set(buf.label, new Float32Array(data.slice(dataOffset, dataOffset + size)));
    }
    log.writes.push({ label: buf.label, offset, size });
  };
  const renderer = await createStageRenderer({ device, context, format: 'bgra8unorm', width: 320, height: 180, targetWindow: {} });
  const shaftId = renderer.registerMesh('furnace-light-shaft-left', {
    vertexCount: 3,
    indexCount: 3,
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'furnaceShaft', extra: 0.37 },
  });
  const stageBytes = buildKst1Frame(9, [
    {
      kind: KIND_MODEL,
      payload: makePayload(84, (dv) => {
        dv.setUint32(0, shaftId, true); dv.setUint32(4, 1, true);
        dv.setFloat32(32, 1, true); dv.setFloat32(36, 1, true); dv.setFloat32(40, 1, true);
        dv.setFloat32(44, 1, true);
      }),
    },
    {
      kind: KIND_UNIFORMS,
      payload: makePayload(8 + 6 * 4, (dv) => {
        dv.setUint32(0, 0, true); dv.setUint32(4, 0x249c8dea, true);
        [0.34, 0.24, 1.5, 1.0, 0.45, 0.12].forEach((v, i) => dv.setFloat32(8 + i * 4, v, true));
      }),
    },
  ]);
  renderer.render({ stageBytes });
  const u = captured.get(`mesh-${shaftId}-0-u`);
  assert.ok(u);
  assert.ok(Math.abs(u[52] - 1.0) < 1e-5);
  assert.ok(Math.abs(u[53] - 0.45) < 1e-5);
  assert.ok(Math.abs(u[54] - 0.12) < 1e-5);
  assert.ok(Math.abs(u[55] - 1.5) < 1e-5); // phase
  assert.ok(Math.abs(u[59] - 0.24) < 1e-5); // shaft intensity (seed > 0.2)
  assert.ok(Math.abs(u[60] - 0.37) < 1e-5); // shaftSeed
});

test('packLookAt handles collinear up vectors and shadowVP0 picks first directional light', async () => {
  const mat = new Float32Array(16);
  const basis = packLookAt([0, 10, 0], [0, 0, 0], mat);
  for (let i = 0; i < 16; i++) assert.ok(Number.isFinite(mat[i]), `mat[${i}] not finite`);
  const rLen = Math.hypot(...basis.right);
  const uLen = Math.hypot(...basis.up);
  assert.ok(Math.abs(rLen - 1) < 1e-5, 'right vector must be unit length');
  assert.ok(Math.abs(uLen - 1) < 1e-5, 'up vector must be unit length');
  assert.ok(Math.abs(basis.right[0] * basis.up[0] + basis.right[1] * basis.up[1] + basis.right[2] * basis.up[2]) < 1e-5);

  const { device, context, log } = createMockGPU();
  const captured = new Map();
  device.queue.writeBuffer = (buf, offset, data, dataOffset, size) => {
    if ((size & 3) === 0) {
      captured.set(buf.label, new Float32Array(data.slice(dataOffset, dataOffset + size)));
    }
    log.writes.push({ label: buf.label, offset, size });
  };
  const renderer = await createStageRenderer({ device, context, format: 'bgra8unorm', width: 320, height: 180, targetWindow: {} });

  // Point light (kind=1, straight-down dir) comes FIRST, directional key (kind=0) comes SECOND.
  const stageBytes = buildKst1Frame(1, [
    {
      kind: KIND_LIGHT,
      payload: makePayload(56, (dv) => {
        dv.setUint32(0, hashName('forge-bounce'), true); dv.setUint32(4, 1, true);
        dv.setFloat32(8, 0.45, true); dv.setFloat32(12, 1.32, true); dv.setFloat32(16, -2.75, true);
        dv.setFloat32(20, 0, true); dv.setFloat32(24, -1, true); dv.setFloat32(28, 0, true);
        dv.setFloat32(32, 1, true); dv.setFloat32(36, 0.4, true); dv.setFloat32(40, 0.1, true);
        dv.setFloat32(44, 3.4, true); dv.setFloat32(48, 6.4, true);
      }),
    },
    {
      kind: KIND_LIGHT,
      payload: makePayload(56, (dv) => {
        dv.setUint32(0, hashName('key-light'), true); dv.setUint32(4, 0, true);
        dv.setFloat32(20, -0.36, true); dv.setFloat32(24, -0.86, true); dv.setFloat32(28, -0.35, true);
        dv.setFloat32(32, 1, true); dv.setFloat32(36, 0.92, true); dv.setFloat32(40, 0.80, true);
        dv.setFloat32(44, 2.3, true); dv.setFloat32(48, 30, true);
      }),
    },
  ]);

  // Reference shadowVP0 from directional light only
  const stageDirOnly = buildKst1Frame(2, [
    {
      kind: KIND_LIGHT,
      payload: makePayload(56, (dv) => {
        dv.setUint32(0, hashName('key-light'), true); dv.setUint32(4, 0, true);
        dv.setFloat32(20, -0.36, true); dv.setFloat32(24, -0.86, true); dv.setFloat32(28, -0.35, true);
        dv.setFloat32(32, 1, true); dv.setFloat32(36, 0.92, true); dv.setFloat32(40, 0.80, true);
        dv.setFloat32(44, 2.3, true); dv.setFloat32(48, 30, true);
      }),
    },
  ]);

  renderer.render({ stageBytes });
  const vpMixed = captured.get('shadow-vp-0');
  const frameU = captured.get('frame-uniforms');
  const frameU32 = new Uint32Array(frameU.buffer);
  // Point light is index 0, directional key light is index 1 -> explicit shadowIdx0 == 1, shadowIdx1 == 0xffffffff
  assert.equal(frameU32[60], 2);
  assert.equal(frameU32[61], 1);
  assert.equal(frameU32[62], 1);
  assert.equal(frameU32[63], 0xffffffff);
  // Verify AAA ambient/envIntensity tuning
  assert.ok(Math.abs(frameU[52] - 0.14) < 1e-5);
  assert.ok(Math.abs(frameU[53] - 0.17) < 1e-5);
  assert.ok(Math.abs(frameU[54] - 0.24) < 1e-5);
  assert.ok(Math.abs(frameU[55] - 0.78) < 1e-5);

  renderer.render({ stageBytes: stageDirOnly });
  const vpDirOnly = captured.get('shadow-vp-0');
  for (let i = 0; i < 16; i++) {
    assert.ok(Math.abs(vpMixed[i] - vpDirOnly[i]) < 1e-6, `shadowVP0[${i}] must match directional key light`);
  }
  // Confirm PBR_WGSL and FOUNDRY_STEEL_WGSL bind shadows via explicit lightCounts.z/w indices (never hardcoded 0u/1u).
  assert.ok(SHADERS.pbr.includes('i == uFrame.lightCounts.z') && SHADERS.pbr.includes('i == uFrame.lightCounts.w'));
  assert.ok(SHADERS.foundrySteel.includes('i == uFrame.lightCounts.z') && SHADERS.foundrySteel.includes('i == uFrame.lightCounts.w'));
  // Confirm PBR_WGSL uses cotangent normal-map derivatives
  assert.ok(SHADERS.pbr.includes('dpdx(in.worldPos)'));
  assert.ok(SHADERS.pbr.includes('dpdy(in.uv)'));
  assert.equal(renderer.getDiagnostics().frameCount, 2);

  // Zero-alloc visibleModels slot reuse: shrinking from 1 visible model to 0 must drop main-hdr draws.
  renderer.registerMesh('tmp-box', {
    vertexCount: 3,
    indexCount: 3,
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'pbr' },
  });
  const stageOne = buildKst1Frame(3, [{
    kind: KIND_MODEL,
    payload: makePayload(84, (dv) => {
      dv.setUint32(0, hashName('tmp-box'), true); dv.setUint32(4, 1, true);
      dv.setFloat32(32, 1, true); dv.setFloat32(36, 1, true); dv.setFloat32(40, 1, true); dv.setFloat32(44, 1, true);
    }),
  }]);
  const stageZero = buildKst1Frame(4, []);
  const d1 = { ...renderer.render({ stageBytes: stageOne }) };
  const d2 = { ...renderer.render({ stageBytes: stageZero }) };
  assert.equal(d1.activeModels, 1);
  assert.equal(d2.activeModels, 0);
  // 0 models: 1 ember + 3 bloom + 1 post + 1 fxaa = 6 draw calls (no stale reused visibleModels slot drawn!)
  assert.equal(d2.drawCalls, 6);
});

test('Wave 3: GPU compute embers, contactShadow ordering, and ContactInk instanced draws', async () => {
  const { device, context, log } = createMockGPU();
  const win = {};
  const mockCanvas = { width: 1280, height: 720, dataset: {} };
  const renderer = await createStageRenderer({
    canvas: mockCanvas,
    device,
    context,
    format: 'bgra8unorm',
    width: 1280,
    height: 720,
    targetWindow: win,
  });

  // Verify 256-ember storage buffer seeded once at init (256 * 32B = 8192B)
  assert.ok(log.writes.some((w) => w.label === 'ember-storage' && w.size === 256 * 32));

  const floorId = renderer.registerMesh('floor', {
    vertexCount: 3, indexCount: 3,
    positions: new Float32Array([-5, 0, -5, 5, 0, -5, 0, 0, 5]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'steel' },
  });
  const shadowId = renderer.registerMesh('contact-shadow-p1', {
    vertexCount: 4, indexCount: 6, castShadow: false,
    positions: new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]),
    indices: new Uint16Array([0, 2, 1, 0, 3, 2]),
    material: { kind: 'contactShadow', extra: 0.62 },
  });
  const vortexId = renderer.registerMesh('surge-vortex-p1', {
    vertexCount: 3, indexCount: 3, castShadow: false,
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 2, 0]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'surgeVortex' },
  });

  const mkM = (h) => makePayload(84, (dv) => {
    dv.setUint32(0, h, true); dv.setUint32(4, 1, true);
    dv.setFloat32(32, 1, true); dv.setFloat32(36, 1, true); dv.setFloat32(40, 1, true);
    dv.setFloat32(44, 0.65, true);
  });
  const stageBytes = buildKst1Frame(12, [
    { kind: KIND_MODEL, payload: mkM(floorId) },
    { kind: KIND_MODEL, payload: mkM(shadowId) },
    { kind: KIND_MODEL, payload: mkM(vortexId) },
  ]);

  const contactInks = new Float32Array(3 * SHADER_STRIDES.CONTACT_INK_FLOATS);
  // Sprite 0: hit slash motif 0
  contactInks.set([0, 1.2, 0, 120, 1, 0.9, 0.4, 1, 0, 0, 0, 0], 0);
  // Sprite 1: guard ring motif 1
  contactInks.set([0.4, 1.1, 0, 96, 0.4, 0.85, 1, 0.9, 1, 0, 0, 0], 12);
  // Sprite 2: surge diamond motif 5
  contactInks.set([-0.2, 1.0, 0, 140, 1, 0.5, 0.15, 0.95, 5, 0, 0, 0], 24);

  const diag = renderer.render({
    stageBytes,
    decals: new Float32Array(8),
    contactInks,
    emberHeat: 0.82,
    dt: 1 / 60,
  });

  // Compute pass ran with 4 workgroups (64 * 4 = 256)
  assert.equal(log.computePasses.length, 1);
  assert.deepEqual(log.computePasses[0].pipelines, ['pipe-ember-compute']);
  assert.deepEqual(log.computePasses[0].dispatches, [[4, 1, 1]]);

  // Verify exact main-hdr draw ordering: steel -> decal -> contactShadow -> surgeVortex -> ember -> contactInk
  const mainPass = log.passes.find((p) => p.label === 'main-hdr');
  assert.deepEqual(mainPass.pipelines, [
    'pipe-steel',
    'pipe-decal',
    'pipe-contact-shadow',
    'pipe-surge-vortex',
    'pipe-ember-render',
    'pipe-contact-ink',
  ]);
  // Ember draw has 256 instances; ContactInk draw has 3 instances
  assert.equal(mainPass.draws[4].instCount, 256);
  assert.equal(mainPass.draws[5].instCount, 3);

  assert.equal(diag.activeContactInks, 3);
  assert.equal(diag.computeEmbers, 256);
  assert.equal(mockCanvas.dataset.shimuActiveContactInks, '3');
  assert.equal(mockCanvas.dataset.shimuComputeEmbers, '256');
});

test('Hardening: KTX2 validation, NaN/camera guards, resource disposal, and clamped draw counts', async () => {
  // 1. VkFormat 109 (R32G32B32A32_SFLOAT) -> rgba32float; 122 (B10G11R11) rejected.
  assert.deepEqual(vkFormatToWebGPU(109), { format: 'rgba32float', bytesPerPixel: 16 });
  assert.throws(() => vkFormatToWebGPU(122));

  // Build valid 2x2 rgba8unorm raw KTX2 (16 bytes payload at offset 104).
  const validKtx = new Uint8Array(120);
  validKtx.set([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const kdv = new DataView(validKtx.buffer);
  kdv.setUint32(12, 37, true); // rgba8unorm
  kdv.setUint32(16, 1, true);
  kdv.setUint32(20, 2, true); // width
  kdv.setUint32(24, 2, true); // height
  kdv.setUint32(28, 1, true);
  kdv.setUint32(32, 1, true);
  kdv.setUint32(36, 1, true);
  kdv.setUint32(40, 1, true);
  kdv.setUint32(44, 0, true); // raw
  kdv.setBigUint64(80, 104n, true);
  kdv.setBigUint64(88, 16n, true);
  kdv.setBigUint64(96, 16n, true);
  const okKtx = await decodeKtx2(validKtx);
  assert.equal(okKtx.mips[0].byteLength, 16);

  // Truncated mip rejected.
  await assert.rejects(() => decodeKtx2(validKtx.subarray(0, 119)));
  // Mismatched uncompressedByteLength rejected.
  const badUncomp = validKtx.slice();
  new DataView(badUncomp.buffer).setBigUint64(96, 15n, true);
  await assert.rejects(() => decodeKtx2(badUncomp));
  // Unsafe BigUint64 offset rejected.
  const hugeOff = validKtx.slice();
  new DataView(hugeOff.buffer).setBigUint64(80, BigInt(Number.MAX_SAFE_INTEGER) + 1n, true);
  assert.throws(() => parseKtx2Header(hugeOff));

  // 2. Empty/NaN uniforms and degenerate cameras rejected.
  assert.ok(decodeStageFrame(buildKst1Frame(1, [{
    kind: KIND_UNIFORMS,
    payload: makePayload(8, (dv) => { dv.setUint32(0, 0, true); dv.setUint32(4, 1, true); }),
  }])).error);
  assert.ok(decodeStageFrame(buildKst1Frame(1, [{
    kind: KIND_UNIFORMS,
    payload: makePayload(12, (dv) => { dv.setUint32(0, 0, true); dv.setUint32(4, 1, true); dv.setFloat32(8, NaN, true); }),
  }])).error);
  assert.ok(decodeStageFrame(buildKst1Frame(1, [{
    kind: KIND_CAMERA,
    payload: makePayload(36, (dv) => {
      dv.setFloat32(0, 0, true); dv.setFloat32(4, 0, true); dv.setFloat32(8, 0, true);
      dv.setFloat32(12, 0, true); dv.setFloat32(16, 0, true); dv.setFloat32(20, 0, true);
      dv.setFloat32(24, 45, true); dv.setFloat32(28, 0.1, true); dv.setFloat32(32, 100, true);
    }),
  }])).error);
  assert.ok(decodeStageFrame(buildKst1Frame(1, [{
    kind: KIND_CAMERA,
    payload: makePayload(36, (dv) => {
      dv.setFloat32(8, 5, true); dv.setFloat32(24, 45, true);
      dv.setFloat32(28, 1, true); dv.setFloat32(32, 1, true);
    }),
  }])).error);

  // 3. Exact buffer/texture destruction on unregisterMesh + dispose + listener detach.
  const { device, context, log } = createMockGPU();
  const renderer = await createStageRenderer({ device, context, format: 'bgra8unorm', width: 320, height: 180, targetWindow: {} });
  const beforeMeshBufs = log.buffers.length;
  const id = renderer.registerMesh('leak-check', {
    vertexCount: 3, indexCount: 3,
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'pbr' },
  });
  const meshBufs = log.buffers.slice(beforeMeshBufs);
  assert.ok(meshBufs.length > 0);
  renderer.unregisterMesh(id);
  assert.ok(meshBufs.every((b) => b.destroyed), 'unregisterMesh must destroy every mesh buffer');

  // Clamped draw counts: only 2 complete particle rows supplied, request 999 -> draw 2 instances.
  const diag = renderer.render({
    stageBytes: buildKst1Frame(5, []),
    particles: new Float32Array(2 * SHADER_STRIDES.PARTICLE_FLOATS),
    particleCount: 999,
    ribbons: new Float32Array(SHADER_STRIDES.RIBBON_VERT_FLOATS),
    ribbonVertexCount: 99,
  });
  assert.equal(diag.activeParticles, 2);
  assert.equal(diag.activeRibbonVerts, 1);

  // NaN uniform override throws before mutating state.
  assert.throws(() => renderer.render({
    stageBytes: buildKst1Frame(6, []),
    uniformOverrides: { bad: [1, NaN, 3] },
  }));

  // Replacing IBL texture destroys previous custom texture, dispose destroys every buffer & texture.
  await renderer.uploadKtx2('brdf', loadOrBuildKtx2Fixtures().brdf);
  const firstBrdf = log.textures.at(-1);
  await renderer.uploadKtx2('brdf', loadOrBuildKtx2Fixtures().brdf);
  assert.equal(firstBrdf.destroyed, true, 'replacing IBL texture must destroy prior custom texture');

  renderer.dispose();
  assert.equal(log.removedListeners, 1, 'dispose must detach uncapturederror listener');
  assert.ok(log.buffers.every((b) => b.destroyed), 'dispose must destroy every buffer');
  assert.ok(log.textures.every((t) => t.destroyed), 'dispose must destroy every texture');
});

test('Hardening round 2: KTX2 high-bit width & zero faces, uniform aliasing, surge/f32/fov, tex replace & Float64Array', async () => {
  // 1. KTX2 high-bit width (2^31) and faceCount === 0 rejected.
  const badKtx = new Uint8Array(120);
  badKtx.set([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const bdv = new DataView(badKtx.buffer);
  bdv.setUint32(12, 37, true);
  bdv.setUint32(16, 1, true);
  bdv.setUint32(20, 2147483648, true); // 2^31
  bdv.setUint32(24, 1, true);
  bdv.setUint32(28, 1, true);
  bdv.setUint32(32, 1, true);
  bdv.setUint32(36, 1, true);
  bdv.setUint32(40, 1, true);
  bdv.setUint32(44, 0, true);
  bdv.setBigUint64(80, 104n, true);
  bdv.setBigUint64(88, 4n, true);
  bdv.setBigUint64(96, 4n, true);
  await assert.rejects(() => decodeKtx2(badKtx));
  bdv.setUint32(20, 1, true);
  bdv.setUint32(36, 0, true); // zero faces
  assert.throws(() => parseKtx2Header(badKtx));

  // 2. Tiny FOV and near/far projection overflow rejected.
  assert.ok(decodeStageFrame(buildKst1Frame(1, [{
    kind: KIND_CAMERA,
    payload: makePayload(36, (dv) => {
      dv.setFloat32(8, 5, true); dv.setFloat32(24, 1e-38, true);
      dv.setFloat32(28, 0.1, true); dv.setFloat32(32, 100, true);
    }),
  }])).error);
  assert.ok(decodeStageFrame(buildKst1Frame(1, [{
    kind: KIND_CAMERA,
    payload: makePayload(36, (dv) => {
      dv.setFloat32(8, 5, true); dv.setFloat32(24, 45, true);
      dv.setFloat32(28, 1e38, true); dv.setFloat32(32, 1.1e38, true);
    }),
  }])).error);

  const { device, context, log } = createMockGPU();
  const captured = new Map();
  const origWrite = device.queue.writeBuffer;
  device.queue.writeBuffer = (buf, offset, data, dataOffset, size) => {
    if ((size & 3) === 0 && buf.label.endsWith('-u')) {
      captured.set(buf.label, new Float32Array(data.slice(dataOffset, dataOffset + size)));
    }
    origWrite(buf, offset, data, dataOffset, size);
  };
  const renderer = await createStageRenderer({ device, context, format: 'bgra8unorm', width: 320, height: 180, targetWindow: {} });

  // 3. Retained object uniforms A and B must NOT alias pooled decoder slots.
  const idA = renderer.registerMesh('obj-a', {
    vertexCount: 3, indexCount: 3,
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'surgeVortex' },
  });
  const idB = renderer.registerMesh('obj-b', {
    vertexCount: 3, indexCount: 3,
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'surgeVortex' },
  });
  const mkModel = (id) => ({
    kind: KIND_MODEL,
    payload: makePayload(84, (dv) => {
      dv.setUint32(0, id, true); dv.setUint32(4, 1, true);
      dv.setFloat32(32, 1, true); dv.setFloat32(36, 1, true); dv.setFloat32(40, 1, true); dv.setFloat32(44, 1, true);
    }),
  });
  const mkUniform = (id, r, g, b) => ({
    kind: KIND_UNIFORMS,
    payload: makePayload(8 + 12, (dv) => {
      dv.setUint32(0, 0, true); dv.setUint32(4, id, true);
      dv.setFloat32(8, r, true); dv.setFloat32(12, g, true); dv.setFloat32(16, b, true);
    }),
  });
  renderer.render({ stageBytes: buildKst1Frame(1, [mkModel(idA), mkUniform(idA, 0.2, 0.4, 0.6)]) });
  renderer.render({ stageBytes: buildKst1Frame(2, [mkModel(idA), mkModel(idB), mkUniform(idB, 0.9, 0.1, 0.3)]) });
  const uA = captured.get(`mesh-${idA}-0-u`);
  assert.ok(Math.abs(uA[52] - 0.2) < 1e-5 && Math.abs(uA[53] - 0.4) < 1e-5 && Math.abs(uA[54] - 0.6) < 1e-5, 'obj-a uniform must not be overwritten by obj-b');

  // 4. 1-float surge override and 1e100 f32-overflow override rejected BEFORE mutating retained state.
  assert.throws(() => renderer.render({
    stageBytes: buildKst1Frame(3, [mkModel(idA)]),
    uniformOverrides: { 'obj-a': [0.5] },
  }));
  // Subsequent valid frame without overrides must still succeed (no poisoned retained override).
  assert.doesNotThrow(() => renderer.render({ stageBytes: buildKst1Frame(30, [mkModel(idA)]) }));
  assert.throws(() => renderer.render({
    stageBytes: buildKst1Frame(4, [mkModel(idA)]),
    uniformOverrides: { 'obj-a': [1e100, 0, 0] },
  }));

  // 5. Texture replacement rebuilds live mesh bind group (both string-key and direct-record refs) before destroying old texture.
  const texData = { width: 1, height: 1, data: new Uint8Array([255, 0, 0, 255]) };
  const firstRec = await renderer.uploadTexture('shared-albedo', texData);
  const firstTex = log.textures.at(-1);
  renderer.registerMesh('textured-obj', {
    vertexCount: 3, indexCount: 3,
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'pbr', baseTex: 'shared-albedo' },
  });
  renderer.registerMesh('textured-record-obj', {
    vertexCount: 3, indexCount: 3,
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'pbr', baseTex: firstRec },
  });
  const bgBefore = log.bindGroups.length;
  await renderer.uploadTexture('shared-albedo', texData);
  assert.ok(log.bindGroups.length >= bgBefore + 2, 'replacing texture must rebuild both string-key and direct-record mesh bind groups');
  assert.equal(firstTex.destroyed, true);

  // 6. NaN dt / emberHeat / contactInks rejected; Float64Array safely converted within 3072B cap.
  assert.throws(() => renderer.render({ stageBytes: buildKst1Frame(5, []), dt: NaN }));
  assert.throws(() => renderer.render({ stageBytes: buildKst1Frame(6, []), emberHeat: NaN }));
  const badInk = new Float32Array(12);
  badInk[4] = NaN;
  assert.throws(() => renderer.render({ stageBytes: buildKst1Frame(7, []), contactInks: badInk }));
  const f64Ink = new Float64Array(12 * 64);
  const inkDiag = renderer.render({ stageBytes: buildKst1Frame(8, []), contactInks: f64Ink });
  assert.equal(inkDiag.activeContactInks, 64);
  assert.ok(log.writes.some((w) => w.label === 'contact-inks' && w.size === 3072));

  // Post-dispose uploadKtx2 bails cleanly without creating a GPU texture.
  const texCountBeforeDispose = log.textures.length;
  renderer.dispose();
  const pendingRes = await renderer.uploadKtx2('brdf', loadOrBuildKtx2Fixtures().brdf);
  assert.equal(pendingRes, null);
  assert.equal(log.textures.length, texCountBeforeDispose);
});

test('KIND_MORPH decodes 0..8 weights, rejects invalid payloads, and drives skinMeta.zw', async () => {
  assert.equal(KIND_MORPH, 9);
  assert.equal(MORPH_MAX_WEIGHTS, 8);
  assert.ok(SHADERS.pbr.includes('morphDissolve'));
  assert.ok(SHADERS.pbr.includes('morphPulse'));
  assert.ok(SHADERS.pbr.includes('bitcast<f32>(uModel.skinMeta.z)'));
  assert.ok(SHADERS.pbr.includes('bitcast<f32>(uModel.skinMeta.w)'));

  const id = hashName('fighter-p1');
  const mkMorph = (idHash, dissolve, weights) => ({
    kind: KIND_MORPH,
    payload: makePayload(12 + weights.length * 4, (dv) => {
      dv.setUint32(0, idHash, true);
      dv.setFloat32(4, dissolve, true);
      dv.setUint32(8, weights.length, true);
      weights.forEach((v, i) => dv.setFloat32(12 + i * 4, v, true));
    }),
  });

  // Valid 0, 4, and 8 weights
  const f = decodeStageFrame(buildKst1Frame(15, [
    mkMorph(id, 0.0, []),
    mkMorph(id + 1, 0.375, [0.1, 0.65, 0.2, 0.4]),
    mkMorph(id + 2, 1.0, [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]),
  ]));
  assert.equal(f.error, null);
  assert.equal(f.morphs.length, 3);
  assert.equal(f.morphs[0].weightCount, 0);
  assert.equal(f.morphs[1].weightCount, 4);
  assert.ok(Math.abs(f.morphs[1].dissolve - 0.375) < 1e-6);
  assert.ok(Math.abs(f.morphs[1].weights[1] - 0.65) < 1e-6);
  assert.equal(f.morphs[2].weightCount, 8);
  assert.ok(Math.abs(f.morphs[2].weights[7] - 0.8) < 1e-6);

  // Reject >8 weights, mismatched count, truncated payload, and non-finite floats
  assert.ok(decodeStageFrame(buildKst1Frame(1, [mkMorph(id, 0.5, new Array(9).fill(0.1))])).error);
  const mismatched = buildKst1Frame(1, [mkMorph(id, 0.5, [0.1, 0.2])]);
  new DataView(mismatched.buffer).setUint32(16 + 4 + 8, 3, true);
  assert.ok(decodeStageFrame(mismatched).error);
  const truncated = buildKst1Frame(1, [{ kind: KIND_MORPH, payload: makePayload(8, () => {}) }]);
  assert.ok(decodeStageFrame(truncated).error);
  assert.ok(decodeStageFrame(buildKst1Frame(1, [mkMorph(id, NaN, [])])).error);
  assert.ok(decodeStageFrame(buildKst1Frame(1, [mkMorph(id, 0.2, [Infinity])])).error);

  // Renderer applies KIND_MORPH into ModelUniforms.skinMeta.zw (float[50]/float[51], bytes 200/204)
  const { device, context } = createMockGPU();
  const captured = new Map();
  const origWrite = device.queue.writeBuffer;
  device.queue.writeBuffer = (buf, offset, data, dataOffset, size) => {
    if (buf.label.endsWith('-u')) {
      captured.set(buf.label, new Float32Array(data.slice(dataOffset, dataOffset + size)));
    }
    origWrite(buf, offset, data, dataOffset, size);
  };
  const win = {};
  const mockCanvas = { width: 320, height: 180, dataset: {} };
  const renderer = await createStageRenderer({
    canvas: mockCanvas, device, context, format: 'bgra8unorm', width: 320, height: 180, targetWindow: win,
  });
  const meshId = renderer.registerMesh('fighter-p1', {
    vertexCount: 3, indexCount: 3, skinned: true, castShadow: true,
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1]),
    joints: new Uint8Array(12),
    jointsComponentType: 5121,
    weights: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
    indices: new Uint16Array([0, 1, 2]),
    material: { kind: 'pbr' },
  });
  const mkModel = {
    kind: KIND_MODEL,
    payload: makePayload(84, (dv) => {
      dv.setUint32(0, meshId, true); dv.setUint32(4, 1, true);
      dv.setFloat32(32, 1, true); dv.setFloat32(36, 1, true); dv.setFloat32(40, 1, true);
      dv.setFloat32(44, 1, true);
    }),
  };

  const d1 = renderer.render({
    stageBytes: buildKst1Frame(1, [mkModel, mkMorph(meshId, 0.42, [0.15, 0.85, 0.3])]),
  });
  assert.equal(d1.activeMorphs, 1);
  assert.equal(win.__shimuStage.activeMorphs, 1);
  assert.equal(mockCanvas.dataset.shimuActiveMorphs, '1');
  const u1 = captured.get(`mesh-${meshId}-0-u`);
  assert.ok(u1);
  assert.ok(Math.abs(u1[50] - 0.42) < 1e-5, 'skinMeta.z must hold morphDissolve');
  assert.ok(Math.abs(u1[51] - 0.85) < 1e-5, 'skinMeta.w must hold max morph weight pulse');

  // Next frame without KIND_MORPH resets activeMorphs and skinMeta.zw to 0.
  const d2 = renderer.render({ stageBytes: buildKst1Frame(2, [mkModel]) });
  assert.equal(d2.activeMorphs, 0);
  assert.equal(mockCanvas.dataset.shimuActiveMorphs, '0');
  const u2 = captured.get(`mesh-${meshId}-0-u`);
  assert.equal(u2[50], 0);
  assert.equal(u2[51], 0);
});

test('procedural cubemap rounds the negative Z green channel up across a half-float exponent', () => {
  const mip = generateProceduralFoundryCubeMip(1, 1);
  // At the centre of -Z, ambient + rim + furnace green is 0.4999101.
  const green = new Uint16Array(mip.buffer, mip.byteOffset)[5 * 4 + 1];
  assert.equal(green, 0x3800); // 0.5
});

test('Wave 8: KIND_ATMOSPHERE decode/wiring, procedural IBL fallback, Vogel shadows & AgX Punch', async () => {
  assert.equal(KIND_ATMOSPHERE, 10);
  assert.equal(ATMOSPHERE_SIZE, 40);

  // Shader feature checks
  assert.ok(SHADERS.pbr.includes('vogelDiskSample'), 'PBR_WGSL must use 9-tap Vogel-disk PCF');
  assert.ok(SHADERS.pbr.includes('fogHeightFalloff') && SHADERS.pbr.includes('fogStart'), 'PBR_WGSL must support height+depth fog');
  assert.ok(SHADERS.pbr.includes('sss') && SHADERS.pbr.includes('coatSpec'), 'PBR_WGSL must include SSS wrap & clearcoat sheen');
  assert.ok(SHADERS.post.includes('punchPow'), 'POST_WGSL must include AgX Punch highlight-preserving curve');

  // Procedural IBL generator dimensions
  const brdf = generateProceduralBrdfLut(32);
  assert.equal(brdf.byteLength, 32 * 32 * 4);
  const cube = generateProceduralFoundryCubeMip(16, 0.0);
  assert.equal(cube.byteLength, 16 * 16 * 6 * 8);

  // Valid KIND_ATMOSPHERE round-trip decode
  const mkAtm = (vals) => ({
    kind: KIND_ATMOSPHERE,
    payload: makePayload(40, (dv) => vals.forEach((v, i) => dv.setFloat32(i * 4, v, true))),
  });
  const okVals = [0.18, 0.21, 0.30, 0.92, 0.04, 0.06, 0.10, 0.055, 0.42, 3.25];
  const f = decodeStageFrame(buildKst1Frame(21, [mkAtm(okVals)]));
  assert.equal(f.error, null);
  assert.ok(f.atmosphere);
  assert.ok(Math.abs(f.atmosphere.ambientRgb[0] - 0.18) < 1e-6);
  assert.ok(Math.abs(f.atmosphere.envIntensity - 0.92) < 1e-6);
  assert.ok(Math.abs(f.atmosphere.fogDensity - 0.055) < 1e-6);
  assert.ok(Math.abs(f.atmosphere.fogHeightFalloff - 0.42) < 1e-6);
  assert.ok(Math.abs(f.atmosphere.fogStart - 3.25) < 1e-6);

  // Reject wrong length, non-finite float, negative density/intensity
  assert.ok(decodeStageFrame(buildKst1Frame(1, [{ kind: KIND_ATMOSPHERE, payload: makePayload(36, () => {}) }])).error);
  const badNan = [...okVals]; badNan[7] = NaN;
  assert.ok(decodeStageFrame(buildKst1Frame(1, [mkAtm(badNan)])).error);
  const badNeg = [...okVals]; badNeg[3] = -0.1;
  assert.ok(decodeStageFrame(buildKst1Frame(1, [mkAtm(badNeg)])).error);
  const badFall = [...okVals]; badFall[8] = -0.5;
  assert.ok(decodeStageFrame(buildKst1Frame(1, [mkAtm(badFall)])).error);

  // Renderer initializes procedural IBL textures & wires KIND_ATMOSPHERE into frame-uniforms
  const { device, context, log } = createMockGPU();
  const captured = new Map();
  const origWrite = device.queue.writeBuffer;
  device.queue.writeBuffer = (buf, offset, data, dataOffset, size) => {
    if (buf.label === 'frame-uniforms') {
      captured.set(buf.label, new Float32Array(data.slice(dataOffset, dataOffset + size)));
    }
    origWrite(buf, offset, data, dataOffset, size);
  };
  const renderer = await createStageRenderer({ device, context, format: 'bgra8unorm', width: 320, height: 180, targetWindow: {} });
  const brdfTex = log.textures.find((t) => t.label === 'brdf-procedural');
  const irrTex = log.textures.find((t) => t.label === 'irr-procedural');
  const radTex = log.textures.find((t) => t.label === 'rad-procedural');
  assert.ok(brdfTex && brdfTex.format === 'rg16float' && brdfTex.size[0] === 32 && brdfTex.size[1] === 32);
  assert.ok(irrTex && irrTex.format === 'rgba16float' && irrTex.size[0] === 16 && irrTex.size[2] === 6);
  assert.ok(radTex && radTex.format === 'rgba16float' && radTex.size[0] === 16 && radTex.mipLevelCount === 5);

  renderer.render({ stageBytes: buildKst1Frame(22, [mkAtm(okVals)]) });
  const fu = captured.get('frame-uniforms');
  assert.ok(fu);
  assert.ok(Math.abs(fu[52] - 0.18) < 1e-5);
  assert.ok(Math.abs(fu[55] - 0.92) < 1e-5);
  assert.ok(Math.abs(fu[56] - 0.04) < 1e-5);
  assert.ok(Math.abs(fu[59] - 0.055) < 1e-5);
  assert.ok(Math.abs(fu[77] - 0.42) < 1e-5, 'lights[0].extra.y must hold fogHeightFalloff');
  assert.ok(Math.abs(fu[78] - 3.25) < 1e-5, 'lights[0].extra.z must hold fogStart');

  // setIBL overrides procedural fallback cleanly
  const fixtures = loadOrBuildKtx2Fixtures();
  await renderer.setIBL({ brdf: fixtures.brdf, irradiance: fixtures.irradiance, radiance: fixtures.radiance });
  assert.ok(log.textures.some((t) => t.label === 'ibl-brdf'));
  assert.ok(log.textures.some((t) => t.label === 'ibl-irradiance'));
  assert.ok(log.textures.some((t) => t.label === 'ibl-radiance'));
  renderer.dispose();
});

test('Wave 11: arenaFloor pipeline, KIND_UNIFORMS floor packing, setFxaa toggle, resize & destroy', async () => {
  assert.equal(SHADER_STRIDES.FXAA_UNIFORM_BYTES, 32);
  assert.equal(SHADER_STRIDES.ARENA_FLOOR_UNIFORM_BYTES, 224);
  assert.ok(SHADERS.fxaaPost.includes('fn fs_fxaa') && SHADERS.fxaaPost.includes('fxaaLuma'));
  assert.ok(SHADERS.arenaFloor.includes('fn fs_arena_floor') && SHADERS.arenaFloor.includes('chevron'));

  const { device, context, log } = createMockGPU();
  const captured = new Map();
  const origWrite = device.queue.writeBuffer;
  device.queue.writeBuffer = (buf, offset, data, dataOffset, size) => {
    if ((size & 3) === 0 && (buf.label.endsWith('-u') || buf.label === 'fxaa-u')) {
      captured.set(buf.label, new Float32Array(data.slice(dataOffset, dataOffset + size)));
    }
    origWrite(buf, offset, data, dataOffset, size);
  };
  const win = {};
  const mockCanvas = { width: 1280, height: 720, dataset: {} };
  const renderer = await createStageRenderer({
    canvas: mockCanvas, device, context, format: 'bgra8unorm', width: 1280, height: 720, targetWindow: win,
  });

  // Confirm ZERO pipelines use layout: 'auto' (including pipe-arena-floor, pipe-post-ldr, pipe-fxaa).
  assert.equal(log.pipelines.some((p) => p.layout === 'auto'), false);
  assert.ok(log.pipelines.some((p) => p.label === 'pipe-arena-floor'));
  assert.ok(log.pipelines.some((p) => p.label === 'pipe-post-ldr'));
  assert.ok(log.pipelines.some((p) => p.label === 'pipe-fxaa'));

  const floorId = renderer.registerMesh('arena-floor', {
    vertexCount: 4, indexCount: 6, castShadow: false,
    positions: new Float32Array([-10, 0, -10, 10, 0, -10, 10, 0, 10, -10, 0, 10]),
    indices: new Uint16Array([0, 2, 1, 0, 3, 2]),
    material: { kind: 'arenaFloor', baseColor: [0.09, 0.11, 0.13], rimColor: [0.3, 0.65, 1.0] },
  });
  const floorVals = [8.5, 0.64, 0.92, 1.25, 2.5, 1.0, 0.42, 0.11, 1.0, 0.22, 0.05];
  const frame = buildKst1Frame(31, [
    {
      kind: KIND_MODEL,
      payload: makePayload(84, (dv) => {
        dv.setUint32(0, floorId, true); dv.setUint32(4, 1, true);
        dv.setFloat32(32, 1, true); dv.setFloat32(36, 1, true); dv.setFloat32(40, 1, true);
        dv.setFloat32(44, 1, true);
      }),
    },
    {
      kind: KIND_UNIFORMS,
      payload: makePayload(8 + floorVals.length * 4, (dv) => {
        dv.setUint32(0, 0, true); dv.setUint32(4, floorId, true);
        floorVals.forEach((v, i) => dv.setFloat32(8 + i * 4, v, true));
      }),
    },
  ]);

  const dOn = renderer.render({ stageBytes: frame });
  const dOnDraws = dOn.drawCalls;
  assert.equal(dOn.fxaaEnabled, true);
  assert.equal(mockCanvas.dataset.shimuFxaa, 'true');
  assert.ok(log.passes.some((p) => p.label === 'fxaa-post'));
  const fu = captured.get(`mesh-${floorId}-0-u`);
  assert.ok(fu);
  assert.ok(Math.abs(fu[32] - 8.5) < 1e-5, 'ringRadius');
  assert.ok(Math.abs(fu[33] - 0.64) < 1e-5, 'wetness');
  assert.ok(Math.abs(fu[34] - 0.92) < 1e-5, 'crackGlow');
  assert.ok(Math.abs(fu[35] - 1.25) < 1e-5, 'hazardPulse');
  assert.ok(Math.abs(fu[39] - 2.5) < 1e-5, 'time');
  assert.ok(Math.abs(fu[36] - 1.0) < 1e-5 && Math.abs(fu[37] - 0.42) < 1e-5 && Math.abs(fu[38] - 0.11) < 1e-5, 'furnaceGlow');
  assert.ok(Math.abs(fu[40] - 1.0) < 1e-5 && Math.abs(fu[41] - 0.22) < 1e-5 && Math.abs(fu[42] - 0.05) < 1e-5, 'hazardColor');
  const fxu = captured.get('fxaa-u');
  assert.ok(fxu && Math.abs(fxu[0] - 1 / 1280) < 1e-7 && Math.abs(fxu[1] - 1 / 720) < 1e-7);

  // Toggle FXAA off -> drops fxaa-post pass (-1 draw call)
  log.passes.length = 0;
  renderer.setFxaa(false);
  const dOff = renderer.render({ stageBytes: frame });
  assert.equal(dOff.fxaaEnabled, false);
  assert.equal(mockCanvas.dataset.shimuFxaa, 'false');
  assert.equal(dOff.drawCalls, dOnDraws - 1);
  assert.equal(log.passes.some((p) => p.label === 'fxaa-post'), false);

  // Resize recreates ldr-color; dispose destroys every texture & buffer
  const firstLdr = log.textures.find((t) => t.label === 'ldr-color');
  renderer.resize(640, 360);
  assert.equal(firstLdr.destroyed, true, 'resize must destroy old ldr-color');
  renderer.setFxaa(true);
  renderer.render({ stageBytes: frame });
  const fxuResized = captured.get('fxaa-u');
  assert.ok(Math.abs(fxuResized[0] - 1 / 640) < 1e-7 && Math.abs(fxuResized[1] - 1 / 360) < 1e-7);

  const plainId = renderer.registerMesh('plain-floor', {
    vertexCount: 3, positions: new Float32Array(9), material: { kind: 'arenaFloor' },
  });
  renderer.render({ stageBytes: buildKst1Frame(32, [{
    kind: KIND_MODEL,
    payload: makePayload(84, (dv) => {
      dv.setUint32(0, plainId, true); dv.setUint32(4, 1, true);
      for (const offset of [32, 36, 40, 44]) dv.setFloat32(offset, 1, true);
    }),
  }]) });
  const plain = captured.get(`mesh-${plainId}-0-u`);
  assert.equal(plain[33], Math.fround(0.42));
  assert.deepEqual(plain.slice(44, 47), new Float32Array([0.085, 0.105, 0.120]));
  assert.deepEqual(plain.slice(52, 55), new Float32Array([0.32, 0.66, 1.0]));
  assert.match(SHADERS.arenaFloor, /for .*i < lCount;/);
  renderer.dispose();
  assert.ok(log.textures.every((t) => t.destroyed), 'dispose must destroy every texture incl. ldr-color');
  assert.ok(log.buffers.every((b) => b.destroyed), 'dispose must destroy every buffer incl. fxaa-u');
});

test('All 15 WGSL shader modules pass real naga validation', { skip: !NAGA_BIN }, () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shimu-naga-'));
  try {
    for (const [name, code] of Object.entries(SHADERS)) {
      const fp = path.join(tmpDir, `${name}.wgsl`);
      fs.writeFileSync(fp, code, 'utf8');
      execFileSync(NAGA_BIN, [fp], { stdio: 'pipe' });
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Selena shader parity tokens, PBR morph discard, SurgeVortex alpha clamp, and morph pool reuse', () => {
  const checks = [
    ['post', ['fs_post', 'agxTonemap', 'shockCenter', 'beastPulse', 'speedLines', 'impactFlash', 'heatTime']],
    ['pbr', ['fs_main', 'morphDissolve', 'morphPulse', 'discard;']],
    ['surgeVfx', ['fs_surge_vortex', 'fs_surge_ring', 'fs_furnace_shaft', '0.56']],
    ['contactShadow', ['vs_contact_shadow', 'fs_contact_shadow']],
    ['contactInk', ['vs_contact_ink', 'fs_contact_ink']],
    ['emberCompute', ['simulateEmbers', '@workgroup_size(64)']],
    ['emberRender', ['vs_ember', 'fs_ember']],
  ];
  for (const [key, tokens] of checks) {
    assert.ok(SHADERS[key], `missing SHADERS.${key}`);
    for (const t of tokens) {
      assert.ok(SHADERS[key].includes(t), `SHADERS.${key} missing ${t}`);
    }
  }
  const vfxSelPath = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../scene3d/shaders/vfx_selena.sel');
  const vfxSel = fs.readFileSync(vfxSelPath, 'utf8');
  assert.ok(vfxSel.includes('vFade * intensity, 0.0, 0.56)'), 'vfx_selena.sel SurgeVortex alpha clamp must match shaders.mjs (0.56)');

  // Alternating morph weight counts 4/8/4/8/4 must reuse the backing Float32Array (grow-only pool).
  const mkM = (idHash, dissolve, weights) => ({
    kind: KIND_MORPH,
    payload: makePayload(12 + weights.length * 4, (dv) => {
      dv.setUint32(0, idHash, true);
      dv.setFloat32(4, dissolve, true);
      dv.setUint32(8, weights.length, true);
      weights.forEach((w, i) => dv.setFloat32(12 + i * 4, w, true));
    }),
  });
  let frame;
  const refs = [];
  for (const n of [4, 8, 4, 8, 4]) {
    const bytes = buildKst1Frame(1, [mkM(1, 0.25, new Array(n).fill(0.5))]);
    frame = decodeStageFrame(bytes, frame);
    assert.equal(frame.error, null);
    assert.equal(frame.morphs[0].weightCount, n);
    refs.push(frame.morphs[0].weights);
  }
  assert.strictEqual(refs[1], refs[2]);
  assert.strictEqual(refs[2], refs[3]);
  assert.strictEqual(refs[3], refs[4]);
});
