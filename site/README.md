# Shimu’s website

Build the [Shimu site](https://shimu.m31labs.dev) with native Kuda `v0.21.0` (`std.*` layout). The guides and searchable API use HTML and CSS alone. The homepage starts as a KDM document with vector illustrations. A Kuda browser module adds a KDB signal control and, on WebGPU devices, two interactive Selena scenes.

## Run locally

From the Shimu repository root, use Kuda `v0.21.0` (`std.*`, Kuda Markup, browser modules, Wasm, and WebGPU support). The [CI workflow](../.github/workflows/ci.yml) pins a working revision.

```sh
kuda get --https
cd site
kuda run scripts/deploy.kd -- --build-only
(cd dist && ./shimu-site 127.0.0.1:8080)
```

Open http://127.0.0.1:8080/. The server reads `public/` and `api.catalog` from the working directory. The build copies the browser assets, compiles fresh WebAssembly modules and generates both Selena demos. It embeds the chapters into the server with `@mdpp_file`.

## Find a feature

| Address | What it does | Where to edit it |
| --- | --- | --- |
| `/` | Homepage, signal trace, flight controls and rosette | `pages/views.kdm`, `pages/render.kd` and `browser/orbit.kd` |
| `/docs`, `/docs/<name>` | Chapter navigation and section links | `pages/content/*.md` and `pages/docs.kd` |
| `/docs/api`, `/docs/api/web/auth` | Package list, signatures and source links | `scripts/reference.kd`, `../web/apiref/` and `pages/reference.kd` |
| `/docs/search?q=SetNumber` | Search guides and API symbols | `pages/reference.kd` |
| `/ui` and `/slides` | Theme gallery and deck playground | `pages/ui_gallery.kd` and `pages/slides_playground.kd` |
| `/kdb` | Inspect binary patches | `scene/kdb/` and `browser/inspector.kd` |
| `/kdb/islands` | Two independent counter instances | `pages/views.kdm` and `client/islands.kd` |
| `/scene3d` | Galaxy | `scene/galaxy/` and `public/galaxy-host.js` |
| `/selena.html` | Animated WebGPU rosette | `scene/selena/` and `../scene3d/shaders/sample_*.sel` |
| `/flight.html` | Shimu in flight | `scene/flight/` |

The server also answers `/healthz`, `/readyz`, `/robots.txt` and `/sitemap.xml`.

## Check your changes

From `site/` run the focused Kuda tests. Regenerate the catalog after changing an exported declaration, then restart the server. The generator reads the checked-out sources and compiler documentation output.

```sh
kuda test pages
kuda test server
kuda test scene/flight
kuda test scene/selena
kuda run scripts/reference.kd
```

On `/docs/search?q=SetNumber`, open the island package result and check that the browser jumps to the right symbol. On `/kdb/islands`, increment one counter and confirm the other stays at three. Both instances share a component and each gets its own WebAssembly state.

To rebuild either WebGPU demo alone, choose a fresh output name and use the corresponding generator and build command in `site/`.

```sh
mkdir -p dist
kuda run scene/selena -- dist/selena-assets
kuda build --target=webgpu --assets dist/selena-assets --motion ../scene3d/rosette/motion.kd -o dist/rosette.html ../scene3d/shaders/sample_graph.sel
kuda run scene/flight -- dist/flight-assets
kuda build --target=webgpu --assets dist/flight-assets --motion scene/flight/motion.kd -o dist/flight.html scene/flight/graph.sel
```

Drag to rotate the rosette and scroll to zoom. The [Selena guide](pages/content/selena-graph.md) explains the three GPU passes and how to change one motion parameter.

### Compare the two flight models

![Shimu in the same pose with the star-eyed Cartoon finish on the left and the bristled Studio finish on the right](flight-looks.png)

Choose the expand icon next to **Flight** to inspect the piglet up close. Move the wings or rotate the model. Switch from **Cartoon** to **Studio** to compare the two looks at the same angle. Press Escape to return with the pose and camera intact. The rosette waits while the close-up is open.

In the close-up, drag **Key light** left or right to lower the lamp on that side. Move the pointer over the model to try a different angle. When the pointer leaves, the lamp returns to the slider setting.

Pause in **Studio**, zoom in on the cheek or the folds between feathers, and switch **Bounces** between 0 and 3 to see reflected color. Kuda builds a separate anatomical mesh for Studio with recessed nostrils, swept ears and cloven hooves. The [Selena guide](pages/content/selena-graph.md) explains how the five GPU passes update the light as Shimu moves.

On the homepage, open **Flight** to change Shimu’s finish, move the wings or toggle the halo. Select **Reset** to restore the original camera, lighting and pose. Drag to orbit or focus the canvas and use the arrow keys. Hover over Shimu to move the light. Tap or press **W** to wink. With reduced motion, both scenes start paused and hover lighting stays off. Each scene has its own playback control. If the installed player lacks transparent embedding, Shimu keeps the vector illustration.

On the homepage, select **Mesh**, **Refract** and **Composite** to explore the material. When the embedded Selena player supports material controls, switching views preserves the camera and playback position. In **Refract**, adjust the refractive index from 1.00 to 2.40. For older compilers the site has three standalone scenes. In that case switching loads a fresh frame with a reset camera and the index stays at 1.56. The player pauses offscreen and starts paused when you request reduced motion. Without a WebGPU adapter the illustration stays visible. **Send signal** uses the same WebAssembly packet writer and KDB decoder as the studio. The trace plots the bytes of the latest packet.

## Deploy

Use `--build-only` for local builds. Without that flag or `--dry-run`, `scripts/deploy.kd` also builds and pushes a container image, applies `k8s/`, waits for rollout and checks the live health endpoint. Before applying a new image, update the digest in `k8s/deployment.yaml`.
