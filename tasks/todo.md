# Task List: Nine Men's Morris — V2

## Task 1: Pin GitHub Actions to verified 40-char commit SHAs in `.github/workflows/deploy.yml`

**Description:** Replace all five mutable major-version tags (`actions/checkout@v4`, `actions/setup-node@v4`, `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3`, `actions/deploy-pages@v4`) in `.github/workflows/deploy.yml` with verified 40-character commit SHAs and inline `# vX.Y.Z` release comments, preserving minimal job permissions and `persist-credentials: false`.

**Acceptance criteria:**
- [x] Every `uses:` entry in `.github/workflows/deploy.yml` references a verified 40-character hexadecimal commit SHA with a `# vX.Y.Z` comment.
- [x] Zero unpinned mutable action tags remain in `.github/workflows/deploy.yml`.
- [x] Existing job-level `permissions` and `persist-credentials: false` are preserved.

**Verification:**
- [x] Tests pass: `npm test`
- [x] Build succeeds: `npm run typecheck && npm run lint && npm run build`
- [x] Manual check: Confirm each SHA matches its upstream GitHub tag commit and YAML syntax is valid.

**Dependencies:** None

**Files likely touched:**
- `.github/workflows/deploy.yml`

**Estimated scope:** XS (1 file)

---

## Task 2: Inject strict build-only `<meta>` CSP in `vite.config.ts`

**Description:** Add a small build-only (`apply: 'build'`) Vite plugin using `transformIndexHtml` in `vite.config.ts` that injects `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'">` into `dist/index.html` while keeping `npm run dev` HMR unaffected.

**Acceptance criteria:**
- [x] `npm run build` produces `dist/index.html` containing the exact `<meta http-equiv="Content-Security-Policy">` tag in `<head>` and retains relative `./assets/...` paths (`base: './'`).
- [x] `npm run dev` does not inject the production CSP tag so Vite HMR continues working without `'unsafe-inline'`.
- [x] Serving `dist/` via `npm run preview` loads and runs with zero CSP violations.

**Verification:**
- [x] Tests pass: `npm test`
- [x] Build succeeds: `npm run typecheck && npm run lint && npm run build`
- [x] Manual check: Inspect `dist/index.html` for the CSP `<meta>` tag and relative asset paths.

**Dependencies:** None

**Files likely touched:**
- `vite.config.ts`

**Estimated scope:** XS (1 file)

---

## Task 3: Bump `flake.nix` to `nixos-26.11` and refresh `flake.lock`

**Description:** Update `nixpkgs.url` in `flake.nix` from `github:NixOS/nixpkgs/nixos-24.11` to `github:NixOS/nixpkgs/nixos-26.11` and refresh `flake.lock` so the devShell remains on a supported NixOS release with `nodejs_22` and `git`.

**Acceptance criteria:**
- [x] `flake.nix` sets `nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";` while keeping `nodejs_22` and `git` across all four supported systems.
- [x] `flake.lock` is updated to match `nixos-26.11` (or documented if `nix` is not installed in the build environment).

**Verification:**
- [x] Tests pass: `npm test`
- [x] Build succeeds: `npm run typecheck && npm run lint && npm run build`
- [x] Manual check: Run `nix flake check` (if `nix` is installed) and inspect `flake.nix` / `flake.lock`.

**Dependencies:** None

**Files likely touched:**
- `flake.nix`
- `flake.lock`

**Estimated scope:** S (2 files)

---

## Checkpoint: After Tasks 1–3 (`security-hardening`)
- [x] All 5 GitHub Actions pinned to verified 40-char SHAs
- [x] `dist/index.html` contains the strict production `<meta>` CSP
- [x] `flake.nix` targets `nixos-26.11`
- [x] `npm run typecheck && npm run lint && npm test && npm run build` passes cleanly

---

## Task 4: Add `happy-dom` devDependency and baseline DOM unit tests in `tests/renderer.test.ts`

**Description:** Install `happy-dom` as a `devDependency` in `package.json` (preserving zero runtime dependencies) and create `tests/renderer.test.ts` opted into `// @vitest-environment happy-dom` covering SVG board & tray rendering, persistent `aria-live` status updates across game phases, keyboard activation (`Enter` / `Space`), and normal keyboard focus restoration across Machine turns.

**Acceptance criteria:**
- [x] `happy-dom` is listed in `devDependencies` only (`package.json` has zero `dependencies`).
- [x] `tests/renderer.test.ts` uses `// @vitest-environment happy-dom` while `vitest.config.ts` retains the default Node environment for engine/controller tests.
- [x] Tests verify 24 board nodes with accessible `role="button"`/`aria-label`, remaining/captured tray counts, `aria-live` status text across phases, `Enter`/`Space` node selection, and board focus restoration after a Machine turn.

**Verification:**
- [x] Tests pass: `npm test -- tests/renderer.test.ts`
- [x] Build succeeds: `npm run typecheck && npm run lint && npm run build`
- [x] Manual check: Confirm `npm test` runs both Node and `happy-dom` suites cleanly.

**Dependencies:** None

**Files likely touched:**
- `package.json`
- `package-lock.json`
- `tests/renderer.test.ts`

**Estimated scope:** S (3 files)

---

## Task 5: Clear stale `pendingNodeFocus` on `gameOver` and outside-arena focus in `src/ui/renderer.ts`

**Description:** Write failing DOM tests in `tests/renderer.test.ts` reproducing both stale-focus bugs (focusing a header control during a Machine turn, and starting a New Game after `gameOver`), then update `src/ui/renderer.ts` to clear `shell.pendingNodeFocus` on `view.game.phase === 'gameOver'` and whenever focus intentionally moves outside `shell.arena` (both on `focusin` and during `renderApp`).

**Acceptance criteria:**
- [x] Focusing a header control (Difficulty or New Game) during a Machine turn keeps focus on that control after the Machine move renders.
- [x] Reaching `gameOver` clears `shell.pendingNodeFocus` so starting a New Game from the header button does not pull focus back onto a stale board node.
- [x] Normal keyboard play on the board still restores focus to the board after a Machine turn when focus fell to `document.body`.

**Verification:**
- [x] Tests pass: `npm test -- tests/renderer.test.ts`
- [x] Build succeeds: `npm run typecheck && npm run lint && npm run build`
- [x] Manual check: Review focus behavior in `src/ui/renderer.ts`.

**Dependencies:** Task 4

**Files likely touched:**
- `src/ui/renderer.ts`
- `tests/renderer.test.ts`

**Estimated scope:** S (2 files)

---

## Checkpoint: After Tasks 4–5 (`ui-focus-tests`)
- [x] All `tests/renderer.test.ts` DOM tests pass under `happy-dom`
- [x] Both stale-focus edge cases are fixed and regression-tested
- [x] `npm run typecheck && npm run lint && npm test -- --coverage && npm run build` passes cleanly

---

## Task 6: Add `startingPlayer` to `GameState` and `createInitialState(startingPlayer)` in `src/engine/`

**Description:** Extend `GameState` in `src/engine/types.ts` with `readonly startingPlayer: Player` and update `createInitialState(startingPlayer: Player = 'human')` in `src/engine/rules.ts` (defaulting to `'human'` for backward compatibility), plus unit tests in `tests/rules.test.ts` verifying Machine-first initialization and full placement-to-moving transition.

**Acceptance criteria:**
- [x] `createInitialState()` defaults to `currentPlayer === 'human'` and `startingPlayer === 'human'`.
- [x] `createInitialState('machine')` sets `currentPlayer === 'machine'` and `startingPlayer === 'machine'`.
- [x] Placing all 18 pieces when Machine moves first transitions cleanly to `'moving'` with Machine to move next (and `startingPlayer` preserved across all `applyMove` transitions).

**Verification:**
- [x] Tests pass: `npm test -- tests/rules.test.ts`
- [x] Build succeeds: `npm run typecheck && npm run lint`
- [x] Manual check: Verify `npm test -- --coverage` stays ≥ 90% on `src/engine/`.

**Dependencies:** None

**Files likely touched:**
- `src/engine/types.ts`
- `src/engine/rules.ts`
- `tests/rules.test.ts`

**Estimated scope:** S (3 files)

---

## Task 7: Add `firstPlayer` preference and Machine opening turn scheduling in `GameController`

**Description:** Update `GameController` (`src/ui/controller.ts`) and `ViewState` (`src/ui/renderer.ts` type) to accept `initialFirstPlayer?: Player`, expose `firstPlayer: Player` on `ViewState`, add `setFirstPlayer(player: Player)` (updating the preference for the next New Game without interrupting an in-progress game), and schedule the Machine's opening move when constructing or starting a `newGame()` with Machine first.

**Acceptance criteria:**
- [x] `setFirstPlayer('machine')` updates `view.firstPlayer` without altering `view.game`, cancelling a pending turn, or resetting the board.
- [x] `newGame()` after `setFirstPlayer('machine')` initializes `startingPlayer === 'machine'` and schedules the Machine's opening move, highlighting it via `lastMove` once placed.
- [x] Subsequent `newGame()` calls preserve the currently selected `firstPlayer` preference.

**Verification:**
- [x] Tests pass: `npm test -- tests/controller.test.ts`
- [x] Build succeeds: `npm run typecheck && npm run lint`
- [x] Manual check: Verify `initialFirstPlayer: 'machine'` on controller construction also schedules the opening Machine turn.

**Dependencies:** Task 6

**Files likely touched:**
- `src/ui/controller.ts`
- `src/ui/renderer.ts` (ViewState type update if needed for typecheck)
- `tests/controller.test.ts`

**Estimated scope:** S (2–3 files)

---

## Task 8: Add accessible `First: You | Machine` header toggle in UI with DOM tests

**Description:** Add the `First: You | Machine` segmented pill toggle to the header controls in `src/ui/renderer.ts`, wire `onFirstPlayerChange` in `src/main.ts`, style it responsively in `src/styles/main.css`, and add DOM unit tests in `tests/renderer.test.ts` verifying `aria-pressed`, callback invocation, and focus behavior.

**Acceptance criteria:**
- [ ] Header renders a `role="group" aria-label="First player"` toggle with **You** and **Machine** buttons reflecting `view.firstPlayer` via `aria-pressed`.
- [ ] Clicking either button invokes `onFirstPlayerChange` without resetting the current board or triggering stale board focus restoration.
- [ ] Human remains Warm Stone (light) and Machine remains Obsidian (dark) regardless of who moves first; layout stays clean on desktop and mobile.

**Verification:**
- [ ] Tests pass: `npm test -- tests/renderer.test.ts`
- [ ] Build succeeds: `npm run typecheck && npm run lint && npm run build`
- [ ] Manual check: Inspect header controls at desktop and mobile widths in browser.

**Dependencies:** Task 5, Task 7

**Files likely touched:**
- `src/ui/renderer.ts`
- `src/main.ts`
- `src/styles/main.css`
- `tests/renderer.test.ts`

**Estimated scope:** M (4 files)

---

## Checkpoint: After Tasks 6–8 (`first-player-choice`)
- [ ] `First: You | Machine` preference waits until `New Game` to take effect
- [ ] Machine opening move plays and highlights cleanly when `Machine` is first
- [ ] `npm run typecheck && npm run lint && npm test -- --coverage && npm run build` passes cleanly

---

## Task 9: Implement pure algebraic move notation (`src/engine/notation.ts`, `HistoryEntry`) with unit tests

**Description:** Define `HistoryEntry` in `src/engine/types.ts` and implement pure `formatMoveNotation` in `src/engine/notation.ts` using `NODE_LABELS` from `src/engine/board.ts` (`d7`, `d7 ×g4`, `d7–d6`, `d7–d6 ×g4`), verified by dedicated unit tests in `tests/notation.test.ts`.

**Acceptance criteria:**
- [ ] `src/engine/notation.ts` has zero DOM dependencies and formats placement, placement+capture, slide/fly, and slide/fly+capture accurately using `NODE_LABELS`.
- [ ] `tests/notation.test.ts` covers all four formatting cases and boundary nodes (`0` = `a7`, `23` = `c4`).
- [ ] Engine coverage stays ≥ 90% lines/branches including `src/engine/notation.ts`.

**Verification:**
- [ ] Tests pass: `npm test -- tests/notation.test.ts`
- [ ] Build succeeds: `npm run typecheck && npm run lint`
- [ ] Manual check: Run `npm test -- --coverage` and confirm `src/engine/notation.ts` is 100% covered.

**Dependencies:** Task 6

**Files likely touched:**
- `src/engine/types.ts`
- `src/engine/notation.ts`
- `tests/notation.test.ts`

**Estimated scope:** S (3 files)

---

## Task 10: Implement undo snapshot stack and history log in `GameController` with unit tests

**Description:** Add an immutable undo snapshot stack (`{ game, history }`) and `history: readonly HistoryEntry[]` to `GameController` (`src/ui/controller.ts`), exposing `canUndo` and `history` on `ViewState` and `undo(): void` on `GameController`. Handle all edge cases (normal turn, `pendingCapture`, Machine thinking, `gameOver`, Machine-first opening boundary, and `newGame()` reset) with comprehensive tests in `tests/controller.test.ts`.

**Acceptance criteria:**
- [ ] `canUndo` is `false` on a fresh game and after Machine's opening move when `startingPlayer === 'machine'`, and `true` after Human's first placement/move.
- [ ] `undo()` cancels any pending Machine timer, clears `selectedNode`, and restores exact `GameState` (including `positionCounts` and `halfMovesSinceCapture`) and `history` across normal turn, `pendingCapture`, Machine thinking, and `gameOver`.
- [ ] A move that forms a mill and captures is recorded as a single `HistoryEntry` with `captured` populated once the capture resolves; `newGame()` clears both stack and history.

**Verification:**
- [ ] Tests pass: `npm test -- tests/controller.test.ts`
- [ ] Build succeeds: `npm run typecheck && npm run lint`
- [ ] Manual check: Confirm with fake timers that no stray Machine move fires after `undo()` during Machine thinking.

**Dependencies:** Task 7, Task 9

**Files likely touched:**
- `src/ui/controller.ts`
- `src/ui/renderer.ts` (ViewState type update if needed for typecheck)
- `tests/controller.test.ts`

**Estimated scope:** S (2–3 files)

---

## Task 11: Add header Undo button and scrollable Move History panel in UI with DOM tests

**Description:** Add an accessible **Undo** button (`disabled = !view.canUndo`) to the header controls and a compact, scrollable **Move History** panel below the board arena in `src/ui/renderer.ts`, wire `onUndo` in `src/main.ts`, style both cleanly in `src/styles/main.css`, and add DOM unit tests in `tests/renderer.test.ts`.

**Acceptance criteria:**
- [ ] Header renders an **Undo** button whose `disabled` attribute matches `!view.canUndo` and invokes `onUndo` when clicked.
- [ ] Move History panel renders below the arena with an empty state (*"No moves yet"*), column headers ordered by `view.game.startingPlayer` (`You | Machine` or `Machine | You`), numbered turn pairs, and auto-scrolls to the newest entry.
- [ ] History panel updates immediately on Undo and clears on New Game; SVG board remains clean without extra coordinate labels.

**Verification:**
- [ ] Tests pass: `npm test -- tests/renderer.test.ts`
- [ ] Build succeeds: `npm run typecheck && npm run lint && npm run build`
- [ ] Manual check: Play a game with Undo and Machine-first in browser and inspect desktop + mobile layouts.

**Dependencies:** Task 8, Task 10

**Files likely touched:**
- `src/ui/renderer.ts`
- `src/main.ts`
- `src/styles/main.css`
- `tests/renderer.test.ts`

**Estimated scope:** M (4 files)

---

## Checkpoint: Complete (V2)
- [ ] All acceptance criteria across `spec/SPEC-security-hardening.md`, `spec/SPEC-ui-focus-tests.md`, `spec/SPEC-first-player-choice.md`, and `spec/SPEC-undo-history.md` satisfied
- [ ] `npm run typecheck && npm run lint && npm test -- --coverage && npm run build` passes cleanly (≥ 90% lines/branches on `src/engine/`)
- [ ] Fold shipped V2 changes into `SPEC.md` and mark all four `spec/SPEC-*.md` files `Status: implemented`
- [ ] Ready for `/review` and `/ship`
