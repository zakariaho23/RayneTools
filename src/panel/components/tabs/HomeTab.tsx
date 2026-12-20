import React from "react";
import {
  Layers,
  FolderOpen,
  AlignCenter,
  Wand2,
  Music4,
  Monitor,
  GitGraph,
  ArrowUpRight,
  Search,
  Sparkles,
  Cpu,
  LucideIcon,
} from "lucide-react";
import { clsx } from "clsx";
import { TabKey } from "../TabNav";
import { bridge } from "../../lib/bridge";
import logoUrl from "../../assets/logo.png";

interface HomeTabProps {
  searchQuery?: string;
  onNavigate?: (tab: TabKey) => void;
}

type ModuleDef = {
  tab: TabKey;
  icon: LucideIcon;
  label: string;
  desc: string;
  meta: string;
};

const MODULES: ModuleDef[] = [
  {
    tab: "layer",
    icon: Layers,
    label: "Layer Tools",
    desc: "Pre-comps, easing, sequence, split, nulls & camera rigs",
    meta: "12 tools",
  },
  {
    tab: "project",
    icon: FolderOpen,
    label: "Project",
    desc: "Organize bins, clean unused items and consolidate media",
    meta: "5 tools",
  },
  {
    tab: "align",
    icon: AlignCenter,
    label: "Align",
    desc: "Nine-point anchor snap, fit to comp and aspect ratios",
    meta: "9 actions",
  },
  {
    tab: "fx",
    icon: Wand2,
    label: "FX",
    desc: "One-click effect macros and your local .ffx preset library",
    meta: "Macros + presets",
  },
  {
    tab: "audio",
    icon: Music4,
    label: "Beat Sync",
    desc: "Peak detection, comp & layer markers, audio keyframes",
    meta: "2 tools",
  },
  {
    tab: "system",
    icon: Monitor,
    label: "System",
    desc: "Purge caches, open comp settings, save or close the app",
    meta: "4 actions",
  },
];

export const HomeTab: React.FC<HomeTabProps> = ({ searchQuery = "", onNavigate }) => {
  const q = searchQuery.trim().toLowerCase();
  const modules = q
    ? MODULES.filter(
        (m) =>
          m.label.toLowerCase().includes(q) ||
          m.desc.toLowerCase().includes(q) ||
          m.tab.includes(q)
      )
    : MODULES;

  const cepReady = bridge.isCEPAvailable();

  return (
    <div className="flex flex-col gap-3.5">
      {/* Brand hero */}
      <div className="rt-card overflow-hidden">
        <div className="relative flex items-start gap-3 p-3.5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full opacity-[0.13] blur-2xl"
            style={{ background: "radial-gradient(circle, #8B7CFF 0%, transparent 70%)" }}
          />
          <img
            src={logoUrl}
            alt="RayneTools"
            className="h-11 w-11 flex-shrink-0 rounded-[10px] border border-line/80 object-contain shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h1 className="rt-brand text-[15px] font-semibold leading-tight text-ink">RayneTools</h1>
              <span className="rt-version inline-flex">v1.1.0</span>
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-dim">
              A focused workflow instrument for Adobe After Effects — built to remove repetitive timeline, layer and project work.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="rt-chip">
                <span
                  className={clsx("h-1.5 w-1.5 rounded-full", cepReady ? "bg-good" : "bg-warn")}
                />
                {cepReady ? "Host connected" : "Preview mode"}
              </span>
              <span className="rt-chip">
                <Cpu className="h-2.5 w-2.5" />
                CEP 11
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-line/55 bg-canvas/25 px-3.5 py-1.5">
          <span className="flex items-center gap-1.5 whitespace-nowrap text-[9.5px] text-faint">
            <Sparkles className="h-2.5 w-2.5 flex-shrink-0 text-accentb" />
            Search anything with
            <kbd className="rt-kbd flex-shrink-0">⌘K</kbd>
          </span>
          <span className="rt-mono hidden flex-shrink-0 text-[9px] text-faint min-[300px]:inline">
            Workflow panel
          </span>
        </div>
      </div>

      {/* Module directory */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-0.5">
          <span className="rt-eyebrow">Modules</span>
          <span className="rt-mono text-[9px] text-faint">
            {modules.length} {modules.length === 1 ? "category" : "categories"}
          </span>
        </div>

        {modules.length === 0 ? (
          <div className="rt-card flex flex-col items-center gap-1.5 px-3 py-6 text-center">
            <Search className="h-4 w-4 text-faint" />
            <span className="text-[11px] font-medium text-dim">No modules match your search</span>
            <span className="text-[9.5px] text-faint">Try a tool name, or clear the search field.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 min-[280px]:grid-cols-2">
            {modules.map(({ tab, icon: Icon, label, desc, meta }) => (
              <button
                key={tab}
                type="button"
                onClick={() => onNavigate?.(tab)}
                title={`Open ${label}`}
                className="rt-card rt-card-interactive group flex min-w-0 flex-col gap-1.5 p-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-accent/20 bg-accent/10 text-accentb">
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
                  </span>
                  <ArrowUpRight className="h-3 w-3 text-faint opacity-0 transition-opacity duration-100 group-hover:opacity-100" />
                </div>
                <span className="truncate text-[11px] font-semibold leading-tight text-ink">
                  {label}
                </span>
                <span className="text-[9.5px] leading-snug text-faint">{desc}</span>
                <span className="rt-mono mt-0.5 text-[8.5px] text-faint/80">{meta}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Flow preview */}
      <button
        type="button"
        onClick={() => onNavigate?.("flow")}
        className="rt-card rt-card-interactive group flex w-full items-center gap-2.5 px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-[6px] border border-accent/25 bg-accent/10 text-accentb">
          <GitGraph className="h-3.5 w-3.5" strokeWidth={1.9} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[11px] font-semibold text-ink">Flow Easing Graph</span>
            <span className="rt-chip !h-[15px] flex-shrink-0 border-accent/25 bg-accent/10 !px-1.5 !text-[8px] text-accentb">
              New
            </span>
          </span>
          <span className="mt-0.5 block truncate text-[9.5px] text-faint">
            Read, shape and apply custom keyframe easing curves
          </span>
        </span>
        <ArrowUpRight className="h-3.5 w-3.5 flex-shrink-0 text-faint transition-transform duration-100 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </button>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-line/55 px-0.5 pt-2.5 text-[9px] text-faint">
        <span className="flex items-center gap-1.5">
          <kbd className="rt-kbd">⌘K</kbd>
          Jump to any tool
        </span>
        <span className="rt-mono">RayneTools © 2026</span>
      </div>
    </div>
  );
};
