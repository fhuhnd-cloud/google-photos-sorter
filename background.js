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

function isAllowedGoogleVideoUrl(rawUrl) {
  if (isAllowedGoogleImageUrl(rawUrl)) return true;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'googlevideo.com' || host.endsWith('.googlevideo.com');
  } catch (_) {
    return false;
  }
}

function isGoogleVideoStreamHost(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'googlevideo.com' || host.endsWith('.googlevideo.com');
  } catch (_) {
    return false;
  }
}

function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  const chunkSize = 8192;
  let binary = '';
  for (let i = 0; i < arr.length; i += chunkSize) {
    const slice = arr.subarray(i, Math.min(arr.length, i + chunkSize));
    binary += String.fromCharCode.apply(null, slice);
  }
  return btoa(binary);
}

const VIDEO_TYPES_SET = new Set(['MP4', 'MOV', 'MKV', 'M4V', 'AVI', '3GP', 'WEBM']);
const MAX_PREVIEW_VIDEO_BYTES = 35 * 1024 * 1024;
const VIDEO_CHUNK_BYTES = 524288;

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

function buildVariantImageUrl(rawUrl, variantParam) {
  try {
    const parsed = new URL(rawUrl);
    const path = parsed.pathname;
    const eqIdx = path.lastIndexOf('=');
    if (eqIdx > 0) {
      const suffix = path.slice(eqIdx + 1);
      if (/^[a-z0-9-]+$/i.test(suffix)) {
        parsed.pathname = `${path.slice(0, eqIdx)}=${variantParam}`;
      } else {
        parsed.pathname = `${path}=${variantParam}`;
      }
    } else if (parsed.pathname) {
      parsed.pathname = `${parsed.pathname}=${variantParam}`;
    }
    const out = parsed.toString();
    return isAllowedGoogleImageUrl(out) ? out : null;
  } catch (_) {
    return null;
  }
}

function parseContentRangeTotal(val) {
  if (!val || typeof val !== 'string') return null;
  const m = val.match(/\/\s*(\d+)\s*$/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseContentLength(val) {
  if (!val && val !== 0) return null;
  const n = parseInt(String(val).trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseContentDispositionFilename(val) {
  if (!val || typeof val !== 'string') return '';
  const rfcMatch = val.match(/filename\*\s*=\s*(?:utf-8|UTF-8)''([^;\r\n]+)/);
  if (rfcMatch) {
    try {
      return decodeURIComponent(rfcMatch[1].trim().replace(/^["']|["']$/g, ''));
    } catch (_) {
      return rfcMatch[1].trim().replace(/^["']|["']$/g, '');
    }
  }
  const plainMatch = val.match(/filename\s*=\s*(?:"([^"]*)"|([^;\r\n]+))/i);
  if (plainMatch) {
    return (plainMatch[1] ?? plainMatch[2] ?? '').trim();
  }
  return '';
}

const KNOWN_MEDIA_EXTS = new Set([
  'JPG',
  'PNG',
  'WEBP',
  'HEIC',
  'GIF',
  'AVIF',
  'BMP',
  'TIFF',
  'DNG',
  'RAW',
  'CR2',
  'NEF',
  'ARW',
  'MP4',
  'MOV',
  'MKV',
  'M4V',
  'AVI',
  '3GP',
  'WEBM',
]);

function normalizeFileTypeFromExtension(fileName) {
  if (!fileName || typeof fileName !== 'string') return '';
  const clean = fileName.trim();
  const dot = clean.lastIndexOf('.');
  if (dot < 0 || dot === clean.length - 1) return '';
  const ext = clean.slice(dot + 1).toLowerCase();
  if (ext === 'jpeg' || ext === 'jpe') return 'JPG';
  if (ext === 'heif') return 'HEIC';
  if (ext === 'tif') return 'TIFF';
  const upper = ext.toUpperCase();
  return KNOWN_MEDIA_EXTS.has(upper) ? upper : '';
}

function normalizeFileTypeFromMime(contentType) {
  if (!contentType || typeof contentType !== 'string') return '';
  const mime = contentType.split(';')[0].trim().toLowerCase();
  const map = {
    'image/jpeg': 'JPG',
    'image/jpg': 'JPG',
    'image/png': 'PNG',
    'image/webp': 'WEBP',
    'image/heic': 'HEIC',
    'image/heif': 'HEIC',
    'image/gif': 'GIF',
    'image/avif': 'AVIF',
    'image/bmp': 'BMP',
    'image/x-ms-bmp': 'BMP',
    'image/tiff': 'TIFF',
    'image/x-adobe-dng': 'DNG',
    'video/mp4': 'MP4',
    'video/quicktime': 'MOV',
    'video/webm': 'WEBM',
    'video/x-matroska': 'MKV',
    'video/3gpp': '3GP',
  };
  return map[mime] || '';
}

function readU16BE(b, o) {
  return ((b[o] << 8) | b[o + 1]) >>> 0;
}

function readU16LE(b, o) {
  return (b[o] | (b[o + 1] << 8)) >>> 0;
}

function readU32BE(b, o) {
  return ((((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3]) >>> 0);
}

function readU32LE(b, o) {
  return ((b[o] + (b[o + 1] << 8) + (b[o + 2] << 16) + ((b[o + 3] << 24) >>> 0)) >>> 0);
}

function readI32LE(b, o) {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24));
}

function readAscii(b, o, len) {
  let out = '';
  const end = Math.min(b.length, o + len);
  for (let i = o; i < end; i++) {
    out += String.fromCharCode(b[i]);
  }
  return out;
}

function parseJpegExifSwap(bytes, tiffStart, limitEnd) {
  if (tiffStart + 8 > limitEnd) return false;
  const little = bytes[tiffStart] === 0x49 && bytes[tiffStart + 1] === 0x49;
  const big = bytes[tiffStart] === 0x4D && bytes[tiffStart + 1] === 0x4D;
  if (!little && !big) return false;
  const u16 = (o) => (little ? readU16LE(bytes, o) : readU16BE(bytes, o));
  const u32 = (o) => (little ? readU32LE(bytes, o) : readU32BE(bytes, o));
  if (u16(tiffStart + 2) !== 42) return false;
  const ifdOffset = u32(tiffStart + 4);
  const ifdPos = tiffStart + ifdOffset;
  if (ifdPos + 2 > limitEnd) return false;
  const entryCount = u16(ifdPos);
  for (let i = 0; i < entryCount; i++) {
    const entryPos = ifdPos + 2 + i * 12;
    if (entryPos + 12 > limitEnd) break;
    const tag = u16(entryPos);
    if (tag === 0x0112) {
      const orientation = u16(entryPos + 8);
      return orientation >= 5 && orientation <= 8;
    }
  }
  return false;
}

function detectVideoMimeFromBytes(bytes, contentType) {
  const mime = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (
    mime.startsWith('image/') ||
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml'
  ) {
    return '';
  }

  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  const len = b.length;

  // ISO BMFF (MP4 / MOV / 3GP — still images HEIC/AVIF explicitly rejected!)
  if (len >= 12 && readAscii(b, 4, 4) === 'ftyp') {
    const ftypSize = readU32BE(b, 0);
    const brands = [readAscii(b, 8, 4)];
    const brandEnd = Math.min(len, ftypSize > 16 ? ftypSize : len);
    for (let p = 16; p + 4 <= brandEnd; p += 4) {
      brands.push(readAscii(b, p, 4));
    }
    const stillBrands = new Set(['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1', 'avif', 'avis']);
    if (brands.some((br) => stillBrands.has(br))) {
      return '';
    }
    if (brands.includes('qt  ')) {
      return 'video/quicktime';
    }
    const videoMp4Brands = new Set(['mp41', 'mp42', 'isom', 'iso2', 'avc1', 'M4V ', '3gp4', '3gp5', '3gp6', 'mp71']);
    if (brands.some((br) => videoMp4Brands.has(br))) {
      return 'video/mp4';
    }
  }

  // EBML / WebM / MKV
  if (len >= 4 && b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) {
    return mime.startsWith('video/') ? mime : 'video/webm';
  }

  // AVI
  if (len >= 12 && readAscii(b, 0, 4) === 'RIFF' && readAscii(b, 8, 4) === 'AVI ') {
    return 'video/x-msvideo';
  }

  if (mime.startsWith('video/')) {
    return mime;
  }

  return '';
}

/**
 * Reiner JS-Header-Parser für PNG, GIF, BMP, WebP, JPEG (inkl. EXIF Orientation),
 * ISO BMFF (HEIC / AVIF / MOV / MP4 inkl. ispe / irot / tkhd) und TIFF / DNG.
 */
function parseImageHeaderInfo(input) {
  const empty = { fileType: '', width: null, height: null };
  if (!input) return empty;
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  const len = b.length;
  if (len < 4) return empty;

  // PNG
  if (
    len >= 24 &&
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47 &&
    b[4] === 0x0D && b[5] === 0x0A && b[6] === 0x1A && b[7] === 0x0A
  ) {
    const w = readU32BE(b, 16);
    const h = readU32BE(b, 20);
    return { fileType: 'PNG', width: w > 0 ? w : null, height: h > 0 ? h : null };
  }

  // GIF
  if (len >= 10 && readAscii(b, 0, 4) === 'GIF8') {
    const w = readU16LE(b, 6);
    const h = readU16LE(b, 8);
    return { fileType: 'GIF', width: w > 0 ? w : null, height: h > 0 ? h : null };
  }

  // BMP
  if (len >= 26 && b[0] === 0x42 && b[1] === 0x4D) {
    const w = Math.abs(readI32LE(b, 18));
    const h = Math.abs(readI32LE(b, 22));
    return { fileType: 'BMP', width: w > 0 ? w : null, height: h > 0 ? h : null };
  }

  // WebP
  if (len >= 30 && readAscii(b, 0, 4) === 'RIFF' && readAscii(b, 8, 4) === 'WEBP') {
    const chunk = readAscii(b, 12, 4);
    if (chunk === 'VP8X') {
      const w = 1 + (b[24] | (b[25] << 8) | (b[26] << 16));
      const h = 1 + (b[27] | (b[28] << 8) | (b[29] << 16));
      return { fileType: 'WEBP', width: w > 0 ? w : null, height: h > 0 ? h : null };
    }
    if (chunk === 'VP8L' && b[20] === 0x2F) {
      const bits = readU32LE(b, 21);
      const w = (bits & 0x3FFF) + 1;
      const h = ((bits >>> 14) & 0x3FFF) + 1;
      return { fileType: 'WEBP', width: w > 0 ? w : null, height: h > 0 ? h : null };
    }
    if (chunk === 'VP8 ' && b[23] === 0x9D && b[24] === 0x01 && b[25] === 0x2A) {
      const w = readU16LE(b, 26) & 0x3FFF;
      const h = readU16LE(b, 28) & 0x3FFF;
      return { fileType: 'WEBP', width: w > 0 ? w : null, height: h > 0 ? h : null };
    }
    return { fileType: 'WEBP', width: null, height: null };
  }

  // JPEG (mit EXIF-Orientation-Auswertung & SOF-Suche)
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) {
    let pos = 2;
    let swapOrientation = false;
    while (pos < len) {
      if (b[pos] !== 0xFF) {
        pos++;
        continue;
      }
      while (pos < len && b[pos] === 0xFF) pos++;
      if (pos >= len) break;
      const marker = b[pos++];
      if (marker === 0xDA || marker === 0xD9) break;
      if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) continue;
      if (pos + 2 > len) break;
      const segLen = readU16BE(b, pos);
      if (segLen < 2 || pos + segLen > len) break;

      if (
        marker === 0xE1 &&
        segLen >= 16 &&
        readAscii(b, pos + 2, 4) === 'Exif' &&
        b[pos + 6] === 0 &&
        b[pos + 7] === 0
      ) {
        if (parseJpegExifSwap(b, pos + 8, pos + segLen)) {
          swapOrientation = true;
        }
      } else if (
        marker >= 0xC0 &&
        marker <= 0xCF &&
        marker !== 0xC4 &&
        marker !== 0xC8 &&
        marker !== 0xCC &&
        segLen >= 7
      ) {
        let h = readU16BE(b, pos + 3);
        let w = readU16BE(b, pos + 5);
        if (swapOrientation) {
          const tmp = w;
          w = h;
          h = tmp;
        }
        return { fileType: 'JPG', width: w > 0 ? w : null, height: h > 0 ? h : null };
      }

      pos += segLen;
    }
    return { fileType: 'JPG', width: null, height: null };
  }

  // ISO BMFF (HEIC / AVIF / MOV / MP4)
  if (len >= 12 && readAscii(b, 4, 4) === 'ftyp') {
    const ftypSize = readU32BE(b, 0);
    const brands = [readAscii(b, 8, 4)];
    const brandEnd = Math.min(len, ftypSize > 16 ? ftypSize : len);
    for (let p = 16; p + 4 <= brandEnd; p += 4) {
      brands.push(readAscii(b, p, 4));
    }
    let fileType = '';
    const heicBrands = new Set(['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1']);
    const avifBrands = new Set(['avif', 'avis']);
    const mp4Brands = new Set(['mp41', 'mp42', 'isom', 'iso2', 'M4V ', 'avc1']);
    if (brands.some((br) => heicBrands.has(br))) fileType = 'HEIC';
    else if (brands.some((br) => avifBrands.has(br))) fileType = 'AVIF';
    else if (brands.includes('qt  ')) fileType = 'MOV';
    else if (brands.some((br) => mp4Brands.has(br))) fileType = 'MP4';

    let bestW = 0;
    let bestH = 0;
    let bestArea = 0;
    let swapRot = false;

    for (let i = 4; i + 5 <= len; i++) {
      if (b[i] === 0x69 && b[i + 1] === 0x73 && b[i + 2] === 0x70 && b[i + 3] === 0x65) {
        // 'ispe' full-box: size === 20, version === 0, width @ +8, height @ +12
        if (readU32BE(b, i - 4) === 20 && i + 16 <= len && b[i + 4] === 0) {
          const w = readU32BE(b, i + 8);
          const h = readU32BE(b, i + 12);
          if (w >= 16 && w <= 50000 && h >= 16 && h <= 50000 && w * h > bestArea) {
            bestW = w;
            bestH = h;
            bestArea = w * h;
          }
        }
      } else if (b[i] === 0x69 && b[i + 1] === 0x72 && b[i + 2] === 0x6F && b[i + 3] === 0x74) {
        // 'irot' box: size === 9, angle @ +4 (low 2 bits: 1=90°, 3=270°)
        if (readU32BE(b, i - 4) === 9 && i + 5 <= len) {
          const angle = b[i + 4] & 3;
          if (angle === 1 || angle === 3) swapRot = true;
        }
      }
    }

    if (bestW > 0 && bestH > 0) {
      return {
        fileType,
        width: swapRot ? bestH : bestW,
        height: swapRot ? bestW : bestH,
      };
    }

    // MP4/MOV Video-Track-Header ('tkhd') inkl. 90°/270°-Rotationsmatrix auswerten
    if (bestW === 0 && (fileType === 'MP4' || fileType === 'MOV')) {
      for (let i = 4; i + 88 <= len; i++) {
        if (b[i] === 0x74 && b[i + 1] === 0x6B && b[i + 2] === 0x68 && b[i + 3] === 0x64) {
          const boxSize = readU32BE(b, i - 4);
          const ver = b[i + 4];
          let w = 0;
          let h = 0;
          let a = 0;
          let bVal = 0;
          let cVal = 0;
          let d = 0;
          if (ver === 0 && boxSize >= 92 && i + 88 <= len) {
            w = readU32BE(b, i + 80) >>> 16;
            h = readU32BE(b, i + 84) >>> 16;
            a = readU32BE(b, i + 44);
            bVal = readU32BE(b, i + 48);
            cVal = readU32BE(b, i + 56);
            d = readU32BE(b, i + 60);
          } else if (ver === 1 && boxSize >= 104 && i + 100 <= len) {
            w = readU32BE(b, i + 92) >>> 16;
            h = readU32BE(b, i + 96) >>> 16;
            a = readU32BE(b, i + 56);
            bVal = readU32BE(b, i + 60);
            cVal = readU32BE(b, i + 68);
            d = readU32BE(b, i + 72);
          }
          if (w >= 16 && w <= 16384 && h >= 16 && h <= 16384 && w * h > bestArea) {
            const rot90 = a === 0 && d === 0 && bVal !== 0 && cVal !== 0;
            bestW = rot90 ? h : w;
            bestH = rot90 ? w : h;
            bestArea = w * h;
          }
        }
      }
      if (bestW > 0 && bestH > 0) {
        return { fileType, width: bestW, height: bestH };
      }
    }

    return { fileType, width: null, height: null };
  }

  // TIFF / DNG
  if (
    (b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2A && b[3] === 0x00) ||
    (b[0] === 0x4D && b[1] === 0x4D && b[2] === 0x00 && b[3] === 0x2A)
  ) {
    return { fileType: 'TIFF', width: null, height: null };
  }

  return empty;
}

async function readResponsePrefixBytes(response, maxBytes, allowFullDecode) {
  if (!allowFullDecode && response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (total < maxBytes) {
        const step = await reader.read();
        if (!step || step.done || !step.value) break;
        const val = step.value instanceof Uint8Array ? step.value : new Uint8Array(step.value);
        const remaining = maxBytes - total;
        if (val.length > remaining) {
          chunks.push(val.subarray(0, remaining));
          total += remaining;
          break;
        }
        chunks.push(val);
        total += val.length;
      }
    } finally {
      try {
        await reader.cancel();
      } catch (_) {
        // Stream bereits beendet
      }
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    return { bytes: merged, fullBlob: null };
  }

  if (typeof response.blob === 'function' && (allowFullDecode || typeof response.arrayBuffer !== 'function')) {
    const blob = await response.blob();
    const ab = typeof blob.arrayBuffer === 'function' ? await blob.arrayBuffer() : null;
    const rawBytes = ab ? new Uint8Array(ab) : new Uint8Array(0);
    const bytes = !allowFullDecode && rawBytes.length > maxBytes ? rawBytes.subarray(0, maxBytes) : rawBytes;
    return { bytes, fullBlob: allowFullDecode ? blob : null };
  }

  if (typeof response.arrayBuffer === 'function') {
    const ab = await response.arrayBuffer();
    const rawBytes = new Uint8Array(ab);
    const bytes = !allowFullDecode && rawBytes.length > maxBytes ? rawBytes.subarray(0, maxBytes) : rawBytes;
    return { bytes, fullBlob: null };
  }

  return { bytes: new Uint8Array(0), fullBlob: null };
}

async function fetchUrlProbe(url, { maxBytes = 131072, allowFullDecode = false } = {}) {
  const modes = ['include', 'omit'];
  let lastError = '';

  for (const credentials of modes) {
    try {
      const fetchOpts = {
        credentials,
        referrerPolicy: 'no-referrer',
      };
      if (!allowFullDecode) {
        fetchOpts.headers = { Range: `bytes=0-${Math.max(0, maxBytes - 1)}` };
      }
      const response = await fetch(url, fetchOpts);
      if (!response.ok) {
        lastError = `HTTP ${response.status}`;
        continue;
      }
      const contentType = String(response.headers?.get?.('content-type') || '');
      if (contentType.toLowerCase().includes('text/html')) {
        lastError = 'Login-Redirect (HTML statt Bild)';
        continue;
      }

      const contentRange = String(response.headers?.get?.('content-range') || '');
      const contentLength = response.headers?.get?.('content-length');
      const contentDisp = String(response.headers?.get?.('content-disposition') || '');

      let sizeBytes = parseContentRangeTotal(contentRange) ?? parseContentLength(contentLength);
      const fileName = parseContentDispositionFilename(contentDisp);
      const extType = normalizeFileTypeFromExtension(fileName);
      const mimeType = normalizeFileTypeFromMime(contentType);

      const { bytes, fullBlob } = await readResponsePrefixBytes(response, maxBytes, allowFullDecode);
      const headerInfo = parseImageHeaderInfo(bytes);
      let origWidth = headerInfo.width || null;
      let origHeight = headerInfo.height || null;
      const fileType = extType || headerInfo.fileType || mimeType || '';

      if (allowFullDecode && fullBlob && (!origWidth || !origHeight) && typeof createImageBitmap === 'function') {
        let bitmap = null;
        try {
          bitmap = await createImageBitmap(fullBlob);
          if (bitmap.width > 0 && bitmap.height > 0) {
            origWidth = bitmap.width;
            origHeight = bitmap.height;
          }
        } catch (_) {
          // Dekodierung fehlgeschlagen — restliche Metadaten behalten
        } finally {
          bitmap?.close?.();
        }
      }
      if (allowFullDecode && sizeBytes === null && fullBlob && Number.isFinite(fullBlob.size) && fullBlob.size > 0) {
        sizeBytes = fullBlob.size;
      }

      return {
        ok: true,
        origWidth,
        origHeight,
        fileType,
        sizeBytes,
        fileName,
      };
    } catch (err) {
      lastError = err?.message || 'Netzwerkfehler';
    }
  }

  return { ok: false, error: lastError || 'Metadaten-Abruf fehlgeschlagen' };
}

async function inspectImageMetadata(rawUrl, { isVideo = false } = {}) {
  if (!isAllowedGoogleImageUrl(rawUrl)) {
    return { ok: false, error: `Nicht unterstützte Bild-Domain (${getSafeHost(rawUrl)})` };
  }

  let origWidth = null;
  let origHeight = null;
  let fileType = '';
  let sizeBytes = null;
  let fileName = '';
  let source = '';
  let lastError = '';
  let confirmedVideo = false;

  if (isVideo) {
    const dvUrl = buildVariantImageUrl(rawUrl, 'dv');
    if (dvUrl) {
      const dvProbe = await fetchUrlProbe(dvUrl, { maxBytes: 131072, allowFullDecode: false });
      if (dvProbe.ok && VIDEO_TYPES_SET.has(dvProbe.fileType)) {
        origWidth = dvProbe.origWidth;
        origHeight = dvProbe.origHeight;
        fileType = dvProbe.fileType;
        sizeBytes = dvProbe.sizeBytes;
        fileName = dvProbe.fileName;
        source = 'dv';
        confirmedVideo = true;
      } else if (!dvProbe.ok) {
        lastError = dvProbe.error;
      }
    }
  }

  const needPosterFallback = !origWidth || !origHeight || (!confirmedVideo && (sizeBytes === null || !fileType));

  if (needPosterFallback) {
    const downloadUrl = buildVariantImageUrl(rawUrl, 'd');
    if (downloadUrl) {
      const dProbe = await fetchUrlProbe(downloadUrl, { maxBytes: 131072, allowFullDecode: false });
      if (dProbe.ok) {
        if (!origWidth || !origHeight) {
          if (dProbe.origWidth && dProbe.origHeight) {
            origWidth = dProbe.origWidth;
            origHeight = dProbe.origHeight;
          }
        }
        if (!confirmedVideo) {
          if (!fileType && dProbe.fileType) fileType = dProbe.fileType;
          if (sizeBytes === null && dProbe.sizeBytes !== null) sizeBytes = dProbe.sizeBytes;
          if (!fileName && dProbe.fileName) fileName = dProbe.fileName;
          if (!source) source = 'download';
        }
      } else if (!lastError) {
        lastError = dProbe.error;
      }
    }
  }

  if (!origWidth || !origHeight || (!confirmedVideo && (sizeBytes === null || !fileType))) {
    const fullUrl = buildVariantImageUrl(rawUrl, 's0');
    if (fullUrl) {
      const sProbe = await fetchUrlProbe(fullUrl, { maxBytes: 131072, allowFullDecode: false });
      if (sProbe.ok) {
        if (!origWidth || !origHeight) {
          if (sProbe.origWidth && sProbe.origHeight) {
            origWidth = sProbe.origWidth;
            origHeight = sProbe.origHeight;
          }
        }
        if (!confirmedVideo) {
          if (sizeBytes === null && sProbe.sizeBytes !== null) sizeBytes = sProbe.sizeBytes;
          if (!fileType && sProbe.fileType) fileType = sProbe.fileType;
          if (!fileName && sProbe.fileName) fileName = sProbe.fileName;
          if (!source) source = 's0';
        }

        if (!origWidth || !origHeight) {
          const fullDecode = await fetchUrlProbe(fullUrl, { allowFullDecode: true });
          if (fullDecode.ok) {
            if (fullDecode.origWidth && fullDecode.origHeight) {
              origWidth = fullDecode.origWidth;
              origHeight = fullDecode.origHeight;
            }
            if (!confirmedVideo) {
              if (sizeBytes === null && fullDecode.sizeBytes !== null) sizeBytes = fullDecode.sizeBytes;
              if (!fileType && fullDecode.fileType) fileType = fullDecode.fileType;
              if (!fileName && fullDecode.fileName) fileName = fullDecode.fileName;
            }
          }
        }
      } else if (!lastError) {
        lastError = sProbe.error;
      }
    }
  }

  if ((origWidth && origHeight) || fileType || sizeBytes !== null || fileName) {
    return {
      ok: true,
      origWidth,
      origHeight,
      fileType,
      sizeBytes,
      fileName,
      source: source || 's0',
    };
  }

  return {
    ok: false,
    error: lastError || 'Keine Metadaten gefunden',
  };
}

async function resolveVideoPreviewUrl(urls) {
  const candidates = Array.isArray(urls)
    ? urls.map((u) => String(u || '')).filter((u) => isAllowedGoogleVideoUrl(u))
    : [];
  if (candidates.length === 0) {
    return { ok: false, error: 'Keine erlaubte Video-URL vorhanden' };
  }

  let lastError = '';
  for (const candidateUrl of candidates) {
    for (const credentials of ['include', 'omit']) {
      try {
        const response = await fetch(candidateUrl, {
          credentials,
          referrerPolicy: 'no-referrer',
          headers: { Range: 'bytes=0-65535' },
        });
        if (!response.ok) {
          lastError = `HTTP ${response.status}`;
          continue;
        }
        const contentType = String(response.headers?.get?.('content-type') || '');
        const contentRange = String(response.headers?.get?.('content-range') || '');
        const contentLength = response.headers?.get?.('content-length');
        const { bytes } = await readResponsePrefixBytes(response, 65536, false);
        const mimeType = detectVideoMimeFromBytes(bytes, contentType);
        if (!mimeType) {
          lastError = 'Keine Videodaten erkannt';
          continue;
        }
        const sizeBytes = parseContentRangeTotal(contentRange) ?? parseContentLength(contentLength);
        const finalUrl = response.url || candidateUrl;
        const isDirectStreamable = isGoogleVideoStreamHost(finalUrl);
        return {
          ok: true,
          matchedUrl: candidateUrl,
          finalUrl,
          isDirectStreamable,
          mimeType,
          sizeBytes,
        };
      } catch (err) {
        lastError = err?.message || 'Netzwerkfehler';
      }
    }
  }

  return { ok: false, error: lastError || 'Kein abspielbarer Videostream gefunden' };
}

async function streamVideoPreview(urls, { maxBytes = MAX_PREVIEW_VIDEO_BYTES, signal, onMessage } = {}) {
  const emit = (ev) => {
    if (typeof onMessage === 'function') onMessage(ev);
  };
  const candidates = Array.isArray(urls)
    ? urls.map((u) => String(u || '')).filter((u) => isAllowedGoogleVideoUrl(u))
    : [];
  if (candidates.length === 0) {
    emit({ type: 'error', reason: 'unavailable', detail: 'Keine erlaubte Video-URL vorhanden', sizeBytes: null });
    return;
  }

  const limitBytes = Number.isFinite(maxBytes) && maxBytes > 0 ? maxBytes : MAX_PREVIEW_VIDEO_BYTES;
  let lastError = '';
  let tooLargeBytes = 0;
  let attemptId = 0;

  const emitChunkSlices = (id, buf, loadedBytes, totalBytes) => {
    for (let off = 0; off < buf.length; off += VIDEO_CHUNK_BYTES) {
      const slice = buf.subarray(off, Math.min(buf.length, off + VIDEO_CHUNK_BYTES));
      emit({
        type: 'chunk',
        attemptId: id,
        base64: bytesToBase64(slice),
        loadedBytes,
        totalBytes,
      });
    }
  };

  for (const candidateUrl of candidates) {
    if (signal?.aborted) return;
    let skipCandidateCredentials = false;
    for (const credentials of ['include', 'omit']) {
      if (signal?.aborted || skipCandidateCredentials) break;
      const curAttemptId = ++attemptId;
      let started = false;
      try {
        const response = await fetch(candidateUrl, {
          credentials,
          referrerPolicy: 'no-referrer',
          signal,
        });
        if (!response.ok) {
          lastError = `HTTP ${response.status}`;
          continue;
        }

        const contentType = String(response.headers?.get?.('content-type') || '');
        const contentRange = String(response.headers?.get?.('content-range') || '');
        const contentLength =
          parseContentRangeTotal(contentRange) ?? parseContentLength(response.headers?.get?.('content-length'));

        if (contentLength !== null && contentLength > limitBytes) {
          tooLargeBytes = Math.max(tooLargeBytes, contentLength);
          lastError = `Video zu groß (${contentLength} Bytes)`;
          skipCandidateCredentials = true;
          continue;
        }

        if (response.body && typeof response.body.getReader === 'function') {
          const reader = response.body.getReader();
          const headParts = [];
          let headLen = 0;
          let loadedBytes = 0;
          let mimeType = '';
          let abortedForLimit = false;
          let rejectedMime = false;

          try {
            while (!signal?.aborted) {
              const step = await reader.read();
              if (!step || step.done || !step.value) break;
              const chunk = step.value instanceof Uint8Array ? step.value : new Uint8Array(step.value);
              if (chunk.length === 0) continue;

              loadedBytes += chunk.length;
              if (loadedBytes > limitBytes) {
                abortedForLimit = true;
                tooLargeBytes = Math.max(tooLargeBytes, loadedBytes);
                lastError = `Video zu groß (> ${limitBytes} Bytes)`;
                break;
              }

              if (!started) {
                headParts.push(chunk);
                headLen += chunk.length;
                if (headLen >= 16) {
                  const headBuf = new Uint8Array(headLen);
                  let pos = 0;
                  for (const p of headParts) {
                    headBuf.set(p, pos);
                    pos += p.length;
                  }
                  mimeType = detectVideoMimeFromBytes(headBuf, contentType);
                  if (!mimeType) {
                    rejectedMime = true;
                    lastError = 'Keine Videodaten erkannt';
                    break;
                  }
                  started = true;
                  emit({
                    type: 'start',
                    attemptId: curAttemptId,
                    mimeType,
                    totalBytes: contentLength,
                    url: candidateUrl,
                  });
                  emitChunkSlices(curAttemptId, headBuf, loadedBytes, contentLength);
                  headParts.length = 0;
                }
              } else {
                emitChunkSlices(curAttemptId, chunk, loadedBytes, contentLength);
              }
            }
          } finally {
            if (abortedForLimit || rejectedMime || signal?.aborted) {
              try {
                await reader.cancel();
              } catch (_) {
                // Stream bereits beendet
              }
            }
          }

          if (signal?.aborted) return;
          if (abortedForLimit) {
            if (started) emit({ type: 'retry', attemptId: curAttemptId, reason: 'too-large' });
            skipCandidateCredentials = true;
            continue;
          }
          if (rejectedMime) {
            continue;
          }
          if (!started && headLen > 0) {
            const headBuf = new Uint8Array(headLen);
            let pos = 0;
            for (const p of headParts) {
              headBuf.set(p, pos);
              pos += p.length;
            }
            mimeType = detectVideoMimeFromBytes(headBuf, contentType);
            if (!mimeType) {
              lastError = 'Keine Videodaten erkannt';
              continue;
            }
            started = true;
            emit({
              type: 'start',
              attemptId: curAttemptId,
              mimeType,
              totalBytes: contentLength,
              url: candidateUrl,
            });
            emitChunkSlices(curAttemptId, headBuf, loadedBytes, contentLength);
          }
          if (started) {
            emit({ type: 'done', attemptId: curAttemptId, mimeType, loadedBytes });
            return;
          }
          lastError = 'Leere Videoantwort';
          continue;
        }

        // Fallback ohne ReadableStream (z. B. Mocks / ältere Umgebungen)
        const ab = typeof response.arrayBuffer === 'function' ? await response.arrayBuffer() : null;
        if (signal?.aborted) return;
        const rawBytes = ab ? new Uint8Array(ab) : new Uint8Array(0);
        if (rawBytes.length === 0) {
          lastError = 'Leere Videoantwort';
          continue;
        }
        if (rawBytes.length > limitBytes) {
          tooLargeBytes = Math.max(tooLargeBytes, rawBytes.length);
          lastError = `Video zu groß (${rawBytes.length} Bytes)`;
          skipCandidateCredentials = true;
          continue;
        }
        const mimeType = detectVideoMimeFromBytes(rawBytes, contentType);
        if (!mimeType) {
          lastError = 'Keine Videodaten erkannt';
          continue;
        }
        started = true;
        emit({
          type: 'start',
          attemptId: curAttemptId,
          mimeType,
          totalBytes: contentLength ?? rawBytes.length,
          url: candidateUrl,
        });
        emitChunkSlices(curAttemptId, rawBytes, rawBytes.length, contentLength ?? rawBytes.length);
        emit({ type: 'done', attemptId: curAttemptId, mimeType, loadedBytes: rawBytes.length });
        return;
      } catch (err) {
        if (signal?.aborted) return;
        lastError = err?.message || 'Netzwerkfehler';
        if (started) {
          emit({ type: 'retry', attemptId: curAttemptId, reason: 'network-error' });
        }
      }
    }
  }

  emit({
    type: 'error',
    reason: tooLargeBytes > 0 ? 'too-large' : 'unavailable',
    detail: lastError || 'Kein abspielbarer Videostream gefunden',
    sizeBytes: tooLargeBytes > 0 ? tooLargeBytes : null,
  });
}

if (typeof chrome?.runtime?.onConnect?.addListener === 'function') {
  chrome.runtime.onConnect.addListener((port) => {
    if (!port || port.name !== 'gpkp-video-preview') return;
    let activeAc = null;
    let disconnected = false;

    const safePost = (ev) => {
      if (disconnected) return;
      try {
        port.postMessage(ev);
      } catch (_) {
        disconnected = true;
        activeAc?.abort();
      }
    };

    port.onDisconnect.addListener(() => {
      disconnected = true;
      activeAc?.abort();
      activeAc = null;
    });

    port.onMessage.addListener((msg) => {
      if (!msg || msg.type !== 'start' || disconnected) return;
      activeAc?.abort();
      const ac = new AbortController();
      activeAc = ac;
      (async () => {
        await streamVideoPreview(msg.urls, {
          maxBytes: msg.maxBytes,
          signal: ac.signal,
          onMessage: safePost,
        });
      })();
    });
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message) return;
  if (message.type === 'GPKP_HASH_IMAGE') {
    (async () => {
      const result = await hashImageUrl(String(message.url || ''));
      sendResponse(result);
    })();
    return true;
  }
  if (message.type === 'GPKP_INSPECT_IMAGE') {
    (async () => {
      const result = await inspectImageMetadata(String(message.url || ''), {
        isVideo: Boolean(message.isVideo),
      });
      sendResponse(result);
    })();
    return true;
  }
  if (message.type === 'GPKP_RESOLVE_VIDEO') {
    (async () => {
      const result = await resolveVideoPreviewUrl(message.urls);
      sendResponse(result);
    })();
    return true;
  }
  if (message.type === 'GPKP_FETCH_VIDEO_PREVIEW') {
    (async () => {
      let activeAttempt = null;
      let mimeType = '';
      let loadedBytes = 0;
      let chunks = [];
      let errorResult = null;
      await streamVideoPreview(message.urls, {
        maxBytes: message.maxBytes,
        onMessage: (ev) => {
          if (ev.type === 'start') {
            activeAttempt = ev.attemptId;
            mimeType = ev.mimeType;
            chunks = [];
            loadedBytes = 0;
          } else if (ev.type === 'retry') {
            if (ev.attemptId === activeAttempt) {
              chunks = [];
              loadedBytes = 0;
              activeAttempt = null;
            }
          } else if (ev.type === 'chunk') {
            if (ev.attemptId === activeAttempt) {
              chunks.push(ev.base64);
              loadedBytes = ev.loadedBytes;
            }
          } else if (ev.type === 'done') {
            if (ev.attemptId === activeAttempt) {
              loadedBytes = ev.loadedBytes;
            }
          } else if (ev.type === 'error') {
            errorResult = {
              ok: false,
              reason: ev.reason,
              error: ev.detail,
              sizeBytes: ev.sizeBytes ?? null,
            };
          }
        },
      });
      if (errorResult) {
        sendResponse(errorResult);
      } else if (chunks.length > 0 && mimeType) {
        sendResponse({ ok: true, mimeType, chunks, loadedBytes });
      } else {
        sendResponse({ ok: false, reason: 'unavailable', error: 'Leere Videoantwort', sizeBytes: null });
      }
    })();
    return true;
  }
});
