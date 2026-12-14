export interface ZipSafetyLimits {
  maxEntries?: number;
  maxTotalUncompressedBytes?: number;
  maxCompressionRatio?: number;
}

export interface ZipInspectionResult {
  valid: boolean;
  entryCount: number;
  totalUncompressedBytes: number;
  totalCompressedBytes: number;
  reason?: string;
}

export interface MagicByteValidationResult {
  valid: boolean;
  canonicalMime: string;
  reason?: string;
}

export const DEFAULT_ZIP_MAX_ENTRIES = 250;
export const DEFAULT_ZIP_MAX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024; // 20 MB
export const ATTACHMENT_ZIP_MAX_UNCOMPRESSED_BYTES = 5 * 1024 * 1024; // 5 MB
export const DEFAULT_ZIP_MAX_COMPRESSION_RATIO = 100;

const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const CANONICAL_MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv',
  txt: 'text/plain',
  md: 'text/markdown',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  zip: 'application/zip',
};

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);
const ZIP_BASED_EXTENSIONS = new Set(['zip', 'docx', 'xlsx', 'pptx']);
const OLE2_EXTENSIONS = new Set(['doc', 'xls', 'ppt']);
const TEXT_EXTENSIONS = new Set(['txt', 'csv', 'md']);

export function getCanonicalMimeTypeForExtension(ext: string): string | null {
  const normalized = ext.trim().toLowerCase().replace(/^\./, '');
  return CANONICAL_MIME_BY_EXT[normalized] ?? null;
}

export function isImageExtension(ext: string): boolean {
  return IMAGE_EXTENSIONS.has(ext.trim().toLowerCase().replace(/^\./, ''));
}

export function isZipBasedExtension(ext: string): boolean {
  return ZIP_BASED_EXTENSIONS.has(ext.trim().toLowerCase().replace(/^\./, ''));
}

function startsWithBytes(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

function hasExecutableOrHtmlPrefix(bytes: Uint8Array): boolean {
  // Windows PE / DOS executable (MZ)
  if (startsWithBytes(bytes, [0x4d, 0x5a])) return true;
  // Linux ELF executable
  if (startsWithBytes(bytes, [0x7f, 0x45, 0x4c, 0x46])) return true;
  // Mach-O 32/64 executables & fat binaries
  if (
    startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xce]) ||
    startsWithBytes(bytes, [0xce, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xcf]) ||
    startsWithBytes(bytes, [0xcf, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(bytes, [0xca, 0xfe, 0xba, 0xbe])
  ) {
    return true;
  }
  // Script shebang (#!)
  if (startsWithBytes(bytes, [0x23, 0x21])) return true;

  const sample = bytes.subarray(0, Math.min(bytes.length, 4096));
  // Reject NUL bytes in plain text files
  for (let i = 0; i < sample.length; i += 1) {
    if (sample[i] === 0x00) return true;
  }

  let decoded = '';
  try {
    decoded = new TextDecoder('utf-8', { fatal: false }).decode(sample).toLowerCase();
  } catch {
    return true;
  }

  if (
    decoded.includes('<script') ||
    decoded.includes('<!doctype html') ||
    decoded.includes('<html') ||
    decoded.includes('<svg') ||
    decoded.includes('javascript:')
  ) {
    return true;
  }

  return false;
}

/**
 * Validates actual file binary signature (Magic Bytes) against the declared extension.
 * Never trusts browser-reported Content-Type or file extension alone.
 */
export function inspectFileMagicBytes(
  bytes: Uint8Array,
  rawExt: string
): MagicByteValidationResult {
  const ext = rawExt.trim().toLowerCase().replace(/^\./, '');
  const canonicalMime = getCanonicalMimeTypeForExtension(ext);
  if (!canonicalMime) {
    return {
      valid: false,
      canonicalMime: '',
      reason: `Extensão .${ext || 'desconhecida'} não permitida.`,
    };
  }

  if (!bytes || bytes.length === 0) {
    return {
      valid: false,
      canonicalMime,
      reason: 'Arquivo vazio ou corrompido.',
    };
  }

  if (ext === 'pdf') {
    // Allow optional UTF-8 BOM or leading whitespace up to 16 bytes before %PDF-
    const maxOffset = Math.min(16, Math.max(0, bytes.length - 5));
    let matched = false;
    for (let i = 0; i <= maxOffset; i += 1) {
      if (startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d], i)) {
        matched = true;
        break;
      }
    }
    return matched
      ? { valid: true, canonicalMime }
      : {
          valid: false,
          canonicalMime,
          reason: 'Assinatura binária inválida: o arquivo não é um PDF legítimo.',
        };
  }

  if (ext === 'png') {
    const ok = startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return ok
      ? { valid: true, canonicalMime }
      : {
          valid: false,
          canonicalMime,
          reason: 'Assinatura binária inválida: o arquivo não é uma imagem PNG legítima.',
        };
  }

  if (ext === 'jpg' || ext === 'jpeg') {
    const ok = startsWithBytes(bytes, [0xff, 0xd8, 0xff]);
    return ok
      ? { valid: true, canonicalMime }
      : {
          valid: false,
          canonicalMime,
          reason: 'Assinatura binária inválida: o arquivo não é uma imagem JPEG legítima.',
        };
  }

  if (ext === 'webp') {
    const ok =
      bytes.length >= 12 &&
      startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46], 0) &&
      startsWithBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8);
    return ok
      ? { valid: true, canonicalMime }
      : {
          valid: false,
          canonicalMime,
          reason: 'Assinatura binária inválida: o arquivo não é uma imagem WebP legítima.',
        };
  }

  if (OLE2_EXTENSIONS.has(ext)) {
    const ok = startsWithBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    return ok
      ? { valid: true, canonicalMime }
      : {
          valid: false,
          canonicalMime,
          reason: `Assinatura binária inválida: o arquivo não corresponde ao formato .${ext}.`,
        };
  }

  if (ZIP_BASED_EXTENSIONS.has(ext)) {
    const ok =
      startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
      startsWithBytes(bytes, [0x50, 0x4b, 0x05, 0x06]);
    return ok
      ? { valid: true, canonicalMime }
      : {
          valid: false,
          canonicalMime,
          reason: `Assinatura binária inválida: o arquivo .${ext} não possui cabeçalho ZIP/OOXML válido.`,
        };
  }

  if (TEXT_EXTENSIONS.has(ext)) {
    if (hasExecutableOrHtmlPrefix(bytes)) {
      return {
        valid: false,
        canonicalMime,
        reason: `Conteúdo suspeito ou executável detectado no arquivo .${ext}.`,
      };
    }
    return { valid: true, canonicalMime };
  }

  return {
    valid: false,
    canonicalMime: '',
    reason: 'Formato de arquivo não suportado.',
  };
}

/**
 * Validates that an archive entry path cannot escape the extraction directory (Zip Slip prevention).
 */
export function isSafeArchiveEntryPath(entryName: string): boolean {
  if (!entryName || entryName.length > 512) return false;
  if (/[\x00-\x1f\x7f]/.test(entryName)) return false;
  if (entryName.startsWith('/') || entryName.startsWith('\\')) return false;
  if (/^[a-zA-Z]:/.test(entryName)) return false;

  const normalized = entryName.replace(/\\/g, '/');
  const segments = normalized.split('/');
  for (const seg of segments) {
    if (seg === '..') return false;
  }
  return true;
}

/**
 * Inspects ZIP / OOXML (.zip, .xlsx, .docx, .pptx) metadata headers BEFORE decompression
 * to block Zip Bombs (excessive uncompressed size, entry count, or compression ratio)
 * and Zip Slip path traversal entries.
 */
export function inspectZipArchiveSafety(
  bytes: Uint8Array,
  limits?: ZipSafetyLimits
): ZipInspectionResult {
  const maxEntries = limits?.maxEntries ?? DEFAULT_ZIP_MAX_ENTRIES;
  const maxTotalUncompressedBytes =
    limits?.maxTotalUncompressedBytes ?? DEFAULT_ZIP_MAX_UNCOMPRESSED_BYTES;
  const maxCompressionRatio =
    limits?.maxCompressionRatio ?? DEFAULT_ZIP_MAX_COMPRESSION_RATIO;

  if (!bytes || bytes.length < 22) {
    return {
      valid: false,
      entryCount: 0,
      totalUncompressedBytes: 0,
      totalCompressedBytes: 0,
      reason: 'Arquivo compactado corrompido ou incompleto.',
    };
  }

  const hasValidPrefix =
    startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWithBytes(bytes, [0x50, 0x4b, 0x05, 0x06]);
  if (!hasValidPrefix) {
    return {
      valid: false,
      entryCount: 0,
      totalUncompressedBytes: 0,
      totalCompressedBytes: 0,
      reason: 'Assinatura ZIP inválida.',
    };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8', { fatal: false });

  // Locate End of Central Directory (EOCD: 0x06054b50) scanning backwards (max comment 65535 bytes)
  const minEocdPos = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let pos = bytes.length - 22; pos >= minEocdPos; pos -= 1) {
    if (view.getUint32(pos, true) === 0x06054b50) {
      eocdOffset = pos;
      break;
    }
  }

  if (eocdOffset < 0) {
    return {
      valid: false,
      entryCount: 0,
      totalUncompressedBytes: 0,
      totalCompressedBytes: 0,
      reason: 'Estrutura ZIP inválida (diretório central ausente).',
    };
  }

  const totalEntriesDeclared = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  // Reject ZIP64 overflow sentinels (potential zip bomb evasion)
  if (
    totalEntriesDeclared === 0xffff ||
    cdSize === 0xffffffff ||
    cdOffset === 0xffffffff
  ) {
    return {
      valid: false,
      entryCount: totalEntriesDeclared,
      totalUncompressedBytes: 0,
      totalCompressedBytes: 0,
      reason: 'Arquivos ZIP64 ou de tamanho extremo não são permitidos por segurança.',
    };
  }

  if (totalEntriesDeclared > maxEntries) {
    return {
      valid: false,
      entryCount: totalEntriesDeclared,
      totalUncompressedBytes: 0,
      totalCompressedBytes: 0,
      reason: `Arquivo compactado excede o limite máximo de ${maxEntries} arquivos internos.`,
    };
  }

  if (cdOffset + cdSize > bytes.length) {
    return {
      valid: false,
      entryCount: 0,
      totalUncompressedBytes: 0,
      totalCompressedBytes: 0,
      reason: 'Diretório central do arquivo ZIP corrompido ou truncado.',
    };
  }

  let cursor = cdOffset;
  let parsedEntries = 0;
  let totalUncompressedBytes = 0;
  let totalCompressedBytes = 0;

  while (cursor < cdOffset + cdSize && parsedEntries < totalEntriesDeclared) {
    if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== 0x02014b50) {
      return {
        valid: false,
        entryCount: parsedEntries,
        totalUncompressedBytes,
        totalCompressedBytes,
        reason: 'Cabeçalho interno do arquivo ZIP corrompido.',
      };
    }

    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff) {
      return {
        valid: false,
        entryCount: parsedEntries,
        totalUncompressedBytes,
        totalCompressedBytes,
        reason: 'Entrada ZIP64 de tamanho não limitado bloqueada por segurança.',
      };
    }

    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLen;
    if (nameEnd > bytes.length) {
      return {
        valid: false,
        entryCount: parsedEntries,
        totalUncompressedBytes,
        totalCompressedBytes,
        reason: 'Nome de arquivo interno corrompido no arquivo compactado.',
      };
    }

    const entryName = decoder.decode(bytes.subarray(nameStart, nameEnd));
    if (!isSafeArchiveEntryPath(entryName)) {
      return {
        valid: false,
        entryCount: parsedEntries,
        totalUncompressedBytes,
        totalCompressedBytes,
        reason: 'Caminho malicioso (Zip Slip) detectado dentro do arquivo compactado.',
      };
    }

    // Cross-check Local File Header entry name when reachable
    if (localHeaderOffset + 30 <= bytes.length && view.getUint32(localHeaderOffset, true) === 0x04034b50) {
      const lfhNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lfhNameStart = localHeaderOffset + 30;
      const lfhNameEnd = lfhNameStart + lfhNameLen;
      if (lfhNameEnd <= bytes.length) {
        const lfhName = decoder.decode(bytes.subarray(lfhNameStart, lfhNameEnd));
        if (!isSafeArchiveEntryPath(lfhName)) {
          return {
            valid: false,
            entryCount: parsedEntries,
            totalUncompressedBytes,
            totalCompressedBytes,
            reason: 'Caminho malicioso (Zip Slip) detectado no cabeçalho local do ZIP.',
          };
        }
      }
    }

    // Per-entry Zip Bomb checks
    if (uncompressedSize > maxTotalUncompressedBytes) {
      return {
        valid: false,
        entryCount: parsedEntries + 1,
        totalUncompressedBytes: totalUncompressedBytes + uncompressedSize,
        totalCompressedBytes: totalCompressedBytes + compressedSize,
        reason: 'Arquivo compactado excede o tamanho máximo seguro após descompressão (proteção Zip Bomb).',
      };
    }

    if (uncompressedSize > 0) {
      if (compressedSize === 0) {
        return {
          valid: false,
          entryCount: parsedEntries + 1,
          totalUncompressedBytes: totalUncompressedBytes + uncompressedSize,
          totalCompressedBytes,
          reason: 'Taxa de compressão anômala detectada (proteção Zip Bomb).',
        };
      }
      const entryRatio = uncompressedSize / compressedSize;
      if (entryRatio > maxCompressionRatio) {
        return {
          valid: false,
          entryCount: parsedEntries + 1,
          totalUncompressedBytes: totalUncompressedBytes + uncompressedSize,
          totalCompressedBytes: totalCompressedBytes + compressedSize,
          reason: `Taxa de compressão excessiva (${Math.round(entryRatio)}:1 > ${maxCompressionRatio}:1) bloqueada por proteção contra Zip Bomb.`,
        };
      }
    }

    totalUncompressedBytes += uncompressedSize;
    totalCompressedBytes += compressedSize;
    parsedEntries += 1;

    if (parsedEntries > maxEntries) {
      return {
        valid: false,
        entryCount: parsedEntries,
        totalUncompressedBytes,
        totalCompressedBytes,
        reason: `Arquivo compactado excede o limite máximo de ${maxEntries} arquivos internos.`,
      };
    }

    if (totalUncompressedBytes > maxTotalUncompressedBytes) {
      return {
        valid: false,
        entryCount: parsedEntries,
        totalUncompressedBytes,
        totalCompressedBytes,
        reason: 'Tamanho total descompactado excede o limite seguro (proteção Zip Bomb).',
      };
    }

    cursor = nameEnd + extraLen + commentLen;
  }

  if (totalUncompressedBytes > 0 && totalCompressedBytes > 0) {
    const overallRatio = totalUncompressedBytes / totalCompressedBytes;
    if (overallRatio > maxCompressionRatio) {
      return {
        valid: false,
        entryCount: parsedEntries,
        totalUncompressedBytes,
        totalCompressedBytes,
        reason: `Taxa global de compressão excessiva (${Math.round(overallRatio)}:1 > ${maxCompressionRatio}:1) bloqueada por proteção contra Zip Bomb.`,
      };
    }
  }

  return {
    valid: true,
    entryCount: parsedEntries,
    totalUncompressedBytes,
    totalCompressedBytes,
  };
}

/**
 * Generates an unpredictable UUID-based filename discarding the original user filename
 * to prevent Path Traversal (../), special character injection, and collisions.
 */
export function generateSafeStorageFilename(rawExt: string): string {
  const ext = rawExt.trim().toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  let uuid = '';
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    uuid = globalThis.crypto.randomUUID();
  } else if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const arr = new Uint8Array(16);
    globalThis.crypto.getRandomValues(arr);
    arr[6] = (arr[6] & 0x0f) | 0x40;
    arr[8] = (arr[8] & 0x3f) | 0x80;
    const hex = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  } else {
    uuid = `file-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
  return `${uuid}.${ext}`;
}

/**
 * Sanitizes a filename for safe client download attributes, stripping traversal segments and unsafe chars.
 */
export function sanitizeDownloadFilename(rawName: string, fallbackExt = 'bin'): string {
  const withoutDirs = String(rawName ?? '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/\\/g, '/')
    .split('/')
    .pop() ?? '';
  const cleaned = withoutDirs
    .replace(/\.\.+/g, '.')
    .replace(/[<>:"|?*]/g, '_')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 120);
  if (!cleaned) {
    const safeExt = fallbackExt.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
    return `anexo.${safeExt}`;
  }
  return cleaned;
}

/**
 * Re-encodes raster images (PNG, JPEG, WebP) through an offscreen canvas in the browser
 * to strip EXIF/metadata and neutralize appended polyglot payloads.
 */
export async function reencodeImageToCleanDataUrl(
  bytes: Uint8Array,
  ext: string,
  maxDataUrlLength: number
): Promise<string> {
  const mime = getCanonicalMimeTypeForExtension(ext);
  if (!mime || !isImageExtension(ext)) {
    throw new Error('Formato de imagem inválido para reprocessamento.');
  }
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    throw new Error('Ambiente de navegador indisponível para reprocessamento de imagem.');
  }

  const cleanCopy = new Uint8Array(bytes.byteLength);
  cleanCopy.set(bytes);
  const blob = new Blob([cleanCopy], { type: mime });
  const objectUrl = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Imagem corrompida ou não decodificável.'));
      el.src = objectUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height || width > 8000 || height > 8000) {
      throw new Error('Dimensões da imagem fora dos limites seguros.');
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Não foi possível inicializar o processador de imagem.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const outputMime = mime === 'image/jpeg' ? 'image/jpeg' : mime === 'image/webp' ? 'image/webp' : 'image/png';
    const quality = outputMime === 'image/png' ? undefined : 0.9;
    let encoded = canvas.toDataURL(outputMime, quality);

    // If PNG re-encode slightly expanded beyond limit, attempt JPEG/WebP quality reduction only for lossy formats
    if (encoded.length > maxDataUrlLength && outputMime !== 'image/png') {
      encoded = canvas.toDataURL(outputMime, 0.78);
    }
    if (encoded.length > maxDataUrlLength) {
      throw new Error('A imagem reprocessada excedeu o limite seguro de armazenamento.');
    }
    return encoded;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function bytesToCanonicalDataUrl(bytes: Uint8Array, canonicalMime: string): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  const base64 = btoa(binary);
  return `data:${canonicalMime};base64,${base64}`;
}

/**
 * Strips prototype-pollution keys (__proto__, constructor, prototype) from plain objects.
 */
export function sanitizePlainRecord<T = unknown>(
  raw: unknown,
  maxKeys = 500
): Record<string, T> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, T> = {};
  let count = 0;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (DANGEROUS_OBJECT_KEYS.has(key)) continue;
    if (count >= maxKeys) break;
    out[key] = val as T;
    count += 1;
  }
  return out;
}

function parseIpv4Octets(hostname: string): [number, number, number, number] | null {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (!match) return null;
  const octets = [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])];
  if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return [octets[0], octets[1], octets[2], octets[3]];
}

function isPrivateOrReservedIpv4(octets: [number, number, number, number]): boolean {
  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0) return true; // 192.0.0.0/16 reserved
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
  if (a >= 224) return true; // multicast & reserved (224.0.0.0/4, 240.0.0.0/4)
  return false;
}

function isPrivateOrReservedHostname(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata' ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }

  // Numeric IPv4 shorthand (e.g., 2130706433)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }

  const ipv4 = parseIpv4Octets(host);
  if (ipv4) {
    return isPrivateOrReservedIpv4(ipv4);
  }

  // IPv6 private, loopback, link-local, and IPv4-mapped ranges
  if (host.includes(':')) {
    if (host === '::1' || host === '::' || host === '0:0:0:0:0:0:0:1' || host === '0:0:0:0:0:0:0:0') {
      return true;
    }
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(host)) return true; // fc00::/7 unique local
    if (/^fe[89ab][0-9a-f]:/i.test(host)) return true; // fe80::/10 link-local
    if (host.startsWith('::ffff:')) {
      const mapped = host.slice('::ffff:'.length);
      const mappedV4 = parseIpv4Octets(mapped);
      if (mappedV4) return isPrivateOrReservedIpv4(mappedV4);
      // Hex IPv4-mapped (e.g. ::ffff:7f00:1 or ::ffff:a9fe:a9fe)
      const hexParts = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(mapped);
      if (hexParts) {
        const hi = parseInt(hexParts[1], 16);
        const lo = parseInt(hexParts[2], 16);
        return isPrivateOrReservedIpv4([
          (hi >> 8) & 0xff,
          hi & 0xff,
          (lo >> 8) & 0xff,
          lo & 0xff,
        ]);
      }
      return true;
    }
  }

  return false;
}

/**
 * Validates that a user-supplied URL is a public HTTP(S) URL without embedded credentials
 * and does not target private, loopback, link-local, or cloud metadata hosts (SSRF guard).
 */
export function isSafePublicHttpUrl(
  rawUrl?: string | null,
  options?: { allowHttp?: boolean; allowedOrigins?: ReadonlySet<string> | readonly string[] }
): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  const allowHttp = options?.allowHttp === true;
  if (parsed.protocol !== 'https:' && !(allowHttp && parsed.protocol === 'http:')) {
    return false;
  }

  if (parsed.username || parsed.password) {
    return false;
  }

  if (isPrivateOrReservedHostname(parsed.hostname)) {
    return false;
  }

  if (options?.allowedOrigins) {
    const allowedSet =
      options.allowedOrigins instanceof Set
        ? options.allowedOrigins
        : new Set(options.allowedOrigins);
    if (allowedSet.size > 0 && !allowedSet.has(parsed.origin)) {
      return false;
    }
  }

  return true;
}
