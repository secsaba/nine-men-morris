# Implementation Plan: Board Themes & Dark Mode

Source spec: `spec/SPEC-board-themes.md`

## Overview

Add four selectable, WCAG AA–compliant visual themes (**Warm Stone**, **Dark**, **Classic Wood**, and **Slate**) to Nine Men's Morris using CSS custom properties (`data-theme` on `document.documentElement`), persisted in `localStorage` with automatic `prefers-color-scheme: dark` initialization on first visit, and controlled via a compact labeled `<select>` dropdown in the header.

## Architecture Decisions

- **Dedicated `src/ui/theme.ts` module**: Keeps `ThemeId`, theme metadata, `localStorage` persistence, `prefers-color-scheme` detection, and `data-theme` DOM application isolated from `src/engine/` (which remains 100% pure and untouched) and cleanly unit-testable.
- **CSP-safe FOUC mitigation**: Instead of injecting an inline `<script>` in `index.html` (which would violate `script-src 'self'` in `vite.config.ts`), `src/styles/main.css` defines a `@media (prefers-color-scheme: dark)` fallback on `:root:not([data-theme])` mirroring the `dark` palette before `bootstrap()` runs.
- **Full CSS token coverage**: Replace remaining hardcoded color literals in `src/styles/main.css` (`#faf7f0`, `#fff` on `--text-primary` fills, light-biased shadows) with semantic CSS custom properties (`--bg-page-top`, `--text-on-accent`, `--board-inset-highlight`, `--shadow-card`, `--shadow-active`, `--shadow-soft`) and set `color-scheme` per theme so native `<select>` popups and scrollbars match.
- **Non-disruptive controller state**: `GameController` holds `theme: ThemeId` alongside `difficulty` and `firstPlayer`, and `setTheme()` only emits a re-render without touching `game`, `selectedNode`, `undoStack`, or `pendingTimer`.

## Dependency Graph

```text
src/ui/theme.ts (ThemeId, THEMES, resolveInitialTheme, applyTheme, saveTheme)
       │
       ├── src/ui/controller.ts + src/ui/renderer.ts + src/main.ts
       │        (ViewState.theme, setTheme, header <select>, bootstrap wiring)
       │
       └── src/styles/main.css
                (tokenize literals, 4 theme palettes, prefers-color-scheme fallback, .theme-select)
       │
       └── Spec closure & backlog update (SPEC.md, spec/SPEC-board-themes.md, spec/BACKLOG.md)
```

## Task List

### Phase 1: Theme State, Persistence & Interactive Selector
- [x] Task 1: Create theme module (`src/ui/theme.ts`) and unit tests (`tests/theme.test.ts`)
- [ ] Task 2: Wire theme state into `GameController`, header `<select>` in `renderer.ts`, and `bootstrap()` in `main.ts` with tests

### Checkpoint: Theme State & Controls Verified
- [ ] All unit & DOM tests pass (`npm test`), typecheck passes (`npm run typecheck`)
- [ ] Theme selection updates `data-theme` and `localStorage` without interrupting gameplay

### Phase 2: Visual Palettes, Accessibility & Closure
- [ ] Task 3: Tokenize `src/styles/main.css`, implement all 4 WCAG AA theme palettes, dark-mode CSS fallback, and header selector styling
- [ ] Task 4: Fold shipped changes into `SPEC.md`, mark `spec/SPEC-board-themes.md` implemented, update `spec/BACKLOG.md`, and run full verification

### Checkpoint: Complete
- [ ] All acceptance criteria in `spec/SPEC-board-themes.md` met
- [ ] `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` pass cleanly
- [ ] Visual check across all 4 themes on desktop and mobile viewports
- [ ] Ready for review

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Hardcoded `#fff` or light shadows break legibility in Dark mode | High | Audit every color/rgba literal in `src/styles/main.css` and replace with semantic tokens (`--text-on-accent`, shadow tokens) |
| Stone distinction or highlight contrast drops below WCAG AA on darker/warmer boards | High | Explicitly verify contrast ratios (≥ 4.5:1 text, ≥ 3:1 UI/lines/stones/highlights) for all 4 palettes and add luminous stone stroke in Dark mode |
| Restricted/unavailable `localStorage` or `matchMedia` throws in private browsing or test environments | Medium | Wrap all `localStorage` access in `try/catch`, feature-detect `window.matchMedia`, and validate stored values with `isThemeId()` |
| Header wraps awkwardly on mobile with the added `Theme` dropdown | Low | Match `.first-player-group` pill styling with compact padding and verify responsive flex-wrap layout |

## Open Questions

None.
