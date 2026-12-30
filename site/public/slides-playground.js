// Minimal progressive-enhancement glue for /slides (Shimu Slides Playground).
// Mounts the compiled slides/browser/deck.mjs runtime on the SSR deck.
import { mountDeck } from "/deck.mjs";

const deckEl = document.querySelector(".deck");
if (deckEl) {
  mountDeck(deckEl);
  const slides = Array.from(deckEl.querySelectorAll(".slide"));
  const counter = document.getElementById("slides-counter");
  const prevBtn = document.getElementById("slides-prev");
  const nextBtn = document.getElementById("slides-next");
  const progress = deckEl.querySelector(".slides-progress");
  let idx = Math.max(0, slides.findIndex((s) => s.classList.contains("deck-active")));

  const show = (next) => {
    if (slides.length === 0) return;
    idx = Math.max(0, Math.min(slides.length - 1, next));
    slides.forEach((s, i) => {
      s.classList.toggle("deck-active", i === idx);
      s.setAttribute("aria-hidden", i === idx ? "false" : "true");
    });
    if (counter) counter.textContent = `${idx + 1} / ${slides.length}`;
    if (progress) progress.style.width = `${((idx + 1) / slides.length) * 100}%`;
  };

  if (prevBtn) prevBtn.addEventListener("click", () => show(idx - 1));
  if (nextBtn) nextBtn.addEventListener("click", () => show(idx + 1));

  for (const btn of document.querySelectorAll("[data-slides-theme]")) {
    btn.addEventListener("click", () => {
      const t = btn.getAttribute("data-slides-theme") || "aurora";
      deckEl.setAttribute("data-theme", t);
      document.querySelectorAll("[data-slides-theme]").forEach((b) => {
        b.classList.toggle("is-active", b === btn);
      });
    });
  }

  show(idx);
}
