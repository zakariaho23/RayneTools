import React, { useState, useEffect, useCallback, useMemo } from "react";
import { ActionButton } from "../ui/ActionButton";
import { Section } from "../ui/Section";
import { bridge } from "../../lib/bridge";
import { FXType } from "../../../shared/types";
import {
  Wand2,
  Grid,
  Sun,
  TrendingUp,
  CircleDot,
  Wind,
  Layers,
  Vibrate,
  Copy,
  Clipboard,
  Trash2,
  FolderOpen,
  Search,
  RefreshCw,
  AlertTriangle,
  X,
  FileCode2,
  Library,
  SlidersHorizontal,
} from "lucide-react";

interface FXTabProps {
  onNotify: (type: "success" | "error" | "info", msg: string) => void;
  onRefreshComp: () => void;
}

interface FFXPresetItem {
  name: string;
  folder: string;
  path: string;
}

function scanFFXPresets(): { available: boolean; presets: FFXPresetItem[] } {
  const req = (window as any).require;
  if (typeof req !== "function") {
    return { available: false, presets: [] };
  }
  try {
    const fs = req("fs");
    const path = req("path");
    const os = req("os");
    if (!fs || !path || !os) return { available: false, presets: [] };

    const candidateRoots: string[] = [];
    const docsAdobe = path.join(os.homedir(), "Documents", "Adobe");
    if (fs.existsSync(docsAdobe)) {
      for (const entry of fs.readdirSync(docsAdobe, { withFileTypes: true })) {
        if (entry.isDirectory() && /^after effects/i.test(entry.name)) {
          const userPresets = path.join(docsAdobe, entry.name, "User Presets");
          if (fs.existsSync(userPresets)) candidateRoots.push(userPresets);
        }
      }
    }

    const appData = typeof process !== "undefined" ? process.env?.APPDATA : undefined;
    if (appData) {
      const appAdobe = path.join(appData, "Adobe", "After Effects");
      if (fs.existsSync(appAdobe)) {
        for (const entry of fs.readdirSync(appAdobe, { withFileTypes: true })) {
          if (entry.isDirectory()) {
            const userPresets = path.join(appAdobe, entry.name, "User Presets");
            if (fs.existsSync(userPresets)) candidateRoots.push(userPresets);
          }
        }
      }
    }

    const results: FFXPresetItem[] = [];
    const seen = new Set<string>();
    const walk = (dir: string, relFolder: string, depth: number) => {
      if (depth > 4 || results.length >= 250) return;
      let entries: any[] = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (results.length >= 250) break;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full, relFolder ? `${relFolder}/${entry.name}` : entry.name, depth + 1);
        } else if (entry.isFile() && /\.ffx$/i.test(entry.name)) {
          if (!seen.has(full)) {
            seen.add(full);
            results.push({
              name: entry.name.replace(/\.ffx$/i, ""),
              folder: relFolder,
              path: full,
            });
          }
        }
      }
    };

    for (const root of candidateRoots) {
      walk(root, "", 0);
    }

    results.sort((a, b) => a.name.localeCompare(b.name));
    return { available: true, presets: results };
  } catch {
    return { available: false, presets: [] };
  }
}

export const FXTab: React.FC<FXTabProps> = ({ onNotify, onRefreshComp }) => {
  const [presets, setPresets] = useState<FFXPresetItem[]>([]);
  const [fsAvailable, setFsAvailable] = useState<boolean>(true);
  const [presetFilter, setPresetFilter] = useState<string>("");
  const [confirmRemoveAll, setConfirmRemoveAll] = useState(false);

  const loadPresets = useCallback(() => {
    const res = scanFFXPresets();
    setFsAvailable(res.available);
    setPresets(res.presets);
  }, []);

  useEffect(() => {
    loadPresets();
  }, [loadPresets]);

  useEffect(() => {
    if (!confirmRemoveAll) return;
    const t = setTimeout(() => setConfirmRemoveAll(false), 4000);
    return () => clearTimeout(t);
  }, [confirmRemoveAll]);

  const filteredPresets = useMemo(() => {
    const q = presetFilter.trim().toLowerCase();
    if (!q) return presets;
    return presets.filter(
      (p) => p.name.toLowerCase().includes(q) || p.folder.toLowerCase().includes(q)
    );
  }, [presets, presetFilter]);

  const applyFX = async (fxType: FXType) => {
    const res = await bridge.dispatch("apply_fx", { fxType });
    if (res.success) { onNotify("success", res.message || `Applied ${fxType}.`); onRefreshComp(); }
    else             { onNotify("error",   res.error   || `Failed to apply ${fxType}.`); }
  };

  const applyFFXPreset = async (preset: FFXPresetItem) => {
    const res = await (bridge.dispatch as any)("apply_ffx_preset", { path: preset.path });
    if (res.success) { onNotify("success", res.message || `Applied ${preset.name}.ffx`); onRefreshComp(); }
    else             { onNotify("error",   res.error   || `Failed to apply ${preset.name}.ffx`); }
  };

  const run = async (action: any) => {
    const res = await (bridge.dispatch as any)(action);
    if (res.success) { onNotify("success", res.message || "Done."); onRefreshComp(); }
    else             { onNotify("error",   res.error   || "Failed."); }
  };

  const handleRemoveAllFX = () => {
    const needsConfirm = localStorage.getItem("raynetools_confirm_destructive") !== "false";
    if (needsConfirm && !confirmRemoveAll) {
      setConfirmRemoveAll(true);
      return;
    }
    setConfirmRemoveAll(false);
    run("remove_all_fx");
  };

  return (
    <div className="flex flex-col gap-3.5">
      {/* Preset library */}
      <Section
        title="Preset Library"
        icon={Library}
        border={false}
        hint={
          <>
            <span className="rt-mono tabular-nums">
              {fsAvailable ? `${presets.length} .ffx` : "Preview"}
            </span>
            {fsAvailable && (
              <button
                type="button"
                title="Rescan User Presets"
                aria-label="Rescan User Presets"
                onClick={loadPresets}
                className="rounded-[4px] p-0.5 text-faint transition-colors hover:bg-hover/60 hover:text-ink"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            )}
          </>
        }
      >
        {!fsAvailable ? (
          <div className="rt-card flex flex-col items-center gap-2 px-4 py-5 text-center">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-line/60 bg-canvas/55">
              <FolderOpen className="h-4 w-4 text-faint" />
            </span>
            <span className="text-[11px] font-medium text-dim">.ffx Preset Browser</span>
            <span className="max-w-[220px] text-[9.5px] leading-relaxed text-faint">
              Local file access is unavailable in browser preview. Run inside After Effects CEP to scan your User Presets folder.
            </span>
          </div>
        ) : (
          <div className="rt-card flex flex-col gap-2 p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
              <input
                type="text"
                value={presetFilter}
                onChange={(e) => setPresetFilter(e.target.value)}
                placeholder="Filter .ffx presets…"
                aria-label="Filter .ffx presets"
                className="rt-input h-7 w-full pl-7"
              />
            </div>

            {filteredPresets.length === 0 ? (
              <div className="flex flex-col items-center gap-1 py-3 text-center">
                <FileCode2 className="h-3.5 w-3.5 text-faint" />
                <span className="text-[9.5px] text-faint">
                  {presets.length === 0
                    ? "No .ffx files found in User Presets"
                    : "No presets match your filter"}
                </span>
              </div>
            ) : (
              <div className="flex max-h-[152px] flex-col gap-1 overflow-y-auto pr-0.5">
                {filteredPresets.map((p) => (
                  <button
                    key={p.path}
                    type="button"
                    title={p.path}
                    onClick={() => applyFFXPreset(p)}
                    className="group flex min-w-0 items-center gap-2 rounded-[5px] border border-transparent px-1.5 py-1.5 text-left transition-colors duration-100 hover:border-accent/25 hover:bg-accent/10 active:translate-y-[0.5px]"
                  >
                    <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-[4px] border border-line/60 bg-canvas/55 text-faint transition-colors group-hover:border-accent/30 group-hover:text-accentb">
                      <FileCode2 className="h-3 w-3" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[10.5px] font-medium text-dim transition-colors group-hover:text-ink">
                        {p.name}
                      </span>
                      {p.folder && (
                        <span className="block truncate text-[8.5px] text-faint">{p.folder}</span>
                      )}
                    </span>
                    <span className="rt-mono flex-shrink-0 rounded-[3px] border border-line/60 bg-canvas/55 px-1 py-0.5 text-[8px] uppercase text-faint">
                      FFX
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Section>

      {/* Quick actions */}
      <Section title="Quick Actions" icon={Copy} tone="neutral" hint="Selected layers">
        <div className="grid grid-cols-3 gap-2">
          <ActionButton label="Copy FX" icon={Copy} variant="secondary" size="sm" onClickAction={() => run("copy_effects")} />
          <ActionButton label="Paste FX" icon={Clipboard} variant="secondary" size="sm" onClickAction={() => run("paste_effects")} />
          {confirmRemoveAll ? (
            <div className="flex min-w-0 items-center gap-1">
              <ActionButton
                label="Confirm?"
                icon={AlertTriangle}
                variant="danger"
                size="sm"
                className="flex-1 border-danger/60 bg-danger/20"
                onClickAction={handleRemoveAllFX}
              />
              <button
                type="button"
                title="Cancel"
                aria-label="Cancel removing effects"
                onClick={() => setConfirmRemoveAll(false)}
                className="inline-flex h-7 w-6 flex-shrink-0 items-center justify-center rounded-[5px] border border-line/75 bg-raised/60 text-dim transition-colors hover:bg-hover/70 hover:text-ink"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <ActionButton
              label="Remove All"
              icon={Trash2}
              variant="danger"
              size="sm"
              className="px-1.5"
              tooltip="Remove all effects from selected layers"
              onClickAction={handleRemoveAllFX}
            />
          )}
        </div>
      </Section>

      {/* Macros */}
      <Section title="Effect Macros" icon={Wand2} hint="Auto-configured">
        <ActionButton
          label="Motion Tile — 300% Mirror"
          sublabel="Mirror edges and expand the layer output"
          icon={Grid}
          variant="primary"
          size="lg"
          onClickAction={() => applyFX("motion_tile")}
        />
        <div className="grid grid-cols-2 gap-2">
          <ActionButton label="Deep Glow" sublabel="Smooth falloff" icon={Sun} variant="secondary" size="md" onClickAction={() => applyFX("deep_glow")} />
          <ActionButton label="Punch Curves" sublabel="High-contrast S" icon={TrendingUp} variant="secondary" size="md" onClickAction={() => applyFX("curves")} />
          <ActionButton label="Fish-Eye Lens" sublabel="CC Lens · 500" icon={CircleDot} variant="secondary" size="md" onClickAction={() => applyFX("cc_lens")} />
          <ActionButton label="Speed Blur" sublabel="CC Force Motion" icon={Wind} variant="secondary" size="md" onClickAction={() => applyFX("rsmb")} />
        </div>
      </Section>

      {/* Impact */}
      <Section title="Impact & Distortion" icon={Vibrate} tone="neutral" hint="Reactive setups">
        <div className="grid grid-cols-2 gap-2">
          <ActionButton label="Impact Shake" sublabel="Slider wiggle rig" icon={Vibrate} variant="secondary" size="md" onClickAction={() => applyFX("screen_shake")} />
          <ActionButton label="RGB Split" sublabel="Chromatic aberration" icon={Layers} variant="secondary" size="md" onClickAction={() => applyFX("chromatic_aberration")} />
        </div>
      </Section>

      <p className="flex items-center gap-1.5 border-t border-line/55 px-0.5 pt-2.5 text-[9px] text-faint">
        <SlidersHorizontal className="h-2.5 w-2.5" />
        Macros apply to every selected layer and keep existing effects intact.
      </p>
    </div>
  );
};
