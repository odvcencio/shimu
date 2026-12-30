# Zero-glue reactive `.kdm` example

Single-file reactive application ([`pages/app.kdm`](./pages/app.kdm), placed under `pages/` so Kuda's native `.kdm` loader for `examples/reactive_kdm/` does not try to transpile `shimu.web.split` directives directly) compiled by `shimu.web.split` into:

- `static_gen.kd` (`BuildTime` HTML shell, 0 B JS / 0 B Wasm)
- `graph_gen.kd` (`shimu.web.graph.Graph` + `ScopedHub` + `KDB1`/SSE patch encoder)
- `server_gen.kd` (`GET /`, `GET /api/state`, `GET /api/live`, `POST /api/action/<name>` with CSRF + RBAC)
- `browser/island_gen.kd` (compact `x.browser` client with `@optimistic` preview, `KDB1` reconciliation, and automatic rollback on non-2xx responses)

Run the end-to-end test from the repository root:

```sh
kuda test examples/reactive_kdm
```
