# Task List: Nine Men's Morris — V1

## Task 1: Project scaffold with Nix flake, TypeScript, Vite, Vitest, and ESLint

**Description:** Initialize the repository with a reproducible `flake.nix` (`devShell` with Node.js 22 LTS), `package.json`, strict `tsconfig.json`, `vite.config.ts` (`base: './'`), `vitest.config.ts`, `eslint.config.js`, `.gitignore`, and a minimal `index.html` + `src/main.ts` so all build/test/lint commands work from the start.

**Acceptance criteria:**
- [x] `flake.nix` defines a valid `devShells` entry with `nodejs_22` for `x86_64-linux`, `aarch64-linux`, `x86_64-darwin`, and `aarch64-darwin`.
- [x] `npm run typecheck`, `npm run lint`, `npm test` (with a smoke test or `--passWithNoTests`), and `npm run build` all succeed.
- [x] `vite.config.ts` sets `base: './'` and `dist/index.html` references relative asset paths.

**Verification:**
- [x] Tests pass: `npm test`
- [x] Build succeeds: `npm run typecheck && npm run lint && npm run build`
- [x] Manual check: Inspect `flake.nix` and `dist/index.html` for relative paths.

**Dependencies:** None

**Files likely touched:**
- `flake.nix`
- `package.json`
- `tsconfig.json`
- `vite.config.ts`
- `vitest.config.ts`
- `eslint.config.js`
- `.gitignore`
- `index.html`
- `src/main.ts`

**Estimated scope:** Medium (scaffold config files)

---

## Task 2: 24-node board topology, mill definitions, and immutable game types

**Description:** Define the core immutable TypeScript types (`Player`, `Phase`, `Difficulty`, `Move`, `LastMove`, `GameState`) and the 24-node Nine Men's Morris graph (`ADJACENCY`, `MILLS`, `MILLS_BY_NODE`, `NODE_COORDS`, `BOARD_SEGMENTS`), verified by topology unit tests.

**Acceptance criteria:**
- [x] `src/engine/board.ts` defines all 24 nodes (`0..23`), symmetric adjacency lists, all 16 mill lines of length 3, and normalized SVG coordinates.
- [x] `src/engine/types.ts` defines strict immutable types with zero DOM dependencies.
- [x] `tests/board.test.ts` verifies graph symmetry, connectivity, 16 unique mills, and that every node belongs to exactly 2 mills.

**Verification:**
- [x] Tests pass: `npm test -- tests/board.test.ts`
- [x] Build succeeds: `npm run typecheck && npm run build`
- [x] Manual check: Verify `src/engine/` imports nothing from DOM/browser APIs.

**Dependencies:** Task 1

**Files likely touched:**
- `src/engine/types.ts`
- `src/engine/board.ts`
- `tests/board.test.ts`

**Estimated scope:** Small (3 files)

---

## Checkpoint: After Tasks 1–2
- [ ] All tests pass (`npm test`)
- [ ] Typecheck, lint, and build succeed cleanly
- [ ] Foundation types and board graph match standard Nine Men's Morris topology

---

## Task 3: Placement phase, mill detection, and protected-mill capture rules

**Description:** Implement `createInitialState`, placement move validation and application, mill detection (`formsMill`, `isInMill`), legal capture target queries (`getCapturableNodes`), and capture execution — including the rule that pieces in a mill cannot be captured unless all opponent pieces are in mills.

**Acceptance criteria:**
- [x] Players alternate placing 9 pieces each; placing on an occupied node is rejected.
- [x] Forming a mill sets `pendingCapture = true` and keeps `currentPlayer` active until a valid opponent piece is removed.
- [x] `getCapturableNodes` excludes opponent pieces in a mill unless *every* opponent piece on the board is in a mill.
- [x] After all 18 pieces are placed (and any final placement capture resolves), `phase` transitions to `'moving'`.

**Verification:**
- [x] Tests pass: `npm test -- tests/rules.test.ts`
- [x] Build succeeds: `npm run typecheck && npm run lint`
- [x] Manual check: Review test cases covering double-mill placement and all-in-mill capture fallback.

**Dependencies:** Task 2

**Files likely touched:**
- `src/engine/rules.ts`
- `tests/rules.test.ts`

**Estimated scope:** Small (2 files)

---

## Task 4: Movement phase, Flying at 3 pieces, legal destinations, win and draw detection

**Description:** Extend `src/engine/rules.ts` with `getLegalDestinations(state, from)`, slide/fly move execution, `getAllLegalMoves(state)`, win detection (opponent reduced to 2 pieces post-placement or opponent has zero legal moves), and draw detection (threefold position repetition and 50 consecutive half-moves without a capture).

**Acceptance criteria:**
- [ ] `getLegalDestinations` returns adjacent empty nodes when the player has > 3 pieces and *all* empty nodes when the player has exactly 3 pieces (Flying).
- [ ] Sliding/flying into a mill triggers `pendingCapture = true`; moving out of a mill and back in on a later turn triggers a new capture.
- [ ] Game ends with the correct winner when a player drops to 2 pieces (after placement) or has no legal moves at the start of their turn (including immediately upon entering `'moving'`).
- [ ] Game ends in a draw on threefold repetition or 50 half-moves without a capture in `'moving'` phase.

**Verification:**
- [ ] Tests pass: `npm test -- tests/rules.test.ts`
- [ ] Build succeeds: `npm run typecheck && npm run lint`
- [ ] Manual check: Verify `npm test -- --coverage` shows ≥ 90% coverage on `src/engine/rules.ts`.

**Dependencies:** Task 3

**Files likely touched:**
- `src/engine/rules.ts`
- `tests/rules.test.ts`

**Estimated scope:** Small (2 files)

---

## Task 5: Machine AI opponent (Easy / Medium / Hard minimax with alpha-beta pruning)

**Description:** Implement `chooseAiMove(state, difficulty)` in `src/engine/ai.ts` supporting Easy, Medium, and Hard levels using minimax with alpha-beta pruning, heuristic evaluation (material, mills, 2-in-a-row threats, mobility, blocked pieces), move ordering, and a time budget so Hard stays ≤ 1.5s.

**Acceptance criteria:**
- [ ] `chooseAiMove` always returns a legal `Move` across Placement, Moving, Flying, and Capture states for all 3 difficulties.
- [ ] Medium and Hard immediately complete an available mill or take a winning capture when presented.
- [ ] Hard completes move selection in ≤ 1500ms on representative mid-game and flying-phase positions.
- [ ] Easy produces beatable, varied play rather than deterministic optimal play.

**Verification:**
- [ ] Tests pass: `npm test -- tests/ai.test.ts`
- [ ] Build succeeds: `npm run typecheck && npm run lint && npm run build`
- [ ] Manual check: Run `npm test -- --coverage` and verify ≥ 90% coverage across `src/engine/`.

**Dependencies:** Task 4

**Files likely touched:**
- `src/engine/ai.ts`
- `tests/ai.test.ts`

**Estimated scope:** Small (2 files)

---

## Checkpoint: After Tasks 3–5
- [ ] All engine tests pass (`npm test -- --coverage`) with ≥ 90% coverage on `src/engine/`
- [ ] Typecheck, lint, and production build pass cleanly
- [ ] Rules and AI engine are complete and verified

---

## Task 6: Minimalist SVG board, responsive layout, status header, and remaining/captured piece trays

**Description:** Create the aesthetic HTML/CSS shell and declarative SVG renderer (`src/ui/renderer.ts`) displaying the 24-node Nine Men's Morris board, a status/controls header (turn/phase prompt, difficulty selector, New Game button), and dedicated Human & Machine side trays showing remaining unplaced pieces and taken/captured pieces.

**Acceptance criteria:**
- [ ] Responsive layout adapts cleanly to desktop (side trays flanking board) and mobile (stacked compact trays above/below board).
- [ ] Remaining unplaced pieces (9 → 0) and taken/captured pieces are clearly visible and distinguishable for both Human and Machine.
- [ ] All 24 board intersections render crisply in SVG with accessible `<g role="button" tabindex="0" aria-label="...">` targets and WCAG AA contrast.
- [ ] Board renders cleanly with initial state when launched via `npm run dev`.

**Verification:**
- [ ] Tests pass: `npm test`
- [ ] Build succeeds: `npm run typecheck && npm run lint && npm run build`
- [ ] Manual check: Inspect rendered board and piece trays in browser at desktop and mobile viewports.

**Dependencies:** Task 4

**Files likely touched:**
- `index.html`
- `src/styles/main.css`
- `src/ui/renderer.ts`
- `src/main.ts`

**Estimated scope:** Medium (4 files)

---

## Task 7: Interactive game controller, legal-move highlighting, capture prompts, and machine last-move indicators

**Description:** Implement `src/ui/controller.ts` and enhance `src/ui/renderer.ts` + `src/styles/main.css` to handle full human interaction (click & keyboard), highlight all legal destination intersections when selecting a piece in Movement/Flying phase, highlight capturable opponent pieces after forming a mill, run the Machine turn asynchronously with a "thinking" indicator, and highlight the Machine's last move (placement ring, slide/fly origin→destination trail, and capture marker).

**Acceptance criteria:**
- [ ] During Placement, clicking/activating any empty node places a Human piece.
- [ ] During Movement and Flying (no pieces left to add), selecting any Human piece highlights **every legal destination intersection**; clicking a highlighted node moves the piece, clicking another owned piece switches selection, clicking the same piece deselects.
- [ ] When Human forms a mill, all legally capturable Machine pieces are clearly highlighted until one is removed.
- [ ] Machine moves execute asynchronously without freezing the UI, and the Machine's last move (origin → destination and any captured node) remains visually highlighted until the Human's next action.
- [ ] Difficulty selector and New Game button work cleanly at any point (including cancelling any pending AI timer).

**Verification:**
- [ ] Tests pass: `npm test`
- [ ] Build succeeds: `npm run typecheck && npm run lint && npm run build`
- [ ] Manual check: Play through Placement, Movement, Flying, Capture, and Game Over in browser; verify keyboard navigation (`Tab` + `Enter`/`Space`).

**Dependencies:** Task 5, Task 6

**Files likely touched:**
- `src/ui/controller.ts`
- `src/ui/renderer.ts`
- `src/styles/main.css`
- `src/main.ts`

**Estimated scope:** Medium (4 files)

---

## Checkpoint: After Tasks 6–7
- [ ] Full game works end-to-end in browser across Easy / Medium / Hard
- [ ] Remaining/captured pieces, legal-move highlights, and machine move highlights are unmistakable
- [ ] Keyboard accessibility and mobile responsiveness verified

---

## Task 8: GitHub Actions Pages deployment workflow and README

**Description:** Add `.github/workflows/deploy.yml` to run typecheck, lint, tests, and Vite build on pushes to `main` and deploy `dist/` to GitHub Pages, plus a concise `README.md` documenting Nix flake setup, local commands, and GitHub Pages deployment.

**Acceptance criteria:**
- [ ] `.github/workflows/deploy.yml` uses `actions/checkout`, `actions/setup-node` (Node 22), runs `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and deploys `dist/` via `actions/upload-pages-artifact` + `actions/deploy-pages`.
- [ ] `README.md` documents `nix develop`, local scripts, game rules, and enabling GitHub Pages (Source: GitHub Actions).
- [ ] Production build (`npm run build`) succeeds with zero warnings/errors.

**Verification:**
- [ ] Tests pass: `npm test -- --coverage`
- [ ] Build succeeds: `npm run typecheck && npm run lint && npm run build`
- [ ] Manual check: Review `.github/workflows/deploy.yml` permissions (`pages: write`, `id-token: write`) and `README.md`.

**Dependencies:** Task 7

**Files likely touched:**
- `.github/workflows/deploy.yml`
- `README.md`

**Estimated scope:** Small (2 files)

---

## Checkpoint: Complete
- [ ] All acceptance criteria in `SPEC.md` satisfied
- [ ] `npm run typecheck && npm run lint && npm test -- --coverage && npm run build` passes cleanly
- [ ] Ready for `/review` and `/ship`
