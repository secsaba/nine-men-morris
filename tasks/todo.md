# Tasks: Board Themes & Dark Mode

Source spec: `spec/SPEC-board-themes.md`
Plan: `tasks/plan.md`

## Task 1: Create theme module with resolution, persistence, and unit tests

**Description:** Create `src/ui/theme.ts` defining `ThemeId` (`'warm-stone' | 'dark' | 'classic-wood' | 'slate'`), `THEMES` ordered metadata, `DEFAULT_THEME`, `THEME_STORAGE_KEY` (`'nine-men-morris:theme'`), `isThemeId()`, `resolveInitialTheme()`, `applyTheme()`, and `saveTheme()`. Guard all `localStorage` and `window.matchMedia` access safely. Add thorough unit tests in `tests/theme.test.ts`.

**Acceptance criteria:**
- [x] `resolveInitialTheme()` returns a valid stored theme from `localStorage` when present, falls back to `'dark'` when `prefers-color-scheme: dark` matches with no saved value, and defaults to `'warm-stone'` otherwise
- [x] Invalid/corrupted `localStorage` values are ignored safely, and throwing `localStorage` getters/setters never crash `resolveInitialTheme()` or `saveTheme()`
- [x] `applyTheme(theme, target)` sets `data-theme` on `target ?? document.documentElement`

**Verification:**
- [x] Tests pass: `npx vitest run tests/theme.test.ts`
- [x] Typecheck passes: `npm run typecheck`

**Dependencies:** None

**Files likely touched:**
- `src/ui/theme.ts`
- `tests/theme.test.ts`

**Estimated scope:** Small (2 files)

---

## Task 2: Wire theme state into controller, header `<select>`, and app bootstrap

**Description:** Add `theme: ThemeId` to `ViewState`, `initialTheme` and `setTheme(theme)` to `GameController`, and `onThemeChange` plus a compact labeled `Theme` `<select id="theme-select" data-action="theme-select">` to `mountShell()` / `renderApp()` in `src/ui/renderer.ts`. Wire `resolveInitialTheme()`, `applyTheme()`, and `saveTheme()` in `src/main.ts`. Add unit and DOM tests in `tests/controller.test.ts` and `tests/renderer.test.ts`.

**Acceptance criteria:**
- [x] Header renders a labeled `Theme` `<select>` with all 4 options (`Warm Stone`, `Dark`, `Classic Wood`, `Slate`) synchronized to `view.theme`, and changing it invokes `onThemeChange(theme)`
- [x] `controller.setTheme()` updates `view.theme` mid-game (including during active selection, pending capture, Machine thinking, and gameOver) without altering `GameState`, `selectedNode`, `undoStack`, or `pendingTimer`
- [x] `bootstrap()` initializes and applies the resolved theme to `document.documentElement`, persists subsequent changes to `localStorage`, and theme changes do not trigger stale board focus restoration

**Verification:**
- [x] Tests pass: `npx vitest run tests/controller.test.ts tests/renderer.test.ts tests/theme.test.ts`
- [x] Typecheck passes: `npm run typecheck`

**Dependencies:** Task 1

**Files likely touched:**
- `src/ui/controller.ts`
- `src/ui/renderer.ts`
- `src/main.ts`
- `tests/controller.test.ts`
- `tests/renderer.test.ts`

**Estimated scope:** Medium (5 files)

---

## Checkpoint: After Tasks 1–2
- [x] All tests pass (`npm test`)
- [x] Typecheck and lint pass (`npm run typecheck && npm run lint`)
- [x] `src/engine/` has zero modifications

---

## Task 3: Tokenize CSS and implement all 4 WCAG AA theme palettes and selector styles

**Description:** Refactor `src/styles/main.css` to eliminate remaining hardcoded color literals (`#faf7f0`, `#fff` on active buttons/hovers/turn-badges, light-biased inset/drop shadows, and undefined `--radius-lg`/`--radius-sm`/`--shadow-soft` references), define complete token sets and `color-scheme` for `:root` / `[data-theme='warm-stone']`, `[data-theme='dark']`, `[data-theme='classic-wood']`, and `[data-theme='slate']`, add a CSP-safe `@media (prefers-color-scheme: dark)` fallback on `:root:not([data-theme])`, and style `.theme-group` / `.theme-select` with `:focus-visible` support for desktop and mobile.

**Acceptance criteria:**
- [x] All 4 themes define complete, distinct palettes with `color-scheme` and WCAG AA contrast (≥ 4.5:1 text, ≥ 3:1 UI controls, board lines, stones, focus rings, and legal/capture/machine-move highlights)
- [x] Zero hardcoded `#fff` or light-only literals leak into Dark mode; `:root:not([data-theme])` respects `prefers-color-scheme: dark` without any inline script
- [x] `.theme-group` and `.theme-select` match existing header pill styling, show a clear `:focus-visible` ring, and wrap cleanly on mobile viewports

**Verification:**
- [x] Lint & build succeed: `npm run lint && npm run build`
- [x] Manual / visual check: verify all 4 themes and contrast on desktop and mobile widths via `npm run dev` / `npm run preview`

**Dependencies:** Task 2

**Files likely touched:**
- `src/styles/main.css`

**Estimated scope:** Small (1 file)

---

## Task 4: Fold changes into `SPEC.md`, close delta spec, update backlog, and run final checks

**Description:** Fold the shipped Board Themes & Dark Mode feature into `SPEC.md` (updating visuals/controls description and Project Structure), change `spec/SPEC-board-themes.md` header to `Status: implemented`, check off **Board Themes & Dark Mode** in `spec/BACKLOG.md` with a link to `spec/SPEC-board-themes.md`, and run the full verification suite.

**Acceptance criteria:**
- [ ] `SPEC.md` accurately documents the 4 themes, persistence, `prefers-color-scheme` default, and `src/ui/theme.ts` / `tests/theme.test.ts`
- [ ] `spec/SPEC-board-themes.md` has `Status: implemented` and `spec/BACKLOG.md` checks off **Board Themes & Dark Mode** linking to it
- [ ] Full suite passes with ≥ 90% coverage on `src/engine/`, zero changes to `src/engine/` or `vite.config.ts` CSP

**Verification:**
- [ ] Full verification: `npm run typecheck && npm run lint && npm test -- --coverage && npm run build`
- [ ] Diff check: `git status` and `git diff --stat` confirm only expected files changed

**Dependencies:** Task 3

**Files likely touched:**
- `SPEC.md`
- `spec/SPEC-board-themes.md`
- `spec/BACKLOG.md`

**Estimated scope:** Small (3 files)

---

## Checkpoint: Complete
- [ ] All acceptance criteria in `spec/SPEC-board-themes.md` satisfied
- [ ] `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` all pass
- [ ] Ready for human review
