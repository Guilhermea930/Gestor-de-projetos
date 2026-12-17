import type {
  ComputedProgress,
  DueFilter,
  FilterState,
  ItemStatus,
  ItemType,
  Project,
  ScopeMode,
  StatusFilter,
  User,
  WorkItem,
} from '../types/pm';
import { isItemVisibleToUser, isProjectVisibleToUser, isUserResponsibleForProject } from './permissions';
import { matchesBreakdownAllocationFilter } from './breakdownAllocation';

export function getEffectiveItemWeight(item: Pick<WorkItem, 'itemType' | 'weight'>): number {
  if (
    item.itemType === 'etapa' &&
    typeof item.weight === 'number' &&
    Number.isFinite(item.weight) &&
    item.weight > 0
  ) {
    return item.weight;
  }
  return 1;
}

export function computeBreakdownProgress(
  item: Pick<WorkItem, 'completed' | 'breakdownEnabled' | 'breakdownItems'>
): { percent: number; completedUnits: number; totalUnits: number } | null {
  if (!item.breakdownEnabled || !Array.isArray(item.breakdownItems) || item.breakdownItems.length === 0) {
    return null;
  }
  const totalUnits = item.breakdownItems.length;
  let completedUnits = 0;
  let totalWeight = 0;
  let doneWeight = 0;
  for (const sub of item.breakdownItems) {
    const w = typeof sub.weight === 'number' && Number.isFinite(sub.weight) && sub.weight > 0 ? sub.weight : 1;
    totalWeight += w;
    if (sub.completed) {
      completedUnits += 1;
      doneWeight += w;
    }
  }
  if (item.completed) {
    return { percent: 100, completedUnits, totalUnits };
  }
  const percent = totalWeight > 0 ? Math.round((doneWeight / totalWeight) * 100) : 0;
  return { percent, completedUnits, totalUnits };
}

export function roundBreakdownPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export interface BreakdownWeightSummary {
  totalWeight: number;
  remainingTo100: number;
  excessOver100: number;
  requiresValidation: boolean;
  isValid100: boolean;
  errorMessage: string | null;
}

export function computeBreakdownWeightSummary(
  item: Pick<WorkItem, 'breakdownEnabled' | 'breakdownItems'>
): BreakdownWeightSummary {
  const list = Array.isArray(item.breakdownItems) ? item.breakdownItems : [];
  const rawTotal = list.reduce(
    (acc, sub) => acc + (typeof sub.weight === 'number' && Number.isFinite(sub.weight) && sub.weight > 0 ? sub.weight : 0),
    0
  );
  const totalWeight = roundBreakdownPercent(rawTotal);
  const remainingTo100 = roundBreakdownPercent(Math.max(0, 100 - totalWeight));
  const excessOver100 = roundBreakdownPercent(Math.max(0, totalWeight - 100));
  const requiresValidation = Boolean(item.breakdownEnabled && list.length > 0);
  const isValid100 = !requiresValidation || Math.abs(totalWeight - 100) <= 0.01;

  let errorMessage: string | null = null;
  if (!isValid100) {
    errorMessage =
      totalWeight < 100
        ? `A soma dos assentamentos deve totalizar 100% antes de fechar (atual: ${totalWeight}% — faltam ${remainingTo100}%).`
        : `A soma dos assentamentos deve totalizar 100% antes de fechar (atual: ${totalWeight}% — reduza ${excessOver100}%).`;
  }

  return {
    totalWeight,
    remainingTo100,
    excessOver100,
    requiresValidation,
    isValid100,
    errorMessage,
  };
}

export function getNextBreakdownDefaultWeight(
  breakdownItems: Pick<WorkItem, 'breakdownItems'>['breakdownItems']
): number {
  return computeBreakdownWeightSummary({
    breakdownEnabled: true,
    breakdownItems: breakdownItems ?? [],
  }).remainingTo100;
}

/**
 * Distributes 100% equally across `count` assentamentos using hundredths of a percent
 * (up to 2 decimals), applying any rounding remainder to the final item(s) so the
 * sum is always exactly 100.
 */
export function distributeEqualBreakdownWeights(count: number): number[] {
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return [];
  const totalHundredths = 10000;
  const baseHundredths = Math.floor(totalHundredths / n);
  const remainder = totalHundredths - baseHundredths * n;
  const weights: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const extra = i >= n - remainder ? 1 : 0;
    weights.push(roundBreakdownPercent((baseHundredths + extra) / 100));
  }
  return weights;
}

export function buildEqualWeightBreakdownItems(
  titles: string[],
  itemIdPrefix: string
): Array<{ id: string; title: string; weight: number; completed: boolean }> {
  const cleanTitles = titles
    .map((t) => String(t ?? '').trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 50);
  if (cleanTitles.length === 0) return [];
  const weights = distributeEqualBreakdownWeights(cleanTitles.length);
  return cleanTitles.map((title, idx) => ({
    id: `brk-${itemIdPrefix}-${idx + 1}`,
    title,
    weight: weights[idx],
    completed: false,
  }));
}

/**
 * Resolves automatic activity completion/reopen when assentamentos (breakdownItems) change:
 * - When all assentamentos are marked completed (on an active leaf activity that is not
 *   encerrado and not finish-blocked), automatically finalizes the parent activity.
 * - When an already-completed activity has an assentamento unchecked or an incomplete
 *   assentamento added, reopens the activity to em_andamento/pendente.
 */
export function resolveBreakdownCompletionTransition(params: {
  target: WorkItem;
  patch: Partial<WorkItem>;
  hasChildren: boolean;
  isFinishBlocked: boolean;
  todayISO: string;
}): {
  patch: Partial<WorkItem>;
  autoCompleted: boolean;
  autoReopened: boolean;
} {
  const { target, patch, hasChildren, isFinishBlocked, todayISO } = params;
  const nextPatch: Partial<WorkItem> = { ...patch };

  const touchesBreakdown =
    patch.breakdownItems !== undefined || patch.breakdownEnabled !== undefined;
  const explicitCompletionOrStatus =
    patch.completed !== undefined || patch.status !== undefined;
  const resultingItemType = patch.itemType ?? target.itemType;

  if (
    !touchesBreakdown ||
    explicitCompletionOrStatus ||
    hasChildren ||
    resultingItemType === 'etapa' ||
    target.status === 'encerrado'
  ) {
    return { patch: nextPatch, autoCompleted: false, autoReopened: false };
  }

  const nextEnabled =
    patch.breakdownEnabled !== undefined
      ? Boolean(patch.breakdownEnabled)
      : Boolean(target.breakdownEnabled);
  const nextList =
    patch.breakdownItems !== undefined
      ? patch.breakdownItems
      : (target.breakdownItems ?? []);

  if (!nextEnabled || nextList.length === 0) {
    return { patch: nextPatch, autoCompleted: false, autoReopened: false };
  }

  const allCompleted = nextList.every((sub) => Boolean(sub.completed));
  if (allCompleted && !target.completed && !isFinishBlocked) {
    nextPatch.completed = true;
    nextPatch.status = 'concluido';
    nextPatch.completedDate = target.completedDate ?? todayISO;
    return { patch: nextPatch, autoCompleted: true, autoReopened: false };
  }

  if (!allCompleted && target.completed) {
    nextPatch.completed = false;
    nextPatch.status = nextList.some((sub) => Boolean(sub.completed))
      ? 'em_andamento'
      : 'pendente';
    nextPatch.completedDate = null;
    return { patch: nextPatch, autoCompleted: false, autoReopened: true };
  }

  return { patch: nextPatch, autoCompleted: false, autoReopened: false };
}

export interface MandatoryChecklistSummary {
  total: number;
  completed: number;
  remaining: number;
  hasPending: boolean;
}

export function getMandatoryChecklistSummary(
  item: Pick<WorkItem, 'checklist'>
): MandatoryChecklistSummary {
  const list = Array.isArray(item.checklist) ? item.checklist : [];
  const total = list.length;
  const completed = list.filter((c) => Boolean(c.completed)).length;
  const remaining = total - completed;
  return {
    total,
    completed,
    remaining,
    hasPending: total > 0 && remaining > 0,
  };
}

export interface ChecklistCompletionBlock {
  blocked: boolean;
  ownTotal: number;
  ownCompleted: number;
  ownRemaining: number;
  descendantBlockedNames: string[];
  message: string | null;
}

/**
 * Checks whether finalizing `itemId` is blocked by an unfilled mandatory checklist
 * (either on the item itself or on any uncompleted descendant in its subtree).
 */
export function getChecklistCompletionBlock(
  itemId: string,
  items: WorkItem[]
): ChecklistCompletionBlock {
  const { itemsById, childrenMap } = buildTreeMaps(items);
  const target = itemsById[itemId];
  if (!target) {
    return {
      blocked: false,
      ownTotal: 0,
      ownCompleted: 0,
      ownRemaining: 0,
      descendantBlockedNames: [],
      message: null,
    };
  }

  const own = getMandatoryChecklistSummary(target);
  const descendantBlockedNames: string[] = [];

  const visitDescendants = (parentId: string, seen: Set<string>) => {
    const kids = childrenMap[parentId] ?? [];
    for (const kid of kids) {
      if (seen.has(kid.id)) continue;
      seen.add(kid.id);
      if (!kid.completed && kid.status !== 'encerrado') {
        const kidChk = getMandatoryChecklistSummary(kid);
        if (kidChk.hasPending) {
          descendantBlockedNames.push(kid.name);
        }
      }
      visitDescendants(kid.id, seen);
    }
  };
  visitDescendants(itemId, new Set<string>([itemId]));

  const blocked = own.hasPending || descendantBlockedNames.length > 0;
  let message: string | null = null;
  if (own.hasPending) {
    message = `Preencha o checklist obrigatório (${own.completed}/${own.total}) antes de finalizar esta atividade.`;
  } else if (descendantBlockedNames.length > 0) {
    message = `Há checklist obrigatório pendente em: ${descendantBlockedNames.join(', ')}.`;
  }

  return {
    blocked,
    ownTotal: own.total,
    ownCompleted: own.completed,
    ownRemaining: own.remaining,
    descendantBlockedNames,
    message,
  };
}

/**
 * Reconciles completion state after an item's mandatory checklist is edited:
 * - If the item was completed and now has pending checklist items -> reopens it.
 * - If the item was open and its checklist is now 100% filled (or cleared):
 *   - If it has children and all children are already completed -> auto-completes via reconcileAncestorCompletion.
 *   - If it is a leaf with breakdownEnabled and all assentamentos completed (and not dependency-blocked) -> auto-completes.
 */
export function reconcileChecklistMutation(params: {
  items: WorkItem[];
  itemId: string;
  isFinishBlocked: boolean;
  todayISO: string;
  impedimentResolveMeta?: ImpedimentAutoResolveMeta;
}): {
  nextItems: WorkItem[];
  autoCompleted: boolean;
  autoReopened: boolean;
} {
  const { items, itemId, isFinishBlocked, todayISO, impedimentResolveMeta } = params;
  const { itemsById, childrenMap } = buildTreeMaps(items);
  const target = itemsById[itemId];
  if (!target || target.status === 'encerrado') {
    return { nextItems: items, autoCompleted: false, autoReopened: false };
  }

  const chk = getMandatoryChecklistSummary(target);
  if (target.completed && chk.hasPending) {
    const reopened = toggleWorkItemCompletion(items, itemId, false, todayISO, {
      syncBreakdownItems: false,
    });
    return { nextItems: reopened, autoCompleted: false, autoReopened: true };
  }

  if (!target.completed && !chk.hasPending && !isFinishBlocked) {
    const kids = childrenMap[itemId] ?? [];
    if (kids.length > 0) {
      const reconciled = reconcileAncestorCompletion(
        items,
        [itemId],
        todayISO,
        impedimentResolveMeta
      );
      const updatedTarget = reconciled.find((i) => i.id === itemId);
      return {
        nextItems: reconciled,
        autoCompleted: Boolean(updatedTarget?.completed && !target.completed),
        autoReopened: false,
      };
    }

    const hasAllBreakdownsDone =
      target.itemType !== 'etapa' &&
      Boolean(target.breakdownEnabled) &&
      Array.isArray(target.breakdownItems) &&
      target.breakdownItems.length > 0 &&
      target.breakdownItems.every((b) => Boolean(b.completed));

    if (hasAllBreakdownsDone) {
      const completed = toggleWorkItemCompletion(items, itemId, true, todayISO, {
        syncBreakdownItems: false,
        impedimentResolveMeta,
      });
      return { nextItems: completed, autoCompleted: true, autoReopened: false };
    }
  }

  return { nextItems: items, autoCompleted: false, autoReopened: false };
}

/**
 * Computes weighted proportional completion for any WorkItem in the hierarchy:
 * Etapa -> Tarefa -> Marco.
 *
 * Rules:
 * - Leaf node (no children):
 *   - If breakdownEnabled with items: weighted % of completed sub-items (100% if item.completed).
 *   - Otherwise: 100% if `completed` is true, else 0%.
 * - Parent node (has children): weighted average of direct children's progress
 *   using getEffectiveItemWeight(child) (etapa weight or 1 for non-etapa/default).
 */
export function computeItemProgress(
  itemId: string,
  itemsById: Record<string, WorkItem>,
  childrenMap: Record<string, WorkItem[]>
): ComputedProgress {
  const item = itemsById[itemId];
  if (!item) {
    return { percent: 0, completedUnits: 0, totalUnits: 0, isCompleted: false };
  }

  const children = childrenMap[itemId] ?? [];
  if (children.length === 0) {
    const breakdown = computeBreakdownProgress(item);
    if (breakdown) {
      return {
        percent: breakdown.percent,
        completedUnits: breakdown.completedUnits,
        totalUnits: breakdown.totalUnits,
        isCompleted: item.completed,
      };
    }
    return {
      percent: item.completed ? 100 : 0,
      completedUnits: item.completed ? 1 : 0,
      totalUnits: 1,
      isCompleted: item.completed,
    };
  }

  let weightedSum = 0;
  let totalWeight = 0;
  let completedChildren = 0;
  for (const child of children) {
    const childProg = computeItemProgress(child.id, itemsById, childrenMap);
    const weight = getEffectiveItemWeight(child);
    weightedSum += childProg.percent * weight;
    totalWeight += weight;
    if (childProg.isCompleted) {
      completedChildren += 1;
    }
  }

  const percent = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
  const allChildrenDone = completedChildren === children.length;

  return {
    percent,
    completedUnits: completedChildren,
    totalUnits: children.length,
    isCompleted: allChildrenDone,
  };
}

export function buildTreeMaps(items: WorkItem[]): {
  itemsById: Record<string, WorkItem>;
  childrenMap: Record<string, WorkItem[]>;
} {
  const itemsById: Record<string, WorkItem> = {};
  const childrenMap: Record<string, WorkItem[]> = {};

  for (const item of items) {
    itemsById[item.id] = item;
  }

  for (const item of items) {
    if (item.parentId && itemsById[item.parentId]) {
      if (!childrenMap[item.parentId]) {
        childrenMap[item.parentId] = [];
      }
      childrenMap[item.parentId].push(item);
    }
  }

  for (const parentId of Object.keys(childrenMap)) {
    childrenMap[parentId].sort((a, b) => a.order - b.order);
  }

  return { itemsById, childrenMap };
}

export function computeAllProgress(items: WorkItem[]): Record<string, ComputedProgress> {
  const { itemsById, childrenMap } = buildTreeMaps(items);
  const result: Record<string, ComputedProgress> = {};
  for (const item of items) {
    result[item.id] = computeItemProgress(item.id, itemsById, childrenMap);
  }
  return result;
}

export function computeCollectionProgress(
  items: WorkItem[],
  allItems: WorkItem[]
): ComputedProgress {
  if (items.length === 0) {
    return { percent: 0, completedUnits: 0, totalUnits: 0, isCompleted: false };
  }
  const { itemsById, childrenMap } = buildTreeMaps(allItems);
  const itemIdsInScope = new Set(items.map((i) => i.id));
  // Root items inside this collection
  const roots = items.filter((i) => !i.parentId || !itemIdsInScope.has(i.parentId));
  if (roots.length === 0) {
    return { percent: 0, completedUnits: 0, totalUnits: 0, isCompleted: false };
  }

  let weightedPercent = 0;
  let totalWeight = 0;
  let completedRoots = 0;
  for (const root of roots) {
    const p = computeItemProgress(root.id, itemsById, childrenMap);
    const weight = getEffectiveItemWeight(root);
    weightedPercent += p.percent * weight;
    totalWeight += weight;
    if (p.isCompleted) completedRoots += 1;
  }

  const percent = totalWeight > 0 ? Math.round(weightedPercent / totalWeight) : 0;
  return {
    percent,
    completedUnits: completedRoots,
    totalUnits: roots.length,
    isCompleted: completedRoots === roots.length,
  };
}

export interface ImpedimentAutoResolveMeta {
  resolvedAt?: string;
  resolvedByName?: string;
}

/**
 * Marks all open impediments on a WorkItem as resolved.
 * Already-resolved impediments keep their original resolution metadata intact.
 * Returns the original item reference if there are no open impediments.
 */
export function resolveOpenImpedimentsOnItem(
  item: WorkItem,
  meta?: ImpedimentAutoResolveMeta
): WorkItem {
  if (!Array.isArray(item.impediments) || item.impediments.length === 0) {
    return item;
  }
  const hasOpen = item.impediments.some((imp) => !imp.resolved);
  if (!hasOpen) return item;

  const resolvedAt = meta?.resolvedAt?.trim() || undefined;
  const resolvedByName = meta?.resolvedByName?.trim() || undefined;

  return {
    ...item,
    impediments: item.impediments.map((imp) =>
      imp.resolved
        ? imp
        : {
            ...imp,
            resolved: true,
            ...(resolvedAt ? { resolvedAt } : {}),
            ...(resolvedByName ? { resolvedByName } : {}),
          }
    ),
  };
}

/**
 * Reconciles completion/status of ancestor items (e.g. Etapas) based on their direct children.
 * Walks bottom-up from affected parent IDs up to root ancestors:
 * - If all direct children are completed -> marks ancestor completed ('concluido') with completedDate
 *   and automatically resolves any open impediments on that ancestor.
 * - If any direct child is not completed -> reopens ancestor ('em_andamento' if any child has progress,
 *   else 'pendente' if previously 'concluido') and clears completedDate.
 * - Preserves explicitly 'encerrado' ancestors and never auto-completes childless parents.
 */
export function reconcileAncestorCompletion(
  items: WorkItem[],
  affectedParentIds: Iterable<string | null | undefined>,
  completedDateISO?: string,
  impedimentResolveMeta?: ImpedimentAutoResolveMeta
): WorkItem[] {
  const { itemsById, childrenMap } = buildTreeMaps(items);
  const effectiveDoneDate =
    completedDateISO && /^\d{4}-\d{2}-\d{2}$/.test(completedDateISO) ? completedDateISO : null;

  // Collect all ancestor chains and sort deepest-first so nested Etapas reconcile bottom-up.
  const depthOf = (id: string): number => {
    let d = 0;
    let cursor = itemsById[id]?.parentId ?? null;
    const seen = new Set<string>([id]);
    while (cursor && itemsById[cursor] && !seen.has(cursor)) {
      seen.add(cursor);
      d += 1;
      cursor = itemsById[cursor].parentId;
    }
    return d;
  };

  const ancestorSet = new Set<string>();
  for (const rawParentId of affectedParentIds) {
    let cursor = rawParentId ?? null;
    while (cursor && itemsById[cursor] && !ancestorSet.has(cursor)) {
      ancestorSet.add(cursor);
      cursor = itemsById[cursor].parentId;
    }
  }

  if (ancestorSet.size === 0) return items;

  const sortedAncestors = Array.from(ancestorSet).sort((a, b) => depthOf(b) - depthOf(a));
  const updatedMap: Record<string, WorkItem> = {};
  for (const item of items) {
    updatedMap[item.id] = item;
  }

  let changed = false;
  for (const ancestorId of sortedAncestors) {
    const parent = updatedMap[ancestorId];
    if (!parent || parent.status === 'encerrado') continue;
    const directChildren = (childrenMap[ancestorId] ?? []).map((c) => updatedMap[c.id]);
    if (directChildren.length === 0) continue;

    const allDone = directChildren.every((s) => s.completed);
    const parentHasPendingChecklist = getMandatoryChecklistSummary(parent).hasPending;
    const canCompleteParent = allDone && !parentHasPendingChecklist;
    const anyProgress = directChildren.some(
      (s) =>
        s.completed ||
        s.status === 'em_andamento' ||
        s.status === 'revisao' ||
        (Boolean(s.breakdownEnabled) && (s.breakdownItems ?? []).some((b) => Boolean(b.completed)))
    );

    const nextCompleted = canCompleteParent;
    const nextStatus: ItemStatus = canCompleteParent
      ? 'concluido'
      : anyProgress
        ? 'em_andamento'
        : parent.status === 'concluido'
          ? 'pendente'
          : parent.status;
    const nextCompletedDate = canCompleteParent ? (parent.completedDate ?? effectiveDoneDate) : null;
    const resolvedParent = canCompleteParent
      ? resolveOpenImpedimentsOnItem(parent, impedimentResolveMeta)
      : parent;

    if (
      parent.completed !== nextCompleted ||
      parent.status !== nextStatus ||
      (parent.completedDate ?? null) !== nextCompletedDate ||
      resolvedParent.impediments !== parent.impediments
    ) {
      updatedMap[ancestorId] = {
        ...resolvedParent,
        completed: nextCompleted,
        status: nextStatus,
        completedDate: nextCompletedDate,
      };
      changed = true;
    }
  }

  return changed ? items.map((item) => updatedMap[item.id]) : items;
}

/**
 * Toggles completion of an item and propagates state consistently:
 * - Downward: if parent is manually marked completed/uncompleted, all descendants align
 *   (including leaf assentamentos when completing or reopening a 100%-checked breakdown),
 *   and completing automatically resolves all open impediments on affected items.
 * - Upward: parent recalculates whether all its direct children are completed;
 *   if all children are completed -> parent.completed = true & status = 'concluido' (also resolving open impediments).
 *   if any child is not completed -> parent.completed = false (unless it has no children).
 */
export function toggleWorkItemCompletion(
  items: WorkItem[],
  targetId: string,
  nextCompleted?: boolean,
  completedDateISO?: string,
  options?: {
    syncBreakdownItems?: boolean;
    impedimentResolveMeta?: ImpedimentAutoResolveMeta;
  }
): WorkItem[] {
  const { itemsById, childrenMap } = buildTreeMaps(items);
  const target = itemsById[targetId];
  if (!target) return items;

  const desired = nextCompleted !== undefined ? nextCompleted : !target.completed;
  const syncBreakdownItems = options?.syncBreakdownItems !== false;
  const effectiveDoneDate =
    completedDateISO && /^\d{4}-\d{2}-\d{2}$/.test(completedDateISO) ? completedDateISO : null;
  const updatedMap: Record<string, WorkItem> = {};
  for (const item of items) {
    updatedMap[item.id] = { ...item };
  }

  // 1. Propagate downward to target and all descendants
  const applyDownward = (id: string, value: boolean) => {
    const current = updatedMap[id];
    if (!current) return;
    const kids = childrenMap[id] ?? [];
    let nextBreakdownItems = current.breakdownItems;
    if (
      syncBreakdownItems &&
      kids.length === 0 &&
      current.breakdownEnabled &&
      Array.isArray(current.breakdownItems) &&
      current.breakdownItems.length > 0
    ) {
      if (value) {
        nextBreakdownItems = current.breakdownItems.map((b) =>
          b.completed ? b : { ...b, completed: true }
        );
      } else if (current.breakdownItems.every((b) => b.completed)) {
        nextBreakdownItems = current.breakdownItems.map((b) => ({ ...b, completed: false }));
      }
    }

    const baseUpdated: WorkItem = {
      ...current,
      completed: value,
      status: value ? 'concluido' : current.status === 'concluido' ? 'em_andamento' : current.status,
      completedDate: value ? (current.completedDate ?? effectiveDoneDate) : null,
      ...(nextBreakdownItems !== current.breakdownItems
        ? { breakdownItems: nextBreakdownItems }
        : {}),
    };
    updatedMap[id] = value
      ? resolveOpenImpedimentsOnItem(baseUpdated, options?.impedimentResolveMeta)
      : baseUpdated;
    for (const kid of kids) {
      applyDownward(kid.id, value);
    }
  };

  applyDownward(targetId, desired);

  // 2. Propagate upward to ancestors
  const afterDownward = items.map((item) => updatedMap[item.id]);
  return reconcileAncestorCompletion(
    afterDownward,
    [target.parentId],
    completedDateISO,
    options?.impedimentResolveMeta
  );
}

/**
 * Parses YYYY-MM-DD into UTC midnight epoch ms for deterministic date comparison.
 */
export function parseDateUTC(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function matchesDueFilter(
  dueDate: string | null,
  dueFilter: DueFilter,
  referenceDateISO: string
): boolean {
  if (dueFilter === 'all') return true;
  if (dueFilter === 'no-date') return !dueDate;
  if (!dueDate) return false;

  const refMs = parseDateUTC(referenceDateISO);
  const dueMs = parseDateUTC(dueDate);
  const diffDays = Math.round((dueMs - refMs) / (1000 * 60 * 60 * 24));

  if (dueFilter === 'overdue') return diffDays < 0;
  if (dueFilter === 'today') return diffDays === 0;
  if (dueFilter === '7d') return diffDays >= 0 && diffDays <= 7;
  if (dueFilter === '15d') return diffDays >= 0 && diffDays <= 15;
  if (dueFilter === '30d') return diffDays >= 0 && diffDays <= 30;
  return true;
}

export function resolveWorkItemStatus(
  item: WorkItem,
  progress?: ComputedProgress
): ItemStatus {
  if (item.status === 'encerrado') return 'encerrado';
  const isCompleted = progress ? progress.isCompleted : item.completed;
  if (isCompleted) return 'concluido';
  if (item.status === 'concluido') return 'em_andamento';
  return item.status;
}

export function matchesStatusFilter(
  item: WorkItem,
  statusFilter: StatusFilter = 'not_closed',
  progress?: ComputedProgress
): boolean {
  if (statusFilter === 'all') return true;
  const effectiveStatus = resolveWorkItemStatus(item, progress);
  if (statusFilter === 'not_closed') return effectiveStatus !== 'encerrado';
  return effectiveStatus === statusFilter;
}

export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesWorkItemSearch(
  item: WorkItem,
  searchQuery: string,
  usersById?: Record<string, User>
): boolean {
  const normalizedQuery = normalizeSearchText(searchQuery);
  if (!normalizedQuery) return true;

  const tokens = normalizedQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) return true;

  const assignee = item.assigneeId && usersById ? usersById[item.assigneeId] : undefined;
  const normalizedHaystack = normalizeSearchText(
    `${item.name} ${item.description} ${assignee?.name ?? ''}`
  );

  return tokens.every((token) => normalizedHaystack.includes(token));
}

export function filterWorkItems(params: {
  items: WorkItem[];
  user: User;
  projectsById: Record<string, Project>;
  usersById?: Record<string, User>;
  progressMap?: Record<string, ComputedProgress>;
  scope: ScopeMode;
  filters: FilterState;
  referenceDateISO: string;
}): WorkItem[] {
  const { items, user, projectsById, usersById, progressMap, scope, filters, referenceDateISO } =
    params;
  const effectiveStatusFilter = filters.statusFilter ?? 'not_closed';

  return items.filter((item) => {
    // 1. Role visibility check
    if (!isItemVisibleToUser(item, user, projectsById)) {
      return false;
    }

    // 2. Scope check (Minhas tarefas vs Meus projetos vs Projetos associados)
    // Visualizador sees projetos associados; Assistente always sees strictly own assigned items
    if (user.role !== 'visualizador' && user.role !== 'assistente') {
      if (scope === 'minhas_tarefas') {
        if (item.assigneeId !== user.id) return false;
      } else if (scope === 'meus_projetos') {
        const project = projectsById[item.projectId];
        if (!project || !isUserResponsibleForProject(project, user)) return false;
      } else {
        // projetos_associados
        const project = projectsById[item.projectId];
        if (!project || !isProjectVisibleToUser(project, user)) return false;
      }
    }

    // 3. Team filter (filters by the project's owner team)
    if (filters.teamId && filters.teamId !== 'all') {
      const project = projectsById[item.projectId];
      if (!project || project.teamId !== filters.teamId) {
        return false;
      }
    }

    // 4. Project filter (bypassed when globalSearch is enabled)
    if (!filters.globalSearch && filters.projectId !== 'all' && item.projectId !== filters.projectId) {
      return false;
    }

    // 4. Assignee filter
    if (filters.assigneeId !== 'all') {
      if (filters.assigneeId === 'unassigned') {
        if (item.assigneeId !== null) return false;
      } else if (item.assigneeId !== filters.assigneeId) {
        return false;
      }
    }

    // 4b. Assentamento allocation filter ("Alocado com")
    if (!matchesBreakdownAllocationFilter(item, filters.allocatedTo)) {
      return false;
    }

    // 5. Status filter (default hides 'encerrado')
    if (!matchesStatusFilter(item, effectiveStatusFilter, progressMap?.[item.id])) {
      return false;
    }

    // 6. Due date filter
    if (!matchesDueFilter(item.dueDate, filters.dueFilter, referenceDateISO)) {
      return false;
    }

    // 7. Search filter (matches task name, description, and assignee name)
    if (!matchesWorkItemSearch(item, filters.search, usersById)) {
      return false;
    }

    return true;
  });
}

export type MovePosition = 'before' | 'after' | 'inside';

/**
 * Reorders a WorkItem within its TaskList or nests it into an Etapa (`position === 'inside'`).
 * Prevents invalid cross-list moves, non-etapa nesting, and ancestor->descendant cycles.
 */
export function moveWorkItemInList(params: {
  items: WorkItem[];
  draggedId: string;
  targetId: string;
  position: MovePosition;
  allowedItemTypes?: ItemType[];
}): WorkItem[] {
  const { items, draggedId, targetId, position, allowedItemTypes } = params;
  if (!draggedId || !targetId || draggedId === targetId) return items;

  const itemsById = Object.fromEntries(items.map((it) => [it.id, it]));
  const dragged = itemsById[draggedId];
  const target = itemsById[targetId];
  if (!dragged || !target || dragged.listId !== target.listId) {
    return items;
  }

  if (allowedItemTypes && !allowedItemTypes.includes(dragged.itemType)) {
    return items;
  }

  if (position === 'inside' && target.itemType !== 'etapa') {
    return items;
  }

  const newParentId: string | null = position === 'inside' ? target.id : target.parentId;
  const oldParentId: string | null = dragged.parentId;

  // Prevent ancestor -> descendant cycle when moving an item (e.g. Etapa) inside its own subtree
  let cursor: string | null = newParentId;
  const visited = new Set<string>();
  while (cursor) {
    if (cursor === dragged.id || visited.has(cursor)) {
      return items;
    }
    visited.add(cursor);
    cursor = itemsById[cursor]?.parentId ?? null;
  }

  const listItems = items.filter((it) => it.listId === dragged.listId);
  const sortSiblings = (a: WorkItem, b: WorkItem) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.id.localeCompare(b.id);
  };

  const oldBucket = listItems
    .filter((it) => (it.parentId ?? null) === (oldParentId ?? null) && it.id !== dragged.id)
    .sort(sortSiblings);

  const newBucketBase =
    (oldParentId ?? null) === (newParentId ?? null)
      ? oldBucket
      : listItems
          .filter((it) => (it.parentId ?? null) === (newParentId ?? null) && it.id !== dragged.id)
          .sort(sortSiblings);

  const updatedDragged: WorkItem = {
    ...dragged,
    parentId: newParentId,
  };

  let newBucket: WorkItem[];
  if (position === 'inside') {
    newBucket = [...newBucketBase, updatedDragged];
  } else {
    const targetIdx = newBucketBase.findIndex((it) => it.id === target.id);
    if (targetIdx === -1) {
      newBucket = [...newBucketBase, updatedDragged];
    } else {
      const insertAt = position === 'before' ? targetIdx : targetIdx + 1;
      newBucket = [
        ...newBucketBase.slice(0, insertAt),
        updatedDragged,
        ...newBucketBase.slice(insertAt),
      ];
    }
  }

  const updatesById = new Map<string, WorkItem>();
  if ((oldParentId ?? null) !== (newParentId ?? null)) {
    oldBucket.forEach((it, idx) => {
      const nextOrder = idx + 1;
      if (it.order !== nextOrder) {
        updatesById.set(it.id, { ...it, order: nextOrder });
      }
    });
  }

  newBucket.forEach((it, idx) => {
    const nextOrder = idx + 1;
    const orig = itemsById[it.id];
    if (
      orig &&
      ((orig.parentId ?? null) !== (it.parentId ?? null) || orig.order !== nextOrder)
    ) {
      updatesById.set(it.id, { ...it, order: nextOrder });
    }
  });

  if (updatesById.size === 0) return items;
  return items.map((it) => updatesById.get(it.id) ?? it);
}

