// One clock per scene. Paused or hidden scenes schedule no work. A page in
// the back/forward cache can resume without recreating its GPU resources.
export function engine({ frame, dispose = () => {}, worker, paused = false, maxDeltaMs = 50 }) {
  const life = new AbortController()
  let id, last, elapsed = 0, suspended = false
  const listen = (type, fn) => window.addEventListener(type, fn, { signal: life.signal })
  function schedule() {
    if (id != null) cancelAnimationFrame(id)
    id = undefined
    if (paused || suspended || document.hidden || life.signal.aborted) {
      last = undefined
      return
    }
    id = requestAnimationFrame(tick)
  }
  function tick(now) {
    id = undefined
    const dt = last == null ? 0 : Math.min(maxDeltaMs, Math.max(0, now - last)) / 1000
    last = now
    elapsed += dt
    try {
      frame(now, dt, elapsed)
    } catch (err) {
      destroy()
      throw err
    }
    schedule()
  }
  function destroy() {
    if (life.signal.aborted) return
    life.abort()
    schedule()
    worker?.terminate()
    dispose()
  }
  listen("visibilitychange", schedule)
  listen("pagehide", event => {
    suspended = true
    if (event.persisted) schedule()
    else destroy()
  })
  listen("pageshow", () => { suspended = false; schedule() })
  schedule()
  return {
    signal: life.signal,
    pause(value = true) { paused = value; schedule() },
    destroy
  }
}
