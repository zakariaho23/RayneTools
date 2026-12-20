// Transform and Alignment automation library for RayneTools 1.1

import { AnchorPositionKey, FitMode, AspectRatioPreset } from '../../shared/types';
import { runWithUndo } from './utils';

/**
 * Helper to set or keyframe-update a property value at compTime
 */
function setPropValueAtTime(prop: PropertyValue, compTime: number, val: any) {
  if (prop.numKeys > 0) {
    prop.setValueAtTime(compTime, val);
  } else {
    prop.setValue(val);
  }
}

/**
 * Helper to shift a 1D separated position axis by delta across all keyframes or static value
 */
function shift1DProperty(prop: PropertyValue | null, delta: number) {
  if (!prop || delta === 0) return;
  if (prop.numKeys > 0) {
    for (var k = 1; k <= prop.numKeys; k++) {
      prop.setValueAtKey(k, Number(prop.keyValue(k)) + delta);
    }
  } else {
    prop.setValue(Number(prop.value) + delta);
  }
}

/**
 * Helper to shift Position (handling both combined and dimensionsSeparated, keyframed or static)
 */
function shiftPositionProperty(transformGroup: PropertyGroup, posProp: PropertyValue, deltaX: number, deltaY: number) {
  if (posProp.dimensionsSeparated) {
    var xProp = transformGroup.property('ADBE Position_0') as PropertyValue;
    var yProp = transformGroup.property('ADBE Position_1') as PropertyValue;
    shift1DProperty(xProp, deltaX);
    shift1DProperty(yProp, deltaY);
    return;
  }

  if (posProp.numKeys > 0) {
    for (var k = 1; k <= posProp.numKeys; k++) {
      var kv = posProp.keyValue(k);
      if (kv.length > 2) {
        posProp.setValueAtKey(k, [kv[0] + deltaX, kv[1] + deltaY, kv[2]]);
      } else {
        posProp.setValueAtKey(k, [kv[0] + deltaX, kv[1] + deltaY]);
      }
    }
  } else {
    var currentPos = posProp.value;
    if (currentPos.length > 2) {
      posProp.setValue([currentPos[0] + deltaX, currentPos[1] + deltaY, currentPos[2]]);
    } else {
      posProp.setValue([currentPos[0] + deltaX, currentPos[1] + deltaY]);
    }
  }
}

/**
 * 1. snapAnchorPoint(positionKey)
 * Snaps anchor point to one of 9 spatial bounding box positions:
 * TL, TC, TR, ML, C, MR, BL, BC, BR
 * Compensates layer position accurately so layer does NOT move visually on screen.
 */
export function snapAnchorPoint(positionKey: AnchorPositionKey) {
  return runWithUndo('Snap Anchor Point (' + positionKey + ')', function (comp) {
    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      throw new Error('Please select at least one layer to snap anchor point.');
    }

    var processedCount = 0;

    for (var i = 0; i < selected.length; i++) {
      var layer = selected[i];

      // Cameras and lights don't use standard 2D sourceRect bounding boxes
      if (layer instanceof CameraLayer || (layer as any).lightType !== undefined) {
        continue;
      }

      var transformGroup = layer.property('ADBE Transform Group') as PropertyGroup;
      if (!transformGroup) continue;

      var anchorProp = transformGroup.property('ADBE Anchor Point') as PropertyValue;
      var posProp = transformGroup.property('ADBE Position') as PropertyValue;
      if (!anchorProp || !posProp) continue;

      var rect = layer.sourceRectAtTime(comp.time, false);
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        // Fallback to layer width/height
        rect = {
          left: 0,
          top: 0,
          width: layer.width || comp.width,
          height: layer.height || comp.height
        };
      }

      var l = rect.left;
      var t = rect.top;
      var w = rect.width;
      var h = rect.height;

      var targetX = l + w / 2;
      var targetY = t + h / 2;

      switch (positionKey) {
        case 'TL':
          targetX = l;
          targetY = t;
          break;
        case 'TC':
          targetX = l + w / 2;
          targetY = t;
          break;
        case 'TR':
          targetX = l + w;
          targetY = t;
          break;
        case 'ML':
          targetX = l;
          targetY = t + h / 2;
          break;
        case 'C':
          targetX = l + w / 2;
          targetY = t + h / 2;
          break;
        case 'MR':
          targetX = l + w;
          targetY = t + h / 2;
          break;
        case 'BL':
          targetX = l;
          targetY = t + h;
          break;
        case 'BC':
          targetX = l + w / 2;
          targetY = t + h;
          break;
        case 'BR':
          targetX = l + w;
          targetY = t + h;
          break;
      }

      var oldAnchor = anchorProp.value;
      var targetAnchor: number[] = [targetX, targetY];
      if (oldAnchor && oldAnchor.length > 2) {
        targetAnchor.push(oldAnchor[2]);
      }

      // Record visual comp position of the target anchor point before modification
      var targetAnchorInCompBefore = layer.toComp(targetAnchor, comp.time);

      // Apply new Anchor Point (supports keyframed anchor as well)
      setPropValueAtTime(anchorProp, comp.time, targetAnchor);

      // Record visual comp position of the new anchor point after modification
      var targetAnchorInCompAfter = layer.toComp(targetAnchor, comp.time);

      // Calculate spatial compensation delta
      var deltaCompX = targetAnchorInCompBefore[0] - targetAnchorInCompAfter[0];
      var deltaCompY = targetAnchorInCompBefore[1] - targetAnchorInCompAfter[1];

      shiftPositionProperty(transformGroup, posProp, deltaCompX, deltaCompY);

      processedCount++;
    }

    return {
      count: processedCount,
      positionKey: positionKey,
      message: 'Snapped anchor point to [' + positionKey + '] for ' + processedCount + ' layer(s).'
    };
  });
}

/**
 * 2. fitToComp(mode)
 * Fits selected layers to composition dimensions (width, height, fill/cover, stretch)
 */
export function fitToComp(mode: FitMode) {
  return runWithUndo('Fit to Comp (' + mode + ')', function (comp) {
    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      throw new Error('Please select at least one layer to fit to comp.');
    }

    var processed = 0;
    var compW = comp.width;
    var compH = comp.height;
    var compPAR = comp.pixelAspect || 1;

    for (var i = 0; i < selected.length; i++) {
      var layer = selected[i];
      var transform = layer.property('ADBE Transform Group') as PropertyGroup;
      if (!transform) continue;

      var scaleProp = transform.property('ADBE Scale') as PropertyValue;
      var posProp = transform.property('ADBE Position') as PropertyValue;
      var anchorProp = transform.property('ADBE Anchor Point') as PropertyValue;
      if (!scaleProp) continue;

      var rect = layer.sourceRectAtTime(comp.time, false);
      var hasRect = rect && rect.width > 0 && rect.height > 0;
      var layerW = hasRect ? rect.width : (layer.width || compW);
      var layerH = hasRect ? rect.height : (layer.height || compH);
      var layerPAR = ((layer as any).source && (layer as any).source.pixelAspect) ? (layer as any).source.pixelAspect : 1;

      var ratioX = ((compW * compPAR) / (layerW * layerPAR)) * 100;
      var ratioY = (compH / layerH) * 100;

      var newScale: number[] = [100, 100, 100];

      switch (mode) {
        case 'width':
          newScale = [ratioX, ratioX, 100];
          break;
        case 'height':
          newScale = [ratioY, ratioY, 100];
          break;
        case 'fill':
          var fillRatio = Math.max(ratioX, ratioY);
          newScale = [fillRatio, fillRatio, 100];
          break;
        case 'stretch':
          newScale = [ratioX, ratioY, 100];
          break;
      }

      setPropValueAtTime(scaleProp, comp.time, newScale);

      // Re-center layer bounding box in comp, accounting for non-centered anchor point and PAR
      if (posProp) {
        var boxCenterX = hasRect ? (rect.left + rect.width / 2) : (layerW / 2);
        var boxCenterY = hasRect ? (rect.top + rect.height / 2) : (layerH / 2);
        var anchorVal = anchorProp ? anchorProp.value : [boxCenterX, boxCenterY];
        var anchorOffsetX = (boxCenterX - anchorVal[0]) * (newScale[0] / 100) * (layerPAR / compPAR);
        var anchorOffsetY = (boxCenterY - anchorVal[1]) * (newScale[1] / 100);

        var targetPosX = compW / 2 - anchorOffsetX;
        var targetPosY = compH / 2 - anchorOffsetY;

        if (posProp.dimensionsSeparated) {
          var xProp = transform.property('ADBE Position_0') as PropertyValue;
          var yProp = transform.property('ADBE Position_1') as PropertyValue;
          if (xProp) setPropValueAtTime(xProp, comp.time, targetPosX);
          if (yProp) setPropValueAtTime(yProp, comp.time, targetPosY);
        } else if (posProp.value && posProp.value.length > 2) {
          setPropValueAtTime(posProp, comp.time, [targetPosX, targetPosY, posProp.value[2]]);
        } else {
          setPropValueAtTime(posProp, comp.time, [targetPosX, targetPosY]);
        }
      }

      processed++;
    }

    return {
      count: processed,
      mode: mode,
      message: 'Fitted ' + processed + ' layer(s) to comp (' + mode + ').'
    };
  });
}

/**
 * 3. changeAspectRatio(preset)
 * Quickly changes the composition dimensions to standard presets (16:9, 9:16, 1:1, 4:5, 21:9)
 */
export function changeAspectRatio(preset: AspectRatioPreset, customW?: number, customH?: number) {
  return runWithUndo('Change Comp Aspect Ratio (' + preset + ')', function (comp) {
    var targetW = 1920;
    var targetH = 1080;

    switch (preset) {
      case '16:9':
        targetW = 1920;
        targetH = 1080;
        break;
      case '9:16':
        targetW = 1080;
        targetH = 1920;
        break;
      case '1:1':
        targetW = 1080;
        targetH = 1080;
        break;
      case '4:5':
        targetW = 1080;
        targetH = 1350;
        break;
      case '21:9':
        targetW = 2560;
        targetH = 1080;
        break;
    }

    if (customW && customH) {
      targetW = customW;
      targetH = customH;
    }

    comp.width = targetW;
    comp.height = targetH;

    return {
      preset: preset,
      width: targetW,
      height: targetH,
      message: 'Comp resized to ' + preset + ' (' + targetW + 'x' + targetH + ').'
    };
  });
}
