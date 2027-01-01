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
        'Löschen',
        'Papierkorb',
        'Move to trash',
        'Move to bin',
        'Delete',
      ],
      contains: ['papierkorb verschieben', 'move to trash', 'move to bin'],
      exclude: ['abbrechen', 'cancel', 'endgültig', 'permanently', 'wiederherstellen', 'restore', 'leeren', 'empty'],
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
        'Move to trash',
        'Move to bin',
        'Trash',
        'Bin',
        'Delete',
        'Remove',
        'Got it',
        'Confirm',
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

    // Stapel-Optionsmenü (innerhalb eines geöffneten Foto-Stapels)
    stackOptionsBtn: {
      labels: [
        'Stapeloptionen',
        'Weitere Optionen für Stapel',
        'Stapel verwalten',
        'Weitere Optionen',
        'Stack options',
        'More stack options',
        'Manage stack',
        'More options',
      ],
      contains: ['stapeloptionen', 'stack options', 'stapel verwalten', 'manage stack', 'weitere optionen', 'more options'],
      exclude: [],
      roles: 'button, [role="button"]',
      matchText: false,
      excludeNav: true,
    },

    // Archivieren / Aus Archiv entfernen (E / V)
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

    // Zum Album hinzufügen (L / M) — Eintrag im Menü oder direkter Button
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

    // Foto-Stapel öffnen (S)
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

    // Als Top-Foto festlegen (T — Modus „setTopPick“)
    setTopPickBtn: {
      labels: [
        'Als Top-Foto festlegen',
        'Top-Foto festlegen',
        'Als beste Aufnahme festlegen',
        'Als Top-Auswahl festlegen',
        'Top-Foto',
        'Set as top pick',
        'Make top pick',
        'Pick as top photo',
        'Top pick',
      ],
      contains: ['als top-foto', 'top-foto festlegen', 'beste aufnahme', 'top pick'],
      exclude: ['abbrechen', 'cancel'],
      roles: '[role="menuitem"], [role="option"], button, [role="button"]',
      matchText: true,
      excludeNav: true,
    },

    // Nur dieses Foto behalten / Rest des Stapels löschen (T — Modus „keepOnlyThis“)
    keepOnlyThisBtn: {
      labels: [
        'Nur dieses behalten',
        'Nur dieses Foto behalten',
        'Nur diese behalten',
        'Rest löschen',
        'Keep only this',
        'Keep only this photo',
        'Keep this photo',
      ],
      contains: ['nur dieses behalten', 'nur dieses foto behalten', 'keep only this'],
      exclude: ['abbrechen', 'cancel'],
      roles: '[role="menuitem"], [role="option"], button, [role="button"]',
      matchText: true,
      excludeNav: true,
    },

    // Bestätigungsbutton für „Nur dieses behalten“ im Dialog
    confirmKeepOnlyThisBtn: {
      labels: [
        'Nur dieses behalten',
        'In Papierkorb verschieben',
        'In den Papierkorb verschieben',
        'Behalten',
        'Löschen',
        'Keep only this',
        'Move to trash',
        'Move to bin',
        'Keep',
        'Delete',
      ],
      contains: ['nur dieses behalten', 'keep only this', 'papierkorb verschieben', 'move to trash', 'move to bin'],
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

    // Zoom umschalten (Leertaste)
    zoomBtn: {
      labels: [
        'Heranzoomen',
        'Herauszoomen',
        'Zoomen',
        'Vergrößern',
        'Verkleinern',
        'Zoom umschalten',
        'Zoom in',
        'Zoom out',
        'Zoom',
        'Toggle zoom',
      ],
      contains: ['heranzoomen', 'herauszoomen', 'zoom in', 'zoom out'],
      exclude: [],
      roles: 'button, [role="button"]',
      matchText: false,
      excludeNav: true,
    },
  };

  /** Verfolgt von uns ausgelöste synthetische Events, damit content.js keine Endlosschleife auslöst. */
  const syntheticEvents = new WeakSet();

  /** Merkt sich den zuletzt gewählten Index pro Stapel-Leiste, falls kein aria-selected gesetzt ist. */
  const stackIndexByContainer = new WeakMap();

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
      el.closest('#gpkp-status-badge, #gpkp-toast-region, #gpkp-hud-dialog, #gpkp-album-filter-wrap, [data-gpkp-ui]')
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
   * Simuliert einen vollständigen Pointer-/Mausklick inkl. `el.click()`.
   */
  function simulateClick(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const clientX = rect.left + rect.width / 2;
    const clientY = rect.top + rect.height / 2;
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
   * Simuliert einen Doppelklick in der Mitte eines Elements (Zoom-Fallback).
   */
  function simulateDoubleClick(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const clientX = rect.left + rect.width / 2;
    const clientY = rect.top + rect.height / 2;
    const opts = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX,
      clientY,
      detail: 2,
      button: 0,
    };
    const ev = new MouseEvent('dblclick', opts);
    syntheticEvents.add(ev);
    el.dispatchEvent(ev);
    return true;
  }

  /**
   * Sendet ein synthetisches KeyboardEvent und markiert es in `syntheticEvents`,
   * damit unser eigener Capture-Listener es ignoriert.
   */
  function dispatchSyntheticKey(key, code, keyCode, target) {
    const recipient = target || document.activeElement || document.body || document;
    const init = {
      key,
      code,
      keyCode,
      which: keyCode,
      bubbles: true,
      cancelable: true,
      composed: true,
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
  function waitForCondition(predicate, { root = document.body, timeoutMs = 2500, signal } = {}) {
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

      const observer = new MutationObserver(scheduleCheck);
      observer.observe(observeTarget, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          'aria-hidden',
          'aria-label',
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
   * Prüft, ob ein Dialog-Element tatsächlich offen/aktiv ist (unterstützt auch 0×0-Wrapper von Google Wiz/MDC,
   * sofern sichtbare interaktive Elemente darin liegen).
   */
  function isDialogElementOpen(el) {
    if (!el || el.nodeType !== 1 || !el.isConnected) return false;
    if (isExtensionElement(el)) return false;
    if (el.hidden || el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;

    const style = window.getComputedStyle(el);
    if (!style || style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') {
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
        timeoutMs: 220,
      });
      if (closed) {
        return true;
      }

      if (attempt === maxAttempts && isDialogElementOpen(dialog)) {
        const retryBtn = findBtnInDialog(dialog) || btn;
        dispatchSyntheticKey('Enter', 'Enter', 13, retryBtn);
        const closedAfterEnter = await waitForCondition(() => !isDialogElementOpen(dialog), {
          timeoutMs: 220,
        });
        if (closedAfterEnter) {
          return true;
        }
      }
    }

    return !isDialogElementOpen(dialog);
  }

  /**
   * Liefert alle aktuell offenen, sichtbaren Menüs / Listboxen.
   */
  function getOpenMenus() {
    return Array.from(document.querySelectorAll('[role="menu"], [role="listbox"]')).filter(
      (el) => !isExtensionElement(el) && isElementUsable(el, { ignoreViewport: true })
    );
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
   */
  function isPhotoView() {
    const path = String(window.location.pathname || '');
    if (path.includes('/photo/') || path.includes('/share/')) return true;
    return Boolean(
      findBestElement(SELECTORS.prevPhoto) ||
        findBestElement(SELECTORS.nextPhoto) ||
        findBestElement(SELECTORS.favoriteBtn)
    );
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

  /**
   * Verschiebt das aktuelle Foto in den Papierkorb (X / Entf / Backspace).
   * Überspringt den Bestätigungsdialog standardmäßig automatisch.
   */
  async function deletePhoto({ autoConfirm = true } = {}) {
    const beforeDialogs = new Set(getOpenGoogleDialogs());
    const existingUndo = findBestElement(SELECTORS.undoBtn, { preferBottom: true });

    let triggered = false;
    const directBtn = findBestElement(SELECTORS.deleteBtn);
    if (directBtn) {
      simulateClick(directBtn);
      triggered = true;
    } else {
      const menuRes = await openMenuAndClick(SELECTORS.moreOptionsBtn, SELECTORS.deleteBtn);
      triggered = menuRes.ok;
    }

    if (!triggered) {
      return {
        ok: false,
        message: '⚠️ Button „In Papierkorb verschieben“ nicht gefunden',
        tone: 'warning',
      };
    }

    if (!autoConfirm) {
      return {
        ok: true,
        message: '🗑 Löschdialog geöffnet',
        tone: 'info',
      };
    }

    const outcome = await waitForCondition(
      () => {
        const dialogs = getOpenGoogleDialogs();
        const ordered = [
          ...dialogs.filter((d) => !beforeDialogs.has(d)).reverse(),
          ...dialogs.filter((d) => beforeDialogs.has(d)).reverse(),
        ];
        for (const dialog of ordered) {
          const confirmBtn = findDeleteConfirmButton(dialog);
          if (confirmBtn) {
            return { type: 'dialog', dialog, btn: confirmBtn };
          }
        }
        const undo = findBestElement(SELECTORS.undoBtn, { preferBottom: true });
        if (undo && undo !== existingUndo) {
          return { type: 'already-deleted', btn: undo };
        }
        return null;
      },
      { timeoutMs: 3500 }
    );

    if (!outcome) {
      return {
        ok: false,
        message: '⚠️ Bestätigungsdialog nicht gefunden',
        tone: 'warning',
      };
    }

    if (outcome.type === 'dialog') {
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
   * Sucht eine aktuell geöffnete Stapel-Thumbnailleiste (Filmstrip) in der Einzelbild-Ansicht.
   */
  function findOpenStackStrip() {
    const vh = window.innerHeight || document.documentElement.clientHeight || 1080;

    // 1. Semantisch beschriftete Stapel-Container
    const explicitContainers = Array.from(
      document.querySelectorAll(
        '[role="listbox"], [role="tablist"], [aria-label*="Stapel" i], [aria-label*="Stack" i]'
      )
    ).filter((el) => !isExtensionElement(el) && isElementUsable(el, { ignoreViewport: true }));

    for (const container of explicitContainers) {
      if (isNavElement(container)) continue;
      // Kein offenes Haupt-Album-Menü verwechseln
      if (container.closest('[role="dialog"], [role="menu"]')) continue;
      const items = Array.from(
        container.querySelectorAll('[role="option"], [role="tab"], button, [role="button"]')
      ).filter((item) => isElementUsable(item, { ignoreViewport: true }));
      if (items.length >= 2) {
        return { container, items };
      }
    }

    // 2. Heuristik für Google Fotos Filmstrip am unteren Rand (nur in der Einzelbild-Ansicht!)
    if (!isPhotoView()) return null;

    const thumbButtons = Array.from(document.querySelectorAll('button, [role="button"], [role="option"], [role="tab"]')).filter(
      (el) => {
        if (!isElementUsable(el) || isNavElement(el) || el.closest('[role="dialog"], [role="menu"]')) return false;
        const hasThumb = Boolean(el.querySelector('img'));
        if (!hasThumb) return false;
        const rect = el.getBoundingClientRect();
        return rect.top >= vh * 0.62 && rect.width >= 24 && rect.width <= 180 && rect.height >= 24 && rect.height <= 180;
      }
    );

    if (thumbButtons.length < 2) return null;

    // Gruppierung nach direktem Elterncontainer / Großelterncontainer
    const groups = new Map();
    for (const btn of thumbButtons) {
      const groupKey = btn.parentElement?.parentElement || btn.parentElement;
      if (!groupKey) continue;
      if (!groups.has(groupKey)) groups.set(groupKey, []);
      groups.get(groupKey).push(btn);
    }

    let bestGroup = null;
    for (const [container, items] of groups.entries()) {
      if (items.length >= 2 && (!bestGroup || items.length > bestGroup.items.length)) {
        bestGroup = { container, items };
      }
    }
    return bestGroup;
  }

  /**
   * Öffnet einen Foto-Stapel oder wechselt zum nächsten/vorherigen Bild im geöffneten Stapel (S / Shift+S).
   */
  function openOrCycleStack(direction = 1) {
    const strip = findOpenStackStrip();
    if (strip && strip.items.length >= 2) {
      const { container, items } = strip;
      let currentIdx = items.findIndex(
        (el) =>
          el.getAttribute('aria-selected') === 'true' ||
          el.getAttribute('aria-current') === 'true' ||
          el.getAttribute('aria-pressed') === 'true'
      );

      if (currentIdx === -1 && stackIndexByContainer.has(container)) {
        currentIdx = stackIndexByContainer.get(container);
      }
      if (currentIdx === -1 || currentIdx >= items.length) {
        currentIdx = 0;
      }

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
      message: 'ℹ️ Kein Foto-Stapel für dieses Foto gefunden',
      tone: 'info',
    };
  }

  /**
   * Setzt im geöffneten Stapel das aktuelle Foto als Top-Foto oder behält nur dieses (T).
   */
  async function handleTopPick({ mode = 'setTopPick', autoConfirmDelete = false } = {}) {
    const keepOnly = mode === 'keepOnlyThis';
    const spec = keepOnly ? SELECTORS.keepOnlyThisBtn : SELECTORS.setTopPickBtn;
    let triggered = false;

    const directBtn = findBestElement(spec);
    if (directBtn) {
      simulateClick(directBtn);
      triggered = true;
    } else {
      const menuRes = await openMenuAndClick(SELECTORS.stackOptionsBtn, spec);
      triggered = menuRes.ok;
    }

    if (!triggered) {
      return {
        ok: false,
        message: '⚠️ Stapel-Aktion nicht gefunden (Stapel geöffnet?)',
        tone: 'warning',
        detail: mode,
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
        message: '👑 „Nur dieses behalten“ – bitte bestätigen',
        tone: 'info',
      };
    }

    const findKeepConfirmBtn = (dialog) =>
      findBestElement(SELECTORS.confirmKeepOnlyThisBtn, { root: dialog });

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

  /**
   * Schaltet den Foto-Zoom um (Leertaste). Bei Videos wird die native Wiedergabe durchgereicht.
   */
  function toggleZoom() {
    const zoomBtn = findBestElement(SELECTORS.zoomBtn);
    if (zoomBtn) {
      simulateClick(zoomBtn);
      return {
        ok: true,
        message: '🔍 Zoom umgeschaltet',
        tone: 'info',
        detail: getPrimaryLabel(zoomBtn),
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

    // Fallback: größtes sichtbares Foto-<img> doppelt klicken
    const imgs = Array.from(document.querySelectorAll('img')).filter((img) => {
      if (!isElementUsable(img)) return false;
      const r = img.getBoundingClientRect();
      return r.width > 200 && r.height > 200;
    });

    imgs.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      return rb.width * rb.height - ra.width * ra.height;
    });

    if (imgs.length > 0) {
      simulateDoubleClick(imgs[0]);
      return {
        ok: true,
        message: '🔍 Zoom umgeschaltet',
        tone: 'info',
        detail: 'img-dblclick',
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
    debugScanLabels,
  };
})();
