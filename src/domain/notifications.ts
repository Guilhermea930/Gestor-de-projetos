import type { NotificationType, Project, User, UserNotification, WorkItem } from '../types/pm';
import { extractMentionedUsers } from './mentions';

export type NotificationTab = 'assignments' | 'mentions';

function makeNotificationId(prefix: 'asg' | 'mnt'): string {
  return `ntf-${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function clampSnippet(text: string | null | undefined, max = 260): string | null {
  if (!text) return null;
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  return cleaned.length > max ? `${cleaned.slice(0, max - 1)}…` : cleaned;
}

export function buildAssignmentNotification(params: {
  tenantId: string;
  actor: User;
  actorUid?: string | null;
  recipient: User;
  recipientUid?: string | null;
  item: Pick<WorkItem, 'id' | 'name' | 'projectId' | 'listId'>;
  project?: Pick<Project, 'id' | 'name'> | null;
  timestamp: string;
  nowMs?: number;
  id?: string;
}): UserNotification | null {
  const { tenantId, actor, actorUid, recipient, recipientUid, item, project, timestamp, nowMs, id } = params;
  if (!tenantId || recipient.status === 'inativo') return null;
  if (recipient.id === actor.id) return null;
  if (actorUid && recipientUid && actorUid === recipientUid) return null;

  const projectName = project?.name ?? 'Projeto';
  return {
    id: id ?? makeNotificationId('asg'),
    tenantId,
    recipientProfileId: recipient.id,
    recipientUid: recipientUid ?? recipient.uid ?? null,
    type: 'assignment',
    title: 'Nova atividade atribuída a você',
    message: `${actor.name} atribuiu "${item.name}" para você.`,
    projectId: item.projectId,
    projectName,
    listId: item.listId ?? null,
    itemId: item.id,
    itemName: item.name,
    actorProfileId: actor.id,
    actorUid: actorUid ?? actor.uid ?? null,
    actorName: actor.name,
    contextSnippet: null,
    read: false,
    createdAt: timestamp,
    createdAtMs: nowMs ?? Date.now(),
  };
}

export function buildMentionNotifications(params: {
  tenantId: string;
  actor: User;
  actorUid?: string | null;
  text: string;
  previousText?: string;
  users: User[];
  resolveUserUid?: (profileId: string) => string | null;
  item: Pick<WorkItem, 'id' | 'name' | 'projectId' | 'listId'>;
  project?: Pick<Project, 'id' | 'name'> | null;
  source: 'comment' | 'description' | 'history';
  timestamp: string;
  nowMs?: number;
}): UserNotification[] {
  const {
    tenantId,
    actor,
    actorUid,
    text,
    previousText,
    users,
    resolveUserUid,
    item,
    project,
    source,
    timestamp,
    nowMs,
  } = params;
  if (!tenantId || !text.trim()) return [];

  const mentionedNow = extractMentionedUsers(text, users);
  if (mentionedNow.length === 0) return [];

  const previouslyMentionedIds = previousText
    ? new Set(extractMentionedUsers(previousText, users).map((u) => u.id))
    : new Set<string>();

  const projectName = project?.name ?? 'Projeto';
  const snippet = clampSnippet(text, 280);
  const baseMs = nowMs ?? Date.now();
  const notifications: UserNotification[] = [];

  for (let i = 0; i < mentionedNow.length; i++) {
    const recipient = mentionedNow[i];
    if (recipient.status === 'inativo') continue;
    if (recipient.id === actor.id) continue;
    if (previouslyMentionedIds.has(recipient.id)) continue;

    const resolvedRecipientUid = recipient.uid ?? resolveUserUid?.(recipient.id) ?? null;
    if (actorUid && resolvedRecipientUid && actorUid === resolvedRecipientUid) continue;

    const whereLabel =
      source === 'comment'
        ? 'em um comentário de'
        : source === 'history'
          ? 'em uma movimentação de'
          : 'na descrição de';
    notifications.push({
      id: makeNotificationId('mnt'),
      tenantId,
      recipientProfileId: recipient.id,
      recipientUid: resolvedRecipientUid,
      type: 'mention',
      title: 'Você foi mencionado(a) em uma atividade',
      message: `${actor.name} mencionou você ${whereLabel} "${item.name}".`,
      projectId: item.projectId,
      projectName,
      listId: item.listId ?? null,
      itemId: item.id,
      itemName: item.name,
      actorProfileId: actor.id,
      actorUid: actorUid ?? actor.uid ?? null,
      actorName: actor.name,
      contextSnippet: snippet,
      read: false,
      createdAt: timestamp,
      createdAtMs: baseMs + i,
    });
  }

  return notifications;
}

export function isNotificationForUser(
  notification: UserNotification,
  user: Pick<User, 'id' | 'uid' | 'tenantId'>,
  authUid?: string | null
): boolean {
  if (user.tenantId && notification.tenantId !== user.tenantId) return false;
  if (notification.recipientProfileId === user.id) return true;
  const effectiveUid = authUid ?? user.uid ?? null;
  if (effectiveUid && notification.recipientUid === effectiveUid) return true;
  return false;
}

export function sortNotificationsNewestFirst(notifications: UserNotification[]): UserNotification[] {
  return [...notifications].sort((a, b) => {
    const msDiff = (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0);
    if (msDiff !== 0) return msDiff;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function filterNotificationsByTab(
  notifications: UserNotification[],
  tab: NotificationTab
): UserNotification[] {
  const expectedType: NotificationType = tab === 'mentions' ? 'mention' : 'assignment';
  return sortNotificationsNewestFirst(notifications.filter((n) => n.type === expectedType));
}

export function countUnreadNotifications(notifications: UserNotification[]): {
  total: number;
  assignments: number;
  mentions: number;
} {
  let assignments = 0;
  let mentions = 0;
  for (const n of notifications) {
    if (n.read) continue;
    if (n.type === 'mention') {
      mentions += 1;
    } else {
      assignments += 1;
    }
  }
  return {
    total: assignments + mentions,
    assignments,
    mentions,
  };
}
