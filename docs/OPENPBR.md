# Load an OpenPBR material in Scene3D

Select the `.mtlx` file and its sibling PNGs together. This example takes
the XML text, a browser `FileList` and your Scene3D configuration. Serve
Shimu's `web/scene3d/openpbr.mjs` beside the compiled browser module.

```kuda
pkg materials

import (
    x.browser
    "./openpbr.mjs" as mx
)

@export("useMaterial")
func UseMaterial(config: browser.Value, xml: str, files: browser.Value) -> browser.Value {
    let env = browser.Global()
    let images = browser.New(env.Map)
    for file in files {
        images.set(file.name, file)
    }
    let layer = browser.Await(mx.loadOpenPBR(xml, images))
    env.Object.assign(config, mx.sceneOpenPBR([layer]))
    return layer
}
```

Call `useMaterial` before creating the renderer. The returned layer keeps
`ao` and `heightMap` available for effects that use those scalar maps.

Use a Kuda Scene3D build that supports the `openPBR` configuration field.
Its opaque pass accepts `geometry_opacity = 1`, `transmission_weight = 0`
and `subsurface_weight = 0`. The loader preserves other values for
consumers that support them. The opaque renderer rejects those values.

## Read a MaterialX graph

`parseOpenPBR(xml)` returns the material `name`, the `openPBR` properties
and an `images` object mapping input names to filenames. It accepts the
MaterialX 1.39 subset that Kuda's `std.mtlx` exports. One
`surfacematerial` selects one `open_pbr_surface`. The loader follows image
connections for base color, roughness, metalness and a tangent-space
`normalmap`. It also reads Kuda's unconnected `TX_<name>_occlusion` and
`TX_<name>_height` images.

`loadOpenPBR(xml, files)` resolves each filename in the supplied `Map` or
object of `Blob` values. It never fetches a URL. The loader rejects paths,
DTDs, unknown inputs, duplicate inputs and dangling nodes. Use a browser
with `DOMParser`, `createImageBitmap` and `VideoFrame` for textured files.
It reads the original 8-bit PNG channels without color conversion,
premultiplication or resizing. All images in a material must have the
same dimensions.

| Layer field | Contents |
| --- | --- |
| `width`, `height` | Pixel dimensions, or 1 × 1 for constants alone |
| `pixels` | RGBA8 with sRGB base color and alpha 255 |
| `materials` | Linear RGBA8 with normal X, normal Y, roughness and metalness |
| `ao`, `heightMap` | One byte per pixel for each supplied map, otherwise `null` |
| `openPBR` | Standard snake_case inputs with numeric values, linear RGB triples or booleans |

When a document supplies neither a literal nor an image, base color defaults
to linear white scaled by 0.8, roughness to 0.3 and metalness to 0. A missing
normal map uses the neutral pair (128, 128).

## Use packed texture data

If you already have two tightly packed RGBA8 arrays, skip XML and decoding.

```kuda
let surface = browser.Object.{ coat_weight: 0.4, coat_roughness: 0.12 }
let layer = mx.packedOpenPBR(width, height, pixels, materials, surface)
browser.Global().Object.assign(config, mx.sceneOpenPBR([layer]))
```

`packedOpenPBR` accepts a `Uint8Array` or `Uint8ClampedArray` for each
plane. Omit `base_color`, `specular_roughness` and `base_metalness` to
sample those channels. Explicit literals take precedence over the maps.

`sceneOpenPBR(layers)` accepts equally sized square layers and returns
`textureSide`, `layers`, `pixels`, `materials` and the matching `openPBR`
array in layer order. It reuses the pixel arrays for a single layer and
concatenates each plane for multiple layers. Rectangular textures remain
available on the individual layer.

The adapter limits XML to 262,144 characters and PNG files to 64 MiB each.
A layer can contain up to 16,777,216 pixels with neither dimension over
8,192. A texture array can contain up to 2,048 layers and 256 MiB per
plane. Your WebGPU device may impose smaller limits.

## Check the loader in a browser

Build the fixture with `kuda build --target=browser web/scene3d/browser/openpbr_fixture.kd fixture.mjs`.
Serve both modules alongside a Kuda browser entry point and run this
function from it. The fixture builds the XML and PNGs in memory.

```kuda
import (
    x.browser
    "./openpbr.mjs" as mx
    "./fixture.mjs" as fixture
)

func CheckMaterials() -> browser.Value {
    let api = browser.Object.{
        parseOpenPBR: mx.parseOpenPBR,
        loadOpenPBR: mx.loadOpenPBR,
        packedOpenPBR: mx.packedOpenPBR,
        sceneOpenPBR: mx.sceneOpenPBR
    }
    return browser.Await(fixture.verify(api))
}
```

A successful call returns a `passed` count of 28. If a check fails, the
error names the failing case.
