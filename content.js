/**
 * Google Photos Keyboard Pro — Capture-Phase Keyboard Controller & HUD/Toast/Badge UI
 */
(() => {
  'use strict';

  const actions = globalThis.GPKPActions;
  if (!actions) {
    console.warn('[Keyboard Pro] GPKPActions wurde nicht geladen.');
    return;
  }

  // Doppelte Initialisierung vermeiden
  if (globalThis.__gpkpInitialized) return;
  globalThis.__gpkpInitialized = true;

  const DEFAULT_SETTINGS = {
    enabled: true,
    autoConfirmDelete: true,
    topPickMode: 'setTopPick', // 'setTopPick' | 'keepOnlyThis'
    showBadge: true,
    debugMode: false,
  };

  let settings = { ...DEFAULT_SETTINGS };
  let actionInFlight = false;
  let lastNavAt = 0;
  let toastTimer = 0;
  let lastToastMessage = '';
  let lastToastTone = 'default';
  let toastHovered = false;
  let toastFocused = false;
  let toastDuration = 2200;
  let priorFocusBeforeToastDismiss = null;
  let supportsDisplayTransition;

  // UI-Referenzen
  let badgeEl = null;
  let badgeTextEl = null;
  let toastRegionEl = null;
  let toastEl = null;
  let toastTextEl = null;
  let srLiveEl = null;
  let hudDialogEl = null;
  let hudChipsEl = null;

  const hasPopoverSupport = () =>
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

  /**
   * Prüft zuverlässig, ob discrete `display`-Transitions wirklich unterstützt werden (inkl. Firefox-Check).
   */
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
      return false;
    }
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }

  function supportsTopLayerExit() {
    return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
  }

  async function closeTopLayerElement(el, mode = 'dialog') {
    if (!el) return;
    if (mode === 'dialog' && !el.open) return;
    if (mode === 'popover') {
      const isOpen = hasPopoverSupport()
        ? el.matches(':popover-open')
        : el.classList.contains('gpkp-popover-fallback-open');
      if (!isOpen) return;
    }

    if (!supportsTopLayerExit()) {
      el.setAttribute('data-closing', '');
      const animations = typeof el.getAnimations === 'function' ? el.getAnimations({ subtree: true }) : [];
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 400)),
        ]);
      }
      if (!el.hasAttribute('data-closing')) return;
      el.removeAttribute('data-closing');
    }

    if (mode === 'dialog') {
      el.close();
    } else if (hasPopoverSupport()) {
      try {
        el.hidePopover();
      } catch (_) {
        // Ignorieren, falls bereits geschlossen
      }
    } else {
      el.classList.remove('gpkp-popover-fallback-open');
    }
  }

  // ---------------------------------------------------------------------------
  // Einstellungen laden & synchronisieren
  // ---------------------------------------------------------------------------

  async function loadSettings() {
    try {
      const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
      settings = { ...DEFAULT_SETTINGS, ...stored };
    } catch (err) {
      if (settings.debugMode) {
        console.warn('[Keyboard Pro] Einstellungen konnten nicht geladen werden:', err);
      }
      settings = { ...DEFAULT_SETTINGS };
    }
    syncUI();
  }

  function handleStorageChange(changes, areaName) {
    if (areaName !== 'sync') return;
    let changed = false;
    for (const [key, change] of Object.entries(changes)) {
      if (key in DEFAULT_SETTINGS && change.newValue !== undefined) {
        settings[key] = change.newValue;
        changed = true;
      }
    }
    if (changed) {
      syncUI();
      if (changes.debugMode?.newValue === true) {
        actions.debugScanLabels('Debug-Modus aktiviert');
      }
      if (changes.enabled && typeof changes.enabled.newValue === 'boolean') {
        showToast(
          changes.enabled.newValue ? '⌨️ Keyboard Pro aktiviert' : '⏸ Keyboard Pro pausiert',
          changes.enabled.newValue ? 'success' : 'info'
        );
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Eingabefeld-Schutz
  // ---------------------------------------------------------------------------

  function isEditableNode(node) {
    if (!node || node.nodeType !== 1) return false;
    const tag = node.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (node.isContentEditable) return true;
    const ce = node.getAttribute?.('contenteditable');
    if (ce !== null && ce !== undefined && ce !== 'false') return true;
    const role = node.getAttribute?.('role');
    if (role === 'textbox' || role === 'searchbox' || role === 'combobox') return true;
    return false;
  }

  function isInputFocused(event) {
    if (isEditableNode(event.target)) return true;
    if (isEditableNode(document.activeElement)) return true;
    if (typeof event.composedPath === 'function') {
      for (const node of event.composedPath()) {
        if (isEditableNode(node)) return true;
      }
    }
    if (event.target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"]')) {
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // UI-Komponenten (Status-Badge, Toast-Popover, Shortcut-HUD <dialog>)
  // ---------------------------------------------------------------------------

  const SHORTCUT_GROUPS = [
    {
      title: 'Navigation & Ansicht',
      items: [
        { keys: ['A', '←'], desc: 'Vorheriges Foto' },
        { keys: ['D', '→'], desc: 'Nächstes Foto' },
        { keys: ['Leertaste'], desc: 'Zoom umschalten (Video: Play/Pause)' },
        { keys: ['?'], desc: 'Diese Übersicht ein-/ausblenden' },
      ],
    },
    {
      title: 'Aussortieren & Organisieren',
      items: [
        { keys: ['X', 'Entf', '⌫'], desc: 'In Papierkorb verschieben' },
        { keys: ['F'], desc: 'Als Favorit markieren / entfernen' },
        { keys: ['E', 'V'], desc: 'Archivieren / Aus Archiv entfernen' },
        { keys: ['L', 'M'], desc: 'Zum Album hinzufügen (↑↓ + Enter)' },
        { keys: ['Z', 'Strg+Z'], desc: 'Rückgängig (Snackbar)' },
      ],
    },
    {
      title: 'Foto-Stapel (Stacks)',
      items: [
        { keys: ['S'], desc: 'Stapel öffnen / nächstes Foto' },
        { keys: ['⇧', 'S'], desc: 'Vorheriges Foto im Stapel' },
        { keys: ['T'], desc: 'Top-Foto setzen / Nur dieses behalten' },
      ],
    },
  ];

  function createKeyEl(label) {
    const kbd = document.createElement('kbd');
    kbd.className = 'gpkp-kbd';
    kbd.textContent = label;
    return kbd;
  }

  function ensureUI() {
    if (!document.body) return;

    // 1. Screenreader-Live-Region (Fallback für document.ariaNotify)
    if (!srLiveEl || !srLiveEl.isConnected) {
      srLiveEl = document.createElement('div');
      srLiveEl.id = 'gpkp-sr-live';
      srLiveEl.className = 'gpkp-sr-only';
      srLiveEl.setAttribute('aria-live', 'polite');
      srLiveEl.setAttribute('aria-atomic', 'true');
      srLiveEl.setAttribute('data-gpkp-ui', 'true');
      document.body.appendChild(srLiveEl);
    }

    // 2. Status-Badge unten rechts
    if (!badgeEl || !badgeEl.isConnected) {
      badgeEl = document.createElement('button');
      badgeEl.id = 'gpkp-status-badge';
      badgeEl.type = 'button';
      badgeEl.className = 'gpkp-badge';
      badgeEl.setAttribute('data-gpkp-ui', 'true');
      badgeEl.setAttribute('aria-label', 'Google Photos Keyboard Pro Status – Tastenkürzel anzeigen');
      badgeEl.title = 'Tastenkürzel-Übersicht anzeigen (?)';

      const dot = document.createElement('span');
      dot.className = 'gpkp-badge-dot';
      dot.setAttribute('aria-hidden', 'true');

      badgeTextEl = document.createElement('span');
      badgeTextEl.className = 'gpkp-badge-text';
      badgeTextEl.textContent = 'Keyboard Pro: AN';

      const hint = document.createElement('span');
      hint.className = 'gpkp-badge-hint';
      hint.setAttribute('aria-hidden', 'true');
      hint.textContent = '?';

      badgeEl.append(dot, badgeTextEl, hint);
      badgeEl.addEventListener('click', () => {
        toggleHud();
      });
      document.body.appendChild(badgeEl);
    }

    // 3. Toast-Container (popover="manual" nach Modern Web Guidance)
    if (!toastRegionEl || !toastRegionEl.isConnected) {
      toastRegionEl = document.createElement('div');
      toastRegionEl.id = 'gpkp-toast-region';
      toastRegionEl.className = 'gpkp-toast-region';
      toastRegionEl.setAttribute('role', 'region');
      toastRegionEl.setAttribute('aria-label', 'Google Photos Keyboard Pro Benachrichtigungen');
      toastRegionEl.setAttribute('data-gpkp-ui', 'true');

      toastEl = document.createElement('div');
      toastEl.id = 'gpkp-toast';
      toastEl.className = 'gpkp-toast';
      toastEl.setAttribute('popover', 'manual');
      toastEl.setAttribute('data-tone', 'default');

      toastTextEl = document.createElement('span');
      toastTextEl.className = 'gpkp-toast-text';

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'gpkp-toast-close';
      closeBtn.setAttribute('popovertarget', 'gpkp-toast');
      closeBtn.setAttribute('popovertargetaction', 'hide');
      closeBtn.setAttribute('aria-label', 'Benachrichtigung schließen');
      closeBtn.textContent = '×';

      closeBtn.addEventListener('click', (e) => {
        clearTimeout(toastTimer);
        toastTimer = 0;
        if (!hasPopoverSupport()) {
          e.preventDefault();
          toastEl.classList.remove('gpkp-popover-fallback-open');
        }
        if (priorFocusBeforeToastDismiss && priorFocusBeforeToastDismiss.isConnected) {
          priorFocusBeforeToastDismiss.focus?.();
          priorFocusBeforeToastDismiss = null;
        }
      });

      toastEl.addEventListener('pointerenter', () => {
        toastHovered = true;
        clearTimeout(toastTimer);
        toastTimer = 0;
      });
      toastEl.addEventListener('pointerleave', () => {
        toastHovered = false;
        scheduleToastHide();
      });
      toastEl.addEventListener('focusin', () => {
        if (!priorFocusBeforeToastDismiss && document.activeElement !== closeBtn) {
          priorFocusBeforeToastDismiss = document.activeElement;
        }
        toastFocused = true;
        clearTimeout(toastTimer);
        toastTimer = 0;
      });
      toastEl.addEventListener('focusout', (e) => {
        if (!toastEl.contains(e.relatedTarget)) {
          toastFocused = false;
          scheduleToastHide();
        }
      });

      toastEl.append(toastTextEl, closeBtn);
      toastRegionEl.appendChild(toastEl);
      document.body.appendChild(toastRegionEl);
    }

    // 4. Shortcut-Overlay HUD als natives modales <dialog>
    if (!hudDialogEl || !hudDialogEl.isConnected) {
      hudDialogEl = document.createElement('dialog');
      hudDialogEl.id = 'gpkp-hud-dialog';
      hudDialogEl.className = 'gpkp-hud';
      hudDialogEl.setAttribute('closedby', 'any');
      hudDialogEl.setAttribute('aria-labelledby', 'gpkp-hud-title');
      hudDialogEl.setAttribute('data-gpkp-ui', 'true');

      const header = document.createElement('div');
      header.className = 'gpkp-hud-header';

      const titleWrap = document.createElement('div');
      const title = document.createElement('h1');
      title.id = 'gpkp-hud-title';
      title.className = 'gpkp-hud-title';
      title.textContent = 'Google Photos Keyboard Pro';
      const subtitle = document.createElement('p');
      subtitle.className = 'gpkp-hud-subtitle';
      subtitle.textContent = 'Tastenkürzel zum schnellen Aussortieren (DE & EN)';
      titleWrap.append(title, subtitle);

      const closeHudBtn = document.createElement('button');
      closeHudBtn.type = 'button';
      closeHudBtn.className = 'gpkp-hud-close';
      closeHudBtn.setAttribute('autofocus', '');
      closeHudBtn.setAttribute('aria-label', 'Übersicht schließen');
      closeHudBtn.textContent = '×';
      closeHudBtn.addEventListener('click', () => {
        closeTopLayerElement(hudDialogEl, 'dialog');
      });

      header.append(titleWrap, closeHudBtn);

      const grid = document.createElement('div');
      grid.className = 'gpkp-hud-grid';

      for (const group of SHORTCUT_GROUPS) {
        const section = document.createElement('section');
        section.className = 'gpkp-hud-section';

        const h2 = document.createElement('h2');
        h2.className = 'gpkp-hud-section-title';
        h2.textContent = group.title;
        section.appendChild(h2);

        const list = document.createElement('dl');
        list.className = 'gpkp-hud-list';

        for (const item of group.items) {
          const row = document.createElement('div');
          row.className = 'gpkp-hud-row';

          const dt = document.createElement('dt');
          dt.className = 'gpkp-hud-keys';
          item.keys.forEach((k, idx) => {
            if (idx > 0) {
              const sep = document.createElement('span');
              sep.className = 'gpkp-hud-sep';
              sep.textContent = group.title === 'Foto-Stapel (Stacks)' && item.keys[0] === '⇧' ? '+' : '/';
              dt.appendChild(sep);
            }
            dt.appendChild(createKeyEl(k));
          });

          const dd = document.createElement('dd');
          dd.className = 'gpkp-hud-desc';
          dd.textContent = item.desc;

          row.append(dt, dd);
          list.appendChild(row);
        }

        section.appendChild(list);
        grid.appendChild(section);
      }

      const footer = document.createElement('div');
      footer.className = 'gpkp-hud-footer';
      hudChipsEl = document.createElement('div');
      hudChipsEl.className = 'gpkp-hud-chips';
      const footHint = document.createElement('span');
      footHint.className = 'gpkp-hud-foot-hint';
      footHint.textContent = 'Esc oder ? zum Schließen';
      footer.append(hudChipsEl, footHint);

      hudDialogEl.append(header, grid, footer);

      // Exit-Animation-Fallback abfangen
      hudDialogEl.addEventListener('cancel', (event) => {
        if (!supportsTopLayerExit()) {
          event.preventDefault();
          closeTopLayerElement(hudDialogEl, 'dialog');
        }
      });

      hudDialogEl.addEventListener('close', () => {
        hudDialogEl.returnValue = '';
      });

      // Light-Dismiss-Fallback für ältere Browser ohne <dialog closedby="any">
      if (!('closedBy' in HTMLDialogElement.prototype)) {
        const isOutside = (e) => {
          const r = hudDialogEl.getBoundingClientRect();
          return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        let pressedOutside = false;
        hudDialogEl.addEventListener('pointerdown', (e) => {
          pressedOutside = isOutside(e);
        });
        hudDialogEl.addEventListener('pointerup', (e) => {
          if (pressedOutside && isOutside(e)) {
            closeTopLayerElement(hudDialogEl, 'dialog');
          }
          pressedOutside = false;
        });
      }

      document.body.appendChild(hudDialogEl);
    }

    syncUI();
  }

  function syncUI() {
    if (badgeEl && badgeTextEl) {
      badgeEl.hidden = !settings.showBadge;
      badgeEl.dataset.active = String(Boolean(settings.enabled));
      badgeTextEl.textContent = settings.enabled ? 'Keyboard Pro: AN' : 'Keyboard Pro: PAUSIERT';
    }

    if (hudChipsEl) {
      hudChipsEl.textContent = '';
      const chips = [
        {
          label: settings.enabled ? 'Status: AN' : 'Status: PAUSIERT',
          active: settings.enabled,
        },
        {
          label: settings.autoConfirmDelete ? 'Auto-Löschen: AN' : 'Auto-Löschen: AUS',
          active: settings.autoConfirmDelete,
        },
        {
          label: settings.topPickMode === 'keepOnlyThis' ? 'Taste T: Nur dieses behalten' : 'Taste T: Top-Foto setzen',
          active: true,
        },
        {
          label: settings.debugMode ? 'Debug: AN' : 'Debug: AUS',
          active: settings.debugMode,
        },
      ];
      for (const chip of chips) {
        const span = document.createElement('span');
        span.className = 'gpkp-hud-chip';
        span.dataset.active = String(Boolean(chip.active));
        span.textContent = chip.label;
        hudChipsEl.appendChild(span);
      }
    }
  }

  function scheduleToastHide() {
    clearTimeout(toastTimer);
    toastTimer = 0;
    if (toastHovered || toastFocused) return;
    toastTimer = setTimeout(() => {
      toastTimer = 0;
      if (!toastHovered && !toastFocused && toastEl) {
        closeTopLayerElement(toastEl, 'popover');
      }
    }, toastDuration);
  }

  function announceForScreenReader(text) {
    if (typeof document.ariaNotify === 'function') {
      try {
        document.ariaNotify(text);
        return;
      } catch (_) {
        // Fallback auf Live-Region
      }
    }
    if (srLiveEl) {
      srLiveEl.textContent = '';
      requestAnimationFrame(() => {
        if (srLiveEl) srLiveEl.textContent = text;
      });
    }
  }

  function showToast(message, tone = 'default') {
    ensureUI();
    if (!toastEl || !toastTextEl) return;

    toastEl.removeAttribute('data-closing');
    toastEl.setAttribute('data-tone', tone);
    toastTextEl.textContent = message;

    // Vorangegangene Ankündigung aktualisieren
    lastToastMessage = message;
    lastToastTone = tone;
    toastDuration = tone === 'warning' || tone === 'error' ? 3500 : 2200;

    if (hasPopoverSupport()) {
      try {
        if (!toastEl.matches(':popover-open')) {
          toastEl.showPopover();
        }
      } catch (_) {
        // Fallback falls showPopover fehlschlägt
        toastEl.classList.add('gpkp-popover-fallback-open');
      }
    } else {
      toastEl.classList.add('gpkp-popover-fallback-open');
    }

    announceForScreenReader(message);
    scheduleToastHide();
  }

  function toggleHud() {
    ensureUI();
    if (!hudDialogEl) return;
    if (hudDialogEl.open) {
      closeTopLayerElement(hudDialogEl, 'dialog');
    } else {
      syncUI();
      hudDialogEl.removeAttribute('data-closing');
      hudDialogEl.showModal();
    }
  }

  // ---------------------------------------------------------------------------
  // Aktions-Ausführung inkl. Debug-Logging
  // ---------------------------------------------------------------------------

  async function runAction(name, fn, { lock = false } = {}) {
    if (lock && actionInFlight) return;
    if (lock) actionInFlight = true;

    try {
      const result = await fn();
      if (!result) return;

      if (result.message) {
        showToast(result.message, result.tone || (result.ok ? 'success' : 'warning'));
      }

      if (settings.debugMode) {
        console.log(`[Keyboard Pro DEBUG] Aktion „${name}“ →`, result);
        if (!result.ok && !result.passthrough) {
          actions.debugScanLabels(`Aktion fehlgeschlagen: ${name}`);
        }
      }
    } catch (err) {
      const msg = `⚠️ Fehler bei ${name}`;
      showToast(msg, 'error');
      console.error(`[Keyboard Pro] Fehler bei „${name}“:`, err);
      if (settings.debugMode) {
        actions.debugScanLabels(`Exception bei: ${name}`);
      }
    } finally {
      if (lock) actionInFlight = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Capture-Phase Keyboard-Listener
  // ---------------------------------------------------------------------------

  function consume(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function onKeyDown(event) {
    if (actions.syntheticEvents.has(event)) return;
    if (event.isComposing || event.keyCode === 229) return;
    if (!settings.enabled) return;

    const key = String(event.key || '').toLowerCase();
    const code = event.code || '';
    const hasCtrlOrMeta = event.ctrlKey || event.metaKey;
    const hasAlt = event.altKey;

    // Wenn unser eigenes Shortcut-HUD offen ist: nur `?` zum Schließen abfangen (`Esc` schließt nativ)
    if (hudDialogEl?.open) {
      if (event.key === '?' && !hasCtrlOrMeta && !hasAlt) {
        consume(event);
        toggleHud();
      }
      return;
    }

    // `?` (Hilfe / Shortcut-Overlay) funktioniert jederzeit (auch bei geöffnetem Dialog)
    if (event.key === '?' && !hasCtrlOrMeta && !hasAlt) {
      consume(event);
      toggleHud();
      return;
    }

    const inputFocused = isInputFocused(event);

    // Im geöffneten Album-Dialog oder Dropdown-Menü: ↑/↓ (bzw. Pos1/Ende) navigieren, Enter bestätigt
    if (
      !hasCtrlOrMeta &&
      !hasAlt &&
      !event.shiftKey &&
      (event.key === 'ArrowDown' ||
        event.key === 'ArrowUp' ||
        event.key === 'Home' ||
        event.key === 'End' ||
        event.key === 'Enter' ||
        event.key === 'Escape')
    ) {
      const albumHandled = actions.handleAlbumMenuKey(event, { inEditableInput: inputFocused });
      if (albumHandled?.handled) {
        consume(event);
        if (albumHandled.result?.message) {
          showToast(albumHandled.result.message, albumHandled.result.tone || 'success');
        }
        if (settings.debugMode) {
          console.log('[Keyboard Pro DEBUG] Album-Navigation →', event.key, albumHandled);
        }
        return;
      }
    }

    // Eingabefeld-Schutz: bei fokussiertem Input/Textarea/Contenteditable sofort pausieren
    if (inputFocused) return;

    // Bei geöffnetem Google-Fotos-Dialog alle Foto-Shortcuts pausieren
    // (Ausnahme: erneutes Drücken von Löschen bestätigt einen bereits offenen Lösch-Dialog bei aktivem Auto-Löschen)
    if (actions.hasOpenGoogleDialog()) {
      if (
        settings.autoConfirmDelete &&
        !hasCtrlOrMeta &&
        !hasAlt &&
        ((key === 'x' && !event.shiftKey) || event.key === 'Delete' || event.key === 'Backspace')
      ) {
        if (event.repeat) return;
        consume(event);
        runAction('confirmOpenDeleteDialog', () => actions.confirmOpenDeleteDialog(), { lock: true });
      }
      return;
    }

    // Rückgängig: Z oder Strg+Z / Cmd+Z
    if (key === 'z' && !hasAlt && !event.shiftKey) {
      if (event.repeat) return;
      consume(event);
      runAction('undo', () => actions.triggerUndo());
      return;
    }

    // Andere Strg-/Cmd-/Alt-Kombinationen nicht abfangen (z. B. Strg+C, Strg+F, Strg+W)
    if (hasCtrlOrMeta || hasAlt) return;

    // Navigation: A / D (und optional subtiler Toast bei nativen Pfeiltasten)
    if (key === 'a' && !event.shiftKey) {
      consume(event);
      const now = Date.now();
      if (now - lastNavAt < 80) return;
      lastNavAt = now;
      runAction('prevPhoto', () => actions.navigatePhoto('prev'));
      return;
    }

    if (key === 'd' && !event.shiftKey) {
      consume(event);
      const now = Date.now();
      if (now - lastNavAt < 80) return;
      lastNavAt = now;
      runAction('nextPhoto', () => actions.navigatePhoto('next'));
      return;
    }

    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !event.shiftKey) {
      if (actions.isPhotoView()) {
        const now = Date.now();
        if (now - lastNavAt >= 120) {
          lastNavAt = now;
          showToast(event.key === 'ArrowLeft' ? '◀ Vorheriges Foto' : '▶ Nächstes Foto', 'info');
        }
      }
      return; // Native Google-Fotos-Navigation unverändert durchlassen
    }

    // Löschen: X / Entf / Backspace
    if ((key === 'x' && !event.shiftKey) || event.key === 'Delete' || event.key === 'Backspace') {
      if (event.repeat) return;
      consume(event);
      runAction(
        'deletePhoto',
        () => actions.deletePhoto({ autoConfirm: settings.autoConfirmDelete }),
        { lock: true }
      );
      return;
    }

    // Favorit: F
    if (key === 'f' && !event.shiftKey) {
      if (event.repeat) return;
      consume(event);
      runAction('toggleFavorite', () => actions.toggleFavorite());
      return;
    }

    // Archivieren: E oder V
    if ((key === 'e' || key === 'v') && !event.shiftKey) {
      if (event.repeat) return;
      consume(event);
      runAction('archivePhoto', () => actions.archivePhoto(), { lock: true });
      return;
    }

    // Zum Album hinzufügen: L oder M
    if ((key === 'l' || key === 'm') && !event.shiftKey) {
      if (event.repeat) return;
      consume(event);
      runAction('openAddToAlbum', () => actions.openAddToAlbum(), { lock: true });
      return;
    }

    // Foto-Stapel öffnen / durchwechseln: S (vorwärts) / Shift+S (rückwärts)
    if (key === 's') {
      if (event.repeat) return;
      consume(event);
      const direction = event.shiftKey ? -1 : 1;
      runAction('openOrCycleStack', () => actions.openOrCycleStack(direction));
      return;
    }

    // Top-Foto festlegen / Nur dieses behalten: T
    if (key === 't' && !event.shiftKey) {
      if (event.repeat) return;
      consume(event);
      runAction(
        'handleTopPick',
        () =>
          actions.handleTopPick({
            mode: settings.topPickMode,
            autoConfirmDelete: settings.autoConfirmDelete,
          }),
        { lock: true }
      );
      return;
    }

    // Zoom umschalten: Leertaste (bei Videos nativ für Play/Pause durchlassen)
    if ((code === 'Space' || event.key === ' ') && !event.shiftKey) {
      if (event.repeat) return;
      const result = actions.toggleZoom();
      if (result.passthrough) {
        if (actions.hasVisibleMainVideo()) {
          showToast(result.message, 'info');
        }
        return; // Nicht blockieren, damit Video-Play/Pause nativ funktioniert
      }
      consume(event);
      showToast(result.message, result.tone || 'info');
      if (settings.debugMode) {
        console.log('[Keyboard Pro DEBUG] Aktion „toggleZoom“ →', result);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Popup-Messaging
  // ---------------------------------------------------------------------------

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message.type !== 'string') return;

    if (message.type === 'GPKP_GET_STATUS') {
      sendResponse({
        ok: true,
        enabled: settings.enabled,
        isPhotoView: actions.isPhotoView(),
        lastToastMessage,
        lastToastTone,
      });
      return;
    }

    if (message.type === 'GPKP_TOGGLE_HUD') {
      toggleHud();
      sendResponse({ ok: true, open: Boolean(hudDialogEl?.open) });
      return;
    }

    if (message.type === 'GPKP_DEBUG_SCAN') {
      const count = actions.debugScanLabels('Scan über Popup');
      showToast(`🧪 ${count} Labels in DevTools geloggt`, 'info');
      sendResponse({ ok: true, count });
    }
  });

  // ---------------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------------

  ensureUI();
  loadSettings();
  chrome.storage.onChanged.addListener(handleStorageChange);
  window.addEventListener('keydown', onKeyDown, { capture: true });
})();
