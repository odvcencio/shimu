import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIO_RECORD_BYTES,
  SAVE_MAGIC_SHSV,
  SETTINGS_MAGIC_SHST,
  STAGE_MAGIC_KST1,
  UI_MAGIC_KDB1,
  createShimuShell,
  decodeAudioCues16,
  loadEnvelope,
  saveEnvelope,
} from './shell.mjs';

function makeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function makeFakeKst1() {
  const buf = new Uint8Array(16);
  new DataView(buf.buffer).setUint32(0, STAGE_MAGIC_KST1, true);
  return buf;
}

function makeFakeKdb1() {
  const buf = new Uint8Array(12);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, UI_MAGIC_KDB1, true);
  dv.setUint16(4, 1, true);
  return buf;
}

function makeAudioRecord(seq, cueId, busId, gain, pan) {
  const buf = new Uint8Array(AUDIO_RECORD_BYTES);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, seq, true);
  dv.setUint16(4, cueId, true);
  buf[6] = busId;
  buf[7] = 0;
  dv.setFloat32(8, gain, true);
  dv.setFloat32(12, pan, true);
  return buf;
}

// Minimal valid wasm32 binary exporting add(i32, i32) -> i32.
const TINY_ADD_WASM = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x01, 0x07, 0x01, 0x60, 0x02, 0x7f, 0x7f, 0x01, 0x7f,
  0x03, 0x02, 0x01, 0x00,
  0x07, 0x07, 0x01, 0x03, 0x61, 0x64, 0x64, 0x00, 0x00,
  0x0a, 0x09, 0x01, 0x07, 0x00, 0x20, 0x00, 0x20, 0x01, 0x6a, 0x0b,
]);

test('saveEnvelope / loadEnvelope validate SHSV and SHST magics', () => {
  const st = makeStorage();
  const save = new Uint8Array(16);
  new DataView(save.buffer).setUint32(0, SAVE_MAGIC_SHSV, true);
  save[8] = 0xab;
  assert.equal(saveEnvelope(st, 'slot0', save, SAVE_MAGIC_SHSV), true);
  const got = loadEnvelope(st, 'slot0', SAVE_MAGIC_SHSV);
  assert.equal(got[8], 0xab);
  assert.equal(loadEnvelope(st, 'slot0', SETTINGS_MAGIC_SHST), null);
  const bad = new Uint8Array(16);
  assert.equal(saveEnvelope(st, 'slot1', bad, SAVE_MAGIC_SHSV), false);
});

test('decodeAudioCues16 parses packed 16-byte LE records', () => {
  const rec = makeAudioRecord(7, 19, 2, 0.75, -0.5);
  const cues = decodeAudioCues16(rec);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].seq, 7);
  assert.equal(cues[0].cueId, 19);
  assert.equal(cues[0].busId, 2);
  assert.ok(Math.abs(cues[0].gain - 0.75) < 1e-6);
  assert.ok(Math.abs(cues[0].pan - -0.5) < 1e-6);
});

test('createShimuShell boots wasm, clamps fixed steps, pumps KST1/KDB1/audio, handles WS & dispose', async () => {
  const docListeners = new Map();
  const oldDoc = globalThis.document;
  const oldWin = globalThis.window;
  const oldRo = globalThis.ResizeObserver;
  const oldWs = globalThis.WebSocket;
  const oldRaf = globalThis.requestAnimationFrame;
  const oldCaf = globalThis.cancelAnimationFrame;

  globalThis.document = {
    body: {},
    hidden: false,
    addEventListener: (t, fn) => docListeners.set(t, fn),
  };
  globalThis.window = { devicePixelRatio: 2, addEventListener: () => {} };
  globalThis.requestAnimationFrame = () => 42;
  globalThis.cancelAnimationFrame = () => {};

  let resized = null;
  let roDisconnected = false;
  globalThis.ResizeObserver = class {
    constructor(cb) { this.cb = cb; }
    observe() { this.cb(); }
    disconnect() { roDisconnected = true; }
  };

  let wsClosed = false;
  let wsSent = [];
  let wsMsgCb = null;
  globalThis.WebSocket = class {
    constructor() { this.readyState = 1; this.binaryType = ''; }
    addEventListener(t, fn) { if (t === 'message') wsMsgCb = fn; }
    send(b) { wsSent.push(b); }
    close() { wsClosed = true; this.readyState = 3; }
  };

  try {
    const renders = [];
    const kdbCalls = [];
    const played = [];
    const wsGot = [];
    const steps = [];
    const storage = makeStorage();
    const fakeCanvas = { getBoundingClientRect: () => ({ width: 640, height: 360 }) };
    const renderer = {
      render: (r) => renders.push(r),
      resize: (w, h) => { resized = [w, h]; },
    };

    const shell = await createShimuShell({
      wasmSource: TINY_ADD_WASM,
      root: { querySelectorAll: () => [] },
      canvas: fakeCanvas,
      renderer,
      audioSink: { play: (c) => played.push(c) },
      storage,
      wsUrl: 'ws://example.invalid/match',
      stepHz: 60,
      maxDtSec: 0.05,
      maxSteps: 4,
      kdbFn: (b) => kdbCalls.push(b.byteLength),
      onStep: (dt, input, ctx) => steps.push({ dt, keys: [...input.keys], sum: ctx.exports.add(2, 3) }),
      onExport: () => ({
        stageBytes: makeFakeKst1(),
        kdbBytes: makeFakeKdb1(),
        audioBytes: makeAudioRecord(1, 17, 1, 0.9, 0.25),
      }),
      onWsMessage: (b) => wsGot.push(b[0]),
    });

    assert.deepEqual(resized, [1280, 720]);
    docListeners.get('keydown')?.({ code: 'KeyU' });
    shell.stepFrame(1000);
    // Huge 5-second hitch must clamp to 0.05s => at most 3 steps at 60Hz (<= maxSteps=4).
    shell.stepFrame(6000);
    assert.ok(steps.length >= 3 && steps.length <= 5, `unexpected steps=${steps.length}`);
    assert.equal(steps[0].sum, 5);
    assert.deepEqual(steps[0].keys, ['KeyU']);
    assert.equal(renders.length, 2);
    assert.equal(kdbCalls.length, 2);
    // Duplicate audio seq=1 must only play once.
    assert.equal(played.length, 1);
    assert.equal(played[0].cueId, 17);

    // WS send/recv.
    assert.equal(shell.send(new Uint8Array([9, 8])), true);
    assert.equal(wsSent.length, 1);
    wsMsgCb( { data: new Uint8Array([77]).buffer });
    assert.deepEqual(wsGot, [77]);

    // SHST settings persistence helper.
    const cfg = new Uint8Array(16);
    new DataView(cfg.buffer).setUint32(0, SETTINGS_MAGIC_SHST, true);
    cfg[4] = 3;
    assert.equal(shell.saveSettings('cfg', cfg), true);
    assert.equal(shell.loadSettings('cfg')[4], 3);

    shell.dispose();
    assert.equal(roDisconnected, true);
    assert.equal(wsClosed, true);
    assert.equal(shell.stats().disposed, true);
  } finally {
    globalThis.document = oldDoc;
    globalThis.window = oldWin;
    globalThis.ResizeObserver = oldRo;
    globalThis.WebSocket = oldWs;
    globalThis.requestAnimationFrame = oldRaf;
    globalThis.cancelAnimationFrame = oldCaf;
  }
});
