# Tasks: Hint & Move Evaluation

Source spec: `spec/SPEC-hint-evaluation.md`
Plan: `tasks/plan.md`

## Task 1: Add pure position evaluation, `computeHint`, and single-move notation with unit tests

**Description:** In `src/engine/ai.ts`, export `PositionEvaluation`, `HintResult`, `scoreToHumanPercent(score)`, `evaluatePosition(state)`, and `computeHint(state, rng?)`. Refactor the internal `searchBestMove` helper to return `{ move, score }` so `chooseAiMove` and `computeHint` share the same alpha-beta iterative-deepening core. Ensure `scoreToHumanPercent` maps `0` → `50`, forced/terminal win/loss (`|score| >= WIN_SCORE - 100`) → `100` / `0`, and non-terminal scores via sigmoid `1 / (1 + Math.exp(-score / 150))` clamped to `[4, 96]`. Ensure `computeHint` runs up to depth 4 within a 350ms budget, handles single-legal-move states cleanly, returns `null` on `gameOver`, and normalizes `evaluation` to the `'human'` perspective. In `src/engine/notation.ts`, export `formatSingleMoveNotation(move)` for `place` (`d7`), `move` (`d7–d6`), and `capture` (`×g4`). Add unit tests in `tests/ai.test.ts` and `tests/notation.test.ts`.

**Acceptance criteria:**
- [x] `scoreToHumanPercent` and `evaluatePosition` return deterministic Human-perspective evaluations (`50` for even/draw, `100`/`0` for terminal/forced wins/losses, monotonic values in `[4, 96]` for non-terminal states)
- [x] `computeHint` returns a legal move and search-backed `PositionEvaluation` across Placing, Moving, Flying, and Pending Capture states within ≤ 350ms, and `null` on `gameOver`
- [x] `formatSingleMoveNotation` accurately formats `place`, `move`, and `capture` moves
- [x] `src/engine/` remains 100% pure, immutable, DOM-free, and ≥ 90% line/branch covered

**Verification:**
- [x] Tests pass: `npx vitest run tests/ai.test.ts tests/notation.test.ts`
- [x] Typecheck & lint pass: `npm run typecheck && npm run lint`

**Dependencies:** None

**Files likely touched:**
- `src/engine/ai.ts`
- `src/engine/notation.ts`
- `tests/ai.test.ts`
- `tests/notation.test.ts`

**Estimated scope:** Medium (4 files)

---

## Task 2: Integrate `evaluation`, `activeHint`, and `requestHint()` into `GameController` with unit tests

**Description:** Update `GameController` in `src/ui/controller.ts` to maintain `evaluation: PositionEvaluation` (initialized via `evaluatePosition` and refreshed on every move, Undo, and New Game) and `activeHint: HintResult | null`. Add `requestHint(): HintResult | null`, guarded to active Human turns, idempotent when a hint is already active for the current turn, clearing `selectedNode`, refining `evaluation = hint.evaluation`, and emitting zero board sound cues. Clear `activeHint` on move, Undo, New Game, and turn change, while preserving it across difficulty/first-player/theme/mute changes. Extend `ViewState` in `src/ui/renderer.ts` with `activeHint`, `canRequestHint`, and `evaluation`. Add unit tests in `tests/controller.test.ts` (and update `ViewState` helpers in `tests/renderer.test.ts` if needed).

**Acceptance criteria:**
- [x] `ViewState.evaluation` updates accurately after initial load, Human moves, Machine moves, Undo, and New Game
- [x] `requestHint()` populates `activeHint`, refines `evaluation` to `source: 'search'` (or `'terminal'`), clears `selectedNode`, and emits zero board sound effects
- [x] `requestHint()` is a no-op returning `null` during Machine turns and `gameOver`, and is idempotent when already active
- [x] `activeHint` clears on Human move/capture, Undo, and New Game, and persists across difficulty, first-player, theme, and mute changes

**Verification:**
- [x] Tests pass: `npx vitest run tests/controller.test.ts tests/ai.test.ts tests/notation.test.ts`
- [x] Typecheck & lint pass: `npm run typecheck && npm run lint`

**Dependencies:** Task 1

**Files likely touched:**
- `src/ui/controller.ts`
- `src/ui/renderer.ts` (extend `ViewState`)
- `tests/controller.test.ts`
- `tests/renderer.test.ts` (update `ViewState` test helper)

**Estimated scope:** Medium (3–4 files)

---

## Checkpoint: Phase 1 (After Tasks 1–2)
- [x] `npm test`, `npm run typecheck`, and `npm run lint` pass
- [x] Pure engine evaluation/hint logic and controller lifecycle are verified

---

## Task 3: Add always-visible, CSP-safe SVG Advantage Bar with DOM tests

**Description:** Mount a compact `.eval-bar` container between `.status-banner` and `.arena` in `mountShell()` (`src/ui/renderer.ts`) and update it in place inside `renderApp()` without triggering `.arena` re-renders. Render the visual bar using an inline `<svg class="eval-bar-svg" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">` with `<rect>` elements for Machine track and Human fill (`width="${humanPercent}"`) plus a 50% center `<line>` tick (zero inline `style=` attributes). Add `role="meter"`, `aria-label="Position advantage"`, `aria-valuemin="0"`, `aria-valuemax="100"`, `aria-valuenow`, and `aria-valuetext`, along with `You` / formatted score readout (`Even`, `You +X.X`, `Machine +X.X`, `You — Winning`, `Machine — Winning`, `You win`, `Machine wins`, `Draw`) / `Machine` labels. Add theme-tokenized `--eval-human`, `--eval-machine`, and `--eval-midline` styles across all 4 themes + OS dark-mode fallback in `src/styles/main.css`. Add DOM tests in `tests/renderer.test.ts`.

**Acceptance criteria:**
- [ ] Advantage Bar renders above `.arena` with accurate `role="meter"` ARIA attributes, SVG `<rect width>` matching `humanPercent`, and formatted score readout
- [ ] Zero inline `style=` attributes exist on the Advantage Bar or its children
- [ ] Updating `evaluation` updates `.eval-bar` in place without re-rendering `.arena` or disturbing board focus

**Verification:**
- [ ] Tests pass: `npx vitest run tests/renderer.test.ts`
- [ ] Typecheck & lint pass: `npm run typecheck && npm run lint`

**Dependencies:** Task 2

**Files likely touched:**
- `src/ui/renderer.ts`
- `src/styles/main.css`
- `tests/renderer.test.ts`

**Estimated scope:** Medium (3 files)

---

## Task 4: Add header Hint button, SVG board hint overlays, status prompt, legend swatch, and bootstrap wiring with DOM tests

**Description:** Add `onRequestHint` to `TopBarCallbacks` / `RendererCallbacks` and `canRequestHint` / `hasActiveHint` to `TopBarState` (`src/ui/controls.ts`, `src/ui/renderer.ts`). Render the keyboard-accessible `.hint-btn` (`data-action="hint"`, `aria-pressed`, `disabled`, inline SVG lightbulb icon + `Hint` label) in `.controls-group` and wire `onRequestHint` in `src/main.ts`. In `src/ui/renderer.ts`, include `activeHint` in `isSameArena(...)`, render a `.hint-layer` SVG overlay for `place` (ring at `to`), `move`/`fly` (dashed `.hint-line` + `.hint-origin` + `.hint-ring`), and `capture` (`.hint-capture-ring` at `target`), display the suggested move notation in `.status-hint` (`Suggested: place at d7`, `Suggested: move d7–d6`, `Suggested: fly d7–g4`, `Suggested: capture ×g4`), and add a **Suggested move** swatch to `.legend`. Add `--accent-hint` / `--accent-hint-soft` tokens across all 4 themes + OS dark-mode fallback and `@media (prefers-reduced-motion: reduce)` guards in `src/styles/main.css`. Add comprehensive DOM tests in `tests/renderer.test.ts`.

**Acceptance criteria:**
- [ ] Header Hint button (`data-action="hint"`) renders with accurate `disabled` and `aria-pressed`, triggers `onRequestHint` via click/keyboard, and is wired in `bootstrap()`
- [ ] Board SVG renders distinct hint overlays for `place`, `move`/`fly`, and `capture` hints without replaying piece motion animations
- [ ] Status banner `.status-hint` displays the formatted suggested move notation when `activeHint` is active, and `.legend` includes the Suggested move swatch
- [ ] Zero inline `style=` attributes; `@media (prefers-reduced-motion: reduce)` suppresses hint pulse animation while keeping static rings/lines visible

**Verification:**
- [ ] Tests pass: `npx vitest run tests/renderer.test.ts tests/controller.test.ts`
- [ ] Typecheck, lint & build pass: `npm run typecheck && npm run lint && npm run build`

**Dependencies:** Task 3

**Files likely touched:**
- `src/ui/controls.ts`
- `src/ui/renderer.ts`
- `src/styles/main.css`
- `src/main.ts`
- `tests/renderer.test.ts`

**Estimated scope:** Medium (5 files)

---

## Checkpoint: Phase 2 (After Tasks 3–4)
- [ ] `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` pass
- [ ] Advantage Bar, Hint button, SVG hint overlays, and strict CSP compliance are verified

---

## Task 5: Fold changes into `SPEC.md`, close delta spec, update backlog, and run final verification

**Description:** Update `SPEC.md` to document the Hint button, suggested-move board/status highlights, and live Advantage Bar; set `spec/SPEC-hint-evaluation.md` header to `Status: implemented`; check off **Hint / Move Evaluation** in `spec/BACKLOG.md` with a link to `spec/SPEC-hint-evaluation.md`; and run the full verification suite.

**Acceptance criteria:**
- [ ] `SPEC.md` accurately documents the shipped Hint & Move Evaluation feature
- [ ] `spec/SPEC-hint-evaluation.md` has `Status: implemented` and `spec/BACKLOG.md` checks off **Hint / Move Evaluation** linking to it
- [ ] `src/engine/` remains pure/DOM-free with ≥ 90% line/branch coverage, `vite.config.ts` CSP is unchanged, and zero runtime dependencies were added

**Verification:**
- [ ] Full verification: `npm run typecheck && npm run lint && npm test -- --coverage && npm run build`
- [ ] Diff check: `git status` and `git diff --stat` confirm only expected files changed

**Dependencies:** Task 4

**Files likely touched:**
- `SPEC.md`
- `spec/SPEC-hint-evaluation.md`
- `spec/BACKLOG.md`

**Estimated scope:** Small (3 files)

---

## Checkpoint: Complete
- [ ] All acceptance criteria in `spec/SPEC-hint-evaluation.md` satisfied
- [ ] `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` pass cleanly
- [ ] Ready for human review
