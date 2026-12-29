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

Shimu builds web applications in [Kuda](https://github.com/odvcencio/kuda). Kuda’s `std/http` handles HTTP requests, responses, streams and listeners. Shimu adds file routes, HTML rendering, signed forms, static files, live updates, DeltaDB and WebGPU scenes.

> **Docs, KDB v1 studio & WebGPU Scene3D:** **[shimu.m31labs.dev](https://shimu.m31labs.dev)** (built in pure Kuda + Shimu — source in [`site/`](site/)).

Servers compile to compact native binaries with no Node, npm, or Go runtime, while interactive islands and WebGPU scenes compile to zero-import freestanding `wasm32`.

## Build your first app

Use native Kuda 0.18 with the Shimu checkout and DeltaDB client v0.6.0 available to the compiler. The server runs without a database by default. From the checkout root, build the CLI and start Nightwatch.

```sh
export SHIMU_PATH="$PWD"
mkdir -p dist
kuda build -o dist/shimu cmd/shimu
export PATH="$SHIMU_PATH/dist:$PATH"
shimu doctor
shimu new nightwatch --template dashboard --name nightwatch
cd nightwatch
shimu dev
```

Open [the chart](http://127.0.0.1:8080/), choose Orion and save an observation. Tab to **Lines** and use the arrow keys to move between layers. With a standard gamepad, use the D-pad to move and A to activate. The links and forms also work with scripting disabled. The notebook holds the latest shared observation per target in memory until the server restarts.

![Nightwatch sky chart and observing list](assets/nightwatch.png)

[See the mobile layout](assets/nightwatch-mobile.png)

### Change a page

1. Create `app/about/page.html` with `<h1>About this observatory</h1>`.
2. Add `app/about/page.css` with `h1 { color: var(--accent) }`. Shimu combines the parent sheets with that page’s CSS. Pages with identical CSS share a fingerprinted file.
3. Run `shimu routes` and `shimu check`. Restart `shimu dev` to rebuild and serve the new page at `/about`.

The compiler walks `app/` at build time. A nested `layout.html` wraps its descendants with one `<Slot />`. The outer layout includes one `<Styles />`. An unknown path renders `app/not-found.html` with HTTP 404. A literal segment wins over a capture such as `[slug]`. Captures accept ASCII letters, digits, hyphens and underscores. The compiler rejects conflicting patterns.

For dynamic content, add a byte-slice field to `Data` in `pages/data.kd`. Use `{{name}}` in text or a quoted attribute. The compiler generates checked Kuda field reads and escapes the values as HTML. Keep URL validation, styles and scripts outside these bindings. A fragment such as `{{>observation}}` comes from `app/ui/observation.html` and uses the same fields. Fragments cannot include other fragments.

An optional `page.server.kd` supplies a loader. Start the file with `pkg pages` and a uniquely named function. Shimu compiles it into the pages package with `router` and `text` in scope. Returning false selects the 404 page. Here is the dashboard’s loader for `app/objects/[slug]/page.server.kd`.

```kuda
pkg pages

func LoadObject(data: &mut Data, pattern: []u8, path: []u8) -> bool {
    data.id = data.Load(router.Param(pattern, path, b"slug"))
    return data.id != 0
}
```

Edit `app/`, `pages/data.kd` and `server/dashboard.kd`. Shimu owns `pages/routes_gen.kd` and `public/_shimu/`. This compiler accepts up to 64 routes, 12 directory levels, 32 KiB of composed markup per page, 8 KiB per fragment and 256 KiB of generated Kuda. The native compiler uses HTML fragments. The documentation site still uses Kuda Markup (`.kdm`) through `kuda-stage0`.

### CLI reference

| Command | Behavior |
| --- | --- |
| `shimu doctor` | Finds Kuda, verifies templates and type-checks the server. DeltaDB is optional. |
| `shimu new <dir> --template dashboard` | Generates Nightwatch with file routes, layouts, forms and the items API. |
| `shimu new airmail --template game` | Generates Air Mail with a Kuda simulation, browser controls and tests. |
| `shimu new journal --template fullstack --with-cms --with-3d` | Generates the default journal with optional database posts and a prebuilt galaxy. |
| `shimu new service --template api` | Generates only the JSON API, health and readiness routes. |
| `shimu routes` | Lists file routes, rendering mode and markup and CSS sizes. |
| `shimu check` | Generates routes, builds the optional browser entry and type-checks the server. |
| `shimu test` | Runs `shimu check`, then native Kuda tests in the project root, `server/`, `pages/` and `client/` when present. |
| `shimu build` | Builds `bin/app`. If `client/main.kd` exists, it compiles the entire `client/` package to `public/client.wasm` with Kuda 0.18. Run it from the project directory so it can serve `public/`. |
| `shimu dev` | Builds once and starts the app. Set `PORT` or `SHIMU_ADDR` to change the listener. |
| `shimu export` | Writes eligible HTML and CSS to `dist/`. It skips parameters, loaders, bindings, fragments and script tags. Use an empty output directory for a fresh export. |
| `shimu ui add notice` | Copies a local fragment. Use `shimu ui diff notice` to compare it with the original. The other recipe is `observation`. |
| `shimu deploy check` | Builds the binary, checks deployment inputs and type-checks the deploy script locally. It never contacts a cluster. |

`--name` selects the Kuda package name (default `app`). `--shimu-path` selects the template checkout, defaulting to `SHIMU_PATH` or the current directory. Generated manifests use that checkout in `[replace]` so builds see the same framework as the CLI. Override the dependency path with `--replace`. Use an absolute path or one relative to the generated project. Update local paths when you move an application.

All templates include `GET` and `POST /api/v1/items`. Set `SHIMU_TOKEN` to require a bearer token for writes and `DELTADB_RESP_ADDR` for the optional RESP store. The demo collection fits 256 bytes. Set `SHIMU_SECRET` to a stable random secret of at least 32 bytes to keep sessions across restarts. The template uses secure cookies on listeners other than `127.0.0.1`. Serve those listeners over HTTPS.

### Serving concurrent requests

Generated apps use two request readers and a queue of four sockets. Health,
readiness, session status and post listings can proceed independently. One task
owns the item collection and page state. It processes mutations in order,
including the read and write of each item update. This protects in-memory state
within one process. Use database transactions for updates across replicas.

Call `server.Serve(&listener, &config, limit)` with a positive connection limit
to drain accepted work before returning. Zero accepts until a listener error.
Each request has up to 16 KiB and a 2.5 second timeout per read. Malformed
requests get 400, timeouts get 408 and oversized requests get 413.

With a CMS configured, the journal flushes the HTML shell and a loading
message before querying DeltaDB. `net/server.Boundary` handles one ordered
region at a time. Call `Begin` before loading. On success call `Ready`, write the
contents and call `End`. On a load error call `Reject` with a text message.
The rule `[data-shimu-pending]:not(:only-child){display:none}` hides the
fallback once the next element arrives. The page needs no script.

### Mutations and caching

Nightwatch accepts form or JSON submissions at `POST /__actions/log`.
Send the CSRF token from the detail page as `_kd_csrf` or `X-CSRF-Token`
with the session cookie. A JSON request or an `Accept: application/json`
header gets a JSON result. The same validation runs for HTML and JSON.
`action.Form` reads strings, bounded integers and booleans into caller-owned
storage. `action.Policy` checks permission and body size before decoding.

The dashboard keeps notes in memory unless `DELTADB_RESP_ADDR` is set.
`store.Save` waits for a successful write before invalidating the exact cache key.
Fresh entries last 5 seconds. If storage is unavailable, the dashboard can
serve an older note for up to 30 seconds from the original read.
For speculative updates, start with `query.Resource.Optimistic` and pass the
transaction ID and storage outcome to `Cache.Resolve`.

A Kuda compiler with handler protocol support can check the write order and
the two request readers' use of the handoff channel from the Shimu root.

```sh
kuda verify --protocol web/store/handler.protocol --json web/store
kuda verify --protocol net/server/handler.protocol --json net/server
```

### Checking a deployment

Run `shimu export --check` to require a current static export without rewriting it.
`shimu deploy check` checks the export when `dist/_shimu` exists and checks
literal relative and root-relative imports in public JS and MJS files. It skips
remote URLs, bare specifiers and computed paths. To enforce raw byte limits,
run `shimu deploy check --max-js-bytes 65536 --max-wasm-bytes 16384`.
The limits apply to the totals for each asset type. Omit a flag to report
the size without enforcing a budget.

### Build a browser game

With the CLI on your path, start a new project in an empty directory.

```sh
shimu new airmail --template game
cd airmail
shimu test
shimu dev
```

Open [Air Mail](http://127.0.0.1:8080/). Hold Space or press the sky to climb, then release to glide. Collect 18 letters in 30 seconds. Escape pauses the flight. The best score stays in this browser.

![Air Mail over Cape Juniper](assets/airmail.png)

[See the mobile playfield](assets/airmail-mobile.png)

Edit [the route](cmd/shimu/templates/client/route.kd) to move a letter or change the plane’s speed. The [native tests](cmd/shimu/templates/client/flight_test.kd) fly the route at two draw rates and check that a pilot can collect every letter. The same package runs in the browser without any WebAssembly imports.

[The browser host](web/runtime/game.js) takes a WebAssembly instance, a focusable target and a render callback. It passes one Kuda world as a slice to `Init`, `Sample`, `Pause` and `Frame`. Each mount reserves one 64 KiB page by default. Set `pages` for larger worlds. Restarts reuse that memory. Call `destroy()` when removing the playfield.

### Static file caching

`net/static.ServeDir` sets a weak ETag from the bytes it sends for files up to 64 KiB. Editing an asset without changing its size still invalidates the cache. Larger files stream without an ETag. Use fingerprinted URLs for large assets with long cache lifetimes. Precompressed responses vary by `Accept-Encoding`, including on a 304.

### Package changes

The Facet demo now owns its poll loop, crystal settings, layout, theme and level updates under `examples/facet/{server,action,html,style,dom}`. Code using those demo symbols must update its imports. The shared packages provide `net/server.Document`, `web/action.Form`, `web/html.Writer` and `web/style.Layers`. The original GSXM example remains available.

The browser helpers in `web/runtime/` are independent ES modules. Use `mount` and `unmount` to own listeners and signal subscriptions, `keyed` to retain DOM nodes, `connect` to resume numbered server-sent events, and `engine` for a pauseable frame loop with teardown. The server never loads these modules automatically.

### Keyboard, gamepad and fixed-step input

Nightwatch copies [the Kuda focus rules](game/focus/focus.kd) to `client/main.kd`. Edit that file and run `shimu build`. Only the chart loads the resulting WebAssembly module. Its [browser adapter](web/runtime/focus.js) connects `focusRow(scope, row)` to the island’s lifetime. Left and Right stop at the ends of the toolbar. Home and End jump to the first and last enabled buttons. If WebAssembly is unavailable, both buttons stay in the Tab order.

[The fixed-step runtime](game/runtime/runtime.kd) combines the clock and input queue. A caller-owned array limits how many ticks a single frame can run. For example, a 60 Hz simulation with an eight-tick budget can keep a backlog.

```kuda
import shimu.game.runtime

func Example() -> bool {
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

Use only the first `plan.sim_steps` entries. A frozen tick spends a slot and leaves input queued. Use `plan.alpha` to interpolate the last two states. With `carry` enabled, `lag_ns` reports the whole steps left to process. Pass `false` to `Init` to discard excess time and read `dropped_ns`. Pausing clears held buttons and pending commands. Copy the loop with your world to restore a checkpoint.

For lower-level input handling, run [the input example](examples/input/main.kd) with `kuda run examples/input`. The example handles a tap that starts and ends between two simulation steps.

- Call `actions.TickSample` on each device change and `actions.TickPulse` for a page command. Each bit represents one action.
- Call `actions.TickTake` once per simulation step from `clock.Advance`. Presses, releases and pulses arrive once. Held buttons persist. `TickClear` discards pending events and preserves the held mask.
- When order matters, use `actions.QueuePush` and `actions.QueueTake`. A queue holds four commands by default, up to 32 with `limit`. Push rejects zero, duplicates and overflow. Take returns zero when empty.

## Kuda API style

**Go : Kuda :: GoSX : Shimu** — import HTTP/1.1 primitives from Kuda's `"std/http"` and framework features from `"github.com/odvcencio/shimu/..."`:

```kuda
import (
    "std/http"
    "std/text"
    "github.com/odvcencio/shimu/net/static"
    "github.com/odvcencio/shimu/web/auth"
    "github.com/odvcencio/shimu/web/kdb"
    "github.com/odvcencio/deltadb/client"
)

func handle(res: &http.Response, req: &http.Request, keys: &auth.Keys) -> bool uses /net:rw, /fs:ro {
    if req.Is(.Get, b"/healthz") {
        return res.OK(b"ok\n")
    }
    if static.Serve(res, req, b"public", b"public, max-age=300", true) {
        return true
    }
    guard res.StartHTML(200, b"") else { return true }
    var w = res.Writer()
    w.WriteStr("""
        <h1>Shimu</h1>
        <p>Pure-Kuda SSR with zero allocations.</p>
        """)
    return w.Finish()
}
```

Key idioms used across the framework and CLI:
- Grouped `import (...)` and `const (...)` blocks with named byte constants (`BYTE_SLASH: u8 = 47u8`).
- `guard ... else { ... }` for flat early-exit preconditions and `os.env("...") ?? "..."` for optional defaults.
- `?T` optionals (`router.MatchOpt`, `router.Param1`, `deltadb.PortOpt`, `kr.NextOp() -> ?Op`) paired with `some(v)` / `none`.
- Receiver methods (`func (r: &mut ...)`) on core types (`ChunkWriter`, `kdb.Writer`, `kdb.Reader`, `auth.Keys`, `deltadb.Config`, `cms.Config`, `cms.Post`), with free-function delegators kept for compatibility.
- `for i, b in slice` / `for b in slice` iteration and Swift-style dedented `"""..."""` multiline strings.

## Package map

| Layer | Packages | Purpose |
| --- | --- | --- |
| **Network** | `net/route`, `net/router`, `net/static`, `net/server`, `net/ws`, `net/sse`, `net/room` | Builds on Kuda's `"std/http"`: segment routing & CORS, ETag/304 static dir/prefix serving, per-request HTML responses, WebSocket `Handshake`/`Accept`/framing, Server-Sent Events with `Last-Event-ID` resume, and multiplayer room AOI grids |
| **Web Core** | `web/html`, `web/style`, `web/nav`, `web/action`, `web/seo`, `web/feed` | Escaped HTML, nested layouts, layered route CSS, partial navigation (`X-Shimu-Nav: 1`), CSRF-checked form/JSON actions, sitemap/robots/meta tags, and Atom/RSS feeds |
| **Auth & Security** | `web/auth`, `web/oauth`, `web/traps` | HMAC-SHA256 signed sessions & flash cookies (with key rotation & `__Host-session` TLS mode), GitHub OAuth flow & constant-time allowlists, and scanner-probe 404 traps |
| **KDB v1** | `web/kdb` | Zero-alloc **Kuda DOM Binary v1** encoder/decoder (`web/kdb/kdb.kd`) and `<1.5 KiB` browser ES module applier (`web/kdb/kdb.js`) |
| **Database & CMS** | `github.com/odvcencio/deltadb/client`, `web/cms` | Bounded pure-Kuda RESP + PGWire client for [DeltaDB](https://github.com/odvcencio/deltadb) and cell-backed Markdown/text CMS (`posts` table with 64 B slugs/titles and 384 B bodies) |
| **Scene3D & WebGPU** | `scene3d/math`, `scene3d/scene`, `scene3d/sync`, `scene3d/kgpu`, `scene3d/instance`, `scene3d/galaxy`, `scene3d/camera` | Column-major matrix math, `@wire` KSCN scene snapshots, KGPU v2 frame encoding, reusable 16/20-float instance packers, procedural galaxy generation, and normalized viewport projection (`camera.Project`) |
| **Audio** | `audio/wav`, `audio/flac`, `audio/levels`, `audio/playback`, `web/audio` | Bounded RIFF/RF64 WAV and mono/stereo FLAC block decoding, streaming power/burst/mono-loss level meters, zero-alloc stereo gain/mute/RMS playback kernel, and browser AudioWorklet monitor assets |
| **Input & simulation** | `game/focus`, `input/actions`, `game/runtime`, `game/clock`, `game/feel`, `game/flow`, `game/replay`, `game/settings`, `game/netsync` | Keyboard and controller focus, fixed-step input, game timing, transitions, replay, settings and snapshot interpolation |
| **Animation, Physics & Netplay** | `animation/blend`, `animation/rotation`, `physics/impact`, `net/prediction` | Layer crossfades/envelopes/pairing (`PairLayers`), quaternion pitch limiting & up-axis easing (`LimitPitch`, `AimUpTowardZ`), impulse/capsule sweeps & step-limited separation (`SweepCapsule`, `ClipOverlap`, `LimitStep`, `SeparatePair`), and stick/button prediction guards (`ValidStick`, `HoldAxes`, `RetainLevels`) |
| **Extras** | `web/dom`, `web/mdpp`, `web/highlight`, `bytes` | Legacy GSXM island helper, Markdown++ & syntax highlighting helpers, and shared byte utilities |

## KDB v1 (Kuda DOM Binary)

KDB v1 (`shimu.web.kdb`) is Shimu's compact, zero-alloc binary DOM patching protocol, replacing legacy `GSXM` 24-byte framing for incremental browser updates.

### Wire layout (little-endian, contiguous, no padding)

| Offset | Size | Field | Description |
| --- | --- | --- | --- |
| `0` | `4 B` | `magic` | `0x3142444b` (`"KDB1"` u32le) |
| `4` | `2 B` | `flags_ver` | Low byte: version (`1`); high byte: flags (`0x10` = revision follows) |
| `6` | `2 B` | `op_count` | Number of operations in this frame (`u16le`) |
| `8` | `0 or 4 B` | `revision` | Optional `u32le`, present only when `(flags & 0x10) != 0` |
| `8` / `12` | `12 B` each | `OpHeader` | `@wire(size = 12, align = 4)`: `target_id: u32le`, `val_len: u32le`, `key_len: u16le`, `op: u8`, `flags: u8`, immediately followed by `key[0..key_len]` and `val[0..val_len]` |

Target IDs are FNV-1a-32 hashes (`offset = 2166136261`, `prime = 16777619`) via `kdb.HashID(name)`, matching `data-kdb="<u32-or-name>"` attributes in the DOM.

### Opcodes (`1..10`)

| Opcode | Constant | Key | Value / Behavior |
| --- | --- | --- | --- |
| `1` | `KDB_TEXT` | empty | Sets `el.textContent` |
| `2` | `KDB_ATTR` | attr name | `setAttribute(k, v)`, or `removeAttribute(k)` when `flags & 1` and value is empty |
| `3` | `KDB_PROP` | prop name | Sets property (`"true"`/`"false"` -> bool); blocks `__proto__`, `constructor`, `prototype` |
| `4` | `KDB_CLASS` | class name | Removes on `"0"`/`"-"`, toggles on `"toggle"`, otherwise adds |
| `5` | `KDB_STYLE` | CSS prop | `style.setProperty(k, v)` or `removeProperty(k)` if empty |
| `6` | `KDB_HTML` | empty | Sanitized/safe-template only — invokes caller `opts.sanitize(v)` or falls back to `textContent` |
| `7` | `KDB_REMOVE` | empty | Calls `el.remove()` |
| `8` | `KDB_APPEND_TEXT` | empty | Safe text-node `el.append(v)` |
| `9` | `KDB_SIGNAL` | signal name | Calls `opts.onSignal` and dispatches `CustomEvent("kdb:signal")` |
| `10` | `KDB_MORPH_LIST` | tag (default `"li"`) | Replaces children from `\n`-delimited rows using `textContent` |

### Zero-alloc codec and footprint

- `web/kdb/kdb.kd`: `Writer` (`Init`, `SetRevision`, `PutOp`, `Text`, `Attr`, `Prop`, `Class`, `Style`, `Html`, `Remove`, `AppendText`, `Signal`, `MorphList`, `Finish` — available as both `kw.<Method>(...)` and `kdb.<Method>(&mut kw, ...)`) and `Reader` (`ParseHeader`, `NextOp`, `OpKey`, `OpVal` — with `kr.NextOp() -> ?Op`, `op.Key(frame)`, `op.Val(frame)`). Compiles with `allocates:null` on `--target=bin` and **`3,452 B` raw (`1,486 B` gzip, `0` imports)** on freestanding `--target=wasm32`.
- `web/kdb/kdb.js`: **`1,533 B`** (`< 1.5 KiB`) browser ES module `DataView` applier (`hashId`, `applyKdb`). Zero `eval`; zero `innerHTML` for opcodes `1..5` and `7..10`.

### 3-tier pay-for-what-you-use JS budget

`Layout` emits a module script only when `<main>` includes an island or WebGPU canvas:

| Tier | Example routes | JS shipped |
| --- | --- | --- |
| Static HTML | `/`, `/docs/*`, `/settings` | **`0 B`** (zero `<script>` tags; native links & forms work without JS) |
| Island / KDB | `/controls`, `/kdb` | `boot.js` for controls. The inspector loads `kdb-inspector.js`, `kdb.js` and `kdb_demo.wasm`. |
| 3D Studio | `/studio`, `/scene3d` | Facet loads `gpu.js` on demand. The galaxy loads `galaxy-host.js`, `engine.js` and `galaxy.wasm`. |

## DeltaDB, CMS, Traps, and GitHub OAuth

Use separate `host:port` endpoints for RESP (`DELTADB_RESP_ADDR`) and PGWire (`DELTADB_PG_ADDR`). Set `DELTADB_PASSWORD` when authentication is enabled (both protocols send credentials in plaintext — use a trusted network or tunnel).

| Module | Key APIs & Behavior |
| --- | --- |
| `github.com/odvcencio/deltadb/client` | `Config.{addr, user, database, password}`. One bounded TCP connection (3 s deadline) per call. RESP: `RespAuth`, `RespPing`, `RespGet` (byte count or error `2` nil bulk), `RespSet`, `RespSetEx`, `RespDel`, `RespIncr`, `RespExpire`, `RespTTL`, `RespFrame`, `RespParse` (keys ≤ 64 B, values ≤ 256 B). PGWire: `PgExec`, `PgQuery` (writes DataRow frames into caller buffer), `PgIterRows` (advance by `row.next`), `PgAffected`, `WriteSQLEsc`. Errors: `107` disabled, `71` wire, `28` short output, `2` nil, `401` `NOAUTH`, `13` bad password, `23505` duplicate key, `42601` statement error. |
| `shimu.web.cms` | `Config.{addr, user, database, password, tablePrefix}` (`tablePrefix` ≤ 27 chars). `Post` stores `slug[64]`, `title[64]`, and `body[384]` across six 64-byte DeltaDB cells (`b0..b5`). APIs: `EnsureSchema`, `UpsertPost`, `DeletePost`, `ListPosts` (up to 32 posts, slug order), `GetPostBySlug`, `WritePostSQL`, `ValidPrefix`. Empty `addr` returns error `107`. |
| `shimu.web.traps` | `IsTrapPath(path)` matches scanner probes (`/.env`, `/.git`, `/wp-admin`, `/wp-login.php`, `/phpmyadmin`, `/actuator`, `/etc/passwd`, etc.) on segment boundaries. `RecordHit(cfg, clientIP, path, ttlSec)` increments `shimu:trap:<ip>` with TTL `1..86400` s (returns `-1` on storage errors). `HandleTrap(fd, cfg, clientIP, path, headOnly)` replies `404` with `Cache-Control: no-store` and `X-Robots-Tag: noindex`, recording hits with a 3600 s TTL without ever letting scanner traffic through. |
| `shimu.web.oauth` | `SignState` / `VerifyState` (stateless HMAC-SHA256 OAuth state, 16-byte nonce), `BearerMatch` (constant-time header check), `GitHubAuthorizeURL`, `ParseCallback` (rejects error/mixed params), `GitHubTokenReq` (form body for `https://github.com/login/oauth/access_token`), `ParseAccessToken`, `LoginAllowed` (branchless constant-time case-insensitive CSV check), and `IssueSessionCookie` (16-byte session ID via `auth.SetSession`). |

## Shimu docs & showcase site (`site/`)

The flagship Shimu documentation and interactive showcase lives under `site/` with `0 B` JS on `/` and `/docs/*`, a live freestanding `wasm32` KDB v1 inspector on `/kdb`, and a live WebGPU galaxy on `/scene3d`:

```sh
cd site
mkdir -p dist
kuda-stage0 check --no-cache .
kuda-stage0 build --no-cache --target=wasm32 -o public/kdb_demo.wasm scene/kdb/kdb_demo.kd
kuda-stage0 build --no-cache --target=wasm32 -o public/galaxy.wasm scene/galaxy/galaxy_client.kd
kuda-stage0 build --no-cache --target=bin -o dist/shimu-site .
./dist/shimu-site
```

See [`site/README.md`](site/README.md) for routes, deployment (`site/Dockerfile`, `site/scripts/deploy.kd`), and Playwright checks.

## Read and serve WAV audio

Import `shimu.audio.wav` to read a caller-owned slice. Keep the bytes
alive while using the parsed record.

```kd
let info = wav.Parse(data)
if info.Frames > 0 {
    let first = wav.ReadSample(data, &info, 0, 0)
    println("First sample {}", first)
}
```

The reader accepts mono and stereo RIFF or RF64 with PCM16, PCM24, PCM32
or 32-bit float data. `wav.HeaderFrames` writes the header for a complete
buffer with a known frame count, including space for trailing chunks. Use
`wav.StreamHeader` to write just the 44-byte header when streaming to a
file. Both writers take 16 or 24 for integer PCM and 32 for IEEE float.

For analysis, use `wav.ParseLayout` followed by `wav.DecodeBlock` with two
equally sized sample buffers. Check the frame count on each call. A short
block before the file ends signals invalid data. The decoder counts integer
rail hits before float conversion. The right buffer is zero for mono.

Feed each decoded block to `shimu.audio.levels` to measure power, short
bursts and loss on folding a stereo recording to mono.

```kd
var meter = levels.New(48000, 2)
let used = levels.Feed(&mut meter, left, right)
if used == left.len && meter.MonoLoss.Ratio > 1.0 {
    println("Maximum cancellation at frame {}", meter.MonoLoss.Start)
}
```

For mono, pass an empty right slice to `Feed`. The meter uses 50 ms hops
and accepts sample rates divisible by 20 between 8 and 384 kHz. Each peak
reports the first frame, mean power and power ratio of a 250 ms window.
A ratio of zero means no window cleared the −50 dBFS gate. A ratio of one
means no loss or rise. Convert a positive ratio to dB with 10 log₁₀(ratio).
The burst comparison uses the louder of the two neighboring 500 ms windows
and leaves a 50 ms gap on each side.

## Decode FLAC in blocks

Import `shimu.audio.flac` for mono or stereo FLAC. Keep the input slice
unchanged and use one stream at a time. The total frame count can be
unknown until the final block.

```kd
let info = flac.Start(data)
if info.Rate == 0 { return false }
var left: [4096]f32
var right: [4096]f32
while true {
    let block = flac.Read(data, left[..], right[..])
    if block.Failed { return false }
    // Process the first block.Frames samples, even on the last read.
    if block.Done { break }
}
```

`Read` checks frame order, format, frame checksums and the declared
sample count when present. It does not check the optional STREAMINFO MD5.
The right plane is zero for mono. `block.Clipped` counts samples at either
integer rail across the recorded channels.

## Serve byte ranges

For browser playback, `http.ByteRange(value, size)` (from Kuda's `"std/http"`) returns a
single byte range with an exclusive `end`. If `end` is zero, the range is
unsatisfiable or malformed. Check for a Range header before parsing it
so that a normal GET still sends the complete file.

## Monitor browser playback

Add gain, mute and stereo meters to an existing `<audio controls>` player.
The player still works before the listener enables the monitor.

Build the [playback kernel](audio/playback/playback.kd) from the Shimu
root with the self-hosted Kuda 0.15.1 compiler.

```sh
out=$(mktemp -d)
kuda check audio/playback/playback.kd
kuda build --target=wasm32 audio/playback/playback.kd "$out/playback.wasm"
```

The audio modules have no package dependencies and request no capabilities.
Run the native tests and check the browser module's interface from the
same shell.

```sh
kuda verify audio/playback/tests
kuda run audio/playback/tests
kuda verify --embed "playback.wasm=$out/playback.wasm" web/audio/tests
kuda run --embed "playback.wasm=$out/playback.wasm" web/audio/tests
```

Import `shimu.web.audio` in your server and add
`--embed "playback.wasm=$out/playback.wasm"` to its native build.
Serve the bytes returned by each function at the matching URL.

| URL | Response body | Content-Type |
| --- | --- | --- |
| `/monitor.js` | [`audio.Host()`](web/audio/host.kd) | `text/javascript` |
| `/processor.js` | [`audio.Processor()`](web/audio/processor.kd) | `text/javascript` |
| `/playback.wasm` | [`audio.Module()`](web/audio/module.kd) | `application/wasm` |

Serve the page over HTTPS or on localhost. Set `data-shimu-audio` to the
player's ID. A gain of 100% leaves the level unchanged. Keep the meters in
the order shown.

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

The panel stays hidden if the browser lacks Web Audio, AudioWorklet or
WebAssembly. The host connects the player only after the processor signals
that it is ready. If loading fails, ordinary playback remains available and
the listener can retry. If the processor fails after connection, the host
pauses playback and disables the monitor controls. Reload to reconnect.

The `shimu-playback` worklet sends mono input to both output channels and
produces silence without input. It reports the current block's four
levels about 30 times per second.

### Process a block in Kuda

Use `shimu.audio.playback` directly for native audio. Call
`playback.Block(left, right, frames, gain, muted, levels)` with separate,
equal-length `[]mut f32` channels, a `u32` frame count, linear `f32` gain,
a mute flag and a separate `[]mut f32` buffer with at least four slots.

- The result is the number of frames consumed. The block clears the unused
  tail and measures only active frames. It writes left peak, right peak,
  left root mean square (RMS) and right RMS after gain.
- Unity gain preserves finite samples exactly, including values above full
  scale. Mute and zero gain consume frames and silence both channels.
- Invalid buffer lengths or a frame count above the channel length or
  2,147,483,647 return `-1` without writes. If the gain is negative or
  nonfinite, or the output is nonfinite, `Block` returns `-1` and clears
  both channels and all four levels.

## GoSX Parity Wave 1 (`v0.3.0`)

Zero-alloc, pure-Kuda modules ported from GoSX (all pass `--target=bin` with `allocates:null` and compile cleanly to `--target=wasm32`):

| Package | Key APIs | Example |
| --- | --- | --- |
| `shimu.det.rng` | SplitMix64 `Mix64`, `Hash1`/`Hash2`/`Hash3`, `Stream` (`NextU64`, `NextRange`, `NextF64`, `Chance`, `Skip`, `Fork`), `Noise2D` | `examples/netplay/main.kd` |
| `shimu.netplay` | v1 LE wire codec (`PT_HELLO`..`PT_SPEC_ACK`), N-player rollback `Session`, `SnapshotRing`, `EventLedger`, `GNRP` v1 replay archive | `examples/netplay/main.kd` |
| `shimu.web.crdt` | `LamportClock`, `LWWReg`, `PNCounter`, `ORSet` (dot-tagged), `RGAText`, LE wire codecs, `EmitKDB` | `examples/crdt/main.kd` |
| `shimu.net.room` | Transport-agnostic 16-seat `Room` + fenced ownership + presence codec (`RMP1`), `AOIGrid` | `examples/crdt/main.kd` |
| `shimu.web.motion` | Closed-form `DampedSpring`, 9-curve `Ease` (incl. Newton+bisection `CubicBezier`), `Timeline`, `FlipRect` | `examples/motion_signal/main.kd` |
| `shimu.web.signal` | 64-node diamond-glitch-free reactive `Graph`, batching, `DirtyMask`, `BindKDB` | `examples/motion_signal/main.kd` |
| `shimu.web.query` | 32-entry SWR + revision-checked optimistic `Cache` with prefix invalidation | `examples/motion_signal/main.kd` |
| `shimu.web.content` | `SplitFrontmatter`, `Collection`, `ExtractTOC`, `ReadingMinutes` | `examples/content_assets/main.kd` |
| `shimu.web.imagepipe` | Header-only `PNG`/`GIF`/`WebP`/`JPEG`/`SVG` prober with dimension/pixel limits, non-upscaling `Ladder`, `WriteSrcSet` | `examples/content_assets/main.kd` |
| `shimu.web.assetpipe` | `FingerprintHex`, `HashedPath`, 64-entry `Manifest` JSON roundtrip | `examples/content_assets/main.kd` |
| `shimu.web.ratelimit` | Attacker-resistant 256-slot `Keyed` limiter (never evicts active keys when full) + integer `TokenBucket` | `examples/ops_webmcp/main.kd` |
| `shimu.web.telemetry` | Bounded metric `Registry` (counters, gauges, histograms; Prometheus + JSON), W3C `TraceContext`, `StructuredLog` | `examples/ops_webmcp/main.kd` |
| `shimu.web.webmcp` | Fail-closed `OriginAllowed`, `webmcp-v1` manifest & JSON-RPC 2.0 server (`std.json`), `WriteFormToolAttrs` | `examples/ops_webmcp/main.kd` |

## Verification

Run from the project root with native Kuda 0.18, the markup-capable `kuda-stage0` 0.14 and Node 24. The CLI tests create disposable apps and bind only to loopback. The GPU tests also check shader compilation when `naga` is installed.

```sh
mkdir -p dist
kuda check .
kuda build -o dist/selftest .
KUDA_MARKUP_BIN="$(command -v kuda-stage0)" ./dist/selftest
kuda-stage0 build --no-cache --target=bin -o dist/markup examples/markup/main.kd
./dist/markup
kuda run examples/input
for pkg in net/route net/ws web/action web/html scene3d/gltf game/* input/actions scene3d/camera; do kuda test "$pkg" || exit 1; done
node --test cmd/shimu/cli.test.mjs web/runtime/runtime.test.mjs web/scene3d/gpu.test.mjs
kuda run examples/kdb
kuda run examples/instance
kuda run examples/motion_signal
kuda run examples/content_assets
kuda run examples/ops_webmcp
kuda run audio/wav/tests
kuda run examples/wav
kuda run audio/levels/tests
kuda run audio/flac/tests
kuda run net/tests/ranges
```

The loopback and DeltaDB integration examples live in `examples/loopback` and `examples/deltadb`. Run the latter against a disposable instance. The site serves copies of `web/kdb/kdb.js` and `web/runtime/engine.js` from `site/public/`. Copy them after changing either module. Tests compare the files and enforce the route budgets.

### Facet demo app

To run the original Facet demo app (`/` static, `/controls` island, `/studio` WebGPU 3D, `/settings` CSRF form) on `http://127.0.0.1:8080/`:

```sh
mkdir -p dist
kuda check examples/shimu-app
kuda-stage0 build --target=js --browser-runtime -o dist/boot.js
kuda-stage0 build --target=js --gpu-runtime -o dist/gpu.js
kuda-stage0 build --target=wasm32 -o dist/client.wasm examples/shimu-app/client.kd
kuda build -o dist/shimu-server cmd/shimu-server
./dist/shimu-server
```

See [compiler gaps](COMPILER_GAPS.md) for current `verify` limits and project-aware CLI notes.
