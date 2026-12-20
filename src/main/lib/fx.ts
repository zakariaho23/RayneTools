// 1-Click FX Stack Automation library for RayneTools 1.1

import { FXType } from '../../shared/types';
import { runWithUndo, getActiveComp } from './utils';

/**
 * Helper to add an effect by matchName or friendly name
 */
function addEffectToLayer(layer: Layer, matchName: string, fallbackName?: string): any {
  var effectsGroup = layer.property('ADBE Effect Parade') as PropertyGroup;
  if (!effectsGroup) return null;

  try {
    return effectsGroup.addProperty(matchName);
  } catch (e) {
    if (fallbackName) {
      try {
        return effectsGroup.addProperty(fallbackName);
      } catch (e2) {
        // fallback
      }
    }
  }
  return null;
}

/**
 * 1. applyQuickFX(fxType)
 * 1-click effect macros for high-speed sports & music video workflows
 */
export function applyQuickFX(fxType: FXType) {
  return runWithUndo('Apply FX (' + fxType + ')', function (comp) {
    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      // If no layer selected, create an adjustment layer first!
      var adj = comp.layers.addSolid([1, 1, 1], 'FX [' + fxType.toUpperCase() + ']', comp.width, comp.height, comp.pixelAspect, comp.duration);
      adj.adjustmentLayer = true;
      adj.moveToBeginning();
      selected = [adj];
    }

    var processedCount = 0;

    for (var i = 0; i < selected.length; i++) {
      var layer = selected[i];

      switch (fxType) {
        case 'motion_tile':
          var motionTile = addEffectToLayer(layer, 'ADBE Motion2', 'Motion Tile');
          if (!motionTile) {
            throw new Error('Failed to add Motion Tile to "' + layer.name + '".');
          }
          try {
            // Output Width (prop 2) -> 300
            var outW = motionTile.property('ADBE Motion2-0002') || motionTile.property('Output Width') || motionTile.property(2);
            if (outW) outW.setValue(300);

            // Output Height (prop 3) -> 300
            var outH = motionTile.property('ADBE Motion2-0003') || motionTile.property('Output Height') || motionTile.property(3);
            if (outH) outH.setValue(300);

            // Mirror Edges (prop 4) -> true / 1
            var mirror = motionTile.property('ADBE Motion2-0004') || motionTile.property('Mirror Edges') || motionTile.property(4);
            if (mirror) mirror.setValue(true);
          } catch (e) {
            // ignore
          }
          break;

        case 'deep_glow':
          var glow = addEffectToLayer(layer, 'ADBE Glo2', 'Glow');
          if (!glow) {
            throw new Error('Failed to add Glow to "' + layer.name + '".');
          }
          try {
            var thresh = glow.property('ADBE Glo2-0001') || glow.property('Glow Threshold') || glow.property(1);
            if (thresh) thresh.setValue(55);
            var radius = glow.property('ADBE Glo2-0002') || glow.property('Glow Radius') || glow.property(2);
            if (radius) radius.setValue(45);
            var intensity = glow.property('ADBE Glo2-0003') || glow.property('Glow Intensity') || glow.property(3);
            if (intensity) intensity.setValue(1.5);
          } catch (e) {
            // ignore
          }
          break;

        case 'curves':
          var curves = addEffectToLayer(layer, 'ADBE CurvesCustom', 'Curves');
          if (!curves) {
            throw new Error('Failed to add Curves to "' + layer.name + '".');
          }
          break;

        case 'cc_lens':
          var ccLens = addEffectToLayer(layer, 'CC Lens', 'CC Lens');
          if (!ccLens) {
            throw new Error('Failed to add CC Lens to "' + layer.name + '".');
          }
          try {
            var sizeProp = ccLens.property('CC Lens-0001') || ccLens.property('Size') || ccLens.property(1);
            if (sizeProp) sizeProp.setValue(500);
          } catch (e) {
            // ignore
          }
          break;

        case 'rsmb':
          var forceBlur = addEffectToLayer(layer, 'CC Force Motion Blur', 'CC Force Motion Blur');
          if (!forceBlur) {
            throw new Error('Failed to add CC Force Motion Blur to "' + layer.name + '".');
          }
          break;

        case 'directional_blur':
          var dBlur = addEffectToLayer(layer, 'ADBE Directional Blur', 'Directional Blur');
          if (!dBlur) {
            throw new Error('Failed to add Directional Blur to "' + layer.name + '".');
          }
          try {
            var lenProp = dBlur.property('ADBE Directional Blur-0002') || dBlur.property('Blur Length') || dBlur.property(2);
            if (lenProp) lenProp.setValue(18);
          } catch (e) {
            // ignore
          }
          break;

        case 'chromatic_aberration':
          // Shift Channels for RGB separation
          var shift = addEffectToLayer(layer, 'ADBE Shift Channels', 'Shift Channels');
          var optics = addEffectToLayer(layer, 'ADBE Optics Compensation', 'Optics Compensation');
          if (!shift || !optics) {
            throw new Error('Failed to add Chromatic Aberration effects to "' + layer.name + '".');
          }
          try {
            var fov = optics.property('ADBE Optics Compensation-0001') || optics.property('Field of View') || optics.property(1);
            if (fov) fov.setValue(45);
            var reverse = optics.property('ADBE Optics Compensation-0002') || optics.property('Reverse Lens Distortion') || optics.property(2);
            if (reverse) reverse.setValue(true);
          } catch (e) {
            // ignore
          }
          break;

        case 'screen_shake':
          // Slider-controlled wiggle expression rig on Position
          var freqSlider = addEffectToLayer(layer, 'ADBE Slider Control', 'Slider Control');
          var ampSlider = addEffectToLayer(layer, 'ADBE Slider Control', 'Slider Control');
          if (!freqSlider || !ampSlider) {
            throw new Error('Failed to add Slider Controls for Screen Shake on "' + layer.name + '".');
          }
          freqSlider.name = 'Shake Frequency';
          ampSlider.name = 'Shake Amplitude';
          var freqVal = freqSlider.property('ADBE Slider Control-0001') || freqSlider.property('Slider') || freqSlider.property(1);
          var ampVal = ampSlider.property('ADBE Slider Control-0001') || ampSlider.property('Slider') || ampSlider.property(1);
          if (freqVal) freqVal.setValue(16);
          if (ampVal) ampVal.setValue(25);

          var transform = layer.property('ADBE Transform Group') as PropertyGroup;
          var pos = transform ? (transform.property('ADBE Position') as PropertyValue) : null;
          if (!pos) {
            throw new Error('Layer "' + layer.name + '" has no Position property for Screen Shake.');
          }
          (pos as any).expression =
            'var freq = effect("Shake Frequency")("Slider");\n' +
            'var amp = effect("Shake Amplitude")("Slider");\n' +
            'wiggle(freq, amp);';
          break;
      }

      processedCount++;
    }

    return {
      count: processedCount,
      fxType: fxType,
      message: 'Applied [' + fxType + '] macro to ' + processedCount + ' layer(s).'
    };
  });
}

/**
 * 2. copyEffects()
 * Copies all effects (or selected effects) from the selected layer to clipboard
 */
export function copyEffects(): { success: boolean; message?: string; error?: string } {
  var comp = getActiveComp();
  if (!comp) {
    return { success: false, error: 'No active composition found. Please open a composition.' };
  }

  var selectedLayers = comp.selectedLayers;
  if (!selectedLayers || selectedLayers.length === 0) {
    return { success: false, error: 'Please select a layer with effects to copy.' };
  }

  var sourceLayer = selectedLayers[0];
  var fxGroup = sourceLayer.property('ADBE Effect Parade') as PropertyGroup;
  if (!fxGroup || fxGroup.numProperties === 0) {
    return { success: false, error: 'Selected layer "' + sourceLayer.name + '" has no effects to copy.' };
  }

  try {
    // Check if user already specifically selected any individual effect
    var hasSelectedEffects = false;
    for (var i = 1; i <= fxGroup.numProperties; i++) {
      var eff = fxGroup.property(i);
      if (eff && eff.selected) {
        hasSelectedEffects = true;
        break;
      }
    }

    // Deselect any other selected layers so AE focuses strictly on sourceLayer
    for (var l = 0; l < selectedLayers.length; l++) {
      if (selectedLayers[l] !== sourceLayer) {
        selectedLayers[l].selected = false;
      }
    }

    var effectCount = 0;
    if (!hasSelectedEffects) {
      // Select all effects on this layer
      for (var j = 1; j <= fxGroup.numProperties; j++) {
        var prop = fxGroup.property(j);
        if (prop) {
          prop.selected = true;
          effectCount++;
        }
      }
    } else {
      // Count selected effects
      for (var k = 1; k <= fxGroup.numProperties; k++) {
        var p = fxGroup.property(k);
        if (p && p.selected) {
          effectCount++;
        }
      }
    }

    // Execute Copy Command (Menu name or fallback command ID 19)
    var cmdCopy = app.findMenuCommandId('Copy');
    if (!cmdCopy || cmdCopy === 0) {
      cmdCopy = 19;
    }
    app.executeCommand(cmdCopy);

    return {
      success: true,
      message: 'Copied ' + effectCount + ' effect(s) from "' + sourceLayer.name + '" to clipboard.'
    };
  } catch (err: any) {
    return {
      success: false,
      error: 'Failed to copy effects: ' + (err && err.message ? err.message : String(err))
    };
  }
}

/**
 * 3. pasteEffects()
 * Pastes clipboard effects onto all selected target layers
 */
export function pasteEffects(): { success: boolean; message?: string; error?: string } {
  var comp = getActiveComp();
  if (!comp) {
    return { success: false, error: 'No active composition found. Please open a composition.' };
  }

  var selectedLayers = comp.selectedLayers;
  if (!selectedLayers || selectedLayers.length === 0) {
    return { success: false, error: 'Please select one or more target layer(s) to paste effects onto.' };
  }

  app.beginUndoGroup('RayneTools: Paste FX');
  try {
    // Deselect any subproperties or individual effects on target layers so AE pastes at the layer level
    for (var i = 0; i < selectedLayers.length; i++) {
      var lyr = selectedLayers[i];
      var fxGroup = lyr.property('ADBE Effect Parade') as PropertyGroup;
      if (fxGroup) {
        for (var j = 1; j <= fxGroup.numProperties; j++) {
          var eff = fxGroup.property(j);
          if (eff && eff.selected) {
            eff.selected = false;
          }
        }
      }
    }

    // Ensure all target layers remain selected
    for (var k = 0; k < selectedLayers.length; k++) {
      selectedLayers[k].selected = true;
    }

    var cmdPaste = app.findMenuCommandId('Paste');
    if (!cmdPaste || cmdPaste === 0) {
      cmdPaste = 20;
    }
    app.executeCommand(cmdPaste);

    app.endUndoGroup();
    return {
      success: true,
      message: 'Pasted effects onto ' + selectedLayers.length + ' layer(s).'
    };
  } catch (err: any) {
    app.endUndoGroup();
    return {
      success: false,
      error: 'Failed to paste effects: ' + (err && err.message ? err.message : String(err))
    };
  }
}

/**
 * 4. removeAllEffects()
 * Clears all effects from all selected layers
 */
export function removeAllEffects(): { success: boolean; message?: string; error?: string } {
  var comp = getActiveComp();
  if (!comp) {
    return { success: false, error: 'No active composition found. Please open a composition.' };
  }

  var selectedLayers = comp.selectedLayers;
  if (!selectedLayers || selectedLayers.length === 0) {
    return { success: false, error: 'Please select one or more layer(s) to remove effects from.' };
  }

  app.beginUndoGroup('RayneTools: Remove All FX');
  try {
    var totalRemoved = 0;
    var affectedLayers = 0;

    for (var i = 0; i < selectedLayers.length; i++) {
      var lyr = selectedLayers[i];
      var fxGroup = lyr.property('ADBE Effect Parade') as PropertyGroup;
      if (fxGroup && fxGroup.numProperties > 0) {
        var count = fxGroup.numProperties;
        while (fxGroup.numProperties > 0) {
          fxGroup.property(1).remove();
        }
        totalRemoved += count;
        affectedLayers++;
      }
    }

    app.endUndoGroup();
    if (totalRemoved === 0) {
      return {
        success: true,
        message: 'No effects found on selected layer(s).'
      };
    }
    return {
      success: true,
      message: 'Removed ' + totalRemoved + ' effect(s) from ' + affectedLayers + ' layer(s).'
    };
  } catch (err: any) {
    app.endUndoGroup();
    return {
      success: false,
      error: 'Failed to remove effects: ' + (err && err.message ? err.message : String(err))
    };
  }
}

/**
 * 5. applyFFXPreset(path)
 * Applies an .ffx animation preset file to all selected layers
 */
export function applyFFXPreset(path: string) {
  return runWithUndo('Apply FFX Preset', function (comp) {
    if (!path) {
      throw new Error('Missing preset file path.');
    }
    var presetFile: any = new (File as any)(path);
    if (!presetFile.exists) {
      throw new Error('Preset file not found: ' + path);
    }

    var selected = comp.selectedLayers;
    if (!selected || selected.length === 0) {
      throw new Error('Please select at least one layer to apply the FFX preset.');
    }

    for (var i = 0; i < selected.length; i++) {
      var lyr = selected[i];
      if (typeof (lyr as any).applyPreset === 'function') {
        (lyr as any).applyPreset(presetFile);
      } else {
        throw new Error('Layer "' + lyr.name + '" does not support applyPreset.');
      }
    }

    return {
      count: selected.length,
      presetName: presetFile.name,
      message: 'Applied preset "' + presetFile.name + '" to ' + selected.length + ' layer(s).'
    };
  });
}
