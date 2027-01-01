/**
 * Google Photos Keyboard Pro — Popup-Steuerung
 * Nutzt ausschließlich async/await und liest niemals tab.url (keine „tabs“-Berechtigung nötig).
 */
(() => {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    autoConfirmDelete: false,
    topPickMode: 'setTopPick',
    showBadge: true,
    debugMode: false,
  };

  let activeTabId = null;
  let tabConnected = false;
  let feedbackTimer = 0;

  const els = {};

  function showFeedback(text) {
    if (!els.feedback) return;
    els.feedback.textContent = text;
    clearTimeout(feedbackTimer);
    if (text) {
      feedbackTimer = setTimeout(() => {
        if (els.feedback) els.feedback.textContent = '';
      }, 2600);
    }
  }

  function applySettingsToForm(settings) {
    els.enabled.checked = Boolean(settings.enabled);
    els.autoDelete.checked = Boolean(settings.autoConfirmDelete);
    els.showBadge.checked = Boolean(settings.showBadge);
    els.debugMode.checked = Boolean(settings.debugMode);

    if (settings.topPickMode === 'keepOnlyThis') {
      els.topModeKeep.checked = true;
    } else {
      els.topModeSet.checked = true;
    }

    els.masterDesc.textContent = settings.enabled
      ? 'Tastenkürzel sind auf photos.google.com aktiv'
      : 'Pausiert – alle Tasten werden normal durchgereicht';
  }

  function updateTabConnectionUI(connected) {
    tabConnected = connected;
    els.tabStatus.dataset.connected = String(connected);
    els.tabStatus.textContent = connected ? 'Fotos-Tab verbunden' : 'Kein Fotos-Tab';
    els.btnScanLabels.disabled = !connected;
    els.btnToggleHud.disabled = !connected;
  }

  async function savePatch(patch, feedbackText) {
    try {
      await chrome.storage.sync.set(patch);
      if (feedbackText) showFeedback(feedbackText);
    } catch (err) {
      console.error('[Keyboard Pro] Speichern fehlgeschlagen:', err);
      showFeedback('Fehler beim Speichern');
    }
  }

  async function loadSettings() {
    try {
      const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
      applySettingsToForm({ ...DEFAULT_SETTINGS, ...stored });
    } catch (err) {
      console.error('[Keyboard Pro] Laden fehlgeschlagen:', err);
      applySettingsToForm(DEFAULT_SETTINGS);
    }
  }

  async function detectActivePhotosTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) {
        updateTabConnectionUI(false);
        return;
      }
      activeTabId = tab.id;
      const response = await chrome.tabs.sendMessage(tab.id, { type: 'GPKP_GET_STATUS' });
      updateTabConnectionUI(Boolean(response?.ok));
    } catch (_) {
      // Content Script läuft nicht auf diesem Tab (z. B. keine Google-Fotos-Seite oder Tab noch nicht neu geladen)
      updateTabConnectionUI(false);
    }
  }

  async function sendToTab(message) {
    if (!tabConnected || !activeTabId) return null;
    try {
      return await chrome.tabs.sendMessage(activeTabId, message);
    } catch (_) {
      updateTabConnectionUI(false);
      showFeedback('Bitte Google Fotos neu laden');
      return null;
    }
  }

  function bindEvents() {
    els.enabled.addEventListener('change', async () => {
      const enabled = els.enabled.checked;
      els.masterDesc.textContent = enabled
        ? 'Tastenkürzel sind auf photos.google.com aktiv'
        : 'Pausiert – alle Tasten werden normal durchgereicht';
      await savePatch({ enabled }, enabled ? 'Aktiviert' : 'Pausiert');
    });

    els.autoDelete.addEventListener('change', async () => {
      const autoConfirmDelete = els.autoDelete.checked;
      await savePatch(
        { autoConfirmDelete },
        autoConfirmDelete ? 'Auto-Löschbestätigung AN' : 'Auto-Löschbestätigung AUS'
      );
    });

    for (const radio of [els.topModeSet, els.topModeKeep]) {
      radio.addEventListener('change', async () => {
        if (!radio.checked) return;
        const topPickMode = radio.value;
        await savePatch(
          { topPickMode },
          topPickMode === 'keepOnlyThis' ? 'Taste T: Nur dieses behalten' : 'Taste T: Top-Foto setzen'
        );
      });
    }

    els.showBadge.addEventListener('change', async () => {
      const showBadge = els.showBadge.checked;
      await savePatch({ showBadge }, showBadge ? 'Status-Badge sichtbar' : 'Status-Badge ausgeblendet');
    });

    els.debugMode.addEventListener('change', async () => {
      const debugMode = els.debugMode.checked;
      await savePatch({ debugMode }, debugMode ? 'Debug-Modus AN (F12 → Konsole)' : 'Debug-Modus AUS');
    });

    els.btnScanLabels.addEventListener('click', async () => {
      const res = await sendToTab({ type: 'GPKP_DEBUG_SCAN' });
      if (res?.ok) {
        showFeedback(`${res.count} Labels in DevTools geloggt`);
      }
    });

    els.btnToggleHud.addEventListener('click', async () => {
      const res = await sendToTab({ type: 'GPKP_TOGGLE_HUD' });
      if (res?.ok) {
        window.close();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    els.tabStatus = document.getElementById('tab-status');
    els.masterDesc = document.getElementById('master-desc');
    els.enabled = document.getElementById('opt-enabled');
    els.autoDelete = document.getElementById('opt-auto-delete');
    els.topModeSet = document.getElementById('top-mode-set');
    els.topModeKeep = document.getElementById('top-mode-keep');
    els.showBadge = document.getElementById('opt-show-badge');
    els.debugMode = document.getElementById('opt-debug-mode');
    els.btnScanLabels = document.getElementById('btn-scan-labels');
    els.btnToggleHud = document.getElementById('btn-toggle-hud');
    els.feedback = document.getElementById('feedback');

    bindEvents();
    await loadSettings();
    await detectActivePhotosTab();
  });
})();
