# Getting started

Shimu is a pure-Kuda web, 3D, and data framework named after **zeta Andromedae** (*Tianshimu*, eye of the heavenly pig). It ships zero-alloc HTTP routing, chunked SSR, CSRF actions, freestanding WebAssembly islands, KDB v1 binary DOM patching, DeltaDB storage, and WebGPU Scene3D.

## Prerequisites

- **Kuda v0.14.0+** (`kuda` on `PATH` or via `KUDA_BIN`) — ships `std/http` in the standard library
- **`ftlc`** native backend (or `clang` / `gcc` / `zig cc`)
- Optional **`deltadbd`** when enabling `--with-cms` or RESP counters

## Add Shimu as a dependency

Reference Shimu directly in `kuda.toml` using a Go-style versioned dependency, with an optional `[replace]` block when hacking against a local checkout:

```toml
[package]
module = "github.com/example/myapp"
version = "0.1.0"
edition = "2026"

[dependencies]
shimu = "github.com/odvcencio/shimu@v0.4.0"

[replace]
# Optional local override for development
# "github.com/odvcencio/shimu" = { path = "../shimu" }

[targets]
enabled = ["bin", "wasm32"]

[capabilities]
allow = ["/net:rw", "/fs:ro", "/clock:ro", "/rand:ro"]
```

## Scaffold a new project

Build the `shimu` CLI from a checkout, verify your toolchain with `doctor`, and scaffold a fullstack app or JSON API:

```sh
export SHIMU_PATH="$PWD"
kuda build --no-cache -o dist/shimu ./cmd/shimu
./dist/shimu doctor
./dist/shimu new journal --name journal --with-cms --with-3d
cd journal
kuda check .
kuda build -o app .
./app
```

For a minimal JSON service, pass `--template api`:

```sh
./dist/shimu new service --template api --name service
```

## Modern Kuda 0.14.0 idioms (`std/http` + Shimu)

Kuda's `"std/http"` owns HTTP/1.1 protocol, `Request`, `Response`, `ChunkWriter`, `Listener`, and `ByteRange`. Shimu layers framework features (static dir serving, auth/CSRF, WebSockets, SSE, KDB, DeltaDB, Scene3D) cleanly on top — **Go : Kuda :: GoSX : Shimu**:

```kuda
import (
    "std/http"
    "std/text"
    "github.com/odvcencio/shimu/net/static"
)

func handle(res: &http.Response, req: &http.Request) uses /net:rw, /fs:ro {
    if req.Is(.Get, b"/healthz") {
        res.OK(b"ok\n")
        return
    }
    if static.Serve(res, req, b"public", b"public, max-age=300", true) {
        return
    }
    res.NotFound(b"Not found\n")
}
```

Use grouped `import (...)` and `const (...)` blocks, `guard ... else { ... }` for preconditions, `??` with `?T` optionals, receiver methods `func (r: &mut ...)`, `for i, b in slice` loops, and Swift-style dedented `"""..."""` multiline strings (converted via `str.as_bytes(...)` when passing byte slices).

## 3-tier JS budget

Every route ships only the client bytes it actually uses:

| Tier | Example routes | Client JS |
| --- | --- | --- |
| Static HTML | `/`, `/docs`, `/docs/<slug>` | `0 B` (zero `<script>` tags) |
| KDB v1 Patch Studio | `/kdb` | `kdb-inspector.js` (`<2 KB`) + `kdb_demo.wasm` |
| WebGPU Scene3D | `/scene3d` | `galaxy-host.js` + `galaxy.wasm` |
