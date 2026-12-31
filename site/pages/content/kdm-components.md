# Templates and components

Kuda Markup (`.kdm`) lets you give a component typed inputs, insert child markup into a slot, bind relational server queries (`@store` + `shimu.web.graph` + `KDB1` delta frames), and write to the HTTP response as you go — all compiled natively by Kuda `v0.23.0` with zero legacy compiler gaps. Use a plain HTML template for pages that only need a few fields.

## Run a component

From the Shimu checkout, build the example. Its output reports the sizes of the font markup and rendered counter in bytes.

```sh
mkdir -p dist
kuda test examples/kdm_app
kuda build -o dist/kdm-app examples/kdm_app
./dist/kdm-app
```

Open `examples/kdm_app/views.kdm`. In `StatusBadge`, `@match` chooses a label from the numeric `state`. The list component loops over records with `@for item in items key={item.id}`. The layout inserts its child at `<Slot />`.

For a second example, look at [the counters](/kdb/islands). Their shared component in `site/pages/views.kdm` accepts a number and a slot. This reduced version renders the starting value.

```kdm
pkg pages

stream component Counter(initial: u32) {
  <section>
    <h3><Slot /></h3>
    <output data-kdb="count">{initial}</output>
  </section>
}

stream component Counters() {
  <Counter initial={3u32}>First counter</Counter>
  <Counter initial={7u32}>Second counter</Counter>
}
```

The titles come from child content. Each value comes from a typed prop. Continue with [browser islands](/docs/browser-islands) to attach events and change one output at a time.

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
cd my-deck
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
