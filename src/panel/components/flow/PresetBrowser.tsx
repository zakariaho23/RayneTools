import React, { useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { clsx } from "clsx";
import { FlowPreset, PRESET_CATEGORIES, filterPresets } from "../../flow/presets";
import { PresetLibrary } from "../../flow/library";
import { sampleAdvanced, sampleCubicValues } from "../../flow/curveMath";
import { hasCepFileSystem, openTextFile } from "../../flow/clipboard";

interface PresetBrowserProps {
  builtins: FlowPreset[];
  library: PresetLibrary;
  libraries: PresetLibrary[];
  selectedPresetId?: string;
  disabled?: boolean;
  isFavorite: (preset: FlowPreset) => boolean;
  onSelectPreset: (preset: FlowPreset) => void;
  onToggleFavorite: (preset: FlowPreset) => void;
  onSaveCurrent: (name: string, category: string) => void;
  onRenamePreset: (preset: FlowPreset, name: string) => void;
  onDeletePreset: (preset: FlowPreset) => void;
  onDuplicatePreset: (preset: FlowPreset) => void;
  onSelectLibrary: (libraryId: string) => void;
  onCreateLibrary: (name: string) => void;
  onRenameLibrary: (libraryId: string, name: string) => void;
  onDuplicateLibrary: (libraryId: string) => void;
  onDeleteLibrary: (libraryId: string) => void;
  onImportText: (text: string, fileName: string, mode?: "new" | "merge") => void;
  onExportLibrary: () => void;
  onExportAll: () => void;
}

function sparklinePath(preset: FlowPreset, width = 26, height = 16): string {
  let values: number[];
  if (preset.advanced) {
    values = sampleAdvanced(preset.advanced, 22);
  } else if (preset.curve) {
    values = sampleCubicValues(preset.curve, 22);
  } else {
    return "";
  }
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const span = max - min || 1;
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height - ((value - min) / span) * height;
      return `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(" ");
}

const CATEGORY_OPTIONS = ["All", ...PRESET_CATEGORIES];

export const PresetBrowser: React.FC<PresetBrowserProps> = ({
  builtins,
  library,
  libraries,
  selectedPresetId,
  disabled,
  isFavorite,
  onSelectPreset,
  onToggleFavorite,
  onSaveCurrent,
  onRenamePreset,
  onDeletePreset,
  onDuplicatePreset,
  onSelectLibrary,
  onCreateLibrary,
  onRenameLibrary,
  onDuplicateLibrary,
  onDeleteLibrary,
  onImportText,
  onExportLibrary,
  onExportAll,
}) => {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveName, setSaveName] = useState("Custom Curve");
  const [saveCategory, setSaveCategory] = useState("Custom");
  const [libraryMenu, setLibraryMenu] = useState(false);
  const [libraryEditor, setLibraryEditor] = useState<"new" | "rename" | null>(null);
  const [libraryName, setLibraryName] = useState(library.name);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const importMode = useRef<"new" | "merge">("new");

  const allPresets = useMemo(() => {
    const custom = library.presets.map((preset) => ({ ...preset, builtin: false }));
    return [...builtins, ...custom];
  }, [builtins, library.presets]);

  const filtered = useMemo(() => {
    const base = filterPresets(allPresets, query, category, false);
    return favoritesOnly ? base.filter((preset) => isFavorite(preset)) : base;
  }, [allPresets, query, category, favoritesOnly, isFavorite]);

  const favoritesCount = useMemo(
    () => allPresets.filter((preset) => isFavorite(preset)).length,
    [allPresets, isFavorite]
  );

  const startRename = (preset: FlowPreset) => {
    setRenamingId(preset.id);
    setRenameValue(preset.name);
  };

  const commitRename = (preset: FlowPreset) => {
    const name = renameValue.trim();
    if (name && name !== preset.name) onRenamePreset(preset, name);
    setRenamingId(null);
  };

  const openLibraryEditor = (mode: "new" | "rename") => {
    setLibraryEditor(mode);
    setLibraryName(mode === "rename" ? library.name : "");
    setLibraryMenu(false);
  };

  const requestImport = async (mode: "new" | "merge") => {
    importMode.current = mode;
    if (hasCepFileSystem()) {
      const file = await openTextFile(["json"]);
      if (file) onImportText(file.text, file.name, mode);
      return;
    }
    fileRef.current?.click();
  };

  const commitLibraryEditor = () => {
    const name = libraryName.trim();
    if (!name) {
      setLibraryEditor(null);
      return;
    }
    if (libraryEditor === "new") onCreateLibrary(name);
    if (libraryEditor === "rename") onRenameLibrary(library.id, name);
    setLibraryEditor(null);
  };

  return (
    <div className="flex flex-col gap-2">
      {/* library row */}
      <div className="flex min-w-0 items-center gap-1.5">
        <select
          className="rt-input h-7 min-w-0 flex-1 px-1.5 text-[10.5px]"
          value={library.id}
          aria-label="Preset library"
          onChange={(event) => onSelectLibrary(event.target.value)}
        >
          {libraries.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} ({item.presets.length})
            </option>
          ))}
        </select>
        <button
          type="button"
          className="rt-icon-btn h-7 w-7"
          title="New library"
          aria-label="New library"
          onClick={() => openLibraryEditor("new")}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          className="rt-icon-btn h-7 w-7"
          title="Export this library"
          aria-label="Export library"
          onClick={onExportLibrary}
        >
          <Download className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          className="rt-icon-btn h-7 w-7"
          title="Import as a new library"
          aria-label="Import presets"
          onClick={() => requestImport("new")}
        >
          <Upload className="h-3.5 w-3.5" />
        </button>
        <div className="relative">
          <button
            type="button"
            className="rt-icon-btn h-7 w-7"
            title="Library options"
            aria-label="Library options"
            data-active={libraryMenu ? "true" : "false"}
            onClick={() => setLibraryMenu((open) => !open)}
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
          {libraryMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setLibraryMenu(false)} />
              <div className="rt-card absolute right-0 top-8 z-50 w-[150px] p-1 shadow-[0_18px_48px_-12px_rgba(0,0,0,0.82)]">
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[10.5px] text-dim hover:bg-hover/60 hover:text-ink"
                  onClick={() => openLibraryEditor("rename")}
                >
                  <Pencil className="h-3.5 w-3.5" /> Rename library
                </button>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[10.5px] text-dim hover:bg-hover/60 hover:text-ink"
                  onClick={() => {
                    onDuplicateLibrary(library.id);
                    setLibraryMenu(false);
                  }}
                >
                  <Copy className="h-3.5 w-3.5" /> Duplicate
                </button>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[10.5px] text-dim hover:bg-hover/60 hover:text-ink"
                  onClick={() => {
                    onExportAll();
                    setLibraryMenu(false);
                  }}
                >
                  <Download className="h-3.5 w-3.5" /> Export all
                </button>
                <div className="my-1 h-px bg-line/60" />
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[10.5px] text-dim hover:bg-hover/60 hover:text-ink"
                  onClick={() => {
                    requestImport("merge");
                    setLibraryMenu(false);
                  }}
                >
                  <Upload className="h-3.5 w-3.5" /> Merge presets…
                </button>
                <div className="my-1 h-px bg-line/60" />
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[10.5px] text-danger hover:bg-danger/10 disabled:opacity-40"
                  disabled={libraries.length <= 1}
                  onClick={() => {
                    onDeleteLibrary(library.id);
                    setLibraryMenu(false);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete library
                </button>
              </div>
            </>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files && event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              onImportText(String(reader.result || ""), file.name, importMode.current);
              if (fileRef.current) fileRef.current.value = "";
            };
            reader.onerror = () => {
              if (fileRef.current) fileRef.current.value = "";
            };
            reader.readAsText(file);
          }}
        />
      </div>

      {libraryEditor && (
        <div className="flex min-w-0 items-center gap-1.5">
          <input
            className="rt-input h-7 min-w-0 flex-1 px-2 text-[10.5px]"
            autoFocus
            value={libraryName}
            placeholder={libraryEditor === "new" ? "New library name" : "Library name"}
            onChange={(event) => setLibraryName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") commitLibraryEditor();
              if (event.key === "Escape") setLibraryEditor(null);
            }}
          />
          <button type="button" className="rt-icon-btn h-7 w-7" onClick={commitLibraryEditor} aria-label="Confirm library name">
            <Check className="h-3.5 w-3.5 text-good" />
          </button>
          <button type="button" className="rt-icon-btn h-7 w-7" onClick={() => setLibraryEditor(null)} aria-label="Cancel">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* search / filters */}
      <div className="flex min-w-0 items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input
            className="rt-input h-7 w-full pl-7 pr-2 text-[10.5px]"
            placeholder="Search presets"
            value={query}
            aria-label="Search presets"
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <select
          className="rt-input h-7 w-[92px] flex-shrink-0 px-1 text-[10px]"
          value={category}
          aria-label="Preset category"
          onChange={(event) => setCategory(event.target.value)}
        >
          {CATEGORY_OPTIONS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="rt-icon-btn h-7 w-7"
          data-active={favoritesOnly ? "true" : "false"}
          title={favoritesOnly ? "Show all presets" : `Favorites (${favoritesCount})`}
          aria-label="Toggle favorites filter"
          onClick={() => setFavoritesOnly((value) => !value)}
        >
          <Star className={clsx("h-3.5 w-3.5", favoritesOnly && "fill-current")} />
        </button>
      </div>

      {/* save current */}
      {saving ? (
        <div className="flex flex-col gap-1.5 rounded-[7px] border border-accent/25 bg-accent/5 p-1.5">
          <input
            className="rt-input h-7 w-full px-2 text-[10.5px]"
            autoFocus
            value={saveName}
            placeholder="Preset name"
            onChange={(event) => setSaveName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                onSaveCurrent(saveName, saveCategory);
                setSaving(false);
              }
              if (event.key === "Escape") setSaving(false);
            }}
          />
          <div className="flex min-w-0 items-center gap-1.5">
            <select
              className="rt-input h-7 min-w-0 flex-1 px-1.5 text-[10px]"
              value={saveCategory}
              aria-label="Saved preset category"
              onChange={(event) => setSaveCategory(event.target.value)}
            >
              {PRESET_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="flex h-7 items-center gap-1 rounded-[6px] border border-accent/40 bg-accent/15 px-2 text-[10px] font-medium text-accentb hover:bg-accent/20"
              onClick={() => {
                onSaveCurrent(saveName, saveCategory);
                setSaving(false);
              }}
            >
              <Check className="h-3.5 w-3.5" /> Save
            </button>
            <button type="button" className="rt-icon-btn h-7 w-7" onClick={() => setSaving(false)} aria-label="Cancel saving preset">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="flex h-7 items-center justify-center gap-1.5 rounded-[6px] border border-dashed border-line/80 bg-raised/30 text-[10px] font-medium text-dim transition-colors hover:border-accent/35 hover:bg-accent/5 hover:text-accentb"
          onClick={() => {
            setSaveName("Custom Curve");
            setSaving(true);
          }}
          disabled={disabled}
        >
          <Plus className="h-3.5 w-3.5" /> Save current curve to library
        </button>
      )}

      {/* preset list */}
      <div className="rt-scroll max-h-[190px] overflow-y-auto overflow-x-hidden rounded-[7px] border border-line/55 bg-canvas/40">
        {filtered.length === 0 && (
          <div className="flex flex-col items-center gap-1 px-3 py-6 text-center">
            <Sparkles className="h-4 w-4 text-faint" />
            <span className="text-[10.5px] text-dim">No presets match.</span>
            <span className="text-[9.5px] text-faint">Try another category or search term.</span>
          </div>
        )}
        {filtered.map((preset) => {
          const favorite = isFavorite(preset);
          const advanced = !!preset.advanced;
          const isRenaming = renamingId === preset.id;
          return (
            <div
              key={preset.id}
              className={clsx(
                "group flex min-w-0 items-center gap-2 border-b border-line/35 px-2 py-1.5 last:border-b-0",
                selectedPresetId === preset.id ? "bg-accent/10" : "hover:bg-hover/35"
              )}
            >
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                onClick={() => onSelectPreset(preset)}
                title={preset.description || preset.name}
              >
                <span
                  className={clsx(
                    "flex h-6 w-8 flex-shrink-0 items-center justify-center rounded-[4px] border",
                    selectedPresetId === preset.id
                      ? "border-accent/40 bg-accent/10"
                      : "border-line/50 bg-raised/40"
                  )}
                >
                  <svg viewBox="0 0 26 16" className="h-4 w-7 overflow-visible">
                    <path
                      d={sparklinePath(preset)}
                      fill="none"
                      stroke={selectedPresetId === preset.id ? "rgb(168 157 255)" : "rgba(150,155,168,0.8)"}
                      strokeWidth="1.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[10.5px] font-medium text-ink">{preset.name}</span>
                    {advanced && (
                      <span className="rt-chip h-[15px] flex-shrink-0 border-accent/25 bg-accent/10 px-1 text-[8px] text-accentb">
                        BAKED
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-[9px] text-faint">
                    {preset.category}
                    {preset.approximate ? " · approximated" : ""}
                    {!preset.builtin && preset.description ? ` · ${preset.description}` : ""}
                  </span>
                </span>
              </button>

              {isRenaming ? (
                <div className="flex flex-shrink-0 items-center gap-1">
                  <input
                    className="rt-input h-6 w-[92px] px-1.5 text-[10px]"
                    autoFocus
                    value={renameValue}
                    onChange={(event) => setRenameValue(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") commitRename(preset);
                      if (event.key === "Escape") setRenamingId(null);
                    }}
                  />
                  <button type="button" className="rt-icon-btn h-6 w-6" onClick={() => commitRename(preset)} aria-label="Confirm rename">
                    <Check className="h-3 w-3 text-good" />
                  </button>
                  <button type="button" className="rt-icon-btn h-6 w-6" onClick={() => setRenamingId(null)} aria-label="Cancel rename">
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    className={clsx(
                      "rt-icon-btn h-6 w-6 border-transparent bg-transparent",
                      favorite ? "text-warn" : "text-faint hover:text-warn"
                    )}
                    title={favorite ? "Remove from favorites" : "Add to favorites"}
                    aria-label="Toggle favorite"
                    onClick={() => onToggleFavorite(preset)}
                  >
                    <Star className={clsx("h-3 w-3", favorite && "fill-current")} />
                  </button>
                  {preset.builtin ? (
                    <button
                      type="button"
                      className="rt-icon-btn h-6 w-6 border-transparent bg-transparent opacity-0 group-hover:opacity-100 focus:opacity-100"
                      title="Copy preset to library"
                      aria-label="Copy preset to library"
                      onClick={() => onDuplicatePreset(preset)}
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="rt-icon-btn h-6 w-6 border-transparent bg-transparent opacity-0 group-hover:opacity-100 focus:opacity-100"
                        title="Rename preset"
                        aria-label="Rename preset"
                        onClick={() => startRename(preset)}
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        className="rt-icon-btn h-6 w-6 border-transparent bg-transparent opacity-0 group-hover:opacity-100 focus:opacity-100"
                        title="Duplicate preset"
                        aria-label="Duplicate preset"
                        onClick={() => onDuplicatePreset(preset)}
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        className="rt-icon-btn h-6 w-6 border-transparent bg-transparent text-danger opacity-0 group-hover:opacity-100 focus:opacity-100"
                        title="Delete preset"
                        aria-label="Delete preset"
                        onClick={() => onDeletePreset(preset)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
