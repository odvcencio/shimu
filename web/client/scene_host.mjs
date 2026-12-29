// Standardized declarative 3D browser host for Shimu WASM applications.
// Coordinates ResizeObserver DPR sync, visibility/blur pause, keyboard and
// gamepad polling, fixed-step animation loop, KST1/KDB1/audio-cue routing,
// and optional binary WebSocket relay.

import { decodeAudioCues16 } from '../shell/shell.mjs';
import { applyKdb } from '../kdb/kdb.js';

/**
 * Create a declarative browser host bound to a canvas and Shimu renderer.
 */
export function createSceneHost(options = {}) {
  const {
    canvas = null,
    root = null,
    renderer = null,
    modules = null,
    audioSink = null,
    storage = null,
    wsUrl = '',
    fixedHz = 60,
    maxDtSec = 0.05,
    maxSteps = 5,
    onStep = null,
    onRender = null,
    onWsMessage = null,
    onError = null,
    applyKdbFn = applyKdb,
    decodeAudioFn = decodeAudioCues16,
  } = options;

  const win = options.windowObj ?? globalThis.window ?? null;
  const doc = options.documentObj ?? globalThis.document ?? null;
  const nav = options.navigatorObj ?? globalThis.navigator ?? null;
  const ResizeObsCtor = options.ResizeObserverCtor ?? globalThis.ResizeObserver ?? null;
  const WsCtor = options.wsCtor ?? globalThis.WebSocket ?? null;
  const rafFn = options.rafFn ?? (win?.requestAnimationFrame?.bind(win) ?? globalThis.requestAnimationFrame);
  const cafFn = options.cafFn ?? (win?.cancelAnimationFrame?.bind(win) ?? globalThis.cancelAnimationFrame);
  const nowFn = options.nowFn ?? (() => (globalThis.performance?.now?.() ?? Date.now()));

  const stepDt = 1 / Math.max(1, fixedHz);
  const keys = new Set();
  const cleanups = [];
  let running = false;
  let paused = false;
  let disposed = false;
  let rafId = 0;
  let lastTimeMs = 0;
  let accumulator = 0;
  let lastAudioSeq = -1;
  let socket = null;
  let resizeObs = null;

  function safeError(err) {
    if (typeof onError === 'function') {
      onError(err);
    }
  }

  function syncCanvasSize() {
    if (!canvas) return { width: 0, height: 0, dpr: 1 };
    const dpr = Math.max(1, Math.min(3, Number(win?.devicePixelRatio) || 1));
    const cssW = Math.max(1, Math.round(canvas.clientWidth || canvas.width || 1));
    const cssH = Math.max(1, Math.round(canvas.clientHeight || canvas.height || 1));
    const pxW = Math.max(1, Math.round(cssW * dpr));
    const pxH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== pxW) canvas.width = pxW;
    if (canvas.height !== pxH) canvas.height = pxH;
    renderer?.resize?.(pxW, pxH);
    return { width: pxW, height: pxH, dpr };
  }

  function clearInput() {
    keys.clear();
  }

  function onKeyDown(e) {
    if (e?.code) keys.add(e.code);
  }

  function onKeyUp(e) {
    if (e?.code) keys.delete(e.code);
  }

  function onBlur() {
    clearInput();
  }

  function onVisibilityChange() {
    if (doc?.hidden) {
      paused = true;
      clearInput();
    } else {
      paused = false;
      lastTimeMs = nowFn();
      accumulator = 0;
    }
  }

  function pollGamepads() {
    const pads = nav?.getGamepads?.();
    if (!pads) return [];
    const out = [];
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!p || !p.connected) continue;
      let buttons = 0;
      const bLen = Math.min(32, p.buttons?.length ?? 0);
      for (let b = 0; b < bLen; b++) {
        if (p.buttons[b]?.pressed) buttons |= (1 << b);
      }
      out.push({
        index: p.index ?? i,
        id: p.id ?? '',
        buttons: buttons >>> 0,
        axes: p.axes ? Array.from(p.axes) : [],
      });
    }
    return out;
  }

  function submitFrame(frame = {}) {
    if (disposed) return;
    if (frame.stageBytes && renderer && typeof renderer.render === 'function') {
      try {
        renderer.render(frame.stageBytes, {
          jointPalettes: frame.jointPalettes,
          particles: frame.particles,
          ribbons: frame.ribbons,
          decals: frame.decals,
          dt: frame.dt ?? stepDt,
        });
      } catch (err) {
        safeError(err);
      }
    }
    if (frame.uiBytes && root && typeof applyKdbFn === 'function') {
      try {
        applyKdbFn(frame.uiBytes, root);
      } catch (err) {
        safeError(err);
      }
    }
    if (frame.audioBytes && typeof audioSink === 'function') {
      try {
        const decoded = decodeAudioFn(frame.audioBytes);
        const fresh = [];
        for (const cue of decoded) {
          const seq = cue.seq >>> 0;
          if (seq > lastAudioSeq || lastAudioSeq < 0) {
            fresh.push(cue);
            lastAudioSeq = seq;
          }
        }
        if (fresh.length > 0) {
          audioSink(fresh);
        }
      } catch (err) {
        safeError(err);
      }
    }
  }

  function tick(tsMs) {
    if (!running || disposed) return;
    if (!paused) {
      const rawDt = Math.max(0, (tsMs - lastTimeMs) / 1000);
      lastTimeMs = tsMs;
      const clampedDt = Math.min(maxDtSec, rawDt);
      accumulator += clampedDt;
      let steps = 0;
      const pads = pollGamepads();
      while (accumulator >= stepDt && steps < maxSteps) {
        accumulator -= stepDt;
        steps++;
        if (typeof onStep === 'function') {
          try {
            onStep({ dt: stepDt, keys, gamepads: pads, modules });
          } catch (err) {
            safeError(err);
          }
        }
      }
      if (typeof onRender === 'function') {
        try {
          const out = onRender({ dt: clampedDt, alpha: accumulator / stepDt, modules });
          if (out) submitFrame(out);
        } catch (err) {
          safeError(err);
        }
      }
    } else {
      lastTimeMs = tsMs;
    }
    if (running && !disposed && typeof rafFn === 'function') {
      rafId = rafFn(tick);
    }
  }

  function attachListeners() {
    if (win?.addEventListener) {
      win.addEventListener('keydown', onKeyDown);
      win.addEventListener('keyup', onKeyUp);
      win.addEventListener('blur', onBlur);
      cleanups.push(() => {
        win.removeEventListener('keydown', onKeyDown);
        win.removeEventListener('keyup', onKeyUp);
        win.removeEventListener('blur', onBlur);
      });
    }
    if (doc?.addEventListener) {
      doc.addEventListener('visibilitychange', onVisibilityChange);
      cleanups.push(() => doc.removeEventListener('visibilitychange', onVisibilityChange));
    }
    if (canvas && typeof ResizeObsCtor === 'function') {
      resizeObs = new ResizeObsCtor(() => syncCanvasSize());
      resizeObs.observe(canvas);
      cleanups.push(() => {
        resizeObs?.disconnect?.();
        resizeObs = null;
      });
    }
    if (wsUrl && typeof WsCtor === 'function') {
      socket = new WsCtor(wsUrl);
      socket.binaryType = 'arraybuffer';
      const msgHandler = (evt) => {
        if (typeof onWsMessage === 'function') {
          onWsMessage(evt.data);
        }
      };
      const errHandler = (err) => safeError(err);
      socket.addEventListener?.('message', msgHandler);
      socket.addEventListener?.('error', errHandler);
      cleanups.push(() => {
        socket?.removeEventListener?.('message', msgHandler);
        socket?.removeEventListener?.('error', errHandler);
        socket?.close?.();
        socket = null;
      });
    }
  }

  function sendWs(data) {
    if (!socket || socket.readyState !== 1) return false;
    socket.send(data);
    return true;
  }

  function start() {
    if (running || disposed) return;
    attachListeners();
    syncCanvasSize();
    running = true;
    paused = !!doc?.hidden;
    lastTimeMs = nowFn();
    accumulator = 0;
    if (typeof rafFn === 'function') {
      rafId = rafFn(tick);
    }
  }

  function stop() {
    if (!running) return;
    running = false;
    if (rafId && typeof cafFn === 'function') {
      cafFn(rafId);
      rafId = 0;
    }
  }

  function stepOnce(dt = stepDt) {
    if (disposed) return;
    const pads = pollGamepads();
    onStep?.({ dt, keys, gamepads: pads, modules });
    const out = onRender?.({ dt, alpha: 0, modules });
    if (out) submitFrame(out);
  }

  function dispose() {
    if (disposed) return;
    stop();
    disposed = true;
    clearInput();
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      try {
        fn();
      } catch (err) {
        safeError(err);
      }
    }
  }

  return {
    start,
    stop,
    stepOnce,
    submitFrame,
    syncCanvasSize,
    pollGamepads,
    sendWs,
    getKeys: () => Array.from(keys),
    getState: () => ({ running, paused, disposed, lastAudioSeq, keyCount: keys.size }),
    dispose,
  };
}
