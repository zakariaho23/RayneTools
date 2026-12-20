import React, { useEffect, useRef, useState } from "react";
import { Check, ClipboardPaste, Copy, Code2 } from "lucide-react";
import { clsx } from "clsx";
import { FlowCurve } from "../../../shared/types";
import {
  CURVE_Y_MAX,
  CURVE_Y_MIN,
  clamp,
  formatCssCurve,
  formatCurve,
  parseCurveInputDetailed,
} from "../../flow/curveMath";
import { writeClipboard } from "../../flow/clipboard";

interface CoordinateFieldsProps {
  curve: FlowCurve;
  disabled?: boolean;
  onChange: (curve: FlowCurve) => void;
  onCommit: (curve: FlowCurve) => void;
  onNotify: (type: "success" | "error" | "info" | "warning", message: string) => void;
}

type Key = keyof FlowCurve;

const FIELDS: { key: Key; label: string; title: string }[] = [
  { key: "x1", label: "X1", title: "First handle time (0–1)" },
  { key: "y1", label: "Y1", title: "First handle progress" },
  { key: "x2", label: "X2", title: "Second handle time (0–1)" },
  { key: "y2", label: "Y2", title: "Second handle progress" },
];

export const CoordinateFields: React.FC<CoordinateFieldsProps> = ({
  curve,
  disabled,
  onChange,
  onCommit,
  onNotify,
}) => {
  const [drafts, setDrafts] = useState<Record<Key, string>>({
    x1: String(curve.x1),
    y1: String(curve.y1),
    x2: String(curve.x2),
    y2: String(curve.y2),
  });
  const [pasteValue, setPasteValue] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelRef = useRef(false);

  useEffect(() => {
    setDrafts({
      x1: String(curve.x1),
      y1: String(curve.y1),
      x2: String(curve.x2),
      y2: String(curve.y2),
    });
  }, [curve]);

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  const commitField = (key: Key) => {
    if (cancelRef.current) {
      cancelRef.current = false;
      setDrafts((prev) => ({ ...prev, [key]: String(curve[key]) }));
      return;
    }
    const raw = drafts[key].trim();
    if (!raw) {
      setDrafts((prev) => ({ ...prev, [key]: String(curve[key]) }));
      onNotify("error", "Enter a valid number.");
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      setDrafts((prev) => ({ ...prev, [key]: String(curve[key]) }));
      onNotify("error", "Enter a valid number.");
      return;
    }
    const isX = key === "x1" || key === "x2";
    const next = isX
      ? clamp(parsed, 0, 1)
      : clamp(parsed, CURVE_Y_MIN, CURVE_Y_MAX);
    if (Math.abs(next - parsed) > 1e-9) {
      onNotify("warning", isX ? "X must stay between 0 and 1 to keep time monotonic." : "Y was clamped to the editor range.");
    }
    const updated = { ...curve, [key]: next } as FlowCurve;
    setDrafts((prev) => ({ ...prev, [key]: String(next) }));
    onChange(updated);
    onCommit(updated);
  };

  const copyText = async (text: string, label: string) => {
    const ok = await writeClipboard(text);
    if (ok) {
      setCopied(label);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(null), 1400);
      onNotify("success", `${label} copied.`);
    } else {
      onNotify("error", "Clipboard is unavailable in this panel.");
    }
  };

  const applyPaste = () => {
    const parsed = parseCurveInputDetailed(pasteValue);
    if (!parsed.curve) {
      onNotify("error", parsed.error || "Could not read that curve.");
      return;
    }
    setPasteValue("");
    onChange(parsed.curve);
    onCommit(parsed.curve);
    onNotify("success", "Curve pasted.");
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-4 gap-1.5">
        {FIELDS.map(({ key, label, title }) => (
          <label key={key} className="flex min-w-0 flex-col items-center gap-1" title={title}>
            <span className="text-[8.5px] font-semibold uppercase tracking-[0.12em] text-faint">{label}</span>
            <input
              className="rt-input rt-mono h-7 w-full px-1 text-center text-[10.5px]"
              type="text"
              inputMode="decimal"
              value={drafts[key]}
              disabled={disabled}
              aria-label={`${label} value`}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => {
                const value = event.target.value;
                setDrafts((prev) => ({ ...prev, [key]: value }));
              }}
              onBlur={() => commitField(key)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  event.currentTarget.blur();
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  cancelRef.current = true;
                  setDrafts((prev) => ({ ...prev, [key]: String(curve[key]) }));
                  event.currentTarget.blur();
                }
              }}
            />
          </label>
        ))}
      </div>

      <div className="flex min-w-0 items-center gap-1.5">
        <code className="rt-mono min-w-0 flex-1 truncate rounded-[6px] border border-line/60 bg-canvas/60 px-2 py-1.5 text-[9.5px] text-dim">
          {formatCssCurve(curve)}
        </code>
        <button
          type="button"
          className="rt-icon-btn h-7 w-7"
          title="Copy coordinates"
          aria-label="Copy coordinates"
          disabled={disabled}
          onClick={() => copyText(formatCurve(curve), "Coordinates")}
        >
          {copied === "Coordinates" ? <Check className="h-3.5 w-3.5 text-good" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          className="rt-icon-btn h-7 w-7"
          title="Copy CSS cubic-bezier()"
          aria-label="Copy CSS cubic-bezier"
          disabled={disabled}
          onClick={() => copyText(formatCssCurve(curve), "CSS")}
        >
          {copied === "CSS" ? <Check className="h-3.5 w-3.5 text-good" /> : <Code2 className="h-3.5 w-3.5" />}
        </button>
      </div>

      <div className="flex min-w-0 items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <ClipboardPaste className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input
            className="rt-input rt-mono h-7 w-full pl-7 pr-2 text-[10px]"
            type="text"
            value={pasteValue}
            disabled={disabled}
            placeholder="Paste cubic-bezier(0.42, 0, 0.58, 1)"
            aria-label="Paste a curve"
            onChange={(event) => setPasteValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyPaste();
              }
            }}
          />
        </div>
        <button
          type="button"
          className={clsx(
            "flex h-7 flex-shrink-0 items-center gap-1 rounded-[6px] border px-2 text-[10px] font-medium transition-colors",
            pasteValue.trim()
              ? "border-accent/40 bg-accent/10 text-accentb hover:bg-accent/15"
              : "border-line/70 bg-raised/40 text-faint"
          )}
          disabled={disabled || !pasteValue.trim()}
          onClick={applyPaste}
        >
          <Check className="h-3.5 w-3.5" />
          Apply
        </button>
      </div>
    </div>
  );
};
