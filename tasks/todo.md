# Tasks: Sound Effects

Source spec: `spec/SPEC-sound-effects.md`
Plan: `tasks/plan.md`

## Task 1: Create Web Audio synthesizer and mute persistence module (`src/ui/sound.ts`) with unit tests

**Description:** Create `src/ui/sound.ts` exporting `SoundEffect` (`'place' | 'slide' | 'fly' | 'capture' | 'mill' | 'win' | 'loss' | 'draw'`), `SoundPlayer`, `SOUND_STORAGE_KEY = 'nine-men-morris:sound-muted'`, `resolveInitialMuted()`, `saveMuted(muted)`, `createNoopSoundPlayer()`, and `createSoundPlayer(options?)`. Implement Web Audio synthesis for all 8 cues using oscillators, filtered noise bursts, and smooth gain envelopes (peak gain ≤ `0.25`) with `delaySec` timeline scheduling, lazy autoplay-safe `AudioContext` initialization (`AudioContext` / `webkitAudioContext`), silent `resume()` error handling, and full guards for missing/throwing Web Audio or `localStorage`. Add unit tests in `tests/sound.test.ts` using an injectable fake `AudioContext` factory.

**Acceptance criteria:**
- [ ] All 8 `SoundEffect` cues synthesize cleanly via Web Audio nodes with smooth envelopes, `delaySec` support, and no external assets or runtime dependencies
- [ ] `resolveInitialMuted()` defaults to `false` (sound on), reads `'true'`/`'false'` from `nine-men-morris:sound-muted`, and degrades safely when `localStorage` is missing or throws
- [ ] `AudioContext` is created lazily on first unmuted `play()`/`unlock()`, safely handles `suspended` state and rejected `resume()`, and never throws when muted or when Web Audio is unavailable

**Verification:**
- [ ] Tests pass: `npx vitest run tests/sound.test.ts`
- [ ] Typecheck & lint pass: `npm run typecheck && npm run lint`

**Dependencies:** None

**Files likely touched:**
- `src/ui/sound.ts`
- `tests/sound.test.ts`

**Estimated scope:** Small (2 files)

---

## Task 2: Integrate sound triggers and mute state into `GameController` with unit tests

**Description:** Extend `ControllerOptions` in `src/ui/controller.ts` with optional `initialMuted?: boolean` and `soundPlayer?: SoundPlayer` (defaulting to `false` and `createNoopSoundPlayer()`), add `isMuted: boolean` to `ViewState` in `src/ui/renderer.ts`, and expose `toggleMute(): void` on `GameController` (syncing `soundPlayer.setMuted(...)` and unlocking on unmute). Trigger sounds in `commitMove()` for genuine forward Human and Machine moves (`place`, `slide`, `fly`, `capture`, delayed `mill` at `0.06s` when `pendingCapture` is true, and delayed `win`/`loss`/`draw` at `0.12s` on `gameOver`), ensuring no sounds play on piece selection, invalid clicks, Undo, New Game, or settings changes. Add unit tests in `tests/controller.test.ts`.

**Acceptance criteria:**
- [ ] Human and Machine placements, slides, flies, mills, captures, and win/loss/draw transitions play the exact expected `SoundEffect` cues and offsets
- [ ] Piece select/deselect, invalid clicks, Undo, New Game, difficulty/first-player/theme changes, and mute toggling emit zero board sound cues
- [ ] `toggleMute()` flips `ViewState.isMuted`, updates `soundPlayer.setMuted(...)`, and triggers a view update

**Verification:**
- [ ] Tests pass: `npx vitest run tests/controller.test.ts tests/sound.test.ts`
- [ ] Typecheck & lint pass: `npm run typecheck && npm run lint`

**Dependencies:** Task 1

**Files likely touched:**
- `src/ui/controller.ts`
- `src/ui/renderer.ts` (add `isMuted` to `ViewState`)
- `tests/controller.test.ts`
- `tests/renderer.test.ts` (update `ViewState` test helper if needed)

**Estimated scope:** Medium (3–4 files)

---

## Checkpoint: After Tasks 1–2
- [ ] All tests pass (`npm test`)
- [ ] Typecheck and lint pass (`npm run typecheck && npm run lint`)
- [ ] Sound synthesis, persistence, and controller event-to-sound mapping are verified

---

## Task 3: Add accessible Mute toggle control, theme styling, bootstrap wiring, and DOM tests

**Description:** Add `onToggleMute: () => void` to `RendererCallbacks` in `src/ui/renderer.ts` and render a compact `.mute-btn` (`type="button"`, `data-action="toggle-mute"`, `aria-pressed`, dynamic `aria-label`, inline SVG speaker icon, visible `Sound`/`Muted` label) in `.controls`, updating it in place in `renderApp()` without including `isMuted` in `isSameArena(...)`. Add theme-tokenized `.mute-btn` styles across all 4 themes in `src/styles/main.css` (zero inline `style=` attributes, WCAG AA contrast, visible `:focus-visible`). Wire `resolveInitialMuted()`, `saveMuted(...)`, and `createSoundPlayer(...)` in `src/main.ts`. Add DOM tests in `tests/renderer.test.ts`.

**Acceptance criteria:**
- [ ] Mute button renders with `data-action="toggle-mute"`, accurate `aria-pressed` and `aria-label` (`"Mute sound effects"` / `"Unmute sound effects"`), works via click and keyboard (`Enter`/`Space`), and uses zero inline `style=` attributes
- [ ] Toggling mute updates the button in place without re-rendering `.arena` or resetting keyboard focus on board intersections
- [ ] `bootstrap()` initializes mute state from `localStorage`, creates the `SoundPlayer`, and persists mute toggles via `saveMuted(...)`

**Verification:**
- [ ] Tests pass: `npx vitest run tests/renderer.test.ts tests/controller.test.ts tests/sound.test.ts`
- [ ] Typecheck, lint & build pass: `npm run typecheck && npm run lint && npm run build`

**Dependencies:** Task 2

**Files likely touched:**
- `src/ui/renderer.ts`
- `src/styles/main.css`
- `src/main.ts`
- `tests/renderer.test.ts`

**Estimated scope:** Medium (4 files)

---

## Task 4: Fold changes into `SPEC.md`, close delta spec, update backlog, and run final checks

**Description:** Update `SPEC.md` to document synthesized Web Audio sound effects and the persistent mute toggle (including `src/ui/sound.ts` and `tests/sound.test.ts` in the project structure), set `spec/SPEC-sound-effects.md` header to `Status: implemented`, check off **Sound Effects** in `spec/BACKLOG.md` with a link to `spec/SPEC-sound-effects.md`, and run the full verification suite.

**Acceptance criteria:**
- [ ] `SPEC.md` accurately reflects the shipped sound effects and mute toggle
- [ ] `spec/SPEC-sound-effects.md` has `Status: implemented` and `spec/BACKLOG.md` checks off **Sound Effects** linking to it
- [ ] `src/engine/` is untouched with ≥ 90% line/branch coverage, `vite.config.ts` CSP is unchanged, and zero runtime dependencies were added

**Verification:**
- [ ] Full verification: `npm run typecheck && npm run lint && npm test -- --coverage && npm run build`
- [ ] Diff check: `git status` and `git diff --stat` confirm only expected files changed

**Dependencies:** Task 3

**Files likely touched:**
- `SPEC.md`
- `spec/SPEC-sound-effects.md`
- `spec/BACKLOG.md`

**Estimated scope:** Small (3 files)

---

## Checkpoint: Complete
- [ ] All acceptance criteria in `spec/SPEC-sound-effects.md` satisfied
- [ ] `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` all pass
- [ ] Ready for human review
