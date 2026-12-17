# Spec Delta: Board Coordinate Labels

Status: implemented

## Objective

Add optional `a–g` (file) and `1–7` (rank) algebraic coordinate labels along the left and bottom edges of the **Nine Men's Morris** SVG board, with a persistent toggle control in the top bar, implementing the **Board Coordinate Labels** item from [`spec/BACKLOG.md`](BACKLOG.md).

Move History entries (`d7`, `d7–d6`, `d7–d6 ×g4`) and Hint prompts (`Suggested: move d7–d6`) already use algebraic coordinates, and every board intersection exposes its coordinate via `aria-label`. Showing crisp visual coordinate labels on the board edges by default — while letting players hide them for a purely minimalist board — bridges notation and visual play at a glance.

## Current Behavior

See [`SPEC.md`](../SPEC.md) (_Core User Experience & Functional Requirements → Simple, Aesthetic Visuals & Board Clarity_):

- `src/engine/board.ts` defines the 24-node layout on a 7×7 grid (`col` `0..6` → `a..g`, `row` `0..6` → `7..1`) with `GRID_STEP = 80`, `GRID_OFFSET = 60`, `NODE_LABELS` (`a1`..`g7`), and `NODE_COORDS` in a `600×600` SVG `viewBox` (`60..540`).
- `renderBoardSvg` in `src/ui/renderer.ts` renders board lines, mill highlights, machine move markers, intersections/pieces, and hint overlays inside `viewBox="0 0 600 600"`, with no visual coordinate labels.
- The header `.controls-group` in `src/ui/controls.ts` exposes Difficulty, First player, Theme, Sound/Muted, Hint, Undo, and New Game controls.
- User preferences (`theme` in `src/ui/theme.ts`, `isMuted` in `src/ui/sound.ts`) are persisted in `localStorage` under the `nine-men-morris:*` namespace and wired through `src/main.ts` and `GameController` (`src/ui/controller.ts`).
- `src/engine/` is 100% pure, immutable, and DOM-free (≥ 90% line/branch coverage).

## New Behavior

1. **Pure Axis Metadata (`src/engine/board.ts`)**
   - Export pure, immutable coordinate axis constants derived from the same `GRID_OFFSET` / `GRID_STEP` geometry used by `NODE_COORDS`:
     - `FILE_LABELS: readonly string[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g']` (left-to-right, columns `0..6`).
     - `RANK_LABELS: readonly string[] = ['7', '6', '5', '4', '3', '2', '1']` (top-to-bottom, rows `0..6`).
     - `GRID_AXIS_COORDS: readonly number[]` (`[60, 140, 220, 300, 380, 460, 540]`) mapping each file/rank index to its exact SVG axis coordinate.
   - Keep `src/engine/board.ts` 100% pure and DOM-free, and add unit tests in `tests/board.test.ts` verifying every `NODE_LABELS[node]` matches `${FILE_LABELS[col]}${RANK_LABELS[row]}` at `NODE_COORDS[node]`.

2. **Coordinate Visibility Preference & Persistence (`src/ui/coordinates.ts`)**
   - Store the visibility preference in `localStorage` under `COORDINATES_STORAGE_KEY = 'nine-men-morris:show-coordinates'` (`'true'` | `'false'`).
   - Default to **visible** (`DEFAULT_SHOW_COORDINATES = true`) for first-time visitors or when `localStorage` is unavailable, throws, or contains an unrecognized value.
   - Export safe, guarded helpers: `resolveInitialShowCoordinates(): boolean` and `saveShowCoordinates(show: boolean): void`.

3. **SVG Board Coordinate Labels (`src/ui/renderer.ts`, `src/styles/main.css`)**
   - Render a non-interactive SVG `<g class="board-coords" aria-hidden="true">` layer inside `.board-svg` (keeping `viewBox="0 0 600 600"` unchanged so toggling causes zero layout shift):
     - **Left edge (ranks `7` down to `1`)**: 7 `<text class="board-coord-label board-coord-label--rank">` elements centered at `x = 16`, `y = GRID_AXIS_COORDS[row]`.
     - **Bottom edge (files `a` through `g`)**: 7 `<text class="board-coord-label board-coord-label--file">` elements centered at `x = GRID_AXIS_COORDS[col]`, `y = 584`.
   - Geometry stays clear of all outer stones (`r = 20`), halos (`r = 26`), hit areas (`r = 28`), and focus rings (`r = 29`, outer bounds `31..569`), with `pointer-events: none` and `user-select: none`.
   - Mark the coordinate layer `aria-hidden="true"` so screen readers do not read redundant axis text (every intersection button already announces `"Intersection d7, ..."`).
   - Control visibility in place via a data attribute on the arena/board container (e.g. `data-coords="visible" | "hidden"` on `shell.arena`, hidden via CSS `.arena[data-coords='hidden'] .board-coords { display: none; }`) rather than rebuilding the board SVG. Toggling coordinates therefore:
     - Does **not** re-render the board arena (`isSameArena` remains true).
     - Does **not** replay piece motion animations.
     - Does **not** disrupt keyboard focus on board intersections or top-bar controls.
   - Style `.board-coord-label` with existing theme tokens (`--text-secondary`, tabular/geometric sans-serif, `font-weight: 600`, `font-size: 13px`) so labels meet WCAG AA contrast against `--bg-board` across all 4 themes (`warm-stone`, `dark`, `classic-wood`, `slate`) and remain legible at both desktop and mobile viewport sizes. Zero inline `style=` attributes.

4. **Controller & Top-Bar Toggle (`src/ui/controller.ts`, `src/ui/controls.ts`, `src/main.ts`)**
   - Extend `ControllerOptions` with optional `initialShowCoordinates?: boolean` (defaulting to `true`).
   - Add `showCoordinates: boolean` to `ViewState` and `TopBarState`, `onToggleCoordinates: () => void` to `RendererCallbacks` and `TopBarCallbacks`, and `toggleCoordinates(): boolean` to `GameController`.
   - Toggling coordinates must **not** play sound effects, alter game/history/undo state, or clear an active hint or selection.
   - Add a compact, keyboard-accessible toggle button in `.controls-group` (alongside the Sound/Muted toggle):
     - `type="button"`, `data-action="toggle-coords"`, `aria-pressed={String(state.showCoordinates)}`.
     - Stable `aria-label="Show board coordinates"` paired with `aria-pressed` (per WAI-ARIA APG toggle-button guidance).
     - Concise visible label (`Coords`) with a crisp inline SVG grid/axis icon (`aria-hidden="true"`), styled consistently with `.mute-btn` across all 4 themes with visible focus ring and active/pressed state styling.
   - Wire `resolveInitialShowCoordinates()` and `saveShowCoordinates(...)` in `src/main.ts` alongside theme and mute persistence.

## Success Criteria

1. `src/engine/board.ts` exports `FILE_LABELS`, `RANK_LABELS`, and `GRID_AXIS_COORDS`, and unit tests confirm 100% alignment with `NODE_LABELS` and `NODE_COORDS` while keeping `src/engine/` ≥ 90% line/branch covered and DOM-free.
2. First-time visitors see `7`–`1` along the left edge and `a`–`g` along the bottom edge of the SVG board (`showCoordinates === true`); toggling persists to `localStorage` (`nine-men-morris:show-coordinates`) and restores on reload; missing or throwing `localStorage` degrades cleanly to `true`.
3. Coordinate labels render inside `.board-coords` with `aria-hidden="true"`, do not overlap outer stones, halos, hit targets, or focus rings, and maintain WCAG AA contrast across all 4 themes (`warm-stone`, `dark`, `classic-wood`, `slate`).
4. The header toggle button renders with `data-action="toggle-coords"`, accurate `aria-pressed`, stable `aria-label="Show board coordinates"`, works via mouse and keyboard (`Enter`/`Space`), and toggles coordinate visibility in place without re-rendering the board arena, replaying animations, playing sounds, or disrupting focus.
5. **Architecture, CSP & Quality Non-Regression**:
   - `src/engine/` remains 100% pure/DOM-free with ≥ 90% line/branch coverage.
   - Zero inline `style=` attributes or inline `<script>` tags; `vite.config.ts` production `<meta>` CSP is unchanged.
   - Zero runtime npm dependencies.
   - `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` all pass cleanly.

## Boundaries

Inherits all boundaries from [`SPEC.md`](../SPEC.md), with the following deltas:

- **Always**:
  - Derive SVG label positions from `src/engine/board.ts` axis constants so visual labels can never drift from `NODE_LABELS` or algebraic move notation.
  - Guard `window` and `localStorage` access in `src/ui/coordinates.ts` so headless/Node/`happy-dom` tests never throw.
  - Keep all coordinate label and toggle button styles tokenized in `src/styles/main.css` with zero inline `style=` attributes.
- **Ask first**:
  - Adding coordinate labels to all four edges or changing the `600×600` SVG `viewBox`.
  - Adding per-intersection coordinate tooltips or hover overlays.
  - Adding any runtime npm dependency.
- **Never**:
  - Weakening the production `<meta>` CSP in `vite.config.ts`.
  - Mutating `GameState` or storing UI display preferences in `src/engine/types.ts`.
  - Triggering board sound effects or replaying piece animations when toggling coordinate visibility.

## Open Questions

None blocking — default visibility (`true`), placement (left `7–1` and bottom `a–g` edges within the existing `600×600` viewBox), `localStorage` persistence (`nine-men-morris:show-coordinates`), and in-place CSS visibility toggling are locked in.
