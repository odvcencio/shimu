# Getting started

Shimu is a pure-Kuda web, 3D, and data framework named after **zeta Andromedae** (*Tianshimu*, eye of the heavenly pig). It ships zero-alloc HTTP routing, chunked SSR, CSRF actions, freestanding WebAssembly islands, KDB v1 binary DOM patching, DeltaDB storage, and WebGPU Scene3D.

## Prerequisites

- **Kuda v0.13.0+** (`kuda` on `PATH` or via `KUDA_BIN`)
- **`ftlc`** native backend (or `clang` / `gcc` / `zig cc`)
- Optional **`deltadbd`** when enabling `--with-cms` or RESP counters

## Add Shimu as a dependency

Reference Shimu directly in `kuda.toml` using a Go-style versioned dependency, with an optional `[replace]` block when hacking against a local checkout:

```toml
[package]
name = "myapp"
version = "0.1.0"
edition = "2026"

[dependencies]
shimu = "github.com/odvcencio/shimu@v0.1.0"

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

## Modern Kuda 0.13.0 idioms

Shimu embraces Kuda 0.13.0 ergonomics across both applications and core libraries:

```kuda
import (
    std.text
    shimu.net.http
)

const (
    BYTE_SLASH: u8 = 47u8
)

func envOr(name: str, fallback: str) -> str uses /env:ro {
    let val = os.env(name) ?? fallback
    guard val.len > 0 else { return fallback }
    return val
}

func firstByte(s: []u8) -> ?u8 {
    guard s.len > 0 else { return none }
    return some(s[0])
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
