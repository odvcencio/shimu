# KDM components

Kuda Markup (`.kdm`) compiles HTML component templates directly into zero-allocation Kuda functions during `kuda build`. There is no runtime template parser and no Node or JSX toolchain.

## Component authoring rules

Follow these rules so generated HTML stays valid and zero-alloc:

1. **Use `component`, not `@stream component`.** Streaming components emit a chunk terminator mid-page inside a `ChunkWriter` response.
2. **Write literal `&` in text nodes.** KDM escapes `&` automatically, so writing `&amp;` would double-escape into `&amp;amp;`.
3. **Render into a static `.bss` buffer.** Pass a module-level buffer such as `var g_tpl: [16384]u8` into `Render<Name>(g_tpl[..], b"", b"")`, then write `g_tpl[0..n]` via `http.Write`.
4. **Keep variable names clean.** Avoid naming parameters `match` (reserved keyword) or `secret` (flagged by `KD4401`).

```kuda
package myapp.pages

component HeroCopy() {
  <div class="hero-copy">
    <h1>Pure-Kuda web, 3D, and data framework.</h1>
    <p>Zero-alloc routing, SSR, and freestanding WebAssembly.</p>
    <a class="btn" href="/docs">Read the docs</a>
  </div>
}
```

And from `.kd` rendering code:

```kuda
var g_tpl: [16384]u8

func writeHero(w: &mut http.ChunkWriter) uses /net:rw {
    let n = RenderHeroCopy(g_tpl[..], b"", b"")
    guard n <= g_tpl.len else { return }
    w.Write(g_tpl[0..n]) // or http.Write(w, g_tpl[0..n])
}
```

## Markdown++ and syntax highlighting

Documentation chapters compile straight into `.rodata` HTML at build time with `@mdpp_file("content/chapter.md")`. Zero runtime markdown parsing and zero client JS are required.

`shimu.web.highlight` runs `gotreesitter` against a compiled grammar blob (such as `kuda.bin`) to emit WCAG-accessible token classes (`tk-kw`, `tk-fn`, `tk-ty`, `tk-str`, `tk-com`) into a caller-owned buffer.
