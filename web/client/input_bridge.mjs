// Standardized keyboard + Gamepad hardware input sampler with deadzone
// mapping, SOCD resolution, bitmask bindings, press edge latching, and
// post-pause suppression.

export const DIR_LEFT = 1 << 0;
export const DIR_RIGHT = 1 << 1;
export const DIR_UP = 1 << 2;
export const DIR_DOWN = 1 << 3;

const DEFAULT_BINDINGS = Object.freeze({
  KeyA: DIR_LEFT,
  ArrowLeft: DIR_LEFT,
  KeyD: DIR_RIGHT,
  ArrowRight: DIR_RIGHT,
  KeyW: DIR_UP,
  ArrowUp: DIR_UP,
  KeyS: DIR_DOWN,
  ArrowDown: DIR_DOWN,
});

const DEFAULT_SOCD = Object.freeze({
  left: DIR_LEFT,
  right: DIR_RIGHT,
  up: DIR_UP,
  down: DIR_DOWN,
  horizontal: 'neutral',
  vertical: 'neutral',
});

// Resolves Simultaneous Opposing Cardinal Directions (SOCD) inside a bitmask.
// horizontal: 'neutral' (default) | 'left' | 'right'
// vertical:   'neutral' (default) | 'up' | 'down'
export function resolveSOCD(bits, options = {}) {
  const left = options.left ?? DIR_LEFT;
  const right = options.right ?? DIR_RIGHT;
  const up = options.up ?? DIR_UP;
  const down = options.down ?? DIR_DOWN;
  const horizontal = options.horizontal ?? 'neutral';
  const vertical = options.vertical ?? 'neutral';

  let out = bits | 0;

  if ((out & left) && (out & right)) {
    if (horizontal === 'left') {
      out &= ~right;
    } else if (horizontal === 'right') {
      out &= ~left;
    } else {
      out &= ~(left | right);
    }
  }

  if ((out & up) && (out & down)) {
    if (vertical === 'up') {
      out &= ~down;
    } else if (vertical === 'down') {
      out &= ~up;
    } else {
      out &= ~(up | down);
    }
  }

  return out >>> 0;
}

function buttonPressed(btn, threshold) {
  if (typeof btn === 'number') return btn >= threshold;
  if (!btn) return false;
  if (typeof btn.value === 'number') return btn.value >= threshold;
  return Boolean(btn.pressed);
}

function rescaleDeadzone(value, deadzone) {
  const v = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(v);
  if (abs <= deadzone) return 0;
  const clamped = Math.min(1, (abs - deadzone) / (1 - deadzone));
  return v < 0 ? -clamped : clamped;
}

// Samples analog stick axes (with radial deadzone rescaling) and D-pad buttons
// from a Gamepad-like object.
export function sampleGamepadAxes(pad, options = {}) {
  if (!pad) {
    return { left: false, right: false, up: false, down: false, x: 0, y: 0 };
  }
  const deadzone = Math.max(0, Math.min(0.95, options.deadzone ?? 0.25));
  const threshold = options.buttonThreshold ?? 0.5;
  const xAxis = options.xAxis ?? 0;
  const yAxis = options.yAxis ?? 1;
  const dpadUp = options.dpadUp ?? 12;
  const dpadDown = options.dpadDown ?? 13;
  const dpadLeft = options.dpadLeft ?? 14;
  const dpadRight = options.dpadRight ?? 15;

  const axes = pad.axes || [];
  const rawX = Number.isFinite(axes[xAxis]) ? axes[xAxis] : 0;
  const rawY = Number.isFinite(axes[yAxis]) ? axes[yAxis] : 0;
  const mag = Math.hypot(rawX, rawY);
  let x = 0;
  let y = 0;
  if (mag > deadzone) {
    const scale = Math.min(1, (mag - deadzone) / (1 - deadzone)) / mag;
    x = Math.max(-1, Math.min(1, rawX * scale));
    y = Math.max(-1, Math.min(1, rawY * scale));
  } else if (mag === 0) {
    x = 0;
    y = 0;
  }

  // Also ensure individual axis deadzone for axis-only tests.
  const ax = rescaleDeadzone(rawX, deadzone);
  const ay = rescaleDeadzone(rawY, deadzone);
  if (Math.abs(x) < Math.abs(ax) * 0.5) x = ax;
  if (Math.abs(y) < Math.abs(ay) * 0.5) y = ay;

  const buttons = pad.buttons || [];
  const axisThreshold = options.axisDirectionThreshold ?? 0.35;
  const left = x <= -axisThreshold || buttonPressed(buttons[dpadLeft], threshold);
  const right = x >= axisThreshold || buttonPressed(buttons[dpadRight], threshold);
  const up = y <= -axisThreshold || buttonPressed(buttons[dpadUp], threshold);
  const down = y >= axisThreshold || buttonPressed(buttons[dpadDown], threshold);

  return { left, right, up, down, x, y };
}

export function createInputBridge(options = {}) {
  const {
    target = globalThis.window || null,
    doc = globalThis.document || null,
    gamepadProvider = () => globalThis.navigator?.getGamepads?.() || [],
    bindings = DEFAULT_BINDINGS,
    gamepadButtons = {},
    gamepadDirs = DEFAULT_SOCD,
    gamepadIndex = null,
    deadzone = 0.25,
    buttonThreshold = 0.5,
    axisDirectionThreshold = 0.35,
    socd = DEFAULT_SOCD,
    preventDefaultCodes = null,
    now = () => (globalThis.performance?.now?.() ?? Date.now()),
  } = options;

  const preventSet = preventDefaultCodes
    ? new Set(preventDefaultCodes)
    : null;
  const abort = new AbortController();
  const { signal } = abort;
  const heldKeys = new Set();
  const padButtonEntries = Object.entries(gamepadButtons).map(([idx, mask]) => [Number(idx), mask | 0]);

  let disposed = false;
  let currentMask = 0;
  let prevMask = 0;
  let latchedMask = 0;
  let suppressedUntilMs = 0;
  let ignoredPadMask = 0;

  const computeKeyMask = () => {
    let m = 0;
    for (const code of heldKeys) {
      const bit = bindings[code];
      if (bit !== undefined) m |= bit;
    }
    return m >>> 0;
  };

  const pickGamepad = () => {
    let pads;
    try {
      pads = gamepadProvider();
    } catch {
      return null;
    }
    if (!pads) return null;
    if (typeof gamepadIndex === 'number' && gamepadIndex >= 0) {
      const p = pads[gamepadIndex];
      return p && p.connected !== false ? p : null;
    }
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p && p.connected !== false) return p;
    }
    return null;
  };

  const samplePadRaw = () => {
    const pad = pickGamepad();
    if (!pad) {
      return { mask: 0, x: 0, y: 0, connected: false };
    }
    const dir = sampleGamepadAxes(pad, { deadzone, buttonThreshold, axisDirectionThreshold });
    let mask = 0;
    if (dir.left) mask |= gamepadDirs.left ?? DIR_LEFT;
    if (dir.right) mask |= gamepadDirs.right ?? DIR_RIGHT;
    if (dir.up) mask |= gamepadDirs.up ?? DIR_UP;
    if (dir.down) mask |= gamepadDirs.down ?? DIR_DOWN;

    const buttons = pad.buttons || [];
    for (let i = 0; i < padButtonEntries.length; i++) {
      const [btnIdx, bit] = padButtonEntries[i];
      if (buttonPressed(buttons[btnIdx], buttonThreshold)) {
        mask |= bit;
      }
    }
    return { mask: mask >>> 0, x: dir.x, y: dir.y, connected: true };
  };

  const clear = () => {
    heldKeys.clear();
    currentMask = 0;
    prevMask = 0;
    latchedMask = 0;
  };

  const suppressAfterPause = (durationMs = 0) => {
    if (disposed) return;
    heldKeys.clear();
    latchedMask = 0;
    prevMask = 0;
    currentMask = 0;
    // Ignore any gamepad bits currently held until they are released.
    ignoredPadMask = samplePadRaw().mask;
    const dur = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0;
    suppressedUntilMs = dur > 0 ? now() + dur : 0;
  };

  const onKeyDown = (e) => {
    if (disposed || !e?.code) return;
    if (preventSet?.has(e.code)) e.preventDefault?.();
    if (doc?.hidden || bindings[e.code] === undefined || (e.repeat && !heldKeys.has(e.code))) return;
    if (suppressedUntilMs > 0 && now() < suppressedUntilMs) return;
    heldKeys.add(e.code);
  };

  const onKeyUp = (e) => {
    if (disposed || !e?.code) return;
    // Keep a complete press/release between simulation samples, without
    // latching a direction that was cancelled by its opposite.
    if (heldKeys.has(e.code) && !doc?.hidden) {
      const bits = computeKeyMask();
      const active = socd ? resolveSOCD(bits, socd) : bits;
      latchedMask = (latchedMask | (active & bindings[e.code] & ~prevMask)) >>> 0;
    }
    heldKeys.delete(e.code);
  };

  const onBlur = () => suppressAfterPause();

  const onVisibilityChange = () => {
    if (disposed) return;
    if (doc?.hidden) suppressAfterPause();
  };

  if (target?.addEventListener) {
    target.addEventListener('keydown', onKeyDown, { signal });
    target.addEventListener('keyup', onKeyUp, { signal });
    target.addEventListener('blur', onBlur, { signal });
  }
  if (doc?.addEventListener) {
    doc.addEventListener('visibilitychange', onVisibilityChange, { signal });
  }

  const sample = () => {
    if (disposed || doc?.hidden) {
      return { mask: 0, latched: 0, analogX: 0, analogY: 0, rawMask: 0, gamepadConnected: false };
    }
    const keyMask = computeKeyMask();
    const pad = samplePadRaw();

    // Release bits from ignoredPadMask as soon as the user lets go.
    if (ignoredPadMask !== 0) {
      ignoredPadMask &= pad.mask;
    }

    const filteredPadMask = (pad.mask & ~ignoredPadMask) >>> 0;
    const rawMask = (keyMask | filteredPadMask) >>> 0;

    if (suppressedUntilMs > 0 && now() < suppressedUntilMs) {
      currentMask = 0;
      prevMask = 0;
      return {
        mask: 0,
        latched: latchedMask >>> 0,
        analogX: 0,
        analogY: 0,
        rawMask,
        gamepadConnected: pad.connected,
      };
    }
    suppressedUntilMs = 0;

    const resolved = socd ? resolveSOCD(rawMask, socd) : rawMask;
    const edges = (resolved & ~prevMask) >>> 0;
    latchedMask = (latchedMask | edges) >>> 0;
    prevMask = resolved;
    currentMask = resolved;

    return {
      mask: resolved,
      latched: latchedMask,
      analogX: pad.x,
      analogY: pad.y,
      rawMask,
      gamepadConnected: pad.connected,
    };
  };

  const consumeLatches = () => {
    const out = latchedMask >>> 0;
    latchedMask = 0;
    return out;
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    abort.abort();
    clear();
    ignoredPadMask = 0;
    suppressedUntilMs = 0;
  };

  return {
    sample,
    consumeLatches,
    getMask: () => currentMask >>> 0,
    clear,
    suppressAfterPause,
    dispose,
  };
}
