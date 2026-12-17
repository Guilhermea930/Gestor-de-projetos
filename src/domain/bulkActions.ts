import type {
  ComputedProgress,
  ItemStatus,
  Project,
  ScheduleStatus,
  TaskList,
  User,
  WorkItem,
} from '../types/pm';
import { cleanDependenciesOnDelete, getDependencySummary } from './dependencies';
import {
  computeAllProgress,
  getChecklistCompletionBlock,
  reconcileAncestorCompletion,
  resolveOpenImpedimentsOnItem,
  toggleWorkItemCompletion,
  type ImpedimentAutoResolveMeta,
} from './hierarchy';
import {
  canDeleteItems,
  canEditOperationalFields,
  canEditScheduleStructure,
  canToggleCompletion,
  getAllowedItemTypesForList,
  isListVersioned,
  isProjectVisibleToUser,
} from './permissions';
import { canMutateTenantProject } from './security';

export function collectDescendantIds(
  items: WorkItem[],
  seedIds: Iterable<string>
): Set<string> {
  const result = new Set<string>(seedIds);
  let added = true;
  while (added) {
    added = false;
    for (const item of items) {
      if (item.parentId && result.has(item.parentId) && !result.has(item.id)) {
        result.add(item.id);
        added = true;
      }
    }
  }
  return result;
}

export interface BulkStatusChangeResult {
  nextItems: WorkItem[];
  updatedIds: string[];
  skippedBlockedIds: string[];
  skippedUnauthorizedIds: string[];
}

export function applyBulkStatusChange(params: {
  items: WorkItem[];
  selectedIds: string[];
  nextStatus: ItemStatus;
  user: User;
  projectsById: Record<string, Project>;
  progressMap: Record<string, ComputedProgress>;
  isTenantBlocked?: boolean;
  completedDateISO?: string;
  impedimentResolveMeta?: ImpedimentAutoResolveMeta;
}): BulkStatusChangeResult {
  const {
    items,
    selectedIds,
    nextStatus,
    user,
    projectsById,
    isTenantBlocked = false,
    completedDateISO,
    impedimentResolveMeta,
  } = params;
  const effectiveResolveMeta: ImpedimentAutoResolveMeta = {
    resolvedByName: impedimentResolveMeta?.resolvedByName ?? user.name,
    ...(impedimentResolveMeta?.resolvedAt ? { resolvedAt: impedimentResolveMeta.resolvedAt } : {}),
  };

  if (isTenantBlocked || selectedIds.length === 0) {
    return {
      nextItems: items,
      updatedIds: [],
      skippedBlockedIds: [],
      skippedUnauthorizedIds: [],
    };
  }

  const uniqueSelectedIds = Array.from(new Set(selectedIds));
  const initialById = Object.fromEntries(items.map((it) => [it.id, it]));
  let working = items;
  const updatedSet = new Set<string>();
  const skippedUnauthorizedIds: string[] = [];
  const authorizedIds: string[] = [];

  for (const id of uniqueSelectedIds) {
    const target = initialById[id];
    if (!target) continue;
    const requiresCompletionChange = nextStatus === 'concluido' || nextStatus === 'encerrado' || target.completed;
    const project = projectsById[target.projectId] ?? null;
    const hasOperationalPerm = canEditOperationalFields(user.role, target, user.id, project);
    const hasCompletionPerm = !requiresCompletionChange || canToggleCompletion(user.role, target, user.id);
    if (
      !canMutateTenantProject(user, projectsById[target.projectId], isTenantBlocked) ||
      !hasOperationalPerm ||
      !hasCompletionPerm
    ) {
      skippedUnauthorizedIds.push(id);
      continue;
    }
    authorizedIds.push(id);
  }

  if (nextStatus === 'concluido') {
    let remaining = [...authorizedIds];
    let madeProgress = true;
    while (madeProgress && remaining.length > 0) {
      madeProgress = false;
      const nextRemaining: string[] = [];
      for (const id of remaining) {
        const currentById = Object.fromEntries(working.map((it) => [it.id, it]));
        const currentProgress = computeAllProgress(working);
        const target = currentById[id];
        if (!target) continue;
        if (
          getDependencySummary(id, working, currentById, currentProgress).isFinishBlocked ||
          getChecklistCompletionBlock(id, working).blocked
        ) {
          nextRemaining.push(id);
          continue;
        }
        if (!target.completed) {
          working = toggleWorkItemCompletion(working, id, true, completedDateISO, {
            impedimentResolveMeta: effectiveResolveMeta,
          });
        } else if (target.status !== 'concluido') {
          working = working.map((it) =>
            it.id === id
              ? resolveOpenImpedimentsOnItem(
                  { ...it, status: 'concluido' as const },
                  effectiveResolveMeta
                )
              : it
          );
        } else {
          working = working.map((it) =>
            it.id === id ? resolveOpenImpedimentsOnItem(it, effectiveResolveMeta) : it
          );
        }
        updatedSet.add(id);
        madeProgress = true;
      }
      remaining = nextRemaining;
    }

    return {
      nextItems: working,
      updatedIds: authorizedIds.filter((id) => updatedSet.has(id)),
      skippedBlockedIds: remaining,
      skippedUnauthorizedIds,
    };
  }

  const skippedBlockedIds: string[] = [];
  const isStartingStatus = nextStatus === 'em_andamento' || nextStatus === 'revisao';

  for (const id of authorizedIds) {
    const currentById = Object.fromEntries(working.map((it) => [it.id, it]));
    const currentProgress = computeAllProgress(working);
    const target = currentById[id];
    if (!target) continue;
    const depSummary = getDependencySummary(id, working, currentById, currentProgress);
    if (isStartingStatus && depSummary.isStartBlocked) {
      skippedBlockedIds.push(id);
      continue;
    }
    if (nextStatus === 'encerrado' && depSummary.isFinishBlocked) {
      skippedBlockedIds.push(id);
      continue;
    }
    if (target.completed) {
      working = toggleWorkItemCompletion(working, id, false);
    }
    working = working.map((it) =>
      it.id === id
        ? {
            ...it,
            status: nextStatus,
            completed: false,
            completedDate: nextStatus === 'encerrado' ? (it.completedDate ?? completedDateISO ?? null) : null,
          }
        : it
    );
    updatedSet.add(id);
  }

  const affectedParentIds = Array.from(updatedSet)
    .map((id) => initialById[id]?.parentId)
    .filter((pid): pid is string => Boolean(pid));
  if (affectedParentIds.length > 0) {
    working = reconcileAncestorCompletion(
      working,
      affectedParentIds,
      completedDateISO,
      effectiveResolveMeta
    );
  }

  return {
    nextItems: working,
    updatedIds: authorizedIds.filter((id) => updatedSet.has(id)),
    skippedBlockedIds,
    skippedUnauthorizedIds,
  };
}

export interface BulkMoveToListResult {
  nextItems: WorkItem[];
  movedIds: string[];
  detachedParentIds: string[];
}

export function applyBulkMoveToList(params: {
  items: WorkItem[];
  selectedIds: string[];
  targetListId: string;
  projectId: string;
  projectLists: TaskList[];
  user: User;
  project: Project | undefined;
  scheduleStatus: ScheduleStatus;
  isTenantBlocked?: boolean;
}): BulkMoveToListResult {
  const {
    items,
    selectedIds,
    targetListId,
    projectId,
    projectLists,
    user,
    project,
    scheduleStatus,
    isTenantBlocked = false,
  } = params;

  if (
    isTenantBlocked ||
    selectedIds.length === 0 ||
    !canMutateTenantProject(user, project, isTenantBlocked) ||
    !project ||
    !isProjectVisibleToUser(project, user)
  ) {
    return { nextItems: items, movedIds: [], detachedParentIds: [] };
  }

  const targetList = projectLists.find(
    (l) => l.id === targetListId && l.projectId === projectId
  );
  if (!targetList || !canEditScheduleStructure(user.role, scheduleStatus, isListVersioned(targetList), project, user)) {
    return { nextItems: items, movedIds: [], detachedParentIds: [] };
  }

  const allowedTypesInTarget = new Set(getAllowedItemTypesForList(targetList));
  const listsById = Object.fromEntries(projectLists.map((l) => [l.id, l]));
  const projectItems = items.filter((it) => it.projectId === projectId);
  const projectItemIds = new Set(projectItems.map((it) => it.id));
  const seedIds = selectedIds.filter((id) => {
    if (!projectItemIds.has(id)) return false;
    const item = projectItems.find((it) => it.id === id);
    if (!item) return false;
    return canEditScheduleStructure(user.role, scheduleStatus, isListVersioned(listsById[item.listId]), project, user);
  });
  if (seedIds.length === 0) {
    return { nextItems: items, movedIds: [], detachedParentIds: [] };
  }

  // Move descendants alongside selected parents so the hierarchy remains intact inside the target list.
  const expandedIds = collectDescendantIds(projectItems, seedIds);
  const movingItems = projectItems.filter(
    (it) => expandedIds.has(it.id) && it.listId !== targetListId
  );
  if (movingItems.length === 0) {
    return { nextItems: items, movedIds: [], detachedParentIds: [] };
  }
  if (movingItems.some((it) => !allowedTypesInTarget.has(it.itemType))) {
    return { nextItems: items, movedIds: [], detachedParentIds: [] };
  }

  const movingSet = new Set(movingItems.map((it) => it.id));
  const detachedParentIds: string[] = [];
  let nextTopOrder =
    items
      .filter((it) => it.listId === targetListId && it.parentId === null)
      .reduce((max, it) => Math.max(max, it.order), 0) + 1;

  const movedIds: string[] = [];
  const nextItems = items.map((it) => {
    if (!movingSet.has(it.id)) return it;
    movedIds.push(it.id);

    const parentMovesWithIt = Boolean(it.parentId && expandedIds.has(it.parentId));
    if (it.parentId && !parentMovesWithIt) {
      detachedParentIds.push(it.id);
    }

    const nextParentId = parentMovesWithIt ? it.parentId : null;
    const nextOrder = nextParentId === null ? nextTopOrder++ : it.order;

    return {
      ...it,
      listId: targetListId,
      parentId: nextParentId,
      order: nextOrder,
    };
  });

  return {
    nextItems,
    movedIds,
    detachedParentIds,
  };
}

export interface BulkDeleteResult {
  nextItems: WorkItem[];
  deletedIds: Set<string>;
  deletedRootCount: number;
}

export function applyBulkDelete(params: {
  items: WorkItem[];
  selectedIds: string[];
  user: User;
  projectsById: Record<string, Project>;
  listsById?: Record<string, TaskList>;
  getScheduleStatus: (projectId: string) => ScheduleStatus;
  isTenantBlocked?: boolean;
}): BulkDeleteResult {
  const {
    items,
    selectedIds,
    user,
    projectsById,
    listsById = {},
    getScheduleStatus,
    isTenantBlocked = false,
  } = params;

  if (isTenantBlocked || selectedIds.length === 0) {
    return { nextItems: items, deletedIds: new Set(), deletedRootCount: 0 };
  }

  const itemsById = Object.fromEntries(items.map((it) => [it.id, it]));
  const authorizedRoots: string[] = [];
  for (const id of new Set(selectedIds)) {
    const target = itemsById[id];
    if (!target) continue;
    const project = projectsById[target.projectId];
    if (!canMutateTenantProject(user, project, isTenantBlocked)) {
      continue;
    }
    if (!project || !isProjectVisibleToUser(project, user)) {
      continue;
    }
    const listVersioned = isListVersioned(listsById[target.listId]);
    if (!canDeleteItems(user.role, getScheduleStatus(target.projectId), listVersioned, project, user)) {
      continue;
    }
    authorizedRoots.push(id);
  }

  if (authorizedRoots.length === 0) {
    return { nextItems: items, deletedIds: new Set(), deletedRootCount: 0 };
  }

  const deletedIds = collectDescendantIds(items, authorizedRoots);
  const nextItems = cleanDependenciesOnDelete(items, deletedIds);

  return {
    nextItems,
    deletedIds,
    deletedRootCount: authorizedRoots.length,
  };
}
