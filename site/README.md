# Shimu Documentation & Showcase Site

Pure-Kuda documentation and interactive showcase site for **Shimu** (ζ Andromedae / *Tiānshǐmù* 天豕目).

## Routes

| Route | JS budget | Description |
| --- | --- | --- |
| `/` | `0 B` | Landing page with brand artwork, 3-tier JS budget table, quickstart, and architecture overview |
| `/docs`, `/docs/<slug>` | `0 B` | Nine compile-time `@mdpp_file` documentation chapters |
| `/kdb` | `<4 KiB` JS + `kdb_demo.wasm` | Interactive freestanding WebAssembly KDB v1 binary patch studio and live hex inspector |
| `/scene3d` | `galaxy-host.js` + `engine.js` + `galaxy.wasm` | Procedural Andromeda (M31) spiral galaxy driven by `shimu.scene3d.galaxy` (WebGPU + Canvas2D fallback) |
| `/healthz`, `/readyz` | `0 B` | Health and readiness probes |
| `/sitemap.xml`, `/robots.txt` | `0 B` | Search metadata |

## Build and run

```sh
KUDA="${KUDA_MARKUP_BIN:-kuda-stage0}"
mkdir -p dist
cp ../web/kdb/kdb.js ../web/runtime/engine.js public/
"$KUDA" check --no-cache .
"$KUDA" build --no-cache --target=wasm32 -o public/kdb_demo.wasm scene/kdb/kdb_demo.kd
"$KUDA" build --no-cache --target=wasm32 -o public/galaxy.wasm scene/galaxy/galaxy_client.kd
"$KUDA" build --no-cache --target=bin -o dist/shimu-site .
./dist/shimu-site 127.0.0.1:8080
```

The deployment helper uses the markup-capable compiler. Pass `--dry-run` to preview the container build steps.
