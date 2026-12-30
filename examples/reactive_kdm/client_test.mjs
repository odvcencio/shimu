// E2E Node test for generated compact browser/island_gen.kd -> island.js.
// Usage: node examples/reactive_kdm/client_test.mjs <island.js> <kdb_b64_rev_a> <kdb_b64_rev_b> <sse_b64_snap>
import { pathToFileURL } from "node:url";

const [islandPath, kdbRevAB64, kdbRevBB64, sseSnapB64] = process.argv.slice(2);
if (!islandPath || !kdbRevAB64 || !kdbRevBB64 || !sseSnapB64) {
  throw new Error("usage: client_test.mjs <island.js> <kdb_b64_a> <kdb_b64_b> <sse_b64_snap>");
}

const mod = await import(pathToFileURL(islandPath).href);
for (const fn of ["createReactiveClient", "applyKdb", "hashId"]) {
  if (typeof mod[fn] !== "function") {
    throw new Error(`missing export ${fn}`);
  }
}

function makeEl(kdb, text) {
  return {
    dataset: { kdb },
    textContent: text,
    attrs: new Map(),
    setAttribute(k, v) { this.attrs.set(k, v); },
    removeAttribute(k) { this.attrs.delete(k); },
    classList: { add() {}, remove() {}, toggle() {} },
    style: { setProperty() {}, removeProperty() {} },
  };
}

function makeDom(init = ["2", "2", "even"]) {
  const nodes = [
    makeEl("tasks_total", init[0]),
    makeEl("open_count", init[1]),
    makeEl("parity", init[2]),
  ];
  const root = {
    querySelectorAll(sel) { return sel === "[data-kdb]" ? nodes : []; },
  };
  const get = (name) => nodes.find((n) => n.dataset.kdb === name)?.textContent;
  return { nodes, root, get };
}

function b64ToBytes(b64) {
  return new Uint8Array(Buffer.from(b64, "base64"));
}

// 1. Authorized submit applies optimistic preview immediately, then reconciles KDB1 frame A (tasks_total=5, open_count=5, parity=odd).
{
  const { root, get } = makeDom();
  let sawPreview = false;
  const c = mod.createReactiveClient({
    root,
    csrf: "tok",
    fetch: async (_url, opts) => {
      // Ensure client NEVER sends X-Shimu-Role header.
      if ("X-Shimu-Role" in opts.headers) {
        throw new Error("client must not send X-Shimu-Role");
      }
      sawPreview = get("tasks_total") === "5";
      return { ok: true, status: 200, json: async () => ({ ok: true, revision: 2, kdb_b64: kdbRevAB64 }) };
    },
  });
  const r = await c.submitAction("create_task", "5", { role: "editor" });
  if (!sawPreview || !r.ok || r.rolledBack) throw new Error("test 1 failed: " + JSON.stringify(r));
  if (get("tasks_total") !== "5" || get("open_count") !== "5" || get("parity") !== "odd") {
    throw new Error("test 1 DOM mismatch");
  }
  const revA = c.state().rev;
  if (revA < 1) throw new Error("expected rev >= 1 after frame A");

  // 2. Stale/duplicate frame A MUST be rejected BEFORE DOM mutation (even if DOM was mutated locally).
  const before = get("tasks_total");
  const dup = c.reconcileKdb(b64ToBytes(kdbRevAB64));
  if (!dup.ok || !dup.stale || dup.applied !== 0 || get("tasks_total") !== before) {
    throw new Error("duplicate revision was not skipped: " + JSON.stringify(dup));
  }

  // 3. Reconcile newer frame B (tasks_total=6, open_count=6, parity=even), then ensure older frame A does NOT overwrite it.
  const rB = c.reconcileKdb(b64ToBytes(kdbRevBB64));
  if (!rB.ok || rB.stale || get("tasks_total") !== "6" || get("parity") !== "even") {
    throw new Error("frame B did not apply: " + JSON.stringify(rB));
  }
  const staleA = c.reconcileKdb(b64ToBytes(kdbRevAB64));
  if (!staleA.stale || get("tasks_total") !== "6" || get("parity") !== "even") {
    throw new Error("older frame A overwrote newer frame B!");
  }
}

// 4. Malformed KDB1 frame (valid first op + truncated second op) leaves DOM 100% untouched.
{
  const { root, get } = makeDom(["10", "10", "even"]);
  const validBytes = b64ToBytes(kdbRevAB64);
  const bad = validBytes.slice(0, validBytes.length - 2);
  const res = mod.applyKdb(bad, root, {});
  if (res.ok || res.applied !== 0) throw new Error("malformed frame must fail with 0 applied");
  if (get("tasks_total") !== "10" || get("open_count") !== "10" || get("parity") !== "even") {
    throw new Error("malformed frame partially mutated DOM!");
  }
  // Trailing garbage byte also rejected.
  const trailing = new Uint8Array(validBytes.length + 1);
  trailing.set(validBytes);
  const resTrail = mod.applyKdb(trailing, root, {});
  if (resTrail.ok) throw new Error("trailing garbage frame must fail");
}

// 5. 403 rollback restores previous DOM text and sets rolledBack=true.
{
  const { root, get } = makeDom(["2", "2", "even"]);
  let sawPreview = false;
  const c = mod.createReactiveClient({
    root,
    csrf: "",
    fetch: async () => {
      sawPreview = get("tasks_total") === "99";
      return { ok: false, status: 403, json: async () => ({ ok: false, error: "csrf_invalid" }) };
    },
  });
  const r = await c.submitAction("create_task", "99", {});
  if (!sawPreview || r.ok || r.status !== 403 || !r.rolledBack || get("tasks_total") !== "2") {
    throw new Error("403 rollback failed: " + JSON.stringify(r));
  }
}

// 6. Rejected network request and malformed JSON both roll back cleanly with no unhandled rejection.
{
  const { root, get } = makeDom(["3", "3", "odd"]);
  const cNet = mod.createReactiveClient({
    root,
    csrf: "t",
    fetch: async () => { throw new Error("ECONNRESET"); },
  });
  const rNet = await cNet.submitAction("create_task", "88", {});
  if (rNet.ok || !rNet.rolledBack || get("tasks_total") !== "3") {
    throw new Error("network error rollback failed: " + JSON.stringify(rNet));
  }
  const cJson = mod.createReactiveClient({
    root,
    csrf: "t",
    fetch: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("bad json"); } }),
  });
  const rJson = await cJson.submitAction("create_task", "77", {});
  if (rJson.ok || !rJson.rolledBack || get("tasks_total") !== "3") {
    throw new Error("bad json rollback failed: " + JSON.stringify(rJson));
  }
}

// 7. No-op 200 response with empty kdb_b64 + exact echoed txId settles tx cleanly (pending === 0);
//    missing txId MUST NOT settle the pending transaction.
{
  const { root } = makeDom(["5", "5", "odd"]);
  const cNoEcho = mod.createReactiveClient({
    root,
    csrf: "t",
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, revision: 1, kdb_b64: "" }) }),
  });
  await cNoEcho.submitAction("create_task", "5", {});
  if (cNoEcho.state().pending !== 1) {
    throw new Error("missing txId must NOT clear pending tx: " + JSON.stringify(cNoEcho.state()));
  }

  const c = mod.createReactiveClient({
    root,
    csrf: "t",
    fetch: async (_url, opts) => {
      const body = JSON.parse(opts.body);
      return { ok: true, status: 200, json: async () => ({ ok: true, revision: 1, txId: body.txId, kdb_b64: "" }) };
    },
  });
  const r = await c.submitAction("create_task", "5", {});
  if (!r.ok || c.state().pending !== 0) {
    throw new Error("no-op 200 with matching txId left tx pending: " + JSON.stringify(c.state()));
  }
}

// 8. Overlapping actions: older 403 failure MUST NOT clobber newer committed 200 update.
{
  const { root, get } = makeDom(["2", "2", "even"]);
  let resolveOld;
  let resolveNew;
  let txNew = "";
  let call = 0;
  const c = mod.createReactiveClient({
    root,
    csrf: "t",
    fetch: (_url, opts) => {
      call += 1;
      const body = JSON.parse(opts.body);
      if (call === 1) return new Promise((r) => { resolveOld = r; });
      txNew = body.txId;
      return new Promise((r) => { resolveNew = r; });
    },
  });
  const pOld = c.submitAction("create_task", "11", {});
  const pNew = c.submitAction("create_task", "5", {});
  resolveNew({ ok: true, status: 200, json: async () => ({ ok: true, revision: 2, txId: txNew, kdb_b64: kdbRevAB64 }) });
  const rNew = await pNew;
  if (!rNew.ok || get("tasks_total") !== "5" || c.state().pending !== 0) {
    throw new Error("newer tx did not commit cleanly");
  }
  resolveOld({ ok: false, status: 403, json: async () => ({ ok: false }) });
  const rOld = await pOld;
  if (rOld.ok || rOld.rolledBack) throw new Error("stale failure should not report rolledBack=true");
  if (get("tasks_total") !== "5" || get("parity") !== "odd") {
    throw new Error("older 403 clobbered newer commit!");
  }
}

// 9. Error response with NO active optimistic token reports rolledBack=false.
{
  const emptyRoot = { querySelectorAll: () => [] };
  const c = mod.createReactiveClient({
    root: emptyRoot,
    csrf: "",
    fetch: async () => ({ ok: false, status: 403, json: async () => ({ ok: false }) }),
  });
  const r = await c.submitAction("create_task", "1", {});
  if (r.ok || r.rolledBack !== false) {
    throw new Error("expected rolledBack=false without active token: " + JSON.stringify(r));
  }
}

// 10. EventSource SSE replay handler applies real server SSE snapshot frame.
{
  const { root, get } = makeDom(["0", "0", "even"]);
  const listeners = new Map();
  globalThis.EventSource = class MockEventSource {
    constructor(url) { this.url = url; }
    addEventListener(type, fn) { listeners.set(type, fn); }
  };
  const c = mod.createReactiveClient({ root, csrf: "t" });
  const es = c.connectLive("/api/live");
  if (es.url !== "/api/live" || !listeners.has("kdb")) {
    throw new Error("connectLive missing kdb listener");
  }
  listeners.get("kdb")({ data: sseSnapB64 });
  if (get("tasks_total") !== "6" || get("open_count") !== "6" || get("parity") !== "even") {
    throw new Error(`SSE snap mismatch: ${get("tasks_total")}/${get("open_count")}/${get("parity")}`);
  }
}

// 11. Revision gap detection (rev 3 arriving while at rev 1) skips gapped delta and triggers /api/state resync.
//     Empty-response rev gap (rev 9 at rev 3) ALSO triggers resync instead of jumping lastRev;
//     stale snapshot (rev 2 < rev 3) MUST NOT mutate DOM.
{
  const { root, get } = makeDom(["2", "2", "even"]);
  let resyncCalls = 0;
  let nextSnapRev = 3;
  const c = mod.createReactiveClient({
    root,
    csrf: "t",
    fetch: async (url, opts) => {
      if (url.endsWith("/api/state")) {
        resyncCalls += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            revision: nextSnapRev,
            nodes: { tasks_total: nextSnapRev === 2 ? "999" : "6", open_count: "6", parity: "even" },
          }),
        };
      }
      const body = JSON.parse(opts.body);
      const rev = body.value === "jump" ? 9 : 1;
      return { ok: true, status: 200, json: async () => ({ ok: true, revision: rev, txId: body.txId, kdb_b64: "" }) };
    },
  });
  await c.submitAction("create_task", "2", {});
  if (c.state().rev !== 1) throw new Error("expected rev=1 seed, got " + c.state().rev);
  const gapRes = c.reconcileKdb(b64ToBytes(kdbRevBB64));
  if (!gapRes.gap || gapRes.applied !== 0 || resyncCalls !== 1) {
    throw new Error("expected gap detection + resync, got " + JSON.stringify(gapRes) + " calls=" + resyncCalls);
  }
  await new Promise((r) => setTimeout(r, 10));
  if (c.state().rev !== 3 || get("tasks_total") !== "6" || get("parity") !== "even") {
    throw new Error("resync did not restore authoritative rev 3 state");
  }
  // Empty action response with gapped revision (9 > 3 + 1) must NOT jump lastRev to 9;
  // stale snapshot (rev 2 < 3) must NOT overwrite DOM with "999".
  nextSnapRev = 2;
  await c.submitAction("create_task", "jump", {});
  await new Promise((r) => setTimeout(r, 10));
  if (c.state().rev !== 3 || resyncCalls !== 2 || get("tasks_total") === "999") {
    throw new Error("empty-response gap or stale snapshot check failed: rev=" + c.state().rev + " val=" + get("tasks_total"));
  }
}

console.log("REACTIVE_CLIENT_OK");
