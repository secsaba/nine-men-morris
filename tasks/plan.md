# Implementation Plan: Board Coordinate Labels

Source spec: [`spec/SPEC-board-coordinates.md`](../spec/SPEC-board-coordinates.md)

## Overview

Add `a–g` (bottom edge) and `1–7` (left edge) algebraic coordinate labels to the **Nine Men's Morris** SVG board, visible by default with a persistent, keyboard-accessible **Coords** toggle button in the top bar. Pure axis geometry constants live in `src/engine/board.ts`, preference persistence lives in `src/ui/coordinates.ts`, `GameController` manages `showCoordinates` without side effects, and `src/ui/renderer.ts`, `src/ui/controls.ts`, `src/styles/main.css`, and `src/main.ts` render and toggle the coordinate layer in place without rebuilding the board arena or violating the strict production CSP.

## Architecture Decisions

- **Single source of truth for axis geometry (`src/engine/board.ts`)**: Export `FILE_LABELS` (`a`–`g`), `RANK_LABELS` (`7`–`1`), and `GRID_AXIS_COORDS` (`[60, 140, 220, 300, 380, 460, 540]`) derived from `GRID_OFFSET` and `GRID_STEP` so visual labels can never drift from `NODE_COORDS` or `NODE_LABELS`.
- **Dedicated persistence module (`src/ui/coordinates.ts`)**: Mirror `src/ui/theme.ts` and `src/ui/sound.ts` with `COORDINATES_STORAGE_KEY = 'nine-men-morris:show-coordinates'`, `DEFAULT_SHOW_COORDINATES = true`, `resolveInitialShowCoordinates()`, and `saveShowCoordinates(show)`, guarding all `window`/`localStorage` access.
- **Zero-shift placement inside existing `600×600` viewBox**: Place rank labels (`7`–`1`) at `x = 16`, `y = GRID_AXIS_COORDS[row]` and file labels (`a`–`g`) at `x = GRID_AXIS_COORDS[col]`, `y = 584` inside `<g class="board-coords" aria-hidden="true">`. Outer focus rings (`r = 29`) stay within `31..569`, leaving clean visual clearance with zero overlap and zero layout shift when toggled.
- **In-place CSS visibility toggle (`data-coords`)**: Keep `showCoordinates` out of `isSameArena(...)` and update `shell.arena.setAttribute('data-coords', view.showCoordinates ? 'visible' : 'hidden')` in place inside `renderApp`, hiding `.board-coords` via `.arena[data-coords='hidden'] .board-coords { display: none; }`. Toggling never rebuilds `.arena`, never replays piece animations, never disrupts board focus, and uses zero inline `style=` attributes.
- **Accessible top-bar toggle (`src/ui/controls.ts`)**: Render a compact `.coords-btn` (`type="button"`, `data-action="toggle-coords"`, `aria-pressed`, stable `aria-label="Show board coordinates"`) with a crisp inline SVG icon and `Coords` label, styled with existing theme tokens across all 4 themes and the OS dark-mode fallback.

## Dependency Graph

```text
src/engine/board.ts (FILE_LABELS, RANK_LABELS, GRID_AXIS_COORDS)
    │
    ├──► tests/board.test.ts
    │
    └──► src/ui/coordinates.ts (resolveInitialShowCoordinates, saveShowCoordinates)
             │
             ├──► tests/coordinates.test.ts
             │
             └──► src/ui/controller.ts (showCoordinates, toggleCoordinates)
                      │
                      ├──► tests/controller.test.ts
                      │
                      └──► src/ui/controls.ts + src/ui/renderer.ts + src/styles/main.css + src/main.ts
                               │
                               └──► tests/renderer.test.ts (SVG labels, toggle button, in-place visibility, persistence)
```

## Task List

### Phase 1: Pure Axis Metadata, Persistence & Controller State
- [x] Task 1: Export pure coordinate axis constants (`FILE_LABELS`, `RANK_LABELS`, `GRID_AXIS_COORDS`) in `src/engine/board.ts` with alignment tests
- [x] Task 2: Add coordinate preference persistence (`src/ui/coordinates.ts`) and `showCoordinates` / `toggleCoordinates()` in `GameController` (`src/ui/controller.ts`) with unit tests

### Checkpoint: Phase 1
- [x] `npm test`, `npm run typecheck`, and `npm run lint` pass
- [x] `src/engine/` remains 100% pure/DOM-free with ≥ 90% line/branch coverage
- [x] Axis alignment, `localStorage` fallback/persistence, and controller toggle behavior are verified

### Phase 2: SVG Coordinate Labels, Top-Bar Toggle & Styling
- [ ] Task 3: Render `.board-coords` SVG labels, add top-bar `Coords` toggle button, wire `data-coords` in-place visibility and `bootstrap()` persistence, add theme-tokenized styles (`src/ui/controls.ts`, `src/ui/renderer.ts`, `src/styles/main.css`, `src/main.ts`), and add DOM tests

### Checkpoint: Phase 2
- [ ] `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` pass
- [ ] Zero inline `style=` attributes; toggling coordinates updates in place without re-rendering `.arena`, replaying animations, playing sounds, or disrupting focus

### Phase 3: Spec Closure & Final Verification
- [ ] Task 4: Fold changes into `SPEC.md`, mark `spec/SPEC-board-coordinates.md` implemented, update `spec/BACKLOG.md`, and run full verification

### Checkpoint: Complete
- [ ] All acceptance criteria in `spec/SPEC-board-coordinates.md` satisfied
- [ ] `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` pass cleanly
- [ ] Ready for human review

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Coordinate labels overlap outer stones, halos, or focus rings (`31..569`) | Med | Position labels at `x = 16` (ranks) and `y = 584` (files) with `font-size: 13px`, leaving ~15px clearance from the `r = 29` focus ring and ~16px from the SVG edge; verify coordinates in DOM tests. |
| Toggling coordinates rebuilds `.arena`, disrupting keyboard focus or replaying animations | Med | Exclude `showCoordinates` from `isSameArena(...)` and toggle `data-coords` on `shell.arena` in place via CSS; assert in `tests/renderer.test.ts` that `.board-svg` node identity and focus are preserved. |
| Inline `style=` attribute used for show/hide violates production CSP | High | Use `data-coords="visible" | "hidden"` attribute + CSS rule in `src/styles/main.css`; verify zero `style=` attributes in `tests/renderer.test.ts`. |
| Label contrast falls below WCAG AA on one of the 4 themes | Low | Use existing WCAG-verified `--text-secondary` token against `--bg-board` across all 4 themes + OS dark-mode fallback. |

## Open Questions

None — all design decisions were confirmed in [`spec/SPEC-board-coordinates.md`](../spec/SPEC-board-coordinates.md).
