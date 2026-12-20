// Normalised cubic-Bézier easing mathematics.
// A curve maps normalised time x -> normalised progress y. The Bézier parameter
// t is NOT time: x(t) is solved first, then y(t) is evaluated.

import { FlowCurve } from '../../shared/types';

export const CURVE_Y_MIN = -2;
export const CURVE_Y_MAX = 3;

export type AdvancedKind = 'bounce' | 'elastic' | 'wave' | 'step';

export interface AdvancedSpec {
  kind: AdvancedKind;
  direction: 'in' | 'out' | 'inout';
  cycles?: number;
  amplitude?: number;
  steps?: number;
}

export interface AdvancedCurve {
  spec: AdvancedSpec;
  samples: number[];
  label: string;
}

export const LINEAR_CURVE: FlowCurve = { x1: 1 / 3, y1: 1 / 3, x2: 2 / 3, y2: 2 / 3 };
export const EASE_CURVE: FlowCurve = { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 };

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function roundTo(value: number, step: number): number {
  if (step <= 0) return value;
  return Math.round(value / step) * step;
}

export function isArrayValue(value: unknown): value is number[] {
  return Array.isArray(value);
}

/** Cubic Bézier component with P0 = 0 and P3 = 1. */
export function cubicAt(t: number, p1: number, p2: number): number {
  const mt = 1 - t;
  return 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t;
}

export function cubicDerivativeAt(t: number, p1: number, p2: number): number {
  const mt = 1 - t;
  return 3 * mt * mt * p1 + 6 * mt * t * (p2 - p1) + 3 * t * t * (1 - p2);
}

/**
 * Solve x(t) = target for t using Newton-Raphson with a bisection fallback.
 * x1/x2 are assumed to be within [0,1], which guarantees a monotonic x(t).
 */
export function solveTForX(target: number, x1: number, x2: number): number {
  const x = clamp(target, 0, 1);
  let t = x;

  for (let i = 0; i < 8; i++) {
    const estimate = cubicAt(t, x1, x2) - x;
    if (Math.abs(estimate) < 1e-7) return t;
    const slope = cubicDerivativeAt(t, x1, x2);
    if (Math.abs(slope) < 1e-7) break;
    t -= estimate / slope;
    if (t < 0) t = 0;
    if (t > 1) t = 1;
  }

  let low = 0;
  let high = 1;
  t = x;
  for (let i = 0; i < 28; i++) {
    const value = cubicAt(t, x1, x2);
    if (Math.abs(value - x) < 1e-7) break;
    if (value < x) low = t;
    else high = t;
    t = (low + high) / 2;
  }
  return t;
}

/** Evaluate normalised progress at normalised time x. */
export function curveValueAt(x: number, curve: FlowCurve): number {
  const cx = clamp(x, 0, 1);
  const x1 = clamp(curve.x1, 0, 1);
  const x2 = clamp(curve.x2, 0, 1);
  const t = solveTForX(cx, x1, x2);
  return cubicAt(t, curve.y1, curve.y2);
}

/** Sample eased progress at evenly spaced times. Index 0 = t 0, last = t 1. */
export function sampleCubicValues(curve: FlowCurve, count = 65): number[] {
  const n = Math.max(2, Math.floor(count));
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(curveValueAt(i / (n - 1), curve));
  return out;
}

export function interpolateSamples(samples: number[], fraction: number): number {
  if (!samples.length) return fraction;
  if (samples.length === 1) return samples[0];
  const p = clamp(fraction, 0, 1) * (samples.length - 1);
  const i0 = Math.floor(p);
  const i1 = Math.min(i0 + 1, samples.length - 1);
  const mix = p - i0;
  return samples[i0] + (samples[i1] - samples[i0]) * mix;
}

export function sanitizeCurve(curve: FlowCurve): FlowCurve {
  return {
    x1: clamp(Number(curve.x1), 0, 1),
    y1: clamp(Number(curve.y1), CURVE_Y_MIN, CURVE_Y_MAX),
    x2: clamp(Number(curve.x2), 0, 1),
    y2: clamp(Number(curve.y2), CURVE_Y_MIN, CURVE_Y_MAX),
  };
}

export function sameCurve(a: FlowCurve, b: FlowCurve): boolean {
  return (
    Math.abs(a.x1 - b.x1) < 1e-6 &&
    Math.abs(a.y1 - b.y1) < 1e-6 &&
    Math.abs(a.x2 - b.x2) < 1e-6 &&
    Math.abs(a.y2 - b.y2) < 1e-6
  );
}

export function isLinearCurve(curve: FlowCurve): boolean {
  return Math.abs(curve.x1 - curve.y1) < 1e-4 && Math.abs(curve.x2 - curve.y2) < 1e-4;
}

export function hasOvershoot(curve: FlowCurve): boolean {
  return curve.y1 < -1e-4 || curve.y1 > 1 + 1e-4 || curve.y2 < -1e-4 || curve.y2 > 1 + 1e-4;
}

export function startSlope(curve: FlowCurve): number {
  return curve.x1 <= 1e-6 ? 0 : curve.y1 / curve.x1;
}

export function endSlope(curve: FlowCurve): number {
  const denom = 1 - curve.x2;
  return denom <= 1e-6 ? 0 : (1 - curve.y2) / denom;
}

export function formatCurve(curve: FlowCurve, digits = 3): string {
  const f = (n: number) => {
    const rounded = Number(n.toFixed(digits));
    return String(rounded);
  };
  return `${f(curve.x1)}, ${f(curve.y1)}, ${f(curve.x2)}, ${f(curve.y2)}`;
}

export function formatCssCurve(curve: FlowCurve, digits = 3): string {
  return `cubic-bezier(${formatCurve(curve, digits)})`;
}

/** Extract four numbers from raw coordinates or a CSS cubic-bezier() string. */
export function parseCurveInput(input: string): FlowCurve | null {
  if (!input) return null;
  const cleaned = input
    .replace(/cubic-bezier/gi, '')
    .replace(/[()[\]{}]/g, ' ')
    .replace(/;/g, ' ');
  const matches = cleaned.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi);
  if (!matches || matches.length < 4) return null;
  const values = matches.slice(0, 4).map((m) => Number(m));
  if (values.some((v) => !Number.isFinite(v))) return null;
  // X must be inside the normalised time range, otherwise the curve is invalid.
  if (values[0] < 0 || values[0] > 1 || values[2] < 0 || values[2] > 1) return null;
  return sanitizeCurve({ x1: values[0], y1: values[1], x2: values[2], y2: values[3] });
}

export function parseCurveInputDetailed(input: string): { curve: FlowCurve | null; error?: string } {
  const curve = parseCurveInput(input);
  if (curve) return { curve };
  const cleaned = (input || '').replace(/cubic-bezier/gi, '').replace(/[()[\]{}]/g, ' ');
  const matches = cleaned.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi);
  if (!matches || matches.length < 4) {
    return { curve: null, error: 'Enter four values, e.g. cubic-bezier(0.42, 0, 0.58, 1).' };
  }
  const x1 = Number(matches[0]);
  const x2 = Number(matches[2]);
  if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) {
    return { curve: null, error: 'X control points must be between 0 and 1 to keep time monotonic.' };
  }
  return { curve: null, error: 'Values could not be parsed.' };
}

/* ------------------------------------------------------------------ */
/* Advanced (non-Bézier) curves                                        */
/* ------------------------------------------------------------------ */

function bounceOut(t: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  let x = t;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) {
    x -= 1.5 / d1;
    return n1 * x * x + 0.75;
  }
  if (x < 2.5 / d1) {
    x -= 2.25 / d1;
    return n1 * x * x + 0.9375;
  }
  x -= 2.625 / d1;
  return n1 * x * x + 0.984375;
}

function elasticOut(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
}

function directional(baseOut: (t: number) => number, t: number, direction: AdvancedSpec['direction']): number {
  if (direction === 'out') return baseOut(t);
  if (direction === 'in') return 1 - baseOut(1 - t);
  if (t < 0.5) return (1 - baseOut(1 - 2 * t)) / 2;
  return (1 + baseOut(2 * t - 1)) / 2;
}

function advancedValue(spec: AdvancedSpec, t: number): number {
  if (spec.kind === 'step') {
    const steps = Math.max(1, Math.floor(spec.steps || 4));
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return Math.floor(t * steps + 1e-9) / steps;
  }
  if (spec.kind === 'wave') {
    const cycles = Math.max(1, spec.cycles || 3);
    const amplitude = clamp(spec.amplitude ?? 0.22, 0, 2);
    return t + Math.sin(t * Math.PI * 2 * cycles) * Math.sin(Math.PI * t) * amplitude;
  }
  if (spec.kind === 'elastic') {
    return directional(elasticOut, t, spec.direction);
  }
  return directional(bounceOut, t, spec.direction);
}

export function sampleAdvanced(spec: AdvancedSpec, count = 121): number[] {
  const n = Math.max(2, Math.floor(count));
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(advancedValue(spec, i / (n - 1)));
  return out;
}

export function advancedLabel(spec: AdvancedSpec): string {
  if (spec.kind === 'step') return `Step ${Math.max(1, Math.floor(spec.steps || 4))}`;
  if (spec.kind === 'wave') return 'Wave';
  const dir = spec.direction === 'in' ? 'In' : spec.direction === 'out' ? 'Out' : 'In Out';
  return `${spec.kind === 'elastic' ? 'Elastic' : 'Bounce'} ${dir}`;
}

export function advancedInfo(spec: AdvancedSpec): AdvancedCurve {
  return { spec, samples: sampleAdvanced(spec, 121), label: advancedLabel(spec) };
}

/** Build a display path from normalised samples. */
export function samplesToPath(samples: number[], width: number, height: number, x0 = 0, y0 = 0): string {
  if (!samples.length) return '';
  const parts: string[] = [];
  for (let i = 0; i < samples.length; i++) {
    const x = x0 + (i / (samples.length - 1)) * width;
    const y = y0 + (1 - samples[i]) * height;
    parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return parts.join(' ');
}
