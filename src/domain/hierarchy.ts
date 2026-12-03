import type {
  ComputedProgress,
  DueFilter,
  FilterState,
  ItemStatus,
  Project,
  ScopeMode,
  StatusFilter,
  User,
  WorkItem,
} from '../types/pm';
import { isItemVisibleToUser, isProjectVisibleToUser } from './permissions';

/**
 * Computes proportional completion for any WorkItem in the hierarchy:
 * Etapa -> Tarefa -> Marco.
 *
 * Rules:
 * - Leaf node (no children): 100% if `completed` is true, else 0%.
 * - Parent node (has children): proportional average of direct children's progress
 *   (e.g., 2 of 4 completed tasks = 50%). If a parent has 2 tasks and one task has
 *   1 of 2 marcos completed (50%) and the other task is 100%, parent = (50 + 100)/2 = 75%.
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
    return {
      percent: item.completed ? 100 : 0,
      completedUnits: item.completed ? 1 : 0,
      totalUnits: 1,
      isCompleted: item.completed,
    };
  }

  let sumPercent = 0;
  let completedChildren = 0;
  for (const child of children) {
    const childProg = computeItemProgress(child.id, itemsById, childrenMap);
    sumPercent += childProg.percent;
    if (childProg.isCompleted) {
      completedChildren += 1;
    }
  }

  const percent = Math.round(sumPercent / children.length);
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

  let totalPercent = 0;
  let completedRoots = 0;
  for (const root of roots) {
    const p = computeItemProgress(root.id, itemsById, childrenMap);
    totalPercent += p.percent;
    if (p.isCompleted) completedRoots += 1;
  }

  const percent = Math.round(totalPercent / roots.length);
  return {
    percent,
    completedUnits: completedRoots,
    totalUnits: roots.length,
    isCompleted: completedRoots === roots.length,
  };
}

/**
 * Toggles completion of an item and propagates state consistently:
 * - Downward: if parent is manually marked completed/uncompleted, all descendants align.
 * - Upward: parent recalculates whether all its direct children are completed;
 *   if all children are completed -> parent.completed = true & status = 'concluido'.
 *   if any child is not completed -> parent.completed = false (unless it has no children).
 */
export function toggleWorkItemCompletion(
  items: WorkItem[],
  targetId: string,
  nextCompleted?: boolean
): WorkItem[] {
  const { itemsById, childrenMap } = buildTreeMaps(items);
  const target = itemsById[targetId];
  if (!target) return items;

  const desired = nextCompleted !== undefined ? nextCompleted : !target.completed;
  const updatedMap: Record<string, WorkItem> = {};
  for (const item of items) {
    updatedMap[item.id] = { ...item };
  }

  // 1. Propagate downward to target and all descendants
  const applyDownward = (id: string, value: boolean) => {
    const current = updatedMap[id];
    if (!current) return;
    updatedMap[id] = {
      ...current,
      completed: value,
      status: value ? 'concluido' : current.status === 'concluido' ? 'em_andamento' : current.status,
    };
    const kids = childrenMap[id] ?? [];
    for (const kid of kids) {
      applyDownward(kid.id, value);
    }
  };

  applyDownward(targetId, desired);

  // 2. Propagate upward to ancestors
  let cursorParentId = target.parentId;
  while (cursorParentId && updatedMap[cursorParentId]) {
    const siblings = (childrenMap[cursorParentId] ?? []).map((c) => updatedMap[c.id]);
    const allDone = siblings.length > 0 && siblings.every((s) => s.completed);
    const anyDone = siblings.some((s) => s.completed || s.status === 'em_andamento');
    const parent = updatedMap[cursorParentId];
    updatedMap[cursorParentId] = {
      ...parent,
      completed: allDone,
      status: allDone
        ? 'concluido'
        : anyDone
          ? 'em_andamento'
          : parent.status === 'concluido'
            ? 'pendente'
            : parent.status,
    };
    cursorParentId = parent.parentId;
  }

  return items.map((item) => updatedMap[item.id]);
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

    // 2. Scope check (Minhas tarefas vs Projetos associados)
    // Visualizador sees projetos associados; Assistente always sees strictly own assigned items
    if (user.role !== 'visualizador' && user.role !== 'assistente') {
      if (scope === 'minhas_tarefas') {
        if (item.assigneeId !== user.id) return false;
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
