import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { clsx } from "clsx";
import { FlowCurve } from "../../../shared/types";
import { curveValueAt, interpolateSamples } from "../../flow/curveMath";

interface PreviewRunnerProps {
  curve: FlowCurve;
  advancedSamples?: number[];
  durationMs: number;
  onDurationChange: (duration: number) => void;
  disabled?: boolean;
}

export const PreviewRunner: React.FC<PreviewRunnerProps> = ({
  curve,
  advancedSamples,
  durationMs,
  onDurationChange,
  disabled,
}) => {
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef(0);
  const curveRef = useRef(curve);
  const advancedRef = useRef(advancedSamples);
  const durationRef = useRef(durationMs);

  useEffect(() => {
    curveRef.current = curve;
  }, [curve]);
  useEffect(() => {
    advancedRef.current = advancedSamples;
  }, [advancedSamples]);
  useEffect(() => {
    durationRef.current = durationMs;
  }, [durationMs]);

  const stop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => stop, [stop]);

  const tick = useCallback(
    (now: number) => {
      const elapsed = now - startRef.current;
      const next = Math.min(1, elapsed / Math.max(120, durationRef.current));
      setTime(next);
      if (next < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setPlaying(false);
        rafRef.current = null;
      }
    },
    []
  );

  const play = useCallback(() => {
    if (disabled) return;
    stop();
    setTime(0);
    startRef.current = performance.now();
    setPlaying(true);
    rafRef.current = requestAnimationFrame(tick);
  }, [disabled, stop, tick]);

  const toggle = useCallback(() => {
    if (playing) {
      stop();
      setPlaying(false);
    } else {
      play();
    }
  }, [playing, play, stop]);

  const replay = useCallback(() => {
    if (disabled) return;
    play();
  }, [disabled, play]);

  useEffect(() => {
    if (!playing) return;
    // Restart cleanly if the duration changes mid-flight.
    startRef.current = performance.now();
    setTime(0);
  }, [durationMs]); // eslint-disable-line react-hooks/exhaustive-deps

  const eased = advancedSamples && advancedSamples.length
    ? interpolateSamples(advancedSamples, time)
    : curveValueAt(time, curve);

  const easedPct = Math.max(-40, Math.min(140, eased * 100));
  const timePct = time * 100;

  return (
    <div className="flex flex-col gap-2">
      <div className="relative h-9 overflow-hidden rounded-[7px] border border-line/60 bg-canvas/70">
        {/* horizontal time fill */}
        <div
          className="absolute inset-y-0 left-0 bg-accent/10"
          style={{ width: `${timePct}%` }}
        />
        {/* centre line */}
        <div className="absolute left-2 right-2 top-1/2 h-px -translate-y-1/2 bg-line/70" />
        {/* linear time marker */}
        <div
          className="absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-ink/25"
          style={{ left: `calc(8px + ${timePct} * (100% - 16px) / 100)` }}
        />
        {/* eased dot */}
        <div
          className="absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-accentb shadow-[0_0_10px_rgba(139,124,255,0.75)]"
          style={{ left: `calc(8px + ${easedPct} * (100% - 16px) / 100 - 5px)` }}
        />
        <div className="pointer-events-none absolute inset-x-2 bottom-1 flex justify-between text-[8px] text-faint">
          <span className="rt-mono">{Math.round(eased * 100)}%</span>
          <span className="rt-mono">{Math.round(time * 100)}% time</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className={clsx(
            "flex h-7 items-center gap-1.5 rounded-[6px] border px-2.5 text-[10.5px] font-medium transition-colors",
            playing
              ? "border-accent/40 bg-accent/15 text-accentb"
              : "border-line/70 bg-raised/40 text-dim hover:bg-hover/60 hover:text-ink"
          )}
          onClick={toggle}
          disabled={disabled}
          aria-label={playing ? "Pause preview" : "Play preview"}
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          className="rt-icon-btn h-7 w-7"
          onClick={replay}
          disabled={disabled}
          title="Replay preview"
          aria-label="Replay preview"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <div className="ml-auto flex min-w-0 items-center gap-2">
          <input
            type="range"
            min={300}
            max={3000}
            step={100}
            value={durationMs}
            disabled={disabled}
            aria-label="Preview duration"
            className="rt-range h-1 w-[74px] min-w-0 cursor-pointer appearance-none rounded-full bg-line/80"
            onChange={(event) => onDurationChange(Number(event.target.value))}
          />
          <span className="rt-mono w-8 flex-shrink-0 text-right text-[9.5px] text-faint">
            {(durationMs / 1000).toFixed(1)}s
          </span>
        </div>
      </div>
    </div>
  );
};
