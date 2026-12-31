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
