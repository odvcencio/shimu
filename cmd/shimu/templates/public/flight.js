import { game } from "./game.js"

const el = id => document.getElementById(id)
const sky = el("sky")
const field = sky.parentElement
const launch = el("launch")
const pause = el("pause")
const restart = el("restart")
const pad = n => String(n).padStart(2, "0")
const motion = matchMedia("(prefers-reduced-motion: reduce)")
const recordKey = "airmail.best"
let best = 0
try { best = Number(localStorage.getItem(recordKey)) || 0 } catch {}

function place(node, x, y, angle) {
  node.style.transform = `translate(${100*x}cqw,${100*y}cqh) rotate(${angle}deg)`
}

async function mount() {
  const { instance } = await WebAssembly.instantiateStreaming(fetch("/client.wasm"))
  const count = instance.exports.Count()
  const letters = Array.from({ length: count }, (_, id) => {
    const node = el("letter").content.firstElementChild.cloneNode(true)
    el("letters").append(node)
    return { node, y: instance.exports.LetterY(id) }
  })
  el("goal").textContent = el("total").textContent = count
  let lastScore, lastTime

  function render(api, world, state) {
    const score = api.Score(world, 1)
    const seconds = api.Seconds(world, 1)
    const plane = el("plane")
    place(plane, api.PlaneX(), api.Height(world, 1), api.Speed(world, 1) * 2400 - 3)
    for (let i = 0; i < count; i++) {
      const x = api.LetterX(world, 1, i)
      const { node, y } = letters[i]
      const hidden = x < -.09 || x > 1.09 || (state === "ready" && x > 1)
      node.toggleAttribute("hidden", hidden)
      if (!hidden) place(node, x, y, i % 2 === 0 ? -11 : 9)
    }
    if (score !== lastScore) {
      if (score > lastScore && !motion.matches) {
        el("score").animate([{ color: "#ffad00", transform: "scale(1.22)" }, {}], 320)
        plane.querySelector("img").animate([{ filter: "drop-shadow(0 0 12px #fff9ba) brightness(1.45)" }, {}], 350)
      }
      el("score").textContent = pad(score)
      lastScore = score
    }
    if (seconds !== lastTime) {
      el("time").textContent = Math.floor(seconds / 60) + ":" + pad(seconds % 60)
      lastTime = seconds
    }
    if (field.dataset.state === state) return
    field.dataset.state = state
    pause.disabled = state !== "playing"
    restart.disabled = state === "ready"
    launch.disabled = false
    const finished = state === "finished"
    const paused = state === "paused"
    if (finished && score > best) {
      best = score
      try { localStorage.setItem(recordKey, best) } catch {}
    }
    el("best").textContent = best ? pad(best) : "—"
    el("status").textContent = paused ? "Flight paused" : finished ?
      (score === count ? "Perfect flight! " : "Flight complete! ") + score + " of " + count + " letters" : ""
    launch.querySelector("span").textContent = paused ? "Resume flight" : finished ? "Fly again" : "Start flight"
    if (finished || paused) launch.focus({ preventScroll: true })
  }

  const flight = game({ instance, target: sky, render })
  launch.addEventListener("click", () => flight.state === "paused" ? flight.resume() : flight.start(), { signal: flight.signal })
  pause.addEventListener("click", flight.pause, { signal: flight.signal })
  restart.addEventListener("click", flight.start, { signal: flight.signal })
}

mount().catch(error => {
  console.error(error)
  field.dataset.state = "error"
  el("status").textContent = "Couldn’t load the flight. Check WebAssembly support and reload."
})
