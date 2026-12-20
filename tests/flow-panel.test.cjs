// Panel math / presets / library validation for the Flow editor (run with `npm run test:panel`).
const path = require('path');
const assert = require('assert');
const root = process.cwd();
const esbuild = require(path.join(root, 'node_modules', 'esbuild'));

const built = esbuild.buildSync({
  stdin: {
    contents: `
      export * as cm from './src/panel/flow/curveMath';
      export * as pr from './src/panel/flow/presets';
      export * as lib from './src/panel/flow/library';
    `,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'node',
  target: 'es2019',
});
const Module = require('module');
const m = new Module('flow-panel-test');
m._compile(built.outputFiles[0].text, 'flow-panel-test.cjs');
const { cm, pr, lib } = m.exports;

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    failed++;
    console.error('FAIL:', name, '-', err && err.stack ? err.stack : err);
  }
}
function approx(actual, expected, tol, label) {
  assert.ok(Number.isFinite(actual), (label || 'value') + ' is not finite: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tol, (label || 'value') + ': expected ' + expected + ', got ' + actual);
}
// Independent cubic solver (bisection only) used to verify the Newton solver.
function cubicAt(t, p1, p2) {
  const mt = 1 - t;
  return 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t;
}
function independentValueAt(x, c) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (cubicAt(mid, c.x1, c.x2) < x) lo = mid;
    else hi = mid;
  }
  return cubicAt((lo + hi) / 2, c.y1, c.y2);
}

const storage = new Map();
global.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
  clear: () => storage.clear(),
};

/* ------------------------------------------------------------------ */
/* curveMath                                                           */
/* ------------------------------------------------------------------ */

test('cubic solver endpoints, linear identity and monotonic time', () => {
  const c = { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 };
  assert.strictEqual(cm.curveValueAt(0, c), 0);
  approx(cm.curveValueAt(1, c), 1, 1e-9, 'end value');
  approx(cm.curveValueAt(0.5, cm.LINEAR_CURVE), 0.5, 1e-9, 'linear midpoint');
  const xs = [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95];
  let prev = -Infinity;
  for (const x of xs) {
    const v = cm.curveValueAt(x, c);
    assert.ok(v >= prev - 1e-9, 'progress must be monotonic at x=' + x);
    prev = v;
  }
  assert.ok(cm.curveValueAt(0.1, c) < cm.curveValueAt(0.5, c));
  // Clamps outside [0, 1].
  assert.strictEqual(cm.curveValueAt(-1, c), 0);
  approx(cm.curveValueAt(2, c), 1, 1e-9, 'clamped end');
});

test('solver solves X for time and never treats Bezier parameter as time', () => {
  const c = { x1: 0.1, y1: 0.9, x2: 0.2, y2: 0.4 };
  for (const x of [0.1, 0.25, 0.5, 0.75, 0.9]) {
    approx(cm.curveValueAt(x, c), independentValueAt(x, c), 1e-7, 'value at x=' + x);
  }
  // The X control points pull time strongly towards t=1, so solving X for
  // x = 0.5 yields progress significantly different from y(0.5).
  const t = cm.solveTForX(0.5, c.x1, c.x2);
  approx(cubicAt(t, c.x1, c.x2), 0.5, 1e-6, 'x(t) must equal target');
  assert.ok(t > 0.6, 'time parameter must not be assumed 0.5, got ' + t);
  assert.ok(Math.abs(cm.curveValueAt(0.5, c) - cubicAt(0.5, c.y1, c.y2)) > 0.05, 'value should not equal y(0.5)');
  // Edge curves where Newton's derivative vanishes fall back to bisection.
  const edge = { x1: 0, y1: 0, x2: 0, y2: 1 };
  approx(cm.curveValueAt(0.5, edge), independentValueAt(0.5, edge), 1e-7, 'zero-derivative curve');
  approx(cm.curveValueAt(0.25, edge), independentValueAt(0.25, edge), 1e-7, 'zero-derivative curve early');
});

test('overshoot curves evaluate outside 0..1 and preserve Y range', () => {
  const back = { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 };
  let max = -Infinity;
  for (let i = 1; i < 100; i++) max = Math.max(max, cm.curveValueAt(i / 100, back));
  assert.ok(max > 1.05, 'overshoot curve must exceed 1, got ' + max);
  assert.strictEqual(cm.hasOvershoot(back), true);
  assert.strictEqual(cm.hasOvershoot({ x1: 0.42, y1: 0, x2: 0.58, y2: 1 }), false);
  const sanitized = cm.sanitizeCurve({ x1: -3, y1: 99, x2: 4, y2: -99 });
  assert.deepStrictEqual(sanitized, { x1: 0, y1: cm.CURVE_Y_MAX, x2: 1, y2: cm.CURVE_Y_MIN });
  assert.ok(cm.CURVE_Y_MIN <= -1.6 && cm.CURVE_Y_MAX >= 1.6);
});

test('CSS and raw numeric input parsing with validation', () => {
  const parsed = cm.parseCurveInput('cubic-bezier(0.42, 0, 0.58, 1)');
  assert.deepStrictEqual(parsed, { x1: 0.42, y1: 0, x2: 0.58, y2: 1 });
  assert.deepStrictEqual(cm.parseCurveInput('0.4 0.2 0.7 0.9'), { x1: 0.4, y1: 0.2, x2: 0.7, y2: 0.9 });
  assert.deepStrictEqual(cm.parseCurveInput('CUBIC-BEZIER( .25 , .1 , .25 , 1 )'), { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 });
  assert.deepStrictEqual(cm.parseCurveInput('[0.33, -0.5, 0.67, 1.5]'), { x1: 0.33, y1: -0.5, x2: 0.67, y2: 1.5 });
  assert.strictEqual(cm.parseCurveInput('cubic-bezier(1.2, 0, 0.5, 1)'), null, 'x1 > 1 rejected');
  assert.strictEqual(cm.parseCurveInput('cubic-bezier(0.2, 0, -0.1, 1)'), null, 'x2 < 0 rejected');
  assert.strictEqual(cm.parseCurveInput('0.2, 0.3'), null, 'too few numbers rejected');
  assert.strictEqual(cm.parseCurveInput(''), null);
  assert.strictEqual(cm.parseCurveInput('garbage'), null);
  const badX = cm.parseCurveInputDetailed('cubic-bezier(1.4, 0, 0.5, 1)');
  assert.strictEqual(badX.curve, null);
  assert.ok(/between 0 and 1|monotonic/i.test(badX.error));
  const tooFew = cm.parseCurveInputDetailed('0.2, 0.3');
  assert.strictEqual(tooFew.curve, null);
  assert.ok(/four values/i.test(tooFew.error));
  const ok = cm.parseCurveInputDetailed('cubic-bezier(0.4, 0.2, 0.7, 0.9)');
  assert.deepStrictEqual(ok.curve, { x1: 0.4, y1: 0.2, x2: 0.7, y2: 0.9 });
  assert.strictEqual(ok.error, undefined);
});

test('curve formatting, slopes and sampling helpers', () => {
  const c = { x1: 0.4, y1: 0.2, x2: 0.7, y2: 0.9 };
  assert.strictEqual(cm.formatCssCurve(c), 'cubic-bezier(0.4, 0.2, 0.7, 0.9)');
  assert.deepStrictEqual(cm.parseCurveInput(cm.formatCssCurve(c)), c);
  approx(cm.startSlope(c), 0.2 / 0.4, 1e-12, 'start slope');
  approx(cm.endSlope(c), 0.1 / 0.3, 1e-12, 'end slope');
  assert.strictEqual(cm.startSlope({ x1: 0, y1: 0, x2: 0.5, y2: 0.5 }), 0);
  const samples = cm.sampleCubicValues(c, 65);
  assert.strictEqual(samples.length, 65);
  approx(samples[0], 0, 1e-9, 'first sample');
  approx(samples[64], 1, 1e-9, 'last sample');
  approx(cm.interpolateSamples(samples, 0.5), cm.curveValueAt(0.5, c), 1e-6, 'sample midpoint');
  approx(cm.interpolateSamples(samples, 0), 0, 1e-9, 'fraction 0');
  approx(cm.interpolateSamples(samples, 1), 1, 1e-9, 'fraction 1');
  assert.strictEqual(cm.isLinearCurve(cm.LINEAR_CURVE), true);
  assert.strictEqual(cm.isLinearCurve(cm.EASE_CURVE), false);
  assert.strictEqual(cm.sameCurve(c, { ...c }), true);
  assert.strictEqual(cm.sameCurve(c, { ...c, y1: 0.21 }), false);
  assert.deepStrictEqual(cm.dedupeCurve ? cm.dedupeCurve(c) : c, c);
});

test('advanced curves sample separately from Bezier and never look cubic', () => {
  const bounce = cm.advancedInfo({ kind: 'bounce', direction: 'out' });
  assert.strictEqual(bounce.samples.length, 121);
  assert.strictEqual(bounce.label, 'Bounce Out');
  approx(bounce.samples[0], 0, 1e-9, 'bounce start');
  approx(bounce.samples[120], 1, 1e-9, 'bounce end');
  assert.ok(bounce.samples.every((v) => v <= 1.0001 && v >= -1e-9), 'out bounce settles without exceeding target');
  assert.ok(bounce.samples.some((v, i) => i > 30 && i < 110 && v < 0.99), 'bounce has visible rebounds');

  const elastic = cm.sampleAdvanced({ kind: 'elastic', direction: 'out' }, 121);
  assert.strictEqual(elastic.length, 121);
  assert.ok(Math.max(...elastic) > 1.05, 'elastic overshoots');
  assert.ok(Math.min(...elastic) < 1);
  const elasticIn = cm.sampleAdvanced({ kind: 'elastic', direction: 'in' }, 121);
  assert.ok(Math.min(...elasticIn) < -0.05, 'elastic in anticipates below 0');
  approx(elasticIn[0], 0, 1e-9, 'elastic in start');
  approx(elasticIn[120], 1, 1e-9, 'elastic in end');
  assert.strictEqual(cm.advancedLabel({ kind: 'elastic', direction: 'inout' }), 'Elastic In Out');
  assert.strictEqual(cm.advancedLabel({ kind: 'bounce', direction: 'in' }), 'Bounce In');

  const wave = cm.sampleAdvanced({ kind: 'wave', direction: 'out', cycles: 3, amplitude: 0.22 }, 121);
  approx(wave[0], 0, 1e-9, 'wave start');
  approx(wave[120], 1, 1e-9, 'wave end');
  assert.ok(wave.some((v, i) => Math.abs(v - i / 120) > 0.08), 'wave differs from linear progress');
  assert.ok(wave.slice(1, 120).every((v) => v > 0 && v < 1), 'gentle wave remains inside progress range');
  const bigWave = cm.sampleAdvanced({ kind: 'wave', direction: 'out', cycles: 3, amplitude: 0.5 }, 121);
  assert.ok(Math.max(...bigWave) > 1.0, 'large wave exceeds progress');
  assert.ok(Math.min(...bigWave) < 0.98);

  const step = cm.sampleAdvanced({ kind: 'step', direction: 'out', steps: 4 }, 121);
  assert.strictEqual(step[0], 0);
  assert.strictEqual(step[120], 1);
  approx(step[29], 0, 1e-9, 'step just before t=0.25');
  approx(step[30], 0.25, 1e-9, 'step at t=0.25 jumps to 0.25');
  approx(step[31], 0.25, 1e-9, 'step just after 0.25');
  approx(step[100], 0.75, 1e-9, 'step at t=0.83');
  assert.strictEqual(cm.advancedLabel({ kind: 'step', direction: 'out', steps: 4 }), 'Step 4');
  assert.strictEqual(cm.advancedLabel({ kind: 'wave', direction: 'out', cycles: 3, amplitude: 0.22 }), 'Wave');
  assert.ok(cm.sampleAdvanced({ kind: 'bounce', direction: 'in' }, 2).length === 2, 'minimum sample count');

  const svg = cm.samplesToPath(bounce.samples.slice(0, 5), 100, 60);
  assert.ok(svg.startsWith('M0.00 60.00'));
  assert.ok(svg.indexOf('L') !== -1);
  assert.strictEqual(cm.samplesToPath([], 100, 60), '');
});

/* ------------------------------------------------------------------ */
/* presets                                                             */
/* ------------------------------------------------------------------ */

test('built-in preset catalogue covers required categories and features', () => {
  const cats = pr.PRESET_CATEGORIES;
  for (const required of ['Basic', 'Quad', 'Cubic', 'Quart', 'Quint', 'Sine', 'Expo', 'Circ', 'Back', 'Additional', 'Bounce', 'Elastic', 'Wave', 'Step', 'Custom']) {
    assert.ok(cats.includes(required), 'missing category ' + required);
  }
  const presets = pr.BUILTIN_PRESETS;
  assert.ok(presets.length >= 40, 'expected a large built-in library, got ' + presets.length);
  const ids = new Set(presets.map((p) => p.id));
  assert.strictEqual(ids.size, presets.length, 'preset ids must be unique');
  assert.ok(presets.every((p) => p.builtin === true), 'all built-ins carry builtin flag');
  assert.ok(presets.every((p) => p.name && p.category && (p.curve || p.advanced)), 'presets have name/category/definition');
  const basic = presets.filter((p) => p.category === 'Basic');
  assert.ok(basic.length >= 5);
  assert.ok(basic.every((p) => p.curve && !p.advanced));
  const linear = presets.find((p) => p.name === 'Linear');
  assert.strictEqual(linear.approximate, false);
  assert.deepStrictEqual(linear.curve, cm.LINEAR_CURVE);

  const additionalNames = presets.filter((p) => p.category === 'Additional').map((p) => p.name);
  assert.ok(additionalNames.includes('Custom 1') && additionalNames.includes('Custom 2'), 'Additional must include Custom 1 and Custom 2');
  assert.ok(presets.some((p) => p.name === 'Custom' && p.category === 'Custom'));
  for (const cat of ['Bounce', 'Elastic', 'Wave', 'Step']) {
    assert.ok(presets.some((p) => p.category === cat && p.advanced), 'advanced preset missing for ' + cat);
  }
  const overshootNames = ['Ease In Back', 'Ease Out Back', 'Ease In Out Back'];
  for (const name of overshootNames) {
    const p = presets.find((x) => x.name === name);
    assert.ok(p && p.curve, 'missing back preset ' + name);
    assert.strictEqual(cm.hasOvershoot(p.curve), true, name + ' should overshoot');
  }
  // Every cubic preset has monotonic X control points.
  for (const p of presets.filter((x) => x.curve)) {
    assert.ok(p.curve.x1 >= 0 && p.curve.x1 <= 1 && p.curve.x2 >= 0 && p.curve.x2 <= 1, 'invalid X in ' + p.name);
  }
});

test('preset filtering by search, category and favorites', () => {
  const presets = pr.BUILTIN_PRESETS.map((p) => ({ ...p, favorite: p.name === 'Ease' || p.name === 'Bounce Out' }));
  const all = pr.filterPresets(presets, '', 'All', false);
  assert.strictEqual(all.length, presets.length);
  const back = pr.filterPresets(presets, 'BACK', 'All', false);
  assert.ok(back.length >= 3);
  assert.ok(back.every((p) => /back/i.test(p.name + ' ' + p.category + ' ' + (p.description || ''))));
  const bounceCat = pr.filterPresets(presets, '', 'Bounce', false);
  assert.ok(bounceCat.length === 3 && bounceCat.every((p) => p.category === 'Bounce'));
  const customSearchInCat = pr.filterPresets(presets, 'custom 2', 'Additional', false);
  assert.strictEqual(customSearchInCat.length, 1);
  assert.strictEqual(customSearchInCat[0].name, 'Custom 2');
  const favs = pr.filterPresets(presets, '', 'All', true);
  assert.deepStrictEqual(favs.map((p) => p.name).sort(), ['Bounce Out', 'Ease']);
  const favCat = pr.filterPresets(presets, 'ease', 'Basic', true);
  assert.deepStrictEqual(favCat.map((p) => p.name), ['Ease']);
  assert.strictEqual(pr.filterPresets(presets, 'zzzz', 'All', false).length, 0);
});

test('unique preset naming handles collisions', () => {
  const list = [{ name: 'Pop' }, { name: 'pop 2' }];
  assert.strictEqual(pr.uniquePresetName(list, 'Pop'), 'Pop 3');
  assert.strictEqual(pr.uniquePresetName(list, 'Fresh'), 'Fresh');
  assert.strictEqual(pr.uniquePresetName(list, '   '), 'Custom Curve');
  assert.strictEqual(pr.uniquePresetName([], 'Spaced Name'), 'Spaced Name');
});

/* ------------------------------------------------------------------ */
/* library                                                             */
/* ------------------------------------------------------------------ */

test('empty store, persistence and corrupt storage recovery', () => {
  storage.clear();
  const empty = lib.loadStore();
  assert.strictEqual(empty.version, lib.LIBRARY_VERSION);
  assert.strictEqual(empty.libraries.length, 1);
  assert.strictEqual(empty.activeLibraryId, empty.libraries[0].id);
  assert.ok(empty.libraries[0].presets.length === 0);

  const active = lib.getActiveLibrary(empty);
  const added = lib.addPresetToLibrary(empty, active.id, {
    name: 'My Curve', category: 'Custom', curve: { x1: 0.3, y1: 0, x2: 0.7, y2: 1 }, builtin: true, favorite: true,
  });
  assert.strictEqual(added.renamed, false);
  assert.strictEqual(added.preset.builtin, false, 'user presets are never builtin');
  assert.strictEqual(added.preset.favorite, true);
  assert.ok(added.preset.id.indexOf('preset-') === 0);
  assert.strictEqual(added.store.libraries[0].presets.length, 1);

  assert.strictEqual(lib.saveStore(added.store), true);
  const loaded = lib.loadStore();
  assert.strictEqual(loaded.libraries.length, 1);
  assert.strictEqual(loaded.activeLibraryId, added.store.activeLibraryId);
  assert.strictEqual(loaded.libraries[0].presets[0].name, 'My Curve');
  assert.deepStrictEqual(loaded.libraries[0].presets[0].curve, { x1: 0.3, y1: 0, x2: 0.7, y2: 1 });

  storage.set(lib.LIBRARY_STORAGE_KEY, '{broken json');
  const recovered = lib.loadStore();
  assert.strictEqual(recovered.libraries.length, 1);
  assert.ok(recovered.libraries[0].presets.length === 0);

  // Invalid activeLibraryId falls back to first library.
  const raw = JSON.parse(JSON.stringify(added.store));
  raw.activeLibraryId = 'missing-id';
  storage.set(lib.LIBRARY_STORAGE_KEY, JSON.stringify(raw));
  const fixed = lib.loadStore();
  assert.strictEqual(fixed.activeLibraryId, fixed.libraries[0].id);

  // Preset sanitization on load clamps bad curves and drops invalid entries.
  raw.libraries[0].presets.push({ name: 'Bad', category: 'Custom' });
  raw.libraries[0].presets.push({ name: 'Clamped', category: 'Custom', curve: { x1: -1, y1: 9, x2: 2, y2: -9 } });
  storage.set(lib.LIBRARY_STORAGE_KEY, JSON.stringify(raw));
  const cleaned = lib.loadStore();
  assert.strictEqual(cleaned.libraries[0].presets.length, 2);
  assert.deepStrictEqual(cleaned.libraries[0].presets[1].curve, { x1: 0, y1: cm.CURVE_Y_MAX, x2: 1, y2: cm.CURVE_Y_MIN });
});

test('library management: create, rename, duplicate, delete guard', () => {
  let store = lib.emptyStore();
  const firstId = store.libraries[0].id;
  const created = lib.createLibrary(store, '  Motion Pack  ');
  store = created.store;
  assert.strictEqual(created.library.name, 'Motion Pack');
  assert.strictEqual(store.activeLibraryId, created.library.id);
  assert.strictEqual(store.libraries.length, 2);

  const dupName = lib.createLibrary(store, 'Motion Pack');
  store = dupName.store;
  assert.strictEqual(dupName.library.name, 'Motion Pack');
  assert.strictEqual(store.libraries.length, 3);

  store = lib.renameLibrary(store, firstId, '  Renamed  ');
  assert.strictEqual(store.libraries.find((l) => l.id === firstId).name, 'Renamed');
  assert.strictEqual(lib.renameLibrary(store, firstId, '   ').libraries.find((l) => l.id === firstId).name, 'Renamed', 'blank rename ignored');

  store = lib.duplicateLibrary(store, firstId);
  const copy = lib.getActiveLibrary(store);
  assert.strictEqual(copy.name, 'Renamed Copy');
  assert.notStrictEqual(copy.id, firstId);

  const beforeDelete = store.libraries.length;
  store = lib.deleteLibrary(store, firstId);
  assert.strictEqual(store.libraries.length, beforeDelete - 1);
  assert.ok(!store.libraries.some((l) => l.id === firstId));
  // Deleting the active library reselects a remaining one.
  store = lib.deleteLibrary(store, store.activeLibraryId);
  assert.ok(store.libraries.some((l) => l.id === store.activeLibraryId));

  // Deleting the final remaining library is refused.
  let single = lib.emptyStore();
  const onlyId = single.libraries[0].id;
  single = lib.deleteLibrary(single, onlyId);
  assert.strictEqual(single.libraries.length, 1);
});

test('preset CRUD: add with rename, update, favorite, duplicate, delete', () => {
  let store = lib.emptyStore();
  const libId = store.libraries[0].id;
  const a = lib.addPresetToLibrary(store, libId, {
    name: 'Pop', category: 'Custom', curve: { x1: 0.2, y1: 0, x2: 0.4, y2: 1 },
  });
  store = a.store;
  const b = lib.addPresetToLibrary(store, libId, {
    name: 'Pop', category: 'Custom', curve: { x1: 0.5, y1: 0, x2: 0.6, y2: 1 },
  });
  store = b.store;
  assert.strictEqual(b.renamed, true);
  assert.strictEqual(b.preset.name, 'Pop 2');
  assert.strictEqual(store.libraries[0].presets.length, 2);
  assert.strictEqual(b.preset.builtin, false);

  // Update: renaming to the other preset's name frees the updated preset's own previous name.
  store = lib.updatePresetInLibrary(store, libId, b.preset.id, { name: 'Pop', curve: { x1: 0.6, y1: 0, x2: 0.7, y2: 1 } });
  let updated = store.libraries[0].presets.find((p) => p.id === b.preset.id);
  assert.strictEqual(updated.name, 'Pop 2');
  assert.deepStrictEqual(updated.curve, { x1: 0.6, y1: 0, x2: 0.7, y2: 1 });
  assert.strictEqual(updated.builtin, false);
  // Updating its own name to its current name should not rename.
  store = lib.updatePresetInLibrary(store, libId, b.preset.id, { name: 'Pop 2' });
  updated = store.libraries[0].presets.find((p) => p.id === b.preset.id);
  assert.strictEqual(updated.name, 'Pop 2');

  store = lib.togglePresetFavorite(store, libId, a.preset.id);
  assert.strictEqual(store.libraries[0].presets.find((p) => p.id === a.preset.id).favorite, true);
  store = lib.togglePresetFavorite(store, libId, a.preset.id);
  assert.strictEqual(!!store.libraries[0].presets.find((p) => p.id === a.preset.id).favorite, false);

  store = lib.duplicatePresetInLibrary(store, libId, a.preset.id);
  const dup = store.libraries[0].presets[store.libraries[0].presets.length - 1];
  assert.strictEqual(dup.name, 'Pop Copy');
  assert.notStrictEqual(dup.id, a.preset.id);
  assert.strictEqual(dup.builtin, false);
  assert.strictEqual(!!dup.favorite, false);

  store = lib.deletePresetFromLibrary(store, libId, dup.id);
  assert.ok(!store.libraries[0].presets.some((p) => p.id === dup.id));
  assert.strictEqual(store.libraries[0].presets.length, 2);
});

test('export/import round trip, new-library import, and merge flattening', () => {
  let store = lib.emptyStore();
  const libId = store.libraries[0].id;
  const builtinCopy = lib.addPresetToLibrary(store, libId, {
    name: 'Ease', category: 'Basic', curve: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 }, builtin: true,
  });
  store = builtinCopy.store;
  store = lib.renameLibrary(store, libId, 'Studio Pack');
  const added = lib.addPresetToLibrary(store, libId, {
    name: 'Springy', category: 'Elastic', advanced: { kind: 'elastic', direction: 'out' }, description: 'spring',
  });
  store = added.store;
  store = lib.togglePresetFavorite(store, libId, added.preset.id);

  const exported = lib.exportLibrary(lib.getActiveLibrary(store));
  const raw = JSON.parse(exported);
  assert.strictEqual(raw.format, lib.LIBRARY_FORMAT);
  assert.strictEqual(raw.version, lib.LIBRARY_VERSION);
  assert.strictEqual(raw.library.name, 'Studio Pack');
  assert.strictEqual(raw.library.presets.length, 2);
  assert.strictEqual(raw.library.presets[1].favorite, true);

  const parsed = lib.parseImport(exported);
  assert.strictEqual(parsed.errors.length, 0);
  assert.strictEqual(parsed.libraries.length, 1);
  assert.strictEqual(parsed.libraryName, 'Studio Pack');
  assert.strictEqual(parsed.presets.length, 0, 'single-library files expose presets through libraries only');
  const parsedPresets = parsed.libraries[0].presets;
  assert.strictEqual(parsedPresets.length, 2);
  assert.strictEqual(parsedPresets[1].advanced.kind, 'elastic');
  assert.strictEqual(parsedPresets[1].advanced.direction, 'out');
  assert.strictEqual(parsedPresets[1].favorite, true);
  // Imported copies must become user presets, never builtin.
  assert.ok(parsed.libraries[0].presets.every((p) => p.builtin === false));

  // Import as new library.
  const importedNew = lib.importIntoLibrary(store, libId, parsed, 'new');
  assert.strictEqual(importedNew.librariesAdded, 1);
  assert.strictEqual(importedNew.added, 0);
  assert.strictEqual(importedNew.store.libraries.length, 2);
  const newLib = importedNew.store.libraries[1];
  assert.strictEqual(newLib.name, 'Studio Pack 2', 'existing Studio Pack name forces a suffix');
  assert.strictEqual(newLib.presets.length, 2);
  assert.ok(newLib.presets.every((p) => p.builtin === false));
  assert.strictEqual(importedNew.store.libraries[0].presets.length, 2, 'existing library must not receive duplicate loose presets');
  // Importing again creates another uniquely named library.
  const importedAgain = lib.importIntoLibrary(importedNew.store, libId, parsed, 'new');
  assert.strictEqual(importedAgain.store.libraries.length, 3);
  assert.strictEqual(importedAgain.store.libraries[2].name, 'Studio Pack 3');

  // Export all libraries format.
  const exportedAll = lib.exportAllLibraries(importedAgain.store);
  const rawAll = JSON.parse(exportedAll);
  assert.ok(Array.isArray(rawAll.libraries) && rawAll.libraries.length === 3);
  const parsedAll = lib.parseImport(exportedAll);
  assert.strictEqual(parsedAll.errors.length, 0);
  assert.strictEqual(parsedAll.libraries.length, 3);

  // Explicit merge flattens imported libraries into the active library instead of adding new libraries.
  const mergeStore = lib.emptyStore();
  const mergeLibId = mergeStore.libraries[0].id;
  const withExisting = lib.addPresetToLibrary(mergeStore, mergeLibId, {
    name: 'Ease', category: 'Basic', curve: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 },
  }).store;
  const mergeInput = lib.parseImport(JSON.stringify({
    format: lib.LIBRARY_FORMAT, version: 1,
    libraries: [
      { name: 'Pack A', presets: [
        { name: 'ease', category: 'Basic', curve: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 }, builtin: true },
        { name: 'Merge A', category: 'Custom', curve: { x1: 0.1, y1: 0, x2: 0.2, y2: 1 } },
      ] },
      { name: 'Pack B', presets: [
        { name: 'Merge A', category: 'Custom', curve: { x1: 0.8, y1: 0, x2: 0.9, y2: 1 } },
        { name: 'Merge B', category: 'Elastic', advanced: { kind: 'elastic', direction: 'in' } },
      ] },
    ],
  }));
  assert.strictEqual(mergeInput.libraries.length, 2);
  const merged = lib.importIntoLibrary(withExisting, mergeLibId, mergeInput, 'merge');
  assert.strictEqual(merged.librariesAdded, 0);
  assert.strictEqual(merged.store.libraries.length, 1, 'merge must not add library entries');
  const mergedNames = merged.store.libraries[0].presets.map((p) => p.name);
  assert.deepStrictEqual(mergedNames, ['Ease', 'Merge A', 'Merge A 2', 'Merge B']);
  assert.strictEqual(merged.added, 3);
  assert.strictEqual(merged.renamed, 1);
  assert.ok(merged.store.libraries[0].presets.every((p) => p.builtin === false));
  assert.deepStrictEqual(merged.store.libraries[0].presets[2].curve, { x1: 0.8, y1: 0, x2: 0.9, y2: 1 });
  assert.strictEqual(merged.store.libraries[0].presets[3].advanced.kind, 'elastic');
});

test('parseImport rejects malformed, foreign and future-format files', () => {
  assert.ok(lib.parseImport('not json').errors.some((e) => /valid JSON/i.test(e)));
  assert.ok(lib.parseImport('42').errors.length > 0);
  assert.ok(lib.parseImport(JSON.stringify({ format: 'other-app', presets: [] })).errors.some((e) => /Unsupported library format/i.test(e)));
  assert.ok(lib.parseImport(JSON.stringify({ format: lib.LIBRARY_FORMAT, version: 99, presets: [] })).errors.some((e) => /version 99/i.test(e)));
  assert.ok(lib.parseImport(JSON.stringify({ format: lib.LIBRARY_FORMAT, version: 1 })).errors.some((e) => /No presets or libraries/i.test(e)));

  // Loose presets array.
  const loose = lib.parseImport(JSON.stringify({
    format: lib.LIBRARY_FORMAT, version: 1,
    presets: [
      { name: 'Loose Cubic', category: 'Custom', curve: { x1: 0.3, y1: 0, x2: 0.7, y2: 1 } },
      { name: 'Broken' },
      { name: 'Loose Adv', category: 'Wave', advanced: { kind: 'wave', direction: 'out', cycles: 2, amplitude: 0.1 } },
    ],
  }));
  assert.strictEqual(loose.presets.length, 2);
  assert.strictEqual(loose.errors.length, 1);
  const intoEmpty = lib.importIntoLibrary(lib.emptyStore(), lib.emptyStore().libraries[0].id, loose, 'new');
  assert.strictEqual(intoEmpty.librariesAdded, 0, 'loose presets do not create libraries');
  assert.strictEqual(intoEmpty.added, 2);
  assert.strictEqual(intoEmpty.store.libraries[0].presets.length, 2);
});

test('mergePresets deduplicates identical presets and renames conflicting names', () => {
  const existing = [
    { id: 'p1', name: 'Ease', category: 'Basic', curve: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 } },
    { id: 'p2', name: 'Other', category: 'Custom', curve: { x1: 0.1, y1: 0, x2: 0.2, y2: 1 } },
  ];
  const incoming = [
    { id: 'x1', name: 'ease', category: 'Basic', curve: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 }, builtin: true },
    { id: 'x2', name: 'Other', category: 'Custom', curve: { x1: 0.9, y1: 0, x2: 0.95, y2: 1 }, builtin: true },
    { id: 'x3', name: 'Brand New', category: 'Custom', advanced: { kind: 'bounce', direction: 'out' }, builtin: true },
  ];
  const merged = lib.mergePresets(existing, incoming);
  assert.strictEqual(merged.added, 2);
  assert.strictEqual(merged.renamed, 1);
  assert.strictEqual(merged.presets.length, 4);
  assert.deepStrictEqual(merged.presets.map((p) => p.name), ['Ease', 'Other', 'Other 2', 'Brand New']);
  assert.ok(merged.presets.slice(2).every((p) => p.builtin === false));
  assert.ok(merged.presets.slice(2).every((p) => p.id.indexOf('preset-') === 0));
  // Existing presets are not mutated.
  assert.strictEqual(existing.length, 2);
});

console.log('Flow panel tests: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed > 0 ? 1 : 0);
