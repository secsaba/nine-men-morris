# Spec Delta: Choice of Who Goes First

Status: implemented
Module ID: `first-player-choice` (see `spec/capability-map.md`)
Depends on: `ui-focus-tests`

## Objective

Allow the player to choose whether **Human** or **Machine** moves first in Nine Men's Morris, implementing the deferred **Choice of who goes first** V2 item from `SPEC.md`.

Changing the first-player toggle sets the preference for the next **New Game** without disrupting an in-progress game.

## Current Behavior

See `SPEC.md` (_Core User Experience & Functional Requirements → Phase 1 — Placement_ and _Out of Scope (Deferred) → V2 Features_):

- `createInitialState()` in `src/engine/rules.ts` always initializes `currentPlayer: 'human'`.
- `GameController` never schedules a Machine opening move on construction or `newGame()`.
- The header controls contain only the Difficulty selector (`Easy | Medium | Hard`) and **New Game** button.

## New Behavior

1. **Engine Initialization (`src/engine/types.ts`, `src/engine/rules.ts`)**
   - Add `readonly startingPlayer: Player` to `GameState` so every game snapshot unambiguously records who moved first in that game (required by downstream `undo-history`).
   - Update `createInitialState(startingPlayer: Player = 'human'): GameState`:
     - Defaults to `'human'` for full backward compatibility.
     - Sets both `currentPlayer: startingPlayer` and `startingPlayer`.
   - All existing placement, movement, flying, capture, win, and draw rules work identically regardless of which player moves first (all 18 pieces are still placed before transitioning to `'moving'`).

2. **Controller Lifecycle (`src/ui/controller.ts`)**
   - `ControllerOptions` accepts optional `initialFirstPlayer?: Player` (default `'human'`).
   - `GameController` tracks `firstPlayer: Player` (the user's selected preference for the next New Game, initialized from `initialFirstPlayer` or `initialState?.startingPlayer ?? 'human'`).
   - If constructed without `initialState` and `initialFirstPlayer === 'machine'` (or with an `initialState` whose `currentPlayer === 'machine'` and `phase !== 'gameOver'`), the controller immediately schedules the Machine's opening move.
   - `setFirstPlayer(player: Player): void`:
     - Updates `this.firstPlayer` and re-renders (`this.emit()`).
     - Does **not** reset, interrupt, or cancel any in-progress game or pending Machine turn.
   - `newGame(): void`:
     - Cancels any pending Machine timer, clears selection, creates `createInitialState(this.firstPlayer)`.
     - If `this.firstPlayer === 'machine'`, immediately schedules the Machine's opening move (`scheduleMachineStep(this.aiDelayMs)`).
     - Otherwise emits the fresh Human-turn state.

3. **UI Controls & Visuals (`src/ui/renderer.ts`, `src/styles/main.css`, `src/main.ts`)**
   - `ViewState` exposes `readonly firstPlayer: Player` (the selected preference for the next New Game).
   - `RendererCallbacks` adds `readonly onFirstPlayerChange: (player: Player) => void`.
   - Header controls include a compact segmented toggle labeled `First` with options **You** (`'human'`) and **Machine** (`'machine'`), using the same accessible `role="group"` + `aria-label="First player"` + `aria-pressed` pill styling as Difficulty.
   - Clicking **You** or **Machine** updates `aria-pressed` immediately without resetting the current board; clicking **New Game** starts a game with that player moving first.
   - Stone colors remain fixed: Human is always Warm Stone (light) and Machine is always Obsidian (dark).
   - Responsive layout remains clean on desktop and mobile viewports.

## Success Criteria

1. `createInitialState('machine')` returns a `GameState` with `currentPlayer === 'machine'`, `startingPlayer === 'machine'`, `phase === 'placing'`, and 9 unplaced pieces per player; `createInitialState()` defaults to `'human'`.
2. Playing a full placement phase when Machine moves first places all 18 pieces (9 Machine, 9 Human) and transitions cleanly to `'moving'` with Machine to move next (unless a final-placement capture or win occurs).
3. Calling `controller.setFirstPlayer('machine')` mid-game updates `view.firstPlayer` without altering `view.game`, cancelling a pending turn, or resetting the board.
4. Calling `controller.newGame()` after `setFirstPlayer('machine')` resets the board with `startingPlayer === 'machine'` and schedules the Machine's opening placement; once the Machine places, its opening move is highlighted via `lastMove` and control passes to Human.
5. Clicking **New Game** preserves the currently selected `firstPlayer` preference.
6. DOM unit tests in `tests/renderer.test.ts` verify the `First` segmented toggle renders with accurate `aria-pressed` states, invokes `onFirstPlayerChange`, and does not trigger stale board focus restoration.
7. **Non-regression**: `npm run typecheck`, `npm run lint`, `npm test -- --coverage` (≥ 90% lines/branches on `src/engine/`), and `npm run build` all pass cleanly.

## Boundaries

Inherits all boundaries from `SPEC.md`, with the following deltas:

- **Always**:
  - Keep `src/engine/` pure and DOM-free.
  - Preserve Human = light stone and Machine = dark stone regardless of `startingPlayer`.
- **Ask first**:
  - Persisting `firstPlayer` to `localStorage` (not in scope for this module).
- **Never**:
  - Reset an in-progress game when toggling `First: You | Machine`.

## Open Questions

None blocking.
