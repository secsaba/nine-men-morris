# Tasks: Board Coordinate Labels

Source spec: `spec/SPEC-board-coordinates.md`
Plan: `tasks/plan.md`

## Task 1: Export pure coordinate axis constants in `src/engine/board.ts` with alignment tests

**Description:** In `src/engine/board.ts`, export `FILE_LABELS` (`['a', 'b', 'c', 'd', 'e', 'f', 'g']`), `RANK_LABELS` (`['7', '6', '5', '4', '3', '2', '1']`), and `GRID_AXIS_COORDS` (derived from `GRID_OFFSET` and `GRID_STEP` for indices `0..6`, yielding `[60, 140, 220, 300, 380, 460, 540]`). Add unit tests in `tests/board.test.ts` confirming that `FILE_LABELS`, `RANK_LABELS`, and `GRID_AXIS_COORDS` each have length 7 and that every node's `NODE_LABELS[node]` matches `${FILE_LABELS[col]}${RANK_LABELS[row]}` for the exact `(col, row)` corresponding to `NODE_COORDS[node]`.

**Acceptance criteria:**
- [x] `FILE_LABELS`, `RANK_LABELS`, and `GRID_AXIS_COORDS` are exported as immutable `readonly` constants from `src/engine/board.ts`
- [x] Unit tests verify 100% alignment between `FILE_LABELS`/`RANK_LABELS`/`GRID_AXIS_COORDS` and all 24 entries of `NODE_LABELS`/`NODE_COORDS`
- [x] `src/engine/` remains 100% pure, immutable, DOM-free, and ≥ 90% line/branch covered

**Verification:**
- [x] Tests pass: `npx vitest run tests/board.test.ts`
- [x] Typecheck & lint pass: `npm run typecheck && npm run lint`

**Dependencies:** None

**Files likely touched:**
- `src/engine/board.ts`
- `tests/board.test.ts`

**Estimated scope:** Small (2 files)

---

## Task 2: Add coordinate preference persistence and `GameController` integration with unit tests

**Description:** Create `src/ui/coordinates.ts` exporting `DEFAULT_SHOW_COORDINATES = true`, `COORDINATES_STORAGE_KEY = 'nine-men-morris:show-coordinates'`, `resolveInitialShowCoordinates(): boolean`, and `saveShowCoordinates(show: boolean): void`, with full try/catch and `window`/`localStorage` guards (defaulting to `true` when missing, throwing, or unrecognized). Add unit tests in `tests/coordinates.test.ts`. Extend `ControllerOptions` in `src/ui/controller.ts` with `initialShowCoordinates?: boolean` (default `true`), add `toggleCoordinates(): boolean` on `GameController` (toggling state, triggering render, emitting zero board sounds, and preserving game/history/undo/selection/activeHint), and extend `ViewState` in `src/ui/renderer.ts` with `showCoordinates: boolean`. Add unit tests in `tests/controller.test.ts` and update `makeView` in `tests/renderer.test.ts`.

**Acceptance criteria:**
- [ ] `resolveInitialShowCoordinates()` returns `true` by default, parses `'true'`/`'false'`, and safely returns `true` on missing, invalid, or throwing `localStorage`
- [ ] `saveShowCoordinates()` persists `'true'`/`'false'` under `nine-men-morris:show-coordinates` and ignores storage errors
- [ ] `GameController` exposes `showCoordinates` in `ViewState` and `toggleCoordinates(): boolean`, without playing sounds or altering game/history/undo/selection/hint state

**Verification:**
- [ ] Tests pass: `npx vitest run tests/coordinates.test.ts tests/controller.test.ts tests/board.test.ts`
- [ ] Typecheck & lint pass: `npm run typecheck && npm run lint`

**Dependencies:** Task 1

**Files likely touched:**
- `src/ui/coordinates.ts` (new)
- `src/ui/controller.ts`
- `src/ui/renderer.ts` (extend `ViewState`)
- `tests/coordinates.test.ts` (new)
- `tests/controller.test.ts`
- `tests/renderer.test.ts` (update `makeView` helper)

**Estimated scope:** Medium (6 files)

---

## Checkpoint: Phase 1 (After Tasks 1–2)
- [ ] `npm test`, `npm run typecheck`, and `npm run lint` pass
- [ ] Pure engine axis metadata, `localStorage` persistence, and controller toggle behavior are verified

---

## Task 3: Render SVG board coordinate labels, add top-bar toggle, wire persistence, style, and add DOM tests

**Description:**
1. In `src/ui/controls.ts`, add `onToggleCoordinates` to `TopBarCallbacks`, `showCoordinates` to `TopBarState`, and `coordsButton` to `TopBarRefs`. Render a compact, keyboard-accessible `.coords-btn` (`type="button"`, `data-action="toggle-coords"`, `aria-pressed={String(state.showCoordinates)}`, `aria-label="Show board coordinates"`) with an inline SVG icon (`aria-hidden="true"`) and `Coords` label in `.controls-group`, updated in `updateTopBar`.
2. In `src/ui/renderer.ts`, add `onToggleCoordinates` to `RendererCallbacks`, pass `showCoordinates` into `updateTopBar`, render `<g class="board-coords" aria-hidden="true">` in `renderBoardSvg` using `RANK_LABELS` (`x = 16`, `y = GRID_AXIS_COORDS[row]`) and `FILE_LABELS` (`x = GRID_AXIS_COORDS[col]`, `y = 584`) inside `viewBox="0 0 600 600"`, and update `shell.arena.setAttribute('data-coords', view.showCoordinates ? 'visible' : 'hidden')` in place without adding `showCoordinates` to `isSameArena(...)`.
3. In `src/main.ts`, wire `resolveInitialShowCoordinates()` and `saveShowCoordinates(...)` into `bootstrap()`.
4. In `src/styles/main.css`, style `.board-coords`, `.board-coord-label`, `.arena[data-coords='hidden'] .board-coords`, and `.coords-btn` (matching `.mute-btn` tokens, active/pressed state, and focus-visible ring across all 4 themes with zero inline `style=` attributes).
5. In `tests/renderer.test.ts`, add DOM tests verifying all 14 labels (`7`–`1` and `a`–`g`) and their exact coordinates, `aria-hidden="true"`, `.coords-btn` attributes and click/keyboard toggling, in-place toggle preserving `.board-svg` identity and board focus without replaying animations, zero inline `style=` attributes, and `bootstrap()` `localStorage` round-trip.

**Acceptance criteria:**
- [ ] Board SVG renders 7 rank labels (`7`–`1` at `x = 16`) and 7 file labels (`a`–`g` at `y = 584`) inside `.board-coords` (`aria-hidden="true"`), aligned with `GRID_AXIS_COORDS` and clear of all stones/halos/hit areas/focus rings
- [ ] Header `Coords` toggle button (`data-action="toggle-coords"`) renders with accurate `aria-pressed` and stable `aria-label="Show board coordinates"`, works via mouse and keyboard, and persists via `bootstrap()`
- [ ] Toggling coordinates updates `data-coords` on `.arena` in place without rebuilding `.board-svg`, replaying animations, playing sounds, or disrupting focus
- [ ] Zero inline `style=` attributes; styles use theme tokens across all 4 themes

**Verification:**
- [ ] Tests pass: `npx vitest run tests/renderer.test.ts tests/controller.test.ts tests/coordinates.test.ts`
- [ ] Typecheck, lint & build pass: `npm run typecheck && npm run lint && npm run build`

**Dependencies:** Task 2

**Files likely touched:**
- `src/ui/controls.ts`
- `src/ui/renderer.ts`
- `src/main.ts`
- `src/styles/main.css`
- `tests/renderer.test.ts`

**Estimated scope:** Medium (5 files)

---

## Checkpoint: Phase 2 (After Task 3)
- [ ] `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` pass
- [ ] SVG coordinate labels, top-bar toggle, persistence, and strict CSP compliance are verified

---

## Task 4: Fold changes into `SPEC.md`, close delta spec, update backlog, and run final verification

**Description:** Update `SPEC.md` to document Board Coordinate Labels (`a–g` / `1–7` edges and persistent `Coords` toggle) and list `src/ui/coordinates.ts` / `tests/coordinates.test.ts` in the project structure; set `spec/SPEC-board-coordinates.md` header to `Status: implemented`; check off **Board Coordinate Labels** in `spec/BACKLOG.md` with a link to `spec/SPEC-board-coordinates.md`; and run the full verification suite.

**Acceptance criteria:**
- [ ] `SPEC.md` accurately documents Board Coordinate Labels and updated file structure
- [ ] `spec/SPEC-board-coordinates.md` has `Status: implemented` and `spec/BACKLOG.md` checks off **Board Coordinate Labels** linking to it
- [ ] `src/engine/` remains pure/DOM-free with ≥ 90% line/branch coverage, `vite.config.ts` CSP is unchanged, and zero runtime dependencies were added

**Verification:**
- [ ] Full verification: `npm run typecheck && npm run lint && npm test -- --coverage && npm run build`
- [ ] Diff check: `git status` and `git diff --stat` confirm only expected files changed

**Dependencies:** Task 3

**Files likely touched:**
- `SPEC.md`
- `spec/SPEC-board-coordinates.md`
- `spec/BACKLOG.md`

**Estimated scope:** Small (3 files)

---

## Checkpoint: Complete
- [ ] All acceptance criteria in `spec/SPEC-board-coordinates.md` satisfied
- [ ] `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` pass cleanly
- [ ] Ready for human review
