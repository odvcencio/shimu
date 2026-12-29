import { mount, signal } from "./island.js"
import { focusRow } from "./focus.js"

const chart = document.querySelector(".atlas")
mount(chart, scope => {
  const { listen, own } = scope
  const controls = chart.querySelector(".toggles")
  for (const button of controls.querySelectorAll("button")) {
    const visible = signal(true)
    own(visible.subscribe(on => {
      button.setAttribute("aria-pressed", String(on))
      chart.classList.toggle("no-" + button.dataset.layer, !on)
    }))
    listen(button, "click", () => visible.set(!visible.get()))
  }
  controls.hidden = false
  focusRow(scope, controls)
  return () => { controls.hidden = true }
})
