# Upstream PR Stack Plan (Kuda vNext → Shimu vNext)

This document defines the exact ordered pull-request stack to land `feat/kuda-vnext`
and `feat/shimu-vnext` cleanly with minimal review surface and deterministic verification.

## Stack Overview

| Order | Repo | Branch | Base / HEAD | Scope |
|---|---|---|---|---|
| **PR 1** | `kuda` | `feat/kuda-vnext` | `518342d6` | Native `x.mdpp` + pure-Kuda TeX→MathML, `slides` lift to Shimu, `--compact` browser emitter |
| **PR 2** | `shimu` | `feat/shimu-vnext` | `3ac4d5f` | Waves A–D foundation: proofs (`@constant_time`, `verify`, `@fsm`, `.protocol`), WOFF2 subsetter + `.kdm` `@island`, `site/` `/ui` & `/slides` + test harnesses, pure-Kuda `kdb.js` (1536 B) + `web/audio` |
| **PR 3** | `shimu` | `feat/shimu-desktop-ci` | stacked on `3ac4d5f` | `shimu.desktop` package (cross-platform specs, window state, `@fsm` lifecycle, signed IPC bridge + protocol, offline slides presenter), `cmd/shimu/desktop_build.kd`, `scripts/ci.kd`, `.github/workflows/ci.yml`, this doc |
| **PR 4+** | `shimu` | Wave 5 peer tracks | stacked on `3ac4d5f` | `feat/shimu-live-webmcp-0js`, `feat/shimu-workbench-cms-ops`, `feat/shimu-studio-browser-qa`, `feat/shimu-engine-assetpipe` (may be merged as stacked PRs or squashed into a unified `feat/shimu-vnext` release PR once verified) |

---

## PR 1 — `kuda`: `feat/kuda-vnext` (`518342d6`)

Key commits included in `feat/kuda-vnext`:
- `ee3ecbce` / `ccb7cfec`: Lift Markdown++ renderer into native `x.mdpp` with pure-Kuda TeX→MathML and slide primitives (zero subprocess overhead, strict HTML escaping, bounded buffers).
- `8484cf77` / `a737eb52`: List native `x.mdpp` in `kuda_api` modules topic.
- `ecaa25e2` / `337ae8f4` / `2e604b77`: Lift presentation-specific `slides/` to Shimu and move generic timing/easing/PCM primitives to `std.keyframes` and `x.media`.
- `b1cff491` / `518342d6`: Add opt-in `--compact` flag to `kuda build --target=browser` (byte-identical 3-stage self-host rebuild).

### Verification Commands (PR 1)
```sh
cd /path/to/kuda-vnext
kuda fmt --check kudac/emit_browser.kd kudac/cli_main.kd kudac/standalone/commands.kd
kuda run scripts/test_kudac_browser.kd
kuda run scripts/test_kudac_mdpp.kd
kuda test x/mdpp stdlib/keyframes.kd x/media.kd
```

---

## PR 2 — `shimu`: `feat/shimu-vnext` (`3ac4d5f`)

Must merge **after PR 1** so `x.mdpp` and `--compact` are available in the released Kuda compiler.

Key commits:
- `768bc87` (`feat/shimu-wave-a-proofs`): `@constant_time` helpers, 8 SMT `verify` blocks (21 invariants), `@fsm` state machines, 5 `.protocol` files, HTTP/1.1 keep-alive, `cmd/shimu/build_modes.kd` + `verify.kd`.
- `138091e` (`feat/shimu-wave-b-kdm-fonts`): pure-Kuda WOFF2 subsetter (`web/font`), `.kdm` `@island` auto-compiler, `--embed-assets`/`--seal`/`--tape`/`--io=uring`/`--facts`, OKLCH tokens.
- `4aa7c9e` (`feat/shimu-wave-c-site-verify`): `/ui` (68 components) & `/slides` playground in `site/`, plus `web/{islandtest,browsertest,visual,perf}`.
- `344fa9e` (`feat/shimu-wave-d-audio-kdb`): pure-Kuda `web/kdb/kdb.js` (1536 B via `--compact`), absorbed `web/audio` with zero inline handwritten JS.

### Verification Commands (PR 2)
```sh
kuda check .
kuda run .
kuda run cmd/browser -- --check
kuda verify net/route net/server net/ws web/auth web/oauth web/action web/cache web/ratelimit web/cms web/scheduled slides/present
kuda verify --protocol net/server/handler.protocol net/server
kuda verify --protocol web/store/handler.protocol web/store
kuda verify --protocol web/action/action.protocol web/action
kuda verify --protocol web/auth/session.protocol web/auth
kuda verify --protocol slides/present/audience.protocol slides/present
kuda test web/font web/islandtest web/browsertest web/visual web/perf cmd/shimu
```

---

## PR 3 — `shimu`: `feat/shimu-desktop-ci`

Deliverables:
- `desktop/`: cross-platform descriptors (`linux/amd64`, `linux/arm64`, `darwin/arm64`, `windows/amd64`, `ios/arm64`), window validation & state JSON persistence, `@fsm` host lifecycle, signed IPC envelope bridge (`@constant_time` HMAC-SHA256 + origin allowlist + nonce ring + `desktop/desktop.protocol`), offline `SlidesPresenter` bridging `shimu.slides.{deck,present}`.
- `cmd/shimu/desktop_build.kd` + `cmd/shimu/desktop_build_test.kd`: `desktopBuildPlatform(target)` bundle layout & manifest generator (`.app/Contents/Info.plist`, `.AppDir/*.desktop`, `app.manifest`, iOS `Info.plist`) with zero heap allocation.
- `scripts/ci.kd`: pure-Kuda CI runner failing on any error or `KD7018` deprecation warning.
- `.github/workflows/ci.yml`: GitHub Actions workflow building Kuda, enforcing zero unregistered production JS, and running `kuda run scripts/ci.kd`.

### Verification Commands (PR 3)
```sh
kuda fmt --check desktop/*.kd cmd/shimu/desktop_build*.kd scripts/ci.kd
kuda test desktop
kuda test cmd/shimu
kuda verify desktop
kuda verify --protocol desktop/desktop.protocol desktop
kuda check scripts/ci.kd
kuda run scripts/ci.kd
```

---

## Release Option: Unified Shimu PR vs Stacked PRs

- **Stacked review** (recommended for first upstream landing): keep PR 2 (`feat/shimu-vnext`) separate from PR 3+ so reviewers can audit proofs, runtime/audio, desktop/CI, live/WebMCP, and studio/engine tracks independently.
- **Unified release PR**: once all Wave 5 branches pass verification and merge into `feat/shimu-vnext`, open a single PR against `shimu/main` referencing PR 1 (`kuda#...`) as the required compiler prerequisite.
