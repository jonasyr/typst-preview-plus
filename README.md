# Typst Preview Plus

[Deutsch](README.de.md)

Typst Preview Plus gives the [Tinymist](https://github.com/Myriad-Dreamin/tinymist) preview for Typst documents a nicer page: a reading mode, a bar with page number and zoom, a magnifier and Ctrl+click (Cmd+click on macOS) to jump to the source. Tinymist still does everything else (compiling, syncing, the preview server), so you keep its updates and its behaviour.

![Typst Preview Plus: the preview next to the text, zoom, reading mode, magnifier, Ctrl highlight](images/demo.gif)

> Unofficial. This extension is not made by or endorsed by the Typst team or by Tinymist. It is also not the old "Typst Preview" extension (`mgt19937.typst-preview`), which Tinymist replaced; it only builds on Tinymist.

## Requirements

- [Tinymist](https://marketplace.visualstudio.com/items?itemName=myriad-dreamin.tinymist) 0.15.0 or newer (installed automatically as a dependency)
- VS Code 1.97.0 or newer

Tested on Linux and Windows in CI; macOS runs in CI with a known issue ([issue #1](https://github.com/jonasyr/typst-preview-plus/issues/1)).

## Features

- **Reading mode.** The preview alone over the whole window (VS Code's Zen Mode), then back to the text in the same layout as before.
- **Bar.** Page number, zoom and the fit buttons *Page* and *Width* at the bottom of the preview. It appears when you move the mouse and fades out.
- **Zoom.** With the mouse wheel, the keyboard or the bar.
- **Magnifier.** Magnifies the spot under the mouse while you hold the left mouse button on the page.
- **Jump to the source.** Ctrl+click (Cmd+click on macOS) on text in the preview jumps to the place in the source; the text is highlighted while Ctrl (Cmd) is held.
- **Automatic opening.** Optionally opens the preview next to a Typst file when you open it, for all files or only for files with given names. Off by default.
- **English and German**, following VS Code's display language.
- No telemetry, no network access. The built preview page is kept in VS Code's storage for this extension; copies not used for 30 days are removed.

## Settings

Settings marked with a star apply after you reload the window (VS Code offers to do that), because Tinymist keeps the preview page it was given.

| Setting | Default | Meaning |
|---|---|---|
| `typstPreviewPlus.openAutomatically` | `off` | When to open the preview by itself: `off`, `all` (every `.typ` file you open) or `pattern` (only files matching the two settings below). Only local files in a text tab of their own (not a diff); a preview you close stays closed until you open the file again. |
| `typstPreviewPlus.openPattern.files` | `["main.typ"]` | File names that open the preview when `openAutomatically` is `pattern`: exact names, case-sensitive, without folders or wildcards. |
| `typstPreviewPlus.openPattern.firstLine` | empty | Optional. The preview only opens when the first line of the file starts with this text; empty means any first line. |
| `typstPreviewPlus.bar` * | `onMovement` | The bar: `onMovement` (appears on movement, scrolling and zooming), `always` or `off` (Ctrl+wheel zoom still works). |
| `typstPreviewPlus.fit` * | `auto` | The size the preview starts with: `auto` (whole page in a wide window such as reading mode, otherwise the width), `page` or `width`. |
| `typstPreviewPlus.jump` * | `ctrlClick` | Jump from the preview to the source: `ctrlClick`, `click` (every click, Tinymist's behaviour) or `off`. Links always only lead to their target. |
| `typstPreviewPlus.magnifier` * | `true` | The magnifier button in the bar and the key Z. |
| `typstPreviewPlus.magnifierZoom` * | `2.5` | Magnification of the magnifier, 1.5 to 8. |

## Keys

| Key | Action |
|---|---|
| Shift+F11 | Reading mode on (in a Typst text or in the preview); off again when it is on. Not while debugging, where Shift+F11 is Step Out |
| Esc | Leave reading mode (while the preview has the focus); with the magnifier on, Esc first switches it off |
| Ctrl/Cmd + mouse wheel, Ctrl/Cmd with + and - | Zoom |
| Z | Magnifier on or off; then hold the left mouse button on the page |
| Left/Right arrow, Page Up/Page Down | Previous or next page, while the whole page is shown |
| Ctrl+click (Cmd+click on macOS) | Jump to the source |

The commands *Typst Preview Plus: Reading Mode (Fullscreen Preview)* and *Stop Reading Mode* are also in the command palette and the editor title bar, so you can bind other keys to `typstPreviewPlus.read` and `typstPreviewPlus.stopReading`.

## Going back to Tinymist's own preview

Set `tinymist.previewer` to `myriad-dreamin.tinymist`, or uninstall the extension. If Tinymist changes its page so that ours no longer fits, the preview still opens, with Tinymist's own page and a warning that an update of Typst Preview Plus may help.

## Known limits

- Remote windows (SSH, WSL, containers) are untested.
- In Restricted Mode (a folder you have not trusted) Tinymist uses its own preview page, without the additions of this extension.
- With `tinymist.exportTarget` set to `html`, Tinymist uses its own preview page too, and may say so in a warning: this extension only adds to the paged preview.
- With automatic opening, a click into a just-opened preview within 2 seconds may bounce back to the text once.
- A centred layout that you switched on before reading mode is off afterwards.
- Very frequent edits right after zooming can make scrolling snap back; that is Tinymist's own scroll anchor.
- Speed on weak computers is untested.
- On macOS, a preview that reading mode opens itself may need one click before keys such as Esc reach it. This shows on GitHub's Mac test machines; whether it happens on a real Mac is open ([issue #1](https://github.com/jonasyr/typst-preview-plus/issues/1)).

## Contributing

Contributions are welcome: bug reports, ideas, translations and pull requests. A small fix can go straight into a pull request; for a bigger change, please open an issue first so we can agree on the approach. [CONTRIBUTING.md](CONTRIBUTING.md) explains the setup, the tests and the conventions.

## More

[Changelog](CHANGELOG.md) · [How it works](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · MIT license
