import test from 'node:test';
import assert from 'node:assert/strict';

import { createAudioWorkletBridge } from './audio_bridge.mjs';

function makeCueBytes(code, seq, intensityQ1000 = 800, panQ1000 = -250) {
  const buf = new Uint8Array(16);
  const dv = new DataView(buf.buffer);
  buf[0] = code;
  buf[1] = 1;
  dv.setUint16(4, intensityQ1000, true);
  dv.setInt16(6, panQ1000, true);
  dv.setUint32(12, seq, true);
  return buf;
}

test('createAudioWorkletBridge unlocks, transfers WASM, routes cues/state/macros, ducks, and disposes', async () => {
  const posted = [];
  const connected = [];
  let closed = false;
  let gainValue = 1;
  let timerCb = null;

  class MockAudioContext {
    constructor(opts) {
      this.sampleRate = opts.sampleRate;
      this.state = 'suspended';
      this.currentTime = 0;
      this.destination = { id: 'dest' };
      this.audioWorklet = { addModule: async (url) => { this.moduleUrl = url; } };
    }
    async resume() { this.state = 'running'; }
    createGain() {
      return {
        gain: {
          value: gainValue,
          setTargetAtTime: (v) => { gainValue = v; },
        },
        connect: (dst) => connected.push(['gain', dst.id]),
        disconnect: () => {},
      };
    }
    async close() { closed = true; }
  }

  class MockWorkletNode {
    constructor(_ctx, name, opts) {
      this.name = name;
      this.opts = opts;
      this.port = {
        onmessage: null,
        postMessage: (m) => posted.push(m),
      };
    }
    connect() { connected.push(['node', 'gain']); }
    disconnect() {}
  }

  const fakeStorage = new Map();
  const storage = {
    getItem: (k) => fakeStorage.get(k) ?? null,
    setItem: (k, v) => fakeStorage.set(k, v),
  };

  let readyCalled = false;
  const fakeWasmMod = { kind: 'mock-wasm-module' };
  const bridge = createAudioWorkletBridge({
    workletUrl: '/audio/processor.js',
    processorName: 'shimu-audio',
    cueMap: { 6: 'hit_soft', 7: 'hit_strong' },
    storageKey: 'test-audio',
    storage,
    wasmModule: fakeWasmMod,
    AudioContextCtor: MockAudioContext,
    AudioWorkletNodeCtor: MockWorkletNode,
    setTimeoutFn: (fn) => { timerCb = fn; return 7; },
    clearTimeoutFn: () => { timerCb = null; },
    onReady: () => { readyCalled = true; },
  });

  // Pre-unlock state and macro replay cleanly once unlocked.
  bridge.setState('active');
  bridge.setMacro('intensity', 0.65);

  const ok = await bridge.unlock();
  assert.equal(ok, true);
  assert.equal(readyCalled, true);
  assert.deepEqual(connected, [['node', 'gain'], ['gain', 'dest']]);
  assert.deepEqual(posted[0], { t: 'state', state: 'active' });
  assert.deepEqual(posted[1], { t: 'macro', name: 'intensity', value: 0.65 });

  // Raw 16-byte LE cue packet mapped through cueMap.
  assert.equal(bridge.play(makeCueBytes(7, 12, 900, 500)), true);
  assert.equal(posted[2].t, 'cue');
  assert.equal(posted[2].name, 'hit_strong');
  assert.equal(posted[2].cue.seq, 12);
  assert.equal(posted[2].cue.pan, 0.5);

  // Object cues accept canonical escalation/variantId and legacy combo/actorId/charId aliases.
  assert.equal(bridge.play({ code: 6, bus: 1, escalation: 5, variantId: 7, intensityQ1000: 850, panQ1000: -350, depthQ1000: -120, flags: 0x050a, seq: 0x12345678 }), true);
  assert.equal(posted[3].cue.escalation, 5);
  assert.equal(posted[3].cue.variantId, 7);
  assert.equal(posted[3].cue.combo, 5);
  assert.equal(posted[3].cue.actorId, 7);
  assert.equal(bridge.play({ code: 6, bus: 1, combo: 4, charId: 3, seq: 14 }), true);
  assert.equal(posted[4].cue.escalation, 4);
  assert.equal(posted[4].cue.variantId, 3);
  assert.equal(posted[4].cue.combo, 4);
  assert.equal(posted[4].cue.actorId, 3);
  assert.equal(bridge.play({ code: 6, bus: 1, combo: 2, actorId: 9, charId: 3, seq: 15 }), true);
  assert.equal(posted[5].cue.escalation, 2);
  assert.equal(posted[5].cue.variantId, 9);

  // Unmapped cue rejected cleanly.
  assert.equal(bridge.play(makeCueBytes(99, 13)), false);

  // Mute persists to storage.
  assert.equal(bridge.setMuted(true), true);
  assert.equal(gainValue, 0);
  assert.equal(fakeStorage.get('test-audio'), 'off');
  bridge.setMuted(false);
  assert.ok(gainValue > 0.8);

  // Duck temporarily lowers gain and restores on timer callback.
  bridge.duck(0.2, 200);
  assert.ok(gainValue < 0.25);
  timerCb?.();
  assert.ok(gainValue > 0.8);

  bridge.dispose();
  assert.equal(closed, true);
  assert.equal(bridge.getState().disposed, true);
});

test('createAudioWorkletBridge degrades gracefully when AudioWorklet is unavailable', async () => {
  const bridge = createAudioWorkletBridge({
    workletUrl: '/audio/processor.js',
    AudioContextCtor: null,
    AudioWorkletNodeCtor: null,
  });
  const ok = await bridge.unlock();
  assert.equal(ok, false);
  assert.equal(bridge.play(makeCueBytes(6, 1)), false);
  bridge.dispose();
});

test('a failed unlock is retryable and each binding can be removed separately', async () => {
  let attempts = 0;
  class Context {
    audioWorklet = { async addModule() {
      attempts++;
      if (attempts === 1) throw new Error('transient');
    } };
    async close() {}
  }
  const bridge = createAudioWorkletBridge({
    AudioContextCtor: Context, AudioWorkletNodeCtor: class { connect() {} }, workletUrl: '/processor.js',
  });
  const target = () => ({
    listeners: new Map(),
    addEventListener(name, fn) { this.listeners.set(name, fn); },
    removeEventListener(name) { this.listeners.delete(name); },
  });
  const first = target(), second = target();
  const remove = bridge.bindUnlock(first);
  bridge.bindUnlock(second);
  remove();
  assert.equal(first.listeners.size, 0);
  assert.equal(second.listeners.size, 2);
  await second.listeners.get('keydown')();
  assert.equal(second.listeners.size, 2);
  await second.listeners.get('pointerdown')();
  assert.equal(attempts, 2);
  assert.equal(second.listeners.size, 0);
  assert.equal(bridge.getState().ready, true);
  bridge.dispose();
});

test('disposing while the processor loads closes once and suppresses late callbacks', async () => {
  let resolve, closes = 0, errors = 0;
  class Context {
    audioWorklet = { addModule: () => new Promise(done => { resolve = done; }) };
    async close() { closes++; }
  }
  const bridge = createAudioWorkletBridge({
    AudioContextCtor: Context, AudioWorkletNodeCtor: class {}, workletUrl: '/processor.js',
    onError() { errors++; },
  });
  const pending = bridge.unlock();
  bridge.dispose();
  resolve();
  assert.equal(await pending, false);
  assert.equal(closes, 1);
  assert.equal(errors, 0);
});
