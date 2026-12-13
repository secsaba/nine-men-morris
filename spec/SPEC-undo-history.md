# Spec Delta: Undo Move & Move History Notation

Status: implemented
Module ID: `undo-history` (see `spec/capability-map.md`)
Depends on: `first-player-choice`

## Objective

Add **Undo** and an algebraic **Move History** panel so players can review the sequence of moves in standard Nine Men's Morris notation (`a1`–`g7`) and step back to previous turns, implementing the deferred **Undo move & move history notation** V2 item from `SPEC.md`.

## Current Behavior

See `SPEC.md` (_Out of Scope (Deferred) → V2 Features_) and `spec/SPEC-first-player-choice.md`:

- `GameController` holds only the current `GameState` (`this.game`) with no history stack or move log.
- Once a move is played, the player cannot step back; the only reset action is **New Game**.
- `NODE_LABELS` in `src/engine/board.ts` already maps nodes `0..23` to algebraic coordinates (`a1`–`g7`), used in SVG `aria-label`s, but there is no notation formatter or move history UI.

## New Behavior

1. **Pure Move Notation & History Types (`src/engine/types.ts`, `src/engine/notation.ts`)**
   - Define `HistoryEntry`:
     ```ts
     export interface HistoryEntry {
       readonly ply: number; // 1-based completed turn index
       readonly player: Player;
       readonly action: 'place' | 'move' | 'fly';
       readonly from: NodeId | null;
       readonly to: NodeId;
       readonly captured: NodeId | null;
       readonly notation: string;
     }
     ```
   - Add a pure, DOM-free formatter `formatMoveNotation(move: Pick<LastMove, 'action' | 'from' | 'to' | 'captured'>): string` in `src/engine/notation.ts` using `NODE_LABELS`:
     - Placement: `d7` (with capture: `d7 ×g4`)
     - Slide or Fly: `d7–d6` (with capture: `d7–d6 ×g4`)
   - A placement/move that triggers a mill capture is recorded as **one** `HistoryEntry` (captured node populated once the capture resolves; if still pending capture, `captured: null` until captured).

2. **Undo Stack & History Management (`src/ui/controller.ts`)**
   - `GameController` maintains an immutable snapshot stack of prior Human decision points (`{ game: GameState; history: readonly HistoryEntry[] }`) and the current `history: readonly HistoryEntry[]`.
   - Before each Human placement or move (i.e. whenever `!this.game.pendingCapture` and Human executes a legal `place` or `move`), push the pre-move `{ game, history }` snapshot onto the undo stack.
   - `canUndo(): boolean` (exposed on `ViewState` as `readonly canUndo: boolean`):
     - `true` whenever the undo stack is non-empty.
     - `false` on a fresh game where Human has not moved yet — **including** when `game.startingPlayer === 'machine'` and only Machine's opening move has been played.
   - `undo(): void`:
     - If the undo stack is empty, no-op.
     - Cancels any pending Machine timer (`clearTimer()`), sets `isMachineThinking = false`, clears `selectedNode = null`.
     - Pops the top snapshot from the undo stack and restores `this.game` and `this.history`, then emits the updated `ViewState`.
     - Behavior across states:
       - **Normal Human turn**: rewinds both Machine's reply and Human's last turn so it is Human's turn again.
       - **Human `pendingCapture`**: cancels the placement/move that formed the mill and returns to Human's turn before that action.
       - **Machine thinking**: cancels the pending Machine move and returns to Human's turn before the move that triggered it.
       - **`gameOver`**: allowed — restores Human's last turn so the player can explore an alternative line.
     - No Redo stack: making a new move after `undo()` simply continues from the restored state.
   - `newGame()` clears both the undo stack and `history`.

3. **UI Controls & Move History Panel (`src/ui/renderer.ts`, `src/styles/main.css`, `src/main.ts`)**
   - `ViewState` exposes:
     - `readonly canUndo: boolean`
     - `readonly history: readonly HistoryEntry[]`
   - `RendererCallbacks` adds `readonly onUndo: () => void`.
   - **Undo button**: Add an accessible **Undo** button in the header controls alongside Difficulty, First, and New Game. Set `disabled = !view.canUndo` so it cannot be triggered when no undo snapshot exists.
   - **Move History panel**: Render a compact, scrollable Move History panel below the board arena:
     - Displays numbered turn pairs (`1.`, `2.`, …) in two columns ordered by `view.game.startingPlayer` (`You | Machine` when Human moved first; `Machine | You` when Machine moved first).
     - Shows an empty-state placeholder (e.g., _"No moves yet"_) before the first move.
     - Auto-scrolls to the newest entry when new moves are appended.
     - Updates immediately on **Undo** and clears on **New Game**.
   - Keep the minimalist SVG board clean (no extra coordinate labels added to the SVG).

## Success Criteria

1. `formatMoveNotation` formats placements (`d7`), placements with capture (`d7 ×g4`), moves/flies (`d7–d6`), and moves/flies with capture (`d7–d6 ×g4`) accurately using `NODE_LABELS`, verified by unit tests in `tests/notation.test.ts`.
2. In `tests/controller.test.ts`:
   - `canUndo` is `false` on a fresh game (both when `startingPlayer === 'human'` and after Machine's opening move when `startingPlayer === 'machine'`).
   - Calling `undo()` on Human's turn restores the exact `GameState` (board, unplaced/captured counts, `halfMovesSinceCapture`, `positionCounts`, `lastMove`) and `history` from before Human's previous move.
   - Calling `undo()` during `pendingCapture` reverts the mill-forming placement/move.
   - Calling `undo()` while Machine is thinking cancels the pending timer and restores Human's prior turn without a stray Machine move firing later.
   - Calling `undo()` from `gameOver` restores Human's last turn with `phase !== 'gameOver'`.
   - `newGame()` clears the undo stack and `history`.
3. In `tests/renderer.test.ts` (`happy-dom`):
   - Undo button reflects `canUndo` via `disabled` and invokes `onUndo` when clicked.
   - Move History panel renders column headers matching `startingPlayer`, displays algebraic move pairs accurately, and updates on Undo / New Game.
4. **Non-regression**: `npm run typecheck`, `npm run lint`, `npm test -- --coverage` (≥ 90% lines/branches on `src/engine/`, including `src/engine/notation.ts`), and `npm run build` all pass cleanly.

## Boundaries

Inherits all boundaries from `SPEC.md`, with the following deltas:

- **Always**:
  - Keep `src/engine/notation.ts` 100% pure and DOM-free.
  - Ensure `undo()` restores complete `GameState` integrity (including `positionCounts` and `halfMovesSinceCapture` for draw detection).
- **Ask first**:
  - Adding Redo, PGN/export, or visible SVG board coordinate labels.
  - Persisting move history across page reloads (`localStorage`).
- **Never**:
  - Allow `undo()` to leave an orphaned Machine `setTimeout` that mutates state after rewind.
  - Add runtime npm dependencies.

## Open Questions

None blocking.
