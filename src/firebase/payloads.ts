import type {
  ActivityEntry,
  Attachment,
  BreakdownItem,
  DailyDigestConfig,
  DailyDigestDispatchLog,
  DependencyType,
  ListTemplate,
  ListType,
  PersonalDemand,
  PlanningReport,
  Project,
  ProjectPlanning,
  ProjectScheduleGovernance,
  TaskList,
  TaskTimeLog,
  Team,
  Tenant,
  User,
  UserNotification,
  WorkDependency,
  WorkItem,
  WorkItemComment,
  WorkItemImpediment,
  WorkItemRecurrence,
} from '../types/pm';
import {
  isSafePersistedAttachmentUrl,
  MAX_TOTAL_ATTACHMENT_URLS_CHARS,
} from '../domain/security';

// Constants synchronized verbatim with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  SLUG_PATTERN: /^[a-z0-9\-]+$/,
  EMAIL_MAX: 200,
  TENANT_NAME_MAX: 120,
  USER_NAME_MAX: 120,
  INITIALS_MAX: 4,
  TITLE_MAX: 120,
  PROJECT_NAME_MAX: 160,
  LIST_NAME_MAX: 160,
  WORK_ITEM_NAME_MAX: 240,
  SHORT_DESC_MAX: 1000,
  WORK_ITEM_DESC_MAX: 4000,
  SCOPE_DECL_MAX: 8000,
  DATE_MAX: 20,
  TIMESTAMP_MAX: 40,
  MEMBER_UIDS_MAX: 25,
  CHECKLIST_MAX: 50,
  BREAKDOWN_MAX: 50,
  ATTACHMENTS_MAX: 30,
  TIME_LOGS_MAX: 80,
  HISTORY_MAX: 200,
  COMMENTS_MAX: 150,
  IMPEDIMENTS_MAX: 50,
  BLOCKERS_MAX: 30,
  STAGE_WEIGHT_MAX: 1000,
  TEMPLATE_ITEMS_MAX: 100,
  PLANNING_ARRAY_MAX: 50,
  REVISIONS_MAX: 100,
  MENTIONS_MAX: 25,
  NOTIFICATION_TITLE_MAX: 160,
  NOTIFICATION_MESSAGE_MAX: 500,
  NOTIFICATION_SNIPPET_MAX: 400,
} as const;

export function sanitizeOptionalIsoDate(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (
    probe.getUTCFullYear() !== y ||
    probe.getUTCMonth() + 1 !== m ||
    probe.getUTCDate() !== d
  ) {
    return null;
  }
  return trimmed;
}

export function normalizeDependencyType(raw: unknown): DependencyType {
  return raw === 'SS' || raw === 'FF' || raw === 'SF' || raw === 'FS' ? raw : 'FS';
}

export function sanitizeDependenciesForFirestore(
  deps?: WorkDependency[],
  blockedByIds?: string[]
): { dependencies: WorkDependency[]; blockedByIds: string[] } {
  const seen = new Set<string>();
  const cleanDeps: WorkDependency[] = [];

  for (const dep of deps ?? []) {
    if (!dep || typeof dep.itemId !== 'string' || !dep.itemId.trim()) continue;
    const itemId = sanitizeId(dep.itemId);
    if (seen.has(itemId)) continue;
    seen.add(itemId);
    cleanDeps.push({ itemId, type: normalizeDependencyType(dep.type) });
    if (cleanDeps.length >= BLUEPRINT_LIMITS.BLOCKERS_MAX) break;
  }

  for (const bid of blockedByIds ?? []) {
    if (typeof bid !== 'string' || !bid.trim()) continue;
    const itemId = sanitizeId(bid);
    if (seen.has(itemId)) continue;
    seen.add(itemId);
    cleanDeps.push({ itemId, type: 'FS' });
    if (cleanDeps.length >= BLUEPRINT_LIMITS.BLOCKERS_MAX) break;
  }

  return {
    dependencies: cleanDeps,
    blockedByIds: cleanDeps.map((d) => d.itemId),
  };
}

export function sanitizeBreakdownItemsForFirestore(items?: BreakdownItem[]): BreakdownItem[] {
  return (items ?? []).slice(0, BLUEPRINT_LIMITS.BREAKDOWN_MAX).map((sub, idx) => {
    const numWeight = Number(sub.weight);
    const weight =
      Number.isFinite(numWeight) && numWeight > 0
        ? Math.min(BLUEPRINT_LIMITS.STAGE_WEIGHT_MAX, Math.round(numWeight * 100) / 100)
        : 1;
    const base: BreakdownItem = {
      id: sanitizeId(sub.id || `brk-${idx + 1}`, `brk-${idx + 1}`),
      title: clampNonEmpty(sub.title, 200, 'Subação'),
      weight,
      completed: Boolean(sub.completed),
    };
    if (sub.allocatedType === 'internal' && typeof sub.allocatedUserId === 'string' && sub.allocatedUserId.trim()) {
      base.allocatedType = 'internal';
      base.allocatedUserId = sanitizeId(sub.allocatedUserId);
    } else if (
      sub.allocatedType === 'external' &&
      typeof sub.allocatedExternalName === 'string' &&
      sub.allocatedExternalName.trim()
    ) {
      base.allocatedType = 'external';
      base.allocatedExternalName = sub.allocatedExternalName.trim().slice(0, 120);
    }
    return base;
  });
}

export function sanitizeCommentsForFirestore(comments?: WorkItemComment[]): WorkItemComment[] {
  return (comments ?? []).slice(0, BLUEPRINT_LIMITS.COMMENTS_MAX).map((c, idx) => ({
    id: sanitizeId(c.id || `cmt-${idx + 1}`, `cmt-${idx + 1}`),
    timestamp: clampNonEmpty(c.timestamp, 32, ''),
    actorId: sanitizeId(c.actorId, 'system'),
    actorName: clampNonEmpty(c.actorName, BLUEPRINT_LIMITS.USER_NAME_MAX, 'Usuário'),
    text: clampNonEmpty(c.text, 1500, '-'),
  }));
}

export function sanitizeImpedimentsForFirestore(
  impediments?: WorkItemImpediment[]
): WorkItemImpediment[] {
  return (impediments ?? []).slice(0, BLUEPRINT_LIMITS.IMPEDIMENTS_MAX).map((imp, idx) => {
    const base: WorkItemImpediment = {
      id: sanitizeId(imp.id || `imp-${idx + 1}`, `imp-${idx + 1}`),
      description: clampNonEmpty(imp.description, 1000, 'Entrave'),
      resolved: Boolean(imp.resolved),
      createdAt: clampNonEmpty(imp.createdAt, 32, ''),
      createdById: sanitizeId(imp.createdById, 'system'),
      createdByName: clampNonEmpty(imp.createdByName, BLUEPRINT_LIMITS.USER_NAME_MAX, 'Usuário'),
    };
    if (
      imp.partyType === 'internal' &&
      typeof imp.partyUserId === 'string' &&
      imp.partyUserId.trim()
    ) {
      base.partyType = 'internal';
      base.partyUserId = sanitizeId(imp.partyUserId);
    } else if (
      imp.partyType === 'external' &&
      typeof imp.partyExternalName === 'string' &&
      imp.partyExternalName.trim()
    ) {
      base.partyType = 'external';
      base.partyExternalName = imp.partyExternalName.trim().slice(0, 120);
    }
    if (typeof imp.updatedAt === 'string' && imp.updatedAt.trim()) {
      base.updatedAt = imp.updatedAt.trim().slice(0, 32);
    }
    if (base.resolved) {
      if (typeof imp.resolvedAt === 'string' && imp.resolvedAt.trim()) {
        base.resolvedAt = imp.resolvedAt.trim().slice(0, 32);
      }
      if (typeof imp.resolvedByName === 'string' && imp.resolvedByName.trim()) {
        base.resolvedByName = imp.resolvedByName.trim().slice(0, BLUEPRINT_LIMITS.USER_NAME_MAX);
      }
    }
    return base;
  });
}

export function sanitizeRecurrenceForFirestore(
  rec: WorkItemRecurrence | null | undefined
): WorkItemRecurrence | null {
  if (!rec) return null;
  if (
    rec.frequency !== 'semanal' &&
    rec.frequency !== 'quinzenal' &&
    rec.frequency !== 'mensal'
  ) {
    return null;
  }
  const rawOcc = Number(rec.occurrenceNumber);
  const occurrenceNumber =
    Number.isFinite(rawOcc) && rawOcc >= 1
      ? Math.min(10000, Math.floor(rawOcc))
      : 1;
  return {
    frequency: rec.frequency,
    lastSpawnedItemId: rec.lastSpawnedItemId ? sanitizeId(rec.lastSpawnedItemId) : null,
    originItemId: rec.originItemId ? sanitizeId(rec.originItemId) : null,
    occurrenceNumber,
  };
}

export function resolveListTypeForPayload(list: Pick<TaskList, 'listType' | 'versioned'>): ListType {
  if (
    list.listType === 'cronograma' ||
    list.listType === 'tarefas_adicionais' ||
    list.listType === 'acoes_extras'
  ) {
    return list.listType;
  }
  return list.versioned === false ? 'tarefas_adicionais' : 'cronograma';
}

export function sanitizeId(raw: string, fallback = 'id-item'): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, BLUEPRINT_LIMITS.ID_MAX);
  return cleaned.length > 0 && BLUEPRINT_LIMITS.ID_PATTERN.test(cleaned) ? cleaned : fallback;
}

export function sanitizeSlug(raw: string, fallback = 'tenant'): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, BLUEPRINT_LIMITS.TENANT_NAME_MAX);
  return cleaned.length >= 2 && BLUEPRINT_LIMITS.SLUG_PATTERN.test(cleaned) ? cleaned : fallback;
}

export function clampText(raw: string | null | undefined, maxLen: number): string {
  return (raw ?? '').slice(0, maxLen);
}

export function clampNonEmpty(raw: string | null | undefined, maxLen: number, fallback: string): string {
  const trimmed = (raw ?? '').trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

export function sanitizeMemberUids(uids: string[]): string[] {
  return Array.from(new Set(uids.filter((u) => BLUEPRINT_LIMITS.ID_PATTERN.test(u)))).slice(
    0,
    BLUEPRINT_LIMITS.MEMBER_UIDS_MAX
  );
}

export function resolveDocumentAccessUids(params: {
  ownerUid?: string | null;
  creatorUid?: string | null;
  memberUids?: string[];
  cachedOwnerUid?: string | null;
  cachedMemberUids?: string[];
}): { ownerUid: string; memberUids: string[] } {
  const cleanCreator =
    params.creatorUid && BLUEPRINT_LIMITS.ID_PATTERN.test(params.creatorUid.trim())
      ? sanitizeId(params.creatorUid)
      : null;
  const rawPassedOwner =
    params.ownerUid && params.ownerUid.trim() && params.ownerUid.trim() !== 'system'
      ? params.ownerUid.trim()
      : null;
  const rawCachedOwner =
    params.cachedOwnerUid && params.cachedOwnerUid.trim() && params.cachedOwnerUid.trim() !== 'system'
      ? params.cachedOwnerUid.trim()
      : null;

  const resolvedOwnerUid = sanitizeId(
    rawPassedOwner ?? rawCachedOwner ?? cleanCreator ?? 'system',
    cleanCreator ?? 'system'
  );

  const resolvedMemberUids = sanitizeMemberUids([
    ...(resolvedOwnerUid !== 'system' ? [resolvedOwnerUid] : []),
    ...(cleanCreator ? [cleanCreator] : []),
    ...(params.memberUids ?? []),
    ...(params.cachedMemberUids ?? []),
  ]);

  return {
    ownerUid: resolvedOwnerUid,
    memberUids: resolvedMemberUids,
  };
}

export function sanitizeAttachmentsForFirestore(attachments: Attachment[]): Attachment[] {
  let totalUrlChars = 0;
  return attachments.slice(0, BLUEPRINT_LIMITS.ATTACHMENTS_MAX).map((att) => {
    const candidate = att.url?.trim();
    const canKeep =
      Boolean(candidate) &&
      isSafePersistedAttachmentUrl(candidate) &&
      totalUrlChars + (candidate?.length ?? 0) <= MAX_TOTAL_ATTACHMENT_URLS_CHARS;
    const safeUrl = canKeep ? candidate : undefined;
    if (safeUrl) {
      totalUrlChars += safeUrl.length;
    }
    const base: Attachment = {
      id: sanitizeId(att.id, 'att-1'),
      name: clampNonEmpty(att.name, 200, 'anexo'),
      fileType: clampNonEmpty(att.fileType, 20, 'FILE'),
      sizeLabel: clampNonEmpty(att.sizeLabel, 40, '0 KB'),
      uploadedAt: clampNonEmpty(att.uploadedAt, BLUEPRINT_LIMITS.TIMESTAMP_MAX, ''),
      uploadedBy: clampNonEmpty(att.uploadedBy, BLUEPRINT_LIMITS.USER_NAME_MAX, 'Usuário'),
    };
    if (safeUrl) base.url = safeUrl;
    return base;
  });
}

export function sanitizeTimeLogsForFirestore(timeLogs: TaskTimeLog[]): TaskTimeLog[] {
  return timeLogs.slice(0, BLUEPRINT_LIMITS.TIME_LOGS_MAX).map((log) => ({
    id: sanitizeId(log.id, 'tl-1'),
    userId: sanitizeId(log.userId, 'u-1'),
    userName: clampNonEmpty(log.userName, BLUEPRINT_LIMITS.USER_NAME_MAX, 'Colaborador'),
    accumulatedSeconds: Math.max(0, Math.min(315360000, Math.round(Number(log.accumulatedSeconds) || 0))),
    status:
      log.status === 'running' || log.status === 'paused' || log.status === 'finalized'
        ? log.status
        : 'paused',
    activeStartedAtMs:
      typeof log.activeStartedAtMs === 'number' && Number.isFinite(log.activeStartedAtMs)
        ? Math.round(log.activeStartedAtMs)
        : null,
    startedAt: clampNonEmpty(log.startedAt, BLUEPRINT_LIMITS.TIMESTAMP_MAX, ''),
    updatedAt: clampNonEmpty(log.updatedAt, BLUEPRINT_LIMITS.TIMESTAMP_MAX, ''),
    endedAt: log.endedAt ? clampText(log.endedAt, BLUEPRINT_LIMITS.TIMESTAMP_MAX) : null,
  }));
}

export function sanitizePlanningReportsForFirestore(reports: PlanningReport[]): PlanningReport[] {
  let totalUrlChars = 0;
  return reports.slice(0, BLUEPRINT_LIMITS.PLANNING_ARRAY_MAX).map((rep) => {
    const candidate = rep.url?.trim();
    const canKeep =
      Boolean(candidate) &&
      isSafePersistedAttachmentUrl(candidate) &&
      totalUrlChars + (candidate?.length ?? 0) <= MAX_TOTAL_ATTACHMENT_URLS_CHARS;
    const safeUrl = canKeep ? candidate : undefined;
    if (safeUrl) {
      totalUrlChars += safeUrl.length;
    }
    const out: PlanningReport = {
      id: sanitizeId(rep.id, 'rep-1'),
      name: clampNonEmpty(rep.name, 200, 'Relatório'),
      kind: rep.kind === 'anexado' ? 'anexado' : 'gerado',
      fileType: clampNonEmpty(rep.fileType, 20, 'MD'),
      sizeLabel: clampNonEmpty(rep.sizeLabel, 40, '1 KB'),
      createdAt: clampNonEmpty(rep.createdAt, BLUEPRINT_LIMITS.TIMESTAMP_MAX, ''),
      createdBy: clampNonEmpty(rep.createdBy, BLUEPRINT_LIMITS.USER_NAME_MAX, 'Usuário'),
    };
    if (rep.content !== undefined) {
      out.content = clampText(rep.content, 20000);
    }
    if (safeUrl) {
      out.url = safeUrl;
    }
    return out;
  });
}

export function makeInviteDocId(email: string): string {
  const normalized = email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .slice(0, 110);
  return `inv_${normalized || 'user'}`;
}

export function sanitizeEffortConfigForFirestore(
  raw?: Partial<Tenant['effortConfig']> | null
): NonNullable<Tenant['effortConfig']> {
  const clamp = (val: unknown, fallback: number, min: number, max: number) => {
    const n = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(n) || n < min) return fallback;
    return Math.round(Math.min(max, n) * 100) / 100;
  };
  const dailyWorkHours = clamp(raw?.dailyWorkHours, 8, 1, 24);
  const idealMinHours = clamp(raw?.idealMinHours, 4, 0, dailyWorkHours);
  const rawMax = clamp(raw?.idealMaxHours, 6, 0, dailyWorkHours);
  const idealMaxHours = Math.max(idealMinHours, Math.min(dailyWorkHours, rawMax));
  return {
    PP: clamp(raw?.PP, 1, 0.25, 500),
    P: clamp(raw?.P, 2, 0.25, 500),
    M: clamp(raw?.M, 4, 0.25, 500),
    G: clamp(raw?.G, 8, 0.25, 500),
    GG: clamp(raw?.GG, 16, 0.25, 500),
    dailyWorkHours,
    idealMinHours,
    idealMaxHours,
  };
}

export function sanitizeEffortSizeForFirestore(
  raw?: WorkItem['effortSize']
): WorkItem['effortSize'] {
  if (
    raw === 'PP' ||
    raw === 'P' ||
    raw === 'M' ||
    raw === 'G' ||
    raw === 'GG' ||
    raw === 'manual'
  ) {
    return raw;
  }
  return null;
}

export function sanitizeEstimatedHoursForFirestore(raw?: number | null): number | null {
  if (raw === null || raw === undefined) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(Math.min(2000, n) * 100) / 100;
}

export function serializeTenant(tenant: Tenant, ownerUid: string, memberUids: string[]) {
  return {
    id: sanitizeId(tenant.id),
    name: clampNonEmpty(tenant.name, BLUEPRINT_LIMITS.TENANT_NAME_MAX, 'Organização'),
    slug: sanitizeSlug(tenant.slug, sanitizeId(tenant.id)),
    expiresAt: tenant.expiresAt ? clampText(tenant.expiresAt, 10) : null,
    maxOperationUsers: Math.max(1, Math.min(1000, Math.floor(tenant.maxOperationUsers || 1))),
    maxViewerUsers: Math.max(0, Math.min(1000, Math.floor(tenant.maxViewerUsers || 0))),
    manuallyDisabled: Boolean(tenant.manuallyDisabled),
    ...(tenant.effortConfig
      ? { effortConfig: sanitizeEffortConfigForFirestore(tenant.effortConfig) }
      : {}),
    ownerUid: sanitizeId(ownerUid),
    memberUids: sanitizeMemberUids([ownerUid, ...memberUids]),
  };
}

export function serializeTenantProfile(
  user: User,
  tenantId: string,
  ownerUid: string,
  memberUids: string[],
  boundUid?: string | null
) {
  return {
    id: sanitizeId(user.id),
    tenantId: sanitizeId(tenantId),
    uid: boundUid ? sanitizeId(boundUid) : null,
    name: clampNonEmpty(user.name, BLUEPRINT_LIMITS.USER_NAME_MAX, 'Usuário'),
    initials: clampNonEmpty(user.initials, BLUEPRINT_LIMITS.INITIALS_MAX, 'US'),
    role: user.role === 'superadmin' ? 'gestor' : user.role,
    title: clampText(user.title, BLUEPRINT_LIMITS.TITLE_MAX),
    status:
      user.status === 'inativo'
        ? ('inativo' as const)
        : user.status === 'convidado'
          ? ('convidado' as const)
          : ('ativo' as const),
    invitedAt: user.invitedAt ? clampText(user.invitedAt, BLUEPRINT_LIMITS.DATE_MAX) : null,
    ownerUid: sanitizeId(ownerUid),
    memberUids: sanitizeMemberUids([ownerUid, ...memberUids]),
  };
}

export function serializeTeam(team: Team, ownerUid: string, memberUids: string[]) {
  return {
    id: sanitizeId(team.id),
    tenantId: sanitizeId(team.tenantId),
    name: clampNonEmpty(team.name, BLUEPRINT_LIMITS.USER_NAME_MAX, 'Equipe'),
    code: clampNonEmpty(team.code, BLUEPRINT_LIMITS.INITIALS_MAX, 'E'),
    color: clampNonEmpty(team.color, 20, '#2563EB'),
    memberIds: team.memberIds.map((id) => sanitizeId(id)).slice(0, BLUEPRINT_LIMITS.MEMBER_UIDS_MAX),
    ownerUid: sanitizeId(ownerUid),
    memberUids: sanitizeMemberUids([ownerUid, ...memberUids]),
  };
}

export function serializeProject(project: Project, ownerUid: string, memberUids: string[]) {
  return {
    id: sanitizeId(project.id),
    tenantId: sanitizeId(project.tenantId),
    teamId: sanitizeId(project.teamId),
    name: clampNonEmpty(project.name, BLUEPRINT_LIMITS.PROJECT_NAME_MAX, 'Projeto'),
    description: clampText(project.description, BLUEPRINT_LIMITS.SHORT_DESC_MAX),
    memberIds: project.memberIds.map((id) => sanitizeId(id)).slice(0, BLUEPRINT_LIMITS.MEMBER_UIDS_MAX),
    associatedUids: sanitizeMemberUids(project.associatedUids ?? []),
    responsibleOperatorIds: Array.from(
      new Set(
        (project.responsibleOperatorIds ?? [])
          .filter((id) => typeof id === 'string' && id.trim().length > 0)
          .map((id) => sanitizeId(id))
      )
    ).slice(0, BLUEPRINT_LIMITS.MEMBER_UIDS_MAX),
    responsibleUids: sanitizeMemberUids(project.responsibleUids ?? []),
    createdDate: clampNonEmpty(project.createdAt, BLUEPRINT_LIMITS.DATE_MAX, '2026-11-26'),
    ownerUid: sanitizeId(ownerUid),
    memberUids: sanitizeMemberUids([ownerUid, ...memberUids]),
  };
}

export function serializeTaskList(list: TaskList, ownerUid: string, memberUids: string[]) {
  const listType = resolveListTypeForPayload(list);
  const archived = Boolean(list.archived);
  return {
    id: sanitizeId(list.id),
    tenantId: sanitizeId(list.tenantId),
    projectId: sanitizeId(list.projectId),
    name: clampNonEmpty(list.name, BLUEPRINT_LIMITS.LIST_NAME_MAX, 'Lista'),
    description: clampText(list.description, BLUEPRINT_LIMITS.SHORT_DESC_MAX),
    order: Math.max(0, Math.min(10000, Number(list.order) || 0)),
    listType,
    versioned: listType === 'cronograma',
    archived,
    archivedAt: archived && list.archivedAt ? clampText(list.archivedAt, 40) : null,
    archivedBy: archived && list.archivedBy ? clampText(list.archivedBy, BLUEPRINT_LIMITS.USER_NAME_MAX) : null,
    ownerUid: sanitizeId(ownerUid),
    memberUids: sanitizeMemberUids([ownerUid, ...memberUids]),
  };
}

export function serializeWorkItem(
  item: WorkItem,
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  const rawWeight = Number(item.weight);
  const weight =
    item.itemType === 'etapa' && Number.isFinite(rawWeight) && rawWeight > 0
      ? Math.min(BLUEPRINT_LIMITS.STAGE_WEIGHT_MAX, Math.round(rawWeight * 100) / 100)
      : 1;
  const syncedDeps = sanitizeDependenciesForFirestore(item.dependencies, item.blockedByIds);

  return {
    id: sanitizeId(item.id),
    tenantId: sanitizeId(item.tenantId ?? tenantId),
    listId: sanitizeId(item.listId),
    projectId: sanitizeId(item.projectId),
    parentId: item.parentId ? sanitizeId(item.parentId) : null,
    itemType: item.itemType,
    name: clampNonEmpty(item.name, BLUEPRINT_LIMITS.WORK_ITEM_NAME_MAX, 'Atividade'),
    weight,
    startDate: sanitizeOptionalIsoDate(item.startDate),
    dueDate: sanitizeOptionalIsoDate(item.dueDate),
    completedDate: sanitizeOptionalIsoDate(item.completedDate),
    assigneeId: item.assigneeId ? sanitizeId(item.assigneeId) : null,
    description: clampText(item.description, BLUEPRINT_LIMITS.WORK_ITEM_DESC_MAX),
    checklist: (item.checklist ?? []).slice(0, BLUEPRINT_LIMITS.CHECKLIST_MAX).map((c) => ({
      id: sanitizeId(c.id, 'chk-1'),
      title: clampNonEmpty(c.title, 200, 'Item'),
      completed: Boolean(c.completed),
    })),
    breakdownEnabled: Boolean(item.breakdownEnabled),
    breakdownItems: sanitizeBreakdownItemsForFirestore(item.breakdownItems),
    priority: item.priority,
    status: item.status,
    completed: Boolean(item.completed),
    attachments: sanitizeAttachmentsForFirestore(item.attachments ?? []),
    timeLogs: sanitizeTimeLogsForFirestore(item.timeLogs ?? []),
    history: (item.history ?? []).slice(0, BLUEPRINT_LIMITS.HISTORY_MAX).map((h) => ({
      id: sanitizeId(h.id, 'act-1'),
      timestamp: clampNonEmpty(h.timestamp, 32, ''),
      actorId: sanitizeId(h.actorId, 'system'),
      actorName: clampNonEmpty(h.actorName, BLUEPRINT_LIMITS.USER_NAME_MAX, 'Usuário'),
      action: clampNonEmpty(h.action, 120, 'Atualização'),
      detail: clampNonEmpty(h.detail, 1000, '-'),
    })),
    comments: sanitizeCommentsForFirestore(item.comments),
    impediments: sanitizeImpedimentsForFirestore(item.impediments),
    order: Math.max(0, Math.min(100000, Number(item.order) || 0)),
    effortSize: sanitizeEffortSizeForFirestore(item.effortSize),
    estimatedHours: sanitizeEstimatedHoursForFirestore(item.estimatedHours),
    blockedByIds: syncedDeps.blockedByIds,
    dependencies: syncedDeps.dependencies,
    recurrence: sanitizeRecurrenceForFirestore(item.recurrence),
    mentionedProfileIds: sanitizeMemberUids(item.mentionedProfileIds ?? []).slice(
      0,
      BLUEPRINT_LIMITS.MENTIONS_MAX
    ),
    mentionedUids: sanitizeMemberUids(item.mentionedUids ?? []).slice(
      0,
      BLUEPRINT_LIMITS.MENTIONS_MAX
    ),
    ownerUid: sanitizeId(ownerUid),
    memberUids: sanitizeMemberUids([ownerUid, ...memberUids]),
  };
}

const OPTIONAL_EMPTY_WORK_ITEM_KEYS = new Set([
  'parentId',
  'startDate',
  'dueDate',
  'completedDate',
  'assigneeId',
  'breakdownEnabled',
  'breakdownItems',
  'timeLogs',
  'comments',
  'impediments',
  'effortSize',
  'estimatedHours',
  'blockedByIds',
  'dependencies',
  'recurrence',
  'mentionedProfileIds',
  'mentionedUids',
]);

/**
 * Strips empty/null optional keys when creating a new WorkItem document so
 * Firestore rules evaluate fewer keys and documents stay lean.
 */
export function compactWorkItemForCreate(
  serialized: ReturnType<typeof serializeWorkItem>
): Record<string, unknown> {
  const compact: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(serialized)) {
    if (OPTIONAL_EMPTY_WORK_ITEM_KEYS.has(key)) {
      if (value === null || value === undefined || value === false) continue;
      if (Array.isArray(value) && value.length === 0) continue;
    }
    compact[key] = value;
  }
  return compact;
}

export function serializeListTemplate(
  tpl: ListTemplate,
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  return {
    id: sanitizeId(tpl.id),
    tenantId: sanitizeId(tpl.tenantId ?? tenantId),
    name: clampNonEmpty(tpl.name, BLUEPRINT_LIMITS.LIST_NAME_MAX, 'Modelo'),
    category: clampText(tpl.category, 80),
    description: clampText(tpl.description, BLUEPRINT_LIMITS.SHORT_DESC_MAX),
    updatedDate: clampNonEmpty(tpl.updatedAt, BLUEPRINT_LIMITS.DATE_MAX, '2026-11-26'),
    createdBy: clampText(tpl.createdBy, BLUEPRINT_LIMITS.USER_NAME_MAX),
    items: (tpl.items ?? []).slice(0, BLUEPRINT_LIMITS.TEMPLATE_ITEMS_MAX),
    ownerUid: sanitizeId(ownerUid),
    memberUids: sanitizeMemberUids([ownerUid, ...memberUids]),
  };
}

export function serializeProjectPlanning(
  planning: ProjectPlanning,
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  return {
    projectId: sanitizeId(planning.projectId),
    tenantId: sanitizeId(tenantId),
    escopoDeclaracao: clampText(planning.escopoDeclaracao, BLUEPRINT_LIMITS.SCOPE_DECL_MAX),
    escopoEntregaveis: (planning.escopoEntregaveis ?? []).slice(0, BLUEPRINT_LIMITS.PLANNING_ARRAY_MAX),
    escopoExclusoes: (planning.escopoExclusoes ?? []).slice(0, BLUEPRINT_LIMITS.PLANNING_ARRAY_MAX),
    pessoas: (planning.pessoas ?? []).slice(0, BLUEPRINT_LIMITS.PLANNING_ARRAY_MAX),
    premissas: (planning.premissas ?? []).slice(0, BLUEPRINT_LIMITS.PLANNING_ARRAY_MAX),
    restricoes: (planning.restricoes ?? []).slice(0, BLUEPRINT_LIMITS.PLANNING_ARRAY_MAX),
    riscos: (planning.riscos ?? []).slice(0, BLUEPRINT_LIMITS.PLANNING_ARRAY_MAX),
    comunicacao: (planning.comunicacao ?? []).slice(0, BLUEPRINT_LIMITS.PLANNING_ARRAY_MAX),
    qualidade: (planning.qualidade ?? []).slice(0, BLUEPRINT_LIMITS.PLANNING_ARRAY_MAX),
    relatorios: sanitizePlanningReportsForFirestore(planning.relatorios ?? []),
    reportReminderEnabled: Boolean(planning.reportReminderEnabled),
    reportReminderDay: Math.max(1, Math.min(31, Math.floor(planning.reportReminderDay || 30))),
    reportLastSentMonth: planning.reportLastSentMonth
      ? clampText(planning.reportLastSentMonth, 10)
      : null,
    reportLastSentAt: planning.reportLastSentAt
      ? clampText(planning.reportLastSentAt, BLUEPRINT_LIMITS.TIMESTAMP_MAX)
      : null,
    reportLastSentBy: planning.reportLastSentBy
      ? clampText(planning.reportLastSentBy, BLUEPRINT_LIMITS.USER_NAME_MAX)
      : null,
    ownerUid: sanitizeId(ownerUid),
    memberUids: sanitizeMemberUids([ownerUid, ...memberUids]),
  };
}

export function serializeScheduleGovernance(
  gov: ProjectScheduleGovernance,
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  return {
    projectId: sanitizeId(gov.projectId),
    tenantId: sanitizeId(tenantId),
    status: gov.status,
    version: Math.max(0, Math.min(10000, Math.floor(gov.version || 0))),
    publishedAt: gov.publishedAt ? clampText(gov.publishedAt, BLUEPRINT_LIMITS.TIMESTAMP_MAX) : null,
    publishedBy: gov.publishedBy ? clampText(gov.publishedBy, BLUEPRINT_LIMITS.USER_NAME_MAX) : null,
    revisions: (gov.revisions ?? []).slice(0, BLUEPRINT_LIMITS.REVISIONS_MAX),
    ownerUid: sanitizeId(ownerUid),
    memberUids: sanitizeMemberUids([ownerUid, ...memberUids]),
  };
}

export function serializeActivityEntry(
  entry: ActivityEntry,
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  return {
    id: sanitizeId(entry.id),
    tenantId: sanitizeId(entry.tenantId ?? tenantId),
    timestamp: clampNonEmpty(entry.timestamp, 32, ''),
    actorId: sanitizeId(entry.actorId, 'system'),
    actorName: clampNonEmpty(entry.actorName, BLUEPRINT_LIMITS.USER_NAME_MAX, 'Usuário'),
    action: clampNonEmpty(entry.action, 120, 'Ação'),
    detail: clampNonEmpty(entry.detail, BLUEPRINT_LIMITS.SHORT_DESC_MAX, '-'),
    projectId: entry.projectId ? sanitizeId(entry.projectId) : null,
    itemId: entry.itemId ? sanitizeId(entry.itemId) : null,
    ownerUid: sanitizeId(ownerUid),
    memberUids: sanitizeMemberUids([ownerUid, ...memberUids]),
  };
}

export function serializeDailyDigestConfig(
  cfg: DailyDigestConfig,
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  const cleanSendTime = /^([01]\d|2[0-3]):[0-5]\d$/.test((cfg.sendTime ?? '').trim())
    ? cfg.sendTime.trim()
    : '08:00';
  return {
    id: sanitizeId(cfg.id || cfg.profileId),
    tenantId: sanitizeId(cfg.tenantId || tenantId),
    profileId: sanitizeId(cfg.profileId),
    recipientUid: cfg.recipientUid ? sanitizeId(cfg.recipientUid) : null,
    recipientName: clampNonEmpty(cfg.recipientName, BLUEPRINT_LIMITS.USER_NAME_MAX, 'Usuário'),
    enabled: Boolean(cfg.enabled),
    sendTime: cleanSendTime,
    timezone: clampNonEmpty(cfg.timezone, 64, 'America/Sao_Paulo'),
    includeCompleted: Boolean(cfg.includeCompleted),
    includeNoDueDate: Boolean(cfg.includeNoDueDate),
    lastSentDate: cfg.lastSentDate ? clampText(cfg.lastSentDate, 10) : null,
    lastSentAt: cfg.lastSentAt ? clampText(cfg.lastSentAt, BLUEPRINT_LIMITS.TIMESTAMP_MAX) : null,
    lastStatus: cfg.lastStatus,
    lastError: cfg.lastError ? clampText(cfg.lastError, 300) : null,
    lastTaskCount: Math.max(0, Math.min(5000, Math.floor(cfg.lastTaskCount || 0))),
    ownerUid: sanitizeId(ownerUid),
    memberUids: sanitizeMemberUids([ownerUid, ...memberUids]),
  };
}

export function serializeDailyDigestLog(
  log: DailyDigestDispatchLog,
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  const cleanReportDate =
    typeof log.reportDate === 'string' && log.reportDate.trim().length === 10
      ? log.reportDate.trim()
      : new Date().toISOString().slice(0, 10);
  return {
    id: sanitizeId(log.id),
    tenantId: sanitizeId(log.tenantId || tenantId),
    profileId: sanitizeId(log.profileId),
    recipientName: clampNonEmpty(log.recipientName, BLUEPRINT_LIMITS.USER_NAME_MAX, 'Usuário'),
    triggerMode: log.triggerMode === 'automatico' ? ('automatico' as const) : ('manual' as const),
    reportDate: cleanReportDate,
    taskCount: Math.max(0, Math.min(5000, Math.floor(log.taskCount || 0))),
    status: log.status,
    error: log.error ? clampText(log.error, 300) : null,
    sentAt: clampNonEmpty(log.sentAt, BLUEPRINT_LIMITS.TIMESTAMP_MAX, new Date().toISOString()),
    ownerUid: sanitizeId(ownerUid),
    memberUids: sanitizeMemberUids([ownerUid, ...memberUids]),
  };
}

export function serializePersonalDemand(
  demand: PersonalDemand,
  tenantId: string,
  gestorUids: string[]
) {
  const cleanOwnerUid = sanitizeId(demand.ownerUid);
  return {
    id: sanitizeId(demand.id),
    tenantId: sanitizeId(demand.tenantId || tenantId),
    ownerProfileId: sanitizeId(demand.ownerProfileId),
    ownerUid: cleanOwnerUid,
    ownerName: clampNonEmpty(demand.ownerName, BLUEPRINT_LIMITS.USER_NAME_MAX, 'Colaborador'),
    title: clampNonEmpty(demand.title, BLUEPRINT_LIMITS.WORK_ITEM_NAME_MAX, 'Demanda'),
    completed: Boolean(demand.completed),
    completedDate: sanitizeOptionalIsoDate(demand.completedDate),
    order: Math.max(0, Math.min(100000, Math.round(Number(demand.order) || 0))),
    createdDate: clampNonEmpty(demand.createdAt, BLUEPRINT_LIMITS.DATE_MAX, '2026-12-01'),
    gestorUids: sanitizeMemberUids(gestorUids),
  };
}

export function serializeUserNotification(
  notification: UserNotification,
  tenantId: string,
  ownerUid: string
) {
  const cleanOwnerUid = sanitizeId(ownerUid);
  const cleanActorUid = sanitizeId(notification.actorUid || ownerUid);
  return {
    id: sanitizeId(notification.id),
    tenantId: sanitizeId(notification.tenantId || tenantId),
    recipientProfileId: sanitizeId(notification.recipientProfileId),
    recipientUid: notification.recipientUid ? sanitizeId(notification.recipientUid) : null,
    type: notification.type === 'mention' ? ('mention' as const) : ('assignment' as const),
    title: clampNonEmpty(
      notification.title,
      BLUEPRINT_LIMITS.NOTIFICATION_TITLE_MAX,
      'Nova notificação'
    ),
    message: clampNonEmpty(
      notification.message,
      BLUEPRINT_LIMITS.NOTIFICATION_MESSAGE_MAX,
      'Você recebeu uma atualização.'
    ),
    projectId: sanitizeId(notification.projectId),
    projectName: clampNonEmpty(
      notification.projectName,
      BLUEPRINT_LIMITS.PROJECT_NAME_MAX,
      'Projeto'
    ),
    listId: notification.listId ? sanitizeId(notification.listId) : null,
    itemId: sanitizeId(notification.itemId),
    itemName: clampNonEmpty(
      notification.itemName,
      BLUEPRINT_LIMITS.WORK_ITEM_NAME_MAX,
      'Atividade'
    ),
    actorProfileId: sanitizeId(notification.actorProfileId),
    actorUid: cleanActorUid,
    actorName: clampNonEmpty(
      notification.actorName,
      BLUEPRINT_LIMITS.USER_NAME_MAX,
      'Colaborador'
    ),
    contextSnippet: notification.contextSnippet
      ? clampText(notification.contextSnippet, BLUEPRINT_LIMITS.NOTIFICATION_SNIPPET_MAX)
      : null,
    read: Boolean(notification.read),
    createdDate: clampNonEmpty(
      notification.createdAt,
      BLUEPRINT_LIMITS.TIMESTAMP_MAX,
      '2026-12-11 09:00'
    ),
    createdAtMs: Math.max(0, Math.floor(Number(notification.createdAtMs) || Date.now())),
    ownerUid: cleanOwnerUid,
  };
}

