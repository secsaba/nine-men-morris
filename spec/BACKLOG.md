# Feature Backlog (V3+)

Persistent backlog of candidate features and engineering improvements for **Nine Men's Morris**.
Pick items one by one in future sessions: create a delta spec at `spec/SPEC-<change>.md`, implement and verify it, fold the shipped outcome into `SPEC.md`, and check the item off here with a link to its delta spec.

## Gameplay & Modes

- [ ] **Local 2-Player (Pass & Play)** — Play Human vs. Human on the same device, reusing the existing pure engine, undo stack, and algebraic move history.
- [x] **Hint / Move Evaluation** — Add a "Hint" button that runs the AI engine for the current human turn and highlights the suggested move (and optionally an advantage bar) ([`spec/SPEC-hint-evaluation.md`](SPEC-hint-evaluation.md)).
- [x] **Interactive Move History Replay** — Click any entry in the Move History panel (or use arrow keys) to scrub back and inspect past board states, plus copy/export the algebraic transcript ([`spec/SPEC-history-replay.md`](SPEC-history-replay.md)).
- [ ] **Session Persistence & Local Stats** — Persist the active game, user preferences (difficulty, first player, theme, mute), and win/loss/draw stats per difficulty in `localStorage`.
- [ ] **Rules & Quick-Start Modal** — Lightweight, keyboard-accessible modal explaining Placement, Movement, Flying, Mills, and Draw rules.
- [ ] **Morris Variants** — Toggleable rule presets such as **No-Flying** (classic tournament variant), **Six Men's Morris**, or **Twelve Men's Morris** (with diagonal lines).
- [ ] **Replay Branching ("Play from Here")** — Rewind or branch the live game directly from any inspected historical ply in Move History Replay to explore alternate lines.
- [ ] **Transcript Import / Load Game** — Paste or upload an exported algebraic move transcript to reconstruct, inspect, or resume a recorded game.

## Visuals, Audio & UX Polish

- [x] **Board Coordinate Labels** — Optional `a–g` / `1–7` algebraic labels along the board edges so move notation (`d7–d6 ×g4`) maps visually at a glance ([`spec/SPEC-board-coordinates.md`](SPEC-board-coordinates.md)).
- [x] **Piece Slide / Fly Animations & Mill Highlights** — Smooth SVG transition when a piece moves to its destination, plus a glowing highlight along a newly formed mill ([`spec/SPEC-animations-mill-highlights.md`](SPEC-animations-mill-highlights.md)).
- [x] **Sound Effects** — Synthesized Web Audio stone clicks, capture thuds, and mill chimes (zero audio assets or runtime dependencies) with a mute toggle ([`spec/SPEC-sound-effects.md`](SPEC-sound-effects.md)).
- [x] **Board Themes & Dark Mode** — Selectable visual themes (Warm Stone, Dark, Classic Wood, Slate) using CSS custom properties with WCAG AA contrast, `localStorage` persistence, and `prefers-color-scheme: dark` default ([`spec/SPEC-board-themes.md`](SPEC-board-themes.md)).
- [ ] **Auto-Play History Replay** — Play/pause timer with selectable playback speed to step through recorded move history automatically.

## AI & Engineering Polish

- [ ] **Offload Hard AI to a Vite Web Worker** — Run the Hard minimax search off the main thread so the UI stays completely responsive during search.
- [ ] **Iterative Deepening & Transposition Table** — Add Zobrist hashing and iterative deepening in `src/engine/ai.ts` for a stronger Hard mode within the 1.5s budget (or a new Master difficulty).
- [ ] **PWA / Offline Support** — Add a web app manifest and service worker so the GitHub Pages site can be installed and played offline.
