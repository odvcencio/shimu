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

Shimu is a batteries-included, zero-GC web framework written in pure [Kuda](https://github.com/odvcencio/kuda) (v0.14.0+). **Go is to Kuda what GoSX is to Shimu**: Kuda's `"std/http"` owns HTTP/1.1 protocol, `Request`, `Response`, `ChunkWriter`, `Listener`, and `ByteRange`, while Shimu layers static serving, routing/CORS, WebSockets, SSE, auth/CSRF, KDB v1, DeltaDB, and WebGPU Scene3D cleanly on top.

> **Docs, KDB v1 studio & WebGPU Scene3D:** **[shimu.m31labs.dev](https://shimu.m31labs.dev)** (built in pure Kuda + Shimu — source in [`site/`](site/)).

Servers compile to compact native binaries with no Node, npm, or Go runtime, while interactive islands and WebGPU scenes compile to zero-import freestanding `wasm32`.

## Quickstart

### 1. Add Shimu as a Go-style module dependency

Add a versioned dependency to your app's `kuda.toml` (resolved from `$KUDA_MOD_CACHE`, default `~/.cache/kuda/mod`):

```toml
[package]
module = "github.com/example/my_app"
version = "0.1.0"
edition = "2026"

[dependencies]
shimu = "github.com/odvcencio/shimu@v0.4.0"

[replace]
# Optional local override for framework development
# (also honored via $KUDA_REPLACE="shimu=../shimu"):
# shimu = "../shimu"

[capabilities]
allow = ["/net:rw", "/fs:ro", "/env:ro", "/io/stdout:wo", "/clock:ro", "/rand:ro"]
```

Fetch dependencies with Kuda's module helper:

```sh
kuda run scripts/kuda_get.kd -- github.com/odvcencio/shimu@v0.4.0
```

### 2. Scaffold an app with the `shimu` CLI

Build the CLI from this checkout, check your toolchain, and scaffold either a fullstack SSR app or a JSON API:

```sh
export SHIMU_PATH="$PWD"
kuda build --no-cache -o dist/shimu ./cmd/shimu
./dist/shimu doctor
./dist/shimu new journal --template fullstack --name journal --with-cms --with-3d
cd journal
kuda check .
kuda build -o app .
./app
```

CLI subcommands and flags (`cmd/shimu/main.kd`):

| Command / Flag | Description |
| --- | --- |
| `shimu version` | Prints `shimu 0.4.0 (pure-Kuda web + 3D + DeltaDB framework)` |
| `shimu doctor` | Checks `KUDA_BIN` (or `PATH`), `ftlc`, `SHIMU_PATH`, and optional `deltadbd` |
| `shimu help` | Prints CLI usage |
| `shimu new <dir>` | Scaffolds a new project (refuses to overwrite existing files) |
| `--template api\|fullstack` | JSON API or fullstack SSR (default `fullstack`) |
| `--name <pkg>` | Kuda package name (default `app`; max 26 chars; rejects `shimu`, `std`, `x`, `match`) |
| `--shimu-path <path>` | Local Shimu checkout for templates (defaults to `$SHIMU_PATH` or `/home/draco/work/shimu`) |
| `--replace <dir>` | Emit a `[replace]` entry pointing `github.com/odvcencio/shimu` to a local checkout |
| `--with-cms` | Enables DeltaDB blog/CMS routes via `DELTADB_PG_ADDR` |
| `--with-3d` | Builds the optional freestanding WebGPU galaxy for `fullstack` apps |

For a minimal JSON API, run `./dist/shimu new service --template api --name service`. Both templates expose `GET /api/v1/items` and `POST /api/v1/items`; set `SHIMU_TOKEN` to require a bearer token for writes and `DELTADB_RESP_ADDR` to persist beyond the default 256-byte in-memory buffer.

## Idiomatic Kuda 0.14.0 API style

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
| **Network** | `net/router`, `net/static`, `net/server`, `net/ws`, `net/sse`, `net/room` | Builds on Kuda's `"std/http"`: segment routing & CORS, ETag/304 static dir/prefix serving, `poll`-based server loop, WebSocket `Handshake`/`Accept`/framing, Server-Sent Events with `Last-Event-ID` resume, and multiplayer room AOI grids |
| **Web Core** | `web/html`, `web/style`, `web/nav`, `web/action`, `web/seo`, `web/feed` | Escaped HTML/SVG layouts & `.kdm` components, scoped CSS, partial navigation (`X-Shimu-Nav: 1`), CSRF-checked form/JSON actions, sitemap/robots/meta tags, and Atom/RSS feeds |
| **Auth & Security** | `web/auth`, `web/oauth`, `web/traps` | HMAC-SHA256 signed sessions & flash cookies (with key rotation & `__Host-session` TLS mode), GitHub OAuth flow & constant-time allowlists, and scanner-probe 404 traps |
| **KDB v1** | `web/kdb` | Zero-alloc **Kuda DOM Binary v1** encoder/decoder (`web/kdb/kdb.kd`) and `<1.5 KiB` browser ES module applier (`web/kdb/kdb.js`) |
| **Database & CMS** | `github.com/odvcencio/deltadb/client`, `web/cms` | Bounded pure-Kuda RESP + PGWire client for [DeltaDB](https://github.com/odvcencio/deltadb) and cell-backed Markdown/text CMS (`posts` table with 64 B slugs/titles and 384 B bodies) |
| **Scene3D & WebGPU** | `scene3d/math`, `scene3d/scene`, `scene3d/sync`, `scene3d/kgpu`, `scene3d/instance`, `scene3d/galaxy` | Column-major matrix math, `@wire` KSCN scene snapshots, KGPU v2 frame encoding, reusable 16/20-float instance packers, and procedural galaxy generation |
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
- `web/kdb/kdb.js`: **`1,521 B`** (`< 1.5 KiB`) browser ES module `DataView` applier (`hashId`, `applyKdb`). Zero `eval`; zero `innerHTML` for opcodes `1..5` and `7..10`.

### 3-tier pay-for-what-you-use JS budget

`Layout` emits a module script only when `<main>` includes an island or WebGPU canvas:

| Tier | Example routes | JS shipped |
| --- | --- | --- |
| Static HTML | `/`, `/docs/*`, `/settings` | **`0 B`** (zero `<script>` tags; native links & forms work without JS) |
| Island / KDB | `/controls`, `/kdb` | `kdb.js` (`1,521 B`) or `boot.js` only (`gpu.js` is never fetched) |
| 3D Studio | `/studio`, `/scene3d` | `boot.js`, which lazy-imports `gpu.js` when `<canvas data-shimu-scene>` is present |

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
kuda check --no-cache .
kuda build --no-cache --target=wasm32 -o public/kdb_demo.wasm scene/kdb_demo.kd
kuda build --no-cache --target=wasm32 -o public/galaxy.wasm scene/galaxy_client.kd
kuda build --no-cache --target=bin -o dist/shimu-site .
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
The player still works before the listener enables the monitor. You can
also [record a local WAV](#record-a-local-wav) independently of playback.

From the Shimu root, use a self-hosted Kuda compiler with `browser` in
`kuda targets`. Build the [playback kernel](audio/playback/playback.kd)
for WebAssembly and compile the [playback controls](web/audio/host/main.kd),
[playback worklet](web/audio/processor/main.kd),
[recorder](web/audio/record/main.kd) and [capture worklet](web/audio/capture/main.kd)
from Kuda to JavaScript.

```sh
out=$(mktemp -d)
kuda check audio/playback/playback.kd
kuda build --target=wasm32 audio/playback/playback.kd "$out/playback.wasm"
kuda build --target=browser web/audio/host/main.kd "$out/monitor.js"
kuda build --target=browser web/audio/processor/main.kd "$out/processor.js"
kuda build --target=browser web/audio/record/main.kd "$out/record.js"
kuda build --target=browser web/audio/capture/main.kd "$out/capture.js"
```

The audio modules have no package dependencies and request no capabilities.
Run the native tests and check the browser module's interface from the
same shell.

```sh
kuda verify audio/playback/tests
kuda run audio/playback/tests
set -- --embed "playback.wasm=$out/playback.wasm" \
       --embed "monitor.js=$out/monitor.js" \
       --embed "processor.js=$out/processor.js" \
       --embed "record.js=$out/record.js" \
       --embed "capture.js=$out/capture.js"
kuda verify "$@" web/audio/tests
kuda run "$@" web/audio/tests
```

Import `shimu.web.audio` in your server. Pass the same five `--embed`
arguments to its native build.
Serve the bytes returned by each function at the matching URL.

| URL | Response body | Content-Type |
| --- | --- | --- |
| `/monitor.js` | [`audio.Host()`](web/audio/host.kd) | `text/javascript` |
| `/processor.js` | [`audio.Processor()`](web/audio/processor.kd) | `text/javascript` |
| `/playback.wasm` | [`audio.Module()`](web/audio/module.kd) | `application/wasm` |
| `/record.js` | [`audio.Recorder()`](web/audio/record.kd) | `text/javascript` |
| `/capture.js` | [`audio.Capture()`](web/audio/record.kd) | `text/javascript` |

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
    <p>Base latency <span data-base-latency>Unknown</span>
       Output latency <span data-output-latency>Unknown</span>
       Underruns <span data-underruns>Unknown</span></p>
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

The monitor requests interactive latency. The two optional latency fields
show the browser's estimates in milliseconds when the monitor connects
and when playback starts. Base latency covers Web Audio processing and
output latency covers delivery to the device. Each field shows `Unknown`
if its estimate is unavailable. Measuring round-trip latency requires
a separate loopback test.

The optional `data-underruns` field shows the cumulative count for the
monitor's audio context. It updates as playback advances. Browsers without
[playback statistics](https://developer.mozilla.org/en-US/docs/Web/API/AudioPlaybackStats)
show `Unknown`. A seek or a media buffering event alone leaves the count
unchanged.

To follow playback on a timeline, set `data-shimu-timeline` to the
player's ID on the timeline container. Set `data-frames` to its total
frame count and `data-start` and `data-stop` to the player's range in
those frames. The stop is exclusive. For full playback use zero and the
total frame count. The host sets `--shimu-position` to a percentage of the
whole timeline. Add `data-shimu-seek` to each full-width lane to seek on
click. Clicks outside the selection go to its nearest edge.

This works with the built-in player even when Web Audio is unavailable.
Keep native playback controls available for keyboard users.

The `shimu-playback` worklet sends mono input to both output channels and
produces silence without input. It reports the current block's four
levels about 30 times per second.

### Listen to a separate headphone mix

A cue mix lets a performer hear a different balance while the main mix
stays unchanged. Add `data-shimu-cue="phones"` to the monitor section
above. Give the player and cue URL the same revision and range. For
example, use `/play.wav?r=7&start=96000&end=144000` as the player's source
and put these controls beside the monitor.

```html
<details hidden id="phones" data-cue-src="/cue.wav?r=7&amp;start=96000&amp;end=144000">
  <summary>Headphone mix <span role="status" data-cue-state>Main mix</span></summary>
  <fieldset data-cue-controls>
    <legend>Cue levels</legend>
    <label>Track 1 <input data-cue-level type="range" min="0" max="100" value="80"><output>80%</output></label>
    <label><input data-cue-mute type="checkbox"> Mute track 1</label>
    <label>Track 2 <input data-cue-level type="range" min="0" max="100" value="100"><output>100%</output></label>
    <label><input data-cue-mute type="checkbox" checked> Mute track 2</label>
    <button type="button" data-cue-apply>Apply cue</button>
    <button type="button" data-cue-main>Use main mix</button>
    <button type="button" hidden data-cue-output>Choose output</button>
    <select hidden data-cue-list aria-label="Headphone output">
      <option value="">Choose headphones</option>
    </select>
    <button type="button" hidden data-cue-default>Use system output</button>
    <span role="status" data-cue-device>Enable the monitor to choose an output.</span>
  </fieldset>
</details>
```

**Apply cue** switches the player to the cue WAV and keeps the playhead
at the same position. The example requests
`/cue.wav?r=7&start=96000&end=144000&levels=80,100&mutes=2`. Your server
renders that WAV. Use a same-origin URL with an existing query string.
Supply one level and one mute control per track, in order, for up to
32 tracks. Levels are whole percentages from 0 to 100. In the decimal
mute mask, bit 0 mutes the first track and bit 1 mutes the second.
**Use main mix** restores the original player URL.

Enable the monitor, then select **Choose output**. Shimu opens the
browser's output picker or lists outputs the browser already permits.
If neither is available, select headphones in your system sound settings.
The recorder uses the selected output for pre-roll, loops and calibration.
During recording the cue and destination stay fixed. You can still adjust
monitor gain and mute.

#### Give two performers different mixes

Add these three buttons inside the same fieldset to give performers A
and B independent levels, mutes and headphone choices.

```html
<button type="button" data-cue-bank="A" aria-pressed="true">Cue A</button>
<button type="button" data-cue-bank="B" aria-pressed="false">Cue B</button>
<button type="button" hidden data-cue-both>Use both cues</button>
```

1. Select **Cue A** and set the balance. With the monitor enabled, choose
   the first output. Select **Use cue A** to listen.
2. Select **Cue B** to edit the second balance. Choose a different output.
   Switch between A and B to review settings without changing playback.
3. Select **Use both cues** to send A and B to their own headphones.
   Select **Use cue B** to hear B alone or **Use main mix** to return to
   the main mix on the system output.

Both cues start off. The page remembers each balance and output across switches. Set saved levels on the next page to restore both mixes.

If the browser cannot route
two outputs, listen to one cue at a time. Playback follows the player's
playhead. For punch-in and loop recording, both buffers start and stop
on the same capture clock. The two devices can add different output
delays. Calibration measures the primary path, A when both are active.

### Automate headphone sends

Inside the cue controls, add one option per track in playback order.
Set the frame maximum to the project length. This example gives a
two-track project a two-second range at 48 kHz.

```html
<details hidden data-cue-editor>
  <summary>Automate cue sends</summary>
  <label>Track <select data-cue-track><option>Lead</option><option>Drums</option></select></label>
  <label>Points <select data-cue-points></select></label>
  <svg aria-hidden="true" viewBox="0 -3 1000 106"><polyline data-cue-line fill="none" stroke="currentColor"/></svg>
  <label>Frame <input data-cue-frame type="number" min="0" max="96000" value="0"></label>
  <label>Send % <input data-cue-gain type="number" min="0" max="100" value="100"></label>
  <button type="button" data-cue-set>Set point</button>
  <button type="button" data-cue-remove>Remove point</button>
  <button type="button" data-cue-clear>Clear lane</button>
  <span role="status" data-cue-note></span>
</details>
```

Each cue keeps up to 128 points per track and 256 across its tracks.
Applying a cue appends a query such as `&lanes=0:0:100,0:48000:0`.
Each triple gives the zero-based track, absolute frame and percentage
of that track's cue level. On the server, interpolate linearly between
points and hold the ends. The example fades the lead to silence over
the first second. The drum send keeps its existing level.

### Save headphone mixes

To restore a cue, put `data-cue-a="80:0:0:100:48000:50"` and
`data-cue-b="65:1"` on its track level input. Each row contains the
level, a mute flag (0 or 1) and optional frame and percentage pairs.
Omit these attributes for an unmuted track at 100%.

To save changes, set `data-cue-save` to a same-origin endpoint on the
cue panel. Add `data-cue-revision` and `data-cue-version` with the
project revision and a 64-character version token. Supply a status
element with `data-cue-storage` and a button with `data-cue-reset` to
restore the selected cue to its defaults. The host posts a form with
`revision`, `version`, `a` and `b`. A and B each list the track rows in
order, separated by commas. Validate both mixes and return the next token
as plain text. Return 409 on conflict or 403 for a read-only session.
Output selections remain local to the page.

### Monitor a fader during playback

On a monitor with a cue panel, listen for `shimu-monitor-ready` on the
player after the user enables Web Audio. Its `shimuAudition` object
streams one fader at normal speed in the main mix.

1. Call `load(key, first, limit, request, notify)` on a user gesture.
   Use a different key per fader. Supply the start and exclusive end
   in 48 kHz project frames.
2. Have `request(start, end, gain, stream, first)` return a same-origin
   URL. Open a renderer when `first` is 1. Advance the same
   renderer on subsequent requests. Return one interleaved pair of
   little-endian float32 samples per frame, left then right, with no
   header. Each response contains at most 1,024 frames.
3. Call `listen(percent)` with an integer from 0 to 200. Call `rest()`
   to follow the saved curve again. The server receives 201 for that
   state. The host schedules successive blocks on the monitor clock.
4. Use `notify` to display `ready`, `loading`, `active`, `failed` or `off`.
   Call `resume()` on a user gesture if the audio context was suspended.
   Call `clear()` to stop the stream. Playback uses the original media
   while waiting for late audio or when monitoring fails.

If your renderer can process elapsed frames without transmitting them,
call `load(key, first, limit, request, notify, true)`. Shimu passes a sixth
argument, `advance`, to `request`. While waiting for the first audible
block, it can advance by up to seven whole 1,024-frame blocks. Otherwise
`advance` is zero.

Check that the renderer is at `start - advance` on each continuation.
Process the elapsed frames with the requested gain so that filters,
synths and automation stay in sync. Return only the samples in
`[start, end)`. Keep the five-argument form of `load` for a renderer
that requires every block in the response.

### Record a local WAV

Serve the recorder and capture worklet from the page's origin over HTTPS
or on localhost. The panel stays hidden when recording is unavailable.
The browser requests input access when the user chooses to record or
measure a round trip. Device names may appear only after permission is
granted.

```html
<section hidden data-shimu-record data-capture="/capture.js" data-max-seconds="60">
  <label>Input <select data-device><option value="">Default microphone</option></select></label>
  <button type="button" data-calibrate>Measure round trip</button>
  <output data-roundtrip>Not measured</output>
  <button type="button" data-start>Record</button>
  <button type="button" data-stop disabled>Stop</button>
  <button type="button" data-cancel disabled>Cancel</button>
  <span role="status"></span>
  <label>Peak <meter data-peak min="0" max="1" value="0"></meter></label>
  <p>Time <output data-elapsed></output> Frames <output data-frames></output>
     Rate <output data-rate></output> Dropped frames <output data-dropped></output>
     Input latency <output data-latency></output></p>
  <audio hidden controls data-review></audio>
  <a hidden data-save download="take.wav">Download WAV</a>
</section>
<script defer src="/record.js"></script>
```

**Stop** makes one mono PCM16 WAV per input at the audio context's sample rate.
**Cancel** abandons a recording. The recorder never sends microphone audio
to the speakers. The take stays in the browser. Allow `blob:` in `media-src` if the page
sets a content security policy. Download the take before leaving the page
or choosing **Discard take** to record again.

Listen for `shimu-take` on the panel to use the finished take in your app.
The event's `detail` is a WAV `Blob` for one input, an array of WAV `Blob`s in
track order for multiple inputs, and `null` on discard. The recorder never
uploads a take. Cancellation and calibration emit no take.

Set `data-max-seconds` to a positive whole number for a shorter limit.
Recording stops at that limit, five minutes or 16 million samples across
all inputs, whichever comes first. At 48 kHz, eight inputs share about
41.7 seconds. The dropped count includes gaps in the worklet clock and
frames with nonfinite samples. Missing time becomes silence on every
track. An invalid sample becomes silence on its own track. The panel
shows the browser's input latency in milliseconds when available.

### Record separate inputs

Add both selects inside the recorder panel to capture inputs 1 through
the chosen count on one interface. The browser must report those inputs
on one audio track and deliver separate channels to the worklet.
Shimu rejects a missing channel. Some browsers expose only one or two
channels even when an interface has more.

```html
<label>Inputs <select data-channels>
  <option>1</option><option>2</option><option>4</option><option>8</option>
</select></label>
<select hidden data-review-channel aria-label="Input to preview and download"></select>
```

Choose the interface, then choose the number of inputs. One capture clock
keeps all WAVs the same length. After recording, choose a channel to
preview and download. Switching channels keeps every WAV in the tab.
**Discard take** releases the whole group. Without these controls, the
panel records one mono WAV as before.

### Choose an input for each track

Add one `select[data-route]` per track in destination order. For example,
these menus record input 4 on the first track and input 2 on the second.

```html
<label>Track 1 <select data-route>
  <option value="0">Auto</option><option>1</option><option>2</option>
  <option>3</option><option selected>4</option>
</select></label>
<label>Track 2 <select data-route>
  <option>1</option><option selected>2</option><option>3</option><option>4</option>
</select></label>
```

Set `data-channels` to the number of tracks to record, from 1 to 8.
Only that many menus are active. Each active track needs a different
input from 1 to 8. The first menu can also offer 0 for automatic mono
capture on one track. With multiple tracks, 0 selects input 1.
Shimu locks the active menus and any matching `select[data-route-target]`
menus while recording and until the take is discarded.

Read `data-route-map` on the panel when `shimu-take` arrives. The example
above produces `4,2`. Each number identifies the input for the corresponding
WAV. A single explicit input still produces a single WAV. Automatic mono
and panels without routing menus omit the attribute.

The [offline channel test](web/audio/tests/channels/main.kd) checks channel
order, a short final block, three loop passes over reordered inputs, a
selected input and rejection of a missing channel. Build it beside `capture.js` and serve both from the same directory.

```sh
kuda build --target=browser web/audio/tests/channels/main.kd "$out/channels.js"
```

```html
<output data-channel-test>pending</output>
<script defer src="channels.js"></script>
```

The output should read `pass`. The test uses an offline audio graph with
synthetic samples and needs no microphone or speakers.

### Measure the round trip

The `data-calibrate` button and `data-roundtrip` output are optional.
For a measurement, connect a loopback cable or let the microphone hear
the speakers. The recorder plays three short pulses at 2% of full scale
and compares the return with the output clock. The displayed time includes
the output, the path to the microphone and the input. Read
`data-roundtrip-frames` and `data-roundtrip-rate` from the output for
the measured frame count and sample rate. A missing or inconsistent return
clears the values. The panel shows why a measurement failed. The output
sets `data-roundtrip-error` to `silent`, `weak`, `noise`, `clipped`, `ambiguous`,
`unstable`, `clock` or `range` for a rejected signal. The recorder discards
the input after the check.

For a wired measurement, add these controls to the same panel and keep
the `data-roundtrip` output. Connect a line output to a line input and
disable direct monitoring to avoid feedback. Choose the interface and
the numbered return input before clicking **Measure wired loopback**.

```html
<label>Return input <input type="number" data-loop-input min="1" max="8" value="1"></label>
<button type="button" data-calibrate-wired>Measure wired loopback</button>
```

The probe plays through the browser's current output only after the
worklet receives the chosen input. Shimu checks that input alone.
An unavailable return sets `data-roundtrip-error` to `channels`.
Changing the interface, input count or return channel clears the estimate.
A measurement never starts a recording.

### Record a selection

For a punch-in, point `<audio id="player">` at just the selected audio and
add these controls inside the recorder panel. This example starts two
seconds into a 48 kHz project and records one second. The end is exclusive.

```html
<button type="button" data-punch data-punch-start="96000" data-punch-end="144000">
  Record selection
</button>
<label><input type="checkbox" data-punch-compensate disabled>
  Use measured round trip
</label>
```

Without pre-roll, **Record selection** waits for input, plays the selection once at normal
speed from time zero, then stops. The recorder estimates the playback
start from the browser's media and input clocks. Leave room within the
recording limit for the input lead-in and any delay. The optional checkbox
becomes available after calibration. Checking it extends capture and
moves the trim point later by the measured delay.

The `shimu-take` event carries each complete WAV, including the lead-in.
All inputs share the same trim. Read these attributes on the recorder panel
when the event arrives.
They stay until discard and are absent for ordinary recordings.

| Attribute | Meaning |
|---|---|
| `data-punch-at` | Selection start in 48 kHz project frames |
| `data-punch-frames` | Project frames to place, capped at the selection length |
| `data-punch-trim` | Input frames to skip at the start of the WAV |
| `data-punch-length` | Input frames to use after that offset |
| `data-punch-partial` | `true` if the take ends early, otherwise `false` |

**Stop** keeps the portion captured inside the selection. **Cancel**
discards the take. Both pause playback and restore the player's loop setting.

### Hear the lead-in before recording

Add this optional control to the recorder panel for punch-in or loop
recording. Choose 0 to 10 seconds. Shimu shortens the lead-in
if the selection is closer to the start of the project.

```html
<label>Pre-roll (seconds)
  <input type="number" data-preroll min="0" max="10" step="0.1" value="0.2">
</label>
```

For a selection from frame 96,000 to 144,000, a 0.2-second pre-roll
requests audio from frame 86,400. Include `start` and `end` in the
player URL as 48 kHz frame numbers. Shimu moves only `start` earlier
and keeps the revision, cue levels and mute mask. Serve a same-origin
WAV with `Content-Length` and allow `connect-src 'self'`.

Shimu schedules the lead-in and the selection on the input clock.
Only the selection repeats. At 44.1 kHz this example plays 8,820
lead-in frames once, then 44,100 frames per pass. The full WAV keeps
the lead-in. Use `data-punch-trim` to find the first selected input
frame and `data-punch-at` to place it at frame 96,000 in the project.

### Record several passes

Add a loop button to the same panel. Its start and end must match the
selection loaded in `#player`. The recorder fetches one WAV from the same
origin, so allow `connect-src 'self'` and return the file with a
`Content-Length` header. The progress output is optional.

```html
<label>Passes <input type="number" data-loop-passes min="2" max="8" value="3"></label>
<button type="button" data-loop-record data-punch-start="96000" data-punch-end="144000">
  Record loop
</button>
<output data-loop-progress></output>
```

Choose 2 to 8 passes. Shimu decodes the selection once and schedules the
repeats on the capture clock. The player stays paused. Its mute and volume
settings apply to the cue. The same input routes, recording limit and
optional measured delay apply as for a punch-in. The delay shifts the
start of the entire take once.

**Stop** keeps only complete passes for placement. Stopping before the
first pass ends or choosing **Cancel** creates no take. Each recorded
track still has one full WAV, including any lead-in or unfinished tail.
Read `data-loop-count` for the number of complete passes. In loop mode
`data-punch-frames` is one pass in 48 kHz project frames, and
`data-punch-length` spans all complete passes in input frames.
For zero-based pass `k`, read `data-punch-length / data-loop-count`
frames starting at `data-punch-trim + k × (data-punch-length / data-loop-count)`.
The recorder rounds each pass up to a whole input frame before scheduling
the repeats. The offsets stay aligned at sample rates such as 44.1 kHz.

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

Run these checks from the Shimu repository root using Kuda v0.13.0+:

```sh
# 1. Core framework selftest (routing, SSR, actions, auth, chunked writer)
kuda check --no-cache main.kd
kuda build --no-cache --target=bin -o dist/selftest main.kd
./dist/selftest

# 2. KDB v1 round-trip test (all opcodes 1..10, revision flag, HashID, truncation, bad magic)
kuda check --no-cache examples/kdb/main.kd
kuda build --no-cache --target=bin -o dist/kdb_test examples/kdb/main.kd
./dist/kdb_test
kuda build --no-cache --target=wasm32 -o dist/kdb.wasm web/kdb/kdb.kd

# 3. 3D instance packing check
kuda run --no-cache examples/instance/main.kd

# 4. TCP / UDP / poll loopback probe
kuda build --no-cache --target=bin -o dist/loopback examples/loopback
./dist/loopback

# 5. Audio readers, writers, level meter and HTTP byte ranges
kuda run --no-cache audio/wav/tests
kuda run --no-cache examples/wav
kuda run --no-cache audio/levels/tests
kuda run --no-cache audio/flac/tests
kuda run --no-cache net/tests/ranges

# 6. Optional DeltaDB + CMS + Traps + OAuth integration check (disposable data dir)
deltadbd --pg 127.0.0.1:15432 --resp 127.0.0.1:16379 --data /tmp/shimu-deltadb &
kuda run --no-cache ./examples/deltadb
```

### Facet demo app

To run the original Facet demo app (`/` static, `/controls` island, `/studio` WebGPU 3D, `/settings` CSRF form) on `http://127.0.0.1:8080/`:

```sh
mkdir -p dist
kuda check --no-cache examples/shimu-app/client.kd
kuda build --target=js --browser-runtime -o dist/boot.js
kuda build --target=js --gpu-runtime -o dist/gpu.js
kuda build --target=wasm32 -o dist/client.wasm examples/shimu-app/client.kd
kuda build --target=bin -o dist/shimu-server cmd/shimu-server
./dist/shimu-server
```

See [compiler gaps](COMPILER_GAPS.md) for current `verify` limits and project-aware CLI notes.
