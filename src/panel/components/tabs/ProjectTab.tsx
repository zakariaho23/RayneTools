import React, { useState, useEffect } from "react";
import { ActionButton } from "../ui/ActionButton";
import { Section } from "../ui/Section";
import { bridge } from "../../lib/bridge";
import {
  FolderTree,
  Trash2,
  RefreshCw,
  Cpu,
  Download,
  FolderX,
  AlertTriangle,
  X,
  FolderCog,
  Sparkles,
} from "lucide-react";

interface ProjectTabProps {
  onNotify: (type: "success" | "error" | "info", msg: string) => void;
  onRefreshComp: () => void;
}

export const ProjectTab: React.FC<ProjectTabProps> = ({ onNotify, onRefreshComp }) => {
  const [confirmDeepClean, setConfirmDeepClean] = useState(false);

  useEffect(() => {
    if (!confirmDeepClean) return;
    const t = setTimeout(() => setConfirmDeepClean(false), 4000);
    return () => clearTimeout(t);
  }, [confirmDeepClean]);

  const run = async (action: any) => {
    const res = await (bridge.dispatch as any)(action);
    if (res.success) { onNotify("success", res.message || "Done."); onRefreshComp(); }
    else             { onNotify("error",   res.error   || "Failed."); }
  };

  const handleDeepClean = () => {
    const needsConfirm = localStorage.getItem("raynetools_confirm_destructive") !== "false";
    if (needsConfirm && !confirmDeepClean) {
      setConfirmDeepClean(true);
      return;
    }
    setConfirmDeepClean(false);
    run("clean_project");
  };

  return (
    <div className="flex flex-col gap-3.5">
      {/* Organize */}
      <Section title="Organize" icon={FolderTree} hint="Current project" border={false}>
        <ActionButton
          label="Auto-Organize Bins"
          sublabel="Sort comps, footage, audio, solids and assets into clean folders"
          icon={FolderTree}
          variant="primary"
          size="lg"
          tooltip="Creates _01 COMPS, _02 FOOTAGE, _03 AUDIO, _04 ASSETS and _05 SOLIDS bins"
          onClickAction={() => run("organize_folders")}
        />

        {confirmDeepClean ? (
          <div className="flex items-center gap-1.5">
            <ActionButton
              label="Click Again to Confirm"
              sublabel="Deletes unused footage, consolidates duplicates and purges RAM"
              icon={AlertTriangle}
              variant="danger"
              size="lg"
              className="min-w-0 flex-1 border-danger/60 bg-danger/20"
              onClickAction={handleDeepClean}
            />
            <button
              type="button"
              title="Cancel"
              aria-label="Cancel deep clean"
              onClick={() => setConfirmDeepClean(false)}
              className="inline-flex h-9 w-8 flex-shrink-0 items-center justify-center rounded-control border border-line/75 bg-raised/60 text-dim transition-colors hover:bg-hover/70 hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <ActionButton
            label="1-Click Deep Clean"
            sublabel="Remove unused items, consolidate duplicates and purge RAM"
            icon={Sparkles}
            variant="secondary"
            size="lg"
            onClickAction={handleDeepClean}
          />
        )}
      </Section>

      {/* Cleanup */}
      <Section title="Cleanup" icon={FolderCog} tone="neutral" hint="Destructive">
        <div className="grid grid-cols-2 gap-2">
          <ActionButton
            label="Unused Comps"
            sublabel="Remove orphaned comps"
            icon={FolderX}
            variant="danger"
            size="md"
            onClickAction={() => run("delete_unused_comps")}
          />
          <ActionButton
            label="Unused Media"
            sublabel="Remove unused footage"
            icon={Trash2}
            variant="danger"
            size="md"
            onClickAction={() => run("delete_unused_footage")}
          />
          <ActionButton
            label="Consolidate"
            sublabel="Merge duplicate clips"
            icon={RefreshCw}
            variant="secondary"
            size="md"
            onClickAction={() => run("consolidate_duplicates")}
          />
          <ActionButton
            label="Purge RAM"
            sublabel="Clear the AE cache"
            icon={Cpu}
            variant="secondary"
            size="md"
            onClickAction={() => run("purge_cache")}
          />
        </div>
      </Section>

      {/* Roadmap */}
      <Section title="Project Tools" icon={Download} tone="neutral" hint="Planned">
        <div className="rt-card flex items-center gap-2.5 px-3 py-3">
          <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[7px] border border-line/60 bg-canvas/55">
            <Download className="h-4 w-4 text-faint" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[11px] font-semibold text-dim">AE Project Downgrader</span>
              <span className="rt-chip !h-[15px] flex-shrink-0 !px-1.5 !text-[8px]">Planned</span>
            </div>
            <p className="mt-0.5 text-[9.5px] leading-relaxed text-faint">
              Save a copy of your project for an older After Effects version.
            </p>
          </div>
        </div>
      </Section>
    </div>
  );
};
