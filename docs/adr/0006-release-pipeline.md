# 0006. Tag-driven release with trusted publishing

## Status

Accepted

## Date

2026-12-18 (recorded for 0.1.0)

## Context

The extension is published to the Visual Studio Marketplace and Open VSX. Stored long-lived tokens can leak, and
install scripts of dependencies run during packaging. Open VSX accepts trusted publishing only for an extension that
already has a version. The keyboard focus on GitHub's macOS runners is unreliable (issue #1).

## Decision

We will release from a tag `vX.Y.Z` that must match `version` in `package.json`. The workflow runs the CI checks,
packages once in a job without publishing rights, then publishes that same `.vsix` with trusted publishing (OIDC) to
both registries and creates the GitHub release with the version's CHANGELOG section as notes. Re-runs skip versions
already published. For a first Open VSX release, a token in the environment secret `OVSX_PAT` is used while it exists;
the branch stays in the workflow as the bootstrap for forks. Versions before 1.0.0 are pre-releases; the flag is set in
the workflow. The macOS CI job reports but does not block until issue #1 is solved.

## Alternatives considered

- Tokens for both registries: simpler, but long-lived secrets.
- Packaging in the publishing job: install scripts would run next to the OIDC permission.

## Consequences

- No tokens are stored for this repository; a fork repeats the one-time setup
  ([how-to](../how-to/set-up-publishing.md)).
- 1.0.0 needs a manual change: remove `--pre-release` / `--prerelease` from `release.yml`.
- A macOS regression does not stop a release.

## In the code

`.github/workflows/release.yml`, `.github/workflows/ci.yml` (`advisory`), `CHANGELOG.md`.
