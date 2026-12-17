import type { WorkItem } from '../types/pm';

export const MUTABLE_WORK_ITEM_KEYS: readonly (keyof WorkItem)[] = [
  'listId',
  'parentId',
  'itemType',
  'name',
  'weight',
  'startDate',
  'dueDate',
  'completedDate',
  'assigneeId',
  'description',
  'checklist',
  'breakdownEnabled',
  'breakdownItems',
  'priority',
  'status',
  'completed',
  'attachments',
  'timeLogs',
  'history',
  'comments',
  'impediments',
  'order',
  'effortSize',
  'estimatedHours',
  'blockedByIds',
  'dependencies',
  'recurrence',
  'mentionedProfileIds',
  'mentionedUids',
];

export interface PendingWorkItemEntry {
  itemId: string;
  baseline: WorkItem;
  latest: WorkItem;
}

export interface WorkItemDiffUpdate {
  item: WorkItem;
  changedKeys: (keyof WorkItem)[];
}

export function computeChangedWorkItemKeys(
  prevItem: WorkItem,
  nextItem: WorkItem,
  mutableKeys: readonly (keyof WorkItem)[] = MUTABLE_WORK_ITEM_KEYS
): (keyof WorkItem)[] {
  return mutableKeys.filter(
    (k) => JSON.stringify(prevItem[k]) !== JSON.stringify(nextItem[k])
  );
}

export function coalesceItemsDiffIntoPendingMap(
  pendingById: Map<string, PendingWorkItemEntry>,
  prevItems: WorkItem[],
  nextItems: WorkItem[],
  mutableKeys: readonly (keyof WorkItem)[] = MUTABLE_WORK_ITEM_KEYS
): number {
  const prevMap = new Map(prevItems.map((item) => [item.id, item]));
  let touched = 0;

  for (const nextItem of nextItems) {
    const prevItem = prevMap.get(nextItem.id);
    if (!prevItem) continue;

    const existing = pendingById.get(nextItem.id);
    if (!existing) {
      const immediateKeys = computeChangedWorkItemKeys(prevItem, nextItem, mutableKeys);
      if (immediateKeys.length === 0) continue;
      pendingById.set(nextItem.id, {
        itemId: nextItem.id,
        baseline: prevItem,
        latest: nextItem,
      });
      touched += 1;
      continue;
    }

    const stepKeys = computeChangedWorkItemKeys(existing.latest, nextItem, mutableKeys);
    const baselineKeys = computeChangedWorkItemKeys(existing.baseline, nextItem, mutableKeys);
    if (stepKeys.length === 0 && baselineKeys.length > 0) {
      continue;
    }

    if (baselineKeys.length === 0) {
      pendingById.delete(nextItem.id);
      touched += 1;
    } else {
      pendingById.set(nextItem.id, {
        itemId: nextItem.id,
        baseline: existing.baseline,
        latest: nextItem,
      });
      touched += 1;
    }
  }

  return touched;
}

export function buildBatchedUpdatesFromPendingMap(
  pendingById: Map<string, PendingWorkItemEntry>,
  mutableKeys: readonly (keyof WorkItem)[] = MUTABLE_WORK_ITEM_KEYS
): {
  updates: WorkItemDiffUpdate[];
  baselineById: Map<string, WorkItem>;
} {
  const updates: WorkItemDiffUpdate[] = [];
  const baselineById = new Map<string, WorkItem>();

  for (const entry of pendingById.values()) {
    const changedKeys = computeChangedWorkItemKeys(entry.baseline, entry.latest, mutableKeys);
    if (changedKeys.length === 0) continue;
    updates.push({
      item: entry.latest,
      changedKeys,
    });
    baselineById.set(entry.itemId, entry.baseline);
  }

  return { updates, baselineById };
}

export function applyPendingOverridesToItems(
  serverItems: WorkItem[],
  pendingById?: Map<string, PendingWorkItemEntry>,
  inFlightById?: Map<string, WorkItem>
): WorkItem[] {
  if (
    (!pendingById || pendingById.size === 0) &&
    (!inFlightById || inFlightById.size === 0)
  ) {
    return serverItems;
  }

  return serverItems.map((serverItem) => {
    const pending = pendingById?.get(serverItem.id);
    if (pending) return pending.latest;
    const inFlight = inFlightById?.get(serverItem.id);
    if (inFlight) return inFlight;
    return serverItem;
  });
}

export interface DebouncedItemsPersisterOptions {
  delayMs?: number;
  maxWaitMs?: number;
  mutableKeys?: readonly (keyof WorkItem)[];
  onFlush: (
    tenantId: string,
    updates: WorkItemDiffUpdate[],
    baselineById: Map<string, WorkItem>
  ) => Promise<void> | void;
}

export interface DebouncedItemsPersister {
  enqueueDiff: (tenantId: string, prevItems: WorkItem[], nextItems: WorkItem[]) => void;
  flush: (tenantId?: string) => Promise<void>;
  cancelIds: (tenantId: string, itemIds: Iterable<string>) => void;
  mergeWithServerSnapshot: (tenantId: string, serverItems: WorkItem[]) => WorkItem[];
  getPendingCount: (tenantId?: string) => number;
  dispose: () => void;
}

export function createDebouncedItemsPersister(
  options: DebouncedItemsPersisterOptions
): DebouncedItemsPersister {
  const delayMs = options.delayMs ?? 350;
  const maxWaitMs = options.maxWaitMs ?? 1500;
  const mutableKeys = options.mutableKeys ?? MUTABLE_WORK_ITEM_KEYS;

  const pendingByTenant = new Map<string, Map<string, PendingWorkItemEntry>>();
  const inFlightByTenant = new Map<string, Map<string, WorkItem>>();
  const timersByTenant = new Map<string, ReturnType<typeof setTimeout>>();
  const maxWaitTimersByTenant = new Map<string, ReturnType<typeof setTimeout>>();

  const clearTenantTimers = (tenantId: string) => {
    const timer = timersByTenant.get(tenantId);
    if (timer !== undefined) {
      clearTimeout(timer);
      timersByTenant.delete(tenantId);
    }
    const maxTimer = maxWaitTimersByTenant.get(tenantId);
    if (maxTimer !== undefined) {
      clearTimeout(maxTimer);
      maxWaitTimersByTenant.delete(tenantId);
    }
  };

  const flushTenant = async (tenantId: string): Promise<void> => {
    clearTenantTimers(tenantId);
    const pendingMap = pendingByTenant.get(tenantId);
    if (!pendingMap || pendingMap.size === 0) {
      pendingByTenant.delete(tenantId);
      return;
    }

    const { updates, baselineById } = buildBatchedUpdatesFromPendingMap(
      pendingMap,
      mutableKeys
    );
    pendingByTenant.delete(tenantId);

    if (updates.length === 0) return;

    const flightMap = inFlightByTenant.get(tenantId) ?? new Map<string, WorkItem>();
    for (const u of updates) {
      flightMap.set(u.item.id, u.item);
    }
    inFlightByTenant.set(tenantId, flightMap);

    try {
      await options.onFlush(tenantId, updates, baselineById);
    } finally {
      const currentFlight = inFlightByTenant.get(tenantId);
      if (currentFlight) {
        for (const u of updates) {
          if (currentFlight.get(u.item.id) === u.item) {
            currentFlight.delete(u.item.id);
          }
        }
        if (currentFlight.size === 0) {
          inFlightByTenant.delete(tenantId);
        }
      }
    }
  };

  const enqueueDiff = (
    tenantId: string,
    prevItems: WorkItem[],
    nextItems: WorkItem[]
  ) => {
    if (!tenantId) return;
    let pendingMap = pendingByTenant.get(tenantId);
    if (!pendingMap) {
      pendingMap = new Map<string, PendingWorkItemEntry>();
      pendingByTenant.set(tenantId, pendingMap);
    }

    const touched = coalesceItemsDiffIntoPendingMap(
      pendingMap,
      prevItems,
      nextItems,
      mutableKeys
    );

    if (pendingMap.size === 0) {
      pendingByTenant.delete(tenantId);
      clearTenantTimers(tenantId);
      return;
    }

    if (touched === 0) return;

    const existingTimer = timersByTenant.get(tenantId);
    if (existingTimer !== undefined) {
      clearTimeout(existingTimer);
    }
    timersByTenant.set(
      tenantId,
      setTimeout(() => {
        void flushTenant(tenantId);
      }, delayMs)
    );

    if (maxWaitMs > 0 && !maxWaitTimersByTenant.has(tenantId)) {
      maxWaitTimersByTenant.set(
        tenantId,
        setTimeout(() => {
          void flushTenant(tenantId);
        }, maxWaitMs)
      );
    }
  };

  const flush = async (tenantId?: string): Promise<void> => {
    if (tenantId) {
      await flushTenant(tenantId);
      return;
    }
    const allTenantIds = Array.from(pendingByTenant.keys());
    await Promise.all(allTenantIds.map((tId) => flushTenant(tId)));
  };

  const cancelIds = (tenantId: string, itemIds: Iterable<string>) => {
    const pendingMap = pendingByTenant.get(tenantId);
    const flightMap = inFlightByTenant.get(tenantId);
    for (const id of itemIds) {
      pendingMap?.delete(id);
      flightMap?.delete(id);
    }
    if (pendingMap && pendingMap.size === 0) {
      pendingByTenant.delete(tenantId);
      clearTenantTimers(tenantId);
    }
    if (flightMap && flightMap.size === 0) {
      inFlightByTenant.delete(tenantId);
    }
  };

  const mergeWithServerSnapshot = (
    tenantId: string,
    serverItems: WorkItem[]
  ): WorkItem[] => {
    return applyPendingOverridesToItems(
      serverItems,
      pendingByTenant.get(tenantId),
      inFlightByTenant.get(tenantId)
    );
  };

  const getPendingCount = (tenantId?: string): number => {
    if (tenantId) {
      return pendingByTenant.get(tenantId)?.size ?? 0;
    }
    let total = 0;
    for (const map of pendingByTenant.values()) {
      total += map.size;
    }
    return total;
  };

  const dispose = () => {
    for (const tenantId of Array.from(timersByTenant.keys())) {
      clearTenantTimers(tenantId);
    }
    for (const tenantId of Array.from(maxWaitTimersByTenant.keys())) {
      clearTenantTimers(tenantId);
    }
    pendingByTenant.clear();
    inFlightByTenant.clear();
  };

  return {
    enqueueDiff,
    flush,
    cancelIds,
    mergeWithServerSnapshot,
    getPendingCount,
    dispose,
  };
}
