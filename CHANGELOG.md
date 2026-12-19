# Changelog

All notable changes are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/); versions before 1.0.0 are published as pre-releases.

## [Unreleased]

### Added

- Ready for the "Reset Zoom" command proposed for Tinymist (Ctrl+0, Cmd+0 on macOS; not yet in a Tinymist release): it brings the page back to the `typstPreviewPlus.fit` setting and keeps the bar's zoom state right.

### Changed

- Clearer setting descriptions: the automatic opening by file name takes exact, case-sensitive names without wildcards, and the magnifier works after Z or its button.

### Fixed

- The German description of the Ctrl+click jump said the source was marked; it is the text under the mouse.

## [0.1.0] - 2026-12-18

First release.

### Added

- A preview page for Tinymist (`tinymist.previewer`) that keeps Tinymist's own page and adds to it; if the page has changed so that ours no longer fits, Tinymist's page opens with a warning.
- Reading mode: Shift+F11 shows the preview alone over the whole window, Esc brings back the text and the layout.
- A bar with page number, zoom and the fit buttons Page and Width.
- Zoom with Ctrl/Cmd + mouse wheel and with Ctrl/Cmd and + or -.
- A magnifier (key Z, hold the mouse button).
- Ctrl+click (Cmd+click on macOS) jumps to the source, with a highlight while Ctrl (Cmd) is held.
- Opening the preview automatically: off, for all Typst files, or for file names and a first line.
- English and German texts.
- Settings for the bar, the fit, the jump, the magnifier and the automatic opening.
