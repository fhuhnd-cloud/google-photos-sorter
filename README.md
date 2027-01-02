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
| `←` / `→` | Vorheriges / Nächstes Foto |
| `↑` / `↓` | Foto-Stapel (Stack) öffnen bzw. durch Fotos im Stapel navigieren |
| `t` | Aktuelles Foto als **Top-Foto** des Stapels festlegen |
| `r` | Alle anderen Fotos im Stapel löschen (**nur dieses behalten**) |
| `a` | „Zum Album hinzufügen“-Dialog öffnen (mit `↑`/`↓` wählen, `Enter` bestätigen) |
| `s` | Archivieren (direkt oder über „Weitere Optionen → Archivieren“) |
| `f` | Als Favorit markieren / aus Favoriten entfernen |
| `Entf` / `⌫` | Foto ohne Rückfrage in den Papierkorb verschieben |
| `Leertaste` | Zoom umschalten (Rein- und Rauszoomen; bei Videos Play/Pause nativ) |
| `g` | **Duplikat- & Ähnlichkeits-Filter** öffnen (2 getrennte Kategorien) |
| `Z` / `Strg+Z` | „Rückgängig“-Button im Google-Fotos-Snackbar anklicken |
| `?` | Kompaktes Shortcut-Overlay (HUD) ein- / ausblenden |

> **Hinweis zu `t` / `r` (Foto-Stapel):** Die früheren Tasten `d` / `⇧+D` kollidierten mit Google Fotos’ nativen Tastenkürzeln und wurden durch das freie `t` (Top-Foto) und `r` (Nur dieses behalten, Rest löschen — `⇧+R` bleibt für natives Drehen frei) ersetzt.

> **Hinweis zu `a` (Zum Album hinzufügen):** In jedem geöffneten Album-Dialog oder -Menü (auch manuell geöffnet oder mit eigenem Suchfeld) kannst du direkt mit `↑`/`↓` (bzw. `Pos1`/`Ende`) durch die Einträge navigieren und mit `Enter` bestätigen. Falls Google Fotos kein eigenes Suchfeld anzeigt, blendet die Erweiterung automatisch eine Schnellfilter-Leiste ein.

---

## Duplikat- & Ähnlichkeits-Filter (`g` oder Popup)

Komplett lokal im Browser (per Service Worker `background.js` mit `OffscreenCanvas` — keine externen Server, keine Google Photos API):

1. Öffne die **Rasteransicht** auf `photos.google.com` und drücke `g` (oder klicke im Popup auf **„Duplikate & Ähnliche filtern“**).
2. Wähle den Scan-Bereich (**Gesamte Galerie (Auto-Scroll)** als Standard, **Aktuelle Ansicht** oder ein Limit wie **500 / 2000 / 5000 Fotos**) und starte den Scan. Während des Scrollens werden die Thumbnails direkt parallel gehasht; mit **„Stoppen & auswerten“** kannst du jederzeit abbrechen und alle bis dahin geladenen Fotos sofort gruppieren lassen.
3. **Einmaliger Scan & schneller Abgleich:** Die Scan-Ergebnisse bleiben beim erneuten Öffnen über `g` **und nach dem Neuladen der Seite** lokal im Browser gespeichert (IndexedDB / `chrome.storage.local`). Statt erneut alles zu scannen, kannst du über **„🔄 Aktualisieren“** nur neu hinzugekommene Fotos hashen (und entfernte bereinigen) oder über **„Neu scannen“** einen kompletten Durchlauf starten.
4. **Direkte Auswahl im Filter (`g`) & In Album legen:** Du kannst einzelne Fotos (per Checkbox oder Klick auf das Vorschaubild), ganze Gruppen (**„☑ Gruppe anwählen“**) oder über **„☑ Alle Duplikate anwählen“** direkt im Dialog auswählen. Über die Auswahl-Leiste kannst du sie anschließend gesammelt **in den Papierkorb verschieben** oder **in ein Album legen** (`📁 N ausgewählte in Album`, z. B. zum Sammeln & gemeinsamen Prüfen). Statt das komplette Raster durchzuscrollen, nutzt die Erweiterung ab **v1.8.0** die gespeicherten **Zeitstempel** der gesuchten Fotos: eine kalibrierte Zeitachse mit interpolierter Binärsuche springt gezielt nur zu den passenden Datumsbereichen (automatisch auch bei aufsteigend sortierten Alben; kompletter Raster-Sweep nur noch als Fallback für undatierte Ziele oder unsortierte Ansichten, `Esc` bricht jederzeit ab).
5. **Schnelles Gruppen-Löschen im Raster:** Beim Löschen mehrerer Fotos (Auswahl, Batch oder ganze Gruppe) markiert die Erweiterung zuerst alle Ziel-Kacheln per Checkbox im Raster und verschiebt sie **gemeinsam in einem Schritt** in den Papierkorb (Einzelbild-Fallback nur für Kacheln, die sich im Raster nicht markieren lassen).
6. Ergebnisse erscheinen in **zwei getrennten Tabs** (seitenweise à 60 Gruppen für flüssige Darstellung auch bei hunderten Treffern). Ab **v1.9.0** zeigt jede Fotokarte zusätzlich **Auflösung**, **Dateityp** (z. B. `JPG`, `HEIC`, `PNG`, `DNG`) und **Dateigröße** an — rein lokal nachgeladen und im Scan-Cache gespeichert (Hover zeigt ggf. Dateiname und Megapixel):
   - **Exakt identisch:** Die Erweiterung vergleicht Aufnahmezeitpunkte (DE & EN), markiert automatisch das Foto mit dem **früheren Zeitstempel** als *Behalten* und die späteren Kopien als *Späteres Duplikat*. Über **„Alle späteren Duplikate löschen“** (mit Sicherheits-Rückfrage), pro Gruppe über **„Alle N Fotos der Gruppe löschen“** (ohne Kopie zu behalten, ebenfalls mit Sicherheits-Rückfrage) oder pro Foto kannst du sie in den Papierkorb verschieben — oder mit *Stattdessen behalten* das Original tauschen.
   - **Sehr ähnlich:** Zeigt Serienaufnahmen und fast gleiche Ausschnitte getrennt mit Ähnlichkeits-Prozentwert und einstellbarer Empfindlichkeit (*Streng* / *Standard* / *Locker*). Ab **v1.10.0** werden **Videos** klar mit **`🎬 Video`**-Badge (inkl. Laufzeit, falls im Raster sichtbar) gekennzeichnet statt irreführend als niedrig aufgelöstes `JPG`-Vorschaubild; zugehörige **Standbilder** erscheinen weiterhin als ähnliche Gruppe mit **`🖼 Standbild aus Video`**-Markierung. Ab **v1.12.0** bietet die kombinierbare **Auto-Auswahl (Priorität)** im Tab *Sehr ähnlich* eine feste Rangfolge — alle drei Filter lassen sich einzeln oder zusammen aktivieren:
     1. **`1 Video vor Bild`** *(höchste Priorität)*: Trifft ein Video auf ein Bild, wird immer das Video behalten und das Bild angewählt.
     2. **`2 Höchste Auflösung`**: Bei gleichem Dateityp (z. B. `JPG` vs. `JPG` oder `MP4` vs. `MP4`) gewinnt immer die höchste Auflösung — auch vor dem Zeitstempel.
     3. **`3 Frühester Zeitstempel`**: Bei gleicher Auflösung und gleichem Dateityp gewinnt der früheste Zeitstempel.
     - **Konflikt-Schutz:** Bei unlösbaren Konflikten (z. B. unterschiedliche Dateitypen wie `JPG` vs. `PNG`, fehlende Auflösung/Zeitstempel, Gleichstand oder deaktivierte benötigte Priorität) werden zunächst **alle Dateien der Gruppe behalten** und mit **`⚖️ Konflikt — alle behalten`** markiert.
     - **Vergrößerte Vorschau & Video-Wiedergabe:** Jede Karte bietet über **`🔍`** / **„🔍 Vorschau“** (oder Doppelklick auf das Thumbnail) eine vergrößerte In-Modal-Vorschau (mit `←`/`→` Gruppen-Navigation, `Leertaste` zum Auswählen und `Esc` zum Schließen), ohne die Datei extern öffnen zu müssen. Videos werden ab **v1.12.0** automatisch über die aufgelöste Stream-URL oder authentifiziert über den Service Worker als lokales `blob:`-Video direkt in der Vorschau abgespielt (bei zu großen Videos über 35 MB erscheint ein Hinweis auf **„↗ Extern öffnen“**). Du entscheidest selbst per *Löschen*, *Nur dieses behalten* oder **„Alle N Fotos der Gruppe löschen“** (alle Fotos der Gruppe nach Rückfrage in den Papierkorb).

> **Hinweis zu Medien-Berechtigungen (v1.12.0):** Google Fotos liefert Thumbnails und Videostreams u. a. über `googleusercontent.com`, `usercontent.google.com` (`photos.fife.usercontent.google.com`), `ggpht.com` und `googlevideo.com`. Deshalb sind genau diese vier HTTPS-Domains in `manifest.json` hinterlegt (kein `<all_urls>`). Nach dem Update einmal unter `chrome://extensions` **neu laden** und `photos.google.com` mit `F5` aktualisieren.

---

## Einstellungen im Popup

- **Erweiterung aktiv:** Pausiert oder aktiviert alle Shortcuts mit einem Klick.
- **Duplikate & Ähnliche filtern:** Öffnet das 2-Kategorien-Scanner-Overlay im aktuellen Tab.
- **Lösch-Bestätigung automatisch klicken:** Standardmäßig **aktiv** – überspringt Rückfragen bei `Entf` / `⌫` sowie bei `r` („Dieses Foto behalten, den Rest löschen“). Auf Wunsch im Popup abschaltbar.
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
├── manifest.json       # Manifest V3 Konfiguration (photos.google.com + Google-Bild-CDNs)
├── background.js       # Zustandsloser Service Worker für lokales Bild-Hashing
├── domActions.js       # Zweisprachige SELECTORS, Stapel-/Zoom- & Raster-DOM-Runner
├── duplicateScanner.js # Zeitstempel-Parser (DE/EN) & 2-Kategorien-Clustering
├── content.js          # Capture-Phase keydown-Listener, Badge, Toast, HUD & Duplikat-Dialog
├── overlay.css         # Gekapselte Dark-Mode-Styles (#gpkp-*)
├── popup.html          # Einstellungs-Popup
├── popup.css           # Styles für das Popup
├── popup.js            # Speicher-/Tab-Logik des Popups
├── icons/
│   ├── icon.svg        # Vektor-Quellicon
│   ├── icon-16.png     # 16×16 px Toolbar-Icon
│   ├── icon-48.png     # 48×48 px Erweiterungs-Icon
│   └── icon-128.png    # 128×128 px Store-/Detail-Icon
└── README.md
```
