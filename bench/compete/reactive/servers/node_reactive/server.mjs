import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const WAL_MAGIC = 0x314c4157; // "WAL1"

function resolveArgs() {
  let port = process.env.PORT ? Number(process.env.PORT) : 8080;
  let walPath = process.env.WAL_PATH || '/tmp/node_reactive.wal';
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (a === '--port' && i + 1 < process.argv.length) {
      port = Number(process.argv[++i]);
    } else if (a === '--wal' && i + 1 < process.argv.length) {
      walPath = process.argv[++i];
    } else if (/^\d+$/.test(a)) {
      port = Number(a);
    }
  }
  return { port, walPath };
}

function wsAcceptKey(key) {
  return crypto.createHash('sha1').update(key.trim() + WS_GUID).digest('base64');
}

function encodeWsTextFrame(payload) {
  const n = payload.length;
  if (n < 126) {
    const frame = Buffer.allocUnsafe(2 + n);
    frame[0] = 0x81; // FIN + text opcode
    frame[1] = n;
    payload.copy(frame, 2);
    return frame;
  }
  const frame = Buffer.allocUnsafe(4 + n);
  frame[0] = 0x81;
  frame[1] = 126;
  frame.writeUInt16BE(n, 2);
  payload.copy(frame, 4);
  return frame;
}

function walAppendSync(fd, rev, total, delta) {
  const rec = Buffer.allocUnsafe(24);
  rec.writeBigUInt64LE(BigInt(rev), 0);
  rec.writeBigInt64LE(BigInt(total), 8);
  rec.writeInt32LE(delta | 0, 16);
  rec.writeUInt32LE(WAL_MAGIC, 20);
  let off = 0;
  while (off < rec.length) {
    off += fs.writeSync(fd, rec, off, rec.length - off);
  }
  fs.fsyncSync(fd);
}

function extractDelta(urlPath) {
  const qIdx = urlPath.indexOf('?');
  if (qIdx < 0) return 1;
  const params = new URLSearchParams(urlPath.slice(qIdx + 1));
  if (!params.has('delta')) return 1;
  const raw = params.get('delta');
  if (!/^\d{1,10}$/.test(raw)) return null;
  const v = Number(raw);
  if (!Number.isSafeInteger(v) || v < 1 || v > 2147483647) return null;
  return v;
}

function parityOf(v) {
  return (v & 1) === 0 ? 'even' : 'odd';
}

const { port, walPath } = resolveArgs();
const walFd = fs.openSync(walPath, 'w+');
const clients = [];
let total = 0;
let rev = 0;
let walPoisoned = false;

function removeClient(sock) {
  const idx = clients.indexOf(sock);
  if (idx >= 0) clients.splice(idx, 1);
}

function closeAll() {
  for (const c of clients) c.destroy();
  clients.length = 0;
  try {
    fs.closeSync(walFd);
  } catch {}
}

const server = http.createServer((req, res) => {
  const urlPath = req.url || '/';
  const drain = () => new Promise((resolve) => {
    req.resume();
    req.on('end', resolve);
  });

  if (urlPath.startsWith('/health')) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': 3, Connection: 'close' });
    res.end('ok\n');
    return;
  }

  if (urlPath.startsWith('/count')) {
    const body = String(clients.length);
    const keep = req.headers.connection && req.headers.connection.toLowerCase() === 'keep-alive';
    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      Connection: keep ? 'keep-alive' : 'close',
    });
    res.end(body);
    return;
  }

  if (urlPath.startsWith('/state')) {
    const body = JSON.stringify({ rev, total, parity: parityOf(total), sent: clients.length });
    const keep = req.headers.connection && req.headers.connection.toLowerCase() === 'keep-alive';
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
      Connection: keep ? 'keep-alive' : 'close',
    });
    res.end(body);
    return;
  }

  if (urlPath.startsWith('/api/mutate')) {
    drain().then(() => {
      if (walPoisoned) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' });
        res.end('wal poisoned after prior failure\n');
        return;
      }
      const delta = extractDelta(urlPath);
      if (delta === null) {
        const msg = 'invalid delta (expected 1..2147483647)\n';
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': Buffer.byteLength(msg), Connection: 'keep-alive' });
        res.end(msg);
        return;
      }
      if (!Number.isSafeInteger(total + delta)) {
        const msg = 'total overflow\n';
        res.writeHead(409, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': Buffer.byteLength(msg), Connection: 'keep-alive' });
        res.end(msg);
        return;
      }
      const nextTotal = total + delta;
      const nextRev = rev + 1;
      try {
        walAppendSync(walFd, nextRev, nextTotal, delta);
      } catch {
        walPoisoned = true;
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' });
        res.end('wal fsync failed\n');
        return;
      }
      total = nextTotal;
      rev = nextRev;
      const parity = parityOf(total);
      const diff = Buffer.from(`{"rev":${rev},"total":${total},"parity":"${parity}"}`);
      const frame = encodeWsTextFrame(diff);
      let sent = 0;
      for (let i = clients.length - 1; i >= 0; i--) {
        const s = clients[i];
        if (s.destroyed || !s.writable) {
          clients.splice(i, 1);
          continue;
        }
        try {
          s.write(frame);
          sent++;
        } catch {
          s.destroy();
          clients.splice(i, 1);
        }
      }
      const body = `{"rev":${rev},"total":${total},"parity":"${parity}","sent":${sent}}`;
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        Connection: 'keep-alive',
      });
      res.end(body);
    });
    return;
  }

  if (urlPath.startsWith('/quit')) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': 4, Connection: 'close' });
    res.end('bye\n', () => {
      closeAll();
      server.close();
      process.exit(0);
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': 10, Connection: 'close' });
  res.end('not found\n');
});

server.keepAliveTimeout = 60000;
server.on('connection', (sock) => sock.setNoDelay(true));

server.on('upgrade', (req, sock) => {
  const urlPath = req.url || '/';
  if (!urlPath.startsWith('/ws')) {
    sock.destroy();
    return;
  }
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    sock.destroy();
    return;
  }
  sock.setNoDelay(true);
  const accept = wsAcceptKey(key);
  sock.write(
    `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
  sock.on('end', () => {
    removeClient(sock);
  });
  sock.on('error', () => {
    removeClient(sock);
  });
  sock.on('close', () => {
    removeClient(sock);
  });
  clients.push(sock);
});

server.listen(port, '127.0.0.1', () => {
  const addr = server.address();
  process.stdout.write(`READY ${addr.port}\n`);
});
