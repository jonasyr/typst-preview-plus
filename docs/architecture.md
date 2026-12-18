# How Typst Preview Plus works

The extension does not draw a preview itself. Tinymist compiles the document, runs the preview server and ships a preview page (HTML, script, style); Typst Preview Plus takes that page and adds to it. This keeps everything Tinymist does and means the extension has to cope with Tinymist changing its page. The decisions behind this design are recorded in [docs/adr/](adr/README.md).

## The previewer interface

The extension sets `tinymist.previewer` to `jonasyr.typst-preview-plus` (a `configurationDefaults` entry in `package.json`). Tinymist then asks the exports of the extension for `providePreviewer()` (`src/extension.ts`), which returns `{ compatibleTinymistVersion: "*", isCompatible, supportedTargets: ["paged"], htmlPath }`: the path of an HTML file that Tinymist serves as the preview page. `isCompatible()` always returns `true`, because at `false` Tinymist shows an error and opens no preview at all. `supportedTargets` keeps the page to the paged preview: with `"tinymist.exportTarget": "html"` Tinymist 0.15 falls back to its own page (it may show a warning of its own) instead of handing our page HTML that it cannot show. See [ADR 0001](adr/0001-build-on-tinymists-previewer-interface.md).

## Building the page

`src/previewer.ts` asks the running Tinymist for its own page (`tinymist.getResources` with `/preview/index.html`), so that it fits whatever Tinymist version is installed. `src/pageBuilder.ts` (pure, no `vscode` import) inserts three things before the last `</body>`: our style, a script that sets `window.typstPreviewPlus` (the settings and the texts, as JSON that cannot end the script element), and our page script. The result is written by `src/pageFile.ts` to the extension's global storage as `preview-<hash of the content>.html`, via a draft file and a rename, so that windows with other settings or another Tinymist never overwrite each other and nobody reads half a file. Pages not used for 30 days are removed (every use renews the time), drafts after one day. The page is built once per window, because Tinymist keeps the page it was given; this is why the page settings need a window reload (`offerReload`; [ADR 0003](adr/0003-page-built-once-per-window.md)).

## The safety net

The preview must always open ([ADR 0002](adr/0002-the-preview-always-opens.md)). `src/choosePage.ts` (pure) tries to build our page and falls back to Tinymist's page unchanged, with a warning, in two cases: the page lacks an element that our script relies on (`typst-container`, `typst-container-main`, `typst-app`; Tinymist changed its page), or one of our files in `dist/` is missing. In the browser, `page/index.ts` starts every module (zoom, bar, magnifier, tools, jump, focus) separately; a module that throws is switched off and removes what it added, and the others go on. Everything that is known about Tinymist's page lives in `page/tinymist.ts`; no other module names its elements.

## The page modules

`page/` is bundled to `dist/page.js` and `dist/page.css` by `esbuild.mjs`. `zoom.ts` owns the size of the page (fit to page or width, or free zoom with the wheel, the buttons or Ctrl/Cmd with + and -; it takes Ctrl/Cmd+wheel and those keys from Tinymist, so that there is one zoom state; beyond the full width it uses Tinymist's own zoom steps); `bar.ts` shows page number, zoom and the fit buttons; `magnifier.ts` is the lens and `tools.ts` the button and the key Z that switch between pointer and magnifier; `jump.ts` turns Tinymist's jump on every click into Ctrl+click (links only lead to their target) and marks the text while Ctrl is held ([ADR 0005](adr/0005-ctrl-click-jump-by-default.md)); `focus.ts` takes the keyboard focus back when VS Code has given it to the preview but the page inside lost it, as happens on macOS when Zen Mode enters the system's full screen ([issue #1](https://github.com/jonasyr/typst-preview-plus/issues/1)).

## Reading mode

`src/readingMode.ts` uses VS Code's own Zen Mode ([ADR 0004](adr/0004-reading-mode-on-zen-mode.md)): it starts the preview if needed, remembers the editor layout and the text that was active, maximizes the preview's group and toggles Zen Mode (undoing the centred layout that Zen Mode adds by default). Leaving restores the layout and shows the text again. A jump to the source (a text tab becoming active) or closing the preview also ends reading mode. `src/tabs.ts` holds what is needed to find, start and wait for preview tabs.

## Automatic opening

`src/autoOpen.ts` opens the preview for a document that was just opened and keeps the focus in the text. `src/shouldOpen.ts` (pure) decides from the settings: `all` for every `.typ` file, `pattern` for exact base names (case-sensitive, no wildcards) plus an optional first line. Only `file:` documents in a text tab of their own (not a diff) open a preview, once per opened document; `src/tabs.ts` remembers which ones, so a preview you close stays closed until the file is opened again.

## Texts

Texts of `package.json` (settings, commands) are in `package.nls.json` (English) and `package.nls.de.json` (German). Texts shown at run time are English `vscode.l10n.t` calls in the code (`src/texts.ts` for the page, `src/previewer.ts` for messages), with German in `l10n/bundle.l10n.de.json`. `test/unit/l10n.test.ts` checks that both sets are complete.

## Tests

Unit tests cover the pure modules. `test/page` runs the page in Chromium against a real Tinymist; `test/vscode` runs real VS Code windows. See [CONTRIBUTING.md](../CONTRIBUTING.md).
