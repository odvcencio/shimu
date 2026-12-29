# Templates and components

Pages in a Shimu app can be written as native **Kuda Markup (`.kdm`)** components or HTML templates. At build time, `shimu` compiles both into checked Kuda code — nothing parses templates while the server runs.

## File-based routes (`.kdm` and `.html`)

Place routes under `app/`:

- `app/**/page.kdm` or `app/**/page.html` defines a route.
- `app/**/layout.kdm` or `app/**/layout.html` wraps every page in its folder and below using `<Slot />` and `<Styles />`.
- `app/error.kdm` defines the error boundary component.
- `app/not-found.kdm` or `app/not-found.html` defines the 404 route.
- `app/**/route.config.toml` sets inheritable directory options (`prerender`, `cache_control`, `cache_tags`, `csrf`).

Route segments support:

- Literal segments: `app/guide/page.kdm` → `/guide`
- Single captures: `app/objects/[slug]/page.kdm` → `/objects/[slug]`
- Catch-all captures: `app/docs/[...rest]/page.kdm` → `/docs/[...rest]` (1+ slug segments, no traversal)
- Route groups: `app/(marketing)/about/page.kdm` → `/about` (zero URL segments)

Ranking compares matched URL segments deterministically left to right: literal > `[slug]` > `[...rest]`. Conflicting routes fail the build.

## Streaming SSR with `.kdm`

A `.kdm` route using `stream component` compiles to a direct `Write*(&mut w, ...)` call over `std.http.ChunkWriter` via `pages.Stream(...)`, keeping memory bounded with zero intermediate page buffering.

```html
pkg pages

stream component Hero(title: str) {
  <div class="hero">
    <h1>{title}</h1>
    <a href="/docs">Read the docs</a>
  </div>
}
```

When `@island`, `data-shimu-island`, or `data-shimu-*` directives appear in route sources, `shimu` automatically installs the required browser modules from `SHIMU_PATH/web/` into `public/_shimu/` so interactive directives are never silently inert.

When `@action func <name>(...)` declarations or managed forms appear in `.kdm` routes, `shimu` generates `pages/actions_gen.kd` (`ResolveAction` and `MintCsrf`) and auto-injects `<input type="hidden" name="_kd_csrf" value={csrf} />` into forms that omit it.

## HTML layouts and typed fields

For `.html` routes, `<Slot />` marks where the page goes and `<Styles />` expands to the hashed stylesheet link. Write `{{field}}` to render an HTML-escaped field of `Data` in `pages/data.kd`. Use `{{>fragment}}` to insert `app/ui/<fragment>.html`.

Put CSS next to the page or layout in `layout.css` or `page.css`. Shimu wraps stylesheets with `web/style` `@layer tokens, base, components, page;` and writes content-hashed files under `/_shimu/`.

## UI recipe library

Shimu ships a cohesive `.kdm`-native UI recipe library using unified `--shimu-*` tokens and `@layer components`:

```sh
shimu ui list
shimu ui add tokens
shimu ui add button
shimu ui diff button
```

Available recipes: `tokens`, `button`, `card`, `input`, `dialog`, `tabs`, `table`, `splitpane`, `dock`, `notice`, and `observation`. `notice` and `observation` install `.kdm` in `.kdm` apps (or with `--kdm`) and `.html` in legacy HTML apps. `add` never overwrites an existing file, and `diff` never edits your copy.

## Static & single-file export

```sh
shimu export               # write static routes into dist/
shimu export --check       # verify dist/ matches current sources
shimu export --single-file # inline local CSS/JS into self-contained dist/index.html for file://
```

## Slide decks

Start a `.kdm`-first slide deck with:

```sh
shimu new my-deck --template slides
shimu slides themes
shimu slides layouts
shimu slides check
```

The `shimu slides` CLI dispatches `new`, `serve`, `build`, `export`, `check`/`lint`, `themes`, `layouts`, `packs`, `import`, `mcp`, `preview`, and `video`.

## Write HTML from Kuda

When markup depends on Kuda code directly, use `html.Writer`:

```kuda
import shimu.web.html

func Badge(mut out: []mut u8, label: []u8) -> usize {
    var part: html.Writer
    part.Markup(out, b"<strong class=\"badge\">")
    part.Value(out, label)
    part.Markup(out, b"</strong>")
    return part.Finish()
}
```

See `examples/kdm_app` for a layout, lists, slots, and a WebAssembly counter island. Use `@mdpp_file` to embed Markdown at compile time with zero client script.
