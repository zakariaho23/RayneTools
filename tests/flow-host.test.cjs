// Host engine contract tests for the Flow feature (run with `npm run test:host`).
const path = require('path');
const assert = require('assert');
const root = process.cwd();
const esbuild = require(path.join(root, 'node_modules', 'esbuild'));

const built = esbuild.buildSync({
  entryPoints: [path.join(root, 'src/main/lib/flow.ts')],
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'node',
  target: 'es2019',
});
const code = built.outputFiles[0].text;

const INT = { LINEAR: 1, BEZIER: 2, HOLD: 3 };
class KeyframeEase {
  constructor(speed, influence) {
    this.speed = speed;
    this.influence = influence;
  }
}
global.KeyframeEase = KeyframeEase;
global.KeyframeInterpolationType = INT;

const undoLog = [];
global.app = {
  project: { activeItem: null, numItems: 0, selection: [], item: () => null },
  beginUndoGroup(name) { undoLog.push(['begin', name]); },
  endUndoGroup() { undoLog.push(['end']); },
};

// Evaluate the host bundle in this process.
const Module = require('module');
const hostModule = new Module('flow-host-test');
hostModule._compile(code, 'flow-host-test.cjs');
const host = hostModule.exports;

function clone(v) {
  return Array.isArray(v) ? v.slice() : v;
}
function easeArr(dims, speed, influence) {
  const out = [];
  for (let i = 0; i < dims; i++) out.push({ speed, influence });
  return out;
}
function cloneEase(arr) {
  return arr.map((e) => ({ speed: e.speed, influence: e.influence }));
}
function defaultEase(dims) {
  return easeArr(dims, 0, 0);
}

function makeProp(opts) {
  const dims = opts.dims || 1;
  const spatial = !!opts.spatial;
  const easeCount = spatial ? 1 : dims;
  const keys = (opts.keys || []).map((k) => ({
    time: k.time,
    value: clone(k.value),
    inType: k.inType === undefined ? INT.LINEAR : k.inType,
    outType: k.outType === undefined ? INT.LINEAR : k.outType,
    inEase: k.inEase ? cloneEase(k.inEase) : defaultEase(easeCount),
    outEase: k.outEase ? cloneEase(k.outEase) : defaultEase(easeCount),
    selected: !!k.selected,
  }));
  const calls = [];
  const prop = {
    name: opts.name || 'Property',
    matchName: opts.matchName || 'ADBE ' + (opts.name || 'Property'),
    isSpatial: spatial,
    expressionEnabled: !!opts.expression,
    expression: opts.expression || '',
    calls,
    _keys: keys,
    get numKeys() {
      return keys.length;
    },
    get selectedKeys() {
      const out = [];
      for (let i = 0; i < keys.length; i++) if (keys[i].selected) out.push(i + 1);
      return out;
    },
    keyTime(k) {
      if (!keys[k - 1]) throw new Error('bad key index ' + k);
      return keys[k - 1].time;
    },
    keyValue(k) {
      if (!keys[k - 1]) throw new Error('bad key index ' + k);
      return clone(keys[k - 1].value);
    },
    keyInInterpolationType(k) { return keys[k - 1].inType; },
    keyOutInterpolationType(k) { return keys[k - 1].outType; },
    keyInTemporalEase(k) { return cloneEase(keys[k - 1].inEase); },
    keyOutTemporalEase(k) { return cloneEase(keys[k - 1].outEase); },
  };
  if (opts.native !== false) {
    prop.setInterpolationTypeAtKey = function (k, inT, outT) {
      if (!keys[k - 1]) throw new Error('bad key index ' + k);
      if (inT === undefined || outT === undefined) throw new Error('missing interpolation type');
      keys[k - 1].inType = inT;
      keys[k - 1].outType = outT;
      calls.push(['interp', k, inT, outT]);
    };
    prop.setTemporalEaseAtKey = function (k, inEase, outEase) {
      if (!keys[k - 1]) throw new Error('bad key index ' + k);
      if (!Array.isArray(inEase) || !Array.isArray(outEase)) throw new Error('ease arrays required');
      if (inEase.length !== easeCount || outEase.length !== easeCount) {
        throw new Error('ease dims mismatch expected ' + easeCount + ' got ' + inEase.length + '/' + outEase.length);
      }
      for (const e of inEase.concat(outEase)) {
        if (!(e instanceof global.KeyframeEase)) throw new Error('not KeyframeEase');
        if (!Number.isFinite(e.speed) || !Number.isFinite(e.influence)) throw new Error('bad ease values');
        if (e.influence < 0.1 || e.influence > 100) throw new Error('influence out of range ' + e.influence);
      }
      keys[k - 1].inEase = cloneEase(inEase);
      keys[k - 1].outEase = cloneEase(outEase);
      // Real After Effects forces both sides of a key to BEZIER when its
      // temporal ease is set; callers must restore any untouched side.
      keys[k - 1].inType = INT.BEZIER;
      keys[k - 1].outType = INT.BEZIER;
      calls.push(['ease', k]);
    };
  }
  if (opts.bake !== false) {
    prop.setValueAtTime = function (time, value) {
      if (value === undefined || value === null) throw new Error('missing value');
      for (let i = 0; i < keys.length; i++) {
        if (Math.abs(keys[i].time - time) < 1e-7) {
          keys[i].value = clone(value);
          calls.push(['setValue', i + 1, time]);
          return i + 1;
        }
      }
      const key = {
        time,
        value: clone(value),
        inType: INT.LINEAR,
        outType: INT.LINEAR,
        inEase: defaultEase(easeCount),
        outEase: defaultEase(easeCount),
        selected: false,
      };
      // Mimic After Effects refitting the ease handles of the enclosing keys
      // when a new key is inserted between them.
      let prev = null;
      let next = null;
      for (const existing of keys) {
        if (existing.time < time) prev = existing;
        if (existing.time > time && next === null) next = existing;
      }
      if (prev && prev.outType === INT.BEZIER) prev.outEase = easeArr(easeCount, 0, 33.333);
      if (next && next.inType === INT.BEZIER) next.inEase = easeArr(easeCount, 0, 33.333);
      keys.push(key);
      keys.sort((a, b) => a.time - b.time);
      const idx = keys.indexOf(key) + 1;
      calls.push(['insert', idx, time, clone(value)]);
      return idx;
    };
  }
  return prop;
}

function makeComp(props, frameRate) {
  return {
    typeName: 'Composition',
    name: 'TestComp',
    frameRate: frameRate === undefined ? 60 : frameRate,
    width: 1920,
    height: 1080,
    duration: 60,
    numLayers: 1,
    layers: [],
    selectedProperties: props,
  };
}
function activate(comp) {
  global.app.project.activeItem = comp;
}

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
  assert.ok(
    Math.abs(actual - expected) <= (tol === undefined ? 1e-6 : tol),
    (label || 'value') + ': expected ' + expected + ', got ' + actual
  );
}
function findKey(prop, time) {
  return prop._keys.find((k) => Math.abs(k.time - time) < 1e-5);
}

// Independent cubic helper used to verify baked values.
function cubicVal(t, p1, p2) {
  const mt = 1 - t;
  return 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t;
}
function solveY(x, curve) {
  const target = Math.max(0, Math.min(1, x));
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (cubicVal(mid, curve.x1, curve.x2) < target) lo = mid;
    else hi = mid;
  }
  return cubicVal((lo + hi) / 2, curve.y1, curve.y2);
}

const CURVE = { x1: 0.4, y1: 0.2, x2: 0.7, y2: 0.9 };
const EASE_CURVE = { x1: 0.42, y1: 0, x2: 0.58, y2: 1 };

/* ------------------------------------------------------------------ */
/* Selection info                                                      */
/* ------------------------------------------------------------------ */

test('selection info reports no comp', () => {
  activate(null);
  const res = host.getFlowSelection();
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.data.hasComp, false);
  assert.strictEqual(res.data.intervalCount, 0);
});

test('selection info aggregates properties and intervals', () => {
  const pos = makeProp({
    name: 'Position', dims: 3,
    keys: [
      { time: 0, value: [0, 0, 0], selected: true },
      { time: 1, value: [10, 0, 0], selected: true },
      { time: 2, value: [20, 0, 0], selected: true },
      { time: 3, value: [30, 0, 0] },
    ],
  });
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true },
      { time: 1, value: 100, selected: true },
    ],
  });
  const scale = makeProp({
    name: 'Scale', dims: 3,
    keys: [
      { time: 0, value: [100, 100, 100] },
      { time: 1, value: [200, 200, 100], selected: true },
    ],
  });
  activate(makeComp([pos, op, scale], 24));
  const res = host.getFlowSelection();
  assert.strictEqual(res.success, true);
  const data = res.data;
  assert.strictEqual(data.hasComp, true);
  assert.strictEqual(data.compName, 'TestComp');
  assert.strictEqual(data.frameRate, 24);
  assert.strictEqual(data.selectedKeyCount, 6);
  assert.strictEqual(data.selectedPropertyCount, 3);
  assert.strictEqual(data.intervalCount, 3);
  assert.strictEqual(data.properties.length, 3);
  assert.strictEqual(data.properties[0].intervals, 2);
  assert.strictEqual(data.properties[1].intervals, 1);
  assert.strictEqual(data.properties[2].intervals, 0);
  assert.strictEqual(data.properties[0].dims, 3);
  assert.strictEqual(data.intervals.length, 3);
  assert.strictEqual(data.intervals[0].propertyName, 'Position');
  assert.strictEqual(data.intervals[2].propertyName, 'Opacity');
  assert.strictEqual(data.hasUnsupported, false);
  assert.ok(data.warnings.some((w) => w.indexOf('Scale') !== -1 && w.indexOf('adjacent') !== -1));
});

/* ------------------------------------------------------------------ */
/* Read                                                                */
/* ------------------------------------------------------------------ */

test('read requires an active comp', () => {
  activate(null);
  const res = host.readFlowKeyframes();
  assert.strictEqual(res.success, false);
  assert.ok(/No active composition/i.test(res.error));
});

test('read reconstructs exact single-dimension native bezier', () => {
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      {
        time: 0, value: 0, selected: true, inType: INT.BEZIER, outType: INT.BEZIER,
        outEase: easeArr(1, 50, 40),
      },
      {
        time: 0.5, value: 100, selected: true, inType: INT.BEZIER, outType: INT.BEZIER,
        inEase: easeArr(1, 20, 30),
      },
    ],
  });
  activate(makeComp([op], 30));
  const res = host.readFlowKeyframes();
  assert.strictEqual(res.success, true);
  const d = res.data;
  assert.strictEqual(d.curveType, 'bezier');
  assert.strictEqual(d.approximate, false);
  assert.strictEqual(d.intervals.length, 1);
  assert.strictEqual(d.intervalIndex, 0);
  assert.strictEqual(d.intervalCount, 1);
  assert.strictEqual(d.approximateCount, 0);
  assert.strictEqual(d.mixed, false);
  approx(d.curve.x1, 0.4, 1e-9, 'x1');
  approx(d.curve.y1, 0.1, 1e-9, 'y1');
  approx(d.curve.x2, 0.7, 1e-9, 'x2');
  approx(d.curve.y2, 0.97, 1e-9, 'y2');
  assert.strictEqual(d.source.propertyName, 'Opacity');
  assert.strictEqual(d.source.keyA, 1);
  assert.strictEqual(d.source.keyB, 2);
  assert.strictEqual(d.source.dims, 1);
  assert.strictEqual(d.source.inType, 'bezier');
  assert.strictEqual(d.source.outType, 'bezier');
  assert.ok(d.notes.some((n) => /Native Bézier temporal ease reconstructed/.test(n)));
  assert.ok(/Read 1 interval across 1 property/.test(d.summary));
  assert.ok(!/approximated/.test(d.summary));
});

test('read marks multi-dimensional reconstruction as approximate', () => {
  const pos = makeProp({
    name: 'Position', dims: 3,
    keys: [
      {
        time: 0, value: [0, 0, 0], selected: true, inType: INT.BEZIER, outType: INT.BEZIER,
        outEase: easeArr(3, 100, 50),
      },
      {
        time: 1, value: [100, 0, 0], selected: true, inType: INT.BEZIER, outType: INT.BEZIER,
        inEase: easeArr(3, 80, 25),
      },
    ],
  });
  activate(makeComp([pos], 30));
  const d = host.readFlowKeyframes().data;
  assert.strictEqual(d.curveType, 'bezier');
  assert.strictEqual(d.approximate, true);
  assert.strictEqual(d.approximateCount, 1);
  approx(d.curve.x1, 0.5, 1e-9, 'x1');
  approx(d.curve.y1, 0.5, 1e-9, 'y1');
  approx(d.curve.x2, 0.75, 1e-9, 'x2');
  approx(d.curve.y2, 0.8, 1e-9, 'y2');
  assert.strictEqual(d.source.dims, 3);
  assert.strictEqual(d.source.dimension, 0);
  assert.ok(d.notes.some((n) => /Multi-dimensional value/.test(n)));
});

test('read detects linear and hold interpolation', () => {
  const lin = makeProp({
    name: 'Linear Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true, inType: INT.LINEAR, outType: INT.LINEAR },
      { time: 1, value: 100, selected: true, inType: INT.LINEAR, outType: INT.LINEAR },
    ],
  });
  activate(makeComp([lin], 30));
  const dl = host.readFlowKeyframes().data;
  assert.strictEqual(dl.curveType, 'linear');
  assert.strictEqual(dl.approximate, false);
  assert.ok(dl.notes.some((n) => /LINEAR/.test(n)));
  approx(dl.curve.x1, 0.333, 1e-9, 'linear x1');
  approx(dl.curve.y2, 0.667, 1e-9, 'linear y2');

  const hold = makeProp({
    name: 'Held Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true, inType: INT.LINEAR, outType: INT.HOLD },
      { time: 1, value: 100, selected: true, inType: INT.HOLD, outType: INT.LINEAR },
    ],
  });
  activate(makeComp([hold], 30));
  const dh = host.readFlowKeyframes().data;
  assert.strictEqual(dh.curveType, 'hold');
  assert.strictEqual(dh.approximate, true);
  assert.ok(dh.notes.some((n) => /HOLD/.test(n)));
});

test('read marks mixed interpolation as approximate', () => {
  const mix = makeProp({
    name: 'Mixed Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true, inType: INT.LINEAR, outType: INT.LINEAR, outEase: easeArr(1, 0, 33.333) },
      { time: 1, value: 100, selected: true, inType: INT.BEZIER, outType: INT.BEZIER, inEase: easeArr(1, 20, 30) },
    ],
  });
  activate(makeComp([mix], 30));
  const d = host.readFlowKeyframes().data;
  assert.strictEqual(d.curveType, 'approximate');
  assert.strictEqual(d.approximate, true);
  assert.ok(d.notes.some((n) => /Mixed interpolation/.test(n)));
});

test('read handles zero value change as approximate', () => {
  const still = makeProp({
    name: 'Still Opacity', dims: 1,
    keys: [
      { time: 0, value: 50, selected: true, inType: INT.BEZIER, outType: INT.BEZIER, outEase: easeArr(1, 0, 40) },
      { time: 1, value: 50, selected: true, inType: INT.BEZIER, outType: INT.BEZIER, inEase: easeArr(1, 0, 30) },
    ],
  });
  activate(makeComp([still], 30));
  const d = host.readFlowKeyframes().data;
  assert.strictEqual(d.approximate, true);
  assert.ok(d.notes.some((n) => /does not change/.test(n)));
});

test('read returns every selected interval with metadata and respects intervalIndex', () => {
  const pos = makeProp({
    name: 'Position', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true, inType: INT.BEZIER, outType: INT.BEZIER, outEase: easeArr(1, 50, 40) },
      { time: 0.5, value: 100, selected: true, inType: INT.BEZIER, outType: INT.BEZIER, inEase: easeArr(1, 40, 30), outEase: easeArr(1, 25, 20) },
      { time: 1.5, value: 200, selected: true, inType: INT.HOLD, outType: INT.HOLD },
    ],
  });
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true, inType: INT.LINEAR, outType: INT.LINEAR },
      { time: 1, value: 100, selected: true, inType: INT.LINEAR, outType: INT.LINEAR },
    ],
  });
  activate(makeComp([pos, op], 30));
  const res = host.readFlowKeyframes();
  assert.strictEqual(res.success, true);
  const d = res.data;
  assert.strictEqual(d.intervalCount, 3);
  assert.strictEqual(d.intervals.length, 3);
  assert.strictEqual(d.intervalIndex, 0);
  assert.strictEqual(d.mixed, true);
  assert.strictEqual(d.approximateCount, 1);
  assert.ok(/Read 3 intervals across 2 properties/.test(d.summary));
  assert.ok(/1 approximated/.test(d.summary));
  assert.ok(/mixed easing/.test(d.summary));
  assert.strictEqual(d.intervals[0].propertyName, 'Position');
  assert.strictEqual(d.intervals[0].keyA, 1);
  assert.strictEqual(d.intervals[0].keyB, 2);
  approx(d.intervals[0].duration, 0.5, 1e-9, 'interval 0 duration');
  assert.strictEqual(d.intervals[1].propertyName, 'Position');
  assert.strictEqual(d.intervals[1].keyA, 2);
  assert.strictEqual(d.intervals[1].keyB, 3);
  assert.strictEqual(d.intervals[1].curveType, 'hold');
  assert.strictEqual(d.intervals[1].approximate, true);
  assert.strictEqual(d.intervals[2].propertyName, 'Opacity');
  assert.strictEqual(d.intervals[2].curveType, 'linear');
  assert.strictEqual(d.intervals[2].keyA, 1);
  assert.strictEqual(d.intervals[2].keyB, 2);

  const second = host.readFlowKeyframes({ intervalIndex: 1 }).data;
  assert.strictEqual(second.intervalIndex, 1);
  assert.strictEqual(second.curveType, 'hold');
  assert.strictEqual(second.source.propertyName, 'Position');
  assert.strictEqual(second.source.keyB, 3);

  const third = host.readFlowKeyframes({ intervalIndex: 2 }).data;
  assert.strictEqual(third.intervalIndex, 2);
  assert.strictEqual(third.curveType, 'linear');
  assert.strictEqual(third.source.propertyName, 'Opacity');

  const clamped = host.readFlowKeyframes({ intervalIndex: 99 }).data;
  assert.strictEqual(clamped.intervalIndex, 2);
  assert.strictEqual(clamped.source.propertyName, 'Opacity');
});

test('read notes that identical intervals are not mixed', () => {
  const shared = { inType: INT.BEZIER, outType: INT.BEZIER, inEase: easeArr(1, 50, 30), outEase: easeArr(1, 50, 40) };
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true, ...shared },
      { time: 1, value: 100, selected: true, ...shared },
      { time: 2, value: 200, selected: true, ...shared },
    ],
  });
  activate(makeComp([op], 30));
  const d = host.readFlowKeyframes().data;
  assert.strictEqual(d.intervals.length, 2);
  assert.strictEqual(d.mixed, false);
  assert.strictEqual(d.approximateCount, 0);
  assert.ok(!/mixed easing/.test(d.summary));
});

/* ------------------------------------------------------------------ */
/* Native apply                                                        */
/* ------------------------------------------------------------------ */

test('native apply both sides writes exact influence and speed', () => {
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true, inType: INT.LINEAR, outType: INT.LINEAR },
      { time: 1, value: 100, selected: true, inType: INT.LINEAR, outType: INT.LINEAR },
      { time: 2, value: 200, inType: INT.BEZIER, outType: INT.BEZIER, inEase: easeArr(1, 5, 10), outEase: easeArr(1, 6, 20) },
    ],
  });
  activate(makeComp([op], 30));
  undoLog.length = 0;
  const res = host.applyFlowCurve({ curve: CURVE, direction: 'both', mode: 'native' });
  assert.strictEqual(res.success, true);
  const d = res.data;
  assert.strictEqual(d.properties, 1);
  assert.strictEqual(d.pairs, 1);
  assert.strictEqual(d.keysModified, 2);
  assert.strictEqual(d.keysAdded, 0);
  assert.strictEqual(d.mode, 'native');
  assert.strictEqual(d.direction, 'both');
  assert.deepStrictEqual(d.warnings, []);
  assert.ok(/native temporal ease/.test(d.message));
  assert.ok(/No keys were added/.test(d.message));
  assert.ok(/exact cubic Bézier/.test(d.message));
  assert.strictEqual(op.numKeys, 3);
  const a = op._keys[0];
  const b = op._keys[1];
  assert.strictEqual(a.outType, INT.BEZIER);
  assert.strictEqual(a.inType, INT.LINEAR);
  assert.strictEqual(b.inType, INT.BEZIER);
  assert.strictEqual(b.outType, INT.LINEAR);
  approx(a.outEase[0].influence, 40, 1e-9, 'out influence');
  approx(a.outEase[0].speed, 50, 1e-9, 'out speed');
  approx(b.inEase[0].influence, 30, 1e-9, 'in influence');
  approx(b.inEase[0].speed, (0.1 / 0.3) * 100, 1e-9, 'in speed');
  approx(a.inEase[0].speed, 0, 1e-12, 'untouched A incoming ease');
  approx(b.outEase[0].speed, 0, 1e-12, 'untouched B outgoing ease');
  // Unrelated third key untouched.
  assert.strictEqual(op._keys[2].inType, INT.BEZIER);
  assert.strictEqual(op._keys[2].inEase[0].speed, 5);
  assert.strictEqual(op._keys[2].outEase[0].influence, 20);
  // One undo group.
  assert.strictEqual(undoLog.length, 2);
  assert.strictEqual(undoLog[0][0], 'begin');
  assert.ok(/RayneTools:/.test(undoLog[0][1]));
  assert.strictEqual(undoLog[1][0], 'end');
});

test('native apply direction in and out only touch the targeted side', () => {
  const mk = () =>
    makeProp({
      name: 'Opacity', dims: 1,
      keys: [
        { time: 0, value: 0, selected: true, inType: INT.BEZIER, outType: INT.LINEAR, inEase: easeArr(1, 7, 11) },
        { time: 1, value: 100, selected: true, inType: INT.LINEAR, outType: INT.BEZIER, outEase: easeArr(1, 9, 22) },
      ],
    });
  const outProp = mk();
  activate(makeComp([outProp], 30));
  const outRes = host.applyFlowCurve({ curve: CURVE, direction: 'out', mode: 'native' });
  assert.strictEqual(outRes.success, true);
  assert.strictEqual(outRes.data.keysModified, 1);
  assert.ok(/outgoing side only/.test(outRes.data.message));
  assert.strictEqual(outProp._keys[0].outType, INT.BEZIER);
  assert.strictEqual(outProp._keys[1].inType, INT.LINEAR, 'incoming side of end key must stay linear');
  approx(outProp._keys[1].inEase[0].speed, 0, 1e-12);
  approx(outProp._keys[0].inEase[0].speed, 7, 1e-12, 'A incoming ease preserved');
  approx(outProp._keys[0].inEase[0].influence, 11, 1e-12);

  const inProp = mk();
  activate(makeComp([inProp], 30));
  const inRes = host.applyFlowCurve({ curve: CURVE, direction: 'in', mode: 'native' });
  assert.strictEqual(inRes.success, true);
  assert.strictEqual(inRes.data.keysModified, 1);
  assert.ok(/incoming side only/.test(inRes.data.message));
  assert.strictEqual(inProp._keys[1].inType, INT.BEZIER);
  assert.strictEqual(inProp._keys[0].outType, INT.LINEAR, 'outgoing side of start key must stay linear');
  assert.strictEqual(inProp._keys[0].outEase[0].influence, 0);
  approx(inProp._keys[1].outEase[0].speed, 9, 1e-12, 'B outgoing ease preserved');
  approx(inProp._keys[1].outEase[0].influence, 22, 1e-12);
});

test('native apply handles multiple pairs, properties and dimensions', () => {
  const scale = makeProp({
    name: 'Scale', dims: 3,
    keys: [
      { time: 0, value: [0, 0, 100], selected: true },
      { time: 1, value: [100, 50, 100], selected: true },
      { time: 2, value: [200, 100, 100], selected: true },
    ],
  });
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true },
      { time: 0.5, value: 100, selected: true },
    ],
  });
  activate(makeComp([scale, op], 30));
  const res = host.applyFlowCurve({ curve: CURVE, direction: 'both', mode: 'native' });
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.data.properties, 2);
  assert.strictEqual(res.data.pairs, 3);
  assert.strictEqual(res.data.keysModified, 6);
  assert.strictEqual(scale.numKeys, 3);
  assert.strictEqual(scale._keys[0].outEase.length, 3);
  approx(scale._keys[0].outEase[0].influence, 40, 1e-9, 'dim0 influence');
  approx(scale._keys[0].outEase[0].speed, (0.2 / 0.4) * 100, 1e-9, 'dim0 speed');
  approx(scale._keys[0].outEase[1].speed, (0.2 / 0.4) * 50, 1e-9, 'dim1 speed');
  approx(scale._keys[0].outEase[2].speed, 0, 1e-12, 'dim2 static speed');
  assert.strictEqual(scale._keys[1].inType, INT.BEZIER);
  assert.strictEqual(scale._keys[1].outType, INT.BEZIER);
  approx(scale._keys[1].inEase[0].influence, 30, 1e-9, 'key2 incoming influence');
  approx(scale._keys[1].outEase[0].influence, 40, 1e-9, 'key2 outgoing influence');
  approx(scale._keys[2].inEase[0].influence, 30, 1e-9, 'key3 incoming influence');
  approx(op._keys[0].outEase[0].speed, (0.2 / 0.4) * (100 / 0.5), 1e-9, 'opacity speed');
});

test('native apply warns about expressions and reports unsupported properties', () => {
  const expr = makeProp({
    name: 'Opacity', dims: 1,
    expression: 'loopOut()',
    keys: [
      { time: 0, value: 0, selected: true },
      { time: 1, value: 100, selected: true },
    ],
  });
  activate(makeComp([expr], 30));
  const res = host.applyFlowCurve({ curve: CURVE, direction: 'both', mode: 'native' });
  assert.strictEqual(res.success, true);
  assert.ok(res.data.warnings.some((w) => /expression is enabled/.test(w)));

  const unsupported = makeProp({
    name: 'Shape Path', dims: 1, native: false, bake: false,
    keys: [
      { time: 0, value: 0, selected: true },
      { time: 1, value: 100, selected: true },
    ],
  });
  activate(makeComp([unsupported], 30));
  const info = host.getFlowSelection();
  assert.strictEqual(info.data.hasUnsupported, true);
  assert.ok(info.data.warnings.some((w) => /does not expose keyframe easing methods/.test(w)));
  const read = host.readFlowKeyframes();
  assert.strictEqual(read.success, false);
  const apply = host.applyFlowCurve({ curve: CURVE, direction: 'both', mode: 'native' });
  assert.strictEqual(apply.success, false);
});

test('apply rejects missing curve and normalizes invalid direction', () => {
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true },
      { time: 1, value: 100, selected: true },
    ],
  });
  activate(makeComp([op], 30));
  const bad = host.applyFlowCurve({});
  assert.strictEqual(bad.success, false);
  assert.ok(/No easing curve supplied/.test(bad.error));
  const res = host.applyFlowCurve({ curve: CURVE, direction: 'sideways', mode: 'native' });
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.data.direction, 'both');
});

/* ------------------------------------------------------------------ */
/* Bake apply                                                          */
/* ------------------------------------------------------------------ */

test('bake both sides inserts full-interval interior keys at frame rate', () => {
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true, inType: INT.BEZIER, outType: INT.BEZIER },
      { time: 0.5, value: 100, selected: true, inType: INT.BEZIER, outType: INT.BEZIER },
      { time: 2, value: 200, inType: INT.BEZIER, outType: INT.BEZIER, inEase: easeArr(1, 3, 15) },
    ],
  });
  activate(makeComp([op], 60));
  const res = host.applyFlowCurve({ curve: EASE_CURVE, direction: 'both', mode: 'bake' });
  assert.strictEqual(res.success, true);
  const d = res.data;
  assert.strictEqual(d.mode, 'bake');
  assert.strictEqual(d.direction, 'both');
  assert.strictEqual(d.keysAdded, 29);
  assert.strictEqual(d.keysModified, 0);
  assert.ok(/Baked 1 interval/.test(d.message));
  assert.ok(/29 sampled keys/.test(d.message));
  assert.ok(/60 fps/.test(d.message));
  assert.ok(/Frame-resolution approximation/.test(d.message));
  assert.strictEqual(op.numKeys, 32);
  // Evenly spaced at frame rate between 0 and 0.5 s.
  for (let s = 0; s <= 30; s++) {
    const time = (0.5 * s) / 30;
    const key = findKey(op, time);
    assert.ok(key, 'missing baked key at ' + time);
    const expected = 100 * solveY(s / 30, EASE_CURVE);
    approx(key.value, expected, 1e-6, 'baked value at step ' + s);
    // Sides facing inside the interval are linear; outer endpoint sides stay as they were.
    assert.strictEqual(key.inType, s === 0 ? INT.BEZIER : INT.LINEAR, 'baked key in type at ' + s);
    assert.strictEqual(key.outType, s === 30 ? INT.BEZIER : INT.LINEAR, 'baked key out type at ' + s);
  }
  // Original end key shifted and remains at 0.5 s with value 100.
  const end = findKey(op, 0.5);
  assert.strictEqual(end.value, 100);
  assert.strictEqual(end.inType, INT.LINEAR);
  // Unrelated key untouched.
  const other = findKey(op, 2);
  assert.strictEqual(other.inType, INT.BEZIER);
  assert.strictEqual(other.inEase[0].influence, 15);
  assert.strictEqual(other.value, 200);
});

test('bake outgoing side only samples first half and preserves end incoming ease', () => {
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true, inType: INT.BEZIER, outType: INT.BEZIER, inEase: easeArr(1, 4, 12) },
      { time: 1, value: 100, selected: true, inType: INT.BEZIER, outType: INT.BEZIER, inEase: easeArr(1, 8, 25) },
      { time: 2, value: 200, inType: INT.BEZIER, outType: INT.BEZIER },
    ],
  });
  activate(makeComp([op], 60));
  const res = host.applyFlowCurve({ curve: EASE_CURVE, direction: 'out', mode: 'bake' });
  assert.strictEqual(res.success, true);
  const d = res.data;
  assert.strictEqual(d.keysAdded, 30);
  assert.ok(/first half only/.test(d.message));
  assert.ok(/outgoing side only/.test(d.message));
  assert.strictEqual(op.numKeys, 33);
  // Start key: outgoing linear, incoming side preserved.
  assert.strictEqual(op._keys[0].outType, INT.LINEAR);
  assert.strictEqual(op._keys[0].inType, INT.BEZIER);
  assert.strictEqual(op._keys[0].inEase[0].speed, 4);
  // End key: incoming side untouched, still bezier with its ease.
  const end = findKey(op, 1);
  assert.strictEqual(end.inType, INT.BEZIER);
  assert.strictEqual(end.inEase[0].influence, 25);
  assert.strictEqual(end.outType, INT.BEZIER);
  assert.strictEqual(end.value, 100);
  // Keys exist up to the midpoint, none strictly between mid and 1.
  for (let oi = 1; oi <= 30; oi++) {
    const time = 0.5 * (oi / 30);
    const key = findKey(op, time);
    assert.ok(key, 'missing outgoing baked key at ' + time);
    const x = 0.5 * (oi / 30);
    approx(key.value, 100 * solveY(x, EASE_CURVE), 1e-6, 'outgoing baked value at ' + oi);
    assert.strictEqual(key.inType, INT.LINEAR);
    assert.strictEqual(key.outType, INT.LINEAR);
  }
  const between = op._keys.filter((k) => k.time > 0.50001 && k.time < 0.99999);
  assert.strictEqual(between.length, 0, 'no keys should be inserted in the untouched half');
  const after = op._keys.filter((k) => k.time > 1.00001);
  assert.strictEqual(after.length, 1);
  assert.strictEqual(after[0].time, 2);
  assert.strictEqual(after[0].inType, INT.BEZIER);
});

test('bake incoming side only samples second half and preserves start outgoing ease', () => {
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true, inType: INT.BEZIER, outType: INT.BEZIER, outEase: easeArr(1, 6, 18) },
      { time: 1, value: 100, selected: true, inType: INT.BEZIER, outType: INT.BEZIER, outEase: easeArr(1, 3, 9) },
    ],
  });
  activate(makeComp([op], 60));
  const res = host.applyFlowCurve({ curve: EASE_CURVE, direction: 'in', mode: 'bake' });
  assert.strictEqual(res.success, true);
  const d = res.data;
  assert.strictEqual(d.keysAdded, 30);
  assert.ok(/second half only/.test(d.message));
  assert.ok(/incoming side only/.test(d.message));
  assert.strictEqual(op.numKeys, 32);
  // Start key untouched.
  assert.strictEqual(op._keys[0].outType, INT.BEZIER);
  assert.strictEqual(op._keys[0].outEase[0].influence, 18);
  assert.strictEqual(op._keys[0].value, 0);
  // End key incoming becomes linear, outgoing side preserved.
  const end = findKey(op, 1);
  assert.strictEqual(end.inType, INT.LINEAR);
  assert.strictEqual(end.outType, INT.BEZIER);
  assert.strictEqual(end.outEase[0].influence, 9);
  for (let ii = 0; ii < 30; ii++) {
    const time = 0.5 + 0.5 * (ii / 30);
    const key = findKey(op, time);
    assert.ok(key, 'missing incoming baked key at ' + time);
    const x = 0.5 + 0.5 * (ii / 30);
    approx(key.value, 100 * solveY(x, EASE_CURVE), 1e-6, 'incoming baked value at ' + ii);
    assert.strictEqual(key.inType, INT.LINEAR);
    assert.strictEqual(key.outType, INT.LINEAR);
  }
  const before = op._keys.filter((k) => k.time > 0.00001 && k.time < 0.49999);
  assert.strictEqual(before.length, 0, 'no keys should be inserted in the untouched half');
});

test('bake hold uses hold interpolation and samples from supplied samples', () => {
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true },
      { time: 0.5, value: 100, selected: true },
    ],
  });
  activate(makeComp([op], 10));
  const samples = [0, 0.25, 0.25, 0.75, 0.75, 1];
  const res = host.applyFlowCurve({ curve: EASE_CURVE, direction: 'both', mode: 'bake', samples, hold: true });
  assert.strictEqual(res.success, true);
  assert.ok(/hold interpolation/.test(res.data.message));
  assert.strictEqual(res.data.keysAdded, 4);
  assert.strictEqual(op.numKeys, 6);
  const expected = [0, 25, 25, 75, 75, 100];
  for (let s = 0; s < 6; s++) {
    const key = findKey(op, (0.5 * s) / 5);
    assert.ok(key, 'missing hold key ' + s);
    approx(key.value, expected[s], 1e-6, 'hold value ' + s);
    // Endpoint sides facing away from the interval keep their original interpolation.
    const expectIn = s === 0 ? INT.LINEAR : INT.HOLD;
    const expectOut = s === 5 ? INT.LINEAR : INT.HOLD;
    assert.strictEqual(key.inType, expectIn, 'hold in type at ' + s);
    assert.strictEqual(key.outType, expectOut, 'hold out type at ' + s);
  }
});

test('bake resamples supplied samples to frame resolution', () => {
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true },
      { time: 1, value: 100, selected: true },
    ],
  });
  activate(makeComp([op], 2));
  // frameCount = 2 + 1 = 3, clamped to minimum 4 -> 2 interior keys at 1/3 and 2/3.
  const samples = [0, 0.1, 0.5, 0.9, 1];
  const res = host.applyFlowCurve({ curve: EASE_CURVE, direction: 'both', mode: 'bake', samples });
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.data.keysAdded, 2);
  assert.strictEqual(op.numKeys, 4);
  const k1 = findKey(op, 1 / 3);
  const k2 = findKey(op, 2 / 3);
  assert.ok(k1 && k2);
  // interpolateSamples at 1/3 -> p=1.3333 -> .1 + (.5-.1)*.3333 = .2333
  approx(k1.value, 23.333333, 1e-4, 'resampled value 1');
  // at 2/3 -> p=2.6667 -> .5 + (.9-.5)*.6667 = .7667
  approx(k2.value, 76.666667, 1e-4, 'resampled value 2');
});

test('bake processes multiple selected pairs in descending order without index drift', () => {
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true, inType: INT.BEZIER, outType: INT.BEZIER },
      { time: 1, value: 50, selected: true, inType: INT.BEZIER, outType: INT.BEZIER },
      { time: 2, value: 200, selected: true, inType: INT.BEZIER, outType: INT.BEZIER },
    ],
  });
  activate(makeComp([op], 10));
  const res = host.applyFlowCurve({ curve: EASE_CURVE, direction: 'both', mode: 'bake' });
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.data.pairs, 2);
  assert.strictEqual(res.data.keysAdded, 18); // 9 interior keys per 1 s interval at 10 fps
  assert.strictEqual(op.numKeys, 21);
  // Shared selected key retains its original value and original position in time.
  const shared = findKey(op, 1);
  assert.ok(shared, 'shared boundary key missing');
  approx(shared.value, 50, 1e-9, 'shared key value');
  assert.strictEqual(shared.inType, INT.LINEAR);
  assert.strictEqual(shared.outType, INT.LINEAR);
  // First interval values are relative to 0 -> 50.
  for (let s = 1; s <= 9; s++) {
    const t = s / 10;
    const key = findKey(op, t);
    approx(key.value, 50 * solveY(s / 10, EASE_CURVE), 1e-6, 'first interval step ' + s);
  }
  // Second interval values are relative to 50 -> 200.
  for (let s = 1; s <= 9; s++) {
    const t = 1 + s / 10;
    const key = findKey(op, t);
    approx(key.value, 50 + 150 * solveY(s / 10, EASE_CURVE), 1e-6, 'second interval step ' + s);
  }
  const end = findKey(op, 2);
  approx(end.value, 200, 1e-9, 'final value');
  assert.strictEqual(end.inType, INT.LINEAR);
});

test('bake side-only across multiple pairs preserves untouched half of each pair', () => {
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 0, selected: true, inType: INT.BEZIER, outType: INT.BEZIER },
      { time: 1, value: 100, selected: true, inType: INT.BEZIER, outType: INT.BEZIER },
      { time: 2, value: 200, selected: true, inType: INT.BEZIER, outType: INT.BEZIER },
    ],
  });
  activate(makeComp([op], 10));
  const res = host.applyFlowCurve({ curve: EASE_CURVE, direction: 'out', mode: 'bake' });
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.data.pairs, 2);
  // Each pair has 10 steps -> floor(10/2)=5 keys in its first half, times 0.1..0.5 and 1.1..1.5.
  assert.strictEqual(res.data.keysAdded, 10);
  assert.strictEqual(op.numKeys, 13);
  for (let p = 0; p < 2; p++) {
    const base = p;
    for (let oi = 1; oi <= 5; oi++) {
      const t = base + 0.5 * (oi / 5);
      const key = findKey(op, t);
      assert.ok(key, 'missing outgoing key at ' + t);
      const x = 0.5 * (oi / 5);
      approx(key.value, (p === 0 ? 0 : 100) + 100 * solveY(x, EASE_CURVE), 1e-6, 'pair ' + p + ' key ' + oi);
    }
    const untouched = op._keys.filter((k) => k.time > base + 0.50001 && k.time < base + 0.99999);
    assert.strictEqual(untouched.length, 0, 'untouched half should stay key-free for pair ' + p);
  }
  // Shared boundary key (time 1) preserves its incoming side, gets outgoing linear from pair 2.
  const shared = findKey(op, 1);
  assert.strictEqual(shared.inType, INT.BEZIER);
  assert.strictEqual(shared.outType, INT.LINEAR);
  assert.strictEqual(findKey(op, 2).inType, INT.BEZIER);
});

/* ------------------------------------------------------------------ */
/* Round-trip: apply native then read back                             */
/* ------------------------------------------------------------------ */

test('native apply round-trips through read for a single-dimension curve', () => {
  const op = makeProp({
    name: 'Opacity', dims: 1,
    keys: [
      { time: 0, value: 20, selected: true },
      { time: 1, value: 320, selected: true },
    ],
  });
  activate(makeComp([op], 30));
  const applyRes = host.applyFlowCurve({ curve: CURVE, direction: 'both', mode: 'native' });
  assert.strictEqual(applyRes.success, true);
  const read = host.readFlowKeyframes();
  assert.strictEqual(read.success, true);
  const c = read.data.curve;
  approx(c.x1, CURVE.x1, 1e-9, 'x1');
  approx(c.y1, CURVE.y1, 1e-9, 'y1');
  approx(c.x2, CURVE.x2, 1e-9, 'x2');
  approx(c.y2, CURVE.y2, 1e-9, 'y2');
  assert.strictEqual(read.data.approximate, false);
  assert.ok(/Native Bézier temporal ease reconstructed/.test(read.data.notes.join(' ')));
});

/* ------------------------------------------------------------------ */
/* Spatial properties (single ease per side, path-speed semantics)      */
/* ------------------------------------------------------------------ */

test('spatial Position applies one ease per side using path travel distance', () => {
  const pos = makeProp({
    name: 'Position', matchName: 'ADBE Position', dims: 3, spatial: true,
    keys: [
      { time: 0, value: [200, 300, 0], selected: true },
      { time: 1, value: [600, 500, 0], selected: true },
      { time: 2, value: [1000, 900, 0] },
    ],
  });
  activate(makeComp([pos], 30));
  const res = host.applyFlowCurve({ curve: CURVE, direction: 'both', mode: 'native' });
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.data.keysModified, 2);
  assert.strictEqual(res.data.keysAdded, 0);
  const distance = Math.sqrt(400 * 400 + 200 * 200);
  const a = pos._keys[0];
  const b = pos._keys[1];
  assert.strictEqual(a.outEase.length, 1, 'spatial ease array must have exactly one ease');
  assert.strictEqual(b.inEase.length, 1, 'spatial ease array must have exactly one ease');
  approx(a.outEase[0].influence, 40, 1e-9, 'spatial out influence');
  approx(a.outEase[0].speed, (0.2 / 0.4) * distance, 1e-9, 'spatial out speed');
  approx(b.inEase[0].influence, 30, 1e-9, 'spatial in influence');
  approx(b.inEase[0].speed, (0.1 / 0.3) * distance, 1e-9, 'spatial in speed');
  assert.strictEqual(a.outType, INT.BEZIER);
  assert.strictEqual(a.inType, INT.LINEAR, 'start incoming side stays linear');
  assert.strictEqual(b.inType, INT.BEZIER);
  assert.strictEqual(b.outType, INT.LINEAR, 'end outgoing side stays linear');
  assert.strictEqual(pos._keys[2].inType, INT.LINEAR, 'unrelated key untouched');
});

test('spatial Position READ round-trips exactly and notes path-speed reconstruction', () => {
  const pos = makeProp({
    name: 'Position', matchName: 'ADBE Position', dims: 3, spatial: true,
    keys: [
      { time: 0, value: [200, 300, 0], selected: true },
      { time: 1, value: [600, 500, 0], selected: true },
    ],
  });
  activate(makeComp([pos], 30));
  assert.strictEqual(host.applyFlowCurve({ curve: CURVE, direction: 'both', mode: 'native' }).success, true);
  const read = host.readFlowKeyframes();
  assert.strictEqual(read.success, true);
  const d = read.data;
  assert.strictEqual(d.curveType, 'bezier');
  assert.strictEqual(d.approximate, false, 'spatial curve must not be approximate');
  approx(d.curve.x1, CURVE.x1, 1e-9, 'x1');
  approx(d.curve.y1, CURVE.y1, 1e-9, 'y1');
  approx(d.curve.x2, CURVE.x2, 1e-9, 'x2');
  approx(d.curve.y2, CURVE.y2, 1e-9, 'y2');
  assert.strictEqual(d.source.propertyName, 'Position');
  assert.strictEqual(d.source.dims, 3);
  assert.ok(d.notes.some((n) => /Spatial property.*path speed and travel distance/i.test(n)), d.notes.join(' | '));
  assert.ok(/Read 1 interval across 1 property/.test(d.summary) && !/approximated|mixed/.test(d.summary), d.summary);
});

test('spatial Color Control scales travel distance by 255 and round-trips', () => {
  const color = makeProp({
    name: 'Color', matchName: 'ADBE Color Control', dims: 3, spatial: true,
    keys: [
      { time: 0, value: [0.2, 0.4, 0.8], selected: true },
      { time: 1, value: [0.6, 0.6, 0.4], selected: true },
    ],
  });
  activate(makeComp([color], 30));
  const res = host.applyFlowCurve({ curve: CURVE, direction: 'both', mode: 'native' });
  assert.strictEqual(res.success, true);
  const distance = Math.sqrt(0.4 * 0.4 + 0.2 * 0.2 + 0.4 * 0.4) * 255;
  approx(color._keys[0].outEase[0].speed, (0.2 / 0.4) * distance, 1e-9, 'color out speed in 0..255 units');
  approx(color._keys[1].inEase[0].speed, (0.1 / 0.3) * distance, 1e-9, 'color in speed in 0..255 units');
  const read = host.readFlowKeyframes();
  assert.strictEqual(read.success, true);
  assert.strictEqual(read.data.approximate, false);
  approx(read.data.curve.y1, CURVE.y1, 1e-9, 'y1');
  approx(read.data.curve.y2, CURVE.y2, 1e-9, 'y2');
});

test('spatial direction out preserves the untouched incoming side and outer types', () => {
  const pos = makeProp({
    name: 'Position', matchName: 'ADBE Position', dims: 3, spatial: true,
    keys: [
      { time: -0.5, value: [0, 0, 0] },
      {
        time: 0, value: [100, 100, 0], selected: true,
        inType: INT.BEZIER, outType: INT.BEZIER, inEase: easeArr(1, 7, 55), outEase: easeArr(1, 8, 25),
      },
      {
        time: 1, value: [400, 500, 0], selected: true,
        inType: INT.BEZIER, outType: INT.BEZIER, inEase: easeArr(1, 9, 35), outEase: easeArr(1, 10, 20),
      },
      { time: 2, value: [400, 500, 0] },
    ],
  });
  activate(makeComp([pos], 30));
  const res = host.applyFlowCurve({ curve: CURVE, direction: 'out', mode: 'native' });
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.data.keysModified, 1);
  assert.ok(/outgoing side only/.test(res.data.message));
  const start = pos._keys[1];
  const end = pos._keys[2];
  const distance = Math.sqrt(300 * 300 + 400 * 400);
  assert.strictEqual(start.outEase.length, 1);
  approx(start.outEase[0].influence, 40, 1e-9, 'out influence');
  approx(start.outEase[0].speed, 0.5 * distance, 1e-9, 'out speed along path');
  assert.strictEqual(start.outType, INT.BEZIER);
  assert.strictEqual(start.inType, INT.BEZIER, 'start incoming type preserved');
  approx(start.inEase[0].speed, 7, 1e-9, 'start incoming ease preserved');
  approx(start.inEase[0].influence, 55, 1e-9, 'start incoming influence preserved');
  assert.strictEqual(end.inType, INT.BEZIER, 'end incoming type untouched');
  assert.strictEqual(end.inType, INT.BEZIER);
  approx(end.inEase[0].speed, 9, 1e-9, 'end incoming ease untouched');
  approx(end.inEase[0].influence, 35, 1e-9, 'end incoming influence untouched');
  approx(end.outEase[0].speed, 10, 1e-9, 'end outgoing ease untouched');
  assert.strictEqual(pos._keys[0].outType, INT.LINEAR, 'leading guard untouched');
  assert.strictEqual(pos._keys[3].inType, INT.LINEAR, 'trailing guard untouched');
});

test('spatial READ marks zero travel distance as approximate', () => {
  const pos = makeProp({
    name: 'Position', matchName: 'ADBE Position', dims: 3, spatial: true,
    keys: [
      {
        time: 0, value: [100, 100, 0], selected: true,
        outType: INT.BEZIER, outEase: easeArr(1, 10, 40),
      },
      {
        time: 1, value: [100, 100, 0], selected: true,
        inType: INT.BEZIER, inEase: easeArr(1, 10, 30),
      },
    ],
  });
  activate(makeComp([pos], 30));
  const read = host.readFlowKeyframes();
  assert.strictEqual(read.success, true);
  assert.strictEqual(read.data.approximate, true);
  assert.ok(read.data.notes.some((n) => /does not change/.test(n)), read.data.notes.join(' | '));
});

console.log('Host flow tests: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed > 0 ? 1 : 0);
