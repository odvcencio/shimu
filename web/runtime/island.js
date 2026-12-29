// A subscription gets an immediate snapshot. Dispose it when its owner leaves.
export function signal(initial) {
  let value = initial
  const listeners = new Set()
  return {
    get: () => value,
    set(next) {
      if (Object.is(value, next)) return
      value = next
      for (const fn of [...listeners]) fn(next)
    },
    subscribe(fn) {
      fn(value)
      listeners.add(fn)
      return () => listeners.delete(fn)
    }
  }
}

const mounted = new WeakMap()

export function unmount(root) {
  mounted.get(root)?.()
}

export function mount(root, setup) {
  unmount(root)
  const controller = new AbortController()
  const cleanups = []
  function own(fn) {
    if (controller.signal.aborted) fn()
    else cleanups.push(fn)
  }
  function listen(target, type, fn, options) {
    target.addEventListener(type, fn, { ...options, signal: controller.signal })
  }
  function dispose() {
    if (controller.signal.aborted) return
    mounted.delete(root)
    controller.abort()
    const failures = []
    for (const fn of cleanups.reverse()) {
      try { fn() } catch (err) { failures.push(err) }
    }
    if (failures.length) throw new AggregateError(failures, "Island teardown")
  }
  mounted.set(root, dispose)
  try {
    const cleanup = setup({ root, listen, own, signal: controller.signal })
    if (cleanup) own(cleanup)
    return dispose
  } catch (error) {
    dispose()
    throw error
  }
}

// Keep node identity across reorders. The list owns all children of root.
export function keyed(root, create, update) {
  let nodes = new Map()
  return (items, key = item => item.id) => {
    const ids = items.map(key)
    if (new Set(ids).size !== ids.length) throw new Error("Duplicate list key")
    const next = new Map()
    let cursor = root.firstChild
    items.forEach((item, i) => {
      const id = ids[i]
      const node = nodes.get(id) ?? create(item)
      update(node, item)
      if (cursor !== node) root.insertBefore(node, cursor)
      cursor = node.nextSibling
      next.set(id, node)
    })
    while (cursor) {
      const stale = cursor
      cursor = cursor.nextSibling
      stale.remove()
    }
    nodes = next
  }
}
