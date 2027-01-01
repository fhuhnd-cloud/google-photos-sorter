/**
 * Google Photos Keyboard Pro — Lokaler Duplikat- & Ähnlichkeits-Scanner (2 Kategorien)
 *
 * Kategorie 1 („exact“):   Exakt identische Fotos — behält automatisch das Foto mit dem
 *                          früheren Zeitstempel und markiert spätere Kopien zum Löschen.
 * Kategorie 2 („similar“): Sehr ähnliche Fotos (Serienaufnahmen, minimal veränderter Bildausschnitt) —
 *                          getrennt zur manuellen Prüfung & Auswahl.
 *
 * Läuft komplett lokal im Browser über den MV3 Service Worker (`background.js`).
 */
(() => {
  'use strict';

  const MONTH_MAP = {
    jan: 0,
    januar: 0,
    january: 0,
    feb: 1,
    februar: 1,
    february: 1,
    mär: 2,
    märz: 2,
    mar: 2,
    march: 2,
    apr: 3,
    april: 3,
    mai: 4,
    may: 4,
    jun: 5,
    juni: 5,
    june: 5,
    jul: 6,
    juli: 6,
    july: 6,
    aug: 7,
    august: 7,
    sep: 8,
    sept: 8,
    september: 8,
    okt: 9,
    oktober: 9,
    oct: 9,
    october: 9,
    nov: 10,
    november: 10,
    dez: 11,
    dezember: 11,
    dec: 11,
    december: 11,
  };

  const SIMILAR_PRESETS = {
    strict: { maxHamming: 12, maxMae: 20, minHist: 0.92, maxAspectDiff: 0.10 },
    normal: { maxHamming: 18, maxMae: 28, minHist: 0.88, maxAspectDiff: 0.15 },
    loose: { maxHamming: 24, maxMae: 36, minHist: 0.84, maxAspectDiff: 0.22 },
  };

  const NIBBLE_POPCOUNT = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function applyAmPm(hour, ampm) {
    if (!ampm) return hour;
    const upper = ampm.toUpperCase();
    if (upper === 'AM') return hour === 12 ? 0 : hour;
    if (upper === 'PM') return hour === 12 ? 12 : hour + 12;
    return hour;
  }

  function resolveYear(yearStr, monthIdx, day, nowDate) {
    if (yearStr) return parseInt(yearStr, 10);
    const curYear = nowDate.getFullYear();
    const candidate = new Date(curYear, monthIdx, day, 12, 0, 0, 0);
    if (candidate.getTime() > nowDate.getTime() + 24 * 3600 * 1000) {
      return curYear - 1;
    }
    return curYear;
  }

  function formatDisplayDate(dt, hasTime) {
    const d = `${pad2(dt.getDate())}.${pad2(dt.getMonth() + 1)}.${dt.getFullYear()}`;
    if (!hasTime) return d;
    const sec = dt.getSeconds();
    return sec > 0
      ? `${d}, ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:${pad2(sec)}`
      : `${d}, ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
  }

  function parseSingleDateString(text, nowDate) {
    if (!text || typeof text !== 'string') return null;
    const s = text.replace(/\s+/g, ' ').trim();
    if (!s) return null;

    // 1. ISO: YYYY-MM-DD[T ]HH:MM[:SS]
    let m = s.match(/\b(\d{4})-(\d{2})-(\d{2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      const y = parseInt(m[1], 10);
      const mo = parseInt(m[2], 10) - 1;
      const d = parseInt(m[3], 10);
      const hasTime = Boolean(m[4]);
      const h = m[4] ? parseInt(m[4], 10) : 0;
      const mi = m[5] ? parseInt(m[5], 10) : 0;
      const sec = m[6] ? parseInt(m[6], 10) : 0;
      const dt = new Date(y, mo, d, h, mi, sec, 0);
      if (!Number.isNaN(dt.getTime())) {
        return { timestampMs: dt.getTime(), display: formatDisplayDate(dt, hasTime) };
      }
    }

    // 2. Relativ DE/EN: Heute / Gestern / Today / Yesterday (+ optionale Uhrzeit)
    m = s.match(/\b(heute|gestern|today|yesterday)\b(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/i);
    if (m) {
      const word = m[1].toLowerCase();
      const base = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate(), 0, 0, 0, 0);
      if (word === 'gestern' || word === 'yesterday') {
        base.setDate(base.getDate() - 1);
      }
      const hasTime = Boolean(m[2]);
      if (hasTime) {
        const h = applyAmPm(parseInt(m[2], 10), m[5]);
        base.setHours(h, parseInt(m[3], 10), m[4] ? parseInt(m[4], 10) : 0, 0);
      }
      return { timestampMs: base.getTime(), display: formatDisplayDate(base, hasTime) };
    }

    // 3. DE numerisch: DD.MM.YYYY[, ] HH:MM[:SS]
    m = s.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      const d = parseInt(m[1], 10);
      const mo = parseInt(m[2], 10) - 1;
      const y = parseInt(m[3], 10);
      if (mo >= 0 && mo <= 11 && d >= 1 && d <= 31) {
        const hasTime = Boolean(m[4]);
        const h = m[4] ? parseInt(m[4], 10) : 0;
        const mi = m[5] ? parseInt(m[5], 10) : 0;
        const sec = m[6] ? parseInt(m[6], 10) : 0;
        const dt = new Date(y, mo, d, h, mi, sec, 0);
        if (!Number.isNaN(dt.getTime())) {
          return { timestampMs: dt.getTime(), display: formatDisplayDate(dt, hasTime) };
        }
      }
    }

    const monthPattern =
      '(januar|january|jan|februar|february|feb|märz|mär|march|mar|april|apr|mai|may|juni|june|jun|juli|july|jul|august|aug|september|sept|sep|oktober|okt|october|oct|november|nov|dezember|dez|december|dec)';

    // 4. DE benannter Monat: D. Mon[.] [YYYY][, ] HH:MM[:SS]
    const deNamedRe = new RegExp(
      `\\b(\\d{1,2})\\.\\s*${monthPattern}\\b\\.?(?:\\s+(\\d{4})\\b)?(?:[,\\s]+(\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?:\\s*(AM|PM)\\b)?)?`,
      'i'
    );
    m = s.match(deNamedRe);
    if (m) {
      const d = parseInt(m[1], 10);
      const mo = MONTH_MAP[m[2].toLowerCase()];
      if (mo !== undefined && d >= 1 && d <= 31) {
        const y = resolveYear(m[3], mo, d, nowDate);
        const hasTime = Boolean(m[4]);
        const h = hasTime ? applyAmPm(parseInt(m[4], 10), m[7]) : 0;
        const mi = m[5] ? parseInt(m[5], 10) : 0;
        const sec = m[6] ? parseInt(m[6], 10) : 0;
        const dt = new Date(y, mo, d, h, mi, sec, 0);
        if (!Number.isNaN(dt.getTime())) {
          return { timestampMs: dt.getTime(), display: formatDisplayDate(dt, hasTime) };
        }
      }
    }

    // 5. EN US: Mon D[, YYYY][, ] H:MM[:SS] [AM|PM]
    const enUsRe = new RegExp(
      `\\b${monthPattern}\\b\\.?\\s+(\\d{1,2})\\b(?:,?\\s+(\\d{4})\\b)?(?:[,\\s]+(\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?:\\s*(AM|PM)\\b)?)?`,
      'i'
    );
    m = s.match(enUsRe);
    if (m) {
      const mo = MONTH_MAP[m[1].toLowerCase()];
      const d = parseInt(m[2], 10);
      if (mo !== undefined && d >= 1 && d <= 31) {
        const y = resolveYear(m[3], mo, d, nowDate);
        const hasTime = Boolean(m[4]);
        const h = hasTime ? applyAmPm(parseInt(m[4], 10), m[7]) : 0;
        const mi = m[5] ? parseInt(m[5], 10) : 0;
        const sec = m[6] ? parseInt(m[6], 10) : 0;
        const dt = new Date(y, mo, d, h, mi, sec, 0);
        if (!Number.isNaN(dt.getTime())) {
          return { timestampMs: dt.getTime(), display: formatDisplayDate(dt, hasTime) };
        }
      }
    }

    // 6. EN UK/EU: D Mon [YYYY][, ] H:MM[:SS] [AM|PM]
    const enUkRe = new RegExp(
      `\\b(\\d{1,2})\\s+${monthPattern}\\b\\.?(?:\\s+(\\d{4})\\b)?(?:[,\\s]+(\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?:\\s*(AM|PM)\\b)?)?`,
      'i'
    );
    m = s.match(enUkRe);
    if (m) {
      const d = parseInt(m[1], 10);
      const mo = MONTH_MAP[m[2].toLowerCase()];
      if (mo !== undefined && d >= 1 && d <= 31) {
        const y = resolveYear(m[3], mo, d, nowDate);
        const hasTime = Boolean(m[4]);
        const h = hasTime ? applyAmPm(parseInt(m[4], 10), m[7]) : 0;
        const mi = m[5] ? parseInt(m[5], 10) : 0;
        const sec = m[6] ? parseInt(m[6], 10) : 0;
        const dt = new Date(y, mo, d, h, mi, sec, 0);
        if (!Number.isNaN(dt.getTime())) {
          return { timestampMs: dt.getTime(), display: formatDisplayDate(dt, hasTime) };
        }
      }
    }

    return null;
  }

  /**
   * Extrahiert den Aufnahmezeitpunkt aus dem Google-Fotos-`aria-label` (DE/EN)
   * oder ersatzweise aus der Datums-Überschrift des Raster-Abschnitts.
   */
  function parseGooglePhotosTimestamp(ariaLabel, sectionDate = '', nowDate = new Date()) {
    const fromLabel = parseSingleDateString(ariaLabel, nowDate);
    if (fromLabel) {
      return { ...fromLabel, source: 'aria-label' };
    }

    const fromSection = parseSingleDateString(sectionDate, nowDate);
    if (fromSection) {
      return { ...fromSection, source: 'section' };
    }

    return { timestampMs: null, display: 'Zeitstempel unbekannt', source: 'none' };
  }

  // ---------------------------------------------------------------------------
  // Vergleichs-Metriken & 2-Kategorien-Clustering
  // ---------------------------------------------------------------------------

  function hammingDistanceHex(a, b) {
    if (!a || !b || a.length !== b.length) return 999;
    let dist = 0;
    for (let i = 0; i < a.length; i++) {
      const xa = parseInt(a[i], 16);
      const xb = parseInt(b[i], 16);
      if (Number.isNaN(xa) || Number.isNaN(xb)) return 999;
      dist += NIBBLE_POPCOUNT[xa ^ xb];
    }
    return dist;
  }

  function computeRgbMetrics(rgbA, rgbB) {
    if (!rgbA || !rgbB || rgbA.length !== rgbB.length || rgbA.length === 0) {
      return { mae: 255, p95: 255 };
    }
    const n = rgbA.length;
    let sum = 0;
    const diffs = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const d = Math.abs(rgbA[i] - rgbB[i]);
      diffs[i] = d;
      sum += d;
    }
    diffs.sort();
    const p95Idx = Math.min(n - 1, Math.floor(n * 0.95));
    return {
      mae: sum / n,
      p95: diffs[p95Idx],
    };
  }

  function computeHistogramSimilarity(hA, hB) {
    if (!hA || !hB || hA.length !== hB.length || hA.length === 0) return 0;
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < hA.length; i++) {
      dot += hA[i] * hB[i];
      normA += hA[i] * hA[i];
      normB += hB[i] * hB[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    return denom > 0 ? dot / denom : 0;
  }

  /**
   * Klassifiziert ein Bildpaar in:
   * - `exact`   (strenge Schwellwerte, unabhängig von der Sensitivität)
   * - `similar` (abhängig vom Preset `strict` / `normal` / `loose`)
   * - `null`    (weder identisch noch ähnlich)
   */
  function classifyPair(fpA, fpB, sensitivity = 'normal') {
    if (!fpA || !fpB) return null;

    const maxAspect = Math.max(fpA.aspect || 1, fpB.aspect || 1, 0.001);
    const aspectDiff = Math.abs((fpA.aspect || 1) - (fpB.aspect || 1)) / maxAspect;
    const dDist = hammingDistanceHex(fpA.dHashHex, fpB.dHashHex);
    const vDist = hammingDistanceHex(fpA.vHashHex, fpB.vHashHex);
    const hammingTotal = dDist + vDist;

    // Fast-Reject bevor die RGB-Schleife läuft
    const preset = SIMILAR_PRESETS[sensitivity] || SIMILAR_PRESETS.normal;
    if (aspectDiff > Math.max(0.015, preset.maxAspectDiff)) return null;
    if (hammingTotal > Math.max(2, preset.maxHamming)) return null;

    const { mae, p95 } = computeRgbMetrics(fpA.rgb16, fpB.rgb16);

    // Kategorie 1: Exakt identisch
    if (aspectDiff <= 0.015 && hammingTotal <= 2 && mae <= 2.8 && p95 <= 9) {
      const similarity = mae <= 0.8 ? 100 : 99;
      return { category: 'exact', similarity, hammingTotal, mae };
    }

    // Kategorie 2: Sehr ähnlich
    if (aspectDiff <= preset.maxAspectDiff && hammingTotal <= preset.maxHamming && mae <= preset.maxMae) {
      const histSim = computeHistogramSimilarity(fpA.colorHist, fpB.colorHist);
      if (histSim >= preset.minHist) {
        const scoreHash = 1 - hammingTotal / Math.max(1, preset.maxHamming * 1.4);
        const scoreMae = 1 - mae / Math.max(1, preset.maxMae * 1.4);
        const rawPct = (scoreHash * 0.45 + scoreMae * 0.3 + histSim * 0.25) * 100;
        const similarity = Math.max(75, Math.min(98, Math.round(rawPct)));
        return { category: 'similar', similarity, hammingTotal, mae };
      }
    }

    return null;
  }

  class UnionFind {
    constructor(n) {
      this.parent = Array.from({ length: n }, (_, i) => i);
    }
    find(x) {
      let r = x;
      while (this.parent[r] !== r) r = this.parent[r];
      let cur = x;
      while (this.parent[cur] !== r) {
        const next = this.parent[cur];
        this.parent[cur] = r;
        cur = next;
      }
      return r;
    }
    union(a, b) {
      const ra = this.find(a);
      const rb = this.find(b);
      if (ra !== rb) this.parent[rb] = ra;
    }
  }

  function sortEarlierFirst(a, b) {
    const aHas = a.timestampMs !== null && a.timestampMs !== undefined;
    const bHas = b.timestampMs !== null && b.timestampMs !== undefined;

    if (aHas && bHas && a.timestampMs !== b.timestampMs) {
      return a.timestampMs - b.timestampMs; // früherer Zeitstempel zuerst
    }
    if (aHas !== bHas) {
      return aHas ? -1 : 1;
    }
    // Im Google-Fotos-Raster (neueste oben) bedeutet größeres gridOrder = älteres Foto
    return (b.gridOrder || 0) - (a.gridOrder || 0);
  }

  /**
   * Gruppiert gehashte Fotos streng getrennt in `exactGroups` und `similarGroups`.
   */
  function clusterDuplicates(items, { sensitivity = 'normal' } = {}) {
    const valid = (items || []).filter((item) => item && item.fingerprint && item.fingerprint.ok !== false);
    const n = valid.length;

    const exactUf = new UnionFind(n);
    const similarPairs = [];

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const match = classifyPair(valid[i].fingerprint, valid[j].fingerprint, sensitivity);
        if (!match) continue;
        if (match.category === 'exact') {
          exactUf.union(i, j);
        } else {
          similarPairs.push({ i, j, similarity: match.similarity });
        }
      }
    }

    // Exakte Gruppen aufbauen (jedes Duplikat-Paar nach früherem Zeitstempel sortiert)
    const exactBuckets = new Map();
    for (let i = 0; i < n; i++) {
      const root = exactUf.find(i);
      if (!exactBuckets.has(root)) exactBuckets.set(root, []);
      exactBuckets.get(root).push(i);
    }

    const exactGroups = [];
    for (const indices of exactBuckets.values()) {
      if (indices.length < 2) continue;
      const sortedItems = indices.map((idx) => ({ ...valid[idx] })).sort(sortEarlierFirst);
      const first = sortedItems[0];
      const second = sortedItems[1];
      const hasDistinctTime =
        first.timestampMs !== null &&
        second.timestampMs !== null &&
        first.timestampMs !== second.timestampMs;

      const members = sortedItems.map((item, pos) => ({
        ...item,
        role: pos === 0 ? 'keep' : 'delete',
        reason:
          pos === 0
            ? hasDistinctTime
              ? 'Früherer Zeitstempel'
              : 'Älterer Eintrag (gleicher Zeitstempel)'
            : hasDistinctTime
              ? 'Späteres Duplikat'
              : 'Späteres/zweites Duplikat',
      }));

      exactGroups.push({
        id: `exact-${members.map((m) => m.photoId).join('_').slice(0, 48)}`,
        category: 'exact',
        similarity: 100,
        items: members,
      });
    }

    // Sehr ähnliche Gruppen aufbauen (Paare innerhalb derselben exakten Gruppe ausschließen)
    const similarUf = new UnionFind(n);
    const pairScores = new Map();
    const hasSimilarEdge = new Set();

    for (const pair of similarPairs) {
      if (exactUf.find(pair.i) === exactUf.find(pair.j)) continue;
      similarUf.union(pair.i, pair.j);
      hasSimilarEdge.add(pair.i);
      hasSimilarEdge.add(pair.j);
      pairScores.set(`${pair.i}:${pair.j}`, pair.similarity);
    }

    const similarBuckets = new Map();
    for (const idx of hasSimilarEdge) {
      const root = similarUf.find(idx);
      if (!similarBuckets.has(root)) similarBuckets.set(root, []);
      similarBuckets.get(root).push(idx);
    }

    const similarGroups = [];
    for (const indices of similarBuckets.values()) {
      if (indices.length < 2) continue;

      let simSum = 0;
      let simCount = 0;
      for (let a = 0; a < indices.length; a++) {
        for (let b = a + 1; b < indices.length; b++) {
          const i = Math.min(indices[a], indices[b]);
          const j = Math.max(indices[a], indices[b]);
          const score = pairScores.get(`${i}:${j}`);
          if (score !== undefined) {
            simSum += score;
            simCount++;
          }
        }
      }
      const avgSimilarity = simCount > 0 ? Math.round(simSum / simCount) : 85;
      const members = indices.map((idx) => ({ ...valid[idx] })).sort(sortEarlierFirst);

      similarGroups.push({
        id: `similar-${members.map((m) => m.photoId).join('_').slice(0, 48)}`,
        category: 'similar',
        similarity: avgSimilarity,
        items: members,
      });
    }

    similarGroups.sort((a, b) => b.similarity - a.similarity);

    const exactDeletableCount = exactGroups.reduce(
      (sum, g) => sum + g.items.filter((m) => m.role === 'delete').length,
      0
    );

    return {
      exactGroups,
      similarGroups,
      stats: {
        scanned: n,
        exactGroupCount: exactGroups.length,
        exactDeletableCount,
        similarGroupCount: similarGroups.length,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Live-Raster-Scan & Service-Worker-Hashing
  // ---------------------------------------------------------------------------

  async function requestImageHash(url) {
    try {
      const res = await chrome.runtime.sendMessage({
        type: 'GPKP_HASH_IMAGE',
        url,
      });
      if (!res?.ok) {
        return { ok: false, error: res?.error || 'Hash fehlgeschlagen' };
      }
      return res;
    } catch (err) {
      return { ok: false, error: err?.message || 'Service Worker nicht erreichbar' };
    }
  }

  function delay(ms, signal) {
    return new Promise((resolve) => {
      if (signal?.aborted) {
        resolve();
        return;
      }
      const timer = setTimeout(() => {
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(timer);
        resolve();
      };
      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
      }
    });
  }

  async function collectGridEntries({ mode = 'visible', maxPhotos = 250, signal, onProgress }) {
    const actions = globalThis.GPKPActions;
    if (!actions?.findGridScrollContainer || !actions?.collectVisibleGridPhotos) {
      throw new Error('DOM-Raster-Helfer nicht verfügbar.');
    }

    const scrollContainer = actions.findGridScrollContainer();
    const initialScrollTop = scrollContainer ? scrollContainer.scrollTop || 0 : 0;
    const seen = new Map();
    let orderCounter = 0;

    const harvest = () => {
      const visible = actions.collectVisibleGridPhotos(scrollContainer);
      let added = 0;
      for (const entry of visible) {
        if (!entry.photoId || !entry.thumbUrl) continue;
        if (seen.has(entry.photoId)) {
          // Bessere Metadaten nachpflegen, falls vorher leer
          const existing = seen.get(entry.photoId);
          if (!existing.ariaLabel && entry.ariaLabel) existing.ariaLabel = entry.ariaLabel;
          if (!existing.sectionDate && entry.sectionDate) existing.sectionDate = entry.sectionDate;
          continue;
        }
        const ts = parseGooglePhotosTimestamp(entry.ariaLabel, entry.sectionDate);
        seen.set(entry.photoId, {
          photoId: entry.photoId,
          href: entry.href,
          thumbUrl: entry.thumbUrl,
          ariaLabel: entry.ariaLabel,
          sectionDate: entry.sectionDate,
          scrollTop: entry.scrollTop,
          gridOrder: orderCounter++,
          timestampMs: ts.timestampMs,
          displayDate: ts.display,
          dateSource: ts.source,
        });
        added++;
        if (mode === 'autoscroll' && seen.size >= maxPhotos) break;
      }
      return added;
    };

    harvest();
    onProgress?.({ phase: 'collecting', done: seen.size, total: mode === 'autoscroll' ? maxPhotos : seen.size });

    if (mode === 'autoscroll' && scrollContainer) {
      let stagnantSteps = 0;
      const stepPx = Math.max(300, Math.round((scrollContainer.clientHeight || window.innerHeight || 800) * 0.75));

      while (!signal?.aborted && seen.size < maxPhotos && stagnantSteps < 3) {
        const beforeTop = scrollContainer.scrollTop || 0;
        const maxTop = Math.max(0, (scrollContainer.scrollHeight || 0) - (scrollContainer.clientHeight || 0));
        if (beforeTop >= maxTop - 10) {
          stagnantSteps++;
        }

        scrollContainer.scrollTop = Math.min(maxTop, beforeTop + stepPx);
        if (typeof scrollContainer.dispatchEvent === 'function') {
          scrollContainer.dispatchEvent(new Event('scroll'));
        }
        await delay(320, signal);
        if (signal?.aborted) break;

        const added = harvest();
        if (added === 0) {
          stagnantSteps++;
        } else {
          stagnantSteps = 0;
        }
        onProgress?.({ phase: 'collecting', done: seen.size, total: maxPhotos });
      }

      // Ursprüngliche Scroll-Position wiederherstellen
      scrollContainer.scrollTop = initialScrollTop;
      if (typeof scrollContainer.dispatchEvent === 'function') {
        scrollContainer.dispatchEvent(new Event('scroll'));
      }
    }

    return Array.from(seen.values());
  }

  /**
   * Führt einen vollständigen lokalen Scan durch (Sammeln + paralleles Hashing mit 6 Workern).
   */
  async function scanPhotos({ mode = 'visible', maxPhotos = 250, signal, onProgress } = {}) {
    const entries = await collectGridEntries({ mode, maxPhotos, signal, onProgress });
    if (signal?.aborted) {
      return { aborted: true, items: [], hashedCount: 0, failedCount: 0 };
    }

    const total = entries.length;
    const hashedItems = [];
    let completed = 0;
    let failedCount = 0;
    let cursor = 0;
    const concurrency = Math.min(6, Math.max(1, total));

    onProgress?.({ phase: 'hashing', done: 0, total });

    async function worker() {
      while (!signal?.aborted) {
        const idx = cursor++;
        if (idx >= total) return;
        const entry = entries[idx];
        const fp = await requestImageHash(entry.thumbUrl);
        completed++;
        if (fp?.ok) {
          hashedItems.push({ ...entry, fingerprint: fp });
        } else {
          failedCount++;
        }
        onProgress?.({ phase: 'hashing', done: completed, total });
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    if (signal?.aborted) {
      return { aborted: true, items: hashedItems, hashedCount: hashedItems.length, failedCount };
    }

    onProgress?.({ phase: 'clustering', done: total, total });
    return {
      aborted: false,
      items: hashedItems,
      hashedCount: hashedItems.length,
      failedCount,
    };
  }

  globalThis.GPKPDuplicates = {
    SIMILAR_PRESETS,
    parseGooglePhotosTimestamp,
    hammingDistanceHex,
    computeRgbMetrics,
    computeHistogramSimilarity,
    classifyPair,
    clusterDuplicates,
    scanPhotos,
  };
})();
