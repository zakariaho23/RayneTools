// RayneTools 1.1 - ExtendScript Host Dispatcher

import { jsonHelper, getCompInfoData } from './lib/utils';
import {
  createPerClipAdjustmentLayers,
  precomposeSeparately,
  precomposeAll,
  enableMotionBlur,
  applyEasePreset,
  sequenceLayers,
  splitAtPlayhead,
  createNullController,
  createCameraRig,
  createQuickAdj,
  createQuickSolid
} from './lib/layers';
import { snapAnchorPoint, fitToComp, changeAspectRatio } from './lib/transform';
import { generateBeatMarkers, audioToKeyframesOnly } from './lib/audio';
import { applyQuickFX, applyFFXPreset, copyEffects, pasteEffects, removeAllEffects } from './lib/fx';
import {
  cleanProjectHierarchy,
  purgeMemoryCaches,
  consolidateDuplicates,
  organizeProjectFolders,
  deleteUnusedComps,
  deleteUnusedFootage
} from './lib/project';
import { getFlowSelection, readFlowKeyframes, applyFlowCurve } from './lib/flow';

/**
 * Global ExtendScript Dispatcher function callable from CEP CSInterface.evalScript()
 */
export function rayneToolsDispatch(action: string, payloadStr?: string): string {
  try {
    var payload: any = {};
    if (payloadStr && typeof payloadStr === 'string' && payloadStr.length > 0) {
      try {
        payload = jsonHelper.parse(payloadStr);
      } catch (e) {
        payload = {};
      }
    }

    var result: any = { success: false, error: 'Unknown action: ' + action };

    switch (action) {
      // Composition status
      case 'get_comp_info':
        result = { success: true, data: getCompInfoData() };
        break;

      // Layers
      case 'spawn_per_clip_adj':
        result = createPerClipAdjustmentLayers();
        break;

      case 'spawn_precomp_separate':
        result = precomposeSeparately();
        break;

      case 'spawn_null_controller':
        var parentSelected = payload && payload.parentSelected !== undefined ? payload.parentSelected : true;
        result = createNullController(parentSelected);
        break;

      case 'spawn_camera_rig':
        result = createCameraRig();
        break;

      case 'spawn_adj_layer':
        result = createQuickAdj();
        break;

      case 'spawn_solid':
        result = createQuickSolid(payload ? payload.color : undefined, payload ? payload.name : undefined);
        break;

      // Transform & Alignment
      case 'snap_anchor':
        if (!payload || !payload.positionKey) {
          result = { success: false, error: 'Missing positionKey for snap_anchor' };
        } else {
          result = snapAnchorPoint(payload.positionKey);
        }
        break;

      case 'fit_comp':
        if (!payload || !payload.mode) {
          result = { success: false, error: 'Missing fit mode' };
        } else {
          result = fitToComp(payload.mode);
        }
        break;

      case 'aspect_ratio':
        if (!payload || !payload.preset) {
          result = { success: false, error: 'Missing aspect ratio preset' };
        } else {
          result = changeAspectRatio(payload.preset, payload.width, payload.height);
        }
        break;

      // Audio
      case 'beat_markers':
        result = generateBeatMarkers(payload || { thresholdPercent: 50 });
        break;

      case 'audio_keyframes_only':
        result = audioToKeyframesOnly();
        break;

      // FX
      case 'apply_fx':
        if (!payload || !payload.fxType) {
          result = { success: false, error: 'Missing fxType' };
        } else {
          result = applyQuickFX(payload.fxType);
        }
        break;

      case 'apply_ffx_preset':
        if (!payload || !payload.path) {
          result = { success: false, error: 'Missing FFX preset path' };
        } else {
          result = applyFFXPreset(payload.path);
        }
        break;

      // Project Maintenance
      case 'clean_project':
      case 'clean_hierarchy':
        result = cleanProjectHierarchy();
        break;

      case 'delete_unused_comps':
        result = deleteUnusedComps();
        break;

      case 'delete_unused_footage':
        result = deleteUnusedFootage();
        break;

      case 'consolidate_duplicates':
        result = consolidateDuplicates();
        break;

      case 'purge_cache':
        result = purgeMemoryCaches();
        break;

      case 'organize_folders':
        result = organizeProjectFolders();
        break;

      // New: Layer tools
      case 'spawn_precomp_all':
        result = precomposeAll();
        break;

      case 'spawn_motion_blur':
        result = enableMotionBlur();
        break;

      case 'interpolate_keyframes':
        result = applyEasePreset('smooth', 33.33);
        break;

      case 'apply_ease_preset':
        if (!payload || !payload.preset) {
          result = { success: false, error: 'Missing ease preset' };
        } else {
          result = applyEasePreset(payload.preset, payload.influence);
        }
        break;

      case 'sequence_layers':
        result = sequenceLayers(payload);
        break;

      case 'split_at_playhead':
        result = splitAtPlayhead();
        break;

      // FX utilities
      case 'copy_effects':
        result = copyEffects();
        break;

      case 'paste_effects':
        result = pasteEffects();
        break;

      case 'remove_all_fx':
        result = removeAllEffects();
        break;

      // Flow easing graph editor
      case 'flow_selection_info':
        result = getFlowSelection();
        break;

      case 'flow_read_keyframes':
        result = readFlowKeyframes(payload);
        break;

      case 'flow_apply_curve':
        result = applyFlowCurve(payload);
        break;

      // System
      case 'save_project':
        try {
          if (!app.project) { result = { success: false, error: 'No project open.' }; break; }
          app.project.save();
          result = { success: true, message: 'Project saved successfully.' };
        } catch (e7: any) { result = { success: false, error: e7 && e7.message ? e7.message : String(e7) }; }
        break;

      case 'quit_ae':
        try {
          (app as any).quit();
          result = { success: true, message: 'After Effects closing...' };
        } catch (e8: any) { result = { success: false, error: e8 && e8.message ? e8.message : String(e8) }; }
        break;

      case 'comp_settings':
        try {
          var cmdSettings = app.findMenuCommandId('Composition Settings...');
          if (!cmdSettings || cmdSettings === 0) {
            cmdSettings = 2007; // AE Comp Settings Command ID
          }
          app.executeCommand(cmdSettings);
          result = { success: true, message: 'Composition settings opened.' };
        } catch (e9: any) { result = { success: false, error: e9 && e9.message ? e9.message : String(e9) }; }
        break;

      default:
        result = { success: false, error: 'Unrecognized action: ' + action };
        break;

    }

    return jsonHelper.stringify(result);
  } catch (globalErr: any) {
    return jsonHelper.stringify({
      success: false,
      error: globalErr && globalErr.message ? globalErr.message : String(globalErr)
    });
  }
}

// Bind to ExtendScript global objects so CSInterface.evalScript can invoke rayneToolsDispatch directly.
// ExtendScript throws on `typeof window` when window is undeclared, so only touch the
// ExtendScript `$` host object here; the CEP host exposes it on $.global.
(function () {
  if (typeof $ !== 'undefined' && $) {
    var hostGlobal: any = $.global || $;
    hostGlobal.rayneToolsDispatch = rayneToolsDispatch;
    hostGlobal.rayneToolsPing = function () {
      return jsonHelper.stringify({ success: true, message: 'RayneTools 1.1 Host Engine Online' });
    };
  }
})();
