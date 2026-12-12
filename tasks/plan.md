# Implementation Plan: Nine Men's Morris — V1

Source spec: SPEC.md

## Overview

Build a static, browser-playable Nine Men's Morris game against a selectable-difficulty AI opponent (Easy / Medium / Hard), using TypeScript, Vite, and vanilla SVG/CSS with zero runtime dependencies. The development environment is managed via a Nix flake (`flake.nix`), and production deployment to GitHub Pages is automated via GitHub Actions.

## Architecture Decisions

- **Pure, DOM-free engine (`src/engine/`)**: Board topology, game rules, and minimax AI have zero browser dependencies and use immutable state transitions. This makes rules and AI fast and deterministic to test in Vitest.
- **Standard 24-node indexing**: Nodes `0..23` map clockwise across outer (`0..7`), middle (`8..15`), and inner (`16..23`) rings with fixed SVG coordinates in `src/engine/board.ts`, guaranteeing exact alignment between graph edges, mills, and rendered lines.
- **Minimax with alpha-beta pruning (`src/engine/ai.ts`)**:
  - Easy: shallow search / heuristic with slight randomness among top moves.
  - Medium: depth-3 alpha-beta search evaluating material, mills, 2-in-a-row threats, and mobility.
  - Hard: depth-5 alpha-beta search with move ordering (captures and mill-forming moves first) and a time cap (≤ 1.5s), invoked asynchronously via `setTimeout` so the browser paints the human move and "thinking" indicator before the AI computes.
- **Declarative SVG rendering (`src/ui/renderer.ts`)**: Re-renders the SVG board, piece trays, legal-move highlights, capturable-piece highlights, and last-machine-move indicators from a single `ViewState` snapshot, eliminating stale DOM state bugs.
- **GitHub Pages compatibility**: `vite.config.ts` sets `base: './'` so all built assets resolve cleanly under any repository subpath.

## Dependency Graph

```text
Task 1 (Nix flake + Vite/TS/Vitest/ESLint scaffold)
  ├── Task 2 (Board topology + immutable types)
  │     └── Task 3 (Placement, mill detection & capture rules)
  │           └── Task 4 (Movement, flying, win & draw rules)
  │                 ├── Task 5 (Easy / Medium / Hard AI engine)
  │                 └── Task 6 (Aesthetic SVG board + piece trays + layout)
  │                       └── Task 7 (Interactive controller, legal-move & AI-move highlights)
  └── Task 8 (GitHub Pages workflow + README) [after Task 7]
```

## Task List

### Phase 1: Foundation
- [x] Task 1: Project scaffold with Nix flake, TypeScript, Vite, Vitest, and ESLint
- [ ] Task 2: 24-node board topology, mill definitions, and immutable game types

### Checkpoint: Foundation
- [ ] `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` all pass

### Phase 2: Pure Rules & AI Engine
- [ ] Task 3: Placement phase, mill detection, and protected-mill capture rules
- [ ] Task 4: Movement phase, Flying at 3 pieces, legal destinations, win and draw detection
- [ ] Task 5: Machine AI opponent (Easy / Medium / Hard minimax with alpha-beta pruning)

### Checkpoint: Engine Complete
- [ ] All engine unit tests pass with ≥ 90% coverage on `src/engine/`
- [ ] Hard AI completes moves within ≤ 1.5s on mid-game positions

### Phase 3: Aesthetic UI & Interactive Gameplay
- [ ] Task 6: Minimalist SVG board, responsive layout, status header, and remaining/captured piece trays
- [ ] Task 7: Interactive game controller, legal-move highlighting, capture prompts, and machine last-move indicators

### Checkpoint: Playable Game
- [ ] Full game playable end-to-end in browser (Placement → Movement → Flying → Win/Draw)
- [ ] Remaining/captured pieces, legal moves, and machine moves are visually clear and keyboard-accessible

### Phase 4: Deployment & Polish
- [ ] Task 8: GitHub Actions Pages deployment workflow and README

### Checkpoint: Complete
- [ ] All acceptance criteria in `SPEC.md` met
- [ ] `npm run typecheck && npm run lint && npm test && npm run build` passes cleanly
- [ ] Ready for `/review` and `/ship`

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Hard AI search exceeds 1.5s during Flying phase (high branching factor when both players have 3 pieces) | Medium | Cap depth dynamically when branching factor is high (e.g., flying phase) and enforce a wall-clock time budget in iterative deepening / alpha-beta search. |
| Subtle Nine Men's Morris rule edge cases (double mill, all opponent pieces in mills, move-blocking win on placement→movement transition) | High | Write dedicated unit tests in `tests/rules.test.ts` for each edge case before implementing (TDD). |
| Nix flake lock or Node version mismatch on developer machine | Low | Target standard `nixpkgs` (`nixos-24.11`) with `nodejs_22` and verify `nix flake check` / `nix develop` if Nix is installed. |
| Broken asset paths on GitHub Pages subpath | Medium | Configure Vite `base: './'` and verify `dist/index.html` uses relative paths only. |

## Open Questions

None — ready for human review and approval before starting Task 1.
