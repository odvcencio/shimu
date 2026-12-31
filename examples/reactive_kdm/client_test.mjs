// E2E Node test for generated compact browser/island_gen.kd -> island.js + wasm_gen.wasm.
// Supports both:
//   1. CLI mode (called from reactive_kdm_test.kd):
//      node examples/reactive_kdm/client_test.mjs <island.js> <kdb_b64_a> <kdb_b64_b> <sse_b64_snap> [wasm_gen.wasm]
//   2. Standalone `node --test examples/reactive_kdm/client_test.mjs`:
//      compiles reactive_kdm artifacts with kuda into a temp dir and exercises island.js + wasm_gen.wasm.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

async function runClientSuite(islandPath, kdbRevAB64, kdbRevBB64, sseSnapB64, wasmPath) {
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

// 12. Real freestanding wasm32 checked i64 @optimistic reducer instantiation & deterministic BigInt JS fallback.
{
  const { root, get } = makeDom(["2", "2", "even"]);
  const cFallback = mod.createReactiveClient({
    root,
    csrf: "t",
    fetch: async () => ({ ok: false, status: 409, json: async () => ({ ok: false }) }),
  });
  if (cFallback.state().wasmActive !== false) {
    throw new Error("expected wasmActive=false before loading wasm");
  }
  if (
    cFallback.applyWasmReducer("5", 1, "3") !== "8" ||
    cFallback.applyWasmReducer("2147483647", 1, "1") !== "2147483648" ||
    cFallback.applyWasmReducer("0", 2, "1") !== "-1" ||
    cFallback.applyWasmReducer("9223372036854775807", 1, "1") !== "" ||
    cFallback.applyWasmReducer("-9223372036854775808", 2, "1") !== "" ||
    cFallback.applyWasmReducer("9223372036854775808", 1, "1") !== "" ||
    cFallback.applyWasmReducer("-9223372036854775809", 2, "1") !== "" ||
    cFallback.applyWasmReducer("2", 0, "9") !== "9"
  ) {
    throw new Error("deterministic BigInt JS fallback mismatch");
  }
  if (wasmPath) {
    const wasmBytes = fs.readFileSync(wasmPath);
    const compiled = new WebAssembly.Module(wasmBytes);
    if (WebAssembly.Module.imports(compiled).length !== 0) {
      throw new Error("wasm_gen.wasm must have zero imports");
    }
    const instance = await WebAssembly.instantiate(compiled, {});
    if (
      typeof instance.exports.optimistic_reduce !== "function" ||
      typeof instance.exports.optimistic_reduce_ok !== "function" ||
      typeof instance.exports.shimu_dispatch !== "function"
    ) {
      throw new Error("wasm_gen.wasm missing expected exports");
    }
    const loaded = await cFallback.loadWasm(wasmBytes);
    if (!loaded || cFallback.state().wasmActive !== true) {
      throw new Error("loadWasm failed to activate wasm reducer");
    }
    if (
      cFallback.applyWasmReducer("5", 1, "3") !== "8" ||
      cFallback.applyWasmReducer("2147483647", 1, "1") !== "2147483648" ||
      cFallback.applyWasmReducer("0", 2, "1") !== "-1" ||
      cFallback.applyWasmReducer("9223372036854775807", 1, "1") !== "" ||
      cFallback.applyWasmReducer("-9223372036854775808", 2, "1") !== "" ||
      cFallback.applyWasmReducer("9223372036854775808", 1, "1") !== "" ||
      cFallback.applyWasmReducer("-9223372036854775809", 2, "1") !== "" ||
      cFallback.applyWasmReducer("2", 0, "42") !== "42"
    ) {
      throw new Error("wasm i64 optimistic_reduce mismatch");
    }
    // Verify submitAction(..., "", { op: "inc" }) and { op: "dec" } use Wasm reducer and roll back on 409.
    let sawIncPreview = false;
    let sawDecPreview = false;
    const cWasm = mod.createReactiveClient({
      root,
      csrf: "t",
      wasm: instance,
      fetch: async (_url, opts) => {
        const body = JSON.parse(opts.body);
        if (body.op === "inc") sawIncPreview = get("tasks_total") === "3";
        if (body.op === "dec") sawDecPreview = get("tasks_total") === "1";
        return { ok: false, status: 409, json: async () => ({ ok: false }) };
      },
    });
    if (cWasm.state().wasmActive !== true) throw new Error("expected wasmActive=true with pre-instantiated wasm");
    const rInc = await cWasm.submitAction("create_task", "", { op: "inc" });
    if (!sawIncPreview || !rInc.rolledBack || get("tasks_total") !== "2") {
      throw new Error("wasm optimistic inc preview/rollback failed: saw=" + sawIncPreview + " dom=" + get("tasks_total"));
    }
    const rDec = await cWasm.submitAction("create_task", "", { op: "dec" });
    if (!sawDecPreview || !rDec.rolledBack || get("tasks_total") !== "2") {
      throw new Error("wasm optimistic dec preview/rollback failed: saw=" + sawDecPreview + " dom=" + get("tasks_total"));
    }
  }
}

console.log("REACTIVE_CLIENT_OK");
}

function makeKdbFrame(rev, ops) {
  const enc = new TextEncoder();
  const hashId = (s) => {
    let h = 2166136261 >>> 0;
    for (const b of enc.encode(s)) h = Math.imul(h ^ b, 16777619) >>> 0;
    return h;
  };
  let size = 12;
  const encoded = ops.map(([id, val]) => {
    const vb = enc.encode(val);
    size += 12 + vb.length;
    return [hashId(id), vb];
  });
  const buf = new Uint8Array(size);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, 826426443, true);
  dv.setUint16(4, 1 | (16 << 8), true);
  dv.setUint16(6, encoded.length, true);
  dv.setUint32(8, rev, true);
  let p = 12;
  for (const [id, vb] of encoded) {
    dv.setUint32(p, id, true);
    dv.setUint32(p + 4, vb.length, true);
    dv.setUint16(p + 8, 0, true);
    buf[p + 10] = 1;
    buf[p + 11] = 0;
    p += 12;
    buf.set(vb, p);
    p += vb.length;
  }
  return Buffer.from(buf).toString("base64");
}

const cliArgs = process.argv.slice(2);
if (cliArgs.length >= 4) {
  await runClientSuite(cliArgs[0], cliArgs[1], cliArgs[2], cliArgs[3], cliArgs[4]);
} else {
  test("generated reactive client and freestanding wasm32 optimistic_reduce run end-to-end", async () => {
    const kudaBin = process.env.KUDA_BIN || "kuda";
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "shimu-client-test-"));
    try {
      const kdmSrc = path.resolve("examples/reactive_kdm/pages/app.kdm");
      const outDir = path.join(tmp, "out");
      const driver = path.join(tmp, "emit.kd");
      fs.mkdirSync(path.join(outDir, "browser"), { recursive: true });
      fs.writeFileSync(
        driver,
        `pkg main\nimport shimu.web.split\nfunc main() -> i32 uses /fs:rw {\n  var buf: [8192]u8\n  let fd = fs.open_ro(${JSON.stringify(kdmSrc)})\n  guard fd.err == 0 else { return 1 }\n  defer fs.close(fd.val)\n  let sz = fs.fsize(fd.val)\n  guard sz.err == 0 else { return 1 }\n  let rd = fs.pread(fd.val, 0u64, buf[0..sz.val as usize])\n  guard rd.err == 0 else { return 1 }\n  var plan: split.SplitPlan\n  guard split.SplitSource(b"app.kdm", buf[0..rd.val], &mut plan) else { return 2 }\n  var art: [49152]u8\n  let iw = split.EmitSplitArtifact(&plan, buf[0..rd.val], 2, art[..])\n  guard iw.err == 0 && fs.write_file(${JSON.stringify(path.join(outDir, "browser/island_gen.kd"))}, art[0..iw.val]).err == 0 else { return 3 }\n  let ww = split.EmitSplitArtifact(&plan, buf[0..rd.val], 3, art[..])\n  guard ww.err == 0 && fs.write_file(${JSON.stringify(path.join(outDir, "wasm_gen.kd"))}, art[0..ww.val]).err == 0 else { return 4 }\n  return 0\n}\n`
      );
      const repoRoot = path.resolve(".");
      fs.writeFileSync(
        path.join(tmp, "kuda.toml"),
        `[package]\nname = "emit_client_test"\nmodule = "local/emit_client_test"\nversion = "0.1.0"\nedition = "2026"\n[dependencies]\nshimu = "github.com/odvcencio/shimu@v0.8.1"\n[replace]\n"github.com/odvcencio/shimu" = ${JSON.stringify(repoRoot)}\n[targets]\nenabled = ["bin"]\n[capabilities]\nallow = ["/fs:rw", "/fs:ro"]\n`
      );
      const emitBin = path.join(tmp, "emit");
      execFileSync(kudaBin, ["build", "-o", emitBin, tmp], { stdio: "pipe" });
      execFileSync(emitBin, [], { stdio: "pipe" });
      const islandJs = path.join(tmp, "island.js");
      const wasmOut = path.join(tmp, "wasm_gen.wasm");
      execFileSync(kudaBin, ["build", "--target=browser", "--compact", "-o", islandJs, path.join(outDir, "browser/island_gen.kd")], { stdio: "pipe" });
      execFileSync(kudaBin, ["build", "--target=wasm32", path.join(outDir, "wasm_gen.kd"), wasmOut], { stdio: "pipe" });
      const frameA = makeKdbFrame(2, [["tasks_total", "5"], ["open_count", "5"], ["parity", "odd"]]);
      const frameB = makeKdbFrame(3, [["tasks_total", "6"], ["open_count", "6"], ["parity", "even"]]);
      await runClientSuite(islandJs, frameA, frameB, frameB, wasmOut);
      assert.ok(fs.statSync(wasmOut).size > 0);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
}
