# Implementation Plan: Hint & Move Evaluation

Source spec: [`spec/SPEC-hint-evaluation.md`](../spec/SPEC-hint-evaluation.md)

## Overview

Add an on-demand **Hint** (suggested move board highlight + algebraic status prompt) and an always-visible, live-updating **Advantage Bar** to **Nine Men's Morris**. Evaluation and hint search live purely in `src/engine/ai.ts` and `src/engine/notation.ts`, `GameController` manages evaluation updates and hint lifecycle without spurious sounds, and `src/ui/controls.ts`, `src/ui/renderer.ts`, and `src/styles/main.css` render a strict-CSP-compliant SVG Advantage Bar and themed hint overlays without inline `style=` attributes.

## Architecture Decisions

- **Shared minimax core (`searchBestMoveWithScore`)**: Refactor `searchBestMove` in `src/engine/ai.ts` to return `{ move, score }` internally so `chooseAiMove` and `computeHint` share the exact same alpha-beta iterative-deepening engine without duplicating search logic.
- **Human-perspective normalization & smooth sigmoid**: `PositionEvaluation` always normalizes `score` and `humanPercent` (`0–100`) to the Human perspective (`50` = even/draw, `100`/`0` = terminal or forced win/loss, non-terminal sigmoid `1 / (1 + Math.exp(-score / 150))` clamped to `[4, 96]`).
- **Fast static evaluation + search refinement**: `GameController` refreshes `evaluation` after every move, Undo, and New Game using fast `evaluatePosition(game)` (zero lag), and refines it with the deeper depth-4 search score whenever `requestHint()` runs.
- **Difficulty-independent Hint strength**: `computeHint` always runs up to depth 4 within a 350ms budget regardless of the selected Machine difficulty so beginners on Easy still receive strong tactical suggestions.
- **Strict-CSP Advantage Bar via inline SVG**: Because `vite.config.ts` enforces `"style-src 'self'"`, the Advantage Bar uses `<svg viewBox="0 0 100 8" preserveAspectRatio="none">` with `<rect width="${humanPercent}">` geometry attributes—zero inline `style=` attributes, pixel-consistent across browsers, and updated in place without re-rendering `.arena`.
- **Distinct hint visual language**: Introduce `--accent-hint` / `--accent-hint-soft` (violet/purple family, distinct from legal green, selection amber, capture red, machine-move blue, and mill gold) plus `--eval-human` / `--eval-machine` / `--eval-midline` across all 4 themes and the `@media (prefers-color-scheme: dark)` pre-bootstrap fallback.

## Dependency Graph

```text
src/engine/ai.ts + src/engine/notation.ts (evaluatePosition, computeHint, formatSingleMoveNotation)
    │
    ├──► tests/ai.test.ts + tests/notation.test.ts
    │
    └──► src/ui/controller.ts (evaluation, activeHint, canRequestHint, requestHint)
             │
             ├──► tests/controller.test.ts
             │
             ├──► src/ui/renderer.ts + src/styles/main.css (CSP-safe Advantage Bar, in-place updates)
             │
             └──► src/ui/controls.ts + src/ui/renderer.ts + src/main.ts (Hint button, board overlays, status text)
                      │
                      └──► tests/renderer.test.ts (Advantage Bar meter, Hint button, SVG overlays, focus/animation safety)
```

## Task List

### Phase 1: Pure Engine & Controller State
- [x] Task 1: Add pure position evaluation, `computeHint`, and single-move notation (`src/engine/ai.ts`, `src/engine/notation.ts`) with unit tests
- [ ] Task 2: Integrate `evaluation`, `activeHint`, and `requestHint()` into `GameController` (`src/ui/controller.ts`) with unit tests

### Checkpoint: Phase 1
- [ ] `npm test`, `npm run typecheck`, and `npm run lint` pass
- [ ] `src/engine/` remains 100% pure/DOM-free with ≥ 90% line/branch coverage
- [ ] Evaluation normalization, hint search bounds, notation formatting, and controller lifecycle are verified

### Phase 2: Advantage Bar & Hint UI
- [ ] Task 3: Add always-visible, CSP-safe SVG Advantage Bar (`src/ui/renderer.ts`, `src/styles/main.css`) with DOM tests
- [ ] Task 4: Add header Hint button, SVG board hint overlays, status prompt, legend swatch, and bootstrap wiring (`src/ui/controls.ts`, `src/ui/renderer.ts`, `src/styles/main.css`, `src/main.ts`) with DOM tests

### Checkpoint: Phase 2
- [ ] `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` pass
- [ ] Zero inline `style=` attributes; board focus and piece motion animations are unaffected by Hint or Advantage Bar updates

### Phase 3: Spec Closure & Final Verification
- [ ] Task 5: Fold changes into `SPEC.md`, mark `spec/SPEC-hint-evaluation.md` implemented, update `spec/BACKLOG.md`, and run full verification

### Checkpoint: Complete
- [ ] All acceptance criteria in `spec/SPEC-hint-evaluation.md` satisfied
- [ ] `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` pass cleanly
- [ ] Ready for human review

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Inline `style=` attribute used for Advantage Bar fill width violates production CSP | High | Render the meter bar using `<svg viewBox="0 0 100 8">` `<rect width="...">` geometry attributes; verify zero `style=` attributes in `tests/renderer.test.ts`. |
| Hint overlay triggers full board re-render that replays piece motion animations | Med | Include `activeHint` in `isSameArena(...)` while `detectMoveTransition` compares `lastMove` / `historyLength`, ensuring piece animations never replay on Hint toggle. |
| Updating Advantage Bar re-renders `.arena` and disrupts keyboard focus | Med | Mount `.eval-bar` in `mountShell` and update `<rect width>`, readout text, and `aria-valuenow` in place inside `renderApp`, verified by DOM tests. |
| Hint search blocks UI on complex flying/moving positions | Med | Cap `computeHint` at depth 4 and a 350ms deadline; make repeated clicks while `activeHint` is already active a no-op. |
| Hint colors clash with existing highlight rings in one of the 4 themes | Low | Tokenize `--accent-hint` / `--accent-hint-soft` in a distinct violet hue across all 4 themes + OS dark-mode fallback with WCAG AA contrast. |

## Open Questions

None — all design decisions were confirmed in [`spec/SPEC-hint-evaluation.md`](../spec/SPEC-hint-evaluation.md).
