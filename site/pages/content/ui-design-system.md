# Shimu UI design system

Shimu ships a 76-component design system written in pure Kuda and `.kdm` across nine categories (`tokens`, `themes`, `primitives`, `forms`, `layout`, `overlays`, `navigation`, `data`, `workbench`). Try every theme and copy install commands on the live [Shimu UI gallery](/ui).

## Six OKLCH themes

Every theme provides matched light and dark OKLCH palettes with semantic surface, ink, border, focus-ring, and accent tokens:

- `zinc` — balanced architectural monochrome (default)
- `editorial` — warm paper surfaces with muted vermilion accent
- `slate` — cool technical steel with crisp cobalt accent
- `obsidian` — deep noir canvas with warm brass accent
- `botanical` — soft sage and mineral surfaces with deep forest accent
- `gallery` — high-key museum white with ultramarine accent

Set the palette with `data-shimu-theme`, the light or dark mode with `data-theme` and density with `data-shimu-density`. In the [live gallery](/ui), choose Botanical and try both modes.

```html
<section data-shimu-theme="botanical" data-theme="dark" data-shimu-density="comfortable">
  <h2>Observation log</h2>
</section>
```

The section inherits tokens from the theme CSS. The density choices are `compact`, `default` and `comfortable`.

## Compose the stylesheet

Use [themes](/docs/api/ui/themes) for a complete bundle or assemble the layers you use. In this helper the caller supplies the output buffer. Check the returned size before sending the stylesheet.

```kuda
import (
    shimu.ui.tokens
    shimu.ui.themes
    shimu.ui.primitives
)

func ButtonStyles(mut css: []mut u8) -> usize {
    var n = tokens.LayerOrderCSS(css, 0)
    n = tokens.ResetCSS(css, n)
    n = tokens.TokensCSS(css, n)
    n = themes.ThemeCSS(css, n)
    return primitives.PrimitivesCSS(css, n)
}
```

Components that need no interaction (`button`, `badge`, `card`, `alert`, `stat-card`, `table`, `breadcrumb`, and more) ship zero JavaScript. Interactive controls (`dialog`, `sheet`, `popover`, `combobox`, `input-otp`, `split-pane`, `command-palette`) attach progressive enhancement through `ui/browser/ui.js`.

## Install components from the registry

`shimu.ui.registry` resolves transitive dependencies deterministically:

```sh
shimu ui add button
shimu ui add dialog
shimu ui add form
shimu ui diff button
shimu ui theme botanical --mode dark --density comfortable
```

In Nightwatch, the button uses `app/ui/primitives.kdm` and `app/ui/tokens.kd`. The dialog adds `app/ui/overlays.kdm` and installs `public/_shimu/ui.js`. The theme command writes `app/ui/theme.css`. Review those files and use `shimu ui diff button` to compare your copy with the [registry](/docs/api/ui/registry).
