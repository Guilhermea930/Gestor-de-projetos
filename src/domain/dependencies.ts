import type { ComputedProgress, DependencyType, WorkDependency, WorkItem } from '../types/pm';

export const DEPENDENCY_TYPE_OPTIONS: Array<{
  type: DependencyType;
  short: string;
  label: string;
  rule: string;
}> = [
  {
    type: 'FS',
    short: 'FS',
    label: 'Finish to Start (Padrão)',
    rule: 'Esta atividade só pode iniciar e concluir após a predecessora ser concluída.',
  },
  {
    type: 'SS',
    short: 'SS',
    label: 'Start to Start',
    rule: 'Esta atividade só pode iniciar após a predecessora ter sido iniciada.',
  },
  {
    type: 'FF',
    short: 'FF',
    label: 'Finish to Finish',
    rule: 'Esta atividade pode iniciar antes, mas só pode concluir após a predecessora ser concluída.',
  },
  {
    type: 'SF',
    short: 'SF',
    label: 'Start to Finish',
    rule: 'Esta atividade pode iniciar antes, mas só pode concluir após a predecessora ter sido iniciada.',
  },
];

export const DEPENDENCY_TYPE_LABELS: Record<
  DependencyType,
  { short: string; label: string; description: string }
> = {
  FS: {
    short: 'FS',
    label: 'Finish to Start (Padrão)',
    description: 'Bloqueia início e conclusão até a predecessora concluir',
  },
  SS: {
    short: 'SS',
    label: 'Start to Start',
    description: 'Bloqueia início e conclusão até a predecessora iniciar',
  },
  FF: {
    short: 'FF',
    label: 'Finish to Finish',
    description: 'Bloqueia conclusão até a predecessora concluir',
  },
  SF: {
    short: 'SF',
    label: 'Start to Finish',
    description: 'Bloqueia conclusão até a predecessora iniciar',
  },
};

export interface DependencyLinkEntry {
  item: WorkItem;
  type: DependencyType;
  satisfied: boolean;
  blocksStart: boolean;
  blocksFinish: boolean;
}

export interface DependencySummary {
  blockers: WorkItem[];
  activeBlockers: WorkItem[];
  resolvedBlockers: WorkItem[];
  blockerEntries: DependencyLinkEntry[];
  activeBlockerEntries: DependencyLinkEntry[];
  blocking: WorkItem[];
  activeBlocking: WorkItem[];
  isStartBlocked: boolean;
  isFinishBlocked: boolean;
  isBlocked: boolean;
}

export function normalizeItemDependencies(
  item: Pick<WorkItem, 'dependencies' | 'blockedByIds'>
): WorkDependency[] {
  const seen = new Set<string>();
  const result: WorkDependency[] = [];
  for (const dep of item.dependencies ?? []) {
    if (!dep || !dep.itemId || seen.has(dep.itemId)) continue;
    seen.add(dep.itemId);
    const type: DependencyType =
      dep.type === 'SS' || dep.type === 'FF' || dep.type === 'SF' || dep.type === 'FS'
        ? dep.type
        : 'FS';
    result.push({ itemId: dep.itemId, type });
  }
  for (const id of item.blockedByIds ?? []) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push({ itemId: id, type: 'FS' });
  }
  return result;
}

export function formatWorkItemHierarchyLabel(
  item: WorkItem,
  itemsById: Record<string, WorkItem>
): string {
  const names: string[] = [];
  const visited = new Set<string>();
  let current: WorkItem | undefined = item;
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    names.unshift(current.name);
    current = current.parentId ? itemsById[current.parentId] : undefined;
  }
  return names.join(' › ');
}

export function isItemEffectivelyCompleted(
  item: WorkItem,
  progressMap: Record<string, ComputedProgress>
): boolean {
  return progressMap[item.id]?.isCompleted ?? item.completed;
}

export function isItemStarted(
  item: WorkItem,
  progressMap: Record<string, ComputedProgress>
): boolean {
  if (isItemEffectivelyCompleted(item, progressMap)) return true;
  if (item.status === 'em_andamento' || item.status === 'revisao') return true;
  if (item.breakdownEnabled && (item.breakdownItems ?? []).some((b) => b.completed)) return true;
  return false;
}

function evaluateDependencyLink(
  predecessor: WorkItem,
  type: DependencyType,
  progressMap: Record<string, ComputedProgress>
): { satisfied: boolean; blocksStart: boolean; blocksFinish: boolean } {
  const predDone = isItemEffectivelyCompleted(predecessor, progressMap);
  const predStarted = isItemStarted(predecessor, progressMap);

  if (type === 'SS') {
    const satisfied = predStarted;
    return { satisfied, blocksStart: !satisfied, blocksFinish: !satisfied };
  }
  if (type === 'FF') {
    const satisfied = predDone;
    return { satisfied, blocksStart: false, blocksFinish: !satisfied };
  }
  if (type === 'SF') {
    const satisfied = predStarted;
    return { satisfied, blocksStart: false, blocksFinish: !satisfied };
  }
  // FS (default)
  const satisfied = predDone;
  return { satisfied, blocksStart: !satisfied, blocksFinish: !satisfied };
}

/**
 * Computes blocking relationships for a single item across FS, SS, FF, and SF types.
 */
export function getDependencySummary(
  itemId: string,
  allItems: WorkItem[],
  itemsById: Record<string, WorkItem>,
  progressMap: Record<string, ComputedProgress>
): DependencySummary {
  const item = itemsById[itemId];
  if (!item) {
    return {
      blockers: [],
      activeBlockers: [],
      resolvedBlockers: [],
      blockerEntries: [],
      activeBlockerEntries: [],
      blocking: [],
      activeBlocking: [],
      isStartBlocked: false,
      isFinishBlocked: false,
      isBlocked: false,
    };
  }

  const normalizedDeps = normalizeItemDependencies(item);
  const blockers: WorkItem[] = [];
  const activeBlockers: WorkItem[] = [];
  const resolvedBlockers: WorkItem[] = [];
  const blockerEntries: DependencyLinkEntry[] = [];
  const activeBlockerEntries: DependencyLinkEntry[] = [];

  for (const dep of normalizedDeps) {
    const bItem = itemsById[dep.itemId];
    if (!bItem) continue;
    const evaluation = evaluateDependencyLink(bItem, dep.type, progressMap);
    const entry: DependencyLinkEntry = {
      item: bItem,
      type: dep.type,
      ...evaluation,
    };
    blockers.push(bItem);
    blockerEntries.push(entry);
    if (evaluation.satisfied) {
      resolvedBlockers.push(bItem);
    } else {
      activeBlockers.push(bItem);
      activeBlockerEntries.push(entry);
    }
  }

  const blocking = allItems.filter((candidate) =>
    normalizeItemDependencies(candidate).some((dep) => dep.itemId === itemId)
  );

  const selfCompleted = isItemEffectivelyCompleted(item, progressMap);
  const activeBlocking = blocking.filter((candidate) => {
    if (isItemEffectivelyCompleted(candidate, progressMap)) return false;
    const dep = normalizeItemDependencies(candidate).find((d) => d.itemId === itemId);
    if (!dep) return false;
    return !evaluateDependencyLink(item, dep.type, progressMap).satisfied;
  });

  const isStartBlocked = !selfCompleted && activeBlockerEntries.some((e) => e.blocksStart);
  const isFinishBlocked = !selfCompleted && activeBlockerEntries.some((e) => e.blocksFinish);

  return {
    blockers,
    activeBlockers,
    resolvedBlockers,
    blockerEntries,
    activeBlockerEntries,
    blocking,
    activeBlocking,
    isStartBlocked,
    isFinishBlocked,
    isBlocked: isFinishBlocked,
  };
}

/**
 * Returns true if adding `blockerId -> blockedId` (blockerId blocks blockedId)
 * would create a dependency cycle (or self-dependency).
 */
export function wouldCreateCycle(
  itemsById: Record<string, WorkItem>,
  blockerId: string,
  blockedId: string
): boolean {
  if (blockerId === blockedId) return true;

  const visited = new Set<string>();
  const stack: string[] = [blockerId];

  while (stack.length > 0) {
    const currentId = stack.pop()!;
    if (currentId === blockedId) return true;
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    const current = itemsById[currentId];
    if (!current) continue;
    for (const dep of normalizeItemDependencies(current)) {
      if (!visited.has(dep.itemId)) {
        stack.push(dep.itemId);
      }
    }
  }

  return false;
}

export function getCandidateBlockers(
  blockedId: string,
  allItems: WorkItem[],
  itemsById: Record<string, WorkItem>
): WorkItem[] {
  const target = itemsById[blockedId];
  if (!target) return [];
  const existing = new Set(normalizeItemDependencies(target).map((d) => d.itemId));

  return allItems.filter(
    (candidate) =>
      candidate.projectId === target.projectId &&
      candidate.id !== blockedId &&
      !existing.has(candidate.id) &&
      !wouldCreateCycle(itemsById, candidate.id, blockedId)
  );
}

export function getCandidateToBlock(
  blockerId: string,
  allItems: WorkItem[],
  itemsById: Record<string, WorkItem>
): WorkItem[] {
  const blocker = itemsById[blockerId];
  if (!blocker) return [];

  return allItems.filter(
    (candidate) =>
      candidate.projectId === blocker.projectId &&
      candidate.id !== blockerId &&
      !normalizeItemDependencies(candidate).some((d) => d.itemId === blockerId) &&
      !wouldCreateCycle(itemsById, blockerId, candidate.id)
  );
}

export function addBlockingLink(
  items: WorkItem[],
  blockerId: string,
  blockedId: string,
  type: DependencyType = 'FS'
): WorkItem[] {
  const itemsById = Object.fromEntries(items.map((i) => [i.id, i]));
  if (!itemsById[blockerId] || !itemsById[blockedId]) return items;
  if (wouldCreateCycle(itemsById, blockerId, blockedId)) return items;

  const target = itemsById[blockedId];
  const currentDeps = normalizeItemDependencies(target);
  const existing = currentDeps.find((d) => d.itemId === blockerId);
  if (existing && existing.type === type) return items;

  const nextDeps = existing
    ? currentDeps.map((d) => (d.itemId === blockerId ? { ...d, type } : d))
    : [...currentDeps, { itemId: blockerId, type }];

  return items.map((it) =>
    it.id === blockedId
      ? {
          ...it,
          dependencies: nextDeps,
          blockedByIds: nextDeps.map((d) => d.itemId),
        }
      : it
  );
}

export function updateBlockingLinkType(
  items: WorkItem[],
  blockerId: string,
  blockedId: string,
  type: DependencyType
): WorkItem[] {
  return addBlockingLink(items, blockerId, blockedId, type);
}

export function removeBlockingLink(
  items: WorkItem[],
  blockerId: string,
  blockedId: string
): WorkItem[] {
  return items.map((it) => {
    if (it.id !== blockedId) return it;
    const nextDeps = normalizeItemDependencies(it).filter((d) => d.itemId !== blockerId);
    return {
      ...it,
      dependencies: nextDeps,
      blockedByIds: nextDeps.map((d) => d.itemId),
    };
  });
}

export function cleanDependenciesOnDelete(
  items: WorkItem[],
  removedIds: Set<string>
): WorkItem[] {
  return items
    .filter((it) => !removedIds.has(it.id))
    .map((it) => {
      const currentDeps = normalizeItemDependencies(it);
      if (currentDeps.length === 0) return it;
      const filtered = currentDeps.filter((d) => !removedIds.has(d.itemId));
      return filtered.length === currentDeps.length
        ? it
        : {
            ...it,
            dependencies: filtered,
            blockedByIds: filtered.map((d) => d.itemId),
          };
    });
}
