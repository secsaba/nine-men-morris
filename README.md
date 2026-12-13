# Nine Men's Morris

A minimalist, static web implementation of **Nine Men's Morris** playable against a selectable-difficulty Machine opponent (Easy / Medium / Hard), built with TypeScript, Vite, and vanilla SVG/CSS.

## Features

- **Standard Rules**: Placement (9 pieces each), Movement along board lines, **Flying** when reduced to 3 pieces, mill detection with protected-mill capture rules, win detection (2 pieces or no legal moves), and draw detection (threefold repetition & 50-move rule).
- **Machine Opponent**: Easy, Medium, and Hard difficulty levels powered by minimax with alpha-beta pruning and move ordering.
- **Board Clarity**:
  - Dedicated trays showing **remaining pieces to place** and **taken/captured pieces** for both players.
  - Clear visual highlights for the **Machine's last move** (placement ring, slide/fly origin→destination trail, and capture marker).
  - Selecting any owned piece in Movement/Flying phase highlights **all legal destination intersections**.
- **Controls & Move History**:
  - Choose who moves first (**First: You | Machine**, applied on the next **New Game**).
  - **Undo** steps back to your previous turn (including cancelling pending captures, active Machine turns, or exploring alternatives from Game Over).
  - Scrollable algebraic **Move History** (`d7`, `d7 ×g4`, `d7–d6`, `d7–d6 ×g4`) below the board.
- **Accessible & Responsive**: Keyboard-navigable SVG intersections, keyboard-scrollable move history, and responsive desktop/mobile layout.

## Development (Nix Flake)

```bash
# Enter the reproducible Node.js 24 dev shell
nix develop

# Install dependencies
npm ci

# Run local dev server
npm run dev
```

## Scripts

```bash
npm run dev        # Start Vite dev server
npm run typecheck  # Strict TypeScript check
npm run lint       # ESLint + Prettier check
npm run lint:fix   # Auto-fix lint & formatting
npm test           # Run Vitest suite
npm test -- --coverage
npm run build      # Build static bundle to dist/ (base: './')
npm run preview    # Preview production bundle locally
```

## GitHub Pages Deployment

Pushes to `main` automatically run typecheck, lint, tests, build `dist/`, and deploy via [.github/workflows/deploy.yml](.github/workflows/deploy.yml).

To enable Pages on your repository:

1. Open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Push to `main` (or trigger the workflow manually from the **Actions** tab).
