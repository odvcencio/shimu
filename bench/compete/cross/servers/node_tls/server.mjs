import fs from 'node:fs';
import https from 'node:https';

const INDEX_HTML = Buffer.from(
  '<!doctype html>\n' +
  '<html lang="en">\n' +
  '<head>\n' +
  '<meta charset="utf-8">\n' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
  '<title>Shimu Cross-Framework Loopback Benchmark</title>\n' +
  '</head>\n' +
  '<body>\n' +
  '<header><h1>Cross-Framework Benchmark</h1></header>\n' +
  '<main>\n' +
  '<p>Identical HTTP/1.1 loopback payload served byte-for-byte across native runtimes.</p>\n' +
  '<ul>\n' +
  '<li>Item 1: alpha (active)</li>\n' +
  '<li>Item 2: beta (active)</li>\n' +
  '<li>Item 3: gamma (idle)</li>\n' +
  '</ul>\n' +
  '</main>\n' +
  '<footer><span>v1.0</span></footer>\n' +
  '</body>\n' +
  '</html>\n',
  'utf8',
);

const API_JSON = Buffer.from(
  '{"service":"shimu-cross-bench","status":"ok","items":[{"id":1,"name":"alpha","active":true},{"id":2,"name":"beta","active":true},{"id":3,"name":"gamma","active":false}],"version":"1.0"}',
  'utf8',
);

const HEALTH_TXT = Buffer.from('ok\n', 'utf8');
const NOT_FOUND_BODY = Buffer.from('not found\n', 'utf8');

const SEC_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

const INDEX_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Length': String(INDEX_HTML.length),
  ...SEC_HEADERS,
};
const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Content-Length': String(API_JSON.length),
  ...SEC_HEADERS,
};
const HEALTH_HEADERS = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Content-Length': String(HEALTH_TXT.length),
  ...SEC_HEADERS,
};
const NOT_FOUND_HEADERS = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Content-Length': String(NOT_FOUND_BODY.length),
  ...SEC_HEADERS,
};

function parseArgs() {
  let port = process.env.PORT ? Number(process.env.PORT) : 8443;
  let certPath = process.env.TLS_CERT || '';
  let keyPath = process.env.TLS_KEY || '';
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (a === '--port' && i + 1 < process.argv.length) {
      port = Number(process.argv[++i]);
    } else if (a === '--cert' && i + 1 < process.argv.length) {
      certPath = process.argv[++i];
    } else if (a === '--key' && i + 1 < process.argv.length) {
      keyPath = process.argv[++i];
    } else if (/^\d+$/.test(a)) {
      port = Number(a);
    }
  }
  return { port, certPath, keyPath };
}

const { port, certPath, keyPath } = parseArgs();
if (!certPath || !keyPath) {
  process.stderr.write('node_tls: --cert and --key are required (ephemeral runtime P-256 cert)\n');
  process.exit(2);
}

const options = {
  cert: fs.readFileSync(certPath),
  key: fs.readFileSync(keyPath),
  minVersion: 'TLSv1.3',
  maxVersion: 'TLSv1.3',
  ALPNProtocols: ['http/1.1'],
};

const server = https.createServer(options, (req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, INDEX_HEADERS);
    res.end(INDEX_HTML);
    return;
  }
  if (req.method === 'GET' && req.url === '/api/json') {
    res.writeHead(200, JSON_HEADERS);
    res.end(API_JSON);
    return;
  }
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, HEALTH_HEADERS);
    res.end(HEALTH_TXT);
    return;
  }
  res.writeHead(404, NOT_FOUND_HEADERS);
  res.end(NOT_FOUND_BODY);
});

server.keepAliveTimeout = 5000;
server.listen(port, '127.0.0.1', () => {
  const addr = server.address();
  process.stdout.write(`READY ${addr.port}\n`);
});
