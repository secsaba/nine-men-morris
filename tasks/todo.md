# Tasks: Interactive Move History Replay

Source spec: `spec/SPEC-history-replay.md`
Plan: `tasks/plan.md`

## Task 1: Add pure `formatTranscript` and browser clipboard/download helpers with unit tests

**Description:**
1. In `src/engine/notation.ts`, export `TranscriptOptions` (`{ readonly startingPlayer: Player; readonly result: GameResult }`) and `formatTranscript(history: readonly HistoryEntry[], options: TranscriptOptions): string` (100% pure, DOM-free). Emit the 3-line LF-separated header (`Nine Men's Morris`, `Order: You / Machine` or `Order: Machine / You`, `Result: <summary>` covering `null` and every `GameResult` win/draw variant). When `history.length === 0`, return only the 3 header lines; otherwise append a blank line followed by 1-based numbered turn pairs formatted as `${turn}. ${first.notation} | ${second.notation}` (or `${turn}. ${first.notation}` on an incomplete final turn).
2. Create `src/ui/transcript.ts` exporting `TRANSCRIPT_FILENAME = 'nine-men-morris-moves.txt'`, `copyTextToClipboard(text: string): Promise<boolean>` (try `navigator.clipboard.writeText`, fallback to a temporary `.sr-only` `<textarea>` with zero inline `style=` attributes + `document.execCommand('copy')`, returning `boolean` without throwing), and `downloadTextFile(filename: string, content: string): boolean` (guard `document` and `URL.createObjectURL`, create a `text/plain;charset=utf-8` `Blob`, click a temporary `<a download>`, remove it, revoke the object URL asynchronously, and return `boolean` without throwing).
3. Add unit tests in `tests/notation.test.ts` and `tests/transcript.test.ts`.

**Acceptance criteria:**
- [x] `formatTranscript` returns the 3-line header for empty history, formats complete and incomplete turn pairs separated by ` | ` (including captures with spaces like `d7 ×g4`), respects `startingPlayer`, and maps every `GameResult` variant cleanly
- [x] `src/engine/notation.ts` remains 100% pure, immutable, DOM-free, and ≥ 90% line/branch covered
- [x] `copyTextToClipboard` works via Clipboard API, falls back to `.sr-only` `<textarea>` + `execCommand('copy')` (zero inline `style=` attributes) when Clipboard API is missing or rejects, and returns `false` without throwing when both fail
- [x] `downloadTextFile` creates/clicks/cleans up a Blob download link, revokes the object URL asynchronously, and returns `false` without throwing when `URL.createObjectURL` is unavailable

**Verification:**
- [x] Tests pass: `npx vitest run tests/notation.test.ts tests/transcript.test.ts`
- [x] Typecheck & lint pass: `npm run typecheck && npm run lint`

**Dependencies:** None

**Files likely touched:**
- `src/engine/notation.ts`
- `src/ui/transcript.ts` (new)
- `tests/notation.test.ts`
- `tests/transcript.test.ts` (new)

**Estimated scope:** Medium (4 files)

---

## Task 2: Add immutable `timeline`, `replayPly` cursor, replay methods, and `ViewState` extensions in `GameController`

**Description:**
1. In `src/ui/controller.ts`:
   - Maintain `timeline: readonly GameState[]` initialized to `[this.game]` with invariant `timeline.length === history.length + 1` (`timeline[0]` = initial state; `timeline[k]` = state after `history[k - 1]`; when a `capture` completes the current ply's `HistoryEntry` in `commitMove`, replace `timeline[timeline.length - 1]` with the post-capture `GameState`).
   - Store `timeline: readonly GameState[]` inside `UndoSnapshot` so `undo()` restores full timeline integrity alongside `game` and `history`.
   - Track `replayPly: number | null = null`.
   - Expose `selectReplayPly(ply: number): void` (no-op if empty; clamp integer `ply` to `[0, history.length]`; exit replay if `>= history.length`; otherwise set `replayPly`, clear `selectedNode` and `activeHint`, emit silently), `stepReplay(delta: number): void` (no-op if empty; delegate to `selectReplayPly((this.replayPly ?? this.history.length) + delta)`), `exitReplay(): void` (no-op if `null`; set `null` and emit silently), and `getTranscript(): string` (always format full live `this.history`, `this.game.startingPlayer`, `this.game.result`).
   - While replaying (`replayPly !== null`), `isHumanTurn()` returns `false` (`selectNode()` and `requestHint()` are no-ops; `canRequestHint === false`); `undo()` exits replay before rewinding live state; `newGame()` exits replay and resets `timeline = [this.game]`; changing difficulty, first player, theme, mute, or coordinates preserves `replayPly`; a scheduled Machine move completes cleanly in the background without snapping the user out of replay.
   - In `getViewState()`, return displayed `game` (`timeline[replayPly]` when replaying, live `this.game` otherwise), displayed `evaluation` (`evaluatePosition(displayedGame)` when replaying, live `this.evaluation` otherwise), `replayPly`, `isReplaying: this.replayPly !== null`, and `liveResult: this.game.result`.
2. Add the new `ViewState` fields (`replayPly`, `isReplaying`, `liveResult`) in `src/ui/renderer.ts` and update `makeView` in `tests/renderer.test.ts` so typecheck and existing tests stay green.
3. Add comprehensive unit tests in `tests/controller.test.ts`.

**Acceptance criteria:**
- [ ] `timeline.length === history.length + 1` holds across placements, moves, flies, mill captures (updating the final timeline entry on capture), Undo, and New Game
- [ ] `selectReplayPly`, `stepReplay`, and `exitReplay` clamp bounds, treat `ply >= history.length` as live mode, clear `selectedNode` and `activeHint`, emit zero sound effects, and compute `evaluation` for the inspected `GameState`
- [ ] `selectNode()` and `requestHint()` are no-ops during replay (`canRequestHint === false`); `undo()` exits replay before rewinding live state; `newGame()` exits replay and resets the timeline; background Machine moves complete cleanly without exiting replay
- [ ] `getTranscript()` always exports the full live game, even while inspecting an earlier ply

**Verification:**
- [ ] Tests pass: `npx vitest run tests/controller.test.ts tests/renderer.test.ts`
- [ ] Typecheck & lint pass: `npm run typecheck && npm run lint`

**Dependencies:** Task 1

**Files likely touched:**
- `src/ui/controller.ts`
- `src/ui/renderer.ts` (extend `ViewState`)
- `tests/controller.test.ts`
- `tests/renderer.test.ts` (update `makeView` helper)

**Estimated scope:** Medium (4 files)

---

## Checkpoint: Phase 1 (After Tasks 1–2)

- [ ] `npm test`, `npm run typecheck`, and `npm run lint` pass
- [ ] `src/engine/` remains 100% pure/DOM-free with ≥ 90% line/branch coverage
- [ ] Transcript formatting, clipboard/download guards, timeline invariants, and controller replay lifecycle are verified

---

## Task 3: Upgrade `src/ui/historyPanel.ts` to persistent, interactive panel with transport controls and keyboard scrubbing

**Description:** Refactor `src/ui/historyPanel.ts` from stateless `renderHistoryPanel` to persistent `createHistoryPanel(getCallbacks)` and `updateHistoryPanel(refs, state)` mirroring `src/ui/controls.ts`:
- Persistent `.history-header` (title `Move History` + count badge: `1 move` / `N moves` in live mode, `Start (0 / N)` or `Move K / N` in replay mode).
- Persistent `.history-toolbar` containing:
  - Transport group (`role="group" aria-label="Replay controls"`): `Start` (`data-action="replay-start"`), `Prev` (`data-action="replay-prev"`), `Next` (`data-action="replay-next"`), and `Live` (`data-action="replay-live"`), with accurate `aria-label` and `disabled` states.
  - Transcript group (`role="group" aria-label="Transcript actions"`): `Copy` (`data-action="copy-transcript"`, disabled when empty, showing brief ~1.5s `Copied` / `Copy failed` confirmation and announcing via a persistent `.sr-only` `aria-live="polite"` status node) and `Export` (`data-action="export-transcript"`, disabled when empty).
- Persistent `.history-body` container holding either `.history-empty` (`No moves yet`) or `.history-columns` + `.history-list`. Rebuild `.history-body` **only** when `history` or `startingPlayer` changes.
- Render each played move as `<button type="button" class="history-move-btn" data-ply="{entry.ply}">` and unplayed second-column slots as `<span class="history-move-placeholder" aria-hidden="true">—</span>`.
- On selection/replay changes, update header count, transport `disabled` states, `aria-current="step"`, `.history-move-btn--active`, `.history-move-btn--replaying`, and `scrollIntoView?.({ block: 'nearest' })` in place without rebuilding `.history-list`.
- Handle `keydown` inside `.history-list` / `.history-move-btn`: `ArrowLeft`/`ArrowUp` → `onStepReplay(-1)`, `ArrowRight`/`ArrowDown` → `onStepReplay(1)`, `Home` → `onSelectReplayPly(0)`, `End`/`Escape` → `onExitReplay()`, calling `event.preventDefault()` and moving focus to the newly active `.history-move-btn` (or `.history-list` at ply `0`).

**Acceptance criteria:**
- [ ] `.history-header`, `.history-toolbar`, and `.sr-only` `aria-live="polite"` status node stay mounted persistently with zero vertical layout shift between live and replay modes
- [ ] Played moves render as `<button type="button" class="history-move-btn" data-ply="...">` with `aria-current="step"` on the displayed ply; `.history-list` DOM identity is preserved when only `replayPly` changes
- [ ] Transport buttons and Copy/Export buttons expose accurate `disabled` states, `aria-label`s, and invoke callbacks; Copy displays and announces `Copied` / `Copy failed` for ~1.5s
- [ ] Keyboard navigation inside `.history-list` handles `ArrowLeft`/`ArrowUp`, `ArrowRight`/`ArrowDown`, `Home`, `End`, and `Escape` cleanly, moving focus to the newly active button (or `.history-list` at ply `0`)

**Verification:**
- [ ] Typecheck & lint pass: `npm run typecheck && npm run lint`
- [ ] Existing tests pass: `npx vitest run tests/renderer.test.ts` (if `renderer.ts` wiring is completed in Task 4, verify both together in Task 4)

**Dependencies:** Task 2

**Files likely touched:**
- `src/ui/historyPanel.ts`

**Estimated scope:** Medium (1 file)

---

## Task 4: Integrate replay mode into `renderer.ts`, `main.ts`, and `main.css`, and add `happy-dom` DOM tests

**Description:**
1. In `src/ui/renderer.ts`:
   - Extend `RendererCallbacks` with `onSelectReplayPly`, `onStepReplay`, `onExitReplay`, `onCopyTranscript`, and `onExportTranscript` (`() => Promise<boolean>`).
   - Mount `createHistoryPanel(() => shell.callbacks)` in `mountShell` and call `updateHistoryPanel` in `renderApp`.
   - Update `getStatusText` for replay mode: `statusDot: 'status-dot--replay'`, primary `Replay — Start of game (0 of N)` or `Replay — Move K of N (You: <notation>)` / `(Machine: <notation>)`, hint `Board is read-only — press Live or Esc to return`.
   - Set `shell.arena.setAttribute('data-replay', view.isReplaying ? 'active' : 'live')`.
   - Ensure `isNodeInteractive` returns `false` when `view.isReplaying`.
   - Render `renderMachineMoveMarkers(lastMove, game.board)` for `lastMove` of **either** player while `view.isReplaying` (live mode continues highlighting Machine's last move only).
   - Include `isReplaying` in `ArenaSnapshot` / `isSameArena`; return `null` from `detectMoveTransition` whenever `prev.isReplaying || view.isReplaying`.
   - Clear `shell.pendingNodeFocus = null` when `view.isReplaying` so exiting replay does not steal focus from the History panel.
   - Attach app-root `keydown` listener (ignoring `ctrlKey`/`metaKey`/`altKey`, `SELECT`/`INPUT`/`TEXTAREA`, and targets inside `.history-list`): `ArrowLeft` steps back 1 ply when `history.length > 0`; while replaying, `ArrowRight` steps forward 1 ply, `Home` jumps to ply `0`, and `End`/`Escape` exits replay (`ArrowUp`/`ArrowDown` never intercepted outside `.history-list`).
2. In `src/main.ts`, wire `onSelectReplayPly`, `onStepReplay`, `onExitReplay`, `onCopyTranscript` (using `copyTextToClipboard(controller.getTranscript())`), and `onExportTranscript` (using `downloadTextFile(TRANSCRIPT_FILENAME, controller.getTranscript())`).
3. In `src/styles/main.css`, add theme-tokenized styles across all 4 themes (`warm-stone`, `dark`, `classic-wood`, `slate`) for `.sr-only`, `.status-dot--replay`, `.arena[data-replay='active'] .board-card`, `.history-toolbar`, transport/transcript buttons (including active Return-to-Live CTA), `.history-move-btn` (hover/focus-visible/active/replaying states), `.history-move-placeholder`, and responsive mobile layout (`<= 920px`). Zero inline `style=` attributes.
4. In `tests/renderer.test.ts`, update `makeCallbacks` and add `happy-dom` tests covering clickable move buttons, `aria-current="step"`, `.history-list` preservation across `replayPly` changes, transport & Copy/Export button states and `aria-live` feedback, keyboard scrubbing inside `.history-list` (with focus tracking), scoped app-root shortcuts, `data-replay="active"`, read-only board intersections, both-player replay move markers, replay status banner text, animation suppression, and zero inline `style=` attributes.

**Acceptance criteria:**
- [ ] Replay mode renders `data-replay="active"`, read-only intersections, replay status banner, Advantage Bar for the inspected ply, and last-move markers for both Human and Machine moves
- [ ] Piece motion animations are suppressed when entering, scrubbing, or exiting replay, and `pendingNodeFocus` does not steal focus from the History panel
- [ ] App-root keyboard shortcuts ignore form controls, `.history-list` targets, modifier keys, and `ArrowUp`/`ArrowDown`
- [ ] `bootstrap()` wires Copy/Export to `copyTextToClipboard`/`downloadTextFile` with `controller.getTranscript()`
- [ ] Zero inline `style=` attributes; all new styles are tokenized across all 4 themes and responsive on mobile

**Verification:**
- [ ] Tests pass: `npx vitest run tests/renderer.test.ts tests/controller.test.ts tests/notation.test.ts tests/transcript.test.ts`
- [ ] Typecheck, lint & build pass: `npm run typecheck && npm run lint && npm run build`

**Dependencies:** Task 3

**Files likely touched:**
- `src/ui/renderer.ts`
- `src/main.ts`
- `src/styles/main.css`
- `tests/renderer.test.ts`

**Estimated scope:** Medium (4 files)

---

## Checkpoint: Phase 2 (After Tasks 3–4)

- [ ] `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` pass
- [ ] Zero inline `style=` attributes; `vite.config.ts` production `<meta>` CSP is unchanged
- [ ] Interactive replay, transport controls, Copy/Export, keyboard scrubbing, and replay board rendering are verified

---

## Task 5: Fold changes into `SPEC.md`, close delta spec, update backlog, and run final verification

**Description:** Update `SPEC.md` to document Interactive Move History Replay (read-only scrubbing, transport controls, keyboard shortcuts, and Copy/Export algebraic transcript) and add `src/ui/transcript.ts` / `tests/transcript.test.ts` to the project structure; set `spec/SPEC-history-replay.md` header to `Status: implemented`; check off **Interactive Move History Replay** in `spec/BACKLOG.md` with a link to `spec/SPEC-history-replay.md`; and run the full verification suite.

**Acceptance criteria:**
- [ ] `SPEC.md` accurately documents Interactive Move History Replay and updated file structure
- [ ] `spec/SPEC-history-replay.md` has `Status: implemented` and `spec/BACKLOG.md` checks off **Interactive Move History Replay** linking to it
- [ ] `src/engine/` remains pure/DOM-free with ≥ 90% line/branch coverage, `vite.config.ts` CSP is unchanged, and zero runtime dependencies were added

**Verification:**
- [ ] Full verification: `npm run typecheck && npm run lint && npm test -- --coverage && npm run build`
- [ ] Diff check: `git status` and `git diff --stat` confirm only expected files changed

**Dependencies:** Task 4

**Files likely touched:**
- `SPEC.md`
- `spec/SPEC-history-replay.md`
- `spec/BACKLOG.md`

**Estimated scope:** Small (3 files)

---

## Checkpoint: Complete

- [ ] All acceptance criteria in `spec/SPEC-history-replay.md` satisfied
- [ ] `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` pass cleanly
- [ ] Ready for human review
