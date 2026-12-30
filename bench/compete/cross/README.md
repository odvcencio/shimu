# Cross-Framework HTTP/1.1 Loopback Benchmark

Apples-to-apples, same-host loopback HTTP/1.1 benchmark comparing native Shimu (`shimu.net.server` + `std.http`), Rust Axum (`axum 0.8` + `tokio`), Go `net/http`, and Node v26 `node:http` serving identical byte-for-byte payloads using a single compiled Go load driver (`cmd/main.go`).

## Reproduce

```bash
export KUDA_BIN=/home/draco/work/kuda-vnext/dist/kuda

# Build all compiled servers and the Go load driver into bin/
./bench/compete/cross/build.sh

# Full benchmark (Markdown scoreboard)
./bench/compete/cross/bin/crossbench --root ./bench/compete/cross

# Quick smoke check
./bench/compete/cross/bin/crossbench --root ./bench/compete/cross --quick

# Machine-readable JSON output
./bench/compete/cross/bin/crossbench --root ./bench/compete/cross --json
```

All servers accept `--port <p>`, a positional `<p>`, or `PORT=<p>` and bind strictly to `127.0.0.1:<port>`.

## Host Specifications

- **OS / Kernel**: `Linux 6.18.58.1-microsoft-standard-WSL2 x86_64 GNU/Linux`
- **CPU**: `Intel(R) Core(TM) Ultra 9 285` (20 CPUs, `x86_64`)
- **Memory**: `13 GiB` RAM (`2.8 GiB` available during run) / `24 GiB` swap
- **Toolchains**:
  - `kuda 0.22.0 (pure-Kuda native compiler, linux/amd64)` (`-O2`)
  - `cargo 1.90.0 (840b83a10 2025-07-30)` / `rustc 1.90.0 (1159e78c4 2025-09-14)` (`--release`, thin LTO, `axum 0.8.9`, `tokio 1.55.1`, `hyper 1.13.1`)
  - `go version go1.25.1 linux/amd64`
  - `node v26.12.1` / `npm 11.20.0`
  - Phoenix LiveView / Elixir: not installed on host (unmeasured)

## Canonical Payloads

Stored in [`payloads/`](./payloads/) and embedded identically in each server. The load driver loads `payloads/*` at startup and asserts status `200`, matching `Content-Type`, exact `Content-Length`, and byte-for-byte body equality on every single request.

| Endpoint | Content-Type | Size |
| --- | --- | ---: |
| `GET /` | `text/html; charset=utf-8` | `512 B` |
| `GET /api/json` | `application/json` | `185 B` |
| `GET /health` | `text/plain; charset=utf-8` | `3 B` |

## Workload

Run sequentially per server on a freshly picked ephemeral loopback port:

1. **Disk Footprint**: `stat` size of each compiled ELF binary (or `server.mjs` script + `node` binary reported separately).
2. **Cold Start**: Spawn server, poll `GET /health` until first byte-exact `200 ok\n`, kill process. Median of 5 starts (2 in `--quick`).
3. **Warmup**: 200 sequential keep-alive round-trips to both `/` and `/api/json` (32 in `--quick`).
4. **Keep-Alive Throughput & Tail Latency**: 8 concurrent workers × 2,000 sequential HTTP/1.1 keep-alive requests = 16,000 requests per endpoint (`/` and `/api/json`); 4w × 100 in `--quick`. Raw TCP with `TCP_NODELAY`.
5. **Cold-Connection Burst**: 128 simultaneous goroutines opening fresh TCP connections (`Connection: close`) to `GET /health` at a synchronized barrier (32 in `--quick`).

## Live Measured Results

```text
Host: linux/amd64, 20 CPUs (Intel(R) Core(TM) Ultra 9 285)
Toolchains: go1.25.1 | kuda 0.22.0 | rustc 1.90.0 | Node v26.12.1
Workload: 5 cold starts (median) | keep-alive 8w x 2000 reqs (16000 total/endpoint) | cold burst 128 conns
```

| Framework | Disk Size | Cold Start (p50) | `/` req/s (p50 / p95 / p99 µs) | `/api/json` req/s (p50 / p95 / p99 µs) | Cold 128 req/s (p99 µs) | Errors | Exact |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Shimu (`shimu.net.server` + `std.http`) | 49.1 KiB | 1753 µs | 85130 (84 / 159 / 310) | 78793 (91 / 179 / 283) | 4802 (25196) | 0 | yes |
| Rust Axum (`axum 0.8` + `tokio`) | 1.36 MiB | 3362 µs | 75087 (91 / 196 / 513) | 74027 (102 / 176 / 282) | 50281 (1444) | 0 | yes |
| Go `net/http` | 7.74 MiB | 5572 µs | 65757 (106 / 219 / 412) | 57273 (105 / 296 / 747) | 24878 (3649) | 0 | yes |
| Node v26 `node:http` | 2.5 KiB (+143.36 MiB runtime) | 63234 µs | 38915 (135 / 476 / 1236) | 41542 (144 / 456 / 820) | 6652 (10253) | 0 | yes |
| Phoenix LiveView | — | — | not installed on host (unmeasured) | — | — | — | — |

Exact artifact byte counts on this run:

- `bin/shimu_srv`: `50,274 B` (`49.1 KiB`)
- `bin/rust_axum`: `1,422,504 B` (`1.36 MiB`)
- `bin/go_http`: `8,116,885 B` (`7.74 MiB`)
- `servers/node_ssr/server.mjs`: `2,544 B` (`2.5 KiB`) + `node` runtime `150,319,168 B` (`143.36 MiB`)

## Notes & Caveats

- **Node label**: `servers/node_ssr/server.mjs` uses raw `node:http` (not Astro or SvelteKit) and is labeled accurately as `Node v26 node:http`.
- **Phoenix LiveView**: Elixir/Mix are not installed on this host, so it is explicitly recorded as `not installed on host (unmeasured)`.
- **Shimu cold-burst tail**: Shimu leads on binary size (`49.1 KiB`), cold start (`1.75 ms` p50), and keep-alive throughput (`85k` / `79k` req/s), while Rust Axum leads the 128-connection simultaneous cold-burst (`50.3k` req/s, `1.44 ms` p99). `shimu_srv` uses a fixed 8-worker pool with a single `server.Accept` loop and a 128-slot bounded channel, which increases queueing latency under a sudden 128-conn accept burst.
- **No static artifacts committed**: `.gitignore` excludes `bin/`, `target/`, `node_modules/`, and `servers/rust_axum/Cargo.lock`.
