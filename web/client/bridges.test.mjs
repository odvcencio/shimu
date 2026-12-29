import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DIR_LEFT,
  DIR_RIGHT,
  DIR_UP,
  DIR_DOWN,
  resolveSOCD,
  sampleGamepadAxes,
  createInputBridge,
} from './input_bridge.mjs';

import {
  NET_STATE,
  createNetBridge,
} from './net_bridge.mjs';

function makeEventTarget() {
  const listeners = new Map();
  return {
    hidden: false,
    addEventListener(type, fn, opts) {
      const list = listeners.get(type) || [];
      list.push(fn);
      listeners.set(type, list);
      if (opts?.signal) {
        opts.signal.addEventListener('abort', () => {
          const cur = listeners.get(type) || [];
          listeners.set(type, cur.filter((x) => x !== fn));
        }, { once: true });
      }
    },
    dispatch(type, event = {}) {
      for (const fn of listeners.get(type) || []) fn(event);
    },
    listenerCount(type) {
      return (listeners.get(type) || []).length;
    },
  };
}

class MockWebSocket {
  static instances = [];
  constructor(url, protocols) {
    this.url = url;
    this.protocols = protocols;
    this.readyState = 0;
    this.binaryType = '';
    this.sent = [];
    this.closed = null;
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this.onclose = null;
    MockWebSocket.instances.push(this);
  }
  send(data) {
    this.sent.push(data);
  }
  close(code = 1000, reason = '') {
    this.readyState = 3;
    this.closed = { code, reason };
  }
  emitOpen() {
    this.readyState = 1;
    this.onopen?.({});
  }
  emitMessage(data) {
    this.onmessage?.({ data });
  }
  emitError(error) {
    this.onerror?.({ error });
  }
  emitClose(code = 1006, reason = 'dropped') {
    this.readyState = 3;
    this.onclose?.({ code, reason });
  }
}

test('resolveSOCD resolves neutral and directional priority modes', () => {
  const bothH = DIR_LEFT | DIR_RIGHT;
  const bothV = DIR_UP | DIR_DOWN;
  const act = 1 << 6;

  assert.equal(resolveSOCD(bothH | act), act);
  assert.equal(resolveSOCD(bothV | act, { vertical: 'up' }), DIR_UP | act);
  assert.equal(resolveSOCD(bothH | act, { horizontal: 'right' }), DIR_RIGHT | act);
  assert.equal(resolveSOCD(bothH | bothV, { horizontal: 'left', vertical: 'down' }), DIR_LEFT | DIR_DOWN);
  assert.equal(resolveSOCD(DIR_LEFT | DIR_UP), DIR_LEFT | DIR_UP);
});

test('sampleGamepadAxes applies deadzone and maps D-pad buttons', () => {
  assert.deepEqual(
    sampleGamepadAxes({ axes: [0.1, -0.2], buttons: [] }, { deadzone: 0.25 }),
    { left: false, right: false, up: false, down: false, x: 0, y: 0 },
  );
  const stick = sampleGamepadAxes({ axes: [0.9, -0.8], buttons: [] }, { deadzone: 0.25 });
  assert.equal(stick.right, true);
  assert.equal(stick.up, true);
  assert.equal(stick.left, false);
  assert.ok(stick.x > 0.5);
  assert.ok(stick.y < -0.5);

  const dpad = sampleGamepadAxes({
    axes: [0, 0],
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 13 || i === 14, value: i === 13 || i === 14 ? 1 : 0 })),
  });
  assert.equal(dpad.down, true);
  assert.equal(dpad.left, true);
  assert.equal(dpad.right, false);
  assert.equal(dpad.up, false);
});

test('createInputBridge handles bindings, edge latches, pause suppression, and dispose', () => {
  const target = makeEventTarget();
  const doc = makeEventTarget();
  const BTN_A = 1 << 4;
  let clock = 100;
  let padState = {
    connected: true,
    axes: [0, 0],
    buttons: [{ pressed: false, value: 0 }],
  };

  const bridge = createInputBridge({
    target,
    doc,
    gamepadProvider: () => [padState],
    bindings: { KeyA: DIR_LEFT, KeyD: DIR_RIGHT, KeyJ: BTN_A },
    gamepadButtons: { 0: BTN_A },
    now: () => clock,
  });

  // Keyboard press + repeat latch only rising edges.
  target.dispatch('keydown', { code: 'KeyA' });
  target.dispatch('keydown', { code: 'KeyD' });
  let snap = bridge.sample();
  assert.equal(snap.rawMask, DIR_LEFT | DIR_RIGHT);
  assert.equal(snap.mask, 0); // neutral SOCD
  target.dispatch('keyup', { code: 'KeyD' });
  snap = bridge.sample();
  assert.equal(snap.mask, DIR_LEFT);
  assert.equal(bridge.consumeLatches(), DIR_LEFT);
  assert.equal(bridge.consumeLatches(), 0);

  // Held key stays held without re-latching.
  snap = bridge.sample();
  assert.equal(snap.mask, DIR_LEFT);
  assert.equal(bridge.consumeLatches(), 0);

  // Pause suppression clears keys, blocks timed window, and ignores held gamepad bits until released.
  padState = { connected: true, axes: [0, 0], buttons: [{ pressed: true, value: 1 }] };
  bridge.suppressAfterPause(50);
  snap = bridge.sample();
  assert.equal(snap.mask, 0);
  clock = 160;
  snap = bridge.sample();
  assert.equal(snap.mask, 0, 'still-held gamepad button should remain suppressed until released');
  padState = { connected: true, axes: [0, 0], buttons: [{ pressed: false, value: 0 }] };
  bridge.sample();
  padState = { connected: true, axes: [0, 0], buttons: [{ pressed: true, value: 1 }] };
  snap = bridge.sample();
  assert.equal(snap.mask, BTN_A);
  assert.equal(bridge.consumeLatches(), BTN_A);

  // Visibility hide clears held keys.
  target.dispatch('keydown', { code: 'KeyJ' });
  doc.hidden = true;
  doc.dispatch('visibilitychange');
  padState = { connected: false, axes: [0, 0], buttons: [] };
  assert.equal(bridge.sample().mask, 0);

  // Dispose removes listeners and returns zeroed state.
  bridge.dispose();
  assert.equal(target.listenerCount('keydown'), 0);
  assert.equal(doc.listenerCount('visibilitychange'), 0);
  assert.equal(bridge.sample().mask, 0);
});

test('createNetBridge frames binary packets and reconnects with exponential backoff', () => {
  MockWebSocket.instances = [];
  const states = [];
  const packets = [];
  const errors = [];
  const timers = [];
  let nextTimerId = 1;

  const net = createNetBridge({
    url: 'wss://example.invalid/relay',
    WebSocketImpl: MockWebSocket,
    reconnectMs: 100,
    maxReconnectMs: 350,
    backoffFactor: 2,
    maxRetries: 3,
    setTimeoutFn: (fn, ms) => {
      const id = nextTimerId++;
      timers.push({ id, fn, ms, canceled: false });
      return id;
    },
    clearTimeoutFn: (id) => {
      const t = timers.find((x) => x.id === id);
      if (t) t.canceled = true;
    },
    onPacket: (bytes) => packets.push(Array.from(bytes)),
    onStateChange: (state, info) => states.push({ state, delayMs: info.delayMs, attempt: info.attempt }),
    onError: (err) => errors.push(err),
  });

  assert.equal(MockWebSocket.instances.length, 1);
  assert.equal(net.getState(), NET_STATE.CONNECTING);
  const ws0 = MockWebSocket.instances[0];
  assert.equal(ws0.binaryType, 'arraybuffer');

  // Cannot send before open.
  assert.equal(net.send(new Uint8Array([1, 2])), false);

  ws0.emitOpen();
  assert.equal(net.isOpen(), true);
  assert.equal(net.getState(), NET_STATE.OPEN);

  // Sends Uint8Array subarray cleanly and rejects non-binary input.
  const full = new Uint8Array([9, 1, 2, 3, 8]);
  assert.equal(net.send(full.subarray(1, 4)), true);
  assert.deepEqual(Array.from(ws0.sent[0]), [1, 2, 3]);
  assert.throws(() => net.send('text-not-binary'), TypeError);

  // Receives ArrayBuffer normalized to Uint8Array.
  ws0.emitMessage(new Uint8Array([42, 43]).buffer);
  assert.deepEqual(packets, [[42, 43]]);

  // Drop triggers exponential backoff: 100ms, 200ms, 350ms (capped), then CLOSED.
  ws0.emitClose(1006, 'lost');
  assert.equal(net.getState(), NET_STATE.RECONNECTING);
  assert.equal(timers[0].ms, 100);
  timers[0].fn();
  MockWebSocket.instances[1].emitClose(1006, 'lost2');
  assert.equal(timers[1].ms, 200);
  timers[1].fn();
  MockWebSocket.instances[2].emitClose(1006, 'lost3');
  assert.equal(timers[2].ms, 350);
  timers[2].fn();
  MockWebSocket.instances[3].emitError(new Error('boom'));
  assert.equal(errors.length, 1);
  MockWebSocket.instances[3].emitClose(1006, 'lost4');
  assert.equal(net.getState(), NET_STATE.CLOSED);

  // Manual reconnect works and intentional close cancels auto-reconnect.
  assert.equal(net.connect(), true);
  MockWebSocket.instances[4].emitOpen();
  assert.equal(net.getAttempt(), 0);
  net.close(1000, 'bye');
  assert.equal(net.getState(), NET_STATE.CLOSED);
  assert.deepEqual(MockWebSocket.instances[4].closed, { code: 1000, reason: 'bye' });

  const stats = net.stats();
  assert.equal(stats.packetsSent, 1);
  assert.equal(stats.bytesSent, 3);
  assert.equal(stats.packetsReceived, 1);
  assert.equal(stats.bytesReceived, 2);

  net.dispose();
  assert.equal(net.stats().disposed, true);
});

test('short taps survive a tick, and focus loss clears every pending edge', () => {
  const target = makeEventTarget();
  const doc = makeEventTarget();
  const bridge = createInputBridge({ target, doc, bindings: { KeyX: 16 } });
  target.dispatch('keydown', { code: 'KeyX' });
  target.dispatch('keyup', { code: 'KeyX' });
  assert.equal(bridge.sample().mask, 0);
  assert.equal(bridge.consumeLatches(), 16);
  assert.equal(bridge.consumeLatches(), 0);
  target.dispatch('keydown', { code: 'KeyX' });
  assert.equal(bridge.sample().mask, 16);
  target.dispatch('blur');
  assert.equal(bridge.getMask(), 0);
  assert.equal(bridge.consumeLatches(), 0);
  target.dispatch('keydown', { code: 'KeyX', repeat: true });
  assert.equal(bridge.sample().mask, 0);
  bridge.dispose();
});

test('disposing from a state callback prevents socket construction and retry scheduling', () => {
  MockWebSocket.instances = [];
  const options = {
    url: 'wss://example.invalid/relay', WebSocketImpl: MockWebSocket, autoConnect: false,
    setTimeoutFn() { assert.fail('unexpected retry timer'); },
  };
  const first = createNetBridge({ ...options, onStateChange() { first.dispose(); } });
  assert.equal(first.connect(), false);
  assert.equal(MockWebSocket.instances.length, 0);
  const second = createNetBridge({ ...options, onStateChange(state) {
    if (state === NET_STATE.RECONNECTING) second.dispose();
  } });
  assert.ok(second.connect());
  MockWebSocket.instances[0].onclose({ code: 1006 });
  assert.equal(second.getState(), NET_STATE.CLOSED);
});
