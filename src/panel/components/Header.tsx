import React, { useState, useEffect, useRef } from "react";
import {
  Layers,
  RefreshCw,
  Volume2,
  VolumeX,
  Settings,
  ShieldAlert,
  Clock,
  X,
  Sparkles,
  SlidersHorizontal,
} from "lucide-react";
import { CompInfo } from "../../shared/types";
import { useAudio } from "../context/AudioContext";
import { Toggle } from "./ui/Toggle";
import { clsx } from "clsx";
import logoUrl from "../assets/logo.png";

interface HeaderProps {
  compInfo: CompInfo | null;
  onRefresh: () => void;
  isLoading: boolean;
  pollIntervalMs?: number;
  onPollIntervalChange?: (ms: number) => void;
}

const POLL_OPTIONS = [
  { label: "1s", ms: 1000 },
  { label: "2s", ms: 2000 },
  { label: "5s", ms: 5000 },
] as const;

const REDUCE_MOTION_KEY = "raynetools_reduce_motion";

export const Header: React.FC<HeaderProps> = ({
  compInfo,
  onRefresh,
  isLoading,
  pollIntervalMs = 2000,
  onPollIntervalChange,
}) => {
  const { muted, toggleMute, playClick } = useAudio();
  const [showSettings, setShowSettings] = useState(false);
  const [confirmDestructive, setConfirmDestructive] = useState<boolean>(() => {
    const saved = localStorage.getItem("raynetools_confirm_destructive");
    return saved === null ? true : saved !== "false";
  });
  const [reduceMotion, setReduceMotion] = useState<boolean>(
    () => localStorage.getItem(REDUCE_MOTION_KEY) === "true"
  );
  const settingsRef = useRef<HTMLDivElement>(null);
  const hasComp = compInfo?.hasActiveComp;

  // Sync initial mute state from localStorage on mount
  useEffect(() => {
    const savedMuted = localStorage.getItem("raynetools_muted") === "true";
    if (savedMuted !== muted) {
      toggleMute();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Apply the persisted motion preference
  useEffect(() => {
    document.documentElement.classList.toggle("rt-reduce-motion", reduceMotion);
  }, [reduceMotion]);

  // Close settings popover on outside click or Escape
  useEffect(() => {
    if (!showSettings) return;
    const onPointerDown = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setShowSettings(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowSettings(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [showSettings]);

  const handleRefresh = () => {
    playClick();
    onRefresh();
  };

  const handleMute = () => {
    playClick();
    const nextMuted = !muted;
    localStorage.setItem("raynetools_muted", String(nextMuted));
    toggleMute();
  };

  const handleToggleConfirmDestructive = () => {
    playClick();
    const next = !confirmDestructive;
    setConfirmDestructive(next);
    localStorage.setItem("raynetools_confirm_destructive", String(next));
  };

  const handleToggleReduceMotion = () => {
    playClick();
    const next = !reduceMotion;
    setReduceMotion(next);
    localStorage.setItem(REDUCE_MOTION_KEY, String(next));
  };

  const handleSelectPoll = (ms: number) => {
    playClick();
    localStorage.setItem("raynetools_poll_ms", String(ms));
    onPollIntervalChange?.(ms);
  };

  return (
    <header className="rt-header relative z-50 flex flex-shrink-0 flex-col select-none">
      {/* Brand + global controls */}
      <div className="flex h-[50px] items-center gap-2.5 px-3">
        <div className="relative flex-shrink-0">
          <img
            src={logoUrl}
            alt="RayneTools"
            className="h-7 w-7 rounded-[8px] border border-line/80 object-contain shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
          />
          <span
            className={clsx(
              "absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border-2 border-canvas",
              hasComp ? "bg-good" : "bg-faint"
            )}
            title={hasComp ? "Connected to an active composition" : "No active composition"}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span className="rt-brand truncate text-[13px] font-semibold leading-tight text-ink">
              RayneTools
            </span>
            <span className="rt-version hidden flex-shrink-0 min-[300px]:inline-flex">1.1</span>
          </div>
          <p className="mt-0.5 hidden truncate text-[9.5px] leading-tight text-faint min-[300px]:block">
            AE workflow automation
          </p>
        </div>

        <div className="flex flex-shrink-0 items-center gap-1">
          <button
            type="button"
            title={muted ? "Enable click feedback" : "Mute click feedback"}
            aria-label={muted ? "Enable click feedback" : "Mute click feedback"}
            aria-pressed={!muted}
            onClick={handleMute}
            className="rt-icon-btn"
            data-active={!muted ? "true" : "false"}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <div className="relative" ref={settingsRef}>
            <button
              type="button"
              title="Preferences"
              aria-label="Preferences"
              aria-expanded={showSettings}
              onClick={() => {
                playClick();
                setShowSettings((v) => !v);
              }}
              className="rt-icon-btn"
              data-active={showSettings ? "true" : "false"}
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            {showSettings && (
              <div
                className="rt-card rt-pop absolute top-full z-50 mt-2 p-3 shadow-popover"
                style={{ right: -32, width: "min(256px, calc(100vw - 24px))" }}
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <SlidersHorizontal className="h-3 w-3 text-accentb" />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-dim">
                      Preferences
                    </span>
                  </div>
                  <button
                    type="button"
                    title="Close preferences"
                    onClick={() => setShowSettings(false)}
                    className="rounded-[4px] p-0.5 text-faint transition-colors hover:bg-hover/60 hover:text-ink"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex flex-col gap-1">
                  <Toggle
                    label="Sound feedback"
                    description="Subtle click tone on interaction"
                    icon={muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                    checked={!muted}
                    onChange={handleMute}
                  />
                  <Toggle
                    label="Confirm destructive actions"
                    description="Ask twice before removing data"
                    icon={<ShieldAlert className="h-3 w-3" />}
                    checked={confirmDestructive}
                    onChange={handleToggleConfirmDestructive}
                  />
                  <Toggle
                    label="Reduce interface motion"
                    description="Disable transitions and animations"
                    icon={<Sparkles className="h-3 w-3" />}
                    checked={reduceMotion}
                    onChange={handleToggleReduceMotion}
                  />
                </div>

                <div className="mt-2 border-t border-line/55 pt-2.5">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[10px] text-dim">
                    <Clock className="h-3 w-3 text-faint" />
                    <span>Comp poll interval</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-control border border-line/60 bg-canvas/55 p-0.5">
                    {POLL_OPTIONS.map((opt) => {
                      const active = pollIntervalMs === opt.ms;
                      return (
                        <button
                          key={opt.ms}
                          type="button"
                          onClick={() => handleSelectPoll(opt.ms)}
                          aria-pressed={active}
                          className={clsx(
                            "rt-mono rounded-[5px] py-1 text-[10px] tabular-nums transition-colors duration-100",
                            active
                              ? "border border-accent/40 bg-accent/15 font-semibold text-accentb"
                              : "border border-transparent text-faint hover:bg-hover/55 hover:text-ink"
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <p className="mt-2.5 border-t border-line/55 pt-2 text-[9px] leading-relaxed text-faint">
                  Preferences are stored locally in the panel.
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            title="Refresh active composition"
            aria-label="Refresh active composition"
            onClick={handleRefresh}
            disabled={isLoading}
            className="rt-icon-btn disabled:pointer-events-none disabled:opacity-40"
          >
            <RefreshCw
              className={clsx("h-3.5 w-3.5", isLoading && "animate-spin text-accentb")}
            />
          </button>
        </div>
      </div>

      {/* Live comp readout */}
      <div className="mx-3 mb-2.5 flex h-7 min-w-0 items-center gap-2 rounded-control border border-line/55 bg-canvas/40 px-2 shadow-bevel">
        <span
          className={clsx(
            "h-1.5 w-1.5 flex-shrink-0 rounded-full",
            hasComp ? "bg-good shadow-[0_0_6px_rgba(76,195,138,0.6)]" : "bg-faint"
          )}
        />
        <span
          className={clsx(
            "min-w-0 max-w-[55%] truncate text-[10px] font-medium",
            hasComp ? "text-ink" : "text-faint"
          )}
          title={compInfo?.name || "No active comp"}
        >
          {hasComp ? compInfo?.name : "No active composition"}
        </span>

        {hasComp ? (
          <div className="rt-mono ml-auto flex flex-shrink-0 items-center gap-1.5 text-[9px] tabular-nums text-dim">
            <span className="hidden min-[300px]:inline">
              {compInfo?.width}×{compInfo?.height}
            </span>
            <span className="hidden text-faint min-[300px]:inline">·</span>
            <span className="hidden items-center gap-1.5 min-[350px]:flex">
              <span>{Math.round(compInfo?.frameRate || 0)} fps</span>
              <span className="text-faint">·</span>
            </span>
            <span className="flex items-center gap-1 text-accentb">
              <Layers className="h-2.5 w-2.5" />
              {compInfo?.selectedLayersCount}/{compInfo?.numLayers}
            </span>
          </div>
        ) : (
          <span className="ml-auto hidden text-[9px] text-faint min-[300px]:inline">
            Open or select a comp
          </span>
        )}
      </div>
    </header>
  );
};
