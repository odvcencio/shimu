import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { game } from "./game.js"
import { engine } from "./engine.js"
import { signal, keyed, mount, unmount } from "./island.js"
import { connect } from "./hub.js"

const read = path => readFileSync(new URL(path, import.meta.url))

test("remount and teardown stop subscriptions and delegated events exactly once", () => {
  const root = new EventTarget()
  const value = signal(0)
  const seen = []
  let disposed = 0
  const setup = ({ listen, own }) => {
    own(value.subscribe(v => seen.push(v)))
    listen(root, "tick", () => value.set(value.get() + 1))
    return () => { disposed++ }
  }
  const first = mount(root, setup)
  root.dispatchEvent(new Event("tick"))
  mount(root, setup)
  first()
  root.dispatchEvent(new Event("tick"))
  unmount(root)
  root.dispatchEvent(new Event("tick"))
  value.set(9)
  assert.equal(disposed, 2)
  assert.deepEqual(seen, [0, 1, 1, 2])
})

test("keyed lists move existing nodes, update values and remove stale keys", () => {
  const children = []
  const root = {
    get firstChild() { return children[0] ?? null },
    insertBefore(node, before) {
      node.remove()
      children.splice(before ? children.indexOf(before) : children.length, 0, node)
    }
  }
  const render = keyed(root, ({ id }) => ({
    id, get nextSibling() { return children[children.indexOf(this) + 1] ?? null },
    remove() { if (children.includes(this)) children.splice(children.indexOf(this), 1) }
  }), (node, value) => { node.label = value.label })
  render([{ id: 1 }, { id: 2 }, { id: 3 }])
  const saved = children[1]
  render([{ id: 2, label: "new" }, { id: 1 }])
  assert.equal(children[0], saved)
  assert.equal(saved.label, "new")
  assert.throws(() => render([{ id: 2 }, { id: 2 }]), /Duplicate/)
  assert.deepEqual(children.map(n => n.id), [2, 1])
})

test("reconnect uses the last consumed ID, skips replay and discards partial events", { timeout: 3000 }, async () => {
  const received = [], cursors = []
  const { promise, resolve } = Promise.withResolvers()
  const client = connect("/events", {
    minDelay: 2, maxDelay: 8,
    onState: state => { if (state === "closed") resolve() },
    onEvent: message => received.push(message),
    request: async (_, { headers }) => {
      cursors.push(headers["Last-Event-ID"])
      if (cursors.length > 2) return new Response(null, { status: 204 })
      const head = "id: 1\r\nevent: presence\r\ndata: team\r\n\r\n"
      const tail = "id: 2\nevent: scene\ndata: YQ==\n\n"
      return new Response(head + (cursors.length === 1 ? tail.slice(0, -1) : tail), {
        headers: { "Content-Type": "text/event-stream; charset=utf-8" }
      })
    }
  })
  await promise
  assert.deepEqual(cursors, [undefined, "1", "2"])
  assert.deepEqual(received.map(e => e.type), ["presence", "scene"])
  assert.equal(client.lastId, 2)
})

function browser(t) {
  const win = new EventTarget(), doc = new EventTarget()
  let frame = null
  const globals = {
    window: win, document: doc, requestAnimationFrame(fn) {
      frame = now => { frame = null; fn(now) }
      return 1
    },
    cancelAnimationFrame() { frame = null }
  }
  for (const [name, value] of Object.entries(globals)) {
    globalThis[name] = value
    t.after(() => { delete globalThis[name] })
  }
  return { win, doc, get frame() { return frame } }
}

test("pause, visibility, back/forward cache and teardown control the only animation frame", t => {
  const host = browser(t)
  const { win, doc } = host
  const seen = []
  let closed = 0
  const clock = engine({ frame: (_, dt) => seen.push(dt), dispose: () => closed++, worker: { terminate: () => closed++ } })
  host.frame(10)
  host.frame(30)
  clock.pause()
  assert.equal(host.frame, null)
  clock.pause(false)
  host.frame(1000)
  doc.hidden = true
  win.dispatchEvent(new Event("visibilitychange"))
  assert.equal(host.frame, null)
  doc.hidden = false
  win.dispatchEvent(new Event("pageshow"))
  assert.equal(typeof host.frame, "function")
  win.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: true }))
  assert.equal(host.frame, null)
  win.dispatchEvent(new Event("pageshow"))
  host.frame(2000)
  win.dispatchEvent(new Event("pagehide"))
  clock.destroy()
  assert.equal(closed, 2)
  assert.equal(host.frame, null)
  assert.deepEqual(seen, [0, 0.02, 0, 0])
})

test("published modules match source and each route stays within its JS and WASM budget", () => {
  const asset = name => read("../../site/public/" + name)
  assert.deepEqual(asset("kdb.js"), read("../kdb/kdb.js"))
  assert.deepEqual(asset("engine.js"), read("./engine.js"))
  assert.ok(asset("kdb.js").length <= 1536)
  assert.ok(asset("kdb-inspector.js").length + asset("kdb.js").length <= 4096)
  assert.ok(asset("galaxy-host.js").length + asset("engine.js").length <= 12288)
  for (const [file, bytes, own, other] of [
    ["kdb_demo.wasm", 6144, "kdb_emit", "galaxy_step"],
    ["galaxy.wasm", 32768, "galaxy_step", "kdb_emit"]
  ]) {
    const data = asset(file)
    assert.ok(data.length <= bytes, file)
    const mod = new WebAssembly.Module(data)
    assert.deepEqual(WebAssembly.Module.imports(mod), [])
    const api = new WebAssembly.Instance(mod).exports
    assert.equal(typeof api[own], "function")
    assert.equal(api[other], undefined)
    if (api.galaxy_init) assert.equal(api.galaxy_init(), 640)
    else assert.ok(api.kdb_emit(0) > 12)
  }
})

test("game merges simultaneous inputs, passes stalls through and reuses a world across restarts", t => {
  const host = browser(t)
  const target = Object.assign(new EventTarget(), { focus() {}, setPointerCapture() {} })
  const masks = [], deltas = [], states = [], worlds = []
  let finish = false
  const instance = { exports: {
    memory: new WebAssembly.Memory({ initial: 2 }),
    Init(p, n) { worlds.push(p); return n === 1 },
    Frame(p, n, dt) { deltas.push(dt); return finish },
    Sample(p, n, mask) { masks.push(mask) },
    Pause(p, n, paused) { if (paused) masks.push(0) }
  } }
  const play = game({ instance, target, render(api, world, state) { states.push(state) } })
  const key = (code, extra) => target.dispatchEvent(Object.assign(new Event("keydown"), { code, ...extra }))
  const pointer = type => target.dispatchEvent(Object.assign(new Event(type), { button: 0, pointerId: 9 }))
  assert.equal(play.state, "ready")
  assert.equal(host.frame, null)
  play.start()
  host.frame(0)
  key("Space", { ctrlKey: true })
  key("Space")
  key("Space", { repeat: true })
  pointer("pointerdown")
  host.win.dispatchEvent(Object.assign(new Event("keyup"), { code: "Space" }))
  pointer("pointercancel")
  host.frame(330)
  assert.deepEqual(masks, [1, 1, 1, 0])
  assert.deepEqual(deltas, [0n, 330_000_000n])
  key("Space")
  host.doc.hidden = true
  host.doc.dispatchEvent(new Event("visibilitychange"))
  assert.equal(play.state, "paused")
  assert.equal(host.frame, null)
  host.doc.hidden = false
  play.resume()
  host.frame(10000)
  assert.equal(deltas.at(-1), 0n)
  assert.equal(masks.at(-1), 0)
  key("Escape")
  assert.equal(play.state, "paused")
  play.resume()
  finish = true
  host.frame(10100)
  assert.equal(states.at(-1), "finished")
  assert.equal(host.frame, null)
  play.start()
  assert.deepEqual(worlds, [131072, 131072, 131072])
  assert.equal(instance.exports.memory.buffer.byteLength, 3 * 65536)
  play.destroy()
  play.start()
  key("Space")
  assert.equal(play.state, "destroyed")
  assert.equal(masks.at(-1), 0)
  assert.equal(host.frame, null)
})
