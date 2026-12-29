# Shimu Slides Flagship Demo Deck

Pure Kuda + `.kdm` presentation exercising:
- `slides/deck`: YAML headmatter, fence-safe splits, slide meta, cues, notes, `packs/shimu-demo/pack.json`
- `slides/theme`: 12 themes, 15 layouts, `@layer reset, theme, layout, components, deck, overrides`
- `slides/render`: 22 expressive directives, 4 widgets (`<Gauge>`, `<QrCode>`, `<CompareSlider>`, `<Timer>`), 11 SVG charts + `std.csv`, expressive code blocks, pluggable TeX→MathML hook
- `slides/motion`: `.slide-stage`-scoped transitions + 7 kinetic presets + `#slideID/cue` playhead
- `slides/diagram`: Mermaid flowchart + `story.yaml` beat assertions
- `slides/browser`: Pure Kuda `--target=browser` clients (zero handwritten JS)

Run from the Shimu repo root:
```sh
kuda run examples/slides/main.kd
```
