import http from 'node:http';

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

const INDEX_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Length': String(INDEX_HTML.length),
};
const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Content-Length': String(API_JSON.length),
};
const HEALTH_HEADERS = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Content-Length': String(HEALTH_TXT.length),
};
const NOT_FOUND_BODY = Buffer.from('not found\n', 'utf8');
const NOT_FOUND_HEADERS = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Content-Length': String(NOT_FOUND_BODY.length),
};

function resolvePort() {
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (a === '--port' && i + 1 < process.argv.length) {
      return Number(process.argv[i + 1]);
    }
    if (/^\d+$/.test(a)) {
      return Number(a);
    }
  }
  if (process.env.PORT) {
    return Number(process.env.PORT);
  }
  return 8080;
}

const port = resolvePort();
const server = http.createServer((req, res) => {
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
