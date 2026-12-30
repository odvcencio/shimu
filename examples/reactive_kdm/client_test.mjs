// E2E Node test for the generated compact browser/island_gen.kd -> island.js bundle.
// Usage: node examples/reactive_kdm/client_test.mjs <island.js> <kdb_base64_for_val_5>
import { pathToFileURL } from "node:url";

const islandPath = process.argv[2];
const kdbB64 = process.argv[3];
if (!islandPath || !kdbB64) {
  throw new Error("usage: client_test.mjs <island.js> <kdb_b64>");
}

const mod = await import(pathToFileURL(islandPath).href);
if (typeof mod.createReactiveClient !== "function" || typeof mod.applyKdb !== "function") {
  throw new Error("missing expected exports createReactiveClient/applyKdb");
}

function makeEl(kdb, text) {
  return {
    dataset: { kdb },
    textContent: text,
    attrs: new Map(),
    setAttribute(k, v) { this.attrs.set(k, v); },
    classList: { add() {}, remove() {} },
    style: { setProperty() {} },
  };
}

const nodes = [
  makeEl("tasks_total", "2"),
  makeEl("open_count", "2"),
  makeEl("parity", "even"),
];
const root = {
  querySelectorAll(sel) {
    return sel === "[data-kdb]" ? nodes : [];
  },
};

const getVal = (name) => nodes.find((n) => n.dataset.kdb === name)?.textContent;

// 1. Verify 403 unauthorized / missing-CSRF triggers optimistic preview then automatic rollback.
let sawOptimisticDuringFetch = false;
const clientRollback = mod.createReactiveClient({
  root,
  csrf: "",
  fetch: async (_url, _opts) => {
    sawOptimisticDuringFetch = getVal("tasks_total") === "99";
    return { ok: false, status: 403, json: async () => ({ ok: false, error: "csrf_invalid" }) };
  },
});

const failRes = await clientRollback.submitAction("create_task", "99", {});
if (!sawOptimisticDuringFetch) {
  throw new Error("expected immediate optimistic preview before fetch resolved");
}
if (failRes.ok !== false || failRes.status !== 403 || failRes.rolledBack !== true) {
  throw new Error("expected rolledBack=true on 403: " + JSON.stringify(failRes));
}
if (getVal("tasks_total") !== "2") {
  throw new Error("expected rollback to restore tasks_total=2, got " + getVal("tasks_total"));
}
if (!clientRollback.state().rolledBack || clientRollback.state().lastStatus !== 403) {
  throw new Error("unexpected client state after rollback: " + JSON.stringify(clientRollback.state()));
}

// 2. Verify 200 OK reconciles real server-emitted KDB1 binary patch frame across query + derived nodes.
let sawOptimisticOk = false;
const clientOk = mod.createReactiveClient({
  root,
  csrf: "valid-token",
  fetch: async (_url, _opts) => {
    sawOptimisticOk = getVal("tasks_total") === "5";
    return {
      ok: true,
      status: 200,
      json: async () => ({ ok: true, revision: 2, kdb_b64: kdbB64 }),
    };
  },
});

const okRes = await clientOk.submitAction("create_task", "5", { role: "editor" });
if (!sawOptimisticOk) {
  throw new Error("expected optimistic preview on authorized submit");
}
if (okRes.ok !== true || okRes.rolledBack !== false || okRes.rev < 1) {
  throw new Error("expected reconciled ok result: " + JSON.stringify(okRes));
}
if (getVal("tasks_total") !== "5" || getVal("open_count") !== "5" || getVal("parity") !== "odd") {
  throw new Error(
    `KDB1 reconciliation mismatch: tasks_total=${getVal("tasks_total")} open_count=${getVal("open_count")} parity=${getVal("parity")}`,
  );
}

// 3. Verify EventSource live SSE KDB1 event listener wiring.
const listeners = new Map();
globalThis.EventSource = class MockEventSource {
  constructor(url) { this.url = url; }
  addEventListener(type, fn) { listeners.set(type, fn); }
};
nodes[0].textContent = "0";
nodes[1].textContent = "0";
nodes[2].textContent = "even";
const es = clientOk.connectLive("/api/live");
if (es.url !== "/api/live" || !listeners.has("kdb")) {
  throw new Error("connectLive did not register kdb EventSource listener");
}
listeners.get("kdb")({ data: kdbB64 });
if (getVal("tasks_total") !== "5" || getVal("open_count") !== "5" || getVal("parity") !== "odd") {
  throw new Error("SSE KDB1 event did not update reactive DOM nodes");
}

console.log("REACTIVE_CLIENT_OK");
