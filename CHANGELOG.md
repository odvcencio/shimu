# Changelog

## v0.14.0 (2027-01-01)

Built and verified on **Kuda `v0.26.0`** and **DeltaDB `v0.10.0`** (`ee25baa`). Stays on `0.x` until Kuda reaches `v1.0.0`.

### Added
- **`.kdm` to pure-GPU Vulkan desktop compiler & universal app (`#172`, `cca11a35`):** added pure emitter `web/split/gpu_gen.kd` (`EmitGpuAppGen`, `idx == 7`, SMT-proved `CanEmitGpuApp`), `shimu split --gpu-ui` writing `gpu/gpu_app_gen.kd` isolated from `server_gen.kd`, and flagship `examples/universal_app` (one `pages/app.kdm` driving both web + offline pure-GPU Vulkan desktop sharing persistent `DeltaDB v0.10.0`, zero `/net:rw` & zero `/proc:exec` on `main()`, zero `libxcb.so.1`, live WSLg Wayland verified).
- **Capability-free local graph propagation, GPU UI v2 widgets & interactive 3D orbit (`#171`, `eede9cd2`):** added zero-capability `shimu.web.graph.PropagateBatchCommittedLocal` (zero `/net:rw`), `desktop/gpu_ui` v2 (`layout.kd` + SMT proofs, `UiInput`/`UiProgress`/`UiToggle`/`UiSparkline`, 3D orbit/zoom SPIR-V 1.3 `29,876` B compute shader), and offline-proved `examples/native_gpu_app` (`0` `/net:rw`, `0` `/proc:exec`, `0` `libxcb.so.1`, live WSLg Wayland).
- **Mèo forms, replay/diff DSL & zero-Chrome visual QA (`#170`, `8f9f84c2`):** added next-gen `Mèo` (`8e99561`) forms/options/key/tab-replay E2E DSL and `shimu visual --check --meo` zero-Chrome visual QA.

### Changed
- **Kuda `v0.26.0` CI upgrade, Wayland-default desktop & `gpu-desktop` template (`#169`, `5b8763be`):** upgraded GH Actions CI to official `Kuda v0.26.0`, centralized `SHIMU_VERSION` + `shimu doctor`, switched `shimu desktop run --native` to Wayland-first with `gpu_host.kd` first-frame sizing fix, added `shimu new --template gpu-desktop`, and added strict `--display=wayland|direct` release-seal plumbing. Bumped all Shimu manifests, `SHIMU_VERSION`, templates, tests, and docs to `0.14.0`.

### Fixed
- **Kuda `0.26.0` `/net:rw` allowlists, Chrome 156 fallback & DeltaDB comments (`#168`, `73fcae78`):** updated transitive `uses /net:rw` capability annotations for Kuda `0.26.0`, fixed the Chrome 156 fallback (`--disable-blink-features=CanvasDrawElement` + `forceWebGl2: true`), and updated `deltadb@v0.10.0` comments.

### Known notes
- Kuda `0.26.0` dynamic-ELF `--seal` returns `--seal: unexpected ELF header layout` on 7-PHDR Vulkan/Wayland binaries (static `shimu.desktop.gpu_ui` sealing is unaffected; see `docs/RELEASE.md`).
- Pre-existing `KD3403` `system.fs_mmap_ro` in `kuda facts cmd/shimu`.
- `meo` `8e99561` `https://`-only `get_form`/replayable behavior, plus 2 `uses /proc:exec` annotations needed on `meo` under Kuda `0.26.0`.

## v0.13.0 (2027-01-01)

Built and verified on **Kuda `v0.25.0`** (`bf16be6e`; `--wayland-display` opt-in also verified on Kuda `main` `e524e41` / `#722`) and **DeltaDB `v0.10.0`** (`ee25baa`, PR `#39`/`#40`). Stays on `0.x` until Kuda reaches `v1.0.0`.

**Decision locked:** Layer 3 (`game/`, `animation/`, `audio/`, `input/`) stays in Shimu.

### Added
- **Zero-WebView pure-GPU reactive UI (`#166`, `ab2a3f1`):** added Layer-1 `desktop/gpu_ui` (packed 8×8 ASCII glyph atlas, SDF rounded cards/buttons/badges, `HitTest` / hover / focus-loss cancellation, `shimu.web.graph.Graph` DAG with zero-TTL in-memory queries and batched `PropagateBatchCommitted` dirty sinks, 28,208 B SPIR-V 1.3 grid-stride compute shader with raymarched 3D orb + occluded satellite + horizon grid) and `examples/native_gpu_app` ("Shimu Native GPU Cockpit", `196K` `--direct-display` / `224K` `--wayland-display`, live WSLg verified).
- **Pure-GPU Vulkan Wayland/Direct presentation (`#162`, `209ae641` & `Kuda #722`, `c84912a3`):** replaced CPU X11 host in `desktop/native/` with pure-GPU Vulkan presentation (`--direct-display` default on `kuda 0.25.0`; `--wayland-display` opt-in on Kuda `main`, linking only `libvulkan.so.1` + `libwayland-client.so.0` with zero `libxcb.so.1`).
- **Playwright-class zero-Chrome Mèo E2E DSL (`#165`, `704d228`):** added `web/browsertest/meo_dsl.kd` and `meo_dsl_test.kd` over Mèo's `--mcp 127.0.0.1:0` HTTP server and software renderer (`MeoSession`, caller-owned `MeoScratch` keeping fiber stacks at 30–123 KiB, logical joined A11y & sliding-window text streaming, atomic sibling-staged PNG writes, pure-Kuda RGB8/RGBA8 `imagepipe` + `imgdiff` diffing up to 1280×800, zero `/rand:ro`, zero `/fs:rw`).
- **Owned DeltaDB store & reactive graph watch (`#164`, `b97c635`):** added `web/store/owned` and `web/graph/watch` plus `@store embedded watch` codegen in `web/split/`, detaching live WebSocket `fd`s until `CheckpointAt` succeeds, rejecting `db_poisoned` search reads (`503 store_poisoned`), verifying `watch.protocol` and generated `handler.protocol.spec`, and pinning all 11 `kuda.toml` manifests to `deltadb@v0.10.0` (zero `KUDA_REPLACE`).
- **Strict sealed releases & shared Rosette stage (`#163`, `1f48e78`):** added `shimu release --seal=strict --embed-assets` (`linux/amd64`, resolved `out`/`sbom` safety checks, native `verify-receipt` cross-check, `docs/RELEASE.md`), shared `scene3d/rosette` + `desktop/presenter` + `examples/native_stage`, and glTF quantized attribute, morph, and sparse support (`scene3d/gltf`, `web/client/browser/gltf_bridge.kd`).

### Changed
- **DeltaDB `v0.10.0` upgrade (`ee25baa`, `deltadb#39`/`#40`):** independent embedded contexts, `extraSeq`/`extraCommitted` checkpoint mutation tracking, atomic CRC-32C table init, overflow revision bumps, and `SearchOpen` segment cleanup on error. Bumped remaining `deltadb@v0.9.0` template/doc/test references to `v0.10.0` and all Shimu manifests to `0.13.0`.

### Known notes
- Kuda `main` (`e524e41`, `#719`) enforces transitive `KD4201` (`uses /net:rw`) on 7 existing `web/graph/` functions (follow-up when bumping past `kuda 0.25.0`).
- Pre-existing GitHub Actions Chrome 156 fallback flake in `examples/html_in_3d/html_in_3d_test.kd:700` (W3C mode passes on GH and both modes pass locally).

## v0.12.0 (2027-01-01)

Built and verified on **Kuda `v0.25.0`** (`bf16be6e`, hardening Waves A–E `#702`–`#706`) and **DeltaDB `v0.9.0`** (`5934d02`). Stays on `0.x` until Kuda reaches `v1.0.0`.

### Added
- **Browser OpenPBR MaterialX loader (`#151`):** added offline `web/scene3d/browser/openpbr.kd`, `openpbr_fixture.kd`, compiled `web/scene3d/openpbr.mjs`, and `docs/OPENPBR.md` with strict XML/PNG guards and non-premultiplied channel extraction.
- **Unified Next.js-style full-stack golden path (`#155`):** added `examples/fullstack_app/`, mirrored `cmd/shimu/templates/fullstack_app/`, `shimu new --template app`, and `site/pages/content/fullstack-golden-path.md` combining file-based `app/` routes, reactive `.kdm`, `shimu.ui.*`, signed session/CSRF RBAC, embedded DeltaDB + BM25 search, KDB1/SSE live updates, and colocated `*_test.kd`.
- **Isolated Linux X11 `std.window` host & zero-Chrome Mèo runner (`#157`):** added capability-isolated `desktop/native/` (`["/window:rw", "/clock:ro", "/io/stdout:wo", "/io/stderr:wo"]`), `shimu desktop run --native [--smoke-frames N]`, and `web/browsertest/meo_runner.kd` (auto-skipping when `MEO_BIN` is absent).
- **Core package test backfill (`#153`):** added 18 colocated `*_test.kd` suites (+66 tests) across Layer 1 (`web/dom`, `web/highlight`, `web/store`, `net/prediction`), Layer 2 (`scene3d/{math,scene,sync,instance}`), and Layer 3 (`animation/{blend,reach,rotation,support}`, `physics/{contact,impact}`, `input/{device,gesture,prompt,release}`).

### Changed
- **ADR-0017 Kuda/Shimu boundary & shader naming cleanup (`#150`, `#154`):** tightened the Kuda:Shimu charter and moved the root demo to `cmd/shimu-demo/`; renamed 9 legacy Foundry/fighter shader files across `scene3d/shaders/` and `web/scene3d/shaders/` (preserving numeric wire contracts); thinned `scene3d/transform/transform.kd` to delegate math to `std.math3d`; added `docs/KUDA_BOUNDARY_AUDIT.md`.
- **Kuda `v0.25.0` CI pin & verifier bounds (`#152`):** bumped `.github/workflows/ci.yml` to Kuda `v0.25.0` (`bf16be6e`, tarball SHA-256 `3171e80d54df8d7d850e124f67eabb8ef93334c15aabd559335209480d69a7ee`), updated `COMPILER_GAPS.md`, `docs/UPSTREAM_PR_STACK.md`, and `shimu doctor`, and fixed 3 wraparound/bounds `slice_bounds` counterexamples (`cmd/shimu/graph_gen.kd`, `cmd/shimu/stage_gen.kd`, `web/auth/webauthn.kd`).

### Fixed
- **`cmd/shimu/generate.kd` path aliasing & CI tail output (`#156`, `#158`):** eliminated `gGeneratePathBuf` aliasing between `generateFindShimuRoot` and `generateCheckGeneratedKd` (which could overwrite/unlink `web/schema/schema.kd` on matching path lengths), added missing `deltadb@v0.9.0` to the temp check manifest, switched `scripts/ci.kd` failure output to the UTF-8-safe last 4096 bytes, and hardened `generate.kd` overflow guards, monotonic migration versioning with duplicate detection, strict 4-digit parsing, `9999` cap, `dirEntry` error propagation, and `ERR_EXIST` distinction.
- **Mèo runner, X11 poll layout & W3C `html_in_3d` cert (`#159`):** removed `/rand:ro` from `web/browsertest/meo_runner.kd` (fixing `KD4202` in `examples/html_in_3d`), added `SIGKILL` reap loop and file-backed `--mcp-stdio` stdin with explicit read/truncation errors, aligned `desktop/native/window_host.kd` to Kuda `v0.25.0`'s 279-slot X11 poll layout (flag `278`, reports `273..277`), and certified the native W3C `CanvasDrawElement` path in `web/browsertest/frontier_e2e_cdp_test.kd`.
- **`fullstack_app` reliability & persistence (`#160`):** hardened render/escape overflow guards, `KvBackup` + reverse rollback on failed store/index writes, persistent state restore before seeding + `Checkpoint()` on writes, lock cleanup on failed seed, streaming SSE replay buffer, homepage `text.Put` offset bug, transient-only accept retries, and `!void` `Close` error reporting.

### Verification
- Local clean-env `scripts/ci.kd` on `2d8015d`: `DISCOVERED: lint=558 verify=37 protocols=16 tests=217 apps=16`, `CI PASSED: all (0 failures, 0 KD7018, 0 KD3002).`
- `cmd/browser -- --check`: PASS | `node --test cmd/shimu/cli.test.mjs`: `14/14` | WSLg X11 `desktop/native --smoke-frames 3`: PASS | live `RunMeoSmoke`: PASS.
- Known CI runner note: on GitHub Actions run `53218938658` (`2d8015d`), `web/browsertest` passes (including W3C `html_in_3d` and `site` CDP), while `examples/html_in_3d/html_in_3d_test.kd:700` (fallback mode under GH Chrome 156 runner; W3C mode passes on GH and both modes pass locally) remains a pre-existing GH-runner-only failure.

## v0.11.0 (2026-12-30)

Built and verified on **Kuda `v0.24.2`** (`e9e8c9af`) and **DeltaDB `v0.9.0`** (`5934d02`). Stays on `0.x` until Kuda reaches `v1.0.0`.

### Added
- **Go-style colocated testing & repo-wide enforcement (`#145`, `#146`):** migrated all legacy `tests/main.kd` suites across `audio/{wav,flac,levels,playback}`, `physics/{cloth,mount}`, `net/tests/ranges`, and `scene3d/{meshstream,streamdraw}` to colocated `*_test.kd` files; relocated `--embed`/browser AudioWorklet checks to `web/audio/harness/`; widened `scripts/ci.kd` `legacyTestsCheck()` repo-wide (`0` legacy `*/tests/main.kd` dispatchers).
- **Repo-wide `kuda lint` gate & idiomatic Kuda sweep (`#145`, `#146`):** cleared all 5 standard `kuda lint` warnings (including `gpuworker` tail-recursive `serveLoop` TCO + `methodBytes`), swept `KD7015`/`KD7019` and `kuda fmt` across Shimu, and upgraded `scripts/ci.kd` `lintAllNonTest()` to lint all `542` non-test `.kd` files in parallel.
- **Benchmarked hot-path & SIMD optimizations (`#146`):** measured `1.41x–4.64x` speedups (`kuda 0.23.0 -O2`, median of 5) across `imgdiff_256x256` (`3.14x`), `fluid_2d_64x64` (`3.07x`), `fluid_3d_16x16x16` (`1.74x`), `mixer_step_16x1000` (`1.78x`), `synth_render_480x8v` (`1.88x`), `cull_batch_4096` (`2.36x`), `softview_merge_65536` (`1.41x`), and `keepalive_prepare` (`4.64x`), preserving exact fluid division and scalar/batch culling NaN parity.

### Changed
- **Kuda `v0.24.2` & DeltaDB `v0.9.0` integration:** pinned `deltadb@v0.9.0`, restored explicit `[capabilities]` isolation with `/gpu:rw` in `web/cgi/gpuworker/kuda.toml` (enforced by `scripts/ci.kd`), raised `EMBEDDED_MAX_DOC_LEN` from `4096` to `32768` in `web/store/embedded` using `dbe.IndexDocChecked`, and added 32 KiB high-diversity + 70-checkpoint compaction regression tests.

## v0.10.0 (2026-12-30)

Built and verified on **Kuda `v0.23.0`** (`79871660`, `std.*` stdlib layout). Stays on `0.x` until Kuda reaches `v1.0.0`.

### Added
- **3-layer subsystem boundary, live dev overlay & desktop host (`#135`):** enforced boundary separating core framework, `sim/`, and `game/` (`bytes/imgdiff`, `docs/SUBSYSTEMS.md`, `sim/README.md`, `game/README.md`, CI `subsystemBoundaryCheck()`), live `shimu dev` `.kdm` graph overlay, `shimu desktop run [--headless]`, and modernized `examples/shimu-app` with zero legacy compiler gaps.
- **High-throughput HTTP, WS `KDB1` fanout & TLS 1.3 H2 (`#138`, `#140`):** `PreparedResponse` fast path, `128w`/`256w` `--io=uring` scaling, 8-lane `par` `ShardedHub` + `AddBalanced` (4,096-slot WS `KDB1` fanout), Cold-128 median-of-5 crossbench, and TLS 1.3 + ALPN `h2` benchmarking.
- **WebGPU HTML-in-3D, thin `web/cgi` chrome & live Vulkan `gpuworker` (`#137`, `#142`):** WebGPU HTML-in-3D (depth pass, zero-RTT client raycast, scroll parity, keyboard/focus forwarding, state-preserving `device.lost` recovery), thin `web/cgi` chrome over `std.render` (SVGF denoiser, Physical Sky, SSE farm streaming), glTF 2.0 OpenPBR bridge (`web/cgi/gltf_bridge.kd`), 3D Transform Gizmo (`/api/cgi/transform`, `web/cgi/json_strict.kd`), live Vulkan `gpuworker` (`trace_main.spv`, `SSIM=0.999948` against reference), and live `site/` frontier routes (`/cgi`, `/html-in-3d`, `/kdb`) certified in Chrome 156 (`25/25`, 0 console/page errors).
- **Relational `@schema` reactivity, cross-replica fanout & wasm32 reducer (`#136`):** multi-table `@schema` with inferred invalidations and schema-aware SQL, cross-replica DeltaDB commit-log fanout (`last_seq`/`next_local_seq`, per-key LWW scoped to local graph nodes), and `--target=wasm32` checked `i64` `@optimistic` reducer.
- **Embedded DeltaDB + BM25 search (`#141`):** `web/store/embedded` adapter over `deltadb/embed` with BM25 search + highlighting, `atomic.cas_i64` single-active-store lock, symlink containment, `@store embedded` in `web/split`, `examples/embedded_reactive` (`308 KiB` single binary), and `shimu new --template embedded`.
- **Full-stack reactive `WAL-parity` benchmark (`#139`):** `bench/compete/reactive/` comparing Shimu against Go, Rust, and Node under strict wire/JSON/WAL parity.

### Verification
- Clean-env `scripts/ci.kd`: `CI PASSED: all (0 failures, 0 KD7018, 0 KD3002)` (`verify=37 protocols=16 tests=188 apps=15`).
- `cmd/browser -- --check`: clean | Node suites: `21/21` | `gpuworker`: `1/1` (`SSIM=0.999948`) | Chrome 156 `web/browsertest`: `25/25`.

## v0.9.0 (2026-12-30)

Built and verified on **Kuda `v0.23.0`** (`79871660`, `std.*` stdlib layout) with zero `.go`, `.sh`, or `Makefile` files in the framework.

### Added
- **Live WebGPU CGI viewport & binary `std430` endpoints (`#124`, `#125`):** `web/cgi/` + `examples/cgi_studio/` serve 6 binary `std430` GPU buffers (`/api/gpu/buf/{meta,bvh,tri,mat,light,env}`), `/api/gpu/wgsl`, `/api/gpu/descriptor`, multi-part OpenEXR 2.0+, pose-aware USD provenance `/api/pick`, and live progressive WebGPU path tracing (`cgi_viewport.js`, 26,822 B) with exclusive WebGPU/Canvas2D canvases, Kuda ACES2/AgX/PBR Neutral parity, validation error scopes, and automatic `device.lost` recovery.
- **Zero-glue reactive `.kdm` compiler & DeltaDB PGWire v3 persistence (`#128`, `#133`):** `web/split/` compiles a single `.kdm` file declaring `@query`, `@derive`, `@action`, `@live`, `@optimistic`, and optional `@store deltadb table("...")` into a runnable `shimu.web.graph.Graph` + `KDB1`/SSE replay + HMAC session RBAC server and `@optimistic` client (`island.js` 6.1 KiB) with pre-COMMIT scratch-graph dry-run, pre-COMMIT per-op CAS `affected == 1` checks via `deltadb.PgOpen`, `WriteSQLEsc`, NUL rejection, honest `409`/`503` conflict rollback, and **7/7 SMT verify blocks (33 invariants)**.
- **Scalable `net/server` pool & cross-framework loopback benchmark harness (`#126`, `#131`):** `net/server/pool.kd` (`64w/c256` default, `128w/c256` `--io=uring`, flat vs grouped fan-out task budgets) and `AcceptWithTimeout`; `bench/compete/cross/` compares Shimu, Rust Axum 0.8.9, Go 1.25.1, and Node v26.12.1 byte-for-byte with `READY <port>` port-0 binding, strict HTTP/1.1 validation, and disclosed header bytes (10-round cold-128 median improved 2.4× from 13,853 to 33,434 req/s on `--io=uring`).
- **Live Chrome 156 CDP & WebGPU certification (`#132`):** `web/browsertest/frontier_e2e_cdp_test.kd` certifies `examples/cgi_studio`, `examples/reactive_kdm`, and `examples/html_in_3d` over loopback HTTP in real Chrome 156 (`24/24` passed, 0 console/page errors; WebGPU SwiftShader adapter acquired, both WGSL pipelines compiled, clean `device.lost` recovery to `canvas2d`), with confirmed process reaping (`CleanupProcessTimed` / `CloseSessionChecked`), monotonic deadlines, and fallible `defer`-safe helpers.
- **First-class DX templates & `Kuda v0.23.0` doctor (`#130`):** added `shimu new --template reactive` (with `--check`/`--split`/`--build`/`--serve`) and `--template cgi`, starter `reactive_test.kd`/`cgi_test.kd` suites, exact semver parsing + `web/cgi` probe in `shimu doctor`, atomic repeat builds, complete preflight collision checks, and refreshed `README.md`.
- **Cycle 4 foundation (`#122`):** 5-tier `.kdm` splitter, atomic PGWire v3 group-commit & reactive DAG (`web/graph/batch.kd`), local-first optimistic KDB1+CRDT (`web/optimistic`), native TLS 1.3/mTLS/ALPN/H2 (`net/tls_server`), PQ mesh hub (`web/mesh_hub`), `SHRP` replay (`web/replay`), and W3C HTML-in-3D-Canvas (`web/canvas_html`).

### Changed
- **Generalized built-in game systems (`#127`):** removed fighting-game, Foundry, and Beast-specific cruft from `animation/secondary`, `audio/{score,synth,mixer}`, and deleted `input/actions/motion.kd` while preserving all 40 numeric cue/intensity IDs and 16-byte LE wire layout (canonical `escalation`/`variantId` with legacy browser aliases).
- **Kuda `v0.23.0` pin & `COMPILER_GAPS.md` closure (`#129`):** updated CI seed to `v0.23.0` (`79871660`) and marked `--target=wasm32` selective imports, `!T`/`void ! E` error unions (`std.json.ReadU64`), and `gpu.dispatch_spirv` resolved.

## Cycle 4 (PR #122) — included in v0.9.0

Merged at `3f353d9` (`36 files changed, 20337 insertions(+), 83 deletions(-)`). Built and verified against Kuda `v0.21.0` (`c83d12eb`, `std.*` stdlib layout).

### Added
- **5-tier `.kdm` auto-splitter (`web/split`, `cmd/shimu/split_cmd.kd`):** `shimu split <file.kdm> [--out <dir>] [--json]` parses `.kdm` components and emits `static_gen.kd`, `server_gen.kd`, `browser/island_gen.kd`, `wasm_gen.kd`, `stage_manifest_gen.kd`, and `split_manifest.json` gated by 3 SMT-proved `verify` blocks (`CanEmitClientArtifact`, `SplitPlanSafe`, `MayWriteClientFiles` / `StaticTierZeroBudget`).
- **Atomic PGWire v3 group-commit & reactive DAG (`web/graph/batch.kd`, `web/graph/graph.kd`, `web/graph/graph.protocol`):** `GroupCommitBatch`, `GroupCommitBatchDetailed`, `RespPipelineBatch`, `PropagateBatchCommitted`, `PropagateBatchValues`, and `CommitBatchAndPropagate` with 10/10 SMT `verify` blocks `PROVED` and 15 reachable protocol states. Measured **6,133 mut/s** (group-commit) vs **312 mut/s** (single-op) = **19.7×** throughput gain.
- **Local-first optimistic KDB1 + CRDT (`web/optimistic`):** `@fsm` `OptimisticState`, 4 SMT `verify` blocks, `optimistic.protocol`, and compact browser runtime `web/optimistic/optimistic.js` (**2,501 / 2,560 B**, Astra 6.3 `VERDICT: APPROVE`, 732/732 JS/DOM matrix). Strict mode uses CSP-free `browser.Try` rollback, raw attribute-level style/class snapshots, BOM-safe key checks, expanded form/group-attribute deny-list, and leaf-only `textContent` `KDB_PROP`.
- **Native TLS 1.3/mTLS, ALPN & HTTP/2 (`net/tls_server`):** Zero-alloc `std.tls` server wrapper with RFC 7301 ALPN (`OfferAlpn` / `NegotiatedAlpn`, fatal alert `120`), RFC 9113 HTTP/2 frame codec, 128-entry 4,096 B HPACK dynamic table, RFC 9113 window replenishment, `@fsm` `H2StreamState`, 4 SMT `verify` blocks, and `tls_h2.protocol` (12/12 tests).
- **PQ-encrypted cross-node mesh hub (`web/mesh_hub`):** `MeshClusterHub` envelope sealing/opening, tenant/role scope guards, per-subscriber retry queues, resync support, and 4 SMT `verify` blocks (12/12 tests).
- **`SHRP` deterministic replay (`web/replay`, `cmd/shimu/replay_cmd.kd`):** `shimu replay <verify|scrub> <trace.shrp> [--seq N]`, SHA-256 hash-chained CRC-checked binary format, `@fsm` `ReplayState`, `replay.protocol`, 4 SMT `verify` blocks, and Kuda `--tape` integration (`RecordWithTape` / `ReplayWithTape`, 8/8 tests).
- **W3C HTML-in-3D-Canvas + pure-Kuda fallback (`web/canvas_html`, `examples/html_in_3d`, `web/browsertest/cycle4_cdp_test.kd`):** `canvas_html.js` (**8,126 / 8,192 B**) targeting W3C `<canvas content="drawable" layoutsubtree="true">` (`gl.texElementSubImage2D` / `gl.texElementImage2D`) with pure-Kuda UI parsing, box layout, 3D ray-to-UV hit-testing, and RGBA8 rasterizer fallback (4 SMT `verify` blocks). Live Chrome 156 CDP suite (`web/browsertest`): **21/21**.
- **Full-stack benchmark Leg 2b (`bench/fullstack`):** Added live DeltaDB PGWire v3 group-commit leg (`BenchLeg2b`, 64 ops/tx) alongside RESP single-op, loopback SSE, and headless Chrome CDP legs (5/5 unit tests).

### Verification
- Clean-env `kuda run scripts/ci.kd`: `verify=34 protocols=15 tests=180 apps=11`, **0 failures**, **0 `KD7018`**, **0 `KD3002`**.
- `kuda run cmd/browser -- --check`: **48/48** clean (`optimistic.js` **2,501 / 2,560 B**, `canvas_html.js` **8,126 / 8,192 B**).
- `node --test cmd/shimu/cli.test.mjs`: **10/10** PASS.
- `web/browsertest` (live Chrome 156 CDP): **21/21** PASS.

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
