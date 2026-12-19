# Spec: Nine Men's Morris — V2

## Objective

Build a clean, aesthetic, playable **Nine Men's Morris** web game hosted on **GitHub Pages**, where a human player competes against a computer opponent (Machine) with selectable difficulty. The project's development environment is reproducibly configured via a **Nix flake** (`flake.nix`).

### Core User Experience & Functional Requirements

1. **Standard Nine Men's Morris Rules (with Flying & Draw Detection)**
   - 24 board intersections arranged in 3 concentric squares connected at the four midpoints.
   - **Phase 1 — Placement**: Each player starts with 9 pieces and alternates placing one piece per turn on any empty intersection. Players can choose who goes first (**You** or **Machine**) via the header toggle (applied on the next **New Game**; defaults to Human first). Human plays Warm Stone (light); Machine plays Obsidian (dark).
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
   - **Piece Motion Animations & Mill Highlights**: Forward moves animate smoothly for both Human and Machine — sliding glides along the board (~220ms), flying uses a distinct lift-and-glide arc/scale (~320ms), placements pop in subtly (~180ms), and captures fade/shrink out (~220ms) — using CSP-safe Web Animations API and CSS keyframes (zero inline `style=` attributes, never replayed on selection/theme/Undo/New Game, non-blocking). Newly formed single or double mills render a glowing SVG highlight along the mill line(s) and stone halos across all themes until the next non-mill move. Under `prefers-reduced-motion: reduce`, piece motion and pulsing keyframes are suppressed while static mill highlights remain visible.
   - **Sound Effects & Mute Toggle**: Zero-dependency Web Audio API synthesis (`src/ui/sound.ts`) plays subtle stone clicks (`place`), soft slides (`slide`), airy swoosh-taps (`fly`), low resonant capture thuds (`capture`), ascending harmonic mill chimes (`mill`), and `win`/`loss`/`draw` cadences for genuine forward moves by both Human and Machine (silent on selection, Undo, New Game, and settings changes). `AudioContext` initializes lazily and degrades safely when suspended or unavailable. A keyboard-accessible header **Sound / Muted** toggle (`aria-pressed`) defaults to Sound On, persists in `localStorage` (`nine-men-morris:sound-muted`), and updates in place without re-rendering the board arena.
   - **Hint & Live Advantage Bar**:
     - A keyboard-accessible header **Hint** button (`data-action="hint"`, enabled on active Human turns) runs an independent-strength minimax search (`computeHint` in `src/engine/ai.ts`, depth 4 / ≤ 350ms regardless of Machine difficulty) to highlight the suggested `place`, `move`/`fly`, or `capture` directly on the board SVG (`.hint-layer`), display its algebraic notation in the status prompt (`Suggested: place at d7`, `Suggested: move d7–d6`, `Suggested: fly d7–e4`, `Suggested: capture ×b6`), and refine the Advantage Bar with the search score (silent, non-auto-playing, auto-cleared on move/Undo/New Game).
     - An always-visible, CSP-safe SVG **Advantage Bar** (`role="meter"`, zero inline `style=` attributes) above the board updates in place after every move, Undo, and New Game using `evaluatePosition` (Human-perspective smooth sigmoid mapped to `0–100%`, with `Even`, `You +X.X`, `Machine +X.X`, `Winning`, and terminal outcome readouts).
   - **Board Coordinate Labels**: Algebraic `7`–`1` (left edge) and `a`–`g` (bottom edge) SVG labels rendered inside the `600×600` viewBox (`aria-hidden="true"`, derived from `src/engine/board.ts` axis constants, WCAG AA across all 4 themes) connect Move History and Hint notation directly to the board. Visible by default, toggled in place via a keyboard-accessible header **Coords** button (`data-action="toggle-coords"`, `aria-pressed`) without rebuilding the board arena or disrupting focus, and persisted in `localStorage` (`nine-men-morris:show-coordinates`).
   - **Interactive Move History Replay & Transcript Export**: Clicking any move in the algebraic **Move History** panel (`<button data-ply>`), using the persistent transport controls (**Start**, **Prev**, **Next**, **Live**), or scrubbing with keyboard shortcuts (`ArrowLeft`/`ArrowUp`, `ArrowRight`/`ArrowDown`, `Home`, `End`, `Escape` inside `.history-list`; scoped `ArrowLeft`/`ArrowRight`/`Home`/`End`/`Escape` at the app root) enters a read-only replay view (`data-replay="active"`) backed by an immutable per-ply `timeline` in `GameController`. Replay highlights last-move markers for both Human and Machine moves, updates the Advantage Bar and status banner for the inspected ply, suppresses piece motion animations and sound effects, preserves live game state (letting scheduled Machine turns finish cleanly in the background), and exits to live on **Live**, `Esc`, **Undo**, or **New Game**. **Copy** (with `aria-live="polite"` confirmation and CSP-safe `.sr-only` `<textarea>` fallback) and **Export** (`nine-men-morris-moves.txt` via guarded `Blob` download) always produce the full live game transcript via `formatTranscript`.
   - **Status, Controls & Move History**: Compact header/panel displaying current turn, current phase/prompt (e.g., *"Your turn — place a piece"*, *"Mill! Choose a machine piece to remove"*, *"Machine is thinking..."*), difficulty selector, **First: You | Machine** selector (applied on next New Game), **Theme** selector (**Warm Stone**, **Dark**, **Classic Wood**, **Slate** — applied immediately via `data-theme`, persisted in `localStorage`, defaulting to Dark when OS `prefers-color-scheme: dark` matches), **Sound / Muted** toggle (persisted in `localStorage`), **Coords** toggle (persisted in `localStorage`), **Hint** button, **Undo** button (rewinding to the Human's previous decision point across normal turns, pending capture, Machine thinking, and gameOver), New Game button, and an interactive, scrollable algebraic **Move History** panel (`d7`, `d7 ×g4`, `d7–d6`, `d7–d6 ×g4`) below the board.

4. **Nix Flake Development Environment & GitHub Pages Deployment**
   - `flake.nix` provides a reproducible `devShell` (`nix develop`) pinned to `nixos-26.11` with Node.js 24 LTS and git.
   - GitHub Actions workflow (`.github/workflows/deploy.yml`, with all actions pinned to verified `node24` immutable commit SHAs and `node-version: 24`) runs lint/tests, builds the static bundle (`base: './'` + strict production `<meta>` CSP), and deploys `dist/` to GitHub Pages on pushes to `main`.

---

## Tech Stack

- **Language**: TypeScript 5.x (strict mode)
- **Bundler / Dev Server**: Vite 6.x (configured with `base: './'` for GitHub Pages)
- **Rendering & Styling**: Vanilla HTML5 + SVG + modern CSS (CSS custom properties, Flexbox/Grid, no runtime UI framework)
- **Testing**: Vitest 3.x (unit & integration tests for engine, rules, notation, AI, controller, and `happy-dom` renderer DOM tests)
- **Linting & Formatting**: ESLint 9 (flat config) + Prettier
- **Dev Environment**: Nix Flakes (`flake.nix` + `flake.lock`, `nixpkgs` `nixos-26.11`)
- **CI / Hosting**: GitHub Actions (`actions/deploy-pages`) → GitHub Pages

---

## Commands

All commands run inside `nix develop` (or any environment with Node.js 24+):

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
├── flake.nix                  # Nix flake devShell (Node.js 24, npm, tools)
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
│   │   ├── types.ts           # Core immutable game state, move & history types
│   │   ├── rules.ts           # Pure rules engine: legal moves, mills, captures, win/draw
│   │   ├── notation.ts        # Pure algebraic move notation & full-game transcript formatter (a1–g7)
│   │   └── ai.ts              # Easy / Medium / Hard AI (minimax + alpha-beta), position evaluation & hint search
│   └── ui/
│       ├── renderer.ts        # SVG board renderer, coordinate labels, Advantage Bar, piece trays, move/hint/legal/replay highlights, animations, root shortcuts
│       ├── controls.ts        # Header top-bar controls (difficulty, first player, theme, mute, coords, hint, undo, new game)
│       ├── coordinates.ts     # Board coordinate label visibility preference & localStorage persistence
│       ├── historyPanel.ts    # Persistent interactive Move History panel with replay transport, Copy/Export & keyboard scrubbing
│       ├── sound.ts           # Web Audio synthesizer (8 cues), lazy AudioContext unlock & mute persistence
│       ├── theme.ts           # Theme catalog (Warm Stone, Dark, Classic Wood, Slate), persistence & OS fallback
│       ├── transcript.ts      # Guarded browser clipboard copy (.sr-only fallback) and Blob file export helpers
│       └── controller.ts      # User interaction, selection, theme/firstPlayer/mute/coords state, per-ply replay timeline, undo/history stack, async AI turns
└── tests/
    ├── board.test.ts          # Graph symmetry, adjacency, mill definitions, coordinate axis alignment
    ├── rules.test.ts          # Placement, movement, flying, mill/capture edge cases, win/draw, startingPlayer
    ├── notation.test.ts       # Pure algebraic notation & transcript formatting
    ├── ai.test.ts             # Legal move generation, mill capture priority, difficulty bounds & latency
    ├── controller.test.ts     # Interactive flows, firstPlayer/theme/mute/coords preferences, sound triggers, replay timeline, undo & history stack
    ├── coordinates.test.ts    # Board coordinate preference localStorage persistence & fallback guards
    ├── historyPanel.test.ts   # happy-dom tests: transport controls, Copy/Export aria-live feedback, in-place replay updates, list keyboard nav
    ├── renderer.test.ts       # happy-dom DOM tests: a11y, keyboard nav, focus restoration, replay board mode, theme/mute/coords controls, root shortcuts
    ├── sound.test.ts          # Web Audio synthesis, gain/delay bounds, mute persistence, fallback guards
    ├── theme.test.ts          # Theme validation, localStorage persistence, prefers-color-scheme fallback
    └── transcript.test.ts     # happy-dom tests: Clipboard API, .sr-only fallback, Blob download & guarded failures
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

## Out of Scope

- **Online multiplayer / matchmaking / leaderboards** — requires backend infrastructure; incompatible with pure static GitHub Pages.

Planned V3+ features and engineering polish are tracked in [`spec/BACKLOG.md`](spec/BACKLOG.md).

---

## Open Questions

None blocking — all key decisions (TypeScript + Vite + SVG/CSS, Easy/Medium/Hard minimax AI, standard rules with Flying & draw detection, GitHub Actions Pages deploy) are locked in.
