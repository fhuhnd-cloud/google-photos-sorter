# Google Photos Keyboard Pro

Eine schlanke **Chrome-Erweiterung (Manifest V3)** für ultraschnelles Aussortieren direkt in der Web-App `https://photos.google.com/*` – komplett ohne Maus, ohne externe Server und ohne Google Photos API.

## Features

- **100 % lokal im Browser:** Reine DOM-Steuerung über semantische Attribute (`aria-label`, `data-tooltip`, `role`, `title`) statt fragiler, obfuskierter CSS-Klassen.
- **Zweisprachig (DE & EN):** Funktioniert sowohl auf deutschen als auch auf englischen Google-Fotos-Oberflächen (inkl. US/UK-Labels wie *Move to trash* / *Move to bin*).
- **Eingabefeld-Schutz:** Alle Shortcuts pausieren automatisch, sobald der Fokus in einem `<input>`, `<textarea>`, `<select>`, `[contenteditable]` oder einer Suchbox liegt.
- **Zuverlässige mehrstufige Aktionen:** Ein `MutationObserver`-basierter DOM-Action-Runner (`domActions.js`) wartet gezielt auf Menüs, Dialoge und Snackbars statt blind mit `setTimeout` zu raten.
- **Minimalistisches Dark-Mode-HUD:** Abschaltbares Status-Badge unten rechts (`Keyboard Pro: AN`), dezente Toast-Benachrichtigungen in der unteren Mitte sowie eine einblendbare Shortcut-Übersicht (`?`).
- **Einstellungs-Popup:** Pause/Aktiv-Schalter, optionale automatische Löschbestätigung, wählbarer Top-Foto-Modus und integrierter Debug-Modus.

---

## Installation in Chrome (Entpackte Erweiterung)

1. Öffne in Google Chrome die Adresse `chrome://extensions`.
2. Aktiviere oben rechts den Schalter **Entwicklermodus**.
3. Klicke oben links auf **Entpackte Erweiterung laden**.
4. Wähle diesen Projektordner aus (der Ordner, in dem `manifest.json` liegt).
5. Öffne bzw. lade deinen Tab `https://photos.google.com/` **einmal neu**, damit das Content Script aktiv wird.
6. Unten rechts erscheint das dezente Status-Badge `Keyboard Pro: AN`. Über das Erweiterungssymbol in der Chrome-Toolbar kannst du das Popup öffnen (am besten anpinnen).

---

## Tastenkürzel

| Taste(n) | Aktion |
| --- | --- |
| `A` / `←` | Vorheriges Foto |
| `D` / `→` | Nächstes Foto |
| `X` / `Entf` / `⌫` | Foto in den Papierkorb verschieben (Rückfrage wird standardmäßig übersprungen) |
| `F` | Als Favorit markieren / aus Favoriten entfernen |
| `E` / `V` | Archivieren (direkt oder über „Weitere Optionen → Archivieren“) |
| `L` / `M` | „Zum Album hinzufügen“-Dialog öffnen (mit `↑`/`↓` wählen, `Enter` bestätigen) |
| `S` / `⇧+S` | Foto-Stapel (Stack) öffnen bzw. vorwärts / rückwärts durchwechseln |
| `T` | Im Stapel als **Top-Foto festlegen** (oder **Nur dieses behalten**, im Popup wählbar) |
| `Z` / `Strg+Z` | „Rückgängig“-Button im Google-Fotos-Snackbar anklicken |
| `Leertaste` | Zoom umschalten (bei Videos wird Play/Pause nativ durchgereicht) |
| `?` | Kompaktes Shortcut-Overlay (HUD) ein- / ausblenden |

> **Hinweis zu `L` / `M` (Zum Album hinzufügen):** In jedem geöffneten Album-Dialog oder -Menü (auch manuell geöffnet oder mit eigenem Suchfeld) kannst du direkt mit `↑`/`↓` (bzw. `Pos1`/`Ende`) durch die Einträge navigieren und mit `Enter` bestätigen. Falls Google Fotos kein eigenes Suchfeld anzeigt, blendet die Erweiterung automatisch eine Schnellfilter-Leiste ein.

---

## Einstellungen im Popup

- **Erweiterung aktiv:** Pausiert oder aktiviert alle Shortcuts mit einem Klick.
- **Lösch-Bestätigung automatisch klicken:** Standardmäßig **aktiv** – überspringt die Rückfrage „In Papierkorb verschieben“ bei `X` / `Entf` / `⌫` (und bei `T` im Modus „Nur dieses behalten“ ebenfalls). Auf Wunsch im Popup abschaltbar.
- **Taste `T` im Foto-Stapel:** Wähle zwischen:
  - *Als Top-Foto festlegen* (markiert nur das Favoritenbild im Stapel),
  - *Nur dieses behalten* (räumt die übrigen Fotos im Stapel auf).
- **Status-Badge unten rechts anzeigen:** Blendet das kleine `Keyboard Pro: AN`-Badge auf Wunsch aus.
- **Debug-Modus (DevTools-Konsole):** Protokolliert Aktionen und automatisch gefundene `aria-label`s, sobald eine Aktion fehlschlägt.

---

## Geänderte `aria-label`s selbst anpassen (Debug-Modus)

Falls Google Fotos nach einem Update ein Button-Label umbenennt:

1. Öffne ein Foto auf `photos.google.com` (bei Bedarf auch das Drei-Punkte-Menü oder einen Stapel).
2. Öffne die **Chrome DevTools** (`F12` oder `Strg+Umschalt+I`) und wechsle in den Tab **Konsole**.
3. Klicke auf das Erweiterungssymbol in Chrome, aktiviere den **Debug-Modus** und klicke auf **Labels im Tab scannen**.
4. In der Konsole erscheint eine übersichtliche Tabelle (`[Keyboard Pro DEBUG]`) mit den Spalten `container`, `tag`, `role`, `aria-label`, `data-tooltip`, `title` und `text`.
5. Öffne `domActions.js` und ergänze das neue Label oben im Objekt `SELECTORS` in der passenden Liste `labels`, z. B.:

```js
archiveBtn: {
  labels: [
    'Archivieren',
    'Neues Google-Label hier eintragen',
    'Archive',
  ],
  // ...
},
```

6. Speichere `domActions.js`, klicke unter `chrome://extensions` bei **Google Photos Keyboard Pro** auf das **Neu laden**-Symbol und aktualisiere den Google-Fotos-Tab (`F5`).

---

## Ordnerstruktur

```text
.
├── manifest.json     # Manifest V3 Konfiguration (nur photos.google.com)
├── domActions.js     # Zweisprachige SELECTORS & MutationObserver DOM-Action-Runner
├── content.js        # Capture-Phase keydown-Listener, Badge, Toast & HUD
├── overlay.css       # Gekapselte Dark-Mode-Styles (#gpkp-*)
├── popup.html        # Einstellungs-Popup
├── popup.css         # Styles für das Popup
├── popup.js          # Speicher-/Tab-Logik des Popups
├── icons/
│   ├── icon.svg      # Vektor-Quellicon
│   ├── icon-16.png   # 16×16 px Toolbar-Icon
│   ├── icon-48.png   # 48×48 px Erweiterungs-Icon
│   └── icon-128.png  # 128×128 px Store-/Detail-Icon
└── README.md
```
