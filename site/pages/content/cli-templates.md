# CLI and templates

The `shimu` CLI (`cmd/shimu`) checks your toolchain and generates zero-dependency Kuda projects from embedded templates.

## Subcommands

```sh
shimu version
shimu doctor
shimu help
shimu new <dir> [--template api|fullstack] [--name <pkg>] [--shimu-path <path>] [--with-cms] [--with-3d]
```

| Flag | Default | Description |
| --- | --- | --- |
| `--template` | `fullstack` | `fullstack` SSR app or minimal JSON `api` |
| `--name` | `app` | Valid Kuda package name (max 26 chars; cannot be `shimu`, `std`, `x`, or `match`) |
| `--shimu-path` | `$SHIMU_PATH` | Checkout path for templates and manifest dependency |
| `--with-cms` | `false` | Wires DeltaDB PGWire posts via `shimu.web.cms` |
| `--with-3d` | `false` | Builds optional WebGPU galaxy page (`fullstack` only) |

## Environment variables

| Variable | Used by | Purpose |
| --- | --- | --- |
| `KUDA_BIN` | `shimu doctor`, `--with-3d` | Explicit path to the `kuda` compiler binary |
| `SHIMU_PATH` | `shimu doctor`, `shimu new` | Path to the Shimu checkout (templates), read via `os.env("SHIMU_PATH") ?? ""` |
| `SHIMU_TOKEN` | generated apps | Optional bearer token guarding `POST /api/v1/items` |
| `DELTADB_RESP_ADDR` | `deltadb`, `traps` | RESP listener `host:port` (counters and KV) |
| `DELTADB_PG_ADDR` | `deltadb`, `cms` | PGWire listener `host:port` (SQL posts) |
| `DELTADB_USER` | `deltadb`, `cms` | Optional PGWire username |
| `DELTADB_DATABASE` | `deltadb`, `cms` | Optional PGWire database name |
| `DELTADB_PASSWORD` | `deltadb`, `cms`, `traps` | Optional shared password (trusted network only) |

## Template behavior

Both templates serve `GET /api/v1/items` and accept JSON objects at `POST /api/v1/items`. Without `DELTADB_RESP_ADDR`, the single-writer example stores up to 256 bytes of JSON in memory. `shimu new` refuses to overwrite an existing project directory or file (exit error `17`).
