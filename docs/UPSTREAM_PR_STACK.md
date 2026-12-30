# Upstream PR Stack Plan (Kuda vNext → Shimu vNext)

This document defines the exact 2-PR release stack to land `feat/kuda-vnext`
and unified `feat/shimu-vnext` cleanly with deterministic verification.

## Stack Overview

| Order | Repo | Branch | Base / HEAD | Scope |
|---|---|---|---|---|
| **PR 1** | `odvcencio/kuda` | `feat/kuda-vnext` | synced with `origin/main` (`7d82bf72`), HEAD `f77aab6d` | Native `x.mdpp` + pure-Kuda TeX→MathML, `slides` lift to Shimu, `--compact` browser emitter, pure-Kuda self-host build |
| **PR 2** | `odvcencio/shimu` | `feat/shimu-vnext` | unified branch (Waves A–D + all 5 Wave 5 tracks + polish) | Proofs/FSMs/protocols, WOFF2 subsetter + `.kdm` `@island`, `/ui` (76 components / 9 categories) & `/slides`, pure-Kuda `kdb.js` + `web/audio`, `shimu.web.live` + WebMCP, `ui/workbench` + CMS/ops, 2-way Studio + browser QA, engine/`assetpipe`, `shimu.desktop` + pure-Kuda CI, and polish hardening |

---

## PR 1 — `odvcencio/kuda`: `feat/kuda-vnext`

Synced with `origin/main` (`7d82bf72`, merge `0df73b99`, HEAD `f77aab6d`). Must merge **before PR 2** so `x.mdpp` and `--compact` are available in the Kuda compiler used by Shimu.

Key changes included in `feat/kuda-vnext`:
- Native `x.mdpp` renderer with pure-Kuda TeX→MathML and slide primitives (zero subprocess overhead, strict HTML escaping, bounded buffers), listed in `kuda_api` and `AGENTS.md`.
- Presentation-specific `slides/` lifted to Shimu; generic timing/easing/PCM primitives moved to `std.keyframes` and `x.media`.
- Opt-in `--compact` flag on `kuda build --target=browser` (byte-identical 3-stage self-host rebuild).
- Pure-Kuda self-host bootstrap (`build.kd`, zero Go dependency).

### Verification Commands (PR 1)
```sh
cd /path/to/kuda-vnext
kuda fmt --check kudac/emit_browser.kd kudac/cli_main.kd kudac/standalone/commands.kd
kuda run scripts/test_kudac_browser.kd
kuda run scripts/test_kudac_mdpp.kd
kuda test x/mdpp stdlib/keyframes.kd x/media.kd
```

---

## PR 2 — `odvcencio/shimu`: `feat/shimu-vnext`

Unified release branch combining:
- **Waves A–D foundation** (`3ac4d5f`):
  - Wave A (`768bc87`): `@constant_time` helpers, 8 SMT `verify` blocks (21 invariants), `@fsm` state machines, 5 `.protocol` files, HTTP/1.1 keep-alive, `cmd/shimu/build_modes.kd` + `verify.kd`.
  - Wave B (`138091e`): pure-Kuda WOFF2 subsetter (`web/font`), `.kdm` `@island` auto-compiler, `--embed-assets`/`--seal`/`--tape`/`--io=uring`/`--facts`, OKLCH tokens.
  - Wave C (`4aa7c9e`): `/ui` & `/slides` playground in `site/`, plus `web/{islandtest,browsertest,visual,perf}`.
  - Wave D (`344fa9e`): pure-Kuda `web/kdb/kdb.js` (1536 B via `--compact`), absorbed `web/audio` with zero inline handwritten JS.
- **Wave 5 peer tracks**:
  - `feat/shimu-live-webmcp-0js` (`f45acfc`, merged `e9f300d`): `shimu.web.live`, WebMCP `@action` bridge, and pure-Kuda site ports.
  - `feat/shimu-studio-browser-qa` (`3e49831`, merged `960bb20`): pure-Kuda 2-way studio engine, live CDP runner, and visual QA.
  - `feat/shimu-workbench-cms-ops` (`b34af24`, merged `1e3420c`): `ui/workbench`, registry v76 (9 categories), CMS blocks/flows, OTLP/spans telemetry, `net/ratelimit` FSM+SMT, `deploy_bundle`.
  - `feat/shimu-engine-assetpipe` (`60c4675` + `fa1a820`, merged `7cea09b`): zero-alloc `sim`, `fluid`, `field`, `assetpipe`, and `scene3d` packages.
  - `feat/shimu-desktop-ci` (`fe753b1`, merged `f1d4610`): `shimu.desktop` (cross-platform descriptors, `@fsm` lifecycle, signed IPC bridge + `desktop.protocol`, offline `SlidesPresenter`), `cmd/shimu/desktop_build.kd`, `scripts/ci.kd`, `.github/workflows/ci.yml`.
- **CLI wiring & polish hardening**:
  - `feat/shimu-cli-wire` (`7935577`, `75ff46d`, merged `8a10967`): wired Wave 5 commands, workbench showcase, 76/9 site copy, CI runner, byte-identical JS checks.
  - `feat/shimu-polish-hardening`: atomic-write rollback in `studioHandlePatch` (`cmd/shimu/dev_proxy.kd`), exact Khronos Table C.11 ETC2 Planar decoding (`assetpipe/bcn/bcn.kd`), pure-Kuda stage-0 release bootstrap in `.github/workflows/ci.yml`, and updated release stack docs.

### Verification Summary (PR 2)
- Pure-Kuda CI runner (`kuda run scripts/ci.kd`): **81/81** passing (zero `KD7018` deprecation warnings).
- Node test suite (`node --test cmd/shimu/*.test.mjs`): **110/110** passing.
- Browser modules: **42/42** verified with zero handwritten production JS.

### Verification Commands (PR 2)
```sh
kuda run scripts/ci.kd
node --test cmd/shimu/*.test.mjs
kuda test assetpipe/bcn cmd/shimu
kuda build -o /tmp/shimu-hardening-check cmd/shimu
```
