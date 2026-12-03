import type { Project, User } from '../types/pm';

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
  'application/octet-stream',
]);

export function validateAttachmentFile(
  file: { name: string; size: number },
  options?: { maxBytes?: number; maxLabel?: string }
): { valid: boolean; ext: string; reason?: string } {
  const maxBytes = options?.maxBytes ?? MAX_ATTACHMENT_BYTES;
  const maxLabel = options?.maxLabel ?? (maxBytes === MAX_PERSISTED_ATTACHMENT_BYTES ? '450 KB' : '10 MB');
  const trimmedName = file.name.trim();
  const rawExt = trimmedName.includes('.')
    ? trimmedName.split('.').pop()?.toLowerCase() ?? ''
    : '';

  if (!trimmedName || !rawExt) {
    return {
      valid: false,
      ext: 'ARQ',
      reason: 'Arquivo sem extensão identificada não é permitido.',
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
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeResourceUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:')) {
    return isSafeDataUrl(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'blob:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && isSafeDataUrl(reader.result)) {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler ou validar o conteúdo do arquivo.'));
      }
    };
    reader.onerror = () => {
      reject(new Error('Falha ao ler o arquivo selecionado.'));
    };
    reader.readAsDataURL(file);
  });
}

function triggerAnchorDownload(href: string, filename: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename || 'anexo';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function downloadResourceUrl(url: string, filename: string): boolean {
  if (!isSafeResourceUrl(url)) return false;
  const trimmed = url.trim();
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
    triggerAnchorDownload(objectUrl, filename);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return true;
  }

  triggerAnchorDownload(trimmed, filename);
  return true;
}

export function downloadTextContent(
  content: string,
  filename: string,
  mimeType = 'text/markdown;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  triggerAnchorDownload(objectUrl, filename);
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
