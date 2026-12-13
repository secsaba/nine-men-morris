# Implementation Plan: Nine Men's Morris — V2

Source spec: `spec/capability-map.md` (`spec/SPEC-security-hardening.md`, `spec/SPEC-ui-focus-tests.md`, `spec/SPEC-first-player-choice.md`, `spec/SPEC-undo-history.md`)

## Overview

Deliver four approved V2 modules in dependency order while keeping the pure `src/engine/` architecture, zero runtime dependencies, and ≥ 90% engine test coverage intact:

1. **`security-hardening`** — Pin GitHub Actions to commit SHAs, inject a strict build-only `<meta>` CSP in `vite.config.ts`, and bump `flake.nix` to `nixos-26.11`.
2. **`ui-focus-tests`** — Establish a `happy-dom` DOM unit test suite (`tests/renderer.test.ts`) and fix stale `pendingNodeFocus` restoration in `src/ui/renderer.ts`.
3. **`first-player-choice`** — Allow choosing whether Human or Machine moves first on the next New Game (`First: You | Machine` header toggle, `startingPlayer` in `GameState`, and Machine opening turn scheduling).
4. **`undo-history`** — Add pure algebraic move notation (`src/engine/notation.ts`), a Human decision-point undo stack and history log in `GameController`, and an accessible Undo button plus scrollable Move History panel in `src/ui/renderer.ts`.

## Architecture Decisions

- **Build-only CSP injection (`vite.config.ts`)**: Use a small Vite plugin with `apply: 'build'` and `transformIndexHtml` so production `dist/index.html` ships a strict CSP (`default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'`) with zero `'unsafe-inline'`, while `npm run dev` HMR remains unaffected.
- **Per-file `happy-dom` opt-in**: Keep Vitest's default `node` environment in `vitest.config.ts` and opt `tests/renderer.test.ts` into DOM mode with `// @vitest-environment happy-dom`, keeping engine/AI tests fast and `package.json` free of runtime dependencies.
- **Separate `startingPlayer` vs `firstPlayer` preference**: Record `startingPlayer: Player` on `GameState` for the *active* game, while `GameController` holds `firstPlayer: Player` as the preference for the *next* New Game. Toggling `First: You | Machine` mid-game never resets the current board, and `undo-history` always knows who started the active game.
- **Decision-point undo snapshots**: `GameController` snapshots `{ game, history }` immediately before each Human placement or move (`!pendingCapture`). Popping one snapshot cleanly rewinds Machine's reply + Human's last action (or cancels a pending capture, cancels Machine thinking, or exits `gameOver`) and restores exact `positionCounts` and `halfMovesSinceCapture` for draw rules.
- **Pure notation formatter (`src/engine/notation.ts`)**: Keep algebraic formatting (`d7`, `d7 ×g4`, `d7–d6`, `d7–d6 ×g4`) pure and DOM-free inside `src/engine/`, reusing `NODE_LABELS` from `src/engine/board.ts`.

## Dependency Graph

```text
Phase 1: security-hardening (independent)
  Task 1 (Pin GitHub Actions SHAs)
  Task 2 (Build-only <meta> CSP in vite.config.ts)
  Task 3 (Bump flake.nix to nixos-26.11 + flake.lock)

Phase 2: ui-focus-tests (independent of Phase 1; foundation for Phases 3–4)
  Task 4 (Add happy-dom devDependency + baseline tests/renderer.test.ts)
    └── Task 5 (Fix stale pendingNodeFocus on gameOver & outside-arena focus)
          │
          ▼
Phase 3: first-player-choice
  Task 6 (Engine startingPlayer in GameState & createInitialState)
    └── Task 7 (Controller firstPlayer preference & Machine opening turn)
          └── Task 8 (Header First: You | Machine toggle UI + DOM tests)
                │
                ▼
Phase 4: undo-history
  Task 9 (Pure algebraic move notation in src/engine/notation.ts + tests)
    └── Task 10 (Controller undo stack & history log + tests)
          └── Task 11 (Header Undo button & Move History panel UI + DOM tests)
                │
                ▼
Final Checkpoint: Fold V2 into SPEC.md & mark delta specs implemented
```

## Task List

### Phase 1: `security-hardening`
- [x] Task 1: Pin GitHub Actions to verified 40-char commit SHAs in `.github/workflows/deploy.yml`
- [x] Task 2: Inject strict build-only `<meta>` CSP in `vite.config.ts`
- [x] Task 3: Bump `flake.nix` to `nixos-26.11` and refresh `flake.lock`

### Checkpoint: `security-hardening`
- [x] All 5 actions pinned to verified SHAs; `dist/index.html` contains strict CSP; `flake.nix` targets `nixos-26.11`; `npm run typecheck && npm run lint && npm test && npm run build` passes

### Phase 2: `ui-focus-tests`
- [x] Task 4: Add `happy-dom` devDependency and baseline DOM unit tests in `tests/renderer.test.ts`
- [x] Task 5: Clear stale `pendingNodeFocus` on `gameOver` and outside-arena focus in `src/ui/renderer.ts`

### Checkpoint: `ui-focus-tests`
- [x] `npm test` runs `tests/renderer.test.ts` under `happy-dom` alongside Node tests; stale-focus regressions covered; zero runtime dependencies

### Phase 3: `first-player-choice`
- [x] Task 6: Add `startingPlayer` to `GameState` and `createInitialState(startingPlayer)` in `src/engine/`
- [x] Task 7: Add `firstPlayer` preference and Machine opening turn scheduling in `GameController`
- [x] Task 8: Add accessible `First: You | Machine` header toggle in `src/ui/renderer.ts`, `src/main.ts`, and `src/styles/main.css`

### Checkpoint: `first-player-choice`
- [x] Toggling `First` updates preference without resetting current game; `New Game` starts with chosen player; engine coverage ≥ 90%; DOM tests pass

### Phase 4: `undo-history`
- [x] Task 9: Implement pure algebraic move notation (`src/engine/notation.ts`, `HistoryEntry`) with unit tests
- [ ] Task 10: Implement undo snapshot stack and history log in `GameController` with unit tests
- [ ] Task 11: Add header Undo button and scrollable Move History panel in `src/ui/renderer.ts`, `src/main.ts`, and `src/styles/main.css`

### Checkpoint: Complete
- [ ] All acceptance criteria across all four `spec/SPEC-*.md` files satisfied
- [ ] `npm run typecheck && npm run lint && npm test -- --coverage && npm run build` passes cleanly (≥ 90% lines/branches on `src/engine/`)
- [ ] Update `SPEC.md` and mark all four `spec/SPEC-*.md` files `Status: implemented`

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Network access needed to verify upstream GitHub Action commit SHAs or run `nix flake update` / `npm install -D happy-dom` | Medium | Verify each SHA via `git ls-remote` or GitHub API (never guess SHAs); if Nix is unavailable locally, document `nix flake update` clearly or run it with user approval. |
| `happy-dom` SVG / `focus()` quirks compared to real browsers | Low | Test `document.activeElement` explicitly on focusable `SVGElement` / `HTMLElement` targets and verify `focusin` bubbling in `tests/renderer.test.ts`, plus manual browser check. |
| Orphaned Machine `setTimeout` firing after `undo()` or `newGame()` | High | Always invoke `clearTimer()` and reset `isMachineThinking = false` before restoring state; verify with fake timers (`vi.useFakeTimers()`) in `tests/controller.test.ts`. |
| Header controls crowding mobile viewports once `First` and `Undo` are added | Medium | Use wrapping flex groups and compact pill styling in `src/styles/main.css`, and verify desktop + mobile layout in browser. |

## Open Questions

None — all four module specs were reviewed and approved before planning.
