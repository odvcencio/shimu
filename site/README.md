# Shimu's website

This folder is the source of [shimu.m31labs.dev](https://shimu.m31labs.dev): a landing page, the chapters of the docs, and two demos.

| Address | What it is | Where to edit it |
| --- | --- | --- |
| `/` | Landing page | `pages/views.kdm`, `pages/render.kd` |
| `/docs`, `/docs/<name>` | Nine chapters | `pages/content/*.md`, with the titles in `pages/docs.kd` |
| `/kdb` | KDB studio | `pages/views.kdm`, `scene/kdb/`, `public/kdb-inspector.js` |
| `/scene3d` | Galaxy | `pages/views.kdm`, `scene/galaxy/`, `public/galaxy-host.js` |

The server also answers `/healthz`, `/readyz`, `/robots.txt` and `/sitemap.xml`. The landing page and the chapters load no script.

## Build and run

Use native Kuda with [package support for Kuda Markup](https://github.com/odvcencio/kuda/pull/398). From `site/`, run

```sh
mkdir -p dist
kuda check pages
kuda build -o dist/shimu-site .
./dist/shimu-site 127.0.0.1:8080
```

Open http://127.0.0.1:8080/. Start the server from `site/` because it reads `public/` from the current folder. The server streams components from `pages/views.kdm` and embeds the nine Markdown chapters at compile time. Rebuild after editing either one.

## Update the demos

Use the native compiler with WebAssembly record methods and `std.math` linking for both demos. Build the package directory so Kuda resolves imports. The tests build fresh modules and run them without a JavaScript host.

`public/` holds copies of two scripts and two compiled modules. Refresh them after a change in `../web/kdb/`, `../web/runtime/engine.js`, `../scene3d/galaxy/` or `scene/`:

```sh
cp ../web/kdb/kdb.js ../web/runtime/engine.js public/
"${KUDA_BIN:-kuda}" build --target=wasm32 scene/kdb public/kdb_demo.wasm
"${KUDA_BIN:-kuda}" build --target=wasm32 scene/galaxy public/galaxy.wasm
node --test scene/wasm.test.mjs
```

## Deploy

`scripts/deploy.kd` lists the steps: build the site, make the container image, push it, apply `k8s/` to the cluster, wait, and fetch `/healthz` from the live site. **The later steps change the live site**, so read the file before you run any of them.

The script does not start from this folder today. It needs the capabilities `/proc:exec` and `/env:ro`, and `kuda.toml` here does not allow them:

```text
KD4202: function main requires /proc:exec, which exceeds kuda.toml [capabilities]
```

`k8s/deployment.yaml` names the image by its digest. Put the digest of a new image there before you apply it, or the cluster keeps the old one.
