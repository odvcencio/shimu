import test from "node:test";
import assert from "node:assert/strict";
import { fuzzyMatch, nextTheme, initShimuUI } from "./ui.js";

function makeClassList() {
  const set = new Set();
  return {
    add(c) { set.add(c); },
    remove(c) { set.delete(c); },
    contains(c) { return set.has(c); },
  };
}

function makeEl(tag, attrs = {}) {
  const listeners = new Map();
  const children = [];
  const styles = new Map();
  const attrMap = new Map(Object.entries(attrs));
  const el = {
    tagName: tag.toUpperCase(),
    className: "",
    textContent: "",
    value: "",
    hidden: attrMap.has("hidden"),
    open: attrMap.has("open"),
    classList: makeClassList(),
    style: { setProperty(k, v) { styles.set(k, v); }, getPropertyValue(k) { return styles.get(k) ?? ""; } },
    children,
    parent: null,
    focused: false,
    removed: false,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatch(type, ev = {}) {
      ev.target = ev.target ?? el;
      ev.preventDefault = ev.preventDefault ?? (() => { ev.defaultPrevented = true; });
      for (const fn of listeners.get(type) ?? []) fn(ev);
    },
    getAttribute(k) { return attrMap.has(k) ? String(attrMap.get(k)) : null; },
    setAttribute(k, v) { attrMap.set(k, String(v)); if (k === "open") el.open = true; },
    removeAttribute(k) { attrMap.delete(k); if (k === "open") el.open = false; },
    appendChild(child) { child.parent = el; children.push(child); return child; },
    remove() { el.removed = true; if (el.parent) el.parent.children = el.parent.children.filter((c) => c !== el); },
    focus() { el.focused = true; if (globalThis.document) globalThis.document.activeElement = el; },
    showModal() { el.open = true; },
    close() { el.open = false; },
    closest(sel) {
      if (sel === ".shimu-toast" && el.className.includes("shimu-toast")) return el;
      return el.parent ? el.parent.closest(sel) : null;
    },
    querySelectorAll(sel) { return matchSelectorAll(el, sel); },
    querySelector(sel) { return matchSelectorAll(el, sel)[0] ?? null; },
  };
  return el;
}

function matchesSimple(el, sel) {
  for (const part of sel.split(",")) {
    const p = part.trim();
    if (!p) continue;
    if (p.startsWith(".")) {
      if (el.className.split(/\s+/).includes(p.slice(1))) return true;
      continue;
    }
    const cleaned = p.replace(/:not\([^)]+\)/g, "");
    const attrRe = /\[([^\]=]+)(?:="([^"]*)")?\]/g;
    let tagPart = cleaned.replace(attrRe, "");
    if (tagPart && el.tagName !== tagPart.toUpperCase()) continue;
    let ok = true;
    for (const m of cleaned.matchAll(attrRe)) {
      const actual = el.getAttribute(m[1]);
      if (m[2] !== undefined) {
        if (actual !== m[2]) { ok = false; break; }
      } else if (actual === null) {
        ok = false; break;
      }
    }
    if (ok) return true;
  }
  return false;
}

function matchSelectorAll(root, sel) {
  const out = [];
  const walk = (node) => {
    for (const ch of node.children) {
      if (matchesSimple(ch, sel)) out.push(ch);
      walk(ch);
    }
  };
  walk(root);
  return out;
}

function setupMockDoc() {
  const docEl = makeEl("html");
  docEl.setAttribute("data-theme", "light");
  const docListeners = new Map();
  const byId = new Map();
  const root = makeEl("body");
  const register = (el) => {
    const id = el.getAttribute("id");
    if (id) byId.set(id, el);
    for (const c of el.children) register(c);
  };
  const doc = {
    documentElement: docEl,
    activeElement: null,
    createElement: (tag) => makeEl(tag),
    getElementById: (id) => byId.get(id) ?? null,
    querySelectorAll: (sel) => matchSelectorAll(root, sel),
    querySelector: (sel) => matchSelectorAll(root, sel)[0] ?? null,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatch(type, ev = {}) {
      ev.preventDefault = ev.preventDefault ?? (() => { ev.defaultPrevented = true; });
      for (const fn of docListeners.get(type) ?? []) fn(ev);
    },
    register,
    root,
  };
  globalThis.document = doc;
  const store = new Map();
  globalThis.localStorage = { setItem: (k, v) => store.set(k, v), getItem: (k) => store.get(k) };
  Object.defineProperty(globalThis, "navigator", {
    value: { clipboard: { text: "", writeText(t) { this.text = t; return Promise.resolve(); } } },
    configurable: true,
  });
  return { doc, root, store, docEl };
}

test("fuzzyMatch handles empty, substring, and subsequence queries", () => {
  assert.equal(fuzzyMatch("", "Anything"), true);
  assert.equal(fuzzyMatch("dlg", "Open Dialog"), true);
  assert.equal(fuzzyMatch("cal", "Monthly Calendar"), true);
  assert.equal(fuzzyMatch("zzz", "Monthly Calendar"), false);
});

test("nextTheme cycles light -> dark -> system -> light", () => {
  assert.equal(nextTheme("light"), "dark");
  assert.equal(nextTheme("dark"), "system");
  assert.equal(nextTheme("system"), "light");
});

test("dialog opens via trigger, closes via Escape, and restores focus", () => {
  const { doc, root } = setupMockDoc();
  const trigger = makeEl("button", { "data-shimu-open": "dlg1" });
  const dlg = makeEl("dialog", { id: "dlg1", "data-shimu-ui": "dialog" });
  const input = makeEl("input");
  dlg.appendChild(input);
  root.appendChild(trigger);
  root.appendChild(dlg);
  doc.register(root);

  assert.equal(initShimuUI(root), true);
  doc.activeElement = trigger;
  trigger.dispatch("click");
  assert.equal(dlg.open, true);
  assert.equal(input.focused, true);

  dlg.dispatch("keydown", { key: "Escape" });
  assert.equal(dlg.open, false);
  assert.equal(trigger.focused, true);
});

test("tabs switch panels and aria-selected on click and arrow keys", () => {
  const { doc, root } = setupMockDoc();
  const tabs = makeEl("div", { "data-shimu-ui": "tabs" });
  const list = makeEl("div", { role: "tablist" });
  const t1 = makeEl("button", { role: "tab", "data-tab-target": "a", "aria-selected": "true", tabindex: "0" });
  const t2 = makeEl("button", { role: "tab", "data-tab-target": "b", "aria-selected": "false", tabindex: "-1" });
  const p1 = makeEl("div", { role: "tabpanel", "data-tab-panel": "a" });
  const p2 = makeEl("div", { role: "tabpanel", "data-tab-panel": "b", hidden: "" });
  list.appendChild(t1); list.appendChild(t2);
  tabs.appendChild(list); tabs.appendChild(p1); tabs.appendChild(p2);
  root.appendChild(tabs);
  doc.register(root);

  initShimuUI(root);
  t2.dispatch("click");
  assert.equal(t2.getAttribute("aria-selected"), "true");
  assert.equal(p1.hidden, true);
  assert.equal(p2.hidden, false);

  list.dispatch("keydown", { target: t2, key: "ArrowRight" });
  assert.equal(t1.getAttribute("aria-selected"), "true");
  assert.equal(p1.hidden, false);
});

test("command palette opens on Mod+K and filters options", () => {
  const { doc, root } = setupMockDoc();
  const pal = makeEl("dialog", { id: "cmdk", "data-shimu-command": "cmdk", "data-shimu-ui": "command" });
  const input = makeEl("input", { "data-shimu-command-input": "cmdk" });
  const opt1 = makeEl("li", { role: "option", "data-command-keywords": "settings" });
  opt1.textContent = "Preferences";
  const opt2 = makeEl("li", { role: "option", "data-command-keywords": "logout" });
  opt2.textContent = "Sign Out";
  pal.appendChild(input); pal.appendChild(opt1); pal.appendChild(opt2);
  root.appendChild(pal);
  doc.register(root);

  initShimuUI(root);
  doc.dispatch("keydown", { key: "k", ctrlKey: true });
  assert.equal(pal.open, true);

  input.value = "pref";
  input.dispatch("input");
  assert.equal(opt1.hidden, false);
  assert.equal(opt2.hidden, true);
});

test("toast host creates accessible toasts and caps stack at 3", () => {
  const { doc, root } = setupMockDoc();
  const host = makeEl("section", { "data-shimu-toast-host": "th" });
  root.appendChild(host);
  doc.register(root);

  initShimuUI(root);
  for (let i = 1; i <= 4; i += 1) {
    host.dispatch("shimu:toast", { detail: { title: "T" + i, message: "Msg " + i, tone: i === 4 ? "error" : "info" } });
  }
  assert.equal(host.children.length, 3);
  assert.equal(host.children[2].getAttribute("role"), "alert");
});

test("copy button, theme toggle, input OTP, and split pane keyboard resize work", () => {
  const { doc, root, store, docEl } = setupMockDoc();
  const copyBtn = makeEl("button", { "data-shimu-copy": "shimu-123" });
  const themeBtn = makeEl("button", { "data-shimu-theme-toggle": "" });
  const otp = makeEl("div", { "data-shimu-ui": "otp" });
  const o1 = makeEl("input"); const o2 = makeEl("input"); const o3 = makeEl("input");
  otp.appendChild(o1); otp.appendChild(o2); otp.appendChild(o3);
  const split = makeEl("div", { "data-shimu-ui": "split-pane" });
  const handle = makeEl("div", { role: "separator", "aria-valuenow": "50", "aria-valuemin": "20", "aria-valuemax": "80" });
  split.appendChild(handle);
  root.appendChild(copyBtn); root.appendChild(themeBtn); root.appendChild(otp); root.appendChild(split);
  doc.register(root);

  initShimuUI(root);
  copyBtn.dispatch("click");
  assert.equal(globalThis.navigator.clipboard.text, "shimu-123");
  assert.equal(copyBtn.getAttribute("data-copied"), "true");

  themeBtn.dispatch("click");
  assert.equal(docEl.getAttribute("data-theme"), "dark");
  assert.equal(themeBtn.getAttribute("data-theme-state"), "dark");
  assert.equal(store.get("shimu-theme"), "dark");
  themeBtn.dispatch("click");
  assert.equal(docEl.getAttribute("data-theme"), null);
  assert.equal(themeBtn.getAttribute("data-theme-state"), "system");
  assert.equal(store.get("shimu-theme"), "system");
  themeBtn.dispatch("click");
  assert.equal(docEl.getAttribute("data-theme"), "light");
  assert.equal(themeBtn.getAttribute("data-theme-state"), "light");
  assert.equal(store.get("shimu-theme"), "light");

  o1.dispatch("paste", { clipboardData: { getData: () => "789" } });
  assert.equal(o1.value, "7");
  assert.equal(o2.value, "8");
  assert.equal(o3.value, "9");

  handle.dispatch("keydown", { key: "ArrowRight", shiftKey: true });
  assert.equal(handle.getAttribute("aria-valuenow"), "60");
});

test("dropdown menu toggles checkbox/radio items and treeview expands with arrows", () => {
  const { doc, root } = setupMockDoc();
  const menu = makeEl("div", { "data-shimu-ui": "menu" });
  const trig = makeEl("button", { "data-shimu-menu-trigger": "m1", "aria-expanded": "false" });
  const list = makeEl("ul", { id: "m1", role: "menu", hidden: "" });
  const chk = makeEl("button", { role: "menuitemcheckbox", "aria-checked": "false" });
  const rad1 = makeEl("button", { role: "menuitemradio", "aria-checked": "true" });
  const rad2 = makeEl("button", { role: "menuitemradio", "aria-checked": "false" });
  list.appendChild(chk); list.appendChild(rad1); list.appendChild(rad2);
  menu.appendChild(trig); menu.appendChild(list);

  const tree = makeEl("ul", { role: "tree", "data-shimu-ui": "treeview" });
  const n1 = makeEl("li", { role: "treeitem", "aria-expanded": "false", tabindex: "0" });
  const n2 = makeEl("li", { role: "treeitem", tabindex: "-1" });
  tree.appendChild(n1); tree.appendChild(n2);
  root.appendChild(menu); root.appendChild(tree);
  doc.register(root);

  initShimuUI(root);
  trig.dispatch("click");
  assert.equal(list.hidden, false);
  assert.equal(trig.getAttribute("aria-expanded"), "true");
  chk.dispatch("click");
  assert.equal(chk.getAttribute("aria-checked"), "true");
  rad2.dispatch("click");
  assert.equal(rad1.getAttribute("aria-checked"), "false");
  assert.equal(rad2.getAttribute("aria-checked"), "true");
  list.dispatch("keydown", { key: "Escape" });
  assert.equal(list.hidden, true);

  tree.dispatch("keydown", { target: n1, key: "ArrowRight" });
  assert.equal(n1.getAttribute("aria-expanded"), "true");
  tree.dispatch("keydown", { target: n1, key: "ArrowDown" });
  assert.equal(n2.focused, true);
});
