# 0005. Ctrl+click jumps to the source by default; links never jump

## Status

Accepted

## Date

2026-12-18 (recorded for 0.1.0)

## Context

Tinymist jumps to the source on every click in the preview, links included, and colours the text under the mouse to
promise that jump. That gets in the way of selecting text, moving the page and following links.

## Decision

We will make Ctrl+click (Cmd+click on macOS) the default jump (`jump: ctrlClick`) and highlight the text under the
mouse only while Ctrl (Cmd) is held. A link always only goes to its target. Tinymist's behaviour stays available as
`jump: click`, and `off` turns the jump off.

## Alternatives considered

- Keep Tinymist's click-to-jump as the default: surprising jumps while reading.
- Remove the jump: loses a feature users rely on.

## Consequences

- A plain click selects text or moves the page; the jump needs a modifier.
- The hover colour is removed from Tinymist's stylesheet, which cannot be taken back without a reload.

## In the code

`page/jump.ts`, `page/tinymist.ts` (`removeHoverColour`, `textAt`, `isLink`), `src/settings.ts`,
`test/page/jump.spec.ts`.
