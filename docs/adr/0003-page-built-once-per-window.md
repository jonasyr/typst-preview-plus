# 0003. Build the page once per window; page settings need a reload

## Status

Accepted

## Date

2026-12-18 (recorded for 0.1.0)

## Context

Tinymist asks for the previewer several times when it starts and keeps the page it was given for as long as the
window lives. Several windows, with different settings or Tinymist versions, may run at once, and Tinymist reads the
page from a file path.

## Decision

We will build the page once per window, with the settings of that moment, and write it to the extension's global
storage as `preview-<hash of the content>.html`, via a draft file and a rename. Pages unused for 30 days are removed.
When a page setting (`bar`, `fit`, `jump`, `magnifier`, `magnifierZoom`) changes, the extension offers to reload the
window.

## Alternatives considered

- Rebuilding the page on every settings change: Tinymist would not pick it up without a reload anyway.
- One fixed file name: windows with other settings would overwrite each other's page.

## Consequences

- Windows never overwrite each other's page, and nobody reads half a file.
- Page settings apply only after a reload; README marks them with a star.
- Files accumulate in global storage until they are 30 days unused.

## In the code

`src/previewer.ts` (`createPreviewer`, `offerReload`), `src/pageFile.ts` (`publishPage`, `tidy`),
`src/settings.ts` (`PAGE_KEYS`).
