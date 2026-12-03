import type { ComputedProgress, WorkItem } from '../types/pm';

export interface DependencySummary {
  blockers: WorkItem[];
  activeBlockers: WorkItem[];
  resolvedBlockers: WorkItem[];
  blocking: WorkItem[];
  activeBlocking: WorkItem[];
  isBlocked: boolean;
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

/**
 * Computes blocking relationships for a single item:
 * - activeBlockers: blockers that are NOT completed yet
 * - resolvedBlockers: blockers that are already completed
 * - blocking: items whose blockedByIds includes itemId
 * - activeBlocking: incomplete items actively blocked by this item (when item itself is incomplete)
 * - isBlocked: true when item itself is not completed and has >= 1 active blocker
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
      blocking: [],
      activeBlocking: [],
      isBlocked: false,
    };
  }

  const blockerIds = item.blockedByIds ?? [];
  const blockers: WorkItem[] = [];
  const activeBlockers: WorkItem[] = [];
  const resolvedBlockers: WorkItem[] = [];

  for (const bId of blockerIds) {
    const bItem = itemsById[bId];
    if (!bItem) continue;
    blockers.push(bItem);
    if (isItemEffectivelyCompleted(bItem, progressMap)) {
      resolvedBlockers.push(bItem);
    } else {
      activeBlockers.push(bItem);
    }
  }

  const blocking = allItems.filter((candidate) =>
    (candidate.blockedByIds ?? []).includes(itemId)
  );

  const selfCompleted = isItemEffectivelyCompleted(item, progressMap);
  const activeBlocking = !selfCompleted
    ? blocking.filter((candidate) => !isItemEffectivelyCompleted(candidate, progressMap))
    : [];

  return {
    blockers,
    activeBlockers,
    resolvedBlockers,
    blocking,
    activeBlocking,
    isBlocked: !selfCompleted && activeBlockers.length > 0,
  };
}

/**
 * Returns true if adding `blockerId -> blockedId` (blockerId blocks blockedId)
 * would create a dependency cycle (or self-dependency).
 * Cycle exists iff `blockerId` is reachable by walking upstream `blockedByIds`
 * from `blockerId`? Wait: if `blockerId` blocks `blockedId`, there is a cycle
 * iff `blockedId` already (transitively) blocks `blockerId`, i.e., `blockedId`
 * appears in `blockerId`'s upstream `blockedByIds` chain.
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
    for (const upstreamId of current.blockedByIds ?? []) {
      if (!visited.has(upstreamId)) {
        stack.push(upstreamId);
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
  const existing = new Set(target.blockedByIds ?? []);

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
      !(candidate.blockedByIds ?? []).includes(blockerId) &&
      !wouldCreateCycle(itemsById, blockerId, candidate.id)
  );
}

export function addBlockingLink(
  items: WorkItem[],
  blockerId: string,
  blockedId: string
): WorkItem[] {
  const itemsById = Object.fromEntries(items.map((i) => [i.id, i]));
  if (!itemsById[blockerId] || !itemsById[blockedId]) return items;
  if (wouldCreateCycle(itemsById, blockerId, blockedId)) return items;

  const target = itemsById[blockedId];
  const currentBlockers = target.blockedByIds ?? [];
  if (currentBlockers.includes(blockerId)) return items;

  return items.map((it) =>
    it.id === blockedId
      ? { ...it, blockedByIds: [...currentBlockers, blockerId] }
      : it
  );
}

export function removeBlockingLink(
  items: WorkItem[],
  blockerId: string,
  blockedId: string
): WorkItem[] {
  return items.map((it) => {
    if (it.id !== blockedId) return it;
    const next = (it.blockedByIds ?? []).filter((id) => id !== blockerId);
    return { ...it, blockedByIds: next };
  });
}

export function cleanDependenciesOnDelete(
  items: WorkItem[],
  removedIds: Set<string>
): WorkItem[] {
  return items
    .filter((it) => !removedIds.has(it.id))
    .map((it) => {
      if (!it.blockedByIds || it.blockedByIds.length === 0) return it;
      const filtered = it.blockedByIds.filter((id) => !removedIds.has(id));
      return filtered.length === it.blockedByIds.length
        ? it
        : { ...it, blockedByIds: filtered };
    });
}
