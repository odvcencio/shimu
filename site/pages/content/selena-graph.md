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
kuda build --target=webgpu --assets dist/selena-assets --motion ../scene3d/rosette/motion.kd -o dist/rosette.html ../scene3d/shaders/sample_graph.sel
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
kuda build --target=webgpu --assets dist/selena-assets --motion ../scene3d/rosette/motion.kd -o dist/refract.html ../scene3d/shaders/sample_graph.sel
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

In `scene3d/rosette/motion.kd`, find this line inside `Animate`.

```kuda
putFloat(view, 120, 0.09)
```

Try `0.22` instead of `0.09`. Regenerate the assets and compile to a second filename. Each petal now moves farther above and below the ring. Compare the two versions from an oblique angle. The value is `frame.orbit.z`, read by the placement kernel in `sample_pass.sel`.

The orbit starts at byte 112. A 4 by 4 matrix takes 64 bytes and each of the three normal-matrix columns occupies 16 bytes including padding. The motion function updates the existing 176-byte view so the material values survive every frame.

## Pose a wing in a transparent scene

On the [homepage](/), pause the flying pig and select **Flight**. Drag the **Wing lift** slider. Each feather moves with its quill while the camera stays put. Try **Aurora** or **Rose** and drag Shimu to see the colors change with the light. Select **Reset** to return to the natural finish. You can also [open the player by itself](/flight.html) to orbit and zoom.

In `site/scene/flight/feathers.kd`, Kuda shapes ten long flight feathers and four overlapping rows of shorter feathers on each wing. Each feather is a series of elliptical sections swept along a curved shaft. The vertex shader turns the wing about the shoulder. Each vertex carries two UV coordinates. Their whole parts identify the material and the joint. The fractional parts describe where the vertex sits across the vane and along the shaft. The fragment shader uses these coordinates to place fine barbs on both sides of the feather.

Tap the pig or focus its canvas and press **W** to wink. The wink runs independently of the eight-second flight loop, so you can try it while paused. The motion module shares a 176-byte view with the GPU. `Animate` fills the first 128 bytes with the camera matrices, wing beat, feather lag, vertical motion and blink. It also writes the focal length at byte 140. `Control` writes the following settings on demand.

| Channel | Value | Byte offset |
| --- | --- | --- |
| 0 | Halo off or on, 0 or 1 | 128 |
| 1 | Wing lift from 0 to 1 | 132 |
| 2 | Natural, Aurora or Rose, numbered 0 to 2 | 136 |
| 3 | Light position, x and y from −1 to 1 | 144 and 148 |
| 4 | Eyelid closure from 0 to 1 | 152 |
| 5 | Cartoon or Studio, 0 or 1 | 156 |
| 6 | Studio light bounces, 0 to 3 in whole steps | 160 |

To change the cadence, open `site/scene/flight/motion.kd` and replace `let beat = phase * 8.0` with `let beat = phase * 12.0`. The loop lasts eight seconds, so twelve beats produce 1.5 beats per second. Build from `site/` with a fresh output name.

```sh
kuda run scene/flight -- dist/flight-assets
kuda build --target=webgpu --assets dist/flight-assets --motion scene/flight/motion.kd -o dist/flight.html scene/flight/graph.sel
```

The homepage requests `/flight.html?paused&embed&transparent&size=768&v=3` on narrow screens. At 821 CSS pixels and wider it starts with a 1280-pixel render target to resolve individual strands in close-up. The graph clears the background to transparent black. The browser composites the pig over the orbit ribbon. Shimu waits for a completed frame and the player's transparency flag before hiding the illustration.

## See light scatter and bounce

Expand the piglet, pause the motion and choose **Studio**. Drag **Key light** to either end to lower the lamp and rake light across the cheek. Compare the glow of the ear with the shadow below the wing. Switch to **Cartoon** for the pearl finish and star eyes. The camera, pose and lighting stay in place.

Kuda measures the depth and curvature of the skin while building the mesh. The Selena material uses curvature to approximate how light spreads through the skin at four distances. It attenuates transmitted light according to how much tissue the light crosses. The groom follows the surface in short arcs. Each strand carries a tangent and a distance along its length for the fiber shader.

In **Studio**, switch **Bounces** from 0 to 3. Watch the underside of the jaw and the folds between the feathers. Zero shows the base material and its contact shadows. One adds the first reflection. Two and three add light that has already reflected from other surfaces. The later steps are subtle because each interaction absorbs some energy.

The five passes in `site/scene/flight/graph.sel` run in the same frame.

1. The mesh pass writes linear light, depth, surface normals and a compact diffuse tint. The tint uses four bits each for red and green and three for blue. These eleven bits fit exactly in the last half-float channel.
2. Three passes reuse `bounce.sel`. Each reads only the previous order of light. Each pixel samples eight directions at three distances, rejects patches that face away and checks whether closer geometry hides the farther samples. The receiver’s diffuse tint colors the result. The three 640 × 640 textures take 9.375 MiB together.
3. The final pass uses depth to keep light from spilling across silhouettes as it enlarges the textures. It adds the selected reflections before tone mapping. Cartoon keeps its original pearl highlights and skips the Studio gathers.

The screen-space calculation follows the current pose and camera. It misses surfaces hidden behind the visible layer or outside the frame. The piglet uses a separate Studio mesh for its eyelids, muzzle, ears and legs. It shares the wings, tail and halo with Cartoon.

## Pick the right example

Use the [galaxy](/scene3d) to see Kuda calculate star positions in WebAssembly. Use the rosette to see compute generate a draw directly on the GPU. The [3D guide](/docs/scene3d-webgpu) shows how to write one instance by hand.
