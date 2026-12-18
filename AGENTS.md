# Typst Preview Plus

> Agent entry point. Keep it short: facts live in `docs/`, `README.md` and `CONTRIBUTING.md`; this file maps them.

## Purpose

A VS Code extension that adds a reading mode, a page/zoom bar, a magnifier and Ctrl+click to the source to
Tinymist's Typst preview page, through Tinymist's previewer interface. Public; published on the VS Code Marketplace
and Open VSX. How it works: `docs/architecture.md`.

## Commands (package.json scripts)

| Task | Command |
|---|---|
| Install | `npm ci` |
| Build / watch | `npm run build`, `npm run watch` |
| Type check and lint | `npm run check` |
| Unit tests | `npm run test:unit` |
| Page tests | `TINYMIST_BIN=… npm run test:page` |
| VS Code tests | `npm run test:vscode` (needs a display; opens windows) |
| Package | `npm run package` |

Details, environment variables and CI: `CONTRIBUTING.md#checks`. Releases: `CONTRIBUTING.md#releases`.

## Conventions

- Conventional Commits (`type(scope): subject`, English, imperative); never add AI attribution or `Co-Authored-By`.
- English for code, comments and docs. German texts live in `package.nls.de.json`, `l10n/bundle.l10n.de.json` and
  `README.de.md`: change them together with their English counterpart (`package.nls.json`, the `vscode.l10n.t`
  strings, `README.md`).
- Everything known about Tinymist's page stays in `page/tinymist.ts`; the preview must always open (ADR 0002).
- Pure modules (`src/settings.ts`, `src/pageBuilder.ts`, `src/choosePage.ts`, `src/shouldOpen.ts`, `src/pageFile.ts`)
  must not import `vscode`.
- A user-visible change gets a line under `## [Unreleased]` in `CHANGELOG.md`.

## Map

- `README.md` / `README.de.md` — features, settings, keys, known limits (the Marketplace page)
- `CONTRIBUTING.md` — setup, checks, commits, releases
- `CHANGELOG.md` — history; its version section becomes the GitHub release notes
- `docs/architecture.md` — how the extension works
- `docs/adr/` — decisions (index: `docs/adr/README.md`)
- `docs/how-to/set-up-publishing.md` — one-time store setup for a fork
- `src/` — extension host code; `page/` — code that runs in the preview page; `test/` — unit, page and VS Code tests
