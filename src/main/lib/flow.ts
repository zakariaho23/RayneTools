// Flow Easing Engine - After Effects host implementation
// Reads selected keyframes and applies cubic Bezier / baked easing curves.
// Written in ES3-compatible TypeScript so the CEP build can transpile it.

import { runWithUndo, getActiveComp } from './utils';
import { FlowCurve, FlowApplyPayload, FlowSelectionInfo, FlowReadResult, FlowReadInterval, FlowReadSource } from '../../shared/types';

/* ------------------------------------------------------------------ */
/* Small ES3 helpers                                                   */
/* ------------------------------------------------------------------ */

function flowNum(v: any, fallback: number): number {
  var n = Number(v);
  return isFinite(n) ? n : fallback;
}

function flowClamp(v: number, min: number, max: number): number {
  if (v < min) return min;
  if (v > max) return max;
  return v;
}

function flowIsArray(v: any): boolean {
  return v !== null && typeof v === 'object' && typeof v.length === 'number' && typeof v !== 'string';
}

function flowDims(v: any): number {
  if (flowIsArray(v)) return v.length > 0 ? v.length : 1;
  return 1;
}

function flowInArray(arr: number[], value: number): boolean {
  for (var i = 0; i < arr.length; i++) {
    if (arr[i] === value) return true;
  }
  return false;
}

function flowInterpName(t: any): string {
  try {
    if (t === KeyframeInterpolationType.LINEAR) return 'linear';
    if (t === KeyframeInterpolationType.BEZIER) return 'bezier';
    if (t === KeyframeInterpolationType.HOLD) return 'hold';
  } catch (e) {}
  return 'unknown';
}

function flowTrim(s: string): string {
  return String(s == null ? '' : s).replace(/^\s+|\s+$/g, '');
}

/* ------------------------------------------------------------------ */
/* Selection inspection                                                */
/* ------------------------------------------------------------------ */

function flowSelectedKeys(pro: any): number[] {
  var out: number[] = [];
  if (!pro || !pro.selectedKeys) return out;
  var numKeys = flowNum(pro.numKeys, 0);
  for (var i = 0; i < pro.selectedKeys.length; i++) {
    var k = flowNum(pro.selectedKeys[i], -1);
    if (k >= 1 && k <= numKeys && !flowInArray(out, k)) out.push(k);
  }
  out.sort(function (a: number, b: number) { return a - b; });
  return out;
}

function flowPropertyName(pro: any): string {
  if (!pro) return 'Unknown property';
  var name = '';
  try { name = pro.name ? String(pro.name) : ''; } catch (e) {}
  if (!name) {
    try { name = pro.matchName ? String(pro.matchName) : 'Property'; } catch (e2) {}
  }
  return name || 'Property';
}

function flowPropertyMatch(pro: any): string {
  try { return pro && pro.matchName ? String(pro.matchName) : ''; } catch (e) { return ''; }
}

/**
 * After Effects spatial properties (Position, Anchor Point, Point Control, ...)
 * store one temporal ease per side (speed along the motion path in units/sec),
 * not one ease per value dimension.
 */
function flowIsSpatial(pro: any): boolean {
  try { return !!(pro && pro.isSpatial === true); } catch (e) { return false; }
}

/**
 * Travel distance used for spatial temporal ease. After Effects color controls
 * keep 0..1 key values but express temporal speed in 0..255 units.
 */
function flowSpatialDistance(pro: any, vA: any, vB: any, dims: number): number {
  if (!flowIsArray(vA) || !flowIsArray(vB)) {
    return Math.abs(flowNum(vB, 0) - flowNum(vA, 0));
  }
  var sum = 0;
  for (var d = 0; d < dims; d++) {
    var delta = flowNum(vB[d], 0) - flowNum(vA[d], 0);
    sum += delta * delta;
  }
  var dist = Math.sqrt(sum);
  var match = flowPropertyMatch(pro);
  if (match.indexOf('ADBE Color Control') !== -1) dist *= 255;
  return dist;
}

function flowPropertyExpression(pro: any): boolean {
  try { return !!(pro && pro.expressionEnabled && pro.expression && String(pro.expression).length > 0); } catch (e) { return false; }
}

function flowCanApplyNative(pro: any): boolean {
  if (!pro) return false;
  return typeof pro.setTemporalEaseAtKey === 'function' &&
    typeof pro.setInterpolationTypeAtKey === 'function' &&
    typeof pro.keyInTemporalEase === 'function' &&
    typeof pro.keyOutTemporalEase === 'function';
}

function flowCanBake(pro: any): boolean {
  return !!(pro && typeof pro.setValueAtTime === 'function' && typeof pro.keyTime === 'function');
}

function flowInterpolationSummary(pro: any, keys: number[]): string {
  if (!keys || keys.length === 0) return 'none';
  var parts: string[] = [];
  for (var i = 0; i < keys.length && i < 3; i++) {
    var k = keys[i];
    var inT = 'unknown';
    var outT = 'unknown';
    try { if (pro.keyInInterpolationType) inT = flowInterpName(pro.keyInInterpolationType(k)); } catch (e) {}
    try { if (pro.keyOutInterpolationType) outT = flowInterpName(pro.keyOutInterpolationType(k)); } catch (e2) {}
    parts.push(inT + '/' + outT);
  }
  return parts.join(', ');
}

interface FlowTarget {
  pro: any;
  keys: number[];
  pairs: any[];
}

/**
 * Gather everything that can actually be operated on. A pair only exists when
 * two selected keys are directly adjacent, so unrelated keyframes are never
 * disturbed.
 */
function flowCollectTargets(comp: any): { targets: FlowTarget[]; warnings: string[]; unsupported: boolean } {
  var targets: FlowTarget[] = [];
  var warnings: string[] = [];
  var unsupported = false;

  var props: any = comp && comp.selectedProperties ? comp.selectedProperties : [];
  for (var p = 0; p < props.length; p++) {
    var pro: any = props[p];
    if (!pro) continue;

    var selected = flowSelectedKeys(pro);
    if (selected.length === 0) continue;

    var numKeys = flowNum(pro.numKeys, 0);
    if (numKeys < 2) {
      warnings.push(flowPropertyName(pro) + ': needs at least two keyframes.');
      continue;
    }

    if (!flowCanApplyNative(pro) && !flowCanBake(pro)) {
      unsupported = true;
      warnings.push(flowPropertyName(pro) + ': this property does not expose keyframe easing methods.');
      continue;
    }

    var pairs: any[] = [];
    for (var k = 0; k < selected.length - 1; k++) {
      var a = selected[k];
      var b = selected[k + 1];
      if (b === a + 1) pairs.push({ a: a, b: b });
    }

    if (pairs.length === 0) {
      warnings.push(flowPropertyName(pro) + ': select at least two adjacent keyframes.');
      continue;
    }

    if (flowPropertyExpression(pro)) {
      warnings.push(flowPropertyName(pro) + ': an expression is enabled and will override keyframe easing.');
    }

    targets.push({ pro: pro, keys: selected, pairs: pairs });
  }

  return { targets: targets, warnings: warnings, unsupported: unsupported };
}

/* ------------------------------------------------------------------ */
/* Selection info action                                               */
/* ------------------------------------------------------------------ */

export function getFlowSelection(): any {
  var comp = getActiveComp();
  if (!comp) {
    return {
      success: true,
      data: {
        hasComp: false,
        compName: 'No active comp',
        frameRate: 0,
        selectedKeyCount: 0,
        selectedPropertyCount: 0,
        intervalCount: 0,
        properties: [],
        intervals: [],
        hasUnsupported: false,
        warnings: ['Open or select a composition to inspect keyframes.']
      }
    };
  }

  var collected = flowCollectTargets(comp);
  var properties: any[] = [];
  var intervals: any[] = [];
  var keyCount = 0;
  var intervalCount = 0;

  var props: any = comp.selectedProperties ? comp.selectedProperties : [];
  for (var p = 0; p < props.length; p++) {
    var pro: any = props[p];
    if (!pro) continue;
    var selected = flowSelectedKeys(pro);
    if (selected.length === 0) continue;
    keyCount += selected.length;

    var adjacent = 0;
    for (var i = 0; i < selected.length - 1; i++) {
      if (selected[i + 1] === selected[i] + 1) adjacent++;
    }
    intervalCount += adjacent;

    var firstValue: any = null;
    try { firstValue = pro.keyValue(selected[0]); } catch (e) {}

    properties.push({
      name: flowPropertyName(pro),
      matchName: flowPropertyMatch(pro),
      dims: flowDims(firstValue),
      numKeys: flowNum(pro.numKeys, 0),
      selectedKeys: selected.length,
      intervals: adjacent,
      interpolation: flowInterpolationSummary(pro, selected),
      expression: flowPropertyExpression(pro)
    });
  }

  for (var t = 0; t < collected.targets.length; t++) {
    var target = collected.targets[t];
    for (var q = 0; q < target.pairs.length; q++) {
      var pair = target.pairs[q];
      var tA = 0;
      var tB = 0;
      try {
        tA = flowNum(target.pro.keyTime(pair.a), 0);
        tB = flowNum(target.pro.keyTime(pair.b), 0);
      } catch (e2) {}
      intervals.push({
        propertyIndex: t,
        propertyName: flowPropertyName(target.pro),
        keyA: pair.a,
        keyB: pair.b,
        timeA: tA,
        timeB: tB,
        duration: tB - tA
      });
    }
  }

  var info: FlowSelectionInfo = {
    hasComp: true,
    compName: comp.name ? String(comp.name) : 'Composition',
    frameRate: flowNum(comp.frameRate, 0),
    selectedKeyCount: keyCount,
    selectedPropertyCount: properties.length,
    intervalCount: intervalCount,
    properties: properties,
    intervals: intervals,
    hasUnsupported: collected.unsupported,
    warnings: collected.warnings
  };

  return { success: true, data: info };
}

/* ------------------------------------------------------------------ */
/* Read selected keyframe easing                                       */
/* ------------------------------------------------------------------ */

function flowEaseAt(ease: any, dim: number): any {
  if (!ease) return null;
  if (flowIsArray(ease)) {
    if (ease.length === 0) return null;
    var idx = dim < ease.length ? dim : 0;
    return ease[idx];
  }
  return ease;
}

function flowEaseNumber(ease: any, dim: number, field: string, fallback: number): number {
  var item = flowEaseAt(ease, dim);
  if (!item) return fallback;
  try {
    var v = item[field];
    return flowNum(v, fallback);
  } catch (e) {
    return fallback;
  }
}

function flowReadInterval(pro: any, keyA: number, keyB: number, index: number): any {
  var propertyName = flowPropertyName(pro);
  var matchName = flowPropertyMatch(pro);
  var timeA = 0;
  var timeB = 0;
  var valueA: any = null;
  var valueB: any = null;
  try {
    timeA = flowNum(pro.keyTime(keyA), 0);
    timeB = flowNum(pro.keyTime(keyB), 0);
    valueA = pro.keyValue(keyA);
    valueB = pro.keyValue(keyB);
  } catch (e) {
    return { ok: false, error: propertyName + ': could not read keys ' + keyA + '-' + keyB + '.' };
  }

  var duration = timeB - timeA;
  if (duration <= 0.000001) {
    return { ok: false, error: propertyName + ': keys ' + keyA + '-' + keyB + ' share the same time, so no interval can be read.' };
  }

  var dims = Math.min(flowDims(valueA), flowDims(valueB));
  if (dims < 1) dims = 1;

  // Pick the dimension with the largest change for the visual reconstruction.
  var dim = 0;
  var bestDelta = -1;
  for (var d = 0; d < dims; d++) {
    var a = flowIsArray(valueA) ? flowNum(valueA[d], 0) : flowNum(valueA, 0);
    var b = flowIsArray(valueB) ? flowNum(valueB[d], 0) : flowNum(valueB, 0);
    var delta = Math.abs(b - a);
    if (delta > bestDelta) {
      bestDelta = delta;
      dim = d;
    }
  }
  var va = flowIsArray(valueA) ? flowNum(valueA[dim], 0) : flowNum(valueA, 0);
  var vb = flowIsArray(valueB) ? flowNum(valueB[dim], 0) : flowNum(valueB, 0);
  var dv = vb - va;

  var inType: any = null;
  var outType: any = null;
  try { if (pro.keyInInterpolationType) inType = pro.keyInInterpolationType(keyB); } catch (e2) {}
  try { if (pro.keyOutInterpolationType) outType = pro.keyOutInterpolationType(keyA); } catch (e3) {}

  var notes: string[] = [];
  var approximate = false;
  var curveType: 'bezier' | 'linear' | 'hold' | 'approximate' = 'bezier';
  var curve: FlowCurve = { x1: 0.333, y1: 0.333, x2: 0.667, y2: 0.667 };

  var inTypeName = flowInterpName(inType);
  var outTypeName = flowInterpName(outType);

  if (inTypeName === 'hold' || outTypeName === 'hold') {
    curveType = 'hold';
    curve = { x1: 0.333, y1: 0.333, x2: 0.667, y2: 0.667 };
    approximate = true;
    notes.push('HOLD interpolation on this interval. Loaded as a Step approximation; edit and bake it to reproduce the hold with sampled keys.');
  } else if (inTypeName === 'linear' && outTypeName === 'linear') {
    curveType = 'linear';
    curve = { x1: 0.333, y1: 0.333, x2: 0.667, y2: 0.667 };
    notes.push('LINEAR interpolation on both sides of this interval.');
  } else {
    var outEase: any = null;
    var inEase: any = null;
    try { outEase = pro.keyOutTemporalEase(keyA); } catch (e4) {}
    try { inEase = pro.keyInTemporalEase(keyB); } catch (e5) {}

    var outInf = flowEaseNumber(outEase, dim, 'influence', 33.333);
    var inInf = flowEaseNumber(inEase, dim, 'influence', 33.333);
    var outSpeed = flowEaseNumber(outEase, dim, 'speed', 0);
    var inSpeed = flowEaseNumber(inEase, dim, 'speed', 0);

    var x1 = flowClamp(outInf / 100, 0.001, 0.999);
    var x2 = flowClamp(1 - inInf / 100, 0.001, 0.999);

    var y1 = x1;
    var y2 = x2;
    // Spatial properties move along one path: speed is scalar along the path,
    // so recovery uses the total travel distance rather than a single dimension.
    var spatial = flowIsSpatial(pro);
    var travel = spatial ? flowSpatialDistance(pro, valueA, valueB, dims) : dv;
    if (Math.abs(travel) > 0.000001) {
      var slopeStart = outSpeed * duration / travel;
      var slopeEnd = inSpeed * duration / travel;
      y1 = slopeStart * x1;
      y2 = 1 - slopeEnd * (1 - x2);
    } else {
      notes.push('The value does not change across this interval, so its handle slopes cannot be recovered.');
      approximate = true;
    }

    var y1Clamped = flowClamp(y1, -2, 3);
    var y2Clamped = flowClamp(y2, -2, 3);
    if (Math.abs(y1Clamped - y1) > 0.001 || Math.abs(y2Clamped - y2) > 0.001) {
      approximate = true;
      notes.push('Reconstructed handles exceeded the editor range and were clamped.');
    }

    curve = { x1: x1, y1: y1Clamped, x2: x2, y2: y2Clamped };

    if (dims > 1 && !spatial) {
      approximate = true;
      notes.push('Multi-dimensional value: reconstructed from dimension ' + (dim + 1) + ' of ' + dims + ' (largest change). Other dimensions may use different easing.');
    }
    if (spatial) {
      notes.push('Spatial property: reconstructed from path speed and travel distance across all dimensions.');
    }
    if (outInf < 0.1 || outInf > 99.9 || inInf < 0.1 || inInf > 99.9) {
      approximate = true;
      notes.push('Influence at the 0–100% limit was clamped to the editor range.');
    }
    if (inTypeName !== 'bezier' || outTypeName !== 'bezier') {
      curveType = 'approximate';
      approximate = true;
      notes.push('Mixed interpolation (out ' + outTypeName + ' / in ' + inTypeName + ') is approximated as a Bézier curve.');
    } else if (!approximate) {
      notes.push('Native Bézier temporal ease reconstructed from influence and speed.');
    }
  }

  var source: FlowReadSource = {
    propertyName: propertyName,
    matchName: matchName,
    dims: dims,
    dimension: dim,
    keyA: keyA,
    keyB: keyB,
    timeA: timeA,
    timeB: timeB,
    duration: duration,
    valueA: va,
    valueB: vb,
    inType: inTypeName,
    outType: outTypeName
  };

  var interval: FlowReadInterval = {
    index: index,
    propertyName: propertyName,
    matchName: matchName,
    keyA: keyA,
    keyB: keyB,
    timeA: timeA,
    timeB: timeB,
    duration: duration,
    curve: curve,
    curveType: curveType,
    approximate: approximate,
    notes: notes,
    source: source
  };

  return { ok: true, interval: interval };
}

function flowSameReadShape(a: FlowReadInterval, b: FlowReadInterval): boolean {
  if (a.curveType !== b.curveType) return false;
  if (a.approximate !== b.approximate) return false;
  if (a.source.inType !== b.source.inType || a.source.outType !== b.source.outType) return false;
  return Math.abs(a.curve.x1 - b.curve.x1) < 0.0005 &&
    Math.abs(a.curve.y1 - b.curve.y1) < 0.0005 &&
    Math.abs(a.curve.x2 - b.curve.x2) < 0.0005 &&
    Math.abs(a.curve.y2 - b.curve.y2) < 0.0005;
}

export function readFlowKeyframes(payload?: any): any {
  var comp = getActiveComp();
  if (!comp) {
    return { success: false, error: 'No active composition found. Open or select a composition first.' };
  }

  var collected = flowCollectTargets(comp);
  if (collected.targets.length === 0) {
    return {
      success: false,
      error: 'No usable keyframe interval is selected. Select at least two adjacent keyframes on an animatable property.',
      data: { warnings: collected.warnings }
    };
  }

  // Read every adjacent selected pair so multi-interval selections can be
  // inspected one interval at a time.
  var intervals: FlowReadInterval[] = [];
  var readErrors: string[] = [];
  for (var t = 0; t < collected.targets.length; t++) {
    var target = collected.targets[t];
    for (var q = 0; q < target.pairs.length; q++) {
      var pair = target.pairs[q];
      var read = flowReadInterval(target.pro, pair.a, pair.b, intervals.length);
      if (read.ok && read.interval) intervals.push(read.interval);
      else if (read.error) readErrors.push(read.error);
    }
  }

  if (intervals.length === 0) {
    return {
      success: false,
      error: readErrors.length > 0 ? readErrors[0] : 'No readable keyframe interval was found.',
      data: { warnings: collected.warnings.concat(readErrors) }
    };
  }

  var totalSelected = 0;
  for (var s = 0; s < collected.targets.length; s++) totalSelected += collected.targets[s].keys.length;

  var requested = payload && payload.intervalIndex !== undefined ? Math.floor(flowNum(payload.intervalIndex, 0)) : 0;
  if (requested < 0) requested = 0;
  if (requested >= intervals.length) requested = intervals.length - 1;

  var approxCount = 0;
  for (var a = 0; a < intervals.length; a++) {
    if (intervals[a].approximate) approxCount++;
  }
  var mixed = false;
  for (var m = 1; m < intervals.length; m++) {
    if (!flowSameReadShape(intervals[0], intervals[m])) {
      mixed = true;
      break;
    }
  }

  var picked = intervals[requested];
  var notes: string[] = [];
  for (var n = 0; n < picked.notes.length; n++) notes.push(picked.notes[n]);
  if (notes.length === 0) {
    notes.push('Native Bézier temporal ease reconstructed from influence and speed.');
  }
  intervals[requested].notes = notes;

  var summary = 'Read ' + intervals.length + ' interval' + (intervals.length === 1 ? '' : 's') +
    ' across ' + collected.targets.length + ' propert' + (collected.targets.length === 1 ? 'y' : 'ies');
  if (approxCount > 0) summary += ' · ' + approxCount + ' approximated';
  if (mixed) summary += ' · mixed easing';

  var result: FlowReadResult = {
    curve: picked.curve,
    curveType: picked.curveType,
    approximate: picked.approximate,
    notes: notes,
    source: picked.source,
    selectedKeyCount: totalSelected,
    intervalIndex: requested,
    intervalCount: intervals.length,
    intervals: intervals,
    approximateCount: approxCount,
    mixed: mixed,
    summary: summary
  };

  return { success: true, data: result, message: summary };
}

/* ------------------------------------------------------------------ */
/* Curve maths (host fallback for baking)                              */
/* ------------------------------------------------------------------ */

function flowCubic(t: number, p1: number, p2: number): number {
  var mt = 1 - t;
  return 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t;
}

function flowCubicDerivative(t: number, p1: number, p2: number): number {
  var mt = 1 - t;
  return 3 * mt * mt * p1 + 6 * mt * t * (p2 - p1) + 3 * t * t * (1 - p2);
}

function flowCubicYAtX(x: number, curve: FlowCurve): number {
  var target = flowClamp(x, 0, 1);
  var x1 = flowClamp(flowNum(curve.x1, 0.333), 0, 1);
  var x2 = flowClamp(flowNum(curve.x2, 0.667), 0, 1);
  var t = target;
  for (var i = 0; i < 12; i++) {
    var estimate = flowCubic(t, x1, x2) - target;
    if (Math.abs(estimate) < 0.000000001) return flowCubic(t, flowNum(curve.y1, 0.333), flowNum(curve.y2, 0.667));
    var slope = flowCubicDerivative(t, x1, x2);
    if (Math.abs(slope) < 0.0000001) break;
    t = t - estimate / slope;
    if (t < 0) t = 0;
    if (t > 1) t = 1;
  }
  var lo = 0;
  var hi = 1;
  t = target;
  for (var j = 0; j < 48; j++) {
    var value = flowCubic(t, x1, x2);
    if (Math.abs(value - target) < 0.000000001) break;
    if (value < target) lo = t; else hi = t;
    t = (lo + hi) / 2;
  }
  return flowCubic(t, flowNum(curve.y1, 0.333), flowNum(curve.y2, 0.667));
}

function flowSampleAt(samples: number[], fraction: number): number {
  if (!samples || samples.length === 0) return fraction;
  if (samples.length === 1) return flowNum(samples[0], fraction);
  var p = flowClamp(fraction, 0, 1) * (samples.length - 1);
  var i0 = Math.floor(p);
  var i1 = i0 + 1;
  if (i1 >= samples.length) i1 = samples.length - 1;
  var mix = p - i0;
  var v0 = flowNum(samples[i0], 0);
  var v1 = flowNum(samples[i1], v0);
  return v0 + (v1 - v0) * mix;
}

function flowBuildSamples(curve: FlowCurve, count: number): number[] {
  var out: number[] = [];
  var n = Math.max(2, Math.floor(count));
  for (var i = 0; i < n; i++) {
    out.push(flowCubicYAtX(i / (n - 1), curve));
  }
  return out;
}

function flowInterpolate(vA: any, vB: any, amount: number): any {
  if (flowIsArray(vA) && flowIsArray(vB)) {
    var dims = Math.min(vA.length, vB.length);
    var out: any[] = [];
    for (var d = 0; d < dims; d++) {
      var a = flowNum(vA[d], 0);
      var b = flowNum(vB[d], 0);
      out.push(a + (b - a) * amount);
    }
    return out;
  }
  var sa = flowNum(vA, 0);
  var sb = flowNum(vB, 0);
  return sa + (sb - sa) * amount;
}

function flowEaseArray(source: any, dims: number, defaultSpeed: number, defaultInf: number): KeyframeEase[] {
  var out: KeyframeEase[] = [];
  for (var d = 0; d < dims; d++) {
    var speed = defaultSpeed;
    var influence = defaultInf;
    var item = flowEaseAt(source, d);
    if (item) {
      speed = flowEaseNumber(source, d, 'speed', defaultSpeed);
      influence = flowEaseNumber(source, d, 'influence', defaultInf);
    }
    out.push(new KeyframeEase(speed, flowClamp(influence, 0.1, 100)));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Apply                                                               */
/* ------------------------------------------------------------------ */

function flowApplyNative(target: FlowTarget, payload: FlowApplyPayload, warnings: string[]): { modified: number; pairs: number; added: number } {
  var pro = target.pro;
  var curve = payload.curve;
  var direction = payload.direction || 'both';
  var modified = 0;
  var pairsDone = 0;

  if (!flowCanApplyNative(pro)) {
    warnings.push(flowPropertyName(pro) + ': native temporal easing is not available.');
    return { modified: 0, pairs: 0, added: 0 };
  }

  var y1 = flowNum(curve.y1, 0.333);
  var y2 = flowNum(curve.y2, 0.667);
  if (direction !== 'in' && direction !== 'out' && direction !== 'both') direction = 'both';
  var x1 = flowClamp(flowNum(curve.x1, 0.333), 0.001, 0.999);
  var x2 = flowClamp(flowNum(curve.x2, 0.667), 0.001, 0.999);
  var outInfluence = flowClamp(x1 * 100, 0.1, 100);
  var inInfluence = flowClamp((1 - x2) * 100, 0.1, 100);

  for (var p = 0; p < target.pairs.length; p++) {
    var a = target.pairs[p].a;
    var b = target.pairs[p].b;
    var tA = 0;
    var tB = 0;
    var vA: any = null;
    var vB: any = null;
    try {
      tA = flowNum(pro.keyTime(a), 0);
      tB = flowNum(pro.keyTime(b), 0);
      vA = pro.keyValue(a);
      vB = pro.keyValue(b);
    } catch (e) {
      warnings.push(flowPropertyName(pro) + ': could not read keys ' + a + '-' + b + '.');
      continue;
    }

    var dt = tB - tA;
    if (dt <= 0.000001) {
      warnings.push(flowPropertyName(pro) + ': keys ' + a + '-' + b + ' have no time span.');
      continue;
    }

    var dims = Math.min(flowDims(vA), flowDims(vB));
    if (dims < 1) dims = 1;
    var spatial = flowIsSpatial(pro);
    var easeCount = spatial ? 1 : dims;

    var outEase: KeyframeEase[] = [];
    var inEase: KeyframeEase[] = [];
    if (spatial) {
      // After Effects expects a single KeyframeEase per side for spatial
      // properties, with speed measured along the motion path (units/sec).
      var travel = flowSpatialDistance(pro, vA, vB, dims);
      var spatialOut = 0;
      var spatialIn = 0;
      if (travel > 0.0000001) {
        spatialOut = (y1 / x1) * (travel / dt);
        spatialIn = ((1 - y2) / (1 - x2)) * (travel / dt);
      }
      spatialOut = flowClamp(spatialOut, -10000000, 10000000);
      spatialIn = flowClamp(spatialIn, -10000000, 10000000);
      outEase.push(new KeyframeEase(spatialOut, outInfluence));
      inEase.push(new KeyframeEase(spatialIn, inInfluence));
    } else {
      for (var d = 0; d < dims; d++) {
        var av = flowIsArray(vA) ? flowNum(vA[d], 0) : flowNum(vA, 0);
        var bv = flowIsArray(vB) ? flowNum(vB[d], 0) : flowNum(vB, 0);
        var dv = bv - av;

        var outSpeed = 0;
        var inSpeed = 0;
        if (Math.abs(dv) > 0.0000001) {
          outSpeed = (y1 / x1) * (dv / dt);
          inSpeed = ((1 - y2) / (1 - x2)) * (dv / dt);
        }

        // Extremely large speeds can be rejected by After Effects.
        outSpeed = flowClamp(outSpeed, -10000000, 10000000);
        inSpeed = flowClamp(inSpeed, -10000000, 10000000);

        outEase.push(new KeyframeEase(outSpeed, outInfluence));
        inEase.push(new KeyframeEase(inSpeed, inInfluence));
      }
    }

    try {
      var existingInA = flowEaseArray(pro.keyInTemporalEase(a), easeCount, 0, 33.333);
      var existingOutA = flowEaseArray(pro.keyOutTemporalEase(a), easeCount, 0, 33.333);
      var existingInB = flowEaseArray(pro.keyInTemporalEase(b), easeCount, 0, 33.333);
      var existingOutB = flowEaseArray(pro.keyOutTemporalEase(b), easeCount, 0, 33.333);

      if (direction === 'out' || direction === 'both') {
        var inAtype = KeyframeInterpolationType.BEZIER;
        try { if (pro.keyInInterpolationType) inAtype = pro.keyInInterpolationType(a); } catch (eA) {}
        // After Effects' setTemporalEaseAtKey forces both sides of a key to
        // BEZIER, so restore the untouched side's interpolation type after it.
        pro.setTemporalEaseAtKey(a, existingInA, outEase);
        pro.setInterpolationTypeAtKey(a, inAtype, KeyframeInterpolationType.BEZIER);
        modified++;
      }

      if (direction === 'in' || direction === 'both') {
        var outBtype = KeyframeInterpolationType.BEZIER;
        try { if (pro.keyOutInterpolationType) outBtype = pro.keyOutInterpolationType(b); } catch (eB) {}
        pro.setTemporalEaseAtKey(b, inEase, existingOutB);
        pro.setInterpolationTypeAtKey(b, KeyframeInterpolationType.BEZIER, outBtype);
        modified++;
      }
      pairsDone++;
    } catch (err: any) {
      warnings.push(flowPropertyName(pro) + ': keys ' + a + '-' + b + ' could not be eased (' + (err && err.message ? err.message : String(err)) + ').');
    }
  }

  return { modified: modified, pairs: pairsDone, added: 0 };
}

function flowApplyBake(target: FlowTarget, payload: FlowApplyPayload, frameRate: number, warnings: string[]): { added: number; pairs: number; modified: number } {
  var pro = target.pro;
  var added = 0;
  var pairsDone = 0;
  var samples = payload.samples && payload.samples.length >= 2 ? payload.samples : null;
  var direction = payload.direction || 'both';
  if (direction !== 'in' && direction !== 'out' && direction !== 'both') direction = 'both';

  if (!flowCanBake(pro)) {
    warnings.push(flowPropertyName(pro) + ': baked keyframes are not supported on this property.');
    return { added: 0, pairs: 0, modified: 0 };
  }

  var holdType = payload.hold ? KeyframeInterpolationType.HOLD : KeyframeInterpolationType.LINEAR;

  // Work backwards so inserting keys into a later interval never shifts the
  // indices of an earlier pair.
  for (var p = target.pairs.length - 1; p >= 0; p--) {
    var a = target.pairs[p].a;
    var b = target.pairs[p].b;
    var tA = 0;
    var tB = 0;
    var vA: any = null;
    var vB: any = null;
    try {
      tA = flowNum(pro.keyTime(a), 0);
      tB = flowNum(pro.keyTime(b), 0);
      vA = pro.keyValue(a);
      vB = pro.keyValue(b);
    } catch (e) {
      warnings.push(flowPropertyName(pro) + ': could not read keys ' + a + '-' + b + '.');
      continue;
    }

    var dt = tB - tA;
    if (dt <= 0.000001) {
      warnings.push(flowPropertyName(pro) + ': keys ' + a + '-' + b + ' have no time span.');
      continue;
    }

    var mid = tA + dt * 0.5;
    var fps = frameRate > 0 ? frameRate : 30;
    var frameSteps = Math.round(dt * fps);
    var count = 0;
    var frameCount = Math.round(frameSteps) + 1;
    if (samples) {
      // Resample the supplied curve at frame resolution; never create far more
      // keys than the interval can actually display.
      count = Math.min(samples.length, frameCount);
    } else {
      count = frameCount;
    }
    if (count < 4) count = 4;
    if (count > 181) count = 181;

    var addedForPair = 0;
    try {
      var beforeCount = flowNum(pro.numKeys, 0);
      var dims = Math.min(flowDims(vA), flowDims(vB));
      if (dims < 1) dims = 1;
      var easeCount = flowIsSpatial(pro) ? 1 : dims;
      // Capture both endpoints before inserting keys. After Effects refits
      // ease handles on a Bezier segment when keys are inserted into it, so
      // the untouched endpoint side has to be restored for per-side bakes.
      var origStartInEase = flowEaseArray(pro.keyInTemporalEase(a), easeCount, 0, 33.333);
      var origStartOutEase = flowEaseArray(pro.keyOutTemporalEase(a), easeCount, 0, 33.333);
      var origEndInEase = flowEaseArray(pro.keyInTemporalEase(b), easeCount, 0, 33.333);
      var origEndOutEase = flowEaseArray(pro.keyOutTemporalEase(b), easeCount, 0, 33.333);
      var origStartInType = KeyframeInterpolationType.LINEAR;
      var origStartOutType = KeyframeInterpolationType.LINEAR;
      var origEndInType = KeyframeInterpolationType.LINEAR;
      var origEndOutType = KeyframeInterpolationType.LINEAR;
      try {
        origStartInType = pro.keyInInterpolationType(a);
        origStartOutType = pro.keyOutInterpolationType(a);
        origEndInType = pro.keyInInterpolationType(b);
        origEndOutType = pro.keyOutInterpolationType(b);
      } catch (eType) {}

      if (direction === 'both') {
        // Full-interval bake: interior samples only; the endpoints already exist.
        for (var s = 1; s < count - 1; s++) {
          var fraction = s / (count - 1);
          var eased = samples ? flowSampleAt(samples, fraction) : flowCubicYAtX(fraction, payload.curve);
          var time = tA + dt * fraction;
          pro.setValueAtTime(time, flowInterpolate(vA, vB, eased));
        }
      } else {
        // Side bake: sample only the outgoing (first half) or incoming (second
        // half) portion of the interval and include a key at the midpoint. The
        // opposite endpoint's easing is never modified.
        var steps = Math.floor((count - 1) / 2);
        if (steps < 2) steps = 2;
        if (direction === 'out') {
          for (var oi = 1; oi <= steps; oi++) {
            var of = oi / steps;
            var ox = of * 0.5;
            var oeased = samples ? flowSampleAt(samples, ox) : flowCubicYAtX(ox, payload.curve);
            pro.setValueAtTime(tA + dt * 0.5 * of, flowInterpolate(vA, vB, oeased));
          }
        } else {
          for (var ii = 0; ii < steps; ii++) {
            var inf = ii / steps;
            var inx = 0.5 + inf * 0.5;
            var ineased = samples ? flowSampleAt(samples, inx) : flowCubicYAtX(inx, payload.curve);
            pro.setValueAtTime(mid + dt * 0.5 * inf, flowInterpolate(vA, vB, ineased));
          }
        }
      }
      addedForPair = flowNum(pro.numKeys, 0) - beforeCount;

      // Set baked interior keys to linear (or hold) so they are not eased twice.
      var numKeys = flowNum(pro.numKeys, 0);
      for (var k = 1; k <= numKeys; k++) {
        var kt = 0;
        try { kt = flowNum(pro.keyTime(k), 0); } catch (eK) { continue; }
        var inRange = false;
        if (direction === 'both') {
          inRange = kt > tA + 0.000001 && kt < tB - 0.000001;
        } else if (direction === 'out') {
          inRange = kt > tA + 0.000001 && kt <= mid + 0.000001;
        } else {
          inRange = kt >= mid - 0.000001 && kt < tB - 0.000001;
        }
        if (inRange) {
          try { pro.setInterpolationTypeAtKey(k, holdType, holdType); } catch (eI) {}
        }
      }

      if (direction === 'out' || direction === 'both') {
        try {
          var inAtype = holdType;
          if (pro.keyInInterpolationType) inAtype = pro.keyInInterpolationType(a);
          pro.setInterpolationTypeAtKey(a, inAtype, holdType);
        } catch (eA) {}
      }

      if (direction === 'in' || direction === 'both') {
        try {
          // The original end key has shifted by the number of inserted samples.
          var endIndex = b + addedForPair;
          var outBtype = holdType;
          if (pro.keyOutInterpolationType) outBtype = pro.keyOutInterpolationType(endIndex);
          pro.setInterpolationTypeAtKey(endIndex, holdType, outBtype);
        } catch (eB) {}
      }

      // Per-side bakes leave the opposite endpoint completely untouched.
      if (direction === 'out') {
        try {
          var untouchedEnd = b + addedForPair;
          pro.setTemporalEaseAtKey(untouchedEnd, origEndInEase, origEndOutEase);
          pro.setInterpolationTypeAtKey(untouchedEnd, origEndInType, origEndOutType);
        } catch (eEnd) {}
      } else if (direction === 'in') {
        try {
          pro.setTemporalEaseAtKey(a, origStartInEase, origStartOutEase);
          pro.setInterpolationTypeAtKey(a, origStartInType, origStartOutType);
        } catch (eStart) {}
      }

      added += addedForPair;
      pairsDone++;
    } catch (err: any) {
      warnings.push(flowPropertyName(pro) + ': baking keys ' + a + '-' + b + ' failed (' + (err && err.message ? err.message : String(err)) + ').');
    }
  }

  return { added: added, pairs: pairsDone, modified: 0 };
}

export function applyFlowCurve(payload: FlowApplyPayload): any {
  if (!payload || !payload.curve) {
    return { success: false, error: 'No easing curve supplied.' };
  }

  var mode = payload.mode === 'bake' ? 'bake' : 'native';
  var direction = payload.direction || 'both';
  if (direction !== 'in' && direction !== 'out' && direction !== 'both') direction = 'both';
  var isHold = !!payload.hold;

  var result = runWithUndo('Apply easing curve', function (comp: any) {
    var collected = flowCollectTargets(comp);
    if (collected.targets.length === 0) {
      throw new Error('Select at least two adjacent keyframes on one or more animatable properties.');
    }

    var warnings: string[] = [];
    for (var w = 0; w < collected.warnings.length; w++) warnings.push(collected.warnings[w]);

    var modified = 0;
    var added = 0;
    var pairsDone = 0;
    var propertiesDone = 0;
    var frameRate = flowNum(comp.frameRate, 30);

    for (var t = 0; t < collected.targets.length; t++) {
      var target = collected.targets[t];
      var res: any;
      if (mode === 'bake') {
        res = flowApplyBake(target, payload, frameRate, warnings);
      } else {
        res = flowApplyNative(target, payload, warnings);
      }
      if (res.pairs > 0) {
        propertiesDone++;
        pairsDone += res.pairs;
        modified += res.modified;
        added += res.added;
      }
    }

    if (pairsDone === 0) {
      var reason = warnings.length > 0 ? warnings.join(' ') : 'No compatible keyframe interval was found.';
      throw new Error(reason);
    }

    var dirNote = '';
    if (direction === 'out') dirNote = ' (outgoing side only; incoming sides preserved)';
    else if (direction === 'in') dirNote = ' (incoming side only; outgoing sides preserved)';

    var message = '';
    if (mode === 'bake') {
      var sideNote = '';
      if (direction === 'out') sideNote = ' first half only';
      else if (direction === 'in') sideNote = ' second half only';
      message = 'Baked ' + pairsDone + ' interval' + (pairsDone === 1 ? '' : 's') +
        ' across ' + propertiesDone + ' propert' + (propertiesDone === 1 ? 'y' : 'ies') +
        ' into ' + added + ' sampled key' + (added === 1 ? '' : 's') + sideNote +
        ' at ' + (Math.round(frameRate * 100) / 100) + ' fps (' + (isHold ? 'hold' : 'linear') +
        ' interpolation). Frame-resolution approximation' + dirNote + '; one AE undo group.';
    } else {
      message = 'Applied native temporal ease to ' + pairsDone + ' interval' + (pairsDone === 1 ? '' : 's') +
        ' across ' + propertiesDone + ' propert' + (propertiesDone === 1 ? 'y' : 'ies') +
        ' using keyframe influence and speed' + dirNote + '. No keys were added; exact cubic Bézier timing.';
    }

    return {
      properties: propertiesDone,
      pairs: pairsDone,
      keysModified: modified,
      keysAdded: added,
      mode: mode,
      direction: direction,
      warnings: warnings,
      message: message
    };
  });

  return result;
}
