import { applyKdb } from "./_shimu/kdb/kdb.js"

const get = id => document.getElementById(id)
const names = ["", "TEXT", "ATTR", "PROP", "CLASS", "STYLE", "HTML", "REMOVE", "APPEND_TEXT", "SIGNAL", "MORPH_LIST"]
const hex = (n, size) => n.toString(16).padStart(size, "0")
const removable = document.querySelector('[data-kdb="removable"]')
const anchor = document.createComment("removable")
removable.before(anchor)
const box = document.querySelector('[data-kdb="htmlbox"]')
const original = box.cloneNode(true)
const templates = new Set([
  "<strong>Andromeda</strong> &middot; <em>zeta</em>",
  "<strong>Shimu</strong> &middot; <em>0-import WASM</em>"
])
const module = await WebAssembly.compile(await (await fetch("/kdb_demo.wasm")).arrayBuffer())
const wasm = (await WebAssembly.instantiate(module, {})).exports
get("kdb-imports").textContent = WebAssembly.Module.imports(module).length

function run(action) {
  if (action === 0) {
    anchor.after(removable)
    box.replaceChildren(...original.cloneNode(true).childNodes)
  }
  const length = wasm.kdb_emit(action)
  const bytes = Uint8Array.from({ length }, (_, i) => wasm.kdb_byte(i))
  const ops = []
  const result = applyKdb(bytes, document, {
    sanitize: value => templates.has(value) ? value : "",
    onSignal(id, key, value, el) { el.textContent = value },
    onOp(op, id, key, value) {
      ops.push(names[op] + " #" + hex(id, 8) + " " + key + "=" + JSON.stringify(value))
    }
  })
  if (!result) throw new Error("Invalid KDB frame")
  get("kdb-bytes").textContent = length + " B"
  get("kdb-ops").textContent = ops.length
  get("kdb-rev").textContent = result.rev ?? "none"
  get("kdb-hex").textContent = [...bytes].map(x => hex(x, 2)).join(" ")
  get("kdb-log-ops").textContent = ops.join("\n")
}
for (const button of document.querySelectorAll("[data-kdb-act]")) {
  button.addEventListener("click", () => run(Number(button.dataset.kdbAct)))
}
run(0)
