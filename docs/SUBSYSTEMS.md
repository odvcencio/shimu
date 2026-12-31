# Shimu Subsystem Boundaries

Per **ADR-0017** (`Next.js : TypeScript :: Shimu : Kuda`, with Kuda 3D-native by default):

- **Kuda (`δ&`, `odvcencio/kuda`)** owns the language, compiler, verifier, programmatic sealed cells (`std.cell`), cross-platform native window surface (`std.window`), wire primitives (`std.http`/`https`/`tls`/`plan9`/`factotum`), and universal 3D/GPU/text/media primitives (`std.math3d`, `std.mesh`, `std.scene3d`, `std.selena`, `std.gpu`, `std.render`, `std.textlayout`, `std.media`).
- **DeltaDB (`odvcencio/deltadb`)** owns persistence, transactions, Raft, BM25/vector search, and reactive query subscriptions.
- **Shimu (`ζ&`, `odvcencio/shimu`)** is strictly the web and full-stack application framework: `net/`, `web/`, `ui/`, `slides/`, `desktop/` app-shell chrome over Kuda `std.window`, and thin web 3D/media chrome (`web/scene3d`, `web/cgi`, `web/canvas_html`, `web/audio`). The standalone demo executable lives under `cmd/shimu-demo/` so library consumers do not pull an unimported root `main.kd`.
- **`meo` (`α&`, `odvcencio/meo`)** is the sibling cell-by-default, agent-native browser built directly on Kuda `std.cell` and `std.window`.

Shimu organizes its pure-Kuda packages into **three explicit architectural layers**.
Dependencies flow strictly downward from Layer 3 -> Layer 2 -> Layer 1 (and Layer 1 -> Layer 2 where neutral 3D/asset/deterministic primitives are needed).

## Layer 1 — Core Web, App, UI, Net, Slides, Desktop

Directories: `web/`, `net/`, `ui/`, `slides/`, `desktop/`, `bytes/`, `cmd/shimu/`

- Pure-Kuda HTTP/2/TLS/networking, SSR/KDM splitting, reactive graphs, UI component registry, slide decks, native desktop host descriptors & lifecycle (including `LinuxDisplayBackend.NativeX11` / `KudaWindowSpec` over Kuda `std.window`), neutral byte/image utilities (`bytes/imgdiff`), and the `shimu` CLI.
- **Hard rule**: Layer 1 packages (`web/`, `net/`, `ui/`, `slides/`, `desktop/`, `bytes/`) **must never import** any Layer 3 package:
  - `shimu.game`
  - `shimu.sim`
  - `shimu.physics`
  - `shimu.netplay`
  - `shimu.animation`
  - `shimu.audio` *(exception: `shimu.web.audio` is a Layer 1 Web Audio package)*
  - `shimu.input.{sender,device,gamepad,gesture,actions,prompt,release}` *(exception: pure zero-cap wire/pad helpers `shimu.input.link` and `shimu.input.controller` for `web/turns`)*
- Pure shared math needed by Layer 1 (such as RGBA8 image diffing) lives in Layer 1 (`shimu.bytes.imgdiff`) and is delegated to by Layer 3 wrappers (`shimu.game.prove.ComputeImageDiff`).

## Layer 2 — Unified 3D, Asset, and Deterministic Core

Directories: `scene3d/`, `assetpipe/`, `det/`, `field/`

- Shared, neutral primitives usable by both Layer 1 (e.g., WebGPU/CGI/3D web chrome, static asset builds) and Layer 3 (e.g., games, physics, replays).
- Covers 3D math, glTF/scene sync, mesh streaming, software rendering, deterministic fixed-point/PRNG helpers, spatial fields, and asset conditioning pipelines.

## Layer 3 — Game & Simulation Toolkit (Staged for Sibling Extraction)

Directories: `sim/`, `game/`, `physics/`, `netplay/`, `animation/`, `audio/`, `input/`

- Strictly **capability-bounded**, **genre-agnostic**, and decoupled from Layer 1 so non-web game/sim packages remain extractable into a sibling module without breaking web apps.
- Core simulation, entity, physics, animation, netplay, and audio packages declare zero ambient host capabilities (`allow = []`) and stay freestanding `--target=wasm32`-clean where applicable.
- Privileged OS integration is isolated to dedicated leaf subpackages with explicit `kuda.toml` capability manifests — for example, `input/sender/kuda.toml` isolates `/window:rw` (alongside `/net:rw`, `/clock:ro`). Root `kuda.toml` and Layer 1/2 packages must never grant `/window:*`.

## Automated CI Enforcement

`scripts/ci.kd` runs `subsystemBoundaryCheck()` during both `--source` and full CI runs:

1. **Import boundary check**: scans every `.kd` file under `web/`, `net/`, `ui/`, `slides/`, `desktop/`, and `bytes/` (ignoring line comments, block comments, and string literals) and fails if any `import` references `shimu.game`, `shimu.sim`, `shimu.physics`, `shimu.netplay`, `shimu.animation`, `shimu.audio` (excluding `shimu.web.audio`), or privileged/device `shimu.input.{sender,device,gamepad,gesture,actions,prompt,release}` (permitting only pure wire `shimu.input.{link,controller}`).
2. **Capability isolation check**: verifies root `kuda.toml` does not grant `/window:` or `/gpu:`, verifies Layer 1/2 subpackage manifests do not grant `/window:`, and verifies `input/sender/kuda.toml` remains explicitly isolated with its `[capabilities]` declaration.
