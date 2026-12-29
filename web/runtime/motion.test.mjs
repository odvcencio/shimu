import test from "node:test"
import assert from "node:assert/strict"
import {
  easeLinear,
  easeInCubic,
  easeOutCubic,
  easeInOutCubic,
  easeByName,
  springStep,
  prefersReducedMotion,
  createMotionDriver,
} from "./motion.js"

function mockWin(reduced = false) {
  const listeners = new Map()
  const mm = {
    matches: reduced,
    addEventListener(type, fn) { listeners.set(type, fn) },
    removeEventListener(type) { listeners.delete(type) },
    setReduced(next) {
      this.matches = next
      listeners.get("change")?.({ matches: next })
    },
  }
  const scrollHandlers = new Set()
  const win = {
    innerHeight: 500,
    scrollY: 0,
    matchMedia: () => mm,
    addEventListener(type, fn) { if (type === "scroll") scrollHandlers.add(fn) },
    removeEventListener(type, fn) { if (type === "scroll") scrollHandlers.delete(fn) },
    scrollTo(y) {
      this.scrollY = y
      for (const fn of scrollHandlers) fn()
    },
  }
  const doc = {
    documentElement: {
      scrollHeight: 1500,
      style: {
        vars: new Map(),
        setProperty(k, v) { this.vars.set(k, v) },
        removeProperty(k) { this.vars.delete(k) },
      },
    },
  }
  return { win, doc, mm }
}

test("easing curves and spring stepping produce expected endpoints", () => {
  assert.equal(easeLinear(-0.5), 0)
  assert.equal(easeLinear(1.5), 1)
  assert.equal(easeInCubic(0), 0)
  assert.equal(easeInCubic(1), 1)
  assert.ok(easeInCubic(0.5) < 0.5)
  assert.ok(easeOutCubic(0.5) > 0.5)
  assert.equal(easeInOutCubic(0.5), 0.5)
  assert.equal(easeByName("out-cubic", 0), 0)
  assert.equal(easeByName("in-cubic", 1), 1)
  let s = { pos: 0, vel: 0, settled: false }
  for (let i = 0; i < 120; i++) s = springStep(s.pos, s.vel, 1, 180, 24, 1 / 60)
  assert.equal(s.pos, 1)
  assert.equal(s.settled, true)
})

test("motion driver coordinates HTML styles, CSS custom properties, and Scene3D uniforms", () => {
  const { win, doc } = mockWin(false)
  const el = {
    style: {
      vars: new Map(),
      opacity: "",
      setProperty(k, v) { this.vars.set(k, v) },
      removeProperty(k) { this.vars.delete(k) },
    },
  }
  const uniforms = []
  let completed = null
  const driver = createMotionDriver({
    win,
    doc,
    raf: () => 0,
    caf: () => {},
    onUniform: (nodeId, prop, value) => uniforms.push({ nodeId, prop, value }),
  })
  const id = driver.addTrack({
    id: "hero",
    from: 0,
    to: 1,
    duration: 100,
    ease: "linear",
    targets: [
      { kind: "style", element: el, prop: "opacity" },
      { kind: "css-var", element: el, prop: "--shimu-progress", unit: "" },
      { kind: "uniform", nodeId: "heroMesh", prop: "dissolve" },
    ],
    onComplete: (v) => { completed = v },
  })
  assert.equal(el.style.opacity, "0")
  driver.step(50)
  assert.equal(el.style.opacity, "0.5")
  assert.equal(el.style.vars.get("--shimu-progress"), "0.5")
  assert.equal(uniforms.at(-1).nodeId, "heroMesh")
  assert.equal(uniforms.at(-1).prop, "dissolve")
  assert.equal(uniforms.at(-1).value, 0.5)
  driver.seek(id, 1)
  assert.equal(el.style.opacity, "1")
  driver.step(60)
  assert.equal(completed, null) // already seeked to done
  driver.setCssVar(null, "--shimu-global", "42px")
  assert.equal(doc.documentElement.style.vars.get("--shimu-global"), "42px")
  driver.setCssVar(null, "--shimu-global", null)
  assert.equal(doc.documentElement.style.vars.has("--shimu-global"), false)
  driver.destroy()
})

test("reduced-motion settles active and newly added tracks immediately", () => {
  const { win, doc, mm } = mockWin(true)
  assert.equal(prefersReducedMotion(win), true)
  const el = {
    style: {
      vars: new Map(),
      transform: "",
      setProperty(k, v) { this.vars.set(k, v) },
    },
  }
  const uniforms = []
  let done = 0
  const driver = createMotionDriver({
    win,
    doc,
    raf: () => 0,
    caf: () => {},
    onUniform: (id, prop, val) => uniforms.push({ id, prop, val }),
  })
  driver.addTrack({
    from: 0,
    to: 100,
    duration: 400,
    targets: [
      { kind: "style", element: el, prop: "transform", format: v => `translateX(${v}px)` },
      { kind: "css-var", element: el, prop: "--shimu-x", unit: "px" },
      { kind: "uniform", nodeId: "card", prop: "x" },
    ],
    onComplete: () => { done++ },
  })
  assert.equal(el.style.transform, "translateX(100px)")
  assert.equal(el.style.vars.get("--shimu-x"), "100px")
  assert.equal(uniforms.at(-1).val, 100)
  assert.equal(done, 1)

  // Dynamically toggling reduced motion on settles in-flight tracks.
  mm.setReduced(false)
  assert.equal(driver.isReducedMotion(), false)
  driver.addTrack({
    id: "late",
    from: 0,
    to: 50,
    duration: 500,
    targets: [{ kind: "css-var", element: el, prop: "--shimu-x", unit: "px" }],
  })
  assert.equal(el.style.vars.get("--shimu-x"), "0px")
  mm.setReduced(true)
  assert.equal(el.style.vars.get("--shimu-x"), "50px")
  driver.destroy()
})

test("scroll binding maps scroll progress to CSS custom property and uniform", () => {
  const { win, doc } = mockWin(false)
  const el = { style: { vars: new Map(), setProperty(k, v) { this.vars.set(k, v) } } }
  const seen = []
  const driver = createMotionDriver({
    win,
    doc,
    raf: () => 0,
    caf: () => {},
    onUniform: (id, prop, v) => seen.push(v),
  })
  const unbind = driver.bindScroll({
    from: 0,
    to: 1,
    targets: [
      { kind: "css-var", element: el, prop: "--shimu-scroll" },
      { kind: "uniform", nodeId: "bg", prop: "u_scroll" },
    ],
  })
  assert.equal(el.style.vars.get("--shimu-scroll"), "0")
  win.scrollTo(500)
  assert.equal(el.style.vars.get("--shimu-scroll"), "0.5")
  assert.equal(seen.at(-1), 0.5)
  win.scrollTo(1000)
  assert.equal(el.style.vars.get("--shimu-scroll"), "1")
  unbind()
  driver.destroy()
})
