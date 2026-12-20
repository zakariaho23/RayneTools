import React, { useState } from "react";
import { ActionButton } from "../ui/ActionButton";
import { Section } from "../ui/Section";
import { Slider } from "../ui/Slider";
import { Toggle } from "../ui/Toggle";
import { bridge } from "../../lib/bridge";
import {
  Activity,
  Zap,
  Music,
  AudioWaveform,
  Flag,
  Layers,
  Trash2,
} from "lucide-react";
import { clsx } from "clsx";

interface BeatTabProps {
  onNotify: (type: "success" | "error" | "info", message: string) => void;
  onRefreshComp: () => void;
}

export const BeatTab: React.FC<BeatTabProps> = ({ onNotify, onRefreshComp }) => {
  const [threshold, setThreshold] = useState<number>(55);
  const [cleanTempLayer, setCleanTempLayer] = useState<boolean>(false);
  const [createCompMarkers, setCreateCompMarkers] = useState<boolean>(true);
  const [createLayerMarkers, setCreateLayerMarkers] = useState<boolean>(false);
  const [markerPrefix, setMarkerPrefix] = useState<string>("Beat");

  const handleGenerateBeatMarkers = async () => {
    if (!createCompMarkers && !createLayerMarkers) {
      onNotify("error", "Enable Comp Markers or Layer Markers.");
      return;
    }
    const res = await bridge.dispatch("beat_markers", {
      thresholdPercent: threshold,
      markerPrefix: markerPrefix || "Beat",
      createCompMarkers,
      createLayerMarkers,
      cleanTempLayer,
    });
    if (res.success) { onNotify("success", res.message || `Generated beat markers at ${threshold}% sensitivity.`); onRefreshComp(); }
    else             { onNotify("error",   res.error   || "Failed to detect audio beats."); }
  };

  const handleAudioToKeyframes = async () => {
    const res = await bridge.dispatch("audio_keyframes_only");
    if (res.success) { onNotify("success", res.message || "Converted audio to keyframes."); onRefreshComp(); }
    else             { onNotify("error",   res.error   || "Failed."); }
  };

  return (
    <div className="flex flex-col gap-3.5">
      {/* Detection */}
      <Section title="Peak Detection" icon={Activity} tone="warn" hint="Audio keyframes" border={false}>
        <div className="rt-card flex flex-col gap-3 p-2.5">
          <Slider
            label="Peak threshold cutoff"
            value={threshold}
            min={10}
            max={95}
            step={5}
            unit="%"
            presets={[30, 50, 65, 80]}
            onChange={setThreshold}
          />

          <div className="flex items-center gap-2 border-t border-line/55 pt-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-control border border-line/70 bg-canvas/55 px-2 py-1 transition-colors focus-within:border-warn/50">
              <span className="flex-shrink-0 text-[9px] uppercase tracking-wider text-faint">Prefix</span>
              <input
                type="text"
                value={markerPrefix}
                onChange={(e) => setMarkerPrefix(e.target.value)}
                placeholder="Beat"
                aria-label="Marker prefix"
                className="rt-mono min-w-0 flex-1 bg-transparent text-[11px] font-medium text-ink outline-none placeholder:text-faint"
              />
            </div>
            <div className="flex flex-shrink-0 items-center gap-1.5">
              <Toggle
                bare
                checked={cleanTempLayer}
                onChange={setCleanTempLayer}
                ariaLabel="Clean temporary audio layer"
              />
              <span className="flex items-center gap-1 text-[9.5px] text-dim">
                <Trash2 className="h-2.5 w-2.5 text-faint" />
                Clean temp
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[8.5px] font-semibold uppercase tracking-[0.12em] text-faint">Target</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={createCompMarkers}
                onClick={() => setCreateCompMarkers((v) => !v)}
                className={clsx(
                  "flex items-center justify-center gap-1.5 rounded-control border py-1.5 text-[10px] font-medium transition-colors duration-100",
                  createCompMarkers
                    ? "border-warn/45 bg-warn/10 text-warn"
                    : "border-line/70 bg-canvas/45 text-faint hover:bg-hover/55 hover:text-ink"
                )}
              >
                <Flag className="h-3 w-3" />
                Comp markers
              </button>
              <button
                type="button"
                aria-pressed={createLayerMarkers}
                onClick={() => setCreateLayerMarkers((v) => !v)}
                className={clsx(
                  "flex items-center justify-center gap-1.5 rounded-control border py-1.5 text-[10px] font-medium transition-colors duration-100",
                  createLayerMarkers
                    ? "border-warn/45 bg-warn/10 text-warn"
                    : "border-line/70 bg-canvas/45 text-faint hover:bg-hover/55 hover:text-ink"
                )}
              >
                <Layers className="h-3 w-3" />
                Layer markers
              </button>
            </div>
          </div>

          <ActionButton
            label="Generate Beat Markers"
            sublabel={`Scan audio peaks above ${threshold}% Vmax`}
            icon={Zap}
            variant="accent"
            size="lg"
            tooltip="Analyzes audio amplitude and places markers at detected rhythm peaks"
            onClickAction={handleGenerateBeatMarkers}
          />
        </div>
      </Section>

      {/* Utilities */}
      <Section title="Audio Utilities" icon={Music} tone="neutral" hint="Standard AE layers">
        <ActionButton
          label="Convert Audio to Keyframes"
          sublabel="Creates an Audio Amplitude layer with Both Channels"
          icon={AudioWaveform}
          variant="secondary"
          size="md"
          tooltip="Extracts the amplitude envelope onto the Both Channels slider"
          onClickAction={handleAudioToKeyframes}
        />
        <p className="px-0.5 text-[9px] leading-relaxed text-faint">
          Peak detection reads the selected audio layer. Enable both targets to place markers on the comp and the layer at once.
        </p>
      </Section>
    </div>
  );
};
