<p align="center">
  <img src="src/panel/assets/logo.png" width="112" alt="RayneTools logo" />
</p>

<h1 align="center">RayneTools 1.1</h1>

<p align="center">
  A premium dark-themed Adobe After Effects CEP extension for fast layer, project, FX, audio, and keyframe workflows — featuring a Flow-style easing graph editor that reads, previews, saves, and applies real keyframe easing.
</p>

---

## Highlights

- **Flow Easing Graph Editor** — visual cubic Bézier editor that writes real After Effects temporal easing to selected keyframes.
- **Accurate curve math** — solves X for time using Newton-Raphson with bisection fallback; never treats the Bézier parameter as time.
- **Native ease or baked keys** — apply exact native AE influence/speed or frame-sampled baked keyframes, including per-side baking (In / Out / In + Out).
- **Multi-interval READ** — inspect existing easing across properties and intervals, reconstruct or approximate curves, and clearly flag approximations and mixed easing.
- **Preset libraries** — 50+ built-in presets across easing categories, plus user libraries with save, rename, delete, duplicate, import, export, and merge.
- **Full workflow toolkit** — layer rigging, pre-comps, sequencing, project cleanup, anchor snapping, comp fitting, FX macros, `.ffx` preset browsing, beat markers, and system utilities.
- **CEP-ready build** — React 18 + Vite + Tailwind panel bundled for Chrome 74-era CEP, and an ES3 ExtendScript host engine for After Effects.

## Installation

### Option A — Use the prebuilt release (recommended)

The ready-to-install build is committed under [`release/com.rayne.raynetools`](release/com.rayne.raynetools).

**Windows**

1. Open `release/com.rayne.raynetools`.
2. Double-click `install-windows.bat`.
3. Restart Adobe After Effects.
4. Open **Window → Extensions → RayneTools 1.1**.

**macOS**

1. Open Terminal in `release/com.rayne.raynetools`.
2. Run `bash install-mac.sh`.
3. Restart Adobe After Effects.
4. Open **Window → Extensions → RayneTools 1.1**.

The installers enable Adobe CEP `PlayerDebugMode` (CSXS 9–18) and copy `CSXS` and `dist` into the user CEP extensions folder:

- **Windows:** `%APPDATA%\Adobe\CEP\extensions\com.rayne.raynetools`
- **macOS:** `~/Library/Application Support/Adobe/CEP/extensions/com.rayne.raynetools`

An uninstaller is included for Windows (`uninstall-windows.bat`).

### Option B — Build from source

Requirements: **Node.js 18+** and npm.

```bash
npm install
npm run build
npm run package
```

`npm run package` rebuilds the panel, the ExtendScript host bundle, and the release folder at `release/com.rayne.raynetools`.

### After Effects settings

In After Effects, enable:

**Edit → Preferences → Scripting & Expressions → Allow Scripts to Write Files and Access Network**

### Requirements

- Adobe After Effects **CC 2018 or newer** (manifest supports AEFT `13.0+`; validated on After Effects 2026).
- CEP 11 runtime (`CSXS 11.0`), bundled with modern After Effects versions.
- Windows or macOS.

## Using RayneTools

Open the panel from **Window → Extensions → RayneTools 1.1**. Use the bottom tab bar to switch modules, or search every command from the search bar (`Ctrl/Cmd+K`).

### Flow — Easing Graph

The **Flow** tab is a full keyframe easing editor:

1. **Select keyframes** in After Effects. Select at least two adjacent keys for an interval; multiple keys, properties, and adjacent intervals are supported.
2. **Read existing easing** with **Read** to inspect what is applied. Multi-interval selections show per-interval details with previous/next navigation and clearly mark approximated or mixed easing.
3. **Shape the curve** by dragging the graph handles, typing `X1`, `Y1`, `X2`, `Y2`, pasting four numbers or CSS syntax such as `cubic-bezier(0.42, 0, 0.58, 1)`, choosing a preset, or toggling symmetric handles.
4. **Pick the sides and mode:**
   - **Ease In** — incoming side of the end key only.
   - **Ease Out** — outgoing side of the start key only.
   - **In + Out** — both sides.
   - **Native ease** — writes AE temporal influence and speed without adding keys; exact cubic Bézier timing.
   - **Bake keys** — samples the curve at comp frame rate into interior keyframes; frame-resolution approximation.
5. **Apply curve** writes to the selected intervals in a single After Effects undo group.

#### Supported keyframe properties

- Position, Scale, Rotation, Opacity, Anchor Point.
- Effect parameters (for example Slider Control).
- Single- and multi-dimensional properties.
- **Spatial properties** (Position, Anchor Point, Point Control, Color Control) use one ease per side and path-speed semantics; non-spatial multi-dimensional properties (such as 2D Scale) use one ease per dimension.
- Unsupported properties and enabled expressions are reported with warnings instead of failing silently.

#### Native vs. baked fidelity

| Mode | Fidelity | Behavior |
| --- | --- | --- |
| **Native ease** | Exact cubic Bézier timing | Sets `keyInTemporalEase` / `keyOutTemporalEase` and `BEZIER` interpolation on targeted sides. Untouched sides are preserved. No keys are added. |
| **Bake keys — In + Out** | Frame-resolution approximation | Samples the full interval into interior keys; interval-facing endpoint sides become linear (or hold for Step curves). |
| **Bake keys — Out** | Frame-resolution approximation | Samples only the first half (`x: 0 → 0.5`) through a midpoint key; the end key is left untouched. |
| **Bake keys — In** | Frame-resolution approximation | Samples only the second half (`x: 0.5 → 1`) from a midpoint key; the start key is left untouched. |

Advanced presets (**Bounce**, **Elastic**, **Wave**, **Step**) are non-Bézier curves with their own representation and are always baked with hold/linear keys where appropriate — they are never presented as exact native cubic Bézier easing.

#### Preset library

- Built-in categories: **Basic, Quad, Cubic, Quart, Quint, Sine, Expo, Circ, Back, Additional** (including **Custom 1** and **Custom 2**), **Bounce, Elastic, Wave, Step, Custom**.
- Search presets, filter by category, and favorite built-ins or user presets.
- Save the current curve to a library, rename, delete, duplicate, copy presets between libraries, and import/export/merge libraries as JSON.
- User libraries persist in the panel via `localStorage` (key `raynetools_flow_libraries_v1`).

#### Preview

The preview runner animates a dot along the curve with progress readout, Play/Pause, Replay, and a configurable duration. It never modifies the composition; native apply follows the ideal math exactly, while baked apply reproduces it at frame resolution.

#### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Enter` | Confirm numeric curve fields |
| `Escape` | Cancel numeric field edit |
| `Shift` + drag | Snap graph handles |
| `Ctrl/Cmd + C` | Copy curve coordinates |
| `Ctrl/Cmd + V` | Paste curve coordinates or CSS `cubic-bezier(...)` |
| `Ctrl/Cmd + Z` | Undo panel change |
| `Ctrl/Cmd + Shift + Z` or `Ctrl/Cmd + Y` | Redo panel change |
| `Delete` twice | Delete selected custom preset |

Panel undo/redo covers curve edits, preset loads, READ, library changes, favorite toggles, resets, and paste. Applying to After Effects uses After Effects' own undo group.

### Other modules

| Tab | What it does |
| --- | --- |
| **Home** | Overview and directory of every module and tool. |
| **Layer** | Pre-comp each selected layer or all in one; per-clip adjustment layers; motion blur toggle; 300% mirror Motion Tile; keyframe interpolation presets; layer sequencing with frame offset; split at playhead; null controller with auto-parenting; 3D camera rig; comp adjustment layer; custom solid builder. |
| **Project** | Auto-organize bins; 1-click deep clean (unused removal, duplicate consolidation, RAM purge); delete unused comps or media; consolidate duplicates; purge RAM. Destructive actions require confirmation. |
| **Align** | Nine-point zero-drift anchor snapping; fit selected layer to comp width, height, fill, or stretch; aspect-ratio presets (`16:9`, `9:16`, `1:1`) and custom comp dimensions. |
| **FX** | Quick effect macros (Motion Tile 300% Mirror, Deep Glow, Punch Curves, Fish-Eye Lens, Speed Blur, Impact Shake, RGB Split); Copy/Paste/Remove All effects; local `.ffx` preset browser with filtering and rescanning. |
| **Beat** | Audio peak detection with threshold cutoff and marker prefix; Generate Beat Markers; Convert Audio to Keyframes; optional cleanup of temporary audio layer. |
| **System** | Purge all cache; open composition settings; quick-save project; quit After Effects; header controls for active comp refresh, preferences, and click-feedback mute. |

## Development

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server for the React panel (browser preview with mock AE responses). |
| `npm run preview` | Preview the production panel build locally. |
| `npm run build` | Build the panel and the ExtendScript host bundle. |
| `npm run build:panel` | Build only the React/Tailwind panel into `dist/panel`. |
| `npm run build:extendscript` | Transpile and bundle the ES3 host engine into `dist/index.jsx`. |
| `npm run package` | Build everything and assemble `release/com.rayne.raynetools`. |
| `npm run typecheck` | Run TypeScript type checking. |
| `npm test` | Run the host-mock and Flow panel math/library test suites. |
| `npm run test:host` | Run Flow host-engine contract tests (`tests/flow-host.test.cjs`). |
| `npm run test:panel` | Run Flow curve math, preset, and library tests (`tests/flow-panel.test.cjs`). |

### Project structure

```text
.
├─ CSXS/
│  └─ manifest.xml              CEP manifest (bundle com.rayne.raynetools v1.1.0)
├─ src/
│  ├─ shared/
│  │  └─ types.ts               Shared Flow payload/result contracts
│  ├─ main/                     After Effects ExtendScript host engine
│  │  ├─ index.ts               rayneToolsDispatch action router
│  │  ├─ types.d.ts             ExtendScript/CEP host typings
│  │  └─ lib/
│  │     ├─ flow.ts             READ / native apply / bake engine
│  │     ├─ layers.ts           Layer, pre-comp, null, camera, solid tools
│  │     ├─ transform.ts        Anchor snap, comp fit, aspect ratio
│  │     ├─ audio.ts            Beat markers and audio keyframes
│  │     ├─ fx.ts               FX macros and .ffx presets
│  │     ├─ project.ts          Bins, cleanup, consolidate
│  │     └─ utils.ts            Active comp, undo groups, helpers
│  └─ panel/                    React 18 + Tailwind panel
│     ├─ App.tsx                Tab shell and command palette
│     ├─ components/
│     │  ├─ flow/               EasingGraph, CoordinateFields, PreviewRunner, PresetBrowser, FlowEditor
│     │  ├─ tabs/               Home, Flow, Layer, Project, Align, FX, Beat, System
│     │  └─ ui/                 Shared buttons, sections, sliders, toggles
│     ├─ flow/
│     │  ├─ curveMath.ts        Cubic solver, CSS parsing, advanced curve sampling
│     │  ├─ presets.ts          Built-in presets and filtering
│     │  ├─ library.ts          Persistent libraries, import/export/merge
│     │  └─ clipboard.ts        Clipboard and file helpers
│     ├─ lib/
│     │  ├─ bridge.ts           CEP dispatch + browser preview mocks
│     │  └─ CSInterface.js      Adobe CEP bridge
│     └─ styles/globals.css     Design tokens and dark theme styles
├─ scripts/
│  ├─ build-extendscript.js     ES3 bundle assembly
│  └─ package-release.js        Release installer/package generator
├─ tests/                       Node test suites for Flow host + panel logic
├─ dist/                        Built panel and ExtendScript (committed)
├─ release/                     Ready-to-install release package (committed)
├─ package.json
├─ vite.config.ts               Panel build (IIFE, Chrome 74 target)
├─ vite.config.extendscript.ts  Host build config
├─ tailwind.config.js
└─ tsconfig.json
```

### Architecture notes

- **Panel:** React 18 + Vite + Tailwind CSS, built to a single IIFE bundle for CEP compatibility (no native ES modules in the CEP shell). Calls the host through `rayneToolsDispatch(action, payloadJson)`.
- **Host engine:** TypeScript sources in `src/main` are transpiled to **ES3** by `scripts/build-extendscript.js` and concatenated into a flat `dist/index.jsx` with an explicit ExtendScript global binding. ES3-safe code only (`var`, loops, no `Array.map/filter/forEach`, no `JSON`, no `trim`).
- **Curve math:** `solveTForX` solves `x(t) = time` using Newton-Raphson with bisection fallback, then evaluates `y(t)` — so progress is computed against real time, not the Bézier parameter. X control points are clamped to `[0, 1]` to keep time monotonic; Y supports overshoot in `[-2, 3]`.
- **AE easing mapping:** outgoing influence `x1 × 100`, incoming influence `(1 − x2) × 100`; outgoing/incoming speeds derive from curve slopes, value changes, and interval duration. Spatial properties scale speed by path travel distance (Color Control uses the 0–255 range).
- **Unsupported or expression-driven properties** are collected and reported as warnings during selection inspection and apply.

### Browser preview

Running `npm run dev` and opening the panel in a desktop browser uses the built-in mock bridge in `src/panel/lib/bridge.ts`, including a mock selection, multi-interval READ responses, and apply results — useful for UI work without launching After Effects.

## Validation

The Flow engine was validated against **Adobe After Effects 2026** as well as automated suites:

- **198 / 198** real After Effects headless checks covering native Opacity/Position/Scale/Rotation/effect-slider easing, spatial path-speed semantics, per-side native and bake behavior, hold/step sampling, multi-property and multi-interval READ/apply, interval clamping, and invalid selections/warnings.
- **28 / 28** host-engine contract tests (`npm run test:host`) using an AE-like property mock, including spatial properties, Color Control 255× distance scaling, per-side preservation, and undo grouping.
- **15 / 15** panel math/preset/library tests (`npm run test:panel`) covering solver accuracy, monotonic time, CSS parsing, advanced sampling, preset filtering, CRUD, and import/export/merge.
- **TypeScript** typecheck passes; the production panel and release package build cleanly.

> **Note:** `app.executeCommand(16)` (undo) terminates After Effects in headless `-noui` mode, so undo/redo execution itself is verified through the mock suite and panel browser tests; applied changes are grouped with `beginUndoGroup` / `endUndoGroup`.

## Troubleshooting

- **Extension not listed in After Effects:** make sure `PlayerDebugMode` is enabled for your CSXS version (the installer does this), then fully restart After Effects and check **Window → Extensions → RayneTools 1.1**.
- **Scripts cannot write files or access network:** enable **Allow Scripts to Write Files and Access Network** in After Effects' Scripting & Expressions preferences.
- **READ or Apply is unavailable:** select at least two adjacent keyframes on a supported property. Check the warning chips for expressions or unsupported properties.
- **macOS blocks the installer or Adobe doesn't load the panel:** ensure the extension files landed in `~/Library/Application Support/Adobe/CEP/extensions/com.rayne.raynetools` and that `CSXS/manifest.xml` is inside that folder.
- **Stale panel after rebuilding:** run `npm run package`, reinstall with the release installer, and restart After Effects (or enable CEP debug mode and reload the extension).

## Credits

Built by [zakariaho23](https://github.com/zakariaho23).

## License

No open-source license has been specified for this repository. All rights belong to the author; please contact the repository owner before redistributing or reusing the code.
