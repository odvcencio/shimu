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

Switch themes, color mode, and density (`compact`, `default`, `comfortable`) with `data-theme`, `data-mode`, and `data-density` on your root element.

## Layered CSS with zero runtime overhead

`shimu.ui.themes.BundleCSS` assembles the stylesheet directly into caller-owned memory using the canonical `@layer` cascade:

```kuda
import (
    shimu.ui.tokens
    shimu.ui.themes
    shimu.ui.primitives
    shimu.ui.forms
    shimu.ui.layout
    shimu.ui.workbench
)

var css: [163840]u8
var n: usize = 0
n = tokens.LayerOrderCSS(css[..], n)
n = tokens.ResetCSS(css[..], n)
n = tokens.TokensCSS(css[..], n)
n = themes.ThemeCSS(css[..], n)
n = primitives.PrimitivesCSS(css[..], n)
n = workbench.WorkbenchCSS(css[..], n)
```

Components that need no interaction (`button`, `badge`, `card`, `alert`, `stat-card`, `table`, `breadcrumb`, and more) ship zero JavaScript. Interactive controls (`dialog`, `sheet`, `popover`, `combobox`, `input-otp`, `split-pane`, `command-palette`) attach progressive enhancement through `ui/browser/ui.js`.

## Install components from the registry

`shimu.ui.registry` resolves transitive dependencies deterministically:

```sh
shimu ui add button
shimu ui add dialog
shimu ui add form
shimu ui diff button
```

Explore the full catalog interactively at [/ui](/ui).
