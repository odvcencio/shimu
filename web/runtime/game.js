// Mount one freestanding Kuda instance on a focusable playfield. A slice
// of one world is passed as (byte offset, 1). Reserve whole Wasm pages
// above the module's data and stack, once per mount, never per restart.
import { engine } from "./engine.js"

export function game({ instance, target, render, keys = { Space: 1, ArrowUp: 1 }, pointer = 1, pages = 1 }) {
  const api = instance.exports
  if (!Number.isInteger(pages) || pages < 1) throw new RangeError("Invalid world size")
  const world = api.memory.grow(pages) * 65536
  const held = new Map()
  let state = "ready"

  function init() {
    held.clear()
    if (!api.Init(world, 1)) throw new Error("Game initialization failed")
  }
  init()
  const clock = engine({
    paused: true,
    // Kuda owns the catch-up budget, including the policy for excess time.
    maxDeltaMs: Infinity,
    frame(_, dt) {
      if (api.Frame(world, 1, BigInt(Math.round(dt * 1e9)))) change("finished")
      else render(api, world, state)
    },
    dispose() {
      state = "destroyed"
      held.clear()
    }
  })
  const { signal } = clock
  function change(next) {
    state = next
    const paused = state !== "playing"
    if (paused) held.clear()
    api.Pause(world, 1, +paused)
    clock.pause(paused)
    render(api, world, state)
    if (!paused) target.focus({ preventScroll: true })
  }
  function pause() {
    if (state === "playing") change("paused")
  }
  function sample(id, value) {
    if (state !== "playing") return
    if (value) held.set(id, value)
    else if (!held.delete(id)) return
    let mask = 0
    for (const bit of held.values()) mask |= bit
    api.Sample(world, 1, mask)
  }
  target.addEventListener("keydown", event => {
    if (event.target !== target || event.altKey || event.metaKey || event.ctrlKey || state !== "playing") return
    if (event.code === "Escape") return pause()
    if (!Object.hasOwn(keys, event.code)) return
    event.preventDefault()
    if (!event.repeat) sample(event.code, keys[event.code])
  }, { signal })
  window.addEventListener("keyup", event => sample(event.code, 0), { signal })
  target.addEventListener("pointerdown", event => {
    if (!pointer || event.button !== 0 || state !== "playing") return
    target.setPointerCapture(event.pointerId)
    sample(event.pointerId, pointer)
  }, { signal })
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    target.addEventListener(type, event => sample(event.pointerId, 0), { signal })
  }
  window.addEventListener("blur", pause, { signal })
  window.addEventListener("pagehide", pause, { signal })
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause() }, { signal })
  try {
    render(api, world, state)
  } catch (err) {
    clock.destroy()
    throw err
  }
  return {
    signal, get state() { return state },
    start() {
      if (signal.aborted) return
      clock.pause()
      init()
      change("playing")
    },
    pause,
    resume() { if (state === "paused") change("playing") },
    destroy: clock.destroy
  }
}
