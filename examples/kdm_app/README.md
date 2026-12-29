# Kuda Markup (`examples/kdm_app`)

Minimal pure-Kuda web showcase combining:

- `views.kdm`: `stream component` (`PageShell` with `<Slot />`, scoped `<style>`, `StatusBadge` with `@match`, `ItemList` with `@if`/`@else` and keyed `@for`), plus an `@island component Counter` with `signal` and typed `@click` bindings.
- `model.kd`: `@font-face` and `<link rel="preload">` generation via `shimu/web/font`.
- `island/counter.kd`: freestanding zero-import `wasm32` counter island emitting binary KDB frames via `shimu/web/island`.

## Checks

```sh
kuda fmt --check examples/kdm_app/views.kdm
kuda lint examples/kdm_app/views.kdm
kuda check examples/kdm_app
kuda build -o /tmp/kdm-app examples/kdm_app && /tmp/kdm-app
kuda build --target=wasm32 examples/kdm_app/island /tmp/counter.wasm
```
