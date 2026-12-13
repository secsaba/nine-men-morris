# Agent Guidelines

Non-obvious conventions and constraints for this repository:

## Specs & Planning

- Keep the living top-level spec at `SPEC.md` in the repo root.
- Place all delta specs, module specs, and capability maps in `spec/` (e.g., `spec/SPEC-<change>.md`), never in the repo root.
- After a delta spec ships, fold its outcome into `SPEC.md` and set its header to `Status: implemented`.

## Toolchain & CI

- Keep a single uniform Node.js major version across `flake.nix`, `actions/setup-node` (`node-version`), and GitHub Actions runtimes (currently **Node.js 24**).
- Ask before changing the `nixpkgs` channel in `flake.nix` or adding heavy native build tools.
- Pin every `uses:` step in `.github/workflows/deploy.yml` to a verified 40-character commit SHA with an inline `# vX.Y.Z` comment; preserve minimal job-level `permissions` and `persist-credentials: false`.

## Architecture & Security Boundaries

- Keep `src/engine/` 100% pure, immutable, and DOM-free (Vitest enforces ≥ 90% line and branch coverage).
- Zero runtime npm dependencies — ask before adding any runtime dependency.
- Keep `vite.config.ts` subpath-compatible (`base: './'`) and do not weaken the build-only production `<meta>` CSP without asking.
- Run `npm run typecheck`, `npm run lint`, and `npm test` before committing.
