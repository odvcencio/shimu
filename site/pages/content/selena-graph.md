# Selena and WebGPU

[Turn the rosette](/selena.html) to see the light travel over eight gold petals. The browser loads a single HTML file. Kuda builds it from a mesh generator, a camera module and a Selena render graph.

## Make the file

From the Shimu checkout, check the graph and inspect the pass order.

```sh
kuda selena --check scene3d/shaders/sample_graph.sel
kuda selena --plan scene3d/shaders/sample_graph.sel
```

Change into `site/` and compile to a fresh output filename.

```sh
cd site
mkdir -p dist
kuda test scene/selena
kuda run scene/selena -- dist/selena-assets
kuda build --target=webgpu --assets dist/selena-assets --motion scene/selena/motion.kd -o dist/rosette.html ../scene3d/shaders/sample_graph.sel
```

Open `dist/rosette.html` in a WebGPU browser. Drag to orbit and scroll to zoom. To serve it from localhost, use the [site build](/docs/testing-ci#build-this-site) and visit `/selena.html`.

## Explore the material

On the [Shimu homepage](/), select a view below the rosette. Drag to rotate or focus the canvas and use the arrow keys. Press Home to reset. With reduced motion enabled, select **Play** to animate.

| View | What to look for |
| --- | --- |
| [Mesh](/selena-mesh.html) | Fine lines show how the petal and its stone are tessellated. |
| [Refract](/selena-refract.html) | Light bends at the stone surface. The shader models absorption and one internal reflection. |
| [Composite](/selena.html) | Gold, a thin film and reflected highlights surround each stone. |

Each view runs all three passes. It changes the material selector at byte 152 of `view.bin`. The next four bytes hold the refractive index. With a player that supports live controls you can change both values in the running graph. Choose **Refract**, move the index slider between 1.00 and 2.40, then select **Composite**. The stone keeps your index and the camera stays in place. Older players load a standalone scene for each selection and use the default index of 1.56.

The browser module in `site/browser/orbit.kd` sends a material mode on channel 0 and the refractive index on channel 1. The Kuda motion module validates those inputs and writes them into the same view as the camera. Its `Animate` function only replaces the first 128 bytes.

To build the refraction view alone, add `refract` after the asset directory when running the generator. Use the same build command with a fresh output file. Replace `refract` with `mesh` for the wire view.

```sh
kuda run scene/selena -- dist/selena-assets refract
kuda build --target=webgpu --assets dist/selena-assets --motion scene/selena/motion.kd -o dist/refract.html ../scene3d/shaders/sample_graph.sel
```

## Follow the buffers

The generator in `site/scene/selena/main.kd` creates one indexed mesh. Each instance reuses the same vertices and indices.

| File | What reads it |
| --- | --- |
| `vertices.bin` and `indices.bin` | The mesh draw in the shade pass |
| `span.bin` | The placement kernel reads two unsigned integers for the draw |
| `view.bin` | The camera and material start with this uniform data |

Open `scene3d/shaders/sample_graph.sel`. The declarations below connect the passes. Dependencies determine which runs first.

```text
pass finish = post sample_resolve(view, selScene: hdr) -> color(swapchain)
pass shade = render sample_pass(view) indirect(poses, draws, 1)
    -> color(hdr), depth(depth) clear(0, 0, 0, 0)
pass arrange = compute sample_pass.place(frame: view, ranges: span,
    instances: poses, args: draws) dispatch(1, 1, 1)
```

1. **Arrange.** One workgroup of eight invocations places eight instances. The kernel also writes the five words needed by an indexed indirect draw.
2. **Shade.** One draw reads the poses and arguments, tests depth and shades into an `rgba16float` texture. This retains bright highlights for the next pass.
3. **Finish.** The resolve shader reads nearby pixels for glow and uses AgX tone mapping for the screen.

## Change one detail

In `site/scene/selena/motion.kd`, find this line inside `Animate`.

```kuda
putFloat(view, 120, 0.09)
```

Try `0.22` instead of `0.09`. Regenerate the assets and compile to a second filename. Each petal now moves farther above and below the ring. Compare the two versions from an oblique angle. The value is `frame.orbit.z`, read by the placement kernel in `sample_pass.sel`.

The orbit starts at byte 112. A 4 by 4 matrix takes 64 bytes and each of the three normal-matrix columns occupies 16 bytes including padding. The motion function updates the existing 176-byte view so the material values survive every frame.

## Pick the right example

Use the [galaxy](/scene3d) to see Kuda calculate star positions in WebAssembly. Use the rosette to see compute generate a draw directly on the GPU. The [3D guide](/docs/scene3d-webgpu) shows how to write one instance by hand.
