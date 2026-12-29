// Standardized binary WebSocket relay client with exponential backoff
// reconnect and clean lifecycle teardown.

export const NET_STATE = Object.freeze({
  IDLE: 'idle',
  CONNECTING: 'connecting',
  OPEN: 'open',
  RECONNECTING: 'reconnecting',
  CLOSED: 'closed',
});

function toBinaryPayload(data) {
  if (data instanceof Uint8Array) {
    if (data.byteOffset === 0 && data.byteLength === data.buffer.byteLength) {
      return data;
    }
    return data.subarray(0, data.byteLength);
  }
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  throw new TypeError('net_bridge.send requires a Uint8Array, TypedArray, or ArrayBuffer');
}

function normalizeIncomingBytes(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return null;
}

export function createNetBridge(options = {}) {
  const {
    url = '',
    protocols,
    WebSocketImpl = globalThis.WebSocket,
    reconnectMs = 500,
    maxReconnectMs = 30000,
    backoffFactor = 2,
    jitter = 0,
    maxRetries = 5,
    autoConnect = true,
    setTimeoutFn = (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeoutFn = (id) => globalThis.clearTimeout(id),
    randomFn = Math.random,
    onPacket = null,
    onStateChange = null,
    onError = null,
  } = options;

  let ws = null;
  let state = NET_STATE.IDLE;
  let disposed = false;
  let intentionalClose = false;
  let attempt = 0;
  let retryTimer = null;
  let packetsReceived = 0;
  let packetsSent = 0;
  let bytesReceived = 0;
  let bytesSent = 0;

  const setState = (next, info = {}) => {
    if (state === next && info.delayMs === undefined) return;
    state = next;
    if (!disposed) {
      onStateChange?.(state, { state, attempt, ...info });
    }
  };

  const cancelRetry = () => {
    if (retryTimer !== null) {
      clearTimeoutFn(retryTimer);
      retryTimer = null;
    }
  };

  const detachSocket = (sock) => {
    if (!sock) return;
    sock.onopen = null;
    sock.onmessage = null;
    sock.onerror = null;
    sock.onclose = null;
  };

  const computeDelay = (retryIndex) => {
    const base = Math.min(maxReconnectMs, reconnectMs * Math.pow(backoffFactor, Math.max(0, retryIndex - 1)));
    if (jitter > 0) {
      const span = base * Math.min(1, jitter);
      return Math.max(0, Math.round(base + (randomFn() * 2 - 1) * span));
    }
    return Math.max(0, Math.round(base));
  };

  const scheduleReconnect = (code, reason) => {
    if (disposed || intentionalClose || attempt >= maxRetries || !url) {
      setState(NET_STATE.CLOSED, { code, reason });
      return;
    }
    attempt += 1;
    const delayMs = computeDelay(attempt);
    setState(NET_STATE.RECONNECTING, { code, reason, delayMs });
    if (disposed || intentionalClose || state !== NET_STATE.RECONNECTING) return;
    retryTimer = setTimeoutFn(() => {
      retryTimer = null;
      if (!disposed && !intentionalClose) openSocket();
    }, delayMs);
  };

  const openSocket = () => {
    if (disposed || !url) return false;
    if (typeof WebSocketImpl !== 'function') {
      const err = new Error('WebSocket implementation unavailable');
      onError?.(err);
      setState(NET_STATE.CLOSED, { reason: err.message });
      return false;
    }
    cancelRetry();
    intentionalClose = false;
    if (ws) {
      detachSocket(ws);
      try { ws.close(); } catch {}
      ws = null;
    }
    setState(NET_STATE.CONNECTING);
    if (disposed || intentionalClose || state !== NET_STATE.CONNECTING) return false;
    let sock;
    try {
      sock = protocols !== undefined
        ? new WebSocketImpl(url, protocols)
        : new WebSocketImpl(url);
    } catch (err) {
      onError?.(err);
      scheduleReconnect(1006, err?.message || 'construct failed');
      return false;
    }
    ws = sock;
    sock.binaryType = 'arraybuffer';

    sock.onopen = () => {
      if (disposed || ws !== sock) return;
      attempt = 0;
      setState(NET_STATE.OPEN);
    };

    sock.onmessage = (ev) => {
      if (disposed || ws !== sock) return;
      const bytes = normalizeIncomingBytes(ev?.data);
      if (!bytes) return;
      packetsReceived += 1;
      bytesReceived += bytes.byteLength;
      onPacket?.(bytes, ev);
    };

    sock.onerror = (ev) => {
      if (disposed || ws !== sock) return;
      onError?.(ev?.error || ev);
    };

    sock.onclose = (ev) => {
      if (ws !== sock) return;
      detachSocket(sock);
      ws = null;
      if (disposed) {
        state = NET_STATE.CLOSED;
        return;
      }
      const code = ev?.code ?? 1006;
      const reason = ev?.reason ?? '';
      if (intentionalClose) {
        setState(NET_STATE.CLOSED, { code, reason });
        return;
      }
      scheduleReconnect(code, reason);
    };
    return true;
  };

  const connect = () => {
    if (disposed) return false;
    if (state === NET_STATE.OPEN || state === NET_STATE.CONNECTING) return true;
    attempt = 0;
    return openSocket();
  };

  const send = (data) => {
    const payload = toBinaryPayload(data);
    if (disposed || !ws || ws.readyState !== 1) return false;
    ws.send(payload);
    packetsSent += 1;
    bytesSent += payload.byteLength;
    return true;
  };

  const close = (code = 1000, reason = '') => {
    if (disposed) return;
    intentionalClose = true;
    cancelRetry();
    if (ws) {
      const sock = ws;
      ws = null;
      detachSocket(sock);
      try { sock.close(code, reason); } catch {}
    }
    setState(NET_STATE.CLOSED, { code, reason });
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    intentionalClose = true;
    cancelRetry();
    if (ws) {
      const sock = ws;
      ws = null;
      detachSocket(sock);
      try { sock.close(1000, 'disposed'); } catch {}
    }
    state = NET_STATE.CLOSED;
  };

  if (autoConnect && url) {
    openSocket();
  }

  return {
    connect,
    send,
    close,
    dispose,
    getState: () => state,
    getAttempt: () => attempt,
    isOpen: () => !disposed && state === NET_STATE.OPEN && ws?.readyState === 1,
    stats: () => ({
      state,
      attempt,
      packetsReceived,
      packetsSent,
      bytesReceived,
      bytesSent,
      disposed,
    }),
  };
}
