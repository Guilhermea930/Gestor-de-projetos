import type { Project, User } from '../types/pm';
import {
  ATTACHMENT_ZIP_MAX_UNCOMPRESSED_BYTES,
  bytesToCanonicalDataUrl,
  generateSafeStorageFilename,
  inspectFileMagicBytes,
  inspectZipArchiveSafety,
  isImageExtension,
  isSafePublicHttpUrl,
  isZipBasedExtension,
  reencodeImageToCleanDataUrl,
  sanitizeDownloadFilename,
} from './fileSecurity';

export {
  generateSafeStorageFilename,
  inspectFileMagicBytes,
  inspectZipArchiveSafety,
  isSafePublicHttpUrl,
  sanitizeDownloadFilename,
};

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_PERSISTED_ATTACHMENT_BYTES = 450 * 1024; // ~450 KB raw -> ~600 KB data URL
export const MAX_DATA_URL_LENGTH = 700_000;
export const MAX_TOTAL_ATTACHMENT_URLS_CHARS = 800_000;

export const ALLOWED_ATTACHMENT_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'csv',
  'txt',
  'md',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'zip',
]);

const ALLOWED_DATA_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/csv',
  'text/plain',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/zip',
  'application/x-zip-compressed',
]);

export function validateAttachmentFile(
  file: { name: string; size: number },
  options?: { maxBytes?: number; maxLabel?: string }
): { valid: boolean; ext: string; reason?: string } {
  const maxBytes = options?.maxBytes ?? MAX_ATTACHMENT_BYTES;
  const maxLabel = options?.maxLabel ?? (maxBytes === MAX_PERSISTED_ATTACHMENT_BYTES ? '450 KB' : '10 MB');
  const trimmedName = file.name.trim();
  const baseName = trimmedName.replace(/\\/g, '/').split('/').pop() ?? '';
  const rawExt = baseName.includes('.')
    ? baseName.split('.').pop()?.toLowerCase() ?? ''
    : '';

  if (!trimmedName || !rawExt || trimmedName.includes('\0')) {
    return {
      valid: false,
      ext: 'ARQ',
      reason: 'Arquivo sem extensão identificada ou com nome inválido não é permitido.',
    };
  }

  if (!ALLOWED_ATTACHMENT_EXTENSIONS.has(rawExt)) {
    return {
      valid: false,
      ext: rawExt.toUpperCase(),
      reason: `Extensão .${rawExt} não permitida por política de segurança.`,
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      ext: rawExt.toUpperCase(),
      reason: 'Arquivo vazio ou inválido.',
    };
  }

  if (file.size > maxBytes) {
    return {
      valid: false,
      ext: rawExt.toUpperCase(),
      reason: `Arquivo excede o limite máximo de ${maxLabel}.`,
    };
  }

  return { valid: true, ext: rawExt.toUpperCase() };
}

export function isSafeDataUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > MAX_DATA_URL_LENGTH) return false;
  const match = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (!match) return false;
  const mime = match[1].toLowerCase();
  return ALLOWED_DATA_MIME_TYPES.has(mime);
}

export function isSafePersistedAttachmentUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:')) {
    return isSafeDataUrl(trimmed);
  }
  return isSafePublicHttpUrl(trimmed, { allowHttp: false });
}

export function isSafeResourceUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:')) {
    return isSafeDataUrl(trimmed);
  }
  if (trimmed.startsWith('blob:')) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'blob:';
    } catch {
      return false;
    }
  }
  return isSafePublicHttpUrl(trimmed, { allowHttp: false });
}

export interface PreparedSafeAttachment {
  safeName: string;
  fileType: string;
  sizeLabel: string;
  dataUrl: string;
}

/**
 * Full secure upload pipeline for browser files:
 * 1. Validates extension allowlist & strict size cap
 * 2. Verifies real binary Magic Bytes (ignores spoofed Content-Type/extension)
 * 3. Inspects ZIP/OOXML archives against Zip Bomb & Zip Slip
 * 4. Re-encodes raster images via Canvas to strip EXIF metadata & polyglot payloads
 * 5. Renames output using a random UUID (discarding original user filename against Path Traversal)
 */
export async function prepareSafeAttachmentUpload(
  file: File,
  options?: { maxBytes?: number; maxLabel?: string }
): Promise<PreparedSafeAttachment> {
  const check = validateAttachmentFile({ name: file.name, size: file.size }, options);
  if (!check.valid) {
    throw new Error(check.reason || 'Arquivo inválido.');
  }

  const extLower = check.ext.toLowerCase();
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  const magicCheck = inspectFileMagicBytes(bytes, extLower);
  if (!magicCheck.valid) {
    throw new Error(
      magicCheck.reason || 'Assinatura binária incompatível com a extensão do arquivo.'
    );
  }

  if (isZipBasedExtension(extLower)) {
    const zipCheck = inspectZipArchiveSafety(bytes, {
      maxTotalUncompressedBytes: ATTACHMENT_ZIP_MAX_UNCOMPRESSED_BYTES,
    });
    if (!zipCheck.valid) {
      throw new Error(
        zipCheck.reason || 'Arquivo compactado bloqueado pela proteção contra Zip Bomb/Zip Slip.'
      );
    }
  }

  let dataUrl: string;
  if (isImageExtension(extLower)) {
    dataUrl = await reencodeImageToCleanDataUrl(bytes, extLower, MAX_DATA_URL_LENGTH);
  } else {
    dataUrl = bytesToCanonicalDataUrl(bytes, magicCheck.canonicalMime);
  }

  if (!isSafeDataUrl(dataUrl)) {
    throw new Error('O conteúdo validado do arquivo excede os limites seguros permitidos.');
  }

  const kb = Math.max(1, Math.round(file.size / 1024));
  const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;

  return {
    safeName: generateSafeStorageFilename(extLower),
    fileType: check.ext,
    sizeLabel,
    dataUrl,
  };
}

export async function readFileAsDataUrl(file: File): Promise<string> {
  const prepared = await prepareSafeAttachmentUpload(file, {
    maxBytes: MAX_PERSISTED_ATTACHMENT_BYTES,
    maxLabel: '450 KB',
  });
  return prepared.dataUrl;
}

function triggerAnchorDownload(href: string, filename: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = sanitizeDownloadFilename(filename || 'anexo');
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function downloadResourceUrl(url: string, filename: string): boolean {
  if (!isSafeResourceUrl(url)) return false;
  const trimmed = url.trim();
  const safeFilename = sanitizeDownloadFilename(filename || 'anexo');
  if (trimmed.startsWith('data:')) {
    const match = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
    if (!match) return false;
    const mime = match[1].toLowerCase();
    const binaryStr = atob(match[2]);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i += 1) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    const objectUrl = URL.createObjectURL(blob);
    triggerAnchorDownload(objectUrl, safeFilename);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return true;
  }

  triggerAnchorDownload(trimmed, safeFilename);
  return true;
}

export function downloadTextContent(
  content: string,
  filename: string,
  mimeType = 'text/markdown;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  triggerAnchorDownload(objectUrl, sanitizeDownloadFilename(filename || 'arquivo.md', 'md'));
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export function canMutateTenantProject(
  user: User,
  project: Project | undefined,
  isTenantBlocked: boolean
): boolean {
  if (isTenantBlocked) return false;
  if (!project) return false;
  if (!user.tenantId) return false;
  return project.tenantId === user.tenantId;
}
