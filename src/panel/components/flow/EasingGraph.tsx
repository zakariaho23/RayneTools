import React, { useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { FlowCurve } from "../../../shared/types";
import {
  CURVE_Y_MAX,
  CURVE_Y_MIN,
  clamp,
  curveValueAt,
  roundTo,
} from "../../flow/curveMath";

const VIEW = 120;
const PAD = 11;
const PLOT = VIEW - PAD * 2;

interface EasingGraphProps {
  curve: FlowCurve;
  mode: "bezier" | "advanced";
  advancedSamples?: number[];
  disabled?: boolean;
  symmetric?: boolean;
  onChange: (curve: FlowCurve) => void;
  onCommit?: (curve: FlowCurve) => void;
  className?: string;
}

type HandleId = 1 | 2;

function buildCurvePath(curve: FlowCurve): string {
  const parts: string[] = [];
  const steps = 72;
  for (let i = 0; i <= steps; i++) {
    const x = i / steps;
    const y = curveValueAt(x, curve);
    parts.push(`${i === 0 ? "M" : "L"}${x.toFixed(4)} ${y.toFixed(4)}`);
  }
  return parts.join(" ");
}

function buildSamplePath(samples: number[]): string {
  if (samples.length < 2) return "";
  const parts: string[] = [];
  for (let i = 0; i < samples.length; i++) {
    const x = i / (samples.length - 1);
    parts.push(`${i === 0 ? "M" : "L"}${x.toFixed(4)} ${samples[i].toFixed(4)}`);
  }
  return parts.join(" ");
}

export const EasingGraph: React.FC<EasingGraphProps> = ({
  curve,
  mode,
  advancedSamples,
  disabled,
  symmetric,
  onChange,
  onCommit,
  className,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const curveRef = useRef(curve);
  const [dragging, setDragging] = useState<HandleId | null>(null);
  const [hover, setHover] = useState<HandleId | null>(null);

  useEffect(() => {
    curveRef.current = curve;
  }, [curve]);

  const { minY, maxY } = useMemo(() => {
    let low = Math.min(0, curve.y1, curve.y2);
    let high = Math.max(1, curve.y1, curve.y2);
    if (mode === "advanced" && advancedSamples && advancedSamples.length) {
      for (const sample of advancedSamples) {
        if (sample < low) low = sample;
        if (sample > high) high = sample;
      }
    }
    low = Math.max(CURVE_Y_MIN, low);
    high = Math.min(CURVE_Y_MAX, high);
    const margin = 0.12;
    return {
      minY: low - margin,
      maxY: high + margin,
    };
  }, [curve.y1, curve.y2, mode, advancedSamples]);

  const spanY = maxY - minY;

  const toPxX = (x: number) => PAD + x * PLOT;
  const toPxY = (y: number) => PAD + ((maxY - y) / spanY) * PLOT;
  const fromPx = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = rect.width > 0 ? VIEW / rect.width : 1;
    const sy = rect.height > 0 ? VIEW / rect.height : 1;
    const vx = (clientX - rect.left) * sx;
    const vy = (clientY - rect.top) * sy;
    return {
      x: clamp((vx - PAD) / PLOT, 0, 1),
      y: clamp(maxY - ((vy - PAD) / PLOT) * spanY, CURVE_Y_MIN, CURVE_Y_MAX),
    };
  };

  const updateHandle = (id: HandleId, clientX: number, clientY: number, snap: boolean) => {
    if (disabled) return;
    const point = fromPx(clientX, clientY);
    const step = snap ? 0.05 : 0.001;
    let x = clamp(roundTo(point.x, step), 0, 1);
    let y = clamp(roundTo(point.y, step), CURVE_Y_MIN, CURVE_Y_MAX);
    let next: FlowCurve;
    if (id === 1) {
      next = { ...curveRef.current, x1: x, y1: y };
      if (symmetric) {
        next.x2 = clamp(1 - x, 0, 1);
        next.y2 = clamp(1 - y, CURVE_Y_MIN, CURVE_Y_MAX);
      }
    } else {
      next = { ...curveRef.current, x2: x, y2: y };
      if (symmetric) {
        next.x1 = clamp(1 - x, 0, 1);
        next.y1 = clamp(1 - y, CURVE_Y_MIN, CURVE_Y_MAX);
      }
    }
    curveRef.current = next;
    onChange(next);
  };

  const handlePointerDown = (id: HandleId) => (event: React.PointerEvent<SVGCircleElement>) => {
    if (disabled || mode === "advanced") return;
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* older CEP runtimes */
    }
    setDragging(id);
    setHover(id);
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateHandle(dragging, event.clientX, event.clientY, event.shiftKey);
  };

  const finishDrag = () => {
    if (!dragging) return;
    setDragging(null);
    onCommit?.(curveRef.current);
  };

  const nudge = (id: HandleId, dx: number, dy: number) => {
    const current = curveRef.current;
    let next: FlowCurve;
    if (id === 1) {
      const x1 = clamp(current.x1 + dx, 0, 1);
      const y1 = clamp(current.y1 + dy, CURVE_Y_MIN, CURVE_Y_MAX);
      next = { ...current, x1, y1 };
      if (symmetric) {
        next.x2 = clamp(1 - x1, 0, 1);
        next.y2 = clamp(1 - y1, CURVE_Y_MIN, CURVE_Y_MAX);
      }
    } else {
      const x2 = clamp(current.x2 + dx, 0, 1);
      const y2 = clamp(current.y2 + dy, CURVE_Y_MIN, CURVE_Y_MAX);
      next = { ...current, x2, y2 };
      if (symmetric) {
        next.x1 = clamp(1 - x2, 0, 1);
        next.y1 = clamp(1 - y2, CURVE_Y_MIN, CURVE_Y_MAX);
      }
    }
    curveRef.current = next;
    onChange(next);
    onCommit?.(next);
  };

  const curvePath = mode === "advanced" && advancedSamples ? buildSamplePath(advancedSamples) : buildCurvePath(curve);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const extraY: number[] = [];
  for (let y = -2; y <= 3; y += 0.5) {
    if (y < 0 || y > 1) extraY.push(y);
  }

  const p1 = { x: toPxX(curve.x1), y: toPxY(curve.y1) };
  const p2 = { x: toPxX(curve.x2), y: toPxY(curve.y2) };
  const start = { x: toPxX(0), y: toPxY(0) };
  const end = { x: toPxX(1), y: toPxY(1) };
  const activeHandle = dragging || hover;

  return (
    <div
      className={clsx(
        "rt-graph relative w-full overflow-hidden rounded-[9px] border border-line/70 bg-[#0E0F13]",
        disabled && "opacity-60",
        className
      )}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW} ${VIEW}`}
        className="block w-full touch-none select-none"
        role="img"
        aria-label="Cubic Bézier easing graph"
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        style={{ cursor: dragging ? "grabbing" : "default" }}
      >
        <defs>
          <linearGradient id="rt-curve-fade" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="rgb(139 124 255)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="rgb(168 157 255)" stopOpacity="1" />
          </linearGradient>
          <filter id="rt-curve-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="1.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* plot background */}
        <rect
          x={PAD}
          y={PAD}
          width={PLOT}
          height={PLOT}
          fill="rgba(255,255,255,0.012)"
          stroke="rgba(255,255,255,0.035)"
          rx="2"
        />

        {/* grid */}
        {ticks.map((tick) => (
          <g key={`grid-${tick}`}>
            <line
              x1={toPxX(tick)}
              y1={PAD}
              x2={toPxX(tick)}
              y2={PAD + PLOT}
              stroke="rgba(255,255,255,0.055)"
              strokeWidth={tick === 0 || tick === 1 ? 0.55 : 0.4}
            />
            <line
              x1={PAD}
              y1={toPxY(tick)}
              x2={PAD + PLOT}
              y2={toPxY(tick)}
              stroke="rgba(255,255,255,0.055)"
              strokeWidth={tick === 0 || tick === 1 ? 0.55 : 0.4}
            />
          </g>
        ))}

        {extraY.map((tick) => (
          <line
            key={`extra-${tick}`}
            x1={PAD}
            y1={toPxY(tick)}
            x2={PAD + PLOT}
            y2={toPxY(tick)}
            stroke="rgba(139,124,255,0.075)"
            strokeWidth="0.4"
            strokeDasharray="1.4 2.4"
          />
        ))}

        {/* axes */}
        <line x1={PAD} y1={toPxY(0)} x2={PAD + PLOT} y2={toPxY(0)} stroke="rgba(255,255,255,0.18)" strokeWidth="0.6" />
        <line x1={PAD} y1={PAD} x2={PAD} y2={PAD + PLOT} stroke="rgba(255,255,255,0.18)" strokeWidth="0.6" />

        {/* linear reference */}
        <line
          x1={start.x}
          y1={start.y}
          x2={end.x}
          y2={end.y}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="0.5"
          strokeDasharray="2 3"
        />

        {/* control handles */}
        {mode === "bezier" && !disabled && (
          <g>
            <line x1={start.x} y1={start.y} x2={p1.x} y2={p1.y} stroke="rgba(139,124,255,0.5)" strokeWidth="0.7" />
            <line x1={end.x} y1={end.y} x2={p2.x} y2={p2.y} stroke="rgba(139,124,255,0.5)" strokeWidth="0.7" />
          </g>
        )}

        {/* curve (converted from normalised units to pixel units) */}
        <g transform={`translate(${PAD} ${toPxY(0)}) scale(${PLOT} ${-PLOT / spanY})`}>
          <path
            d={curvePath}
            fill="none"
            stroke="rgba(139,124,255,0.16)"
            strokeWidth={5 / PLOT}
            strokeLinecap="round"
          />
          <path
            d={curvePath}
            fill="none"
            stroke="url(#rt-curve-fade)"
            strokeWidth={2.2 / PLOT}
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#rt-curve-glow)"
          />
        </g>

        {/* endpoints */}
        <g>
          <rect x={start.x - 1.8} y={start.y - 1.8} width="3.6" height="3.6" rx="0.9" fill="#0E0F13" stroke="rgba(255,255,255,0.5)" strokeWidth="0.7" />
          <rect x={end.x - 1.8} y={end.y - 1.8} width="3.6" height="3.6" rx="0.9" fill="#0E0F13" stroke="rgba(255,255,255,0.5)" strokeWidth="0.7" />
        </g>

        {/* draggable handles */}
        {mode === "bezier" && !disabled && (
          <g>
            <circle
              cx={p1.x}
              cy={p1.y}
              r={activeHandle === 1 ? 4 : 3.2}
              fill={dragging === 1 ? "rgb(139 124 255)" : "#17191F"}
              stroke="rgb(168 157 255)"
              strokeWidth="1.1"
              tabIndex={0}
              role="slider"
              aria-label="First Bézier handle"
              aria-valuenow={Number(curve.x1.toFixed(3))}
              onPointerDown={handlePointerDown(1)}
              onMouseEnter={() => setHover(1)}
              onMouseLeave={() => setHover((h) => (h === 1 && !dragging ? null : h))}
              onFocus={() => setHover(1)}
              onBlur={() => setHover(null)}
              onKeyDown={(event) => {
                const step = event.shiftKey ? 0.1 : 0.01;
                if (event.key === "ArrowLeft") { event.preventDefault(); nudge(1, -step, 0); }
                if (event.key === "ArrowRight") { event.preventDefault(); nudge(1, step, 0); }
                if (event.key === "ArrowUp") { event.preventDefault(); nudge(1, 0, step); }
                if (event.key === "ArrowDown") { event.preventDefault(); nudge(1, 0, -step); }
              }}
              style={{ cursor: dragging === 1 ? "grabbing" : "grab", outline: "none" }}
            />
            <circle
              cx={p2.x}
              cy={p2.y}
              r={activeHandle === 2 ? 4 : 3.2}
              fill={dragging === 2 ? "rgb(139 124 255)" : "#17191F"}
              stroke="rgb(168 157 255)"
              strokeWidth="1.1"
              tabIndex={0}
              role="slider"
              aria-label="Second Bézier handle"
              aria-valuenow={Number(curve.x2.toFixed(3))}
              onPointerDown={handlePointerDown(2)}
              onMouseEnter={() => setHover(2)}
              onMouseLeave={() => setHover((h) => (h === 2 && !dragging ? null : h))}
              onFocus={() => setHover(2)}
              onBlur={() => setHover(null)}
              onKeyDown={(event) => {
                const step = event.shiftKey ? 0.1 : 0.01;
                if (event.key === "ArrowLeft") { event.preventDefault(); nudge(2, -step, 0); }
                if (event.key === "ArrowRight") { event.preventDefault(); nudge(2, step, 0); }
                if (event.key === "ArrowUp") { event.preventDefault(); nudge(2, 0, step); }
                if (event.key === "ArrowDown") { event.preventDefault(); nudge(2, 0, -step); }
              }}
              style={{ cursor: dragging === 2 ? "grabbing" : "grab", outline: "none" }}
            />
          </g>
        )}

        {/* handle coordinate callouts */}
        {mode === "bezier" && activeHandle && !disabled && (
          <g className="rt-mono" fill="rgba(241,242,245,0.82)" fontSize="4.1">
            <text
              x={activeHandle === 1 ? p1.x + 4 : p2.x + 4}
              y={(activeHandle === 1 ? p1.y : p2.y) - 4}
            >
              {(activeHandle === 1 ? curve.x1 : curve.x2).toFixed(2)},{" "}
              {(activeHandle === 1 ? curve.y1 : curve.y2).toFixed(2)}
            </text>
          </g>
        )}

        {/* labels */}
        <text x={PAD} y={VIEW - 2.2} fill="rgba(255,255,255,0.28)" fontSize="3.6" letterSpacing="0.6">TIME</text>
        <text x={VIEW - PAD} y={VIEW - 2.2} fill="rgba(255,255,255,0.28)" fontSize="3.6" textAnchor="end">1.0</text>
        <text x={3} y={PAD + 3} fill="rgba(255,255,255,0.28)" fontSize="3.6">1.0</text>
        {mode === "advanced" && (
          <g>
            <rect x={VIEW - PAD - 31} y={PAD + 3} width="31" height="8" rx="2" fill="rgba(139,124,255,0.14)" stroke="rgba(139,124,255,0.35)" strokeWidth="0.4" />
            <text x={VIEW - PAD - 15.5} y={PAD + 8.4} textAnchor="middle" fill="rgb(168 157 255)" fontSize="3.4" letterSpacing="0.4">
              BAKED
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};
