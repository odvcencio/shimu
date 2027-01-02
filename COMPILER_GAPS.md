# Compiler gaps

Status verified against **Kuda `v0.25.0`** (`bf16be6e`, including Waves A–E `#702`–`#706`) and **DeltaDB `v0.10.0`** (`ee25baa`) on Linux amd64.

**0 legacy compiler gaps remain open on Kuda `v0.25.0` or `v0.26.0`.** (Transitive `KD4201` `uses /net:rw` annotations enforced since Kuda `#715` / `v0.26.0` are applied across `web/graph/`, `web/graph/watch/`, `web/split/`, `web/replay/`, `web/mesh_hub/`, and `bench/compete/`.)

Recent resolutions in **Kuda `v0.25.0`** (on top of `v0.24.0`–`v0.24.2` and **DeltaDB `v0.9.0`–`v0.10.0`**):
- **Parallel MIR codegen & per-function cache (`kuda#669`, `kuda#675`):** `--jobs=<N>` / `-j <N>` / `KUDA_JOBS=<N>` and `KDFN1` / `.kfc` content-addressed relocatable function cache.
- **MIR-lowered `@grad` autodiff & portable `@kernel` (`kuda#668`, `kuda#670`):** compile-time reverse-mode SSA AD (`@grad_of`, `@value_and_grad`) and cross-GPU `--target=ptx|wgsl|metal|spirv`.
- **Browser OpenPBR & 4 MiB module cap (`kuda#690`, `kuda#696`):** expanded browser module limit without enlarging native IR buffers, plus 1440p WebGPU terrain/OpenPBR upgrades.
- **Proof-carrying receipts & hardening Waves A–E (`kuda#640`, `kuda#644`, `kuda#654`, `kuda#702`–`#706`):** `--proof`/`--require-proof`, static `@requires`/`@ensures` verification, verifier disjunction soundness, `arena`/`rfork` mutation tracking, fail-closed crypto/9P/HTTP/HTTPS/atomic-write fixes, and `fmt` ASI/comment fixes.
- **Kuda Style Guide & `kuda style` CLI (`kuda#552`):** `docs/KUDA_STYLE_GUIDE.md` + offline `kuda style [--json] [section]`.
- **Go-style recursive `kuda test ./...` (`kuda#552`):** multi-package discovery, nested `kuda.toml` boundaries, symlink checks, `--list`/`--json`/`--fn`/`--changed`/`--require-tests`, plus `KD7020`/`KD7021` strict-lint rules.
- **Zero-arg lambdas `|| expr` / `|| { ... }` (`kuda#552`):** native, browser ESM, formatter, and tuple capture preservation.
- **Native builtins (`kuda#552`):** `net.local_addr`, descriptor-relative no-follow `fs.remove_all`, and `os.arg`.
- **`kuda verify` signed integer params & guarded arithmetic (`kuda#552`, `kuda#554`, `kuda#555`):** `i8`..`i64`/`isize`, sound subgraph isolation, `vb_new`/`vb_same` guarded-interning soundness (matching `guarded` state while keeping literal constants unguarded), and `vb_finite` compound bounds fix.
- **`PKG_CAP_GPU_RW` & `scan_package` queue `2048` (`kuda#548`):** unblocked explicit `[capabilities]` with `/gpu:rw` in `web/cgi/gpuworker/kuda.toml` and eliminated `KD5012` on large packages.
- **DeltaDB `v0.10.0` (`deltadb#39`/`#40`):** independent embedded contexts, `extraSeq`/`extraCommitted` checkpoint mutation tracking, atomic CRC-32C table init, overflow revision bumps, and `SearchOpen` segment cleanup on error.
- **DeltaDB `v0.9.0` (`deltadb#37`):** broke `SearchFlush` ↔ `SearchCompact` recursion, added fail-closed capacity-checked indexing with rollback and `IndexDocChecked`, isolated `cmd/deltadbd/kuda.toml`, and enabled `EMBEDDED_MAX_DOC_LEN = 32768` in `web/store/embedded`.

The [documentation site](site/README.md), `examples/kdm_app`, `examples/markup`, `examples/shimu-app`, and Shimu's Cycle 1–4 packages all build, verify, and test cleanly with native Kuda.

```sh
kuda check site/pages
kuda test examples/kdm_app
kuda run examples/markup
kuda run examples/shimu-app
kuda test examples/shimu-app
kuda build --target=wasm32 examples/shimu-app client.wasm
```

## By-design target boundaries in Kuda `v0.25.0` (`bf16be6e`)

### Host-capability packages on `--target=wasm32` (intentional)

Single-file and directory `--target=wasm32` builds link pure `std.text` and `std.json` (including qualified imports, selective imports with aliases, constant-only imports, local `const` shadowing, and full `T ! E` / `void ! E` error unions such as `std.json.ReadU64`) with zero Wasm imports (`kuda#511`, `kuda#515`). Host-capability and trusted native packages such as `std.http` or `std.scene3d` remain intentionally rejected on freestanding `--target=wasm32` with `cannot link trusted package import`.

## Resolved since Kuda `0.18.0`

Every item below was checked against Kuda `v0.25.0` (`bf16be6e`) and is no longer a blocker:

| Former gap / upstream item | Resolution in Kuda `v0.23.0`–`v0.25.0` |
| --- | --- |
| Legacy `--target=js --browser-runtime` / `--gpu-runtime` flags | **RESOLVED**: [`examples/shimu-app`](examples/shimu-app/README.md) migrated to native Kuda `--target=wasm32` + pure-Kuda [`web/runtime/`](web/runtime) (`kuda run cmd/browser -- --check`) with zero Wasm imports; 0 legacy compiler gaps remain |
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
