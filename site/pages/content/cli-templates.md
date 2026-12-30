# Commands and templates

This is the reference for the `shimu` command, its templates and the environment variables of a generated app.

## Create an app

```sh
shimu new nightwatch --template dashboard --name nightwatch
```

| Template | What you get |
| --- | --- |
| `fullstack` | A journal with a JSON API. This is the default. |
| `dashboard` | Nightwatch: file routes, layouts, a signed form, a cache and a chart |
| `game` | Air Mail: a browser game with a tested simulation |
| `slides` | A `deck.md` starter and a Kuda Markup home page |
| `api` | A JSON API without pages |

| Option | What it does |
| --- | --- |
| `--name <name>` | Names the Kuda package. The default is `app`. Use up to 26 letters, digits and `_`, and start with a letter or `_`. |
| `--with-cms` | Adds posts from DeltaDB |
| `--with-3d` | Builds the galaxy scene from Kuda. Only for `fullstack`. |
| `--shimu-path <path>` | The Shimu checkout with the templates. The default is `SHIMU_PATH`, then the current folder. |
| `--replace <path>` | The checkout that the new app builds against. The default is the one above. |

`shimu new` never writes over a file that exists. The names `shimu`, `std`, `x` and `match` are taken.

The new app builds against your checkout: its `kuda.toml` has a `[replace]` entry with the path. Change that entry when you move either folder.

## Work on an app

| Command | What it does |
| --- | --- |
| `shimu doctor` | Checks the compiler, the templates and the types of the server |
| `shimu check` | Turns the pages into Kuda, builds the browser package and checks the types |
| `shimu build [--platform=<os/arch>]` | Writes the server to `bin/app` and the browser package to `public/client.wasm`, or packages a desktop/mobile bundle (`linux/amd64`, `linux/arm64`, `darwin/arm64`, `windows/amd64`, `ios/arm64`) |
| `shimu dev`, `shimu dev --watch`, `shimu dev --studio` | Builds once and starts the app, watches for edits (`--watch`), or launches the 2-way visual studio (`--studio`) |
| `shimu test [--browser]` | Runs native tests in `.`, `server/`, `pages/` and `client/`, or headless Chrome E2E QA with `--browser` |
| `shimu visual --check` | Audits viewport overflow/errors in headless Chrome and writes a PNG screenshot |
| `shimu routes` | Lists the pages, with the size of their HTML and CSS |
| `shimu export` | Writes the static pages and their CSS to `dist/` |
| `shimu export --check` | Fails when a file in `dist/` is missing, changed or left over |
| `shimu ui add <name>` | Copies any of the 76 components (and dependencies) from `shimu.ui.registry` into the app. Browse them at [/ui](/ui). |
| `shimu ui diff <name>` | Compares your copy with the original |
| `shimu slides` | Builds, serves, or exports Markdown++ decks (`std.mdpp` + MathML, SVG charts, 22 directives, 16-tool WebMCP studio) |
| `shimu split <file.kdm> [--out <dir>] [--json]` | Splits a single-file `.kdm` component into 5 tiers (`static_gen.kd`, `server_gen.kd`, `browser/island_gen.kd`, `wasm_gen.kd`, `stage_manifest_gen.kd`, `split_manifest.json`) with SMT-proved capability gates |
| `shimu replay <verify|scrub> <trace.shrp> [--seq N]` | Verifies or scrubs a deterministic SHA-256 chained `SHRP` replay trace |
| `shimu plan --json` | Prints where the project runs each unit and why. Add `--strict` for a stricter audit. |
| `shimu verify --app` | Checks routes, actions, live streams, stages and resource budgets. Use `--facts` for compiler facts or `--emit-protocol` for the protocol report. |
| `shimu bench /healthz 100 4 250` | Starts a local build and measures 100 requests on four workers. See [Tests and CI](/docs/testing-ci). |
| `shimu generate resource Note title:str` | Generates model, view, tool and migration sources. Run in a clean project and review the generated code. |
| `shimu generate migration --check` | Checks migrations and their checksums. |
| `shimu assets build` | Builds [textures, meshes and world assets](/docs/scenes-and-assets). |
| `shimu release` | Writes a build receipt. Use `shimu release --verify <receipt.json>` to compare it with the files on disk. |
| `shimu deploy check` | Builds the app and checks the files for a container |
| `shimu deploy bundle` | Emits hardened `app.service`, `Containerfile` and `manifest.json` into `dist/deploy/` |
| `shimu version`, `shimu help` | Print the version and the options |

`routes`, `export` and `ui` work in an app with file routes, which is what the `dashboard` and `slides` templates provide.

`export` leaves out pages with captures, loaders, fields, fragments or scripts, because those need the server. It does not delete files from an earlier export. `shimu export --check` names them.

The browser package is optional. If `client/main.kd` exists, Shimu compiles the whole `client/` folder. `kuda test client` runs the tests of that folder alone.

## Check a deployment

`shimu deploy check` works on your machine only. It never contacts a cluster. It also follows the imports in your public scripts and reports a file that is missing. Give it limits if you want to keep the page small. The output ends like this:

```text
$ shimu deploy check --max-js-bytes 65536 --max-wasm-bytes 16384
Public assets: 6960 B JS, 1663 B Wasm (uncompressed).
Local build and deployment inputs checked. No cluster changes.
```

Each limit applies to the sum of all files of that type.

## Choose a build mode

These options belong to `shimu build`. Use `shimu help` to see the full list for your checkout.

| Flag | What it does |
| --- | --- |
| `--seal` | Builds a capability-sealed binary whose declared `uses /...` permissions are enforced at compile and cell-run time |
| `--tape` | Records and replays deterministic execution tapes for reproducible debugging and proof verification |
| `--io=uring` | Selects the Linux `io_uring` backend for high-throughput non-blocking server I/O |

Shimu also ships `shimu.web.perf` (wire-byte and `kuda facts --json` budgets), `shimu.web.islandtest` (browserless KDB1 DOM testing), `shimu.web.browsertest` (raw CDP client), and `shimu.web.visual` (PNG visual regression diffs).

## Set the environment

| Variable | Used by | What it does |
| --- | --- | --- |
| `KUDA_BIN` | `shimu` | Path of the Kuda compiler. The default is `kuda` on your `PATH`. |
| `SHIMU_PATH` | `shimu` | Path of the Shimu checkout. The default is the current folder. |
| `SHIMU_ADDR` | apps | Address to listen on. The default is `127.0.0.1:8080`. |
| `PORT` | apps | Port on `127.0.0.1`, when `SHIMU_ADDR` is not set |
| `SHIMU_SECRET` | apps | Key that signs sessions. The app uses the first 32 bytes, and stops if there are fewer. Without a key, sessions end when the app stops. |
| `SHIMU_TOKEN` | apps | Bearer token that writes to the API must send |
| `DELTADB_RESP_ADDR` | apps | Address of DeltaDB for keys: items, notes and visits by scanners |
| `DELTADB_PG_ADDR` | apps with posts | Address of DeltaDB for SQL |
| `DELTADB_PASSWORD` | apps | Password for both addresses |
| `DELTADB_USER`, `DELTADB_DATABASE` | apps with posts | User and database for SQL |

## Use the items API

The journal, dashboard and API templates answer at `/api/v1/items`. It keeps a list of JSON objects of up to 256 bytes in total, in memory or in DeltaDB.

```text
$ curl -d '{"name":"atlas"}' http://127.0.0.1:8080/api/v1/items
[{"name":"atlas"}]
```

Those templates also have `/healthz`, `/readyz` and `/api/v1/status`.
