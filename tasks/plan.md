# Implementation Plan: Sound Effects

Source spec: [`spec/SPEC-sound-effects.md`](../spec/SPEC-sound-effects.md)

## Overview

Add zero-dependency, CSP-safe synthesized Web Audio sound effects (`place`, `slide`, `fly`, `capture`, `mill`, `win`, `loss`, `draw`) and a persistent, keyboard-accessible mute toggle to **Nine Men's Morris**. Audio synthesis and `localStorage` persistence live in a dedicated `src/ui/sound.ts` module, `GameController` triggers cues on genuine forward moves for both Human and Machine, and `renderer.ts` / `main.ts` expose the header mute button without touching `src/engine/` or re-rendering the board arena on toggle.

## Architecture Decisions

- **Pure Web Audio synthesis in `src/ui/sound.ts`**: All 8 cues are generated using oscillators, biquad filters, noise buffers, and gain envelopes (`AudioContext` / `webkitAudioContext`) with peak gain ≤ `0.25` and zero external audio files or runtime npm dependencies.
- **Web Audio timeline offsets (`delaySec`) instead of `setTimeout`**: Layering the `mill` chime (~`0.06s`) and `win`/`loss`/`draw` cadences (~`0.12s`) directly on `AudioContext.currentTime + delaySec` yields sample-accurate timing and avoids dangling JS timers on `Undo`, `New Game`, `destroy()`, or fake-timer unit tests.
- **Lazy, autoplay-safe `AudioContext` lifecycle**: Never construct `AudioContext` on module import or page load. Instantiate lazily on the first unmuted `play(...)` or `unlock()`, call `ctx.resume()` when `state === 'suspended'`, and swallow rejected promises or missing-API errors so Machine-first turns and headless/Node/`happy-dom` environments never throw.
- **Dependency-injected `SoundPlayer` in `GameController`**: Injecting `soundPlayer?: SoundPlayer` (defaulting to a no-op player) keeps `GameController` tests deterministic and fast without requiring Web Audio mocks in every controller test, while `tests/sound.test.ts` thoroughly exercises synthesis with a fake `AudioContext` factory.
- **In-place header mute button**: `isMuted` is excluded from `isSameArena(...)` so toggling mute updates `aria-pressed`, `aria-label`, icon, and text in place without rebuilding the SVG board or losing keyboard focus.
- **Consistent preference storage**: Persist mute state under `nine-men-morris:sound-muted` (`'true'` | `'false'`), defaulting to unmuted (`false`), mirroring `src/ui/theme.ts`.

## Dependency Graph

```text
src/ui/sound.ts (Web Audio synthesis, SoundPlayer, localStorage persistence)
    │
    ├──► tests/sound.test.ts (synthesis, mute gating, persistence, fallback guards)
    │
    └──► src/ui/controller.ts (isMuted state, toggleMute, forward-move sound triggers)
             │
             ├──► tests/controller.test.ts (Human/Machine move cues, mill/gameOver, silence on undo/select)
             │
             └──► src/ui/renderer.ts + src/styles/main.css + src/main.ts (mute button, theme styling, bootstrap)
                      │
                      └──► tests/renderer.test.ts (DOM toggle, a11y, focus stability, bootstrap persistence)
```

## Task List

### Phase 1: Sound Engine & Controller Integration
- [x] Task 1: Create Web Audio synthesizer and mute persistence module (`src/ui/sound.ts`) with unit tests (`tests/sound.test.ts`)
- [x] Task 2: Integrate sound triggers and mute state into `GameController` (`src/ui/controller.ts`) with unit tests (`tests/controller.test.ts`)

### Checkpoint: Phase 1
- [x] `npm test`, `npm run typecheck`, and `npm run lint` pass
- [x] All 8 sound cues, lazy unlock, persistence, and controller event mappings are verified

### Phase 2: Header Mute Toggle UI & Bootstrap Wiring
- [x] Task 3: Add accessible Mute toggle control (`src/ui/renderer.ts`, `src/styles/main.css`), wire `src/main.ts`, and add DOM tests (`tests/renderer.test.ts`)

### Phase 3: Spec Closure & Final Verification
- [x] Task 4: Fold changes into `SPEC.md`, mark `spec/SPEC-sound-effects.md` implemented, update `spec/BACKLOG.md`, and run full checks

### Checkpoint: Complete
- [x] All acceptance criteria in `spec/SPEC-sound-effects.md` satisfied
- [x] `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` pass cleanly
- [x] Ready for human review

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Browser autoplay policy blocks `AudioContext` when Machine moves first before any user gesture | Med | Lazy-init `AudioContext`, call `resume().catch(() => {})`, and never throw or block gameplay/timers if audio is suspended. |
| Audio clicks/pops from abrupt oscillator stops or overlapping cues | Low | Use smooth attack/exponential decay gain envelopes (ending at `0.0001` before `stop()`), cap peak gain ≤ `0.25`, and offset `mill`/`gameOver` via `delaySec`. |
| Inline `style=` attributes accidentally added for speaker icon visibility | High | Use CSS classes / SVG attributes (or conditional SVG child rendering) strictly styled via `src/styles/main.css` so production `style-src 'self'` CSP stays intact. |
| Toggling mute triggers full arena re-render and breaks board keyboard focus | Med | Keep `isMuted` out of `isSameArena(...)` and update `.mute-btn` in place inside `renderApp()`, verified by a dedicated DOM test. |

## Open Questions

None — all requirements and defaults were confirmed in [`spec/SPEC-sound-effects.md`](../spec/SPEC-sound-effects.md).
