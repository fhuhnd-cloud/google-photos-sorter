/**
 * Google Photos Keyboard Pro — DOM-Action-Runner & Element-Targeting (DE & EN)
 *
 * WICHTIG: Google Fotos verwendet obfuskierte, sich regelmäßig ändernde CSS-Klassen.
 * Diese Datei selektiert Elemente deshalb ausschließlich über semantische Attribute
 * (`aria-label`, `data-tooltip`, `title`, `role`) sowie sichtbaren Text in Menüs/Dialogen.
 *
 * Falls Google ein Label ändert:
 * 1. Im Erweiterungs-Popup den „Debug-Modus“ aktivieren (oder „Labels im Tab scannen“ klicken).
 * 2. In den Chrome DevTools (F12 → Konsole) das aktuelle `aria-label` ablesen.
 * 3. Das neue Label unten im Objekt `SELECTORS` in die passende Liste `labels` eintragen.
 * 4. Erweiterung unter `chrome://extensions` neu laden (Reload-Icon) und Google Fotos aktualisieren.
 */
(() => {
  'use strict';

  /**
   * Zentrale, zweisprachige Selektor-Konfiguration (Deutsch & Englisch).
   *
   * Felder pro Eintrag:
   * - `labels`:     Exakte Treffer (Groß-/Kleinschreibung egal) auf `aria-label`, `data-tooltip`, `title` (und bei `matchText: true` auf `textContent`).
   * - `contains`:   Teilstring-Fallbacks (Groß-/Kleinschreibung egal), falls Google Labels mit Zählern/Zusätzen versieht.
   * - `exclude`:    Begriffe, die einen Treffer ausschließen (z. B. „Abbrechen“ / „Cancel“ in Dialogen).
   * - `roles`:      Semantischer CSS-Selektor für Kandidaten (niemals obfuskierte Google-Klassen!).
   * - `matchText`:  Wenn `true`, wird auch getrimmter Textinhalt verglichen (wichtig für Menüpunkte & Dialog-Buttons).
   * - `excludeNav`: Wenn `true`, werden Navigationslinks (`<nav>`, `[role="navigation"]`, `/trash`, `/archive`, `/favorites`) ignoriert.
   */
  const SELECTORS = {
    // Vorheriges Foto (A / Pfeil links) — bewusst OHNE bloßes „Zurück“ / „Back“ (das schließt den Viewer!)
    prevPhoto: {
      labels: [
        'Vorheriges Foto ansehen',
        'Vorheriges Foto',
        'Vorheriges Element',
        'Vorheriges',
        'View previous photo',
        'Previous photo',
        'Previous item',
        'Previous',
      ],
      contains: ['vorheriges foto', 'vorheriges element', 'previous photo', 'previous item'],
      exclude: ['schließen', 'close', 'ansicht beenden', 'exit'],
      roles: 'button, [role="button"], a[role="button"]',
      matchText: false,
      excludeNav: true,
    },

    // Nächstes Foto (D / Pfeil rechts)
    nextPhoto: {
      labels: [
        'Nächstes Foto ansehen',
        'Nächstes Foto',
        'Nächstes Element',
        'Nächstes',
        'View next photo',
        'Next photo',
        'Next item',
        'Next',
      ],
      contains: ['nächstes foto', 'nächstes element', 'next photo', 'next item'],
      exclude: ['weiter zu', 'skip to'],
      roles: 'button, [role="button"], a[role="button"]',
      matchText: false,
      excludeNav: true,
    },

    // Löschen / In Papierkorb verschieben (X / Entf / Backspace)
    deleteBtn: {
      labels: [
        'In Papierkorb verschieben',
        'In den Papierkorb verschieben',
        'In den Papierkorb',
        'In Papierkorb',
        'Auswahl löschen',
        'Element löschen',
        'Elemente löschen',
        'Löschen',
        'Papierkorb',
        'Move to trash',
        'Move to bin',
        'Delete',
        'Trash',
        'Bin',
      ],
      contains: [
        'papierkorb verschieben',
        'in den papierkorb',
        'in papierkorb',
        'move to trash',
        'move to bin',
        'löschen',
        'delete',
      ],
      exclude: [
        'abbrechen',
        'cancel',
        'endgültig',
        'permanently',
        'wiederherstellen',
        'restore',
        'leeren',
        'empty',
        'aus album',
        'remove from album',
        'im papierkorb',
        'papierkorb öffnen',
        'view trash',
        'open trash',
        'aus papierkorb',
        'von gerät',
      ],
      roles: 'button, [role="button"], [role="menuitem"]',
      matchText: true,
      excludeNav: true,
    },

    // Bestätigungsbutton im Lösch-Dialog
    confirmDeleteBtn: {
      labels: [
        'In Papierkorb verschieben',
        'In den Papierkorb verschieben',
        'In Papierkorb',
        'Papierkorb',
        'Löschen',
        'Entfernen',
        'Verschieben',
        'Verstanden',
        'OK',
        'Bestätigen',
        'Zulassen',
        'Move to trash',
        'Move to bin',
        'Trash',
        'Bin',
        'Delete',
        'Remove',
        'Got it',
        'Confirm',
        'Allow',
      ],
      contains: [
        'papierkorb verschieben',
        'in den papierkorb',
        'in papierkorb',
        'move to trash',
        'move to bin',
        'löschen',
        'delete',
      ],
      exclude: [
        'abbrechen',
        'cancel',
        'nicht verschieben',
        'keep',
        'behalten',
        'weitere informationen',
        'mehr erfahren',
        'learn more',
        'hilfe',
        'help',
        'schließen',
        'close',
      ],
      roles: 'button, [role="button"]',
      matchText: true,
      excludeNav: true,
    },

    // Favorit umschalten (F)
    favoriteBtn: {
      labels: [
        'Favorit',
        'Als Favorit markieren',
        'Aus Favoriten entfernen',
        'Favorit entfernen',
        'Zu Favoriten hinzufügen',
        'Favorite',
        'Favourite',
        'Unfavorite',
        'Unfavourite',
        'Add to favorites',
        'Add to favourites',
        'Remove from favorites',
        'Remove from favourites',
      ],
      contains: ['favorit', 'favorite', 'favourite'],
      exclude: ['alle favoriten', 'view favorites', 'favoriten öffnen'],
      roles: 'button, [role="button"], [role="menuitem"]',
      matchText: false,
      excludeNav: true,
    },

    // Drei-Punkte-Menü (Weitere Optionen)
    moreOptionsBtn: {
      labels: [
        'Weitere Optionen',
        'Weitere Aktionen',
        'Mehr Optionen',
        'More options',
        'More actions',
      ],
      contains: ['weitere optionen', 'more options', 'weitere aktionen', 'more actions'],
      exclude: ['stapeloptionen', 'stack options'],
      roles: 'button, [role="button"]',
      matchText: false,
      excludeNav: true,
    },

    // Stapel-Optionsmenü (nur spezifische Stapel-/Thumbnail-Trigger — niemals die obere „Weitere Optionen“-Toolbar!)
    stackOptionsBtn: {
      labels: [
        'Stapeloptionen',
        'Weitere Optionen für Stapel',
        'Stapel verwalten',
        'Optionen für dieses Foto',
        'Miniaturansicht-Menü',
        'Menü für Miniaturansicht',
        'Stack options',
        'More stack options',
        'Manage stack',
        'Thumbnail menu',
        'Photo stack options',
        'Photo options',
      ],
      contains: [
        'stapeloptionen',
        'stack options',
        'stapel verwalten',
        'manage stack',
        'miniaturansicht',
        'thumbnail menu',
        'optionen für dieses foto',
        'photo stack options',
        'photo options',
      ],
      exclude: [],
      roles: 'button, [role="button"]',
      matchText: false,
      excludeNav: true,
    },

    // Archivieren / Aus Archiv entfernen (s)
    archiveBtn: {
      labels: [
        'Archivieren',
        'Ins Archiv verschieben',
        'Aus Archiv entfernen',
        'Aus dem Archiv entfernen',
        'Archive',
        'Move to archive',
        'Unarchive',
        'Remove from archive',
      ],
      contains: ['archivieren', 'ins archiv', 'aus archiv', 'aus dem archiv', 'archive', 'unarchive'],
      exclude: ['archiv öffnen', 'view archive'],
      roles: '[role="menuitem"], [role="option"], button, [role="button"]',
      matchText: true,
      excludeNav: true,
    },

    // Zum Album hinzufügen (a) — Eintrag im Menü oder direkter Button
    addToAlbumBtn: {
      labels: [
        'Zum Album hinzufügen',
        'Zu Album hinzufügen',
        'Zu einem Album hinzufügen',
        'Add to album',
      ],
      contains: ['zum album', 'zu album', 'zu einem album', 'add to album'],
      exclude: ['entfernen', 'remove'],
      roles: '[role="menuitem"], [role="option"], button, [role="button"]',
      matchText: true,
      excludeNav: true,
    },

    // Toolbar-Button „+“ in der Raster-Mehrfachauswahl (Fallback für Album)
    addToToolbarBtn: {
      labels: [
        'Hinzufügen oder erstellen',
        'Hinzufügen',
        'Zu ... hinzufügen',
        'Add to or create',
        'Add to',
      ],
      contains: ['hinzufügen oder erstellen', 'add to or create'],
      exclude: ['favorit', 'favorite', 'album entfernen', 'remove'],
      roles: 'button, [role="button"]',
      matchText: false,
      excludeNav: true,
    },

    // Unterpunkt „Album“ nach Klick auf „Hinzufügen oder erstellen“
    albumMenuChoice: {
      labels: ['Album', 'Geteiltes Album', 'Shared album'],
      contains: [],
      exclude: ['entfernen', 'remove', 'neues album', 'new album'],
      roles: '[role="menuitem"], [role="option"], button, [role="button"]',
      matchText: true,
      excludeNav: true,
    },

    // Foto-Stapel öffnen (↑ / ↓)
    openStackBtn: {
      labels: [
        'Stapel öffnen',
        'Stapel ansehen',
        'Foto-Stapel',
        'Stapel erweitern',
        'Alle Fotos im Stapel ansehen',
        'Stapel',
        'Open stack',
        'View stack',
        'Photo stack',
        'Expand stack',
        'View all photos in stack',
        'Stack',
      ],
      contains: ['im stapel', 'in stack', 'stapel öffnen', 'open stack', 'view stack', 'stapel ansehen'],
      exclude: ['optionen', 'options', 'entfernen', 'remove', 'auflösen', 'unstack'],
      roles: 'button, [role="button"], [role="menuitem"]',
      matchText: true,
      excludeNav: true,
    },

    // Als Top-Foto festlegen (t)
    setTopPickBtn: {
      labels: [
        'Als Top-Foto festlegen',
        'Als Top-Foto auswählen',
        'Top-Foto festlegen',
        'Als beste Aufnahme festlegen',
        'Als Top-Auswahl festlegen',
        'Als Titelbild festlegen',
        'Als Hauptfoto festlegen',
        'Als Deckblatt festlegen',
        'Top-Foto',
        'Set as top pick',
        'Choose as top pick',
        'Select as top pick',
        'Make top pick',
        'Pick as top photo',
        'Set as cover',
        'Top pick',
      ],
      contains: [
        'als top-foto',
        'top-foto festlegen',
        'top-foto',
        'top foto',
        'beste aufnahme',
        'titelbild',
        'hauptfoto festlegen',
        'deckblatt',
        'top pick',
        'set as cover',
      ],
      exclude: ['abbrechen', 'cancel'],
      roles: '[role="menuitem"], [role="option"], button, [role="button"]',
      matchText: true,
      excludeNav: true,
    },

    // Nur dieses Foto behalten / Rest des Stapels löschen (r)
    keepOnlyThisBtn: {
      labels: [
        'Dieses Foto behalten, den Rest löschen',
        'Dieses behalten, den Rest löschen',
        'Dieses Foto behalten und den Rest löschen',
        'Dieses behalten und den Rest löschen',
        'Dieses behalten, Rest löschen',
        'Dieses Foto behalten, Rest löschen',
        'Dieses behalten und Rest löschen',
        'Behalten, Rest löschen',
        'Nur dieses behalten',
        'Nur dieses Foto behalten',
        'Nur diese behalten',
        'Andere löschen',
        'Übrige löschen',
        'Rest löschen',
        'Keep this, delete rest',
        'Keep this, delete the rest',
        'Keep this photo, delete rest',
        'Keep this photo, delete the rest',
        'Keep this and delete rest',
        'Keep 1, delete the rest',
        'Keep only this',
        'Keep only this photo',
        'Keep this photo',
      ],
      contains: [
        'den rest löschen',
        'rest löschen',
        'behalten, den rest',
        'behalten und den rest',
        'behalten, rest',
        'behalten und rest',
        'nur dieses behalten',
        'nur dieses foto behalten',
        'andere löschen',
        'übrige löschen',
        'keep this, delete',
        'keep only this',
        'delete the rest',
        'delete rest',
      ],
      exclude: ['abbrechen', 'cancel'],
      roles: '[role="menuitem"], [role="option"], button, [role="button"]',
      matchText: true,
      excludeNav: true,
    },

    // Bestätigungsbutton für „Nur dieses behalten“ im Dialog
    confirmKeepOnlyThisBtn: {
      labels: [
        'Dieses Foto behalten, den Rest löschen',
        'Dieses behalten, den Rest löschen',
        'Dieses Foto behalten und den Rest löschen',
        'Dieses behalten und den Rest löschen',
        'Nur dieses behalten',
        'Dieses behalten, Rest löschen',
        'In Papierkorb verschieben',
        'In den Papierkorb verschieben',
        'Behalten',
        'Löschen',
        'Keep only this',
        'Keep this, delete rest',
        'Keep this, delete the rest',
        'Keep this photo, delete the rest',
        'Keep 1, delete the rest',
        'Move to trash',
        'Move to bin',
        'Keep',
        'Delete',
      ],
      contains: [
        'nur dieses behalten',
        'behalten, den rest',
        'behalten und den rest',
        'behalten, rest',
        'den rest löschen',
        'keep only this',
        'keep this, delete',
        'delete the rest',
        'papierkorb verschieben',
        'move to trash',
        'move to bin',
      ],
      exclude: ['abbrechen', 'cancel'],
      roles: 'button, [role="button"]',
      matchText: true,
      excludeNav: true,
    },

    // Rückgängig-Button im Google-Fotos-Snackbar unten links (Z / Strg+Z)
    undoBtn: {
      labels: ['Rückgängig', 'Rückgängig machen', 'Undo'],
      contains: ['rückgängig', 'undo'],
      exclude: [],
      roles: 'button, [role="button"], [role="menuitem"]',
      matchText: true,
      excludeNav: true,
    },

    // Heranzoomen (Leertaste — Zoom-In-Button)
    zoomInBtn: {
      labels: [
        'Heranzoomen',
        'Vergrößern',
        'Ansicht vergrößern',
        'Einzoomen',
        'Zoomen',
        'Zoom in',
        'Zoom',
      ],
      contains: ['heranzoomen', 'vergrößern', 'einzoomen', 'zoom in'],
      exclude: ['herauszoomen', 'verkleinern', 'zurücksetzen', 'anpassen', 'zoom out', 'reset', 'fit'],
      roles: 'button, [role="button"]',
      matchText: false,
      excludeNav: true,
    },

    // Herauszoomen / Zoom zurücksetzen (Leertaste — Zoom-Out-Button)
    zoomOutBtn: {
      labels: [
        'Herauszoomen',
        'Verkleinern',
        'Ansicht verkleinern',
        'Auszoomen',
        'Zoom zurücksetzen',
        'An Bildschirm anpassen',
        'An Fenster anpassen',
        'Standardgröße',
        'Zoom out',
        'Reset zoom',
        'Fit to screen',
        'Fit to window',
        'Exit zoom',
        'Original size',
      ],
      contains: [
        'herauszoomen',
        'verkleinern',
        'auszoomen',
        'zoom zurücksetzen',
        'an bildschirm anpassen',
        'an fenster anpassen',
        'zoom out',
        'reset zoom',
        'fit to screen',
        'fit to window',
        'exit zoom',
      ],
      exclude: ['heranzoomen', 'vergrößern', 'einzoomen', 'zoom in'],
      roles: 'button, [role="button"]',
      matchText: false,
      excludeNav: true,
    },
  };

  /** Verfolgt von uns ausgelöste synthetische Events, damit content.js keine Endlosschleife auslöst. */
  const syntheticEvents = new WeakSet();

  /** Merkt sich den zuletzt gewählten Index pro Stapel-Leiste, falls kein aria-selected gesetzt ist. */
  const stackIndexByContainer = new WeakMap();

  /** Merkt sich den Zoom-Zustand pro Foto-URL (setzt sich bei Foto-Wechsel automatisch zurück). */
  let trackedZoomState = { path: '', zoomed: false };

  /**
   * Normalisiert Text für robuste Vergleiche (Trimmen, Whitespace zusammenfassen, lowercase).
   */
  function normalize(value) {
    return String(value || '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  /**
   * Prüft, ob ein Element Teil unseres eigenen Erweiterungs-UI ist.
   */
  function isExtensionElement(el) {
    if (!el || el.nodeType !== 1) return false;
    return Boolean(
      el.closest('#gpkp-status-badge, #gpkp-toast-region, #gpkp-hud-dialog, #gpkp-dup-dialog, #gpkp-album-filter-wrap, [data-gpkp-ui]')
    );
  }

  /**
   * Prüft, ob ein Element in einer Navigationsleiste liegt (z. B. Seitenleiste „Papierkorb“ / „Archiv“).
   */
  function isNavElement(el) {
    if (el.closest('nav, [role="navigation"]')) return true;
    const anchor = el.tagName === 'A' ? el : el.closest('a[href]');
    if (anchor) {
      const href = String(anchor.getAttribute('href') || '').toLowerCase();
      if (
        href.includes('/trash') ||
        href.includes('/bin') ||
        href.includes('/archive') ||
        href.includes('/favorites') ||
        href.includes('/favourites') ||
        href === './' ||
        href === '/'
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Prüft, ob ein Element tatsächlich im DOM aktiv, sichtbar und klickbar ist.
   * WICHTIG: `checkOpacity: false`, weil Google Fotos Toolbar-Buttons bei Maus-Ruhe
   * auf `opacity: 0` ausblendet — sie bleiben aber voll klickbar!
   */
  function isElementUsable(el, { ignoreViewport = false } = {}) {
    if (!el || el.nodeType !== 1 || !el.isConnected) return false;
    if (isExtensionElement(el)) return false;

    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;

    const style = window.getComputedStyle(el);
    if (!style || style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') {
      return false;
    }

    if (typeof el.checkVisibility === 'function') {
      try {
        if (!el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: false })) {
          return false;
        }
      } catch (_) {
        // Fallback auf getComputedStyle + getBoundingClientRect
      }
    }

    const rect = el.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return false;

    if (!ignoreViewport) {
      const vw = window.innerWidth || document.documentElement.clientWidth || 1920;
      const vh = window.innerHeight || document.documentElement.clientHeight || 1080;
      if (rect.right <= -20 || rect.left >= vw + 20 || rect.bottom <= -20 || rect.top >= vh + 20) {
        return false;
      }
    }

    return true;
  }

  /**
   * Liest alle relevanten Label-Quellen eines Elements aus.
   */
  function getElementLabels(el, matchText = false) {
    const attrs = [
      el.getAttribute('aria-label'),
      el.getAttribute('data-tooltip'),
      el.getAttribute('title'),
      el.getAttribute('data-aria-label'),
    ].filter(Boolean);

    if (
      attrs.length === 0 &&
      el.matches?.('button, [role="button"]') &&
      el.parentElement &&
      el.parentElement.querySelectorAll('button, [role="button"]').length <= 1
    ) {
      const parentAttrs = [
        el.parentElement.getAttribute?.('data-tooltip'),
        el.parentElement.getAttribute?.('aria-label'),
        el.parentElement.getAttribute?.('title'),
      ].filter(Boolean);
      attrs.push(...parentAttrs);
    }

    if (matchText) {
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (text && text.length <= 120) {
        attrs.push(text);
      }
    }
    return attrs;
  }

  /**
   * Gibt ein kompaktes lesbares Label eines Elements zurück (für Toasts & Debug-Logs).
   */
  function getPrimaryLabel(el) {
    return (
      el.getAttribute('aria-label') ||
      el.getAttribute('data-tooltip') ||
      el.getAttribute('title') ||
      (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60) ||
      el.tagName.toLowerCase()
    );
  }

  /**
   * Bewertet, wie gut ein Kandidat auf eine Selektor-Spezifikation passt.
   * Rückgabewert > 0 = Treffer; 0 = kein Treffer.
   */
  function scoreCandidate(el, spec, domIndex, totalCount, opts = {}) {
    if (!isElementUsable(el)) return 0;
    if (spec.excludeNav && isNavElement(el)) return 0;

    const rawLabels = getElementLabels(el, spec.matchText);
    if (rawLabels.length === 0) return 0;

    const normLabels = rawLabels.map(normalize);
    const excludeList = (spec.exclude || []).map(normalize);
    if (excludeList.length > 0) {
      for (const lbl of normLabels) {
        if (excludeList.some((ex) => ex && lbl.includes(ex))) {
          return 0;
        }
      }
    }

    let matchScore = 0;
    const exactTargets = (spec.labels || []).map(normalize);
    const containsTargets = (spec.contains || []).map(normalize);

    for (const lbl of normLabels) {
      if (exactTargets.includes(lbl)) {
        matchScore = Math.max(matchScore, 100);
        continue;
      }
      if (exactTargets.some((t) => t && lbl.startsWith(t + ' '))) {
        matchScore = Math.max(matchScore, 80);
        continue;
      }
      if (containsTargets.some((c) => c && lbl.includes(c))) {
        matchScore = Math.max(matchScore, 55);
      }
    }

    if (matchScore === 0) return 0;

    // Bonus für sichtbare Opacity > 0 (z. B. aktiver Overlay-Layer vs. ausgeblendeter Hintergrund)
    const style = window.getComputedStyle(el);
    if (parseFloat(style.opacity || '1') > 0.05) {
      matchScore += 18;
    }

    // Bonus, wenn das Element im Zentrum wirklich obenauf liegt (nicht von einem Overlay verdeckt)
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    if (typeof document.elementsFromPoint === 'function') {
      const stack = document.elementsFromPoint(cx, cy);
      if (stack && stack.length > 0) {
        const top = stack[0];
        if (top === el || el.contains(top) || top.contains(el)) {
          matchScore += 16;
        }
      }
    }

    // Snackbar/Undo-Priorisierung im unteren Bildschirmbereich
    if (opts.preferBottom) {
      const vh = window.innerHeight || document.documentElement.clientHeight || 1080;
      if (rect.top >= vh * 0.55) {
        matchScore += 25;
      }
      if (el.closest('[role="alert"], [role="status"], [aria-live]')) {
        matchScore += 30;
      }
    }

    // Bei Gleichstand bevorzugt Google Fotos den späteren DOM-Knoten (aktiver Viewer/Overlay)
    matchScore += (domIndex / Math.max(1, totalCount)) * 8;

    return matchScore;
  }

  /**
   * Sucht das am besten passende, nutzbare Element für eine Selektor-Spezifikation.
   */
  function findBestElement(spec, opts = {}) {
    const root = opts.root || document;
    const selector = spec.roles || 'button, [role="button"], [role="menuitem"], [role="option"]';
    const candidates = Array.from(root.querySelectorAll(selector));
    let bestEl = null;
    let bestScore = 0;

    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      const score = scoreCandidate(el, spec, i, candidates.length, opts);
      if (score > bestScore) {
        bestScore = score;
        bestEl = el;
      }
    }
    return bestEl;
  }

  /**
   * Berechnet den Mittelpunkt eines Elements, begrenzt auf den sichtbaren Viewport.
   * Wichtig bei stark herangezoomten Bildern, deren Box größer als der Bildschirm ist.
   */
  function getClampedCenter(el) {
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    const rawX = rect.left + rect.width / 2;
    const rawY = rect.top + rect.height / 2;
    const maxX = Math.max(20, vw - 20);
    const maxY = Math.max(20, vh - 20);
    return {
      clientX: Math.min(Math.max(rawX, 20), maxX),
      clientY: Math.min(Math.max(rawY, 20), maxY),
    };
  }

  /**
   * Simuliert einen vollständigen Pointer-/Mausklick inkl. `el.click()`.
   */
  function simulateClick(el, { useClampedCenter = true } = {}) {
    if (!el) return false;
    const { clientX, clientY } = useClampedCenter
      ? getClampedCenter(el)
      : (() => {
          const r = el.getBoundingClientRect();
          return { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
        })();
    const common = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX,
      clientY,
      button: 0,
      buttons: 1,
    };

    try {
      if (typeof PointerEvent === 'function') {
        const pd = new PointerEvent('pointerdown', { ...common, pointerId: 1, pointerType: 'mouse', isPrimary: true });
        syntheticEvents.add(pd);
        el.dispatchEvent(pd);
      }
      const md = new MouseEvent('mousedown', common);
      syntheticEvents.add(md);
      el.dispatchEvent(md);

      if (typeof PointerEvent === 'function') {
        const pu = new PointerEvent('pointerup', { ...common, buttons: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true });
        syntheticEvents.add(pu);
        el.dispatchEvent(pu);
      }
      const mu = new MouseEvent('mouseup', { ...common, buttons: 0 });
      syntheticEvents.add(mu);
      el.dispatchEvent(mu);
    } catch (_) {
      // Fallback: nativer click() reicht in vielen Browser-/Test-Umgebungen aus
    }

    el.click();
    return true;
  }

  /**
   * Simuliert ein Hover über ein Element (z. B. um das Drei-Punkte-Menü auf einem Stapel-Thumbnail einzublenden).
   */
  function simulateHover(el) {
    if (!el) return false;
    const { clientX, clientY } = getClampedCenter(el);
    const common = {
      bubbles: true,
      cancelable: false,
      composed: true,
      view: window,
      clientX,
      clientY,
    };
    try {
      if (typeof PointerEvent === 'function') {
        const pe = new PointerEvent('pointerenter', { ...common, bubbles: false, pointerId: 1, pointerType: 'mouse', isPrimary: true });
        syntheticEvents.add(pe);
        el.dispatchEvent(pe);
        const pm = new PointerEvent('pointermove', { ...common, pointerId: 1, pointerType: 'mouse', isPrimary: true });
        syntheticEvents.add(pm);
        el.dispatchEvent(pm);
      }
      const me = new MouseEvent('mouseenter', { ...common, bubbles: false });
      syntheticEvents.add(me);
      el.dispatchEvent(me);
      const mo = new MouseEvent('mouseover', common);
      syntheticEvents.add(mo);
      el.dispatchEvent(mo);
    } catch (_) {
      // Ignorieren in eingeschränkten Test-Umgebungen
    }
    return true;
  }

  /**
   * Simuliert einen vollständigen Doppelklick (inkl. detail:1 + detail:2 Klick-Sequenz)
   * am sichtbaren Mittelpunkt eines Elements (Zoom-Fallback).
   */
  function simulateDoubleClick(el) {
    if (!el) return false;
    const { clientX, clientY } = getClampedCenter(el);
    const base = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX,
      clientY,
      button: 0,
    };

    try {
      for (const detail of [1, 2]) {
        if (typeof PointerEvent === 'function') {
          const pd = new PointerEvent('pointerdown', { ...base, detail, buttons: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true });
          syntheticEvents.add(pd);
          el.dispatchEvent(pd);
        }
        const md = new MouseEvent('mousedown', { ...base, detail, buttons: 1 });
        syntheticEvents.add(md);
        el.dispatchEvent(md);

        if (typeof PointerEvent === 'function') {
          const pu = new PointerEvent('pointerup', { ...base, detail, buttons: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true });
          syntheticEvents.add(pu);
          el.dispatchEvent(pu);
        }
        const mu = new MouseEvent('mouseup', { ...base, detail, buttons: 0 });
        syntheticEvents.add(mu);
        el.dispatchEvent(mu);

        const ck = new MouseEvent('click', { ...base, detail, buttons: 0 });
        syntheticEvents.add(ck);
        el.dispatchEvent(ck);
      }
    } catch (_) {
      // Fallback direkt zu dblclick
    }

    const ev = new MouseEvent('dblclick', { ...base, detail: 2, buttons: 0 });
    syntheticEvents.add(ev);
    el.dispatchEvent(ev);
    return true;
  }

  /**
   * Sendet ein synthetisches KeyboardEvent und markiert es in `syntheticEvents`,
   * damit unser eigener Capture-Listener es ignoriert.
   */
  function dispatchSyntheticKey(key, code, keyCode, target, mods = {}) {
    const recipient = target || document.activeElement || document.body || document;
    const init = {
      key,
      code,
      keyCode,
      which: keyCode,
      bubbles: true,
      cancelable: true,
      composed: true,
      shiftKey: Boolean(mods.shiftKey),
      ctrlKey: Boolean(mods.ctrlKey),
      altKey: Boolean(mods.altKey),
      metaKey: Boolean(mods.metaKey),
    };
    const kd = new KeyboardEvent('keydown', init);
    syntheticEvents.add(kd);
    recipient.dispatchEvent(kd);

    const ku = new KeyboardEvent('keyup', init);
    syntheticEvents.add(ku);
    recipient.dispatchEvent(ku);
  }

  /**
   * DOM-Action-Runner: Wartet per `MutationObserver` (und `requestAnimationFrame`-Throttling)
   * auf eine beliebige DOM-Bedingung, ohne blindes `setTimeout`-Polling.
   */
  function waitForCondition(predicate, { root = document.body, timeoutMs = 2500, signal, pollMs = 0 } = {}) {
    // 0-ms-Fast-Path: Bedingung sofort prüfen
    const initial = predicate();
    if (initial) {
      return Promise.resolve(initial);
    }

    if (signal?.aborted) {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      let settled = false;
      let rafId = 0;
      let timerId = 0;
      let pollTimerId = 0;
      const observeTarget = root || document.documentElement;

      const finish = (value) => {
        if (settled) return;
        settled = true;
        observer.disconnect();
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (timerId) {
          clearTimeout(timerId);
          timerId = 0;
        }
        if (pollTimerId) {
          clearTimeout(pollTimerId);
          pollTimerId = 0;
        }
        if (signal) {
          signal.removeEventListener('abort', onAbort);
        }
        resolve(value);
      };

      const onAbort = () => finish(null);

      const check = () => {
        rafId = 0;
        if (settled) return;
        try {
          const result = predicate();
          if (result) {
            finish(result);
          }
        } catch (_) {
          // Fehler beim Prüfen ignorieren, bis Timeout erreicht ist
        }
      };

      const scheduleCheck = () => {
        if (settled || rafId) return;
        rafId = requestAnimationFrame(check);
      };

      const schedulePoll = () => {
        if (settled || !pollMs || pollMs <= 0) return;
        pollTimerId = setTimeout(() => {
          pollTimerId = 0;
          check();
          schedulePoll();
        }, pollMs);
      };

      const observer = new MutationObserver(scheduleCheck);
      observer.observe(observeTarget, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          'aria-hidden',
          'aria-label',
          'aria-checked',
          'data-tooltip',
          'style',
          'class',
          'hidden',
          'disabled',
          'aria-disabled',
          'open',
          'aria-selected',
        ],
      });

      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
      }

      schedulePoll();
      timerId = setTimeout(() => finish(null), timeoutMs);
    });
  }

  /**
   * Wartet, bis ein zur Spezifikation passendes, nutzbares Element erscheint.
   */
  function waitForElement(spec, opts = {}) {
    return waitForCondition(() => findBestElement(spec, opts), opts);
  }

  /**
   * Prüft Sichtbarkeit & Klickbarkeit korrekt gemäß CSS-Vererbung:
   * - `visibility` und `pointer-events` können von Kindelementen überschrieben werden
   *   (Google Fotos nutzt z. B. `pointer-events: none` auf Toolbar-Wrappern und `auto` auf Buttons).
   * - `hidden`, `display: none` und `opacity <= minOpacity` gelten für den gesamten Teilbaum.
   */
  function isAncestorChainVisible(el, { minOpacity = 0.05, requirePointerEvents = true } = {}) {
    if (!el || el.nodeType !== 1) return false;
    const selfStyle = window.getComputedStyle(el);
    if (selfStyle) {
      if (selfStyle.display === 'none' || selfStyle.visibility === 'hidden' || selfStyle.visibility === 'collapse') {
        return false;
      }
      if (requirePointerEvents) {
        const selfPe = String(selfStyle.pointerEvents || el.style?.pointerEvents || '').toLowerCase();
        if (selfPe === 'none') {
          return false;
        }
      }
    }

    let cur = el;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (cur.nodeType !== 1) {
        cur = cur.parentElement;
        continue;
      }
      if (cur.hidden) return false;
      const style = cur === el ? selfStyle : window.getComputedStyle(cur);
      if (style) {
        if (style.display === 'none') {
          return false;
        }
        const rawOpacity = style.opacity !== undefined && style.opacity !== '' ? style.opacity : cur.style?.opacity;
        if (rawOpacity !== undefined && rawOpacity !== '') {
          const opacity = parseFloat(rawOpacity);
          if (!Number.isNaN(opacity) && opacity <= minOpacity) {
            return false;
          }
        }
      }
      cur = cur.parentElement;
    }
    return true;
  }

  /**
   * Prüft, ob ein Dialog-Element tatsächlich offen/aktiv ist (unterstützt auch 0×0-Wrapper von Google Wiz/MDC,
   * sofern sichtbare interaktive Elemente darin liegen).
   */
  function isDialogElementOpen(el) {
    if (!el || el.nodeType !== 1 || !el.isConnected) return false;
    if (isExtensionElement(el)) return false;
    if (el.hidden || el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;

    if (!isAncestorChainVisible(el, { minOpacity: 0.05, requirePointerEvents: true })) {
      return false;
    }

    const rect = el.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0) {
      return true;
    }

    // Google Wiz/MDC legt position:fixed-Dialogflächen teils in 0×0-[role="dialog"]-Wrappern ab
    const interactive = el.querySelectorAll('button, [role="button"], input, [role="option"], [role="listitem"], li');
    return Array.from(interactive).some((child) => isElementUsable(child, { ignoreViewport: true }));
  }

  /**
   * Liefert alle aktuell offenen, sichtbaren Google-Fotos-Dialoge (ohne unsere eigenen Dialoge),
   * dedupliziert auf die jeweils äußersten Container.
   */
  function getOpenGoogleDialogs() {
    const raw = Array.from(
      document.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open]')
    ).filter(isDialogElementOpen);
    return raw.filter((el) => !raw.some((other) => other !== el && other.contains(el)));
  }

  /**
   * Prüft, ob aktuell ein Google-Fotos-Modal geöffnet ist.
   */
  function hasOpenGoogleDialog() {
    return getOpenGoogleDialogs().length > 0;
  }

  const CANCEL_TERMS = ['abbrechen', 'cancel'];
  const DIALOG_EXCLUDED_ACTION_TERMS = [
    'abbrechen',
    'cancel',
    'nicht verschieben',
    'keep',
    'behalten',
    'weitere informationen',
    'mehr erfahren',
    'learn more',
    'hilfe',
    'help',
    'schließen',
    'close',
  ];
  const DELETE_DIALOG_CONTEXT_TERMS = [
    'papierkorb',
    'löschen',
    'trash',
    'bin',
    'delete',
    'in papierkorb verschieben',
    'move to trash',
    'move to bin',
  ];

  function matchesAnyTerm(el, terms) {
    const labels = getElementLabels(el, true).map(normalize);
    return labels.some((lbl) => terms.some((term) => lbl === term || lbl.includes(term)));
  }

  /**
   * Findet den primären Bestätigungsbutton in einem Lösch-Dialog über 3 Stufen:
   * 1) `SELECTORS.confirmDeleteBtn`
   * 2) Semantische Material-Dialog-Accept-Attribute (`data-mdc-dialog-action="ok"|"accept"`)
   * 3) Fallback: Dialog hat „Abbrechen“/„Cancel“ und genau einen anderen Aktionsbutton
   */
  function findDeleteConfirmButton(dialog) {
    if (!dialog) return null;

    const direct = findBestElement(SELECTORS.confirmDeleteBtn, { root: dialog });
    if (direct) return direct;

    const mdcButtons = Array.from(
      dialog.querySelectorAll(
        'button[data-mdc-dialog-action="ok"], button[data-mdc-dialog-action="accept"], [role="button"][data-mdc-dialog-action="ok"], [role="button"][data-mdc-dialog-action="accept"]'
      )
    ).filter((btn) => isElementUsable(btn, { ignoreViewport: true }) && !matchesAnyTerm(btn, DIALOG_EXCLUDED_ACTION_TERMS));
    if (mdcButtons.length > 0) return mdcButtons[0];

    const buttons = Array.from(dialog.querySelectorAll('button, [role="button"]')).filter((btn) =>
      isElementUsable(btn, { ignoreViewport: true })
    );
    const hasCancel = buttons.some((btn) => matchesAnyTerm(btn, CANCEL_TERMS));
    if (!hasCancel) return null;

    const candidates = buttons.filter((btn) => !matchesAnyTerm(btn, DIALOG_EXCLUDED_ACTION_TERMS));
    if (candidates.length === 1) {
      return candidates[0];
    }
    return null;
  }

  /**
   * Prüft konservativ, ob ein bereits geöffneter Dialog ein Lösch-Bestätigungsdialog ist.
   */
  function looksLikeDeleteDialog(dialog) {
    if (!dialog) return false;
    if (findBestElement(SELECTORS.confirmDeleteBtn, { root: dialog })) return true;

    const listItems = dialog.querySelectorAll('[role="option"], [role="listitem"], [role="menuitem"], li, [data-album-id]');
    if (listItems.length >= 2) return false;

    const buttons = Array.from(dialog.querySelectorAll('button, [role="button"]')).filter((btn) =>
      isElementUsable(btn, { ignoreViewport: true })
    );
    const hasCancel = buttons.some((btn) => matchesAnyTerm(btn, CANCEL_TERMS));
    const dialogText = normalize(
      [dialog.getAttribute('aria-label'), dialog.textContent].filter(Boolean).join(' ')
    );
    return hasCancel && DELETE_DIALOG_CONTEXT_TERMS.some((term) => dialogText.includes(term));
  }

  /**
   * Bestätigt einen Dialog zuverlässig: wartet 1 Frame auf Google-Wiz/MDC-Listener,
   * klickt den Button bei Bedarf mehrfach (bis Dialog geschlossen ist) und versucht
   * beim letzten Versuch zusätzlich `Enter`.
   */
  async function clickDialogConfirmReliably(findBtnInDialog, dialog, { maxAttempts = 4 } = {}) {
    if (!dialog) return false;

    // 1 Frame warten, damit MDC-/Wiz-Dialog-Listener sicher gebunden sind
    await new Promise((r) => requestAnimationFrame(r));

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (!isDialogElementOpen(dialog)) {
        return true;
      }

      const btn = findBtnInDialog(dialog);
      if (!btn) {
        return !isDialogElementOpen(dialog);
      }

      btn.focus?.();
      simulateClick(btn);

      const closed = await waitForCondition(() => !isDialogElementOpen(dialog), {
        timeoutMs: 450,
        pollMs: 50,
      });
      if (closed) {
        return true;
      }

      if (attempt === maxAttempts && isDialogElementOpen(dialog)) {
        const retryBtn = findBtnInDialog(dialog) || btn;
        dispatchSyntheticKey('Enter', 'Enter', 13, retryBtn);
        const closedAfterEnter = await waitForCondition(() => !isDialogElementOpen(dialog), {
          timeoutMs: 450,
          pollMs: 50,
        });
        if (closedAfterEnter) {
          return true;
        }
      }
    }

    return !isDialogElementOpen(dialog);
  }

  /**
   * Liefert alle aktuell offenen, sichtbaren Menüs / Listboxen (inkl. 0×0-Wrapper von Google Wiz/MDC).
   */
  function getOpenMenus() {
    return Array.from(document.querySelectorAll('[role="menu"], [role="listbox"]')).filter((el) => {
      if (isExtensionElement(el) || !el.isConnected) return false;
      if (el.hidden || el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
      const style = window.getComputedStyle(el);
      if (!style || style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') {
        return false;
      }
      if (isElementUsable(el, { ignoreViewport: true })) return true;
      const items = el.querySelectorAll('[role="menuitem"], [role="option"], button, [role="button"], li');
      return Array.from(items).some((child) => isElementUsable(child, { ignoreViewport: true }));
    });
  }

  /**
   * Öffnet ein Menü (z. B. Drei-Punkte-Menü), wartet per `MutationObserver` auf den gewünschten
   * Menüpunkt und klickt ihn an. Schließt das Menü sauber per `Escape`, falls nicht gefunden.
   */
  async function openMenuAndClick(menuSpec, itemSpec, { timeoutMs = 2200 } = {}) {
    const trigger = findBestElement(menuSpec);
    if (!trigger) {
      return { ok: false, reason: 'menu-trigger-not-found' };
    }

    const beforeMenus = new Set(getOpenMenus());
    simulateClick(trigger);

    const match = await waitForCondition(
      () => {
        const menus = getOpenMenus();
        // Neue Menüs zuerst durchsuchen
        const ordered = [
          ...menus.filter((m) => !beforeMenus.has(m)),
          ...menus.filter((m) => beforeMenus.has(m)),
        ];
        for (const menu of ordered) {
          const item = findBestElement(itemSpec, { root: menu });
          if (item) return { menu, item };
        }
        return null;
      },
      { timeoutMs }
    );

    if (!match) {
      // Offenes Menü sauber schließen, damit die UI nicht blockiert bleibt
      dispatchSyntheticKey('Escape', 'Escape', 27, document.activeElement || document.body);
      return { ok: false, reason: 'menu-item-not-found' };
    }

    const label = getPrimaryLabel(match.item);
    simulateClick(match.item);
    return { ok: true, element: match.item, label };
  }

  /**
   * Erkennt heuristisch, ob wir uns gerade in der Einzelbild-Ansicht befinden.
   * Schützt vor Fehlalarmen auf der Rasteransicht (z. B. „Nächstes“-Button im Erinnerungen-Karussell).
   */
  function isPhotoView() {
    const path = String(window.location.pathname || '');
    if (path.includes('/photo/') || path.includes('/share/')) return true;
    if (findBestElement(SELECTORS.favoriteBtn)) return true;

    const hasPrevOrNext = Boolean(
      findBestElement(SELECTORS.prevPhoto) || findBestElement(SELECTORS.nextPhoto)
    );
    if (!hasPrevOrNext) return false;

    const visibleGridLinks = Array.from(document.querySelectorAll('a[href*="/photo/"]')).filter(
      (a) =>
        !isExtensionElement(a) &&
        !isNavElement(a) &&
        !a.closest('[role="dialog"], [role="alertdialog"], [role="menu"]') &&
        isElementUsable(a)
    );
    if (visibleGridLinks.length >= 4) return false;

    return Boolean(getMainViewerPhotoElement());
  }

  // ---------------------------------------------------------------------------
  // Aktions-Implementierungen
  // ---------------------------------------------------------------------------

  /**
   * Navigiert zum vorherigen oder nächsten Foto (A / D oder ArrowLeft / ArrowRight).
   */
  function navigatePhoto(direction) {
    const isPrev = direction === 'prev';
    const spec = isPrev ? SELECTORS.prevPhoto : SELECTORS.nextPhoto;
    const btn = findBestElement(spec);

    if (btn) {
      simulateClick(btn);
      return {
        ok: true,
        message: isPrev ? '◀ Vorheriges Foto' : '▶ Nächstes Foto',
        tone: 'info',
        detail: getPrimaryLabel(btn),
      };
    }

    // Fallback: native Pfeiltaste simulieren
    if (isPrev) {
      dispatchSyntheticKey('ArrowLeft', 'ArrowLeft', 37, document.body);
    } else {
      dispatchSyntheticKey('ArrowRight', 'ArrowRight', 39, document.body);
    }
    return {
      ok: true,
      message: isPrev ? '◀ Vorheriges Foto' : '▶ Nächstes Foto',
      tone: 'info',
      detail: 'synthetic-arrow',
    };
  }

  const STACK_DELETE_SINGLE_SPEC = {
    labels: [
      'Nur aktuelles Foto',
      'Nur dieses Foto',
      'Nur ausgewählte Elemente',
      'Current photo only',
      'Selected items only',
    ],
    contains: [
      'nur aktuelles foto',
      'nur ausgewählte elemente',
      'current photo only',
      'selected items only',
    ],
    exclude: ['abbrechen', 'cancel', 'alle fotos', 'all photos', 'enthält fotostapel', 'includes photo'],
    roles: 'button, [role="button"], [role="radio"], [role="menuitem"]',
    matchText: true,
    excludeNav: true,
  };

  /**
   * Prüft, ob ein Aktions-Button tatsächlich sichtbar und anklickbar ist (gesamte Vorfahren-Kette:
   * display/visibility/opacity > 0.1/pointer-events !== 'none').
   * Schließt Seitenleisten/Info-Panels und optional alles außerhalb der oberen Aktionsleiste aus.
   */
  function isVisibleActionButton(el, { topBarOnly = false } = {}) {
    if (!isElementUsable(el)) return false;
    if (isNavElement(el)) return false;
    if (el.closest('aside, [role="complementary"]')) return false;
    if (!isAncestorChainVisible(el, { minOpacity: 0.1, requirePointerEvents: true })) return false;

    if (typeof el.checkVisibility === 'function') {
      try {
        if (!el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })) {
          return false;
        }
      } catch (_) {
        // Fallback auf getComputedStyle + getBoundingClientRect
      }
    }

    if (topBarOnly) {
      const r = el.getBoundingClientRect();
      if (!r || r.width <= 0 || r.height <= 0 || r.bottom <= 4 || r.top < -4 || r.top >= 140 || r.right <= 4) {
        return false;
      }
    }

    return true;
  }

  function getUndoContainerText(undoBtn) {
    if (!undoBtn) return '';
    const container = undoBtn.closest('[role="alert"], [role="status"], [aria-live]') || undoBtn.parentElement;
    return container ? String(container.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }

  /**
   * Verschiebt das aktuelle Foto in den Papierkorb (X / Entf / Backspace).
   * Überspringt den Bestätigungsdialog standardmäßig automatisch und behandelt 2-stufige
   * sowie Radio-basierte Stapel-Auswahldialoge.
   */
  async function deletePhoto({
    autoConfirm = true,
    directBtnOverride = null,
    requireVisibleDirectBtn = false,
    allowShortcutTrigger = false,
    photoId = null,
  } = {}) {
    const beforeDialogs = new Set(getOpenGoogleDialogs());
    const existingUndo = findBestElement(SELECTORS.undoBtn, { preferBottom: true });
    const existingUndoContainerText = getUndoContainerText(existingUndo);
    const startedInGrid = Boolean(
      photoId &&
        !String(window.location.pathname || '').includes('/photo/') &&
        findGridTileLink(photoId)
    );

    let triggered = false;
    if (directBtnOverride) {
      const usableOverride = requireVisibleDirectBtn
        ? isVisibleActionButton(directBtnOverride, { topBarOnly: false })
        : isElementUsable(directBtnOverride);
      if (usableOverride) {
        simulateClick(directBtnOverride);
        triggered = true;
      }
    }

    if (!triggered) {
      if (requireVisibleDirectBtn) {
        const visibleBtn = Array.from(document.querySelectorAll(SELECTORS.deleteBtn.roles))
          .filter((el) => isVisibleActionButton(el, { topBarOnly: true }))
          .find((el) => scoreCandidate(el, SELECTORS.deleteBtn, 0, 1) > 0);
        if (visibleBtn) {
          simulateClick(visibleBtn);
          triggered = true;
        }
      } else {
        const directBtn = findBestElement(SELECTORS.deleteBtn);
        if (directBtn) {
          simulateClick(directBtn);
          triggered = true;
        } else if (!allowShortcutTrigger) {
          const menuRes = await openMenuAndClick(SELECTORS.moreOptionsBtn, SELECTORS.deleteBtn);
          triggered = menuRes.ok;
        }
      }
    }

    if (!triggered && allowShortcutTrigger) {
      dispatchSyntheticKey('#', 'Digit3', 51, document.body, { shiftKey: true });
      triggered = true;
    }

    if (!triggered) {
      return {
        ok: false,
        message: '⚠️ Button „In Papierkorb verschieben“ nicht gefunden',
        tone: 'warning',
        detail: 'delete-btn-not-found',
      };
    }

    if (!autoConfirm) {
      return {
        ok: true,
        message: '🗑 Löschdialog geöffnet',
        tone: 'info',
      };
    }

    const findDeleteOutcome = (skipDialogs = beforeDialogs) => {
      const dialogs = getOpenGoogleDialogs();
      const newDialogs = dialogs.filter((d) => !skipDialogs.has(d)).reverse();
      for (const dialog of newDialogs) {
        const singleChoice = findBestElement(STACK_DELETE_SINGLE_SPEC, { root: dialog });
        if (singleChoice) {
          return { type: 'stack-single-dialog', dialog, btn: singleChoice };
        }
        const confirmBtn = findDeleteConfirmButton(dialog);
        if (confirmBtn) {
          return { type: 'dialog', dialog, btn: confirmBtn };
        }
      }
      const undo = findBestElement(SELECTORS.undoBtn, { preferBottom: true });
      if (undo) {
        const undoText = getUndoContainerText(undo);
        if (undo !== existingUndo || (undoText && undoText !== existingUndoContainerText)) {
          return { type: 'already-deleted', btn: undo };
        }
      }
      if (startedInGrid && !findGridTileLink(photoId)) {
        return { type: 'already-deleted', btn: null };
      }
      return null;
    };

    const outcome = await waitForCondition(() => findDeleteOutcome(beforeDialogs), {
      timeoutMs: 3500,
      pollMs: 50,
    });

    if (!outcome) {
      return {
        ok: false,
        message: '⚠️ Bestätigungsdialog nicht gefunden',
        tone: 'warning',
        detail: 'confirm-dialog-not-found',
      };
    }

    if (outcome.type === 'stack-single-dialog') {
      const isRadioOrInput =
        outcome.btn.getAttribute('role') === 'radio' || outcome.btn.tagName === 'INPUT';

      if (isRadioOrInput) {
        simulateClick(outcome.btn);
        await waitForCondition(() => isCheckboxChecked(outcome.btn), {
          timeoutMs: 200,
          pollMs: 40,
        });
        const confirmBtn = findDeleteConfirmButton(outcome.dialog);
        if (!confirmBtn) {
          return {
            ok: false,
            message: '⚠️ Bestätigungsbutton im Stapel-Dialog nicht gefunden',
            tone: 'warning',
            detail: 'stack-choice-confirm-not-found',
          };
        }
        const closed = await clickDialogConfirmReliably(findDeleteConfirmButton, outcome.dialog);
        if (!closed) {
          return {
            ok: false,
            message: '⚠️ Stapel-Auswahldialog konnte nicht bestätigt werden',
            tone: 'warning',
            detail: 'stack-choice-dialog-still-open',
          };
        }
      } else {
        const closedFirst = await clickDialogConfirmReliably(
          (d) => findBestElement(STACK_DELETE_SINGLE_SPEC, { root: d }),
          outcome.dialog
        );
        if (!closedFirst) {
          return {
            ok: false,
            message: '⚠️ Stapel-Auswahldialog konnte nicht bestätigt werden',
            tone: 'warning',
            detail: 'stack-choice-dialog-still-open',
          };
        }

        const secondOutcome = await waitForCondition(
          () => {
            const dialogs = getOpenGoogleDialogs();
            for (let i = dialogs.length - 1; i >= 0; i--) {
              const btn = findDeleteConfirmButton(dialogs[i]);
              if (btn) return { dialog: dialogs[i], btn };
            }
            return null;
          },
          { timeoutMs: 600, pollMs: 50 }
        );

        if (secondOutcome) {
          const closedSecond = await clickDialogConfirmReliably(
            findDeleteConfirmButton,
            secondOutcome.dialog
          );
          if (!closedSecond) {
            return {
              ok: false,
              message: '⚠️ Lösch-Dialog konnte nicht automatisch bestätigt werden',
              tone: 'warning',
              detail: 'second-dialog-still-open',
            };
          }
        }
      }
    } else if (outcome.type === 'dialog') {
      const closed = await clickDialogConfirmReliably(findDeleteConfirmButton, outcome.dialog);
      if (!closed) {
        return {
          ok: false,
          message: '⚠️ Lösch-Dialog konnte nicht automatisch bestätigt werden',
          tone: 'warning',
          detail: 'dialog-still-open',
        };
      }
    }

    return {
      ok: true,
      message: '🗑 In Papierkorb verschoben',
      tone: 'success',
      detail: outcome.type,
    };
  }

  /**
   * Bestätigt einen bereits geöffneten Lösch-Dialog (z. B. bei erneutem Drücken von X / Entf / Backspace).
   */
  async function confirmOpenDeleteDialog() {
    const dialogs = getOpenGoogleDialogs();
    for (let i = dialogs.length - 1; i >= 0; i--) {
      const dialog = dialogs[i];
      if (!looksLikeDeleteDialog(dialog)) continue;
      const confirmBtn = findDeleteConfirmButton(dialog);
      if (!confirmBtn) continue;

      const closed = await clickDialogConfirmReliably(findDeleteConfirmButton, dialog);
      if (closed) {
        return {
          ok: true,
          message: '🗑 In Papierkorb verschoben',
          tone: 'success',
          detail: 'confirmed-open-dialog',
        };
      }
      return {
        ok: false,
        message: '⚠️ Lösch-Dialog konnte nicht automatisch bestätigt werden',
        tone: 'warning',
        detail: 'dialog-still-open',
      };
    }

    return {
      ok: false,
      message: '⚠️ Kein offener Lösch-Dialog gefunden',
      tone: 'warning',
    };
  }

  /**
   * Markiert das aktuelle Foto als Favorit oder hebt die Markierung auf (F).
   */
  function toggleFavorite() {
    const btn = findBestElement(SELECTORS.favoriteBtn);
    if (!btn) {
      return {
        ok: false,
        message: '⚠️ Button „Favorit“ nicht gefunden',
        tone: 'warning',
      };
    }

    const labelNorm = normalize(getPrimaryLabel(btn));
    const wasFavorited =
      btn.getAttribute('aria-pressed') === 'true' ||
      labelNorm.includes('entfernen') ||
      labelNorm.includes('unfav') ||
      labelNorm.includes('remove from');

    simulateClick(btn);

    return {
      ok: true,
      message: wasFavorited ? '☆ Aus Favoriten entfernt' : '★ Als Favorit markiert',
      tone: 'success',
      detail: getPrimaryLabel(btn),
    };
  }

  /**
   * Archiviert (oder entarchiviert) das aktuelle Foto — direkt oder über „Weitere Optionen“ (E / V).
   */
  async function archivePhoto() {
    let targetLabel = '';
    const directBtn = findBestElement(SELECTORS.archiveBtn);

    if (directBtn) {
      targetLabel = getPrimaryLabel(directBtn);
      simulateClick(directBtn);
    } else {
      const menuRes = await openMenuAndClick(SELECTORS.moreOptionsBtn, SELECTORS.archiveBtn);
      if (!menuRes.ok) {
        return {
          ok: false,
          message: '⚠️ Button „Archivieren“ nicht gefunden',
          tone: 'warning',
          detail: menuRes.reason,
        };
      }
      targetLabel = menuRes.label;
    }

    const norm = normalize(targetLabel);
    const isUnarchive =
      norm.includes('aus archiv') ||
      norm.includes('aus dem archiv') ||
      norm.includes('unarchive') ||
      norm.includes('remove from archive');

    return {
      ok: true,
      message: isUnarchive ? '📦 Aus Archiv entfernt' : '📦 Archiviert',
      tone: 'success',
      detail: targetLabel,
    };
  }

  const ALBUM_CHROME_TERMS = [
    'abbrechen',
    'cancel',
    'schließen',
    'close',
    'fertig',
    'done',
    'zurück',
    'back',
  ];

  const ALBUM_HINT_TERMS = ['album', 'hinzufügen', 'add to'];

  /** Merkt sich Highlight-Element, Observer und gebundene Inputs pro geöffnetem Album-Container. */
  const albumNavState = new WeakMap();

  /**
   * Prüft, ob ein Dialog ein Album-Auswahldialog ist (entweder explizit von `openAddToAlbum` markiert
   * oder heuristisch erkannt, z. B. wenn der Nutzer den Dialog manuell geöffnet hat).
   */
  function isAlbumDialog(dialog) {
    if (!dialog) return false;
    if (dialog.getAttribute('data-gpkp-album-dialog') === 'true') return true;
    if (looksLikeDeleteDialog(dialog)) return false;

    const headingText = Array.from(dialog.querySelectorAll('h1, h2, h3, [role="heading"]'))
      .map((h) => h.textContent || '')
      .join(' ');
    const headerSample = normalize(
      [dialog.getAttribute('aria-label'), headingText, (dialog.textContent || '').slice(0, 140)]
        .filter(Boolean)
        .join(' ')
    );
    if (ALBUM_HINT_TERMS.some((term) => headerSample.includes(term))) {
      return true;
    }

    const explicitRows = dialog.querySelectorAll(
      '[role="option"], [role="listitem"], [role="menuitem"], li, [data-album-id]'
    );
    return explicitRows.length >= 2;
  }

  /**
   * Liefert den aktuell aktiven Album-Container (offener Album-Dialog hat Vorrang vor Dropdown-Menü).
   */
  function getActiveAlbumContainer() {
    const dialogs = getOpenGoogleDialogs();
    for (let i = dialogs.length - 1; i >= 0; i--) {
      if (isAlbumDialog(dialogs[i])) {
        return { type: 'dialog', container: dialogs[i] };
      }
    }

    const menus = getOpenMenus();
    for (let i = menus.length - 1; i >= 0; i--) {
      const menu = menus[i];
      const menuItems = Array.from(
        menu.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], li')
      ).filter((el) => !isExtensionElement(el) && isElementUsable(el, { ignoreViewport: true }));
      if (menuItems.length >= 1) {
        return { type: 'menu', container: menu };
      }
    }

    return null;
  }

  function isDialogChromeButton(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.matches('[role="option"], [role="listitem"], [role="menuitem"], [data-album-id]')) {
      return false;
    }
    if (!el.matches('button, [role="button"]')) return false;
    const label = normalize(getPrimaryLabel(el));
    if (!label) return false;
    return ALBUM_CHROME_TERMS.some((term) => label === term || label.startsWith(term + ' '));
  }

  /**
   * Ermittelt die aktuell navigierbaren Album-/Menü-Einträge immer frisch aus dem DOM
   * (kein veraltetes Caching, robust gegenüber Lazy-Loading und nativen Suchfiltern).
   */
  function getAlbumItems(container, type = 'dialog', { includeFilteredOut = false } = {}) {
    if (!container || !container.isConnected) return [];

    const filterCandidate = (el) => {
      if (isExtensionElement(el)) return false;
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
      if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
      if (type === 'dialog' && isDialogChromeButton(el)) return false;

      const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text) return false;

      const filteredOut = el.classList.contains('gpkp-album-filtered-out');
      if (filteredOut) {
        return includeFilteredOut;
      }
      return isElementUsable(el, { ignoreViewport: true });
    };

    let raw = [];
    if (type === 'menu') {
      raw = Array.from(
        container.querySelectorAll(
          '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], li, button, [role="button"]'
        )
      ).filter(filterCandidate);
    } else {
      raw = Array.from(
        container.querySelectorAll('[role="option"], [role="listitem"], [role="menuitem"], li, [data-album-id]')
      ).filter(filterCandidate);

      // Tier-2-Fallback, falls Google Fotos Album-Einträge ohne List-Role rendert
      if (raw.length === 0) {
        raw = Array.from(
          container.querySelectorAll('button, [role="button"], [tabindex="0"], a[href]')
        ).filter(filterCandidate);
      }
    }

    // Keine verschachtelten Container doppelt zählen, wenn Kindknoten ebenfalls Treffer sind
    return raw.filter((el) => !raw.some((other) => other !== el && el.contains(other)));
  }

  function clearAlbumHighlightClasses(container) {
    if (!container) return;
    for (const el of container.querySelectorAll('.gpkp-album-match-active')) {
      el.classList.remove('gpkp-album-match-active');
    }
  }

  function applyAlbumFilter(container, query) {
    const q = normalize(query);
    const allRows = getAlbumItems(container, 'dialog', { includeFilteredOut: true });
    for (const row of allRows) {
      const matched = !q || normalize(row.textContent || '').includes(q);
      if (matched) {
        row.classList.remove('gpkp-album-filtered-out');
      } else {
        row.classList.add('gpkp-album-filtered-out');
      }
    }
  }

  function cleanupAlbumState(container) {
    if (!container) return;
    const state = albumNavState.get(container);
    if (state?.observer) {
      state.observer.disconnect();
      state.observer = null;
    }
    if (state?.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    clearAlbumHighlightClasses(container);
    for (const el of container.querySelectorAll('.gpkp-album-filtered-out')) {
      el.classList.remove('gpkp-album-filtered-out');
    }
    if (state) {
      state.activeEl = null;
    }
  }

  function syncAlbumHighlight(container, type = 'dialog', { resetToFirst = false } = {}) {
    const state = getOrCreateAlbumState(container, type);
    clearAlbumHighlightClasses(container);

    const items = getAlbumItems(container, type);
    if (items.length === 0) {
      state.activeEl = null;
      return null;
    }

    let nextEl = null;
    if (!resetToFirst && state.activeEl && items.includes(state.activeEl)) {
      nextEl = state.activeEl;
    } else {
      nextEl = items[0];
    }

    state.activeEl = nextEl;
    nextEl.classList.add('gpkp-album-match-active');
    nextEl.scrollIntoView?.({ block: 'nearest' });
    return nextEl;
  }

  function moveAlbumSelection(container, type = 'dialog', move = 1) {
    const state = getOrCreateAlbumState(container, type);
    const items = getAlbumItems(container, type);
    if (items.length === 0) {
      state.activeEl = null;
      return null;
    }

    let nextIdx = 0;
    if (move === 'first') {
      nextIdx = 0;
    } else if (move === 'last') {
      nextIdx = items.length - 1;
    } else {
      const step = move < 0 ? -1 : 1;
      const currentIdx = state.activeEl ? items.indexOf(state.activeEl) : -1;
      if (currentIdx === -1) {
        nextIdx = step > 0 ? 0 : items.length - 1;
      } else {
        nextIdx = (currentIdx + step + items.length) % items.length;
      }
    }

    clearAlbumHighlightClasses(container);
    const target = items[nextIdx];
    state.activeEl = target;
    target.classList.add('gpkp-album-match-active');
    target.scrollIntoView?.({ block: 'nearest' });
    return target;
  }

  function confirmAlbumSelection(container, type = 'dialog') {
    const state = getOrCreateAlbumState(container, type);
    const items = getAlbumItems(container, type);
    if (items.length === 0) {
      return {
        ok: false,
        message: 'ℹ️ Kein Eintrag im Album-Menü gefunden',
        tone: 'info',
      };
    }

    const targetRow =
      state.activeEl && items.includes(state.activeEl) ? state.activeEl : items[0];

    const clickable = targetRow.matches(
      'button, [role="option"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="button"], a'
    )
      ? targetRow
      : targetRow.querySelector('button, [role="button"], [role="option"], [role="menuitem"], a') || targetRow;

    const firstLine = (targetRow.textContent || '')
      .split(/\r?\n/)
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .find(Boolean);
    const label = (firstLine || getPrimaryLabel(clickable)).slice(0, 45);

    cleanupAlbumState(container);
    simulateClick(clickable);

    return {
      ok: true,
      message: type === 'dialog' ? `📁 Album gewählt: „${label}“` : `📁 Ausgewählt: „${label}“`,
      tone: 'success',
      detail: label,
    };
  }

  function bindNativeAlbumInput(container, input, state) {
    if (!input || isExtensionElement(input) || state.boundInputs.has(input)) return;
    state.boundInputs.add(input);
    input.addEventListener('input', () => {
      // Kurz warten bzw. im nächsten Frame die gefilterte Liste neu markieren
      if (state.rafId) return;
      state.rafId = requestAnimationFrame(() => {
        state.rafId = 0;
        if (container.isConnected) {
          syncAlbumHighlight(container, 'dialog', { resetToFirst: true });
        }
      });
    });
  }

  function getOrCreateAlbumState(container, type = 'dialog') {
    let state = albumNavState.get(container);
    if (state) return state;

    state = {
      type,
      activeEl: null,
      observer: null,
      filterInput: null,
      rafId: 0,
      boundInputs: new WeakSet(),
    };
    albumNavState.set(container, state);

    if (typeof MutationObserver === 'function') {
      const observer = new MutationObserver(() => {
        if (!container.isConnected) {
          observer.disconnect();
          state.observer = null;
          return;
        }
        if (type === 'dialog' && !isDialogElementOpen(container)) {
          cleanupAlbumState(container);
          return;
        }
        if (state.rafId) return;
        state.rafId = requestAnimationFrame(() => {
          state.rafId = 0;
          if (!container.isConnected) return;
          if (state.filterInput && state.filterInput.isConnected) {
            applyAlbumFilter(container, state.filterInput.value);
          }
          syncAlbumHighlight(container, type);
        });
      });

      observer.observe(container, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['hidden', 'aria-hidden', 'disabled', 'aria-disabled', 'style'],
      });
      state.observer = observer;
    }

    return state;
  }

  /**
   * Hängt bei Bedarf eine dezente, nicht-destruktive Live-Filterleiste in den Album-Dialog ein,
   * falls Google Fotos selbst kein Suchfeld im Popup anbietet.
   */
  function injectAlbumQuickFilter(dialog) {
    const state = getOrCreateAlbumState(dialog, 'dialog');
    const existing = dialog.querySelector('#gpkp-album-filter-input');
    if (existing) {
      state.filterInput = existing;
      syncAlbumHighlight(dialog, 'dialog', { resetToFirst: !state.activeEl });
      existing.focus();
      existing.select?.();
      return existing;
    }

    const wrap = document.createElement('div');
    wrap.id = 'gpkp-album-filter-wrap';
    wrap.className = 'gpkp-album-filter';
    wrap.setAttribute('data-gpkp-ui', 'true');

    const input = document.createElement('input');
    input.id = 'gpkp-album-filter-input';
    input.className = 'gpkp-album-filter-input';
    input.type = 'search';
    input.placeholder = 'Album filtern… (↑↓ wählen, Enter bestätigen)';
    input.setAttribute('aria-label', 'Album filtern');
    input.autocomplete = 'off';

    const hint = document.createElement('span');
    hint.className = 'gpkp-album-filter-hint';
    hint.textContent = '↑↓ · Enter · Esc';

    wrap.appendChild(input);
    wrap.appendChild(hint);

    state.filterInput = input;

    input.addEventListener('input', () => {
      applyAlbumFilter(dialog, input.value);
      syncAlbumHighlight(dialog, 'dialog', { resetToFirst: true });
    });

    // Fallback, falls `domActions.js` ohne den Capture-Listener von `content.js` genutzt wird
    input.addEventListener('keydown', (event) => {
      const handled = handleAlbumMenuKey(event, { inEditableInput: true });
      if (handled?.handled) {
        event.preventDefault();
        event.stopPropagation();
      }
    });

    // Oben im Dialog einfügen (unterhalb eines eventuellen Headers)
    const heading = dialog.querySelector('h1, h2, [role="heading"]');
    if (heading && heading.parentElement === dialog && heading.nextSibling) {
      dialog.insertBefore(wrap, heading.nextSibling);
    } else if (dialog.firstChild) {
      dialog.insertBefore(wrap, dialog.firstChild);
    } else {
      dialog.appendChild(wrap);
    }

    applyAlbumFilter(dialog, input.value);
    syncAlbumHighlight(dialog, 'dialog', { resetToFirst: true });
    input.focus();
    return input;
  }

  /**
   * Verarbeitet ↑/↓/Pos1/Ende/Enter/Escape innerhalb eines geöffneten Album-Dialogs oder Dropdown-Menüs.
   * Gibt `{ handled: true, result? }` zurück, wenn die Taste übernommen wurde, sonst `null`.
   */
  function handleAlbumMenuKey(event, { inEditableInput = false } = {}) {
    const active = getActiveAlbumContainer();
    if (!active) return null;

    const { container, type } = active;
    const state = getOrCreateAlbumState(container, type);

    if (event.key === 'ArrowDown') {
      const target = moveAlbumSelection(container, type, 1);
      return target ? { handled: true, moved: true } : null;
    }

    if (event.key === 'ArrowUp') {
      const target = moveAlbumSelection(container, type, -1);
      return target ? { handled: true, moved: true } : null;
    }

    if (event.key === 'Home' && !inEditableInput) {
      const target = moveAlbumSelection(container, type, 'first');
      return target ? { handled: true, moved: true } : null;
    }

    if (event.key === 'End' && !inEditableInput) {
      const target = moveAlbumSelection(container, type, 'last');
      return target ? { handled: true, moved: true } : null;
    }

    if (event.key === 'Enter') {
      if (event.repeat) return { handled: true };
      const focused = document.activeElement;
      if (!inEditableInput && focused && container.contains(focused) && isDialogChromeButton(focused)) {
        return null; // Nativen Enter-Klick auf „Abbrechen“ / „Schließen“ / „Fertig“ zulassen
      }
      const items = getAlbumItems(container, type);
      if (items.length === 0) return null;
      const result = confirmAlbumSelection(container, type);
      return result.ok ? { handled: true, result } : null;
    }

    if (event.key === 'Escape') {
      cleanupAlbumState(container);
      if (state.filterInput && document.activeElement === state.filterInput) {
        state.filterInput.blur?.();
      }
      return null; // Escape schließt den Dialog nativ
    }

    return null;
  }

  /**
   * Öffnet den Dialog „Zum Album hinzufügen“ (L / M) und richtet Pfeiltasten-Navigation + Enter-Bestätigung ein.
   */
  async function openAddToAlbum() {
    const beforeDialogs = new Set(getOpenGoogleDialogs());
    let opened = false;

    const directBtn = findBestElement(SELECTORS.addToAlbumBtn);
    if (directBtn) {
      simulateClick(directBtn);
      opened = true;
    }

    if (!opened) {
      const viaMore = await openMenuAndClick(SELECTORS.moreOptionsBtn, SELECTORS.addToAlbumBtn);
      opened = viaMore.ok;
    }

    if (!opened) {
      const viaToolbar = await openMenuAndClick(SELECTORS.addToToolbarBtn, SELECTORS.albumMenuChoice);
      opened = viaToolbar.ok;
    }

    if (!opened) {
      return {
        ok: false,
        message: '⚠️ Aktion „Zum Album hinzufügen“ nicht gefunden',
        tone: 'warning',
      };
    }

    const dialog = await waitForCondition(
      () => {
        const dialogs = getOpenGoogleDialogs();
        const fresh = dialogs.filter((d) => !beforeDialogs.has(d));
        if (fresh.length > 0) return fresh[fresh.length - 1];
        return dialogs.length > 0 ? dialogs[dialogs.length - 1] : null;
      },
      { timeoutMs: 3000 }
    );

    if (!dialog) {
      return {
        ok: true,
        message: '📁 Album-Menü geöffnet – ↑↓ wählen, Enter bestätigen',
        tone: 'info',
      };
    }

    dialog.setAttribute('data-gpkp-album-dialog', 'true');
    const state = getOrCreateAlbumState(dialog, 'dialog');

    // Kurz per MutationObserver auf ein natives Suchfeld oder geladene Album-Zeilen warten
    const ready = await waitForCondition(
      () => {
        const inputs = Array.from(
          dialog.querySelectorAll(
            'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), [role="searchbox"], [role="combobox"]'
          )
        );
        const nativeInput = inputs.find(
          (inp) => !isExtensionElement(inp) && isElementUsable(inp, { ignoreViewport: true })
        );
        if (nativeInput) return { nativeInput };

        const items = getAlbumItems(dialog, 'dialog');
        if (items.length > 0) return { items };
        return null;
      },
      { root: dialog, timeoutMs: 500 }
    );

    if (ready?.nativeInput) {
      bindNativeAlbumInput(dialog, ready.nativeInput, state);
      ready.nativeInput.focus();
      ready.nativeInput.select?.();
      syncAlbumHighlight(dialog, 'dialog', { resetToFirst: true });
      return {
        ok: true,
        message: '📁 Album-Dialog geöffnet – ↑↓ wählen, Enter bestätigen',
        tone: 'info',
        detail: 'native-search',
      };
    }

    injectAlbumQuickFilter(dialog);
    return {
      ok: true,
      message: '📁 Album-Dialog geöffnet – ↑↓ wählen, Enter bestätigen',
      tone: 'info',
      detail: 'injected-filter',
    };
  }

  /**
   * Bereinigt Medien-URLs und verwirft Platzhalter (`data:`, `javascript:`, `about:`).
   */
  function sanitizeMediaUrl(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let trimmed = raw.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('//')) {
      trimmed = `https:${trimmed}`;
    }
    const lower = trimmed.toLowerCase();
    if (lower.startsWith('data:') || lower.startsWith('javascript:') || lower.startsWith('about:')) {
      return '';
    }
    if (lower.startsWith('https://') || lower.startsWith('http://') || lower.startsWith('blob:')) {
      return trimmed;
    }
    return '';
  }

  /**
   * Extrahiert den stabilen Basis-Schlüssel einer Google-Fotos-Bild-URL (vor `=w...-h...`).
   */
  function extractMediaKey(url) {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!trimmed || trimmed.startsWith('data:')) return '';
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0 && /googleusercontent\.com|usercontent\.google\.com|ggpht\.com|photos\.google\.com/i.test(trimmed)) {
      return trimmed.slice(0, eqIdx);
    }
    const qIdx = trimmed.indexOf('?');
    return qIdx > 0 ? trimmed.slice(0, qIdx) : trimmed;
  }

  /**
   * Extrahiert die Photo-ID aus einem `/photo/<id>`-Pfad oder Link.
   */
  function extractPhotoIdFromUrl(url) {
    if (!url || typeof url !== 'string') return '';
    const m = url.match(/\/photo\/([^/?#]+)/);
    return m ? m[1] : '';
  }

  function extractCssBgUrl(el) {
    if (!el) return '';
    const style = window.getComputedStyle(el);
    const bg = style?.backgroundImage || el.style?.backgroundImage || '';
    if (bg && bg !== 'none' && bg.includes('url(')) {
      const m = bg.match(/url\(["']?([^"')]+)["']?\)/i);
      if (m && m[1]) return sanitizeMediaUrl(m[1]);
    }
    return '';
  }

  /**
   * Liest die Bild-URL eines Elements aus (`<img>`, Kind-`<img>` oder CSS `background-image`).
   */
  function getElementMediaUrl(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.tagName === 'IMG') {
      return sanitizeMediaUrl(el.currentSrc) || sanitizeMediaUrl(el.src) || sanitizeMediaUrl(el.getAttribute('src'));
    }

    const ownBg = extractCssBgUrl(el);
    if (ownBg) return ownBg;

    const imgs = el.querySelectorAll('img');
    for (const img of imgs) {
      const url =
        sanitizeMediaUrl(img.currentSrc) ||
        sanitizeMediaUrl(img.src) ||
        sanitizeMediaUrl(img.getAttribute('src'));
      if (url) return url;
    }

    const bgChildren = Array.from(el.querySelectorAll('div, span')).slice(0, 12);
    for (const child of bgChildren) {
      const url = extractCssBgUrl(child);
      if (url) return url;
    }
    return '';
  }

  /**
   * Prüft, ob ein Element im Viewport nicht von einem Overlay (z. B. Lightbox über Raster) verdeckt ist.
   */
  function isUnoccludedInViewport(el, allowedContainer = null) {
    if (typeof document.elementsFromPoint !== 'function') return true;
    const { clientX, clientY } = getClampedCenter(el);
    const stack = document.elementsFromPoint(clientX, clientY);
    if (!stack || stack.length === 0) return true; // Test-/Mock-Umgebung
    const topLimit = Math.min(3, stack.length);
    for (let i = 0; i < topLimit; i++) {
      const hit = stack[i];
      if (!hit) continue;
      if (hit === el || el.contains(hit)) return true;
      if (allowedContainer && allowedContainer.contains(hit)) return true;
      if (hit.contains(el) && hit !== document.body && hit !== document.documentElement) return true;
    }
    return false;
  }

  /**
   * Findet das Hauptfoto (`<img>` oder `<canvas>`) im aktuellen Viewer (nicht in Dialogen/Menüs/Filmstrip).
   */
  function getMainViewerPhotoElement() {
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    const candidates = Array.from(document.querySelectorAll('img, canvas')).filter((el) => {
      if (!isElementUsable(el, { ignoreViewport: true })) return false;
      if (el.closest('[role="dialog"], [role="alertdialog"], [role="menu"], nav, [role="navigation"]')) {
        return false;
      }
      const listParent = el.closest('[role="listbox"], [role="tablist"], [role="list"]');
      if (listParent) {
        const pr = listParent.getBoundingClientRect();
        if (pr.height <= 220) return false;
      }
      const r = el.getBoundingClientRect();
      if (r.width <= 200 || r.height <= 200) return false;
      // Kleine Filmstrip-Thumbnails am unteren Rand ignorieren
      if (r.top >= vh * 0.62 && r.height <= 220) return false;
      return true;
    });

    candidates.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      return rb.width * rb.height - ra.width * ra.height;
    });

    return candidates[0] || null;
  }

  /**
   * Löst eine visuelle Thumbnail-Kachel auf ihr anklickbares Item-Element auf (max. 4 Ebenen hoch).
   */
  function resolveStackClickableItem(tile, stopAtContainer = null) {
    let cur = tile;
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    for (let depth = 0; depth < 4 && cur && cur !== document.body && cur !== stopAtContainer; depth++) {
      if (
        cur.matches(
          'a, button, [role="button"], [role="option"], [role="tab"], [role="listitem"], [tabindex="0"], [jsaction], li'
        )
      ) {
        const r = cur.getBoundingClientRect();
        if (r.width <= vw * 0.4 && r.height <= 240) {
          return cur;
        }
        break;
      }
      const parent = cur.parentElement;
      if (!parent || parent === stopAtContainer || parent === document.body) break;
      const pr = parent.getBoundingClientRect();
      if (pr.width > vw * 0.4 || pr.height > 240) break;
      cur = parent;
    }
    return tile;
  }

  function findSharedAncestor(a, b, maxDepth = 5) {
    const ancestors = new Set();
    let cur = a;
    for (let d = 0; d <= maxDepth && cur && cur !== document.body; d++) {
      ancestors.add(cur);
      cur = cur.parentElement;
    }
    cur = b;
    for (let d = 0; d <= maxDepth && cur && cur !== document.body; d++) {
      if (ancestors.has(cur)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  /**
   * Sucht eine aktuell geöffnete Stapel-Thumbnailleiste (Filmstrip) in der Einzelbild-Ansicht.
   * Strategie 1: semantische Container (`listbox`, `tablist`, `list`, `aria-label` mit Stapel/Stack/Filmstreifen/Filmstrip).
   * Strategie 2: visueller Filmstreifen im unteren Viewport-Bereich (`<img>`, `background-image`, `a[href*="/photo/"]`),
   *              geschützt vor verdeckten Hintergrund-Rastern per `elementsFromPoint`.
   */
  function findOpenStackStrip() {
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;

    // 1. Semantisch beschriftete Stapel- / Filmstrip-Container
    const explicitContainers = Array.from(
      document.querySelectorAll(
        '[role="listbox"], [role="tablist"], [role="list"], [aria-label*="Stapel" i], [aria-label*="Stack" i], [aria-label*="Filmstreifen" i], [aria-label*="Filmstrip" i]'
      )
    ).filter((el) => !isExtensionElement(el) && isElementUsable(el, { ignoreViewport: true }));

    for (const container of explicitContainers) {
      if (isNavElement(container)) continue;
      if (container.closest('[role="dialog"], [role="alertdialog"], [role="menu"]')) continue;
      const rawItems = Array.from(
        container.querySelectorAll(
          '[role="option"], [role="tab"], [role="listitem"], a[href*="/photo/"], li, button, [role="button"], [tabindex="0"]'
        )
      ).filter((item) => {
        if (!isElementUsable(item, { ignoreViewport: true }) || isNavElement(item)) return false;
        const r = item.getBoundingClientRect();
        return r.width >= 20 && r.height >= 20 && r.width <= vw * 0.45 && r.height <= 260;
      });

      const items = rawItems.filter((el) => !rawItems.some((other) => other !== el && el.contains(other)));
      if (items.length >= 2) {
        items.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
        return { container, items };
      }
    }

    // 2. Visueller Bottom-Filmstrip-Detector (nur in der Einzelbild-Ansicht)
    if (!isPhotoView()) return null;

    const visualTiles = [];
    const tileCandidates = Array.from(
      document.querySelectorAll('a[href*="/photo/"], img, div, span, button, [role="button"]')
    );

    for (const el of tileCandidates) {
      if (isExtensionElement(el) || isNavElement(el)) continue;
      if (el.closest('[role="dialog"], [role="alertdialog"], [role="menu"]')) continue;
      if (!isElementUsable(el)) continue;

      const r = el.getBoundingClientRect();
      if (r.top < vh * 0.58 || r.bottom > vh + 12) continue;
      if (r.width < 24 || r.width > 220 || r.height < 24 || r.height > 220) continue;

      let isVisualTile = false;
      if (el.tagName === 'IMG') {
        isVisualTile = Boolean(el.currentSrc || el.src || el.getAttribute('src'));
      } else if (el.tagName === 'A' && String(el.getAttribute('href') || '').includes('/photo/')) {
        isVisualTile = true;
      } else if (el.tagName === 'DIV' || el.tagName === 'SPAN') {
        const bg = window.getComputedStyle(el)?.backgroundImage || el.style?.backgroundImage || '';
        isVisualTile = Boolean(bg && bg.includes('url('));
      }

      if (!isVisualTile) continue;
      if (!isUnoccludedInViewport(el)) continue;

      visualTiles.push(el);
    }

    if (visualTiles.length < 2) return null;

    // Zu anklickbaren Items auflösen & verschachtelte Duplikate entfernen
    const resolved = visualTiles.map((tile) => resolveStackClickableItem(tile));
    const uniqueItems = Array.from(new Set(resolved));
    const leafItems = uniqueItems.filter((el) => !uniqueItems.some((other) => other !== el && el.contains(other)));

    if (leafItems.length < 2) return null;

    // Nach horizontalem Band (gleiche Y-Höhe ±36px) & gemeinsamem Elterncontainer (≤5 Ebenen) gruppieren
    const bands = [];
    for (const item of leafItems) {
      const r = item.getBoundingClientRect();
      const cy = r.top + r.height / 2;
      let matchedBand = bands.find((b) => {
        if (Math.abs(cy - b.centerY) > 36) return false;
        return Boolean(findSharedAncestor(b.items[0], item, 5));
      });
      if (!matchedBand) {
        matchedBand = { centerY: cy, items: [] };
        bands.push(matchedBand);
      }
      matchedBand.items.push(item);
    }

    let bestBand = null;
    for (const band of bands) {
      if (band.items.length >= 2 && (!bestBand || band.items.length > bestBand.items.length)) {
        bestBand = band;
      }
    }

    if (!bestBand) return null;

    bestBand.items.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    let sharedContainer = bestBand.items[0].parentElement || document.body;
    for (let i = 1; i < bestBand.items.length; i++) {
      const common = findSharedAncestor(sharedContainer, bestBand.items[i], 6);
      if (common) sharedContainer = common;
    }

    return { container: sharedContainer, items: bestBand.items };
  }

  /**
   * Ermittelt den Index des aktuell angezeigten Fotos innerhalb eines Stapel-Filmstrips
   * anhand von 4 priorisierten Signalen: ARIA-Status → URL-Photo-ID → Medien-URL → gemerkter Index.
   */
  function findActiveStackIndex(strip) {
    if (!strip || !strip.items || strip.items.length === 0) return 0;
    const { container, items } = strip;

    // 1. Explizite ARIA-Markierung am Item oder Kindknoten
    const ariaIdx = items.findIndex((el) => {
      if (
        el.getAttribute('aria-selected') === 'true' ||
        el.getAttribute('aria-current') === 'true' ||
        el.getAttribute('aria-current') === 'page' ||
        el.getAttribute('aria-pressed') === 'true'
      ) {
        return true;
      }
      return Boolean(
        el.querySelector('[aria-selected="true"], [aria-current="true"], [aria-current="page"], [aria-pressed="true"]')
      );
    });
    if (ariaIdx !== -1) return ariaIdx;

    // 2. Übereinstimmung mit der aktuellen Photo-ID in der URL
    const currentPhotoId = extractPhotoIdFromUrl(window.location.pathname || '');
    if (currentPhotoId) {
      const urlIdx = items.findIndex((el) => {
        const anchor = el.tagName === 'A' ? el : el.querySelector('a[href*="/photo/"]');
        const href = anchor?.getAttribute?.('href') || '';
        return Boolean(href && extractPhotoIdFromUrl(href) === currentPhotoId);
      });
      if (urlIdx !== -1) return urlIdx;
    }

    // 3. Abgleich des stabilen Basis-Medienkeys mit dem Hauptfoto im Viewer
    const mainPhoto = getMainViewerPhotoElement();
    const mainMediaKey = mainPhoto ? extractMediaKey(getElementMediaUrl(mainPhoto)) : '';
    if (mainMediaKey) {
      const mediaIdx = items.findIndex((el) => extractMediaKey(getElementMediaUrl(el)) === mainMediaKey);
      if (mediaIdx !== -1) return mediaIdx;
    }

    // 4. Zuletzt gemerkter Index für diesen Container
    if (stackIndexByContainer.has(container)) {
      const saved = stackIndexByContainer.get(container);
      if (saved >= 0 && saved < items.length) return saved;
    }

    return 0;
  }

  /**
   * Prüft synchron, ob aktuell ein Foto-Stapel geöffnet oder ein Öffnen-Button sichtbar ist.
   */
  function hasPhotoStack() {
    const strip = findOpenStackStrip();
    if (strip && strip.items.length >= 2) return true;
    return Boolean(findBestElement(SELECTORS.openStackBtn));
  }

  /**
   * Öffnet einen Foto-Stapel oder wechselt zum nächsten/vorherigen Bild im geöffneten Stapel (↑ / ↓).
   */
  function openOrCycleStack(direction = 1) {
    const strip = findOpenStackStrip();
    if (strip && strip.items.length >= 2) {
      const { container, items } = strip;
      const currentIdx = findActiveStackIndex(strip);
      const step = direction < 0 ? -1 : 1;
      const nextIdx = (currentIdx + step + items.length) % items.length;
      stackIndexByContainer.set(container, nextIdx);
      simulateClick(items[nextIdx]);

      return {
        ok: true,
        message: `📚 Stapel: Foto ${nextIdx + 1}/${items.length}`,
        tone: 'info',
        detail: `${nextIdx + 1}/${items.length}`,
      };
    }

    const openBtn = findBestElement(SELECTORS.openStackBtn);
    if (openBtn) {
      simulateClick(openBtn);
      return {
        ok: true,
        message: '📚 Foto-Stapel geöffnet',
        tone: 'success',
        detail: getPrimaryLabel(openBtn),
      };
    }

    return {
      ok: false,
      noStack: true,
      message: 'ℹ️ Kein Foto-Stapel für dieses Foto gefunden',
      tone: 'info',
    };
  }

  const SUBMENU_MORE_SPEC = {
    labels: ['Mehr', 'Mehr Optionen', 'Weitere Optionen', 'Weitere Aktionen', 'More', 'More options', 'More actions'],
    contains: ['mehr', 'more', 'weitere optionen', 'more options', 'weitere aktionen', 'more actions'],
    exclude: [],
    roles: '[role="menuitem"], [role="option"], button, [role="button"]',
    matchText: true,
    excludeNav: true,
  };

  const FILMSTRIP_TRIGGER_SELECTOR =
    'button, [role="button"], [aria-haspopup="menu"], [aria-haspopup="true"], [jsaction][aria-label], [jsaction][data-tooltip], [tabindex="0"][aria-label], [tabindex="0"][data-tooltip]';

  function hasExplicitMenuHint(btn) {
    if (!btn) return false;
    const hasPopup = btn.getAttribute('aria-haspopup');
    if (hasPopup === 'menu' || hasPopup === 'true') return true;
    const lbl = normalize(getPrimaryLabel(btn));
    if (!lbl) return false;
    return (
      SELECTORS.stackOptionsBtn.labels.map(normalize).includes(lbl) ||
      lbl.includes('option') ||
      lbl.includes('menü') ||
      lbl.includes('menu') ||
      lbl.includes('mehr') ||
      lbl.includes('more') ||
      lbl === 'more_vert' ||
      lbl === 'more_horiz'
    );
  }

  function isElementConnectedAndNotDisplayNone(el) {
    if (!el || el.nodeType !== 1 || !el.isConnected) return false;
    if (el.hidden || el.closest('[hidden], [inert]')) return false;
    const style = window.getComputedStyle(el);
    if (!style || style.display === 'none') return false;
    return true;
  }

  async function closeOpenedMenuReliably(menuEl, triggerEl) {
    dispatchSyntheticKey('Escape', 'Escape', 27, menuEl || document.activeElement || document.body);
    dispatchSyntheticKey('Escape', 'Escape', 27, document.activeElement || document.body);
    dispatchSyntheticKey('Escape', 'Escape', 27, document.body);

    const closedByEsc = await waitForCondition(
      () => !menuEl?.isConnected || !getOpenMenus().includes(menuEl),
      { timeoutMs: 100 }
    );
    if (closedByEsc) return;

    if (triggerEl && triggerEl.isConnected) {
      simulateClick(triggerEl);
      await waitForCondition(
        () => !menuEl?.isConnected || !getOpenMenus().includes(menuEl),
        { timeoutMs: 100 }
      );
    }
  }

  /**
   * Sammelt potenzielle Drei-Punkte-Menü-Buttons am unteren Stapel-Filmstrip in strikter Priorität
   * (unterstützt CSS-Hover-versteckte Buttons und schließt die obere Toolbar komplett aus).
   */
  function collectFilmstripMenuTriggers(strip, activeItem) {
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    const topToolbarCutoff = Math.min(140, vh * 0.25);
    const thumbSet = new Set(strip.items);
    const activeRect = activeItem.getBoundingClientRect();
    const activeCx = activeRect.left + activeRect.width / 2;

    const seen = new Set();
    const ordered = [];

    const isFilmstripTriggerCandidate = (btn, { allowCssHoverHidden = false } = {}) => {
      if (!btn || seen.has(btn) || thumbSet.has(btn)) return false;
      if (isExtensionElement(btn) || isNavElement(btn)) return false;
      if (btn.closest('header, [role="banner"], [role="dialog"], [role="alertdialog"], [role="menu"]')) {
        return false;
      }
      if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') return false;
      if (strip.items.some((t) => btn.contains(t))) return false;

      const r = btn.getBoundingClientRect();
      if (r && r.height > 0 && r.top < topToolbarCutoff) return false;

      if (!allowCssHoverHidden) {
        return isElementUsable(btn, { ignoreViewport: true });
      }
      return isElementConnectedAndNotDisplayNone(btn);
    };

    const scoreTrigger = (btn) => {
      let score = 0;
      const lbl = normalize(getPrimaryLabel(btn));
      const textNorm = normalize(btn.textContent || '');
      const hasPopup = btn.getAttribute('aria-haspopup') === 'menu' || btn.getAttribute('aria-haspopup') === 'true';
      if (hasPopup) score += 50;
      if (btn.getAttribute('aria-expanded') !== null) score += 25;
      if (
        lbl &&
        (SELECTORS.stackOptionsBtn.labels.map(normalize).includes(lbl) ||
          lbl.includes('option') ||
          lbl.includes('menü') ||
          lbl.includes('menu') ||
          lbl.includes('mehr') ||
          lbl.includes('more') ||
          textNorm === 'more_vert' ||
          textNorm === 'more_horiz')
      ) {
        score += 40;
      }
      const r = btn.getBoundingClientRect();
      if (btn.querySelector?.('svg') && r.width > 0 && r.width <= 60 && r.height > 0 && r.height <= 60) {
        score += 15;
      }
      const style = window.getComputedStyle(btn);
      if (style?.visibility === 'hidden') {
        score -= 15;
      }
      const dist = Math.abs(r.left + r.width / 2 - activeCx);
      score -= Math.min(30, dist / 25);
      return score;
    };

    const addBucket = (elements) => {
      const unique = Array.from(elements).filter((el) => !seen.has(el));
      unique.sort((a, b) => scoreTrigger(b) - scoreTrigger(a));
      for (const el of unique) {
        seen.add(el);
        ordered.push(el);
      }
    };

    // Priorität 1: innerhalb des aktiven Thumbnails oder seiner bis zu 3 direkten Einzel-Wrapper
    const tier1 = [];
    let cur = activeItem;
    for (let depth = 0; depth <= 3 && cur && cur !== document.body && cur !== document.documentElement; depth++) {
      const containedThumbs = strip.items.filter((t) => cur.contains(t)).length;
      if (cur !== activeItem && containedThumbs > 1) break;
      for (const el of cur.querySelectorAll(FILMSTRIP_TRIGGER_SELECTOR)) {
        if (isFilmstripTriggerCandidate(el, { allowCssHoverHidden: true })) {
          tier1.push(el);
        }
      }
      cur = cur.parentElement;
    }
    addBucket(tier1);

    // Priorität 2: innerhalb des Filmstrip-Containers oder bis zu 2 Elterncontainer
    const tier2 = [];
    let sCur = strip.container;
    for (let depth = 0; depth <= 2 && sCur && sCur !== document.body && sCur !== document.documentElement; depth++) {
      for (const el of sCur.querySelectorAll(FILMSTRIP_TRIGGER_SELECTOR)) {
        const allowHidden = hasExplicitMenuHint(el);
        if (isFilmstripTriggerCandidate(el, { allowCssHoverHidden: allowHidden })) {
          tier2.push(el);
        }
      }
      sCur = sCur.parentElement;
    }
    addBucket(tier2);

    // Priorität 3: beliebige nutzbare Trigger in der unteren Viewport-Hälfte (ohne header/nav)
    const tier3 = [];
    for (const el of document.querySelectorAll(FILMSTRIP_TRIGGER_SELECTOR)) {
      if (!isFilmstripTriggerCandidate(el, { allowCssHoverHidden: false })) continue;
      const r = el.getBoundingClientRect();
      if (r.top >= vh * 0.50) {
        tier3.push(el);
      }
    }
    addBucket(tier3);

    return ordered;
  }

  /**
   * Sucht nach Fokus & Hover über dem aktiven Stapel-Thumbnail den dazugehörigen Menü-Button
   * (inkl. 2-stufigem Untermenü wie „Mehr“ → „Dieses Foto behalten, den Rest löschen“).
   */
  async function openThumbnailMenuAndClick(strip, itemSpec) {
    if (!strip || !strip.items || strip.items.length === 0) return { ok: false };
    const activeIdx = findActiveStackIndex(strip);
    const activeItem = strip.items[activeIdx];

    activeItem.focus?.();
    let hoverCur = activeItem;
    for (let depth = 0; depth <= 3 && hoverCur && hoverCur !== document.body && hoverCur !== document.documentElement; depth++) {
      const containedThumbs = strip.items.filter((t) => hoverCur.contains(t)).length;
      if (hoverCur !== activeItem && containedThumbs > 1) break;
      simulateHover(hoverCur);
      hoverCur = hoverCur.parentElement;
    }

    // Kurz warten, damit Hover-/Focus-basierte Drei-Punkte-Buttons ins DOM gerendert werden
    const triggers = await waitForCondition(
      () => {
        const list = collectFilmstripMenuTriggers(strip, activeItem);
        return list.length > 0 ? list : null;
      },
      { root: strip.container?.parentElement || document.body, timeoutMs: 240 }
    );

    if (!triggers || triggers.length === 0) {
      return { ok: false, reason: 'thumb-menu-trigger-not-found', triggerCount: 0 };
    }

    const maxTries = Math.min(5, triggers.length);
    for (let i = 0; i < maxTries; i++) {
      const trigger = triggers[i];
      const beforeMenus = new Set(getOpenMenus());
      const beforeDialogs = new Set(getOpenGoogleDialogs());
      simulateClick(trigger);

      const opened = await waitForCondition(
        () => {
          const directItem = findBestElement(itemSpec);
          if (directItem) return { kind: 'direct', item: directItem };

          const menus = getOpenMenus();
          const freshMenus = menus.filter((m) => !beforeMenus.has(m));
          if (freshMenus.length > 0) return { kind: 'menu', menu: freshMenus[freshMenus.length - 1] };

          const dialogs = getOpenGoogleDialogs();
          const freshDialogs = dialogs.filter((d) => !beforeDialogs.has(d));
          if (freshDialogs.length > 0) return { kind: 'menu', menu: freshDialogs[freshDialogs.length - 1] };

          return null;
        },
        { timeoutMs: 750 }
      );

      if (!opened) continue;

      if (opened.kind === 'direct') {
        simulateClick(opened.item);
        return { ok: true, element: opened.item, label: getPrimaryLabel(opened.item) };
      }

      const openedMenu = opened.menu;
      const item = findBestElement(itemSpec, { root: openedMenu });
      if (item) {
        simulateClick(item);
        return { ok: true, element: item, label: getPrimaryLabel(item) };
      }

      // 2-stufiges Untermenü prüfen (z. B. „Mehr“ / „More“ → gewünschter Eintrag)
      const subMore = findBestElement(SUBMENU_MORE_SPEC, { root: openedMenu });
      if (subMore) {
        const prevMenus = new Set(getOpenMenus());
        simulateHover(subMore);
        simulateClick(subMore);

        const subMatch = await waitForCondition(
          () => {
            const menus = getOpenMenus();
            const dialogs = getOpenGoogleDialogs();
            const orderedRoots = [
              ...menus.filter((m) => !prevMenus.has(m)),
              ...menus.filter((m) => prevMenus.has(m)),
              ...dialogs,
            ];
            for (const rootEl of orderedRoots) {
              const found = findBestElement(itemSpec, { root: rootEl });
              if (found) return found;
            }
            return findBestElement(itemSpec);
          },
          { timeoutMs: 800 }
        );

        if (subMatch) {
          simulateClick(subMatch);
          return { ok: true, element: subMatch, label: getPrimaryLabel(subMatch) };
        }
      }

      // Falsches Menü zuverlässig schließen und nächsten Kandidaten probieren
      await closeOpenedMenuReliably(openedMenu, trigger);
    }

    return { ok: false, reason: 'thumb-menu-item-not-found', triggerCount: triggers.length };
  }

  /**
   * Setzt im geöffneten Stapel das aktuelle Foto als Top-Foto (`t`) oder behält nur dieses (`r`).
   * Öffnet bewusst NIEMALS das Drei-Punkte-Menü oben rechts.
   */
  async function handleTopPick({ mode = 'setTopPick', autoConfirmDelete = true } = {}) {
    const keepOnly = mode === 'keepOnlyThis';
    const spec = keepOnly ? SELECTORS.keepOnlyThisBtn : SELECTORS.setTopPickBtn;
    let triggered = false;
    let lastDetail = mode;

    // Schritt 1: Direkter Button (falls bereits sichtbar)
    const directBtn = findBestElement(spec);
    if (directBtn) {
      simulateClick(directBtn);
      triggered = true;
    }

    // Schritt 2: Untere Filmstrip-Hover-Menüs am aktiven Stapel-Thumbnail
    if (!triggered) {
      const strip = findOpenStackStrip();
      if (strip && strip.items.length >= 2) {
        const thumbRes = await openThumbnailMenuAndClick(strip, spec);
        triggered = thumbRes.ok;
        if (!triggered) {
          lastDetail = `${mode}:${thumbRes.reason || 'failed'}(triggers=${thumbRes.triggerCount ?? 0})`;
        }
      } else {
        lastDetail = `${mode}:no-open-strip`;
      }
    }

    // Schritt 3: Nur spezifisches Stapel-Optionsmenü (niemals obere „Weitere Optionen“-Toolbar!)
    if (!triggered) {
      const menuRes = await openMenuAndClick(SELECTORS.stackOptionsBtn, spec);
      triggered = menuRes.ok;
      if (!triggered && menuRes.reason !== 'menu-trigger-not-found') {
        lastDetail = `${mode}:stack-options-${menuRes.reason}`;
      }
    }

    if (!triggered) {
      return {
        ok: false,
        message: '⚠️ Stapel-Menü nicht gefunden (Stapel geöffnet? Debug-Modus zeigt Details)',
        tone: 'warning',
        detail: lastDetail,
      };
    }

    if (!keepOnly) {
      return {
        ok: true,
        message: '👑 Als Top-Foto gesetzt',
        tone: 'success',
      };
    }

    if (!autoConfirmDelete) {
      return {
        ok: true,
        message: '👑 „Dieses behalten, Rest löschen“ – bitte bestätigen',
        tone: 'info',
      };
    }

    const findKeepConfirmBtn = (dialog) =>
      findBestElement(SELECTORS.confirmKeepOnlyThisBtn, { root: dialog }) ||
      findDeleteConfirmButton(dialog);

    const targetDialog = await waitForCondition(
      () => {
        const dialogs = getOpenGoogleDialogs();
        for (let i = dialogs.length - 1; i >= 0; i--) {
          if (findKeepConfirmBtn(dialogs[i])) return dialogs[i];
        }
        return null;
      },
      { timeoutMs: 2500 }
    );

    if (targetDialog) {
      await clickDialogConfirmReliably(findKeepConfirmBtn, targetDialog);
      return {
        ok: true,
        message: '👑 Nur dieses behalten (Rest gelöscht)',
        tone: 'success',
      };
    }

    return {
      ok: true,
      message: '👑 Nur dieses Foto behalten',
      tone: 'success',
    };
  }

  /**
   * Klickt auf den sichtbaren „Rückgängig“-Button im Google-Fotos-Snackbar unten links (Z / Strg+Z).
   */
  function triggerUndo() {
    const btn = findBestElement(SELECTORS.undoBtn, { preferBottom: true });
    if (!btn) {
      return {
        ok: false,
        message: 'ℹ️ Kein „Rückgängig“-Button sichtbar',
        tone: 'info',
      };
    }

    simulateClick(btn);
    return {
      ok: true,
      message: '↩️ Rückgängig ausgeführt',
      tone: 'success',
      detail: getPrimaryLabel(btn),
    };
  }

  /**
   * Erkennt, ob gerade ein sichtbares Video im Hauptbereich angezeigt wird.
   */
  function hasVisibleMainVideo() {
    const videos = Array.from(document.querySelectorAll('video'));
    return videos.some((v) => {
      if (!isElementUsable(v)) return false;
      const r = v.getBoundingClientRect();
      return r.width > 180 && r.height > 120;
    });
  }

  // ---------------------------------------------------------------------------
  // Bidirektionale Zoom-Erkennung & Umschaltung (Leertaste)
  // ---------------------------------------------------------------------------

  function resetZoomStateIfPathChanged() {
    const curPath = String(window.location.pathname || '');
    if (trackedZoomState.path !== curPath) {
      trackedZoomState = { path: curPath, zoomed: false };
    }
  }

  function getTransformScale(el) {
    if (!el) return 1;
    const tf = window.getComputedStyle(el)?.transform || el.style?.transform || '';
    if (!tf || tf === 'none') return 1;
    const mMatrix = tf.match(/matrix\(([^)]+)\)/i);
    if (mMatrix) {
      const parts = mMatrix[1].split(',').map((s) => parseFloat(s.trim()));
      if (parts.length >= 4 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
        return Math.hypot(parts[0], parts[1]);
      }
    }
    const mScale = tf.match(/scale(?:3d)?\(([^,)]+)/i);
    if (mScale) {
      const s = parseFloat(mScale[1]);
      if (!Number.isNaN(s)) return s;
    }
    return 1;
  }

  function getViewportCenterPhotoElement() {
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    if (typeof document.elementsFromPoint === 'function') {
      const stack = document.elementsFromPoint(vw / 2, vh / 2) || [];
      for (const el of stack) {
        if (isExtensionElement(el)) continue;
        if (el.closest('[role="dialog"], [role="menu"], nav, [role="navigation"]')) continue;
        if (el.tagName === 'IMG' || el.tagName === 'CANVAS') return el;
      }
    }
    return getMainViewerPhotoElement();
  }

  function hasVisualZoomSignal() {
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    const photo = getMainViewerPhotoElement();
    const centerEl = getViewportCenterPhotoElement();

    for (const target of [centerEl, photo]) {
      if (!target) continue;
      const cursor = String(window.getComputedStyle(target)?.cursor || target.style?.cursor || '').toLowerCase();
      if (cursor.includes('zoom-out') || cursor === 'grab' || cursor === 'grabbing' || cursor === 'move') {
        return true;
      }
    }

    if (photo) {
      const r = photo.getBoundingClientRect();
      if (r.width > vw * 1.03 || r.height > vh * 1.03) return true;
      if (getTransformScale(photo) > 1.05) return true;
      if (photo.parentElement && getTransformScale(photo.parentElement) > 1.05) return true;
    }

    return false;
  }

  /**
   * Prüft über 4 Signale, ob das aktuelle Foto gerade herangezoomt ist.
   */
  function isCurrentlyZoomed() {
    resetZoomStateIfPathChanged();

    const zoomInBtn = findBestElement(SELECTORS.zoomInBtn);
    const zoomOutBtn = findBestElement(SELECTORS.zoomOutBtn);
    const visualZoom = hasVisualZoomSignal();

    // 1. Eindeutiger Zoom-Out-Button ohne Zoom-In-Button, oder Dual-Button mit Zoom-Zustand
    if (zoomOutBtn && (!zoomInBtn || trackedZoomState.zoomed || visualZoom)) {
      return true;
    }

    // 2./3. Cursor (`zoom-out`/`grab`) oder vergrößerte Bildabmessungen / CSS-Scale
    if (visualZoom) {
      return true;
    }

    // 4. Getrackter Zustand (außer ein einzelner Label-Flip-Button steht wieder auf „Heranzoomen“)
    if (trackedZoomState.zoomed && !(zoomInBtn && !zoomOutBtn)) {
      return true;
    }

    return false;
  }

  /**
   * Synchroner Vorab-Check, ob die aktuelle Ansicht per Leertaste gezoomt werden kann.
   */
  function canZoomCurrentView() {
    if (findBestElement(SELECTORS.zoomInBtn) || findBestElement(SELECTORS.zoomOutBtn)) {
      return true;
    }
    if (hasVisibleMainVideo()) {
      return false;
    }
    return Boolean(getMainViewerPhotoElement());
  }

  /**
   * Schaltet den Foto-Zoom zuverlässig in BEIDE Richtungen um (Leertaste: rein ↔ raus).
   * Bei Videos wird die native Wiedergabe durchgereicht.
   */
  async function toggleZoom() {
    resetZoomStateIfPathChanged();

    const zoomInBtn = findBestElement(SELECTORS.zoomInBtn);
    const zoomOutBtn = findBestElement(SELECTORS.zoomOutBtn);

    if (isCurrentlyZoomed()) {
      let detail = 'zoom-out';

      // 1. Zoom-Out-Button (unterstützt Einzel-Flip-Button & mehrstufige `-`-Buttons)
      if (zoomOutBtn) {
        const hadZoomIn = Boolean(zoomInBtn);
        for (let step = 0; step < 5; step++) {
          const btn = findBestElement(SELECTORS.zoomOutBtn);
          if (!btn) break;
          simulateClick(btn);
          detail = getPrimaryLabel(btn);

          await new Promise((r) => setTimeout(r, 90));

          const nextOut = findBestElement(SELECTORS.zoomOutBtn);
          if (!nextOut) break; // Label wechselte zurück auf „Heranzoomen“
          if (hadZoomIn && !hasVisualZoomSignal()) break; // Dual-Button ohne erkennbaren Rest-Zoom
          if (!hasVisualZoomSignal() && !findBestElement(SELECTORS.zoomInBtn)) {
            // Einmal geklickt und kein visuelles Zoom-Signal mehr
            break;
          }
        }
      }

      // 2. Falls noch gezoomt (oder kein Zoom-Out-Button vorhanden): Klick / Doppelklick am geklammerten Zentrum
      const stillVisuallyZoomed = hasVisualZoomSignal();
      if (!zoomOutBtn || stillVisuallyZoomed) {
        const target = getViewportCenterPhotoElement() || getMainViewerPhotoElement();
        if (target) {
          const cursor = String(window.getComputedStyle(target)?.cursor || target.style?.cursor || '').toLowerCase();
          if (cursor.includes('zoom-out')) {
            simulateClick(target);
            detail = 'cursor-zoom-out';
          } else {
            simulateDoubleClick(target);
            detail = 'dblclick-zoom-out';
          }
          await new Promise((r) => setTimeout(r, 100));
        }
      }

      // 3. Letzter Fallback: natives Google-Fotos-Minus-Kürzel senden, falls noch sichtbar gezoomt
      for (let i = 0; i < 3 && hasVisualZoomSignal(); i++) {
        dispatchSyntheticKey('-', 'Minus', 189, document.body);
        detail = 'minus-key-zoom-out';
        await new Promise((r) => setTimeout(r, 80));
      }

      trackedZoomState = { path: String(window.location.pathname || ''), zoomed: false };
      return {
        ok: true,
        message: '🔍 Zoom zurückgesetzt',
        tone: 'info',
        detail,
      };
    }

    // Zoom IN
    if (zoomInBtn) {
      simulateClick(zoomInBtn);
      trackedZoomState = { path: String(window.location.pathname || ''), zoomed: true };
      return {
        ok: true,
        message: '🔍 Herangezoomt',
        tone: 'info',
        detail: getPrimaryLabel(zoomInBtn),
      };
    }

    if (hasVisibleMainVideo()) {
      return {
        ok: false,
        passthrough: true,
        message: '⏯ Video-Wiedergabe',
        tone: 'info',
      };
    }

    const photo = getMainViewerPhotoElement();
    if (photo) {
      const cursor = String(window.getComputedStyle(photo)?.cursor || photo.style?.cursor || '').toLowerCase();
      if (cursor.includes('zoom-in')) {
        simulateClick(photo);
      } else {
        simulateDoubleClick(photo);
      }
      trackedZoomState = { path: String(window.location.pathname || ''), zoomed: true };
      return {
        ok: true,
        message: '🔍 Herangezoomt',
        tone: 'info',
        detail: cursor.includes('zoom-in') ? 'cursor-zoom-in' : 'photo-dblclick-in',
      };
    }

    return {
      ok: false,
      passthrough: true,
      message: 'ℹ️ Kein Bild zum Zoomen gefunden',
      tone: 'info',
    };
  }

  /**
   * Debug-Scanner: Listet alle sichtbaren `aria-label`, `data-tooltip` und interaktiven Elemente
   * sauber in der DevTools-Konsole auf, damit geänderte Google-Labels sofort gefunden werden.
   */
  function debugScanLabels(reason = 'Manueller Scan') {
    const nodes = Array.from(
      document.querySelectorAll(
        '[aria-label], [data-tooltip], [title], button, [role="button"], [role="menuitem"], [role="option"], [role="tab"], [role="dialog"]'
      )
    );

    const rows = [];
    for (const el of nodes) {
      if (isExtensionElement(el)) continue;
      if (!isElementUsable(el, { ignoreViewport: true })) continue;

      const ariaLabel = el.getAttribute('aria-label') || '';
      const dataTooltip = el.getAttribute('data-tooltip') || '';
      const title = el.getAttribute('title') || '';
      const role = el.getAttribute('role') || '';
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50);

      if (!ariaLabel && !dataTooltip && !title && !text) continue;

      let container = 'page';
      if (el.closest('[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open]')) container = 'dialog';
      else if (el.closest('[role="menu"], [role="listbox"]')) container = 'menu';
      else if (el.closest('nav, [role="navigation"]')) container = 'nav';
      else if (el.closest('header, [role="toolbar"]')) container = 'toolbar';

      rows.push({
        container,
        tag: el.tagName.toLowerCase(),
        role,
        'aria-label': ariaLabel,
        'data-tooltip': dataTooltip,
        title,
        text,
      });
    }

    console.groupCollapsed(`[Keyboard Pro DEBUG] ${reason} — ${rows.length} Elemente gefunden (${location.pathname})`);
    if (typeof console.table === 'function') {
      console.table(rows);
    } else {
      console.log(rows);
    }
    console.groupEnd();

    return rows.length;
  }

  // ---------------------------------------------------------------------------
  // Raster-Scanner & Lösch-Helfer (für Duplikat- & Ähnlichkeits-Filter)
  // ---------------------------------------------------------------------------

  /**
   * Sucht den scrollbaren Container des Google-Fotos-Rasters.
   */
  function findGridScrollContainer() {
    const sampleLink = Array.from(document.querySelectorAll('a[href*="/photo/"]')).find(
      (a) => !isExtensionElement(a) && !isNavElement(a) && !a.closest('[role="dialog"], [role="menu"]')
    );

    let cur = sampleLink?.parentElement || null;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const style = window.getComputedStyle(cur);
      const oy = String(style?.overflowY || '');
      if (
        (oy === 'auto' || oy === 'scroll' || oy === 'overlay') &&
        cur.scrollHeight > cur.clientHeight + 40
      ) {
        return cur;
      }
      cur = cur.parentElement;
    }

    const candidates = Array.from(document.querySelectorAll('main, [role="main"], section, div'));
    let bestContainer = null;
    let bestScrollHeight = 0;
    for (const el of candidates) {
      if (isExtensionElement(el) || isNavElement(el)) continue;
      if (el.closest('[role="dialog"], [role="alertdialog"], [role="menu"]')) continue;
      const style = window.getComputedStyle(el);
      const oy = String(style?.overflowY || '');
      if (
        (oy === 'auto' || oy === 'scroll' || oy === 'overlay') &&
        el.scrollHeight > el.clientHeight + 40 &&
        el.scrollHeight > bestScrollHeight
      ) {
        bestScrollHeight = el.scrollHeight;
        bestContainer = el;
      }
    }
    if (bestContainer) return bestContainer;

    return document.scrollingElement || document.documentElement || document.body;
  }

  function findNearestSectionDate(tile) {
    let cur = tile;
    for (let depth = 0; depth < 6 && cur && cur !== document.body; depth++) {
      let sib = cur.previousElementSibling;
      let steps = 0;
      while (sib && steps < 6) {
        if (sib.matches?.('h1, h2, h3, [role="heading"]')) {
          const text = (sib.textContent || '').replace(/\s+/g, ' ').trim();
          if (text) return text;
        }
        const nestedHeading = sib.querySelector?.('h1, h2, h3, [role="heading"]');
        if (nestedHeading) {
          const text = (nestedHeading.textContent || '').replace(/\s+/g, ' ').trim();
          if (text) return text;
        }
        sib = sib.previousElementSibling;
        steps++;
      }
      cur = cur.parentElement;
    }
    return '';
  }

  function detectTileVideoInfo(tile, ariaLabel) {
    let isVideo = false;
    let videoDuration = '';

    const labelStr = String(ariaLabel || '').trim();
    if (/^\s*(?:video|film|movie)\b/i.test(labelStr) || /\b(?:video|movie)\s*[–—\-:|]/i.test(labelStr)) {
      isVideo = true;
    }

    const searchRoot =
      tile.parentElement && tile.parentElement.querySelectorAll('a[href*="/photo/"]').length <= 1
        ? tile.parentElement
        : tile;

    if (!isVideo && searchRoot.querySelector('video')) {
      isVideo = true;
    }

    const textNodes = Array.from(searchRoot.querySelectorAll('span, div'));
    for (const el of textNodes) {
      if (isExtensionElement(el) || el.getAttribute('role') === 'checkbox') continue;
      if (el.children && el.children.length > 0) continue;
      const t = String(el.textContent || '').trim();
      if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(t)) {
        isVideo = true;
        videoDuration = t;
        break;
      }
    }

    if (!isVideo) {
      const labeledChildren = Array.from(searchRoot.querySelectorAll('[aria-label]'));
      for (const el of labeledChildren) {
        if (el === tile || isExtensionElement(el) || el.getAttribute('role') === 'checkbox') continue;
        const lbl = String(el.getAttribute('aria-label') || '').trim();
        if (/^\s*(?:video|film|movie|video abspielen|play video)\b/i.test(lbl)) {
          isVideo = true;
          break;
        }
      }
    }

    return { isVideo, videoDuration };
  }

  /**
   * Sammelt alle aktuell im Raster sichtbaren bzw. gemounteten Foto-Kacheln.
   */
  function collectVisibleGridPhotos(scrollContainer) {
    const sc = scrollContainer || findGridScrollContainer();
    const scrollTop = sc ? sc.scrollTop || 0 : 0;
    const maxTop = sc ? Math.max(0, (sc.scrollHeight || 0) - (sc.clientHeight || 0)) : 0;
    const scrollRatio = maxTop > 0 ? Math.min(1, Math.max(0, scrollTop / maxTop)) : 0;
    const links = Array.from(document.querySelectorAll('a[href*="/photo/"]'));
    const results = [];
    const seenIds = new Set();

    for (const tile of links) {
      if (isExtensionElement(tile) || isNavElement(tile)) continue;
      if (tile.closest('[role="dialog"], [role="alertdialog"], [role="menu"]')) continue;
      if (!isElementUsable(tile, { ignoreViewport: true })) continue;

      const href = String(tile.getAttribute('href') || '');
      const photoId = extractPhotoIdFromUrl(href);
      if (!photoId || seenIds.has(photoId)) continue;

      let thumbUrl = getElementMediaUrl(tile);
      if (
        !thumbUrl &&
        tile.parentElement &&
        tile.parentElement.querySelectorAll('a[href*="/photo/"]').length <= 1
      ) {
        thumbUrl = getElementMediaUrl(tile.parentElement);
      }
      if (!thumbUrl) continue;

      const ariaLabel =
        tile.getAttribute('aria-label') ||
        tile.querySelector('img')?.getAttribute('aria-label') ||
        tile.closest('[aria-label]')?.getAttribute('aria-label') ||
        '';
      const sectionDate = findNearestSectionDate(tile);
      const { isVideo, videoDuration } = detectTileVideoInfo(tile, ariaLabel);

      seenIds.add(photoId);
      results.push({
        photoId,
        href,
        thumbUrl,
        ariaLabel,
        sectionDate,
        scrollTop,
        scrollRatio,
        isVideo,
        videoDuration,
      });
    }

    return results;
  }

  /**
   * Wechselt aus der Einzelbild-Ansicht zurück in die Rasteransicht.
   */
  function exitPhotoViewToGrid() {
    const buttons = Array.from(document.querySelectorAll('button, [role="button"], a[href]')).filter((el) => {
      if (isExtensionElement(el) || !isElementUsable(el, { ignoreViewport: true })) return false;
      const r = el.getBoundingClientRect();
      return r.top < 120 && r.left < 140;
    });

    const backBtn = buttons.find((el) => {
      const lbl = normalize(getPrimaryLabel(el));
      return (
        lbl === 'zurück' ||
        lbl === 'back' ||
        lbl === 'ansicht beenden' ||
        lbl === 'schließen' ||
        lbl === 'close' ||
        lbl.startsWith('zurück ') ||
        lbl.startsWith('back ')
      );
    });

    if (backBtn) {
      simulateClick(backBtn);
      return { ok: true, message: '↩️ Zurück zur Rasteransicht', tone: 'info' };
    }

    if (typeof window.history?.back === 'function') {
      window.history.back();
      return { ok: true, message: '↩️ Zurück zur Rasteransicht', tone: 'info' };
    }

    return { ok: false, message: '⚠️ Konnte nicht zur Rasteransicht zurückkehren', tone: 'warning' };
  }

  function findGridTileLink(photoId) {
    const links = Array.from(document.querySelectorAll('a[href*="/photo/"]'));
    return (
      links.find((a) => {
        if (isExtensionElement(a) || a.closest('[role="dialog"], [role="menu"]')) return false;
        return extractPhotoIdFromUrl(String(a.getAttribute('href') || '')) === photoId;
      }) || null
    );
  }

  function isCheckboxChecked(el) {
    return Boolean(el && (el.getAttribute('aria-checked') === 'true' || el.checked === true));
  }

  const MATERIAL_TRASH_SVG_PREFIXES = [
    'm6 19c0 1.1',
    'm15 4v3h9v1h4v2',
    'm19 4h-3.5l-1-1h-5l-1 1h5v2h14',
    'm16 9v10h8v9h8',
    'm7 21q-.825',
    'm5 21v6h4v4h5v3h6v1h5v2h-1v15',
    'm280-120q-33',
  ];

  const TRASH_SVG_EXCLUDE_TERMS = [
    'abbrechen',
    'cancel',
    'schließen',
    'close',
    'auswahl aufheben',
    'clear selection',
    'teilen',
    'share',
    'hinzufügen',
    'add',
    'info',
    'download',
    'herunterladen',
    'favorit',
    'favorite',
    'bearbeiten',
    'edit',
    'zurück',
    'back',
    'mehr',
    'more',
    'suchen',
    'search',
    'album',
    'kopieren',
    'copy',
    'endgültig',
    'permanently',
    'leeren',
    'empty',
  ];

  const DAY_SELECT_EXCLUDE_TERMS = [
    'alle auswählen',
    'alle fotos auswählen',
    'alle elemente auswählen',
    'select all',
    'gesamten tag',
    'select day',
  ];

  function isMaterialTrashSvgButton(el) {
    if (!isVisibleActionButton(el, { topBarOnly: true })) return false;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    if (r.left < 120 && r.left <= vw * 0.35) return false;

    const labels = getElementLabels(el, true).map(normalize);
    if (labels.some((lbl) => TRASH_SVG_EXCLUDE_TERMS.some((term) => lbl.includes(term)))) {
      return false;
    }

    const paths = el.querySelectorAll('svg path');
    for (const p of paths) {
      const d = String(p.getAttribute('d') || '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
      if (d && MATERIAL_TRASH_SVG_PREFIXES.some((sig) => d.startsWith(sig) || d.includes(sig))) {
        return true;
      }
    }
    return false;
  }

  function findVisibleGridTrashBtn({ excludeSet = null, allowSvgFallback = false } = {}) {
    const candidates = Array.from(document.querySelectorAll(SELECTORS.deleteBtn.roles));
    let bestEl = null;
    let bestScore = 0;
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (!isVisibleActionButton(el, { topBarOnly: true })) continue;
      let score = scoreCandidate(el, SELECTORS.deleteBtn, i, candidates.length);
      if (score > 0 && (!excludeSet || !excludeSet.has(el))) {
        score += 200;
      }
      if (score > bestScore) {
        bestScore = score;
        bestEl = el;
      }
    }
    if (bestEl) return bestEl;

    if (allowSvgFallback) {
      const svgBtns = Array.from(document.querySelectorAll('button, [role="button"]')).filter(
        (el) => isMaterialTrashSvgButton(el)
      );
      if (svgBtns.length > 0) {
        return svgBtns.find((el) => !excludeSet || !excludeSet.has(el)) || svgBtns[0];
      }
    }
    return null;
  }

  function isDayHeaderCheckbox(el) {
    if (!el) return false;
    if (el.closest?.('h1, h2, h3, [role="heading"]')) return true;
    const labels = getElementLabels(el, false).map(normalize);
    return labels.some((lbl) => DAY_SELECT_EXCLUDE_TERMS.some((term) => lbl.includes(term)));
  }

  function getCheckedCheckboxes() {
    return Array.from(
      document.querySelectorAll('[role="checkbox"][aria-checked="true"], input[type="checkbox"]')
    ).filter((el) => !isExtensionElement(el) && isCheckboxChecked(el));
  }

  async function clearGridSelection() {
    const clearSpec = {
      labels: ['Auswahl aufheben', 'Alle abwählen', 'Clear selection', 'Deselect'],
      contains: ['auswahl aufheben', 'alle abwählen', 'clear selection', 'deselect'],
      exclude: [],
      roles: 'button, [role="button"]',
      matchText: true,
      excludeNav: true,
    };
    const clearBtn = Array.from(document.querySelectorAll(clearSpec.roles)).find(
      (el) => isVisibleActionButton(el, { topBarOnly: true }) && scoreCandidate(el, clearSpec, 0, 1) > 0
    );
    if (clearBtn) {
      simulateClick(clearBtn);
    }

    const checkedBoxes = getCheckedCheckboxes();
    if (checkedBoxes.length > 0) {
      for (const box of checkedBoxes) {
        try {
          box.click();
        } catch (_) {
          // Ignorieren
        }
      }
      await new Promise((r) => setTimeout(r, 100));
      for (const box of getCheckedCheckboxes()) {
        try {
          simulateClick(box);
        } catch (_) {
          // Ignorieren
        }
      }
    } else if (!clearBtn) {
      return;
    }

    const cleared = await waitForCondition(() => getCheckedCheckboxes().length === 0, {
      timeoutMs: 400,
      pollMs: 50,
    });
    if (!cleared) {
      dispatchSyntheticKey('Escape', 'Escape', 27, document.activeElement || document.body);
      await waitForCondition(() => getCheckedCheckboxes().length === 0, {
        timeoutMs: 200,
        pollMs: 50,
      });
    }
  }

  function scrollContainerTo(sc, targetTop) {
    if (!sc) return;
    sc.scrollTop = targetTop;
    sc.dispatchEvent?.(new Event('scroll'));
    if (sc === document.scrollingElement || sc === document.documentElement || sc === document.body) {
      window.dispatchEvent?.(new Event('scroll'));
    }
    if (typeof WheelEvent === 'function') {
      try {
        sc.dispatchEvent?.(new WheelEvent('wheel', { deltaY: 1, bubbles: true, cancelable: true }));
      } catch (_) {
        // Ignorieren in eingeschränkten Test-Umgebungen
      }
    }
  }

  function getValidGridPhotoLinks(root = document) {
    const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    const raw = Array.from(scope.querySelectorAll('a[href*="/photo/"]'));
    const filtered = raw.filter(
      (tile) =>
        !isExtensionElement(tile) &&
        !isNavElement(tile) &&
        !tile.closest('[role="dialog"], [role="alertdialog"], [role="menu"]') &&
        isElementUsable(tile, { ignoreViewport: true })
    );
    if (filtered.length > 0 || scope === document) return filtered;
    return Array.from(document.querySelectorAll('a[href*="/photo/"]')).filter(
      (tile) =>
        !isExtensionElement(tile) &&
        !isNavElement(tile) &&
        !tile.closest('[role="dialog"], [role="alertdialog"], [role="menu"]') &&
        isElementUsable(tile, { ignoreViewport: true })
    );
  }

  function getMountedGridSignature(sc = null) {
    const links = getValidGridPhotoLinks(sc || document);
    if (links.length === 0) return '0';
    const firstId = extractPhotoIdFromUrl(String(links[0].getAttribute('href') || '')) || '';
    const midId =
      extractPhotoIdFromUrl(String(links[Math.floor(links.length / 2)].getAttribute('href') || '')) || '';
    const lastId = extractPhotoIdFromUrl(String(links[links.length - 1].getAttribute('href') || '')) || '';
    return `${links.length}:${firstId}:${midId}:${lastId}`;
  }

  function hasAnyMountedTarget(remainingMap) {
    if (!remainingMap || remainingMap.size === 0) return false;
    const links = Array.from(document.querySelectorAll('a[href*="/photo/"]'));
    for (const tile of links) {
      if (isExtensionElement(tile) || tile.closest('[role="dialog"], [role="menu"]')) continue;
      const photoId = extractPhotoIdFromUrl(String(tile.getAttribute('href') || ''));
      if (photoId && remainingMap.has(photoId)) return true;
    }
    return false;
  }

  function getMountedGridTimestampRange(sc = null) {
    const parser = globalThis.GPKPDuplicates?.parseGooglePhotosTimestamp;
    if (typeof parser !== 'function') return null;

    const validLinks = getValidGridPhotoLinks(sc || document);
    const vh = window.innerHeight || document.documentElement?.clientHeight || 800;

    let vpMinTs = Infinity;
    let vpMaxTs = -Infinity;
    let vpCount = 0;
    let allMinTs = Infinity;
    let allMaxTs = -Infinity;
    let allCount = 0;

    const maxSamples = 36;
    const sampleIndices = new Set();
    if (validLinks.length <= maxSamples) {
      for (let i = 0; i < validLinks.length; i++) sampleIndices.add(i);
    } else {
      for (let i = 0; i < maxSamples; i++) {
        sampleIndices.add(Math.round((i * (validLinks.length - 1)) / (maxSamples - 1)));
      }
    }

    for (const idx of sampleIndices) {
      const tile = validLinks[idx];
      const ariaLabel =
        tile.getAttribute('aria-label') ||
        tile.querySelector('img')?.getAttribute('aria-label') ||
        tile.closest('[aria-label]')?.getAttribute('aria-label') ||
        '';
      const sectionDate = findNearestSectionDate(tile);
      const parsed = parser(ariaLabel, sectionDate);
      const ts = parsed?.timestampMs;
      if (ts === null || ts === undefined || !Number.isFinite(ts)) continue;

      if (ts < allMinTs) allMinTs = ts;
      if (ts > allMaxTs) allMaxTs = ts;
      allCount++;

      const r = tile.getBoundingClientRect?.();
      if (r && r.width > 0 && r.height > 0 && r.bottom >= -150 && r.top <= vh + 150) {
        if (ts < vpMinTs) vpMinTs = ts;
        if (ts > vpMaxTs) vpMaxTs = ts;
        vpCount++;
      }
    }

    if (vpCount >= 1) {
      return { minTs: vpMinTs, maxTs: vpMaxTs, count: vpCount };
    }
    if (allCount >= 1) {
      return { minTs: allMinTs, maxTs: allMaxTs, count: allCount };
    }

    const headingScope = sc && typeof sc.querySelectorAll === 'function' ? sc : document;
    const headings = Array.from(headingScope.querySelectorAll('h1, h2, h3, [role="heading"]'));
    for (const h of headings) {
      if (isExtensionElement(h) || isNavElement(h)) continue;
      if (h.closest('[role="dialog"], [role="alertdialog"], [role="menu"]')) continue;
      const text = (h.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const parsed = parser(text, '');
      const ts = parsed?.timestampMs;
      if (ts !== null && ts !== undefined && Number.isFinite(ts)) {
        if (ts < allMinTs) allMinTs = ts;
        if (ts > allMaxTs) allMaxTs = ts;
        allCount++;
      }
    }

    return allCount > 0 ? { minTs: allMinTs, maxTs: allMaxTs, count: allCount } : null;
  }

  async function waitForGridViewportAt(
    sc,
    targetTop,
    targetPhotoId,
    prevSig,
    { timeoutMs = 900, signal } = {}
  ) {
    const startAt = Date.now();
    scrollContainerTo(sc, targetTop);

    const settled = await waitForCondition(
      () => {
        if (targetPhotoId) {
          const hit = findGridTileLink(targetPhotoId);
          if (hit) return { hit, range: getMountedGridTimestampRange(sc) };
        }
        const sig = getMountedGridSignature(sc);
        const range = getMountedGridTimestampRange(sc);
        if (range && (sig !== prevSig || Date.now() - startAt >= 160)) {
          return { hit: null, range };
        }
        return null;
      },
      { timeoutMs, pollMs: 35, signal }
    );

    if (settled) return settled;

    if (!signal?.aborted) {
      const maxTop = Math.max(0, (sc.scrollHeight || 0) - (sc.clientHeight || 0));
      const nudgeTop = Math.max(0, Math.min(maxTop, targetTop + 40));
      scrollContainerTo(sc, nudgeTop);
      await delayWithAbort(180, signal);
    }
    return {
      hit: targetPhotoId ? findGridTileLink(targetPhotoId) : null,
      range: getMountedGridTimestampRange(sc),
    };
  }

  function createTimelineTracker(stepPx) {
    const mergeTol = Math.max(80, stepPx * 0.25);
    const minPairSep = Math.max(200, stepPx * 0.5);
    const samples = [];
    let descVotes = 0;
    let ascVotes = 0;
    let sortOrder = 'desc';

    const recomputeSortOrder = () => {
      descVotes = 0;
      ascVotes = 0;
      for (let i = 0; i < samples.length; i++) {
        for (let j = i + 1; j < samples.length; j++) {
          const a = samples[i];
          const b = samples[j];
          if (b.top - a.top < minPairSep) continue;
          if (a.minTs > b.maxTs) descVotes++;
          else if (b.minTs > a.maxTs) ascVotes++;
        }
      }
      if (descVotes >= 2 && ascVotes >= 2) {
        sortOrder = 'unsorted';
      } else if (ascVotes > descVotes) {
        sortOrder = 'asc';
      } else if (descVotes > ascVotes) {
        sortOrder = 'desc';
      }
    };

    const record = (top, range) => {
      if (!range || !Number.isFinite(top) || !Number.isFinite(range.minTs) || !Number.isFinite(range.maxTs)) {
        return;
      }
      const existing = samples.find((s) => Math.abs(s.top - top) <= mergeTol);
      if (existing) {
        existing.top = top;
        existing.minTs = range.minTs;
        existing.maxTs = range.maxTs;
      } else {
        samples.push({ top, minTs: range.minTs, maxTs: range.maxTs });
        samples.sort((a, b) => a.top - b.top);
      }
      recomputeSortOrder();
    };

    const clear = () => {
      samples.length = 0;
      descVotes = 0;
      ascVotes = 0;
    };

    const getTargetWindow = (target) => {
      const ts = target.timestampMs;
      const maxMs = target.dateSource === 'section' ? ts + 24 * 3600 * 1000 - 1 : ts;
      return { minMs: ts, maxMs };
    };

    const compareRangeToTarget = (range, win) => {
      if (range.minTs <= win.maxMs && range.maxTs >= win.minMs) return 'match';
      if (sortOrder === 'asc') {
        return win.maxMs < range.minTs ? 'go-up' : 'go-down';
      }
      return win.minMs > range.maxTs ? 'go-up' : 'go-down';
    };

    const computeBounds = (win, maxTop) => {
      let lo = 0;
      let hi = maxTop;
      let exactMatchTop = null;
      let loSample = null;
      let hiSample = null;

      if (sortOrder === 'unsorted' || samples.length === 0) {
        return { lo, hi, exactMatchTop, loSample, hiSample };
      }

      for (const s of samples) {
        const cmp = compareRangeToTarget(s, win);
        if (cmp === 'match') {
          if (exactMatchTop === null) exactMatchTop = s.top;
        } else if (cmp === 'go-down') {
          if (s.top >= lo) {
            lo = s.top;
            loSample = s;
          }
        } else if (cmp === 'go-up') {
          if (s.top <= hi) {
            hi = s.top;
            hiSample = s;
          }
        }
      }

      if (lo > hi) {
        lo = 0;
        hi = maxTop;
        loSample = null;
        hiSample = null;
      }

      return { lo, hi, exactMatchTop, loSample, hiSample };
    };

    const interpolateProbe = (lo, hi, loSample, hiSample, win) => {
      if (!loSample || !hiSample || hi <= lo) {
        return Math.round((lo + hi) / 2);
      }
      const tTarget = (win.minMs + win.maxMs) / 2;
      const tLo = (loSample.minTs + loSample.maxTs) / 2;
      const tHi = (hiSample.minTs + hiSample.maxTs) / 2;
      const denom = tHi - tLo;
      if (Math.abs(denom) < 1) {
        return Math.round((lo + hi) / 2);
      }
      const rawFrac = (tTarget - tLo) / denom;
      const frac = Math.min(0.88, Math.max(0.12, rawFrac));
      return Math.round(lo + frac * (hi - lo));
    };

    return {
      samples,
      get sortOrder() {
        return sortOrder;
      },
      get hasOrderEvidence() {
        return descVotes > 0 || ascVotes > 0;
      },
      record,
      clear,
      getTargetWindow,
      compareRangeToTarget,
      computeBounds,
      interpolateProbe,
    };
  }

  async function seekGridByTimestamp(sc, target, { tracker = null, onLanded = null, signal } = {}) {
    if (!sc || !target || !Number.isFinite(target.timestampMs)) return null;
    const immediateHit = findGridTileLink(target.photoId);
    if (immediateHit) return immediateHit;

    const maxTop = Math.max(0, (sc.scrollHeight || 0) - (sc.clientHeight || 0));
    if (maxTop <= 0) return findGridTileLink(target.photoId);

    const stepPx = Math.max(400, Math.round((sc.clientHeight || window.innerHeight || 800) * 0.8));
    const activeTracker = tracker || createTimelineTracker(stepPx);
    const win = activeTracker.getTargetWindow(target);

    if (activeTracker.samples.length === 0) {
      const initialRange = getMountedGridTimestampRange(sc);
      if (initialRange) activeTracker.record(sc.scrollTop || 0, initialRange);
    }

    const probeAndCheck = async (rawTop) => {
      const probeTop = Math.min(maxTop, Math.max(0, Math.round(rawTop)));
      const prevSig = getMountedGridSignature(sc);
      const { hit, range } = await waitForGridViewportAt(sc, probeTop, target.photoId, prevSig, {
        timeoutMs: 900,
        signal,
      });
      if (range) activeTracker.record(probeTop, range);
      const harvested = onLanded && !signal?.aborted ? Boolean(await onLanded(probeTop, range)) : false;
      return { found: Boolean(hit || harvested), hit, range, top: probeTop };
    };

    const scanLocalDateWindow = async (centerTop) => {
      const bufferMs = 3600 * 1000;
      const isPastInDir = (range, dir) => {
        if (!range) return false;
        const movingToNewer = activeTracker.sortOrder === 'asc' ? dir > 0 : dir < 0;
        if (movingToNewer) return range.minTs > win.maxMs + bufferMs;
        return range.maxTs < win.minMs - bufferMs;
      };

      for (const dir of [-1, 1]) {
        let hitBoundary = false;
        for (let k = 1; k <= 10 && !signal?.aborted; k++) {
          const desired = centerTop + dir * k * stepPx;
          const clamped = Math.min(maxTop, Math.max(0, Math.round(desired)));
          if (hitBoundary && (clamped === 0 || clamped === maxTop)) break;
          if (clamped === 0 || clamped === maxTop) hitBoundary = true;
          if (clamped === Math.round(centerTop)) continue;

          const res = await probeAndCheck(clamped);
          if (res.found) return res.hit || findGridTileLink(target.photoId);
          if (isPastInDir(res.range, dir)) break;
        }
      }
      return null;
    };

    let bounds = activeTracker.computeBounds(win, maxTop);
    let { lo, hi, loSample, hiSample } = bounds;

    // 1. Bereits kalibriertes exaktes Datumsfenster direkt prüfen
    if (bounds.exactMatchTop !== null) {
      if (Math.abs((sc.scrollTop || 0) - bounds.exactMatchTop) > 5) {
        const res = await probeAndCheck(bounds.exactMatchTop);
        if (res.found) return res.hit || findGridTileLink(target.photoId);
      }
      const localHit = await scanLocalDateWindow(bounds.exactMatchTop);
      return localHit || findGridTileLink(target.photoId);
    }

    // 2. Einmaliger Hint-Sprung über scrollRatio / scrollTop, falls innerhalb von [lo, hi]
    const hintTop =
      Number.isFinite(target.scrollRatio) && maxTop > 0
        ? Math.round(target.scrollRatio * maxTop)
        : Number.isFinite(target.scrollTop)
          ? Math.round(target.scrollTop)
          : null;
    if (
      hintTop !== null &&
      hintTop >= lo &&
      hintTop <= hi &&
      Math.abs(hintTop - (sc.scrollTop || 0)) > stepPx * 0.4 &&
      !signal?.aborted
    ) {
      const hintRes = await probeAndCheck(hintTop);
      if (hintRes.found) return hintRes.hit || findGridTileLink(target.photoId);
      bounds = activeTracker.computeBounds(win, maxTop);
      ({ lo, hi, loSample, hiSample } = bounds);
      if (bounds.exactMatchTop !== null) {
        const localHit = await scanLocalDateWindow(bounds.exactMatchTop);
        return localHit || findGridTileLink(target.photoId);
      }
    }

    // 2b. Sortierreihenfolge erst mit zweitem Messpunkt bestätigen, bevor ein Rand-Treffer das Intervall schließt
    if (
      !activeTracker.hasOrderEvidence &&
      hi - lo <= stepPx * 0.75 &&
      maxTop > stepPx &&
      !signal?.aborted
    ) {
      const refTop = activeTracker.samples[0]?.top ?? sc.scrollTop ?? 0;
      const exploreTop =
        refTop < maxTop * 0.4 ? Math.round(maxTop * 0.5) : Math.round(maxTop * 0.25);
      const exploreRes = await probeAndCheck(exploreTop);
      if (exploreRes.found) return exploreRes.hit || findGridTileLink(target.photoId);
      bounds = activeTracker.computeBounds(win, maxTop);
      ({ lo, hi, loSample, hiSample } = bounds);
      if (bounds.exactMatchTop !== null) {
        const localHit = await scanLocalDateWindow(bounds.exactMatchTop);
        return localHit || findGridTileLink(target.photoId);
      }
    }

    // 3. Interpolierte Binärsuche mit automatischer Anpassung bei Sortierungswechsel
    let emptyRetries = 0;
    const probedTops = new Set();
    for (
      let iter = 0;
      iter < 14 && !signal?.aborted && hi - lo > stepPx * 0.75 && activeTracker.sortOrder !== 'unsorted';
      iter++
    ) {
      const prevOrder = activeTracker.sortOrder;
      let probeTop =
        iter % 3 !== 2
          ? activeTracker.interpolateProbe(lo, hi, loSample, hiSample, win)
          : Math.round((lo + hi) / 2);

      if (probedTops.has(probeTop)) {
        probeTop = Math.round((lo + hi) / 2);
      }
      if (probeTop <= lo) probeTop = Math.min(hi, Math.round((lo + hi) / 2));
      if (probeTop >= hi) probeTop = Math.max(lo, Math.round((lo + hi) / 2));
      probedTops.add(probeTop);

      const res = await probeAndCheck(probeTop);
      if (res.found) return res.hit || findGridTileLink(target.photoId);

      if (!res.range) {
        emptyRetries++;
        if (emptyRetries >= 3) break;
        continue;
      }

      if (activeTracker.sortOrder !== prevOrder) {
        bounds = activeTracker.computeBounds(win, maxTop);
        ({ lo, hi, loSample, hiSample } = bounds);
        if (bounds.exactMatchTop !== null) {
          const localHit = await scanLocalDateWindow(bounds.exactMatchTop);
          return localHit || findGridTileLink(target.photoId);
        }
        continue;
      }

      const cmp = activeTracker.compareRangeToTarget(res.range, win);
      if (cmp === 'match') {
        const localHit = await scanLocalDateWindow(res.top);
        return localHit || findGridTileLink(target.photoId);
      }
      if (cmp === 'go-down') {
        lo = res.top;
        loSample = { top: res.top, minTs: res.range.minTs, maxTs: res.range.maxTs };
      } else {
        hi = res.top;
        hiSample = { top: res.top, minTs: res.range.minTs, maxTs: res.range.maxTs };
      }
    }

    // 4. Nach Konvergenz exakt um den Mittelpunkt innerhalb des Datumsfensters scannen
    if (!signal?.aborted && activeTracker.sortOrder !== 'unsorted') {
      const mid = Math.round((lo + hi) / 2);
      if (Math.abs((sc.scrollTop || 0) - mid) > 5) {
        const midRes = await probeAndCheck(mid);
        if (midRes.found) return midRes.hit || findGridTileLink(target.photoId);
      }
      const localHit = await scanLocalDateWindow(mid);
      if (localHit) return localHit;
    }

    return findGridTileLink(target.photoId);
  }

  async function binarySearchGridByTimestamp(sc, photoId, targetTimestampMs, { signal } = {}) {
    return seekGridByTimestamp(sc, { photoId, timestampMs: targetTimestampMs }, { signal });
  }

  async function findGridTileWithScroll(
    photoId,
    scrollTop,
    { scrollRatio = null, timestampMs = null, dateSource = '', scrollContainer = null, tracker = null, signal } = {}
  ) {
    let tile = findGridTileLink(photoId);
    if (!tile && !signal?.aborted) {
      const sc =
        scrollContainer &&
        scrollContainer.isConnected &&
        scrollContainer.scrollHeight > scrollContainer.clientHeight + 40
          ? scrollContainer
          : findGridScrollContainer();
      const maxTop = sc ? Math.max(0, (sc.scrollHeight || 0) - (sc.clientHeight || 0)) : 0;

      if (Number.isFinite(timestampMs) && sc) {
        tile = await seekGridByTimestamp(
          sc,
          { photoId, timestampMs, dateSource, scrollTop, scrollRatio },
          { tracker, signal }
        );
      } else {
        const anchors = [];
        if (scrollTop !== null && scrollTop !== undefined && Number.isFinite(scrollTop)) {
          anchors.push(scrollTop);
        }
        if (scrollRatio !== null && scrollRatio !== undefined && Number.isFinite(scrollRatio) && maxTop > 0) {
          anchors.push(Math.round(scrollRatio * maxTop));
        }

        if (anchors.length > 0 && sc) {
          const offsets = [];
          const seenOffsets = new Set();
          const addOffset = (val) => {
            const clamped = maxTop > 0 ? Math.min(maxTop, Math.max(0, Math.round(val))) : Math.max(0, Math.round(val));
            if (!seenOffsets.has(clamped)) {
              seenOffsets.add(clamped);
              offsets.push(clamped);
            }
          };

          for (const a of anchors) addOffset(a);
          const deltas = [-450, 450, -1000, 1000, -2000, 2000];
          for (const d of deltas) addOffset(anchors[0] + d);

          for (let idx = 0; idx < offsets.length && !signal?.aborted; idx++) {
            scrollContainerTo(sc, offsets[idx]);
            tile = await waitForCondition(() => findGridTileLink(photoId), {
              timeoutMs: idx === 0 ? 900 : 500,
              pollMs: 60,
              signal,
            });
            if (tile) break;
          }
        }
      }
    }

    if (tile) {
      tile.scrollIntoView?.({ block: 'center' });
      await new Promise((r) => setTimeout(r, 100));
      tile = findGridTileLink(photoId) || tile;
    }
    return tile || null;
  }

  let preferPointerSequenceForCheckbox = false;

  function readGridSelectionCount() {
    const nodes = Array.from(
      document.querySelectorAll('header, [role="toolbar"], [role="banner"], h1, h2, h3, span, div')
    );
    for (const el of nodes) {
      if (isExtensionElement(el) || !el.isConnected || el.hidden) continue;
      const style = window.getComputedStyle(el);
      if (style && (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse')) {
        continue;
      }
      const r = el.getBoundingClientRect();
      if (!r || r.width <= 0 || r.height <= 0 || r.top < -4 || r.top >= 140) continue;
      const text = String(el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text || text.length > 40) continue;
      const m = text.match(/^(\d[\d.,\s]*)\s+(?:ausgewählt|selected)\b/i);
      if (m) {
        const digits = m[1].replace(/[.,\s]/g, '');
        const parsed = parseInt(digits, 10);
        if (!Number.isNaN(parsed)) return parsed;
      }
    }
    return null;
  }

  function findTileCheckbox(tile) {
    let cur = tile;
    for (let depth = 0; depth < 5 && cur && cur !== document.body; depth++) {
      const photoLinks = Array.from(cur.querySelectorAll('a[href*="/photo/"]'));
      const distinctIds = new Set(
        photoLinks.map((a) => extractPhotoIdFromUrl(String(a.getAttribute('href') || ''))).filter(Boolean)
      );
      if (distinctIds.size > 1) break;

      const rawSemantic = Array.from(
        cur.querySelectorAll('[role="checkbox"], input[type="checkbox"]')
      ).filter(
        (el) =>
          el !== tile &&
          !isExtensionElement(el) &&
          el.isConnected &&
          !el.hidden &&
          !el.closest('[hidden], [inert]') &&
          !isDayHeaderCheckbox(el)
      );
      if (rawSemantic.length > 0) {
        return { wrapper: cur, checkbox: rawSemantic[0] };
      }

      const genericNodes = Array.from(
        cur.querySelectorAll('button, [role="button"]')
      ).filter(
        (el) =>
          el !== tile &&
          !isExtensionElement(el) &&
          isElementConnectedAndNotDisplayNone(el) &&
          !isDayHeaderCheckbox(el)
      );
      const labeledCb = genericNodes.find((el) => {
        const lbl = normalize(getPrimaryLabel(el));
        return (
          lbl.startsWith('auswählen') ||
          lbl.startsWith('select') ||
          lbl.includes('foto auswählen') ||
          lbl.includes('select photo')
        );
      });
      if (labeledCb) return { wrapper: cur, checkbox: labeledCb };

      cur = cur.parentElement;
    }
    return null;
  }

  function isTileSelected(wrapper, checkbox) {
    return (
      isCheckboxChecked(checkbox) ||
      Boolean(wrapper?.querySelector?.('[role="checkbox"][aria-checked="true"]'))
    );
  }

  function dispatchPointerMouseSequence(el) {
    if (!el) return;
    const { clientX, clientY } = getClampedCenter(el);
    const common = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX,
      clientY,
      button: 0,
      buttons: 1,
    };
    try {
      if (typeof PointerEvent === 'function') {
        const pd = new PointerEvent('pointerdown', { ...common, pointerId: 1, pointerType: 'mouse', isPrimary: true });
        syntheticEvents.add(pd);
        el.dispatchEvent(pd);
      }
      const md = new MouseEvent('mousedown', common);
      syntheticEvents.add(md);
      el.dispatchEvent(md);
      if (typeof PointerEvent === 'function') {
        const pu = new PointerEvent('pointerup', { ...common, buttons: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true });
        syntheticEvents.add(pu);
        el.dispatchEvent(pu);
      }
      const mu = new MouseEvent('mouseup', { ...common, buttons: 0 });
      syntheticEvents.add(mu);
      el.dispatchEvent(mu);
    } catch (_) {
      // Fallback auf click()
    }
  }

  async function selectTileCheckbox(tile, wrapper, checkbox) {
    tile.focus?.();
    simulateHover(tile);
    if (wrapper && wrapper !== tile) {
      simulateHover(wrapper);
    }

    if (isTileSelected(wrapper, checkbox)) return true;

    const prevCount = readGridSelectionCount();
    const isSelectionConfirmed = () =>
      isTileSelected(wrapper, checkbox) ||
      (prevCount !== null && (readGridSelectionCount() || 0) > prevCount);

    if (preferPointerSequenceForCheckbox) {
      dispatchPointerMouseSequence(checkbox);
      if (!isSelectionConfirmed()) {
        checkbox.click();
      }
      const checkedPref = await waitForCondition(isSelectionConfirmed, {
        timeoutMs: 350,
        pollMs: 40,
      });
      return Boolean(checkedPref);
    }

    // 1. Zuerst einfacher Klick (verhindert Wiz-Doppeltoggle)
    checkbox.click();
    let checked = await waitForCondition(isSelectionConfirmed, {
      timeoutMs: 250,
      pollMs: 40,
    });
    if (checked) return true;

    // 2. Wiz jsaction-Sequenz: pointerdown -> mousedown -> pointerup -> mouseup,
    //    anschließend nur click() senden, falls noch nicht ausgewählt (kein Doppel-Toggle).
    dispatchPointerMouseSequence(checkbox);
    if (!isSelectionConfirmed()) {
      checkbox.click();
    }
    checked = await waitForCondition(isSelectionConfirmed, {
      timeoutMs: 400,
      pollMs: 40,
    });
    if (checked) {
      preferPointerSequenceForCheckbox = true;
    }
    return Boolean(checked);
  }

  function hasNewUndoSnackbar(existingUndo, existingUndoText) {
    const undo = findBestElement(SELECTORS.undoBtn, { preferBottom: true });
    if (!undo) return false;
    if (undo !== existingUndo) return true;
    const text = getUndoContainerText(undo);
    return Boolean(text && text !== existingUndoText);
  }

  function collectDeleteDiagnostics(photoId, pathAReason, pathBReason) {
    const topBarLabels = Array.from(document.querySelectorAll('button, [role="button"]'))
      .filter((el) => isVisibleActionButton(el, { topBarOnly: true }))
      .map((el) => getPrimaryLabel(el))
      .filter(Boolean)
      .slice(0, 12);
    return {
      photoId,
      pathAReason: pathAReason || '',
      pathBReason: pathBReason || '',
      checkedCount: getCheckedCheckboxes().length,
      openDialogCount: getOpenGoogleDialogs().length,
      visibleTopBarLabels: topBarLabels,
    };
  }

  async function exitViewerReliably() {
    exitPhotoViewToGrid();
    if (!String(window.location.pathname || '').includes('/photo/')) {
      return;
    }
    const left1 = await waitForCondition(() => !String(window.location.pathname || '').includes('/photo/'), {
      timeoutMs: 800,
      pollMs: 50,
    });
    if (left1) return;

    dispatchSyntheticKey('Escape', 'Escape', 27, document.activeElement || document.body);
    const left2 = await waitForCondition(() => !String(window.location.pathname || '').includes('/photo/'), {
      timeoutMs: 800,
      pollMs: 50,
    });
    if (left2) return;

    if (typeof window.history?.back === 'function') {
      window.history.back();
      await waitForCondition(() => !String(window.location.pathname || '').includes('/photo/'), {
        timeoutMs: 1500,
        pollMs: 50,
      });
    }
  }

  /**
   * Löscht ein bestimmtes Foto aus dem Google-Fotos-Raster anhand seiner `photoId` mit strikter Nachprüfung:
   * - Pfad A: Checkbox auswählen → sichtbarer oberer Papierkorb (Label / Material-SVG / `#`) → verifizieren.
   * - Pfad B (Fallback): Auswahl bereinigen → Foto öffnen → Viewer-Löschbutton → verifizieren → zuverlässig zurück ins Raster.
   */
  async function deleteGridPhotoById(
    photoId,
    { scrollTop = null, scrollRatio = null, timestampMs = null, dateSource = '', autoConfirm = true, signal } = {}
  ) {
    if (!photoId) {
      return { ok: false, message: '⚠️ Ungültige Foto-ID', tone: 'warning', detail: 'invalid-photo-id' };
    }

    let pathAReason = '';
    let pathBReason = '';

    let tile = await findGridTileWithScroll(photoId, scrollTop, {
      scrollRatio,
      timestampMs,
      dateSource,
      signal,
    });
    if (!tile) {
      pathAReason = 'tile-not-found';
      console.warn('[Keyboard Pro] Delete-Diagnose:', collectDeleteDiagnostics(photoId, pathAReason, ''));
      return {
        ok: false,
        message: '⚠️ Foto im Raster nicht gefunden',
        tone: 'warning',
        detail: pathAReason,
      };
    }

    // Pfad A: Verifizierte Checkbox-Auswahl im Raster + aktiver oberer Papierkorb-Button (inkl. SVG & `#`-Fallback)
    await clearGridSelection();
    const beforeVisibleTrash = new Set(
      Array.from(document.querySelectorAll(SELECTORS.deleteBtn.roles)).filter((el) =>
        isVisibleActionButton(el, { topBarOnly: true })
      )
    );
    simulateHover(tile);
    if (tile.parentElement) simulateHover(tile.parentElement);

    const cbInfo = await waitForCondition(() => findTileCheckbox(tile), { timeoutMs: 250, pollMs: 50 });
    if (!cbInfo) {
      pathAReason = 'checkbox-not-found';
    } else {
      const checked = await selectTileCheckbox(tile, cbInfo.wrapper, cbInfo.checkbox);
      if (!checked) {
        pathAReason = 'checkbox-toggle-failed';
      } else {
        const existingUndo = findBestElement(SELECTORS.undoBtn, { preferBottom: true });
        const existingUndoText = getUndoContainerText(existingUndo);
        const visibleTrashBtn = await waitForCondition(
          () => findVisibleGridTrashBtn({ excludeSet: beforeVisibleTrash, allowSvgFallback: true }),
          { timeoutMs: 1500, pollMs: 60 }
        );
        const delRes = await deletePhoto({
          autoConfirm: true,
          directBtnOverride: visibleTrashBtn,
          requireVisibleDirectBtn: true,
          allowShortcutTrigger: !visibleTrashBtn,
          photoId,
        });
        if (delRes.ok) {
          const verified = await waitForCondition(
            () => !findGridTileLink(photoId) || hasNewUndoSnackbar(existingUndo, existingUndoText),
            { timeoutMs: 3000, pollMs: 60 }
          );
          if (verified) {
            return {
              ok: true,
              message: '🗑 In Papierkorb verschoben',
              tone: 'success',
              detail: visibleTrashBtn ? 'grid-checkbox-verified' : 'grid-shortcut-verified',
            };
          }
          pathAReason = 'grid-postcheck-not-deleted';
        } else {
          pathAReason = visibleTrashBtn
            ? delRes.detail || 'grid-delete-failed'
            : `no-grid-trash+${delRes.detail || 'shortcut-failed'}`;
        }
        await clearGridSelection();
      }
    }

    // Pfad B: Auswahl bereinigen → Foto öffnen → löschen → verifizieren → zurück zur Rasteransicht warten
    await clearGridSelection();
    const existingUndoBeforeB = findBestElement(SELECTORS.undoBtn, { preferBottom: true });
    const existingUndoTextB = getUndoContainerText(existingUndoBeforeB);
    tile = findGridTileLink(photoId);
    if (!tile) {
      if (hasNewUndoSnackbar(existingUndoBeforeB, existingUndoTextB)) {
        return {
          ok: true,
          message: '🗑 In Papierkorb verschoben',
          tone: 'success',
          detail: 'tile-already-trashed',
        };
      }
      pathBReason = 'tile-lost-before-open';
      console.warn('[Keyboard Pro] Delete-Diagnose:', collectDeleteDiagnostics(photoId, pathAReason, pathBReason));
      return {
        ok: false,
        message: '⚠️ Foto im Raster vor Öffnen verschwunden',
        tone: 'warning',
        detail: `${pathAReason} / ${pathBReason}`,
      };
    }

    const beforeDeleteBtns = new Set(
      Array.from(document.querySelectorAll('button, [role="button"], [role="menuitem"]'))
    );
    const findFreshDeleteBtn = () => {
      const roleCandidates = Array.from(document.querySelectorAll(SELECTORS.deleteBtn.roles)).filter(
        (el) => !beforeDeleteBtns.has(el)
      );
      const labeled = roleCandidates.find(
        (el) => scoreCandidate(el, SELECTORS.deleteBtn, 0, Math.max(1, roleCandidates.length)) > 0
      );
      if (labeled) return labeled;
      return roleCandidates.find((el) => isMaterialTrashSvgButton(el)) || null;
    };

    tile.click();
    const openedFast = await waitForCondition(
      () => String(window.location.pathname || '').includes(photoId) || Boolean(findFreshDeleteBtn()),
      { timeoutMs: 300, pollMs: 60 }
    );
    if (!openedFast) {
      simulateClick(tile);
    }

    const openedViewer = await waitForCondition(
      () => String(window.location.pathname || '').includes(photoId) || Boolean(findFreshDeleteBtn()),
      { timeoutMs: 3000, pollMs: 60 }
    );
    const enteredPhotoRoute = String(window.location.pathname || '').includes(photoId);

    let viewerTrashBtn = await waitForCondition(() => findFreshDeleteBtn(), {
      timeoutMs: 600,
      pollMs: 50,
    });
    if (!viewerTrashBtn && enteredPhotoRoute) {
      viewerTrashBtn = await waitForCondition(
        () => findVisibleGridTrashBtn({ excludeSet: beforeDeleteBtns, allowSvgFallback: true }),
        { timeoutMs: 1900, pollMs: 60 }
      );
    }

    if (!viewerTrashBtn && !enteredPhotoRoute) {
      pathBReason = 'viewer-delete-btn-not-found';
      if (openedViewer || String(window.location.pathname || '').includes('/photo/')) {
        await exitViewerReliably();
      }
      console.warn('[Keyboard Pro] Delete-Diagnose:', collectDeleteDiagnostics(photoId, pathAReason, pathBReason));
      return {
        ok: false,
        message: '⚠️ Löschbutton im geöffneten Foto nicht gefunden',
        tone: 'warning',
        detail: `${pathAReason} / ${pathBReason}`,
      };
    }

    let delRes = await deletePhoto({
      autoConfirm: true,
      directBtnOverride: viewerTrashBtn,
      allowShortcutTrigger: enteredPhotoRoute && !viewerTrashBtn,
      photoId,
    });

    if (delRes.ok) {
      const verified = await waitForCondition(() => {
        if (hasNewUndoSnackbar(existingUndoBeforeB, existingUndoTextB)) return true;
        if (enteredPhotoRoute) {
          return !String(window.location.pathname || '').includes(photoId);
        }
        return !findGridTileLink(photoId);
      }, { timeoutMs: 3000, pollMs: 60 });

      if (!verified) {
        pathBReason = 'postcheck-not-deleted';
        delRes = {
          ok: false,
          message: '⚠️ Foto wurde nicht gelöscht (Post-Check)',
          tone: 'warning',
          detail: `${pathAReason} / ${pathBReason}`,
        };
      } else {
        delRes = {
          ok: true,
          message: '🗑 In Papierkorb verschoben',
          tone: 'success',
          detail: viewerTrashBtn ? 'viewer-verified' : 'viewer-shortcut-verified',
        };
      }
    } else {
      pathBReason = delRes.detail || 'viewer-delete-failed';
      delRes = {
        ...delRes,
        detail: `${pathAReason} / ${pathBReason}`,
      };
    }

    if (!delRes.ok) {
      console.warn('[Keyboard Pro] Delete-Diagnose:', collectDeleteDiagnostics(photoId, pathAReason, pathBReason));
    }

    // Immer sauber zurück ins Raster wechseln und auf die Rückkehr warten
    await exitViewerReliably();
    await new Promise((r) => setTimeout(r, 150));

    return delRes;
  }

  function delayWithAbort(ms, signal) {
    if (ms <= 0 || signal?.aborted) return Promise.resolve();
    return new Promise((resolve) => {
      const id = setTimeout(() => {
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(id);
        resolve();
      };
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  /**
   * Markiert alle aktuell im DOM gemounteten Ziel-Kacheln (aus `remainingMap`) in einem Rutsch.
   * Kacheln ohne funktionierende Checkbox landen in `unselectableTargets`.
   */
  async function harvestMountedTargets(
    remainingMap,
    selectedChunk,
    unselectableTargets,
    { maxChunkSize = 150, signal, onSelectProgress } = {}
  ) {
    if (!remainingMap || remainingMap.size === 0) return 0;
    const links = Array.from(document.querySelectorAll('a[href*="/photo/"]'));
    let selectedHere = 0;

    for (const tile of links) {
      if (signal?.aborted || selectedChunk.length >= maxChunkSize) break;
      if (isExtensionElement(tile) || tile.closest('[role="dialog"], [role="menu"]')) continue;
      const photoId = extractPhotoIdFromUrl(String(tile.getAttribute('href') || ''));
      if (!photoId || !remainingMap.has(photoId)) continue;

      const target = remainingMap.get(photoId);
      simulateHover(tile);
      if (tile.parentElement) simulateHover(tile.parentElement);

      const cbInfo = await waitForCondition(() => findTileCheckbox(tile), {
        timeoutMs: 180,
        pollMs: 40,
        signal,
      });
      if (signal?.aborted) break;

      if (!cbInfo) {
        remainingMap.delete(photoId);
        unselectableTargets.push({ target, reason: 'checkbox-not-found' });
        continue;
      }

      const checked = await selectTileCheckbox(tile, cbInfo.wrapper, cbInfo.checkbox);
      if (signal?.aborted) break;

      remainingMap.delete(photoId);
      if (checked) {
        selectedChunk.push(target);
        selectedHere++;
        onSelectProgress?.(target);
        await delayWithAbort(30, signal);
      } else {
        unselectableTargets.push({ target, reason: 'checkbox-failed' });
      }
    }

    return selectedHere;
  }

  function findVisibleTopBarBtnBySpec(spec) {
    const candidates = Array.from(document.querySelectorAll(spec.roles || 'button, [role="button"]'));
    let bestEl = null;
    let bestScore = 0;
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (!isVisibleActionButton(el, { topBarOnly: true })) continue;
      const score = scoreCandidate(el, spec, i, candidates.length);
      if (score > bestScore) {
        bestScore = score;
        bestEl = el;
      }
    }
    return bestEl;
  }

  function findVisibleTopBarAddBtn() {
    const directAlbum = findVisibleTopBarBtnBySpec(SELECTORS.addToAlbumBtn);
    if (directAlbum) return { type: 'album', btn: directAlbum };
    const toolbarAdd = findVisibleTopBarBtnBySpec(SELECTORS.addToToolbarBtn);
    if (toolbarAdd) return { type: 'toolbar', btn: toolbarAdd };
    return null;
  }

  /**
   * Markiert alle Ziel-Fotos im Raster über gezielte Datums-Sprünge:
   * 1) Sofort-Ernte aller bereits gemounteten Kacheln + Zeitachsen-Kalibrierung
   * 2) Datumsgeführte Suche (interpolierte Binärsuche mit `createTimelineTracker`) für alle Ziele
   *    mit bekanntem Zeitstempel — ohne Begrenzung und sortiert (älteste → neueste)
   * 2b) Hinweis-Sprünge für kleine Mengen ohne Zeitstempel
   * 3) Einmaliger Single-Pass-Sweep NUR bei undatierten Zielen oder unsortierter Ansicht
   * Bei `onChunkFull` werden volle Chunks sofort geflusht.
   */
  async function runGridSelectionWorkflow(
    orderedTargets,
    { maxSelect = Infinity, maxChunkSize = 150, onChunkFull, onProgress, signal } = {}
  ) {
    const initialSc = findGridScrollContainer();
    const getActiveSc = () =>
      initialSc && initialSc.isConnected && initialSc.scrollHeight > initialSc.clientHeight + 40
        ? initialSc
        : findGridScrollContainer();
    const initialStepPx = Math.max(
      400,
      Math.round(((initialSc?.clientHeight || window.innerHeight || 800)) * 0.8)
    );
    const tracker = createTimelineTracker(initialStepPx);

    const remainingMap = new Map(orderedTargets.map((t) => [t.photoId, t]));
    const selectedChunk = [];
    let flushedSelectedCount = 0;
    const getTotalSelected = () => flushedSelectedCount + selectedChunk.length;
    const unselectableTargets = [];
    const totalCount = orderedTargets.length;
    const chunkLimit = Math.max(1, Math.min(400, maxChunkSize));
    const effectiveLimit = () => Math.min(chunkLimit, Math.max(0, maxSelect - flushedSelectedCount));
    const hasUndatedRemaining = () =>
      Array.from(remainingMap.values()).some((t) => !Number.isFinite(t.timestampMs));

    const emitSelecting = () => {
      onProgress?.({
        phase: 'selecting',
        index: Math.min(totalCount, getTotalSelected()),
        total: totalCount,
        selected: getTotalSelected(),
      });
    };

    const flushIfFull = async () => {
      if (typeof onChunkFull === 'function' && selectedChunk.length >= chunkLimit && !signal?.aborted) {
        const scNow = getActiveSc();
        const maxTopBefore = scNow ? Math.max(0, (scNow.scrollHeight || 0) - (scNow.clientHeight || 0)) : 0;
        const chunkCopy = selectedChunk.splice(0, selectedChunk.length);
        flushedSelectedCount += chunkCopy.length;
        await onChunkFull(chunkCopy);
        const scAfter = getActiveSc();
        const maxTopAfter = scAfter ? Math.max(0, (scAfter.scrollHeight || 0) - (scAfter.clientHeight || 0)) : 0;
        if (Math.abs(maxTopAfter - maxTopBefore) > 40) {
          tracker.clear();
        }
        return true;
      }
      return false;
    };

    const harvestStep = async () => {
      let flushedAny = false;
      while (!signal?.aborted && remainingMap.size > 0 && getTotalSelected() < maxSelect) {
        const cap = typeof onChunkFull === 'function' ? chunkLimit : effectiveLimit();
        if (cap <= 0) break;
        const selectedHere = await harvestMountedTargets(remainingMap, selectedChunk, unselectableTargets, {
          maxChunkSize: cap,
          signal,
          onSelectProgress: () => {
            emitSelecting();
          },
        });
        const didFlush = await flushIfFull();
        if (didFlush) flushedAny = true;
        if (!didFlush || selectedHere === 0) break;
      }
      return flushedAny;
    };

    // Phase 1: Bereits gemountete Kacheln sofort markieren & initiale Zeitachse kalibrieren
    await harvestStep();
    const scPhase1 = getActiveSc();
    const maxTopPhase1 = scPhase1 ? Math.max(0, (scPhase1.scrollHeight || 0) - (scPhase1.clientHeight || 0)) : 0;
    if (scPhase1 && maxTopPhase1 > 0) {
      const rangeNow = getMountedGridTimestampRange(scPhase1);
      if (rangeNow) tracker.record(scPhase1.scrollTop || 0, rangeNow);
    }

    // Phase 2: Datumsgeführte Direkt-Sprünge für ALLE Ziele mit Zeitstempel (älteste → neueste)
    const datedTargets = Array.from(remainingMap.values())
      .filter((t) => Number.isFinite(t.timestampMs))
      .sort((a, b) => a.timestampMs - b.timestampMs);

    if (datedTargets.length > 0 && !signal?.aborted && getTotalSelected() < maxSelect) {
      for (const target of datedTargets) {
        if (signal?.aborted || getTotalSelected() >= maxSelect || tracker.sortOrder === 'unsorted') break;
        if (!remainingMap.has(target.photoId)) continue;

        const scSeek = getActiveSc();
        if (!scSeek) break;

        onProgress?.({
          phase: 'seeking',
          selected: getTotalSelected(),
          total: totalCount,
          displayDate: target.displayDate || '',
        });

        const foundTile = await seekGridByTimestamp(scSeek, target, {
          tracker,
          signal,
          onLanded: async () => {
            if (hasAnyMountedTarget(remainingMap)) {
              await harvestStep();
            }
            return !remainingMap.has(target.photoId);
          },
        });

        if (foundTile && remainingMap.has(target.photoId) && !signal?.aborted) {
          await harvestStep();
        }
      }
    }

    // Phase 2b: Hinweis-Sprünge für kleine Mengen ohne Zeitstempel
    if (
      orderedTargets.length <= 12 &&
      remainingMap.size > 0 &&
      hasUndatedRemaining() &&
      !signal?.aborted &&
      getTotalSelected() < maxSelect
    ) {
      const undatedSnapshot = Array.from(remainingMap.values()).filter(
        (t) => !Number.isFinite(t.timestampMs)
      );
      for (const target of undatedSnapshot) {
        if (signal?.aborted || getTotalSelected() >= maxSelect) break;
        if (!remainingMap.has(target.photoId)) continue;
        emitSelecting();
        const foundTile = await findGridTileWithScroll(target.photoId, target.scrollTop, {
          scrollRatio: target.scrollRatio,
          timestampMs: target.timestampMs,
          dateSource: target.dateSource,
          scrollContainer: getActiveSc(),
          tracker,
          signal,
        });
        if (foundTile && remainingMap.has(target.photoId) && !signal?.aborted) {
          await harvestStep();
        }
      }
    }

    // Phase 3: Fallback-Single-Pass-Sweep NUR für undatierte Ziele oder unsortierte Ansicht
    const sc = getActiveSc();
    const initialMaxTop = sc ? Math.max(0, (sc.scrollHeight || 0) - (sc.clientHeight || 0)) : 0;
    if (
      sc &&
      initialMaxTop > 0 &&
      remainingMap.size > 0 &&
      !signal?.aborted &&
      getTotalSelected() < maxSelect &&
      (tracker.sortOrder === 'unsorted' || hasUndatedRemaining())
    ) {
      const stepPx = Math.max(400, Math.round((sc.clientHeight || window.innerHeight || 800) * 0.8));
      const remList = Array.from(remainingMap.values());
      const allHaveDeepScrollTop = remList.every(
        (t) => Number.isFinite(t.scrollTop) && t.scrollTop > 6000
      );
      const startTop = allHaveDeepScrollTop
        ? Math.max(0, Math.min(...remList.map((t) => t.scrollTop)) - 4000)
        : 0;

      const sweepRange = async (fromTop, toTopExclusive = null) => {
        let curTop = fromTop;
        let stagnantSteps = 0;
        let lastMaxTop = -1;

        while (!signal?.aborted && remainingMap.size > 0 && getTotalSelected() < maxSelect) {
          if (tracker.sortOrder !== 'unsorted' && !hasUndatedRemaining()) break;

          const maxTop = Math.max(0, (sc.scrollHeight || 0) - (sc.clientHeight || 0));
          const clampedTop = Math.min(maxTop, curTop);
          const atBottom = clampedTop >= maxTop - 15;
          const scrollPct = maxTop > 0 ? Math.min(100, Math.round((clampedTop / maxTop) * 100)) : 100;

          scrollContainerTo(sc, clampedTop);
          await delayWithAbort(220, signal);
          if (signal?.aborted) break;

          const maxTopBeforeHarvest = maxTop;
          const flushedHere = await harvestStep();
          onProgress?.({
            phase: 'sweeping',
            selected: getTotalSelected(),
            total: totalCount,
            scrollPct,
          });

          if (remainingMap.size === 0 || getTotalSelected() >= maxSelect) break;
          if (tracker.sortOrder !== 'unsorted' && !hasUndatedRemaining()) break;
          if (toTopExclusive !== null && clampedTop >= toTopExclusive) break;

          const newMaxTop = Math.max(0, (sc.scrollHeight || 0) - (sc.clientHeight || 0));
          if (flushedHere && newMaxTop < maxTopBeforeHarvest - 20) {
            stagnantSteps = 0;
            curTop = Math.max(fromTop, clampedTop - (maxTopBeforeHarvest - newMaxTop) - stepPx);
          } else if (atBottom && newMaxTop <= lastMaxTop + 5) {
            stagnantSteps++;
            if (stagnantSteps >= 5) break;
            await delayWithAbort(260, signal);
          } else {
            stagnantSteps = 0;
            curTop = clampedTop + stepPx;
          }
          lastMaxTop = newMaxTop;
        }
      };

      await sweepRange(startTop, null);
      if (
        startTop > 0 &&
        remainingMap.size > 0 &&
        !signal?.aborted &&
        getTotalSelected() < maxSelect &&
        (tracker.sortOrder === 'unsorted' || hasUndatedRemaining())
      ) {
        await sweepRange(0, startTop);
      }
    }

    return { remainingMap, selectedChunk, unselectableTargets };
  }

  /**
   * Markiert alle Ziel-Fotos im Raster per Checkbox (inkl. datumsgeführter Binärsuche und
   * Single-Pass-Sweep über tausende Bilder hinweg) und löscht sie gemeinsam in Batches.
   */
  async function deleteGridPhotosBatch(
    targets,
    { autoConfirm = true, batchSize = 150, onProgress, signal } = {}
  ) {
    const orderedTargets = [...(targets || [])].sort(
      (a, b) => (b.scrollTop || 0) - (a.scrollTop || 0)
    );
    const deletedSet = new Set();
    const failedReasons = [];
    let failed = 0;
    let batchDeletedCount = 0;
    let fallbackDeletedCount = 0;
    let abortedEarly = false;

    const safeBatchSize = Math.max(1, Math.min(400, batchSize || 150));

    await clearGridSelection();
    let beforeVisibleTrash = new Set(
      Array.from(document.querySelectorAll(SELECTORS.deleteBtn.roles)).filter((el) =>
        isVisibleActionButton(el, { topBarOnly: true })
      )
    );

    const flushFallbackQueue = [];

    const flushSelectedTrashChunk = async (chunkTargets) => {
      if (!chunkTargets || chunkTargets.length === 0 || signal?.aborted) return;

      onProgress?.({
        phase: 'trashing',
        count: chunkTargets.length,
        total: orderedTargets.length,
      });

      const mountedSelectedIds = chunkTargets
        .map((t) => t.photoId)
        .filter((id) => Boolean(findGridTileLink(id)));
      const existingUndo = findBestElement(SELECTORS.undoBtn, { preferBottom: true });
      const existingUndoText = getUndoContainerText(existingUndo);
      const countBeforeTrash = readGridSelectionCount();

      const visibleTrashBtn = await waitForCondition(
        () => findVisibleGridTrashBtn({ excludeSet: beforeVisibleTrash, allowSvgFallback: true }),
        { timeoutMs: 1500, pollMs: 60, signal }
      );

      const delRes = await deletePhoto({
        autoConfirm,
        directBtnOverride: visibleTrashBtn,
        requireVisibleDirectBtn: true,
        allowShortcutTrigger: !visibleTrashBtn,
        photoId: chunkTargets.length === 1 ? chunkTargets[0].photoId : null,
      });

      let verified = false;
      if (delRes.ok) {
        const verifyTimeout = Math.min(8000, 3000 + chunkTargets.length * 40);
        verified = Boolean(
          await waitForCondition(
            () => {
              if (hasNewUndoSnackbar(existingUndo, existingUndoText)) return true;
              const noChecked = getCheckedCheckboxes().length === 0;
              const countNow = readGridSelectionCount() ?? 0;
              if (
                mountedSelectedIds.length > 0 &&
                mountedSelectedIds.every((id) => !findGridTileLink(id)) &&
                noChecked &&
                countNow === 0
              ) {
                return true;
              }
              if (
                countBeforeTrash !== null &&
                countBeforeTrash >= chunkTargets.length &&
                countNow === 0 &&
                noChecked
              ) {
                return true;
              }
              return false;
            },
            { timeoutMs: verifyTimeout, pollMs: 60, signal }
          )
        );
      }

      if (verified) {
        for (const t of chunkTargets) {
          deletedSet.add(t.photoId);
        }
        batchDeletedCount += chunkTargets.length;
        await delayWithAbort(200, signal);
      } else {
        console.warn('[Keyboard Pro] Batch-Delete-Diagnose:', {
          chunkSize: chunkTargets.length,
          reason: delRes.detail || 'batch-postcheck-failed',
          countBeforeTrash,
          checkedCount: getCheckedCheckboxes().length,
          openDialogCount: getOpenGoogleDialogs().length,
        });
        await clearGridSelection();
        for (const t of chunkTargets) {
          flushFallbackQueue.push({ target: t, reason: delRes.detail || 'batch-postcheck-failed' });
        }
      }

      beforeVisibleTrash = new Set(
        Array.from(document.querySelectorAll(SELECTORS.deleteBtn.roles)).filter((el) =>
          isVisibleActionButton(el, { topBarOnly: true })
        )
      );
    };

    const { remainingMap, selectedChunk, unselectableTargets } = await runGridSelectionWorkflow(
      orderedTargets,
      {
        maxChunkSize: safeBatchSize,
        onChunkFull: flushSelectedTrashChunk,
        onProgress,
        signal,
      }
    );

    // Phase 4: Finalen Batch leeren
    if (selectedChunk.length > 0 && !signal?.aborted) {
      await flushSelectedTrashChunk(selectedChunk);
    }

    if (signal?.aborted) {
      abortedEarly = true;
      await clearGridSelection();
    }

    // Phase 5: Nicht gefundene Ziele direkt als tile-not-found zählen (kein erneuter Sweep!)
    if (!signal?.aborted && remainingMap.size > 0) {
      for (const target of remainingMap.values()) {
        if (!deletedSet.has(target.photoId)) {
          failed++;
          failedReasons.push('tile-not-found');
        }
      }
    }

    // Automatischer Einzel-Fallback NUR für im DOM gefundene, aber nicht gruppenlöschbare Kacheln
    const combinedFallbacks = [...unselectableTargets, ...flushFallbackQueue];
    const seenFallback = new Set();
    const uniqueFallbacks = [];
    for (const entry of combinedFallbacks) {
      const id = entry.target?.photoId;
      if (!id || deletedSet.has(id) || seenFallback.has(id)) continue;
      seenFallback.add(id);
      uniqueFallbacks.push(entry);
    }

    let consecutiveFailures = 0;
    for (let i = 0; i < uniqueFallbacks.length && !signal?.aborted; i++) {
      const { target } = uniqueFallbacks[i];
      onProgress?.({
        phase: 'fallback',
        index: i + 1,
        total: uniqueFallbacks.length,
      });

      const res = await deleteGridPhotoById(target.photoId, {
        href: target.href,
        scrollTop: target.scrollTop,
        scrollRatio: target.scrollRatio,
        timestampMs: target.timestampMs,
        dateSource: target.dateSource,
        autoConfirm,
        signal,
      });
      if (res?.ok) {
        deletedSet.add(target.photoId);
        fallbackDeletedCount++;
        consecutiveFailures = 0;
      } else {
        failed++;
        consecutiveFailures++;
        failedReasons.push(res?.detail || res?.message || 'unbekannt');
        if (consecutiveFailures >= 5 && i < uniqueFallbacks.length - 1) {
          abortedEarly = true;
          break;
        }
      }
      await delayWithAbort(150, signal);
    }

    return {
      deletedIds: Array.from(deletedSet),
      failed,
      failedReasons,
      batchDeletedCount,
      fallbackDeletedCount,
      abortedEarly,
    };
  }

  /**
   * Markiert ausgewählte Fotos im Raster (inkl. Binärsuche / Single-Pass-Sweep) und öffnet
   * anschließend Google Fotos’ „Zum Album hinzufügen“-Dialog für alle markierten Fotos zusammen.
   */
  async function addGridPhotosToAlbum(
    targets,
    { maxSelect = 200, onProgress, signal } = {}
  ) {
    const orderedTargets = [...(targets || [])].sort(
      (a, b) => (b.scrollTop || 0) - (a.scrollTop || 0)
    );
    if (orderedTargets.length === 0) {
      return {
        ok: false,
        selectedCount: 0,
        remainingCount: 0,
        albumDialogOpened: false,
        message: '⚠️ Keine Fotos ausgewählt',
        detail: 'no-targets',
      };
    }

    await clearGridSelection();
    const { selectedChunk } = await runGridSelectionWorkflow(orderedTargets, {
      maxSelect,
      maxChunkSize: maxSelect,
      onProgress,
      signal,
    });

    if (signal?.aborted) {
      await clearGridSelection();
      return {
        ok: false,
        selectedCount: 0,
        remainingCount: orderedTargets.length,
        albumDialogOpened: false,
        aborted: true,
        message: '⏹ Aktion abgebrochen',
        detail: 'aborted',
      };
    }

    if (selectedChunk.length === 0) {
      return {
        ok: false,
        selectedCount: 0,
        remainingCount: orderedTargets.length,
        albumDialogOpened: false,
        message: '⚠️ Keine der gewählten Fotos im Raster markierbar',
        detail: 'no-tiles-selected',
      };
    }

    const addTrigger = await waitForCondition(() => findVisibleTopBarAddBtn(), {
      timeoutMs: 1500,
      pollMs: 60,
      signal,
    });
    if (!addTrigger) {
      return {
        ok: false,
        selectedCount: selectedChunk.length,
        remainingCount: Math.max(0, orderedTargets.length - selectedChunk.length),
        albumDialogOpened: false,
        message: '⚠️ Button „Hinzufügen / Album“ in der oberen Leiste nicht gefunden',
        detail: 'add-btn-not-found',
      };
    }

    const beforeDialogs = new Set(getOpenGoogleDialogs());
    let menuClicked = false;

    if (addTrigger.type === 'album') {
      simulateClick(addTrigger.btn);
      menuClicked = true;
    } else {
      const beforeMenus = new Set(getOpenMenus());
      simulateClick(addTrigger.btn);
      const match = await waitForCondition(
        () => {
          const menus = getOpenMenus();
          const ordered = [
            ...menus.filter((m) => !beforeMenus.has(m)),
            ...menus.filter((m) => beforeMenus.has(m)),
          ];
          for (const menu of ordered) {
            const albumItem =
              findBestElement(SELECTORS.addToAlbumBtn, { root: menu }) ||
              findBestElement(SELECTORS.albumMenuChoice, { root: menu });
            if (albumItem) return albumItem;
          }
          return null;
        },
        { timeoutMs: 2200, pollMs: 50, signal }
      );
      if (match) {
        simulateClick(match);
        menuClicked = true;
      }
    }

    const albumDialog = menuClicked
      ? await waitForCondition(
          () => {
            const dialogs = getOpenGoogleDialogs();
            const fresh = dialogs.filter((d) => !beforeDialogs.has(d));
            if (fresh.length > 0) return fresh[fresh.length - 1];
            return dialogs.length > 0 ? dialogs[dialogs.length - 1] : null;
          },
          { timeoutMs: 2500, pollMs: 50, signal }
        )
      : null;

    if (albumDialog) {
      albumDialog.setAttribute('data-gpkp-album-dialog', 'true');
      getOrCreateAlbumState(albumDialog, 'dialog');
      syncAlbumHighlight(albumDialog, 'dialog', { resetToFirst: true });
    }

    return {
      ok: true,
      selectedCount: selectedChunk.length,
      remainingCount: Math.max(0, orderedTargets.length - selectedChunk.length),
      albumDialogOpened: Boolean(albumDialog),
    };
  }

  globalThis.GPKPActions = {
    SELECTORS,
    syntheticEvents,
    isElementUsable,
    findBestElement,
    waitForCondition,
    waitForElement,
    openMenuAndClick,
    hasOpenGoogleDialog,
    isPhotoView,
    hasVisibleMainVideo,
    hasPhotoStack,
    isCurrentlyZoomed,
    canZoomCurrentView,
    navigatePhoto,
    deletePhoto,
    confirmOpenDeleteDialog,
    toggleFavorite,
    archivePhoto,
    openAddToAlbum,
    handleAlbumMenuKey,
    openOrCycleStack,
    handleTopPick,
    triggerUndo,
    toggleZoom,
    findGridScrollContainer,
    collectVisibleGridPhotos,
    findGridTileWithScroll,
    exitPhotoViewToGrid,
    deleteGridPhotoById,
    deleteGridPhotosBatch,
    addGridPhotosToAlbum,
    debugScanLabels,
  };
})();
