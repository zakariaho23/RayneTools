// ExtendScript ambient definitions for Adobe After Effects

declare interface Item {
  id: number;
  name: string;
  typeName: string;
  parentFolder: FolderItem;
  selected: boolean;
  remove(): void;
}

declare interface FolderItem extends Item {
  items: ItemCollection;
  numItems: number;
  item(index: number): Item;
}

declare interface ItemCollection {
  [index: number]: Item;
  length: number;
  addComp(name: string, width: number, height: number, pixelAspect: number, duration: number, frameRate: number): CompItem;
  addFolder(name: string): FolderItem;
}

declare interface LayerCollection {
  [index: number]: Layer;
  length: number;
  byName(name: string): Layer;
  add(item: Item, duration?: number): AVLayer;
  addNull(duration?: number): AVLayer;
  addSolid(color: number[], name: string, width: number, height: number, pixelAspect: number, duration?: number): AVLayer;
  addCamera(name: string, centerPoint: number[]): CameraLayer;
  addBox(width: number, height: number, depth: number): AVLayer;
  precompose(layerIndices: number[], name: string, moveAllAttributes?: boolean): CompItem;
}

declare interface PropertyValue {
  name?: string;
  matchName?: string;
  propertyValueType?: number;
  parentProperty?: any;
  propertyDepth?: number;
  expression?: string;
  expressionEnabled?: boolean;
  canSetExpression?: boolean;
  value: any;
  dimensionsSeparated?: boolean;
  selectedKeys?: number[];
  isSpatial?: boolean;
  setValue(val: any): void;
  setValueAtTime(time: number, val: any): void;
  numKeys: number;
  keyTime(index: number): number;
  keyValue(index: number): any;
  setValueAtKey(keyIndex: number, newValue: any): void;
  setValuesAtTimes(times: number[], values: any[]): void;
  setTemporalEaseAtKey(keyIndex: number, inTemporalEase: KeyframeEase[], outTemporalEase?: KeyframeEase[]): void;
  setInterpolationTypeAtKey(keyIndex: number, inType: any, outType?: any): void;
  keyInTemporalEase?(keyIndex: number): KeyframeEase[];
  keyOutTemporalEase?(keyIndex: number): KeyframeEase[];
  keyInInterpolationType?(keyIndex: number): any;
  keyOutInterpolationType?(keyIndex: number): any;
  nearestKeyIndex?(time: number): number;
  addKey?(time: number): number;
}

declare interface KeyframeEase {
  speed: number;
  influence: number;
}

declare interface KeyframeEaseConstructor {
  new (speed: number, influence: number): KeyframeEase;
}

declare interface PropertyGroup {
  name: string;
  matchName: string;
  numProperties: number;
  selected?: boolean;
  property(nameOrIndex: string | number): any;
  addProperty(name: string): any;
  remove?(): void;
}

declare interface MarkerValue {
  comment: string;
  duration?: number;
  chapter?: string;
  cuePointName?: string;
  eventCuePoint?: boolean;
}

declare interface MarkerValueConstructor {
  new (comment: string): MarkerValue;
}

declare interface Layer {
  index: number;
  name: string;
  parent: Layer | null;
  inPoint: number;
  outPoint: number;
  startTime: number;
  selected: boolean;
  adjustmentLayer: boolean;
  nullLayer: boolean;
  threeDLayer: boolean;
  enabled: boolean;
  solo: boolean;
  locked: boolean;
  hasAudio: boolean;
  hasVideo: boolean;
  audioActive: boolean;
  width: number;
  height: number;
  transform: PropertyGroup;
  property(nameOrIndex: string | number): any;
  sourceRectAtTime(time: number, preExpression?: boolean): { top: number; left: number; width: number; height: number };
  moveToBeginning(): void;
  moveToEnd(): void;
  moveBefore(layer: Layer): void;
  moveAfter(layer: Layer): void;
  duplicate(): Layer;
  remove(): void;
  applyPreset?(presetFile: any): void;
  toComp(point: number[], time?: number): number[];
  fromComp(point: number[], time?: number): number[];
}

declare interface AVLayer extends Layer {
  source: Item;
  motionBlur: boolean;
}

declare interface CameraLayer extends Layer {}

declare interface CompItem extends Item {
  width: number;
  height: number;
  pixelAspect: number;
  duration: number;
  frameRate: number;
  time: number;
  numLayers: number;
  layers: LayerCollection;
  layer(indexOrName: number | string): Layer;
  selectedLayers: Layer[];
  selectedProperties?: PropertyValue[];
  motionBlur: boolean;
  markerProperty: PropertyValue;
  openInViewer(): void;
}

declare interface Project {
  file: any;
  rootFolder: FolderItem;
  items: ItemCollection;
  activeItem: Item | null;
  numItems: number;
  selection: Item[];
  item(index: number): Item;
  consolidateFootage(): number;
  removeUnusedFootage(): number;
  reduceProject(items: Item[]): number;
  save(file?: any): boolean;
  close(prompt: any): boolean;
}

declare enum PurgeTarget {
  ALL_CACHES = 0,
  UNDO_CACHES = 1,
  SNAPSHOT_CACHES = 2,
  IMAGE_CACHES = 3,
}

declare interface Application {
  project: Project;
  version: string;
  appName: string;
  isoLanguage: string;
  beginUndoGroup(name: string): void;
  endUndoGroup(): void;
  purge(target: PurgeTarget): void;
  executeCommand(commandId: number): void;
  findMenuCommandId(commandName: string): number;
}

declare const app: Application;
declare const MarkerValue: MarkerValueConstructor;
declare const KeyframeEase: KeyframeEaseConstructor;
declare const KeyframeInterpolationType: { LINEAR: any; BEZIER: any; HOLD: any };
declare const SolidSource: any;
declare const CompItem: any;
declare const FolderItem: any;
declare const Item: any;
declare const Layer: any;
declare const CameraLayer: any;
declare const AVLayer: any;
declare const $: any;
