# Contributing

Contributions are welcome, and you do not need to be a Typst or VS Code expert to make one:

- **Bug reports:** the issue form asks for the versions of VS Code, Tinymist and the extension. A small invented Typst file that shows the problem helps most.
- **Ideas:** open a feature request and describe what you want to do, not only the button you have in mind.
- **Translations:** the German ones show what a language needs: `package.nls.de.json` for settings and commands, `l10n/bundle.l10n.de.json` for everything else. A new language is a copy of both with its language code in the name and every text translated. `test/unit/l10n.test.ts` checks for German that no text is missing; add the new language there the same way.
- **Pull requests:** small fixes are welcome directly. For a bigger change, please open an issue first, so that nobody writes code that goes another way than the project. Every pull request runs the checks below on Linux, Windows and macOS.

How the extension works: [docs/architecture.md](docs/architecture.md).

## Setup

You need Node.js 24 and VS Code with the Tinymist extension.

```sh
npm ci
npm run build        # bundles dist/extension.js, dist/page.js and dist/page.css
npm run watch        # the same, on every change
```

Press F5 in VS Code with this folder open to start an Extension Development Host, or build a package with `npm run package` and install the `.vsix`.

## Checks

| Command | What it does |
|---|---|
| `npm run check` | Type check (`tsc`) and lint (ESLint). Run it before every commit. |
| `npm run test:unit` | Unit tests (Vitest) of the pure modules. |
| `TINYMIST_BIN=/path/to/tinymist npm run test:page` | Playwright tests of the preview page against a real Tinymist 0.15 or newer. The binary is in the Tinymist extension folder (`out/tinymist`) or on the [releases page](https://github.com/Myriad-Dreamin/tinymist/releases). Needs `npx playwright install chromium` once. |
| `npm run test:vscode` | Tests in a real VS Code with Tinymist, in a temporary folder; they touch neither your VS Code nor its settings. Downloads VS Code and Tinymist on first use. `VSCODE_VERSION`, `TINYMIST_VERSION` and `SUITE` (one suite) choose what runs. |

`test:vscode` needs a display. On a Linux desktop it opens windows and takes the focus; `test/vscode/hidden-display.sh npm run test:vscode` runs it on an invisible display instead (needs `sway` and `wtype`). On a CI server use `xvfb-run -a npm run test:vscode`.

CI runs all of this on Linux, Windows and macOS, and against the oldest supported VS Code and Tinymist (see `.github/workflows/ci.yml`). The macOS job reports its result but does not block a release until [issue #1](https://github.com/jonasyr/typst-preview-plus/issues/1) is solved.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/): `type(scope): subject`, for example `fix(zoom): keep the spot after a redraw`. Types in use: `feat`, `fix`, `docs`, `test`, `ci`, `chore`, `refactor`. Write the subject in English, in the imperative, without a full stop. Add a line to [CHANGELOG.md](CHANGELOG.md) for changes that users notice.

## Releases

The release workflow (`.github/workflows/release.yml`) runs on a tag `vX.Y.Z`: it runs the checks, packages the extension in a job without publishing rights, then publishes the same package to the Visual Studio Marketplace and Open VSX and creates the GitHub release with the section of the version from `CHANGELOG.md` as its notes. It uses trusted publishing, so no tokens are stored in the repository. A release that failed half-way can be run again: a version that is already in a registry is skipped.

This was set up once for `jonasyr/typst-preview-plus` and needs nothing more. A fork that publishes under its own name repeats it:

1. In the repository settings on GitHub, create the environment `publish` (Settings, Environments). The publish job runs in it, and trusted publishing is tied to its name. Adding yourself as a required reviewer makes every release wait for your approval.
2. Visual Studio Marketplace: create a publisher (the `publisher` in `package.json`) in the [publisher management page](https://marketplace.visualstudio.com/manage). There, open the publisher, choose **Trusted Publishing**, **Create**, and enter the repository owner, the repository, workflow `release.yml` and environment `publish`.
3. Open VSX, which accepts trusted publishing only for an extension that already has a version:
   1. Sign in at [open-vsx.org](https://open-vsx.org) with GitHub. Create an [Eclipse account](https://accounts.eclipse.org) with email and password, link GitHub to it under Linked Accounts, then on the Open VSX profile page **Log in with Eclipse** and agree to the publisher agreement.
   2. Create the namespace with **+** next to Namespaces in the Open VSX settings. If the same name is a Marketplace publisher, its extensions stay inactive until you **Claim Ownership** (a public issue at `EclipseFdn/open-vsx.org`; option 1, the publisher's extension names a repository you own).
   3. Create an [access token](https://open-vsx.org/user-settings/tokens) restricted to the namespace and to publishing, and store it as the secret `OVSX_PAT` of the environment `publish`. The release workflow publishes with it while it exists.
   4. After the first release: on the extension's page in the Open VSX settings, add a trusted publisher (GitHub) with the repository owner, the repository, workflow `release.yml` and environment `publish`. Then delete the secret and the token; later releases use trusted publishing.

For every release:

1. Set `version` in `package.json` (and `npm install` to update `package-lock.json`).
2. In `CHANGELOG.md`, change the heading of the version from `unreleased` to the date, for example `## [0.1.0] - 2027-01-15`. Everything under the heading goes into the release notes as it is.
3. Commit, then push a tag that matches the version: `git tag v0.1.0 && git push origin v0.1.0`.

## Text

Say "Typst" with a capital T. Do not use the Typst logo or the letter "t" as a logo (see the [Typst brand rules](https://typst.app/legal/brand/)).
