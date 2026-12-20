// ExtendScript utility library for RayneTools 1.1

// Lightweight ES3 JSON serializer / deserializer for ExtendScript
export var jsonHelper = {
  stringify: function (obj: any): string {
    if (typeof JSON !== 'undefined' && JSON.stringify) {
      try {
        return JSON.stringify(obj);
      } catch (e) {
        // fallback
      }
    }
    return jsonHelper._serialize(obj);
  },

  parse: function (str: string): any {
    if (typeof JSON !== 'undefined' && JSON.parse) {
      try {
        return JSON.parse(str);
      } catch (e) {
        // fallback
      }
    }
    // Safe eval inside ExtendScript
    return eval('(' + str + ')');
  },

  _escapeStr: function (s: string): string {
    return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t') + '"';
  },

  _serialize: function (val: any): string {
    if (val === null) return 'null';
    if (val === undefined) return 'undefined';
    var type = typeof val;
    if (type === 'number' || type === 'boolean') return String(val);
    if (type === 'string') {
      return jsonHelper._escapeStr(val);
    }
    if (val instanceof Array) {
      var arrItems: string[] = [];
      for (var i = 0; i < val.length; i++) {
        arrItems.push(jsonHelper._serialize(val[i]));
      }
      return '[' + arrItems.join(',') + ']';
    }
    if (type === 'object') {
      var objItems: string[] = [];
      for (var k in val) {
        if (Object.prototype.hasOwnProperty.call(val, k)) {
          objItems.push(jsonHelper._escapeStr(String(k)) + ':' + jsonHelper._serialize(val[k]));
        }
      }
      return '{' + objItems.join(',') + '}';
    }
    return '""';
  }
};

/**
 * Helper to reliably identify CompItem across all AE versions
 */
export function isCompItem(item: any): boolean {
  if (!item) return false;
  if (typeof CompItem !== 'undefined' && item instanceof CompItem) return true;
  if (item.typeName === 'Composition' || item.typeName === 'Comp') return true;
  if (item.numLayers !== undefined && item.layers !== undefined && item.frameRate !== undefined) return true;
  return false;
}

/**
 * Returns the currently active or currently viewed CompItem
 */
export function getActiveComp(): CompItem | null {
  if (!app.project) return null;

  // 1. Direct activeItem check
  var item = app.project.activeItem;
  if (isCompItem(item)) {
    return item as CompItem;
  }

  // 2. Check if user has layers selected in any comp currently in timeline
  for (var j = 1; j <= app.project.numItems; j++) {
    var testComp = app.project.item(j);
    if (isCompItem(testComp)) {
      try {
        var comp = testComp as CompItem;
        if (comp.selectedLayers && comp.selectedLayers.length > 0) {
          return comp;
        }
      } catch (e) {
        // ignore
      }
    }
  }

  // 3. Check selected items in project panel
  if (app.project.selection && app.project.selection.length > 0) {
    for (var s = 0; s < app.project.selection.length; s++) {
      var selItem = app.project.selection[s];
      if (isCompItem(selItem)) {
        return selItem as CompItem;
      }
    }
  }

  // 4. Fallback to first available CompItem in project
  for (var k = 1; k <= app.project.numItems; k++) {
    var cItm = app.project.item(k);
    if (isCompItem(cItm)) {
      return cItm as CompItem;
    }
  }

  return null;
}

/**
 * Safely executes an operation within an After Effects Undo Group
 */
export function runWithUndo<T>(undoName: string, operation: (comp: CompItem) => T): { success: boolean; data?: T; error?: string } {
  var comp = getActiveComp();
  if (!comp) {
    return {
      success: false,
      error: 'No active composition found. Please open or select a composition.'
    };
  }

  app.beginUndoGroup('RayneTools: ' + undoName);
  try {
    var result = operation(comp);
    app.endUndoGroup();
    return {
      success: true,
      data: result
    };
  } catch (err: any) {
    app.endUndoGroup();
    return {
      success: false,
      error: err && err.message ? err.message : String(err)
    };
  }
}

/**
 * Format duration in seconds into MM:SS:FF or SS.FF
 */
export function formatTimeCode(seconds: number, fps: number): string {
  var totalFrames = Math.floor(seconds * fps);
  var frames = totalFrames % Math.floor(fps);
  var totalSecs = Math.floor(seconds);
  var mins = Math.floor(totalSecs / 60);
  var secs = totalSecs % 60;

  var pad = function (n: number) { return (n < 10 ? '0' : '') + n; };
  return pad(mins) + ':' + pad(secs) + ':' + pad(frames);
}

/**
 * Extract live comp info for the UI status badge
 */
export function getCompInfoData(): any {
  var comp = getActiveComp();
  if (!comp) {
    return {
      hasActiveComp: false,
      name: 'No Active Comp',
      width: 0,
      height: 0,
      frameRate: 0,
      duration: 0,
      durationFormatted: '00:00:00',
      numLayers: 0,
      selectedLayersCount: 0
    };
  }

  return {
    hasActiveComp: true,
    name: comp.name,
    width: comp.width,
    height: comp.height,
    frameRate: Math.round(comp.frameRate * 100) / 100,
    duration: comp.duration,
    durationFormatted: formatTimeCode(comp.duration, comp.frameRate),
    numLayers: comp.numLayers,
    selectedLayersCount: comp.selectedLayers ? comp.selectedLayers.length : 0
  };
}
