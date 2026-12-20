// Built-in easing preset library. Every named cubic preset carries its own
// four handle values so selecting it updates the graph immediately.

import { FlowCurve } from '../../shared/types';
import { AdvancedSpec } from './curveMath';

export interface FlowPreset {
  id: string;
  name: string;
  category: string;
  curve?: FlowCurve;
  advanced?: AdvancedSpec;
  description?: string;
  approximate?: boolean;
  builtin?: boolean;
  favorite?: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export const PRESET_CATEGORIES = [
  'Basic',
  'Quad',
  'Cubic',
  'Quart',
  'Quint',
  'Sine',
  'Expo',
  'Circ',
  'Back',
  'Additional',
  'Bounce',
  'Elastic',
  'Wave',
  'Step',
  'Custom',
] as const;

type PresetInput = Omit<FlowPreset, 'id'> & { id: string };

function cubic(name: string, category: string, curve: FlowCurve, description: string, approximate = true): PresetInput {
  return {
    id: `builtin-${category.toLowerCase()}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    category,
    curve,
    description,
    approximate,
    builtin: true,
  };
}

function advanced(name: string, category: string, spec: AdvancedSpec, description: string): PresetInput {
  return {
    id: `builtin-${category.toLowerCase()}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    category,
    advanced: spec,
    description,
    builtin: true,
  };
}

export const BUILTIN_PRESETS: FlowPreset[] = [
  cubic('Linear', 'Basic', { x1: 1 / 3, y1: 1 / 3, x2: 2 / 3, y2: 2 / 3 }, 'Constant progress from start to finish.', false),
  cubic('Ease', 'Basic', { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 }, 'The classic browser ease curve.'),
  cubic('Ease In', 'Basic', { x1: 0.42, y1: 0, x2: 1, y2: 1 }, 'Starts slowly and accelerates.'),
  cubic('Ease Out', 'Basic', { x1: 0, y1: 0, x2: 0.58, y2: 1 }, 'Starts quickly and decelerates.'),
  cubic('Ease In Out', 'Basic', { x1: 0.42, y1: 0, x2: 0.58, y2: 1 }, 'Slow start and slow finish.'),

  cubic('Ease In Quad', 'Quad', { x1: 0.11, y1: 0, x2: 0.5, y2: 0 }, 'Quadratic acceleration.'),
  cubic('Ease Out Quad', 'Quad', { x1: 0.5, y1: 1, x2: 0.89, y2: 1 }, 'Quadratic deceleration.'),
  cubic('Ease In Out Quad', 'Quad', { x1: 0.45, y1: 0, x2: 0.55, y2: 1 }, 'Symmetric quadratic ease.'),

  cubic('Ease In Cubic', 'Cubic', { x1: 0.32, y1: 0, x2: 0.67, y2: 0 }, 'Cubic acceleration.'),
  cubic('Ease Out Cubic', 'Cubic', { x1: 0.33, y1: 1, x2: 0.68, y2: 1 }, 'Cubic deceleration.'),
  cubic('Ease In Out Cubic', 'Cubic', { x1: 0.65, y1: 0, x2: 0.35, y2: 1 }, 'Symmetric cubic ease.'),

  cubic('Ease In Quart', 'Quart', { x1: 0.5, y1: 0, x2: 0.75, y2: 0 }, 'Quartic acceleration.'),
  cubic('Ease Out Quart', 'Quart', { x1: 0.25, y1: 1, x2: 0.5, y2: 1 }, 'Quartic deceleration.'),
  cubic('Ease In Out Quart', 'Quart', { x1: 0.76, y1: 0, x2: 0.24, y2: 1 }, 'Symmetric quartic ease.'),

  cubic('Ease In Quint', 'Quint', { x1: 0.64, y1: 0, x2: 0.78, y2: 0 }, 'Quintic acceleration.'),
  cubic('Ease Out Quint', 'Quint', { x1: 0.22, y1: 1, x2: 0.36, y2: 1 }, 'Quintic deceleration.'),
  cubic('Ease In Out Quint', 'Quint', { x1: 0.83, y1: 0, x2: 0.17, y2: 1 }, 'Symmetric quintic ease.'),

  cubic('Ease In Sine', 'Sine', { x1: 0.12, y1: 0, x2: 0.39, y2: 0 }, 'Gentle sine acceleration.'),
  cubic('Ease Out Sine', 'Sine', { x1: 0.61, y1: 1, x2: 0.88, y2: 1 }, 'Gentle sine deceleration.'),
  cubic('Ease In Out Sine', 'Sine', { x1: 0.37, y1: 0, x2: 0.63, y2: 1 }, 'Gentle symmetric sine ease.'),

  cubic('Ease In Expo', 'Expo', { x1: 0.7, y1: 0, x2: 0.84, y2: 0 }, 'Exponential acceleration.'),
  cubic('Ease Out Expo', 'Expo', { x1: 0.16, y1: 1, x2: 0.3, y2: 1 }, 'Exponential deceleration.'),
  cubic('Ease In Out Expo', 'Expo', { x1: 0.87, y1: 0, x2: 0.13, y2: 1 }, 'Symmetric exponential ease.'),

  cubic('Ease In Circ', 'Circ', { x1: 0.55, y1: 0, x2: 1, y2: 0.45 }, 'Circular acceleration.'),
  cubic('Ease Out Circ', 'Circ', { x1: 0, y1: 0.55, x2: 0.45, y2: 1 }, 'Circular deceleration.'),
  cubic('Ease In Out Circ', 'Circ', { x1: 0.85, y1: 0, x2: 0.15, y2: 1 }, 'Symmetric circular ease.'),

  cubic('Ease In Back', 'Back', { x1: 0.36, y1: 0, x2: 0.66, y2: -0.56 }, 'Anticipation before the move.'),
  cubic('Ease Out Back', 'Back', { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 }, 'Overshoots then settles.'),
  cubic('Ease In Out Back', 'Back', { x1: 0.68, y1: -0.6, x2: 0.32, y2: 1.6 }, 'Anticipation and overshoot.'),

  cubic('Fast Start', 'Additional', { x1: 0.05, y1: 0.7, x2: 0.1, y2: 1 }, 'Immediate movement with a long settle.'),
  cubic('Slow Start', 'Additional', { x1: 0.5, y1: 0, x2: 0.85, y2: 0.3 }, 'Holds back before accelerating.'),
  cubic('Fast Stop', 'Additional', { x1: 0.9, y1: 0.7, x2: 0.95, y2: 1 }, 'Travels quickly, then brakes hard.'),
  cubic('Smooth Stop', 'Additional', { x1: 0.2, y1: 0.9, x2: 0.45, y2: 1 }, 'Soft, weighted landing.'),
  cubic('Sharp', 'Additional', { x1: 0.85, y1: 0, x2: 0.15, y2: 1 }, 'Tight, decisive S-curve.'),
  cubic('Snappy', 'Additional', { x1: 0.2, y1: 0, x2: 0, y2: 1 }, 'Instant response with a clean stop.'),
  cubic('Smooth', 'Additional', { x1: 0.4, y1: 0, x2: 0.2, y2: 1 }, 'Balanced, fluid movement.'),
  cubic('Aggressive', 'Additional', { x1: 0.7, y1: 0, x2: 0.15, y2: 1 }, 'Very fast middle section.'),
  cubic('Heavy', 'Additional', { x1: 0.85, y1: 0, x2: 0.35, y2: 1 }, 'Slow build and weighty settle.'),
  cubic('Floaty', 'Additional', { x1: 0.3, y1: 0, x2: 0.45, y2: 1 }, 'Light, drifting motion.'),

  advanced('Bounce In', 'Bounce', { kind: 'bounce', direction: 'in' }, 'Bounces before arriving. Baked at frame resolution.'),
  advanced('Bounce Out', 'Bounce', { kind: 'bounce', direction: 'out' }, 'Arrives and bounces to a stop. Baked at frame resolution.'),
  advanced('Bounce In Out', 'Bounce', { kind: 'bounce', direction: 'inout' }, 'Bounce at both ends. Baked at frame resolution.'),

  advanced('Elastic In', 'Elastic', { kind: 'elastic', direction: 'in' }, 'Springs into motion. Baked at frame resolution.'),
  advanced('Elastic Out', 'Elastic', { kind: 'elastic', direction: 'out' }, 'Springs into place. Baked at frame resolution.'),
  advanced('Elastic In Out', 'Elastic', { kind: 'elastic', direction: 'inout' }, 'Springs at both ends. Baked at frame resolution.'),

  advanced('Wave', 'Wave', { kind: 'wave', direction: 'out', cycles: 3, amplitude: 0.22 }, 'Rippling travel with a settled finish. Baked at frame resolution.'),

  advanced('Step 4', 'Step', { kind: 'step', direction: 'out', steps: 4 }, 'Four discrete jumps. Baked with hold keys.'),
  advanced('Step 8', 'Step', { kind: 'step', direction: 'out', steps: 8 }, 'Eight discrete jumps. Baked with hold keys.'),

  cubic('Custom 1', 'Additional', { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 }, 'A starting point for your own curve.'),
  cubic('Custom 2', 'Additional', { x1: 0.5, y1: 0, x2: 0.5, y2: 1 }, 'A starting point for your own curve.'),
  cubic('Custom', 'Custom', { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 }, 'Blank starting point for a curve of your own.'),
];

export function filterPresets(
  presets: FlowPreset[],
  query: string,
  category: string,
  favoritesOnly: boolean
): FlowPreset[] {
  const q = query.trim().toLowerCase();
  return presets.filter((preset) => {
    if (favoritesOnly && !preset.favorite) return false;
    if (category !== 'All' && preset.category !== category) return false;
    if (!q) return true;
    const haystack = `${preset.name} ${preset.category} ${preset.description || ''}`.toLowerCase();
    return haystack.indexOf(q) !== -1;
  });
}

export function uniquePresetName(presets: FlowPreset[], desired: string): string {
  const base = desired.trim() || 'Custom Curve';
  const names = new Set(presets.map((p) => p.name.toLowerCase()));
  if (!names.has(base.toLowerCase())) return base;
  let i = 2;
  while (names.has(`${base} ${i}`.toLowerCase())) i++;
  return `${base} ${i}`;
}
