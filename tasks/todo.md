# Tasks: Standardize on Node.js 24 Across Nix Flake and GitHub Actions

Source spec: `spec/SPEC-node-24-upgrade.md`
Plan: `tasks/plan.md`

## Task 1: Upgrade GitHub Actions to verified `node24` SHAs and `node-version: 24`

**Description:** Resolve the latest official `node24`-compatible release tag and its exact 40-character commit SHA for all five actions in `.github/workflows/deploy.yml` (`actions/checkout`, `actions/setup-node`, `actions/configure-pages`, `actions/upload-pages-artifact`, `actions/deploy-pages`), verify each action's `action.yml` targets `node24`, and update `.github/workflows/deploy.yml` (including bumping `node-version: 22` to `node-version: 24`) while preserving all existing permissions, concurrency, timeout, `persist-credentials: false`, and `cache: npm` settings.

**Acceptance criteria:**
- [x] All 5 `uses:` lines in `.github/workflows/deploy.yml` reference verified 40-character hexadecimal commit SHAs with inline `# vX.Y.Z` tag comments
- [x] Every pinned action (and any composite sub-action it invokes) targets `node24` (zero `node20` dependencies)
- [x] `actions/setup-node` specifies `node-version: 24`
- [x] Existing job `permissions`, `concurrency`, `timeout-minutes`, `persist-credentials: false`, and `cache: npm` are unchanged

**Verification:**
- [x] Upstream check: verify each commit SHA matches its upstream GitHub release tag and `action.yml` uses `node24`
- [x] Manual check: inspect `git diff .github/workflows/deploy.yml` for valid YAML structure and zero unpinned tags

**Dependencies:** None

**Files likely touched:**
- `.github/workflows/deploy.yml`

**Estimated scope:** Small (1 file)

---

## Task 2: Switch Nix flake dev shell to `nodejs_24`

**Description:** Update `flake.nix` to replace `nodejs_22` with `nodejs_24` in `devShells.<system>.default`, keeping `nixpkgs.url` on `github:NixOS/nixpkgs/nixos-26.11` and preserving all four supported systems (`x86_64-linux`, `aarch64-linux`, `x86_64-darwin`, `aarch64-darwin`).

**Acceptance criteria:**
- [x] `flake.nix` uses `nodejs_24` instead of `nodejs_22`
- [x] `nixpkgs.url` remains `github:NixOS/nixpkgs/nixos-26.11` and `flake.lock` is unchanged (unless `nodejs_24` requires a lock refresh, in which case ask first)
- [x] All four target systems and `shellHook` remain intact

**Verification:**
- [x] Manual / Nix check: inspect `git diff flake.nix` (and run `nix flake check` / `nix develop --command node -v` if Nix is installed)

**Dependencies:** None

**Files likely touched:**
- `flake.nix`

**Estimated scope:** XS (1 file)

---

## Checkpoint: After Tasks 1–2
- [x] `.github/workflows/deploy.yml` has 5 verified `node24` SHA-pinned actions and `node-version: 24`
- [x] `flake.nix` uses `nodejs_24`
- [x] `git status` shows only expected config changes

---

## Task 3: Update documentation, fold delta into `SPEC.md`, and run final verification

**Description:** Update stale Node.js 22 references in `README.md` to Node.js 24, fold the Node.js 24 update into `SPEC.md`, mark `spec/SPEC-node-24-upgrade.md` as `Status: implemented`, and run non-regression verification (`npm run typecheck`, `npm run lint`, `npm test -- --coverage`, `npm run build` where available) plus a final `git diff` review.

**Acceptance criteria:**
- [x] `README.md` references Node.js 24 with no remaining Node.js 22 references
- [x] `SPEC.md` reflects Node.js 24 in its Nix flake, Commands, and Project Structure sections
- [x] `spec/SPEC-node-24-upgrade.md` is updated to `Status: implemented`
- [x] Zero changes to `src/`, `tests/`, or `package.json`

**Verification:**
- [x] Search check: `grep -rn "nodejs_22\|Node.js 22\|node-version: 22" .` returns no active references (outside historical `spec/` or `tasks/` records)
- [x] Build & test check: run `npm run typecheck`, `npm run lint`, `npm test -- --coverage`, and `npm run build` (or note if blocked by local environment for CI verification on push)

**Dependencies:** Task 1, Task 2

**Files likely touched:**
- `README.md`
- `SPEC.md`
- `spec/SPEC-node-24-upgrade.md`

**Estimated scope:** Small (3 files)

---

## Checkpoint: Complete
- [x] All acceptance criteria in `spec/SPEC-node-24-upgrade.md` satisfied
- [x] Ready for human review and push to verify zero Node.js 20 warnings in GitHub Actions
