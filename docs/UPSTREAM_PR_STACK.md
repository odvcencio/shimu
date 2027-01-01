# Upstream PR Stack Status (Kuda `v0.25.0` → Shimu)

The original 2-PR vNext stack (`feat/kuda-vnext` → `feat/shimu-vnext`) has **landed**. This document now tracks the verified upstream baseline that Shimu builds against.

## Current Verified Baseline

| Repo | Ref / PRs | Status | Key Capabilities |
| --- | --- | --- | --- |
| `odvcencio/kuda` | `v0.25.0` (`bf16be6e`) — `#668`–`#670`, `#675`, `#690`, `#702`–`#707` (superseding `v0.21.0`–`v0.24.2`) | **Landed** | Parallel per-function MIR codegen (`--jobs=<N>`), content-addressed `.kfc`/`KDFN1` function cache, MIR-lowered `@grad` reverse-mode AD, portable cross-GPU `@kernel` (`ptx\|wgsl\|metal\|spirv`), 4 MiB browser module cap (`#690`), `--proof`/`--require-proof` receipts, static `@requires`/`@ensures` checks, hardening Waves A–E (`#702`–`#706`), Go-style recursive `kuda test ./...` + `kuda style` (`KD7020`/`KD7021`), `std.*` stdlib layout (`std.mtlx`, `std.water`, `std.render`, `std.scene3d`, `std.mdpp`, `std.web`), and `--target=wasm32` pure `std.text`/`std.json` linking. |
| `odvcencio/deltadb` | `v0.9.0` (`5934d02`, `deltadb#37`) | **Landed** | Non-recursive `SearchFlush`/`SearchCompact`, fail-closed capacity-checked indexing with rollback (`IndexDocChecked`), isolated `cmd/deltadbd/kuda.toml`, and `EMBEDDED_MAX_DOC_LEN = 32768`. |
| `odvcencio/shimu` | `4545dd4` (`origin/main`) | **Landed** | Waves A–D + Wave 5 (`#105`), Cycles 1–4 (`#107`–`#122`), `v0.8.0`–`v0.11.x` releases, DX templates (`reactive`, `cgi`, `embedded`), benchmarked SIMD/hot-path optimizations (`#146`), and `web/scene3d` / `web/cgi` integrations. |

## Verification Commands

```sh
# Kuda baseline (from kuda checkout)
kuda version
kuda run scripts/check_policy.kd

# Shimu Cycle 4 clean-env CI (from shimu checkout)
env -i PATH="/usr/local/bin:/usr/bin:/bin" HOME="$HOME" PWD="$PWD" KUDA_BIN="$KUDA_BIN" "$KUDA_BIN" run scripts/ci.kd
"$KUDA_BIN" run cmd/browser -- --check
node --test cmd/shimu/cli.test.mjs
```

## Remaining Upstream Follow-ups

- Legacy `examples/shimu-app` Facet demo migration completed (`kuda run cmd/browser -- --check`, zero legacy compiler gaps open on Kuda `v0.25.0`).
- Open browser OpenPBR loader PR `#151` (`feat/browser-openpbr-loader`) tracks `web/scene3d/browser/openpbr.kd` and `openpbr_fixture.kd`.
