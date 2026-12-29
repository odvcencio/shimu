// The server opts in per response using web.nav.Headers. Links still work
// without JavaScript, and a full navigation handles every unsupported page.
export function navigation(win = window) {
  const { document: doc, history, location } = win
  const controller = new AbortController()
  const { signal } = controller
  const cache = new Map()
  const scroll = new Map()
  const previous = history.scrollRestoration
  let generation = 0
  let request
  let entry = 0
  let serial = 0
  let epoch = 0
  const state = () => ({ ...history.state, shimuEntry: entry })
  history.replaceState(state(), "", location.href)
  history.scrollRestoration = "manual"

  function sameOrigin(url) {
    return url.origin === location.origin && /^https?:$/.test(url.protocol) && !url.username && !url.password
  }

  function target(event) {
    const a = event.target.closest?.("a[data-shimu-link][href]")
    if (!a || a.hasAttribute("download") || a.target && a.target !== "_self" || a.relList?.contains("external")) return
    const url = new URL(a.href, location.href)
    if (!sameOrigin(url) || url.pathname + url.search === location.pathname + location.search) return
    return { url, prefetch: a.hasAttribute("data-shimu-prefetch") }
  }

  function forget() {
    epoch++
    for (const item of cache.values()) item.abort.abort()
    cache.clear()
  }

  async function read(url, abort) {
    const response = await win.fetch(url.href, {
      signal: abort.signal, credentials: "same-origin", mode: "same-origin", redirect: "error",
      headers: { "X-Shimu-Nav": "1", Accept: "text/html" }
    })
    const headers = response.headers
    if (!response.ok || headers.get("X-Shimu-Nav") !== "1") return
    const redirect = headers.get("X-Shimu-Redirect")
    if (redirect) {
      const to = new URL(redirect, url)
      return sameOrigin(to) ? { redirect: to.href } : undefined
    }
    if (!/^text\/html(?:;|$)/i.test(headers.get("Content-Type"))) return
    const text = await response.text()
    const parsed = new win.DOMParser().parseFromString(text, "text/html")
    const main = parsed.querySelector("main")
    if (!main || parsed.querySelector("script") || parsed.querySelectorAll("main").length !== 1) return
    const control = headers.get("Cache-Control") ?? ""
    const lifetime = Number(/\bmax-age=(\d+)/i.exec(control)?.[1] || 0) - Number(headers.get("Age") || 0)
    const reusable = /\bpublic\b/i.test(control) && !/no-store|no-cache|private/i.test(control)
      && !/\*/.test(headers.get("Vary") ?? "") && lifetime > 0
    return { main, title: parsed.title, expires: reusable ? Date.now() + Math.min(lifetime, 15) * 1000 : 0 }
  }

  function warm(event) {
    const link = target(event)
    if (!link?.prefetch || win.navigator?.connection?.saveData) return
    const key = link.url.href
    const old = cache.get(key)
    if (old && (!old.page || old.page.expires > Date.now())) return
    if (cache.size >= 8) {
      const first = cache.keys().next().value
      cache.get(first).abort.abort()
      cache.delete(first)
    }
    const item = { abort: new AbortController() }
    cache.set(key, item)
    item.promise = read(link.url, item.abort).catch(() => undefined).then(page => {
      if (cache.get(key) !== item) return
      if (!page?.expires) cache.delete(key)
      else item.page = page
      return item.page
    })
  }

  async function visit(url, back) {
    const id = ++generation
    request?.abort()
    const abort = request = new AbortController()
    const current = () => !signal.aborted && id === generation
    const fresh = epoch
    try {
      const warm = cache.get(url.href)
      let page = warm && await warm.promise
      if (!current()) return
      if (!page || page.expires <= Date.now() || epoch !== fresh) page = await read(url, abort)
      if (!current()) return
      const old = doc.querySelector("main")
      if (!page || page.redirect || !old || epoch !== fresh) {
        location.assign(page?.redirect || url.href)
        return
      }
      const swap = () => {
        if (!current()) return
        if (epoch !== fresh) {
          location.assign(url.href)
          return
        }
        if (back === undefined) {
          scroll.set(entry, [win.scrollX, win.scrollY])
          if (scroll.size > 128) scroll.delete(scroll.keys().next().value)
          entry = ++serial
          history.pushState(state(), "", url.href)
        } else entry = back
        old.replaceWith(page.main.cloneNode(true))
        if (page.title) doc.title = page.title
        const main = doc.querySelector("main")
        if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1")
        main.focus({ preventScroll: true })
        const anchor = url.hash && doc.getElementById(decodeURIComponent(url.hash.slice(1)))
        if (back === undefined && anchor) anchor.scrollIntoView()
        else win.scrollTo(...(scroll.get(entry) || [0, 0]))
        doc.dispatchEvent(new CustomEvent("shimu:navigated", { detail: { url: url.href } }))
      }
      if (doc.startViewTransition && !win.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
        await doc.startViewTransition(swap).updateCallbackDone
      } else swap()
    } catch {
      if (current()) location.assign(url.href)
    }
  }

  doc.addEventListener("pointerover", warm, { signal })
  doc.addEventListener("focusin", warm, { signal })
  doc.addEventListener("shimu:invalidate", forget, { signal })
  doc.addEventListener("submit", forget, { signal })
  doc.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    const link = target(event)
    if (!link) return
    event.preventDefault()
    visit(link.url)
  }, { signal })
  win.addEventListener("popstate", event => {
    if (Number.isInteger(event.state?.shimuEntry)) {
      scroll.set(entry, [win.scrollX, win.scrollY])
      visit(new URL(location.href), event.state.shimuEntry)
    } else {
      generation++
      request?.abort()
    }
  }, { signal })
  return () => {
    controller.abort()
    request?.abort()
    forget()
    history.scrollRestoration = previous
  }
}

if (typeof document !== "undefined" && document.querySelector("script[data-shimu-nav]")) navigation()
