/**
 * Google Photos Keyboard Pro — Stateless MV3 Service Worker
 * Berechnet lokale Bild-Fingerprints (dHash, vHash, 16×16-RGB-Raster, RGB-Histogramm)
 * für Google-Fotos-Thumbnails über OffscreenCanvas — ohne externe Server oder APIs.
 */
'use strict';

function isAllowedGoogleImageUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'googleusercontent.com' ||
      host.endsWith('.googleusercontent.com') ||
      host === 'usercontent.google.com' ||
      host.endsWith('.usercontent.google.com') ||
      host === 'ggpht.com' ||
      host.endsWith('.ggpht.com') ||
      host === 'photos.google.com'
    );
  } catch (_) {
    return false;
  }
}

function getSafeHost(rawUrl) {
  try {
    return new URL(rawUrl).hostname || 'unbekannt';
  } catch (_) {
    return 'ungültige URL';
  }
}

/**
 * Ersetzt Google-Resize-Suffixe (=w200-h200-p-no, =s256-c usw.) durch ein seitenverhältnis-
 * treues Thumbnail (=s160-no) unter Beibehaltung etwaiger Query-Parameter (?authuser=0).
 */
function normalizeThumbnailUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const path = parsed.pathname;
    const eqIdx = path.lastIndexOf('=');
    if (eqIdx > 0) {
      const suffix = path.slice(eqIdx + 1);
      if (/^[a-z0-9-]+$/i.test(suffix) && /(?:^|-)(?:[whs]\d+|no)(?:$|-)/i.test(suffix)) {
        parsed.pathname = `${path.slice(0, eqIdx)}=s160-no`;
        return parsed.toString();
      }
    }
    if (parsed.pathname && !parsed.pathname.includes('=')) {
      parsed.pathname = `${parsed.pathname}=s160-no`;
      return parsed.toString();
    }
    return parsed.toString();
  } catch (_) {
    return rawUrl;
  }
}

function bytesToHex(bits) {
  let hex = '';
  for (let i = 0; i < bits.length; i += 4) {
    const nibble = (bits[i] << 3) | (bits[i + 1] << 2) | (bits[i + 2] << 1) | bits[i + 3];
    hex += nibble.toString(16);
  }
  return hex;
}

function getGrayscaleGrid(bitmap, width, height) {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  const data = ctx.getImageData(0, 0, width, height).data;
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114;
  }
  return gray;
}

function computeDHashHex(bitmap) {
  const w = 9;
  const h = 8;
  const gray = getGrayscaleGrid(bitmap, w, h);
  const bits = new Uint8Array(64);
  let idx = 0;
  for (let y = 0; y < h; y++) {
    const rowOffset = y * w;
    for (let x = 0; x < 8; x++) {
      bits[idx++] = gray[rowOffset + x] > gray[rowOffset + x + 1] ? 1 : 0;
    }
  }
  return bytesToHex(bits);
}

function computeVHashHex(bitmap) {
  const w = 8;
  const h = 9;
  const gray = getGrayscaleGrid(bitmap, w, h);
  const bits = new Uint8Array(64);
  let idx = 0;
  for (let y = 0; y < 8; y++) {
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      bits[idx++] = gray[rowOffset + x] > gray[rowOffset + w + x] ? 1 : 0;
    }
  }
  return bytesToHex(bits);
}

function computeRgbAndHistogram(bitmap) {
  const size = 16;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  const pixelCount = size * size;
  const rgb16 = new Array(pixelCount * 3);
  const bins = new Float32Array(24); // 8 Bins pro RGB-Kanal

  for (let i = 0, p = 0, o = 0; i < pixelCount; i++, p += 4, o += 3) {
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    rgb16[o] = r;
    rgb16[o + 1] = g;
    rgb16[o + 2] = b;

    bins[r >> 5] += 1;
    bins[8 + (g >> 5)] += 1;
    bins[16 + (b >> 5)] += 1;
  }

  const colorHist = new Array(24);
  for (let i = 0; i < 24; i++) {
    colorHist[i] = Math.round((bins[i] / pixelCount) * 10000) / 10000;
  }

  return { rgb16, colorHist };
}

async function fetchImageBlob(rawUrl) {
  const normalizedUrl = normalizeThumbnailUrl(rawUrl);
  const attempts = [];
  if (normalizedUrl !== rawUrl && isAllowedGoogleImageUrl(normalizedUrl)) {
    attempts.push({ url: normalizedUrl, credentials: 'include' });
  }
  attempts.push({ url: rawUrl, credentials: 'include' });
  attempts.push({ url: rawUrl, credentials: 'omit' });

  let lastError = '';
  for (const attempt of attempts) {
    try {
      const response = await fetch(attempt.url, {
        credentials: attempt.credentials,
        referrerPolicy: 'no-referrer',
      });
      if (!response.ok) {
        lastError = `HTTP ${response.status}`;
        continue;
      }
      const contentType = String(response.headers?.get?.('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        lastError = 'Login-Redirect (HTML statt Bild)';
        continue;
      }
      const blob = await response.blob();
      if (blob && (blob.size === undefined || blob.size > 0)) {
        return blob;
      }
      lastError = 'Leere Bildantwort';
    } catch (err) {
      lastError = err?.message || 'Netzwerkfehler';
    }
  }

  throw new Error(lastError || 'Bild-Download fehlgeschlagen');
}

async function hashImageUrl(rawUrl) {
  if (!isAllowedGoogleImageUrl(rawUrl)) {
    return { ok: false, error: `Nicht unterstützte Bild-Domain (${getSafeHost(rawUrl)})` };
  }

  let bitmap = null;
  try {
    const blob = await fetchImageBlob(rawUrl);
    bitmap = await createImageBitmap(blob);

    const width = bitmap.width || 1;
    const height = bitmap.height || 1;
    const aspect = Math.round((width / height) * 10000) / 10000;
    const dHashHex = computeDHashHex(bitmap);
    const vHashHex = computeVHashHex(bitmap);
    const { rgb16, colorHist } = computeRgbAndHistogram(bitmap);

    return {
      ok: true,
      aspect,
      width,
      height,
      dHashHex,
      vHashHex,
      rgb16,
      colorHist,
    };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || 'Bild konnte nicht gehasht werden',
    };
  } finally {
    bitmap?.close?.();
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'GPKP_HASH_IMAGE') return;

  (async () => {
    const result = await hashImageUrl(String(message.url || ''));
    sendResponse(result);
  })();
  return true;
});
