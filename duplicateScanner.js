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

  const VIDEO_FILE_TYPES = new Set(['MP4', 'MOV', 'MKV', 'M4V', 'AVI', '3GP', 'WEBM']);

  function detectVideoFromText(ariaLabel = '', videoDuration = '') {
    const labelStr = String(ariaLabel || '').trim();
    const durStr = String(videoDuration || '').trim();
    const isLabelVideo =
      /^\s*(?:video|film|movie)\b/i.test(labelStr) ||
      /\b(?:video|movie)\s*[–—\-:|]/i.test(labelStr);
    const hasDuration = /^\d{1,2}:\d{2}(?::\d{2})?$/.test(durStr);
    return {
      isVideo: Boolean(isLabelVideo || hasDuration),
      videoDuration: hasDuration ? durStr : '',
    };
  }

  function isVideoItem(item) {
    if (!item) return false;
    if (item.isVideo) return true;
    if (detectVideoFromText(item.ariaLabel, item.videoDuration).isVideo) return true;
    const ft = String(item.fileMeta?.fileType || '').toUpperCase();
    return VIDEO_FILE_TYPES.has(ft);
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

  function popcnt32(v) {
    let x = v >>> 0;
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    x = (x + (x >>> 4)) & 0x0f0f0f0f;
    return ((x * 0x01010101) >>> 24) >>> 0;
  }

  function parseHex64ToPair(hex) {
    if (typeof hex !== 'string' || hex.length !== 16) return null;
    const hi = parseInt(hex.slice(0, 8), 16);
    const lo = parseInt(hex.slice(8, 16), 16);
    if (Number.isNaN(hi) || Number.isNaN(lo)) return null;
    return [hi >>> 0, lo >>> 0];
  }

  function computeRgbMetrics(rgbA, rgbB, scratchDiffs = null) {
    if (!rgbA || !rgbB || rgbA.length !== rgbB.length || rgbA.length === 0) {
      return { mae: 255, p95: 255 };
    }
    const n = rgbA.length;
    let sum = 0;
    const diffs = scratchDiffs && scratchDiffs.length === n ? scratchDiffs : new Uint8Array(n);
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

  function toUint8Rgb(rgb) {
    if (!rgb) return null;
    if (rgb instanceof Uint8Array) return rgb;
    return Uint8Array.from(rgb);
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

  function preparePackedItems(items) {
    const valid = (items || [])
      .filter((item) => item && item.fingerprint && item.fingerprint.ok !== false)
      .sort((a, b) => (a.fingerprint.aspect || 1) - (b.fingerprint.aspect || 1));

    const n = valid.length;
    const aspects = new Float32Array(n);
    const dHi = new Uint32Array(n);
    const dLo = new Uint32Array(n);
    const vHi = new Uint32Array(n);
    const vLo = new Uint32Array(n);
    const hashValid = new Uint8Array(n);
    const rgbs = new Array(n);
    let rgbLen = 0;

    for (let i = 0; i < n; i++) {
      const fp = valid[i].fingerprint;
      aspects[i] = fp.aspect || 1;
      const dp = parseHex64ToPair(fp.dHashHex);
      const vp = parseHex64ToPair(fp.vHashHex);
      if (dp && vp) {
        dHi[i] = dp[0];
        dLo[i] = dp[1];
        vHi[i] = vp[0];
        vLo[i] = vp[1];
        hashValid[i] = 1;
      }
      const rgb = toUint8Rgb(fp.rgb16);
      rgbs[i] = rgb;
      if (rgb && rgb.length > rgbLen) rgbLen = rgb.length;
    }

    const scratchDiffs = rgbLen > 0 ? new Uint8Array(rgbLen) : null;
    return { valid, n, packed: { aspects, dHi, dLo, vHi, vLo, hashValid, rgbs, scratchDiffs } };
  }

  function classifyPackedPair(i, j, valid, packed, preset, maxAllowedAspect, maxAllowedHamming) {
    const fpA = valid[i].fingerprint;
    const fpB = valid[j].fingerprint;
    let hammingTotal;

    if (packed.hashValid[i] && packed.hashValid[j]) {
      hammingTotal =
        popcnt32(packed.dHi[i] ^ packed.dHi[j]) +
        popcnt32(packed.dLo[i] ^ packed.dLo[j]) +
        popcnt32(packed.vHi[i] ^ packed.vHi[j]) +
        popcnt32(packed.vLo[i] ^ packed.vLo[j]);
    } else {
      hammingTotal =
        hammingDistanceHex(fpA.dHashHex, fpB.dHashHex) +
        hammingDistanceHex(fpA.vHashHex, fpB.vHashHex);
    }

    if (hammingTotal > maxAllowedHamming) return null;

    const aspectA = packed.aspects[i];
    const aspectB = packed.aspects[j];
    const maxAspect = Math.max(aspectA, aspectB, 0.001);
    const aspectDiff = Math.abs(aspectA - aspectB) / maxAspect;
    if (aspectDiff > maxAllowedAspect) return null;

    const { mae, p95 } = computeRgbMetrics(packed.rgbs[i], packed.rgbs[j], packed.scratchDiffs);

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

  function finalizeClusters(valid, exactUf, similarPairs) {
    const n = valid.length;
    const videoFlags = valid.map((item) => isVideoItem(item));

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
      const sortedItems = indices
        .map((idx) => ({ ...valid[idx], isVideo: videoFlags[idx] }))
        .sort(sortEarlierFirst);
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
    const videoStillDirectMap = new Map();

    for (const pair of similarPairs) {
      if (exactUf.find(pair.i) === exactUf.find(pair.j)) continue;
      similarUf.union(pair.i, pair.j);
      hasSimilarEdge.add(pair.i);
      hasSimilarEdge.add(pair.j);
      const a = Math.min(pair.i, pair.j);
      const b = Math.max(pair.i, pair.j);
      pairScores.set(`${a}:${b}`, pair.similarity);

      const vi = videoFlags[pair.i];
      const vj = videoFlags[pair.j];
      if (vi !== vj) {
        const videoIdx = vi ? pair.i : pair.j;
        const stillIdx = vi ? pair.j : pair.i;
        const prevMatch = videoStillDirectMap.get(stillIdx);
        if (!prevMatch || pair.similarity > prevMatch.similarity) {
          videoStillDirectMap.set(stillIdx, {
            videoPhotoId: valid[videoIdx].photoId,
            similarity: pair.similarity,
          });
        }
      }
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
      const groupHasVideo = indices.some((idx) => videoFlags[idx]);
      const members = indices
        .map((idx) => {
          const isVid = videoFlags[idx];
          const directVideoMatch = !isVid && groupHasVideo ? videoStillDirectMap.get(idx) : null;
          return {
            ...valid[idx],
            isVideo: isVid,
            isVideoStill: Boolean(directVideoMatch),
            matchedVideoId: directVideoMatch ? directVideoMatch.videoPhotoId : '',
          };
        })
        .sort(sortEarlierFirst);

      similarGroups.push({
        id: `similar-${members.map((m) => m.photoId).join('_').slice(0, 48)}`,
        category: 'similar',
        similarity: avgSimilarity,
        hasVideoStill: members.some((m) => m.isVideoStill),
        items: members,
      });
    }

    similarGroups.sort((a, b) => b.similarity - a.similarity);

    const exactDeletableCount = exactGroups.reduce(
      (sum, g) => sum + g.items.filter((m) => m.role === 'delete').length,
      0
    );
    const videoStillIds = new Set();
    for (const g of similarGroups) {
      for (const m of g.items) {
        if (m.isVideoStill && m.photoId) videoStillIds.add(m.photoId);
      }
    }

    return {
      exactGroups,
      similarGroups,
      stats: {
        scanned: n,
        exactGroupCount: exactGroups.length,
        exactDeletableCount,
        similarGroupCount: similarGroups.length,
        videoStillCount: videoStillIds.size,
      },
    };
  }

  /**
   * Gruppiert gehashte Fotos streng getrennt in `exactGroups` und `similarGroups`
   * (optimiert über nach Seitenverhältnis sortierte Fenster + 128-Bit-Hamming via Uint32Array).
   */
  function clusterDuplicates(items, { sensitivity = 'normal' } = {}) {
    const preset = SIMILAR_PRESETS[sensitivity] || SIMILAR_PRESETS.normal;
    const maxAllowedAspect = Math.max(0.015, preset.maxAspectDiff);
    const maxAllowedHamming = Math.max(2, preset.maxHamming);
    const aspectLimitRatio = 1 / Math.max(0.05, 1 - maxAllowedAspect) + 1e-4;

    const { valid, n, packed } = preparePackedItems(items);
    const videoFlags = valid.map((item) => isVideoItem(item));
    const exactUf = new UnionFind(n);
    const similarPairs = [];

    for (let i = 0; i < n; i++) {
      const aspectLimit = Math.max(packed.aspects[i], 0.001) * aspectLimitRatio;
      for (let j = i + 1; j < n; j++) {
        if (packed.aspects[j] > aspectLimit) break;
        const match = classifyPackedPair(i, j, valid, packed, preset, maxAllowedAspect, maxAllowedHamming);
        if (!match) continue;
        if (match.category === 'exact' && videoFlags[i] === videoFlags[j]) {
          exactUf.union(i, j);
        } else {
          similarPairs.push({ i, j, similarity: match.category === 'exact' ? 100 : match.similarity });
        }
      }
    }

    return finalizeClusters(valid, exactUf, similarPairs);
  }

  /**
   * Zeitscheiben-basiertes Clustering für sehr große Galerien (blockiert den Browser-Tab nicht).
   */
  async function clusterDuplicatesAsync(items, { sensitivity = 'normal', signal, onProgress } = {}) {
    const preset = SIMILAR_PRESETS[sensitivity] || SIMILAR_PRESETS.normal;
    const maxAllowedAspect = Math.max(0.015, preset.maxAspectDiff);
    const maxAllowedHamming = Math.max(2, preset.maxHamming);
    const aspectLimitRatio = 1 / Math.max(0.05, 1 - maxAllowedAspect) + 1e-4;

    const { valid, n, packed } = preparePackedItems(items);
    const videoFlags = valid.map((item) => isVideoItem(item));
    const exactUf = new UnionFind(n);
    const similarPairs = [];

    let sliceStart = Date.now();
    for (let i = 0; i < n; i++) {
      if (signal?.aborted) break;
      const aspectLimit = Math.max(packed.aspects[i], 0.001) * aspectLimitRatio;
      for (let j = i + 1; j < n; j++) {
        if (packed.aspects[j] > aspectLimit) break;
        const match = classifyPackedPair(i, j, valid, packed, preset, maxAllowedAspect, maxAllowedHamming);
        if (!match) continue;
        if (match.category === 'exact' && videoFlags[i] === videoFlags[j]) {
          exactUf.union(i, j);
        } else {
          similarPairs.push({ i, j, similarity: match.category === 'exact' ? 100 : match.similarity });
        }
      }

      if (Date.now() - sliceStart >= 20) {
        onProgress?.({ phase: 'clustering', done: i + 1, total: n });
        await delay(0, signal);
        sliceStart = Date.now();
      }
    }

    onProgress?.({ phase: 'clustering', done: n, total: n });
    return finalizeClusters(valid, exactUf, similarPairs);
  }

  // ---------------------------------------------------------------------------
  // Pipelined Live-Raster-Scan & Service-Worker-Hashing (ganze Galerie)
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

  function getHostLabel(rawUrl) {
    try {
      return new URL(rawUrl).hostname || 'unbekannt';
    } catch (_) {
      return 'ungültige URL';
    }
  }

  function pickTopError(errorCounts) {
    let bestMsg = '';
    let bestCount = 0;
    for (const [msg, count] of errorCounts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bestMsg = msg;
      }
    }
    return bestMsg;
  }

  /**
   * Führt einen lokalen Scan mit parallelem Scrolling & Hashing (6 Worker-Pipeline) durch.
   * Funktioniert sowohl für die aktuelle Ansicht als auch für komplette Galerien (`maxPhotos: Infinity`).
   */
  async function scanPhotos({
    mode = 'autoscroll',
    maxPhotos = Infinity,
    startFromTop = false,
    existingItemsById = null,
    signal,
    onProgress,
  } = {}) {
    const actions = globalThis.GPKPActions;
    if (!actions?.findGridScrollContainer || !actions?.collectVisibleGridPhotos) {
      throw new Error('DOM-Raster-Helfer nicht verfügbar.');
    }

    const scrollContainer = actions.findGridScrollContainer();
    const initialScrollTop = scrollContainer ? scrollContainer.scrollTop || 0 : 0;
    const seen = new Map();
    const pendingQueue = [];
    const hashedItems = [];
    const errorCounts = new Map();
    const sampleErrors = [];
    let failedCount = 0;
    let reusedCount = 0;
    let newHashedCount = 0;
    let orderCounter = 0;
    let collectingDone = false;
    let waiters = [];

    const wakeWorkers = () => {
      if (waiters.length === 0) return;
      const list = waiters;
      waiters = [];
      for (const fn of list) fn();
    };

    const waitForQueueItem = () =>
      new Promise((resolve) => {
        if (queueCursor < pendingQueue.length || collectingDone || signal?.aborted) {
          resolve();
          return;
        }
        waiters.push(resolve);
      });

    if (signal) {
      signal.addEventListener('abort', wakeWorkers, { once: true });
    }

    const computeScrollPct = () => {
      if (!scrollContainer) return null;
      const maxTop = Math.max(0, (scrollContainer.scrollHeight || 0) - (scrollContainer.clientHeight || 0));
      if (maxTop <= 0) return 100;
      return Math.min(100, Math.round(((scrollContainer.scrollTop || 0) / maxTop) * 100));
    };

    const emitScanningProgress = () => {
      onProgress?.({
        phase: 'scanning',
        discovered: seen.size,
        hashed: hashedItems.length,
        reused: reusedCount,
        newlyHashed: newHashedCount,
        failed: failedCount,
        total: Number.isFinite(maxPhotos) ? maxPhotos : null,
        scrollPct: mode === 'autoscroll' ? computeScrollPct() : null,
      });
    };

    const harvest = () => {
      const visible = actions.collectVisibleGridPhotos(scrollContainer);
      let added = 0;
      for (const entry of visible) {
        if (!entry.photoId || !entry.thumbUrl) continue;
        if (String(entry.thumbUrl).toLowerCase().startsWith('data:')) continue;
        if (seen.has(entry.photoId)) {
          const existing = seen.get(entry.photoId);
          if (!existing.ariaLabel && entry.ariaLabel) existing.ariaLabel = entry.ariaLabel;
          if (!existing.sectionDate && entry.sectionDate) existing.sectionDate = entry.sectionDate;
          continue;
        }
        const prev = existingItemsById?.get ? existingItemsById.get(entry.photoId) : null;
        const ts = parseGooglePhotosTimestamp(
          entry.ariaLabel || prev?.ariaLabel || '',
          entry.sectionDate || prev?.sectionDate || ''
        );
        const textVid = detectVideoFromText(
          entry.ariaLabel || prev?.ariaLabel || '',
          entry.videoDuration || prev?.videoDuration || ''
        );
        const itemIsVideo = Boolean(entry.isVideo || prev?.isVideo || textVid.isVideo);
        const itemDuration = entry.videoDuration || prev?.videoDuration || textVid.videoDuration || '';
        if (prev?.fingerprint && prev.fingerprint.ok !== false) {
          const cachedItem = {
            photoId: entry.photoId,
            href: entry.href || prev.href,
            thumbUrl: entry.thumbUrl || prev.thumbUrl,
            ariaLabel: entry.ariaLabel || prev.ariaLabel || '',
            sectionDate: entry.sectionDate || prev.sectionDate || '',
            scrollTop: entry.scrollTop,
            scrollRatio: entry.scrollRatio ?? prev.scrollRatio ?? null,
            gridOrder: orderCounter++,
            timestampMs: ts.timestampMs !== null ? ts.timestampMs : (prev.timestampMs ?? null),
            displayDate: ts.timestampMs !== null ? ts.display : (prev.displayDate || ts.display),
            dateSource: ts.timestampMs !== null ? ts.source : (prev.dateSource || ts.source),
            isVideo: itemIsVideo,
            videoDuration: itemDuration,
            fileMeta: prev.fileMeta || null,
            fingerprint: {
              ...prev.fingerprint,
              rgb16: toUint8Rgb(prev.fingerprint.rgb16),
            },
          };
          seen.set(entry.photoId, cachedItem);
          hashedItems.push(cachedItem);
          reusedCount++;
          added++;
          if (mode === 'autoscroll' && seen.size >= maxPhotos) break;
          continue;
        }

        const item = {
          photoId: entry.photoId,
          href: entry.href,
          thumbUrl: entry.thumbUrl,
          ariaLabel: entry.ariaLabel,
          sectionDate: entry.sectionDate,
          scrollTop: entry.scrollTop,
          scrollRatio: entry.scrollRatio ?? null,
          gridOrder: orderCounter++,
          timestampMs: ts.timestampMs,
          displayDate: ts.display,
          dateSource: ts.source,
          isVideo: itemIsVideo,
          videoDuration: itemDuration,
        };
        seen.set(entry.photoId, item);
        pendingQueue.push(item);
        added++;
        if (mode === 'autoscroll' && seen.size >= maxPhotos) break;
      }
      if (added > 0) wakeWorkers();
      return added;
    };

    let queueCursor = 0;
    const workerCount = 6;
    const runWorker = async () => {
      while (!signal?.aborted) {
        if (queueCursor >= pendingQueue.length) {
          if (collectingDone) return;
          await waitForQueueItem();
          continue;
        }
        const entry = pendingQueue[queueCursor++];
        if (!entry) continue;
        const fp = await requestImageHash(entry.thumbUrl);
        if (fp?.ok) {
          const compactFp = { ...fp, rgb16: toUint8Rgb(fp.rgb16) };
          hashedItems.push({ ...entry, fingerprint: compactFp });
          newHashedCount++;
        } else {
          failedCount++;
          const errMsg = fp?.error || 'Hash fehlgeschlagen';
          errorCounts.set(errMsg, (errorCounts.get(errMsg) || 0) + 1);
          if (sampleErrors.length < 3) {
            sampleErrors.push({ host: getHostLabel(entry.thumbUrl), error: errMsg });
          }
        }
        if (collectingDone) {
          onProgress?.({
            phase: 'hashing',
            done: hashedItems.length + failedCount,
            total: seen.size,
            reused: reusedCount,
            newlyHashed: newHashedCount,
            failed: failedCount,
          });
        } else {
          emitScanningProgress();
        }
      }
    };

    const workersPromise = Promise.all(Array.from({ length: workerCount }, () => runWorker()));

    try {
      if (mode === 'autoscroll' && startFromTop && scrollContainer) {
        scrollContainer.scrollTop = 0;
        if (typeof scrollContainer.dispatchEvent === 'function') {
          scrollContainer.dispatchEvent(new Event('scroll'));
        }
        await delay(250, signal);
      }

      if (!signal?.aborted) {
        harvest();
        emitScanningProgress();
      }

      if (mode === 'autoscroll' && scrollContainer) {
        let stagnantSteps = 0;
        const stepPx = Math.max(
          400,
          Math.round((scrollContainer.clientHeight || window.innerHeight || 800) * 0.85)
        );

        while (!signal?.aborted && seen.size < maxPhotos) {
          // Backpressure, damit der Speicher bei sehr großen Galerien begrenzt bleibt
          while (!signal?.aborted && pendingQueue.length - queueCursor > 120) {
            await delay(120, signal);
          }
          if (signal?.aborted) break;

          const beforeTop = scrollContainer.scrollTop || 0;
          const maxTop = Math.max(0, (scrollContainer.scrollHeight || 0) - (scrollContainer.clientHeight || 0));
          const atBottom = beforeTop >= maxTop - 15;

          scrollContainer.scrollTop = Math.min(maxTop, beforeTop + stepPx);
          if (typeof scrollContainer.dispatchEvent === 'function') {
            scrollContainer.dispatchEvent(new Event('scroll'));
          }

          await delay(stagnantSteps > 0 ? 500 : 240, signal);
          if (signal?.aborted) break;

          const added = harvest();
          if (added === 0) {
            stagnantSteps++;
            const limit = atBottom ? 5 : 8;
            if (stagnantSteps >= limit) break;
          } else {
            stagnantSteps = 0;
          }
          emitScanningProgress();
        }
      }
    } finally {
      collectingDone = true;
      wakeWorkers();

      if (mode === 'autoscroll' && scrollContainer) {
        scrollContainer.scrollTop = initialScrollTop;
        if (typeof scrollContainer.dispatchEvent === 'function') {
          scrollContainer.dispatchEvent(new Event('scroll'));
        }
      }
    }

    await workersPromise;

    if (signal) {
      signal.removeEventListener('abort', wakeWorkers);
    }

    const aborted = Boolean(signal?.aborted);
    if (!aborted) {
      onProgress?.({ phase: 'clustering', done: hashedItems.length, total: hashedItems.length });
    }

    return {
      aborted,
      partial: Boolean(aborted && hashedItems.length > 0),
      completedFullScan: Boolean(!aborted && mode === 'autoscroll' && !Number.isFinite(maxPhotos)),
      items: hashedItems,
      discoveredCount: seen.size,
      hashedCount: hashedItems.length,
      reusedCount,
      newHashedCount,
      failedCount,
      topError: pickTopError(errorCounts),
      sampleErrors,
    };
  }

  globalThis.GPKPDuplicates = {
    SIMILAR_PRESETS,
    parseGooglePhotosTimestamp,
    detectVideoFromText,
    isVideoItem,
    hammingDistanceHex,
    computeRgbMetrics,
    computeHistogramSimilarity,
    classifyPair,
    clusterDuplicates,
    clusterDuplicatesAsync,
    scanPhotos,
  };
})();
