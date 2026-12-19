# Spec Delta: Interactive Move History Replay

Status: implemented

## Objective

Add interactive, read-only move history scrubbing (clicking any move entry, transport controls, and keyboard arrow-key navigation) plus plain-text algebraic transcript copy/export to **Nine Men's Morris**, implementing the **Interactive Move History Replay** item from [`spec/BACKLOG.md`](BACKLOG.md).

Players can already see algebraic move pairs (`d7`, `d7 ×g4`, `d7–d6`, `d7–d6 ×g4`) and step back destructively with **Undo**. Allowing non-destructive replay lets players inspect any previous board position, tray count, mill highlight, and advantage evaluation — and share or save the full game transcript — without losing the live game state.

## Current Behavior

See [`SPEC.md`](../SPEC.md) (_Core User Experience & Functional Requirements → Simple, Aesthetic Visuals & Board Clarity_) and [`spec/SPEC-undo-history.md`](SPEC-undo-history.md):

- `src/engine/notation.ts` exports `formatMoveNotation(move)` and `formatSingleMoveNotation(move)` for individual moves, with no full-game transcript formatter.
- `GameController` (`src/ui/controller.ts`) tracks `history: readonly HistoryEntry[]` and `undoStack: UndoSnapshot[]` (capturing only pre-Human decision points `{ game, history }`), with no per-ply `GameState` timeline or replay cursor.
- `renderHistoryPanel` (`src/ui/historyPanel.ts`) calls `panel.replaceChildren()` on every update and renders moves as static `<span>` elements with no click targets, transport controls, copy/export buttons, or keyboard scrubbing.
- `renderApp` (`src/ui/renderer.ts`) renders the live `ViewState.game` board, highlights `lastMove` markers only for Machine moves, and detects forward transitions by comparing `prev.historyLength` with `view.history.length`.
- `vite.config.ts` enforces `"style-src 'self'"` in production, prohibiting inline `style="..."` attributes, and `src/engine/` is 100% pure, immutable, and DOM-free (≥ 90% line/branch coverage).

## New Behavior

1. **Pure Algebraic Transcript Formatter (`src/engine/notation.ts`)**
   - Export `TranscriptOptions` and `formatTranscript(history: readonly HistoryEntry[], options: TranscriptOptions): string` (100% pure, DOM-free):
     ```ts
     export interface TranscriptOptions {
       readonly startingPlayer: Player;
       readonly result: GameResult;
     }
     ```
   - Output format (plain text, LF-separated):
     - Line 1: `Nine Men's Morris`
     - Line 2: `Order: You / Machine` (when `startingPlayer === 'human'`) or `Order: Machine / You` (when `startingPlayer === 'machine'`)
     - Line 3: `Result: <summary>`, where `<summary>` is:
       - `In progress` (`result === null`)
       - `You win (opponent reduced to 2 pieces)` (`kind: 'win', winner: 'human', reason: 'insufficient-pieces'`)
       - `You win (opponent has no legal moves)` (`kind: 'win', winner: 'human', reason: 'no-legal-moves'`)
       - `Machine wins (opponent reduced to 2 pieces)` (`kind: 'win', winner: 'machine', reason: 'insufficient-pieces'`)
       - `Machine wins (opponent has no legal moves)` (`kind: 'win', winner: 'machine', reason: 'no-legal-moves'`)
       - `Draw (threefold position repetition)` (`kind: 'draw', reason: 'threefold-repetition'`)
       - `Draw (50 moves without a capture)` (`kind: 'draw', reason: 'fifty-move-rule'`)
     - If `history.length === 0`, return only the 3 header lines joined by `\n`.
     - Otherwise append a blank line followed by 1-based numbered turn pairs:
       - Complete pair: `${turn}. ${first.notation} | ${second.notation}`
       - Incomplete final turn: `${turn}. ${first.notation}`
       - Using `|` as the column separator avoids ambiguity with the space inside capture notation (e.g. `1. d7 ×g4 | d1`).

2. **Controller Timeline & Replay Lifecycle (`src/ui/controller.ts`, `src/main.ts`)**
   - Maintain an immutable `timeline: readonly GameState[]` initialized to `[this.game]` with the invariant `timeline.length === history.length + 1`:
     - `timeline[0]` is the initial `GameState` before ply 1.
     - `timeline[k]` is the `GameState` immediately after `history[k - 1]`.
     - When a `capture` move completes the current ply's `HistoryEntry`, replace `timeline[timeline.length - 1]` with the post-capture `GameState` so replay shows the resolved capture state for that ply.
   - Include `timeline: readonly GameState[]` in `UndoSnapshot` so `undo()` restores full timeline integrity alongside `game` and `history`.
   - Track `replayPly: number | null = null`:
     - `null`: live mode (displaying live `this.game` and `this.evaluation`).
     - `0`: initial empty board before ply 1 (`timeline[0]`).
     - `1..history.length - 1`: historical ply (`timeline[replayPly]`).
   - Expose methods on `GameController`:
     - `selectReplayPly(ply: number): void` — no-op if `history.length === 0`; clamps integer `ply` to `[0, history.length]`; if clamped `ply >= history.length`, exits replay (`replayPly = null`); otherwise sets `replayPly = clamped`, clears `selectedNode = null` and `activeHint = null`, and emits a render with zero sound effects.
     - `stepReplay(delta: number): void` — no-op if `history.length === 0`; delegates to `selectReplayPly((this.replayPly ?? this.history.length) + delta)`.
     - `exitReplay(): void` — no-op if `replayPly === null`; sets `replayPly = null` and emits a render with zero sound effects.
     - `getTranscript(): string` — returns `formatTranscript(this.history, { startingPlayer: this.game.startingPlayer, result: this.game.result })` (always exports the full live game, even while inspecting an earlier ply).
   - Interaction semantics while replaying (`replayPly !== null`):
     - `isHumanTurn()` returns `false`, so `selectNode()` and `requestHint()` are no-ops and `canRequestHint` is `false`.
     - `undo()` exits replay (`replayPly = null`) and performs normal live Undo (never destructively truncating from the middle of a replay).
     - `newGame()` exits replay (`replayPly = null`), resets `timeline = [this.game]`, and clears `history` and `undoStack`.
     - Changing difficulty, first player, theme, mute, or coordinates preserves `replayPly`.
     - If a scheduled Machine turn completes while `replayPly !== null`, the live game (`this.game`, `this.history`, `this.timeline`) advances cleanly without snapping the user out of their inspected `replayPly`; returning to Live displays the updated live state.
   - Extend `ViewState`:
     - `game: GameState` is the displayed state (`timeline[replayPly]` when replaying, live `this.game` otherwise).
     - `evaluation: PositionEvaluation` is `evaluatePosition(displayedGame)` when replaying, live `this.evaluation` otherwise.
     - Add `readonly replayPly: number | null`, `readonly isReplaying: boolean`, and `readonly liveResult: GameResult`.
   - Wire `onSelectReplayPly`, `onStepReplay`, `onExitReplay`, `onCopyTranscript`, and `onExportTranscript` through `RendererCallbacks` and `src/main.ts`.

3. **Browser Clipboard & Export Helpers (`src/ui/transcript.ts`)**
   - Export `TRANSCRIPT_FILENAME = 'nine-men-morris-moves.txt'`.
   - Export `copyTextToClipboard(text: string): Promise<boolean>`:
     - Tries `navigator.clipboard.writeText(text)` when available.
     - Falls back safely to a temporary `.sr-only` `<textarea>` (zero inline `style=` attributes) and `document.execCommand('copy')`.
     - Returns `true` on success and `false` on failure without throwing in headless or restricted environments.
   - Export `downloadTextFile(filename: string, content: string): boolean`:
     - Guards `document` and `URL.createObjectURL`.
     - Creates a `text/plain;charset=utf-8` `Blob`, triggers an `<a download>` click, removes the anchor element, revokes the object URL asynchronously, and returns `boolean` without throwing.

4. **Interactive Move History Panel, Transport Controls & Keyboard Scrubbing (`src/ui/historyPanel.ts`, `src/styles/main.css`)**
   - Render a steady header and compact `.history-toolbar` (zero vertical layout shift between live and replay modes):
     - Title (`Move History`) + count badge:
       - Live mode: `1 move` / `N moves`.
       - Replay mode: `Start (0 / N)` when `replayPly === 0`, or `Move K / N` when `1 <= replayPly < N`.
     - Replay transport group (`role="group" aria-label="Replay controls"`):
       - **Start** (`type="button"`, `data-action="replay-start"`, `aria-label="Go to start of game"`, disabled when `history.length === 0 || replayPly === 0`).
       - **Prev** (`type="button"`, `data-action="replay-prev"`, `aria-label="Previous move"`, disabled when `history.length === 0 || replayPly === 0`).
       - **Next** (`type="button"`, `data-action="replay-next"`, `aria-label="Next move"`, disabled when `!isReplaying`).
       - **Live** (`type="button"`, `data-action="replay-live"`, `aria-label="Return to live game"`, disabled when `!isReplaying`, highlighted as return-to-live CTA when active).
     - Transcript actions (`role="group" aria-label="Transcript actions"`):
       - **Copy** (`type="button"`, `data-action="copy-transcript"`, `aria-label="Copy move transcript"`, disabled when `history.length === 0`; shows brief ~1.5s confirmation `Copied` / `Copy failed` and announces via a polite `aria-live="polite"` status node).
       - **Export** (`type="button"`, `data-action="export-transcript"`, `aria-label="Export move transcript"`, disabled when `history.length === 0`).
   - Render each played move as `<button type="button" class="history-move-btn" data-ply="{entry.ply}">` (leaving unplayed second-column slots as non-interactive `<span class="history-move-placeholder" aria-hidden="true">—</span>`).
   - Mark the displayed ply (`activePly = replayPly ?? history.length`, when `activePly >= 1`) with `aria-current="step"` and `.history-move-btn--active` (plus `.history-move-btn--replaying` when `isReplaying`).
   - **In-place updates & focus preservation**:
     - Rebuild `.history-list` rows only when `history` or `startingPlayer` changes.
     - When only `replayPly` changes, update header count, transport button `disabled` states, `aria-current="step"`, and active classes in place, and scroll the active button into view (`scrollIntoView?.({ block: 'nearest' })`).
   - **Keyboard navigation**:
     - Inside `.history-list` / `.history-move-btn`: `ArrowLeft` / `ArrowUp` → `stepReplay(-1)`, `ArrowRight` / `ArrowDown` → `stepReplay(1)`, `Home` → `selectReplayPly(0)`, `End` / `Escape` → `exitReplay()`. Call `event.preventDefault()` and move focus to the newly active `.history-move-btn` (or `.history-list` at ply `0`).
     - At the app root (when `history.length > 0`, no `ctrlKey`/`metaKey`/`altKey` modifiers, and target is not `SELECT`, `INPUT`, `TEXTAREA`, or inside `.history-list`): `ArrowLeft` steps back 1 ply; while replaying, `ArrowRight` steps forward 1 ply, `Home` jumps to ply `0`, and `End` / `Escape` returns to live mode. (`ArrowUp` / `ArrowDown` are not intercepted outside `.history-list` so page scrolling remains unaffected.)

5. **Board, Advantage Bar & Status Banner in Replay Mode (`src/ui/renderer.ts`, `src/styles/main.css`)**
   - **Status Banner**: When `view.isReplaying`:
     - `statusDot`: `status-dot--replay`.
     - `statusLabel`: `Replay — Start of game (0 of N)` (`replayPly === 0`), or `Replay — Move K of N (You: <notation>)` / `Replay — Move K of N (Machine: <notation>)`.
     - `statusHint`: `Board is read-only — press Live or Esc to return`.
   - **Board & Arena**:
     - Set `data-replay="active" | "live"` on `shell.arena` for subtle tokenized replay framing on `.board-card` (zero layout shift).
     - Intersections are strictly read-only (`isNodeInteractive` returns `false`, `tabindex="-1"`, `aria-disabled="true"`).
     - Player trays (`To Place`, `Taken`, `On board`) reflect the inspected `view.game`.
     - Last-move markers (trail, origin, destination, capture) render for `view.game.lastMove` for **either** player while `view.isReplaying` (so both Human and Machine moves are clearly highlighted during scrubbing), alongside formed mill highlights; live mode continues highlighting Machine's last move as before.
     - `detectMoveTransition` returns `null` whenever `prev.isReplaying || view.isReplaying` (no animations when entering, scrubbing, or exiting replay); `isSameArena` includes `isReplaying`.
     - Clear `shell.pendingNodeFocus = null` when `view.isReplaying` so exiting replay does not steal focus from the History panel.
   - **Advantage Bar**: Updates in place to `view.evaluation` for the inspected ply.
   - **Styling & CSP**: Zero inline `style=` attributes; all replay controls, buttons, active states, and `.sr-only` tokenized in `src/styles/main.css` with WCAG AA contrast across all 4 themes (`warm-stone`, `dark`, `classic-wood`, `slate`) and responsive mobile layout (`<= 920px`).

## Success Criteria

1. In `tests/notation.test.ts`: `formatTranscript` returns the 3-line header for empty history, formats complete and incomplete turn pairs separated by `|` (including captures with embedded spaces like `d7 ×g4`), respects `startingPlayer` order, and maps every `GameResult` variant cleanly while remaining 100% pure and DOM-free.
2. In `tests/transcript.test.ts`: `copyTextToClipboard` succeeds via `navigator.clipboard.writeText`, falls back cleanly to a `.sr-only` `<textarea>` + `document.execCommand('copy')` when Clipboard API is missing or rejects, and returns `false` without throwing when both fail; `downloadTextFile` creates/clicks/cleans up a Blob download link and returns `false` safely when `URL.createObjectURL` is unavailable.
3. In `tests/controller.test.ts`:
   - `timeline.length === history.length + 1` across placements, moves, flies, mill captures (updating the final timeline entry on capture), Undo, and New Game.
   - `selectReplayPly`, `stepReplay`, and `exitReplay` clamp bounds, treat `ply >= history.length` as returning to live mode, clear `selectedNode` and `activeHint`, emit zero sound effects, and compute `evaluation` for the inspected `GameState`.
   - `selectNode()` and `requestHint()` are no-ops during replay (`canRequestHint === false`); `undo()` exits replay before rewinding live state; `newGame()` exits replay and resets the timeline; a scheduled Machine move completes cleanly in the background without pulling the user out of replay.
   - `getTranscript()` always exports the full live game transcript, even while replaying an earlier ply.
4. In `tests/renderer.test.ts` (`happy-dom`):
   - Move entries render as clickable `<button data-ply>` elements with `aria-current="step"` on the displayed ply, and `.history-list` is not rebuilt when only `replayPly` changes.
   - Transport buttons (`Start`, `Prev`, `Next`, `Live`) and transcript buttons (`Copy`, `Export`) reflect accurate `disabled` states, announce `Copied` / `Copy failed` via `aria-live="polite"`, and invoke their callbacks.
   - Keyboard navigation works inside `.history-list` (`ArrowLeft`/`ArrowUp`, `ArrowRight`/`ArrowDown`, `Home`, `End`, `Escape`) with focus moving to the active move button or `.history-list` at ply `0`; app-root shortcuts ignore form controls, `.history-list` targets, modifier keys, and `ArrowUp`/`ArrowDown`.
   - Replay mode renders `data-replay="active"`, read-only board intersections, last-move markers for both Human and Machine moves, replay status banner text, and suppresses piece motion animations.
5. **Architecture, CSP & Quality Non-Regression**:
   - `src/engine/` remains 100% pure, immutable, DOM-free, and ≥ 90% line/branch covered.
   - Zero inline `style=` attributes or inline `<script>` tags; `vite.config.ts` production `<meta>` CSP is unchanged.
   - Zero runtime npm dependencies.
   - `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` all pass cleanly.

## Boundaries

Inherits all boundaries from [`SPEC.md`](../SPEC.md), with the following deltas:

- **Always**:
  - Keep `formatTranscript` pure and DOM-free in `src/engine/notation.ts`.
  - Maintain the `timeline.length === history.length + 1` invariant across every state transition, capture update, Undo, and New Game.
  - Update replay selection in place without rebuilding `.history-list` or replaying piece animations or sound effects.
  - Guard browser clipboard and Blob download APIs so headless/Node/`happy-dom` environments never throw.
  - Keep all replay, toolbar, and `.sr-only` styles tokenized in `src/styles/main.css` with zero inline `style=` attributes.
- **Ask first**:
  - Adding any runtime npm dependency.
- **Never**:
  - Mutating live `GameState` from board clicks while replaying.
  - Weakening the production `<meta>` CSP in `vite.config.ts`.
  - Hijacking `ArrowUp` / `ArrowDown` outside `.history-list` or intercepting arrow keys inside form inputs/selects or when modifier keys (`ctrl`/`meta`/`alt`) are held.

## Out of Scope

- **Replay Branching ("Play from Here")** — Rewinding or truncating live game history from an inspected historical ply (tracked in [`spec/BACKLOG.md`](BACKLOG.md)).
- **Auto-Play History Replay** — Play/pause timer and playback speed controls (tracked in [`spec/BACKLOG.md`](BACKLOG.md)).
- **Transcript Import / Load Game** — Parsing or loading an exported transcript back into the board (tracked in [`spec/BACKLOG.md`](BACKLOG.md)).

## Open Questions

None blocking — scope is locked in.
