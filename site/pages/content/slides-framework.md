# Slides framework

`shimu.slides` is a pure-Kuda presentation engine that turns Markdown++ decks into single-pass streamed HTML with zero Node.js and zero external LaTeX subprocesses. Open the interactive [Slides playground](/slides) to step through a live deck.

## What is included

| Package | Role |
| --- | --- |
| `shimu.slides.deck` | Zero-alloc `deck.md` parser, include expander, cue collector, audience filter, and linter |
| `shimu.slides.theme` | 12 themes (`aurora`, `blueprint`, `botanical`, `editorial`, `glass`, `neon`, `noir`, `paper`, `solar`, `studio`, `swiss`, `terminal`) and 15 layouts |
| `shimu.slides.render` | Single-pass streaming renderer, 11 pure-Kuda SVG charts, 22 expressive directives, code blocks, and native TeX-to-MathML via `x.mdpp.RenderMath` |
| `shimu.slides.motion` | Transition and cue animation CSS emitter |
| `shimu.slides.studio` | 16-tool HTTP `web/webmcp` + stdio MCP authoring surface |

## TeX to MathML and SVG charts

Inline `$...$` and display `$$...$$` expressions compile straight to MathML via Kuda's built-in `x.mdpp.RenderMath`. Fenced `chart` blocks parse CSV with `std.csv` and emit accessible SVG charts:

````markdown
## Revenue growth

$$e^{i\pi} + 1 = 0$$

```chart
label,value
Q1,18
Q2,29
Q3,44
Q4,61
```
````

## Expressive directives and WebMCP

Use fenced `:::callout`, `:::metric`, `:::pills`, `:::compare`, `:::steps`, and `:::timeline` blocks to lay out slides without hand-writing HTML. When authoring with an AI assistant, `shimu.slides.studio` registers 16 read/write/preview tools over `shimu.web.webmcp` (`/mcp`) with SHA-256 revision checks and origin validation.

## Browser runtime

The compiled browser module `slides/browser/deck.mjs` handles keyboard navigation, slide progress, hash routing, and responsive fit scaling. Try it live at [/slides](/slides).
