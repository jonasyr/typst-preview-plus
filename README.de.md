# Typst Preview Plus

[English](README.md)

Typst Preview Plus gibt der Vorschau von [Tinymist](https://github.com/Myriad-Dreamin/tinymist) für Typst-Dokumente eine angenehmere Seite: einen Lesemodus, eine Leiste mit Seitenzahl und Zoom, eine Lupe und Strg+Klick (Cmd+Klick unter macOS) zum Sprung in den Quelltext. Alles andere (Kompilieren, Abgleich, Vorschau-Server) erledigt weiter Tinymist; dessen Updates und Verhalten bleiben also erhalten.

![Typst Preview Plus: Vorschau neben dem Text, Zoom, Lesemodus, Lupe, Strg-Hervorhebung](images/demo.gif)

> Inoffiziell. Diese Erweiterung stammt nicht vom Typst-Team oder von Tinymist und wird von ihnen nicht empfohlen. Sie ist auch nicht die alte Erweiterung „Typst Preview“ (`mgt19937.typst-preview`), die Tinymist abgelöst hat; sie baut nur auf Tinymist auf.

## Voraussetzungen

- [Tinymist](https://marketplace.visualstudio.com/items?itemName=myriad-dreamin.tinymist) ab Version 0.15.0 (wird als Abhängigkeit automatisch installiert)
- VS Code ab Version 1.97.0

Getestet unter Linux. Windows und macOS sind in der CI eingerichtet, aber noch nicht erprobt.

## Funktionen

- **Lesemodus.** Umschalt+F11 zeigt die Vorschau allein über das ganze Fenster (Zen-Modus von VS Code); Esc oder Umschalt+F11 bringt den Text im vorherigen Layout zurück.
- **Leiste.** Seitenzahl, Zoom und die Anpassungen *Seite* (ganze Seite) und *Breite* am unteren Rand der Vorschau. Sie erscheint bei Mausbewegung und blendet sich wieder aus.
- **Zoom.** Strg (Cmd unter macOS) + Mausrad, Strg/Cmd mit + und - oder über die Leiste.
- **Lupe.** Z drücken (oder die Schaltfläche in der Leiste), dann die linke Maustaste auf der Seite gedrückt halten: Die Stelle unter der Maus wird vergrößert.
- **Sprung in den Quelltext.** Strg+Klick (Cmd+Klick unter macOS) auf Text in der Vorschau springt an die Stelle im Quelltext; solange Strg (Cmd) gehalten wird, ist der Text markiert. (Mit `jump` auf `click` springt jeder Klick: das ist das eigene Verhalten von Tinymist.)
- **Automatisches Öffnen.** Öffnet auf Wunsch die Vorschau zusammen mit einer Typst-Datei, für alle Dateien oder nur für Dateien, die zu einem Muster passen. Standardmäßig aus.
- **Englisch und Deutsch**, passend zur Anzeigesprache von VS Code.
- Keine Telemetrie, kein Netzwerkzugriff.

## Einstellungen

Einstellungen mit Stern gelten erst nach einem Neuladen des Fensters (VS Code bietet es an), weil Tinymist die Vorschauseite behält, die es einmal bekommen hat.

| Einstellung | Standard | Bedeutung |
|---|---|---|
| `typstPreviewPlus.openAutomatically` | `off` | Wann die Vorschau von selbst öffnet: `off`, `all` (jede geöffnete `.typ`-Datei) oder `pattern` (nur Dateien, die zu den beiden folgenden Einstellungen passen). |
| `typstPreviewPlus.openPattern.files` | `["main.typ"]` | Dateinamen, die die Vorschau öffnen, wenn `openAutomatically` auf `pattern` steht. |
| `typstPreviewPlus.openPattern.firstLine` | leer | Optional. Die Vorschau öffnet nur, wenn die erste Zeile der Datei mit diesem Text beginnt; leer heißt: beliebige erste Zeile. |
| `typstPreviewPlus.bar` * | `onMovement` | Die Leiste: `onMovement` (erscheint bei Bewegung, Scrollen und Zoomen), `always` oder `off` (Zoomen mit Strg+Mausrad geht weiter). |
| `typstPreviewPlus.fit` * | `auto` | Größe, mit der die Vorschau startet: `auto` (ganze Seite in einem breiten Fenster wie dem Lesemodus, sonst die Breite), `page` oder `width`. |
| `typstPreviewPlus.jump` * | `ctrlClick` | Sprung aus der Vorschau in den Quelltext: `ctrlClick`, `click` (jeder Klick, Verhalten von Tinymist) oder `off`. Links führen immer nur zu ihrem Ziel. |
| `typstPreviewPlus.magnifier` * | `true` | Lupen-Schaltfläche in der Leiste und die Taste Z. |
| `typstPreviewPlus.magnifierZoom` * | `2.5` | Vergrößerung der Lupe, 1,5 bis 8. |

## Tasten

| Taste | Aktion |
|---|---|
| Umschalt+F11 | Lesemodus an (in einem Typst-Text oder in der Vorschau); ist er an, wieder aus |
| Esc | Lesemodus verlassen (solange die Vorschau den Fokus hat) |
| Strg/Cmd + Mausrad, Strg/Cmd mit + und - | Zoom |
| Z | Lupe an oder aus; dann die linke Maustaste auf der Seite gedrückt halten |
| Strg+Klick (Cmd+Klick unter macOS) | Sprung in den Quelltext |

Die Befehle *Typst Preview Plus: Reading Mode (Fullscreen Preview)* und *Stop Reading Mode* stehen auch in der Befehlspalette und in der Titelleiste des Editors; `typstPreviewPlus.read` und `typstPreviewPlus.stopReading` lassen sich auch auf andere Tasten legen.

## Zurück zur Vorschau von Tinymist

`tinymist.previewer` auf `myriad-dreamin.tinymist` setzen oder die Erweiterung deinstallieren. Ändert Tinymist seine Seite so, dass unsere nicht mehr passt, öffnet die Vorschau trotzdem: mit der eigenen Seite von Tinymist und einer Warnung, dass ein Update von Typst Preview Plus helfen kann.

## Bekannte Grenzen

- Remote-Fenster (SSH, WSL, Container) sind nicht getestet.
- Im eingeschränkten Modus (ein Ordner, dem nicht vertraut wird) nutzt Tinymist seine eigene Vorschauseite, ohne die Ergänzungen dieser Erweiterung.
- Steht `tinymist.exportTarget` auf `html`, nutzt Tinymist ebenfalls seine eigene Vorschauseite und meldet das mit einer Warnung: Diese Erweiterung ergänzt nur die seitenweise Vorschau.
- Die Seiteneinstellungen gelten erst nach dem Neuladen des Fensters.
- Beim automatischen Öffnen kann ein Klick in eine gerade geöffnete Vorschau innerhalb von 2 Sekunden einmal in den Text zurückspringen.
- Ein zentriertes Layout, das vor dem Lesemodus eingeschaltet war, ist danach aus.
- Sehr häufige Änderungen direkt nach dem Zoomen können das Scrollen zurückspringen lassen; das ist der eigene Scroll-Anker von Tinymist.
- Die Geschwindigkeit auf schwachen Rechnern ist nicht getestet.
- Unter macOS braucht eine Vorschau, die der Lesemodus selbst öffnet, eventuell einen Klick, bevor Tasten wie Esc sie erreichen. Das zeigt sich auf den Mac-Testrechnern von GitHub; ob es auf einem echten Mac auftritt, ist offen ([Issue #1](https://github.com/jonasyr/typst-preview-plus/issues/1)).

## Mitmachen

Beiträge sind willkommen: Fehlermeldungen, Ideen, Übersetzungen und Pull Requests. Eine kleine Korrektur kann direkt als Pull Request kommen; vor einer größeren Änderung bitte zuerst ein Issue öffnen, damit der Weg abgestimmt ist. [CONTRIBUTING.md](CONTRIBUTING.md) (englisch) beschreibt Einrichtung, Tests und Konventionen.

## Mehr

[Changelog](CHANGELOG.md) (englisch) · [Funktionsweise](docs/architecture.md) (englisch) · [Mitmachen](CONTRIBUTING.md) (englisch) · MIT-Lizenz
