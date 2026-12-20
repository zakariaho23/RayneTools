import React, { useEffect, useState } from "react";
import { clsx } from "clsx";

interface SliderProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  presets?: number[];
  onChange: (value: number) => void;
  className?: string;
}

export const Slider: React.FC<SliderProps> = ({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  unit = "%",
  presets,
  onChange,
  className,
}) => {
  const percentage = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  const [draft, setDraft] = useState<string>(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const clamp = (n: number) => Math.min(max, Math.max(min, n));

  const commit = () => {
    const parsed = parseFloat(draft);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const next = clamp(parsed);
    setDraft(String(next));
    if (next !== value) onChange(next);
  };

  return (
    <div className={clsx("flex w-full min-w-0 flex-col gap-2", className)}>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[11px] font-medium text-ink">{label}</span>
        <div className="flex h-[22px] flex-shrink-0 items-center rounded-chip border border-line/75 bg-canvas/60 pr-1.5 transition-colors focus-within:border-accent/55">
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={draft}
            aria-label={`${label} value`}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commit();
                e.currentTarget.blur();
              }
              if (e.key === "Escape") {
                setDraft(String(value));
                e.currentTarget.blur();
              }
            }}
            className="rt-mono w-[38px] bg-transparent py-0 pl-2 pr-0.5 text-right text-[10.5px] font-semibold text-accentb outline-none"
          />
          <span className="rt-mono select-none text-[9px] text-faint">{unit}</span>
        </div>
      </div>

      {/* Track */}
      <div className="group relative flex h-5 w-full items-center rounded-full outline-none">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={label}
          className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
        />
        <div className="h-[4px] w-full overflow-hidden rounded-full border border-line/45 bg-canvas/85">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#6C5CE8] to-accent transition-[width] duration-75"
            style={{ width: `${percentage}%` }}
          />
        </div>
        <div
          className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border border-black/40 bg-ink shadow-[0_1px_3px_rgba(0,0,0,0.5)] transition-transform duration-100 group-hover:scale-110 group-focus-within:ring-2 group-focus-within:ring-accent/40"
          style={{ left: `calc(${percentage}% - 6px)` }}
        />
      </div>

      <div className="rt-mono flex items-center justify-between text-[8.5px] text-faint">
        <span>
          {min}
          {unit}
        </span>
        {presets && presets.length > 0 && (
          <div className="flex items-center gap-1">
            {presets.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onChange(p)}
                className={clsx(
                  "rt-mono rounded-[4px] border px-1.5 py-[1px] text-[9px] tabular-nums transition-colors duration-100",
                  value === p
                    ? "border-accent/45 bg-accent/20 font-semibold text-accentb"
                    : "border-line/60 bg-canvas/50 text-dim hover:border-line hover:bg-hover/55 hover:text-ink"
                )}
              >
                {p}
                {unit}
              </button>
            ))}
          </div>
        )}
        <span>
          {max}
          {unit}
        </span>
      </div>
    </div>
  );
};
