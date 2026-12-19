# Implementation Plan: Interactive Move History Replay

Source spec: [`spec/SPEC-history-replay.md`](../spec/SPEC-history-replay.md)

## Overview

Add interactive, read-only move history scrubbing (clicking any move entry, transport controls, and keyboard arrow-key navigation) plus plain-text algebraic transcript copy/export to **Nine Men's Morris**. Pure transcript formatting lives in `src/engine/notation.ts`, guarded clipboard and Blob export helpers live in `src/ui/transcript.ts`, `GameController` manages an immutable per-ply `timeline` and read-only `replayPly` cursor, `src/ui/historyPanel.ts` upgrades to a persistent in-place panel with transport controls and keyboard scrubbing, and `src/ui/renderer.ts`, `src/main.ts`, and `src/styles/main.css` render replay framing, read-only board states, both-player move highlights, and scoped root keyboard shortcuts — keeping `src/engine/` 100% pure/DOM-free, preserving the strict production CSP (zero inline `style=` attributes), and avoiding layout shift or focus loss.

## Architecture Decisions

- **Pure transcript formatter (`src/engine/notation.ts`)**: Export `TranscriptOptions` and `formatTranscript(history, options)` producing the 3-line header (`Nine Men's Morris`, `Order: ...`, `Result: ...`) plus ` | `-separated numbered turn pairs (unambiguous with capture notation like `d7 ×g4`).
- **Guarded browser clipboard & export module (`src/ui/transcript.ts`)**: Export `TRANSCRIPT_FILENAME = 'nine-men-morris-moves.txt'`, `copyTextToClipboard(text)` (Clipboard API with `.sr-only` `<textarea>` + `document.execCommand('copy')` fallback, zero inline `style=`), and `downloadTextFile(filename, content)` (guarded `Blob` + `<a download>` + async `URL.revokeObjectURL`).
- **Immutable per-ply timeline in `GameController` (`src/ui/controller.ts`)**: Track `timeline: readonly GameState[]` with invariant `timeline.length === history.length + 1` (updating the tail entry when a capture resolves the current ply and storing `timeline` in `UndoSnapshot`). Track `replayPly: number | null` (`null` = live, `0` = start, `1..N-1` = historical ply). `ViewState.game` and `ViewState.evaluation` reflect the displayed state, alongside `replayPly`, `isReplaying`, and `liveResult`. Scheduled Machine turns complete cleanly in the background without pulling the user out of replay.
- **Persistent, in-place History Panel (`src/ui/historyPanel.ts`)**: Mirror `createTopBar`/`updateTopBar` with `createHistoryPanel`/`updateHistoryPanel`. Keep `.history-header`, `.history-toolbar` (`Start`, `Prev`, `Next`, `Live`, `Copy`, `Export`), and `.sr-only` `aria-live="polite"` feedback node mounted persistently; rebuild `.history-body` (`.history-empty` vs `.history-columns` + `.history-list`) only when `history` or `startingPlayer` changes; toggle `aria-current="step"`, active classes, header counter, and transport `disabled` states in place when only `replayPly` changes so keyboard focus and `.history-list` DOM identity are preserved.
- **Read-only Replay Board & Scoped Keyboard Shortcuts (`src/ui/renderer.ts`, `src/styles/main.css`)**: Render replay status banner (`status-dot--replay`), set `data-replay="active" | "live"` on `shell.arena` for zero-shift framing, disable all board intersections in replay mode, render last-move markers for **either** player while replaying, suppress animations whenever `prev.isReplaying || view.isReplaying`, clear `shell.pendingNodeFocus` during replay, and attach scoped keyboard scrubbing inside `.history-list` (`ArrowLeft`/`ArrowUp`, `ArrowRight`/`ArrowDown`, `Home`, `End`, `Escape`) and at the app root (`ArrowLeft`/`ArrowRight`/`Home`/`End`/`Escape`, skipping form inputs, `.history-list`, modifier keys, and `ArrowUp`/`ArrowDown`).

## Dependency Graph

```text
src/engine/notation.ts (TranscriptOptions, formatTranscript)
    │
    ├──► tests/notation.test.ts
    │
    ├──► src/ui/transcript.ts (TRANSCRIPT_FILENAME, copyTextToClipboard, downloadTextFile)
    │         │
    │         └──► tests/transcript.test.ts
    │
    └──► src/ui/controller.ts (timeline, replayPly, selectReplayPly, stepReplay, exitReplay, getTranscript)
              │
              ├──► tests/controller.test.ts
              │
              └──► src/ui/historyPanel.ts + src/ui/renderer.ts + src/main.ts + src/styles/main.css
                        │
                        └──► tests/renderer.test.ts (history panel, transport, copy/export, keyboard, replay board)
```

## Task List

### Phase 1: Pure Transcript Formatter, Export Helpers & Controller Replay State

- [x] Task 1: Add pure `formatTranscript` (`src/engine/notation.ts`) and browser clipboard/download helpers (`src/ui/transcript.ts`) with unit tests (`tests/notation.test.ts`, `tests/transcript.test.ts`)
- [x] Task 2: Add immutable `timeline`, `replayPly` cursor, replay methods (`selectReplayPly`, `stepReplay`, `exitReplay`, `getTranscript`), and `ViewState` extensions in `src/ui/controller.ts` (plus type stubs in `src/ui/renderer.ts` / `tests/renderer.test.ts`) with controller unit tests (`tests/controller.test.ts`)

### Checkpoint: Phase 1

- [x] `npm test`, `npm run typecheck`, and `npm run lint` pass
- [x] `src/engine/` remains 100% pure/DOM-free with ≥ 90% line/branch coverage
- [x] Transcript formatting, clipboard/download guards, timeline invariants, and controller replay lifecycle are verified

### Phase 2: Interactive History Panel, Replay Rendering, Keyboard Scrubbing & Styling

- [x] Task 3: Upgrade `src/ui/historyPanel.ts` to persistent `createHistoryPanel`/`updateHistoryPanel` with transport controls, Copy/Export actions + `aria-live` feedback, clickable `<button data-ply>` entries, in-place selection updates, and `.history-list` keyboard navigation
- [x] Task 4: Integrate replay mode into `src/ui/renderer.ts`, `src/main.ts`, and `src/styles/main.css` (replay status banner, `data-replay` framing, read-only intersections, both-player replay move markers, animation suppression, `pendingNodeFocus` guard, scoped root keyboard shortcuts, `bootstrap()` wiring, 4-theme CSS + `.sr-only`) and add `happy-dom` DOM tests in `tests/renderer.test.ts`

### Checkpoint: Phase 2

- [x] `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` pass
- [x] Zero inline `style=` attributes; production `<meta>` CSP in `vite.config.ts` is unchanged
- [x] Clicking moves, transport buttons, Copy/Export, keyboard scrubbing, and replay board rendering all work without focus loss or animation replay

### Phase 3: Spec Closure & Final Verification

- [x] Task 5: Fold Interactive Move History Replay into `SPEC.md`, mark `spec/SPEC-history-replay.md` `Status: implemented`, check off **Interactive Move History Replay** in `spec/BACKLOG.md`, and run full verification (`npm run typecheck && npm run lint && npm test -- --coverage && npm run build`)

### Checkpoint: Complete

- [x] All acceptance criteria in `spec/SPEC-history-replay.md` satisfied
- [x] `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` pass cleanly
- [x] Ready for human review

## Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Focus loss when scrubbing history with arrow keys | Med | Update header count, transport `disabled` states, `aria-current="step"`, and active classes in place inside `updateHistoryPanel` (never rebuilding `.history-list` on `replayPly` change), and move focus to the newly active `.history-move-btn` (or `.history-list` at ply `0`). |
| Spurious piece animations or sounds when entering, scrubbing, or exiting replay | Med | Guard `detectMoveTransition` with `prev.isReplaying || view.isReplaying` and keep all controller replay methods silent (`soundPlayer.play` never invoked). |
| Capture updates breaking `timeline.length === history.length + 1` | High | Replace `timeline[timeline.length - 1]` whenever `commitMove` updates the final `HistoryEntry` on a capture, store `timeline` in `UndoSnapshot`, and assert the invariant across placements, moves, flies, captures, Undo, and New Game in `tests/controller.test.ts`. |
| Root arrow-key shortcuts interfering with `<select>`, page scrolling, or browser back/forward | Med | Skip `SELECT`/`INPUT`/`TEXTAREA` and targets inside `.history-list`, ignore events with `ctrlKey`/`metaKey`/`altKey`, and never intercept `ArrowUp`/`ArrowDown` outside `.history-list`. |
| Inline `style=` attributes in clipboard fallback `<textarea>` or replay highlights violating production CSP | High | Use `.sr-only` CSS class for fallback `<textarea>` and `data-replay="active" \| "live"` attribute + CSS rules in `src/styles/main.css`; assert zero inline `style=` attributes in `tests/renderer.test.ts` and `tests/transcript.test.ts`. |
| Hidden `.history-empty` node polluting `.history-panel` `textContent` | Low | Mount `.history-empty` vs `.history-columns` + `.history-list` cleanly inside `.history-body` only when `history` or `startingPlayer` changes. |

## Open Questions

None — scope and out-of-scope deferrals were locked in [`spec/SPEC-history-replay.md`](../spec/SPEC-history-replay.md).
