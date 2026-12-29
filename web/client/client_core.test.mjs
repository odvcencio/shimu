import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import {
  WASM_PAGE_BYTES,
  hashName,
  loadWasmModule,
  loadWasmModules,
  createWasmArena,
} from './wasm_arena.mjs';

import {
  STAGE_MAGIC,
  STAGE_VERSION,
  STAGE_HEADER_SIZE,
  COMMAND_HEADER_SIZE,
  MODEL_SIZE,
  KST1Writer,
  appendModelKST1,
  patchPostFxKST1,
  patchAtmosphereKST1,
} from './kst1.mjs';

import {
  hashName as stageHashName,
  decodeStageFrame,
} from '../scene3d/gpu.mjs';
import { hashId as kdbHashId } from '../kdb/kdb.js';

// Minimal valid WebAssembly module exporting add(i32, i32) -> i32.
const ADD_WASM = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, // magic + version
  0x01, 0x07, 0x01, 0x60, 0x02, 0x7f, 0x7f, 0x01, 0x7f, // type: (i32,i32)->i32
  0x03, 0x02, 0x01, 0x00, // function section
  0x07, 0x07, 0x01, 0x03, 0x61, 0x64, 0x64, 0x00, 0x00, // export "add"
  0x0a, 0x09, 0x01, 0x07, 0x00, 0x20, 0x00, 0x20, 0x01, 0x6a, 0x0b, // body: local.get 0 + local.get 1
]);

test('hashName matches scene3d/gpu and web/kdb FNV-1a-32', () => {
  const samples = ['', 'camera', 'hero_rig', 'main_light', 'stage/prop-01', 'café'];
  for (const s of samples) {
    const h = hashName(s);
    assert.equal(h, stageHashName(s), `mismatch vs gpu.hashName for "${s}"`);
    assert.equal(h, kdbHashId(s), `mismatch vs kdb.hashId for "${s}"`);
  }
  assert.equal(hashName(0xdeadbeef), 0xdeadbeef);
  assert.equal(hashName(new Uint8Array([0x61, 0x62, 0x63])), hashName('abc'));
});

test('createWasmArena aligns, avoids overlap, and grows memory exactly once', () => {
  const memory = new WebAssembly.Memory({ initial: 1 });
  let growCalls = 0;
  const origGrow = memory.grow.bind(memory);
  memory.grow = (delta) => {
    growCalls += 1;
    return origGrow(delta);
  };

  const region = createWasmArena(memory, {
    raw: { bytes: 13, align: 16 },
    idx: { type: 'u16', count: 5 },
    flags: { type: 'u8', count: 3, align: 1 },
    counts: { type: 'u32', count: 4 },
    offsets: { type: 'i32', count: 2 },
    verts: { type: 'f32', count: 20000, align: 32 },
    doubles: { type: 'f64', count: 4 },
  });

  assert.equal(growCalls, 1, 'expected exactly one upfront memory.grow');
  assert.equal(region.pages, Math.ceil((region.base + region.totalBytes - WASM_PAGE_BYTES) / WASM_PAGE_BYTES));
  assert.equal(region.base % 32, 0);
  assert.equal(region.ptrs.raw % 16, 0);
  assert.equal(region.ptrs.idx % 2, 0);
  assert.equal(region.ptrs.counts % 4, 0);
  assert.equal(region.ptrs.offsets % 4, 0);
  assert.equal(region.ptrs.verts % 32, 0);
  assert.equal(region.ptrs.doubles % 8, 0);

  // Verify non-overlapping ranges and live, non-detached views.
  const ranges = Object.keys(region.ptrs)
    .map((k) => [k, region.ptrs[k], region.ptrs[k] + region.sizes[k]])
    .sort((a, b) => a[1] - b[1]);
  for (let i = 1; i < ranges.length; i++) {
    assert.ok(ranges[i][1] >= ranges[i - 1][2], `${ranges[i][0]} overlaps ${ranges[i - 1][0]}`);
  }

  region.views.raw[0] = 0xab;
  region.views.idx[0] = 1024;
  region.views.counts[0] = 99;
  region.views.offsets[0] = -42;
  region.views.verts[19999] = 3.25;
  region.views.doubles[3] = 1.5;

  assert.equal(region.dataView('raw').getUint8(0), 0xab);
  assert.equal(region.dataView('idx').getUint16(0, true), 1024);
  assert.equal(region.dataView('counts').getUint32(0, true), 99);
  assert.equal(region.dataView('offsets').getInt32(0, true), -42);
  assert.equal(region.dataView('verts').getFloat32(19999 * 4, true), 3.25);
  assert.equal(region.dataView('doubles').getFloat64(3 * 8, true), 1.5);
  assert.throws(() => region.dataView('missing'), RangeError);
  assert.throws(() => createWasmArena(memory, { bad: { type: 'f32', count: 4, align: 2 } }), RangeError);
  assert.throws(() => createWasmArena(memory, { bad: { bytes: -1 } }), RangeError);
});

test('loadWasmModule and loadWasmModules load real WASM bytes in parallel', async () => {
  const single = await loadWasmModule(ADD_WASM);
  assert.equal(single.add(19, 23), 42);

  const compiled = await WebAssembly.compile(ADD_WASM);
  const loaded = await loadWasmModules({
    raw: ADD_WASM,
    buf: ADD_WASM.buffer.slice(0),
    desc: { source: compiled, imports: {} },
  });
  assert.equal(loaded.raw.add(1, 2), 3);
  assert.equal(loaded.buf.add(5, 7), 12);
  assert.equal(loaded.desc.add(10, 32), 42);
});

test('KST1Writer round-trips all 10 commands through decodeStageFrame', () => {
  const backing = new Uint8Array(2048);
  const w = new KST1Writer(backing);

  assert.equal(w.begin(1234), true);
  assert.equal(w.camera({ pos: [0, 3, 9], target: [0, 1, 0], fov: 45, near: 0.1, far: 120 }), true);
  assert.equal(w.model({
    id: 'prop_alpha',
    visible: true,
    pos: [1, 2, 3],
    rot: [0.1, 0.2, 0.3],
    scale: [1, 1.5, 1],
    opacity: 0.875,
    clipA: 2,
    timeA: 1.25,
    loopA: true,
    clipB: 3,
    timeB: 0.5,
    loopB: false,
    blend: 0.25,
    hitstopX: 0.05,
  }), true);
  assert.equal(w.light({
    id: 'key_light',
    kind: 0,
    pos: [4, 8, 6],
    dir: [-0.4, -0.8, -0.5],
    rgb: [1, 0.9, 0.8],
    intensity: 2.5,
    range: 30,
    cone: 0.75,
  }), true);
  assert.equal(w.uniforms(0, 'prop_alpha', [0.5, 1.0, 2.0]), true);
  assert.equal(w.ribbon('trail_0', 0.25, [1, 0.5, 0.25, 0.9], [0, 0, 0, 1, 0.5, 0, 2, 1, 0]), true);
  assert.equal(w.burst({
    kind: 2,
    count: 24,
    additive: true,
    pos: [0, 0.5, 0],
    radius: 1.2,
    life: 0.8,
    scatter: 0.3,
    wind: [0.1, 0.2, 0.0],
    gravity: -2.0,
    orbit: 0.5,
    size0: 0.1,
    size1: 0.4,
    col0: [1, 0.8, 0.2],
    col1: [0.8, 0.2, 0.1],
  }), true);
  assert.equal(w.decal({ frame: 3, x: 1.5, y: 0.05, z: -0.5, size: 1.25, rot: 0.75, opacity: 0.6 }), true);
  assert.equal(w.postfx({
    bloomThresh: 0.85,
    bloomStrength: 0.45,
    exposure: 1.1,
    contrast: 1.15,
    saturation: 1.1,
    vignette: 0.25,
  }), true);
  assert.equal(w.morph('prop_alpha', 0.3, [0.25, 0.75]), true);
  assert.equal(w.atmosphere({
    ambientRgb: [0.1, 0.12, 0.18],
    envIntensity: 0.75,
    fogRgb: [0.02, 0.04, 0.08],
    fogDensity: 0.03,
    fogHeightFalloff: 0.2,
    fogStart: 4.0,
  }), true);

  const frameLen = w.finish();
  assert.ok(frameLen > STAGE_HEADER_SIZE);
  assert.equal(w.opCount, 10);

  const dv = new DataView(backing.buffer);
  assert.equal(dv.getUint32(0, true), STAGE_MAGIC);
  assert.equal(dv.getUint16(4, true), STAGE_VERSION);
  assert.equal(dv.getUint32(8, true), 1234);
  assert.equal(dv.getUint16(12, true), 10);
  // These ten commands encoded by scene3d/stage/stage.kd for wasm32.
  assert.equal(w.subarray().byteLength, 516);
  assert.equal(createHash('sha256').update(w.subarray()).digest('hex'),
    'fa4b2ebe31b20366d52e70db3a026c6ccca37c1c9e1036d05a2c3dbe1de8ada0');

  const decoded = decodeStageFrame(w.subarray());
  assert.equal(decoded.error, null);
  assert.equal(decoded.tick, 1234);
  assert.equal(decoded.opCount, 10);
  assert.deepEqual(decoded.camera.pos, [0, 3, 9]);
  assert.equal(decoded.camera.fov, 45);
  assert.equal(decoded.models.length, 1);
  assert.equal(decoded.models[0].idHash, hashName('prop_alpha'));
  assert.equal(decoded.models[0].visible, true);
  assert.equal(decoded.models[0].loopA, true);
  assert.equal(decoded.models[0].loopB, false);
  assert.equal(decoded.lights.length, 1);
  assert.equal(decoded.lights[0].intensity, 2.5);
  assert.equal(decoded.uniforms.length, 1);
  assert.deepEqual(Array.from(decoded.uniforms[0].values), [0.5, 1.0, 2.0]);
  assert.equal(decoded.ribbons.length, 1);
  assert.equal(decoded.ribbons[0].ptCount, 3);
  assert.equal(decoded.bursts.length, 1);
  assert.equal(decoded.bursts[0].additive, true);
  assert.equal(decoded.bursts[0].count, 24);
  assert.equal(decoded.decals.length, 1);
  assert.equal(decoded.decals[0].frame, 3);
  assert.ok(Math.abs(decoded.postfx.bloomThresh - 0.85) < 1e-6);
  assert.equal(decoded.morphs.length, 1);
  assert.equal(decoded.morphs[0].weightCount, 2);
  assert.ok(Math.abs(decoded.morphs[0].dissolve - 0.3) < 1e-6);
  assert.equal(decoded.atmosphere.envIntensity, 0.75);
  assert.equal(decoded.atmosphere.fogStart, 4.0);
});

test('KST1Writer rejects invalid values and overflow without corrupting buffer', () => {
  const buf = new Uint8Array(STAGE_HEADER_SIZE + COMMAND_HEADER_SIZE + MODEL_SIZE);
  const w = new KST1Writer(buf);
  assert.equal(w.begin(1), true);
  assert.equal(w.model({ id: 'fit', visible: 1 }), true);
  assert.equal(w.model({ id: 'overflow', visible: 1 }), false);
  assert.equal(w.failed, true);
  assert.equal(w.finish(), 0);

  // Validation rejects non-finite or out-of-range fields.
  const buf2 = new Uint8Array(256);
  w.reset(buf2);
  assert.equal(w.begin(2), true);
  assert.equal(w.light({ kind: 3, pos: [0, 0, 0], dir: [0, -1, 0], rgb: [1, 1, 1] }), false);
  assert.equal(w.finish(), 0);

  w.reset(buf2);
  assert.equal(w.begin(3), true);
  assert.equal(w.atmosphere({
    ambientRgb: [0.1, 0.1, 0.1],
    envIntensity: -0.1,
    fogRgb: [0, 0, 0],
    fogDensity: 0,
    fogHeightFalloff: 0,
    fogStart: 0,
  }), false);
  assert.equal(w.finish(), 0);
});

test('appendModelKST1, patchPostFxKST1, and patchAtmosphereKST1 mutate safely in-place', () => {
  const buf = new Uint8Array(512);
  const w = new KST1Writer(buf);
  assert.equal(w.begin(77), true);
  assert.equal(w.postfx({
    bloomThresh: 0.9,
    bloomStrength: 0.4,
    exposure: 1.0,
    contrast: 1.05,
    saturation: 1.0,
    vignette: 0.2,
  }), true);
  assert.equal(w.atmosphere({
    ambientRgb: [0.1, 0.1, 0.1],
    envIntensity: 0.5,
    fogRgb: [0.02, 0.02, 0.04],
    fogDensity: 0.02,
    fogHeightFalloff: 0.1,
    fogStart: 2.0,
  }), true);
  const len0 = w.finish();

  const len1 = appendModelKST1(buf, len0, {
    id: 'extra_prop',
    visible: 1,
    pos: [3, 0, -2],
    scale: [2, 2, 2],
  });
  assert.equal(len1, len0 + COMMAND_HEADER_SIZE + MODEL_SIZE);
  // Overflow rejection leaves frameLen & opCount intact.
  assert.equal(appendModelKST1(buf, len1, { id: 'no_fit' }, len1 + 10), 0);

  assert.equal(patchPostFxKST1(buf, len1, { bloomStrength: 0.75, contrast: 1.25 }), true);
  assert.equal(patchPostFxKST1(buf, len1, { exposure: Number.NaN }), false);
  assert.equal(patchAtmosphereKST1(buf, len1, { envIntensity: 0.9, fogRgb: [0.05, 0.06, 0.1] }), true);
  assert.equal(patchAtmosphereKST1(buf, len1, { fogDensity: -1 }), false);

  const decoded = decodeStageFrame(buf.subarray(0, len1));
  assert.equal(decoded.error, null);
  assert.equal(decoded.opCount, 3);
  assert.equal(decoded.models.length, 1);
  assert.equal(decoded.models[0].idHash, hashName('extra_prop'));
  assert.deepEqual(decoded.models[0].pos, [3, 0, -2]);
  assert.equal(decoded.postfx.bloomStrength, 0.75);
  assert.equal(decoded.postfx.contrast, 1.25);
  assert.ok(Math.abs(decoded.postfx.bloomThresh - 0.9) < 1e-6);
  assert.ok(Math.abs(decoded.atmosphere.envIntensity - 0.9) < 1e-6);
  assert.ok(Math.abs(decoded.atmosphere.fogRgb[2] - 0.1) < 1e-6);
  assert.ok(Math.abs(decoded.atmosphere.fogDensity - 0.02) < 1e-6);
});

test('SCB1 alignment and overflow match the Kuda planner before memory growth', () => {
  const memory = new WebAssembly.Memory({ initial: 0 });
  const plan = createWasmArena(memory, {
    a: { bytes: 13 }, b: { bytes: 100, align: 64 }, c: { type: 'u8', count: 65500 },
  });
  assert.deepEqual([plan.ptrs.a, plan.ptrs.b, plan.ptrs.c], [0, 64, 192]);
  assert.equal(plan.totalBytes, 65696);
  assert.equal(plan.pages, 2);
  assert.throws(() => createWasmArena(memory, { bad: { bytes: 0xffffffff } }), RangeError);
  assert.throws(() => createWasmArena(memory, { bad: { bytes: 8, align: 2 ** 32 } }), RangeError);
  assert.equal(memory.buffer.byteLength, 2 * WASM_PAGE_BYTES);
});

test('a malformed trailing command leaves every existing byte unchanged', () => {
  const buf = new Uint8Array(512);
  const w = new KST1Writer(buf);
  assert.ok(w.begin(2));
  assert.ok(w.postfx({ bloomThresh: 1, bloomStrength: 1, exposure: 1, contrast: 1, saturation: 1, vignette: 0 }));
  assert.ok(w.model({ id: 'test' }));
  const truncated = w.finish() - 4;
  const before = buf.slice();
  assert.equal(patchPostFxKST1(buf, truncated, { exposure: 2 }), false);
  assert.equal(appendModelKST1(buf, truncated, { id: 'tail' }), 0);
  assert.equal(patchAtmosphereKST1(buf, -1, { fogStart: 0 }), false);
  assert.deepEqual(buf, before);
});
