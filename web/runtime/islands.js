import { mount } from "./island.js"
import { applyKdb } from "../kdb/kdb.js"

const selector = "[data-shimu-island]"
const modules = new Map()

async function compile(url) {
  const response = await fetch(url, { credentials: "same-origin", mode: "same-origin" })
  if (!response.ok) throw new Error(`Island request failed (${response.status})`)
  const module = await WebAssembly.compile(await response.arrayBuffer())
  if (WebAssembly.Module.imports(module).length) throw new Error("Islands require a freestanding module")
  return module
}

// Share compilation, never an instance, its memory, or its event queue.
export function loadIsland(path) {
  const url = new URL(path || "/client.wasm", location.href)
  if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) throw new Error("Expected a same-origin island")
  const key = url.href
  if (!modules.has(key)) {
    modules.set(key, compile(key).catch(error => {
      modules.delete(key)
      throw error
    }))
  }
  return modules.get(key)
}

function uint(value) {
  if (!/^(0|[1-9]\d{0,9})$/.test(value) || Number(value) > 0xffffffff) throw new RangeError("Expected a u32")
  return Number(value)
}

// Validate the whole packet before applying its first operation.
function patch(root, api, size) {
  if (!Number.isInteger(size) || size < 8 || size > 16384) throw new RangeError("Invalid island frame size")
  let frame
  if (typeof api.shimu_frame === "function") {
    const [offset, length] = api.shimu_frame()
    if (length !== size || !Number.isInteger(offset) || offset < 0) throw new RangeError("Invalid island slice")
    // A DOM event can reenter dispatch. Snapshot before the next frame overwrites it.
    frame = new Uint8Array(api.memory.buffer, offset, size).slice()
  } else {
    frame = new Uint8Array(size)
    for (let i = 0; i < size; i++) frame[i] = api.shimu_byte(i)
  }
  const view = new DataView(frame.buffer)
  if (view.getUint32(0, true) !== 0x3142444b || frame[4] !== 1 || (frame[5] & ~16)) throw new Error("Expected KDB1")
  let at = frame[5] & 16 ? 12 : 8
  for (let left = view.getUint16(6, true); left > 0; left--) {
    if (at + 12 > size || frame[at + 10] < 1 || frame[at + 10] > 10) throw new Error("Invalid KDB operation")
    at += 12 + view.getUint32(at + 4, true) + view.getUint16(at + 8, true)
  }
  if (at !== size) throw new Error("Invalid KDB frame length")
  const owned = { querySelectorAll: query => [...root.querySelectorAll(query)].filter(el => el.closest(selector) === root) }
  return applyKdb(frame, owned)
}

function schedule(root, own, start) {
  const mode = root.dataset.shimuLoad
  if (mode === "visible" && globalThis.IntersectionObserver) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect()
        start()
      }
    })
    own(() => observer.disconnect())
    observer.observe(root)
  } else if (mode === "idle" && globalThis.requestIdleCallback) {
    const id = requestIdleCallback(start, { timeout: 1500 })
    own(() => cancelIdleCallback(id))
  } else {
    start()
  }
}

export function hydrate(root, load = loadIsland) {
  return mount(root, ({ listen, own, signal }) => {
    let started = false
    function report(error) {
      if (!signal.aborted) root.dispatchEvent(new CustomEvent("shimu:error", { detail: error, bubbles: true }))
    }
    async function start() {
      if (started || signal.aborted) return
      started = true
      try {
        const module = await load(root.dataset.shimuIsland)
        if (signal.aborted) return
        const api = new WebAssembly.Instance(module, {}).exports
        if (typeof api.shimu_dispatch !== "function" || (typeof api.shimu_frame !== "function" && typeof api.shimu_byte !== "function")) {
          throw new TypeError("Missing island dispatch or frame export")
        }
        function dispatch(action, value) {
          const size = api.shimu_dispatch(action, value)
          if (size) patch(root, api, size)
        }
        dispatch(0, uint(root.dataset.shimuInitial ?? "0"))
        if (signal.aborted) return
        for (const type of ["click", "input", "change", "submit"]) {
          const attr = "data-shimu-" + type
          listen(root, type, event => {
            const item = event.target.closest?.("[" + attr + "]")
            if (!item || !root.contains(item) || item.closest(selector) !== root) return
            try {
              const action = uint(item.getAttribute(attr))
              if (!action) throw new RangeError("Action zero is reserved for initialization")
              const raw = item.dataset.shimuValue ?? (item.type === "checkbox" ? Number(item.checked) : item.value)
              const value = uint(raw || "0")
              if (type === "submit") event.preventDefault()
              dispatch(action, value)
            } catch (error) {
              report(error)
            }
          })
        }
        root.setAttribute("data-shimu-ready", "")
        own(() => root.removeAttribute("data-shimu-ready"))
        root.dispatchEvent(new CustomEvent("shimu:ready", { bubbles: true }))
      } catch (error) {
        report(error)
      }
    }
    schedule(root, own, start)
  })
}

// Only rescan added subtrees. Moving an element within the same document
// should preserve its instance and a removed subtree must release its listeners.
export function islands(scope = document, load = loadIsland) {
  const live = new Map()
  function add(node) {
    function start(root) {
      if (!live.has(root)) live.set(root, hydrate(root, load))
    }
    if (node.matches?.(selector)) start(node)
    node.querySelectorAll?.(selector).forEach(start)
  }
  const observer = new MutationObserver(records => {
    for (const [root, dispose] of live) {
      if (!scope.contains(root)) {
        dispose()
        live.delete(root)
      }
    }
    for (const record of records) {
      for (const node of record.addedNodes) if (node.nodeType === 1 && scope.contains(node)) add(node)
    }
  })
  observer.observe(scope, { childList: true, subtree: true })
  add(scope)
  return () => {
    observer.disconnect()
    for (const dispose of live.values()) dispose()
    live.clear()
  }
}
