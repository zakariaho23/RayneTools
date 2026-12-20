import React, { useState } from "react";
import { ActionButton } from "../ui/ActionButton";
import { Section } from "../ui/Section";
import { bridge } from "../../lib/bridge";
import { AnchorPositionKey, FitMode, AspectRatioPreset } from "../../../shared/types";
import { useAudio } from "../../context/AudioContext";
import {
  AlignCenter,
  Maximize2,
  Minimize2,
  Smartphone,
  Tv,
  Square,
  Ratio,
  Check,
  Move,
  Frame,
} from "lucide-react";

interface AlignTabProps {
  onNotify: (type: "success" | "error" | "info", msg: string) => void;
  onRefreshComp: () => void;
}

export const AlignTab: React.FC<AlignTabProps> = ({ onNotify, onRefreshComp }) => {
  const { playClick } = useAudio();
  const [customWidth, setCustomWidth] = useState<string>("1920");
  const [customHeight, setCustomHeight] = useState<string>("1080");
  const [activeAnchor, setActiveAnchor] = useState<AnchorPositionKey>("C");

  const snapAnchor = async (pos: AnchorPositionKey) => {
    setActiveAnchor(pos);
    const res = await bridge.dispatch("snap_anchor", { positionKey: pos });
    if (res.success) { onNotify("success", res.message || `Snapped to [${pos}].`); onRefreshComp(); }
    else             { onNotify("error",   res.error   || "Failed."); }
  };
  const fitComp = async (mode: FitMode) => {
    const res = await bridge.dispatch("fit_comp", { mode });
    if (res.success) { onNotify("success", res.message || `Fitted (${mode}).`); onRefreshComp(); }
    else             { onNotify("error",   res.error   || "Failed."); }
  };
  const setAR = async (preset: AspectRatioPreset, width?: number, height?: number) => {
    const res = await bridge.dispatch("aspect_ratio", width && height ? { preset, width, height } : { preset });
    if (res.success) { onNotify("success", res.message || `Set to ${width && height ? `${width}x${height}` : preset}.`); onRefreshComp(); }
    else             { onNotify("error",   res.error   || "Failed."); }
  };

  const applyCustomDimensions = () => {
    const w = parseInt(customWidth, 10);
    const h = parseInt(customHeight, 10);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 16 || h < 16) {
      onNotify("error", "Enter valid Width and Height (>= 16px).");
      return;
    }
    setAR("16:9", w, h);
  };

  const grid: { key: AnchorPositionKey; label: string; dotPos: string }[] = [
    { key: "TL", label: "Top-Left",      dotPos: "items-start justify-start" },
    { key: "TC", label: "Top-Center",    dotPos: "items-start justify-center" },
    { key: "TR", label: "Top-Right",     dotPos: "items-start justify-end" },
    { key: "ML", label: "Mid-Left",      dotPos: "items-center justify-start" },
    { key: "C",  label: "Center",        dotPos: "items-center justify-center" },
    { key: "MR", label: "Mid-Right",     dotPos: "items-center justify-end" },
    { key: "BL", label: "Bottom-Left",   dotPos: "items-end justify-start" },
    { key: "BC", label: "Bottom-Center", dotPos: "items-end justify-center" },
    { key: "BR", label: "Bottom-Right",  dotPos: "items-end justify-end" },
  ];

  return (
    <div className="flex flex-col gap-3.5">
      {/* Anchor point */}
      <Section title="Anchor Point" icon={AlignCenter} hint="Zero drift" border={false}>
        <div className="rt-card flex flex-col items-center gap-2 p-2.5">
          <div className="rt-inset p-2">
            <div className="grid w-[150px] grid-cols-3 gap-1.5">
              {grid.map(({ key, label, dotPos }) => {
                const isActive = activeAnchor === key;
                const isCenter = key === "C";
                return (
                  <button
                    key={key}
                    type="button"
                    title={`Snap anchor: ${label}`}
                    aria-label={`Snap anchor to ${label}`}
                    aria-pressed={isActive}
                    onClick={() => { playClick(); snapAnchor(key); }}
                    className={[
                      `flex h-10 w-full rounded-[6px] border p-2 shadow-bevel outline-none transition-all duration-100 active:translate-y-[0.5px] focus-visible:ring-2 focus-visible:ring-accent/40 ${dotPos}`,
                      isActive
                        ? "border-accent/60 bg-accent/15 text-accentb"
                        : "border-line/70 bg-raised/60 text-dim hover:border-line hover:bg-hover/65 hover:text-ink",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "rounded-full transition-all duration-100",
                        isCenter ? "h-2 w-2" : "h-1.5 w-1.5",
                        isActive
                          ? "bg-accentb shadow-[0_0_7px_rgba(139,124,255,0.8)]"
                          : "bg-faint",
                      ].join(" ")}
                    />
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-[9px] text-faint">
            <Move className="h-2.5 w-2.5" />
            <span>Compensates position keys &amp; separated dimensions</span>
          </div>
        </div>
      </Section>

      {/* Fit */}
      <Section title="Fit to Composition" icon={Maximize2} tone="neutral" hint="Selected layer">
        <div className="grid grid-cols-2 gap-2">
          <ActionButton label="Fit Width"       icon={Minimize2} variant="secondary" size="sm" onClickAction={() => fitComp("width")} />
          <ActionButton label="Fit Height"      icon={Maximize2} variant="secondary" size="sm" onClickAction={() => fitComp("height")} />
          <ActionButton label="Fill Frame"      icon={Maximize2} variant="primary"   size="sm" onClickAction={() => fitComp("fill")} />
          <ActionButton label="Stretch to Comp" icon={Ratio}     variant="secondary" size="sm" onClickAction={() => fitComp("stretch")} />
        </div>
      </Section>

      {/* Comp format */}
      <Section title="Comp Format" icon={Tv} tone="neutral" hint="Resizes composition">
        <div className="grid grid-cols-3 gap-2">
          {([
            ["16:9", "1920×1080", Tv, 1920, 1080],
            ["9:16", "1080×1920", Smartphone, 1080, 1920],
            ["1:1",  "1080×1080", Square, 1080, 1080],
          ] as const).map(([ar, res, Icon, w, h]) => (
            <button
              key={ar}
              type="button"
              title={`Set composition to ${ar} (${res})`}
              onClick={() => {
                playClick();
                setCustomWidth(String(w));
                setCustomHeight(String(h));
                setAR(ar as AspectRatioPreset);
              }}
              className="rt-card rt-card-interactive group flex flex-col items-center justify-center gap-1 px-1 py-2 text-ink outline-none transition-transform active:translate-y-[0.5px] focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-[5px] border border-accent/20 bg-accent/10 text-accentb">
                <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
              </span>
              <span className="text-[11px] font-semibold leading-none tabular-nums">{ar}</span>
              <span className="rt-mono text-[8.5px] tabular-nums text-faint">{res}</span>
            </button>
          ))}
        </div>

        <div className="rt-card flex items-center gap-1.5 p-2">
          <span className="hidden flex-shrink-0 items-center gap-1 px-0.5 text-[8.5px] font-semibold uppercase tracking-[0.12em] text-faint min-[300px]:flex">
            <Frame className="h-2.5 w-2.5" />
            W×H
          </span>
          <input
            type="number"
            min={16}
            max={16384}
            value={customWidth}
            onChange={(e) => setCustomWidth(e.target.value)}
            aria-label="Custom comp width"
            className="rt-input rt-mono h-7 w-[58px] px-1 text-center text-[10.5px]"
          />
          <span className="flex-shrink-0 text-[10px] text-faint">×</span>
          <input
            type="number"
            min={16}
            max={16384}
            value={customHeight}
            onChange={(e) => setCustomHeight(e.target.value)}
            aria-label="Custom comp height"
            className="rt-input rt-mono h-7 w-[58px] px-1 text-center text-[10.5px]"
          />
          <button
            type="button"
            onClick={() => { playClick(); applyCustomDimensions(); }}
            title="Apply custom composition dimensions"
            className="ml-auto inline-flex h-7 flex-shrink-0 items-center gap-1 rounded-[5px] border border-accent/45 bg-accent/15 px-2 text-[10px] font-semibold text-accentb transition-colors hover:bg-accent/25 active:translate-y-[0.5px]"
          >
            <Check className="h-3 w-3" />
            Apply
          </button>
        </div>
      </Section>
    </div>
  );
};
