import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRADE_SPECS,
  MOOD_PRESETS,
  createDevTools,
  formatKudaLookdevPreset,
} from './devtools.mjs';

function makeMockEnv() {
  const docListeners = new Map();
  const created = [];
  class MockEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.attrs = new Map();
      this.listeners = new Map();
      this.style = {};
      this.textContent = '';
      this.value = '';
      this.hidden = false;
      this.removed = false;
      created.push(this);
    }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    append(...nodes) { this.children.push(...nodes); }
    addEventListener(t, fn) {
      const list = this.listeners.get(t) || [];
      list.push(fn);
      this.listeners.set(t, list);
    }
    click() { for (const fn of (this.listeners.get('click') || [])) fn({ target: this }); }
    fireInput(val) {
      this.value = String(val);
      for (const fn of (this.listeners.get('input') || [])) fn({ target: this });
    }
    remove() { this.removed = true; }
    find(pred) {
      if (pred(this)) return this;
      for (const c of this.children) {
        const hit = c.find?.(pred);
        if (hit) return hit;
      }
      return null;
    }
  }
  const mount = new MockEl('body');
  const canvas = new MockEl('canvas');
  created.length = 0;
  const doc = {
    body: mount,
    createElement: (tag) => new MockEl(tag),
    addEventListener: (t, fn) => {
      const list = docListeners.get(t) || [];
      list.push(fn);
      docListeners.set(t, list);
    },
  };
  let copiedText = '';
  const nav = {
    clipboard: { writeText: async (text) => { copiedText = text; } },
  };
  const pressKey = (code) => {
    for (const fn of (docListeners.get('keydown') || [])) fn({ code, key: code, repeat: false, preventDefault() {} });
  };
  return { mount, canvas, doc, nav, created, pressKey, getCopied: () => copiedText };
}

test('devtools stays dormant by default with zero DOM nodes until F9', () => {
  const env = makeMockEnv();
  const dt = createDevTools({ canvas: env.canvas, doc: env.doc, nav: env.nav, mount: env.mount, search: '' });
  assert.equal(dt.isOpen(), false);
  assert.equal(env.created.length, 0);
  // Recording frames while dormant is a strict no-op.
  dt.recordFrame(16.67);
  assert.equal(dt.getTelemetry().frames, 0);

  env.pressKey('F9');
  assert.equal(dt.isOpen(), true);
  assert.ok(env.created.length > 10);
  assert.equal(env.mount.children.length, 1);

  env.pressKey('F9');
  assert.equal(dt.isOpen(), false);
  assert.equal(env.mount.children[0].hidden, true);
  dt.dispose();
  assert.equal(env.mount.children[0].removed, true);
});

test('?devtools=1 auto-opens, drives sliders, mood presets, copy preset, commands, and telemetry', async () => {
  const env = makeMockEnv();
  const grades = [];
  const cmds = [];
  const dt = createDevTools({
    canvas: env.canvas,
    doc: env.doc,
    nav: env.nav,
    mount: env.mount,
    search: '?mode=cpu&devtools=1',
    onGradeChange: (g, mood) => grades.push({ g, mood }),
    onCommand: (c) => cmds.push(c),
  });
  assert.equal(dt.isOpen(), true);
  const panel = env.mount.children[0];
  assert.equal(GRADE_SPECS.length, 9);

  // Slider callback.
  const expSlider = panel.find((el) => el.getAttribute('data-grade') === 'exposure');
  assert.ok(expSlider);
  expSlider.fireInput(1.55);
  assert.equal(dt.getGrade().exposure, 1.55);
  assert.equal(grades.at(-1).mood, 'Custom');

  // Mood presets.
  for (const name of ['Stage', 'Eclipse', 'Moonlit', 'Dusk']) {
    const btn = panel.find((el) => el.getAttribute('data-mood') === name);
    assert.ok(btn);
    btn.click();
    assert.equal(dt.getGrade().exposure, MOOD_PRESETS[name].exposure);
    assert.equal(grades.at(-1).mood, name);
  }

  // Copy Kuda Preset formatting + clipboard.
  const copyBtn = panel.find((el) => el.getAttribute('data-cmd') === 'copy');
  copyBtn.click();
  await Promise.resolve();
  const expected = formatKudaLookdevPreset(dt.getGrade(), 'Dusk');
  assert.ok(expected.includes('LookdevGrade.{'));
  assert.ok(expected.includes('exposure: 1.040f32,'));
  assert.ok(expected.includes('bloom_thresh: '));
  assert.ok(expected.includes('env_intensity: '));
  assert.equal(env.getCopied(), expected);
  assert.equal(cmds.at(-1).type, 'copy');

  // Transport toolbar.
  panel.find((el) => el.getAttribute('data-cmd') === 'pause').click();
  assert.deepEqual(cmds.at(-1), { type: 'pause', paused: true });
  panel.find((el) => el.getAttribute('data-cmd') === 'step').click();
  assert.deepEqual(cmds.at(-1), { type: 'step', frames: 1 });
  panel.find((el) => el.getAttribute('data-timescale') === '0.25').click();
  assert.deepEqual(cmds.at(-1), { type: 'timescale', scale: 0.25 });

  // Rolling 60-frame telemetry.
  for (let i = 0; i < 65; i++) dt.recordFrame(10 + (i % 5));
  const tel = dt.getTelemetry();
  assert.equal(tel.frames, 60);
  assert.equal(tel.avgMs, 12);
  assert.equal(tel.maxMs, 14);
  assert.ok(tel.fps > 80 && tel.fps < 85);
  assert.ok(panel.find((el) => el.getAttribute('data-devtools-telemetry') === 'true').textContent.includes('fps'));

  assert.equal(env.canvas.getAttribute('data-devtools-open'), 'true');
  dt.dispose();
  assert.equal(env.canvas.getAttribute('data-devtools-open'), 'false');
  assert.equal(dt.isOpen(), false);
});
