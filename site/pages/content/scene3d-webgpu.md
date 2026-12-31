# 3D scenes and games

Open [Shimu's Selena demo](/selena.html), [CGI Studio](/cgi), or [HTML-in-3D Playground](/html-in-3d) in a browser with WebGPU. Drag to turn the camera, manipulate the 3D transform gizmo, switch between the Studio and parsed glTF 2.0 PBR scenes, and watch highlights move across the metal as you turn.

## Draw eight instances with Selena

Kuda compiles `scene3d/shaders/sample_graph.sel` into a WebGPU player. Shimu serves the result as one HTML file. The graph connects three passes. [Build this scene](/docs/selena-graph) or check the [mesh API](/docs/api/scene3d/mesh).

1. **Arrange.** A compute shader places eight copies of one mesh around a ring. It writes their positions and the draw arguments into GPU buffers.
2. **Shade.** An indirect draw reads those arguments on the GPU. One draw call shades all eight instances into a floating-point image, preserving bright highlights.
3. **Finish.** A post-processing shader samples neighboring pixels to add a glow around bright edges. AgX tone mapping brings the result into the display range.

The [galaxy](/scene3d) shows a different way to supply instance data. Kuda runs in WebAssembly to calculate 640 star positions. A JavaScript module passes them to WebGPU.

## Move a cube

This package writes one row of an instance buffer: a 4 by 4 matrix and a color, 20 numbers in all.

```kuda
pkg scene

import shimu.scene3d.instance

func Cube(mut row: []mut f32, height: f64) -> bool {
    let orange: [4]f64 = [1.0, 0.5, 0.1, 1.0]
    return instance.WriteInstance(row, 0.0, height, 0.0, 1.0, 1.0, 1.0, 0.0, 1.0, 0.0, 1.0, orange)
}
```

Build the folder for the browser. The result has no imports, so the page does not need to provide any functions.

```sh
kuda build --target=wasm32 scene public/scene.wasm
```

In the page, reserve memory once, let Kuda fill it, and upload it to your vertex buffer.

```js
const { instance } = await WebAssembly.instantiateStreaming(fetch("/scene.wasm"))
const { Cube, memory } = instance.exports
const row = memory.grow(1) * 65536

Cube(row, 20, 1.5)
const numbers = new Float32Array(memory.buffer, row, 20)
```

A slice becomes two arguments: where it starts, in bytes, and how many elements it has.

The arguments of `WriteInstance` after `row` are the position, the size on each axis, the sine and cosine of the turn around the vertical axis, the sine and cosine of the tilt, and the color.

`WriteTransform` writes only the matrix, 16 numbers, and also takes a roll. `WriteUpright` is for many objects that share one turn around the vertical axis, with colors from 0 to 255. All three return `false` and write nothing when the row is too short.

## Refine a fluid or rigid contact step with NeDO

Use `web/scene3d/nedo_fluid.mjs` to move a periodic velocity field and remove divergence. Start with the conventional solver by passing `null` for the model. Pass an Eos NeDO v4 model to try one extra pressure direction after the final iteration.

```js
import { loadNedo } from './nedo.mjs'
import { createFluid, stepFluid } from './nedo_fluid.mjs'

const response = await fetch('/models/eos-nedo-v4-32-q8.mll')
if (!response.ok) throw new Error('Missing NeDO model')
const model = await loadNedo(await response.arrayBuffer())
const fluid = createFluid(model, 16, 16, 16, 4)
const velocity = new Float32Array(16 * 16 * 16 * 3)
velocity[0] = 1
const report = stepFluid(fluid, velocity, 1 / 120, 8)
```

Serve the modules together on localhost or HTTPS. Supply your own `eos-nedo-v4-32-q8.mll` or `eos-nedo-v4-96-q8.mll`. The loader verifies each supported file by SHA-256. Shimu ships no weights and makes no network requests for them. Both widths run on the CPU. More conventional iterations can be faster and more accurate. Measure your workload before enabling inference.

The example uses a 16³ grid. Each cell stores the velocities at its positive X, Y and Z faces in that order, with X varying fastest. Use depth 1 for planar flow. Velocity is in cells per second. A step backtraces the faces, interpolates velocity, and projects it in place. Set the time step to zero to project without advection. The grid supports up to 65,536 cells with periodic boundaries.

The optional fifth argument to `createFluid` is the block width. It must tile the active axes and leave at least two cells in X and Y. A width of 4 here averages the residual onto a 4³ graph for inference. The solver interpolates the prediction back to the original grid and accepts it only when it reduces squared divergence. The default width is 1. The report gives RMS divergence before and after projection and the fraction of remaining squared error removed by the learned direction.

### Resolve off-center contacts

```js
import { createContacts, solveContacts } from './nedo_contacts.mjs'

// Two bodies with unit inverse mass and inverse inertia.
const contacts = createContacts(model, [1, 1, 1, 1], [
  0, 1,  0, 1, 0,  1, 0, 0,  -1, 0, 0
])
const velocities = Float32Array.of(0, 1, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0)
solveContacts(contacts, velocities, 4)
```

Each 11-number contact row holds two body indices, a unit normal from the first to the second, and two XYZ world-space offsets from the centers of mass to the contact. Supply pairs of inverse mass and scalar inverse inertia. Zero fixes that degree of freedom. Provide linear XYZ followed by angular XYZ per body. The solver applies impulses in place and reports the projected impulse residual before and after refinement.

Supply 1–512 contacts from your collision detector. Rebuild when contact geometry or masses change. This frictionless, inelastic solver assumes isotropic inertia. It couples contacts that share a dynamic body. The optional learned impulse must preserve nonnegative normal impulses and improve both kinetic energy and the projected residual. Pass `null` for projected Gauss–Seidel alone.

### Use your own graph

`createNedoGraph(model, offsets, neighbors, pins)` takes compressed sparse rows. Node `i` receives neighbors in `[offsets[i], offsets[i + 1])`. Give one pin per node, 1 for fixed and 0 for free. `predictNedo(graph, gradient)` takes a Float32Array of XYZ gradients and returns graph-owned scratch space. Consume or copy the prediction before the next call. This is a cold start with unit diagonal curvature, equal edge weights and zero history. Check the predicted direction against your constraints. `offsetInstances(rows, delta, amount)` adds scaled XYZ offsets to the translations in Shimu’s 20-float instance rows.

Run `node --test web/scene3d/nedo.test.mjs` for the standalone checks. Set `NEDO_MODEL_DIR` to a local directory containing both files to include the two checkpoint tests.

### Run one step on WebGPU

The browser modules use one shared network per device. Reuse it across fluid grids, contact batches and custom graphs. This example assumes you have a WebGPU device and loaded the model above.

```js
import { createNedoGPU, destroyNedoGPU } from './nedo_gpu.mjs'
import { createFluidGPU, encodeFluidGPU, destroySolverGPU } from './nedo_solvers_gpu.mjs'

const net = createNedoGPU(device, model)
const grid = createFluidGPU(device, net, 16, 1 / 120, 'nedo')
const v = new Float32Array(16 ** 3 * 4)
v[0] = 1
device.queue.writeBuffer(grid.velocity, 0, v)

const enc = device.createCommandEncoder()
const pass = enc.beginComputePass()
encodeFluidGPU(grid, pass, 8)
pass.end()
// Copy the projected velocity forward for the next step.
enc.copyBufferToBuffer(grid.flow, 0, grid.velocity, 0, grid.flow.size)
device.queue.submit([enc.finish()])
await device.queue.onSubmittedWorkDone()
destroySolverGPU(grid)
destroyNedoGPU(net)
```

Keep the buffers alive across frames. Consumers can read `grid.flow` from a later pass in the same submission. Each cell uses four floats (X, Y, Z, padding). The periodic cube can have 8, 16, 32 or 64 cells per side. The pressure solve starts at zero each step. Compare the same input with `null` and `'none'` for weighted Jacobi, or `null` and `'coarse'` for a conventional block correction. Both correction modes use 4³ blocks and fit the correction against full-grid divergence. Compare elapsed time at equal or lower residual error, since additional Jacobi steps may cost less than inference.

For independent frictionless contact pairs, use `createContactPairsGPU(device, net, count, iterations)` and `encodeContactPairsGPU(batch, pass)` from the solver module. Supply finite inputs in `batch.pairs`. Each pair has four rows of four floats.

| Row | Components |
| --- | --- |
| 0 | Diagonal entries A, B and shared off-diagonal C of the positive-definite matrix J M⁻¹ Jᵀ, then zero |
| 1 | Two relative normal speeds (negative for approach), then two zeros |
| 2 and 3 | Unit normal XYZ for each contact, then zero |

Each row of `batch.solution` contains the two normal impulses, squared projected residual and a flag for an accepted correction. Pass `null` and zero iterations for the direct active-set solve. With positive iterations, the solver runs projected Gauss–Seidel, then tries one learned correction if a network is present. The caller supplies contacts and integrates the resulting impulses. Release the batch with `destroySolverGPU`.

For a custom graph, call `bindNedoGPU(net, graph)` from `nedo_gpu.mjs` with a graph from `createNedoGraph`. Write three floats per node to the returned state's `gradient`, call `encodeNedo(state, pass)`, then read the same layout from `state.step` on the GPU. Release each graph with `destroyNedoGPU(state)` before releasing the shared network. To check a device against the CPU implementation, import `checkNedoGPU` from `nedo_gpu.test.mjs` and pass the device and your checkpoint ArrayBuffer.

## Pick a package

| Package | Use it for |
| --- | --- |
| `scene3d/camera` | Cameras that follow, orbit, shake and cut, and points on the screen |
| `scene3d/mesh`, `scene3d/meshstream` | Simple shapes, and normals for a surface that changes |
| `scene3d/gltf` | Models in GLB files, with skins, morph targets and animation |
| `scene3d/lighting`, `scene3d/lookdev`, `scene3d/post` | Lights and shadows, moods, and effects on the finished picture |
| `scene3d/particles`, `scene3d/vfx`, `scene3d/destruct` | Bursts and ribbons, sparks and trails, and things that break |
| `scene3d/text` | Text in the scene and on top of it |
| `scene3d/stage` | One frame as bytes, for the renderer below |
| `scene3d/galaxy` | The galaxy on this site: 96 stars in the core, 384 in the disk and 160 in the halo |
| `scene3d/math` | Vectors and 4 by 4 matrices, stored column by column |
| `scene3d/scene`, `scene3d/sync`, `scene3d/kgpu` | The scene tree, the updates and the draw commands of the older Facet demo |

## Draw whole frames

`scene3d/stage` writes a camera, models, lights and effects into one frame of bytes. `web/scene3d/gpu.mjs` reads it and draws with WebGPU.

```kuda
import shimu.scene3d.stage

func Frame(mut out: []mut u8, tick: u32) -> usize {
    var state = stage.BeginFrame(out, tick)
    state = stage.EncodeCamera(out, state, stage.Camera.{ pos: [0.0f32, 2.0f32, 6.0f32], fov: 1.0f32, near: 0.1f32, far: 100.0f32 })
    state = stage.EncodeModel(out, state, stage.Model.{ id_hash: stage.HashName(b"ship"), visible: true, scale: [1.0f32, 1.0f32, 1.0f32], opacity: 1.0f32 })
    return stage.FinishFrame(out, state)
}
```

## Run a game loop

`web/runtime/game.js` connects a Kuda game to a page. It passes key presses and touches to the game, pauses it when the page is hidden, and stops everything when you call `destroy()`. The game itself exports `Init`, `Sample`, `Pause` and `Frame`.

`shimu new airmail --template game` gives you a complete one. Its tests fly the same code without a browser.

If you only need a frame loop, `web/runtime/engine.js` runs one that stops while the page is hidden.

## Know the limits on WebAssembly

The site builds `scene/galaxy` with native Kuda. `galaxy_frame` writes all 640 positions and sizes to a shared buffer in one call. The host uses that buffer for WebGPU or Canvas 2D. The full `scene3d/stage` package still imports `std.core`, which the WebAssembly linker cannot load.
