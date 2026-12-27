# Kuda on Rails

Build the example from this directory with Kuda on `feat/kor-web-net-primitives`.
The server reads the compiled island from `dist/client.wasm` at runtime.

```sh
mkdir -p dist
kuda build --target=c23 -o dist/selftest main.kd
./dist/selftest
kuda build --target=wasm32 -o dist/client.wasm examples/kor-app/client.kd
kuda build --target=c23 -o dist/kor-server cmd/kor-server
./dist/kor-server
```

Open <http://127.0.0.1:8080/> and tap the button. The browser loads the island
with a small module served by `html.Boot`. Kuda computes the count, writes
one GSXM mailbox and reads the text view for the browser. No Node build is
required.

The example serves one request per connection and runs four worker fibers.
Each worker accepts 120 requests per minute. Requests fit in 4 KiB. Long-lived
streams occupy a worker. Use the exact loopback origin for browser requests.

| Route | Behavior |
| --- | --- |
| `GET /events` | Stream numbered beats and resume from `Last-Event-ID`. |
| `GET /ws` | Upgrade to WebSocket, echo unfragmented text or binary frames up to 2 KiB and answer pings and close frames. |
| `GET /session` | Issue a secure session cookie and return a CSRF token. Use HTTPS for the cookie flow. Restarting the example rotates the key. |
| `POST /tap` | Check the cookie and `X-CSRF-Token`. |
| `OPTIONS /tap` | Return the CORS policy. |

Run the network probe on a host that permits IPv4 and IPv6 loopback sockets.

```sh
kuda build --target=c23 -o dist/loopback examples/loopback
./dist/loopback
```

The probe checks TCP half-close, peer addresses, UDP replies and multi-descriptor
readiness. Both probes exit 0 on success. See [compiler gaps](COMPILER_GAPS.md)
for single-file check and run limitations.
