<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/shimu-mark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="assets/shimu-mark-light.svg" />
    <img src="assets/shimu-mark.svg" alt="Shimu mark" width="84" height="84" />
  </picture>
</p>

<h1 align="center">Shimu · ζ Andromedae (<em>Tiānshǐmù</em> 天豕目)</h1>

<p align="center">
  Pure-Kuda web, 3D, and DeltaDB framework named after <strong>ζ Andromedae</strong> — <em>"eye of the heavenly pig"</em>.<br />
  Zero-alloc routing, chunked SSR, CSRF/OAuth actions, KDB v1 binary DOM patches, DeltaDB CMS, and freestanding WebGPU Scene3D.
</p>

<p align="center">
  <img src="assets/shimu-emblem.jpg" alt="Shimu geometric star-eye emblem" width="240" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="assets/shimu-mascot.jpg" alt="Shimu cosmic flying piggy mascot" width="240" />
</p>

Shimu is a web framework written in [Kuda](https://github.com/odvcencio/kuda). You write pages as plain HTML files, add a few lines of Kuda where a page needs data, and get one native server program with routing, signed forms, live updates and an optional [DeltaDB](https://github.com/odvcencio/deltadb) store.

The same language also reaches the browser as WebAssembly, so games, 3D scenes and their servers can share code. Your app needs no Node, npm or Go to build or run. Guides and live demos are at [shimu.m31labs.dev](https://shimu.m31labs.dev).

### Platform highlights

Built and verified on **Kuda `v0.26.0`** (`std.*` stdlib layout; `x.browser` remains the browser JS emitter import) and **DeltaDB `v0.10.0`** (`ee25baa`). Layer 3 (`game/`, `animation/`, `audio/`, `input/`) stays in Shimu.

- **One `.kdm`, Web + Offline Pure-GPU Vulkan Desktop ([`web/split/gpu_gen.kd`](web/split/gpu_gen.kd), [`examples/universal_app`](examples/universal_app), `#172`):** `shimu split --gpu-ui` (`EmitGpuAppGen`, `idx == 7`, SMT-proved `CanEmitGpuApp`) compiles a single reactive `pages/app.kdm` into both the web stack and an isolated `gpu/gpu_app_gen.kd` pure-GPU Vulkan native desktop app sharing persistent `DeltaDB v0.10.0` (zero WebView, zero `/net:rw` & zero `/proc:exec` on `main()`, zero `libxcb.so.1`, live WSLg Wayland verified).
- **Zero-WebView pure-GPU reactive UI v2 ([`desktop/gpu_ui`](desktop/gpu_ui), [`examples/native_gpu_app`](examples/native_gpu_app), `#171`):** Declarative Layer-1 UI (`layout.kd` + SMT proofs, `UiCard`, `UiButton`, `UiBadge`, `UiInput`, `UiProgress`, `UiToggle`, `UiSparkline`, interactive 3D orbit/zoom `UiViewport3D`) driven by capability-free `shimu.web.graph.PropagateBatchCommittedLocal` (zero `/net:rw`) and rendered in a single 29,876 B SPIR-V 1.3 compute pass. Builds with `--direct-display` and `--wayland-display` on `kuda 0.26.0` (zero `libxcb.so.1`).
- **Pure-GPU Vulkan desktop host & `gpu-desktop` template ([`desktop/native`](desktop/native), `#162`, `#169`):** Wayland-default `shimu desktop run --native` (`--wayland-display` auto-selected when `WAYLAND_DISPLAY` is set on Linux) with `gpu_host.kd` first-frame sizing fix, `shimu new --template gpu-desktop`, strict `--display=wayland|direct` seal plumbing, and GH Actions CI pinned to official `Kuda v0.26.0`.
- **Playwright-class zero-Chrome Mèo E2E DSL & `--meo` visual QA ([`web/browsertest/meo_dsl.kd`](web/browsertest/meo_dsl.kd), `#165`, `#170`):** Next-gen `Mèo` (`8e99561`) forms/options/key/tab-replay E2E DSL + `shimu visual --check --meo` zero-Chrome QA with caller-owned `MeoScratch` (30–123 KiB fiber stacks), atomic sibling-staged PNG writes, pure-Kuda RGB8/RGBA8 `imagepipe` + `imgdiff` diffing, and zero `/rand:ro` or `/fs:rw` capabilities.
- **Owned DeltaDB store, watch & strict sealed releases (`#163`, `#164`):** `web/store/owned`, `web/graph/watch`, `@store embedded watch` pinned to `deltadb@v0.10.0` (zero `KUDA_REPLACE`), `shimu release --seal=strict --embed-assets` (`linux/amd64`, [`docs/RELEASE.md`](docs/RELEASE.md)), shared `scene3d/rosette` + `desktop/presenter` + `examples/native_stage`, and glTF quantized attrs & morph/sparse support.

- **WebGPU CGI viewport chrome ([`web/cgi`](web/cgi/README.md), [`examples/cgi_studio`](examples/cgi_studio/README.md), `--template cgi`):** Thin web delivery layer over Kuda `std.render` serving `/`, `/cgi_viewport.js`, `/api/render/frame` (RGBA8 AOVs, ACES 2.0 / AgX / PBR Neutral, EV), `/api/render/exr` (6-part OpenEXR 2.0+), `/api/gpu/descriptor`, `/api/gpu/wgsl`, binary `std430` buffers (`/api/gpu/buf/{meta,bvh,tri,mat,light,env}`), and pose-aware `std.stage` provenance picks (`/api/pick`).
- **Zero-glue reactive `.kdm` ([`web/split`](web/split/README.md), [`examples/reactive_kdm`](examples/reactive_kdm/README.md), `--template reactive`):** `shimu split` compiles single-file `.kdm` components (`@query`, `@derive`, `@action`, `@live`, `@optimistic`) into 7 capability-gated artifacts (`static_gen.kd`, `server_gen.kd`, `browser/island_gen.kd`, `wasm_gen.kd`, `stage_manifest_gen.kd`, `split_manifest.json`, `graph_gen.kd`) with SMT-proved capability-escape, symbol-leak, and reactive-binding guards.
- **Generalized built-in game systems (`game/`, `animation/`, `audio/`, `input/`):** Shared entity/state/AI primitives, secondary motion, mixer/score/synth audio, and input action buffering with genre-specific cruft removed. Strictly isolated from Layer 1 (`web/`, `net/`, `ui/`, `slides/`, `desktop/`, `bytes/`) and staged for sibling extraction per **ADR-0017** ([`docs/SUBSYSTEMS.md`](docs/SUBSYSTEMS.md): `Next.js : TypeScript :: Shimu : Kuda`, with Kuda owning `std.cell`, `std.window`, and 3D-native `std.*` core; standalone demo moved to `cmd/shimu-demo/`).
- **Cross-framework HTTP/1.1 loopback benchmark ([`bench/compete/cross`](bench/compete/cross/README.md)):** Equal-body Go load driver comparing native Shimu (`shimu.net.server` + `std.http`), Rust Axum (`axum 0.8` + `tokio`), Go `net/http`, and Node `node:http`. In the committed run (`linux/amd64` 20-CPU WSL2, `kuda 0.22.0`, `rustc 1.90.0`, `go1.25.1`, `node v26.12.1`; 32,128 ok / 0 fail / exact byte match): Shimu `50.4 KiB` binary, `384 µs` cold start p50, `147,021 req/s` `/` (p50 `51 µs`, p95 `95 µs`, p99 `152 µs`), and `148,358 req/s` `/api/json` (p50 `49 µs`, p95 `92 µs`, p99 `166 µs`); Rust Axum `1.37 MiB`, `1,816 µs` cold start, `107,189` / `115,088 req/s`; Go `net/http` `7.74 MiB`, `3,642 µs` cold start, `88,230` / `86,723 req/s`; Node `node:http` `2.6 KiB` (+`143.36 MiB` runtime), `47,024 µs` cold start, `59,326` / `74,003 req/s`. Cold-128 burst results vary across shared-host runs; see [`bench/compete/cross/README.md`](bench/compete/cross/README.md) for methodology and raw counters.
- **Reactive DAG, verification & unified stage (Cycles 1–4):** `pages/graph_gen.kd` (`web/graph`, atomic PGWire v3 group-commit `6,133 mut/s` vs `312 mut/s` single-op), `shimu verify --app` with `--facts` zero-alloc enforcement, `shimu plan` placement analyzer, `shimu release` reproducible receipts + CycloneDX SBOM, `optimistic.js` (**2,501 / 2,560 B**), native TLS 1.3/mTLS + ALPN + HTTP/2 (`net/tls_server`), PQ mesh hub (`web/mesh_hub`), `SHRP` deterministic replay (`web/replay`, `shimu replay`), and W3C HTML-in-3D-Canvas (`web/canvas_html`, `canvas_html.js` **8,126 / 8,192 B**).

## Day-1 Quick Start (Kuda `v0.26.0`)

You need Linux on x86-64, [Kuda `v0.26.0`](https://github.com/odvcencio/kuda) (via `KUDA_BIN` or `PATH`), and a checkout of this repository.

1. Fetch the DeltaDB client dependency and build the `shimu` CLI.

   ```sh
   export KUDA_BIN=/path/to/kuda   # Kuda v0.26.0
   "$KUDA_BIN" get
   mkdir -p dist
   "$KUDA_BIN" build -o dist/shimu cmd/shimu
   export SHIMU_PATH="$PWD"
   export PATH="$SHIMU_PATH/dist:$PATH"
   ```

2. Verify the toolchain and templates with `shimu doctor` (`deltadbd` is optional for local development):

   ```text
   $ shimu doctor
   Found kuda at /path/to/kuda (kuda 0.26.0 (pure-Kuda native compiler, linux/amd64))
   Shimu checkout at /path/to/shimu
   Missing deltadbd
   DeltaDB is optional for local development.
   ```

3. Leave the Shimu repository checkout (`cd ..` or into your projects directory) and scaffold a project with any of the 10 templates (`api|fullstack|dashboard|game|slides|reactive|embedded|cgi|app|gpu-desktop`):

   ```sh
   cd /path/to/your/projects
   shimu new nightwatch --template dashboard --name nightwatch
   # Or try the Kuda v0.26.0 zero-glue reactive, CGI viewport, or pure-GPU desktop starters:
   shimu new taskboard --template reactive --name taskboard
   shimu new studio --template cgi --name studio
   shimu new cockpit --template gpu-desktop --name cockpit
   ```

4. Inside `nightwatch`, run its tests, then start the server:

   ```text
   $ cd nightwatch
   $ shimu test
   PASS the items API preserves the collection after an invalid write
   PASS the last object that fits survives overflow
   $ SHIMU_ADDR=127.0.0.1:28120 shimu dev
   Listening on port 28120
   ```

   For `taskboard` (`--template reactive`), `shimu test` validates `pages/app.kdm` and runs `reactive_test.kd`, `shimu build` emits `bin/reactive_server` and `bin/island.js`, and `shimu dev` serves the compiled reactive app. For `studio` (`--template cgi`), `shimu test` runs `cgi_test.kd` and `"${KUDA_BIN:-kuda}" run . -- --selftest` verifies every route in-process.

5. Open <http://127.0.0.1:28120/>, choose Orion and save an observation. The links and forms also work with scripting turned off.

![Nightwatch sky chart and observing list](assets/nightwatch.png)

[See the mobile layout](assets/nightwatch-mobile.png).

### Write browser modules in Kuda

Edit `browser/chart.kd` in the dashboard or `browser/flight.kd` in Air Mail. Run `shimu build` to compile each top-level `browser/*.kd` file to `public/<name>.js`. The browser resolves imports from the output URL. For example, `import "./island.js" as island` uses the module served beside the page script. A library can publish functions with `@export("name")`.

`shimu check`, `shimu test` and `shimu deploy check` compile these files too. Files ending in `_test.kd` are excluded. Keep the source in `browser/` and treat the matching script in `public/` as build output. Move handwritten files with the same name before building. A failed compilation keeps the previous script. Existing apps without `browser/` keep their scripts unchanged.

### Watch changes and measure a local build

With `SHIMU_PATH` pointing to this checkout, run `PORT=8080 shimu dev --watch`. The loopback server rebuilds when a source file changes. It switches to the next process when the app reports its listening port. An unsuccessful build keeps the last good process and shows the compiler message in the browser. Editing public CSS refreshes styles in place. Other public files trigger a reload without a server build.

The CLI compiles the reload client from `cmd/shimu/browser/overlay.kd` to `bin/shimu-overlay.js` at startup. Only the development proxy serves this script. The optional watcher handles HTTP for apps that accept `--addr 127.0.0.1:0` and print `Listening on port N`. Use `shimu dev` for a direct connection to the app, including WebSocket upgrades. The watcher, benchmark and app all run in Kuda. The watcher compares file contents every 200 ms. The local proxy accepts 32 connections and requests up to 1 MiB, including headers. Use the direct connection for larger uploads.

```sh
shimu bench /healthz 100 4 250
```

This command builds and starts its own local app. It makes 100 requests with four concurrent workers and exits unsuccessfully on any failed request or a 95th percentile above 250 ms. The JSON result includes requests per second and the median, 95th and 99th percentiles in milliseconds. Use a read-only path and local test data. Startup and compilation time are excluded.

### Add a page

A folder under `app/` is a URL. Stop the server with Ctrl+C, then add `/about`:

```sh
mkdir app/about
echo '<h1>About this observatory</h1>' > app/about/page.html
echo 'h1 { color: var(--accent) }' > app/about/page.css
```

`shimu routes` shows what the app serves now, and `shimu dev` builds and starts it again.

```text
$ shimu routes
/ server (16493 B markup, 5786 B CSS)
/about static (1049 B markup, 3473 B CSS)
/guide static (1734 B markup, 3427 B CSS)
/log server (1453 B markup, 3427 B CSS)
/objects/[slug] server (1175 B markup, 3427 B CSS)
404 server (1149 B markup, 3427 B CSS)
```

For data, write `{{name}}` in the HTML and give `Data` in `pages/data.kd` a field with that name. Shimu escapes the value, and a misspelled name is a compile error that points at the HTML line. [Your first app](site/pages/content/getting-started.md) continues from here with a page that loads data.

### Pick another template

All `shimu new <dir> --template <name>` choices (`api|fullstack|dashboard|game|slides|reactive|embedded|cgi|app|gpu-desktop`):

| Command | What you get |
| --- | --- |
| `shimu new service --template api` | A JSON API with health and readiness routes, and no pages |
| `shimu new journal --template fullstack --with-cms --with-3d` | A journal with posts from DeltaDB and a galaxy scene compiled from Kuda (default template) |
| `shimu new nightwatch --template dashboard` | The app above: file routes, layouts, a signed form and a JSON API |
| `shimu new airmail --template game` | A one-button browser game: the simulation is Kuda, tested natively and compiled to WebAssembly |
| `shimu new deck --template slides` | A `.kdm`-first slide deck starter (`deck.md`, `app/layout.kdm`, `app/page.kdm`) |
| `shimu new taskboard --template reactive` | A single-file zero-glue reactive `.kdm` app (`@query`, `@derive`, `@action`, `@live`, `@optimistic`) with `shimu split` workflow |
| `shimu new notes --template embedded` | A self-contained reactive `.kdm` app with embedded DeltaDB (`@store embedded`) and BM25 search (`@search bm25`) |
| `shimu new studio --template cgi` | A CGI viewport web app (`std.render` + `shimu.web.cgi`) serving `/`, `/cgi_viewport.js`, RGBA8 AOV frames, OpenEXR 2.0+, GPU `std430`/WGSL buffers, and pose-aware `/api/pick` |
| `shimu new workspace --template app` | A unified Next.js-style full-stack app combining `app/` file routes, reactive `.kdm`, auth/CSRF RBAC, and embedded DeltaDB BM25 search |
| `shimu new cockpit --template gpu-desktop` | A zero-WebView pure-GPU Vulkan desktop app built on `shimu.desktop.gpu_ui` (compile-time `--wayland-display` or `--direct-display`, plus `--headless`) |

For `--with-3d`, `shimu build` compiles `scene/galaxy_client.kd` into `public/galaxy.wasm`. Projects that used a prebuilt galaxy can now rebuild the scene from source. Use a native Kuda compiler with `wasm32` package linking and `std.math` support.

![Air Mail over Cape Juniper](assets/airmail.png)

[The command reference](site/pages/content/cli-templates.md) lists every command, option and environment variable.

## Interactive Kuda components

Use `client/islands.kd` to opt in. `shimu build` compiles the client package to `public/client.wasm` and installs the browser modules under `public/_shimu/`. Set `SHIMU_PATH` to the Shimu checkout and serve the public directory. Use a native Kuda compiler with WebAssembly record methods.

```html
<section data-shimu-island="/client.wasm" data-shimu-load="visible" data-shimu-initial="7">
  <output data-kdb="count">7</output>
  <button type="button" data-shimu-click="1">Add one</button>
</section>
<script type="module" src="/_shimu/runtime/boot.js"></script>
```

```kuda
pkg client

import shimu.web.island

var frame: island.Frame
var count: u32

func shimu_dispatch(action: u32, value: u32) -> u32 {
    frame.Begin()
    if action == 0u32 {
        count = value
    } else if action == 1u32 {
        count += 1u32
    }
    frame.SetNumber(b"count", count)
    return frame.End()
}

func shimu_frame() -> []u8 {
    return frame.Packet()
}
```

After a nonempty dispatch, `shimu_frame()` returns one borrowed slice. The browser checks its length against the dispatch result, snapshots at most 16 KiB and validates the full packet before changing the DOM. Older modules exporting only `shimu_byte` still work.

Action zero receives the initial value. Positive action numbers come from `data-shimu-click`, `data-shimu-input`, `data-shimu-change` or `data-shimu-submit`. Values are unsigned 32-bit integers from `data-shimu-value`, a control's value, or a checkbox's checked state. An empty value means zero. Return zero for no update. Each event can publish up to 16 KiB of KDB operations with `SetNumber`, `SetText`, `SetClass` and `SetAttr`. Use trusted attribute names and validate URL values in the application.

Each element gets a separate instance of a shared, same-origin module. Loading starts immediately unless you choose `visible` or `idle`. The server HTML stays visible if loading fails. Listen for `shimu:ready` and `shimu:error` on the root. The runtime also mounts new roots and releases listeners on removed roots.

## Use the packages

Everything a template does comes from ordinary Kuda packages, and you can use each one on its own. Add Shimu to `kuda.toml`, with a replacement that points at your checkout:

```toml
[dependencies]
shimu = "github.com/odvcencio/shimu@v0.14.0"

[replace]
"github.com/odvcencio/shimu" = "../shimu"
```

The samples below are single functions to paste into your own package. They follow one pattern: you own the memory, pass it in as a slice, and get back how much was used.

## Render pages and handle forms: `web/`

[`web/html`](web/html) writes HTML into your buffer. `Markup` copies trusted markup, and `Value` escapes everything else.

```kuda
import shimu.web.html

func Greeting(mut out: []mut u8, name: []u8) -> usize {
    var page: html.Writer
    page.Markup(out, b"<p>Hello, ")
    page.Value(out, name)
    page.Markup(out, b"</p>")
    return page.Finish()
}
```

With the name `<Ada>`, the buffer holds `<p>Hello, &lt;Ada&gt;</p>`.

[`web/action`](web/action) reads a submitted form. `Begin` checks the method, the encoding and the signed token from [`web/auth`](web/auth) before you see a single field, so a forged request stops there. `BeginWith` adds a size limit.

```kuda
import (
    std.http
    shimu.web.action
    shimu.web.auth
)

func SaveNote(res: &http.Response, req: &http.Request, keys: &auth.Keys) -> bool uses /net:rw {
    var form: action.Form
    var note: [256]u8
    guard form.Begin(req, keys, http.NowSeconds()) else {
        return res.Text(form.status, b"", b"Reload the page and try again.")
    }
    let size = form.String(req.body, b"note", note[..], b"Write a note of up to 256 bytes.")
    guard size > 0 && form.count == 0 else {
        return res.Text(form.status, b"", form.Error(b"note"))
    }
    return res.OK(note[0..size])
}
```

[`web/kdb`](web/kdb) sends small binary patches to a page that is already open. This one sets the text of the element marked `data-kdb="status"`, in 25 bytes. In the browser, `applyKdb` from [`web/kdb/kdb.js`](web/kdb/kdb.js) applies it.

```kuda
import shimu.web.kdb

func Saved(mut out: []mut u8) -> usize {
    var patch: kdb.Writer
    guard patch.Init(out) && patch.Text(kdb.HashID(b"status"), b"Saved") else {
        return 0
    }
    return patch.Finish()
}
```

More in this folder:

| Package | Use it for |
| --- | --- |
| [`web/split`](web/split/README.md) | 5-tier `.kdm` auto-splitter with SMT-proved capability-escape and symbol-leak gates (`shimu split`) |
| [`web/graph`](web/graph/README.md) | Zero-alloc reactive DAG engine, atomic PGWire v3 group-commit, and scoped KDB1 fan-out |
| [`web/optimistic`](web/optimistic/README.md) | Local-first optimistic KDB1 + CRDT reconciliation with CSP-free `browser.Try` rollback (`optimistic.js`, 2,501 / 2,560 B) |
| [`web/mesh_hub`](web/mesh_hub/README.md) | PQ-encrypted cross-node KDB1 replication hub with tenant/role scope enforcement |
| [`web/replay`](web/replay/README.md) | `SHRP` SHA-256 chained deterministic replay recorder/verifier and Kuda `--tape` bridge (`shimu replay`) |
| [`web/canvas_html`](web/canvas_html/README.md) | W3C HTML-in-3D-Canvas runtime (`canvas_html.js`, 8,126 / 8,192 B), UI parser, layout, 3D raycast, and RGBA8 rasterizer |
| `web/cms`, `web/store`, `web/query` | Posts in DeltaDB, saves that update a cache only after the database accepts them, and the cache itself |
| `web/oauth`, `web/traps`, `web/ratelimit` | GitHub sign-in, a 404 and a record for scanner probes, and request limits per key |
| `web/content`, `web/imagepipe`, `web/assetpipe`, `web/font` | Front matter and tables of contents, image sizes, fingerprinted file names, font CSS |
| `web/seo`, `web/feed`, `web/nav`, `web/style` | Page metadata, RSS, JSON Feed and sitemaps, links and headers for partial page loads, layered CSS |
| `web/signal`, `web/crdt`, `web/motion` | Values that update each other, data that several people edit and merge, springs and easing |
| `web/telemetry`, `web/webmcp` | Metrics, trace headers and JSON logs, and tools that a page offers to an AI agent (WebMCP) |
| [`web/turns`](web/turns/README.md) | Games played in a browser without any script |
| [`web/runtime`](web/runtime) | Five small JavaScript modules: components, event streams, focus, games and a frame loop |

Read next: [pages and routing](site/pages/content/routing-ssr.md), [forms and sign-in](site/pages/content/auth-oauth.md), [live patches](site/pages/content/kdb-wire.md), [data and posts](site/pages/content/deltadb-cms.md).

### Load a route and refresh its data

Keep a `query.Loader` per cache. Call `Begin` under the same lock as `Read`, `Finish` and `InvalidateAfter`. Release the lock for the actual fetch. The loader holds 32 keys, up to four dependency tags per key, and 256 bytes of data per entry. Use different keys for different users or keep private data in a separate cache.

```kuda
let page = query.Resource.{ key: b"agenda", stale_ms: 5000u64, expire_ms: 60000u64 }
let tags = ["team:7", "calendar"]
let next = loader.Begin(&page, tags[..], now_ms, 3000u64)
```

A nonzero ticket elects the caller to fetch. Call `loader.Finish(next.ticket, data, finished_ms, ok)` once. A successful write followed by `loader.InvalidateAfter(b"team:7", true)` discards matching entries and cancels their outstanding tickets. Keep the tag order and freshness windows stable for the lifetime of a key.

| State | What to do |
| --- | --- |
| `Fresh` | Use `loader.Read(page.key, now_ms)`. Copy borrowed bytes before releasing the lock. |
| `Fetch` | Fetch and publish the result. |
| `Revalidate` | Serve the old value and start a refresh. |
| `Stale` | Another request is refreshing. Serve the old value. |
| `Waiting` | No usable value yet. Wait or retry after the active fetch. |
| `Rejected` | Check inputs or bypass a busy cache. |

### Navigate without replacing the document

Serve [navigation.js](web/nav/navigation.js) and include `<script type="module" data-shimu-nav src="/navigation.js"></script>`. Render links with `nav.Link`. For requests that pass `nav.Partial`, return one `<main>`, an optional `<title>`, and the headers from `nav.Headers`. Responses with scripts or without the opt-in header use normal page navigation.

Only use `nav.PublicHeaders` for public pages that can be reused for 15 seconds. Explicitly prefetched links warm on hover and keyboard focus. Submitting a form drops warm entries. After a mutation outside a form, dispatch `shimu:invalidate` on the document. The browser keeps history and restores scroll on back or forward.

## Serve requests: `net/`

A handler gets a request and a response from Kuda's `std.http` and returns whether it answered. [`net/static`](net/static) serves files with an `ETag`, picks a precompressed copy when there is one, and refuses paths that leave the folder.

```kuda
import (
    std.http
    shimu.net.static
)

func Handle(res: &http.Response, req: &http.Request) -> bool uses /net:rw, /fs:ro {
    if req.Is(.Get, b"/healthz") {
        return res.OK(b"ok\n")
    }
    return static.Serve(res, req, b"public", b"public, max-age=300", true)
}
```

The folder also has native TLS 1.3/mTLS, RFC 7301 ALPN, and RFC 9113 HTTP/2 ([`net/tls_server`](net/tls_server/README.md)), path matching (`net/route`, `net/router`), a request queue with worker tasks and streamed page regions (`net/server`), WebSocket rooms and matchmaking (`net/ws`), event streams that resume (`net/sse`), 16-seat rooms with entity ownership (`net/room`), and input checks for predicted play (`net/prediction`).

### Admit requests and shut down gracefully

Keep one `server.Lifecycle` on the dispatch loop. Call `Start(traceparent, now_ms)` before handing work to a handler. Reject a request when the result is empty. Each admitted span carries a trace context for `telemetry.FormatTraceParent` and a unique completion token. After writing the response, call `Finish(&span, status, now_ms)` once. Use monotonic milliseconds throughout.

The lifecycle tracks 64 simultaneous requests, completions, rejected work, server errors and a duration histogram. Export its `registry` with `WritePrometheus` or `WriteJSON`. A single owner must serialize access.

When the process receives a shutdown request, call `Drain(deadline_ms)` and close the listener. Readiness turns false immediately. Keep processing admitted work while `State(now_ms)` is `Draining`. Exit on `Complete` or close the remaining sockets on `Expired`. The caller owns the signal handler and the sockets.

## Draw 3D scenes: `scene3d/`

These packages compute what a WebGPU renderer needs: matrices, cameras, meshes, lights, particles, text and whole frames. This one writes the first object of an instance buffer: a cube at height 1, unrotated and orange.

```kuda
import shimu.scene3d.instance

func Cube(mut row: []mut f32) -> bool {
    let orange: [4]f64 = [1.0, 0.5, 0.1, 1.0]
    return instance.WriteInstance(row, 0.0, 1.0, 0.0, 1.0, 1.0, 1.0, 0.0, 1.0, 0.0, 1.0, orange)
}
```

`scene3d/stage` encodes a frame as bytes, and [`web/scene3d/gpu.mjs`](web/scene3d/gpu.mjs) draws those bytes in the browser. `scene3d/gltf` reads models, with skins, morph targets and animation. [The 3D chapter](site/pages/content/scene3d-webgpu.md) walks through a scene.

To check a KST1 frame before drawing it, build the codec directly from the checkout.

```sh
kuda build --target=wasm32 scene3d/stage/stage.kd stage.wasm
```

Copy exactly one frame into the module’s memory. Call `RenderableFrame(offset, length)` with the byte offset and byte length. It returns 1 when the entire frame passes the renderer’s checks. It returns 0 for malformed frames, non-finite float fields, invalid cameras or too many film uniforms. Native code can import `shimu.scene3d.stage` and use `StageWriter` and `StageReader` with the same wire format.

Three packages prepare data for [Selena](https://github.com/odvcencio/kuda/blob/main/docs/SELENA_BVH.md) shaders: `scene3d/bvh` builds and refits a bounding-volume hierarchy and traces rays against it, `scene3d/fur` grows hair strands and bends them as a character moves, and `scene3d/volumetrics` describes fog and light shafts.

## Play over the network: `netplay/`

Rollback netplay lets each player's game run without waiting for the other. The session guesses missing inputs, and tells you which frame to replay when a guess was wrong.

```kuda
import shimu.netplay

func Replay(session: &mut netplay.Session, frame: u32, input: []u8) -> u32 {
    session.PushRemoteInput(1, frame, input)
    return session.NeedRollback() ?? session.current_frame
}
```

The folder also has the packet formats, a relay that checks inputs, spectating, replay files, and the steps of a WebRTC connection that falls back to the relay. Run `kuda run examples/netplay` for two peers that disagree and recover, and read [`netplay/README.md`](netplay/README.md) for the relay.

## Move and collide: `physics/`

`physics/query` answers "what does this ray hit?". `physics/world` simulates bodies, joints and a walking character. `physics/impact`, `physics/contact`, `physics/cloth` and `physics/mount` cover fast collisions, keeping characters apart, cloth, and the forces on parts that are attached to a moving body.

```kuda
import shimu.physics.query

func DistanceToBall() -> f64 {
    let forward = query.Ray.{ dz: 1.0 }
    let hit = query.RaySphere(forward, 0.0, 0.0, 10.0, 2.0, 100.0)
    guard hit.hit else {
        return -1.0
    }
    return hit.t
}
```

The ball's center is 10 units away and its radius is 2, so the answer is 8.

## Move characters: `animation/`

`animation/graph` holds skeletons, inverse kinematics, foot locking and motion matching. The smaller packages answer one question each: blending clips (`blend`), reaching a point with an arm (`reach`), limiting a pitch (`rotation`), balance (`support`), and swinging chains and recoil (`secondary`).

```kuda
import shimu.animation.blend

func Heading(from: f64, to: f64, t: f64) -> f64 {
    return blend.Turn(from, to, t, 360.0)
}
```

Halfway from 350° to 10° this gives 360, not 180, because `Turn` takes the short way round.

## Work with sound: `audio/`

`audio/mixer`, `audio/synth`, `audio/score` and `audio/spatial` make game sound: buses and ducking, a 16-voice synthesizer, layered music, and pitch and pan from positions. `audio/wav` and `audio/flac` decode files, `audio/levels` measures them, and `audio/playback` applies gain and measures peaks in one pass.

```kuda
import shimu.audio.wav

func Seconds(file: []u8) -> f64 {
    let info = wav.Parse(file)
    guard info.Frames > 0 else {
        return 0.0
    }
    return (info.Frames as f64) / (info.Rate as f64)
}
```

[Decode, measure and play audio](#decode-measure-and-play-audio) has the details that are easy to get wrong.

## Read input: `input/`

`input/actions` turns keys and buttons into actions that a simulation can read once per step. It also remembers early button presses, matches chords, and rebinds controls. `input/gamepad` applies dead zones, `input/controller` steps a virtual pad, and `input/prompt` names the buttons of the player's own controller.

```kuda
import shimu.input.actions

// True once when the jump button was pressed less than six steps ago.
func Jump(mut presses: []mut actions.PressBuffer) -> bool {
    return actions.BufferedTicks(presses, 0u32, 6u64) && actions.BufferConsume(presses, 0u32)
}
```

For actions as a bit mask, call `TickSample` when a device changes, `TickPulse` for a command from the page, and `TickTake` once per step. When the order of commands matters, `QueuePush` and `QueueTake` keep it. `kuda run examples/input` shows a tap that starts and ends between two steps and still counts.

## Run a game: `game/`

[`game/runtime`](game/runtime/runtime.kd) runs a simulation at a fixed rate, whatever the frame rate of the screen. You give it the time since the last frame, and it says how many steps to run and which buttons each step sees.

```kuda
import shimu.game.runtime

func TwoSteps() -> bool {
    var loop: [1]runtime.Loop
    var steps: [8]runtime.Step
    if !runtime.Init(loop, 16666667i64, true) {
        return false
    }
    runtime.Sample(loop, 1u32)
    let plan = runtime.Advance(loop, 33333334i64, steps)
    return plan.sim_steps == 2u32 && steps[0].input.pressed == 1u32 && steps[1].input.pressed == 0u32
}
```

- Run the first `plan.sim_steps` entries of `steps`, then draw between the last two states with `plan.alpha`.
- The length of `steps` is the most steps one frame may run. `true` in `Init` keeps the rest for later, and `false` drops it.
- Copy the loop together with your world to save a checkpoint.

Around it are generalized entity/state/AI building blocks (`entity`, `state`, `ai`), menus and screens (`flow`, `focus`), saves and settings (`storage`, `settings`), replays and proof helpers (`replay`, `prove`), crowd and navigation tools (`teamai`, `navmesh`), and game-feel helpers (`feel`). `clock` and `netsync` keep time.

## Get the same result everywhere: `det/`

Two machines that replay a match need the same numbers, bit for bit. `det/rng` is a seeded random stream, `det/fixed` is fixed-point arithmetic with 32 fraction bits, and `det/math` has the usual functions without the platform's math library.

```kuda
import shimu.det.rng

func RollDice(seed: u64) -> u64 {
    var dice: rng.Stream
    dice.Init(seed)
    return dice.NextRange(1u64, 6u64)
}
```

`RollDice(42)` is 2 on every run and on every machine.

## Prepare game assets: `assetpipe/`

Tools for a build step: `quantize` packs mesh positions and normals and splits meshes into small clusters, `motionbake` compresses rotations and drops keyframes that do not matter, `ibl` bakes environment lighting, and `ktx2` writes the textures.

```kuda
import shimu.assetpipe.quantize

func PackUp() -> u32 {
    return quantize.OctEncode16(0.0f32, 1.0f32, 0.0f32)
}
```

A normal takes 12 bytes as three `f32` values, and 4 bytes after `OctEncode16`. `OctDecode16` turns it back.

## Join byte strings: `bytes/`

`bytes.Put` copies one slice into another at a position and returns the next position. It calls `text.Put` of Kuda's `std.text`, which is the one to use in new code.

```kuda
import shimu.bytes

func Name(mut out: []mut u8) -> usize {
    let end = bytes.Put(out, 0, b"night")
    return bytes.Put(out, end, b"watch")
}
```

## Decode, measure and play audio

**WAV.** The reader takes mono and stereo RIFF or RF64 files with 16, 24 or 32-bit integers or 32-bit floats. `ParseLayout` and `DecodeBlock` read a long file in blocks. `HeaderFrames` writes the header of a complete buffer, and `StreamHeader` writes only the 44 bytes in front of a stream. Both take 16 or 24 bits for integers and 32 bits for floats.

**FLAC.** Keep the input unchanged and decode one stream at a time. Process `block.Frames` samples even on the last read, then stop at `Done`.

```kuda
import shimu.audio.flac

func CountFrames(file: []u8) -> usize {
    guard flac.Start(file).Rate > 0 else {
        return 0
    }
    var left: [4096]f32
    var right: [4096]f32
    var total: usize = 0
    while true {
        let block = flac.Read(file, left[..], right[..])
        guard !block.Failed else {
            return 0
        }
        total += block.Frames
        if block.Done {
            break
        }
    }
    return total
}
```

`Read` checks the frame order, the format, the checksums of the frames and the declared length. It does not check the optional MD5 of the whole file. For mono, the right channel is zero.

**Levels.** `levels.New(rate, channels)` makes a meter, for rates from 8 to 384 kHz that are a multiple of 20 Hz, and `levels.Feed` adds a block to it. `Burst` is the loudest 250 ms against its neighbors, and `MonoLoss` is the worst loss when stereo is folded to mono. Both are ratios of power: 0 means that nothing was above −50 dBFS, and 10 · log₁₀(ratio) converts to dB. For mono, pass an empty right slice.

**A monitor for the browser's player.** `web/audio` adds gain, mute and four meters to an ordinary `<audio controls>` element. The player keeps working if the monitor cannot start.

1. Compile the audio kernel to WebAssembly.

   ```sh
   mkdir -p dist
   kuda build --target=wasm32 audio/playback/playback.kd dist/playback.wasm
   ```

2. Import `shimu.web.audio` in your server, and add `--embed "playback.wasm=dist/playback.wasm"` to its `kuda build` command.
3. Serve the three files, each with its own type.

   | URL | Bytes | Content-Type |
   | --- | --- | --- |
   | `/monitor.js` | `audio.Host()` | `text/javascript` |
   | `/processor.js` | `audio.Processor()` | `text/javascript` |
   | `/playback.wasm` | `audio.Module()` | `application/wasm` |

4. Add the panel to a page that comes over HTTPS or from localhost. Keep the meters in this order.

   ```html
   <audio id="player" controls src="/preview.wav"></audio>
   <section hidden data-shimu-audio="player"
            data-kernel="/playback.wasm" data-worklet="/processor.js"
            data-loading="Starting monitor" data-active="Monitor on"
            data-failed="Monitor unavailable. Try again."
            data-stopped="Monitor stopped. Reload to reconnect.">
     <button type="button">Enable monitor</button>
     <span role="status"></span>
     <fieldset disabled>
       <legend>Playback monitor</legend>
       <label>Gain <input type="range" min="0" max="200" value="100"></label>
       <output>100%</output>
       <label><input type="checkbox"> Mute</label>
       <label>Left peak <meter max="2" value="0"></meter></label>
       <label>Right peak <meter max="2" value="0"></meter></label>
       <label>Left RMS <meter max="2" value="0"></meter></label>
       <label>Right RMS <meter max="2" value="0"></meter></label>
     </fieldset>
   </section>
   <script defer src="/monitor.js"></script>
   ```

The panel stays hidden in a browser without Web Audio, AudioWorklet or WebAssembly. If the processor fails while it runs, the monitor pauses the player and asks for a reload.

## Change Shimu itself

### Run the same checks as a pull request

With Kuda and [Eusocia](https://github.com/odvcencio/eusocia) on your
`PATH`, run these commands at the root of the repository on Linux.

```sh
eusocia check ci.eus
eusocia run ci.eus
```

The [recipe](ci.eus) fetches dependencies, checks source and generated
browser modules, compiles every tracked Selena file, verifies packages
and protocols, runs the tests and builds the site. The site step uses
`--build-only`. It never publishes an image or contacts a cluster.
The [GitHub workflow](.github/workflows/ci.yml) pins both tools. It uses
the released Kuda seed to rebuild a compiler with package support for KDM.

For a shorter run, use `kuda run scripts/ci.kd -- --source`,
`--verify` or `--test`. Without a flag the runner does all three.
`kuda run scripts/shaders.kd` checks the shaders and slide backgrounds.
Set `KUDA_BIN` to the absolute path of the same compiler as `kuda` on
your `PATH` if you use more than one build.

### Check one package

Run these from the root of the checkout. `kuda test` takes one package folder, and a test program under `examples/` or a `tests/` folder is an ordinary program that exits with 0.

```sh
kuda check .
kuda test game/runtime
kuda test cmd/shimu
kuda run examples/netplay
node --test cmd/shimu/cli.test.mjs web/runtime/runtime.test.mjs
```

- `examples/deltadb` writes to the database that `DELTADB_RESP_ADDR` and `DELTADB_PG_ADDR` name, so give it one that you can throw away.
- `kuda verify --protocol net/server/handler.protocol net/server` checks how the request readers hand over work, and `web/store/handler.protocol` does the same for the order of a save.
- Run `kuda run .` for the framework self-test. It needs [native Markdown and highlighting filters](https://github.com/odvcencio/kuda/pull/392). The test looks for `kuda` on `PATH`. Set `KUDA_BIN` to an absolute compiler path. If you still use `kuda-stage0` for the filters, point `KUDA_MARKUP_BIN` at that executable. This setting takes precedence for the two filters.
- Edit `web/client/browser/` for the KST1 writer, WebAssembly loader, audio, scene, input, glTF and network bridges and `web/scene3d/browser/` for the WebGPU renderer, KST1 frame decoding, transforms, textures and Selena pass graphs. Keep `frame.mjs` alongside `gpu.mjs` when publishing the renderer. Run `kuda run cmd/browser` at the repository root and include the refreshed ES modules with your change. Run `kuda run cmd/browser -- --check` to compare without writing the published files. The shader module embeds all 15 WGSL files under `web/scene3d/shaders/`. Change their bindings and strides in `web/scene3d/browser/shaders.kd`. Use a compiler that supports `@embed_str`, exported constants, `browser.Invoke`, `browser.Await`, `browser.TryAsync` and `defer` for `--target=browser`. Set `KUDA_BIN` if the compiler is outside your path.
- Edit `web/runtime/browser/` for the animation clock and island entry point, and `site/browser/inspector.kd` for the KDB inspector. Run the same browser generator after changing them. The inspector uses a packet from `site/scene/kdb`. If you change that package, run `kuda build --target=wasm32 scene/kdb public/kdb_demo.wasm` from `site/`. Run `kuda run scripts/deploy.kd -- --build-only` inside `site/` to stage the shared modules in `site/dist/public/` and rebuild without deploying.
- [The site](site/README.md) and `examples/kdm_app` use native Kuda with [package support for Kuda Markup](https://github.com/odvcencio/kuda/pull/398). The older Facet demo still needs the browser runtime files listed in [Compiler gaps](COMPILER_GAPS.md).

## Read next

- [The guides](site/pages/content/getting-started.md): nine chapters, also served by [the site](site/README.md).
- [Compiler gaps](COMPILER_GAPS.md): what Shimu waits for in Kuda, with programs that show it.
- [Kuda](https://github.com/odvcencio/kuda): the language and its compiler.
- [DeltaDB](https://github.com/odvcencio/deltadb): the database server that Shimu's client talks to, also written in Kuda.
