# Embedded Reactive Notes Example

Single-binary reactive `.kdm` app backed by `shimu.web.store.embedded` (in-process DeltaDB KV + BM25 full-text search + snippet highlighting) with zero external database process.

## Run

```bash
kuda run . -- --build .split_out
SHIMU_ISLAND_JS=.split_out/island.js ./.split_out/server_bin --addr 127.0.0.1:8080 --data-dir data/embedded_notes
```

## Verify

```bash
kuda test .
```

Routes served by the compiled native binary (`server_bin`):
- `GET /` — SSR HTML + embedded CSRF token + initial state
- `GET /island.js` — compact browser reactive client
- `GET /api/state` — current reactive graph JSON snapshot
- `GET /api/live` — SSE (`text/event-stream`) or binary KDB1 (`Accept: application/octet-stream`)
- `GET /api/search?q=...` — live BM25 full-text search with escaped `<mark>...</mark>` snippets
- `POST /api/session` — bearer-token -> HMAC-signed session cookie + CSRF
- `POST /api/action/<name>` — CSRF/RBAC-checked mutations persisted durably to disk
