<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/shimu-mark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="assets/shimu-mark-light.svg" />
    <img src="assets/shimu-mark.svg" alt="Shimu mark" width="84" height="84" />
  </picture>
</p>

<h1 align="center">Shimu · ζ Andromedae (<em>Tiānshǐmù</em> 天豕目)</h1>

<p align="center">
  Pure-Kuda web framework named after <strong>ζ Andromedae</strong> — <em>"eye of the heavenly pig"</em>.<br />
  Zero-alloc routing, chunked SSR, CSRF actions, freestanding WebAssembly islands, and WebGPU Scene3D.
</p>

<p align="center">
  <img src="assets/shimu-emblem.jpg" alt="Shimu geometric star-eye emblem" width="240" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="assets/shimu-mascot.jpg" alt="Shimu cosmic flying piggy mascot" width="240" />
</p>

Open [Facet](http://127.0.0.1:8080/) in two tabs after starting the example below.
Enter **Studio** in both tabs. Use **+** in one tab and watch the level, size and
crystal change in the other. Save a new level under **Settings** to return to
the studio with a confirmation. With JavaScript disabled, the same pages,
form submission, field errors and redirect work through ordinary HTTP.

## Build and run

Use Kuda v0.12.0+.
Run from the project root so the server can read both files in `dist/`.
Kuda emits the browser module directly. The app needs no Node, npm or Go
runtime. Use the exact loopback origin above for the demo's origin check.

```sh
K=kuda
mkdir -p dist
"$K" check --no-cache examples/shimu-app/client.kd
"$K" run --no-cache examples/shimu-app/client.kd
"$K" build --target=bin -o dist/selftest main.kd
./dist/selftest
"$K" build --target=js --browser-runtime -o dist/boot.js
"$K" build --target=js --gpu-runtime -o dist/gpu.js
"$K" build --target=wasm32 -o dist/client.wasm examples/shimu-app/client.kd
"$K" build --target=bin -o dist/shimu-server cmd/shimu-server
./dist/shimu-server
```

The settings form lives in `web/html/settings.kdm`. Regenerate its checked-in
Kuda source after editing the component, then rebuild the server.

```sh
"$K" build --emit-kd -o web/html/settings.kd web/html/settings.kdm
```

## 3-tier pay-for-what-you-use JS budget

`Layout` emits `<script type='module' data-shimu-boot data-shimu-gpu='/gpu.js' src='/boot.js'></script>` only when `<main>` contains `data-shimu-island` or `data-shimu-scene`.

| Tier | Routes | JS shipped |
| --- | --- | --- |
| Static HTML | `/`, `/settings` | `0 B` (zero `<script>` tag; native links & form submit work without JS) |
| Island-only | `/controls` | `dist/boot.js` only (`data-shimu-island`, `$level`; `dist/gpu.js` is never fetched) |
| 3D Studio | `/studio` | `dist/boot.js`, which lazy-imports `dist/gpu.js` when `<canvas data-shimu-scene>` is present |

## How the five primitives fit together

| Primitive | Where to start | What Facet does |
| --- | --- | --- |
| Server | `web/html`, `web/style`, `net/http` | Renders `/`, `/controls`, `/studio` and `/settings` with a shared typed layout, escaped HTML/SVG and scoped CSS. Public pages and CSS support weak ETags and 304. Personal responses use `private, no-store`. |
| Action | `web/action`, `web/auth` | Validates the settings mutation, signs sessions and flash cookies with HMAC-SHA256, checks CSRF and limits redirects to root-relative paths. |
| Island | `web/dom`, `examples/shimu-app/client.kd` | Updates the level and percentage islands through `$level`. A dirty mask batches just the changed fields, including presence, into one GSXM message with a 24-byte header. |
| Engine | `scene3d/{math,scene,sync,kgpu}` | Sends a server-authored `@wire` KSCN snapshot to `scene_frame`. The same zero-import WASM module handles events and encodes KGPU v2 frames for WebGPU. SVG stays visible until the first successful replay. |
| Hub and navigation | `net/server`, `net/ws`, `net/sse`, `web/nav` | Shares one room across connections, streams snapshots and swaps page metadata and the main region. Keyed elements preserve focus and input state across matching pages. |

Links marked `data-shimu-link` request partials with `X-Shimu-Nav: 1`. Add
`data-shimu-prefetch` to allow hover prefetch. Forms marked `data-shimu-action`
submit with a JSON response. Use `data-shimu-native` to opt a link, form or
region out. Back and forward navigation reuses the same page loader.

## Pack a 3D instance

Write a model matrix and a tint into a reusable row of 20 floats.

```kuda
import shimu.scene3d.instance

func Pack(row: []mut f32) -> bool {
    let tint: [4]f64 = [0.25, 0.5, 1.0, 0.75]
    return instance.WriteInstance(row, 2.0, 0.0, 3.0, 1.0, 1.0, 1.0,
                                  0.0, 1.0, 0.0, 1.0, tint)
}
```

All three writers take a destination, XYZ position and XYZ scale. Each
returns `false` without changing a short buffer.

- `WriteTransform` takes sine/cosine pairs for Y, X and Z. It applies roll
  (Z), tilt (X) and turn (Y) and writes `TransformStrideFloats` (16)
  column-major `f32` values.
- `WriteInstance` takes the Y and X pairs and appends RGBA in [0, 1] for
  a total of `InstanceStrideFloats` (20) values.
- `WriteUpright` takes a shared Y-axis basis and opaque RGB in [0, 255].
  For a unit quaternion `(0, qy, 0, qw)`, pass `1 - 2*(qy*qy)`,
  `2*(qw*qy)` and `qy*0` before the three color channels.

Run `kuda run examples/instance/main.kd` to check the [packed rows](examples/instance/main.kd).

## Actions and live data

- `POST /__actions/settings` accepts URL-encoded forms or flat JSON records.
  Send a whole-number `level` from 1 to 10, the session cookie and either
  `_kd_csrf` or `X-CSRF-Token`. The optional `__shimu_return_to` preserves a
  local path, query and fragment. Native success returns 303. With
  `Accept: application/json` success returns `X-Shimu-Redirect` and a JSON
  target. Invalid levels return 422 with a field error.
- `GET /settings` and `GET /session` issue a one-hour signed session.
  `POST /tap` checks the session and CSRF header. A signed flash cookie
  expires in 60 seconds and the next page response clears it.
- `/ws` accepts `up` and `down` in a shared demo room. Each update sends
  `level,online,revision` as text and the KSCN snapshot as binary.
  `/events` carries `presence` and Base64 `scene` events. After
  `Last-Event-ID` the stream resumes numbering with the latest complete
  state. Intermediate changes coalesce. The client ignores stale revisions.

The demo generates a fresh signing key at startup and uses `shimu_session`
over local HTTP. A TLS deployment should set its own origin, supply persistent
32-byte keys to `server.ListenWith` and set `auth.Keys.secure` for Secure
cookies and `__Host-session`. Rotate by moving the old key to `previous` and
signing with `current`. Retire the old key after the overlap period.

The room lives in memory. The example polls up to 16 connections, including
open streams, and limits each slot to 120 read events per minute. It serves
one HTTP request per connection. Requests fit in 4 KiB, decoded chunked
action bodies in 2 KiB and unfragmented WebSocket payloads in 2 KiB.

## Network probe

On a host with IPv4 and IPv6 loopback access, run the TCP, UDP and poll
checks. Both this probe and `selftest` exit 0 on success.

```sh
"$K" build --target=bin -o dist/loopback examples/loopback
./dist/loopback
```

See [compiler gaps](COMPILER_GAPS.md) for the project-aware CLI checks and
the remaining limits of `verify`.
