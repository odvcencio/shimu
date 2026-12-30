# Browser code and islands

Open [the two counters](/kdb/islands). Press **Add one** on the first counter. Both started at three. Only the first changes because each has a separate instance of the same WebAssembly module.

## Choose how to run a feature

| What the feature needs | Where it belongs |
| --- | --- |
| A page that renders once | An HTML route or [Kuda Markup component](/docs/kdm-components) |
| A browser API such as a DOM event listener | A top-level `browser/*.kd` module |
| Numeric state or simulation shared with native tests | A `client/` WebAssembly package |
| Targeted text, class or attribute updates | A [KDB frame](/docs/kdb-wire) in the client or server |

For a browser module, edit `browser/chart.kd` in Nightwatch and run `shimu build`. Open `public/chart.js` to inspect the compiled module. A browser import resolves relative to the URL of this output. Keep the source in `browser/` and look for the module script in the page that loads it.

## Run the counter

From the Shimu checkout, build the actual counters in this site. Fetch dependencies with `kuda get --https` first if this is a new checkout.

```sh
cd site
kuda run scripts/deploy.kd -- --build-only
(cd dist && ./shimu-site 127.0.0.1:8080)
```

Visit `http://127.0.0.1:8080/kdb/islands`. Look at `pages/views.kdm` for the shared markup and `client/islands.kd` for the update function. To try your own counter in an app with `public/` served, use this HTML and the Kuda implementation below. A page needs the boot script only once.

```html
<section data-shimu-island="/client.wasm" data-shimu-load="visible" data-shimu-initial="3">
  <output data-kdb="count" aria-live="polite">3</output>
  <button type="button" data-shimu-click="1">Add one</button>
</section>
<script type="module" src="/_shimu/runtime/boot.js"></script>
```

## Return a patch

In `client/islands.kd`, keep the module state next to its frame. This example uses action zero for initialization and one for clicks. It stops at 999.

```kuda
pkg client

import shimu.web.island

var frame: island.Frame
var count: u32

func shimu_dispatch(action: u32, value: u32) -> u32 {
    frame.Begin()
    if action == 0u32 {
        count = value
    } else if action == 1u32 && count < 999u32 {
        count += 1u32
    }
    frame.SetNumber(b"count", count)
    return frame.End()
}

func shimu_frame() -> []u8 {
    return frame.Packet()
}
```

Run `shimu build` with `SHIMU_PATH` set. Serve the resulting `public/client.wasm` and `public/_shimu/` files from the same origin as the page. The `data-kdb` name must match the first argument of `SetNumber`.

## Trace an event

1. The boot module finds the section. Loading starts when it enters the viewport. Use `idle` for deferred work or omit `data-shimu-load` for immediate loading.
2. Action zero receives the initial value. Each click sends the number from `data-shimu-click`.
3. The handler records operations and returns their packet length. Return zero to leave the page alone.
4. The runtime reads the slice, checks its size and applies the patch inside this section. A frame can carry up to 16 KiB.

If a button stays still, check that the Wasm response has type `application/wasm` and the runtime files return HTTP 200. Inspect `shimu:ready` and `shimu:error` events on the section. The initial HTML remains readable if loading fails.

See the [KDB studio](/kdb) for the bytes and the [island API](/docs/api/web/island) for all frame operations.
