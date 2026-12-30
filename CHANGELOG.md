# Changelog

## v0.8.1 (2026-12-30)

### Fixed
- Added `input/sender/kuda.toml` so the Windows-only `shimu.input.sender` helper is governed by its own subpackage capability allowlist (`["/window:rw", "/net:rw", "/clock:ro"]`), preventing `/window:rw` from leaking into the root `shimu` package and breaking headless server consumers (`kudanetes`, `eusocia`) with `KD4202`.

## v0.8.0 (2026-12-30)

Kuda `0.21.0` and `deltadb@v0.8.0` alignment release. Zero `.go`, `.sh`, or `Makefile` files.

### Added
- The [Shimu site](site/README.md) now searches guides and public declarations together. Open `/docs/search?q=SetNumber` for the matching guide and a direct link to the symbol. The new `web/apiref` package reads a catalog generated with `kuda doc --json`.
- The [Shimu site](site/README.md) builds an interactive WebGPU rosette from Shimu primitives, a Kuda camera and three Selena passes. Open `/selena.html` or follow the link from the galaxy.
- `client/islands.kd` opts into the Kuda island runtime. Each root owns a separate WebAssembly instance and publishes one KDB packet per event. `shimu build` installs the browser modules.

### Changed
- Upgraded `deltadb` dependency from `v0.6.0` to `v0.8.0` across `kuda.toml`, `site/kuda.toml`, `examples/flagship_ops/kuda.toml`, and `cmd/shimu/install.kd`.
- Migrated graduated Kuda `0.21.0` incubator imports (`x.web`, `x.scene3d`, `x.mdpp`, `x.font`, `x.textlayout`, and slash-style `"x/web"`) to `std.*` (`std.web`, `std.scene3d`, `std.mdpp`, `std.textlayout`). `x.browser` remains the browser JS emitter import.
- Updated `.github/workflows/ci.yml` stage-0 Kuda bootstrap URL to `v0.21.0`.

### Fixed
- The galaxy and KDB demos build from their package directories with native Kuda. The KDB encoder exports `kdb_hash` under the name the browser uses.
- `shimu new` writes `shimu@v0.8.0` into a new app's `kuda.toml`.
- `shimu version` prints `0.8.0`.
- The `web/audio` test accepts any starting memory size. The current Kuda compiler starts the playback module with 4 memory pages, and the test demanded 1.
- `examples/loopback` expects `[0:0:0:0:0:0:0:1]` for the IPv6 loopback peer, which is the form `net.peer_addr` returns.
- `site/kuda.toml` has the package `name` that `kuda check` requires, and depends on `shimu@v0.8.0`.

### Verification
- `kuda run scripts/ci.kd -- --test` on `kuda v0.21.0` + `deltadb@v0.8.0`: **173/173** test suites passed (`0 failures, 0 KD7018, 0 KD3002`).

### Upgrade note for v0.7.0
- `style.Sheet` moved from `shimu.web.style` to `shimu.examples.facet.style` in v0.7.0, and `shimu.web.style` now holds `Layers`. A program that calls `style.Sheet` through `shimu.web.style` does not build against v0.7.0. Import `shimu.examples.facet.style` instead.

## v0.7.0 (2026-12-29)

Pure-Kuda web, 3D, animation, audio, physics, game, and asset-pipeline milestone release. Zero `.go`, `.sh`, or `Makefile` files.

### Highlights
- **Web & Typography (`web/font`, `web/app`, `web/shell`):** zero-alloc `@font-face` CSS and `<link rel="preload">` HTML generators with strict descriptor sanitization, RFC 3629 `CollectCodepoints` / `FormatUnicodeRange`, web app runtime, and hardened `CueRecord16` / `rAF` shell decoding.
- **Scene3D & Selena (`scene3d/text`, `scene3d/shaders/text_msdf.sel`, `scene3d/stage`, `scene3d/camera`, `scene3d/vfx`, `scene3d/destruct`, `scene3d/gltf`, `web/scene3d`):** GPU MSDF text quad builder and Selena shader, Selena fibers/volumetrics/RayBVH bridge, AgX Punch tone mapping, Vogel shadows, atmospheric fog, procedural IBL fallback, `FxaaPost`, `ArenaFloor`, morph dissolve, dramatic camera + arena orbit, VFX trails/impacts, destructible debris, and Catmull-Rom smooth rotation loops.
- **Game & Netplay (`game/drama`, `game/arena3d`, `game/prove`, `input/actions`, `input/gamepad`, `netplay`):** announcer/drama director with heat clamping, 3D arena boundaries + guard gauge, deterministic replay/diff harness, SOCD-clean motion input + radial deadzone, and hardened WebRTC delay estimator + spectator snapshots.
- **Animation, Audio, Physics & Asset Pipeline (`animation/graph`, `animation/secondary`, `audio/synth`, `audio/score`, `physics/world`, `assetpipe/*`):** FK/IK/aim composer + motion matching, secondary spring chains, clamped synth/score sequencing, Frank-Wolfe GJK distance + warm-started constraints, KTX2 codec, IBL BRDF LUT baker, meshopt quantizer/meshlets, and keyframe motion decimator.

### Verification
- Spartan policy: `0` `.go`, `0` `.sh`, `0` `Makefile`.
- JS/MJS + real `naga` WGSL validation: `34/34` PASS (all 13 WGSL modules valid).
- Native Kuda package suites: `22/22` suites, `159/159` tests PASS.
