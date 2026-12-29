// The island owns a stable row of buttons. Leave native Tab behavior in
// place until the Kuda module is ready, including when WebAssembly is off.
export async function focusRow({ root, listen, own, signal }, row, url = "/client.wasm") {
  let rules
  try {
    const { instance } = await WebAssembly.instantiateStreaming(fetch(url, { signal }))
    rules = instance.exports
  } catch {
    return false
  }
  if (signal.aborted || !rules.InRow || !rules.Walk || !rules.PadPress) return false

  const doc = root.ownerDocument
  const win = doc.defaultView
  const buttons = [...row.querySelectorAll("button")]
  const original = buttons.map(button => button.getAttribute("tabindex"))
  const role = row.getAttribute("role")
  const visible = node => !node.matches(":disabled, [aria-disabled=true]") &&
    !node.closest("[inert], [hidden]") && node.getClientRects().length > 0 &&
    win.getComputedStyle(node).visibility === "visible"
  const restore = (node, key, value) => value == null ? node.removeAttribute(key) : node.setAttribute(key, value)
  function select(target) {
    const enabled = buttons.filter(visible)
    const stop = enabled.includes(target) ? target : enabled[0]
    for (const button of buttons) button.tabIndex = button === stop ? 0 : -1
  }
  row.setAttribute("role", "toolbar")
  select(doc.activeElement)
  own(() => {
    restore(row, "role", role)
    buttons.forEach((button, i) => restore(button, "tabindex", original[i]))
  })
  listen(row, "focusin", event => select(event.target))
  const observer = new win.MutationObserver(() => select(doc.activeElement))
  observer.observe(row, { subtree: true, attributeFilter: ["disabled", "hidden", "inert", "aria-disabled"] })
  own(() => observer.disconnect())

  function sideways(dir) {
    const enabled = buttons.filter(visible)
    const next = rules.InRow(enabled.length, enabled.indexOf(doc.activeElement), dir)
    if (next < 0) return false
    enabled[next].focus()
    return true
  }
  listen(row, "keydown", event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const dir = { ArrowLeft: 5, ArrowRight: 6 }[event.key]
    if (dir && sideways(dir)) event.preventDefault()
    if (event.key === "Home" || event.key === "End") {
      const enabled = buttons.filter(visible)
      enabled.at(event.key === "Home" ? 0 : -1)?.focus()
      event.preventDefault()
    }
  })

  // Poll only while a standard controller is connected and this page is
  // active. Sample once on resume so a held A cannot activate a new page.
  let frame, previous, index
  function pause() {
    win.cancelAnimationFrame(frame)
    frame = previous = index = undefined
  }
  function poll() {
    frame = undefined
    if (signal.aborted || doc.hidden || !doc.hasFocus()) return
    let pad
    try {
      pad = [...win.navigator.getGamepads()].find(p => p?.connected && p.mapping === "standard")
    } catch {
      return // Gamepad API unavailable or blocked by the embedding page.
    }
    if (!pad) return pause()
    let mask = 0
    for (const i of [0, 12, 13, 14, 15]) if (pad.buttons[i]?.pressed) mask |= 1 << i
    const action = rules.PadPress(index === pad.index ? previous : mask, mask)
    previous = mask
    index = pad.index
    frame = win.requestAnimationFrame(poll)
    if (!action) return
    const active = doc.activeElement
    if (active !== doc.body && !root.contains(active)) return
    if (sideways(action)) return
    const stops = [...root.querySelectorAll("button, a[href]")].filter(el => el.tabIndex >= 0 && visible(el))
    const at = stops.indexOf(active)
    if (active !== doc.body && at < 0) return
    if (action === 7) {
      stops[at]?.click()
    } else {
      stops[rules.Walk(stops.length, at, action, false)]?.focus()
    }
  }
  if (win.navigator.getGamepads) {
    const resume = () => { if (frame === undefined) poll() }
    listen(win, "gamepadconnected", resume)
    listen(win, "blur", pause)
    listen(win, "focus", resume)
    listen(doc, "visibilitychange", () => doc.hidden ? pause() : resume())
    own(pause)
    resume()
  }
  return true
}
