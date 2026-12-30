# Compiler gaps

Status verified against **Kuda `v0.23.0`** (`79871660`, including PRs `#427–#430`, `#473`, `#484`, `#494`, `#497–#500`, `#502`, `#503`, `#510`, `#511`, `#515`, and `#517`) on Linux amd64.

The [documentation site](site/README.md), `examples/kdm_app`, `examples/markup`, and Shimu's Cycle 1–4 packages all build, verify, and test cleanly with native Kuda.

```sh
kuda check site/pages
kuda test examples/kdm_app
kuda run examples/markup
```

## Still open in Kuda `v0.23.0` (`79871660`)

### 1. Host-capability packages on `--target=wasm32` (by design)

Single-file and directory `--target=wasm32` builds link pure `std.text` and `std.json` (including qualified imports, selective imports with aliases, constant-only imports, local `const` shadowing, and full `T ! E` / `void ! E` error unions such as `std.json.ReadU64`) with zero Wasm imports (`kuda#511`, `kuda#515`). Host-capability packages such as `std.http` remain intentionally rejected with `cannot link trusted package import`.

### 2. Legacy `--target=js --browser-runtime` flag

The older [Facet example](examples/shimu-app/client.kd) references two JS runtime bundles emitted by the retired Go-based compiler's `--target=js --browser-runtime` and `--gpu-runtime` flags. Native Kuda replaces these with `--target=browser [--compact]` (`x.browser`).

```text
$ kuda build --target=js --browser-runtime -o boot.js
kuda: unknown flag "--browser-runtime" for "kuda build"
```

New apps use the pure-Kuda generated modules in [`web/runtime/`](web/runtime) and `kuda run cmd/browser` instead.

## Resolved since Kuda `0.18.0`

Every item below was checked against Kuda `v0.23.0` (`79871660`) and is no longer a blocker:

| Former gap / upstream item | Resolution in Kuda `v0.23.0` |
| --- | --- |
| `--target=wasm32` selective imports & aliases | **RESOLVED** (`#515`, `79871660`): `WasmLinkBindSelect`/`lw_select` with aliases, constant-only imports, local `const` shadowing, and aliased error enums in `fail`/`match` (47/47 `test_kudac_wasm_std`) |
| `--target=wasm32` error-union (`!T` / `void ! E`, `json.ReadU64`) | **RESOLVED** (`#515`, `79871660`): full `T ! E` and `void ! E` lowering, explicit local `! E` annotations, `IR_STMT_TRAP`, and `u64` size/frame overflow checks |
| `gpu.dispatch_spirv` native `KD2415` in `stdlib/render` | **RESOLVED** (`#515`, `79871660`): fallback stub in `runtime/system.kd` with `/gpu:rw` Vulkan override (`check stdlib/render`: `515 declarations`) |
| `--target=wasm32` `std.text` / pure `std.json` single-file lowering | **RESOLVED** (`#511`, `b5afa6d4`): zero-import linking of `std.text` and pure `std.json` writer/scanner helpers |
| `.kdm` components (`KD2415`) | Supported natively (`kuda check site/pages`: `check passed (101 declarations)`) |
| `@mdpp` / `@mdpp_file` intrinsics (`KD2415`) | Supported natively (`std.mdpp`, verified with `kuda check`) |
| `--target=wasm32` receiver methods | Lowered cleanly (`method.wasm` compiles and exports `Press`) |
| `--target=wasm32` optional `?T` / `??` | Lowered cleanly (`opt2.wasm` compiles and exports `find`, `Pick`) |
| `--target=wasm32` fixed byte-order (`u32le`) | Lowered cleanly (`le.wasm` compiles and exports `Magic`) |
| `--target=wasm32` `@export("name")` ignored | Honored (`@export("add_two")` exports `add_two`) |
| Fixed-array `.as_bytes()` (`KD2415`) | Supported natively (`check passed`) |
| Incubator `x.*` stdlib layout | Promoted to `std.*` (`#484`); `x.browser` remains the browser emitter import |
| RFC 7301 ALPN negotiation | `OfferAlpn` / `NegotiatedAlpn` with fatal alert `120` (`#502`) |
| `@constant_time` tail/inline callee audit | Single `return g(x)` and inlined callees audited (`#502`) |
| Operators on `&T` / `chan<T>` references | Rejected cleanly in sema (`KD2015 incompatible operation: &i32 < &i32`, `#502`) |
| `std.plan9` `ExportDirHandleFrame` symlinks | Refuses symlinks with `P9_ELOOP` and filters `TREADDIR` (`#502`) |
| `--tape` `nanosleep` syscall & `EINTR` | Syscall `35` + `EINTR` `rem` restoration supported (`#502`) |
| `v0.20.0` 8 MiB bootstrap bundle cap | Slim two-stage bootstrap via `kudac/standalone/bootstrap.libs` (`#502`) |
| P-256 stack clearing in `std.ec` | `SignDeterministic` and `PublicKey` clear stack copies (`#499`) |
| TLS/mTLS test certificate expiry & hardening | Dynamic clock-based certs + mTLS peer reset & scheme checks (`#494`) |
| Generic traits, selective imports, `match` polish | Landed in `#429–#430` |
| Capability scopes, `rfork`, `--seal=strict`, ML-DSA-65 receipts | Landed in `#428` (`kuda verify-receipt`) |
| Zero-Go CLI, `kuda miri`, `kuda sim`, `pprof`, `fix`, `mod` | Landed in `#427` |
| `kuda verify` float division precision | Distinguishes proven non-zero vs known/possible zero (`#473`) |
| Kuda site pinned to `shimu@v0.8.1` | Landed in `#503` |
