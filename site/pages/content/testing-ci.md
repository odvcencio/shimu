# Tests and CI

Start with the checks closest to your edit. A generated app and the Shimu repository have separate test commands.

## Check an app

From a [Nightwatch project](/docs/getting-started), run the following.

```sh
shimu check
shimu routes
shimu test
shimu verify --app
```

`check` regenerates the route code and checks the app. `routes` shows which pages require a server. `test` also runs the native tests. `verify --app` reports routes, actions, live streams, stages and budgets, and writes `pages/capacities_gen.kd`.

For a focused iteration, run `kuda test server` after generating routes. To inspect the browser package independently, run `kuda test client` in a project with client tests.

## Measure a local build

```sh
shimu bench /healthz 100 4 250
```

The benchmark builds the project, starts a local server and sends 100 requests with four workers. A failed request or a 95th percentile above 250 ms makes the command fail. Use a read-only path against local data.

Run `shimu deploy check` to verify the local build and public imports. Add `--max-js-bytes` and `--max-wasm-bytes` to set limits across each kind of public asset.

## Build this site

From a Shimu checkout, fetch dependencies once and build the site. The build-only flag stops before any container or cluster operation.

```sh
kuda get --https
cd site
kuda run scripts/deploy.kd -- --build-only
(cd dist && ./shimu-site 127.0.0.1:8080)
```

Open `http://127.0.0.1:8080/healthz` and look for `ok`. Open `/docs`, `/docs/api` and `/kdb/islands`. Check that the counters change independently. On a WebGPU browser, drag the [Selena scene](/selena.html) and compare the [galaxy](/scene3d).

## Check a browser view

Leave the server running. From a second terminal with `shimu` on your path, capture the desktop and mobile layouts. Set `CHROME_PATH` if Shimu cannot locate a Chromium browser.

```sh
shimu visual --check 'http://127.0.0.1:8080/docs/api/web/island#SetNumber' --out desktop.png
shimu visual --check 'http://127.0.0.1:8080/docs/api/web/island#SetNumber' --mobile --out phone.png
```

Look for zero console and page errors. The highlighted `SetNumber` signature should fit the phone screen and sit below the sticky header.

## Reproduce CI

Run these checks from the repository root. The order follows the dependencies in `ci.eus`.

```sh
kuda get --https
kuda run scripts/ci.kd -- --source
kuda run scripts/shaders.kd
kuda run scripts/ci.kd -- --verify
(cd site && kuda run scripts/deploy.kd -- --build-only)
kuda run scripts/ci.kd -- --test
```

| Step | What to check after a failure |
| --- | --- |
| `modules` | Confirm that Kuda can fetch the version pinned in `kuda.toml`. |
| `source` | Inspect formatting, package checks and generated browser assets. |
| `selena` | Check shader diagnostics against `scene3d/shaders/`. |
| `proofs` | Follow the package named in the verification output. |
| `site` | Rebuild from `site/` and check the last named build step. |
| `tests` | Reproduce the failing package with `kuda test <directory>`. |

With Eusocia installed you can run the workflow directly.

```sh
eusocia check ci.eus
eusocia run ci.eus
```

Source and shader checks can run alongside each other after modules resolve. The site build waits for both. The tests wait for proofs. See [the workflow](https://github.com/odvcencio/shimu/blob/main/.github/workflows/ci.yml) for the compiler revision and runner setup.
