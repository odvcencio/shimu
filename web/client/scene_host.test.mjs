import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PRIM_DESC_BYTES,
  PRIM_FLAG_SKINNED,
  PRIM_FLAG_EMBEDDED_BASE_TEX,
  PRIM_FLAG_DOUBLE_SIDED,
  JOINT_PALETTE_BYTES,
  decodePrimDesc,
  createGltfBridge,
} from './gltf_bridge.mjs';
import { createSceneHost } from './scene_host.mjs';

function makePrimDescBytes(overrides = {}) {
  const buf = new Uint8Array(PRIM_DESC_BYTES);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, overrides.vertCount ?? 4, true);
  dv.setUint32(4, overrides.indexCount ?? 6, true);
  dv.setUint32(8, overrides.flags ?? (PRIM_FLAG_SKINNED | PRIM_FLAG_DOUBLE_SIDED | PRIM_FLAG_EMBEDDED_BASE_TEX), true);
  dv.setUint32(104, overrides.slotHash ?? 0x12345678, true);
  dv.setUint32(12, overrides.posPtr ?? 0, true);
  dv.setUint32(16, overrides.normPtr ?? 0, true);
  dv.setUint32(20, overrides.uvPtr ?? 0, true);
  dv.setUint32(32, overrides.idxPtr ?? 0, true);
  dv.setUint32(24, overrides.jointsPtr ?? 0, true);
  dv.setUint32(28, overrides.weightsPtr ?? 0, true);
  dv.setUint32(112, overrides.tangentPtr ?? 0, true);
  dv.setUint32(108, overrides.matKind ?? 2, true);
  dv.setFloat32(36, 0.5, true);
  dv.setFloat32(40, 0.25, true);
  dv.setFloat32(44, 0.75, true);
  dv.setFloat32(48, 1.0, true);
  dv.setFloat32(52, 0.8, true);
  dv.setFloat32(56, 0.35, true);
  dv.setFloat32(60, 0.1, true);
  dv.setFloat32(64, 0.2, true);
  dv.setFloat32(68, 0.3, true);
  dv.setFloat32(116, 1.25, true);
  dv.setUint32(72, overrides.baseTexPtr ?? 0, true);
  dv.setUint32(76, overrides.baseTexLen ?? 0, true);
  return buf;
}

test('decodePrimDesc unpacks 128-byte LE fields and rejects short buffers', () => {
  const bytes = makePrimDescBytes({ vertCount: 12, indexCount: 18, slotHash: 0xaabbccdd });
  const d = decodePrimDesc(bytes);
  assert.equal(d.vertCount, 12);
  assert.equal(d.indexCount, 18);
  assert.equal(d.slotHash, 0xaabbccdd);
  assert.equal(d.skinned, true);
  assert.equal(d.doubleSided, true);
  assert.equal(d.matKind, 2);
  assert.equal(d.baseColor[3], 1.0);
  assert.ok(Math.abs(d.metallic - 0.8) < 1e-6);
  assert.ok(Math.abs(d.normalScale - 1.25) < 1e-6);
  assert.throws(() => decodePrimDesc(new Uint8Array(64)), RangeError);
});

test('createGltfBridge grows memory once, caches bitmaps, evals skin, and disposes', async () => {
  const memory = new WebAssembly.Memory({ initial: 1 });
  let growCalls = 0;
  const origGrow = memory.grow.bind(memory);
  memory.grow = (pages) => {
    growCalls++;
    return origGrow(pages);
  };

  let bitmapCalls = 0;
  let closedBitmaps = 0;
  const registered = [];
  const evalCalls = [];

  const exports = {
    memory,
    gltf_asset_size: () => 256,
    gltf_load_and_pack: (glbPtr, glbLen, _assetPtr, slotHash, descPtr, _descCap) => {
      assert.equal(glbLen, 16);
      // Place fake PNG bytes right after GLB inside scratch region
      const texPtr = glbPtr + 64;
      new Uint8Array(memory.buffer, texPtr, 4).set([137, 80, 78, 71]);
      const prim = makePrimDescBytes({ slotHash, vertCount: 3, indexCount: 3, baseTexPtr: texPtr, baseTexLen: 4 });
      new Uint8Array(memory.buffer, descPtr, PRIM_DESC_BYTES).set(prim);
      return 1;
    },
    gltf_eval_skin: (assetPtr, clipA, timeA, loopA, clipB, timeB, loopB, blend, palPtr, palLen) => {
      evalCalls.push({ assetPtr, clipA, timeA, loopA, clipB, timeB, loopB, blend, palPtr, palLen });
      new Float32Array(memory.buffer, palPtr, 4).set([1, 2, 3, 4]);
      return 12;
    },
  };

  const bridge = createGltfBridge(exports, {
    registerMesh: (id, rec) => registered.push({ id, rec }),
  }, {
    slotCount: 2,
    maxPrims: 4,
    maxGlbBytes: 65536,
    fetchFn: async () => ({ ok: true, arrayBuffer: async () => new Uint8Array(16).buffer }),
    createImageBitmapFn: async () => {
      bitmapCalls++;
      return { close: () => { closedBitmaps++; } };
    },
    BlobCtor: class MockBlob { constructor(parts, opts) { this.parts = parts; this.opts = opts; } },
  });

  assert.equal(growCalls, 1);
  const loaded = await bridge.load(0, 0x9999, '/models/prop.glb', { castShadow: true, rimColor: [1, 0.5, 0.2], rimGain: 0.75 });
  assert.equal(loaded.primCount, 1);
  assert.equal(registered.length, 1);
  assert.equal(registered[0].rec.material.rimGain, 0.75);
  assert.equal(bitmapCalls, 1);

  const bones = bridge.evalSkin(0, 1, 0.25, true, 2, 0.1, false, 0.5);
  assert.equal(bones, 12);
  assert.equal(evalCalls[0].palLen, JOINT_PALETTE_BYTES);
  const pal = bridge.getPalette(0);
  assert.equal(pal[0], 1);
  assert.equal(pal[3], 4);

  bridge.dispose();
  assert.equal(closedBitmaps, 1);
});

test('createSceneHost handles input, resize, submitFrame routing, WS, and dispose', () => {
  const listeners = new Map();
  const win = {
    devicePixelRatio: 2,
    addEventListener: (k, fn) => listeners.set(`w:${k}`, fn),
    removeEventListener: (k) => listeners.delete(`w:${k}`),
  };
  const doc = {
    hidden: false,
    addEventListener: (k, fn) => listeners.set(`d:${k}`, fn),
    removeEventListener: (k) => listeners.delete(`d:${k}`),
  };
  const canvas = { clientWidth: 640, clientHeight: 360, width: 0, height: 0 };
  const root = { id: 'root' };
  const rendered = [];
  const kdbApplied = [];
  const audioOut = [];
  const wsEvents = [];
  let resized = null;
  let wsClosed = false;

  class MockWS {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      this.handlers = new Map();
    }
    addEventListener(k, fn) { this.handlers.set(k, fn); }
    removeEventListener(k) { this.handlers.delete(k); }
    send(data) { wsEvents.push(data); }
    close() { wsClosed = true; }
  }

  let resizeObsCb = null;
  class MockResizeObserver {
    constructor(cb) { resizeObsCb = cb; }
    observe() {}
    disconnect() { resizeObsCb = null; }
  }

  const host = createSceneHost({
    canvas,
    root,
    renderer: {
      resize: (w, h) => { resized = [w, h]; },
      render: input => rendered.push(input),
    },
    audioSink: (cues) => audioOut.push(...cues),
    applyKdbFn: (bytes, r) => kdbApplied.push({ bytes, r }),
    wsUrl: 'ws://127.0.0.1/relay',
    wsCtor: MockWS,
    ResizeObserverCtor: MockResizeObserver,
    windowObj: win,
    documentObj: doc,
    navigatorObj: {
      getGamepads: () => [{ connected: true, index: 0, id: 'pad0', buttons: [{ pressed: true }, { pressed: false }], axes: [0.5, 0] }],
    },
    rafFn: () => 42,
    cafFn: () => {},
  });

  host.start();
  assert.deepEqual(resized, [1280, 720]);

  listeners.get('w:keydown')({ code: 'KeyW' });
  assert.deepEqual(host.getKeys(), ['KeyW']);
  assert.equal(host.pollGamepads()[0].buttons, 1);

  listeners.get('w:blur')();
  assert.deepEqual(host.getKeys(), []);

  // Build two 16-byte LE audio cues (seq 1 and duplicate seq 1, then seq 2)
  const cues = new Uint8Array(48);
  const dv = new DataView(cues.buffer);
  cues[0] = 6; dv.setUint32(12, 1, true);
  cues[16] = 6; dv.setUint32(28, 1, true);
  cues[32] = 7; dv.setUint32(44, 2, true);

  host.submitFrame({
    stageBytes: new Uint8Array([1, 2, 3]),
    uiBytes: new Uint8Array([4, 5, 6]),
    audioBytes: cues,
  });
  assert.equal(rendered.length, 1);
  assert.deepEqual(rendered[0].stageBytes, new Uint8Array([1, 2, 3]));
  assert.ok(rendered[0].dt > 0);
  assert.equal(kdbApplied.length, 1);
  assert.equal(audioOut.length, 2);
  assert.equal(audioOut[0].seq, 1);
  assert.equal(audioOut[1].seq, 2);

  assert.equal(host.sendWs(new Uint8Array([9])), true);
  assert.equal(wsEvents.length, 1);
  resizeObsCb?.();

  host.stop();
  host.start();
  assert.equal(wsClosed, false);
  host.dispose();
  assert.equal(wsClosed, true);
  assert.equal(host.getState().disposed, true);
});
