// Typed CSInterface / ExtendScript RPC Bridge with Robust Auto-Bootstrap

import './CSInterface';
import { RayneActionType, RayneActionPayloadMap, RayneResponse, CompInfo, FlowSelectionInfo, FlowReadResult, FlowApplyResult } from '../../shared/types';

function escapeForExtendScriptString(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

class CSInterfaceBridge {
  private csInterface: any = null;
  private isCEP: boolean = false;

  constructor() {
    if (typeof window !== 'undefined') {
      if ((window as any).__adobe_cep__ || (window as any).CSInterface) {
        this.isCEP = true;
        try {
          this.csInterface = new (window as any).CSInterface();
        } catch (e) {
          this.csInterface = null;
        }
        this.bootstrap();
      }
    }
  }

  public isCEPAvailable(): boolean {
    return (
      this.isCEP ||
      (typeof window !== "undefined" && !!(window as any).__adobe_cep__)
    );
  }

  /**
   * Automatically loads and executes dist/index.jsx in After Effects
   */
  public bootstrap(): Promise<boolean> {
    if (!this.isCEP) return Promise.resolve(false);

    return new Promise((resolve) => {
      try {
        let extPath = '';
        if (this.csInterface && typeof this.csInterface.getSystemPath === 'function') {
          extPath = this.csInterface.getSystemPath('extension');
        } else if (typeof (window as any).__adobe_cep__?.getSystemPath === 'function') {
          extPath = (window as any).__adobe_cep__.getSystemPath('extension');
        }

        if (!extPath) {
          resolve(false);
          return;
        }

        const normalized = extPath.replace(/\\/g, '/');
        const loadScript = `
          (function() {
            try {
              var f = new File("${normalized}/dist/index.jsx");
              if (f.exists) {
                $.evalFile(f);
                return "LOADED";
              }
              return "FILE_NOT_FOUND: " + f.fsName;
            } catch(e) {
              return "ERROR: " + (e.message || String(e));
            }
          })();
        `;
        this.rawEval(loadScript, (res: string) => {
          resolve(res === 'LOADED');
        });
      } catch (e) {
        console.warn('Bootstrap failure:', e);
        resolve(false);
      }
    });
  }

  private rawEval(script: string, callback: (result: string) => void) {
    if (this.csInterface && typeof this.csInterface.evalScript === 'function') {
      this.csInterface.evalScript(script, callback);
    } else if (typeof (window as any).__adobe_cep__?.evalScript === 'function') {
      (window as any).__adobe_cep__.evalScript(script, callback);
    } else {
      callback('EvalScript error.');
    }
  }

  private evalScriptAsync(script: string): Promise<string> {
    return new Promise((resolve) => {
      this.rawEval(script, (res: string) => resolve(res));
    });
  }

  /**
   * Execute typed RPC action in After Effects ExtendScript
   */
  public async dispatch<K extends RayneActionType>(
    action: K,
    payload?: RayneActionPayloadMap[K]
  ): Promise<RayneResponse> {
    if (!this.isCEP || typeof window === 'undefined' || !(window as any).__adobe_cep__) {
      return this.mockDispatch(action, payload);
    }

    try {
      const payloadJson = payload ? JSON.stringify(payload) : '';
      const escapedJson = escapeForExtendScriptString(payloadJson);

      // Direct ExtendScript call
      const script = `
        (function() {
          try {
            if (typeof rayneToolsDispatch === "function") {
              return rayneToolsDispatch("${action}", "${escapedJson}");
            }
            if (typeof $.global !== "undefined" && typeof $.global.rayneToolsDispatch === "function") {
              return $.global.rayneToolsDispatch("${action}", "${escapedJson}");
            }
            if (typeof $ !== "undefined" && typeof $.rayneToolsDispatch === "function") {
              return $.rayneToolsDispatch("${action}", "${escapedJson}");
            }
            return '{"success":false,"error":"ExtendScript engine initializing... Please try again."}';
          } catch(err) {
            return '{"success":false,"error":"' + (err && err.message ? err.message : String(err)).replace(/"/g, '\\"') + '"}';
          }
        })();
      `;

      let rawResponse = await this.evalScriptAsync(script);

      if (rawResponse === 'EvalScript error.') {
        await this.bootstrap();
        rawResponse = await this.evalScriptAsync(script);
      }

      if (!rawResponse || rawResponse === 'EvalScript error.' || rawResponse === 'undefined') {
        return {
          success: false,
          error: `ExtendScript error on action: ${action}. Please ensure an active comp is open.`
        };
      }

      try {
        const parsed: RayneResponse = JSON.parse(rawResponse);
        return parsed;
      } catch {
        const msg = rawResponse || 'Invalid ExtendScript response';
        return {
          success: false,
          message: msg,
          error: msg
        };
      }
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || String(err)
      };
    }
  }

  /**
   * Intelligent Browser Mock Dispatcher for visual development & testing outside AE
   */
  private async mockDispatch<K extends RayneActionType>(
    action: K,
    payload?: RayneActionPayloadMap[K]
  ): Promise<RayneResponse> {
    await new Promise((r) => setTimeout(r, 100));

    switch (action as string) {
      case 'get_comp_info':
        return {
          success: true,
          data: {
            hasActiveComp: true,
            name: 'Main_Action_Sequence_1080p',
            width: 1920,
            height: 1080,
            frameRate: 60,
            duration: 24.0,
            durationFormatted: '00:24:00',
            numLayers: 14,
            selectedLayersCount: 2
          } as CompInfo
        };

      case 'spawn_per_clip_adj':
        return {
          success: true,
          message: 'Created per-clip adjustment layer(s).'
        };

      case 'spawn_precomp_separate':
        return {
          success: true,
          message: 'Precomposed selected layer(s) separately.'
        };

      case 'spawn_null_controller':
        return {
          success: true,
          message: 'Spawned Null Controller at comp center.'
        };

      case 'spawn_camera_rig':
        return {
          success: true,
          message: 'Created 3D Master Camera rig parented to 3D Null.'
        };

      case 'spawn_adj_layer':
        return {
          success: true,
          message: 'Created Comp-Length Adjustment Layer.'
        };

      case 'spawn_solid':
        return {
          success: true,
          message: 'Created Solid Background.'
        };

      case 'snap_anchor':
        const pos = (payload as any)?.positionKey || 'C';
        return {
          success: true,
          message: `Snapped anchor point to [${pos}] with position compensation.`
        };

      case 'fit_comp':
        const mode = (payload as any)?.mode || 'fill';
        return {
          success: true,
          message: `Fitted selected layer(s) to comp (${mode}).`
        };

      case 'aspect_ratio':
        const preset = (payload as any)?.preset || '16:9';
        return {
          success: true,
          message: `Resized composition to ${preset}.`
        };

      case 'beat_markers':
        const thresh = (payload as any)?.thresholdPercent || 50;
        return {
          success: true,
          message: `Generated beat markers (Threshold: ${thresh}%).`
        };

      case 'audio_keyframes_only':
        return {
          success: true,
          message: 'Converted audio to keyframes on Audio Amplitude layer.'
        };

      case 'apply_fx':
        const fx = (payload as any)?.fxType || 'motion_tile';
        return {
          success: true,
          message: `Applied [${fx}] FX macro stack.`
        };

      case 'clean_project':
      case 'clean_hierarchy':
        return {
          success: true,
          message: 'Cleaned project and purged memory cache.'
        };

      case 'purge_cache':
        return {
          success: true,
          message: 'All Memory & Disk Cache purged successfully.'
        };

      case 'consolidate_duplicates':
        return {
          success: true,
          message: 'Consolidated duplicate footage items.'
        };

      case 'organize_folders':
        return {
          success: true,
          message: 'Organized project items into clean bins.'
        };

      case 'spawn_precomp_all':
        return { success: true, message: 'Precomposed all selected layers into one comp.' };

      case 'spawn_motion_blur':
        return { success: true, message: 'Motion blur enabled on selected layers.' };

      case 'interpolate_keyframes':
        return { success: true, message: 'Keyframes interpolated with smooth easing.' };

      case 'copy_effects':
        return { success: true, message: 'Effects copied to clipboard.' };

      case 'paste_effects':
        return { success: true, message: 'Effects pasted onto selected layers.' };

      case 'remove_all_fx':
        return { success: true, message: 'Removed all effects from selected layers.' };

      case 'save_project':
        return { success: true, message: 'Project saved successfully.' };

      case 'quit_ae':
        return { success: true, message: 'After Effects closed.' };

      case 'comp_settings':
        return { success: true, message: 'Composition settings dialog opened.' };

      case 'delete_unused_comps':
        return { success: true, message: 'Deleted unused compositions.' };

      case 'delete_unused_footage':
        return { success: true, message: 'Deleted unused footage items.' };

      case 'apply_ease_preset':
        return { success: true, message: 'Applied keyframe ease preset.' };

      case 'sequence_layers':
        return { success: true, message: 'Sequenced selected layers.' };

      case 'split_at_playhead':
        return { success: true, message: 'Split selected layer(s) at playhead.' };

      case 'apply_ffx_preset':
        return { success: true, message: 'Applied .ffx preset.' };

      case 'flow_selection_info':
        return {
          success: true,
          data: {
            hasComp: true,
            compName: 'Main_Action_Sequence_1080p',
            frameRate: 60,
            selectedKeyCount: 6,
            selectedPropertyCount: 3,
            intervalCount: 3,
            properties: [
              { name: 'Position', matchName: 'ADBE Position', dims: 3, numKeys: 4, selectedKeys: 2, intervals: 1, interpolation: 'bezier/bezier, bezier/bezier', expression: false },
              { name: 'Scale', matchName: 'ADBE Scale', dims: 3, numKeys: 3, selectedKeys: 2, intervals: 1, interpolation: 'bezier/bezier, bezier/bezier', expression: false },
              { name: 'Opacity', matchName: 'ADBE Opacity', dims: 1, numKeys: 2, selectedKeys: 2, intervals: 1, interpolation: 'bezier/bezier, bezier/bezier', expression: false }
            ],
            intervals: [
              { propertyIndex: 0, propertyName: 'Position', keyA: 1, keyB: 2, timeA: 0, timeB: 0.6, duration: 0.6 },
              { propertyIndex: 1, propertyName: 'Scale', keyA: 1, keyB: 2, timeA: 0, timeB: 0.6, duration: 0.6 },
              { propertyIndex: 2, propertyName: 'Opacity', keyA: 1, keyB: 2, timeA: 0, timeB: 0.6, duration: 0.6 }
            ],
            hasUnsupported: false,
            warnings: []
          } as FlowSelectionInfo
        };

      case 'flow_read_keyframes': {
        const rp = (payload || {}) as any;
        const readNames = ['Position', 'Scale', 'Opacity'];
        const readCurves = [
          { x1: 0.42, y1: 0, x2: 0.58, y2: 1 },
          { x1: 0.2, y1: 0, x2: 0.8, y2: 1 },
          { x1: 1 / 3, y1: 1 / 3, x2: 2 / 3, y2: 2 / 3 }
        ];
        const readTypes = ['bezier', 'bezier', 'linear'] as const;
        const readApprox = [true, true, false];
        const intervals = readNames.map((name, index) => {
          const isLinear = readTypes[index] === 'linear';
          const source = {
            propertyName: name,
            matchName: `ADBE ${name}`,
            dims: isLinear ? 1 : 3,
            dimension: 0,
            keyA: 1,
            keyB: 2,
            timeA: 0,
            timeB: 0.6,
            duration: 0.6,
            valueA: 120,
            valueB: 640,
            inType: isLinear ? 'linear' : 'bezier',
            outType: isLinear ? 'linear' : 'bezier'
          };
          const notes = isLinear
            ? ['LINEAR interpolation on both sides of this interval.']
            : [
                readApprox[index]
                  ? `Multi-dimensional value: reconstructed from dimension 1 of 3 (browser preview).`
                  : 'Native Bézier temporal ease reconstructed from influence and speed.',
              ];
          return {
            index,
            propertyName: name,
            matchName: source.matchName,
            keyA: 1,
            keyB: 2,
            timeA: 0,
            timeB: 0.6,
            duration: 0.6,
            curve: readCurves[index],
            curveType: readTypes[index],
            approximate: readApprox[index],
            notes,
            source,
          };
        });
        const readIdx = Math.max(0, Math.min(intervals.length - 1, Math.floor(Number(rp.intervalIndex) || 0)));
        const picked = intervals[readIdx];
        const approxCount = intervals.filter((item) => item.approximate).length;
        const multiNotes =
          intervals.length > 1
            ? [
                `Interval ${readIdx + 1} of ${intervals.length} in this selection (${picked.propertyName}, keys 1–2).`,
                'Selected intervals have different easing. Apply writes the edited curve to every selected interval.',
              ]
            : picked.notes;
        const active = { ...picked, notes: multiNotes };
        intervals[readIdx] = active;
        return {
          success: true,
          message: `Read ${intervals.length} intervals across 3 properties · ${approxCount} approximated · mixed easing`,
          data: {
            curve: active.curve,
            curveType: active.curveType,
            approximate: active.approximate,
            notes: active.notes,
            source: active.source,
            selectedKeyCount: 6,
            intervalIndex: readIdx,
            intervalCount: intervals.length,
            intervals,
            approximateCount: approxCount,
            mixed: true,
            summary: `Read ${intervals.length} intervals across 3 properties · ${approxCount} approximated · mixed easing (preview)`,
          } as FlowReadResult,
        };
      }

      case 'flow_apply_curve': {
        const fp = (payload || {}) as any;
        const baked = fp.mode === 'bake';
        const dir = fp.direction === 'in' || fp.direction === 'out' ? fp.direction : 'both';
        const dirNote =
          dir === 'out'
            ? ' (outgoing side only; incoming sides preserved)'
            : dir === 'in'
              ? ' (incoming side only; outgoing sides preserved)'
              : '';
        const message = baked
          ? `Baked 3 intervals across 3 properties into ${dir === 'both' ? 96 : 45} sampled keys${
              dir === 'out' ? ' first half only' : dir === 'in' ? ' second half only' : ''
            } at 60 fps (linear interpolation). Frame-resolution approximation${dirNote}; one AE undo group. (preview)`
          : `Applied native temporal ease to 3 intervals across 3 properties using keyframe influence and speed${dirNote}. No keys were added; exact cubic Bézier timing. (preview)`;
        return {
          success: true,
          message,
          data: {
            properties: 3,
            pairs: 3,
            keysModified: baked ? 0 : dir === 'both' ? 6 : 3,
            keysAdded: baked ? (dir === 'both' ? 96 : 45) : 0,
            mode: baked ? 'bake' : 'native',
            direction: dir,
            warnings: [],
            message,
          } as FlowApplyResult,
        };
      }

      default:
        return {
          success: true,
          message: `Executed action: ${action}`
        };
    }
  }
}

export const bridge = new CSInterfaceBridge();
