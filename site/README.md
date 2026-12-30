# Shimu's website

This folder is the source of [shimu.m31labs.dev](https://shimu.m31labs.dev): a landing page, the chapters of the docs, and two demos.

| Address | What it is | Where to edit it |
| --- | --- | --- |
| `/` | Landing page | `pages/views.kdm`, `pages/render.kd` |
| `/docs`, `/docs/<name>` | Nine chapters | `pages/content/*.md`, with the titles in `pages/docs.kd` |
| `/kdb` | KDB studio | `pages/views.kdm`, `scene/kdb/`, `browser/inspector.kd` |
| `/kdb/islands` | Independent counters | `pages/views.kdm`, `client/islands.kd` |
| `/scene3d` | Galaxy | `pages/views.kdm`, `scene/galaxy/`, `public/galaxy-host.js` |
| `/selena.html` | Animated WebGPU rosette | `scene/selena/` and `../scene3d/shaders/sample_*.sel` |

The server also answers `/healthz`, `/readyz`, `/robots.txt` and `/sitemap.xml`. The landing page and the chapters load no script.

## Build and run

Use native Kuda with [package support for Kuda Markup](https://github.com/odvcencio/kuda/pull/398). From `site/`, run

```sh
kuda run scripts/deploy.kd -- --build-only
(cd dist && ./shimu-site 127.0.0.1:8080)
```

Open http://127.0.0.1:8080/. The script builds the server, embeds all nine Markdown chapters and copies the browser assets into `dist/public/`. It compiles fresh WebAssembly modules for the inspector, the counters and the galaxy. The server reads `public/` from its working directory, so start it inside `dist/`.

Open `/scene3d` and choose **Try Selena in WebGPU**. Drag to rotate the
rosette and scroll to zoom. The build generates one mesh using Shimu's
local primitives. Kuda compiles the camera to WebAssembly and the three
Selena passes into a self-contained `dist/public/selena.html`. To rebuild
just this demo from `site/`, choose a new output filename and run

```sh
kuda test scene/selena
kuda run scene/selena -- dist/selena-assets
kuda build --target=webgpu --assets dist/selena-assets --motion scene/selena/motion.kd -o dist/rosette.html ../scene3d/shaders/sample_graph.sel
```

On `/kdb/islands`, both counters render through the same streamed component in `pages/views.kdm`. Each gets its own title through a slot and a starting number through a typed prop. The browser loads `client.wasm` when a counter comes into view. Each instance keeps its own state in `client/islands.kd`.

Run the local checks from `site/` to rebuild, visit every chapter over loopback and exercise the WebAssembly modules.

```sh
node --test scene/wasm.test.mjs
```

## Deploy

Without `--build-only` or `--dry-run`, `scripts/deploy.kd` also builds and pushes the container image, applies `k8s/` to the cluster, waits for rollout and fetches `/healthz` from the live site. **The later steps change the live site**, so read the file before you run any of them.

The script does not start from this folder today. It needs the capabilities `/proc:exec` and `/env:ro`, and `kuda.toml` here does not allow them:

```text
KD4202: function main requires /proc:exec, which exceeds kuda.toml [capabilities]
```

`k8s/deployment.yaml` names the image by its digest. Put the digest of a new image there before you apply it, or the cluster keeps the old one.
