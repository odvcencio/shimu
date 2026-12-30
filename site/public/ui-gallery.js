// Minimal progressive-enhancement glue for /ui (Shimu UI Design System Gallery).
// Zero JS is shipped on reading routes (/, /docs/*).
import { initShimuUI } from "/ui.js";

initShimuUI(document);

const root = document.documentElement;
const themeLabel = document.getElementById("ui-active-theme");
const modeLabel = document.getElementById("ui-active-mode");
const densityLabel = document.getElementById("ui-active-density");

const setActive = (groupSel, attr, val) => {
  for (const btn of document.querySelectorAll(groupSel)) {
    const on = btn.getAttribute(attr) === val;
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.classList.toggle("is-active", on);
  }
};

for (const btn of document.querySelectorAll("[data-ui-theme-pick]")) {
  btn.addEventListener("click", () => {
    const t = btn.getAttribute("data-ui-theme-pick") || "zinc";
    root.setAttribute("data-theme", t);
    setActive("[data-ui-theme-pick]", "data-ui-theme-pick", t);
    if (themeLabel) themeLabel.textContent = t;
  });
}

for (const btn of document.querySelectorAll("[data-ui-mode-pick]")) {
  btn.addEventListener("click", () => {
    const m = btn.getAttribute("data-ui-mode-pick") || "dark";
    root.setAttribute("data-mode", m);
    root.classList.toggle("dark", m === "dark");
    setActive("[data-ui-mode-pick]", "data-ui-mode-pick", m);
    if (modeLabel) modeLabel.textContent = m;
  });
}

for (const btn of document.querySelectorAll("[data-ui-density-pick]")) {
  btn.addEventListener("click", () => {
    const d = btn.getAttribute("data-ui-density-pick") || "default";
    root.setAttribute("data-density", d);
    setActive("[data-ui-density-pick]", "data-ui-density-pick", d);
    if (densityLabel) densityLabel.textContent = d;
  });
}

for (const btn of document.querySelectorAll("[data-copy-cmd]")) {
  btn.addEventListener("click", async () => {
    const cmd = btn.getAttribute("data-copy-cmd") || "";
    try {
      await navigator.clipboard.writeText(cmd);
      const orig = btn.textContent;
      btn.textContent = "Copied";
      setTimeout(() => { btn.textContent = orig; }, 1200);
    } catch {
      btn.textContent = cmd;
    }
  });
}
