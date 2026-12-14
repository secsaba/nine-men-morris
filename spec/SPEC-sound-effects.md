# Spec Delta: Sound Effects

Status: implemented

## Objective

Add synthesized Web Audio sound effects (stone clicks, fly swoosh-taps, capture thuds, mill chimes, and game-over cadences) with a persistent mute toggle to **Nine Men's Morris**, implementing the **Sound Effects** item from [`spec/BACKLOG.md`](BACKLOG.md).

Currently, the game is completely silent. Adding lightweight, tactile Web Audio synthesis reinforces every placement, slide, fly, mill, capture, and game outcome for both Human and Machine turns with zero audio asset files, zero runtime npm dependencies, and full compliance with the production Content Security Policy.

## Current Behavior

See [`SPEC.md`](../SPEC.md) (_Core User Experience & Functional Requirements → Simple, Aesthetic Visuals & Board Clarity_):

- No audio module or Web Audio API synthesis exists in `src/ui/`.
- The header `.controls` bar in `src/ui/renderer.ts` exposes Difficulty, First player, Theme, Undo, and New Game controls, with no sound/mute control.
- User preferences (currently Theme in `src/ui/theme.ts`) are persisted in `localStorage` under the `nine-men-morris:*` key namespace and wired via `src/main.ts` and `GameController` (`src/ui/controller.ts`).
- `src/engine/` is 100% pure, immutable, and DOM-free.

## New Behavior

1. **Web Audio Synthesizer & Mute Persistence (`src/ui/sound.ts`)**
   - Synthesize all sound effects programmatically using the browser **Web Audio API** (`AudioContext` / `webkitAudioContext`), requiring zero audio files and zero runtime dependencies:
     - `place` — crisp, warm stone-on-board click (short percussive filtered transient + subtle low resonant body, ~70ms).
     - `slide` — soft tactile stone slide/settle click (slightly softer, lower transient than `place`, ~90ms).
     - `fly` — airy lift-and-settle swoosh-tap (gentle pitch-swept filtered tone + soft landing tap, ~180ms).
     - `capture` — resonant low thud (descending low-frequency oscillator + damped transient, ~160ms).
     - `mill` — warm ascending harmonic chime (bright 2–3 note arpeggio with smooth exponential decay, ~320ms).
     - `win` — brief uplifting ascending major cadence (~420ms).
     - `loss` — brief gentle descending cadence (~420ms).
     - `draw` — brief neutral resolved two-note cadence (~320ms).
   - **Tasteful Envelope & Gain**: Keep output subtle (master peak gain ≤ `0.25`) with smooth attack/release ramps to avoid audio clicks or clipping, and allow scheduled oscillators/nodes to stop and garbage-collect cleanly.
   - **Lazy Autoplay-Safe Initialization**:
     - Never construct an `AudioContext` at module import or initial render.
     - Create the `AudioContext` lazily on the first unmuted `play(...)` call (or explicit `unlock()`), calling `ctx.resume()` when `ctx.state === 'suspended'` and silently swallowing any rejected promise or thrown error (e.g., if the Machine moves first before any user gesture).
     - Feature-guard `AudioContext` / `webkitAudioContext` so environments without Web Audio (Node, `happy-dom`, older browsers) degrade silently to a no-op without throwing.
   - **Persistence**:
     - Store mute preference in `localStorage` under `SOUND_STORAGE_KEY = 'nine-men-morris:sound-muted'` (`'true'` | `'false'`).
     - Default to **unmuted** (`false`) for first-time visitors or when `localStorage` is unavailable, throws, or contains an unrecognized value.
     - Export pure/safe helpers: `resolveInitialMuted(): boolean`, `saveMuted(muted: boolean): void`, and `createSoundPlayer(options?: SoundPlayerOptions): SoundPlayer` (supporting an injectable `AudioContext` factory for deterministic unit tests).

2. **Controller Sound Integration (`src/ui/controller.ts`, `src/main.ts`)**
   - Extend `ControllerOptions` with optional `initialMuted?: boolean` and `soundPlayer?: SoundPlayer` (defaulting to unmuted and a safe no-op player when omitted in tests).
   - Expose `toggleMute(): void` (and `isMuted` in `ViewState`) on `GameController`.
   - Trigger sounds on genuine **forward game transitions** for both **Human** and **Machine** moves:
     - Placement (`action === 'place'`) → `'place'`
     - Adjacent slide (`action === 'move'`) → `'slide'`
     - Fly (`action === 'fly'`) → `'fly'`
     - Newly formed mill (`nextState.pendingCapture === true` after a place/move/fly) → `'mill'` (played with a short ~60ms offset after the move sound so both cues remain audible and distinct)
     - Capture (`type === 'capture'`) → `'capture'`
     - Game Over (`nextState.phase === 'gameOver'`) → `'win'` (`winner === 'human'`), `'loss'` (`winner === 'machine'`), or `'draw'` (`winner === null`), played with a short ~120ms offset after the triggering move/capture sound
   - **No Spurious Sounds**:
     - Piece selection/deselection, invalid node clicks, **Undo**, **New Game**, changing difficulty/first-player/theme, and toggling mute must **not** play board sound effects.
   - Wire `resolveInitialMuted()`, `saveMuted(...)`, and `createSoundPlayer(...)` in `src/main.ts` alongside the existing theme persistence wiring.

3. **Accessible Mute Toggle Control (`src/ui/renderer.ts`, `src/styles/main.css`)**
   - Add `isMuted: boolean` to `ViewState` and `onToggleMute: () => void` to `RendererCallbacks`.
   - Render a compact, keyboard-accessible mute toggle button in `.controls` (alongside Undo and New Game):
     - `type="button"`, `data-action="toggle-mute"`, `aria-pressed={String(view.isMuted)}`.
     - Stable accessible `aria-label="Mute sound effects"` paired with `aria-pressed` (per WAI-ARIA APG toggle-button guidance).
     - Crisp inline SVG speaker icon (`aria-hidden="true"`) paired with concise visible state text (`Sound` when on, `Muted` when muted), styled with existing theme custom properties across all 4 themes (`warm-stone`, `dark`, `classic-wood`, `slate`) with WCAG AA contrast and visible focus ring.
   - Toggling mute updates the button in place without re-rendering the board arena or disrupting board keyboard focus.

## Success Criteria

1. `src/ui/sound.ts` synthesizes all 8 sound cues (`place`, `slide`, `fly`, `capture`, `mill`, `win`, `loss`, `draw`) via Web Audio API with zero external audio assets and zero runtime dependencies.
2. First-time visitors default to sound **On** (`isMuted === false`); toggling mute persists to `localStorage` (`nine-men-morris:sound-muted`) and restores on reload; missing or throwing `localStorage` / `AudioContext` degrades cleanly without throwing.
3. `AudioContext` is initialized lazily and never throws or emits unhandled promise rejections when `ctx.state === 'suspended'` or when the Machine moves before any user gesture.
4. `GameController` plays the exact expected sound sequence for Human and Machine placements, slides, flies, mills (move + delayed mill chime), captures, and win/loss/draw outcomes, and plays **no** sounds on piece select/deselect, invalid clicks, Undo, New Game, or settings changes.
5. The header mute toggle button renders with `data-action="toggle-mute"`, accurate `aria-pressed`, stable `aria-label="Mute sound effects"`, works via mouse and keyboard (`Enter`/`Space`), reflects all 4 themes with WCAG AA contrast, and updates in place without re-rendering the board arena.
6. **Architecture, CSP & Quality Non-Regression**:
   - `src/engine/` remains untouched, 100% pure/DOM-free, and ≥ 90% line/branch covered.
   - Zero inline `style=` attributes or inline `<script>` tags; `vite.config.ts` production `<meta>` CSP is unchanged.
   - Zero runtime npm dependencies.
   - `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` all pass cleanly.

## Boundaries

Inherits all boundaries from [`SPEC.md`](../SPEC.md), with the following deltas:

- **Always**:
  - Keep all Web Audio code inside `src/ui/sound.ts`; never import Web Audio or browser globals in `src/engine/`.
  - Guard `window`, `localStorage`, `AudioContext`, and `webkitAudioContext` so headless/Node/`happy-dom` tests never throw.
  - Keep all mute button styles tokenized in `src/styles/main.css` without inline `style=` attributes.
- **Ask first**:
  - Adding audio files (`.mp3`, `.wav`, `.ogg`) or any runtime audio library (e.g. Howler.js, Tone.js).
  - Adding a volume slider or per-sound settings UI beyond the mute toggle.
  - Adding sound effects to non-board UI interactions (e.g., button hover/clicks, Undo, piece selection).
- **Never**:
  - Weakening the production `<meta>` CSP in `vite.config.ts`.
  - Blocking gameplay, animations, or AI turns on audio playback or `AudioContext.resume()`.
  - Mutating `GameState` or adding audio metadata to `src/engine/types.ts`.

## Open Questions

None blocking — event coverage (place, slide, fly, capture, mill, win/loss/draw), default unmuted state with `localStorage` persistence, lazy autoplay-safe `AudioContext` initialization, and zero-dependency Web Audio synthesis are locked in.
