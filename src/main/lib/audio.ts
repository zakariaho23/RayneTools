// Audio Beat Detection & Keyframe Analysis library for RayneTools 1.1

import { BeatMarkerPayload } from '../../shared/types';
import { runWithUndo } from './utils';

/**
 * 1. generateBeatMarkers(payload)
 * - Converts audio to keyframes using AE command
 * - Analyzes "Both Channels" amplitude slider
 * - Detects local peaks above threshold percentage
 * - Inserts beat markers at exact peak timestamps
 */
export function generateBeatMarkers(payload: BeatMarkerPayload) {
  return runWithUndo('Generate Beat Markers', function (comp) {
    var thresholdPercent = payload && payload.thresholdPercent ? payload.thresholdPercent : 50;
    var prefix = (payload && payload.markerPrefix) || 'Beat';
    var createCompMarkers = payload && payload.createCompMarkers !== undefined ? payload.createCompMarkers : true;
    var createLayerMarkers = payload && payload.createLayerMarkers !== undefined ? payload.createLayerMarkers : false;
    var cleanTempLayer = payload && payload.cleanTempLayer !== undefined ? payload.cleanTempLayer : false;

    // Save original layer selection to restore later
    var originalSelection: Layer[] = [];
    var selectedLayers = comp.selectedLayers;
    if (selectedLayers && selectedLayers.length > 0) {
      for (var origIdx = 0; origIdx < selectedLayers.length; origIdx++) {
        originalSelection.push(selectedLayers[origIdx]);
      }
    }

    // Check if an audio layer is selected or if any layer has audio
    var selectedAudioLayer: Layer | null = null;
    if (selectedLayers && selectedLayers.length > 0) {
      for (var s = 0; s < selectedLayers.length; s++) {
        if (selectedLayers[s].hasAudio && selectedLayers[s].audioActive) {
          selectedAudioLayer = selectedLayers[s];
          break;
        }
      }
    }

    // If no layer selected with audio, check comp layers for any audio layer
    if (!selectedAudioLayer) {
      for (var l = 1; l <= comp.numLayers; l++) {
        var testLayer = comp.layer(l);
        if (testLayer.hasAudio && testLayer.audioActive) {
          selectedAudioLayer = testLayer;
          break;
        }
      }
    }

    if (!selectedAudioLayer) {
      throw new Error('No active audio layer found in composition. Please import or select an audio clip.');
    }

    var audioAmpLayer: Layer | null = null;

    try {
      // Select only the target audio layer so AE converts that specific layer
      for (var d = 1; d <= comp.numLayers; d++) {
        comp.layer(d).selected = false;
      }
      selectedAudioLayer.selected = true;

      // Snapshot existing layers before running command so we can identify the newly created layer
      var existingLayers: Layer[] = [];
      for (var ex = 1; ex <= comp.numLayers; ex++) {
        existingLayers.push(comp.layer(ex));
      }

      // Convert Audio to Keyframes via AE Menu Command
      var cmdId = app.findMenuCommandId('Convert Audio to Keyframes');
      if (cmdId === 0) {
        // Fallback command ID in English AE versions
        cmdId = 2771;
      }

      app.executeCommand(cmdId);

      // Locate the newly generated Audio Amplitude layer (not in existingLayers)
      for (var a = 1; a <= comp.numLayers; a++) {
        var lyr = comp.layer(a);
        if (lyr.name === 'Audio Amplitude' || lyr.name.indexOf('Audio Amplitude') !== -1) {
          var isExisting = false;
          for (var chk = 0; chk < existingLayers.length; chk++) {
            if (existingLayers[chk] === lyr) {
              isExisting = true;
              break;
            }
          }
          if (!isExisting) {
            audioAmpLayer = lyr;
            break;
          }
        }
      }

      if (!audioAmpLayer) {
        throw new Error('Could not generate or locate the new "Audio Amplitude" layer.');
      }

      // Find the "Both Channels" slider property
      var effectsGroup = audioAmpLayer.property('ADBE Effect Parade') as PropertyGroup;
      if (!effectsGroup) {
        throw new Error('No effects found on Audio Amplitude layer.');
      }

      var bothChannelsGroup: PropertyGroup | null = null;
      for (var e = 1; e <= effectsGroup.numProperties; e++) {
        var eff = effectsGroup.property(e);
        if (eff.name === 'Both Channels' || eff.matchName === 'ADBE Slider Control') {
          bothChannelsGroup = eff;
          break;
        }
      }

      if (!bothChannelsGroup) {
        bothChannelsGroup = effectsGroup.property(1);
      }

      if (!bothChannelsGroup) {
        throw new Error('Could not find Both Channels amplitude property.');
      }

      var sliderProp = bothChannelsGroup.property('ADBE Slider Control-0001') || bothChannelsGroup.property('Slider') || bothChannelsGroup.property(1);
      if (!sliderProp || sliderProp.numKeys === 0) {
        throw new Error('Audio amplitude generated 0 keyframes.');
      }

      var numKeys = sliderProp.numKeys;
      var values: number[] = [];
      var times: number[] = [];
      var maxVal = 0;

      for (var k = 1; k <= numKeys; k++) {
        var val = Number(sliderProp.keyValue(k));
        var time = Number(sliderProp.keyTime(k));
        values.push(val);
        times.push(time);
        if (val > maxVal) {
          maxVal = val;
        }
      }

      if (maxVal === 0) {
        throw new Error('Audio track appears silent (max amplitude is 0).');
      }

      var cutoff = maxVal * (thresholdPercent / 100);
      var peakTimes: number[] = [];

      // Detect local maxima
      for (var i = 1; i < values.length - 1; i++) {
        var prev = values[i - 1];
        var curr = values[i];
        var next = values[i + 1];

        if (curr >= cutoff && curr > prev && curr >= next) {
          // Enforce minimum beat spacing (e.g. at least 3 frames apart to prevent jitter)
          var currentTime = times[i];
          if (peakTimes.length === 0 || (currentTime - peakTimes[peakTimes.length - 1]) >= (3 / comp.frameRate)) {
            peakTimes.push(currentTime);
          }
        }
      }

      // Place Markers on Composition and/or Audio Layer
      var compMarkerProp = createCompMarkers ? comp.markerProperty : null;
      var layerMarkerProp = createLayerMarkers ? (selectedAudioLayer.property('ADBE Marker') as PropertyValue) : null;

      for (var m = 0; m < peakTimes.length; m++) {
        var beatTime = peakTimes[m];
        var label = prefix + ' #' + (m + 1);
        if (compMarkerProp) {
          try {
            compMarkerProp.setValueAtTime(beatTime, new MarkerValue(label));
          } catch (err) {
            // fallback
          }
        }
        if (layerMarkerProp) {
          try {
            layerMarkerProp.setValueAtTime(beatTime, new MarkerValue(label));
          } catch (err2) {
            // fallback
          }
        }
      }

      if (cleanTempLayer && audioAmpLayer) {
        try {
          audioAmpLayer.remove();
          audioAmpLayer = null;
        } catch (e) {
          // ignore
        }
      }

      return {
        beatsFound: peakTimes.length,
        maxAmplitude: Math.round(maxVal * 100) / 100,
        thresholdUsed: Math.round(cutoff * 100) / 100,
        message: 'Generated ' + peakTimes.length + ' beat markers (Sensitivity: ' + thresholdPercent + '%).'
      };
    } finally {
      // Restore original layer selection
      try {
        for (var r = 1; r <= comp.numLayers; r++) {
          comp.layer(r).selected = false;
        }
        for (var o = 0; o < originalSelection.length; o++) {
          try {
            originalSelection[o].selected = true;
          } catch (eSel) {
            // ignore if layer was removed
          }
        }
      } catch (eRestore) {
        // ignore
      }
    }
  });
}

/**
 * 2. audioToKeyframesOnly()
 * Just converts audio to keyframes without marker generation
 */
export function audioToKeyframesOnly() {
  return runWithUndo('Convert Audio to Keyframes', function (comp) {
    var cmdId = app.findMenuCommandId('Convert Audio to Keyframes');
    if (cmdId === 0) cmdId = 2771;
    app.executeCommand(cmdId);
    return {
      message: 'Audio converted to keyframes (Audio Amplitude layer created).'
    };
  });
}
