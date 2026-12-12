# Spec: Nine Men's Morris — V1

## Objective

Build a clean, aesthetic, playable **Nine Men's Morris** web game hosted on **GitHub Pages**, where a human player competes against a computer opponent (Machine) with selectable difficulty. The project's development environment is reproducibly configured via a **Nix flake** (`flake.nix`).

### Core User Experience & Functional Requirements

1. **Standard Nine Men's Morris Rules (with Flying & Draw Detection)**
   - 24 board intersections arranged in 3 concentric squares connected at the four midpoints.
   - **Phase 1 — Placement**: Each player starts with 9 pieces and alternates placing one piece per turn on any empty intersection. Human plays first (Light/Warm Stone); Machine plays second (Dark/Obsidian).
   - **Phase 2 — Movement**: Once all 18 pieces have been placed, players alternate sliding one of their pieces along a board line to an adjacent empty intersection.
   - **Phase 3 — Flying**: When a player is reduced to exactly 3 pieces (after placement ends), their pieces may jump ("fly") to *any* empty intersection on the board.
   - **Mills & Capturing**: Forming a line of 3 of your own pieces along a board line (a "mill") immediately grants a capture of one opponent piece. Opponent pieces currently in a mill cannot be captured *unless* every opponent piece on the board is part of a mill.
   - **Win / Draw Conditions**:
     - A player wins when the opponent is reduced to 2 pieces (after placement) or has no legal moves on their turn.
     - A draw is declared on **threefold position repetition** or **50 consecutive half-moves without a capture** (once placement is complete).

2. **Machine Opponent (AI)**
   - Selectable difficulty levels:
     - **Easy**: Shallow search / heuristic with slight randomness so beginners can win.
     - **Medium**: Minimax with alpha-beta pruning (moderate depth) evaluating material, mills, potential mills (2-in-a-row), and mobility.
     - **Hard**: Deeper minimax with alpha-beta pruning, move ordering, and endgame/flying awareness, responding within ≤ 1.5s per move without freezing the UI.
   - Changing difficulty starts cleanly or applies to subsequent machine moves (user can also start a New Game at any time).

3. **Simple, Aesthetic Visuals & Board Clarity**
   - Crisp, scalable **SVG** board with a warm, tactile minimalist aesthetic (clean geometry, subtle elevation/shadows, high-contrast pieces, responsive desktop & mobile layout).
   - **Remaining & Captured Piece Visibility**: Dedicated, always-visible trays for both Human and Machine showing:
     - **Remaining pieces to place** (unplaced pool during Phase 1, clearly counting down from 9 to 0).
     - **Taken / captured pieces** (clearly stacked/displayed per player so advantage is obvious at a glance).
   - **Machine Move Visibility**: When the machine acts, its move is unmistakably highlighted until the human's next action:
     - Placement: pulsing/accented ring on the placed piece.
     - Slide / Fly: subtle directional indicator / ghost ring at the origin intersection + highlighted ring on the destination piece.
     - Capture: distinct visual indicator on the intersection where the human piece was removed.
   - **Legal Move Highlighting**: During the Movement and Flying phases (when no pieces remain to add), selecting one of the human player's pieces highlights **every legal destination intersection** on the board (adjacent empty nodes in Moving phase; all empty nodes in Flying phase). Clicking a highlighted intersection executes the move; clicking another owned piece switches selection; clicking the selected piece again deselects it.
   - **Capture Prompt Highlighting**: When the human forms a mill, all legally capturable opponent pieces are highlighted so the player knows exactly which pieces can be taken.
   - **Status & Controls**: Compact header/panel displaying current turn, current phase/prompt (e.g., *"Your turn — place a piece"*, *"Mill! Choose a machine piece to remove"*, *"Machine is thinking..."*), difficulty selector, and New Game button.

4. **Nix Flake Development Environment & GitHub Pages Deployment**
   - `flake.nix` provides a reproducible `devShell` (`nix develop`) with Node.js 22 LTS, npm, and standard dev utilities.
   - GitHub Actions workflow (`.github/workflows/deploy.yml`) runs lint/tests, builds the static bundle (`base: './'`), and deploys `dist/` to GitHub Pages on pushes to `main`.

---

## Tech Stack

- **Language**: TypeScript 5.x (strict mode)
- **Bundler / Dev Server**: Vite 6.x (configured with `base: './'` for GitHub Pages)
- **Rendering & Styling**: Vanilla HTML5 + SVG + modern CSS (CSS custom properties, Flexbox/Grid, no runtime UI framework)
- **Testing**: Vitest 3.x (unit & integration tests for engine, rules, and AI)
- **Linting & Formatting**: ESLint 9 (flat config) + Prettier
- **Dev Environment**: Nix Flakes (`flake.nix` + `flake.lock`, `nixpkgs` `nixos-24.11` or `nixos-unstable`)
- **CI / Hosting**: GitHub Actions (`actions/deploy-pages`) → GitHub Pages

---

## Commands

All commands run inside `nix develop` (or any environment with Node.js 22+):

```bash
# Enter reproducible dev shell
nix develop

# Install dependencies
npm ci

# Start local dev server (HMR)
npm run dev

# Type-check without emitting
npm run typecheck

# Run unit & integration tests
npm test

# Run tests with coverage report
npm test -- --coverage

# Lint and check formatting
npm run lint

# Auto-fix lint / formatting issues
npm run lint:fix

# Build production static bundle for GitHub Pages (outputs to dist/)
npm run build

# Preview production build locally
npm run preview
```

---

## Project Structure

```text
nine-men-morris/
├── flake.nix                  # Nix flake devShell (Node.js 22, npm, tools)
├── flake.lock                 # Pinned Nix inputs
├── index.html                 # Entry HTML shell
├── package.json               # Scripts & devDependencies
├── tsconfig.json              # Strict TypeScript configuration
├── vite.config.ts             # Vite build config (base: './')
├── vitest.config.ts           # Vitest configuration
├── eslint.config.js           # ESLint flat config
├── .github/
│   └── workflows/
│       └── deploy.yml         # CI: typecheck, lint, test, build & deploy to GitHub Pages
├── src/
│   ├── main.ts                # App bootstrap & wiring
│   ├── styles/
│   │   └── main.css           # Design tokens, responsive layout, animations
│   ├── engine/
│   │   ├── board.ts           # 24-node graph, adjacency list, 16 mill lines, SVG coordinates
│   │   ├── types.ts           # Core immutable game state & move types
│   │   ├── rules.ts           # Pure rules engine: legal moves, mills, captures, win/draw
│   │   └── ai.ts              # Easy / Medium / Hard AI (minimax + alpha-beta pruning)
│   └── ui/
│       ├── renderer.ts        # SVG board renderer, piece trays, move/legal highlights
│       └── controller.ts      # User interaction, selection state, async AI turn scheduling
└── tests/
    ├── board.test.ts          # Graph symmetry, adjacency, mill definitions
    ├── rules.test.ts          # Placement, movement, flying, mill/capture edge cases, win/draw
    └── ai.test.ts             # Legal move generation, mill capture priority, difficulty bounds & latency
```

---

## Code Style

- **Pure, immutable engine**: `src/engine/` has zero DOM dependencies and never mutates input state; every transition returns a new `GameState`.
- **Strict TypeScript**: `strict: true`, `noUncheckedIndexedAccess: true`, explicit return types on exported functions, no `any`.
- **Naming**: `camelCase` for functions/variables, `PascalCase` for types/interfaces, `UPPER_SNAKE_CASE` for module constants.
- **Formatting**: Prettier defaults (2-space indent, single quotes, semicolons, 100-char print width).

Example style (`src/engine/rules.ts`):

```ts
export function getLegalDestinations(state: GameState, from: NodeId): readonly NodeId[] {
  if (state.phase !== 'moving' || state.pendingCapture) {
    return [];
  }
  if (state.board[from] !== state.currentPlayer) {
    return [];
  }
  const canFly = countPiecesOnBoard(state.board, state.currentPlayer) === 3;
  const candidates = canFly ? ALL_NODES : ADJACENCY[from];
  return candidates.filter((node) => state.board[node] === null);
}
```

---

## Testing Strategy

- **Framework**: Vitest (`tests/*.test.ts`), fast headless execution in Node.
- **What we test**:
  1. **Board topology (`tests/board.test.ts`)**: All 24 nodes have symmetric adjacency, 16 valid mills of length 3, every node belongs to 2 mills.
  2. **Rules engine (`tests/rules.test.ts`)**:
     - Placement phase transitions to Moving phase only after all 18 pieces are placed.
     - Legal move highlighting returns adjacent empty nodes in Moving phase and all empty nodes when the player has 3 pieces (Flying).
     - Mill detection (including double-mill formations granting a capture, and sliding a piece out and back into a mill).
     - Mill protection: opponent pieces in a mill are protected *unless* all opponent pieces are in mills.
     - Win conditions: opponent reduced to 2 pieces (post-placement) or opponent has zero legal moves.
     - Draw conditions: threefold repetition and 50-move no-capture rule.
  3. **AI engine (`tests/ai.test.ts`)**:
     - Always returns a legal move across Placement, Moving, Flying, and Capture states at all 3 difficulties.
     - Medium/Hard immediately takes a winning capture or completes an obvious mill.
     - Hard completes a move within the 1.5s budget on representative mid-game positions.
- **Coverage target**: ≥ 90% line/branch coverage on `src/engine/`.
- **Manual / Visual check**: Verify responsive layout, piece trays, legal-move highlights, and machine move indicators in a real browser (`npm run dev` / `npm run preview`).

---

## Boundaries

- **Always**:
  - Keep `src/engine/` 100% pure and framework/DOM-free.
  - Run `npm run typecheck`, `npm run lint`, and `npm test` before committing.
  - Ensure all interactive board intersections are keyboard-accessible (`tabindex`, `Enter`/`Space`, `aria-label`) with WCAG AA contrast.
  - Keep `vite.config.ts` compatible with GitHub Pages subpath hosting (`base: './'`).
- **Ask first**:
  - Adding any runtime npm dependency (V1 targets zero runtime dependencies).
  - Changing the Nix flake nixpkgs channel or adding heavy native build tools.
  - Changing the ruleset (e.g., disabling flying or changing draw thresholds).
- **Never**:
  - Commit secrets, build artifacts (`dist/`), or `node_modules/`.
  - Block the browser main thread for multi-second synchronous AI searches without yielding.
  - Delete or weaken failing tests to make CI pass.

---

## Success Criteria

1. `nix develop` enters a working shell where `npm ci && npm run build && npm test` succeeds cleanly.
2. A user can play a complete game of Nine Men's Morris against the Machine through Placement, Movement, Flying, Capturing, and Win/Draw detection without rule bugs.
3. Unplaced (remaining) pieces and taken (captured) pieces for both players are clearly visible at all times.
4. Every Machine move (placement, slide/fly origin→destination, and any capture) is visually highlighted so the user can immediately spot what the Machine just did.
5. In Movement and Flying phases, selecting any owned piece highlights all legal destination intersections and allows clicking any highlighted node to move.
6. All 3 AI difficulties (Easy, Medium, Hard) play legal moves, feel noticeably distinct, and respond within ≤ 1.5s.
7. `npm run build` produces a self-contained static `dist/` folder that works when served from a GitHub Pages subpath (e.g., `https://<user>.github.io/nine-men-morris/`), deployed automatically via `.github/workflows/deploy.yml`.
8. Engine unit test suite passes with ≥ 90% coverage on `src/engine/`.

---

## Out of Scope (Deferred)

### V2 Features
- **Choice of who goes first** (Human always moves first in V1) — deferred to V2 to keep V1 controls minimal.
- **Undo move & move history notation** — deferred to V2.
- **Local 2-player (Pass & Play) mode** — deferred to V2.
- **Online multiplayer / matchmaking / leaderboards** — requires backend infrastructure; incompatible with pure static GitHub Pages.
- **Sound effects & custom board themes** — polish deferred to V2.

### Post-Launch Engineering Polish
- **Offload Hard AI to a Vite Web Worker** — keeps the main thread completely responsive during the ~900ms Hard search.
- **Clear stale `pendingNodeFocus` in `src/ui/renderer.ts`** — prevent board focus restoration when `phase === 'gameOver'` or when the user focuses a header control during a Machine turn.
- **Add DOM unit tests (`tests/renderer.test.ts` with `happy-dom`)** — automated coverage for keyboard navigation, `aria-live` status updates, and focus restoration.
- **Security & toolchain hardening** — pin GitHub Actions in `.github/workflows/deploy.yml` to immutable commit SHAs, add a production `<meta>` CSP in `index.html`, and bump `flake.nix` from `nixos-24.11` to a newer `nixpkgs` release.

---

## Open Questions

None blocking — all key decisions (TypeScript + Vite + SVG/CSS, Easy/Medium/Hard minimax AI, standard rules with Flying & draw detection, GitHub Actions Pages deploy) are locked in.
