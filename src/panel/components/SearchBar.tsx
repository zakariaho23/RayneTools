import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  Search,
  X,
  CornerDownLeft,
  ArrowUpRight,
  AlertTriangle,
  Command,
  Compass,
} from "lucide-react";
import { TabKey } from "./TabNav";
import { clsx } from "clsx";
import { useAudio } from "../context/AudioContext";

export interface CommandItem {
  id: string;
  label: string;
  description: string;
  tab: TabKey;
  tabLabel: string;
  keywords: string;
  action?: string;
  payload?: Record<string, unknown>;
  destructive?: boolean;
}

export const COMMAND_REGISTRY: CommandItem[] = [
  // Home & Flow
  { id: "nav-home", label: "Home Overview", description: "Feature directory & extension info", tab: "home", tabLabel: "Home", keywords: "home overview about features" },
  { id: "nav-flow", label: "Flow Easing Graph", description: "Read and apply custom keyframe easing", tab: "flow", tabLabel: "Flow", keywords: "flow easing graph keyframes curve bezier presets" },

  // Layer
  { id: "layer-precomp-sep", label: "Pre-comp Each", description: "Batch precomp each selected layer separately", tab: "layer", tabLabel: "Layer", keywords: "precomp separate batch layer", action: "spawn_precomp_separate" },
  { id: "layer-precomp-all", label: "Pre-comp All in One", description: "Merge all selected layers into one comp", tab: "layer", tabLabel: "Layer", keywords: "precomp all merge single comp", action: "spawn_precomp_all" },
  { id: "layer-per-clip-adj", label: "Per-Clip Adjustment", description: "Create adjustment layer matching clip in/out", tab: "layer", tabLabel: "Layer", keywords: "adjustment layer per clip in out", action: "spawn_per_clip_adj" },
  { id: "layer-motion-blur", label: "Toggle Motion Blur", description: "Enable motion blur on selected layers & comp", tab: "layer", tabLabel: "Layer", keywords: "motion blur shutter", action: "spawn_motion_blur" },
  { id: "layer-interpolate", label: "Interpolate Keyframes", description: "Apply smooth easing to selected keyframes", tab: "layer", tabLabel: "Layer", keywords: "ease interpolate keyframes smooth", action: "interpolate_keyframes" },
  { id: "layer-null", label: "Spawn Null Controller", description: "Create Null at comp center & parent selected", tab: "layer", tabLabel: "Layer", keywords: "null controller parent rig", action: "spawn_null_controller", payload: { parentSelected: true } },
  { id: "layer-camera", label: "Spawn 3D Camera Rig", description: "Create 3D Master Camera parented to 3D Null", tab: "layer", tabLabel: "Layer", keywords: "camera 3d rig null", action: "spawn_camera_rig" },
  { id: "layer-adj", label: "Spawn Comp Adjustment Layer", description: "Create full-comp adjustment layer", tab: "layer", tabLabel: "Layer", keywords: "adjustment layer comp length", action: "spawn_adj_layer" },
  { id: "layer-solid", label: "Spawn Solid Layer", description: "Create solid background layer", tab: "layer", tabLabel: "Layer", keywords: "solid background color", action: "spawn_solid", payload: { color: [0.1, 0.1, 0.18], name: "Solid" } },
  { id: "layer-sequence", label: "Sequence Layers", description: "Stagger selected layers in timeline", tab: "layer", tabLabel: "Layer", keywords: "sequence stagger offset timeline", action: "sequence_layers" },
  { id: "layer-split", label: "Split at Playhead", description: "Split selected layer(s) at current time", tab: "layer", tabLabel: "Layer", keywords: "split cut playhead trim", action: "split_at_playhead" },

  // Project
  { id: "proj-organize", label: "Auto-Organize Bins", description: "Sort comps, footage, audio, assets & solids", tab: "project", tabLabel: "Project", keywords: "organize folders bins sort", action: "organize_folders" },
  { id: "proj-deep-clean", label: "1-Click Deep Clean", description: "Remove unused, consolidate & purge RAM", tab: "project", tabLabel: "Project", keywords: "clean project deep unused purge", action: "clean_project", destructive: true },
  { id: "proj-del-comps", label: "Delete Unused Comps", description: "Remove orphaned compositions", tab: "project", tabLabel: "Project", keywords: "delete unused comps orphaned", action: "delete_unused_comps", destructive: true },
  { id: "proj-del-footage", label: "Delete Unused Media", description: "Remove unused footage items", tab: "project", tabLabel: "Project", keywords: "delete unused media footage", action: "delete_unused_footage", destructive: true },
  { id: "proj-consolidate", label: "Consolidate Duplicates", description: "Merge duplicate footage items", tab: "project", tabLabel: "Project", keywords: "consolidate duplicates merge", action: "consolidate_duplicates" },

  // Align
  { id: "align-anchor-c", label: "Snap Anchor: Center", description: "Center anchor point without layer drift", tab: "align", tabLabel: "Align", keywords: "anchor center snap align", action: "snap_anchor", payload: { positionKey: "C" } },
  { id: "align-anchor-tl", label: "Snap Anchor: Top-Left", description: "Snap anchor to top-left without drift", tab: "align", tabLabel: "Align", keywords: "anchor top left snap", action: "snap_anchor", payload: { positionKey: "TL" } },
  { id: "align-fit-width", label: "Fit to Comp Width", description: "Scale layer proportionally to comp width", tab: "align", tabLabel: "Align", keywords: "fit width scale comp", action: "fit_comp", payload: { mode: "width" } },
  { id: "align-fit-height", label: "Fit to Comp Height", description: "Scale layer proportionally to comp height", tab: "align", tabLabel: "Align", keywords: "fit height scale comp", action: "fit_comp", payload: { mode: "height" } },
  { id: "align-fit-fill", label: "Fill Frame", description: "Scale layer to cover entire comp", tab: "align", tabLabel: "Align", keywords: "fill frame cover scale comp", action: "fit_comp", payload: { mode: "fill" } },
  { id: "align-fit-stretch", label: "Stretch to Comp", description: "Stretch layer to exact comp dimensions", tab: "align", tabLabel: "Align", keywords: "stretch comp fit", action: "fit_comp", payload: { mode: "stretch" } },
  { id: "align-ar-16-9", label: "Aspect Ratio 16:9", description: "Resize comp to 1920x1080", tab: "align", tabLabel: "Align", keywords: "aspect ratio 16:9 1080p landscape", action: "aspect_ratio", payload: { preset: "16:9" } },
  { id: "align-ar-9-16", label: "Aspect Ratio 9:16", description: "Resize comp to 1080x1920 vertical", tab: "align", tabLabel: "Align", keywords: "aspect ratio 9:16 vertical tiktok reels", action: "aspect_ratio", payload: { preset: "9:16" } },
  { id: "align-ar-1-1", label: "Aspect Ratio 1:1", description: "Resize comp to 1080x1080 square", tab: "align", tabLabel: "Align", keywords: "aspect ratio 1:1 square", action: "aspect_ratio", payload: { preset: "1:1" } },

  // FX
  { id: "fx-motion-tile", label: "Motion Tile (300% Mirror)", description: "Auto-mirror edges & expand 300%", tab: "fx", tabLabel: "FX", keywords: "motion tile mirror edges fx", action: "apply_fx", payload: { fxType: "motion_tile" } },
  { id: "fx-deep-glow", label: "Deep Glow", description: "Apply smooth glow macro", tab: "fx", tabLabel: "FX", keywords: "glow deep bloom fx", action: "apply_fx", payload: { fxType: "deep_glow" } },
  { id: "fx-curves", label: "Punch Curves", description: "High-contrast S-curve", tab: "fx", tabLabel: "FX", keywords: "curves contrast color fx", action: "apply_fx", payload: { fxType: "curves" } },
  { id: "fx-cc-lens", label: "Fish-Eye Lens (CC Lens)", description: "Apply CC Lens 500 distortion", tab: "fx", tabLabel: "FX", keywords: "fish eye cc lens distortion fx", action: "apply_fx", payload: { fxType: "cc_lens" } },
  { id: "fx-rsmb", label: "Speed Blur", description: "Directional / motion blur macro", tab: "fx", tabLabel: "FX", keywords: "speed blur rsmb directional fx", action: "apply_fx", payload: { fxType: "rsmb" } },
  { id: "fx-shake", label: "Impact Shake", description: "Procedural wiggle camera shake rig", tab: "fx", tabLabel: "FX", keywords: "shake wiggle impact fx", action: "apply_fx", payload: { fxType: "screen_shake" } },
  { id: "fx-rgb-split", label: "RGB Split", description: "Chromatic aberration optics distortion", tab: "fx", tabLabel: "FX", keywords: "rgb split chromatic aberration fx", action: "apply_fx", payload: { fxType: "chromatic_aberration" } },
  { id: "fx-copy", label: "Copy Effects", description: "Copy effects from selected layer", tab: "fx", tabLabel: "FX", keywords: "copy effects fx", action: "copy_effects" },
  { id: "fx-paste", label: "Paste Effects", description: "Paste copied effects to selected layers", tab: "fx", tabLabel: "FX", keywords: "paste effects fx", action: "paste_effects" },
  { id: "fx-remove-all", label: "Remove All FX", description: "Strip all effects from selected layers", tab: "fx", tabLabel: "FX", keywords: "remove delete clear all fx effects", action: "remove_all_fx", destructive: true },
  { id: "fx-browser", label: ".ffx Preset Browser", description: "Browse and apply .ffx presets", tab: "fx", tabLabel: "FX", keywords: "ffx preset browser presets" },

  // Beat
  { id: "beat-markers", label: "Generate Beat Markers", description: "Scan audio peaks and place beat markers", tab: "audio", tabLabel: "Beat", keywords: "beat markers audio peak sync", action: "beat_markers", payload: { thresholdPercent: 55, markerPrefix: "Beat", cleanTempLayer: false } },
  { id: "beat-keyframes", label: "Convert Audio to Keyframes", description: "Extract amplitude onto Audio Amplitude layer", tab: "audio", tabLabel: "Beat", keywords: "audio keyframes amplitude", action: "audio_keyframes_only" },

  // System
  { id: "sys-purge", label: "Purge All Cache", description: "Clear AE RAM & disk cache", tab: "system", tabLabel: "System", keywords: "purge ram disk cache memory", action: "purge_cache" },
  { id: "sys-comp-settings", label: "Composition Settings", description: "Open active comp settings dialog", tab: "system", tabLabel: "System", keywords: "comp composition settings", action: "comp_settings" },
  { id: "sys-save", label: "Save Project", description: "Quick-save current AE project", tab: "system", tabLabel: "System", keywords: "save project ctrl+s", action: "save_project" },
  { id: "sys-quit", label: "Quit After Effects", description: "Close Adobe After Effects", tab: "system", tabLabel: "System", keywords: "quit close exit after effects", action: "quit_ae", destructive: true },
];

interface SearchBarProps {
  value: string;
  onChange: (val: string) => void;
  onExecuteCommand: (cmd: CommandItem) => void;
  onJumpToTab: (tab: TabKey) => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  onExecuteCommand,
  onJumpToTab,
}) => {
  const { playClick } = useAudio();
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return [];
    const terms = q.split(/\s+/);
    return COMMAND_REGISTRY.filter((item) => {
      const hay = `${item.label} ${item.description} ${item.tabLabel} ${item.keywords}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    }).slice(0, 10);
  }, [value]);

  useEffect(() => {
    setActiveIdx(0);
    setConfirmingId(null);
  }, [value]);

  // Global Cmd/Ctrl+K shortcut to focus command bar
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setConfirmingId(null);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const triggerCommand = (cmd: CommandItem) => {
    playClick();
    const shouldConfirm = localStorage.getItem("raynetools_confirm_destructive") !== "false";
    if (cmd.action && cmd.destructive && shouldConfirm && confirmingId !== cmd.id) {
      setConfirmingId(cmd.id);
      return;
    }
    setConfirmingId(null);
    setOpen(false);
    onChange("");
    onExecuteCommand(cmd);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      onChange("");
      setOpen(false);
      setConfirmingId(null);
      e.currentTarget.blur();
      return;
    }
    if (!results.length) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActiveIdx((i) => (i + 1) % results.length);
      setConfirmingId(null);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setActiveIdx((i) => (i - 1 + results.length) % results.length);
      setConfirmingId(null);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = results[activeIdx];
      if (target) triggerCommand(target);
    }
  };

  const showDropdown = open && value.trim().length > 0;

  return (
    <div ref={containerRef} className="relative z-40 flex-shrink-0 px-3 pb-2">
      <div className="relative mx-auto w-full max-w-[640px]">
        <div
          className={clsx(
            "flex h-8 items-center gap-2 rounded-control border bg-canvas/45 px-2.5 shadow-bevel transition-colors duration-100",
            open
              ? "border-accent/55 bg-canvas/70"
              : "border-line/70 hover:border-line focus-within:border-accent/55"
          )}
        >
          <Search className="h-3.5 w-3.5 flex-shrink-0 text-faint" strokeWidth={1.9} />
          <input
            ref={inputRef}
            type="text"
            value={value}
            role="combobox"
            aria-expanded={showDropdown}
            aria-controls="raynetools-command-results"
            aria-autocomplete="list"
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              onChange(e.target.value);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search tools and commands…"
            className="min-w-0 flex-1 bg-transparent font-sans text-[11px] text-ink outline-none placeholder:text-faint"
          />
          {value ? (
            <button
              type="button"
              title="Clear search"
              aria-label="Clear search"
              onClick={() => {
                onChange("");
                setOpen(false);
                setConfirmingId(null);
                inputRef.current?.focus();
              }}
              className="rounded-[4px] p-0.5 text-faint transition-colors hover:bg-hover/60 hover:text-ink"
            >
              <X className="h-3 w-3" />
            </button>
          ) : (
            <kbd className="rt-kbd flex-shrink-0">⌘K</kbd>
          )}
        </div>

        {showDropdown && (
          <div
            id="raynetools-command-results"
            role="listbox"
            className="rt-card rt-fade absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden shadow-popover"
          >
            {results.length === 0 ? (
              <div className="flex flex-col items-center gap-1.5 px-3 py-5 text-center">
                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-line/60 bg-canvas/60">
                  <Search className="h-3.5 w-3.5 text-faint" />
                </div>
                <span className="text-[11px] font-medium text-dim">No matching commands</span>
                <span className="text-[9.5px] text-faint">Try “precomp”, “glow”, “anchor” or “cache”.</span>
              </div>
            ) : (
              <>
                <div className="max-h-[268px] overflow-y-auto py-1">
                  {results.map((cmd, idx) => {
                    const isSelected = idx === activeIdx;
                    const isConfirming = confirmingId === cmd.id;
                    const RowIcon = cmd.action ? Command : Compass;
                    return (
                      <div
                        key={cmd.id}
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => triggerCommand(cmd)}
                        className={clsx(
                          "mx-1 flex cursor-pointer items-center gap-2 rounded-[6px] border px-2 py-1.5 transition-colors duration-100",
                          isConfirming
                            ? "border-danger/30 bg-danger/10"
                            : isSelected
                              ? "border-accent/25 bg-accent/10"
                              : "border-transparent hover:bg-hover/45"
                        )}
                      >
                        <div
                          className={clsx(
                            "flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-[5px] border",
                            isConfirming
                              ? "border-danger/30 bg-danger/10 text-danger"
                              : isSelected
                                ? "border-accent/30 bg-accent/10 text-accentb"
                                : "border-line/60 bg-canvas/50 text-faint"
                          )}
                        >
                          {isConfirming ? (
                            <AlertTriangle className="h-3 w-3" />
                          ) : (
                            <RowIcon className="h-3 w-3" strokeWidth={1.9} />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={clsx(
                                "truncate text-[11px] font-medium",
                                isConfirming
                                  ? "text-danger"
                                  : isSelected
                                    ? "text-ink"
                                    : "text-dim"
                              )}
                            >
                              {isConfirming ? `Confirm “${cmd.label}”?` : cmd.label}
                            </span>
                          </div>
                          <span className="mt-0.5 block truncate text-[9.5px] leading-tight text-faint">
                            {isConfirming
                              ? "Click or press Enter again to execute"
                              : cmd.description}
                          </span>
                        </div>

                        <div className="flex flex-shrink-0 items-center gap-1">
                          <button
                            type="button"
                            title={`Go to ${cmd.tabLabel} tab`}
                            onClick={(e) => {
                              e.stopPropagation();
                              playClick();
                              setOpen(false);
                              onChange("");
                              onJumpToTab(cmd.tab);
                            }}
                            className="rounded-[4px] border border-line/60 bg-canvas/55 px-1.5 py-0.5 font-mono text-[8.5px] text-faint transition-colors hover:border-accent/35 hover:text-accentb"
                          >
                            {cmd.tabLabel}
                          </button>
                          {cmd.action ? (
                            <CornerDownLeft
                              className={clsx(
                                "h-3 w-3",
                                isSelected || isConfirming ? "text-accentb" : "text-faint"
                              )}
                            />
                          ) : (
                            <ArrowUpRight
                              className={clsx(
                                "h-3 w-3",
                                isSelected ? "text-accentb" : "text-faint"
                              )}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3 border-t border-line/55 bg-canvas/35 px-3 py-1.5 text-[9px] text-faint">
                  <span className="flex items-center gap-1">
                    <kbd className="rt-kbd">↑</kbd>
                    <kbd className="rt-kbd">↓</kbd>
                    navigate
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="rt-kbd">↵</kbd>
                    run
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="rt-kbd">esc</kbd>
                    close
                  </span>
                  <span className="rt-mono ml-auto tabular-nums">{results.length} result{results.length === 1 ? "" : "s"}</span>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
