# Getting started

Shimu is a pure-Kuda web, 3D, and data framework named after **zeta Andromedae** (*Tianshimu*, eye of the heavenly pig). It ships zero-alloc HTTP routing, chunked SSR, CSRF actions, freestanding WebAssembly islands, KDB v1 binary DOM patching, DeltaDB storage, and WebGPU Scene3D.

## Start Nightwatch

Use native Kuda 0.18 with a Shimu checkout and the DeltaDB client dependency available. The database server is optional. Build the CLI and scaffold the dashboard.

```sh
export SHIMU_PATH="$PWD"
mkdir -p dist
kuda build -o dist/shimu cmd/shimu
export PATH="$SHIMU_PATH/dist:$PATH"
shimu doctor
shimu new nightwatch --template dashboard
cd nightwatch
shimu routes
shimu test
shimu dev
```

Open http://127.0.0.1:8080/, choose a target and save an observation. The shared log keeps the latest note per target in memory until restart. The chart controls load JavaScript. The guide and forms work without it.

## Add a page

Create `app/about/page.html` and add a heading. A parent `layout.html` wraps the page at `<Slot />`. The root layout’s `<Styles />` loads the combined layout and page CSS. Use `shimu check` to generate and type-check the routes, then restart `shimu dev` to serve your changes.

For a dynamic route, inspect `app/objects/[slug]/page.server.kd`. Its Kuda loader fills a typed record in `pages/data.kd`. The compiler turns `{{name}}` into an escaped field read. Edit `app/ui/observation.html` to change the form or run `shimu ui diff observation` to compare it with the original.

Use `shimu build` for a native binary in `bin/app`. Use `shimu export` for static HTML and CSS, including `/guide`. It skips dynamic and scripted pages. Use `shimu deploy check` to verify local build inputs.

## Fly Air Mail

Stop Nightwatch and start a game from the parent directory.

```sh
shimu new airmail --template game
cd airmail
shimu test
shimu dev
```

Open http://127.0.0.1:8080/ and press Start flight. Hold Space or press the sky to climb. Release to glide. The flight lasts 30 seconds.

Change the flight path in `client/route.kd`. The simulation uses `shimu.game.runtime` to advance 60 ticks per second and preserve taps between ticks. The native tests run the same Kuda code that the browser loads as WebAssembly. Edit `public/flight.js` to change how it draws the flight.

## Other templates

Run `shimu new journal --template fullstack --with-cms --with-3d` for a journal with optional DeltaDB posts and a prebuilt galaxy. Run `shimu new service --template api` for a JSON service. Each generated manifest points to your local checkout. Use `--replace` to select a different dependency path.

## Using Kuda HTTP

Kuda's `"std/http"` owns HTTP/1.1 protocol, `Request`, `Response`, `ChunkWriter`, `Listener`, and `ByteRange`. Shimu layers framework features (static dir serving, auth/CSRF, WebSockets, SSE, KDB, DeltaDB, Scene3D) cleanly on top — **Go : Kuda :: GoSX : Shimu**:

```kuda
import (
    "std/http"
    "std/text"
    "github.com/odvcencio/shimu/net/static"
)

func handle(res: &http.Response, req: &http.Request) uses /net:rw, /fs:ro {
    if req.Is(.Get, b"/healthz") {
        res.OK(b"ok\n")
        return
    }
    if static.Serve(res, req, b"public", b"public, max-age=300", true) {
        return
    }
    res.NotFound(b"Not found\n")
}
```

Use grouped `import (...)` and `const (...)` blocks, `guard ... else { ... }` for preconditions, `??` with `?T` optionals, receiver methods `func (r: &mut ...)`, `for i, b in slice` loops, and Swift-style dedented `"""..."""` multiline strings (converted via `str.as_bytes(...)` when passing byte slices).

## 3-tier JS budget

Every route ships only the client bytes it actually uses:

| Tier | Example routes | Client JS |
| --- | --- | --- |
| Static HTML | `/`, `/docs`, `/docs/<slug>` | `0 B` (zero `<script>` tags) |
| KDB v1 Patch Studio | `/kdb` | `kdb-inspector.js` and `kdb.js` (under 4 KiB combined) + `kdb_demo.wasm` |
| WebGPU Scene3D | `/scene3d` | `galaxy-host.js` and `engine.js` + `galaxy.wasm` |
