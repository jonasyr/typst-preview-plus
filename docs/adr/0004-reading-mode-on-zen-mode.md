# 0004. Reading mode uses VS Code's Zen Mode

## Status

Accepted

## Date

2026-12-18 (recorded for 0.1.0)

## Context

Reading mode should show the preview alone over the whole window and bring back the text and the layout afterwards.
A webview cannot make itself full screen, and VS Code already has a mode that hides everything but the editors.

## Decision

We will build reading mode on Zen Mode: start the preview if needed, remember the editor layout and the active text,
maximize the preview's group, toggle Zen Mode and undo the centred layout that Zen Mode adds. Leaving restores the
layout and shows the text again; a jump to the source or closing the preview also ends reading mode.

## Alternatives considered

- A full-screen webview or a new window of our own: not possible or far heavier, and it would lose VS Code's keys.

## Consequences

- Esc and Shift+F11 work through VS Code keybindings with `inZenMode` conditions.
- A centred layout that was on before reading mode is off afterwards (a known limit).
- On macOS, Zen Mode may enter the system's full screen, where the page can lose the keyboard focus; `page/focus.ts`
  takes it back, and issue #1 tracks the rest.

## In the code

`src/readingMode.ts`, `src/tabs.ts`, `package.json` (`keybindings`, `menus`), `page/focus.ts`,
`test/vscode/suite/reading.ts`.
