// Persistent, versioned user preset libraries stored in localStorage.
// Built-in presets are never persisted; only user libraries are stored here.

import { FlowCurve } from '../../shared/types';
import { AdvancedSpec, clamp, sanitizeCurve } from './curveMath';
import { FlowPreset, PRESET_CATEGORIES, uniquePresetName } from './presets';

export const LIBRARY_STORAGE_KEY = 'raynetools_flow_libraries_v1';
export const LIBRARY_FORMAT = 'raynetools-flow-library';
export const LIBRARY_VERSION = 1;

export interface PresetLibrary {
  id: string;
  name: string;
  presets: FlowPreset[];
  createdAt: number;
  updatedAt: number;
}

export interface LibraryStore {
  version: number;
  activeLibraryId: string;
  libraries: PresetLibrary[];
}

function now(): number {
  return Date.now();
}

function makeId(prefix: string): string {
  return `${prefix}-${now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeLibrary(name: string): PresetLibrary {
  const stamp = now();
  return {
    id: makeId('lib'),
    name: name.trim() || 'My Library',
    presets: [],
    createdAt: stamp,
    updatedAt: stamp,
  };
}

export function emptyStore(): LibraryStore {
  const library = makeLibrary('My Library');
  return { version: LIBRARY_VERSION, activeLibraryId: library.id, libraries: [library] };
}

function isAdvancedKind(value: unknown): value is AdvancedSpec['kind'] {
  return value === 'bounce' || value === 'elastic' || value === 'wave' || value === 'step';
}

function normalizeAdvanced(raw: any): AdvancedSpec | null {
  if (!raw || !isAdvancedKind(raw.kind)) return null;
  const direction =
    raw.direction === 'in' || raw.direction === 'out' || raw.direction === 'inout'
      ? raw.direction
      : 'out';
  return {
    kind: raw.kind,
    direction,
    cycles: typeof raw.cycles === 'number' ? clamp(raw.cycles, 1, 12) : 3,
    amplitude: typeof raw.amplitude === 'number' ? clamp(raw.amplitude, 0, 2) : 0.22,
    steps: typeof raw.steps === 'number' ? clamp(Math.floor(raw.steps), 1, 40) : 4,
  };
}

export function normalizePreset(raw: any): FlowPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;

  const category =
    typeof raw.category === 'string' && (PRESET_CATEGORIES as readonly string[]).includes(raw.category)
      ? raw.category
      : 'Custom';

  let curve: FlowCurve | undefined;
  if (raw.curve && typeof raw.curve === 'object') {
    const values = [raw.curve.x1, raw.curve.y1, raw.curve.x2, raw.curve.y2].map(Number);
    if (values.every((v) => Number.isFinite(v))) {
      curve = sanitizeCurve({ x1: values[0], y1: values[1], x2: values[2], y2: values[3] });
    }
  }

  const advanced = normalizeAdvanced(raw.advanced);
  if (!curve && !advanced) return null;

  const stamp = now();
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : makeId('preset'),
    name,
    category,
    curve,
    advanced: advanced || undefined,
    description: typeof raw.description === 'string' ? raw.description.slice(0, 200) : '',
    approximate: !!raw.approximate,
    builtin: false,
    favorite: !!raw.favorite,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : stamp,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : stamp,
  };
}

function normalizeLibrary(raw: any): PresetLibrary | null {
  if (!raw || typeof raw !== 'object') return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  const presets: FlowPreset[] = [];
  const rawPresets = Array.isArray(raw.presets) ? raw.presets : [];
  for (const item of rawPresets) {
    const preset = normalizePreset(item);
    if (preset) presets.push(preset);
  }
  const stamp = now();
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : makeId('lib'),
    name,
    presets,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : stamp,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : stamp,
  };
}

export function loadStore(): LibraryStore {
  try {
    const raw = localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return emptyStore();

    const libraries: PresetLibrary[] = [];
    const rawLibraries = Array.isArray(parsed.libraries) ? parsed.libraries : [];
    for (const item of rawLibraries) {
      const library = normalizeLibrary(item);
      if (library) libraries.push(library);
    }
    if (libraries.length === 0) return emptyStore();

    const activeId =
      typeof parsed.activeLibraryId === 'string' &&
      libraries.some((l) => l.id === parsed.activeLibraryId)
        ? parsed.activeLibraryId
        : libraries[0].id;

    return {
      version: LIBRARY_VERSION,
      activeLibraryId: activeId,
      libraries,
    };
  } catch {
    return emptyStore();
  }
}

export function saveStore(store: LibraryStore): boolean {
  try {
    localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export function getActiveLibrary(store: LibraryStore): PresetLibrary {
  return store.libraries.find((l) => l.id === store.activeLibraryId) || store.libraries[0];
}

export function createLibrary(store: LibraryStore, name: string): { store: LibraryStore; library: PresetLibrary } {
  const library = makeLibrary(name);
  const next: LibraryStore = {
    ...store,
    activeLibraryId: library.id,
    libraries: [...store.libraries, library],
  };
  return { store: next, library };
}

export function renameLibrary(store: LibraryStore, libraryId: string, name: string): LibraryStore {
  const trimmed = name.trim();
  if (!trimmed) return store;
  return {
    ...store,
    libraries: store.libraries.map((library) =>
      library.id === libraryId ? { ...library, name: trimmed, updatedAt: now() } : library
    ),
  };
}

export function deleteLibrary(store: LibraryStore, libraryId: string): LibraryStore {
  if (store.libraries.length <= 1) return store;
  const libraries = store.libraries.filter((library) => library.id !== libraryId);
  return {
    ...store,
    libraries,
    activeLibraryId: store.activeLibraryId === libraryId ? libraries[0].id : store.activeLibraryId,
  };
}

export function duplicateLibrary(store: LibraryStore, libraryId: string): LibraryStore {
  const source = store.libraries.find((library) => library.id === libraryId);
  if (!source) return store;
  const copy: PresetLibrary = {
    id: makeId('lib'),
    name: uniqueLibraryName(store.libraries, `${source.name} Copy`),
    presets: source.presets.map((preset) => ({
      ...preset,
      id: makeId('preset'),
      createdAt: now(),
      updatedAt: now(),
    })),
    createdAt: now(),
    updatedAt: now(),
  };
  return {
    ...store,
    activeLibraryId: copy.id,
    libraries: [...store.libraries, copy],
  };
}

export function uniqueLibraryName(libraries: PresetLibrary[], desired: string): string {
  const base = desired.trim() || 'Library';
  const names = new Set(libraries.map((library) => library.name.toLowerCase()));
  if (!names.has(base.toLowerCase())) return base;
  let i = 2;
  while (names.has(`${base} ${i}`.toLowerCase())) i++;
  return `${base} ${i}`;
}

export function addPresetToLibrary(
  store: LibraryStore,
  libraryId: string,
  preset: Omit<FlowPreset, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): { store: LibraryStore; preset: FlowPreset; renamed: boolean } {
  const library = store.libraries.find((l) => l.id === libraryId) || getActiveLibrary(store);
  const desired = preset.name.trim() || 'Custom Curve';
  const unique = uniquePresetName(library.presets, desired);
  const stamp = now();
  const created: FlowPreset = {
    ...preset,
    id: preset.id && !library.presets.some((p) => p.id === preset.id) ? preset.id : makeId('preset'),
    name: unique,
    builtin: false,
    createdAt: stamp,
    updatedAt: stamp,
  };
  const next: LibraryStore = {
    ...store,
    libraries: store.libraries.map((l) =>
      l.id === library.id
        ? { ...l, presets: [...l.presets, created], updatedAt: stamp }
        : l
    ),
  };
  return { store: next, preset: created, renamed: unique !== desired };
}

export function updatePresetInLibrary(
  store: LibraryStore,
  libraryId: string,
  presetId: string,
  patch: Partial<FlowPreset>
): LibraryStore {
  return {
    ...store,
    libraries: store.libraries.map((library) => {
      if (library.id !== libraryId) return library;
      return {
        ...library,
        updatedAt: now(),
        presets: library.presets.map((preset) => {
          if (preset.id !== presetId) return preset;
          const merged = { ...preset, ...patch, id: preset.id, builtin: false, updatedAt: now() };
          if (patch.name !== undefined) {
            const others = library.presets.filter((p) => p.id !== presetId);
            merged.name = uniquePresetName(others, String(patch.name));
          }
          return merged;
        }),
      };
    }),
  };
}

export function deletePresetFromLibrary(store: LibraryStore, libraryId: string, presetId: string): LibraryStore {
  return {
    ...store,
    libraries: store.libraries.map((library) =>
      library.id === libraryId
        ? {
            ...library,
            updatedAt: now(),
            presets: library.presets.filter((preset) => preset.id !== presetId),
          }
        : library
    ),
  };
}

export function duplicatePresetInLibrary(store: LibraryStore, libraryId: string, presetId: string): LibraryStore {
  const library = store.libraries.find((l) => l.id === libraryId);
  if (!library) return store;
  const source = library.presets.find((p) => p.id === presetId);
  if (!source) return store;
  const stamp = now();
  const copy: FlowPreset = {
    ...source,
    id: makeId('preset'),
    name: uniquePresetName(library.presets, `${source.name} Copy`),
    favorite: false,
    builtin: false,
    createdAt: stamp,
    updatedAt: stamp,
  };
  return {
    ...store,
    libraries: store.libraries.map((l) =>
      l.id === libraryId ? { ...l, presets: [...l.presets, copy], updatedAt: stamp } : l
    ),
  };
}

export function togglePresetFavorite(store: LibraryStore, libraryId: string, presetId: string): LibraryStore {
  return {
    ...store,
    libraries: store.libraries.map((library) => {
      if (library.id !== libraryId) return library;
      return {
        ...library,
        updatedAt: now(),
        presets: library.presets.map((preset) =>
          preset.id === presetId
            ? { ...preset, favorite: !preset.favorite, updatedAt: now() }
            : preset
        ),
      };
    }),
  };
}

/* ------------------------------------------------------------------ */
/* Import / export                                                     */
/* ------------------------------------------------------------------ */

export function exportLibrary(library: PresetLibrary): string {
  return JSON.stringify(
    {
      format: LIBRARY_FORMAT,
      version: LIBRARY_VERSION,
      exportedAt: new Date().toISOString(),
      library: {
        name: library.name,
        presets: library.presets.map((preset) => ({
          name: preset.name,
          category: preset.category,
          curve: preset.curve,
          advanced: preset.advanced,
          description: preset.description,
          favorite: preset.favorite,
          approximate: preset.approximate,
          createdAt: preset.createdAt,
        })),
      },
    },
    null,
    2
  );
}

export function exportAllLibraries(store: LibraryStore): string {
  return JSON.stringify(
    {
      format: LIBRARY_FORMAT,
      version: LIBRARY_VERSION,
      exportedAt: new Date().toISOString(),
      libraries: store.libraries.map((library) => ({
        name: library.name,
        presets: library.presets.map((preset) => ({
          name: preset.name,
          category: preset.category,
          curve: preset.curve,
          advanced: preset.advanced,
          description: preset.description,
          favorite: preset.favorite,
          approximate: preset.approximate,
          createdAt: preset.createdAt,
        })),
      })),
    },
    null,
    2
  );
}

export interface ImportResult {
  libraries: PresetLibrary[];
  presets: FlowPreset[];
  errors: string[];
  libraryName?: string;
}

export function parseImport(text: string): ImportResult {
  const result: ImportResult = { libraries: [], presets: [], errors: [] };
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    result.errors.push('The file is not valid JSON.');
    return result;
  }

  if (!parsed || typeof parsed !== 'object') {
    result.errors.push('The file does not contain a library.');
    return result;
  }

  if (parsed.format && parsed.format !== LIBRARY_FORMAT) {
    result.errors.push(`Unsupported library format: ${String(parsed.format)}.`);
    return result;
  }

  if (typeof parsed.version === 'number' && parsed.version > LIBRARY_VERSION) {
    result.errors.push(
      `This library uses format version ${parsed.version}, but this build supports version ${LIBRARY_VERSION}.`
    );
    return result;
  }

  if (Array.isArray(parsed.libraries)) {
    for (const raw of parsed.libraries) {
      const library = normalizeLibrary(raw);
      if (library) result.libraries.push(library);
      else result.errors.push('Skipped an invalid library entry.');
    }
    return result;
  }

  if (parsed.library && typeof parsed.library === 'object') {
    const library = normalizeLibrary(parsed.library);
    if (library) {
      result.libraries.push(library);
      result.libraryName = library.name;
    } else {
      result.errors.push('The library entry is invalid.');
    }
    return result;
  }

  if (Array.isArray(parsed.presets)) {
    for (const raw of parsed.presets) {
      const preset = normalizePreset(raw);
      if (preset) result.presets.push(preset);
      else result.errors.push('Skipped an invalid preset.');
    }
    return result;
  }

  result.errors.push('No presets or libraries were found in the file.');
  return result;
}

export function mergePresets(
  existing: FlowPreset[],
  incoming: FlowPreset[]
): { presets: FlowPreset[]; added: number; renamed: number } {
  const next = [...existing];
  let added = 0;
  let renamed = 0;
  for (const preset of incoming) {
    const duplicate = next.some(
      (p) =>
        p.name.toLowerCase() === preset.name.toLowerCase() &&
        JSON.stringify(p.curve || p.advanced) === JSON.stringify(preset.curve || preset.advanced)
    );
    if (duplicate) continue;
    const name = uniquePresetName(next, preset.name);
    if (name !== preset.name) renamed++;
    next.push({
      ...preset,
      id: makeId('preset'),
      name,
      builtin: false,
      createdAt: preset.createdAt || now(),
      updatedAt: now(),
    });
    added++;
  }
  return { presets: next, added, renamed };
}

export function importIntoLibrary(
  store: LibraryStore,
  libraryId: string,
  input: ImportResult,
  mode: 'new' | 'merge' = 'new'
): { store: LibraryStore; added: number; renamed: number; librariesAdded: number } {
  let next = store;
  let librariesAdded = 0;

  if (mode === 'merge') {
    // Flatten every imported preset (including presets inside exported
    // libraries) and merge them into the selected library instead of adding
    // another library entry.
    const loose: FlowPreset[] = [...input.presets];
    for (const library of input.libraries) {
      for (const preset of library.presets) loose.push(preset);
    }
    const target = next.libraries.find((l) => l.id === libraryId) || getActiveLibrary(next);
    const merged = mergePresets(target.presets, loose);
    next = {
      ...next,
      libraries: next.libraries.map((l) =>
        l.id === target.id ? { ...l, presets: merged.presets, updatedAt: now() } : l
      ),
    };
    return { store: next, added: merged.added, renamed: merged.renamed, librariesAdded: 0 };
  }

  // Import full libraries as new libraries.
  for (const library of input.libraries) {
    const created = makeLibrary(uniqueLibraryName(next.libraries, library.name));
    created.presets = mergePresets([], library.presets).presets;
    next = {
      ...next,
      libraries: [...next.libraries, created],
    };
    librariesAdded++;
  }

  // Merge loose presets into the currently selected library.
  let added = 0;
  let renamed = 0;
  const loose = input.presets;
  if (loose.length > 0) {
    const target = next.libraries.find((l) => l.id === libraryId) || getActiveLibrary(next);
    const merged = mergePresets(target.presets, loose);
    added = merged.added;
    renamed = merged.renamed;
    next = {
      ...next,
      libraries: next.libraries.map((l) =>
        l.id === target.id ? { ...l, presets: merged.presets, updatedAt: now() } : l
      ),
    };
  }

  return { store: next, added, renamed, librariesAdded };
}
