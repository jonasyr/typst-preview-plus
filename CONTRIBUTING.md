# Contributing

Contributions are welcome, and you do not need to be a Typst or VS Code expert to make one:

- **Bug reports:** the issue form asks for the versions of VS Code, Tinymist and the extension. A small invented Typst file that shows the problem helps most.
- **Ideas:** open a feature request and describe what you want to do, not only the button you have in mind.
- **Translations:** the German ones show what a language needs: `package.nls.de.json` for settings and commands, `l10n/bundle.l10n.de.json` for everything else. A new language is a copy of both with its language code in the name and every text translated. `test/unit/l10n.test.ts` checks for German that no text is missing; add the new language there the same way. `README.de.md` mirrors `README.md`; change both together.
- **Pull requests:** small fixes are welcome directly. For a bigger change, please open an issue first, so that nobody writes code that goes another way than the project. Every pull request runs the checks below in CI (see [Checks](#checks) for what runs where).

How the extension works: [docs/architecture.md](docs/architecture.md). Why it is built that way: [docs/adr/](docs/adr/README.md).

## Setup

You need Node.js 24 and VS Code with the Tinymist extension.

```sh
npm ci
npm run build        # bundles dist/extension.js, dist/page.js and dist/page.css
npm run watch        # the same, on every change
```

Press F5 in VS Code with this folder open: the launch configuration *Run Extension* (`.vscode/launch.json`) builds with `npm run build` and starts an Extension Development Host. Or build a package with `npm run package` and install the `.vsix` (this local package is not marked as a pre-release; the release workflow's is).

## Checks

| Command | What it does |
|---|---|
| `npm run check` | Type check (`tsc`) and lint (ESLint). Run it before every commit. |
| `npm run test:unit` | Unit tests (Vitest) of the pure modules. |
| `TINYMIST_BIN=/path/to/tinymist npm run test:page` | Playwright tests of the preview page against a real Tinymist 0.15 or newer. The binary is in the Tinymist extension folder (`out/tinymist`) or on the [releases page](https://github.com/Myriad-Dreamin/tinymist/releases). Needs `npx playwright install chromium` once. |
| `npm run test:vscode` | Tests in a real VS Code with Tinymist, in a temporary folder; they touch neither your VS Code nor its settings. VS Code is downloaded once and cached in `.vscode-test/`; Tinymist is installed into the temporary folder on every run. `VSCODE_VERSION` (default `stable`) and `TINYMIST_VERSION` (default: newest) choose the versions; `SUITE` runs one suite: `page`, `opening`, `reading`, `paths`, `changedPage`, `otherPreviewer` or `htmlTarget`. |

`test:vscode` needs a display. On a Linux desktop it opens windows and takes the focus; `test/vscode/hidden-display.sh npm run test:vscode` runs it on an invisible display instead (needs `sway` and `wtype`). On a CI server use `xvfb-run -a npm run test:vscode`.

What CI runs (`.github/workflows/ci.yml`):

- On Linux: `npm run check`, `npm run test:unit`, the build and `npm run package`; the page tests against Tinymist v0.15.14 (`TINYMIST_PAGE_TESTS`).
- The VS Code tests on Linux, Windows and macOS with the stable VS Code and the newest Tinymist, and on Linux with the oldest supported versions (VS Code 1.97.0, Tinymist 0.15.0). The macOS job reports its result but does not block a release until [issue #1](https://github.com/jonasyr/typst-preview-plus/issues/1) is solved.
- Weekly (`.github/workflows/tinymist-latest.yml`): the VS Code tests against the newest Tinymist and VS Code; a failure opens an issue, or comments on the open one.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/): `type(scope): subject`, for example `fix(zoom): keep the spot after a redraw`. Types in use: `feat`, `fix`, `docs`, `test`, `ci`, `chore`, `refactor`. Write the subject in English, in the imperative, without a full stop. Add a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md) for changes that users notice.

## Releases

The release workflow (`.github/workflows/release.yml`) runs on a tag `vX.Y.Z`: it runs the checks, packages the extension in a job without publishing rights, then publishes the same package to the Visual Studio Marketplace and Open VSX and creates the GitHub release with the section of the version from `CHANGELOG.md` as its notes. It uses trusted publishing, so no tokens are stored in the repository. A release that failed half-way can be run again: a version that is already in a registry is skipped. The one-time setup, for a fork that publishes under its own name: [docs/how-to/set-up-publishing.md](docs/how-to/set-up-publishing.md).

For every release:

1. Set `version` in `package.json` (and `npm install` to update `package-lock.json`).
2. In `CHANGELOG.md`, rename `## [Unreleased]` to the version and date, for example `## [0.2.0] - 2027-01-15`, and start a new empty `## [Unreleased]` above it. Everything under the version heading goes into the release notes as it is.
3. Commit, then push a tag that matches the version: `git tag v0.2.0 && git push origin v0.2.0`.

Every release is published as a pre-release: `release.yml` passes `--pre-release` to `vsce package`, `vsce publish` and `ovsx publish`, and `--prerelease` to `gh release create`. For 1.0.0, remove these four flags in the same commit as the version change.

## Text

Say "Typst" with a capital T. Do not use the Typst logo or the letter "t" as a logo (see the [Typst brand rules](https://typst.app/legal/brand/)).
