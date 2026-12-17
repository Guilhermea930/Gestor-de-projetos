import type {
  ProjectScheduleGovernance,
  ScheduleRevision,
  User,
  WorkItem,
} from '../types/pm';

export function createInitialScheduleGovernance(
  projectId: string
): ProjectScheduleGovernance {
  return {
    projectId,
    status: 'em_planejamento',
    version: 0,
    publishedAt: null,
    publishedBy: null,
    revisions: [],
  };
}

export function cloneProjectItemsSnapshot(
  items: WorkItem[],
  projectId: string
): WorkItem[] {
  return items
    .filter((i) => i.projectId === projectId)
    .map((i) => ({
      ...i,
      checklist: i.checklist.map((c) => ({ ...c })),
      breakdownItems: (i.breakdownItems ?? []).map((b) => ({ ...b })),
      attachments: i.attachments.map((a) => ({ ...a })),
      history: i.history.map((h) => ({ ...h })),
      comments: (i.comments ?? []).map((c) => ({ ...c })),
      impediments: (i.impediments ?? []).map((imp) => ({ ...imp })),
      blockedByIds: [...(i.blockedByIds ?? [])],
      dependencies: (i.dependencies ?? []).map((d) => ({ ...d })),
    }));
}

export function restoreProjectItemsFromSnapshot(
  allItems: WorkItem[],
  projectId: string,
  snapshot: WorkItem[]
): WorkItem[] {
  const otherItems = allItems.filter((i) => i.projectId !== projectId);
  return [...otherItems, ...cloneProjectItemsSnapshot(snapshot, projectId)];
}

export function summarizeScheduleChanges(
  beforeItems: WorkItem[],
  afterItems: WorkItem[]
): string {
  const beforeMap = new Map(beforeItems.map((i) => [i.id, i]));
  const afterMap = new Map(afterItems.map((i) => [i.id, i]));
  const changes: string[] = [];

  for (const after of afterItems) {
    const before = beforeMap.get(after.id);
    if (!before) {
      changes.push(`Nova atividade inserida: "${after.name}"`);
      continue;
    }
    if (before.name !== after.name) {
      changes.push(`Título alterado: "${before.name}" → "${after.name}"`);
    }
    if (before.itemType !== after.itemType) {
      changes.push(`Nível alterado em "${after.name}" (${before.itemType} → ${after.itemType})`);
    }
    if ((before.weight ?? 1) !== (after.weight ?? 1)) {
      changes.push(`Peso alterado em "${after.name}" (${before.weight ?? 1} → ${after.weight ?? 1})`);
    }
    if ((before.startDate ?? null) !== (after.startDate ?? null)) {
      changes.push(
        `Início alterado em "${after.name}" (${before.startDate ?? 'sem data'} → ${after.startDate ?? 'sem data'})`
      );
    }
    if ((before.dueDate ?? null) !== (after.dueDate ?? null)) {
      changes.push(
        `Prazo alterado em "${after.name}" (${before.dueDate ?? 'sem data'} → ${after.dueDate ?? 'sem data'})`
      );
    }
    if ((before.assigneeId ?? null) !== (after.assigneeId ?? null)) {
      changes.push(`Responsável alterado em "${after.name}"`);
    }
    const formatDeps = (item: WorkItem) =>
      (item.dependencies && item.dependencies.length > 0
        ? item.dependencies.map((d) => `${d.itemId}:${d.type}`)
        : (item.blockedByIds ?? []).map((id) => `${id}:FS`)
      )
        .sort()
        .join(',');
    const prevDeps = formatDeps(before);
    const nextDeps = formatDeps(after);
    if (prevDeps !== nextDeps) {
      changes.push(`Bloqueios/dependências alterados em "${after.name}"`);
    }
  }

  for (const before of beforeItems) {
    if (!afterMap.has(before.id)) {
      changes.push(`Atividade removida: "${before.name}"`);
    }
  }

  if (changes.length === 0) {
    return 'Cronograma revisado sem alterações de datas, responsáveis ou bloqueios.';
  }

  const preview = changes.slice(0, 4).join('; ');
  return changes.length > 4
    ? `${changes.length} alterações: ${preview} (+${changes.length - 4})`
    : `${changes.length} alteração(ões): ${preview}`;
}

export function finalizeScheduleGovernance(
  governance: ProjectScheduleGovernance,
  actor: User,
  timestamp: string
): ProjectScheduleGovernance {
  const nextVersion = Math.max(1, governance.version + 1);
  const revision: ScheduleRevision = {
    id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    version: nextVersion,
    timestamp,
    actorId: actor.id,
    actorName: actor.name,
    action: 'finalizado',
    reason: 'Planejamento inicial finalizado e colocado em vigor.',
    changesSummary: 'Cronograma publicado para execução.',
  };

  return {
    ...governance,
    status: 'em_vigor',
    version: nextVersion,
    publishedAt: timestamp,
    publishedBy: actor.name,
    revisions: [revision, ...governance.revisions],
  };
}

export function startScheduleModification(
  governance: ProjectScheduleGovernance
): ProjectScheduleGovernance {
  if (governance.status !== 'em_vigor') return governance;
  return {
    ...governance,
    status: 'modificando',
  };
}

export function cancelScheduleModification(
  governance: ProjectScheduleGovernance
): ProjectScheduleGovernance {
  if (governance.status !== 'modificando') return governance;
  return {
    ...governance,
    status: 'em_vigor',
  };
}

export function saveModifiedSchedule(params: {
  governance: ProjectScheduleGovernance;
  actor: User;
  reason: string;
  timestamp: string;
  beforeItems: WorkItem[];
  afterItems: WorkItem[];
}): ProjectScheduleGovernance {
  const trimmedReason = params.reason.trim();
  if (!trimmedReason) {
    throw new Error('O motivo da alteração é obrigatório para salvar o novo planejamento.');
  }

  const nextVersion = Math.max(1, params.governance.version + 1);
  const changesSummary = summarizeScheduleChanges(params.beforeItems, params.afterItems);

  const revision: ScheduleRevision = {
    id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    version: nextVersion,
    timestamp: params.timestamp,
    actorId: params.actor.id,
    actorName: params.actor.name,
    action: 'modificado',
    reason: trimmedReason,
    changesSummary,
  };

  return {
    ...params.governance,
    status: 'em_vigor',
    version: nextVersion,
    publishedAt: params.timestamp,
    publishedBy: params.actor.name,
    revisions: [revision, ...params.governance.revisions],
  };
}
