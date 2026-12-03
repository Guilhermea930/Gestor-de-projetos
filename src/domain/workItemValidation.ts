import type { WorkItem } from '../types/pm';

export type WorkItemCollisionKind = 'exact_id' | 'firestore_doc_id' | 'empty_id';

export interface WorkItemCollisionEntry {
  index: number;
  id: string;
  name: string;
  projectId: string;
  listId: string;
  parentId: string | null;
  itemType: WorkItem['itemType'];
  completed: boolean;
}

export interface WorkItemIdCollision {
  normalizedId: string;
  collisionKind: WorkItemCollisionKind;
  differsInContent: boolean;
  entries: WorkItemCollisionEntry[];
}

export interface WorkItemUniquenessValidationResult {
  isValid: boolean;
  totalItems: number;
  uniqueIdsCount: number;
  collisions: WorkItemIdCollision[];
  collidingIds: Set<string>;
  message: string | null;
}

export function normalizeWorkItemFirestoreId(id: string): string {
  return String(id ?? '')
    .trim()
    .replace(/\//g, '_');
}

function itemsDifferInContent(a: WorkItem, b: WorkItem): boolean {
  return (
    a.name !== b.name ||
    a.projectId !== b.projectId ||
    a.listId !== b.listId ||
    a.parentId !== b.parentId ||
    a.itemType !== b.itemType ||
    a.order !== b.order ||
    a.assigneeId !== b.assigneeId
  );
}

export function validateWorkItemIdUniqueness(
  items: WorkItem[],
  incomingItems: WorkItem[] = []
): WorkItemUniquenessValidationResult {
  const combined = incomingItems.length > 0 ? [...items, ...incomingItems] : items;
  const groups = new Map<string, { item: WorkItem; index: number }[]>();
  const emptyEntries: { item: WorkItem; index: number }[] = [];

  combined.forEach((item, index) => {
    const normalized = normalizeWorkItemFirestoreId(item.id);
    if (!normalized) {
      emptyEntries.push({ item, index });
      return;
    }
    const list = groups.get(normalized);
    if (list) {
      list.push({ item, index });
    } else {
      groups.set(normalized, [{ item, index }]);
    }
  });

  const collisions: WorkItemIdCollision[] = [];
  const collidingIds = new Set<string>();

  if (emptyEntries.length > 0) {
    collisions.push({
      normalizedId: '',
      collisionKind: 'empty_id',
      differsInContent: emptyEntries.length > 1,
      entries: emptyEntries.map(({ item, index }) => ({
        index,
        id: String(item.id ?? ''),
        name: item.name,
        projectId: item.projectId,
        listId: item.listId,
        parentId: item.parentId,
        itemType: item.itemType,
        completed: item.completed,
      })),
    });
    collidingIds.add('');
  }

  for (const [normalizedId, group] of groups.entries()) {
    if (group.length < 2) continue;

    const rawIds = new Set(group.map(({ item }) => item.id));
    const collisionKind: WorkItemCollisionKind =
      rawIds.size === 1 ? 'exact_id' : 'firestore_doc_id';

    const first = group[0].item;
    const differsInContent = group.some(({ item }) => itemsDifferInContent(first, item));

    collisions.push({
      normalizedId,
      collisionKind,
      differsInContent,
      entries: group.map(({ item, index }) => ({
        index,
        id: item.id,
        name: item.name,
        projectId: item.projectId,
        listId: item.listId,
        parentId: item.parentId,
        itemType: item.itemType,
        completed: item.completed,
      })),
    });

    collidingIds.add(normalizedId);
    for (const { item } of group) {
      collidingIds.add(item.id);
    }
  }

  if (collisions.length === 0) {
    return {
      isValid: true,
      totalItems: combined.length,
      uniqueIdsCount: groups.size,
      collisions: [],
      collidingIds,
      message: null,
    };
  }

  const summaryParts = collisions.map((c) => {
    if (c.collisionKind === 'empty_id') {
      return `${c.entries.length} item(ns) sem ID válido`;
    }
    const labels = c.entries.map((e) => `"${e.name}" (id=${e.id})`).join(' e ');
    return `ID "${c.normalizedId}" compartilhado por ${labels}`;
  });

  return {
    isValid: false,
    totalItems: combined.length,
    uniqueIdsCount: groups.size,
    collisions,
    collidingIds,
    message: `Colisão de IDs detectada na lista de itens (${collisions.length} ocorrência(s)): ${summaryParts.join('; ')}.`,
  };
}

export function hasAffectedItemCollision(
  validation: WorkItemUniquenessValidationResult,
  targetIds: string[]
): boolean {
  if (validation.isValid || targetIds.length === 0) return false;
  return targetIds.some((id) => {
    const normalized = normalizeWorkItemFirestoreId(id);
    return validation.collidingIds.has(id) || validation.collidingIds.has(normalized);
  });
}

export function deduplicateWorkItemsPreservingFirst(items: WorkItem[]): WorkItem[] {
  const seen = new Set<string>();
  const result: WorkItem[] = [];
  for (const item of items) {
    const normalized = normalizeWorkItemFirestoreId(item.id);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(item);
  }
  return result;
}
