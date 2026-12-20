// Layers automation library for RayneTools 1.1

import { EasePreset, SequencePayload } from '../../shared/types';
import { runWithUndo } from './utils';

/**
 * 1. createPerClipAdjustmentLayers()
 * Loops over comp.selectedLayers.
 * For each selected layer:
 *  - Creates a solid adjustment layer placed immediately above it (adj.moveBefore(layer))
 *  - Sets adj.adjustmentLayer = true
 *  - Matches adj.inPoint = layer.inPoint and adj.outPoint = layer.outPoint, startTime = layer.startTime
 *  - Sets name: ${layer.name} [Adj]
 */
export function createPerClipAdjustmentLayers() {
  return runWithUndo('Per-Clip Adjustment Layers', function (comp) {
    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      // If none selected, create a single comp-length adjustment layer
      var singleAdj = comp.layers.addSolid([1, 1, 1], 'Adjustment Layer', comp.width, comp.height, comp.pixelAspect, comp.duration);
      singleAdj.adjustmentLayer = true;
      singleAdj.moveToBeginning();
      return { count: 1, message: 'Created comp-wide Adjustment Layer (no layers were selected).' };
    }

    var createdCount = 0;
    // Create a copy of the selected layers array
    var layersToProcess: Layer[] = [];
    for (var i = 0; i < selected.length; i++) {
      layersToProcess.push(selected[i]);
    }

    for (var j = 0; j < layersToProcess.length; j++) {
      var targetLayer = layersToProcess[j];
      var adjName = targetLayer.name + ' [Adj]';
      var adjLayer = comp.layers.addSolid(
        [1, 1, 1],
        adjName,
        comp.width,
        comp.height,
        comp.pixelAspect,
        comp.duration
      );

      adjLayer.adjustmentLayer = true;
      adjLayer.startTime = targetLayer.startTime;
      adjLayer.inPoint = targetLayer.inPoint;
      adjLayer.outPoint = targetLayer.outPoint;
      adjLayer.moveBefore(targetLayer);
      createdCount++;
    }

    return {
      count: createdCount,
      message: 'Created ' + createdCount + ' per-clip adjustment layer(s).'
    };
  });
}

/**
 * 2. precomposeSeparately()
 * For each layer in comp.selectedLayers:
 *  - Stores layer's index, inPoint, outPoint, startTime
 *  - Runs comp.layers.precompose([layer.index], layer.name + " [Precomp]", true)
 */
export function precomposeSeparately() {
  return runWithUndo('Precompose Separately', function (comp) {
    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      throw new Error('Please select at least one layer to precompose separately.');
    }

    // Collect layers first. To prevent index mutation conflicts when precomposing,
    // we process layers in descending order of their current index.
    var layersList: Layer[] = [];
    for (var i = 0; i < selected.length; i++) {
      layersList.push(selected[i]);
    }

    // Sort descending by index
    layersList.sort(function (a, b) {
      return b.index - a.index;
    });

    var precompCount = 0;
    for (var k = 0; k < layersList.length; k++) {
      var lyr = layersList[k];
      var precompName = lyr.name + ' [Precomp]';
      var precompItem = comp.layers.precompose([lyr.index], precompName, true);
      precompCount++;
    }

    return {
      count: precompCount,
      message: 'Successfully precomposed ' + precompCount + ' layer(s) separately.'
    };
  });
}

/**
 * 3. createNullController(parentSelected: boolean)
 * Spawns a null layer at comp center with duration matching composition.
 * If parentSelected is true, loops through selected layers and assigns layer.parent = nullLayer.
 */
export function createNullController(parentSelected: boolean) {
  var actionName = parentSelected ? 'Null Controller (Parented)' : 'Null Controller';
  return runWithUndo(actionName, function (comp) {
    var selected = comp.selectedLayers;
    var layersToParent: Layer[] = [];
    if (selected && selected.length > 0) {
      for (var i = 0; i < selected.length; i++) {
        layersToParent.push(selected[i]);
      }
    }

    var nullLayer = comp.layers.addNull(comp.duration);
    nullLayer.name = parentSelected ? 'Null [Controller]' : 'Null Controller';
    nullLayer.startTime = 0;
    nullLayer.inPoint = 0;
    nullLayer.outPoint = comp.duration;

    // Center null in comp
    try {
      var posProp = nullLayer.property('ADBE Transform Group').property('ADBE Position');
      if (posProp) {
        if (nullLayer.threeDLayer) {
          posProp.setValue([comp.width / 2, comp.height / 2, 0]);
        } else {
          posProp.setValue([comp.width / 2, comp.height / 2]);
        }
      }
    } catch (e) {
      // continue
    }

    nullLayer.moveToBeginning();

    var parentedCount = 0;
    if (parentSelected && layersToParent.length > 0) {
      for (var j = 0; j < layersToParent.length; j++) {
        var targetLyr = layersToParent[j];
        if (targetLyr.index !== nullLayer.index) {
          try {
            targetLyr.parent = nullLayer;
            parentedCount++;
          } catch (e) {
            // ignore if layer can't be parented (e.g. cycle)
          }
        }
      }
    }

    return {
      parentedCount: parentedCount,
      message: parentSelected && parentedCount > 0
        ? 'Spawned Null Controller & parented ' + parentedCount + ' selected layer(s).'
        : 'Spawned Null Controller at comp center.'
    };
  });
}

/**
 * Quick 3D Camera + Controller rig spawner
 */
export function createCameraRig() {
  return runWithUndo('Camera 3D Rig', function (comp) {
    var camNull = comp.layers.addNull(comp.duration);
    camNull.name = 'Camera [Control 3D]';
    camNull.threeDLayer = true;
    
    var posProp = camNull.property('ADBE Transform Group').property('ADBE Position');
    if (posProp) {
      posProp.setValue([comp.width / 2, comp.height / 2, 0]);
    }

    var camera = comp.layers.addCamera('3D Master Camera', [comp.width / 2, comp.height / 2]);
    camera.parent = camNull;
    camNull.moveToBeginning();

    return {
      message: 'Created 3D Master Camera and parented to 3D Controller Null.'
    };
  });
}

/**
 * Quick Solid spawner
 */
export function createQuickSolid(color?: [number, number, number], name?: string) {
  return runWithUndo('Create Solid', function (comp) {
    var solidColor = color || [0.08, 0.08, 0.1];
    var solidName = name || 'BG Solid';
    var solid = comp.layers.addSolid(solidColor, solidName, comp.width, comp.height, comp.pixelAspect, comp.duration);
    solid.moveToEnd();
    return {
      message: 'Created solid layer: ' + solidName
    };
  });
}

/**
 * Quick Comp-length Adjustment Layer spawner
 */
export function createQuickAdj() {
  return runWithUndo('Adjustment Layer', function (comp) {
    var adj = comp.layers.addSolid([1, 1, 1], 'Adjustment Layer', comp.width, comp.height, comp.pixelAspect, comp.duration);
    adj.adjustmentLayer = true;
    adj.moveToBeginning();
    return {
      message: 'Created Adjustment Layer across composition.'
    };
  });
}

/**
 * Precompose all selected layers into a single composition
 */
export function precomposeAll() {
  return runWithUndo('Precompose All Selected', function (comp) {
    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      throw new Error('Please select at least one layer to precompose.');
    }

    var indices: number[] = [];
    for (var i = 0; i < selected.length; i++) {
      indices.push(selected[i].index);
    }
    indices.sort(function (a, b) {
      return a - b;
    });

    var compName = selected.length === 1 ? selected[0].name + ' [Precomp]' : 'Precomp [All]';
    comp.layers.precompose(indices, compName, true);

    return {
      count: indices.length,
      name: compName,
      message: 'Precomposed ' + indices.length + ' layer(s) into "' + compName + '".'
    };
  });
}

/**
 * Enable motion blur on selected layers and on the active composition
 */
export function enableMotionBlur() {
  return runWithUndo('Enable Motion Blur', function (comp) {
    comp.motionBlur = true;
    var selected = comp.selectedLayers;
    var enabledCount = 0;

    if (selected && selected.length > 0) {
      for (var i = 0; i < selected.length; i++) {
        try {
          (selected[i] as AVLayer).motionBlur = true;
          enabledCount++;
        } catch (e) {
          // ignore layers that don't support motionBlur
        }
      }
    }

    return {
      count: enabledCount,
      message: enabledCount > 0
        ? 'Enabled comp motion blur and on ' + enabledCount + ' layer(s).'
        : 'Enabled composition motion blur.'
    };
  });
}

/**
 * Apply temporal easing preset to all selected keyframes using setTemporalEaseAtKey
 */
export function applyEasePreset(preset: EasePreset, customInfluence?: number) {
  return runWithUndo('Apply Ease (' + preset + ')', function (comp) {
    var selectedProps = comp.selectedProperties;
    if (!selectedProps || selectedProps.length === 0) {
      throw new Error('Please select at least one keyframe to apply easing.');
    }

    var clampInf = function (val: number): number {
      if (val < 0.1) return 0.1;
      if (val > 100) return 100;
      return val;
    };

    var inInf = 33.33;
    var outInf = 33.33;

    switch (preset) {
      case 'snappy':
        inInf = clampInf(customInfluence !== undefined ? customInfluence : 75);
        outInf = clampInf(customInfluence !== undefined ? customInfluence : 75);
        break;
      case 'smooth':
        inInf = clampInf(customInfluence !== undefined ? customInfluence : 33.33);
        outInf = clampInf(customInfluence !== undefined ? customInfluence : 33.33);
        break;
      case 'expo_in':
        inInf = clampInf(customInfluence !== undefined ? customInfluence : 85);
        outInf = 15;
        break;
      case 'expo_out':
        inInf = 15;
        outInf = clampInf(customInfluence !== undefined ? customInfluence : 85);
        break;
      case 'overshoot':
        inInf = clampInf(customInfluence !== undefined ? customInfluence : 85);
        outInf = 40;
        break;
      case 'linear':
        break;
    }

    var keysModified = 0;

    for (var p = 0; p < selectedProps.length; p++) {
      var prop = selectedProps[p];
      if (!prop || !prop.selectedKeys || prop.selectedKeys.length === 0) continue;

      var keys = prop.selectedKeys;
      for (var k = 0; k < keys.length; k++) {
        var keyIdx = keys[k];
        if (preset === 'linear') {
          if (typeof prop.setInterpolationTypeAtKey === 'function') {
            prop.setInterpolationTypeAtKey(
              keyIdx,
              KeyframeInterpolationType.LINEAR,
              KeyframeInterpolationType.LINEAR
            );
            keysModified++;
          }
        } else if (typeof prop.setTemporalEaseAtKey === 'function') {
          var dimCount = 1;
          if (prop.keyInTemporalEase) {
            try {
              dimCount = prop.keyInTemporalEase(keyIdx).length;
            } catch (eDim) {
              dimCount = 1;
            }
          }
          var inArr: KeyframeEase[] = [];
          var outArr: KeyframeEase[] = [];
          for (var d = 0; d < dimCount; d++) {
            inArr.push(new KeyframeEase(0, inInf));
            outArr.push(new KeyframeEase(0, outInf));
          }
          prop.setTemporalEaseAtKey(keyIdx, inArr, outArr);
          keysModified++;
        }
      }
    }

    if (keysModified === 0) {
      throw new Error('Please select at least one keyframe to apply easing.');
    }

    return {
      preset: preset,
      keysModified: keysModified,
      message: 'Applied "' + preset + '" easing to ' + keysModified + ' keyframe(s).'
    };
  });
}

/**
 * Sequence selected layers back-to-back with optional offset or overlap in frames
 */
export function sequenceLayers(payload?: SequencePayload) {
  return runWithUndo('Sequence Layers', function (comp) {
    var selected = comp.selectedLayers;
    if (!selected || selected.length < 2) {
      throw new Error('Please select at least 2 layers to sequence.');
    }

    var stepSeconds = 0;
    if (payload && payload.overlapFrames && payload.overlapFrames > 0) {
      stepSeconds = -(payload.overlapFrames / comp.frameRate);
    } else if (payload && payload.offsetFrames) {
      stepSeconds = payload.offsetFrames / comp.frameRate;
    }

    var layersList: Layer[] = [];
    for (var i = 0; i < selected.length; i++) {
      layersList.push(selected[i]);
    }

    for (var j = 1; j < layersList.length; j++) {
      var prev = layersList[j - 1];
      var curr = layersList[j];
      var targetIn = prev.outPoint + stepSeconds;
      var delta = targetIn - curr.inPoint;
      curr.startTime += delta;
    }

    return {
      count: layersList.length,
      message: 'Sequenced ' + layersList.length + ' layer(s).'
    };
  });
}

/**
 * Split selected layers at the current composition playhead time
 */
export function splitAtPlayhead() {
  return runWithUndo('Split at Playhead', function (comp) {
    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      throw new Error('Please select at least one layer to split.');
    }

    var layersList: Layer[] = [];
    for (var i = 0; i < selected.length; i++) {
      layersList.push(selected[i]);
    }

    var t = comp.time;
    var splitCount = 0;

    for (var j = 0; j < layersList.length; j++) {
      var lyr = layersList[j];
      if (t > lyr.inPoint && t < lyr.outPoint) {
        var dup = lyr.duplicate();
        dup.moveBefore(lyr);
        lyr.outPoint = t;
        dup.inPoint = t;
        splitCount++;
      }
    }

    if (splitCount === 0) {
      throw new Error('Playhead is not inside the in/out range of any selected layer.');
    }

    return {
      count: splitCount,
      message: 'Split ' + splitCount + ' layer(s) at playhead.'
    };
  });
}
