import React, { useState } from "react";
import { ActionButton } from "../ui/ActionButton";
import { Section } from "../ui/Section";
import { Toggle } from "../ui/Toggle";
import { bridge } from "../../lib/bridge";
import {
  Layers,
  FolderPlus,
  Crosshair,
  Camera,
  SlidersHorizontal,
  Square,
  ArrowDownUp,
  Wind,
  Frame,
  Shuffle,
  Check,
  X,
  Pipette,
  Spline,
  Scissors,
  ListOrdered,
  Sparkles,
} from "lucide-react";
import { useAudio } from "../../context/AudioContext";
import { clsx } from "clsx";

interface LayerTabProps {
  onNotify: (type: "success" | "error" | "info", msg: string) => void;
  onRefreshComp: () => void;
  searchQuery?: string;
}

function hexToAE(hex: string): [number, number, number] {
  const c = hex.replace("#", "");
  return [
    parseInt(c.substring(0, 2), 16) / 255,
    parseInt(c.substring(2, 4), 16) / 255,
    parseInt(c.substring(4, 6), 16) / 255,
  ];
}

const PRESETS = [
  { hex: "#0d0d0f", label: "Near Black"  },
  { hex: "#1a1a2e", label: "Dark Navy"   },
  { hex: "#0f2027", label: "Deep Teal"   },
  { hex: "#1a0a2e", label: "Dark Purple" },
  { hex: "#1a0808", label: "Dark Red"    },
  { hex: "#ffffff", label: "White"       },
  { hex: "#3b82f6", label: "Cobalt"      },
  { hex: "#6366f1", label: "Indigo"      },
  { hex: "#e5484d", label: "Rose"        },
  { hex: "#f59e0b", label: "Amber"       },
  { hex: "#30a46c", label: "Emerald"     },
  { hex: "#71717a", label: "Neutral"     },
];

const EASE_PRESETS: { preset: string; label: string; path: string }[] = [
  { preset: "snappy",    label: "Snappy",    path: "M3 15 C 6 2, 12 2, 25 3" },
  { preset: "smooth",    label: "Smooth",    path: "M3 15 C 11 15, 17 3, 25 3" },
  { preset: "expo_in",   label: "Expo In",   path: "M3 15 C 18 15, 22 12, 25 3" },
  { preset: "expo_out",  label: "Expo Out",  path: "M3 15 C 5 4, 10 3, 25 3" },
  { preset: "overshoot", label: "Overshoot", path: "M3 15 C 8 1, 14 0.5, 19 3.5 C 21 4.5, 23 3, 25 3" },
  { preset: "linear",    label: "Linear",    path: "M3 15 L 25 3" },
];

export const LayerTab: React.FC<LayerTabProps> = ({ onNotify, onRefreshComp }) => {
  const [parentToNull, setParentToNull]       = useState(true);
  const [showSolidPicker, setShowSolidPicker] = useState(false);
  const [solidColor, setSolidColor]           = useState("#1a1a2e");
  const [solidName, setSolidName]             = useState("Solid");
  const [offsetFrames, setOffsetFrames]       = useState<string>("5");
  const { playClick } = useAudio();

  const run = async (action: any, payload?: any) => {
    const res = await (bridge.dispatch as any)(action, payload);
    if (res.success) { onNotify("success", res.message || "Done."); onRefreshComp(); }
    else             { onNotify("error",   res.error   || "Failed."); }
  };

  const handleSpawnSolid = async () => {
    await run("spawn_solid", { color: hexToAE(solidColor), name: solidName || "Solid" });
    setShowSolidPicker(false);
  };

  return (
    <div className="flex flex-col gap-3.5">
      {/* Composition */}
      <Section title="Compose" icon={Layers} hint="Selected layers" border={false}>
        <ActionButton
          label="Pre-comp Each"
          sublabel="Batch precompose every selected layer separately"
          icon={FolderPlus}
          variant="primary"
          size="lg"
          onClickAction={() => run("spawn_precomp_separate")}
        />
        <ActionButton
          label="Pre-comp All in One"
          sublabel="Merge the selection into a single nested comp"
          icon={Layers}
          variant="secondary"
          size="lg"
          onClickAction={() => run("spawn_precomp_all")}
        />
      </Section>

      {/* Quick tools */}
      <Section title="Quick Tools" icon={Sparkles} hint="One click">
        <div className="grid grid-cols-2 gap-2">
          <ActionButton label="Per-Clip Adj" sublabel="Match in/out per clip"
            icon={Layers} variant="secondary" size="md"
            onClickAction={() => run("spawn_per_clip_adj")} />
          <ActionButton label="Motion Blur" sublabel="Enable on selection"
            icon={Wind} variant="secondary" size="md"
            onClickAction={() => run("spawn_motion_blur")} />
          <ActionButton label="Motion Tile" sublabel="300% mirror expand"
            icon={Frame} variant="secondary" size="md"
            onClickAction={() => run("apply_fx", { fxType: "motion_tile" })} />
          <ActionButton label="Interpolate" sublabel="Smooth keyframes"
            icon={Shuffle} variant="secondary" size="md"
            onClickAction={() => run("interpolate_keyframes")} />
        </div>
      </Section>

      {/* Easing */}
      <Section title="Easing Presets" icon={Spline} hint="Selected keys">
        <div className="grid grid-cols-3 gap-2">
          {EASE_PRESETS.map(({ preset, label, path }) => (
            <button
              key={preset}
              type="button"
              onClick={() => { playClick(); run("apply_ease_preset", { preset }); }}
              title={`Apply ${label} easing`}
              className="rt-card rt-card-interactive group flex flex-col items-center gap-1 px-1.5 py-1.5 outline-none transition-transform active:translate-y-[0.5px] focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <svg viewBox="0 0 28 18" className="h-[17px] w-7 overflow-visible">
                <line x1="3" y1="15" x2="25" y2="15" stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
                <line x1="3" y1="3" x2="3" y2="15" stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
                <path
                  d={path}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  className="text-dim transition-colors duration-100 group-hover:text-accentb"
                />
                <circle cx="3" cy="15" r="1.3" className="fill-faint transition-colors group-hover:fill-accentb" />
                <circle cx="25" cy="3" r="1.3" className="fill-faint transition-colors group-hover:fill-accentb" />
              </svg>
              <span className="text-[9.5px] font-medium leading-none text-dim transition-colors group-hover:text-ink">
                {label}
              </span>
            </button>
          ))}
        </div>
      </Section>

      {/* Timeline */}
      <Section title="Timeline" icon={ListOrdered} hint="Selected layers" tone="warn">
        <div className="flex items-stretch gap-2">
          <ActionButton
            label="Sequence Layers"
            sublabel={`Stagger by ${offsetFrames || 0} frames`}
            icon={ListOrdered}
            variant="secondary"
            size="md"
            className="min-w-0 flex-1"
            onClickAction={() => {
              const parsed = parseInt(offsetFrames, 10);
              run("sequence_layers", { offsetFrames: Number.isFinite(parsed) ? parsed : 0 });
            }}
          />
          <div className="rt-card flex h-8 flex-shrink-0 items-center gap-1 px-1.5">
            <input
              type="number"
              value={offsetFrames}
              onChange={(e) => setOffsetFrames(e.target.value)}
              title="Frame offset between layers"
              aria-label="Sequence frame offset"
              className="rt-input h-6 w-9 border-0 bg-transparent px-1 text-center text-[10px] focus:shadow-none"
            />
            <span className="rt-mono text-[9px] text-faint">f</span>
          </div>
        </div>
        <ActionButton
          label="Split at Playhead"
          sublabel="Cut every selected layer at the current time"
          icon={Scissors}
          variant="secondary"
          size="md"
          onClickAction={() => run("split_at_playhead")}
        />
      </Section>

      {/* Create */}
      <Section title="Create" icon={SlidersHorizontal} tone="neutral" hint="Comp center">
        <div className="rt-card p-2">
          <ActionButton
            label="Spawn Null Controller"
            sublabel={parentToNull ? "At comp center, parent the selection" : "At comp center only"}
            icon={Crosshair}
            variant="secondary"
            size="md"
            className="border-0 bg-transparent shadow-none hover:bg-hover/40"
            onClickAction={() => run("spawn_null_controller", { parentSelected: parentToNull })}
          />
          <div className="mt-1 border-t border-line/45 pt-1">
            <Toggle
              label="Auto-parent selected to null"
              description="Keeps your layer selection linked to the new controller"
              icon={<ArrowDownUp className="h-3 w-3" />}
              checked={parentToNull}
              onChange={setParentToNull}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            title="Pick a colour, then create a solid layer"
            onClick={() => { playClick(); setShowSolidPicker((v) => !v); }}
            className={clsx(
              "group inline-flex h-8 min-w-0 items-center gap-2 rounded-control border px-2.5 text-[11px] font-medium shadow-bevel outline-none transition-all duration-150 active:translate-y-[0.5px] focus-visible:ring-2 focus-visible:ring-accent/45",
              showSolidPicker
                ? "border-accent/50 bg-accent/15 text-accentb"
                : "border-line/80 bg-raised/55 text-ink hover:border-line hover:bg-hover/75"
            )}
          >
            <span
              className="h-3.5 w-3.5 flex-shrink-0 rounded-[3px] border border-white/20"
              style={{ backgroundColor: solidColor }}
            />
            <span className="truncate">Add Solid</span>
          </button>

          <ActionButton label="Adj Layer" sublabel="Comp-length"
            icon={Layers} variant="secondary" size="md"
            onClickAction={() => run("spawn_adj_layer")} />
          <ActionButton label="3D Camera Rig" sublabel="Camera parented to a 3D null"
            icon={Camera} variant="secondary" size="md"
            onClickAction={() => run("spawn_camera_rig")} className="col-span-2" />
        </div>

        {/* Inline solid builder */}
        {showSolidPicker && (
          <div className="rt-card rt-pop flex flex-col gap-2.5 p-2.5">
            <div className="flex items-center justify-between">
              <span className="rt-eyebrow">New Solid</span>
              <button
                type="button"
                title="Close solid builder"
                onClick={() => { playClick(); setShowSolidPicker(false); }}
                className="rounded-[4px] p-0.5 text-faint transition-colors hover:bg-hover/60 hover:text-ink"
              >
                <X className="h-3 w-3" />
              </button>
            </div>

            <div className="relative">
              <Square className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
              <input
                type="text"
                value={solidName}
                onChange={(e) => setSolidName(e.target.value)}
                placeholder="Solid name…"
                aria-label="Solid name"
                className="rt-input h-7 w-full pl-7"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[8.5px] font-semibold uppercase tracking-[0.12em] text-faint">Swatches</span>
              <div className="grid grid-cols-6 gap-1.5">
                {PRESETS.map(({ hex, label }) => (
                  <button
                    key={hex}
                    type="button"
                    title={label}
                    aria-label={label}
                    onClick={() => { playClick(); setSolidColor(hex); }}
                    className={clsx(
                      "aspect-square w-full rounded-[4px] border transition-all duration-100 active:scale-95",
                      solidColor.toLowerCase() === hex.toLowerCase()
                        ? "border-white/90 ring-2 ring-accent/60"
                        : "border-white/10 hover:border-white/30"
                    )}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="flex flex-shrink-0 items-center gap-1 text-[8.5px] font-semibold uppercase tracking-[0.12em] text-faint">
                <Pipette className="h-2.5 w-2.5" />
                Hex
              </span>
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <label className="relative flex-shrink-0 cursor-pointer">
                  <span
                    className="block h-5 w-5 rounded-[4px] border border-white/20"
                    style={{ backgroundColor: solidColor }}
                  />
                  <input
                    type="color"
                    value={solidColor}
                    onChange={(e) => setSolidColor(e.target.value)}
                    aria-label="Pick solid colour"
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </label>
                <input
                  type="text"
                  value={solidColor.toUpperCase()}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (/^#[0-9A-Fa-f]{0,6}$/.test(v)) setSolidColor(v);
                  }}
                  maxLength={7}
                  spellCheck={false}
                  aria-label="Solid hex colour"
                  className="rt-input rt-mono h-7 min-w-0 flex-1 tracking-wider"
                />
              </div>
            </div>

            <div className="flex gap-1.5 border-t border-line/45 pt-2.5">
              <button
                type="button"
                onClick={handleSpawnSolid}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-control border border-accentb/55 bg-accent text-[11px] font-semibold text-[#15131f] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors hover:bg-accentb active:translate-y-[0.5px]"
              >
                <Check className="h-3.5 w-3.5" />
                Create Solid
              </button>
              <button
                type="button"
                title="Cancel"
                onClick={() => { playClick(); setShowSolidPicker(false); }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-control border border-line/80 bg-raised/60 text-dim transition-colors hover:bg-hover/70 hover:text-ink active:translate-y-[0.5px]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </Section>
    </div>
  );
};
