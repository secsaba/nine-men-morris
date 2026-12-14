# Spec Delta: Board Themes & Dark Mode

Status: implemented

## Objective

Add selectable visual themes and dark mode to **Nine Men's Morris**, implementing the **Board Themes & Dark Mode** item from [`spec/BACKLOG.md`](BACKLOG.md).

Players can switch between four curated, WCAG AA–compliant themes (**Warm Stone**, **Dark**, **Classic Wood**, and **Slate**) at any time via a compact selector in the header. The chosen theme persists in `localStorage`, and first-time visitors with an OS dark-mode preference automatically start in **Dark** mode.

## Current Behavior

See [`SPEC.md`](../SPEC.md) (_Core User Experience & Functional Requirements → Simple, Aesthetic Visuals & Board Clarity_):

- `src/styles/main.css` defines a single hardcoded palette in `:root` (Warm Stone light theme), with a few non-tokenized colors (`#faf7f0` page gradient highlight, `#fff` active-pill/hover/badge text, and light-biased box shadows).
- No theme state, `data-theme` attribute, `localStorage` persistence, or `prefers-color-scheme` detection exists.
- The header `.controls-group` contains Difficulty (`Easy | Medium | Hard`), `First: You | Machine`, `Undo`, and `New Game`.

## New Behavior

1. **Theme Catalog & CSS Token Architecture (`src/ui/theme.ts`, `src/styles/main.css`)**
   - Define a closed union type `ThemeId = 'warm-stone' | 'dark' | 'classic-wood' | 'slate'` and ordered metadata list (`THEMES`) with human-readable labels:
     - `warm-stone` — **Warm Stone** (default light; preserves current warm parchment/stone aesthetic, `color-scheme: light`)
     - `dark` — **Dark** (deep charcoal surfaces, muted slate board, high-contrast ivory vs. obsidian/graphite stones with luminous ring stroke so both stones pop clearly, `color-scheme: dark`)
     - `classic-wood` — **Classic Wood** (warm walnut/maple board tones, rich timber board lines, cream vs. espresso/ebony stones, `color-scheme: light`)
     - `slate` — **Slate** (cool blue-grey surfaces and board, crisp chalk vs. deep navy-charcoal stones, `color-scheme: light`)
   - Apply the active theme via a `data-theme="<themeId>"` attribute on `document.documentElement` (and/or the mounted app root container when tested in isolation).
   - Tokenize all remaining hardcoded colors in `src/styles/main.css` so no light-mode literal leaks into Dark or alternate themes:
     - `--bg-page-top` (radial gradient highlight), `--text-on-accent` (text color on `--text-primary`-filled active buttons, hover states, and turn badges), `--board-inset-highlight`, `--shadow-card`, `--shadow-active`, `--shadow-soft`, `--radius-lg`, `--radius-sm`, and stone drop-shadow tokens.
     - Set CSS `color-scheme` (`light` or `dark`) per theme so native `<select>` popups and scrollbars match.
   - **No-FOUC CSP-safe default**: Provide a `@media (prefers-color-scheme: dark)` fallback on `:root:not([data-theme])` mirroring the `dark` token set so dark-mode OS users do not see a light flash before module bootstrap — without adding any inline `<script>` (preserving the strict `script-src 'self'` production CSP).
   - **Contrast & Distinction**: Every theme must satisfy WCAG AA contrast (≥ 4.5:1 for normal text, ≥ 3:1 for UI controls, board lines, stones, focus rings, and legal/capture/machine-move highlights) and keep Human (light) vs. Machine (dark) stones unmistakably distinct.

2. **Initialization & Persistence (`src/ui/theme.ts`)**
   - Storage key: `'nine-men-morris:theme'`.
   - `resolveInitialTheme()`:
     1. Read from `localStorage` inside a `try/catch` (safely handling disabled/restricted storage or non-browser test environments). If the stored value is a valid `ThemeId`, return it.
     2. Otherwise, check `window.matchMedia?.('(prefers-color-scheme: dark)').matches`. If `true`, return `'dark'`.
     3. Otherwise, return `'warm-stone'`.
   - `applyTheme(theme: ThemeId, target?: HTMLElement)`: sets `data-theme` on `target ?? document.documentElement`.
   - `saveTheme(theme: ThemeId)`: writes to `localStorage` inside a `try/catch` (silently ignoring quota/security errors).
   - `isThemeId(value: unknown): value is ThemeId`: runtime type guard rejecting invalid/corrupted stored values.

3. **Header Theme Selector & Wiring (`src/ui/renderer.ts`, `src/ui/controller.ts`, `src/main.ts`, `src/styles/main.css`)**
   - `ViewState` adds `readonly theme: ThemeId` (defaulting cleanly in tests or passed via `ControllerOptions.initialTheme`).
   - `RendererCallbacks` adds `readonly onThemeChange: (theme: ThemeId) => void`.
   - `GameController` accepts optional `initialTheme?: ThemeId` (default `'warm-stone'`) and exposes `setTheme(theme: ThemeId): void`:
     - Updates `this.theme` and re-renders (`this.emit()`).
     - Does **not** reset, interrupt, or cancel an active game, selection, undo history, or pending Machine turn.
   - `bootstrap()` in `src/main.ts`:
     - Resolves the initial theme via `resolveInitialTheme()`, applies it to `document.documentElement`, and passes it to `GameController`.
     - In `onThemeChange`, updates the controller, calls `applyTheme(theme)` and `saveTheme(theme)`.
   - **UI Control**: Add a compact pill-styled theme selector in `.controls-group` matching the visual language of `First: You | Machine`:
     - Wrapper `.theme-group` containing a visible `<label for="theme-select" class="control-label">Theme</label>` and `<select id="theme-select" class="theme-select" data-action="theme-select">` with the 4 `<option>` elements (`Warm Stone`, `Dark`, `Classic Wood`, `Slate`).
     - Selecting an option invokes `onThemeChange(theme)` immediately.
     - Accessible keyboard focus ring (`:focus-visible`) matching existing controls, and switching themes does not trigger stale board focus restoration.
     - Responsive layout remains clean on desktop and mobile viewports without overflowing the header.

## Success Criteria

1. All four themes (`warm-stone`, `dark`, `classic-wood`, `slate`) are selectable from the header `Theme` `<select>` dropdown and immediately update `data-theme` and the rendered palette.
2. Switching themes mid-game (during Placement, Movement, Flying, Pending Capture, Machine thinking, or Game Over) preserves the exact `GameState`, selection, undo history, and any pending Machine timer.
3. With no saved `localStorage` preference, `resolveInitialTheme()` returns `'dark'` when `prefers-color-scheme: dark` matches and `'warm-stone'` otherwise.
4. When a user selects a theme, it is persisted under `'nine-men-morris:theme'` in `localStorage` and restored on reload; invalid or corrupted `localStorage` values fall back safely without throwing; restricted/throwing `localStorage` does not crash the app.
5. Every theme defines complete CSS custom properties (including `--text-on-accent`, `--bg-page-top`, board/line/stone/highlight/shadow tokens, and `color-scheme`) with WCAG AA contrast (≥ 4.5:1 text, ≥ 3:1 UI/board/stones/highlights) and clear Human vs. Machine stone distinction.
6. DOM unit tests (`tests/theme.test.ts` and `tests/renderer.test.ts` / `tests/controller.test.ts`) verify theme resolution, `localStorage` persistence & error handling, `prefers-color-scheme` fallback, `<select>` rendering & change handling, mid-game non-disruption, and focus behavior.
7. **Non-regression**: `src/engine/` is untouched; production `<meta>` CSP in `vite.config.ts` is unchanged (no inline scripts or styles); `npm run typecheck`, `npm run lint`, `npm test -- --coverage` (≥ 90% lines/branches on `src/engine/`), and `npm run build` all pass cleanly.

## Boundaries

Inherits all boundaries from [`SPEC.md`](../SPEC.md), with the following deltas:

- **Always**:
  - Keep `src/engine/` 100% untouched and theme-unaware.
  - Guard all `localStorage` and `window.matchMedia` access with feature checks and `try/catch`.
  - Keep all styling in `src/styles/main.css` (no inline `style=` attributes or inline `<script>` tags, preserving the strict production CSP).
- **Ask first**:
  - Persisting other preferences (difficulty, first player, game state) to `localStorage` — those remain in the separate **Session Persistence & Local Stats** backlog item.
  - Adding custom user-defined color pickers or external fonts/textures.
- **Never**:
  - Reset or interrupt an in-progress game when changing themes.
  - Weaken the production `<meta>` CSP in `vite.config.ts`.
  - Add runtime npm dependencies.

## Open Questions

None blocking — themes (Warm Stone, Dark, Classic Wood, Slate), `localStorage` + `prefers-color-scheme: dark` initialization, and compact header `<select>` placement are locked in.
