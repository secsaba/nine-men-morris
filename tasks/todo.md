# Tasks: Piece Slide / Fly Animations & Mill Highlights

Source spec: `spec/SPEC-animations-mill-highlights.md`
Plan: `tasks/plan.md`

## Task 1: Add pure `getMillsAtNode` helper and unit tests

**Description:** Export `getMillsAtNode(board: readonly Cell[], node: NodeId, player: Player): readonly Mill[]` in `src/engine/rules.ts` returning all completed `Mill` tuples containing `node` occupied by `player`, and delegate `isInMill()` to it. Add unit tests in `tests/rules.test.ts` covering single mills, double mills, non-mill nodes, empty/opponent-occupied nodes, and invalid node indices.

**Acceptance criteria:**
- [x] `getMillsAtNode` returns `[]` for invalid nodes, empty nodes, opponent nodes, and non-mill nodes
- [x] `getMillsAtNode` returns 1 `Mill` for a single mill and 2 `Mill` tuples for a double mill, without mutating `board`
- [x] `isInMill` preserves identical behavior and `src/engine/` stays ≥ 90% line/branch coverage

**Verification:**
- [x] Tests pass: `npx vitest run tests/rules.test.ts`
- [x] Typecheck passes: `npm run typecheck`

**Dependencies:** None

**Files likely touched:**
- `src/engine/rules.ts`
- `tests/rules.test.ts`

**Estimated scope:** Small (2 files)

---

## Task 2: Render newly formed mill highlights, theme tokens, legend item, and DOM tests

**Description:** In `src/ui/renderer.ts`, compute `formedMills` from `game.lastMove` via `getMillsAtNode(game.board, lastMove.to, lastMove.player)` and render a glowing SVG mill-line group (`.mill-highlight-glow` + `.mill-highlight-line` from `mill[0]` to `mill[2]`) beneath stones plus `.mill-stone-halo` rings on participating intersections (handling single and double mills). Add a **Formed mill** legend item (`legend-swatch--mill`) in `mountShell()`. In `src/styles/main.css`, add `--accent-mill` and `--accent-mill-glow` across all 4 themes (`warm-stone`, `dark`, `classic-wood`, `slate`) and the `@media (prefers-color-scheme: dark)` fallback, plus mill highlight & reduced-motion static styles. Add DOM tests in `tests/renderer.test.ts`.

**Acceptance criteria:**
- [x] Forming a single mill renders 1 glowing mill line pair and 3 stone halos; forming a double mill renders 2 mill line pairs and 5 stone halos; non-mill moves, Undo, and New Game clear the highlight
- [x] Mill highlights remain visible during `pendingCapture` and immediately after the follow-up capture until the next non-mill move, and the footer legend includes a **Formed mill** item
- [x] All 4 themes and the dark-mode fallback define `--accent-mill` / `--accent-mill-glow` with ≥ 3:1 contrast against `--bg-board`, and `prefers-reduced-motion: reduce` disables pulse keyframes while keeping static mill highlights visible

**Verification:**
- [x] Tests pass: `npx vitest run tests/renderer.test.ts tests/rules.test.ts`
- [x] Typecheck & lint pass: `npm run typecheck && npm run lint`

**Dependencies:** Task 1

**Files likely touched:**
- `src/ui/renderer.ts`
- `src/styles/main.css`
- `tests/renderer.test.ts`

**Estimated scope:** Medium (3 files)

---

## Checkpoint: After Tasks 1–2
- [x] All tests pass (`npm test`)
- [x] Typecheck and lint pass (`npm run typecheck && npm run lint`)
- [x] Newly formed single and double mills render and clear accurately

---

## Task 3: Implement CSP-safe Slide, Fly, Place, and Capture animations with DOM tests

**Description:** In `src/ui/renderer.ts`, track `historyLength` on `AppShell.lastArena` and implement `detectMoveTransition()` so animations fire only on genuine forward moves (`place`, `slide`, `fly`, `capture`) and never on selection, `isMachineThinking`, theme/control changes, Undo, or New Game. Wrap each stone + shine in `<g class="stone-visual">` and add a top-level `<g class="animation-layer" aria-hidden="true">` for moving stones (WAAPI `Element.animate` glide ~220ms for Slide; lift-and-glide ~320ms with mid-flight scale + elevated shadow for Fly) and capture fade-out ghosts (~220ms CSS animation). Guard `Element.animate` and `window.matchMedia('(prefers-reduced-motion: reduce)')` so headless environments and reduced-motion users degrade cleanly without inline `style=` attributes. Add CSS keyframes and reduced-motion rules in `src/styles/main.css` and comprehensive DOM tests in `tests/renderer.test.ts`.

**Acceptance criteria:**
- [x] Forward `place`, `move` (slide), `fly`, and `capture` transitions (for both Human and Machine) trigger the corresponding CSS/WAAPI animation with zero inline `style=` attributes
- [x] Selection changes, `isMachineThinking` toggles, theme/difficulty/first-player changes, Undo, and New Game do not trigger move animations, and keyboard Tab order / focus restoration are unaffected
- [x] With `prefers-reduced-motion: reduce` or missing `Element.animate`, motion animations are skipped cleanly and destination stones remain immediately visible

**Verification:**
- [x] Tests pass: `npx vitest run tests/renderer.test.ts tests/controller.test.ts`
- [x] Typecheck, lint & build pass: `npm run typecheck && npm run lint && npm run build`

**Dependencies:** Task 2

**Files likely touched:**
- `src/ui/renderer.ts`
- `src/styles/main.css`
- `tests/renderer.test.ts`

**Estimated scope:** Medium (3 files)

---

## Task 4: Fold changes into `SPEC.md`, close delta spec, update backlog, and run final checks

**Description:** Update `SPEC.md` to document piece slide/fly/place/capture animations and newly formed mill highlights, set `spec/SPEC-animations-mill-highlights.md` header to `Status: implemented`, check off **Piece Slide / Fly Animations & Mill Highlights** in `spec/BACKLOG.md` with a link to `spec/SPEC-animations-mill-highlights.md`, and run the full verification suite.

**Acceptance criteria:**
- [ ] `SPEC.md` reflects the shipped piece animations and mill highlights
- [ ] `spec/SPEC-animations-mill-highlights.md` has `Status: implemented` and `spec/BACKLOG.md` checks off the item linking to it
- [ ] Full suite passes with ≥ 90% line/branch coverage on `src/engine/`, unchanged `vite.config.ts` CSP, and zero runtime dependencies

**Verification:**
- [ ] Full verification: `npm run typecheck && npm run lint && npm test -- --coverage && npm run build`
- [ ] Diff check: `git status` and `git diff --stat` confirm only expected files changed

**Dependencies:** Task 3

**Files likely touched:**
- `SPEC.md`
- `spec/SPEC-animations-mill-highlights.md`
- `spec/BACKLOG.md`

**Estimated scope:** Small (3 files)

---

## Checkpoint: Complete
- [ ] All acceptance criteria in `spec/SPEC-animations-mill-highlights.md` satisfied
- [ ] `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` all pass
- [ ] Visual check across themes and `prefers-reduced-motion: reduce`
- [ ] Ready for human review
