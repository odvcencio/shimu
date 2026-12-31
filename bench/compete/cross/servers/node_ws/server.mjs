import crypto from 'node:crypto';
import net from 'node:net';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const KDB1_PAYLOAD_LEN = 64;

function resolvePort() {
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (a === '--port' && i + 1 < process.argv.length) return Number(process.argv[i + 1]);
    if (/^\d+$/.test(a)) return Number(a);
  }
  return process.env.PORT ? Number(process.env.PORT) : 8080;
}

function wsAcceptKey(key) {
  return crypto.createHash('sha1').update(key.trim() + WS_GUID).digest('base64');
}

function buildKdb1Frame(rev) {
  const frame = Buffer.allocUnsafe(2 + KDB1_PAYLOAD_LEN);
  frame[0] = 0x82; // FIN + binary opcode
  frame[1] = KDB1_PAYLOAD_LEN;
  frame.writeUInt32LE(0x3142444b, 2); // "KDB1"
  frame[6] = 1;
  frame[7] = 0x10;
  frame[8] = 1;
  frame[9] = 0;
  frame.writeUInt32LE(rev >>> 0, 10);
  frame.writeUInt32LE(0x01020304, 14);
  frame.writeUInt32LE(36, 18);
  frame[22] = 4;
  frame[23] = 0;
  frame[24] = 1;
  frame[25] = 0;
  frame[26] = 110; // n
  frame[27] = 111; // o
  frame[28] = 100; // d
  frame[29] = 101; // e
  for (let i = 0; i < 36; i++) frame[30 + i] = 65 + (i % 26);
  return frame;
}

function parseHttpRequest(raw) {
  const end = raw.indexOf('\r\n\r\n');
  if (end < 0) return null;
  const text = raw.subarray(0, end).toString('latin1');
  const lines = text.split('\r\n');
  const parts = lines[0].split(' ');
  const headers = {};
  for (let i = 1; i < lines.length; i++) {
    const colon = lines[i].indexOf(':');
    if (colon > 0) {
      headers[lines[i].slice(0, colon).trim().toLowerCase()] = lines[i].slice(colon + 1).trim();
    }
  }
  return { path: parts[1] || '/', headers, consumed: end + 4 };
}

function extractRev(path) {
  const m = /rev=(\d+)/.exec(path);
  return m ? Number(m[1]) >>> 0 : 0;
}

function writePlain(sock, val, keep) {
  const body = String(val);
  sock.write(
    `HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: ${body.length}\r\nConnection: ${keep ? 'keep-alive' : 'close'}\r\n\r\n${body}`,
  );
}

const clients = [];
const port = resolvePort();

const server = net.createServer((sock) => {
  sock.setNoDelay(true);
  let buf = Buffer.alloc(0);
  let upgraded = false;
  let ctrlMode = false;

  const onData = (chunk) => {
    buf = buf.length === 0 ? chunk : Buffer.concat([buf, chunk]);
    while (!upgraded) {
      const req = parseHttpRequest(buf);
      if (!req) return;
      buf = buf.subarray(req.consumed);

      if (req.path.startsWith('/ws') && !ctrlMode) {
        const key = req.headers['sec-websocket-key'];
        if (!key) {
          sock.destroy();
          return;
        }
        const accept = wsAcceptKey(key);
        sock.write(
          `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
        );
        upgraded = true;
        clients.push(sock);
        sock.removeListener('data', onData);
        sock.on('error', () => {});
        return;
      }

      if (req.path.startsWith('/trigger')) {
        ctrlMode = true;
        const frame = buildKdb1Frame(extractRev(req.path));
        let sent = 0;
        for (let i = 0; i < clients.length; i++) {
          if (!clients[i].destroyed && clients[i].write(frame)) sent++;
          else if (!clients[i].destroyed) sent++;
        }
        writePlain(sock, sent, true);
        continue;
      }

      if (req.path.startsWith('/count')) {
        writePlain(sock, clients.length, ctrlMode);
        if (!ctrlMode) {
          sock.end();
          return;
        }
        continue;
      }

      if (req.path.startsWith('/quit')) {
        sock.end('HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 4\r\nConnection: close\r\n\r\nbye\n');
        for (const c of clients) c.destroy();
        server.close();
        process.exit(0);
      }

      sock.end('HTTP/1.1 404 Not Found\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 10\r\nConnection: close\r\n\r\nnot found\n');
      return;
    }
  };

  sock.on('data', onData);
  sock.on('error', () => {});
});

server.listen(port, '127.0.0.1', () => {
  const addr = server.address();
  process.stdout.write(`READY ${addr.port}\n`);
});
