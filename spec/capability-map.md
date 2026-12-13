# Capability Map: Nine Men's Morris — V2

| Module id           | Responsibility                                                                                                     | Depends on          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------- |
| security-hardening  | Pin GitHub Actions to commit SHAs, add `<meta>` CSP in `index.html`, bump `flake.nix` nixpkgs                      | —                   |
| ui-focus-tests      | Fix stale `pendingNodeFocus` in `src/ui/renderer.ts` and add `happy-dom` DOM unit tests (`tests/renderer.test.ts`) | —                   |
| first-player-choice | Allow choosing whether Human or Machine moves first (engine init, controller opening turn, UI control)             | ui-focus-tests      |
| undo-history        | Undo move stack and move history notation panel                                                                    | first-player-choice |

Build order: security-hardening, ui-focus-tests → first-player-choice → undo-history
