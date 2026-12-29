import assert from "node:assert/strict"
import test from "node:test"
import { setImmediate } from "node:timers/promises"
import { navigation } from "./navigation.js"

function response(body, control = "public, max-age=60", extra = {}) {
  return new Response(body, { headers: { "X-Shimu-Nav": "1", "Content-Type": "text/html", "Cache-Control": control, ...extra } })
}

function browser(fetch) {
  const win = new EventTarget()
  const doc = win.document = new EventTarget()
  let main
  function element(value) {
    return {
      value, hasAttribute: () => false, setAttribute() {}, focus() {},
      cloneNode: () => element(value), replaceWith(next) { main = next }
    }
  }
  main = element("home")
  doc.querySelector = () => main
  win.DOMParser = class {
    parseFromString(text) {
      return { title: text, querySelector: name => name === "main" ? element(text) : null, querySelectorAll: () => [element(text)] }
    }
  }
  win.fetch = fetch
  win.location = new URL("https://app.test/home")
  win.location.assign = url => { win.fallback = url }
  win.history = {
    scrollRestoration: "auto", state: { keep: 4 },
    replaceState(state) { this.state = state },
    pushState(state, _, href) { this.state = state; win.location.href = href }
  }
  win.scrollX = 0
  win.scrollY = 80
  win.scrollTo = (x, y) => { win.scrollX = x; win.scrollY = y }
  win.link = (href, type = "click", button = 0) => {
    doc.closest = () => ({ href, hasAttribute: key => key === "data-shimu-prefetch" })
    const event = Object.assign(new Event(type, { cancelable: true }), { button })
    doc.dispatchEvent(event)
    return event.defaultPrevented
  }
  win.dispose = navigation(win)
  return win
}

test("public prefetch is reused and back restores scroll and focusable content", async () => {
  const paths = []
  const win = browser((url, options) => {
    assert.equal(options.headers["X-Shimu-Nav"], "1")
    paths.push(url)
    return response(new URL(url).pathname)
  })
  let transitions = 0
  win.document.startViewTransition = fn => ({ updateCallbackDone: Promise.resolve().then(() => { transitions++; fn() }) })
  win.link("/news", "pointerover")
  win.link("/news", "focusin")
  assert.ok(win.link("/news"))
  await setImmediate()
  assert.equal(paths.length, 1)
  assert.equal(win.scrollY, 0)
  assert.equal(win.history.state.keep, 4)
  assert.equal(win.document.querySelector("main").value, "/news")
  win.location.pathname = "/home"
  win.dispatchEvent(Object.assign(new Event("popstate"), { state: { shimuEntry: 0 } }))
  await setImmediate()
  assert.equal(win.scrollY, 80)
  assert.equal(transitions, 2)
  win.dispose()
  assert.equal(win.history.scrollRestoration, "auto")
  assert.equal(win.link("/unmanaged"), false)
})

test("mutations discard warm pages and private replies are never reused", async () => {
  let reads = 0
  const win = browser(url => response("visit " + ++reads, url.endsWith("me") ? "private, no-store" : "public, max-age=30"))
  win.link("/team", "focusin")
  await setImmediate()
  win.document.dispatchEvent(new Event("shimu:invalidate"))
  win.link("/team")
  await setImmediate()
  assert.equal(win.document.title, "visit 2")
  win.link("/me", "pointerover")
  await setImmediate()
  win.link("/me")
  await setImmediate()
  assert.equal(win.document.title, "visit 4")
  win.dispose()
})

test("a superseded response cannot overwrite a newer page and normal links stay native", async () => {
  let finish
  const win = browser(url => url.endsWith("slow") ? new Promise(resolve => { finish = resolve }) : response("fast"))
  assert.equal(win.link("https://other.test/"), false)
  assert.equal(win.link("#fragment"), false)
  assert.equal(win.link("/tab", "click", 1), false)
  win.link("/slow")
  win.link("/fast")
  await setImmediate()
  finish(response("late"))
  await setImmediate()
  assert.equal(win.document.title, "fast")
  assert.equal(win.location.pathname, "/fast")
  assert.equal(win.fallback, undefined)
  win.dispose()
})

test("unsupported and external redirects fall back to the requested URL", async () => {
  const win = browser(url => url.endsWith("/a") ? new Response("full") : response("redirect", "private", {
    "X-Shimu-Redirect": url.endsWith("/b") ? "https://elsewhere.test/" : "/login"
  }))
  win.link("/a")
  await setImmediate()
  assert.equal(win.fallback, "https://app.test/a")
  win.link("/b")
  await setImmediate()
  assert.equal(win.fallback, "https://app.test/b")
  win.link("/c")
  await setImmediate()
  assert.equal(win.fallback, "https://app.test/login")
  win.dispose()
})
