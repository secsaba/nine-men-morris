# Implementation Plan: Standardize on Node.js 24 Across Nix Flake and GitHub Actions

Source spec: `spec/SPEC-node-24-upgrade.md`

## Overview

Eliminate GitHub Actions Node.js 20 deprecation warnings and standardize the entire project toolchain—Nix dev shell (`flake.nix`), CI build/test runtime (`actions/setup-node`), and GitHub Actions execution runtime (`using: node24`)—on **Node.js 24**. All five GitHub Actions in `.github/workflows/deploy.yml` remain pinned to verified immutable 40-character commit SHAs.

## Architecture Decisions

- **Uniform Node.js 24 everywhere**: GitHub Actions runners currently support up to `node24` (not `node26`). Aligning `flake.nix` (`nodejs_24`), `actions/setup-node` (`node-version: 24`), and all five GitHub Actions (`node24`) keeps a single major Node.js version across local dev, CI, and Actions runner execution.
- **Verified SHA pinning preserved**: Every `uses:` entry in `.github/workflows/deploy.yml` is resolved directly from upstream GitHub release tags and verified to target `node24` in its `action.yml` (or composite sub-actions) before committing.
- **Keep existing `nixos-26.11` flake lock**: `flake.nix` stays on `github:NixOS/nixpkgs/nixos-26.11` without changing channels; `flake.lock` is left untouched unless `nodejs_24` is missing from the locked revision.

## Task List

### Phase 1: Toolchain & CI Upgrade
- [x] Task 1: Resolve and pin `node24` GitHub Actions SHAs and set `node-version: 24` in `.github/workflows/deploy.yml`
- [x] Task 2: Update `flake.nix` dev shell from `nodejs_22` to `nodejs_24`

### Checkpoint: Toolchain & CI Verified
- [x] All 5 actions in `.github/workflows/deploy.yml` use verified 40-char SHAs targeting `node24` and `node-version: 24`
- [x] `flake.nix` uses `nodejs_24` cleanly

### Phase 2: Documentation & Spec Closure
- [x] Task 3: Update `README.md`, fold Node.js 24 into `SPEC.md`, and mark `spec/SPEC-node-24-upgrade.md` implemented

### Checkpoint: Complete
- [x] All acceptance criteria in `spec/SPEC-node-24-upgrade.md` are met
- [x] Zero unintended changes to `src/`, `tests/`, or `package.json`
- [x] Ready for review and push to verify zero Node.js 20 annotations in GitHub Actions

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Composite action (`upload-pages-artifact`) internally calls a `node20` sub-action | Medium | Inspect upstream `action.yml` for each pinned commit SHA (including `actions/upload-artifact` inside `upload-pages-artifact`) to verify `node24` end-to-end |
| Incorrect or mismatched commit SHA in `deploy.yml` | High | Query GitHub API / `git ls-remote` directly for each upstream release tag and dereference annotated tags (`^{}`) to the exact commit SHA |
| Local environment lacks `nix` or `node` in sandbox | Low | Run verification commands in local shell/environment where available, and confirm final green run + zero deprecation annotations on GitHub Actions |

## Open Questions

None.
