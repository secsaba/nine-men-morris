# Spec Delta: Standardize on Node.js 24 Across Nix Flake and GitHub Actions

Status: implemented

## Objective

Eliminate GitHub Actions Node.js 20 deprecation warnings and standardize the entire toolchain—Nix dev shell, CI build/test runtime, and GitHub Actions execution runtime—on **Node.js 24** so the same major Node.js version is used uniformly everywhere.

## Current Behavior

See `SPEC.md` (_Core User Experience & Functional Requirements §4_, _Tech Stack_, _Commands_, and _Project Structure_):

- `.github/workflows/deploy.yml` pins five GitHub Actions to SHA releases whose internal runtime targets the deprecated `node20`:
  - `actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0`
  - `actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4.4.0`
  - `actions/configure-pages@983d7736d9b0ae728b81ab479565c72886d7745b # v5.0.0`
  - `actions/upload-pages-artifact@56afc609e74202658d3ffba0e8f6dda462b719fa # v3.0.1`
  - `actions/deploy-pages@d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e # v4.0.5`
- `.github/workflows/deploy.yml` sets `node-version: 22` in `actions/setup-node`.
- `flake.nix` provides `nodejs_22` (from `nixpkgs` `nixos-26.11`).
- `README.md` and `SPEC.md` document Node.js 22 for the dev shell and commands.

## New Behavior

1. **GitHub Actions Workflow (`.github/workflows/deploy.yml`)**
   - Upgrade all five actions to their latest verified `node24`-native releases, keeping every `uses:` entry pinned to an immutable 40-character commit SHA with an inline `# vX.Y.Z` version comment:
     - `actions/checkout` → `v6.x` (or latest `node24` release)
     - `actions/setup-node` → `v6.x` / `v7.x` (latest `node24` release)
     - `actions/configure-pages` → `v6.x` (latest `node24` release)
     - `actions/upload-pages-artifact` → `v5.x` (latest `node24` release)
     - `actions/deploy-pages` → `v5.x` (latest `node24` release)
   - Update `actions/setup-node` input from `node-version: 22` to `node-version: 24`.
   - Preserve existing minimal job-level `permissions`, `concurrency`, `timeout-minutes`, `persist-credentials: false`, and `cache: npm`.

2. **Nix Flake (`flake.nix`)**
   - Replace `nodejs_22` with `nodejs_24` in `devShells.<system>.default`.
   - Keep `nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11"` (and existing `flake.lock` unless `nodejs_24` requires a lock refresh).

3. **Documentation (`README.md`, and `SPEC.md` once shipped)**
   - Update Node.js 22 references in `README.md` to Node.js 24.
   - After implementation ships, fold the Node.js 24 update back into `SPEC.md` and mark this delta `Status: implemented`.

## Success Criteria

1. Every `uses:` step in `.github/workflows/deploy.yml` is pinned to a verified 40-character hexadecimal commit SHA (with `# vX.Y.Z` comment) whose upstream `action.yml` targets `node24` (zero `node20` actions remaining).
2. `.github/workflows/deploy.yml` configures `node-version: 24` in `actions/setup-node`.
3. `flake.nix` exposes `nodejs_24` (not `nodejs_22`) across all four configured systems (`x86_64-linux`, `aarch64-linux`, `x86_64-darwin`, `aarch64-darwin`).
4. `README.md` references Node.js 24 consistently (no stale Node.js 22 references).
5. Running the GitHub Actions workflow on `main` completes both `build` and `deploy` jobs with **zero** "Node.js 20 is deprecated" annotations.
6. **Non-regression**: `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` all pass on Node.js 24 with zero changes to `src/`, `tests/`, or gameplay behavior.

## Boundaries

Inherits all boundaries from `SPEC.md`, with the following deltas:

- **Always**:
  - Verify each upgraded GitHub Action's 40-character commit SHA and `runs.using: node24` directly against its upstream release tag before writing `.github/workflows/deploy.yml` (never guess or fabricate a SHA).
- **Ask first**:
  - Upgrading any npm devDependency in `package.json` if an unexpected Node.js 24 compatibility issue arises.
  - Refreshing `flake.lock` if `nodejs_24` is already present in the current locked `nixos-26.11` revision.
- **Never**:
  - Leave any GitHub Action unpinned (mutable tags like `@v5` / `@v6` without a 40-char SHA).
  - Modify gameplay logic (`src/engine/`, `src/ui/`, `src/styles/`) or weaken tests as part of this upgrade.

## Out of Scope (Deferred)

- **Upgrade to Node.js 26 LTS everywhere** — deferred until GitHub Actions adds a `node26` runner runtime (`using: node26`) so Nix, CI `node-version`, and GitHub Actions remain on a single uniform major version.
- **Bumping npm dependencies (`vite`, `vitest`, `eslint`, etc.)** — out of scope unless required for Node.js 24 compatibility.

## Open Questions

None blocking.
