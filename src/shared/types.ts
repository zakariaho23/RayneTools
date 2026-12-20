// Shared TypeScript types between CEP Panel (React) and Host (ExtendScript)

export type AnchorPositionKey = 'TL' | 'TC' | 'TR' | 'ML' | 'C' | 'MR' | 'BL' | 'BC' | 'BR';

export type FitMode = 'width' | 'height' | 'fill' | 'stretch';

export type AspectRatioPreset = '16:9' | '9:16' | '1:1' | '4:5' | '21:9';

export type EasePreset = 'snappy' | 'smooth' | 'expo_in' | 'expo_out' | 'overshoot' | 'linear';

export interface EasePayload {
  preset: EasePreset;
  influence?: number;
}

export interface SequencePayload {
  offsetFrames?: number;
  overlapFrames?: number;
}

export interface FFXPresetPayload {
  path: string;
}

export type FXType =
  | 'motion_tile'
  | 'deep_glow'
  | 'curves'
  | 'cc_lens'
  | 'rsmb'
  | 'chromatic_aberration'
  | 'screen_shake'
  | 'directional_blur';

export type SpawnActionType =
  | 'per_clip_adj'
  | 'precomp_separate'
  | 'null_controller'
  | 'null_parented'
  | 'camera_rig'
  | 'adjustment'
  | 'solid';

export type UtilityActionType =
  | 'clean_unused'
  | 'consolidate'
  | 'purge_cache'
  | 'organize_folders'
  | 'clean_hierarchy';

export interface BeatMarkerPayload {
  thresholdPercent: number;
  markerPrefix?: string;
  createCompMarkers?: boolean;
  createLayerMarkers?: boolean;
  cleanTempLayer?: boolean;
}

/* ------------------------------------------------------------------ */
/* Flow easing graph editor                                            */
/* ------------------------------------------------------------------ */

export interface FlowCurve {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type FlowDirection = 'in' | 'out' | 'both';
export type FlowApplyMode = 'native' | 'bake';

export interface FlowApplyPayload {
  curve: FlowCurve;
  direction: FlowDirection;
  mode: FlowApplyMode;
  /** Normalised eased values, evenly spaced from t=0 to t=1 (used for baking). */
  samples?: number[];
  /** When true, baked keys use HOLD interpolation (step curves). */
  hold?: boolean;
  label?: string;
}

export interface FlowReadPayload {
  intervalIndex?: number;
}

export interface FlowPropertySummary {
  name: string;
  matchName: string;
  dims: number;
  numKeys: number;
  selectedKeys: number;
  intervals: number;
  interpolation: string;
  expression?: boolean;
}

export interface FlowIntervalSummary {
  propertyIndex: number;
  propertyName: string;
  keyA: number;
  keyB: number;
  timeA: number;
  timeB: number;
  duration: number;
}

export interface FlowSelectionInfo {
  hasComp: boolean;
  compName: string;
  frameRate: number;
  selectedKeyCount: number;
  selectedPropertyCount: number;
  intervalCount: number;
  properties: FlowPropertySummary[];
  intervals: FlowIntervalSummary[];
  hasUnsupported: boolean;
  warnings: string[];
}

export interface FlowReadSource {
  propertyName: string;
  matchName: string;
  dims: number;
  dimension: number;
  keyA: number;
  keyB: number;
  timeA: number;
  timeB: number;
  duration: number;
  valueA: number;
  valueB: number;
  inType: string;
  outType: string;
}

export interface FlowReadInterval {
  index: number;
  propertyName: string;
  matchName: string;
  keyA: number;
  keyB: number;
  timeA: number;
  timeB: number;
  duration: number;
  curve: FlowCurve;
  curveType: 'bezier' | 'linear' | 'hold' | 'approximate';
  approximate: boolean;
  notes: string[];
  source: FlowReadSource;
}

export interface FlowReadResult {
  /** Curve for the active interval (kept for single-interval consumers). */
  curve: FlowCurve;
  curveType: 'bezier' | 'linear' | 'hold' | 'approximate';
  approximate: boolean;
  notes: string[];
  source: FlowReadSource;
  selectedKeyCount: number;
  intervalIndex: number;
  intervalCount: number;
  /** Every readable adjacent selected interval, in selection order. */
  intervals: FlowReadInterval[];
  approximateCount: number;
  /** True when the selected intervals do not all share the same easing. */
  mixed: boolean;
  summary: string;
}

export interface FlowApplyResult {
  properties: number;
  pairs: number;
  keysModified: number;
  keysAdded: number;
  mode: FlowApplyMode;
  direction: FlowDirection;
  warnings: string[];
  message?: string;
}

export interface CompInfo {
  hasActiveComp: boolean;
  name: string;
  width: number;
  height: number;
  frameRate: number;
  duration: number;
  durationFormatted: string;
  numLayers: number;
  selectedLayersCount: number;
}

export interface RayneResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface RayneActionPayloadMap {
  'get_comp_info': undefined;
  'spawn_per_clip_adj': undefined;
  'spawn_precomp_separate': undefined;
  'spawn_precomp_all': undefined;
  'spawn_null_controller': { parentSelected: boolean };
  'spawn_camera_rig': undefined;
  'spawn_adj_layer': undefined;
  'spawn_solid': { color?: [number, number, number]; name?: string };
  'spawn_motion_blur': undefined;
  'interpolate_keyframes': undefined;
  'apply_ease_preset': EasePayload;
  'sequence_layers': SequencePayload;
  'split_at_playhead': undefined;
  'snap_anchor': { positionKey: AnchorPositionKey };
  'fit_comp': { mode: FitMode };
  'aspect_ratio': { preset: AspectRatioPreset; width?: number; height?: number };
  'beat_markers': BeatMarkerPayload;
  'audio_keyframes_only': undefined;
  'apply_fx': { fxType: FXType };
  'apply_ffx_preset': FFXPresetPayload;
  'copy_effects': undefined;
  'paste_effects': undefined;
  'remove_all_fx': undefined;
  'clean_project': undefined;
  'clean_hierarchy': undefined;
  'delete_unused_comps': undefined;
  'delete_unused_footage': undefined;
  'consolidate_duplicates': undefined;
  'purge_cache': undefined;
  'organize_folders': undefined;
  'save_project': undefined;
  'quit_ae': undefined;
  'comp_settings': undefined;
  'flow_selection_info': undefined;
  'flow_read_keyframes': FlowReadPayload | undefined;
  'flow_apply_curve': FlowApplyPayload;
}

export type RayneActionType = keyof RayneActionPayloadMap;
