# 0001. Build on Tinymist's previewer interface and add to its page

## Status

Accepted

## Date

2026-12-18 (recorded for 0.1.0)

## Context

Tinymist compiles Typst documents, runs the preview server and ships the preview page (HTML, script, style). It
lets another extension supply the preview page: `tinymist.previewer` names an extension whose exports provide
`providePreviewer()`. Tinymist changes its page between versions, and users want to keep its updates and behaviour.

## Decision

We will not draw a preview ourselves. The extension sets `tinymist.previewer` to itself, asks the running Tinymist
for its own page (`tinymist.getResources` with `/preview/index.html`) and inserts our style, settings and script into
it. Everything we know about Tinymist's page lives in one module, `page/tinymist.ts`.

## Alternatives considered

- A preview of our own (own renderer or server): far more code, and it would lose Tinymist's sync and updates.
- Shipping a fixed copy of Tinymist's page: breaks whenever the installed Tinymist differs.

## Consequences

- Compiling, syncing and the server stay Tinymist's; its fixes reach users without a release of ours.
- We depend on Tinymist's page structure and on its previewer interface; a change there can switch our additions
  off (see [0002](0002-the-preview-always-opens.md)). A weekly CI run against the newest Tinymist watches for this.
- Tinymist is a hard dependency (`extensionDependencies`).

## In the code

`package.json` (`configurationDefaults`, `extensionDependencies`), `src/extension.ts`, `src/previewer.ts`,
`src/pageBuilder.ts`, `page/tinymist.ts`, `.github/workflows/tinymist-latest.yml`.
