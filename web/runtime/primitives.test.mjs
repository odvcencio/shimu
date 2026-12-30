import test from "node:test"
import assert from "node:assert/strict"
import {
  parseChord,
  formatAriaKeyshortcuts,
  createToastHost,
  createDisclosure,
  createDraftGuard,
  createManagedForms,
  createRegions,
  createReorder,
  createTransfer,
  createCountdowns,
  createCommands,
  createController,
  initPrimitives,
} from "./primitives.js"

class FakeEl extends EventTarget {
  constructor(tag, doc) {
    super()
    this.tagName = tag.toUpperCase()
    this.ownerDocument = doc
    this.attrs = new Map()
    this.childNodes = []
    this.classList = {
      set: new Set(),
      add: (c) => this.classList.set.add(c),
      remove: (c) => this.classList.set.delete(c),
      contains: (c) => this.classList.set.has(c),
    }
    this.style = {
      vars: new Map(),
      setProperty: (k, v) => this.style.vars.set(k, v),
      removeProperty: (k) => this.style.vars.delete(k),
    }
    this.hidden = false
    this.disabled = false
    this.inert = false
    this.isConnected = true
    this.textContent = ""
    this.innerHTML = ""
    this.className = ""
    this.scrollTop = 0
    this.scrollLeft = 0
    this.parentNode = null
    this.id = ""
  }
  get children() { return this.childNodes.filter(n => n.nodeType === 1) }
  get firstChild() { return this.childNodes[0] ?? null }
  get nodeType() { return 1 }
  setAttribute(k, v) {
    this.attrs.set(k, String(v))
    if (k === "id") this.id = String(v)
    if (k === "hidden") this.hidden = true
  }
  getAttribute(k) { return this.attrs.get(k) ?? null }
  hasAttribute(k) { return this.attrs.has(k) }
  removeAttribute(k) {
    this.attrs.delete(k)
    if (k === "hidden") this.hidden = false
  }
  append(...nodes) {
    for (const n of nodes) this.appendChild(n)
  }
  appendChild(node) {
    if (node.parentNode) node.parentNode.removeChild(node)
    node.parentNode = this
    this.childNodes.push(node)
    return node
  }
  insertBefore(node, before) {
    if (node.parentNode) node.parentNode.removeChild(node)
    node.parentNode = this
    const idx = before ? this.childNodes.indexOf(before) : -1
    if (idx >= 0) this.childNodes.splice(idx, 0, node)
    else this.childNodes.push(node)
    return node
  }
  removeChild(node) {
    const idx = this.childNodes.indexOf(node)
    if (idx >= 0) {
      this.childNodes.splice(idx, 1)
      node.parentNode = null
    }
    return node
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this) }
  contains(node) {
    if (node === this) return true
    return this.childNodes.some(c => c.contains?.(node))
  }
  focus() { this.ownerDocument.activeElement = this }
  matches(sel) {
    return sel.split(",").map(s => s.trim()).some(part => {
      if (part.startsWith("#")) return this.id === part.slice(1)
      const tagAttr = /^([a-z]+)?\[([a-z0-9-]+)(?:='([^']*)')?\](?::not\(\[([a-z0-9-]+)(?:='([^']*)')?\]\))?$/i.exec(part)
      if (tagAttr) {
        if (tagAttr[1] && this.tagName !== tagAttr[1].toUpperCase()) return false
        if (!this.hasAttribute(tagAttr[2])) return false
        if (tagAttr[3] !== undefined && this.getAttribute(tagAttr[2]) !== tagAttr[3]) return false
        if (tagAttr[4]) {
          if (tagAttr[5] === undefined && this.hasAttribute(tagAttr[4])) return false
          if (tagAttr[5] !== undefined && this.getAttribute(tagAttr[4]) === tagAttr[5]) return false
        }
        return true
      }
      const tagNot = /^([a-z]+):not\(\[([a-z0-9-]+)\]\)$/i.exec(part)
      if (tagNot) return this.tagName === tagNot[1].toUpperCase() && !this.hasAttribute(tagNot[2])
      if (/^[a-z]+$/i.test(part)) return this.tagName === part.toUpperCase()
      return false
    })
  }
  closest(sel) {
    let cur = this
    while (cur && cur.matches) {
      if (cur.matches(sel)) return cur
      cur = cur.parentNode
    }
    return null
  }
  querySelectorAll(sel) {
    const out = []
    const walk = (node) => {
      for (const c of node.childNodes) {
        if (c.matches?.(sel)) out.push(c)
        walk(c)
      }
    }
    walk(this)
    return out
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null }
}

function makeDoc() {
  const doc = new EventTarget()
  doc.hidden = false
  doc.createElement = (tag) => new FakeEl(tag, doc)
  doc.body = doc.createElement("body")
  doc.activeElement = doc.body
  doc.getElementById = (id) => doc.body.querySelector("#" + id)
  doc.querySelector = (sel) => doc.body.querySelector(sel)
  doc.querySelectorAll = (sel) => doc.body.querySelectorAll(sel)
  const win = new EventTarget()
  win.location = new URL("https://app.test/dashboard")
  win.location.assign = (url) => { win.lastRedirect = url }
  win.document = doc
  return { doc, win }
}

function makeKdbFrame(targetName, text) {
  const enc = new TextEncoder()
  const val = enc.encode(text)
  let h = 2166136261
  for (const b of enc.encode(targetName)) h = Math.imul(h ^ b, 16777619) >>> 0
  const buf = new Uint8Array(8 + 12 + val.length)
  const dv = new DataView(buf.buffer)
  dv.setUint32(0, 0x3142444b, true)
  dv.setUint16(4, 1, true)
  dv.setUint16(6, 1, true)
  dv.setUint32(8, h, true)
  dv.setUint32(12, val.length, true)
  dv.setUint16(16, 0, true)
  buf[18] = 1 // KDB_TEXT
  buf.set(val, 20)
  return buf
}

test("parseChord & formatAriaKeyshortcuts handle Mod+K cross-platform", () => {
  const mac = parseChord("Mod+K", "MacIntel")
  assert.equal(mac.meta, true)
  assert.equal(mac.ctrl, false)
  assert.equal(formatAriaKeyshortcuts(mac), "Meta+K")

  const linux = parseChord("Mod+K", "Linux x86_64")
  assert.equal(linux.ctrl, true)
  assert.equal(linux.meta, false)
  assert.equal(formatAriaKeyshortcuts(linux), "Control+K")

  assert.equal(parseChord("Mod+Ctrl+K", "Linux"), null)
  assert.equal(formatAriaKeyshortcuts(parseChord("Shift+Space", "Linux")), "Shift+Space")
  assert.equal(formatAriaKeyshortcuts(parseChord("Alt+Shift+K", "Linux")), "Alt+Shift+K")
  assert.equal(formatAriaKeyshortcuts(parseChord("Ctrl+Alt+K", "Linux")), "Control+Alt+K")
})

test("toast host creates accessible ARIA live region, alert vs status, max cap, Escape", () => {
  const { doc } = makeDoc()
  const toast = createToastHost({ doc, maxVisible: 2, durationMs: 0 })
  toast.show({ message: "Saved", tone: "success" })
  toast.show({ message: "Disk full", tone: "error" })
  const region = doc.querySelector("[data-shimu-toast-host]")
  assert.equal(region.getAttribute("role"), "region")
  assert.equal(region.getAttribute("aria-live"), "polite")
  assert.equal(region.children.length, 2)
  assert.equal(region.children[0].getAttribute("role"), "status")
  assert.equal(region.children[1].getAttribute("role"), "alert")
  toast.show({ message: "Third", tone: "info" })
  assert.equal(region.children.length, 2)
  doc.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { key: "Escape" }))
  assert.equal(toast.count(), 1)
  toast.dispose()
  assert.equal(toast.count(), 0)
})

test("disclosure opens modal, inerts background, traps Tab focus, and restores on Escape", () => {
  const { doc } = makeDoc()
  const app = doc.createElement("main")
  const trig = doc.createElement("button")
  trig.setAttribute("data-shimu-disclosure-target", "#dlg")
  app.append(trig)
  const dlg = doc.createElement("div")
  dlg.setAttribute("id", "dlg")
  dlg.setAttribute("data-shimu-disclosure", "")
  dlg.setAttribute("aria-modal", "true")
  dlg.hidden = true
  const b1 = doc.createElement("button")
  const b2 = doc.createElement("button")
  dlg.append(b1, b2)
  doc.body.append(app, dlg)
  doc.activeElement = trig

  const disc = createDisclosure({ doc })
  assert.equal(disc.open(trig), true)
  assert.equal(dlg.hidden, false)
  assert.equal(app.inert, true)
  assert.equal(doc.activeElement, b1)
  assert.equal(trig.getAttribute("aria-expanded"), "true")

  // Shift+Tab from first wraps to last.
  const shiftTab = Object.assign(new Event("keydown", { cancelable: true }), { key: "Tab", shiftKey: true })
  doc.dispatchEvent(shiftTab)
  assert.equal(doc.activeElement, b2)

  // Escape closes and restores inert + focus.
  doc.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { key: "Escape" }))
  assert.equal(dlg.hidden, true)
  assert.equal(app.inert, false)
  assert.equal(doc.activeElement, trig)
  assert.equal(trig.getAttribute("aria-expanded"), "false")
  disc.dispose()
})

test("draftguard tracks dirty forms and blocks cross-form submit & link leave when declined", () => {
  const { doc, win } = makeDoc()
  const f1 = doc.createElement("form")
  f1.setAttribute("data-shimu-draftguard", "")
  const inp = doc.createElement("input")
  f1.append(inp)
  const f2 = doc.createElement("form")
  const link = doc.createElement("a")
  link.setAttribute("href", "/other")
  doc.body.append(f1, f2, link)

  let allow = false
  const guard = createDraftGuard({ doc, win, confirm: () => allow })
  const evWith = (type, target, extra = {}) => {
    const e = new Event(type, { cancelable: true, ...extra })
    Object.defineProperty(e, "target", { value: target })
    return e
  }
  doc.dispatchEvent(evWith("input", inp))
  assert.equal(guard.dirtyCount(), 1)
  assert.equal(guard.protects(f1), true)

  const subEv = evWith("submit", f2)
  doc.dispatchEvent(subEv)
  assert.equal(subEv.defaultPrevented, true)

  const clkEv = evWith("click", link)
  doc.dispatchEvent(clkEv)
  assert.equal(clkEv.defaultPrevented, true)

  allow = true
  const buEv = new Event("beforeunload", { cancelable: true })
  win.dispatchEvent(buEv)
  assert.equal(buEv.defaultPrevented, true)

  guard.clear()
  assert.equal(guard.dirtyCount(), 0)
  guard.dispose()
})

test("managed forms attach CSRF, apply KDB1 binary responses, and clear draftguard", async () => {
  const { doc, win } = makeDoc()
  const meta = doc.createElement("meta")
  meta.setAttribute("name", "shimu-csrf")
  meta.setAttribute("content", "tok-123")
  const form = doc.createElement("form")
  form.setAttribute("data-shimu-managed", "")
  form.setAttribute("action", "/api/save")
  form.setAttribute("method", "POST")
  const status = doc.createElement("span")
  status.setAttribute("data-kdb", "status")
  status.dataset = { kdb: "status" }
  doc.body.append(meta, form, status)

  const oldFD = globalThis.FormData
  globalThis.FormData = class { constructor(f) { this.form = f } }
  try {
    let seenHeaders = null
    const draft = createDraftGuard({ doc, win, confirm: () => true })
    draft.markDirty(form)
    const toast = createToastHost({ doc, durationMs: 0 })
    const forms = createManagedForms({
      doc,
      win,
      toast,
      draftGuard: draft,
      fetch: async (url, init) => {
        seenHeaders = init.headers
        const frame = makeKdbFrame("status", "Saved!")
        return new Response(frame, { headers: { "Content-Type": "application/vnd.shimu.kdb1" } })
      },
    })
    const res = await forms.submit(form)
    assert.equal(res.ok, true)
    assert.equal(res.kdb, true)
    assert.equal(seenHeaders["X-CSRF-Token"], "tok-123")
    assert.equal(status.textContent, "Saved!")
    assert.equal(draft.dirtyCount(), 0)
    assert.equal(form.getAttribute("data-shimu-form-state"), "success")
    forms.dispose()
    toast.dispose()
    draft.dispose()
  } finally {
    globalThis.FormData = oldFD
  }
})

test("regions support ETag/304 conditional requests, signal triggers, and cursor propagation", async () => {
  const { doc, win } = makeDoc()
  const box = doc.createElement("div")
  box.setAttribute("data-shimu-region", "")
  box.setAttribute("data-shimu-region-url", "/api/items")
  box.setAttribute("data-shimu-region-cursor", "c0")
  doc.body.append(box)

  const seenHeaders = []
  const seenUrls = []
  let calls = 0
  const regions = createRegions({
    doc,
    win,
    fetch: async (url, init) => {
      calls++
      seenUrls.push(url)
      seenHeaders.push(init.headers)
      if (calls === 2) return new Response(null, { status: 304 })
      return new Response("<p>v1</p>", {
        headers: { "Content-Type": "text/html", ETag: '"e1"', "X-Shimu-Cursor": "c1" },
      })
    },
  })
  assert.equal(await regions.refresh(box), true)
  assert.equal(box.innerHTML, "<p>v1</p>")
  assert.ok(seenUrls[0].includes("cursor=c0"))
  assert.equal(await regions.refresh(box), false) // 304 unchanged
  assert.equal(seenHeaders[1]["If-None-Match"], '"e1"')
  assert.ok(seenUrls[1].includes("cursor=c1"))
  regions.dispose()
})

test("reorder commits optimistic move and rolls back on server error", async () => {
  const { doc, win } = makeDoc()
  const list = doc.createElement("div")
  list.setAttribute("data-shimu-reorder", "")
  list.setAttribute("data-shimu-reorder-action", "POST /api/reorder")
  const a = doc.createElement("div")
  a.setAttribute("data-shimu-reorder-item", "a")
  const b = doc.createElement("div")
  b.setAttribute("data-shimu-reorder-item", "b")
  list.append(a, b)
  doc.body.append(list)

  const toast = createToastHost({ doc, durationMs: 0 })
  const reorder = createReorder({
    doc,
    win,
    toast,
    fetch: async () => new Response("nope", { status: 500 }),
  })
  assert.equal(a.getAttribute("tabindex"), "0")
  assert.equal(a.getAttribute("aria-grabbed"), "false")

  // Simulate moving `a` after `b` then failing commit -> must roll back to [a, b].
  list.appendChild(a)
  assert.deepEqual(list.children.map(n => n.id || n.getAttribute("data-shimu-reorder-item")), ["b", "a"])
  const ok = await reorder.commit(list, a, list, 0)
  assert.equal(ok, false)
  assert.deepEqual(list.children.map(n => n.getAttribute("data-shimu-reorder-item")), ["a", "b"])
  assert.equal(list.getAttribute("data-shimu-form-state"), "error")
  assert.equal(toast.count(), 1)
  reorder.dispose()
  toast.dispose()
})

test("transfer posts source/target IDs with CSRF and reports error cleanly", async () => {
  const { doc, win } = makeDoc()
  const root = doc.createElement("section")
  root.setAttribute("data-shimu-transfer", "")
  root.setAttribute("data-shimu-transfer-action", "POST /api/assign")
  const src = doc.createElement("div")
  src.setAttribute("data-shimu-transfer-source", "p7")
  const dst = doc.createElement("div")
  dst.setAttribute("data-shimu-transfer-target", "qb")
  root.append(src, dst)
  doc.body.append(root)

  let postedBody = ""
  const tr = createTransfer({
    doc,
    win,
    fetch: async (url, init) => {
      postedBody = init.body.toString()
      return new Response("{}", { status: 200 })
    },
  })
  assert.equal(await tr.submit(root, src, dst), true)
  assert.equal(postedBody, "source_id=p7&target_id=qb")
  assert.equal(root.getAttribute("data-shimu-form-state"), "success")
  tr.dispose()
})

test("countdown renders dhms, warn classes, one-shot cues, and revalidate event", () => {
  const { doc } = makeDoc()
  let now = 1000
  const el = doc.createElement("span")
  el.setAttribute("data-shimu-countdown", String(now + 10000))
  el.setAttribute("data-shimu-countdown-format", "mm:ss")
  el.setAttribute("data-shimu-countdown-warn", "10s:is-warn")
  el.setAttribute("data-shimu-countdown-cue", "10s:chime")
  el.setAttribute("data-shimu-countdown-then", "revalidate")
  doc.body.append(el)

  const cues = []
  let revals = 0
  el.addEventListener("shimu:cue", (e) => cues.push(e.detail.cue))
  doc.addEventListener("shimu:revalidate", () => { revals++ })

  const cd = createCountdowns({ doc, now: () => now })
  cd.tick()
  assert.equal(el.textContent, "0:10")
  assert.equal(el.classList.contains("is-warn"), true)
  assert.deepEqual(cues, ["chime"])

  now += 15000
  cd.tick()
  cd.tick()
  assert.equal(el.textContent, "0:00")
  assert.deepEqual(cues, ["chime"]) // one-shot per crossing
  assert.equal(revals, 1) // one-shot per target instant
  cd.dispose()
})

test("commands decorate aria-keyshortcuts, gate by signal, run Mod+K, and respect reserved", () => {
  const { doc } = makeDoc()
  const btn = doc.createElement("button")
  btn.setAttribute("data-shimu-command", "palette.open")
  doc.body.append(btn)

  const fired = []
  const unavailable = []
  doc.addEventListener("shimu:command", (e) => fired.push(e.detail.id))
  doc.addEventListener("shimu:command:unavailable", (e) => unavailable.push(e.detail.id))

  const prim = initPrimitives({ doc, platform: "Linux" })
  prim.commands.bind([
    { id: "palette.open", title: "Open Palette", keys: ["Mod+K"], action: { signal: "palette" } },
    { id: "admin.nuke", title: "Nuke", keys: ["Mod+Shift+X"], reserved: true },
  ])
  assert.equal(btn.getAttribute("aria-keyshortcuts"), "Control+K")

  doc.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { key: "k", code: "KeyK", ctrlKey: true }))
  assert.deepEqual(fired, ["palette.open"])
  assert.equal(prim.signals.get("palette").id, "palette.open")

  doc.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { key: "x", code: "KeyX", ctrlKey: true, shiftKey: true }))
  assert.deepEqual(unavailable, ["admin.nuke"])
  prim.dispose()
})

test("controller bridges events to signals and cleans up cleanly", () => {
  const { doc, win } = makeDoc()
  const ctrl = createController({
    outputs: [{ name: "ping", signal: "lastPing", event: "app:ping" }],
    events: [{ type: "click", output: "ping" }],
  }, { doc, win })
  let gotEvent = null
  doc.addEventListener("app:ping", (e) => { gotEvent = e.detail })
  doc.dispatchEvent(new Event("click"))
  assert.equal(gotEvent.type, "click")
  assert.equal(ctrl.signals.get("lastPing").type, "click")
  ctrl.dispose()
})
