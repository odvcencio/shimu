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

function makeAudioRecord({
  code,
  bus,
  combo = 0,
  charId = 0,
  intensityQ1000 = 750,
  panQ1000 = -500,
  depthQ1000 = 0,
  flags = 0,
  seq,
}) {
  const buf = new Uint8Array(AUDIO_RECORD_BYTES);
  const dv = new DataView(buf.buffer);
  buf[0] = code;
  buf[1] = bus;
  buf[2] = combo;
  buf[3] = charId;
  dv.setUint16(4, intensityQ1000, true);
  dv.setInt16(6, panQ1000, true);
  dv.setInt16(8, depthQ1000, true);
  dv.setUint16(10, flags, true);
  dv.setUint32(12, seq, true);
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

test('decodeAudioCues16 parses CueRecord16 16-byte LE records', () => {
  const rec = makeAudioRecord({
    code: 19,
    bus: 2,
    combo: 4,
    charId: 3,
    intensityQ1000: 750,
    panQ1000: -500,
    depthQ1000: -250,
    flags: 0x0102,
    seq: 7,
  });
  const cues = decodeAudioCues16(rec);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].code, 19);
  assert.equal(cues[0].bus, 2);
  assert.equal(cues[0].escalation, 4);
  assert.equal(cues[0].variantId, 3);
  assert.equal(cues[0].combo, 4);
  assert.equal(cues[0].charId, 3);
  assert.equal(cues[0].intensityQ1000, 750);
  assert.equal(cues[0].panQ1000, -500);
  assert.equal(cues[0].depthQ1000, -250);
  assert.equal(cues[0].flags, 0x0102);
  assert.equal(cues[0].seq, 7);
  assert.ok(Math.abs(cues[0].gain - 0.75) < 1e-6);
  assert.ok(Math.abs(cues[0].pan - -0.5) < 1e-6);
});

test('decodeAudioCues16 decodes fixed 16-byte LE wire fixture with negative signed fields and multibyte seq', () => {
  const fixture = new Uint8Array([
    0x13, 0x02, 0x05, 0x07,
    0x52, 0x03, 0xa2, 0xfe,
    0x88, 0xff, 0x0a, 0x05,
    0x78, 0x56, 0x34, 0x12,
  ]);
  const cues = decodeAudioCues16(fixture);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].code, 19);
  assert.equal(cues[0].bus, 2);
  assert.equal(cues[0].escalation, 5);
  assert.equal(cues[0].variantId, 7);
  assert.equal(cues[0].combo, 5);
  assert.equal(cues[0].charId, 7);
  assert.equal(cues[0].intensityQ1000, 850);
  assert.equal(cues[0].panQ1000, -350);
  assert.equal(cues[0].depthQ1000, -120);
  assert.equal(cues[0].flags, 0x050a);
  assert.equal(cues[0].seq, 0x12345678);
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
  let rafCalls = 0;
  let lastRafCb = null;
  let cafCalls = 0;
  globalThis.requestAnimationFrame = (cb) => { rafCalls++; lastRafCb = cb; return rafCalls; };
  globalThis.cancelAnimationFrame = () => { cafCalls++; };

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
    let exportSeq = 0;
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
      onExport: () => {
        exportSeq++;
        // Frame 1 emits seq=1, frame 2 emits duplicate seq=1 + new seq=2 with identical header bytes.
        if (exportSeq === 1) {
          return {
            stageBytes: makeFakeKst1(),
            kdbBytes: makeFakeKdb1(),
            audioBytes: makeAudioRecord({ code: 17, bus: 1, intensityQ1000: 900, panQ1000: 250, seq: 1 }),
          };
        }
        const pair = new Uint8Array(AUDIO_RECORD_BYTES * 2);
        pair.set(makeAudioRecord({ code: 17, bus: 1, intensityQ1000: 900, panQ1000: 250, seq: 1 }), 0);
        pair.set(makeAudioRecord({ code: 17, bus: 1, intensityQ1000: 900, panQ1000: 250, seq: 2 }), AUDIO_RECORD_BYTES);
        return {
          stageBytes: makeFakeKst1(),
          kdbBytes: makeFakeKdb1(),
          audioBytes: pair,
        };
      },
      onWsMessage: (b) => wsGot.push(b[0]),
    });

    assert.deepEqual(resized, [1280, 720]);
    docListeners.get('keydown')?.({ code: 'KeyU' });
    shell.stepFrame(1000);
    // Huge 5-second hitch must clamp to 0.05s => at most 3 steps at 60Hz (<= maxSteps=4).
    shell.stepFrame(6000);
    // Manual stepFrame must not arm requestAnimationFrame loops.
    assert.equal(rafCalls, 0);
    assert.ok(steps.length >= 3 && steps.length <= 5, `unexpected steps=${steps.length}`);
    assert.equal(steps[0].sum, 5);
    assert.deepEqual(steps[0].keys, ['KeyU']);
    assert.equal(renders.length, 2);
    assert.equal(kdbCalls.length, 2);
    // Duplicate audio seq=1 must only play once, while seq=2 with identical header bytes MUST deliver.
    assert.equal(played.length, 2);
    assert.equal(played[0].seq, 1);
    assert.equal(played[0].code, 17);
    assert.equal(played[1].seq, 2);
    assert.equal(played[1].code, 17);

    // start() queues exactly one rAF loop; calling start() or stepFrame() again does not overlap.
    shell.start();
    shell.start();
    assert.equal(rafCalls, 1);
    shell.stepFrame(6016);
    assert.equal(rafCalls, 1);
    lastRafCb(6032);
    assert.equal(rafCalls, 2);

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
    assert.equal(cafCalls, 1);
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
