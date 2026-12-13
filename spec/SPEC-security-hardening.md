# Spec Delta: Security & Toolchain Hardening

Status: implemented
Module ID: `security-hardening` (see `spec/capability-map.md`)

## Objective

Harden the CI/CD pipeline, production static bundle, and Nix development environment by implementing the deferred **Security & toolchain hardening** item from `SPEC.md`:

1. Pin all GitHub Actions in `.github/workflows/deploy.yml` to immutable 40-character commit SHAs to eliminate mutable tag supply-chain risk.
2. Inject a strict production Content Security Policy (`<meta http-equiv="Content-Security-Policy">`) into the built `dist/index.html` without breaking local Vite HMR (`npm run dev`).
3. Bump `flake.nix` from `nixos-24.11` to `nixos-26.11` (and update `flake.lock`) so the dev shell stays on a supported `nixpkgs` release.

## Current Behavior

See `SPEC.md` (_Nix Flake Development Environment & GitHub Pages Deployment_ and _Out of Scope (Deferred) → Post-Launch Engineering Polish_):

- `.github/workflows/deploy.yml` references five actions by mutable major-version tags (`actions/checkout@v4`, `actions/setup-node@v4`, `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3`, `actions/deploy-pages@v4`).
- `index.html` and `vite.config.ts` emit no Content Security Policy `<meta>` tag in `dist/index.html`.
- `flake.nix` pins `nixpkgs.url` to `github:NixOS/nixpkgs/nixos-24.11`.

## New Behavior

1. **Pinned GitHub Actions (`.github/workflows/deploy.yml`)**
   - Every `uses:` step in `.github/workflows/deploy.yml` references a full 40-character commit SHA corresponding to a verified release tag, with an inline version comment (e.g., `actions/checkout@<40-char-sha> # v4.x.y`).
   - Existing minimal job-level `permissions` (`contents: read` on `build`; `pages: write` and `id-token: write` on `deploy`) and `persist-credentials: false` are preserved.

2. **Strict Production CSP (`vite.config.ts`)**
   - `vite.config.ts` adds a build-only (`apply: 'build'`) Vite plugin using `transformIndexHtml` that injects a `<meta http-equiv="Content-Security-Policy">` element into `<head>` of `dist/index.html`.
   - Policy directives:
     ```
     default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'
     ```
   - `npm run dev` does not receive the build-only `<meta>` CSP, so Vite HMR and dev tooling continue working without `'unsafe-inline'`.
   - Note: `frame-ancestors` is omitted from the `<meta>` tag because browsers ignore `frame-ancestors` in `<meta>` CSP (it is only honored in HTTP response headers, which GitHub Pages does not allow customizing).

3. **Updated Nix Flake (`flake.nix`, `flake.lock`)**
   - `flake.nix` sets `nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";`.
   - `flake.lock` is refreshed to match `nixos-26.11` (via `nix flake update` if `nix` is available in the environment; otherwise documented as a required local step before merge).
   - `devShells.<system>.default` continues providing `nodejs_22` and `git` across `x86_64-linux`, `aarch64-linux`, `x86_64-darwin`, and `aarch64-darwin`.

## Success Criteria

1. Every `uses:` line in `.github/workflows/deploy.yml` uses a 40-character hexadecimal commit SHA with a `# vX.Y.Z` tag comment; zero unpinned mutable tags remain.
2. `npm run build` succeeds and `dist/index.html` contains `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'">` while preserving relative `./assets/...` paths (`base: './'`).
3. Serving `dist/` via `npm run preview` renders and runs the game with zero CSP console violations.
4. `npm run dev` starts and serves the app without CSP errors or broken HMR.
5. `flake.nix` references `github:NixOS/nixpkgs/nixos-26.11` and `flake.lock` is updated accordingly (verified with `nix flake check` / `nix develop` where Nix is installed).
6. **Non-regression**: `npm run typecheck`, `npm run lint`, and `npm test -- --coverage` all pass with zero changes to `src/engine/`, `src/ui/`, or gameplay behavior.

## Boundaries

Inherits all boundaries from `SPEC.md`, with the following deltas:

- **Always**:
  - Verify each pinned GitHub Action commit SHA against its upstream release tag before writing `.github/workflows/deploy.yml` (never guess or fabricate a SHA).
- **Ask first**:
  - Adding any CSP directive that relaxes script or style execution (e.g., `'unsafe-inline'`, `'unsafe-eval'`, or external origins).
- **Never**:
  - Modify gameplay logic (`src/engine/`, `src/ui/`, `src/styles/`) as part of this change.
  - Add runtime npm dependencies.

## Open Questions

None blocking.
