# 0002. The preview always opens

## Status

Accepted

## Date

2026-12-18 (recorded for 0.1.0)

## Context

Our page is Tinymist's page plus additions ([0001](0001-build-on-tinymists-previewer-interface.md)). If Tinymist
changes its page, or a file of ours is missing, the additions may not work. If `isCompatible()` returns `false`,
Tinymist shows an error and opens no preview at all. A broken preview is worse than a plain one.

## Decision

We will always give Tinymist a page that works. `isCompatible()` always returns `true`. If Tinymist's page lacks an
element our script needs (`typst-container`, `typst-container-main`, `typst-app`) or one of our files in `dist/` is
missing, Tinymist's page is used unchanged and a warning says that the additions are off. In the browser, each page
module starts separately; a module that throws is switched off and removes what it added, and the others go on.
`supportedTargets: ["paged"]` keeps our page out of Tinymist's HTML export target.

## Alternatives considered

- Report incompatibility (`isCompatible()` false): Tinymist would open no preview.
- Fail the whole page when one module fails: one bug would remove every addition.

## Consequences

- Users always get a preview; at worst Tinymist's own one with a warning.
- A break can go unnoticed if users ignore the warning; the weekly newest-Tinymist run reports it to us.

## In the code

`src/previewer.ts` (`createPreviewer`, `buildHtml`), `src/choosePage.ts`, `src/pageBuilder.ts` (`REQUIRED`),
`page/index.ts` (`start`), `test/vscode/suite/changedPage.ts`, `test/vscode/suite/htmlTarget.ts`.
