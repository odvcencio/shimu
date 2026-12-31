# Getting started

Build Nightwatch, a small observing log. You’ll save a sighting, add an HTML page and load data from a Kuda function. If you already have a project, jump to [the API reference](/docs/api) or [find a guide](/docs/search).

You need Linux on x86-64, [Kuda](https://github.com/odvcencio/kuda) (`v0.23.0`, zero legacy compiler gaps) on your path and a checkout of [Shimu](https://github.com/odvcencio/shimu). Use the compiler revision pinned in [Shimu’s CI workflow](https://github.com/odvcencio/shimu/blob/main/.github/workflows/ci.yml) to reproduce its build.

Shimu enforces a strict **3-layer boundary** in CI: Layer 1 (`web/`, `net/`, `ui/`, `slides/`, `desktop/`, `bytes/`) may import Layer 2 (`scene3d/`, `assetpipe/`, `det/`, `field/`, `bytes/imgdiff/`) but never Layer 3 (`game/`, `sim/`, `physics/`, `netplay/`, `animation/`, `audio/`). Privileged capabilities stay isolated in dedicated leaf packages (`input/sender` for `/window:rw`, `web/cgi/gpuworker` for `/gpu:rw`).

## Start the app

Run this in the Shimu checkout. It fetches the one dependency, builds the `shimu` command and puts it on your path.

```sh
kuda get
mkdir -p dist
kuda build -o dist/shimu cmd/shimu
export SHIMU_PATH="$PWD"
export PATH="$SHIMU_PATH/dist:$PATH"
shimu doctor
```

`shimu doctor` reports `Missing deltadbd` when you have no database server. That is fine, because the app keeps its data in memory until you set one up.

Now go to the folder where you keep projects and create Nightwatch, a log for people who look at stars.

```sh
shimu new nightwatch --template dashboard --name nightwatch
cd nightwatch
shimu test
shimu dev
```

Open http://127.0.0.1:8080/, choose a target and save an observation. The guide and the forms work without scripting. Only the chart loads a script, for the buttons that hide its layers.

## Know the folders

| Folder | What is in it |
| --- | --- |
| `app/` | The pages. Each folder with a `page.html` is a URL. |
| `pages/data.kd` | `Data`, the record that pages read their values from |
| `server/` | The request handler, the form action and the JSON API, with a test |
| `client/` | Kuda that runs in the browser. It becomes `public/client.wasm`. |
| `browser/` | Source for the chart controls. Kuda builds `browser/chart.kd` into `public/chart.js`. |
| `public/` | Scripts and other files for the browser. `server/dashboard.kd` names each one that it serves. |
| `main.kd` | Reads the environment and starts the server |

Edit all of these freely. Keep your changes out of `pages/routes_gen.kd`, `public/_shimu/` and the browser build outputs. [Project structure](/docs/projects) maps each source to its output.

## Add a page

Stop the server with Ctrl+C and make a folder with one HTML file.

```sh
mkdir app/about
echo '<h1>About this observatory</h1>' > app/about/page.html
shimu dev
```

http://127.0.0.1:8080/about now shows your heading inside the layout of the app. The next chapters explain the parts: [pages and routing](/docs/routing-ssr) covers URLs, and [templates](/docs/kdm-components) covers layouts and styles.

## Load data into a page

A folder in square brackets matches any one segment, so this page answers `/planets/jupiter` and `/planets/pluto`. Create `app/planets/[slug]/page.html`. The names in braces are fields of `Data`.

```html
<h1>{{name}}</h1>
<p>{{hint}}</p>
```

Next to it, `page.server.kd` fills those fields. Return `false` to answer with the 404 page.

```kuda
pkg pages

func LoadPlanet(data: &mut Data, pattern: []u8, path: []u8) -> bool {
    guard text.Equal(router.Param(pattern, path, b"slug"), b"jupiter") else {
        return false
    }
    data.name = b"Jupiter"
    data.hint = b"Look for up to four moons in a line."
    return true
}
```

Run `shimu routes`. The list now has these two entries. Then start the app again: Jupiter has a page, and Pluto gets a 404.

```text
/about static (1049 B markup, 3427 B CSS)
/planets/[slug] server (1051 B markup, 3427 B CSS)
```

If you misspell a field, the build stops and names the line in the HTML file:

```text
app/planets/[slug]/page.html:1 {{nmae}}: KD2030 at byte 27808: struct has no field with this name
```

## Make a game

The game template is a one-button flight. Hold Space or press the sky to climb, and collect 18 letters in 30 seconds.

```sh
shimu new airmail --template game --name airmail
cd airmail
shimu test
shimu dev
```

Change the route in `client/route.kd` and the drawing in `browser/flight.kd`. The simulation runs 60 steps per second, and the tests fly the whole route with the same Kuda code that the browser loads.

## Build something to ship

- `shimu build` writes the server to `bin/app`. Run it from the project folder, because it serves `public/`.
- `shimu export` writes the pages that need no server to `dist/`.
- `shimu deploy check` builds the app and checks the files that a container needs.
- Try a [typed component](/docs/kdm-components), open the [UI gallery](/ui) or make a [slide deck](/docs/slides-framework).

[Commands and templates](/docs/cli-templates) lists every option.
