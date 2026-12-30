# Upstream PR Stack Status (Kuda `v0.21.0` → Shimu Cycle 4)

The original 2-PR vNext stack (`feat/kuda-vnext` → `feat/shimu-vnext`) has **landed**. This document now tracks the verified upstream baseline that Shimu Cycle 1–4 builds against.

## Current Verified Baseline

| Repo | Ref / PRs | Status | Key Capabilities |
| --- | --- | --- | --- |
| `odvcencio/kuda` | `v0.21.0` (`c83d12eb`) — `#427–#430`, `#473`, `#484`, `#494`, `#497–#500`, `#502`, `#503` | **Landed** | `std.*` stdlib layout (`std.mdpp`, `std.keyframes`, `std.scene3d`, `std.web`; `x.browser` stays for browser emitter), `--target=browser --compact`, two-stage slim `bootstrap.libs` self-host build, RFC 7301 ALPN (fatal alert `120`), `@constant_time` callee auditing, `&T` ref operator rejection (`KD2015`), `std.plan9` symlink hardening (`P9_ELOOP`), `--tape` `nanosleep` (syscall `35`) + `EINTR`, P-256 stack clearing, generic traits & selective imports, `rfork` / `--seal=strict` / ML-DSA-65 `kuda verify-receipt`, `kuda miri` / `kuda sim`, float-division `verify` precision, and `site` pinned to `shimu@v0.8.1`. |
| `odvcencio/shimu` | `3f353d9` (`#122`, post-`v0.8.1`) | **Landed** | Waves A–D + Wave 5 (`#105`), Cycle 1 (`#107`), Cycle 2 (`#108`), Cycle 3 (`#116`), `v0.8.0`/`v0.8.1` (`#119–#120`), and Cycle 4 (`#122`): 5-tier `.kdm` splitter, PGWire v3 group-commit & reactive DAG, optimistic KDB1+CRDT (`optimistic.js` 2,501 / 2,560 B), TLS 1.3/mTLS/ALPN/H2 + PQ mesh hub, `SHRP` replay + `--tape`, W3C HTML-in-3D-Canvas + pure-Kuda RGBA8/hit fallback (`canvas_html.js` 8,126 / 8,192 B), and `bench/fullstack` Leg 2b. |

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

- Compiler `std.*` package lowering on `--target=wasm32` (tracked in [`COMPILER_GAPS.md`](../COMPILER_GAPS.md)).
- Legacy `examples/shimu-app` Facet demo migration off retired `--target=js --browser-runtime`.
