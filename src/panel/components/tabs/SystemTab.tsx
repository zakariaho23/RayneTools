import React, { useState, useEffect } from "react";
import { ActionButton } from "../ui/ActionButton";
import { Section } from "../ui/Section";
import { bridge } from "../../lib/bridge";
import {
  Cpu,
  Settings,
  Save,
  Power,
  HardDrive,
  AlertTriangle,
  X,
  Monitor,
  Info,
  CircleCheck,
  CircleDashed,
} from "lucide-react";
import { clsx } from "clsx";

interface SystemTabProps {
  onNotify: (type: "success" | "error" | "info", msg: string) => void;
  onRefreshComp: () => void;
}

export const SystemTab: React.FC<SystemTabProps> = ({ onNotify, onRefreshComp }) => {
  const [confirmQuit, setConfirmQuit] = useState(false);
  const cepReady = bridge.isCEPAvailable();

  useEffect(() => {
    if (!confirmQuit) return;
    const t = setTimeout(() => setConfirmQuit(false), 4000);
    return () => clearTimeout(t);
  }, [confirmQuit]);

  const run = async (action: any) => {
    const res = await bridge.dispatch(action);
    if (res.success) { onNotify("success", res.message || "Done."); onRefreshComp(); }
    else             { onNotify("error",   res.error   || "Failed."); }
  };

  const handleQuitAE = () => {
    const needsConfirm = localStorage.getItem("raynetools_confirm_destructive") !== "false";
    if (needsConfirm && !confirmQuit) {
      setConfirmQuit(true);
      return;
    }
    setConfirmQuit(false);
    run("quit_ae");
  };

  return (
    <div className="flex flex-col gap-3.5">
      {/* Performance */}
      <Section title="Performance" icon={Cpu} hint="Memory & disk" border={false}>
        <ActionButton
          label="Purge All Cache"
          sublabel="Clear RAM previews, image caches and disk cache"
          icon={HardDrive}
          variant="danger"
          size="lg"
          tooltip="Purges all RAM previews, image caches and disk cache"
          onClickAction={() => run("purge_cache")}
        />
      </Section>

      {/* Composition */}
      <Section title="Composition" icon={Settings} tone="neutral" hint="Active comp">
        <ActionButton
          label="Composition Settings"
          sublabel="Open the native settings dialog for the active comp"
          icon={Settings}
          variant="secondary"
          size="lg"
          tooltip="Opens the composition settings dialog for the active comp"
          onClickAction={() => run("comp_settings")}
        />
      </Section>

      {/* Project */}
      <Section title="Project" icon={Save} tone="success" hint="Application">
        <div className="grid grid-cols-2 gap-2">
          <ActionButton
            label="Save Project"
            sublabel="Quick save"
            icon={Save}
            variant="primary"
            size="md"
            tooltip="Saves the current After Effects project"
            onClickAction={() => run("save_project")}
          />
          {confirmQuit ? (
            <div className="flex min-w-0 items-center gap-1">
              <ActionButton
                label="Confirm Quit?"
                sublabel="Click again"
                icon={AlertTriangle}
                variant="danger"
                size="md"
                className="min-w-0 flex-1 border-danger/60 bg-danger/20"
                onClickAction={handleQuitAE}
              />
              <button
                type="button"
                title="Cancel"
                aria-label="Cancel quitting After Effects"
                onClick={() => setConfirmQuit(false)}
                className="inline-flex h-8 w-6 flex-shrink-0 items-center justify-center rounded-[5px] border border-line/75 bg-raised/60 text-dim transition-colors hover:bg-hover/70 hover:text-ink"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <ActionButton
              label="Quit AE"
              sublabel="Close After Effects"
              icon={Power}
              variant="danger"
              size="md"
              tooltip="Closes Adobe After Effects"
              onClickAction={handleQuitAE}
            />
          )}
        </div>
      </Section>

      {/* About */}
      <Section title="About" icon={Info} tone="neutral" hint="Panel info">
        <div className="rt-card divide-y divide-line/45">
          <div className="flex items-center justify-between px-3 py-2">
            <span className="flex items-center gap-1.5 text-[10px] text-dim">
              <Monitor className="h-3 w-3 text-faint" />
              Host connection
            </span>
            <span
              className={clsx(
                "flex items-center gap-1 text-[10px] font-medium",
                cepReady ? "text-good" : "text-warn"
              )}
            >
              {cepReady ? <CircleCheck className="h-3 w-3" /> : <CircleDashed className="h-3 w-3" />}
              {cepReady ? "Connected" : "Preview mode"}
            </span>
          </div>
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-[10px] text-dim">Panel version</span>
            <span className="rt-mono text-[10px] text-ink">1.1.0</span>
          </div>
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-[10px] text-dim">Runtime</span>
            <span className="rt-mono text-[10px] text-ink">CEP 11 · AEFT</span>
          </div>
        </div>
      </Section>
    </div>
  );
};
