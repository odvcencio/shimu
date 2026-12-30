# Project structure

Choose what you want to run first. All five starters use the same `shimu` command. The steps below assume you have [built the CLI](/docs/getting-started) and set `SHIMU_PATH` to your checkout.

## Choose a starter

Run one command in the folder where you keep projects. Each makes a new directory.

| Goal | Command | First file to open |
| --- | --- | --- |
| A site with a form and chart | `shimu new nightwatch --template dashboard` | `app/page.html` |
| A journal with a JSON API | `shimu new journal` | `server/server.kd` |
| Only HTTP endpoints | `shimu new service --template api` | `server/server.kd` |
| A browser game | `shimu new airmail --template game` | `client/route.kd` |
| A slide deck project | `shimu new talk --template slides` | `deck.md` |

Add `--name nightwatch` to give the package a specific name. Without it the package is called `app`. You can move the project later. Update its `[replace]` path in `kuda.toml` if you move the Shimu checkout.

## Follow one request

In Nightwatch, run `shimu routes`. Find `/objects/[slug]`, then open `/objects/orion` with `shimu dev` running.

1. The generated router matches the path to `app/objects/[slug]/page.html`.
2. The neighboring `page.server.kd` reads the captured slug and calls `Data.Load` in `pages/data.kd`. Returning `false` selects the missing-page response.
3. The template inserts the fields of `Data`. The surrounding `app/objects/layout.html` and `app/layout.html` provide the shared navigation and styles.
4. The server streams the result. View the response source in your browser to see which values arrived as HTML.

Try a small edit. In `pages/data.kd` change the hint for Orion. Reload the object page after rebuilding. Then visit `/objects/unknown` to check the missing-page case.

## Know where code runs

Run these commands from your app directory.

```sh
shimu check
shimu plan --json
shimu test
shimu build
```

Read the `path`, `tier` and `reason` fields in the plan together. In the dashboard, `browser/chart.kd` uses the DOM and compiles to a browser module. Code in `client/` compiles to WebAssembly. Your request handler stays on the server.

| Edit | Generated output |
| --- | --- |
| `app/`, `pages/data.kd` | `pages/routes_gen.kd` and styles in `public/_shimu/` |
| `browser/chart.kd` | `public/chart.js` |
| `client/*.kd` | `public/client.wasm` |
| `main.kd` and `server/*.kd` | `bin/app` |

Keep your edits in the first column. Builds can replace files in the second. Serve `public/` alongside the server when you run `bin/app`.

## Rebuild as you work

```sh
PORT=8080 shimu dev --watch
```

Save a change to a template. The watcher starts the new server after a successful build. If the build fails, the previous server stays online while you fix the error. Use `shimu dev` for a direct connection when testing WebSocket upgrades.

Continue with [pages and routing](/docs/routing-ssr), [browser modules](/docs/browser-islands) or the [command reference](/docs/cli-templates).
