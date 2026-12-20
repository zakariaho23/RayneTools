import React from "react";
import {
  Home,
  GitGraph,
  Layers,
  FolderOpen,
  AlignCenter,
  Wand2,
  Music4,
  Monitor,
  LucideIcon,
} from "lucide-react";
import { useAudio } from "../context/AudioContext";

export type TabKey = "home" | "flow" | "layer" | "project" | "align" | "fx" | "audio" | "system";
export const TAB_ORDER: TabKey[] = ["home", "flow", "layer", "project", "align", "fx", "audio", "system"];

interface TabNavProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
}

const TABS: {
  id: TabKey;
  label: string;
  description: string;
  Icon: LucideIcon;
}[] = [
  { id: "home",    label: "Home",    description: "Overview & modules",        Icon: Home },
  { id: "flow",    label: "Flow",    description: "Easing graph editor",       Icon: GitGraph },
  { id: "layer",   label: "Layer",   description: "Layer & keyframe tools",    Icon: Layers },
  { id: "project", label: "Project", description: "Bins & project cleanup",    Icon: FolderOpen },
  { id: "align",   label: "Align",   description: "Anchor, fit & aspect ratio", Icon: AlignCenter },
  { id: "fx",      label: "FX",      description: "Effect macros & .ffx presets", Icon: Wand2 },
  { id: "audio",   label: "Beat",    description: "Audio-driven markers",      Icon: Music4 },
  { id: "system",  label: "System",  description: "Cache, save & project info", Icon: Monitor },
];

export const TabNav: React.FC<TabNavProps> = ({ activeTab, onTabChange }) => {
  const { playClick } = useAudio();
  const handle = (id: TabKey) => {
    playClick();
    onTabChange(id);
  };

  return (
    <nav
      aria-label="Tool categories"
      className="rt-dock flex flex-shrink-0 items-stretch px-1.5 pb-1.5 pt-1"
    >
      <div className="mx-auto flex w-full max-w-[640px] items-stretch gap-0.5">
      {TABS.map(({ id, label, description, Icon }) => {
        const active = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => handle(id)}
            title={`${label} — ${description}`}
            aria-label={`${label}: ${description}`}
            aria-current={active ? "page" : undefined}
            data-active={active ? "true" : "false"}
            className="rt-nav-item"
          >
            <Icon
              className="h-[15px] w-[15px] flex-shrink-0"
              strokeWidth={active ? 2.15 : 1.85}
            />
            <span className="rt-nav-label">{label}</span>
          </button>
        );
      })}
      </div>
    </nav>
  );
};
