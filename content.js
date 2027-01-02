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

  const defaultDeleteGridPhotoById = actions.deleteGridPhotoById;

  const DEFAULT_SETTINGS = {
    enabled: true,
    autoConfirmDelete: true,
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
  let dupDialogEl = null;
  let dupElements = null;
  const dupState = {
    scanning: false,
    deleting: false,
    abortController: null,
    actionAbortController: null,
    metaAbortController: null,
    activeTab: 'exact', // 'exact' | 'similar'
    sensitivity: 'normal',
    scanMode: 'autoscroll',
    maxPhotos: Infinity,
    hashedItems: [],
    results: null,
    scannedAt: 0,
    cacheLoadedScope: '',
    manualKeepIds: new Set(),
    selectedPhotoIds: new Set(),
    failedMetaIds: new Set(),
    metaSaveTimer: null,
    confirmBatch: false,
    confirmGroupId: null,
    confirmSelectedDelete: false,
    similarFilters: {
      videoOverImage: false,
      highestResolution: false,
      earliestTimestamp: false,
    },
    filterAppliedIds: new Set(),
    similarGroupStatuses: new Map(),
    resolvingFilters: false,
    previewAbortController: null,
    previewPort: null,
    previewTimeoutId: null,
    videoBlobCache: new Map(),
    pageDetailsCache: new Map(),
    preview: {
      open: false,
      groupId: '',
      groupTitle: '',
      items: [],
      index: 0,
    },
    visibleGroupLimit: 60,
    failedCount: 0,
    topError: '',
    lastStatusTone: 'info',
    lastStatusText: 'Bereit — wähle Bereich und starte den Scan in der Rasteransicht.',
  };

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
        { keys: ['←', '→'], desc: 'Vorheriges / Nächstes Foto' },
        { keys: ['Leertaste'], desc: 'Zoom umschalten (rein / raus)' },
        { keys: ['g'], desc: 'Duplikate & Ähnliche filtern' },
        { keys: ['?'], desc: 'Diese Übersicht ein-/ausblenden' },
      ],
    },
    {
      title: 'Aussortieren & Organisieren',
      items: [
        { keys: ['a'], desc: 'Zu Album hinzufügen (↑↓ + Enter)' },
        { keys: ['s'], desc: 'Archivieren / Aus Archiv entfernen' },
        { keys: ['f'], desc: 'Als Favorit markieren / entfernen' },
        { keys: ['Entf', '⌫'], desc: 'Löschen (ohne Nachfrage)' },
        { keys: ['Z', 'Strg+Z'], desc: 'Rückgängig (Snackbar)' },
      ],
    },
    {
      title: 'Foto-Stapel (Stacks)',
      items: [
        { keys: ['↑', '↓'], desc: 'Durch Stapel navigieren' },
        { keys: ['t'], desc: 'Als Top-Foto festlegen' },
        { keys: ['r'], desc: 'Nur dieses behalten, Rest löschen' },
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
          label: 't: Top-Foto · r: Rest löschen · g: Duplikat-Filter',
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
        const hasOpenModal = Boolean(dupDialogEl?.open || hudDialogEl?.open);
        if (toastEl.matches(':popover-open') && hasOpenModal) {
          toastEl.hidePopover();
          toastEl.showPopover();
        } else if (!toastEl.matches(':popover-open')) {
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
  // Duplikat- & Ähnlichkeits-Filter Modal (2 getrennte Kategorien)
  // ---------------------------------------------------------------------------

  function ensureDuplicateDialog() {
    if (dupDialogEl && dupDialogEl.isConnected) return dupDialogEl;
    if (!document.body) return null;

    const dlg = document.createElement('dialog');
    dlg.id = 'gpkp-dup-dialog';
    dlg.className = 'gpkp-dup-dialog';
    dlg.setAttribute('closedby', 'any');
    dlg.setAttribute('aria-labelledby', 'gpkp-dup-title');
    dlg.setAttribute('data-gpkp-ui', 'true');

    // Header
    const header = document.createElement('div');
    header.className = 'gpkp-hud-header';

    const titleWrap = document.createElement('div');
    const title = document.createElement('h1');
    title.id = 'gpkp-dup-title';
    title.className = 'gpkp-hud-title';
    title.textContent = 'Duplikat- & Ähnlichkeits-Filter';
    const subtitle = document.createElement('p');
    subtitle.className = 'gpkp-hud-subtitle';
    subtitle.textContent = '100 % lokal · Exakt identisch (älterer Zeitstempel bleibt) & Sehr ähnlich getrennt';
    titleWrap.append(title, subtitle);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'gpkp-hud-close';
    closeBtn.setAttribute('autofocus', '');
    closeBtn.setAttribute('aria-label', 'Filter schließen');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      dupState.abortController?.abort();
      closeTopLayerElement(dlg, 'dialog');
    });

    header.append(titleWrap, closeBtn);

    // Hinweis falls gerade Einzelbild-Ansicht aktiv ist
    const notice = document.createElement('div');
    notice.className = 'gpkp-dup-notice';
    notice.hidden = true;
    const noticeText = document.createElement('span');
    noticeText.textContent = 'Für den Scan bitte zunächst in die Rasteransicht wechseln.';
    const noticeBtn = document.createElement('button');
    noticeBtn.type = 'button';
    noticeBtn.className = 'gpkp-dup-btn';
    noticeBtn.textContent = 'Zur Rasteransicht wechseln';
    noticeBtn.addEventListener('click', () => {
      const res = actions.exitPhotoViewToGrid();
      if (res?.message) showToast(res.message, res.tone || 'info');
      setTimeout(syncDupViewNotice, 150);
    });
    notice.append(noticeText, noticeBtn);

    // Steuerleiste
    const controls = document.createElement('div');
    controls.className = 'gpkp-dup-controls';

    const scopeSelect = document.createElement('select');
    scopeSelect.className = 'gpkp-dup-select';
    scopeSelect.setAttribute('aria-label', 'Scan-Bereich');
    const scopes = [
      { value: 'all', label: 'Gesamte Galerie (Auto-Scroll)' },
      { value: 'visible', label: 'Aktuelle Ansicht' },
      { value: 'auto:500', label: 'Auto-Scroll: 500 Fotos' },
      { value: 'auto:2000', label: 'Auto-Scroll: 2000 Fotos' },
      { value: 'auto:5000', label: 'Auto-Scroll: 5000 Fotos' },
    ];
    for (const s of scopes) {
      const opt = document.createElement('option');
      opt.value = s.value;
      opt.textContent = s.label;
      if (s.value === 'all') opt.selected = true;
      scopeSelect.appendChild(opt);
    }
    scopeSelect.addEventListener('change', () => {
      if (scopeSelect.value === 'visible') {
        dupState.scanMode = 'visible';
        dupState.maxPhotos = Infinity;
      } else if (scopeSelect.value === 'all') {
        dupState.scanMode = 'autoscroll';
        dupState.maxPhotos = Infinity;
      } else {
        dupState.scanMode = 'autoscroll';
        dupState.maxPhotos = parseInt(scopeSelect.value.split(':')[1], 10) || 500;
      }
    });

    const scanBtn = document.createElement('button');
    scanBtn.type = 'button';
    scanBtn.className = 'gpkp-dup-btn gpkp-dup-btn-primary';
    scanBtn.textContent = 'Scan starten';
    scanBtn.addEventListener('click', () => {
      if (dupState.scanning) {
        dupState.abortController?.abort();
      } else if (dupState.hashedItems.length > 0) {
        runDuplicateScan({ incremental: true });
      } else {
        runDuplicateScan({ incremental: false });
      }
    });

    const rescanBtn = document.createElement('button');
    rescanBtn.type = 'button';
    rescanBtn.className = 'gpkp-dup-btn';
    rescanBtn.textContent = 'Neu scannen';
    rescanBtn.hidden = true;
    rescanBtn.addEventListener('click', () => {
      if (!dupState.scanning) {
        runDuplicateScan({ incremental: false });
      }
    });

    const sensLabel = document.createElement('label');
    sensLabel.className = 'gpkp-dup-status';
    sensLabel.textContent = 'Ähnlichkeit:';

    const sensSelect = document.createElement('select');
    sensSelect.className = 'gpkp-dup-select';
    sensSelect.setAttribute('aria-label', 'Empfindlichkeit für sehr ähnliche Fotos');
    for (const optDef of [
      { value: 'strict', label: 'Streng' },
      { value: 'normal', label: 'Standard' },
      { value: 'loose', label: 'Locker' },
    ]) {
      const opt = document.createElement('option');
      opt.value = optDef.value;
      opt.textContent = optDef.label;
      if (optDef.value === dupState.sensitivity) opt.selected = true;
      sensSelect.appendChild(opt);
    }
    sensSelect.addEventListener('change', () => {
      dupState.sensitivity = sensSelect.value;
      if (dupState.hashedItems.length > 0) {
        reclusterFromHashedItems();
      }
    });

    controls.append(scopeSelect, scanBtn, rescanBtn, sensLabel, sensSelect);

    // Fortschritt
    const progressWrap = document.createElement('div');
    progressWrap.className = 'gpkp-dup-progress-wrap';
    const progressBar = document.createElement('div');
    progressBar.className = 'gpkp-dup-progress-bar';
    const progressFill = document.createElement('div');
    progressFill.className = 'gpkp-dup-progress-fill';
    progressBar.appendChild(progressFill);
    const statusText = document.createElement('div');
    statusText.className = 'gpkp-dup-status';
    statusText.textContent = dupState.lastStatusText;
    progressWrap.append(progressBar, statusText);

    // Tabs + Batch-Button
    const tabsBar = document.createElement('div');
    tabsBar.className = 'gpkp-dup-tabs';
    const tabList = document.createElement('div');
    tabList.className = 'gpkp-dup-tablist';
    tabList.setAttribute('role', 'tablist');
    tabList.setAttribute('aria-label', 'Duplikat-Kategorien');

    const tabExact = document.createElement('button');
    tabExact.type = 'button';
    tabExact.className = 'gpkp-dup-tab';
    tabExact.setAttribute('role', 'tab');
    tabExact.setAttribute('aria-selected', 'true');
    tabExact.textContent = 'Exakt identisch (0)';
    tabExact.addEventListener('click', () => {
      dupState.activeTab = 'exact';
      dupState.confirmBatch = false;
      dupState.confirmGroupId = null;
      dupState.confirmSelectedDelete = false;
      dupState.visibleGroupLimit = 60;
      renderDuplicateResults();
    });

    const tabSimilar = document.createElement('button');
    tabSimilar.type = 'button';
    tabSimilar.className = 'gpkp-dup-tab';
    tabSimilar.setAttribute('role', 'tab');
    tabSimilar.setAttribute('aria-selected', 'false');
    tabSimilar.textContent = 'Sehr ähnlich (0)';
    tabSimilar.addEventListener('click', () => {
      dupState.activeTab = 'similar';
      dupState.confirmBatch = false;
      dupState.confirmGroupId = null;
      dupState.confirmSelectedDelete = false;
      dupState.visibleGroupLimit = 60;
      renderDuplicateResults();
    });

    tabList.append(tabExact, tabSimilar);

    const tabsActions = document.createElement('div');
    tabsActions.className = 'gpkp-dup-tabs-actions';

    const selectExactDupsBtn = document.createElement('button');
    selectExactDupsBtn.type = 'button';
    selectExactDupsBtn.className = 'gpkp-dup-btn';
    selectExactDupsBtn.textContent = '☑ Alle Duplikate anwählen';
    selectExactDupsBtn.hidden = true;
    selectExactDupsBtn.addEventListener('click', () => {
      if (dupState.scanning || dupState.deleting || !dupState.results) return;
      const exactDelIds = [];
      for (const group of dupState.results.exactGroups || []) {
        for (const item of group.items || []) {
          if (item.role === 'delete' && item.photoId) exactDelIds.push(item.photoId);
        }
      }
      if (exactDelIds.length === 0) return;
      const allSelected = exactDelIds.every((id) => dupState.selectedPhotoIds.has(id));
      if (allSelected) {
        for (const id of exactDelIds) dupState.selectedPhotoIds.delete(id);
      } else {
        for (const id of exactDelIds) dupState.selectedPhotoIds.add(id);
      }
      if (dupState.selectedPhotoIds.size === 0) dupState.confirmSelectedDelete = false;
      syncSelectionUIInPlace();
    });

    const batchBtn = document.createElement('button');
    batchBtn.type = 'button';
    batchBtn.className = 'gpkp-dup-btn gpkp-dup-btn-danger';
    batchBtn.hidden = true;
    batchBtn.addEventListener('click', () => {
      dupState.confirmBatch = true;
      dupState.confirmGroupId = null;
      dupState.confirmSelectedDelete = false;
      renderDuplicateResults();
    });

    tabsActions.append(selectExactDupsBtn, batchBtn);
    tabsBar.append(tabList, tabsActions);

    // Kombinierbare Prioritäts-Filterleiste für den Tab „Sehr ähnlich“
    const similarFilterBar = document.createElement('div');
    similarFilterBar.className = 'gpkp-dup-filter-bar';
    similarFilterBar.hidden = true;

    const filterLabel = document.createElement('span');
    filterLabel.className = 'gpkp-dup-filter-label';
    filterLabel.textContent = 'Auto-Auswahl (Priorität):';

    const filterList = document.createElement('div');
    filterList.className = 'gpkp-dup-filter-list';

    const createFilterPill = (prio, key, labelText, titleText) => {
      const pill = document.createElement('label');
      pill.className = 'gpkp-dup-filter-pill';
      pill.dataset.active = 'false';
      pill.title = titleText;

      const input = document.createElement('input');
      input.type = 'checkbox';
      input.dataset.filter = key;
      input.addEventListener('change', () => {
        handleSimilarFilterToggle(key, input.checked);
      });

      const badge = document.createElement('span');
      badge.className = 'gpkp-dup-filter-prio';
      badge.textContent = String(prio);

      const text = document.createElement('span');
      text.textContent = labelText;

      pill.append(input, badge, text);
      return { pill, input };
    };

    const f1 = createFilterPill(
      1,
      'videoOverImage',
      'Video vor Bild',
      'Priorität 1: Bei Video + Bild immer das Video behalten und das Bild anwählen'
    );
    const f2 = createFilterPill(
      2,
      'highestResolution',
      'Höchste Auflösung',
      'Priorität 2: Bei gleichem Dateityp immer die höchste Auflösung behalten — gewinnt vor Zeitstempel'
    );
    const f3 = createFilterPill(
      3,
      'earliestTimestamp',
      'Frühester Zeitstempel',
      'Priorität 3: Bei gleicher Auflösung und gleichem Dateityp den frühesten Zeitstempel behalten'
    );
    const filterVideoOverImage = f1.input;
    const filterHighestResolution = f2.input;
    const filterEarliestTimestamp = f3.input;
    filterList.append(f1.pill, f2.pill, f3.pill);

    const similarFilterSummary = document.createElement('span');
    similarFilterSummary.className = 'gpkp-dup-filter-summary';
    similarFilterSummary.textContent = 'Kein Auto-Filter aktiv';

    similarFilterBar.append(filterLabel, filterList, similarFilterSummary);

    // Sticky Selection-Action-Bar für direkte Mehrfachauswahl im Modal
    const selectionBar = document.createElement('div');
    selectionBar.className = 'gpkp-dup-selection-bar';
    selectionBar.hidden = true;

    const selectionCountText = document.createElement('strong');
    selectionCountText.textContent = '☑ 0 Fotos ausgewählt';

    const selectionActions = document.createElement('div');
    selectionActions.className = 'gpkp-dup-selection-actions';

    const selDeleteBtn = document.createElement('button');
    selDeleteBtn.type = 'button';
    selDeleteBtn.className = 'gpkp-dup-btn gpkp-dup-btn-danger';
    selDeleteBtn.textContent = '🗑 0 ausgewählte löschen';
    selDeleteBtn.addEventListener('click', () => {
      if (dupState.selectedPhotoIds.size === 0 || dupState.scanning || dupState.deleting) return;
      dupState.confirmSelectedDelete = true;
      dupState.confirmBatch = false;
      if (dupState.confirmGroupId !== null) {
        dupState.confirmGroupId = null;
        renderDuplicateResults();
      } else {
        syncSelectionUIInPlace();
      }
    });

    const selAlbumBtn = document.createElement('button');
    selAlbumBtn.type = 'button';
    selAlbumBtn.className = 'gpkp-dup-btn gpkp-dup-btn-keep';
    selAlbumBtn.textContent = '📁 0 ausgewählte in Album';
    selAlbumBtn.addEventListener('click', () => {
      if (dupState.selectedPhotoIds.size === 0 || dupState.scanning || dupState.deleting) return;
      dupState.confirmSelectedDelete = false;
      addPhotosToAlbumFromScanner(getSelectedItemsFromState());
    });

    const selClearBtn = document.createElement('button');
    selClearBtn.type = 'button';
    selClearBtn.className = 'gpkp-dup-btn';
    selClearBtn.textContent = 'Auswahl aufheben';
    selClearBtn.addEventListener('click', () => {
      dupState.selectedPhotoIds.clear();
      dupState.similarFilters = {
        videoOverImage: false,
        highestResolution: false,
        earliestTimestamp: false,
      };
      dupState.filterAppliedIds.clear();
      dupState.similarGroupStatuses.clear();
      dupState.confirmSelectedDelete = false;
      syncSelectionUIInPlace();
    });

    selectionActions.append(selDeleteBtn, selAlbumBtn, selClearBtn);
    selectionBar.append(selectionCountText, selectionActions);

    // Inline Sicherheits-Bestätigung für ausgewählte Fotos
    const selectedConfirmBar = document.createElement('div');
    selectedConfirmBar.className = 'gpkp-dup-confirm-bar';
    selectedConfirmBar.hidden = true;

    const selectedConfirmText = document.createElement('span');
    const selectedConfirmActions = document.createElement('div');
    selectedConfirmActions.style.display = 'flex';
    selectedConfirmActions.style.gap = '6px';

    const selectedConfirmYes = document.createElement('button');
    selectedConfirmYes.type = 'button';
    selectedConfirmYes.className = 'gpkp-dup-btn gpkp-dup-btn-danger';
    selectedConfirmYes.textContent = 'Ja, löschen';
    selectedConfirmYes.addEventListener('click', () => {
      dupState.confirmSelectedDelete = false;
      deletePhotosFromScanner(getSelectedItemsFromState(), 'Lösche Auswahl');
    });

    const selectedConfirmNo = document.createElement('button');
    selectedConfirmNo.type = 'button';
    selectedConfirmNo.className = 'gpkp-dup-btn';
    selectedConfirmNo.textContent = 'Abbrechen';
    selectedConfirmNo.addEventListener('click', () => {
      dupState.confirmSelectedDelete = false;
      syncSelectionUIInPlace();
    });

    selectedConfirmActions.append(selectedConfirmYes, selectedConfirmNo);
    selectedConfirmBar.append(selectedConfirmText, selectedConfirmActions);

    // Inline Sicherheits-Bestätigung für Batch-Löschen
    const confirmBar = document.createElement('div');
    confirmBar.className = 'gpkp-dup-confirm-bar';
    confirmBar.hidden = true;

    const confirmText = document.createElement('span');
    const confirmActions = document.createElement('div');
    confirmActions.style.display = 'flex';
    confirmActions.style.gap = '6px';

    const confirmYes = document.createElement('button');
    confirmYes.type = 'button';
    confirmYes.className = 'gpkp-dup-btn gpkp-dup-btn-danger';
    confirmYes.textContent = 'Ja, in Papierkorb';
    confirmYes.addEventListener('click', () => {
      dupState.confirmBatch = false;
      deleteAllExactDuplicates();
    });

    const confirmNo = document.createElement('button');
    confirmNo.type = 'button';
    confirmNo.className = 'gpkp-dup-btn';
    confirmNo.textContent = 'Abbrechen';
    confirmNo.addEventListener('click', () => {
      dupState.confirmBatch = false;
      renderDuplicateResults();
    });

    confirmActions.append(confirmYes, confirmNo);
    confirmBar.append(confirmText, confirmActions);

    // Ergebnis-Container
    const body = document.createElement('div');
    body.className = 'gpkp-dup-body';

    // Vergrößerte In-Modal Bildvorschau (Lightbox ohne externes Öffnen)
    const lightboxEl = document.createElement('div');
    lightboxEl.className = 'gpkp-dup-lightbox';
    lightboxEl.setAttribute('role', 'region');
    lightboxEl.setAttribute('aria-label', 'Vergrößerte Bildvorschau');
    lightboxEl.hidden = true;
    lightboxEl.addEventListener('click', (e) => {
      if (e.target === lightboxEl) {
        closeDupPreview();
      }
    });

    const lightboxPanel = document.createElement('div');
    lightboxPanel.className = 'gpkp-dup-lightbox-panel';

    const lightboxHead = document.createElement('div');
    lightboxHead.className = 'gpkp-dup-lightbox-head';

    const lightboxTitle = document.createElement('strong');
    lightboxTitle.className = 'gpkp-dup-lightbox-title';

    const lightboxHeadActions = document.createElement('div');
    lightboxHeadActions.className = 'gpkp-dup-lightbox-actions';

    const lightboxSelectBtn = document.createElement('button');
    lightboxSelectBtn.type = 'button';
    lightboxSelectBtn.className = 'gpkp-dup-btn';
    lightboxSelectBtn.addEventListener('click', () => {
      toggleCurrentPreviewSelection();
    });

    const lightboxOpenLink = document.createElement('a');
    lightboxOpenLink.className = 'gpkp-dup-btn';
    lightboxOpenLink.target = '_blank';
    lightboxOpenLink.rel = 'noopener noreferrer';
    lightboxOpenLink.textContent = '↗ Extern öffnen';

    const lightboxCloseBtn = document.createElement('button');
    lightboxCloseBtn.type = 'button';
    lightboxCloseBtn.className = 'gpkp-hud-close';
    lightboxCloseBtn.setAttribute('aria-label', 'Vorschau schließen');
    lightboxCloseBtn.textContent = '×';
    lightboxCloseBtn.addEventListener('click', () => {
      closeDupPreview();
    });

    lightboxHeadActions.append(lightboxSelectBtn, lightboxOpenLink, lightboxCloseBtn);
    lightboxHead.append(lightboxTitle, lightboxHeadActions);

    const lightboxStage = document.createElement('div');
    lightboxStage.className = 'gpkp-dup-lightbox-stage';

    const lightboxPrevBtn = document.createElement('button');
    lightboxPrevBtn.type = 'button';
    lightboxPrevBtn.className = 'gpkp-dup-lightbox-nav';
    lightboxPrevBtn.setAttribute('aria-label', 'Vorheriges Bild in der Gruppe');
    lightboxPrevBtn.textContent = '◀';
    lightboxPrevBtn.addEventListener('click', () => {
      stepDupPreview(-1);
    });

    const lightboxImgWrap = document.createElement('div');
    lightboxImgWrap.className = 'gpkp-dup-lightbox-img-wrap';

    const lightboxImg = document.createElement('img');
    lightboxImg.className = 'gpkp-dup-lightbox-img';
    lightboxImg.alt = 'Vergrößerte Vorschau';

    const lightboxVideo = document.createElement('video');
    lightboxVideo.className = 'gpkp-dup-lightbox-video';
    lightboxVideo.controls = true;
    lightboxVideo.playsInline = true;
    lightboxVideo.preload = 'metadata';
    lightboxVideo.hidden = true;

    const lightboxVideoNote = document.createElement('div');
    lightboxVideoNote.className = 'gpkp-dup-lightbox-note';
    lightboxVideoNote.hidden = true;

    lightboxImgWrap.append(lightboxImg, lightboxVideo, lightboxVideoNote);

    const lightboxNextBtn = document.createElement('button');
    lightboxNextBtn.type = 'button';
    lightboxNextBtn.className = 'gpkp-dup-lightbox-nav';
    lightboxNextBtn.setAttribute('aria-label', 'Nächstes Bild in der Gruppe');
    lightboxNextBtn.textContent = '▶';
    lightboxNextBtn.addEventListener('click', () => {
      stepDupPreview(1);
    });

    lightboxStage.append(lightboxPrevBtn, lightboxImgWrap, lightboxNextBtn);

    const lightboxFoot = document.createElement('div');
    lightboxFoot.className = 'gpkp-dup-lightbox-foot';

    const lightboxMetaGroup = document.createElement('div');
    lightboxMetaGroup.className = 'gpkp-dup-lightbox-meta';

    const lightboxBadge = document.createElement('span');
    lightboxBadge.className = 'gpkp-dup-badge';
    lightboxBadge.hidden = true;

    const lightboxDate = document.createElement('span');
    lightboxDate.className = 'gpkp-dup-meta';

    const lightboxFileMeta = document.createElement('div');
    lightboxFileMeta.className = 'gpkp-dup-file-meta';

    lightboxMetaGroup.append(lightboxBadge, lightboxDate, lightboxFileMeta);

    const lightboxHint = document.createElement('span');
    lightboxHint.className = 'gpkp-dup-lightbox-hint';
    lightboxHint.textContent = '← / → wechseln · Leertaste auswählen · Esc schließen';

    lightboxFoot.append(lightboxMetaGroup, lightboxHint);
    lightboxPanel.append(lightboxHead, lightboxStage, lightboxFoot);
    lightboxEl.appendChild(lightboxPanel);

    dlg.append(header, notice, controls, progressWrap, tabsBar, similarFilterBar, selectionBar, selectedConfirmBar, confirmBar, body, lightboxEl);

    dlg.addEventListener('cancel', (event) => {
      if (dupState.preview.open) {
        event.preventDefault();
        closeDupPreview();
        return;
      }
      dupState.abortController?.abort();
      if (!supportsTopLayerExit()) {
        event.preventDefault();
        closeTopLayerElement(dlg, 'dialog');
      }
    });
    dlg.addEventListener('close', () => {
      dlg.returnValue = '';
      closeDupPreview();
      revokeAllVideoBlobUrls();
      cancelMetadataEnrichment();
      dupState.confirmBatch = false;
      dupState.confirmGroupId = null;
      dupState.confirmSelectedDelete = false;
    });

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dlg.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e);
      });
      dlg.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e)) {
          if (dupState.preview.open) {
            closeDupPreview();
          } else {
            dupState.abortController?.abort();
            closeTopLayerElement(dlg, 'dialog');
          }
        }
        pressedOutside = false;
      });
    }

    document.body.appendChild(dlg);
    dupDialogEl = dlg;
    dupElements = {
      notice,
      scopeSelect,
      scanBtn,
      rescanBtn,
      sensSelect,
      progressFill,
      statusText,
      tabExact,
      tabSimilar,
      selectExactDupsBtn,
      similarFilterBar,
      filterVideoOverImage,
      filterHighestResolution,
      filterEarliestTimestamp,
      similarFilterSummary,
      batchBtn,
      selectionBar,
      selectionCountText,
      selDeleteBtn,
      selAlbumBtn,
      selClearBtn,
      selectedConfirmBar,
      selectedConfirmText,
      selectedConfirmYes,
      confirmBar,
      confirmText,
      body,
      lightboxEl,
      lightboxTitle,
      lightboxSelectBtn,
      lightboxOpenLink,
      lightboxPrevBtn,
      lightboxNextBtn,
      lightboxImg,
      lightboxVideo,
      lightboxVideoNote,
      lightboxBadge,
      lightboxDate,
      lightboxFileMeta,
    };

    renderDuplicateResults();
    return dlg;
  }

  function syncDupViewNotice() {
    if (!dupElements) return;
    dupElements.notice.hidden = !actions.isPhotoView();
  }

  // ---------------------------------------------------------------------------
  // Persistenter Scan-Cache (IndexedDB primär, chrome.storage.local Fallback)
  // ---------------------------------------------------------------------------

  const DUP_CACHE_DB_NAME = 'gpkp_dup_cache_v1';
  const DUP_CACHE_STORE = 'scans';
  const DUP_CACHE_STORAGE_PREFIX = 'gpkp_dup_cache:';
  const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

  function bytesToBase64(bytes) {
    if (!bytes) return '';
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let out = '';
    for (let i = 0; i < arr.length; i += 3) {
      const a = arr[i];
      const b = i + 1 < arr.length ? arr[i + 1] : 0;
      const c = i + 2 < arr.length ? arr[i + 2] : 0;
      const triplet = (a << 16) | (b << 8) | c;
      out += B64_CHARS[(triplet >> 18) & 63];
      out += B64_CHARS[(triplet >> 12) & 63];
      out += i + 1 < arr.length ? B64_CHARS[(triplet >> 6) & 63] : '=';
      out += i + 2 < arr.length ? B64_CHARS[triplet & 63] : '=';
    }
    return out;
  }

  function base64ToBytes(b64) {
    if (!b64 || typeof b64 !== 'string') return null;
    const clean = b64.replace(/=+$/, '');
    const outLen = Math.floor((clean.length * 3) / 4);
    const out = new Uint8Array(outLen);
    let p = 0;
    for (let i = 0; i < clean.length; i += 4) {
      const v0 = B64_CHARS.indexOf(clean[i]);
      const v1 = i + 1 < clean.length ? B64_CHARS.indexOf(clean[i + 1]) : 0;
      const v2 = i + 2 < clean.length ? B64_CHARS.indexOf(clean[i + 2]) : 0;
      const v3 = i + 3 < clean.length ? B64_CHARS.indexOf(clean[i + 3]) : 0;
      if (v0 < 0 || v1 < 0) break;
      const triplet = (v0 << 18) | (v1 << 12) | (Math.max(0, v2) << 6) | Math.max(0, v3);
      if (p < outLen) out[p++] = (triplet >> 16) & 255;
      if (p < outLen && i + 2 < clean.length) out[p++] = (triplet >> 8) & 255;
      if (p < outLen && i + 3 < clean.length) out[p++] = triplet & 255;
    }
    return out;
  }

  function getDupCacheScopeKey() {
    let path = String(window.location.pathname || '/');
    const photoIdx = path.indexOf('/photo/');
    if (photoIdx >= 0) {
      path = path.slice(0, photoIdx) || '/';
    }
    if (path.length > 1) {
      path = path.replace(/\/+$/, '');
    }
    return path || '/';
  }

  function formatCacheTimestamp(ts) {
    if (!ts) return '';
    try {
      return new Date(ts).toLocaleString('de-DE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (_) {
      return '';
    }
  }

  function serializeCacheItems(items, forStorageLocal = false) {
    return (items || []).map((item) => {
      const fp = item.fingerprint || {};
      let rgbOut = null;
      if (fp.rgb16) {
        const u8 = fp.rgb16 instanceof Uint8Array ? fp.rgb16 : new Uint8Array(fp.rgb16);
        rgbOut = forStorageLocal ? bytesToBase64(u8) : u8;
      }
      return {
        photoId: item.photoId,
        href: item.href || '',
        thumbUrl: item.thumbUrl || '',
        ariaLabel: item.ariaLabel || '',
        sectionDate: item.sectionDate || '',
        scrollTop: item.scrollTop ?? 0,
        scrollRatio: item.scrollRatio ?? null,
        gridOrder: item.gridOrder ?? 0,
        timestampMs: item.timestampMs ?? null,
        displayDate: item.displayDate || '',
        dateSource: item.dateSource || '',
        isVideo: Boolean(item.isVideo),
        videoDuration: item.videoDuration || '',
        fileMeta: item.fileMeta
          ? {
              origWidth: item.fileMeta.origWidth ?? null,
              origHeight: item.fileMeta.origHeight ?? null,
              fileType: item.fileMeta.fileType || '',
              sizeBytes: item.fileMeta.sizeBytes ?? null,
              fileName: item.fileMeta.fileName || '',
              source: item.fileMeta.source || '',
            }
          : null,
        fingerprint: {
          ok: fp.ok !== false,
          aspect: fp.aspect || 1,
          width: fp.width || 0,
          height: fp.height || 0,
          dHashHex: fp.dHashHex || '',
          vHashHex: fp.vHashHex || '',
          colorHist: Array.isArray(fp.colorHist) ? fp.colorHist : [],
          rgb16: rgbOut,
        },
      };
    });
  }

  function deserializeCacheItems(items) {
    if (!Array.isArray(items)) return [];
    const out = [];
    for (const item of items) {
      if (!item?.photoId || !item?.fingerprint) continue;
      const fp = item.fingerprint;
      let rgb = null;
      if (typeof fp.rgb16 === 'string') {
        rgb = base64ToBytes(fp.rgb16);
      } else if (fp.rgb16 instanceof Uint8Array) {
        rgb = fp.rgb16;
      } else if (Array.isArray(fp.rgb16)) {
        rgb = new Uint8Array(fp.rgb16);
      }
      const inferred = globalThis.GPKPDuplicates?.detectVideoFromText?.(
        item.ariaLabel || '',
        item.videoDuration || ''
      );
      const isVideo = Boolean(
        item.isVideo || inferred?.isVideo || isVideoFileType(item.fileMeta?.fileType)
      );
      out.push({
        ...item,
        scrollRatio: item.scrollRatio ?? null,
        isVideo,
        videoDuration: item.videoDuration || inferred?.videoDuration || '',
        fileMeta: item.fileMeta || null,
        fingerprint: {
          ...fp,
          rgb16: rgb,
        },
      });
    }
    return out;
  }

  function openDupCacheDb() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(DUP_CACHE_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(DUP_CACHE_STORE)) {
            db.createObjectStore(DUP_CACHE_STORE, { keyPath: 'scopeKey' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
      } catch (err) {
        reject(err);
      }
    });
  }

  async function idbPutCacheRecord(record) {
    const db = await openDupCacheDb();
    if (!db) return false;
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(DUP_CACHE_STORE, 'readwrite');
        const store = tx.objectStore(DUP_CACHE_STORE);
        const req = store.put(record);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error || new Error('IndexedDB put failed'));
        tx.onerror = () => reject(tx.error || new Error('IndexedDB tx failed'));
      });
      return true;
    } finally {
      db.close();
    }
  }

  async function idbGetCacheRecord(scopeKey) {
    const db = await openDupCacheDb();
    if (!db) return null;
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(DUP_CACHE_STORE, 'readonly');
        const store = tx.objectStore(DUP_CACHE_STORE);
        const req = store.get(scopeKey);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error || new Error('IndexedDB get failed'));
      });
    } finally {
      db.close();
    }
  }

  async function saveDupScanCache(scopeKey = getDupCacheScopeKey()) {
    const baseRecord = {
      version: 1,
      scopeKey,
      scannedAt: dupState.scannedAt || Date.now(),
      sensitivity: dupState.sensitivity,
      failedCount: dupState.failedCount || 0,
      topError: dupState.topError || '',
      manualKeepIds: Array.from(dupState.manualKeepIds),
    };

    if (typeof indexedDB !== 'undefined') {
      try {
        const saved = await idbPutCacheRecord({
          ...baseRecord,
          items: serializeCacheItems(dupState.hashedItems, false),
        });
        if (saved) return true;
      } catch (err) {
        if (settings.debugMode) {
          console.warn('[Keyboard Pro] IndexedDB-Cache Speichern fehlgeschlagen:', err);
        }
      }
    }

    if (chrome?.storage?.local?.set) {
      try {
        const storageKey = `${DUP_CACHE_STORAGE_PREFIX}${scopeKey}`;
        await chrome.storage.local.set({
          [storageKey]: {
            ...baseRecord,
            items: serializeCacheItems(dupState.hashedItems, true),
          },
        });
        return true;
      } catch (err) {
        if (settings.debugMode) {
          console.warn('[Keyboard Pro] storage.local-Cache Speichern fehlgeschlagen:', err);
        }
      }
    }

    return false;
  }

  async function loadDupScanCache(scopeKey = getDupCacheScopeKey()) {
    if (dupState.scanning || dupState.hashedItems.length > 0) return false;
    let record = null;

    if (typeof indexedDB !== 'undefined') {
      try {
        record = await idbGetCacheRecord(scopeKey);
      } catch (err) {
        if (settings.debugMode) {
          console.warn('[Keyboard Pro] IndexedDB-Cache Laden fehlgeschlagen:', err);
        }
      }
    }

    if (!record && chrome?.storage?.local?.get) {
      try {
        const storageKey = `${DUP_CACHE_STORAGE_PREFIX}${scopeKey}`;
        const res = await chrome.storage.local.get(storageKey);
        record = res?.[storageKey] || null;
      } catch (err) {
        if (settings.debugMode) {
          console.warn('[Keyboard Pro] storage.local-Cache Laden fehlgeschlagen:', err);
        }
      }
    }

    // Race-Guard: Falls der Nutzer während des Ladens bereits einen neuen Scan gestartet hat
    if (dupState.scanning || dupState.hashedItems.length > 0) return false;

    dupState.cacheLoadedScope = scopeKey;
    if (!record || record.version !== 1 || !Array.isArray(record.items) || record.items.length === 0) {
      return false;
    }

    const restoredItems = deserializeCacheItems(record.items);
    if (restoredItems.length === 0) return false;

    dupState.hashedItems = restoredItems;
    dupState.scannedAt = record.scannedAt || 0;
    dupState.failedCount = record.failedCount || 0;
    dupState.topError = record.topError || '';
    dupState.manualKeepIds = new Set(Array.isArray(record.manualKeepIds) ? record.manualKeepIds : []);
    if (record.sensitivity && ['strict', 'normal', 'loose'].includes(record.sensitivity)) {
      dupState.sensitivity = record.sensitivity;
      if (dupElements?.sensSelect) {
        dupElements.sensSelect.value = record.sensitivity;
      }
    }

    const tsLabel = formatCacheTimestamp(dupState.scannedAt);
    const prefix = tsLabel ? `Gespeicherter Scan (${tsLabel}) · ` : 'Gespeicherter Scan · ';
    await reclusterFromHashedItems(prefix);
    return true;
  }

  function applyManualKeepOverrides() {
    if (!dupState.results || dupState.manualKeepIds.size === 0) return;
    for (const group of dupState.results.exactGroups) {
      const keepMember = group.items.find((m) => dupState.manualKeepIds.has(m.photoId));
      if (!keepMember) continue;
      group.items = group.items.map((item) => {
        if (item.photoId === keepMember.photoId) {
          return { ...item, role: 'keep', reason: 'Manuell zum Behalten gewählt' };
        }
        return { ...item, role: 'delete', reason: 'Zum Löschen markiert' };
      });
    }
    dupState.results.stats.exactDeletableCount = dupState.results.exactGroups.reduce(
      (sum, g) => sum + g.items.filter((m) => m.role === 'delete').length,
      0
    );
  }

  async function reclusterFromHashedItems(prefix = '') {
    const dupMod = globalThis.GPKPDuplicates;
    if (!dupMod) return;
    try {
      if (dupState.hashedItems.length > 1500 && typeof dupMod.clusterDuplicatesAsync === 'function') {
        dupState.results = await dupMod.clusterDuplicatesAsync(dupState.hashedItems, {
          sensitivity: dupState.sensitivity,
          onProgress: ({ phase, done, total }) => {
            if (!dupElements || phase !== 'clustering') return;
            dupElements.statusText.textContent = `Gruppiere exakte & ähnliche Fotos… (${done}/${total})`;
          },
        });
      } else {
        dupState.results = dupMod.clusterDuplicates(dupState.hashedItems, {
          sensitivity: dupState.sensitivity,
        });
      }
      applyManualKeepOverrides();
      const { exactGroupCount, exactDeletableCount, similarGroupCount, scanned } = dupState.results.stats;
      const failHint =
        dupState.failedCount > 0
          ? ` (${dupState.failedCount} nicht ladbar${dupState.topError ? ` – ${dupState.topError}` : ''})`
          : '';
      dupState.lastStatusText = `${prefix}${scanned} Fotos geprüft${failHint} · ${exactGroupCount} exakt identische Gruppen (${exactDeletableCount} Duplikate) · ${similarGroupCount} sehr ähnliche Gruppen`;
      if (dupElements) {
        dupElements.statusText.textContent = dupState.lastStatusText;
      }
      if (hasActiveSimilarFilters()) {
        applySimilarFiltersToSelection({ skipSync: true });
      }
      renderDuplicateResults();
    } catch (err) {
      console.error('[Keyboard Pro] Clustering-Fehler:', err);
      if (dupElements) {
        dupElements.statusText.textContent = `Fehler beim Gruppieren: ${err?.message || err}`;
      }
    }
  }

  function updateExactStatsAndRender() {
    if (!dupState.results) return;
    dupState.results.exactGroups = dupState.results.exactGroups.filter((g) => g.items.length >= 2);
    dupState.results.similarGroups = dupState.results.similarGroups.filter((g) => g.items.length >= 2);
    const videoStillIds = new Set();
    for (const g of dupState.results.similarGroups) {
      const remainingVideoIds = new Set(g.items.filter((m) => m.isVideo).map((m) => m.photoId));
      for (const m of g.items) {
        if (m.isVideoStill) {
          const stillValid =
            remainingVideoIds.size > 0 &&
            (!m.matchedVideoId || remainingVideoIds.has(m.matchedVideoId));
          if (!stillValid) {
            m.isVideoStill = false;
            m.matchedVideoId = '';
          } else if (m.photoId) {
            videoStillIds.add(m.photoId);
          }
        }
      }
      g.hasVideoStill = g.items.some((m) => m.isVideoStill);
    }
    dupState.results.stats.exactGroupCount = dupState.results.exactGroups.length;
    dupState.results.stats.exactDeletableCount = dupState.results.exactGroups.reduce(
      (sum, g) => sum + g.items.filter((m) => m.role === 'delete').length,
      0
    );
    dupState.results.stats.similarGroupCount = dupState.results.similarGroups.length;
    dupState.results.stats.videoStillCount = videoStillIds.size;
    renderDuplicateResults();
  }

  function swapExactKeep(groupId, newKeepPhotoId) {
    if (!dupState.results) return;
    const group = dupState.results.exactGroups.find((g) => g.id === groupId);
    if (!group) return;
    for (const item of group.items) {
      dupState.manualKeepIds.delete(item.photoId);
    }
    dupState.manualKeepIds.add(newKeepPhotoId);
    group.items = group.items.map((item) => {
      if (item.photoId === newKeepPhotoId) {
        return { ...item, role: 'keep', reason: 'Manuell zum Behalten gewählt' };
      }
      return { ...item, role: 'delete', reason: 'Zum Löschen markiert' };
    });
    updateExactStatsAndRender();
    saveDupScanCache();
  }

  function removeDeletedFromState(deletedIds) {
    if (!deletedIds || deletedIds.size === 0) return;
    dupState.confirmGroupId = null;
    dupState.confirmSelectedDelete = false;
    for (const id of deletedIds) {
      dupState.manualKeepIds.delete(id);
      dupState.selectedPhotoIds.delete(id);
      dupState.filterAppliedIds.delete(id);
    }
    dupState.hashedItems = dupState.hashedItems.filter((item) => !deletedIds.has(item.photoId));
    if (dupState.results) {
      for (const g of dupState.results.exactGroups) {
        g.items = g.items.filter((m) => !deletedIds.has(m.photoId));
        if (g.items.length >= 2 && !g.items.some((m) => m.role === 'keep')) {
          g.items[0].role = 'keep';
          g.items[0].reason = 'Früherer Zeitstempel';
        }
      }
      for (const g of dupState.results.similarGroups) {
        g.items = g.items.filter((m) => !deletedIds.has(m.photoId));
      }
      dupState.results.exactGroups = dupState.results.exactGroups.filter((g) => g.items.length >= 2);
      dupState.results.similarGroups = dupState.results.similarGroups.filter((g) => g.items.length >= 2);
      if (hasActiveSimilarFilters()) {
        applySimilarFiltersToSelection({ skipSync: true });
      }
      updateExactStatsAndRender();
    }
    if (dupState.scannedAt > 0 || dupState.hashedItems.length > 0) {
      saveDupScanCache();
    }
  }

  function getSelectedItemsFromState() {
    if (dupState.selectedPhotoIds.size === 0) return [];
    const byId = new Map();
    for (const item of dupState.hashedItems) {
      if (item?.photoId && dupState.selectedPhotoIds.has(item.photoId)) {
        byId.set(item.photoId, item);
      }
    }
    if (dupState.results) {
      for (const group of [...(dupState.results.exactGroups || []), ...(dupState.results.similarGroups || [])]) {
        for (const item of group.items || []) {
          if (item?.photoId && dupState.selectedPhotoIds.has(item.photoId) && !byId.has(item.photoId)) {
            byId.set(item.photoId, item);
          }
        }
      }
    }
    return Array.from(byId.values());
  }

  function isItemVideo(item) {
    return Boolean(item && (item.isVideo || isVideoFileType(item.fileMeta?.fileType)));
  }

  function hasActiveSimilarFilters() {
    const f = dupState.similarFilters;
    return Boolean(f?.videoOverImage || f?.highestResolution || f?.earliestTimestamp);
  }

  function getConfirmedFileTypeKey(item) {
    if (!item) return '';
    const rawType = String(item.fileMeta?.fileType || '').toUpperCase();
    if (isItemVideo(item)) {
      return isVideoFileType(rawType) ? `VIDEO:${rawType}` : '';
    }
    return rawType && !isVideoFileType(rawType) ? `PHOTO:${rawType}` : '';
  }

  function hasConfirmedResolution(item) {
    const w = item?.fileMeta?.origWidth;
    const h = item?.fileMeta?.origHeight;
    if (!(w > 0 && h > 0)) return false;
    if (isItemVideo(item) && !isVideoFileType(item?.fileMeta?.fileType)) return false;
    return true;
  }

  function evaluateSimilarGroupByPriority(group, filters) {
    const items = (group?.items || []).filter((it) => it?.photoId);
    const active = Boolean(
      filters?.videoOverImage || filters?.highestResolution || filters?.earliestTimestamp
    );
    if (items.length < 2 || !active) {
      return {
        status: 'idle',
        reason: '',
        deleteIds: [],
        keepIds: items.map((i) => i.photoId),
        missingItems: [],
      };
    }

    const videos = items.filter(isItemVideo);
    const photos = items.filter((it) => !isItemVideo(it));
    const deleteIds = new Set();
    const missingItems = [];
    let survivors = items;

    const finalize = (status, reason, keepList, missing = missingItems) => {
      const safeKeep = keepList.map((i) => i.photoId).filter(Boolean);
      const safeKeepSet = new Set(safeKeep);
      const safeDelete = Array.from(deleteIds).filter((id) => !safeKeepSet.has(id));
      if (safeKeep.length === 0) {
        return {
          status: 'conflict',
          reason: reason || 'Konflikt — alle Dateien behalten',
          deleteIds: [],
          keepIds: items.map((i) => i.photoId),
          missingItems: missing,
        };
      }
      return {
        status,
        reason,
        deleteIds: safeDelete,
        keepIds: safeKeep,
        missingItems: missing,
      };
    };

    // Priorität 1: Bei Video + Bild immer das Video behalten
    if (videos.length > 0 && photos.length > 0) {
      if (filters.videoOverImage) {
        for (const p of photos) deleteIds.add(p.photoId);
        survivors = videos;
        if (survivors.length === 1) {
          return finalize('resolved', 'Video vor Bild', survivors);
        }
      } else {
        return finalize(
          'conflict',
          'Video + Bild (Filter „Video vor Bild“ nicht aktiv)',
          items,
          []
        );
      }
    }

    if (!filters.highestResolution && !filters.earliestTimestamp) {
      return finalize(deleteIds.size > 0 ? 'resolved' : 'idle', deleteIds.size > 0 ? 'Video vor Bild' : '', survivors);
    }

    // Metadaten- & Dateityp-Gate für alle verbleibenden Kandidaten
    let missingMeta = false;
    for (const s of survivors) {
      const typeKey = getConfirmedFileTypeKey(s);
      const hasRes = hasConfirmedResolution(s);
      if (!typeKey || !hasRes) {
        missingMeta = true;
        if (!dupState.failedMetaIds.has(s.photoId)) {
          missingItems.push(s);
        }
      }
    }
    if (missingMeta) {
      return finalize('conflict', 'Auflösung/Dateityp fehlt', survivors, missingItems);
    }

    const typeKeys = new Set(survivors.map(getConfirmedFileTypeKey));
    if (typeKeys.size > 1) {
      return finalize('conflict', 'Unterschiedliche Dateitypen', survivors, []);
    }

    // Priorität 2: Bei gleichem Dateityp gewinnt immer die höchste Auflösung
    const scored = survivors.map((s) => ({
      item: s,
      pixels: s.fileMeta.origWidth * s.fileMeta.origHeight,
    }));
    let maxPixels = 0;
    let minPixels = Infinity;
    for (const entry of scored) {
      if (entry.pixels > maxPixels) maxPixels = entry.pixels;
      if (entry.pixels < minPixels) minPixels = entry.pixels;
    }

    if (maxPixels > minPixels) {
      if (filters.highestResolution) {
        for (const entry of scored) {
          if (entry.pixels < maxPixels) deleteIds.add(entry.item.photoId);
        }
        const topRes = scored.filter((entry) => entry.pixels === maxPixels).map((entry) => entry.item);
        if (topRes.length === 1) {
          return finalize('resolved', 'Höchste Auflösung', topRes, []);
        }
        survivors = topRes;
      } else {
        return finalize(
          'conflict',
          'Unterschiedliche Auflösung (Auflösungs-Filter aus)',
          survivors,
          []
        );
      }
    }

    // Priorität 3: Bei gleicher Auflösung und gleichem Dateityp gewinnt der früheste Zeitstempel
    if (!filters.earliestTimestamp) {
      return finalize(
        deleteIds.size > 0 ? 'resolved' : 'idle',
        deleteIds.size > 0 ? 'Höchste Auflösung' : '',
        survivors,
        []
      );
    }

    const missingTs = survivors.some((s) => !Number.isFinite(s.timestampMs) || s.timestampMs <= 0);
    if (missingTs) {
      return finalize('conflict', 'Zeitstempel fehlt', survivors, []);
    }

    let minTs = Infinity;
    for (const s of survivors) {
      if (s.timestampMs < minTs) minTs = s.timestampMs;
    }
    const earliest = survivors.filter((s) => s.timestampMs === minTs);
    if (earliest.length > 1) {
      return finalize('conflict', 'Gleicher frühester Zeitstempel', survivors, []);
    }

    for (const s of survivors) {
      if (s.photoId !== earliest[0].photoId) deleteIds.add(s.photoId);
    }
    return finalize('resolved', 'Frühester Zeitstempel', [earliest[0]], []);
  }

  function applySimilarFiltersToSelection({ skipSync = false } = {}) {
    const nextFilterIds = new Set();
    const nextStatuses = new Map();
    const missingMap = new Map();
    const active = hasActiveSimilarFilters();

    if (active && dupState.results?.similarGroups) {
      for (const group of dupState.results.similarGroups) {
        const res = evaluateSimilarGroupByPriority(group, dupState.similarFilters);
        nextStatuses.set(group.id, res);
        for (const id of res.deleteIds) nextFilterIds.add(id);
        for (const m of res.missingItems) {
          if (m?.photoId && !missingMap.has(m.photoId)) {
            missingMap.set(m.photoId, m);
          }
        }
      }
    }

    for (const oldId of dupState.filterAppliedIds) {
      dupState.selectedPhotoIds.delete(oldId);
    }
    for (const nextId of nextFilterIds) {
      dupState.selectedPhotoIds.add(nextId);
    }
    dupState.filterAppliedIds = nextFilterIds;
    dupState.similarGroupStatuses = nextStatuses;
    if (dupState.selectedPhotoIds.size === 0) dupState.confirmSelectedDelete = false;
    if (!skipSync) syncSelectionUIInPlace();
    return {
      deleteCount: nextFilterIds.size,
      missingItems: Array.from(missingMap.values()),
    };
  }

  async function handleSimilarFilterToggle(filterKey, checked) {
    if (dupState.scanning || dupState.deleting || !dupState.results) return;
    if (!dupState.similarFilters || !(filterKey in dupState.similarFilters)) return;

    dupState.similarFilters[filterKey] = Boolean(checked);
    let evalRes = applySimilarFiltersToSelection();

    const needsMetaCheck = Boolean(
      dupState.similarFilters.highestResolution || dupState.similarFilters.earliestTimestamp
    );
    if (needsMetaCheck && evalRes.missingItems.length > 0 && !dupState.resolvingFilters) {
      dupState.resolvingFilters = true;
      cancelMetadataEnrichment();
      if (dupElements?.statusText) {
        dupElements.statusText.textContent = `Prüfe Auflösungen & Dateitypen für ${evalRes.missingItems.length} ähnliche Dateien…`;
        dupElements.statusText.dataset.tone = 'info';
      }
      syncSelectionUIInPlace();
      try {
        await enrichVisibleCardMetadata(evalRes.missingItems, { forceVideoUpgrade: true });
      } finally {
        dupState.resolvingFilters = false;
      }
      if (dupElements?.statusText) {
        dupElements.statusText.textContent = dupState.lastStatusText;
        dupElements.statusText.dataset.tone = dupState.lastStatusTone || 'info';
      }
      applySimilarFiltersToSelection();
    }
  }

  function buildPreviewImageUrl(thumbUrl) {
    const raw = String(thumbUrl || '');
    if (!raw) return '';
    try {
      const parsed = new URL(raw);
      const host = parsed.hostname.toLowerCase();
      const isFife =
        host.endsWith('googleusercontent.com') ||
        host.endsWith('usercontent.google.com') ||
        host.endsWith('ggpht.com');
      if (isFife) {
        const eqIdx = parsed.pathname.lastIndexOf('=');
        if (eqIdx > 0) {
          parsed.pathname = `${parsed.pathname.slice(0, eqIdx)}=w1600-h1200`;
          return parsed.toString();
        }
      }
    } catch (_) {
      // Unveränderte URL verwenden
    }
    return raw;
  }

  function buildFifeVideoVariantUrls(thumbUrl, fifeBaseUrls, variant) {
    const out = [];
    const seen = new Set();
    const pushBase = (raw) => {
      if (!raw) return;
      try {
        const parsed = new URL(raw);
        const host = parsed.hostname.toLowerCase();
        const isFife =
          host.endsWith('googleusercontent.com') ||
          host.endsWith('usercontent.google.com') ||
          host.endsWith('ggpht.com');
        if (!isFife) return;
        const eqIdx = parsed.pathname.lastIndexOf('=');
        const basePath = eqIdx > 0 ? parsed.pathname.slice(0, eqIdx) : parsed.pathname;
        parsed.pathname = `${basePath}=${variant}`;
        const str = parsed.toString();
        if (!seen.has(str)) {
          seen.add(str);
          out.push(str);
        }
      } catch (_) {
        // Ignorieren
      }
    };
    pushBase(thumbUrl);
    for (const base of fifeBaseUrls || []) pushBase(base);
    return out;
  }

  function setCachedVideoBlobUrl(photoId, blobUrl) {
    if (!photoId || !blobUrl) return;
    const cache = dupState.videoBlobCache;
    if (cache.has(photoId)) {
      const existing = cache.get(photoId);
      cache.delete(photoId);
      if (existing && existing !== blobUrl && typeof URL?.revokeObjectURL === 'function') {
        try {
          URL.revokeObjectURL(existing);
        } catch (_) {
          // Ignorieren
        }
      }
    }
    cache.set(photoId, blobUrl);
    while (cache.size > 3) {
      const oldestKey = cache.keys().next().value;
      const oldestUrl = cache.get(oldestKey);
      cache.delete(oldestKey);
      if (oldestUrl && typeof URL?.revokeObjectURL === 'function') {
        try {
          URL.revokeObjectURL(oldestUrl);
        } catch (_) {
          // Ignorieren
        }
      }
    }
  }

  function revokeAllVideoBlobUrls() {
    const cache = dupState.videoBlobCache;
    for (const url of cache.values()) {
      if (url && typeof URL?.revokeObjectURL === 'function') {
        try {
          URL.revokeObjectURL(url);
        } catch (_) {
          // Ignorieren
        }
      }
    }
    cache.clear();
  }

  function stopDupPreviewVideo() {
    if (dupState.previewTimeoutId) {
      clearTimeout(dupState.previewTimeoutId);
      dupState.previewTimeoutId = null;
    }
    if (dupState.previewAbortController) {
      dupState.previewAbortController.abort();
      dupState.previewAbortController = null;
    }
    if (dupState.previewPort) {
      try {
        dupState.previewPort.disconnect();
      } catch (_) {
        // Ignorieren
      }
      dupState.previewPort = null;
    }
    const video = dupElements?.lightboxVideo;
    if (video) {
      video.onerror = null;
      video.onloadeddata = null;
      video.oncanplay = null;
      try {
        if (typeof video.pause === 'function') video.pause();
      } catch (_) {
        // Ignorieren
      }
      video.removeAttribute('src');
      video.removeAttribute('poster');
      try {
        if (typeof video.load === 'function') video.load();
      } catch (_) {
        // Ignorieren
      }
      video.hidden = true;
    }
    if (dupElements?.lightboxVideoNote) {
      dupElements.lightboxVideoNote.hidden = true;
      dupElements.lightboxVideoNote.textContent = '';
      dupElements.lightboxVideoNote.removeAttribute('data-tone');
    }
  }

  function fetchVideoBlobViaBackground(urls, { signal, onProgress } = {}) {
    return new Promise((resolve) => {
      if (signal?.aborted) {
        resolve({ ok: false, reason: 'aborted', detail: 'aborted', sizeBytes: null });
        return;
      }

      const assembleBlob = (chunks, mimeType, loadedBytes) => {
        try {
          const byteParts = chunks.map((b64) => base64ToBytes(b64));
          const blob = new Blob(byteParts, { type: mimeType || 'video/mp4' });
          const blobUrl = URL.createObjectURL(blob);
          return { ok: true, blobUrl, mimeType: mimeType || 'video/mp4', loadedBytes };
        } catch (err) {
          return {
            ok: false,
            reason: 'blob-error',
            detail: err?.message || 'Blob-Erstellung fehlgeschlagen',
            sizeBytes: null,
          };
        }
      };

      if (typeof chrome?.runtime?.connect === 'function') {
        let settled = false;
        let port = null;
        let activeAttempt = null;
        let mimeType = '';
        let chunks = [];
        let loadedBytes = 0;

        const finish = (result) => {
          if (settled) return;
          settled = true;
          if (signal) signal.removeEventListener('abort', onAbort);
          if (dupState.previewPort === port) dupState.previewPort = null;
          try {
            port?.disconnect?.();
          } catch (_) {
            // Ignorieren
          }
          resolve(result);
        };

        const onAbort = () => {
          finish({ ok: false, reason: 'aborted', detail: 'aborted', sizeBytes: null });
        };

        try {
          port = chrome.runtime.connect({ name: 'gpkp-video-preview' });
          dupState.previewPort = port;
          if (signal) signal.addEventListener('abort', onAbort, { once: true });

          port.onDisconnect.addListener(() => {
            finish({ ok: false, reason: 'unavailable', detail: 'Verbindung getrennt', sizeBytes: null });
          });

          port.onMessage.addListener((ev) => {
            if (!ev || settled) return;
            if (ev.type === 'start') {
              activeAttempt = ev.attemptId;
              mimeType = ev.mimeType || 'video/mp4';
              chunks = [];
              loadedBytes = 0;
              onProgress?.(0, ev.totalBytes || null);
            } else if (ev.type === 'retry') {
              if (ev.attemptId === activeAttempt) {
                activeAttempt = null;
                chunks = [];
                loadedBytes = 0;
              }
            } else if (ev.type === 'chunk') {
              if (ev.attemptId === activeAttempt && ev.base64) {
                chunks.push(ev.base64);
                loadedBytes = ev.loadedBytes || loadedBytes;
                onProgress?.(loadedBytes, ev.totalBytes || null);
              }
            } else if (ev.type === 'done') {
              if (ev.attemptId === activeAttempt && chunks.length > 0) {
                finish(assembleBlob(chunks, mimeType, ev.loadedBytes || loadedBytes));
              } else {
                finish({ ok: false, reason: 'unavailable', detail: 'Leere Videoantwort', sizeBytes: null });
              }
            } else if (ev.type === 'error') {
              finish({
                ok: false,
                reason: ev.reason || 'unavailable',
                detail: ev.detail || 'Video nicht ladbar',
                sizeBytes: ev.sizeBytes ?? null,
              });
            }
          });

          port.postMessage({ type: 'start', urls });
        } catch (err) {
          finish({ ok: false, reason: 'unavailable', detail: err?.message || 'Port-Fehler', sizeBytes: null });
        }
        return;
      }

      if (typeof chrome?.runtime?.sendMessage === 'function') {
        chrome.runtime
          .sendMessage({ type: 'GPKP_FETCH_VIDEO_PREVIEW', urls })
          .then((res) => {
            if (signal?.aborted) {
              resolve({ ok: false, reason: 'aborted', detail: 'aborted', sizeBytes: null });
              return;
            }
            if (res?.ok && Array.isArray(res.chunks) && res.chunks.length > 0) {
              resolve(assembleBlob(res.chunks, res.mimeType || 'video/mp4', res.loadedBytes || 0));
            } else {
              resolve({
                ok: false,
                reason: res?.reason || 'unavailable',
                detail: res?.error || 'Video nicht ladbar',
                sizeBytes: res?.sizeBytes ?? null,
              });
            }
          })
          .catch((err) => {
            resolve({
              ok: false,
              reason: 'unavailable',
              detail: err?.message || 'Nachrichten-Fehler',
              sizeBytes: null,
            });
          });
        return;
      }

      resolve({ ok: false, reason: 'unavailable', detail: 'Keine Hintergrund-API', sizeBytes: null });
    });
  }

  async function loadDupPreviewVideo(item, posterUrl) {
    const video = dupElements?.lightboxVideo;
    const img = dupElements?.lightboxImg;
    const note = dupElements?.lightboxVideoNote;
    if (!video || !img) return;

    stopDupPreviewVideo();

    const ac = new AbortController();
    dupState.previewAbortController = ac;
    const expectedPhotoId = item.photoId;

    const isStillCurrent = () =>
      !ac.signal.aborted &&
      dupState.preview.open &&
      dupState.preview.items[dupState.preview.index]?.photoId === expectedPhotoId;

    const setNote = (text, tone = 'info') => {
      if (!note || !isStillCurrent()) return;
      if (!text) {
        note.hidden = true;
        note.textContent = '';
        note.removeAttribute('data-tone');
      } else {
        note.dataset.tone = tone;
        note.textContent = text;
        note.hidden = false;
      }
    };

    img.hidden = true;
    video.hidden = false;
    video.preload = 'auto';
    video.poster = posterUrl || item.thumbUrl || '';
    setNote('⏳ Lade Video…', 'info');

    const tryPlayVideoUrl = (srcUrl, { timeoutMs = 5500 } = {}) =>
      new Promise((resolve) => {
        if (!srcUrl || !isStillCurrent()) {
          resolve(false);
          return;
        }
        let settled = false;
        const done = (ok) => {
          if (settled) return;
          settled = true;
          if (dupState.previewTimeoutId) {
            clearTimeout(dupState.previewTimeoutId);
            dupState.previewTimeoutId = null;
          }
          ac.signal.removeEventListener('abort', onAbort);
          video.onerror = null;
          video.onloadeddata = null;
          video.oncanplay = null;
          if (ok && isStillCurrent()) {
            setNote('', 'info');
            try {
              const p = video.play?.();
              if (p && typeof p.catch === 'function') p.catch(() => {});
            } catch (_) {
              // Autoplay evtl. blockiert — Nutzer kann Play klicken
            }
          }
          resolve(ok);
        };
        const onAbort = () => done(false);
        ac.signal.addEventListener('abort', onAbort, { once: true });

        video.onerror = () => done(false);
        video.onloadeddata = () => done(true);
        video.oncanplay = () => done(true);
        dupState.previewTimeoutId = setTimeout(() => done(false), timeoutMs);

        video.src = srcUrl;
        try {
          if (typeof video.load === 'function') video.load();
        } catch (_) {
          done(false);
        }
      });

    // Check 0: Bereits gecachte Blob-URL
    if (dupState.videoBlobCache.has(expectedPhotoId)) {
      const cachedBlobUrl = dupState.videoBlobCache.get(expectedPhotoId);
      if (await tryPlayVideoUrl(cachedBlobUrl, { timeoutMs: 8000 })) return;
    }
    if (!isStillCurrent()) return;

    // Check 1: Live-<video>-Element im Raster-DOM
    try {
      const liveTile =
        typeof actions.findGridTileLink === 'function'
          ? actions.findGridTileLink(expectedPhotoId)
          : document.querySelector(`a[href*="/photo/${expectedPhotoId}"]`);
      const liveVideo = liveTile?.querySelector?.('video') || liveTile?.parentElement?.querySelector?.('video');
      const liveSrc = liveVideo?.currentSrc || liveVideo?.src || '';
      if (liveSrc && (await tryPlayVideoUrl(liveSrc))) return;
    } catch (_) {
      // Weiter mit Seiten-HTML
    }
    if (!isStillCurrent()) return;

    // Check 2: /photo/<id>-Seite parsen (googlevideo, video-downloads, FIFE base URLs)
    const pageDetails = item.href
      ? await fetchPhotoPageDetails(item.href, expectedPhotoId, ac.signal, { preferVideo: true })
      : null;
    if (!isStillCurrent()) return;

    for (const gvUrl of pageDetails?.googlevideoUrls || []) {
      if (await tryPlayVideoUrl(gvUrl)) return;
      if (!isStillCurrent()) return;
    }

    // Check 3: Authentifizierte CDN-Kandidaten aufbauen (=m22 -> =m18 -> video-downloads -> =dv)
    const candidates = [];
    const seen = new Set();
    const pushCand = (u) => {
      if (u && !seen.has(u)) {
        seen.add(u);
        candidates.push(u);
      }
    };
    for (const u of buildFifeVideoVariantUrls(item.thumbUrl, pageDetails?.fifeBaseUrls, 'm22')) pushCand(u);
    for (const u of buildFifeVideoVariantUrls(item.thumbUrl, pageDetails?.fifeBaseUrls, 'm18')) pushCand(u);
    for (const u of pageDetails?.videoDownloadUrls || []) pushCand(u);
    for (const u of buildFifeVideoVariantUrls(item.thumbUrl, pageDetails?.fifeBaseUrls, 'dv')) pushCand(u);

    // Check 4: Schnelle Redirect-Prüfung über Service Worker (GPKP_RESOLVE_VIDEO)
    if (candidates.length > 0 && typeof chrome?.runtime?.sendMessage === 'function') {
      try {
        const resolved = await chrome.runtime.sendMessage({
          type: 'GPKP_RESOLVE_VIDEO',
          urls: candidates,
        });
        if (!isStillCurrent()) return;
        if (resolved?.ok && resolved.isDirectStreamable && resolved.finalUrl) {
          if (await tryPlayVideoUrl(resolved.finalUrl)) return;
          if (!isStillCurrent()) return;
        }
      } catch (_) {
        // Weiter mit Port-Streaming
      }
    }

    // Check 5: Authentifizierter Streaming-Proxy im Service Worker -> Blob-URL
    let lastErrorReason = 'unavailable';
    if (candidates.length > 0) {
      const blobRes = await fetchVideoBlobViaBackground(candidates, {
        signal: ac.signal,
        onProgress: (loadedBytes, totalBytes) => {
          if (!isStillCurrent()) return;
          const loadedText = formatFileSize(loadedBytes) || '0 KB';
          const totalText = totalBytes ? ` / ${formatFileSize(totalBytes)}` : '';
          setNote(`⏳ Lade Video… ${loadedText}${totalText}`, 'info');
        },
      });
      if (!isStillCurrent()) {
        if (blobRes?.ok && blobRes.blobUrl && typeof URL?.revokeObjectURL === 'function') {
          try {
            URL.revokeObjectURL(blobRes.blobUrl);
          } catch (_) {
            // Ignorieren
          }
        }
        return;
      }
      if (blobRes?.ok && blobRes.blobUrl) {
        setCachedVideoBlobUrl(expectedPhotoId, blobRes.blobUrl);
        if (await tryPlayVideoUrl(blobRes.blobUrl, { timeoutMs: 8000 })) return;
      } else if (blobRes?.reason) {
        lastErrorReason = blobRes.reason;
      }
    }

    if (!isStillCurrent()) return;
    video.onerror = null;
    video.hidden = true;
    img.hidden = false;
    setNote(
      lastErrorReason === 'too-large'
        ? 'Video zu groß für Direktvorschau (> 35 MB) — „↗ Extern öffnen“ nutzen.'
        : 'Video konnte hier nicht direkt abgespielt werden — „↗ Extern öffnen“ nutzen.',
      'warning'
    );
  }

  function openDupPreview(group, itemIndex, groupDisplayTitle) {
    const items = (group?.items || []).filter(Boolean);
    if (items.length === 0) return;
    const idx = Math.max(0, Math.min(items.length - 1, Number(itemIndex) || 0));
    dupState.preview = {
      open: true,
      groupId: group.id || '',
      groupTitle: groupDisplayTitle || '',
      items: [...items],
      index: idx,
    };
    renderDupPreview();
  }

  function closeDupPreview() {
    dupState.preview.open = false;
    stopDupPreviewVideo();
    if (dupElements?.lightboxEl) {
      dupElements.lightboxEl.hidden = true;
    }
  }

  function stepDupPreview(delta) {
    if (!dupState.preview.open) return;
    const len = dupState.preview.items.length;
    if (len <= 1) return;
    dupState.preview.index = (dupState.preview.index + delta + len) % len;
    renderDupPreview();
  }

  function toggleCurrentPreviewSelection() {
    if (!dupState.preview.open || dupState.scanning || dupState.deleting) return;
    const item = dupState.preview.items[dupState.preview.index];
    if (!item?.photoId) return;
    if (dupState.selectedPhotoIds.has(item.photoId)) {
      dupState.selectedPhotoIds.delete(item.photoId);
      if (dupState.selectedPhotoIds.size === 0) dupState.confirmSelectedDelete = false;
    } else {
      dupState.selectedPhotoIds.add(item.photoId);
    }
    syncSelectionUIInPlace();
  }

  function renderDupPreview() {
    if (!dupElements?.lightboxEl || !dupState.preview.open) return;
    const { items, index, groupTitle } = dupState.preview;
    const item = items[index];
    if (!item) {
      closeDupPreview();
      return;
    }

    const {
      lightboxEl,
      lightboxTitle,
      lightboxSelectBtn,
      lightboxOpenLink,
      lightboxPrevBtn,
      lightboxNextBtn,
      lightboxImg,
      lightboxBadge,
      lightboxDate,
      lightboxFileMeta,
    } = dupElements;

    const itemIsVideo = isItemVideo(item);
    const posText = `${itemIsVideo ? 'Video' : 'Bild'} ${index + 1} / ${items.length}`;
    lightboxTitle.textContent = groupTitle ? `${posText} · ${groupTitle}` : posText;

    const highResUrl = buildPreviewImageUrl(item.thumbUrl);
    lightboxImg.dataset.fallbackSrc = item.thumbUrl || '';
    lightboxImg.onerror = () => {
      const fb = lightboxImg.dataset.fallbackSrc || '';
      if (fb && lightboxImg.src !== fb) {
        lightboxImg.src = fb;
      }
    };
    lightboxImg.src = highResUrl || item.thumbUrl || '';
    lightboxImg.alt = item.displayDate || (itemIsVideo ? 'Video-Vorschau' : 'Bildvorschau');

    if (itemIsVideo) {
      loadDupPreviewVideo(item, highResUrl);
    } else {
      stopDupPreviewVideo();
      lightboxImg.hidden = false;
    }

    const single = items.length <= 1;
    lightboxPrevBtn.hidden = single;
    lightboxNextBtn.hidden = single;
    lightboxPrevBtn.disabled = single;
    lightboxNextBtn.disabled = single;

    if (item.href) {
      lightboxOpenLink.href = item.href;
      lightboxOpenLink.hidden = false;
    } else {
      lightboxOpenLink.hidden = true;
    }

    if (itemIsVideo) {
      lightboxBadge.className = 'gpkp-dup-badge gpkp-dup-badge-video-still';
      lightboxBadge.textContent = item.videoDuration ? `🎬 Video · ${item.videoDuration}` : '🎬 Video';
      lightboxBadge.hidden = false;
    } else if (item.isVideoStill) {
      lightboxBadge.className = 'gpkp-dup-badge gpkp-dup-badge-video-still';
      lightboxBadge.textContent = '🖼 Standbild aus Video';
      lightboxBadge.hidden = false;
    } else if (item.role === 'keep') {
      lightboxBadge.className = 'gpkp-dup-badge gpkp-dup-badge-keep';
      lightboxBadge.textContent = `✓ Behalten (${item.reason || 'Früherer Zeitstempel'})`;
      lightboxBadge.hidden = false;
    } else if (item.role === 'delete') {
      lightboxBadge.className = 'gpkp-dup-badge gpkp-dup-badge-delete';
      lightboxBadge.textContent = `🗑 ${item.reason || 'Duplikat'}`;
      lightboxBadge.hidden = false;
    } else {
      lightboxBadge.hidden = true;
    }

    lightboxDate.textContent = item.displayDate || 'Zeitstempel unbekannt';

    if (hasDisplayableFileMeta(item.fileMeta)) {
      populateFileMetaElement(lightboxFileMeta, item.fileMeta, 'ready', item);
    } else if (dupState.failedMetaIds.has(item.photoId)) {
      populateFileMetaElement(lightboxFileMeta, null, 'unavailable', item);
    } else {
      populateFileMetaElement(lightboxFileMeta, null, 'loading', item);
    }

    const isSelected = dupState.selectedPhotoIds.has(item.photoId);
    lightboxSelectBtn.textContent = isSelected ? '✓ Ausgewählt' : '☑ Zum Löschen auswählen';
    lightboxSelectBtn.className = isSelected ? 'gpkp-dup-btn gpkp-dup-btn-primary' : 'gpkp-dup-btn';
    lightboxSelectBtn.disabled = Boolean(dupState.scanning || dupState.deleting);

    lightboxEl.hidden = false;
  }

  function syncSelectionUIInPlace() {
    if (!dupElements) return;
    const {
      selectExactDupsBtn,
      similarFilterBar,
      filterVideoOverImage,
      filterHighestResolution,
      filterEarliestTimestamp,
      similarFilterSummary,
      selectionBar,
      selectionCountText,
      selDeleteBtn,
      selAlbumBtn,
      selClearBtn,
      selectedConfirmBar,
      selectedConfirmText,
      selectedConfirmYes,
      confirmBar,
      body,
      lightboxSelectBtn,
    } = dupElements;

    const selectedCount = dupState.selectedPhotoIds.size;
    const busy = Boolean(dupState.scanning || dupState.deleting || dupState.resolvingFilters);

    if (selectionBar) {
      selectionBar.hidden = selectedCount === 0 || Boolean(dupState.scanning);
    }
    if (selectionCountText) {
      selectionCountText.textContent = `☑ ${selectedCount} Foto${selectedCount === 1 ? '' : 's'} ausgewählt`;
    }
    if (selDeleteBtn) {
      selDeleteBtn.textContent = `🗑 ${selectedCount} ausgewählte löschen`;
      selDeleteBtn.disabled = busy;
    }
    if (selAlbumBtn) {
      selAlbumBtn.textContent = `📁 ${selectedCount} ausgewählte in Album`;
      selAlbumBtn.disabled = busy;
    }
    if (selClearBtn) {
      selClearBtn.disabled = busy;
    }

    if (selectedConfirmBar) {
      const showSelConfirm = selectedCount > 0 && dupState.confirmSelectedDelete && !dupState.scanning;
      selectedConfirmBar.hidden = !showSelConfirm;
      if (showSelConfirm) {
        if (selectedConfirmText) {
          selectedConfirmText.textContent = `Wirklich ${selectedCount} ausgewählte Foto${selectedCount === 1 ? '' : 's'} in den Papierkorb verschieben?`;
        }
        if (selectedConfirmYes) {
          selectedConfirmYes.textContent = `Ja, ${selectedCount} löschen`;
          selectedConfirmYes.disabled = busy;
        }
        if (confirmBar) {
          confirmBar.hidden = true;
        }
      }
    }

    if (selectExactDupsBtn) {
      const exactDelIds = [];
      for (const group of dupState.results?.exactGroups || []) {
        for (const item of group.items || []) {
          if (item.role === 'delete' && item.photoId) exactDelIds.push(item.photoId);
        }
      }
      const showSelectExact = dupState.activeTab === 'exact' && exactDelIds.length > 0 && !dupState.scanning;
      selectExactDupsBtn.hidden = !showSelectExact;
      selectExactDupsBtn.disabled = busy;
      if (showSelectExact) {
        const allSelected = exactDelIds.every((id) => dupState.selectedPhotoIds.has(id));
        selectExactDupsBtn.textContent = allSelected
          ? '☐ Duplikate abwählen'
          : '☑ Alle Duplikate anwählen';
      }
    }

    if (similarFilterBar) {
      const simCount = dupState.results?.similarGroups?.length || 0;
      const showFilterBar = dupState.activeTab === 'similar' && simCount > 0 && !dupState.scanning;
      similarFilterBar.hidden = !showFilterBar;

      const syncFilterInput = (input, key) => {
        if (!input) return;
        const active = Boolean(dupState.similarFilters?.[key]);
        input.checked = active;
        input.disabled = busy;
        if (input.parentElement) {
          input.parentElement.dataset.active = String(active);
        }
      };
      syncFilterInput(filterVideoOverImage, 'videoOverImage');
      syncFilterInput(filterHighestResolution, 'highestResolution');
      syncFilterInput(filterEarliestTimestamp, 'earliestTimestamp');

      if (similarFilterSummary) {
        if (dupState.resolvingFilters) {
          similarFilterSummary.textContent = '⏳ Prüfe Auflösungen & Dateitypen…';
        } else if (!hasActiveSimilarFilters()) {
          similarFilterSummary.textContent = 'Kein Auto-Filter aktiv';
        } else {
          let conflictCount = 0;
          for (const st of dupState.similarGroupStatuses.values()) {
            if (st?.status === 'conflict') conflictCount++;
          }
          const appliedCount = dupState.filterAppliedIds.size;
          similarFilterSummary.textContent =
            conflictCount > 0
              ? `${appliedCount} angewählt · ${conflictCount} Konflikt${conflictCount === 1 ? '' : 'e'} (alle behalten)`
              : `${appliedCount} angewählt`;
        }
      }
    }

    if (dupState.preview.open && lightboxSelectBtn) {
      const currentPreviewItem = dupState.preview.items[dupState.preview.index];
      const isPreviewSelected = Boolean(
        currentPreviewItem?.photoId && dupState.selectedPhotoIds.has(currentPreviewItem.photoId)
      );
      lightboxSelectBtn.textContent = isPreviewSelected ? '✓ Ausgewählt' : '☑ Zum Löschen auswählen';
      lightboxSelectBtn.className = isPreviewSelected ? 'gpkp-dup-btn gpkp-dup-btn-primary' : 'gpkp-dup-btn';
      lightboxSelectBtn.disabled = busy;
    }

    if (!body) return;
    const cards = body.querySelectorAll('.gpkp-dup-card[data-photo-id]');
    for (const card of cards) {
      const isSelected = dupState.selectedPhotoIds.has(card.dataset.photoId);
      card.dataset.selected = String(isSelected);
      const input = card.querySelector('.gpkp-dup-check-input');
      if (input) {
        input.checked = isSelected;
        input.disabled = busy;
      }
    }

    const groupButtons = body.querySelectorAll('[data-group-select-id]');
    if (groupButtons.length > 0 && dupState.results) {
      const groupMap = new Map();
      for (const g of dupState.results.exactGroups || []) groupMap.set(g.id, g);
      for (const g of dupState.results.similarGroups || []) groupMap.set(g.id, g);
      for (const btn of groupButtons) {
        const group = groupMap.get(btn.dataset.groupSelectId);
        const allInGroup = Boolean(
          group &&
            group.items.length > 0 &&
            group.items.every((m) => dupState.selectedPhotoIds.has(m.photoId))
        );
        btn.textContent = allInGroup ? '☑ Gruppe abwählen' : '☑ Gruppe anwählen';
        btn.disabled = busy;
      }
    }

    const conflictBadges = body.querySelectorAll('[data-group-conflict-id]');
    for (const badge of conflictBadges) {
      const st = dupState.similarGroupStatuses.get(badge.dataset.groupConflictId);
      if (hasActiveSimilarFilters() && st?.status === 'conflict') {
        badge.hidden = false;
        badge.textContent = '⚖️ Konflikt — alle behalten';
        if (st.reason) badge.setAttribute('title', st.reason);
        else badge.removeAttribute('title');
      } else {
        badge.hidden = true;
        badge.textContent = '';
        badge.removeAttribute('title');
      }
    }
  }

  function hasDisplayableFileMeta(meta) {
    return Boolean(
      meta &&
        ((meta.origWidth > 0 && meta.origHeight > 0) ||
          meta.fileType ||
          (Number.isFinite(meta.sizeBytes) && meta.sizeBytes > 0))
    );
  }

  function formatFileSize(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes < 1024) return `${Math.round(bytes)} B`;
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0).replace('.', ',')} KB`;
    }
    if (bytes < 1024 * 1024 * 1024) {
      const mb = bytes / (1024 * 1024);
      return `${mb.toFixed(mb < 10 ? 2 : 1).replace('.', ',')} MB`;
    }
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2).replace('.', ',')} GB`;
  }

  function formatResolution(w, h) {
    if (!w || !h || w <= 0 || h <= 0) return '';
    return `${Math.round(w)}×${Math.round(h)} px`;
  }

  const VIDEO_META_TYPES = new Set(['MP4', 'MOV', 'MKV', 'M4V', 'AVI', '3GP', 'WEBM']);

  function isVideoFileType(ft) {
    return VIDEO_META_TYPES.has(String(ft || '').toUpperCase());
  }

  function populateFileMetaElement(el, fileMeta, state, item = null) {
    if (!el) return;
    el.textContent = '';
    el.dataset.metaState = state;

    const itemIsVideo = Boolean(item?.isVideo || isVideoFileType(fileMeta?.fileType));
    const itemDuration = item?.videoDuration || '';
    const rawType = String(fileMeta?.fileType || '').toUpperCase();
    const realVideoType = isVideoFileType(rawType) ? rawType : '';

    const appendVideoChip = () => {
      const chip = document.createElement('span');
      chip.className = 'gpkp-dup-file-chip';
      chip.dataset.kind = 'video';
      const base = realVideoType ? `🎬 ${realVideoType}` : '🎬 VIDEO';
      chip.textContent = itemDuration ? `${base} · ${itemDuration}` : base;
      el.appendChild(chip);
    };

    if (state === 'loading') {
      if (itemIsVideo) appendVideoChip();
      const span = document.createElement('span');
      span.className = 'gpkp-dup-file-loading';
      span.textContent = 'Lade Details…';
      el.appendChild(span);
      el.removeAttribute('title');
      return;
    }

    if (state !== 'ready' || !hasDisplayableFileMeta(fileMeta)) {
      if (itemIsVideo) {
        appendVideoChip();
      } else {
        const span = document.createElement('span');
        span.className = 'gpkp-dup-file-na';
        span.textContent = 'Details n. v.';
        el.appendChild(span);
      }
      el.removeAttribute('title');
      return;
    }

    if (itemIsVideo) {
      appendVideoChip();
    }

    const resText = formatResolution(fileMeta.origWidth, fileMeta.origHeight);
    if (resText) {
      const chip = document.createElement('span');
      chip.className = 'gpkp-dup-file-chip';
      chip.dataset.kind = 'res';
      chip.textContent = itemIsVideo && !realVideoType ? `Vorschau ${resText}` : resText;
      el.appendChild(chip);
    }

    if (!itemIsVideo && rawType) {
      const chip = document.createElement('span');
      chip.className = 'gpkp-dup-file-chip';
      chip.dataset.kind = 'type';
      chip.textContent = rawType;
      el.appendChild(chip);
    }

    const sizeText = (!itemIsVideo || realVideoType) ? formatFileSize(fileMeta.sizeBytes) : '';
    if (sizeText) {
      const chip = document.createElement('span');
      chip.className = 'gpkp-dup-file-chip';
      chip.dataset.kind = 'size';
      chip.textContent = sizeText;
      el.appendChild(chip);
    }

    const titleParts = [];
    if (itemIsVideo) titleParts.push(realVideoType ? `Video (${realVideoType})` : 'Video-Vorschaubild');
    if (fileMeta.fileName) titleParts.push(fileMeta.fileName);
    if (fileMeta.origWidth > 0 && fileMeta.origHeight > 0) {
      const mp = (fileMeta.origWidth * fileMeta.origHeight) / 1e6;
      titleParts.push(`${mp.toFixed(1).replace('.', ',')} MP`);
    }
    if (titleParts.length > 0) {
      el.setAttribute('title', titleParts.join(' · '));
    } else {
      el.removeAttribute('title');
    }
  }

  function normalizeFallbackExt(extRaw) {
    const ext = String(extRaw || '').toLowerCase();
    if (ext === 'jpeg' || ext === 'jpe') return 'JPG';
    if (ext === 'heif') return 'HEIC';
    if (ext === 'tif') return 'TIFF';
    return ext.toUpperCase();
  }

  function unescapeGoogleHtmlStrings(html) {
    let text = String(html || '');
    for (let pass = 0; pass < 2; pass++) {
      text = text
        .replace(/\\\\u003d|\\u003d/gi, '=')
        .replace(/\\\\u0026|\\u0026/gi, '&')
        .replace(/\\\\u002f|\\u002f/gi, '/')
        .replace(/\\\\u003a|\\u003a/gi, ':')
        .replace(/\\\\u003f|\\u003f/gi, '?')
        .replace(/\\\\u0025|\\u0025/gi, '%')
        .replace(/\\\\\//g, '/')
        .replace(/\\\//g, '/')
        .replace(/&amp;/gi, '&');
    }
    return text;
  }

  function extractItagFromUrl(rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      const itag = parsed.searchParams.get('itag');
      return itag ? parseInt(itag, 10) : 0;
    } catch (_) {
      const m = String(rawUrl || '').match(/[?&]itag=(\d+)/i);
      return m ? parseInt(m[1], 10) : 0;
    }
  }

  function getProgressiveItagRank(rawUrl) {
    const itag = extractItagFromUrl(rawUrl);
    if (itag === 22) return 4;
    if (itag === 37) return 3;
    if (itag === 59) return 2;
    if (itag === 18) return 1;
    return 0;
  }

  function isAudioOnlyVideoUrl(rawUrl) {
    const lower = String(rawUrl || '').toLowerCase();
    if (lower.includes('mime=audio')) return true;
    const itag = extractItagFromUrl(rawUrl);
    return itag === 140 || itag === 141 || itag === 249 || itag === 250 || itag === 251;
  }

  async function fetchPhotoPageDetails(href, photoId, signal, { preferVideo = false } = {}) {
    const cacheKey = String(photoId || href || '');
    if (cacheKey && dupState.pageDetailsCache.has(cacheKey)) {
      const cached = dupState.pageDetailsCache.get(cacheKey);
      if (cached && (!preferVideo || cached._preferVideo || isVideoFileType(cached.fileType))) {
        return cached;
      }
    }
    if (typeof fetch !== 'function' || !href) return null;
    const baseHref =
      window.location?.href ||
      (window.location?.origin ? `${window.location.origin}${window.location.pathname || '/'}` : '');
    if (!baseHref) return null;
    let url = null;
    try {
      url = new URL(href, baseHref);
    } catch (_) {
      return null;
    }
    if (
      (window.location?.origin && url.origin !== window.location.origin) ||
      !url.pathname.includes('/photo/')
    ) {
      return null;
    }

    try {
      const response = await fetch(url.toString(), { credentials: 'include', signal });
      if (!response?.ok) return null;
      const rawHtml = await response.text();
      if (!rawHtml) return null;
      const html = unescapeGoogleHtmlStrings(rawHtml);

      // 1) Videostream-URLs extrahieren (googlevideo, video-downloads, FIFE base URLs)
      const googlevideoUrls = [];
      const seenGv = new Set();
      const pushGv = (rawCandidate) => {
        const clean = String(rawCandidate || '').trim().replace(/[),;]+$/, '');
        if (!clean || seenGv.has(clean)) return;
        try {
          const parsed = new URL(clean);
          if (parsed.protocol !== 'https:') return;
          if (isAudioOnlyVideoUrl(clean)) return;
          seenGv.add(clean);
          googlevideoUrls.push(clean);
        } catch (_) {
          // Ungültige URL ignorieren
        }
      };

      const gvRe = /https:\/\/[a-z0-9._-]*googlevideo\.com\/videoplayback[^\s"'<>|\\]+/gi;
      let m;
      while ((m = gvRe.exec(html)) !== null) pushGv(m[0]);

      const gvEncRe = /https%3A%2F%2F[^\s"'<>|,%]*googlevideo\.com%2Fvideoplayback[^\s"'<>|,]+/gi;
      while ((m = gvEncRe.exec(html)) !== null) {
        try {
          pushGv(decodeURIComponent(m[0]));
        } catch (_) {
          // Ignorieren
        }
      }
      googlevideoUrls.sort((a, b) => getProgressiveItagRank(b) - getProgressiveItagRank(a));

      const videoDownloadUrls = [];
      const seenVd = new Set();
      const vdRe = /https:\/\/video-downloads\.googleusercontent\.com\/[^\s"'<>|\\]+/gi;
      while ((m = vdRe.exec(html)) !== null) {
        const clean = m[0].trim().replace(/[),;]+$/, '');
        if (!clean || seenVd.has(clean)) continue;
        try {
          const parsed = new URL(clean);
          if (parsed.protocol === 'https:') {
            seenVd.add(clean);
            videoDownloadUrls.push(clean);
          }
        } catch (_) {
          // Ignorieren
        }
      }

      const fifeBaseUrls = [];
      const seenFife = new Set();
      const fifeRe = /https:\/\/(?:lh\d|photos\.fife)\.(?:googleusercontent|usercontent\.google)\.com\/(?:pw|lr)\/[A-Za-z0-9_-]+/gi;
      while ((m = fifeRe.exec(html)) !== null && fifeBaseUrls.length < 4) {
        const clean = m[0];
        if (!seenFife.has(clean)) {
          seenFife.add(clean);
          fifeBaseUrls.push(clean);
        }
      }

      // 2) Abmessungen & Dateiname / Dateityp extrahieren
      let bestW = null;
      let bestH = null;
      let bestArea = 0;
      const dimRe = /\["https:\/\/[^"]*(?:googleusercontent|usercontent\.google|ggpht)\.com[^"]*",\s*(\d{2,5})\s*,\s*(\d{2,5})\b/g;
      while ((m = dimRe.exec(html)) !== null) {
        const w = parseInt(m[1], 10);
        const h = parseInt(m[2], 10);
        if (w >= 16 && w <= 50000 && h >= 16 && h <= 50000 && w * h > bestArea) {
          bestW = w;
          bestH = h;
          bestArea = w * h;
        }
      }

      let fileName = '';
      let fileType = '';
      const fileRe = /"([^"\\/]{1,140}\.(jpe?g|png|heic|heif|webp|gif|dng|raw|cr2|nef|arw|bmp|tiff?|avif|mp4|mov|mkv|m4v|avi|3gp|webm))"/gi;
      let fallbackFile = null;
      while ((m = fileRe.exec(html)) !== null) {
        const candidateName = m[1];
        const candidateType = normalizeFallbackExt(m[2]);
        if (!fallbackFile) {
          fallbackFile = { fileName: candidateName, fileType: candidateType };
        }
        if (preferVideo && isVideoFileType(candidateType)) {
          fileName = candidateName;
          fileType = candidateType;
          break;
        }
        if (!preferVideo) {
          fileName = candidateName;
          fileType = candidateType;
          break;
        }
      }
      if (!fileName && fallbackFile) {
        fileName = fallbackFile.fileName;
        fileType = fallbackFile.fileType;
      }

      const details = {
        origWidth: bestW,
        origHeight: bestH,
        fileType,
        fileName,
        googlevideoUrls,
        videoDownloadUrls,
        fifeBaseUrls,
        _preferVideo: preferVideo,
      };
      if (cacheKey) {
        dupState.pageDetailsCache.set(cacheKey, details);
      }
      return details;
    } catch (_) {
      return null;
    }
  }

  async function fetchPhotoPageMetaFallback(href, signal, photoId = '', { preferVideo = false } = {}) {
    const details = await fetchPhotoPageDetails(href, photoId, signal, { preferVideo });
    if (!details) return null;
    if ((details.origWidth && details.origHeight) || details.fileType || details.fileName) {
      return {
        origWidth: details.origWidth,
        origHeight: details.origHeight,
        fileType: details.fileType,
        fileName: details.fileName,
      };
    }
    return null;
  }

  function cancelMetadataEnrichment() {
    if (dupState.metaAbortController) {
      dupState.metaAbortController.abort();
      dupState.metaAbortController = null;
    }
  }

  function applyFileMetaToState(photoId, meta) {
    const detectedVideo = isVideoFileType(meta?.fileType);
    for (const item of dupState.hashedItems) {
      if (item?.photoId === photoId) {
        item.fileMeta = meta;
        if (detectedVideo) item.isVideo = true;
      }
    }
    if (dupState.results) {
      for (const group of [...(dupState.results.exactGroups || []), ...(dupState.results.similarGroups || [])]) {
        for (const item of group.items || []) {
          if (item?.photoId === photoId) {
            item.fileMeta = meta;
            if (detectedVideo) item.isVideo = true;
          }
        }
      }
    }
  }

  function scheduleMetaCacheSave() {
    if (!(dupState.scannedAt > 0 || dupState.hashedItems.length > 0)) return;
    if (dupState.metaSaveTimer) clearTimeout(dupState.metaSaveTimer);
    dupState.metaSaveTimer = setTimeout(() => {
      dupState.metaSaveTimer = null;
      saveDupScanCache();
    }, 1200);
  }

  function updateFileMetaNodesInPlace(photoId, meta, state, item = null) {
    const body = dupElements?.body;
    if (!body) return;
    const nodes = body.querySelectorAll('.gpkp-dup-file-meta[data-photo-id]');
    for (const node of nodes) {
      if (node.dataset.photoId === photoId) {
        populateFileMetaElement(node, meta, state, item);
      }
    }
  }

  async function enrichVisibleCardMetadata(items, { forceVideoUpgrade = false } = {}) {
    const unique = [];
    const seen = new Set();
    for (const item of items || []) {
      if (!item?.photoId || seen.has(item.photoId)) continue;
      const needsVideoUpgrade = Boolean(
        forceVideoUpgrade && item.isVideo && !isVideoFileType(item.fileMeta?.fileType)
      );
      if (!needsVideoUpgrade && (hasDisplayableFileMeta(item.fileMeta) || dupState.failedMetaIds.has(item.photoId))) {
        continue;
      }
      seen.add(item.photoId);
      unique.push(item);
    }
    if (unique.length === 0) return;

    const ac = new AbortController();
    dupState.metaAbortController = ac;
    let cursor = 0;

    const runWorker = async () => {
      while (!ac.signal.aborted) {
        const idx = cursor++;
        if (idx >= unique.length) return;
        const item = unique[idx];

        let origWidth = item.fileMeta?.origWidth || null;
        let origHeight = item.fileMeta?.origHeight || null;
        let fileType = item.fileMeta?.fileType ? String(item.fileMeta.fileType).toUpperCase() : '';
        let sizeBytes = Number.isFinite(item.fileMeta?.sizeBytes) && item.fileMeta.sizeBytes > 0
          ? item.fileMeta.sizeBytes
          : null;
        let fileName = item.fileMeta?.fileName ? String(item.fileMeta.fileName) : '';
        let source = item.fileMeta?.source || '';

        if (item.isVideo && !isVideoFileType(fileType)) {
          // Poster-JPEG-Werte beim Video-Upgrade nicht als bestätigte Video-Werte festhalten
          fileType = '';
          sizeBytes = null;
        }

        try {
          if (item.thumbUrl && typeof chrome?.runtime?.sendMessage === 'function') {
            const res = await chrome.runtime.sendMessage({
              type: 'GPKP_INSPECT_IMAGE',
              url: item.thumbUrl,
              isVideo: Boolean(item.isVideo),
            });
            if (ac.signal.aborted) return;
            if (res?.ok) {
              const resType = res.fileType ? String(res.fileType).toUpperCase() : '';
              const resIsVideo = isVideoFileType(resType);
              if (res.origWidth > 0 && res.origHeight > 0) {
                if (!item.isVideo || resIsVideo || !origWidth || !origHeight) {
                  origWidth = res.origWidth;
                  origHeight = res.origHeight;
                }
              }
              if (resType && (!item.isVideo || resIsVideo || !fileType)) {
                fileType = resType;
              }
              if (Number.isFinite(res.sizeBytes) && res.sizeBytes > 0) {
                if (!item.isVideo || resIsVideo || sizeBytes === null) {
                  sizeBytes = res.sizeBytes;
                }
              }
              if (res.fileName && (!fileName || resIsVideo)) {
                fileName = String(res.fileName);
              }
              if (res.source) source = res.source;
            }
          }
        } catch (_) {
          // Fallback auf Foto-Seite
        }

        if (ac.signal.aborted) return;

        if (!origWidth || !origHeight || !fileType || (item.isVideo && !isVideoFileType(fileType))) {
          const pageMeta = await fetchPhotoPageMetaFallback(item.href, ac.signal, item.photoId, {
            preferVideo: Boolean(item.isVideo),
          });
          if (ac.signal.aborted) return;
          if (pageMeta) {
            if (
              pageMeta.origWidth > 0 &&
              pageMeta.origHeight > 0 &&
              (!origWidth || !origHeight || (item.isVideo && !isVideoFileType(fileType)))
            ) {
              origWidth = pageMeta.origWidth;
              origHeight = pageMeta.origHeight;
            }
            if ((!fileType || (item.isVideo && !isVideoFileType(fileType))) && pageMeta.fileType) {
              fileType = pageMeta.fileType;
            }
            if ((!fileName || (item.isVideo && isVideoFileType(pageMeta.fileType))) && pageMeta.fileName) {
              fileName = pageMeta.fileName;
            }
            source = source ? `${source}+page` : 'page';
          }
        }

        if (ac.signal.aborted) return;

        const merged = { origWidth, origHeight, fileType, sizeBytes, fileName, source };
        if (hasDisplayableFileMeta(merged)) {
          dupState.failedMetaIds.delete(item.photoId);
          applyFileMetaToState(item.photoId, merged);
          updateFileMetaNodesInPlace(item.photoId, merged, 'ready', item);
          if (
            dupState.preview.open &&
            dupElements?.lightboxFileMeta &&
            dupState.preview.items[dupState.preview.index]?.photoId === item.photoId
          ) {
            populateFileMetaElement(dupElements.lightboxFileMeta, merged, 'ready', item);
          }
          if (hasActiveSimilarFilters()) {
            applySimilarFiltersToSelection();
          } else {
            syncSelectionUIInPlace();
          }
          scheduleMetaCacheSave();
        } else {
          dupState.failedMetaIds.add(item.photoId);
          updateFileMetaNodesInPlace(item.photoId, null, 'unavailable', item);
          if (
            dupState.preview.open &&
            dupElements?.lightboxFileMeta &&
            dupState.preview.items[dupState.preview.index]?.photoId === item.photoId
          ) {
            populateFileMetaElement(dupElements.lightboxFileMeta, null, 'unavailable', item);
          }
          if (hasActiveSimilarFilters()) {
            applySimilarFiltersToSelection();
          } else {
            syncSelectionUIInPlace();
          }
        }
      }
    };

    try {
      await Promise.all(Array.from({ length: Math.min(4, unique.length) }, () => runWorker()));
    } finally {
      if (dupState.metaAbortController === ac) {
        dupState.metaAbortController = null;
      }
    }
  }

  /**
   * Löscht ausgewählte Duplikate sicher aus dem Google-Fotos-DOM:
   * Schließt das modale <dialog> SOFORT (ohne Exit-Transition) VOR den DOM-Klicks,
   * da `showModal()` die Seite inert macht, und öffnet es nach Abschluss wieder.
   * Nutzt primär schnelles Multi-Select-Batch-Löschen im Raster (`deleteGridPhotosBatch`).
   */
  async function deletePhotosFromScanner(targets, labelPrefix = 'Lösche Duplikat') {
    if (dupState.deleting || !targets || targets.length === 0) return;
    cancelMetadataEnrichment();
    dupState.deleting = true;
    dupState.confirmGroupId = null;
    dupState.confirmSelectedDelete = false;
    const ac = new AbortController();
    dupState.actionAbortController = ac;

    const wasOpen = Boolean(dupDialogEl?.open);
    if (wasOpen && dupDialogEl) {
      dupDialogEl.setAttribute('data-instant-close', 'true');
      dupDialogEl.removeAttribute('data-closing');
      dupDialogEl.close();
      await new Promise((r) => setTimeout(r, 140));
    }

    // Von unten nach oben löschen, damit sich Scroll-Offsets oberer Fotos nicht verschieben
    const orderedTargets = [...targets].sort((a, b) => (b.scrollTop || 0) - (a.scrollTop || 0));
    const deletedIds = new Set();
    let failedReasons = [];
    let failed = 0;
    let batchDeletedCount = 0;
    let fallbackDeletedCount = 0;
    let abortedEarly = false;
    let finalToast = null;

    const useBatch =
      typeof actions.deleteGridPhotosBatch === 'function' &&
      actions.deleteGridPhotoById === defaultDeleteGridPhotoById;

    try {
      if (useBatch) {
        const batchRes = await actions.deleteGridPhotosBatch(orderedTargets, {
          autoConfirm: true,
          signal: ac.signal,
          onProgress: ({ phase, index, total, count, selected, scrollPct, displayDate }) => {
            if (phase === 'seeking') {
              const dateHint = displayDate ? ` (${displayDate})` : '';
              showToast(`🔍 Springe zu Datum${dateHint}… ${selected}/${total} markiert · Esc = Stopp`, 'info');
            } else if (phase === 'sweeping') {
              const pctText = Number.isFinite(scrollPct) ? ` (${scrollPct} %)` : '';
              showToast(`☑ Durchsuche Raster & markiere… ${selected}/${total}${pctText} · Esc = Stopp`, 'info');
            } else if (phase === 'selecting') {
              showToast(`☑ Markiere ${labelPrefix} ${index}/${total} im Raster…`, 'info');
            } else if (phase === 'trashing') {
              showToast(`🗑 Verschiebe ${count} markierte Fotos als Gruppe in den Papierkorb…`, 'info');
            } else if (phase === 'fallback') {
              showToast(`🗑 Einzel-Fallback ${index}/${total}…`, 'info');
            }
          },
        });
        for (const id of batchRes?.deletedIds || []) {
          deletedIds.add(id);
        }
        failed = batchRes?.failed || 0;
        failedReasons = Array.isArray(batchRes?.failedReasons) ? batchRes.failedReasons : [];
        batchDeletedCount = batchRes?.batchDeletedCount || 0;
        fallbackDeletedCount = batchRes?.fallbackDeletedCount || 0;
        abortedEarly = Boolean(batchRes?.abortedEarly);
      } else {
        let consecutiveFailures = 0;
        for (let i = 0; i < orderedTargets.length && !ac.signal.aborted; i++) {
          const target = orderedTargets[i];
          showToast(`🗑 ${labelPrefix} ${i + 1}/${orderedTargets.length}…`, 'info');
          const res = await actions.deleteGridPhotoById(target.photoId, {
            href: target.href,
            scrollTop: target.scrollTop,
            scrollRatio: target.scrollRatio,
            timestampMs: target.timestampMs,
            dateSource: target.dateSource,
            autoConfirm: true,
          });
          if (res?.ok) {
            deletedIds.add(target.photoId);
            consecutiveFailures = 0;
          } else {
            failed++;
            consecutiveFailures++;
            failedReasons.push(res?.detail || res?.message || 'unbekannt');
            if (consecutiveFailures >= 5 && i < orderedTargets.length - 1) {
              abortedEarly = true;
              break;
            }
          }
          await new Promise((r) => setTimeout(r, 150));
        }
        if (ac.signal.aborted) {
          abortedEarly = true;
        }
      }

      removeDeletedFromState(deletedIds);

      if (ac.signal.aborted) {
        dupState.lastStatusTone = 'info';
        dupState.lastStatusText =
          deletedIds.size > 0
            ? `${deletedIds.size} Foto(s) verschoben · Aktion abgebrochen (Esc).`
            : 'Löschen abgebrochen (Esc).';
        finalToast = {
          message:
            deletedIds.size > 0
              ? `⏹ Abgebrochen (${deletedIds.size} Foto(s) bereits verschoben)`
              : '⏹ Aktion abgebrochen',
          tone: 'info',
        };
      } else if (failed > 0) {
        const firstReason = failedReasons[0] || 'unbekannt';
        const abortSuffix = abortedEarly ? ' · Abgebrochen nach 5 Fehlern in Folge' : '';
        console.warn('[Keyboard Pro] Duplikat-Löschen fehlgeschlagen:', {
          deleted: deletedIds.size,
          failed,
          batchDeletedCount,
          fallbackDeletedCount,
          abortedEarly,
          reasons: failedReasons.slice(0, 5),
        });
        dupState.lastStatusTone = 'warning';
        dupState.lastStatusText =
          deletedIds.size > 0
            ? `${deletedIds.size} verschoben, ${failed} fehlgeschlagen (${firstReason})${abortSuffix}`
            : `Löschen fehlgeschlagen (${firstReason})${abortSuffix} — DevTools-Konsole prüfen`;
        finalToast = {
          message:
            deletedIds.size > 0
              ? `⚠️ ${deletedIds.size} gelöscht, ${failed} fehlgeschlagen (${firstReason})${abortSuffix}`
              : `⚠️ Löschen fehlgeschlagen (${firstReason})${abortSuffix}`,
          tone: 'warning',
        };
      } else if (deletedIds.size > 0) {
        dupState.lastStatusTone = 'success';
        if (batchDeletedCount > 0 && fallbackDeletedCount === 0) {
          dupState.lastStatusText = `${deletedIds.size} Foto(s) als Gruppe im Raster in den Papierkorb verschoben.`;
        } else if (batchDeletedCount > 0 && fallbackDeletedCount > 0) {
          dupState.lastStatusText = `${deletedIds.size} Foto(s) in den Papierkorb verschoben (${batchDeletedCount} als Gruppe, ${fallbackDeletedCount} einzeln).`;
        } else {
          dupState.lastStatusText = `${deletedIds.size} Foto(s) verifiziert in den Papierkorb verschoben.`;
        }
        finalToast = {
          message: `🗑 ${deletedIds.size} Foto(s) in Papierkorb verschoben`,
          tone: 'success',
        };
      }
      if (dupElements?.statusText) {
        dupElements.statusText.textContent = dupState.lastStatusText;
        dupElements.statusText.dataset.tone = dupState.lastStatusTone;
      }
    } finally {
      dupState.actionAbortController = null;
      dupState.deleting = false;
      if (wasOpen && dupDialogEl) {
        dupDialogEl.removeAttribute('data-instant-close');
        dupDialogEl.removeAttribute('data-closing');
        syncDupViewNotice();
        renderDuplicateResults();
        dupDialogEl.showModal();
      }
      if (finalToast) {
        showToast(finalToast.message, finalToast.tone);
      }
    }
  }

  /**
   * Markiert ausgewählte Fotos im Raster und öffnet den Google-Fotos-Albumdialog,
   * damit sie gesammelt in ein Album gelegt werden können.
   */
  async function addPhotosToAlbumFromScanner(targets) {
    if (dupState.deleting || !targets || targets.length === 0) return;
    if (typeof actions.addGridPhotosToAlbum !== 'function') {
      showToast('⚠️ Album-Aktion nicht verfügbar', 'warning');
      return;
    }

    cancelMetadataEnrichment();
    dupState.deleting = true;
    dupState.confirmBatch = false;
    dupState.confirmGroupId = null;
    dupState.confirmSelectedDelete = false;
    const ac = new AbortController();
    dupState.actionAbortController = ac;

    const wasOpen = Boolean(dupDialogEl?.open);
    if (wasOpen && dupDialogEl) {
      dupDialogEl.setAttribute('data-instant-close', 'true');
      dupDialogEl.removeAttribute('data-closing');
      dupDialogEl.close();
      await new Promise((r) => setTimeout(r, 140));
    }

    let keepClosedForAlbumPicker = false;
    let finalToast = null;

    try {
      const res = await actions.addGridPhotosToAlbum(targets, {
        signal: ac.signal,
        onProgress: ({ phase, index, total, selected, scrollPct, displayDate }) => {
          if (phase === 'seeking') {
            const dateHint = displayDate ? ` (${displayDate})` : '';
            showToast(`🔍 Springe zu Datum${dateHint}… ${selected}/${total} markiert · Esc = Stopp`, 'info');
          } else if (phase === 'sweeping') {
            const pctText = Number.isFinite(scrollPct) ? ` (${scrollPct} %)` : '';
            showToast(`☑ Durchsuche Raster & markiere… ${selected}/${total}${pctText} · Esc = Stopp`, 'info');
          } else if (phase === 'selecting') {
            showToast(`☑ Markiere Foto ${index}/${total} für Album…`, 'info');
          }
        },
      });

      if (res?.ok) {
        keepClosedForAlbumPicker = true;
        const remainingHint =
          res.remainingCount > 0 ? ` (${res.remainingCount} übrig)` : '';
        dupState.lastStatusTone = 'success';
        dupState.lastStatusText = res.albumDialogOpened
          ? `${res.selectedCount} Foto(s) markiert – Album im Dialog wählen oder neu erstellen${remainingHint}.`
          : `${res.selectedCount} Foto(s) markiert – bitte Album-Ziel bestätigen${remainingHint}.`;
        finalToast = {
          message: `📁 ${res.selectedCount} Foto(s) markiert – Album wählen oder neu erstellen (g öffnet Filter erneut)${remainingHint}`,
          tone: 'success',
        };
      } else {
        dupState.lastStatusTone = res?.aborted ? 'info' : 'warning';
        dupState.lastStatusText = res?.aborted
          ? 'Album-Aktion abgebrochen (Esc).'
          : res?.message || 'Konnte Fotos nicht für Album markieren.';
        finalToast = {
          message: dupState.lastStatusText,
          tone: dupState.lastStatusTone,
        };
      }

      if (dupElements?.statusText) {
        dupElements.statusText.textContent = dupState.lastStatusText;
        dupElements.statusText.dataset.tone = dupState.lastStatusTone;
      }
    } catch (err) {
      console.error('[Keyboard Pro] Album-Aktion Fehler:', err);
      dupState.lastStatusTone = 'warning';
      dupState.lastStatusText = `Album-Aktion fehlgeschlagen: ${err?.message || err}`;
      finalToast = {
        message: '⚠️ Fehler beim Markieren für Album',
        tone: 'warning',
      };
    } finally {
      dupState.actionAbortController = null;
      dupState.deleting = false;
      if (wasOpen && dupDialogEl && !keepClosedForAlbumPicker) {
        dupDialogEl.removeAttribute('data-instant-close');
        dupDialogEl.removeAttribute('data-closing');
        syncDupViewNotice();
        renderDuplicateResults();
        dupDialogEl.showModal();
      } else if (dupDialogEl) {
        dupDialogEl.removeAttribute('data-instant-close');
        dupDialogEl.removeAttribute('data-closing');
      }
      if (finalToast) {
        showToast(finalToast.message, finalToast.tone);
      }
    }
  }

  function deleteAllExactDuplicates() {
    if (!dupState.results) return;
    const targets = [];
    for (const group of dupState.results.exactGroups) {
      for (const item of group.items) {
        if (item.role === 'delete') targets.push(item);
      }
    }
    deletePhotosFromScanner(targets, 'Lösche Duplikat');
  }

  function renderDuplicateResults() {
    if (!dupElements) return;
    cancelMetadataEnrichment();
    const itemsToEnrich = [];
    const { tabExact, tabSimilar, batchBtn, confirmBar, confirmText, statusText, body, scanBtn, rescanBtn } = dupElements;

    if (dupState.scanning) {
      scanBtn.textContent = 'Stoppen & auswerten';
    } else if (dupState.hashedItems.length > 0) {
      scanBtn.textContent = '🔄 Aktualisieren';
    } else {
      scanBtn.textContent = 'Scan starten';
    }
    if (rescanBtn) {
      rescanBtn.hidden = Boolean(dupState.scanning || dupState.hashedItems.length === 0);
    }
    if (statusText) {
      statusText.dataset.tone = dupState.lastStatusTone || 'info';
    }

    const exactCount = dupState.results?.stats?.exactGroupCount || 0;
    const exactDelCount = dupState.results?.stats?.exactDeletableCount || 0;
    const similarCount = dupState.results?.stats?.similarGroupCount || 0;

    tabExact.textContent = `Exakt identisch (${exactCount})`;
    tabSimilar.textContent = `Sehr ähnlich (${similarCount})`;
    tabExact.setAttribute('aria-selected', String(dupState.activeTab === 'exact'));
    tabSimilar.setAttribute('aria-selected', String(dupState.activeTab === 'similar'));

    const showBatch = dupState.activeTab === 'exact' && exactDelCount > 0 && !dupState.scanning;
    batchBtn.hidden = !showBatch;
    if (showBatch) {
      batchBtn.textContent = `🗑 Alle späteren Duplikate löschen (${exactDelCount})`;
    }

    confirmBar.hidden = !(showBatch && dupState.confirmBatch && !dupState.confirmSelectedDelete);
    if (!confirmBar.hidden) {
      confirmText.textContent = `Wirklich ${exactDelCount} spätere Duplikat(e) in den Papierkorb verschieben?`;
    }

    body.textContent = '';

    if (!dupState.results) {
      const empty = document.createElement('p');
      empty.className = 'gpkp-dup-empty';
      empty.textContent = dupState.scanning
        ? 'Scan läuft…'
        : 'Noch kein Scan durchgeführt. Wähle einen Bereich und klicke auf „Scan starten“.';
      body.appendChild(empty);
      syncSelectionUIInPlace();
      return;
    }

    const groups = dupState.activeTab === 'exact' ? dupState.results.exactGroups : dupState.results.similarGroups;
    if (groups.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'gpkp-dup-empty';
      empty.textContent =
        dupState.activeTab === 'exact'
          ? 'Keine exakt identischen Fotos im gescannten Bereich gefunden.'
          : 'Keine sehr ähnlichen Fotos bei dieser Empfindlichkeit gefunden.';
      body.appendChild(empty);
      syncSelectionUIInPlace();
      return;
    }

    const visibleGroups = groups.slice(0, dupState.visibleGroupLimit);
    visibleGroups.forEach((group, gIdx) => {
      const groupEl = document.createElement('section');
      groupEl.className = 'gpkp-dup-group';

      const head = document.createElement('div');
      head.className = 'gpkp-dup-group-head';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'gpkp-dup-group-title-wrap';
      const headTitle = document.createElement('strong');
      headTitle.textContent =
        group.category === 'exact'
          ? `Exakte Gruppe ${gIdx + 1} · ${group.items.length} Fotos (100 %)`
          : `Ähnliche Gruppe ${gIdx + 1} · ${group.items.length} Fotos (~${group.similarity} %)`;
      titleWrap.appendChild(headTitle);

      if (group.category === 'exact') {
        const sub = document.createElement('span');
        sub.className = 'gpkp-dup-meta';
        sub.textContent = 'Früherer Zeitstempel wird behalten';
        titleWrap.appendChild(sub);
      } else {
        if (group.hasVideoStill) {
          const sub = document.createElement('span');
          sub.className = 'gpkp-dup-meta';
          sub.textContent = '🎬 Enthält Video + zugehöriges Standbild';
          titleWrap.appendChild(sub);
        }
        const conflictBadge = document.createElement('span');
        conflictBadge.className = 'gpkp-dup-group-conflict';
        conflictBadge.dataset.groupConflictId = group.id;
        conflictBadge.hidden = true;
        titleWrap.appendChild(conflictBadge);
      }

      const groupActions = document.createElement('div');
      groupActions.className = 'gpkp-dup-group-actions';

      const toggleGroupBtn = document.createElement('button');
      toggleGroupBtn.type = 'button';
      toggleGroupBtn.className = 'gpkp-dup-btn';
      toggleGroupBtn.dataset.groupSelectId = group.id;
      toggleGroupBtn.disabled = Boolean(dupState.scanning || dupState.deleting);
      toggleGroupBtn.addEventListener('click', () => {
        if (dupState.scanning || dupState.deleting) return;
        const allInGroup =
          group.items.length > 0 &&
          group.items.every((m) => dupState.selectedPhotoIds.has(m.photoId));
        if (allInGroup) {
          for (const m of group.items) dupState.selectedPhotoIds.delete(m.photoId);
        } else {
          for (const m of group.items) dupState.selectedPhotoIds.add(m.photoId);
        }
        if (dupState.selectedPhotoIds.size === 0) dupState.confirmSelectedDelete = false;
        syncSelectionUIInPlace();
      });

      const deleteGroupBtn = document.createElement('button');
      deleteGroupBtn.type = 'button';
      deleteGroupBtn.className = 'gpkp-dup-btn gpkp-dup-btn-danger';
      deleteGroupBtn.textContent = `🗑 Alle ${group.items.length} Fotos der Gruppe löschen`;
      deleteGroupBtn.disabled = Boolean(dupState.scanning || dupState.deleting);
      deleteGroupBtn.addEventListener('click', () => {
        dupState.confirmBatch = false;
        dupState.confirmSelectedDelete = false;
        dupState.confirmGroupId = group.id;
        renderDuplicateResults();
      });
      groupActions.append(toggleGroupBtn, deleteGroupBtn);

      head.append(titleWrap, groupActions);
      groupEl.appendChild(head);

      if (dupState.confirmGroupId === group.id) {
        const groupConfirmBar = document.createElement('div');
        groupConfirmBar.className = 'gpkp-dup-confirm-bar gpkp-dup-group-confirm';

        const groupConfirmText = document.createElement('span');
        groupConfirmText.textContent = `Wirklich alle ${group.items.length} Fotos dieser Gruppe (ohne Kopie zu behalten) in den Papierkorb verschieben?`;

        const groupConfirmActions = document.createElement('div');
        groupConfirmActions.style.display = 'flex';
        groupConfirmActions.style.gap = '6px';

        const groupConfirmYes = document.createElement('button');
        groupConfirmYes.type = 'button';
        groupConfirmYes.className = 'gpkp-dup-btn gpkp-dup-btn-danger';
        groupConfirmYes.textContent = `Ja, alle ${group.items.length} löschen`;
        groupConfirmYes.addEventListener('click', () => {
          dupState.confirmGroupId = null;
          deletePhotosFromScanner([...group.items], 'Lösche Gruppen-Foto');
        });

        const groupConfirmNo = document.createElement('button');
        groupConfirmNo.type = 'button';
        groupConfirmNo.className = 'gpkp-dup-btn';
        groupConfirmNo.textContent = 'Abbrechen';
        groupConfirmNo.addEventListener('click', () => {
          dupState.confirmGroupId = null;
          renderDuplicateResults();
        });

        groupConfirmActions.append(groupConfirmYes, groupConfirmNo);
        groupConfirmBar.append(groupConfirmText, groupConfirmActions);
        groupEl.appendChild(groupConfirmBar);
      }

      const grid = document.createElement('div');
      grid.className = 'gpkp-dup-grid';

      group.items.forEach((item, itemIdx) => {
        const isSelected = dupState.selectedPhotoIds.has(item.photoId);
        const card = document.createElement('article');
        card.className = 'gpkp-dup-card';
        card.dataset.photoId = item.photoId;
        card.dataset.selected = String(isSelected);
        card.dataset.mediaType = item.isVideo ? 'video' : 'photo';
        if (item.isVideoStill) {
          card.dataset.videoStill = 'true';
        }
        if (group.category === 'exact') {
          card.dataset.role = item.role;
        }

        const checkLabel = document.createElement('label');
        checkLabel.className = 'gpkp-dup-card-check';
        const checkInput = document.createElement('input');
        checkInput.type = 'checkbox';
        checkInput.className = 'gpkp-dup-check-input';
        checkInput.checked = isSelected;
        checkInput.disabled = Boolean(dupState.scanning || dupState.deleting);
        checkInput.addEventListener('change', () => {
          if (dupState.scanning || dupState.deleting) return;
          if (checkInput.checked) {
            dupState.selectedPhotoIds.add(item.photoId);
          } else {
            dupState.selectedPhotoIds.delete(item.photoId);
            if (dupState.selectedPhotoIds.size === 0) dupState.confirmSelectedDelete = false;
          }
          syncSelectionUIInPlace();
        });
        const checkSpan = document.createElement('span');
        checkSpan.textContent = 'Auswählen';
        checkLabel.append(checkInput, checkSpan);
        card.appendChild(checkLabel);

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'gpkp-dup-thumb-wrap';

        const img = document.createElement('img');
        img.className = 'gpkp-dup-thumb';
        img.src = item.thumbUrl;
        img.alt = item.displayDate || (item.isVideo ? 'Video' : 'Foto');
        img.loading = 'lazy';
        img.addEventListener('click', () => {
          if (dupState.scanning || dupState.deleting) return;
          if (dupState.selectedPhotoIds.has(item.photoId)) {
            dupState.selectedPhotoIds.delete(item.photoId);
            if (dupState.selectedPhotoIds.size === 0) dupState.confirmSelectedDelete = false;
          } else {
            dupState.selectedPhotoIds.add(item.photoId);
          }
          syncSelectionUIInPlace();
        });
        img.addEventListener('dblclick', (e) => {
          e.preventDefault();
          e.stopPropagation();
          openDupPreview(group, itemIdx, headTitle.textContent);
        });
        thumbWrap.appendChild(img);

        const zoomBtn = document.createElement('button');
        zoomBtn.type = 'button';
        zoomBtn.className = 'gpkp-dup-zoom-btn';
        zoomBtn.setAttribute('aria-label', 'Vergrößerte Vorschau öffnen');
        zoomBtn.title = 'Vergrößerte Vorschau';
        zoomBtn.textContent = '🔍';
        zoomBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openDupPreview(group, itemIdx, headTitle.textContent);
        });
        thumbWrap.appendChild(zoomBtn);

        if (item.isVideo) {
          const videoPill = document.createElement('span');
          videoPill.className = 'gpkp-dup-video-pill';
          videoPill.textContent = item.videoDuration ? `🎬 Video · ${item.videoDuration}` : '🎬 Video';
          thumbWrap.appendChild(videoPill);
        }
        card.appendChild(thumbWrap);

        if (group.category === 'exact') {
          const badge = document.createElement('span');
          badge.className =
            item.role === 'keep'
              ? 'gpkp-dup-badge gpkp-dup-badge-keep'
              : 'gpkp-dup-badge gpkp-dup-badge-delete';
          badge.textContent =
            item.role === 'keep' ? `✓ Behalten (${item.reason})` : `🗑 ${item.reason}`;
          card.appendChild(badge);
        } else if (item.isVideoStill) {
          const badge = document.createElement('span');
          badge.className = 'gpkp-dup-badge gpkp-dup-badge-video-still';
          badge.textContent = '🖼 Standbild aus Video';
          card.appendChild(badge);
        }

        const meta = document.createElement('div');
        meta.className = 'gpkp-dup-meta';
        meta.textContent = item.displayDate || 'Zeitstempel unbekannt';
        card.appendChild(meta);

        const fileMetaEl = document.createElement('div');
        fileMetaEl.className = 'gpkp-dup-file-meta';
        fileMetaEl.dataset.photoId = item.photoId;
        if (hasDisplayableFileMeta(item.fileMeta)) {
          populateFileMetaElement(fileMetaEl, item.fileMeta, 'ready', item);
        } else if (dupState.failedMetaIds.has(item.photoId)) {
          populateFileMetaElement(fileMetaEl, null, 'unavailable', item);
        } else {
          populateFileMetaElement(fileMetaEl, null, 'loading', item);
          itemsToEnrich.push(item);
        }
        card.appendChild(fileMetaEl);

        const acts = document.createElement('div');
        acts.className = 'gpkp-dup-card-actions';

        if (group.category === 'exact' && item.role === 'delete') {
          const keepOverrideBtn = document.createElement('button');
          keepOverrideBtn.type = 'button';
          keepOverrideBtn.className = 'gpkp-dup-btn gpkp-dup-btn-keep';
          keepOverrideBtn.textContent = 'Stattdessen behalten';
          keepOverrideBtn.addEventListener('click', () => {
            swapExactKeep(group.id, item.photoId);
          });
          acts.appendChild(keepOverrideBtn);
        }

        if (group.category === 'similar') {
          const keepOnlyBtn = document.createElement('button');
          keepOnlyBtn.type = 'button';
          keepOnlyBtn.className = 'gpkp-dup-btn gpkp-dup-btn-keep';
          keepOnlyBtn.textContent = '👑 Nur dieses behalten';
          keepOnlyBtn.addEventListener('click', () => {
            const others = group.items.filter((m) => m.photoId !== item.photoId);
            deletePhotosFromScanner(others, 'Lösche ähnliches Foto');
          });
          acts.appendChild(keepOnlyBtn);
        }

        const previewBtn = document.createElement('button');
        previewBtn.type = 'button';
        previewBtn.className = 'gpkp-dup-btn';
        previewBtn.textContent = '🔍 Vorschau';
        previewBtn.addEventListener('click', () => {
          openDupPreview(group, itemIdx, headTitle.textContent);
        });
        acts.appendChild(previewBtn);

        const openLink = document.createElement('a');
        openLink.className = 'gpkp-dup-btn';
        openLink.href = item.href;
        openLink.target = '_blank';
        openLink.rel = 'noopener noreferrer';
        openLink.textContent = 'Öffnen';
        acts.appendChild(openLink);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'gpkp-dup-btn gpkp-dup-btn-danger';
        delBtn.textContent = '🗑 Löschen';
        delBtn.addEventListener('click', () => {
          deletePhotosFromScanner([item], 'Lösche Foto');
        });
        acts.appendChild(delBtn);

        card.appendChild(acts);
        grid.appendChild(card);
      });

      groupEl.appendChild(grid);
      body.appendChild(groupEl);
    });

    if (groups.length > visibleGroups.length) {
      const moreBar = document.createElement('div');
      moreBar.className = 'gpkp-dup-more-bar';

      const loadMoreBtn = document.createElement('button');
      loadMoreBtn.type = 'button';
      loadMoreBtn.className = 'gpkp-dup-btn';
      loadMoreBtn.textContent = `Weitere Gruppen laden (${visibleGroups.length} von ${groups.length})`;
      loadMoreBtn.addEventListener('click', () => {
        dupState.visibleGroupLimit += 60;
        renderDuplicateResults();
      });

      const showAllBtn = document.createElement('button');
      showAllBtn.type = 'button';
      showAllBtn.className = 'gpkp-dup-btn';
      showAllBtn.textContent = `Alle ${groups.length} anzeigen`;
      showAllBtn.addEventListener('click', () => {
        dupState.visibleGroupLimit = groups.length;
        renderDuplicateResults();
      });

      moreBar.append(loadMoreBtn, showAllBtn);
      body.appendChild(moreBar);
    }

    syncSelectionUIInPlace();

    if (itemsToEnrich.length > 0 && !dupState.scanning && dupDialogEl?.open) {
      enrichVisibleCardMetadata(itemsToEnrich);
    }
  }

  async function runDuplicateScan({ incremental = false } = {}) {
    const dupMod = globalThis.GPKPDuplicates;
    if (!dupMod) {
      showToast('⚠️ Duplikat-Scanner nicht geladen', 'error');
      return;
    }

    if (actions.isPhotoView()) {
      syncDupViewNotice();
      showToast('ℹ️ Bitte erst in die Rasteransicht wechseln', 'info');
      return;
    }

    const useIncremental = Boolean(incremental && dupState.hashedItems.length > 0);
    const existingItemsById = useIncremental
      ? new Map(dupState.hashedItems.map((it) => [it.photoId, it]))
      : null;

    if (!useIncremental) {
      dupState.manualKeepIds.clear();
      dupState.selectedPhotoIds.clear();
      dupState.similarFilters = {
        videoOverImage: false,
        highestResolution: false,
        earliestTimestamp: false,
      };
      dupState.filterAppliedIds.clear();
      dupState.similarGroupStatuses.clear();
      revokeAllVideoBlobUrls();
      dupState.pageDetailsCache.clear();
    }

    cancelMetadataEnrichment();
    dupState.failedMetaIds.clear();
    dupState.abortController?.abort();
    const ac = new AbortController();
    dupState.abortController = ac;
    dupState.scanning = true;
    dupState.confirmBatch = false;
    dupState.confirmGroupId = null;
    dupState.confirmSelectedDelete = false;
    dupState.visibleGroupLimit = 60;
    dupState.lastStatusTone = 'info';
    dupState.cacheLoadedScope = getDupCacheScopeKey();
    dupElements.progressFill.style.width = '0%';
    dupElements.statusText.dataset.tone = 'info';
    dupElements.statusText.textContent = useIncremental
      ? 'Aktualisiere gespeicherten Scan…'
      : 'Sammle sichtbare Fotos…';
    renderDuplicateResults();

    const mergeIncrementalItems = (baseItems, incomingItems) => {
      const merged = new Map();
      for (const item of baseItems) {
        if (item?.photoId) merged.set(item.photoId, item);
      }
      for (const item of incomingItems || []) {
        if (item?.photoId) merged.set(item.photoId, item);
      }
      return Array.from(merged.values());
    };

    try {
      const scanRes = await dupMod.scanPhotos({
        mode: dupState.scanMode,
        maxPhotos: dupState.maxPhotos,
        startFromTop: dupState.scanMode === 'autoscroll' && !Number.isFinite(dupState.maxPhotos),
        existingItemsById,
        signal: ac.signal,
        onProgress: ({ phase, discovered, hashed, reused, newlyHashed, failed, done, total, scrollPct }) => {
          if (!dupElements) return;
          if (phase === 'scanning') {
            const pct =
              scrollPct !== null && scrollPct !== undefined
                ? Math.min(92, Math.max(4, Math.round(scrollPct * 0.9)))
                : total > 0
                  ? Math.min(92, Math.round((discovered / total) * 90))
                  : 20;
            dupElements.progressFill.style.width = `${pct}%`;
            const scrollHint = scrollPct !== null && scrollPct !== undefined ? ` · Scroll ${scrollPct} %` : '';
            const failHint = failed > 0 ? ` · ${failed} Fehler` : '';
            if (useIncremental) {
              dupElements.statusText.textContent = `Aktualisiere… ${hashed} geprüft (${reused || 0} aus Cache · ${newlyHashed || 0} neu)${failHint}${scrollHint}`;
            } else {
              dupElements.statusText.textContent = `Scanne Galerie… ${discovered} gefunden · ${hashed} analysiert${failHint}${scrollHint}`;
            }
          } else if (phase === 'hashing') {
            const pct = total > 0 ? Math.min(96, 85 + Math.round((done / total) * 11)) : 95;
            dupElements.progressFill.style.width = `${pct}%`;
            const failHint = failed > 0 ? ` (${failed} Fehler)` : '';
            dupElements.statusText.textContent = `Schließe Bild-Fingerprints ab… (${done}/${total})${failHint}`;
          } else if (phase === 'clustering') {
            dupElements.progressFill.style.width = '98%';
            dupElements.statusText.textContent = 'Gruppiere exakte & ähnliche Fotos…';
          }
        },
      });

      dupState.failedCount = scanRes.failedCount || 0;
      dupState.topError = scanRes.topError || '';

      if (scanRes.failedCount > 0 && Array.isArray(scanRes.sampleErrors) && scanRes.sampleErrors.length > 0) {
        console.warn('[Keyboard Pro] Nicht ladbare Thumbnails:', {
          failedCount: scanRes.failedCount,
          topError: scanRes.topError,
          samples: scanRes.sampleErrors,
        });
      }

      if (scanRes.aborted) {
        if (scanRes.items && scanRes.items.length >= 2) {
          dupState.hashedItems = useIncremental
            ? mergeIncrementalItems(dupState.hashedItems, scanRes.items)
            : scanRes.items;
          dupState.scannedAt = Date.now();
          dupElements.progressFill.style.width = '100%';
          await reclusterFromHashedItems('Scan gestoppt · ');
          await saveDupScanCache();
        } else {
          dupState.lastStatusText = 'Scan abgebrochen.';
          dupElements.statusText.textContent = dupState.lastStatusText;
          dupElements.progressFill.style.width = '0%';
        }
        return;
      }

      if (useIncremental) {
        if (scanRes.completedFullScan) {
          dupState.hashedItems = scanRes.items;
        } else {
          dupState.hashedItems = mergeIncrementalItems(dupState.hashedItems, scanRes.items);
        }
        dupState.scannedAt = Date.now();
        dupElements.progressFill.style.width = '100%';
        await reclusterFromHashedItems('Aktualisiert · ');
        await saveDupScanCache();
      } else {
        dupState.hashedItems = scanRes.items;
        dupState.scannedAt = Date.now();
        dupElements.progressFill.style.width = '100%';
        await reclusterFromHashedItems();
        await saveDupScanCache();
      }
    } catch (err) {
      console.error('[Keyboard Pro] Duplikat-Scan Fehler:', err);
      dupState.lastStatusText = `Fehler beim Scan: ${err?.message || err}`;
      dupElements.statusText.textContent = dupState.lastStatusText;
      showToast('⚠️ Fehler beim Duplikat-Scan', 'error');
    } finally {
      dupState.scanning = false;
      dupState.abortController = null;
      renderDuplicateResults();
    }
  }

  function openDuplicateScannerDialog() {
    ensureUI();
    const dlg = ensureDuplicateDialog();
    if (!dlg) return;

    if (hudDialogEl?.open) {
      hudDialogEl.close();
    }
    syncDupViewNotice();
    if (!dlg.open) {
      dlg.removeAttribute('data-closing');
      dlg.showModal();
    }
    renderDuplicateResults();

    const scopeKey = getDupCacheScopeKey();
    if (!dupState.scanning && dupState.hashedItems.length === 0 && dupState.cacheLoadedScope !== scopeKey) {
      loadDupScanCache(scopeKey);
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
    if (dupState.deleting && dupState.actionAbortController && event.key === 'Escape') {
      dupState.actionAbortController.abort();
      consume(event);
      showToast('⏹ Aktion abgebrochen', 'info');
      return;
    }
    if (event.isComposing || event.keyCode === 229) return;
    if (!settings.enabled) return;

    const key = String(event.key || '').toLowerCase();
    const code = event.code || '';
    const hasCtrlOrMeta = event.ctrlKey || event.metaKey;
    const hasAlt = event.altKey;

    // Wenn unser eigenes Shortcut-HUD oder der Duplikat-Filter offen ist: Foto-Shortcuts pausieren
    if (dupDialogEl?.open) {
      if (dupState.preview.open && !hasCtrlOrMeta && !hasAlt) {
        if (event.key === 'Escape') {
          consume(event);
          closeDupPreview();
          return;
        }
        if (event.key === 'ArrowLeft') {
          consume(event);
          stepDupPreview(-1);
          return;
        }
        if (event.key === 'ArrowRight') {
          consume(event);
          stepDupPreview(1);
          return;
        }
        if (code === 'Space' || event.key === ' ') {
          if (dupElements?.lightboxVideo && !dupElements.lightboxVideo.hidden && event.target === dupElements.lightboxVideo) {
            return;
          }
          consume(event);
          toggleCurrentPreviewSelection();
          return;
        }
      }
      return;
    }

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
    // (Ausnahme: erneutes Drücken von Entf / Backspace bestätigt einen bereits offenen Lösch-Dialog)
    if (actions.hasOpenGoogleDialog()) {
      if (
        settings.autoConfirmDelete &&
        !hasCtrlOrMeta &&
        !hasAlt &&
        (event.key === 'Delete' || event.key === 'Backspace')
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

    // Navigation: Pfeil links / rechts (native Google-Fotos-Navigation unverändert durchlassen)
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !event.shiftKey) {
      if (actions.isPhotoView()) {
        const now = Date.now();
        if (now - lastNavAt >= 120) {
          lastNavAt = now;
          showToast(event.key === 'ArrowLeft' ? '◀ Vorheriges Foto' : '▶ Nächstes Foto', 'info');
        }
      }
      return;
    }

    // Foto-Stapel navigieren / öffnen: Pfeil oben / unten
    if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && !event.shiftKey) {
      if (!actions.isPhotoView()) {
        return; // In der Rasteransicht nativ scrollen
      }
      if (!actions.hasPhotoStack() && actions.isCurrentlyZoomed()) {
        return; // In einem gezoomten Einzelfoto nativ verschieben
      }
      consume(event);
      if (event.repeat) {
        const now = Date.now();
        if (now - lastNavAt < 100) return;
        lastNavAt = now;
      }
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      runAction('openOrCycleStack', () => actions.openOrCycleStack(direction));
      return;
    }

    // Duplikat- & Ähnlichkeits-Filter öffnen: g
    if (key === 'g' && !event.shiftKey) {
      if (event.repeat) return;
      consume(event);
      openDuplicateScannerDialog();
      return;
    }

    // Zu Album hinzufügen: a
    if (key === 'a' && !event.shiftKey) {
      if (event.repeat) return;
      consume(event);
      runAction('openAddToAlbum', () => actions.openAddToAlbum(), { lock: true });
      return;
    }

    // Archivieren: s
    if (key === 's' && !event.shiftKey) {
      if (event.repeat) return;
      consume(event);
      runAction('archivePhoto', () => actions.archivePhoto(), { lock: true });
      return;
    }

    // Favorit: f
    if (key === 'f' && !event.shiftKey) {
      if (event.repeat) return;
      consume(event);
      runAction('toggleFavorite', () => actions.toggleFavorite());
      return;
    }

    // Löschen (ohne Nachfrage): Entf / Backspace
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (event.repeat) return;
      consume(event);
      const pathMatch = String(window.location.pathname || '').match(/\/photo\/([^/?#]+)/);
      const currentPhotoId = pathMatch ? pathMatch[1] : '';
      runAction(
        'deletePhoto',
        async () => {
          const res = await actions.deletePhoto({ autoConfirm: settings.autoConfirmDelete });
          if (res?.ok && currentPhotoId) {
            removeDeletedFromState(new Set([currentPhotoId]));
          }
          return res;
        },
        { lock: true }
      );
      return;
    }

    // Top-Foto eines Stapels festlegen: t (ersetzt natives konfliktbehaftetes d)
    if (key === 't' && !event.shiftKey) {
      if (event.repeat) return;
      consume(event);
      runAction(
        'setTopPick',
        () =>
          actions.handleTopPick({
            mode: 'setTopPick',
            autoConfirmDelete: settings.autoConfirmDelete,
          }),
        { lock: true }
      );
      return;
    }

    // Alle anderen Fotos des Stapels löschen, nur dieses behalten: r (ohne Shift, damit Shift+R Drehen frei bleibt)
    if (key === 'r' && !event.shiftKey) {
      if (event.repeat) return;
      consume(event);
      runAction(
        'keepOnlyThis',
        () =>
          actions.handleTopPick({
            mode: 'keepOnlyThis',
            autoConfirmDelete: settings.autoConfirmDelete,
          }),
        { lock: true }
      );
      return;
    }

    // Zoom umschalten: Leertaste (rein & raus; bei Videos Play/Pause nativ durchlassen)
    if ((code === 'Space' || event.key === ' ') && !event.shiftKey) {
      if (event.repeat) return;
      if (!actions.canZoomCurrentView()) {
        if (actions.hasVisibleMainVideo()) {
          showToast('⏯ Video-Wiedergabe', 'info');
        }
        return;
      }
      consume(event);
      runAction('toggleZoom', () => actions.toggleZoom(), { lock: true });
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

    if (message.type === 'GPKP_OPEN_DUPLICATES') {
      openDuplicateScannerDialog();
      sendResponse({ ok: true, open: Boolean(dupDialogEl?.open) });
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
