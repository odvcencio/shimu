# Slides framework

Open the [slides playground](/slides) and step through a deck. You can build the same kind of presentation from a Markdown++ file.

## Build a deck

From your projects directory, run these commands with `SHIMU_PATH` set to a Shimu checkout.

```sh
shimu new talk --template slides
cd talk
shimu slides check
shimu slides build
```

Open `dist/index.html`. The starter has three slides. Edit the title in `deck.md` and rebuild to see the change. A line of three hyphens separates slides. The front matter at the top sets the title, theme, transition and aspect ratio.

The project also includes a [Kuda Markup](/docs/kdm-components) home page in `app/page.kdm`. Run `shimu routes` to inspect those routes and `shimu test` to check the application. The deck command reads `deck.md` separately.

## What is included

| Package | Role |
| --- | --- |
| `shimu.slides.deck` | Zero-alloc `deck.md` parser, include expander, cue collector, audience filter, and linter |
| `shimu.slides.theme` | 12 themes (`aurora`, `blueprint`, `botanical`, `editorial`, `glass`, `neon`, `noir`, `paper`, `solar`, `studio`, `swiss`, `terminal`) and 15 layouts |
| `shimu.slides.render` | Single-pass streaming renderer, 11 pure-Kuda SVG charts, 25 expressive directives, code blocks, and native TeX-to-MathML via `std.mdpp.RenderMath` |
| `shimu.slides.motion` | Transition and cue animation CSS emitter |
| `shimu.slides.studio` | 16-tool HTTP `web/webmcp` + stdio MCP authoring surface |

## TeX to MathML and SVG charts

Inline `$...$` and display `$$...$$` expressions compile straight to MathML via Kuda's built-in `std.mdpp.RenderMath`. Fenced `chart` blocks parse CSV with `std.csv` and emit accessible SVG charts:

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

Use fenced `:::callout`, `:::metric`, `:::pills`, `:::compare`, `:::steps`, `:::timeline`, `:::cgi-showcase`, `:::shrp-debugger`, and `:::html-in-3d` blocks to lay out slides without hand-writing HTML. When authoring with an AI assistant, `shimu.slides.studio` registers 16 read/write/preview tools over `shimu.web.webmcp` (`/mcp`) with SHA-256 revision checks and origin validation.

## Browser runtime

The compiled browser module `slides/browser/deck.mjs` handles keyboard navigation, slide progress, hash routing, and responsive fit scaling. Try it live at [/slides](/slides).
