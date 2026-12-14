# Implementation Plan: Piece Slide / Fly Animations & Mill Highlights

Source spec: `spec/SPEC-animations-mill-highlights.md`

## Overview

Add smooth, CSP-safe SVG piece motion animations (Slide, Fly with lift-and-glide, Placement pop-in, and Capture fade-out) and glowing newly formed **Mill Highlights** across all four themes in Nine Men's Morris. All animations are non-blocking, trigger only on genuine forward moves, preserve keyboard Tab order and focus restoration, and respect `prefers-reduced-motion: reduce`.

## Architecture Decisions

- **Pure engine mill lookup (`src/engine/rules.ts`)**: Add `getMillsAtNode(board, node, player): readonly Mill[]` and have `isInMill` delegate to it. This keeps `src/engine/` 100% pure, immutable, and DOM-free while supporting both single and double mills cleanly.
- **Forward-move transition detection in the renderer (`src/ui/renderer.ts`)**: Keep `GameState` and `GameController` free of UI animation flags. Instead, compare `(prevGame, prevHistoryLength)` against `(nextGame, nextHistoryLength)` in `AppShell` via a dedicated helper `detectMoveTransition()`:
  - `nextHistoryLength === prevHistoryLength + 1` with `lastMove.captured === null` → `place` / `slide` / `fly`.
  - `prevGame.pendingCapture && !nextGame.pendingCapture && nextHistoryLength === prevHistoryLength` with `lastMove.captured !== null` → `capture`.
  - Everything else (initial render, selection, `isMachineThinking`, theme/difficulty/firstPlayer change, Undo, New Game) → `null` (no animation replay).
- **CSP-safe SVG animation architecture (`style-src 'self'`)**: Never set inline `style=` attributes.
  - Fixed-position animations (placement pop-in, capture fade-out, mill glow pulse) use CSS classes and `@keyframes` in `src/styles/main.css`.
  - Dynamic coordinate transitions (Slide ~220ms, Fly ~320ms with mid-flight scale-up and elevated shadow) use the Web Animations API (`Element.animate(...)`) on a transient stone clone inside a top-level `<g class="animation-layer" aria-hidden="true">`, guarded by `typeof el.animate === 'function'` and `!prefersReducedMotion()`. Because the animated stone lives in the top layer, flying stones pass cleanly *above* other stones without altering the DOM order or keyboard `tabindex` of the 24 `.node-group` elements.
- **Theme-tokenized mill highlights**: Add `--accent-mill` and `--accent-mill-glow` across all 4 themes (`warm-stone`, `dark`, `classic-wood`, `slate`) plus the `@media (prefers-color-scheme: dark)` pre-bootstrap fallback, and add a **Formed mill** legend swatch. Under `prefers-reduced-motion: reduce`, piece motion and pulse keyframes are disabled while static mill highlights remain visible.

## Dependency Graph

```text
src/engine/rules.ts (getMillsAtNode)
       │
       ├── Mill Highlights (src/ui/renderer.ts + src/styles/main.css + tests/renderer.test.ts)
       │        (mill glow lines, stone halos, 4-theme tokens, legend item, reduced-motion static)
       │
       └── Piece Motion Animations (src/ui/renderer.ts + src/styles/main.css + tests/renderer.test.ts)
                (detectMoveTransition, animation-layer, WAAPI slide/fly, CSS place/capture, reduced-motion)
       │
       └── Spec closure & backlog update (SPEC.md, spec/SPEC-animations-mill-highlights.md, spec/BACKLOG.md)
```

## Task List

### Phase 1: Engine Mill Lookup & Mill Highlights
- [x] Task 1: Add pure `getMillsAtNode` helper in `src/engine/rules.ts` and unit tests in `tests/rules.test.ts`
- [x] Task 2: Render newly formed mill highlights, add 4-theme mill tokens + legend item, and add DOM tests

### Checkpoint: Mill Highlights Verified
- [x] All unit & DOM tests pass (`npm test`), typecheck and lint pass (`npm run typecheck && npm run lint`)
- [x] Single and double mills highlight cleanly across themes and clear on the next non-mill move

### Phase 2: Piece Motion Animations & Closure
- [x] Task 3: Implement CSP-safe Slide, Fly, Place, and Capture animations with forward-transition detection, reduced-motion handling, and DOM tests
- [ ] Task 4: Fold shipped changes into `SPEC.md`, mark `spec/SPEC-animations-mill-highlights.md` implemented, update `spec/BACKLOG.md`, and run full verification

### Checkpoint: Complete
- [ ] All acceptance criteria in `spec/SPEC-animations-mill-highlights.md` met
- [ ] `npm run typecheck`, `npm run lint`, `npm test -- --coverage` (≥ 90% on `src/engine/`), and `npm run build` pass cleanly
- [ ] Visual check for Slide, Fly, Place, Capture, Mill Highlights, and `prefers-reduced-motion: reduce` across themes
- [ ] Ready for review

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Inline `style=` attributes break under production `style-src 'self'` CSP | High | Use only CSS classes + `@keyframes` in `main.css` and Web Animations API (`Element.animate`) — zero `style=` attributes |
| `happy-dom` lacks `Element.animate` or `matchMedia`, causing crashes or stuck hidden stones | High | Feature-detect `typeof el.animate === 'function'` and `window.matchMedia`; only hide the destination stone when an animation actually starts, and always unhide in `onfinish`/`oncancel` |
| Re-renders on selection, `isMachineThinking`, Undo, or New Game replay old animations | Medium | Gate animations strictly via `detectMoveTransition()` comparing `(prevGame, prevHistoryLength)` vs `(nextGame, nextHistoryLength)` |
| Moving stone passes underneath other SVG nodes or disrupts keyboard Tab order | Medium | Keep the 24 `.node-group` elements in fixed `0..23` order and render transient animated stones/capture ghosts in a top-level `aria-hidden="true"` `<g class="animation-layer">` |
| Mill highlight color blends into Warm Stone, Classic Wood, Slate, or Dark boards | Medium | Choose distinct, high-contrast gold/amber `--accent-mill` / `--accent-mill-glow` tokens per theme (≥ 3:1 against `--bg-board`) distinct from legal green, capture red, and machine blue |

## Open Questions

None.
