# Spec Delta: Piece Slide / Fly Animations & Mill Highlights

Status: implemented

## Objective

Add smooth, CSP-safe SVG piece motion animations (Slide, Fly, Placement, and Capture) and glowing **Mill Highlights** to **Nine Men's Morris**, implementing the **Piece Slide / Fly Animations & Mill Highlights** item from [`spec/BACKLOG.md`](BACKLOG.md).

Currently, pieces snap instantaneously between intersections and newly formed mills have no dedicated visual highlight on the board (players rely on the status banner and capturable-piece rings). Adding tactile motion and a glowing mill highlight makes every Human and Machine move immediately readable at a glance while keeping input non-blocking and respecting `prefers-reduced-motion`.

## Current Behavior

See [`SPEC.md`](../SPEC.md) (_Core User Experience & Functional Requirements → Simple, Aesthetic Visuals & Board Clarity_):

- `src/engine/rules.ts` exposes `isInMill(board, node, player): boolean`, which checks whether a node belongs to any completed mill, but does not return the specific `Mill` line(s) formed at that node.
- `src/ui/renderer.ts` renders the 24 board intersections and stones directly at their final coordinates (`NODE_COORDS[node]`) on every arena re-render (`renderBoardSvg`). Pieces appear, relocate, and disappear instantaneously without transition.
- `src/ui/renderer.ts` renders static Machine last-move markers (`machine-move-trail`, `machine-move-origin`, `machine-move-dest`, `machine-capture-ring`, `machine-capture-mark`), but does not highlight newly formed mill lines or mill stones for either player.
- `src/styles/main.css` defines theme tokens across 4 themes (`warm-stone`, `dark`, `classic-wood`, `slate`) plus a `@media (prefers-color-scheme: dark)` pre-bootstrap fallback and a `@media (prefers-reduced-motion: reduce)` block disabling pulse animations.

## New Behavior

1. **Pure Mill Lookup Helper (`src/engine/rules.ts`)**
   - Export a pure, immutable helper:
     `getMillsAtNode(board: readonly Cell[], node: NodeId, player: Player): readonly Mill[]`
   - Returns all `Mill` tuples from `MILLS_BY_NODE[node]` where all three intersections are occupied by `player` (returns `[]` for invalid nodes or when `board[node] !== player`).
   - Supports **double mills** (returns both completed `Mill` tuples when a single move completes two mills simultaneously).
   - `isInMill(board, node, player)` may delegate to `getMillsAtNode(board, node, player).length > 0` with identical behavior.

2. **Piece Motion Animations (`src/ui/renderer.ts`, `src/styles/main.css`)**
   - Animate **forward move transitions** for both **Human** and **Machine** players:
     - **Slide (`action === 'move'`)**: Smooth linear/ease-out glide of the moving stone from `NODE_COORDS[from]` to `NODE_COORDS[to]` (~220ms, ease-out curve).
     - **Fly (`action === 'fly'`)**: Distinct lift-and-glide motion from `NODE_COORDS[from]` to `NODE_COORDS[to]` (~320ms) with a subtle mid-flight scale-up (~1.16–1.2x) and elevated drop-shadow so flying feels unmistakably distinct from an adjacent slide.
     - **Placement (`action === 'place'`)**: Subtle pop/settle-in scale & opacity entrance on the newly placed stone at `NODE_COORDS[to]` (~180ms).
     - **Capture (`captured !== null`)**: Transient ghost stone at `NODE_COORDS[captured]` styled as the captured player's stone that smoothly shrinks and fades out (~220ms) before removal from the SVG.
   - **Paint Order & Accessibility**:
     - Moving stones and capture ghosts render above board lines and stationary stones during animation without altering the DOM order or keyboard `tabindex` / Tab navigation of the 24 `.node-group` intersections.
     - Animations are purely visual and **never block user input** (clicking nodes, keyboard activation, Undo, New Game, or switching themes mid-animation responds immediately).
   - **No Spurious Replays**:
     - Animations trigger **only** on genuine forward move transitions (`place`, `move`, `fly`, or `capture` advancing from the previous `GameState`).
     - Selecting or deselecting a piece, toggling `isMachineThinking`, switching difficulty/first-player/theme, clicking **Undo**, or starting a **New Game** must **not** replay prior move animations.
   - **CSP-Safe Implementation**:
     - Must comply with the production `style-src 'self'` CSP in `vite.config.ts` — **no inline `style=` attributes** on HTML or SVG elements.
     - Dynamic coordinate transitions use the Web Animations API (`Element.animate(...)`) guarded by a feature check (`typeof el.animate === 'function'`) so headless/DOM test environments (e.g. `happy-dom`) degrade cleanly without throwing; fixed-position animations (placement pop, capture fade-out, mill glow pulse) use CSS `@keyframes` in `src/styles/main.css`.

3. **Newly Formed Mill Highlights (`src/ui/renderer.ts`, `src/styles/main.css`)**
   - Whenever `game.lastMove !== null`, compute `formedMills = getMillsAtNode(game.board, game.lastMove.to, game.lastMove.player)`.
   - When `formedMills.length > 0` (covering both the `pendingCapture` state and the immediate post-capture state until the next non-mill move):
     - Render a glowing SVG line along each formed mill (from `NODE_COORDS[mill[0]]` to `NODE_COORDS[mill[2]]`) beneath the stones, with a soft outer glow stroke and crisp inner highlight stroke.
     - Render a glowing halo ring around each of the 3 intersections belonging to the formed mill(s).
     - Double mills highlight both completed mill lines and all 5 participating intersections.
   - Clears automatically as soon as the next move does not form a mill (or on Undo / New Game).
   - **Theme Tokens & Legend**:
     - Add `--accent-mill` and `--accent-mill-glow` CSS custom properties to all four themes (`warm-stone`, `dark`, `classic-wood`, `slate`) and the `@media (prefers-color-scheme: dark)` pre-bootstrap fallback, maintaining ≥ 3:1 contrast against `--bg-board` and clear visual distinction from legal (green), capture (red), and machine-move (blue) accents.
     - Add a **Formed mill** swatch item to the `.legend` footer matching the existing legend items.

4. **Reduced Motion Support (`src/ui/renderer.ts`, `src/styles/main.css`)**
   - Respect `@media (prefers-reduced-motion: reduce)` (and `window.matchMedia?.('(prefers-reduced-motion: reduce)').matches` before invoking JS WAAPI animations):
     - Disable stone slide, fly, placement pop, and capture fade-out motion animations (pieces update immediately).
     - Keep **Mill Highlights** clearly visible as a static highlight (pulsing/glow animation disabled, static stroke/halo preserved).

## Success Criteria

1. `getMillsAtNode(board, node, player)` in `src/engine/rules.ts` is pure, immutable, and tested for single mills, double mills, non-mill nodes, empty/opponent nodes, and out-of-bounds nodes; `src/engine/` maintains ≥ 90% line and branch coverage.
2. Sliding a piece (Human or Machine) animates smoothly from its origin to destination (~220ms); flying a piece animates with a distinct lift-and-glide arc/scale (~320ms); placing a piece plays a subtle entrance animation; capturing a piece plays a brief fade/shrink-out of the removed stone.
3. Selecting/deselecting a piece, changing theme/difficulty/first player, `isMachineThinking` updates, **Undo**, and **New Game** do **not** replay move animations.
4. Forming a mill (single or double, by Human or Machine) renders glowing mill line(s) and stone halos across all 4 themes (`warm-stone`, `dark`, `classic-wood`, `slate`) until the next non-mill move, and the footer legend includes a **Formed mill** entry.
5. With `prefers-reduced-motion: reduce`, piece motion animations and pulsing keyframes are suppressed while static mill highlights remain visible.
6. Keyboard navigation (`tabindex`, `Enter`/`Space`, focus restoration) and non-blocking mid-animation interaction (clicking, Undo, New Game) work without regression.
7. **CSP & Quality Non-Regression**: Zero inline `style=` attributes or inline `<script>` tags; `vite.config.ts` production `<meta>` CSP is untouched; zero runtime npm dependencies; `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` all pass cleanly.

## Boundaries

Inherits all boundaries from [`SPEC.md`](../SPEC.md), with the following deltas:

- **Always**:
  - Keep `src/engine/` 100% pure, immutable, and DOM-free (only add the pure `getMillsAtNode` helper).
  - Guard `Element.animate` and `window.matchMedia` with feature checks so `happy-dom` and older browsers never throw.
  - Keep all theme colors tokenized in `src/styles/main.css` (including the `@media (prefers-color-scheme: dark)` fallback) and free of inline `style=` attributes.
- **Ask first**:
  - Adding sound effects (tracked separately under **Sound Effects** in `spec/BACKLOG.md`).
  - Blocking user input or delaying AI timers to wait for animation completion.
  - Adding any animation library or runtime npm dependency.
- **Never**:
  - Mutate `GameState` or add UI/animation metadata into `src/engine/types.ts`.
  - Weaken the production `<meta>` CSP in `vite.config.ts` (e.g. adding `'unsafe-inline'`).
  - Break keyboard Tab order or focus restoration on board intersections.

## Open Questions

None blocking — animated actions (Slide, Fly with lift-and-glide, subtle Place pop, Capture fade-out), newly-formed-mill glow scope, CSP-safe WAAPI + CSS `@keyframes` approach, and `prefers-reduced-motion` behavior are locked in.
