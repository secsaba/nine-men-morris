# Spec Delta: UI Focus Fix & DOM Unit Tests

Status: implemented
Module ID: `ui-focus-tests` (see `spec/capability-map.md`)

## Objective

Fix stale keyboard focus restoration in `src/ui/renderer.ts` and establish an automated DOM unit test suite (`tests/renderer.test.ts` powered by `happy-dom`), implementing the deferred **Clear stale `pendingNodeFocus`** and **Add DOM unit tests** items from `SPEC.md`.

This also provides the DOM testing foundation for subsequent V2 UI modules (`first-player-choice` and `undo-history`).

## Current Behavior

See `SPEC.md` (_Out of Scope (Deferred) → Post-Launch Engineering Polish_) and `src/ui/renderer.ts`:

- `shell.pendingNodeFocus` captures the focused board node selector before re-rendering `shell.arena`, and restores focus when `!view.isMachineThinking && view.game.phase !== 'gameOver'`.
- However, `shell.pendingNodeFocus` is **not cleared** when:
  1. `view.game.phase === 'gameOver'`, so starting a New Game later can unexpectedly pull focus from the New Game button back onto a stale board node.
  2. The user intentionally focuses a control outside `shell.arena` (such as a Difficulty button or New Game button) during a Machine turn, causing focus to be yanked back to the board when the Machine finishes thinking.
- `tests/` currently covers only `board.ts`, `rules.ts`, `ai.ts`, and `controller.ts` in Node; `src/ui/renderer.ts` has no automated DOM tests.

## New Behavior

1. **Stale Focus Clearing (`src/ui/renderer.ts`)**
   - Whenever `view.game.phase === 'gameOver'`, `shell.pendingNodeFocus` is immediately cleared (`null`).
   - Whenever focus moves intentionally to an element outside `shell.arena` (i.e., `document.activeElement` is non-null, not `document.body`, not `document.documentElement`, and not contained within `shell.arena`), `shell.pendingNodeFocus` is cleared (`null`) — handled both during `renderApp` and via a `focusin` listener on the shell root so header focus during an async Machine turn clears the pending board focus immediately.
   - When the user activates a board node via keyboard and focus falls to `document.body` while the board re-renders across the Machine's turn, focus is still restored to the same node (if still interactive) or to the first interactive board node (`.node-group--interactive[tabindex="0"]`).

2. **DOM Test Harness & Suite (`package.json`, `tests/renderer.test.ts`)**
   - Add `happy-dom` as a `devDependency` in `package.json` (zero runtime dependencies).
   - Keep Vitest's default `node` environment in `vitest.config.ts`; opt `tests/renderer.test.ts` into DOM testing via the file-level pragma `// @vitest-environment happy-dom`.
   - `tests/renderer.test.ts` verifies:
     - **Board & tray rendering**: 24 SVG board nodes, accessible `role="button"` / `aria-label`, and accurate remaining/captured piece counts in Human and Machine trays.
     - **`aria-live` status updates**: Persistent live region updates accurately across placing, moving, flying, pending capture, Machine thinking, win, and draw states.
     - **Keyboard navigation**: Pressing `Enter` or `Space` on an interactive node invokes `onNodeSelect(node)`; non-interactive nodes (`tabindex="-1"`) do not trigger selection.
     - **Focus restoration**: Focus on a board node is restored after a Machine thinking cycle when focus fell to `document.body`, with fallback to the first interactive node if the original node is no longer interactive.
     - **Stale focus clearing**: Focus is **not** stolen back to the board when (a) the game ends (`phase === 'gameOver'`) and a New Game starts from the header button, or (b) the user focuses a header control (Difficulty or New Game) while the Machine is thinking.

## Success Criteria

1. `npm test` runs `tests/renderer.test.ts` under `happy-dom` alongside all existing Node tests, and every test passes.
2. Focusing a header control during a Machine turn keeps focus on that header control after the Machine move finishes rendering (verified by unit test).
3. Reaching `gameOver` clears `pendingNodeFocus` so clicking/activating New Game does not steal focus back to a stale board node (verified by unit test).
4. Keyboard play on the board still restores focus to the board after a Machine turn when the user has not focused another control (verified by unit test).
5. `package.json` has zero `dependencies` (`happy-dom` is in `devDependencies` only).
6. **Non-regression**: `npm run typecheck`, `npm run lint`, `npm test -- --coverage` (≥ 90% lines/branches on `src/engine/`), and `npm run build` all pass cleanly.

## Boundaries

Inherits all boundaries from `SPEC.md`, with the following deltas:

- **Always**:
  - Keep `happy-dom` in `devDependencies` only and opt in per-file (`// @vitest-environment happy-dom`) so engine/AI tests remain in fast Node mode.
- **Ask first**:
  - Changing Vitest's global test environment or coverage thresholds.
- **Never**:
  - Modify `src/engine/` logic as part of this change.
  - Add runtime npm dependencies.

## Open Questions

None blocking.
