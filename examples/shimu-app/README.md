# `examples/shimu-app`

Zero-capability Facet + KDB1 island example built with native Kuda `--target=wasm32` and the pure-Kuda browser modules in [`web/runtime/`](../../web/runtime) (`kuda run cmd/browser`).

```sh
# Run native smoke check and unit tests
kuda run examples/shimu-app
kuda test examples/shimu-app

# Build freestanding Wasm island (zero Wasm imports)
kuda build --target=wasm32 examples/shimu-app examples/shimu-app/client.wasm

# Verify pure-Kuda browser runtime modules
kuda run cmd/browser -- --check
```

Exports:
- `shimu_dispatch(action, value)` / `shimu_frame()` / `shimu_byte(i)`: standard KDB1 island ABI consumed by `web/runtime/islands.js`.
- `shimu_event`: Facet shared-signal update entrypoint backed by `shimu.examples.facet.dom`.
