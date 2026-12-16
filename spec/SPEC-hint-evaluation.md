# Spec Delta: Hint & Move Evaluation

Status: implemented

## Objective

Add an on-demand **Hint** (suggested move highlight) and a live **Advantage Bar** (position evaluation indicator) to **Nine Men's Morris**, implementing the **Hint / Move Evaluation** item from [`spec/BACKLOG.md`](BACKLOG.md).

Currently, players have no built-in way to request a move suggestion or gauge who has the advantage during a match. Adding an independent-strength Hint button and an always-visible, CSP-safe Advantage Bar helps beginners learn tactics (blocking threats, forming mills, timing captures) and gives experienced players immediate feedback on position swings—while keeping `src/engine/` 100% pure, maintaining zero runtime dependencies, and preserving the strict production Content Security Policy.

## Current Behavior

See [`SPEC.md`](../SPEC.md) (_Core User Experience & Functional Requirements → Simple, Aesthetic Visuals & Board Clarity_):

- `src/engine/ai.ts` exports `evaluateState(state, perspective)` and `chooseAiMove(state, difficulty, rng)`, which runs alpha-beta minimax internally but discards the search score and returns only `Move | null`.
- `src/engine/notation.ts` exports `formatMoveNotation(move)` for completed `LastMove` records, with no formatter for a standalone `Move` (such as a pending capture suggestion).
- `src/ui/controls.ts` renders Difficulty, First player, Theme, Mute, Undo, and New Game controls in `.controls-group`, with no Hint button.
- `src/ui/renderer.ts` renders the header, `aria-live` status banner, 3-column `.arena` (Human panel, SVG board, Machine panel), Move History panel, and Legend, with no advantage bar or suggested-move SVG overlay.
- `vite.config.ts` enforces `"style-src 'self'"` in production, prohibiting inline `style="..."` attributes.

## New Behavior

1. **Pure Evaluation & Hint Engine (`src/engine/ai.ts`, `src/engine/notation.ts`)**
   - Add pure types and functions in `src/engine/ai.ts` (zero DOM dependencies, immutable inputs):
     - `PositionEvaluation`:
       - `score: number` — evaluation score normalized to the **Human** perspective (`+` favors Human, `-` favors Machine, `0` is even).
       - `humanPercent: number` — integer `0`–`100` representing Human's share of the advantage bar:
         - Terminal or forced win (`score >= WIN_SCORE - 100`) → `100`; terminal or forced loss (`score <= -(WIN_SCORE - 100)`) → `0`; draw or `score === 0` → `50`.
         - Non-terminal scores map smoothly via sigmoid `1 / (1 + Math.exp(-score / 150))`, rounded and clamped to `[4, 96]` so non-terminal positions never falsely appear completely decided.
       - `source: 'heuristic' | 'search' | 'terminal'`.
     - `HintResult`:
       - `move: Move` — the recommended legal move for `state.currentPlayer`.
       - `evaluation: PositionEvaluation` — search-backed evaluation (`source: 'search'` or `'terminal'`) normalized to the Human perspective.
     - `scoreToHumanPercent(score: number): number` — pure helper implementing the sigmoid/terminal mapping above.
     - `evaluatePosition(state: GameState): PositionEvaluation` — fast static evaluation using `evaluateState(state, 'human')` (`source: 'terminal'` when `state.result !== null`, otherwise `'heuristic'`).
     - `computeHint(state: GameState, rng?: () => number): HintResult | null` — strong, difficulty-independent hint search:
       - Returns `null` when `state.phase === 'gameOver'` or no legal moves exist.
       - Runs iterative deepening alpha-beta search up to **depth 4** within a **350ms** time budget (reusing a shared internal `searchBestMoveWithScore` helper with `chooseAiMove` to avoid duplicating search code).
       - When only one legal move exists, immediately returns that move along with `evaluatePosition(applyMove(state, move))`.
       - Normalizes the returned search score to the `'human'` perspective regardless of `state.currentPlayer`.
   - Add `formatSingleMoveNotation(move: Move): string` in `src/engine/notation.ts`:
     - `place` → `<to>` (e.g. `d7`)
     - `move` → `<from>–<to>` (e.g. `d7–d6`)
     - `capture` → `×<target>` (e.g. `×g4`)

2. **Controller Hint & Evaluation Lifecycle (`src/ui/controller.ts`, `src/main.ts`)**
   - Track `activeHint: HintResult | null` and `evaluation: PositionEvaluation` inside `GameController`.
   - Initialize `evaluation = evaluatePosition(this.game)` on construction and refresh it via `evaluatePosition(this.game)` on every committed move, **Undo**, and **New Game**.
   - Expose `requestHint(): HintResult | null` on `GameController`:
     - Guarded to active Human turns (`game.phase !== 'gameOver' && !isMachineThinking && game.currentPlayer === 'human'`); returns `null` otherwise.
     - If `activeHint` is already active for the current turn, returns it without re-searching.
     - Calls `computeHint(this.game)`, clears `selectedNode = null` (so unrelated legal-move rings do not clutter the suggestion), sets `activeHint`, refines `evaluation = hint.evaluation` (so the Advantage Bar reflects the deeper search score), and emits a render.
     - Plays **no** board sound effects.
   - **Auto-clearing `activeHint`**:
     - Clear `activeHint = null` on any committed move/capture, **Undo**, **New Game**, or turn transition to Machine / `gameOver`.
     - Changing difficulty, first player, theme, or mute preserves `activeHint` and `evaluation`.
   - Extend `ViewState` with:
     - `readonly activeHint: HintResult | null`
     - `readonly canRequestHint: boolean`
     - `readonly evaluation: PositionEvaluation`
   - Wire `onRequestHint: () => controller?.requestHint()` in `src/main.ts`.

3. **Header Hint Button (`src/ui/controls.ts`)**
   - Add `onRequestHint: () => void` to `TopBarCallbacks` and `canRequestHint: boolean`, `hasActiveHint: boolean` to `TopBarState`.
   - Render a compact, keyboard-accessible **Hint** button in `.controls-group` (alongside Undo and New Game):
     - `type="button"`, `class="hint-btn"`, `data-action="hint"`, `aria-pressed={String(state.hasActiveHint)}`, `disabled={!state.canRequestHint}`.
     - Crisp inline SVG lightbulb icon (`aria-hidden="true"`) + visible label `Hint`, styled with theme tokens across all 4 themes (`warm-stone`, `dark`, `classic-wood`, `slate`).

4. **Always-Visible, CSP-Safe Advantage Bar (`src/ui/renderer.ts`, `src/styles/main.css`)**
   - Mount a compact `.eval-bar` container between `.status-banner` and `.arena` in `mountShell`, updated in place on every render (never re-rendering `.arena` or disrupting board keyboard focus).
   - **Zero inline `style=` attributes (strict CSP compliance)**:
     - Render the bar track using an inline `<svg class="eval-bar-svg" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">` with:
       - `<rect x="0" y="0" width="100" height="8" class="eval-bar-machine" />`
       - `<rect x="0" y="0" width="${humanPercent}" height="8" class="eval-bar-human" />`
       - `<line x1="50" y1="0" x2="50" y2="8" class="eval-bar-midline" />`
   - Display concise side labels (`You` on left, formatted advantage readout in center, `Machine` on right):
     - Terminal win/loss/draw: `You win`, `Machine wins`, or `Draw`.
     - Forced win/loss (`|score| >= WIN_SCORE - 100`): `You — Winning` / `Machine — Winning`.
     - Near-even (`Math.abs(score) < 15`): `Even`.
     - Otherwise: `You +X.X` or `Machine +X.X` (using `Math.abs(score) / 100` formatted to 1 decimal place).
   - Accessibility: set `role="meter"`, `aria-label="Position advantage"`, `aria-valuemin="0"`, `aria-valuemax="100"`, `aria-valuenow={String(humanPercent)}`, and `aria-valuetext={summaryText}` on the meter container.

5. **Suggested Move Board Highlight & Status Prompt (`src/ui/renderer.ts`, `src/styles/main.css`)**
   - When `view.activeHint !== null`, render a dedicated `.hint-layer` overlay in the board SVG:
     - **Place hint**: pulsing/accented `.hint-ring` at `move.to`.
     - **Move / Fly hint**: dashed directional `.hint-line` from `move.from` to `move.to`, `.hint-origin` ring at `move.from`, and `.hint-ring` at `move.to`.
     - **Capture hint**: accented `.hint-capture-ring` around `move.target` (clearly distinguishable alongside `.capture-ring`).
   - Show the suggested move notation in the persistent status banner's `.status-hint` line (e.g., `Suggested: place at d7`, `Suggested: move d7–d6`, `Suggested: fly d7–g4`, `Suggested: capture ×g4`) while keeping the primary turn status unchanged.
   - Player clicks normally on the board to execute the suggested move (no auto-play).
   - Include `activeHint` in `isSameArena(...)` so requesting or clearing a hint updates the SVG overlay without replaying piece motion animations.
   - Add a **Suggested move** swatch to `.legend` and tokenize `--hint-accent` / `--eval-human` / `--eval-machine` across all 4 themes (`warm-stone`, `dark`, `classic-wood`, `slate`) with WCAG AA contrast.
   - Suppress pulsing hint keyframes under `@media (prefers-reduced-motion: reduce)` while keeping static hint rings and lines clearly visible.

## Success Criteria

1. `evaluatePosition` and `scoreToHumanPercent` in `src/engine/ai.ts` return deterministic, Human-perspective evaluations (`50%` for even/draw, `100%`/`0%` for terminal/forced wins/losses, monotonic sigmoid values in `[4, 96]` for non-terminal states).
2. `computeHint` returns a legal `Move` and search-backed `PositionEvaluation` across Placement, Moving, Flying, and Pending Capture states within the ≤ 350ms budget, independent of the selected Machine difficulty, and returns `null` on `gameOver`.
3. `formatSingleMoveNotation` formats `place`, `move`, and `capture` moves accurately (`d7`, `d7–d6`, `×g4`).
4. `GameController` updates `evaluation` after every move, Undo, and New Game; `requestHint()` populates `activeHint`, refines `evaluation`, plays no sound effects, is disabled during Machine turns and `gameOver`, and clears `activeHint` on move, Undo, or New Game.
5. The Advantage Bar renders always-visible above the board with valid `role="meter"` ARIA attributes, SVG geometry width matching `humanPercent`, zero inline `style=` attributes, and updates in place without re-rendering `.arena`.
6. Clicking the header **Hint** button (`data-action="hint"`) renders the appropriate SVG hint overlay (`place`, `move`/`fly`, or `capture`), displays the suggested notation in `.status-hint`, does not replay piece motion animations, and respects `prefers-reduced-motion`.
7. **Architecture, CSP & Quality Non-Regression**:
   - `src/engine/` remains 100% pure, immutable, DOM-free, and ≥ 90% line/branch covered.
   - Zero inline `style=` attributes; `vite.config.ts` production `<meta>` CSP is unchanged.
   - Zero runtime npm dependencies.
   - `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` all pass cleanly.

## Boundaries

Inherits all boundaries from [`SPEC.md`](../SPEC.md), with the following deltas:

- **Always**:
  - Keep all evaluation and hint search logic pure and DOM-free inside `src/engine/ai.ts` and `src/engine/notation.ts`.
  - Render dynamic Advantage Bar geometry via SVG attributes (`width`, `x`, `y`), never inline `style=` attributes.
  - Tokenize all hint and advantage-bar colors in `src/styles/main.css` across all 4 themes with WCAG AA contrast.
- **Ask first**:
  - Auto-playing a hint move on behalf of the user.
  - Adding a separate toggle to hide/show the Advantage Bar or persisting hint state in `localStorage`.
  - Offloading hint search to a Web Worker (tracked separately in `spec/BACKLOG.md`).
- **Never**:
  - Weakening the production `<meta>` CSP in `vite.config.ts`.
  - Mutating `GameState` or adding UI/hint metadata to `GameState` in `src/engine/types.ts`.
  - Blocking the UI for multi-second searches (hint search is capped at 350ms).

## Open Questions

None blocking — always-visible live Advantage Bar (fast heuristic + search refinement on Hint), difficulty-independent strong Hint search (depth 4 / ≤ 350ms), and highlight-only Hint interaction with notation in the status banner are locked in.
