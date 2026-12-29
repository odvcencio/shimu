# CLI and templates

The `shimu` CLI (`cmd/shimu`) checks your toolchain and generates Kuda projects from your Shimu checkout. Use native Kuda 0.18 for projects with a browser client.

## Subcommands

```sh
shimu version
shimu doctor
shimu help
shimu new <dir> [--template api|fullstack|dashboard|game] [--name <pkg>] [--shimu-path <path>] [--replace <path>] [--with-cms] [--with-3d]
```

| Flag | Default | Description |
| --- | --- | --- |
| `--template` | `fullstack` | Journal (`fullstack`), JSON service (`api`), Nightwatch (`dashboard`) or Air Mail (`game`) |
| `--name` | `app` | Valid Kuda package name (max 26 chars; cannot be `shimu`, `std`, `x`, or `match`) |
| `--shimu-path` | `$SHIMU_PATH` | Checkout path for templates and manifest dependency |
| `--replace` | Template checkout | Override the Shimu dependency path in the generated manifest |
| `--with-cms` | `false` | Wires DeltaDB PGWire posts via `shimu.web.cms` |
| `--with-3d` | `false` | Builds optional WebGPU galaxy page (`fullstack` only) |

## In an application

| Command | Behavior |
| --- | --- |
| `shimu check` | Generate file routes, build the browser package if present and type-check the server. |
| `shimu test` | Run those checks and native tests in the project root and the `server`, `pages` and `client` packages that exist. |
| `shimu build` | Build the native server at `bin/app` and the optional browser package. |
| `shimu dev` | Build once and serve the project. The default address is `127.0.0.1:8080`. |
| `shimu routes` | List file routes, rendering modes and sizes. |
| `shimu export` | Write static pages and their stylesheets to `dist/`. |
| `shimu ui add notice` | Copy a fragment into the project. Use `shimu ui diff notice` to compare your changes. |
| `shimu deploy check` | Build the application and verify local deployment inputs. |

A file named `client/main.kd` opts into browser builds. Shimu compiles the whole `client/` package into `public/client.wasm`, so you can use imports and split the code across files. Run `kuda test client` to test just that package.

## Environment variables

| Variable | Used by | Purpose |
| --- | --- | --- |
| `KUDA_BIN` | `shimu doctor` and application builds | Explicit path to the `kuda` compiler binary |
| `SHIMU_PATH` | `shimu doctor`, `shimu new` | Path to the Shimu checkout (templates), read via `os.env("SHIMU_PATH") ?? ""` |
| `SHIMU_TOKEN` | generated apps | Optional bearer token guarding `POST /api/v1/items` |
| `DELTADB_RESP_ADDR` | `deltadb`, `traps` | RESP listener `host:port` (counters and KV) |
| `DELTADB_PG_ADDR` | `deltadb`, `cms` | PGWire listener `host:port` (SQL posts) |
| `DELTADB_USER` | `deltadb`, `cms` | Optional PGWire username |
| `DELTADB_DATABASE` | `deltadb`, `cms` | Optional PGWire database name |
| `DELTADB_PASSWORD` | `deltadb`, `cms`, `traps` | Optional shared password (trusted network only) |

## Template behavior

All four templates serve `GET /api/v1/items` and accept JSON objects at `POST /api/v1/items`. Without `DELTADB_RESP_ADDR`, the single-writer example stores up to 256 bytes of JSON in memory. `shimu new` refuses to overwrite an existing manifest or template file.
