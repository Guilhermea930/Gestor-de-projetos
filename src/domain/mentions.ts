import type { User, WorkItem } from '../types/pm';

export interface ActiveMentionQuery {
  startIndex: number;
  endIndex: number;
  query: string;
}

export interface TextMentionSegment {
  text: string;
  isMention: boolean;
  user?: User;
}

export interface MentionContextPreview {
  actorName: string;
  timestamp: string;
  snippet: string;
  source: 'comment' | 'history' | 'description';
}

export function normalizeMentionToken(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._\s-]+/g, '')
    .trim();
}

function buildBaseHandle(name: string, fallbackId: string): string {
  const cleaned = normalizeMentionToken(name)
    .replace(/[\s_-]+/g, '.')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.|\.$/g, '');
  if (cleaned.length > 0) return cleaned.slice(0, 48);
  const safeFallback = normalizeMentionToken(fallbackId).replace(/[^a-z0-9]+/g, '');
  return safeFallback || 'usuario';
}

/**
 * Computes a deterministic `@handle` (without leading `@`) for a workspace user.
 * When `allUsers` is passed, duplicate names are disambiguated deterministically.
 */
export function getUserMentionHandle(user: Pick<User, 'id' | 'name'>, allUsers?: User[]): string {
  const base = buildBaseHandle(user.name, user.id);
  if (!allUsers || allUsers.length === 0) return base;

  const sameBase = allUsers
    .filter((u) => buildBaseHandle(u.name, u.id) === base)
    .sort((a, b) => a.id.localeCompare(b.id));

  if (sameBase.length <= 1) return base;
  const idx = sameBase.findIndex((u) => u.id === user.id);
  if (idx <= 0) return base;
  return `${base}.${idx + 1}`;
}

export function getMentionableUsers(users: User[]): User[] {
  return users
    .filter((u) => u.status !== 'inativo' && u.role !== 'superadmin')
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export function detectActiveMentionQuery(
  text: string,
  cursorPos: number
): ActiveMentionQuery | null {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length));
  const beforeCursor = text.slice(0, safeCursor);
  const match = /(?:^|[\s([{"'.,;:!?-])@([a-zA-Z0-9À-ÿ._-]{0,48})$/.exec(beforeCursor);
  if (!match) return null;

  const rawQuery = match[1] ?? '';
  const atIndex = beforeCursor.lastIndexOf('@');
  if (atIndex < 0) return null;

  return {
    startIndex: atIndex,
    endIndex: safeCursor,
    query: rawQuery,
  };
}

export function filterMentionCandidates(users: User[], query: string): User[] {
  const mentionable = getMentionableUsers(users);
  const normQuery = normalizeMentionToken(query);
  if (!normQuery) return mentionable;

  return mentionable.filter((u) => {
    const handle = getUserMentionHandle(u, mentionable);
    const normName = normalizeMentionToken(u.name);
    const firstName = normName.split(/\s+/)[0] ?? '';
    const normInitials = normalizeMentionToken(u.initials);
    return (
      handle.includes(normQuery) ||
      normName.includes(normQuery) ||
      firstName.startsWith(normQuery) ||
      normInitials === normQuery
    );
  });
}

export function insertMentionAtCursor(
  text: string,
  cursorPos: number,
  user: User,
  allUsers?: User[]
): { nextText: string; nextCursorPos: number; handle: string } {
  const mentionable = allUsers ? getMentionableUsers(allUsers) : undefined;
  const handle = getUserMentionHandle(user, mentionable);
  const active = detectActiveMentionQuery(text, cursorPos);
  const insertion = `@${handle} `;

  if (!active) {
    const safePos = Math.max(0, Math.min(cursorPos, text.length));
    const prefix = text.slice(0, safePos);
    const needsSpace = prefix.length > 0 && !/\s$/.test(prefix);
    const injected = `${needsSpace ? ' ' : ''}${insertion}`;
    const nextText = `${prefix}${injected}${text.slice(safePos)}`;
    return {
      nextText,
      nextCursorPos: safePos + injected.length,
      handle,
    };
  }

  const nextText = `${text.slice(0, active.startIndex)}${insertion}${text.slice(active.endIndex)}`;
  return {
    nextText,
    nextCursorPos: active.startIndex + insertion.length,
    handle,
  };
}

function buildHandleLookup(users: User[]): {
  byHandle: Map<string, User>;
  byUniqueFirstName: Map<string, User>;
} {
  const mentionable = getMentionableUsers(users);
  const byHandle = new Map<string, User>();
  const firstNameBuckets = new Map<string, User[]>();

  for (const user of mentionable) {
    const handle = getUserMentionHandle(user, mentionable);
    byHandle.set(handle, user);

    const firstName = normalizeMentionToken(user.name).split(/\s+/)[0] ?? '';
    if (firstName.length >= 2) {
      const bucket = firstNameBuckets.get(firstName) ?? [];
      bucket.push(user);
      firstNameBuckets.set(firstName, bucket);
    }
  }

  const byUniqueFirstName = new Map<string, User>();
  for (const [firstName, bucket] of firstNameBuckets.entries()) {
    if (bucket.length === 1) {
      byUniqueFirstName.set(firstName, bucket[0]);
    }
  }

  return { byHandle, byUniqueFirstName };
}

/**
 * Extracts all distinct mentioned users referenced via `@handle` (or unambiguous `@firstname`) in text.
 */
export function extractMentionedUsers(text: string, users: User[]): User[] {
  if (!text || users.length === 0) return [];
  const { byHandle, byUniqueFirstName } = buildHandleLookup(users);
  const foundById = new Map<string, User>();

  const regex = /(?:^|[\s([{"'.,;:!?-])@([a-zA-Z0-9À-ÿ._-]{1,48})/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const rawToken = (match[1] ?? '').replace(/[.,;:!?)]+$/, '');
    const norm = normalizeMentionToken(rawToken);
    if (!norm) continue;
    const matched = byHandle.get(norm) ?? byUniqueFirstName.get(norm);
    if (matched) {
      foundById.set(matched.id, matched);
    }
  }

  return Array.from(foundById.values());
}

/**
 * Aggregates mentioned profile IDs and Firebase UIDs for a WorkItem across its stored
 * arrays and comment entries (somente Comentários geram novas menções).
 */
export function collectWorkItemMentions(
  item: Pick<
    WorkItem,
    'comments' | 'description' | 'history' | 'mentionedProfileIds' | 'mentionedUids'
  >,
  users: User[],
  resolveUserUid?: (profileId: string) => string | null
): { mentionedProfileIds: string[]; mentionedUids: string[] } {
  const usersById = new Map(users.map((u) => [u.id, u]));
  const profileIds = new Set<string>();
  const uids = new Set<string>();

  for (const pid of item.mentionedProfileIds ?? []) {
    if (typeof pid === 'string' && pid.trim()) {
      profileIds.add(pid.trim());
    }
  }
  for (const uid of item.mentionedUids ?? []) {
    if (typeof uid === 'string' && uid.trim()) {
      uids.add(uid.trim());
    }
  }

  for (const comment of item.comments ?? []) {
    if (!comment.text) continue;
    for (const user of extractMentionedUsers(comment.text, users)) {
      profileIds.add(user.id);
    }
  }

  for (const pid of profileIds) {
    const resolvedUid = usersById.get(pid)?.uid ?? resolveUserUid?.(pid) ?? null;
    if (resolvedUid && resolvedUid.trim()) {
      uids.add(resolvedUid.trim());
    }
  }

  return {
    mentionedProfileIds: Array.from(profileIds).slice(0, 25),
    mentionedUids: Array.from(uids).slice(0, 25),
  };
}

export function isUserMentionedInItem(
  item: Pick<
    WorkItem,
    'comments' | 'description' | 'history' | 'mentionedProfileIds' | 'mentionedUids'
  >,
  user: Pick<User, 'id' | 'uid' | 'name' | 'initials' | 'role' | 'status'>,
  allUsers?: User[]
): boolean {
  if (item.mentionedProfileIds?.includes(user.id)) return true;
  if (user.uid && item.mentionedUids?.includes(user.uid)) return true;

  const candidateList = allUsers && allUsers.length > 0 ? allUsers : [user as User];
  for (const comment of item.comments ?? []) {
    if (
      comment.text &&
      extractMentionedUsers(comment.text, candidateList).some((u) => u.id === user.id)
    ) {
      return true;
    }
  }
  return false;
}

export function findLatestMentionContext(
  item: Pick<
    WorkItem,
    'comments' | 'description' | 'history' | 'mentionedProfileIds' | 'mentionedUids'
  >,
  user: User,
  allUsers: User[]
): MentionContextPreview | null {
  const candidates = allUsers.length > 0 ? allUsers : [user];
  for (const comment of item.comments ?? []) {
    if (!comment.text) continue;
    const mentioned = extractMentionedUsers(comment.text, candidates);
    if (mentioned.some((u) => u.id === user.id)) {
      return {
        actorName: comment.actorName,
        timestamp: comment.timestamp,
        snippet: comment.text.trim().slice(0, 220),
        source: 'comment',
      };
    }
  }
  // Fallback somente para itens legados já marcados com menção antes da separação
  const hasLegacyStoredMention =
    Boolean(item.mentionedProfileIds?.includes(user.id)) ||
    Boolean(user.uid && item.mentionedUids?.includes(user.uid));
  if (hasLegacyStoredMention) {
    for (const entry of item.history ?? []) {
      if (!entry.detail) continue;
      const mentioned = extractMentionedUsers(entry.detail, candidates);
      if (mentioned.some((u) => u.id === user.id)) {
        return {
          actorName: entry.actorName,
          timestamp: entry.timestamp,
          snippet: entry.detail.trim().slice(0, 220),
          source: 'history',
        };
      }
    }
    if (item.description) {
      const mentioned = extractMentionedUsers(item.description, candidates);
      if (mentioned.some((u) => u.id === user.id)) {
        return {
          actorName: 'Descrição da atividade',
          timestamp: '',
          snippet: item.description.trim().slice(0, 220),
          source: 'description',
        };
      }
    }
  }
  return null;
}

/**
 * Splits text into plain and `@mention` segments for safe React rendering (zero raw HTML injection).
 */
export function tokenizeTextWithMentions(text: string, users: User[]): TextMentionSegment[] {
  if (!text) return [];
  const { byHandle, byUniqueFirstName } = buildHandleLookup(users);
  const segments: TextMentionSegment[] = [];
  const regex = /(^|[\s([{"'.,;:!?-])(@([a-zA-Z0-9À-ÿ._-]{1,48}))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const fullStart = match.index;
    const prefix = match[1] ?? '';
    const mentionStart = fullStart + prefix.length;
    const rawMentionWithAt = match[2] ?? '';
    const rawToken = match[3] ?? '';
    const trimmedToken = rawToken.replace(/[.,;:!?)]+$/, '');
    const trailingPunctLen = rawToken.length - trimmedToken.length;
    const cleanMentionWithAt = rawMentionWithAt.slice(0, rawMentionWithAt.length - trailingPunctLen);
    const mentionEnd = mentionStart + cleanMentionWithAt.length;

    const norm = normalizeMentionToken(trimmedToken);
    const matchedUser = norm ? byHandle.get(norm) ?? byUniqueFirstName.get(norm) : undefined;

    if (matchedUser) {
      if (mentionStart > lastIndex) {
        segments.push({ text: text.slice(lastIndex, mentionStart), isMention: false });
      }
      segments.push({
        text: cleanMentionWithAt,
        isMention: true,
        user: matchedUser,
      });
      lastIndex = mentionEnd;
    }
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), isMention: false });
  }

  return segments;
}
