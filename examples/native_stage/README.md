# Shimu Rosette on desktop

Run from the Shimu repository root. The portable graph checker reads the Selena sources without access to a GPU or a display. The software preview requires only stdout and stderr.

```sh
kuda run examples/native_stage/software -- 0 > rosette.png
kuda run examples/native_stage -- --check
```

The first command writes a 640 × 640 PNG. The optional first frame (0 through 1151) and frame count (1 through 1152) select a section of the 48-second loop at 24 frames per second. For a local animation with FFplay installed, pipe the PNG stream into the player.

```sh
kuda run examples/native_stage/software -- 0 240 | ffplay -framerate 24 -f image2pipe -
```

The software preview uses Shimu’s `softview` triangle rasterizer with per-vertex lighting. It reads the same mesh, index range and camera as the GPU graph. Its shading approximates the metal and stone. Refraction, bloom and display mapping run in the GPU shaders.

## Native Selena window

The live host needs a Kuda compiler that recognizes both `/window:rw` and `/gpu:rw` package grants. The released 0.24.2 compiler rejects the window grant. Build with a compiler that includes the grant fix. Embedding all four shaders makes the executable independent of the checkout and avoids granting filesystem access.

```sh
kuda build --embed graph=scene3d/shaders/rosette_graph.sel \
  --embed pass=scene3d/shaders/sample_pass.sel \
  --embed post=scene3d/shaders/sample_resolve.sel \
  --embed title=scene3d/shaders/rosette_title.sel \
  -o rosette examples/native_stage/window
./rosette --check
./rosette --live composite
```

`--check` compiles the graph and validates the mesh, bindings, HDR target and display target without opening a window. Both `--check` and `--live` accept `composite`, `mesh` or `refract`. The live window requires a Kuda runtime with Metal graph presentation on macOS. Use `--frames 120` for a bounded run without requesting focus.

Drag or press the arrow keys to orbit. Scroll or use + and − to zoom. Press Space to pause. Press Home, R or double-click to restore the starting view. The host keeps three frame slots, updates a 176-byte view block per submission and drains outstanding frames before resizing or closing.

## Linux Vulkan preview

Use the same three Selena materials as the desktop graph. Generate the Vulkan compute kernels with Kuda, then compile and validate them with the Naga CLI and SPIRV-Tools. Rebuild both kernels whenever you change the shaders or the preview host. Only run a trusted pair built from this checkout.

```sh
kuda run examples/native_stage -- --wgsl shade > shade.wgsl
kuda run examples/native_stage -- --wgsl resolve > resolve.wgsl
naga shade.wgsl shade.spv
naga resolve.wgsl resolve.spv
spirv-val --target-env vulkan1.3 shade.spv
spirv-val --target-env vulkan1.3 resolve.spv
kuda build -o rosette-vulkan examples/native_stage/vulkan
./rosette-vulkan shade.spv resolve.spv --check
```

Capture a still, inspect the transmitted light or export the original scene-linear light and coverage for compositing.

```sh
./rosette-vulkan shade.spv resolve.spv composite 0 --aa > rosette.png
./rosette-vulkan shade.spv resolve.spv refract 84 > glass.png
./rosette-vulkan shade.spv resolve.spv composite 0 --exr --aa > rosette.exr
./rosette-vulkan shade.spv resolve.spv mesh 0 240 | ffplay -framerate 24 -f image2pipe -
```

The optional `--aa` selects a four-sample rotated grid. It averages color and coverage in linear light before bloom, AgX display mapping and text. The default uses one sample per pixel. The OpenEXR contains premultiplied FLOAT RGBA channels from the RGBA16F target before display mapping, backdrop and title. The PNG includes those effects.

Shimu’s `softview` rasterizer supplies the nearest triangle and instance at each sample. The first Vulkan dispatch evaluates the generated vertex and material functions with perspective-correct interpolation. It uses analytical UV gradients for wire widths. The second dispatch applies the original resolve and title functions with linear, clamp-to-edge sampling. PNG sequences share one shading and one resolve dispatch across up to four frames. The host reads back the HDR buffer between passes. This 640 × 640 offscreen path has no Linux window or swapchain. Coverage and derivative rules can differ from graphics hardware.

The adapter in [lowering.kd](lowering.kd) expects the Rosette shader layout and Kuda’s emitted WGSL signatures. If the interface changes, check the generated WGSL and update the adapter. The `--check` command verifies coverage, finite HDR values, both materials, the title, camera motion, loop, four-sample edge coverage, matching single and batched frames, wireframe and index of refraction. It returns an error if no Vulkan device is available. Mesa’s lavapipe driver can run the checks on the CPU.

## Browser build

The site exporter in `site/scene/selena` and the window share `scene3d/rosette`, including the camera and material control functions. Build the titled WebGPU page with the same four-pass graph as the native window.

```sh
kuda run site/scene/selena -- rosette-assets composite --title
kuda build --target=webgpu --assets rosette-assets --motion scene3d/rosette/motion.kd -o rosette.html scene3d/shaders/rosette_graph.sel
```

The title comes from [a .kdm component](../../scene3d/rosette/caption/title.kdm). Shimu parses the rendered heading and edition into a UI tree. Kuda generates a font with `std.textlayout` and rasterizes the glyph outlines once. The shader reads a signed distance field from the resulting texture. This example supports the static ASCII title. The [site build](../../site/README.md) keeps its original three-pass graph without a title.

```sh
kuda test scene3d/rosette
kuda test scene3d/rosette/caption
kuda test site/scene/selena
kuda test desktop/presenter
kuda test examples/native_stage
kuda test examples/native_stage/software
kuda test examples/native_stage/vulkan
```
