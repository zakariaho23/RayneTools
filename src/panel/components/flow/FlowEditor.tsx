import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GitGraph,
  Library,
  Link2,
  Loader2,
  PlayCircle,
  Redo2,
  RefreshCw,
  RotateCcw,
  ScanSearch,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import { clsx } from "clsx";
import { bridge } from "../../lib/bridge";
import {
  FlowApplyMode,
  FlowApplyPayload,
  FlowApplyResult,
  FlowCurve,
  FlowDirection,
  FlowReadResult,
  FlowSelectionInfo,
} from "../../../shared/types";
import { Section } from "../ui/Section";
import { ActionButton } from "../ui/ActionButton";
import { EasingGraph } from "./EasingGraph";
import { CoordinateFields } from "./CoordinateFields";
import { PreviewRunner } from "./PreviewRunner";
import { PresetBrowser } from "./PresetBrowser";
import {
  AdvancedCurve,
  AdvancedSpec,
  EASE_CURVE,
  LINEAR_CURVE,
  advancedInfo,
  formatCurve,
  hasOvershoot,
  parseCurveInputDetailed,
  sameCurve,
  sampleCubicValues,
  sanitizeCurve,
} from "../../flow/curveMath";
import { BUILTIN_PRESETS, FlowPreset, PRESET_CATEGORIES } from "../../flow/presets";
import {
  LibraryStore,
  addPresetToLibrary,
  createLibrary,
  deleteLibrary,
  deletePresetFromLibrary,
  duplicateLibrary,
  duplicatePresetInLibrary,
  exportAllLibraries,
  exportLibrary,
  getActiveLibrary,
  importIntoLibrary,
  loadStore,
  parseImport,
  renameLibrary,
  saveStore,
  updatePresetInLibrary,
  togglePresetFavorite,
} from "../../flow/library";
import { readClipboard, saveTextFile, writeClipboard } from "../../flow/clipboard";
import { useAudio } from "../../context/AudioContext";

const PREVIEW_KEY = "raynetools_flow_preview_ms";
const BUILTIN_FAV_KEY = "raynetools_flow_builtin_favorites_v1";

type NotifyType = "success" | "error" | "info" | "warning";

interface FlowEditorProps {
  onNotify: (type: NotifyType, msg: string) => void;
  onRefreshComp?: () => void;
}

interface Snapshot {
  label: string;
  curve: FlowCurve;
  mode: "bezier" | "advanced";
  advanced: AdvancedCurve | null;
  applyMode: FlowApplyMode;
  direction: FlowDirection;
  curveName: string;
  selectedPresetId?: string;
  readResult: FlowReadResult | null;
  readNotes: string[];
  readIntervalIndex: number;
  store: LibraryStore;
  builtinFavorites: string[];
}

function readPreviewMs(): number {
  const raw = Number(localStorage.getItem(PREVIEW_KEY));
  if (Number.isFinite(raw) && raw >= 300 && raw <= 3000) return raw;
  return 1200;
}

function loadBuiltinFavorites(): Set<string> {
  try {
    const parsed = JSON.parse(localStorage.getItem(BUILTIN_FAV_KEY) || "[]");
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((item): item is string => typeof item === "string"));
    }
  } catch {
    /* ignore */
  }
  return new Set();
}

function safeFileName(name: string): string {
  return (name || "library").replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim();
}

export const FlowEditor: React.FC<FlowEditorProps> = ({ onNotify, onRefreshComp }) => {
  const { playClick } = useAudio();
  const [curve, setCurve] = useState<FlowCurve>(EASE_CURVE);
  const [mode, setMode] = useState<"bezier" | "advanced">("bezier");
  const [advanced, setAdvanced] = useState<AdvancedCurve | null>(null);
  const [curveName, setCurveName] = useState("Ease");
  const [selectedPresetId, setSelectedPresetId] = useState<string | undefined>("builtin-basic-ease");
  const [direction, setDirection] = useState<FlowDirection>("both");
  const [applyMode, setApplyMode] = useState<FlowApplyMode>("native");
  const [symmetric, setSymmetric] = useState(false);
  const [selection, setSelection] = useState<FlowSelectionInfo | null>(null);
  const [loadingSelection, setLoadingSelection] = useState(false);
  const [reading, setReading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [readResult, setReadResult] = useState<FlowReadResult | null>(null);
  const [readNotes, setReadNotes] = useState<string[]>([]);
  const [readIntervalIndex, setReadIntervalIndex] = useState(0);
  const [previewMs, setPreviewMs] = useState<number>(readPreviewMs);
  const [store, setStore] = useState<LibraryStore>(() => loadStore());
  const [builtinFavorites, setBuiltinFavorites] = useState<Set<string>>(() => loadBuiltinFavorites());

  const curveRef = useRef(curve);
  const modeRef = useRef(mode);
  const advancedRef = useRef(advanced);
  const applyModeRef = useRef(applyMode);
  const directionRef = useRef(direction);
  const curveNameRef = useRef(curveName);
  const selectedPresetIdRef = useRef(selectedPresetId);
  const readResultRef = useRef<FlowReadResult | null>(readResult);
  const readNotesRef = useRef(readNotes);
  const readIntervalIndexRef = useRef(readIntervalIndex);
  const storeRef = useRef(store);
  const builtinFavoritesRef = useRef(builtinFavorites);
  const historyRef = useRef<Snapshot[]>([]);
  const redoRef = useRef<Snapshot[]>([]);
  const pendingSnapshotRef = useRef<Snapshot | null>(null);
  const deleteArmRef = useRef(0);
  const shortcutsRef = useRef<(event: KeyboardEvent) => void>(() => {});
  const [, bumpHistory] = useState(0);

  const library = getActiveLibrary(store);

  useEffect(() => {
    curveRef.current = curve;
  }, [curve]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    advancedRef.current = advanced;
  }, [advanced]);
  useEffect(() => {
    applyModeRef.current = applyMode;
  }, [applyMode]);
  useEffect(() => {
    directionRef.current = direction;
  }, [direction]);
  useEffect(() => {
    curveNameRef.current = curveName;
  }, [curveName]);
  useEffect(() => {
    selectedPresetIdRef.current = selectedPresetId;
  }, [selectedPresetId]);
  useEffect(() => {
    readResultRef.current = readResult;
  }, [readResult]);
  useEffect(() => {
    readNotesRef.current = readNotes;
  }, [readNotes]);
  useEffect(() => {
    readIntervalIndexRef.current = readIntervalIndex;
  }, [readIntervalIndex]);
  useEffect(() => {
    storeRef.current = store;
  }, [store]);
  useEffect(() => {
    builtinFavoritesRef.current = builtinFavorites;
  }, [builtinFavorites]);

  useEffect(() => {
    saveStore(store);
  }, [store]);

  useEffect(() => {
    try {
      localStorage.setItem(PREVIEW_KEY, String(previewMs));
    } catch {
      /* ignore */
    }
  }, [previewMs]);

  useEffect(() => {
    try {
      localStorage.setItem(BUILTIN_FAV_KEY, JSON.stringify(Array.from(builtinFavorites)));
    } catch {
      /* ignore */
    }
  }, [builtinFavorites]);

  const refreshSelection = useCallback(
    async (silent = false) => {
      setLoadingSelection(true);
      try {
        const res = await bridge.dispatch("flow_selection_info");
        if (res.success && res.data) {
          setSelection(res.data as FlowSelectionInfo);
        } else {
          setSelection(null);
          if (!silent) onNotify("error", res.error || "Could not inspect the keyframe selection.");
        }
      } catch (err: any) {
        setSelection(null);
        if (!silent) onNotify("error", err?.message || "Could not inspect the keyframe selection.");
      } finally {
        setLoadingSelection(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    refreshSelection(true);
    const handleFocus = () => refreshSelection(true);
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [refreshSelection]);

  /* ------------------------------------------------------------------ */
  /* History (undo / redo) and curve state                              */
  /* ------------------------------------------------------------------ */

  const captureSnapshot = useCallback(
    (label: string): Snapshot => ({
      label,
      curve: curveRef.current,
      mode: modeRef.current,
      advanced: advancedRef.current,
      applyMode: applyModeRef.current,
      direction: directionRef.current,
      curveName: curveNameRef.current,
      selectedPresetId: selectedPresetIdRef.current,
      readResult: readResultRef.current,
      readNotes: readNotesRef.current.slice(),
      readIntervalIndex: readIntervalIndexRef.current,
      store: storeRef.current,
      builtinFavorites: Array.from(builtinFavoritesRef.current),
    }),
    []
  );

  const pushHistory = useCallback((snapshot: Snapshot) => {
    historyRef.current = [...historyRef.current.slice(-39), snapshot];
    redoRef.current = [];
    bumpHistory((value) => value + 1);
  }, []);

  const recordSnapshot = useCallback(
    (label: string) => {
      pushHistory(captureSnapshot(label));
    },
    [captureSnapshot, pushHistory]
  );

  const restoreSnapshot = useCallback((snapshot: Snapshot) => {
    curveRef.current = snapshot.curve;
    modeRef.current = snapshot.mode;
    advancedRef.current = snapshot.advanced;
    applyModeRef.current = snapshot.applyMode;
    directionRef.current = snapshot.direction;
    curveNameRef.current = snapshot.curveName;
    selectedPresetIdRef.current = snapshot.selectedPresetId;
    readResultRef.current = snapshot.readResult;
    readNotesRef.current = snapshot.readNotes.slice();
    readIntervalIndexRef.current = snapshot.readIntervalIndex;
    storeRef.current = snapshot.store;
    const favorites = new Set(snapshot.builtinFavorites);
    builtinFavoritesRef.current = favorites;
    pendingSnapshotRef.current = null;

    setCurve(snapshot.curve);
    setMode(snapshot.mode);
    setAdvanced(snapshot.advanced);
    setApplyMode(snapshot.applyMode);
    setDirection(snapshot.direction);
    setCurveName(snapshot.curveName);
    setSelectedPresetId(snapshot.selectedPresetId);
    setReadResult(snapshot.readResult);
    setReadNotes(snapshot.readNotes.slice());
    setReadIntervalIndex(snapshot.readIntervalIndex);
    setStore(snapshot.store);
    setBuiltinFavorites(favorites);
  }, []);

  const undo = useCallback(() => {
    const previous = historyRef.current.pop();
    if (!previous) {
      onNotify("info", "Nothing to undo.");
      return;
    }
    const current = captureSnapshot(previous.label);
    redoRef.current = [...redoRef.current.slice(-39), current];
    restoreSnapshot(previous);
    bumpHistory((value) => value + 1);
    onNotify("info", `Undid ${previous.label}.`);
  }, [captureSnapshot, onNotify, restoreSnapshot]);

  const redo = useCallback(() => {
    const next = redoRef.current.pop();
    if (!next) {
      onNotify("info", "Nothing to redo.");
      return;
    }
    const current = captureSnapshot(next.label);
    historyRef.current = [...historyRef.current.slice(-39), current];
    restoreSnapshot(next);
    bumpHistory((value) => value + 1);
    onNotify("info", `Redid ${next.label}.`);
  }, [captureSnapshot, onNotify, restoreSnapshot]);

  const clearReadState = useCallback(() => {
    readResultRef.current = null;
    readNotesRef.current = [];
    readIntervalIndexRef.current = 0;
    setReadResult(null);
    setReadNotes([]);
    setReadIntervalIndex(0);
  }, []);

  const changeApplyMode = useCallback((next: FlowApplyMode) => {
    applyModeRef.current = next;
    setApplyMode(next);
  }, []);

  const markCustom = useCallback(() => {
    selectedPresetIdRef.current = undefined;
    curveNameRef.current = "Custom curve";
    setSelectedPresetId(undefined);
    setCurveName("Custom curve");
  }, []);

  const applyBezierLive = useCallback((next: FlowCurve): FlowCurve => {
    const clean = sanitizeCurve(next);
    curveRef.current = clean;
    modeRef.current = "bezier";
    advancedRef.current = null;
    setCurve(clean);
    setMode("bezier");
    setAdvanced(null);
    return clean;
  }, []);

  const applyAdvancedLive = useCallback(
    (spec: AdvancedSpec) => {
      const info = advancedInfo(spec);
      advancedRef.current = info;
      modeRef.current = "advanced";
      setAdvanced(info);
      setMode("advanced");
      changeApplyMode("bake");
    },
    [changeApplyMode]
  );

  const loadCubic = useCallback(
    (next: FlowCurve, record = true, label = "curve edit") => {
      if (record) recordSnapshot(label);
      clearReadState();
      applyBezierLive(next);
    },
    [applyBezierLive, clearReadState, recordSnapshot]
  );

  const loadAdvanced = useCallback(
    (spec: AdvancedSpec, record = true, label = "load advanced curve") => {
      if (record) recordSnapshot(label);
      clearReadState();
      applyAdvancedLive(spec);
    },
    [applyAdvancedLive, clearReadState, recordSnapshot]
  );

  const beginCurveEdit = useCallback(
    (label: string) => {
      if (!pendingSnapshotRef.current) pendingSnapshotRef.current = captureSnapshot(label);
    },
    [captureSnapshot]
  );

  const commitCurveEdit = useCallback(() => {
    const pending = pendingSnapshotRef.current;
    pendingSnapshotRef.current = null;
    if (!pending) return;
    if (!sameCurve(pending.curve, curveRef.current) || pending.mode !== modeRef.current) {
      pushHistory(pending);
    }
  }, [pushHistory]);

  const handleGraphChange = (next: FlowCurve) => {
    beginCurveEdit("curve edit");
    markCustom();
    clearReadState();
    applyBezierLive(next);
  };

  const handleGraphCommit = () => commitCurveEdit();

  const handleCoordinateChange = (next: FlowCurve) => {
    beginCurveEdit("coordinate edit");
    markCustom();
    clearReadState();
    applyBezierLive(next);
  };

  const handleCoordinateCommit = () => commitCurveEdit();

  const handleSelectPreset = useCallback(
    (preset: FlowPreset) => {
      playClick();
      recordSnapshot(`${preset.name} preset`);
      clearReadState();
      selectedPresetIdRef.current = preset.id;
      curveNameRef.current = preset.name;
      setSelectedPresetId(preset.id);
      setCurveName(preset.name);
      if (preset.advanced) {
        applyAdvancedLive(preset.advanced);
        onNotify("info", `${preset.name} loaded. Advanced curves are sampled and baked when applied.`);
      } else if (preset.curve) {
        applyBezierLive(preset.curve);
        changeApplyMode(hasOvershoot(preset.curve) ? "bake" : "native");
        onNotify(
          "info",
          hasOvershoot(preset.curve)
            ? `${preset.name} loaded. Overshoot curves are baked at frame resolution when applied.`
            : `${preset.name} loaded.`
        );
      }
    },
    [applyAdvancedLive, applyBezierLive, changeApplyMode, clearReadState, onNotify, playClick, recordSnapshot]
  );

  const resetLinear = () => {
    recordSnapshot("reset to linear");
    clearReadState();
    applyBezierLive(LINEAR_CURVE);
    selectedPresetIdRef.current = "builtin-basic-linear";
    curveNameRef.current = "Linear";
    setSelectedPresetId("builtin-basic-linear");
    setCurveName("Linear");
    onNotify("info", "Graph reset to linear.");
  };

  const dropAdvanced = () => {
    if (!advanced) return;
    recordSnapshot("clear advanced curve");
    clearReadState();
    modeRef.current = "bezier";
    advancedRef.current = null;
    setMode("bezier");
    setAdvanced(null);
    changeApplyMode(hasOvershoot(curveRef.current) ? "bake" : "native");
    selectedPresetIdRef.current = undefined;
    curveNameRef.current = "Custom curve";
    setSelectedPresetId(undefined);
    setCurveName("Custom curve");
    onNotify("info", "Advanced curve cleared. Now editing as a cubic Bézier.");
  };

  /* ------------------------------------------------------------------ */
  /* Read                                                                */
  /* ------------------------------------------------------------------ */

  const setReadState = (result: FlowReadResult | null, index: number, notes: string[]) => {
    const nextNotes = notes.slice();
    readResultRef.current = result;
    readNotesRef.current = nextNotes;
    readIntervalIndexRef.current = index;
    setReadResult(result);
    setReadNotes(nextNotes);
    setReadIntervalIndex(index);
  };

  const loadReadInterval = (result: FlowReadResult, index: number) => {
    const list = result.intervals && result.intervals.length > 0 ? result.intervals : [];
    const safeIndex = list.length > 0 ? Math.max(0, Math.min(list.length - 1, index)) : 0;
    const item = list.length > 0 ? list[safeIndex] : null;
    const curveType = item ? item.curveType : result.curveType;
    const readCurve = item ? item.curve : result.curve;
    const source = item ? item.source : result.source;
    const notes = (item ? item.notes : result.notes) || [];

    if (curveType === "hold") {
      const info = advancedInfo({ kind: "step", direction: "out", steps: 1 });
      advancedRef.current = info;
      modeRef.current = "advanced";
      setAdvanced(info);
      setMode("advanced");
      changeApplyMode("bake");
    } else {
      applyBezierLive(readCurve);
      changeApplyMode(hasOvershoot(readCurve) ? "bake" : "native");
    }

    selectedPresetIdRef.current = undefined;
    const name = `Read: ${source.propertyName}`;
    curveNameRef.current = name;
    setSelectedPresetId(undefined);
    setCurveName(name);
    setReadState(result, safeIndex, notes);
  };

  const handleRead = async () => {
    setReading(true);
    try {
      const res = await bridge.dispatch("flow_read_keyframes", {});
      if (!res.success || !res.data) {
        onNotify("error", res.error || "No readable keyframe interval was found.");
        const warnings = (res.data as any)?.warnings;
        if (warnings && warnings.length) onNotify("warning", warnings[0]);
        return;
      }
      const data = res.data as FlowReadResult;
      recordSnapshot("read keyframes");
      loadReadInterval(data, data.intervalIndex || 0);
      const count = data.intervals?.length || data.intervalCount || 1;
      const summary =
        data.summary || `Read ${count} interval${count === 1 ? "" : "s"}${data.approximate ? " (approximate)" : ""}.`;
      const approximate = data.approximate || (data.approximateCount || 0) > 0;
      onNotify(approximate ? "info" : "success", `${summary} Showing ${data.source.propertyName}.`);
      refreshSelection(true);
    } catch (err: any) {
      onNotify("error", err?.message || "Read failed.");
    } finally {
      setReading(false);
    }
  };

  const handleSelectReadInterval = (index: number) => {
    if (!readResult) return;
    playClick();
    loadReadInterval(readResult, index);
  };

  /* ------------------------------------------------------------------ */
  /* Apply                                                               */
  /* ------------------------------------------------------------------ */

  const forcedBake = mode === "advanced" || hasOvershoot(curve);
  const effectiveMode: FlowApplyMode = forcedBake ? "bake" : applyMode;
  const canApply = !!selection?.intervalCount && !applying;

  const handleApply = async () => {
    if (!selection || !selection.intervalCount) {
      onNotify("error", "Select at least two adjacent keyframes on an animatable property.");
      return;
    }
    setApplying(true);
    try {
      const payload: FlowApplyPayload = {
        curve,
        direction,
        mode: effectiveMode,
        samples:
          mode === "advanced" && advanced
            ? advanced.samples
            : effectiveMode === "bake"
              ? sampleCubicValues(curve, 97)
              : undefined,
        hold: mode === "advanced" && advanced?.spec.kind === "step",
        label: curveName,
      };
      const res = await bridge.dispatch("flow_apply_curve", payload);
      if (!res.success) {
        onNotify("error", res.error || res.message || "Applying the curve failed.");
        return;
      }
      const data = res.data as FlowApplyResult | undefined;
      onNotify("success", data?.message || res.message || "Curve applied to the selected keyframes.");
      if (data?.warnings?.length) {
        data.warnings.slice(0, 2).forEach((warning) => onNotify("warning", warning));
      }
      refreshSelection(true);
      onRefreshComp?.();
    } catch (err: any) {
      onNotify("error", err?.message || "Applying the curve failed.");
    } finally {
      setApplying(false);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Preset library management                                          */
  /* ------------------------------------------------------------------ */

  const isFavorite = useCallback(
    (preset: FlowPreset) => (preset.builtin ? builtinFavorites.has(preset.id) : !!preset.favorite),
    [builtinFavorites]
  );

  const handleToggleFavorite = (preset: FlowPreset) => {
    playClick();
    recordSnapshot("toggle favorite");
    if (preset.builtin) {
      const next = new Set(builtinFavoritesRef.current);
      if (next.has(preset.id)) next.delete(preset.id);
      else next.add(preset.id);
      builtinFavoritesRef.current = next;
      setBuiltinFavorites(next);
      return;
    }
    const nextStore = togglePresetFavorite(storeRef.current, library.id, preset.id);
    storeRef.current = nextStore;
    setStore(nextStore);
  };

  const handleSaveCurrent = (name: string, category: string) => {
    const safeCategory = (PRESET_CATEGORIES as readonly string[]).includes(category)
      ? category
      : "Custom";
    const presetInput = {
      name: name.trim() || "Custom Curve",
      category: safeCategory,
      curve: mode === "bezier" ? curve : undefined,
      advanced: mode === "advanced" && advanced ? advanced.spec : undefined,
      description:
        mode === "advanced" && advanced
          ? `${advanced.label} · baked curve`
          : formatCurve(curve),
      favorite: false,
    };
    recordSnapshot("save preset");
    const result = addPresetToLibrary(storeRef.current, library.id, presetInput);
    storeRef.current = result.store;
    setStore(result.store);
    selectedPresetIdRef.current = result.preset.id;
    curveNameRef.current = result.preset.name;
    setSelectedPresetId(result.preset.id);
    setCurveName(result.preset.name);
    onNotify(
      result.renamed ? "warning" : "success",
      result.renamed
        ? `Saved as “${result.preset.name}” to avoid a duplicate name.`
        : `Saved “${result.preset.name}” to ${library.name}.`
    );
  };

  const handleRenamePreset = (preset: FlowPreset, name: string) => {
    if (preset.builtin) return;
    recordSnapshot("rename preset");
    const next = updatePresetInLibrary(storeRef.current, library.id, preset.id, { name });
    const updated = next.libraries
      .find((item) => item.id === library.id)
      ?.presets.find((item) => item.id === preset.id);
    storeRef.current = next;
    setStore(next);
    if (selectedPresetIdRef.current === preset.id && updated) {
      curveNameRef.current = updated.name;
      setCurveName(updated.name);
    }
    onNotify("success", `Renamed preset to “${updated?.name || name}”.`);
  };

  const handleDeletePreset = (preset: FlowPreset) => {
    if (preset.builtin) return;
    recordSnapshot("delete preset");
    const next = deletePresetFromLibrary(storeRef.current, library.id, preset.id);
    storeRef.current = next;
    setStore(next);
    if (selectedPresetIdRef.current === preset.id) {
      selectedPresetIdRef.current = undefined;
      curveNameRef.current = "Custom curve";
      setSelectedPresetId(undefined);
      setCurveName("Custom curve");
    }
    onNotify("info", `Deleted “${preset.name}”.`);
  };

  const handleDuplicatePreset = (preset: FlowPreset) => {
    recordSnapshot("duplicate preset");
    if (preset.builtin) {
      const result = addPresetToLibrary(storeRef.current, library.id, {
        name: `${preset.name} Copy`,
        category: preset.category,
        curve: preset.curve,
        advanced: preset.advanced,
        description: preset.description,
        approximate: preset.approximate,
        favorite: false,
      });
      storeRef.current = result.store;
      setStore(result.store);
      selectedPresetIdRef.current = result.preset.id;
      curveNameRef.current = result.preset.name;
      setSelectedPresetId(result.preset.id);
      setCurveName(result.preset.name);
      onNotify("success", `Copied “${preset.name}” to ${library.name}.`);
      return;
    }
    const next = duplicatePresetInLibrary(storeRef.current, library.id, preset.id);
    const target = next.libraries.find((item) => item.id === library.id);
    const created = target?.presets[target.presets.length - 1];
    storeRef.current = next;
    setStore(next);
    if (created) {
      selectedPresetIdRef.current = created.id;
      curveNameRef.current = created.name;
      setSelectedPresetId(created.id);
      setCurveName(created.name);
    }
    onNotify("success", `Duplicated “${preset.name}”.`);
  };

  const handleSelectLibrary = (libraryId: string) => {
    const next = { ...storeRef.current, activeLibraryId: libraryId };
    storeRef.current = next;
    setStore(next);
    selectedPresetIdRef.current = undefined;
    setSelectedPresetId(undefined);
  };

  const handleCreateLibrary = (name: string) => {
    recordSnapshot("create library");
    const result = createLibrary(storeRef.current, name);
    storeRef.current = result.store;
    setStore(result.store);
    selectedPresetIdRef.current = undefined;
    setSelectedPresetId(undefined);
    onNotify("success", `Created library “${result.library.name}”.`);
  };

  const handleRenameLibrary = (libraryId: string, name: string) => {
    if (!name.trim()) return;
    recordSnapshot("rename library");
    const next = renameLibrary(storeRef.current, libraryId, name);
    storeRef.current = next;
    setStore(next);
    onNotify("success", `Library renamed to “${name.trim()}”.`);
  };

  const handleDuplicateLibrary = (libraryId: string) => {
    recordSnapshot("duplicate library");
    const next = duplicateLibrary(storeRef.current, libraryId);
    storeRef.current = next;
    setStore(next);
    selectedPresetIdRef.current = undefined;
    setSelectedPresetId(undefined);
    onNotify("success", "Duplicated the preset library.");
  };

  const handleDeleteLibrary = (libraryId: string) => {
    if (storeRef.current.libraries.length <= 1) {
      onNotify("error", "A library is required. Create another library before deleting this one.");
      return;
    }
    const target = storeRef.current.libraries.find((item) => item.id === libraryId);
    recordSnapshot("delete library");
    const next = deleteLibrary(storeRef.current, libraryId);
    storeRef.current = next;
    setStore(next);
    selectedPresetIdRef.current = undefined;
    setSelectedPresetId(undefined);
    onNotify("info", `Deleted library “${target?.name || "library"}”.`);
  };

  const handleImportText = (text: string, fileName: string, mode: "new" | "merge" = "new") => {
    const parsed = parseImport(text);
    if (parsed.libraries.length === 0 && parsed.presets.length === 0) {
      onNotify("error", parsed.errors[0] || `Could not import ${fileName}.`);
      return;
    }
    recordSnapshot("import libraries");
    const result = importIntoLibrary(storeRef.current, library.id, parsed, mode);
    const activeId =
      result.librariesAdded > 0
        ? result.store.libraries[result.store.libraries.length - 1].id
        : result.store.activeLibraryId;
    const next = { ...result.store, activeLibraryId: activeId };
    storeRef.current = next;
    setStore(next);
    selectedPresetIdRef.current = undefined;
    setSelectedPresetId(undefined);

    if (result.librariesAdded > 0) {
      onNotify("success", `Imported ${result.librariesAdded} library from ${fileName}.`);
    }
    if (result.added > 0) {
      onNotify(
        "success",
        mode === "merge"
          ? `Merged ${result.added} preset${result.added === 1 ? "" : "s"} into ${library.name}.`
          : `Imported ${result.added} preset${result.added === 1 ? "" : "s"} into ${library.name}.`
      );
    }
    if (parsed.errors.length > 0) onNotify("warning", parsed.errors[0]);
  };

  const handleExportLibrary = () => {
    const ok = saveTextFile(`${safeFileName(library.name)}.raynetools-flow.json`, exportLibrary(library));
    onNotify(ok ? "success" : "error", ok ? "Library exported." : "Could not export the library.");
  };

  const handleExportAll = () => {
    const ok = saveTextFile("raynetools-flow-libraries.json", exportAllLibraries(storeRef.current));
    onNotify(ok ? "success" : "error", ok ? "All libraries exported." : "Could not export the libraries.");
  };

  /* ------------------------------------------------------------------ */
  /* Keyboard shortcuts                                                  */
  /* ------------------------------------------------------------------ */

  shortcutsRef.current = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    const typing =
      !!target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable);
    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();

    if (mod && key === "z" && !typing) {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }

    if (mod && key === "y" && !typing) {
      event.preventDefault();
      redo();
      return;
    }

    if (mod && key === "c" && !typing) {
      event.preventDefault();
      writeClipboard(formatCurve(curveRef.current)).then((ok) => {
        onNotify(ok ? "success" : "error", ok ? "Curve copied." : "Clipboard is unavailable.");
      });
      return;
    }

    if (mod && key === "v" && !typing) {
      event.preventDefault();
      readClipboard().then((text) => {
        if (!text) {
          onNotify("warning", "Clipboard access was blocked. Use the paste field in the curve controls.");
          return;
        }
        const parsed = parseCurveInputDetailed(text);
        if (!parsed.curve) {
          onNotify("error", parsed.error || "The clipboard does not contain a valid curve.");
          return;
        }
        loadCubic(parsed.curve, true, "paste curve");
        selectedPresetIdRef.current = undefined;
        curveNameRef.current = "Pasted curve";
        setSelectedPresetId(undefined);
        setCurveName("Pasted curve");
        onNotify("success", "Curve pasted.");
      });
      return;
    }

    if (event.key === "Delete" && !typing && selectedPresetId) {
      const selected = [...BUILTIN_PRESETS, ...library.presets].find((preset) => preset.id === selectedPresetId);
      if (selected && !selected.builtin) {
        event.preventDefault();
        const now = Date.now();
        if (now - deleteArmRef.current < 2200) {
          deleteArmRef.current = 0;
          handleDeletePreset(selected);
        } else {
          deleteArmRef.current = now;
          onNotify("warning", `Press Delete again to remove “${selected.name}”.`);
        }
      }
    }
  };

  useEffect(() => {
    const listener = (event: KeyboardEvent) => shortcutsRef.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  /* ------------------------------------------------------------------ */
  /* Derived UI                                                          */
  /* ------------------------------------------------------------------ */

  const totalPresets = BUILTIN_PRESETS.length + library.presets.length;
  const propertyNames = selection?.properties?.map((property) => property.name) || [];
  const selectedKeys = selection?.selectedKeyCount || 0;
  const intervals = selection?.intervalCount || 0;
  const selectionTone: "good" | "warn" | "muted" = !selection?.hasComp
    ? "muted"
    : intervals > 0
      ? "good"
      : selectedKeys > 0
        ? "warn"
        : "muted";

  const selectionLabel = loadingSelection
    ? "Checking…"
    : !selection?.hasComp
      ? "No active comp"
      : selectedKeys === 0
        ? "No keys selected"
        : `${selectedKeys} key${selectedKeys === 1 ? "" : "s"} · ${intervals} interval${intervals === 1 ? "" : "s"}`;

  const canUndo = historyRef.current.length > 0;
  const canRedo = redoRef.current.length > 0;
  const readIntervals = readResult?.intervals || [];
  const safeReadIndex =
    readIntervals.length > 0 ? Math.max(0, Math.min(readIntervals.length - 1, readIntervalIndex)) : 0;
  const activeReadInterval = readIntervals.length > 0 ? readIntervals[safeReadIndex] : null;
  const readApproximate = activeReadInterval ? activeReadInterval.approximate : !!readResult?.approximate;
  const readCurveType = activeReadInterval ? activeReadInterval.curveType : readResult?.curveType;
  const directionLabel =
    direction === "in"
      ? "incoming side of each end key only"
      : direction === "out"
        ? "outgoing side of each start key only"
        : "both sides of each adjacent pair";
  const fidelityDetail =
    effectiveMode === "native"
      ? `Writes AE temporal influence and speed to the ${directionLabel} without adding keyframes. Exact cubic Bézier timing; existing easing on untouched sides is preserved.`
      : (mode === "advanced"
          ? `“${advanced?.label || "Advanced"}” is not a cubic Bézier, so it cannot be native temporal ease. It is sampled and baked as keyframes. `
          : hasOvershoot(curve)
            ? "Overshoot handles are baked for predictable reproduction instead of native temporal ease. "
            : "Samples the cubic Bézier at comp frame rate instead of writing native temporal ease. ") +
        (direction === "both"
          ? "Bakes the full interval into interior keys using linear or hold interpolation; both endpoint sides become linear/hold."
          : direction === "out"
            ? "Bakes only the first half (outgoing side) from the start key to a midpoint key; the end key's incoming easing is untouched."
            : "Bakes only the second half (incoming side) from the midpoint to the end key; the start key's outgoing easing is untouched.") +
        " Frame-resolution approximation — not exact sub-frame Bézier timing. Applied in one AE undo group.";

  return (
    <div className="flex flex-col gap-3.5">
      {/* ------------------------------------------------------------ */}
      {/* Header / selection status                                    */}
      {/* ------------------------------------------------------------ */}
      <div className="rt-card p-3">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[9px] border border-accent/25 bg-accent/10 text-accentb shadow-[0_0_22px_-10px_rgba(139,124,255,0.8)]">
            <GitGraph className="h-4 w-4" strokeWidth={1.9} />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-[13px] font-semibold tracking-[-0.01em] text-ink">Easing Graph</h1>
            <p className="mt-0.5 text-[10px] leading-relaxed text-faint">
              Read, author and apply custom keyframe easing.
            </p>
          </div>
          <button
            type="button"
            className="rt-icon-btn h-7 w-7"
            onClick={() => refreshSelection(false)}
            title="Refresh keyframe selection"
            aria-label="Refresh keyframe selection"
            disabled={loadingSelection}
          >
            {loadingSelection ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span
            className={clsx(
              "rt-chip",
              selectionTone === "good" && "border-good/25 bg-good/10 text-good",
              selectionTone === "warn" && "border-warn/25 bg-warn/10 text-warn"
            )}
          >
            <span
              className={clsx(
                "h-1.5 w-1.5 rounded-full",
                selectionTone === "good" ? "bg-good" : selectionTone === "warn" ? "bg-warn" : "bg-faint"
              )}
            />
            {selectionLabel}
          </span>
          {selection?.compName && selection.hasComp && (
            <span className="rt-chip max-w-[180px] truncate text-[8.5px]">{selection.compName}</span>
          )}
          {propertyNames.length > 0 && (
            <span className="rt-chip max-w-full truncate text-[8.5px]">
              {propertyNames.slice(0, 3).join(" · ")}
              {propertyNames.length > 3 ? ` +${propertyNames.length - 3}` : ""}
            </span>
          )}
        </div>

        {selection?.warnings && selection.warnings.length > 0 && (
          <div className="mt-2 flex items-start gap-1.5 rounded-[6px] border border-warn/20 bg-warn/5 px-2 py-1.5">
            <AlertTriangle className="mt-[1px] h-3 w-3 flex-shrink-0 text-warn" />
            <div className="min-w-0 text-[9px] leading-relaxed text-warn/90">
              {selection.warnings.slice(0, 2).map((warning) => (
                <div key={warning} className="truncate" title={warning}>
                  {warning}
                </div>
              ))}
              {selection.warnings.length > 2 && (
                <div className="text-warn/60">+{selection.warnings.length - 2} more</div>
              )}
            </div>
          </div>
        )}

        {selection?.hasComp && selectedKeys > 0 && intervals === 0 && (
          <div className="mt-2 flex items-start gap-1.5 rounded-[6px] border border-line/60 bg-canvas/40 px-2 py-1.5 text-[9px] leading-relaxed text-faint">
            <CheckCircle2 className="mt-[1px] h-3 w-3 flex-shrink-0 text-faint" />
            Select two or more adjacent keyframes on the same property to create an interval.
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------ */}
      {/* Graph + coordinates                                          */}
      {/* ------------------------------------------------------------ */}
      <div className="rt-card flex flex-col gap-2.5 p-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="rt-eyebrow">Curve</span>
          <span className="rt-chip max-w-[150px] truncate border-accent/25 bg-accent/10 text-accentb">
            {mode === "advanced" ? advanced?.label || "Advanced" : curveName}
          </span>
          {hasOvershoot(curve) && mode === "bezier" && (
            <span className="rt-chip border-warn/30 bg-warn/10 text-warn">overshoot · bake</span>
          )}
          {mode === "advanced" && (
            <span className="rt-chip border-warn/30 bg-warn/10 text-warn">sampled · bake</span>
          )}
          {readResult && (
            <span
              className={clsx(
                "rt-chip",
                readApproximate ? "border-warn/30 bg-warn/10 text-warn" : "border-info/25 bg-info/10 text-info"
              )}
              title="Loaded from Read. Reconstruction details are listed below the graph."
            >
              READ · {(readCurveType || "bezier").toUpperCase()}
              {readApproximate ? " · APPROX" : ""}
            </span>
          )}
          <div className="ml-auto flex flex-shrink-0 items-center gap-1">
            <button
              type="button"
              className="rt-icon-btn h-7 w-7"
              data-active={symmetric ? "true" : "false"}
              onClick={() => setSymmetric((value) => !value)}
              title={symmetric ? "Symmetric handles on" : "Symmetric handles off"}
              aria-label="Toggle symmetric handles"
              aria-pressed={symmetric}
            >
              <Link2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="rt-icon-btn h-7 w-7 disabled:opacity-35"
              onClick={undo}
              disabled={!canUndo}
              title={canUndo ? "Undo (Ctrl/Cmd+Z)" : "Nothing to undo"}
              aria-label="Undo"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="rt-icon-btn h-7 w-7 disabled:opacity-35"
              onClick={redo}
              disabled={!canRedo}
              title={canRedo ? "Redo (Ctrl/Cmd+Shift+Z or Ctrl+Y)" : "Nothing to redo"}
              aria-label="Redo"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="rt-icon-btn h-7 w-7"
              onClick={resetLinear}
              title="Reset to linear"
              aria-label="Reset graph to linear"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <EasingGraph
          curve={curve}
          mode={mode}
          advancedSamples={advanced?.samples}
          disabled={mode === "advanced"}
          symmetric={symmetric}
          onChange={handleGraphChange}
          onCommit={handleGraphCommit}
        />

        <CoordinateFields
          curve={curve}
          disabled={mode === "advanced"}
          onChange={handleCoordinateChange}
          onCommit={handleCoordinateCommit}
          onNotify={onNotify}
        />

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            className="rt-chip h-[22px] border-line/70 bg-raised/40 px-2 text-[9px] text-dim hover:border-accent/35 hover:text-accentb"
            onClick={() => handleSelectPreset(BUILTIN_PRESETS.find((preset) => preset.id === "builtin-basic-linear")!)}
          >
            Linear
          </button>
          <button
            type="button"
            className="rt-chip h-[22px] border-line/70 bg-raised/40 px-2 text-[9px] text-dim hover:border-accent/35 hover:text-accentb"
            onClick={() => handleSelectPreset(BUILTIN_PRESETS.find((preset) => preset.id === "builtin-basic-ease")!)}
          >
            Ease
          </button>
          <button
            type="button"
            className="rt-chip h-[22px] border-line/70 bg-raised/40 px-2 text-[9px] text-dim hover:border-accent/35 hover:text-accentb"
            onClick={() =>
              handleSelectPreset(BUILTIN_PRESETS.find((preset) => preset.id === "builtin-back-ease-out-back")!)
            }
          >
            Back
          </button>
          {mode === "advanced" && (
            <button
              type="button"
              className="rt-chip h-[22px] border-line/70 bg-raised/40 px-2 text-[9px] text-dim hover:border-accent/35 hover:text-accentb"
              onClick={dropAdvanced}
            >
              Bézier mode
            </button>
          )}
          <span className="ml-auto text-[8.5px] text-faint">Shift-drag snaps · Y may overshoot 0–1</span>
        </div>

        {mode === "advanced" && advanced && (
          <div className="flex items-start gap-1.5 rounded-[6px] border border-accent/20 bg-accent/5 px-2 py-1.5">
            <Wand2 className="mt-[1px] h-3 w-3 flex-shrink-0 text-accentb" />
            <div className="min-w-0 text-[9px] leading-relaxed text-dim">
              <span className="font-medium text-accentb">{advanced.label}</span> cannot be represented by one
              cubic Bézier. It is sampled and baked into keyframes when applied.
            </div>
            <button
              type="button"
              className="rt-icon-btn h-5 w-5 flex-shrink-0 border-transparent bg-transparent"
              onClick={dropAdvanced}
              aria-label="Clear advanced curve"
              title="Clear advanced curve"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {readResult && (
          <div className="flex flex-col gap-1.5 rounded-[6px] border border-info/20 bg-info/5 px-2 py-1.5">
            <div className="flex items-start gap-1.5">
              <ScanSearch className="mt-[1px] h-3 w-3 flex-shrink-0 text-info" />
              <div className="min-w-0 flex-1 text-[9px] leading-relaxed text-dim">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="font-medium text-info">
                    {readResult.summary ||
                      `Read ${readResult.intervalCount || 1} interval${(readResult.intervalCount || 1) === 1 ? "" : "s"}`}
                  </span>
                  {readApproximate && (
                    <span className="rt-chip h-[15px] border-warn/30 bg-warn/10 px-1 text-[8px] text-warn">
                      approximated
                    </span>
                  )}
                  {readCurveType && (
                    <span className="rt-chip h-[15px] border-line/70 bg-raised/40 px-1 text-[8px] text-faint">
                      source: {readCurveType}
                    </span>
                  )}
                </div>
                {readNotes.map((note) => (
                  <div key={note} className="mt-0.5">
                    {note}
                  </div>
                ))}
                {readIntervals.length > 1 && (
                  <div className="mt-0.5 text-faint">
                    {readResult.mixed
                      ? "Selected intervals differ. Apply writes the edited curve to every selected interval."
                      : "All selected intervals share this easing. Apply writes the edited curve to all of them."}
                  </div>
                )}
              </div>
            </div>
            {activeReadInterval && (
              <div className="flex items-center gap-1 rounded-[5px] border border-line/60 bg-canvas/45 px-1 py-1">
                <button
                  type="button"
                  className="rt-icon-btn h-5 w-5 disabled:opacity-30"
                  disabled={safeReadIndex <= 0}
                  onClick={() => handleSelectReadInterval(safeReadIndex - 1)}
                  title="Previous read interval"
                  aria-label="Previous read interval"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <div className="min-w-0 flex-1 text-center leading-tight">
                  <div className="truncate text-[9px] font-medium text-dim">
                    Interval {safeReadIndex + 1} / {readIntervals.length} · {activeReadInterval.propertyName} · keys{" "}
                    {activeReadInterval.keyA}→{activeReadInterval.keyB}
                  </div>
                  <div className="rt-mono truncate text-[8px] text-faint">
                    {activeReadInterval.timeA.toFixed(2)}–{activeReadInterval.timeB.toFixed(2)} s ·{" "}
                    {activeReadInterval.duration.toFixed(2)} s · {activeReadInterval.curveType}
                  </div>
                </div>
                <button
                  type="button"
                  className="rt-icon-btn h-5 w-5 disabled:opacity-30"
                  disabled={safeReadIndex >= readIntervals.length - 1}
                  onClick={() => handleSelectReadInterval(safeReadIndex + 1)}
                  title="Next read interval"
                  aria-label="Next read interval"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------ */}
      {/* Preview                                                       */}
      {/* ------------------------------------------------------------ */}
      <div className="rt-card p-3">
        <Section
          title="Preview"
          icon={PlayCircle}
          border={false}
          hint={`${(previewMs / 1000).toFixed(1)} s`}
        >
          <PreviewRunner
            curve={curve}
            advancedSamples={advanced?.samples}
            durationMs={previewMs}
            onDurationChange={setPreviewMs}
          />
          <p className="mt-1.5 text-[8.5px] leading-relaxed text-faint">
            Preview plays the ideal mathematical curve and never edits the composition. Native apply follows it
            exactly; baked apply reproduces it only at frame resolution. Overshoot or values outside 0–100% are
            clamped in the bar.
          </p>
        </Section>
      </div>

      {/* ------------------------------------------------------------ */}
      {/* Presets                                                       */}
      {/* ------------------------------------------------------------ */}
      <div className="rt-card p-3">
        <Section title="Preset library" icon={Library} border={false} hint={`${totalPresets} presets`}>
          <PresetBrowser
            builtins={BUILTIN_PRESETS}
            library={library}
            libraries={store.libraries}
            selectedPresetId={selectedPresetId}
            isFavorite={isFavorite}
            onSelectPreset={handleSelectPreset}
            onToggleFavorite={handleToggleFavorite}
            onSaveCurrent={handleSaveCurrent}
            onRenamePreset={handleRenamePreset}
            onDeletePreset={handleDeletePreset}
            onDuplicatePreset={handleDuplicatePreset}
            onSelectLibrary={handleSelectLibrary}
            onCreateLibrary={handleCreateLibrary}
            onRenameLibrary={handleRenameLibrary}
            onDuplicateLibrary={handleDuplicateLibrary}
            onDeleteLibrary={handleDeleteLibrary}
            onImportText={handleImportText}
            onExportLibrary={handleExportLibrary}
            onExportAll={handleExportAll}
          />
        </Section>
      </div>

      {/* ------------------------------------------------------------ */}
      {/* Apply                                                         */}
      {/* ------------------------------------------------------------ */}
      <div className="rt-card flex flex-col gap-2.5 p-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="rt-eyebrow">Apply to selection</span>
          <span
            className={clsx(
              "rt-chip ml-auto",
              intervals > 0 ? "border-good/25 bg-good/10 text-good" : "border-line/60 text-faint"
            )}
          >
            {intervals > 0 ? `${intervals} interval${intervals === 1 ? "" : "s"}` : "no intervals"}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1">
          {(
            [
              {
                id: "in" as FlowDirection,
                label: "Ease In",
                icon: ArrowDownRight,
                nativeHint: "Native: set incoming temporal ease on the end key only",
                bakeHint: "Bake: sample the incoming second half of the interval only",
              },
              {
                id: "out" as FlowDirection,
                label: "Ease Out",
                icon: ArrowUpRight,
                nativeHint: "Native: set outgoing temporal ease on the start key only",
                bakeHint: "Bake: sample the outgoing first half of the interval only",
              },
              {
                id: "both" as FlowDirection,
                label: "In + Out",
                icon: ArrowLeftRight,
                nativeHint: "Native: set outgoing and incoming temporal ease on both keys",
                bakeHint: "Bake: sample the entire interval",
              },
            ] as const
          ).map(({ id, label, icon: Icon, nativeHint, bakeHint }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                playClick();
                directionRef.current = id;
                setDirection(id);
              }}
              title={effectiveMode === "bake" ? bakeHint : nativeHint}
              aria-pressed={direction === id}
              className={clsx(
                "flex h-8 min-w-0 items-center justify-center gap-1 rounded-[6px] border px-1 text-[9.5px] font-medium transition-colors",
                direction === id
                  ? "border-accent/40 bg-accent/15 text-accentb"
                  : "border-line/70 bg-raised/40 text-dim hover:bg-hover/55 hover:text-ink"
              )}
            >
              <Icon className="h-3 w-3 flex-shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        <div className="flex min-w-0 items-center gap-1.5">
          <span className="text-[8.5px] font-semibold uppercase tracking-[0.12em] text-faint">Mode</span>
          <button
            type="button"
            className={clsx(
              "h-6 rounded-[5px] border px-2 text-[9px] font-medium transition-colors",
              effectiveMode === "native"
                ? "border-accent/40 bg-accent/15 text-accentb"
                : "border-line/70 bg-raised/35 text-faint hover:text-dim",
              forcedBake && "cursor-not-allowed opacity-40"
            )}
            disabled={forcedBake}
            title={
              forcedBake
                ? "This curve requires baked keyframes."
                : "Native temporal ease: exact cubic Bézier as AE influence/speed, no added keys."
            }
            onClick={() => changeApplyMode("native")}
          >
            Native ease
          </button>
          <button
            type="button"
            className={clsx(
              "h-6 rounded-[5px] border px-2 text-[9px] font-medium transition-colors",
              effectiveMode === "bake"
                ? "border-accent/40 bg-accent/15 text-accentb"
                : "border-line/70 bg-raised/35 text-faint hover:text-dim"
            )}
            title="Bake keys: sample the curve at comp frame rate into added keyframes (frame-resolution approximation)."
            onClick={() => changeApplyMode("bake")}
          >
            Bake keys
          </button>
          {forcedBake && (
            <span className="ml-auto truncate text-[8.5px] text-warn">
              {mode === "advanced" ? "advanced" : "overshoot"} · bake required
            </span>
          )}
        </div>

        <div
          className={clsx(
            "rounded-[6px] border px-2 py-1.5 text-[9px] leading-relaxed",
            effectiveMode === "native" ? "border-accent/20 bg-accent/5 text-dim" : "border-warn/20 bg-warn/5 text-dim"
          )}
        >
          <div className="flex flex-wrap items-center gap-1">
            <span
              className={clsx(
                "font-semibold",
                effectiveMode === "native" ? "text-accentb" : "text-warn"
              )}
            >
              {effectiveMode === "native"
                ? "Native temporal ease · exact cubic Bézier"
                : "Baked keyframes · frame-sampled approximation"}
            </span>
            <span className="rt-chip h-[15px] border-line/70 bg-raised/40 px-1 text-[8px] text-faint">
              {direction === "in" ? "in side only" : direction === "out" ? "out side only" : "both sides"}
            </span>
          </div>
          <div className="mt-0.5 text-faint">{fidelityDetail}</div>
        </div>

        <div className="flex gap-1.5">
          <ActionButton
            label={reading ? "Reading…" : "Read"}
            icon={ScanSearch}
            variant="secondary"
            onClickAction={handleRead}
            className="flex-1 justify-center"
            disabled={reading}
            tooltip="Read easing from all selected keyframe intervals"
          />
          <ActionButton
            label={applying ? "Applying…" : "Apply curve"}
            icon={Wand2}
            variant="primary"
            onClickAction={handleApply}
            className="flex-[1.4] justify-center"
            disabled={!canApply || loadingSelection}
            tooltip={
              canApply
                ? "Apply the current curve to the selected keyframe intervals"
                : "Select at least two adjacent keyframes first"
            }
          />
        </div>

        <p className="text-[9px] leading-relaxed text-faint">
          {!selection?.hasComp
            ? "Open a composition to read or apply easing."
            : intervals === 0
              ? "Select two or more adjacent keyframes in the timeline. Adjacent selected pairs define each eased interval."
              : effectiveMode === "bake"
                ? `Baked mode writes ${
                    direction === "both"
                      ? "the full interval"
                      : direction === "out"
                        ? "only the outgoing first half"
                        : "only the incoming second half"
                  } of each selected interval as sampled keyframes at comp frame rate. One AE undo group.`
                : "Native mode writes AE temporal influence and speed to the selected key sides. Exact cubic Bézier timing, no added keys; the note above lists exactly which sides change."}
        </p>
      </div>
    </div>
  );
};
