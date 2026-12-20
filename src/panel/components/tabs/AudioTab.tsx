import React, { useState } from 'react';
import { ActionButton } from '../ui/ActionButton';
import { Slider } from '../ui/Slider';
import { bridge } from '../../lib/bridge';
import {
  Activity,
  Zap,
  Sliders,
  Music,
  AudioWaveform,
  CheckCircle2,
  Trash2
} from 'lucide-react';

interface AudioTabProps {
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onRefreshComp: () => void;
}

export const AudioTab: React.FC<AudioTabProps> = ({ onNotify, onRefreshComp }) => {
  const [threshold, setThreshold] = useState<number>(55);
  const [cleanTempLayer, setCleanTempLayer] = useState<boolean>(false);
  const [markerPrefix, setMarkerPrefix] = useState<string>('Beat');

  const handleGenerateBeatMarkers = async () => {
    const res = await bridge.dispatch('beat_markers', {
      thresholdPercent: threshold,
      markerPrefix: markerPrefix || 'Beat',
      cleanTempLayer: cleanTempLayer
    });

    if (res.success) {
      onNotify('success', res.message || `Generated beat markers at ${threshold}% sensitivity.`);
      onRefreshComp();
    } else {
      onNotify('error', res.error || 'Failed to detect audio beats.');
    }
  };

  const handleAudioToKeyframes = async () => {
    const res = await bridge.dispatch('audio_keyframes_only');
    if (res.success) {
      onNotify('success', res.message || 'Converted audio to keyframes.');
      onRefreshComp();
    } else {
      onNotify('error', res.error || 'Failed to convert audio to keyframes.');
    }
  };

  return (
    <div className="flex flex-col gap-3 p-2.5 animate-fade-in">
      {/* Beat Marker Detection Header */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-400 uppercase tracking-wider px-0.5">
          <span className="flex items-center gap-1 text-cyan-400">
            <Activity className="w-3 h-3" />
            Peak Beat Detection
          </span>
          <span className="text-[10px] text-zinc-400 font-mono">Audio Keyframes</span>
        </div>

        {/* Sensitivity Slider */}
        <div className="bg-zinc-900/80 p-2.5 rounded-lg border border-zinc-800/80 flex flex-col gap-2.5">
          <Slider
            label="Peak Threshold Cutoff"
            value={threshold}
            min={10}
            max={95}
            step={5}
            unit="%"
            presets={[30, 50, 65, 80]}
            onChange={setThreshold}
          />

          <div className="flex items-center gap-2 pt-1 border-t border-zinc-800/60">
            <div className="flex-1 flex items-center gap-1 bg-zinc-950 px-2 py-1 rounded border border-zinc-800">
              <span className="text-[10px] text-zinc-400 font-mono">Prefix:</span>
              <input
                type="text"
                value={markerPrefix}
                onChange={(e) => setMarkerPrefix(e.target.value)}
                placeholder="Beat"
                className="bg-transparent text-xs text-cyan-300 font-medium focus:outline-none w-full font-mono"
              />
            </div>

            <label className="flex items-center gap-1.5 text-[10px] text-zinc-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={cleanTempLayer}
                onChange={(e) => setCleanTempLayer(e.target.checked)}
                className="rounded border-zinc-700 bg-zinc-950 text-cyan-500 focus:ring-0 cursor-pointer w-3 h-3"
              />
              <span className="truncate">Clean Temp Layer</span>
            </label>
          </div>

          <ActionButton
            label="Generate Beat Markers"
            sublabel={`Scan audio peaks ≥ ${threshold}% Vmax`}
            icon={Zap}
            variant="primary"
            size="lg"
            tooltip="Analyzes audio amplitude and places composition markers at detected rhythm peaks"
            onClickAction={handleGenerateBeatMarkers}
          />
        </div>
      </section>

      {/* Manual Audio Utilities */}
      <section className="flex flex-col gap-1.5 pt-1 border-t border-zinc-800/80">
        <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-400 uppercase tracking-wider px-0.5">
          <span className="flex items-center gap-1 text-sky-400">
            <Music className="w-3 h-3" />
            Audio Utilities
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <ActionButton
            label="Convert Audio to Keyframes"
            sublabel="Creates standard 'Audio Amplitude' layer"
            icon={AudioWaveform}
            variant="secondary"
            size="md"
            tooltip="Extracts amplitude envelope onto Both Channels slider"
            onClickAction={handleAudioToKeyframes}
          />
        </div>
      </section>
    </div>
  );
};
