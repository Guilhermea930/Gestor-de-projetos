import type {
  ItemType,
  ListTemplate,
  Priority,
  TemplateItemBlueprint,
  WorkItem,
} from '../types/pm';

export const TEMPLATE_LIMITS = {
  NAME_MAX: 160,
  CATEGORY_MAX: 80,
  DESCRIPTION_MAX: 1000,
  ITEMS_MAX: 100,
  ITEM_NAME_MAX: 200,
  OFFSET_MIN: -3650,
  OFFSET_MAX: 3650,
} as const;

const VALID_ITEM_TYPES: ReadonlySet<ItemType> = new Set(['etapa', 'tarefa', 'marco']);
const VALID_PRIORITIES: ReadonlySet<Priority> = new Set(['baixa', 'normal', 'alta', 'urgente']);

export interface TemplateDraftInput {
  name: string;
  category: string;
  description: string;
  items: TemplateItemBlueprint[];
}

export type TemplateDraftOutput = Omit<ListTemplate, 'id' | 'tenantId' | 'updatedAt' | 'createdBy'>;

export type SanitizeTemplateDraftResult =
  | { ok: true; data: TemplateDraftOutput }
  | { ok: false; error: string };

export function createDefaultTemplateBuilderItems(): TemplateItemBlueprint[] {
  return [
    {
      tempId: 'b-1',
      parentTempId: null,
      itemType: 'etapa',
      name: 'Etapa 1: Planejamento Inicial',
      priority: 'alta',
      description: '',
      offsetDays: 5,
      checklistTitles: [],
    },
    {
      tempId: 'b-2',
      parentTempId: 'b-1',
      itemType: 'tarefa',
      name: 'Definir responsáveis e cronograma',
      priority: 'normal',
      description: '',
      offsetDays: 3,
      checklistTitles: [],
    },
  ];
}

export function cloneTemplateItems(items: TemplateItemBlueprint[]): TemplateItemBlueprint[] {
  return items.map((item) => ({
    tempId: item.tempId,
    parentTempId: item.parentTempId ?? null,
    itemType: VALID_ITEM_TYPES.has(item.itemType) ? item.itemType : 'tarefa',
    name: item.name ?? '',
    priority: VALID_PRIORITIES.has(item.priority) ? item.priority : 'normal',
    description: item.description ?? '',
    offsetDays:
      typeof item.offsetDays === 'number' && Number.isFinite(item.offsetDays)
        ? Math.trunc(item.offsetDays)
        : null,
    checklistTitles: Array.isArray(item.checklistTitles) ? [...item.checklistTitles] : [],
    ...(Array.isArray(item.breakdownTitles) && item.breakdownTitles.length > 0
      ? { breakdownTitles: [...item.breakdownTitles] }
      : {}),
  }));
}

export function parseTemplateOffsetDays(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return null;
  const intVal = Math.trunc(parsed);
  return Math.max(TEMPLATE_LIMITS.OFFSET_MIN, Math.min(TEMPLATE_LIMITS.OFFSET_MAX, intVal));
}

export function getDescendantTempIds(
  items: TemplateItemBlueprint[],
  rootTempId: string
): Set<string> {
  const descendants = new Set<string>();
  const queue: string[] = [rootTempId];
  const visited = new Set<string>([rootTempId]);

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    for (const item of items) {
      if (item.parentTempId === currentId && !visited.has(item.tempId)) {
        visited.add(item.tempId);
        descendants.add(item.tempId);
        queue.push(item.tempId);
      }
    }
  }

  return descendants;
}

export function getValidParentOptionsForTemplateItem(
  items: TemplateItemBlueprint[],
  itemTempId: string
): TemplateItemBlueprint[] {
  const descendants = getDescendantTempIds(items, itemTempId);
  return items.filter(
    (candidate) =>
      candidate.tempId !== itemTempId &&
      candidate.itemType !== 'marco' &&
      !descendants.has(candidate.tempId)
  );
}

export function getTemplateItemDepth(
  items: TemplateItemBlueprint[],
  item: TemplateItemBlueprint
): number {
  const byId = new Map(items.map((entry) => [entry.tempId, entry]));
  let depth = 0;
  let currentParentId = item.parentTempId;
  const seen = new Set<string>([item.tempId]);

  while (currentParentId && !seen.has(currentParentId) && depth < 4) {
    const parent = byId.get(currentParentId);
    if (!parent) break;
    seen.add(currentParentId);
    depth += 1;
    currentParentId = parent.parentTempId;
  }

  return depth;
}

export type TemplateItemPatch = Partial<
  Pick<
    TemplateItemBlueprint,
    | 'name'
    | 'itemType'
    | 'parentTempId'
    | 'priority'
    | 'offsetDays'
    | 'description'
    | 'breakdownTitles'
  >
>;

export function parseTemplateBreakdownInput(raw: string): string[] {
  return raw
    .split(/[,;\n|]+/)
    .map((part) => part.trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 50);
}

export function updateTemplateItemInList(
  items: TemplateItemBlueprint[],
  tempId: string,
  patch: TemplateItemPatch
): TemplateItemBlueprint[] {
  const target = items.find((item) => item.tempId === tempId);
  if (!target) return items;

  const validParents = new Set(
    getValidParentOptionsForTemplateItem(items, tempId).map((candidate) => candidate.tempId)
  );

  const nextType: ItemType =
    patch.itemType && VALID_ITEM_TYPES.has(patch.itemType) ? patch.itemType : target.itemType;

  let nextParentTempId: string | null =
    patch.parentTempId !== undefined ? patch.parentTempId : target.parentTempId;

  if (nextType === 'etapa') {
    nextParentTempId = null;
  } else if (nextParentTempId && !validParents.has(nextParentTempId)) {
    nextParentTempId = null;
  }

  const nextPriority: Priority =
    patch.priority && VALID_PRIORITIES.has(patch.priority) ? patch.priority : target.priority;

  const nextOffsetDays =
    patch.offsetDays !== undefined
      ? typeof patch.offsetDays === 'number' && Number.isFinite(patch.offsetDays)
        ? Math.max(
            TEMPLATE_LIMITS.OFFSET_MIN,
            Math.min(TEMPLATE_LIMITS.OFFSET_MAX, Math.trunc(patch.offsetDays))
          )
        : null
      : target.offsetDays;

  const rawNextBreakdowns =
    nextType === 'etapa'
      ? undefined
      : patch.breakdownTitles !== undefined
        ? patch.breakdownTitles
        : target.breakdownTitles;

  return items.map((item) => {
    if (item.tempId === tempId) {
      const nextItem: TemplateItemBlueprint = {
        ...item,
        name: patch.name !== undefined ? patch.name : item.name,
        itemType: nextType,
        parentTempId: nextParentTempId,
        priority: nextPriority,
        offsetDays: nextOffsetDays,
        description: patch.description !== undefined ? patch.description : item.description,
      };
      if (rawNextBreakdowns && rawNextBreakdowns.length > 0) {
        nextItem.breakdownTitles = rawNextBreakdowns;
      } else {
        delete nextItem.breakdownTitles;
      }
      return nextItem;
    }

    if (nextType === 'marco' && item.parentTempId === tempId) {
      return {
        ...item,
        parentTempId: null,
      };
    }

    return item;
  });
}

export function removeTemplateItemCascade(
  items: TemplateItemBlueprint[],
  tempId: string
): TemplateItemBlueprint[] {
  const toRemove = getDescendantTempIds(items, tempId);
  toRemove.add(tempId);
  return items.filter((item) => !toRemove.has(item.tempId));
}

export function moveTemplateItem(
  items: TemplateItemBlueprint[],
  tempId: string,
  direction: 'up' | 'down'
): TemplateItemBlueprint[] {
  const idx = items.findIndex((item) => item.tempId === tempId);
  if (idx === -1) return items;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= items.length) return items;

  const next = [...items];
  const [moved] = next.splice(idx, 1);
  next.splice(swapIdx, 0, moved);
  return next;
}

export function sanitizeTemplateDraft(draft: TemplateDraftInput): SanitizeTemplateDraftResult {
  const cleanName = draft.name.trim().slice(0, TEMPLATE_LIMITS.NAME_MAX);
  if (!cleanName) {
    return { ok: false, error: 'Informe um nome para o modelo.' };
  }

  const boundedItems = (draft.items ?? []).slice(0, TEMPLATE_LIMITS.ITEMS_MAX);
  if (boundedItems.length === 0) {
    return { ok: false, error: 'Adicione ao menos um item na estrutura do modelo.' };
  }

  const normalizedItems: TemplateItemBlueprint[] = [];
  const seenTempIds = new Set<string>();

  for (let i = 0; i < boundedItems.length; i += 1) {
    const raw = boundedItems[i];
    const cleanItemName = (raw.name ?? '').trim().slice(0, TEMPLATE_LIMITS.ITEM_NAME_MAX);
    if (!cleanItemName) {
      return {
        ok: false,
        error: `O item #${i + 1} da estrutura precisa ter um nome preenchido.`,
      };
    }

    const baseTempId = (raw.tempId ?? '').trim() || `tpl-item-${i + 1}`;
    const uniqueTempId = seenTempIds.has(baseTempId) ? `${baseTempId}-${i + 1}` : baseTempId;
    seenTempIds.add(uniqueTempId);

    const itemType: ItemType = VALID_ITEM_TYPES.has(raw.itemType) ? raw.itemType : 'tarefa';
    const priority: Priority = VALID_PRIORITIES.has(raw.priority) ? raw.priority : 'normal';
    const offsetDays =
      typeof raw.offsetDays === 'number' && Number.isFinite(raw.offsetDays)
        ? Math.max(
            TEMPLATE_LIMITS.OFFSET_MIN,
            Math.min(TEMPLATE_LIMITS.OFFSET_MAX, Math.trunc(raw.offsetDays))
          )
        : null;

    normalizedItems.push({
      tempId: uniqueTempId,
      parentTempId: itemType === 'etapa' ? null : (raw.parentTempId ?? null),
      itemType,
      name: cleanItemName,
      priority,
      description: (raw.description ?? '').trim().slice(0, TEMPLATE_LIMITS.DESCRIPTION_MAX),
      offsetDays,
      checklistTitles: Array.isArray(raw.checklistTitles)
        ? raw.checklistTitles
            .map((title) => String(title ?? '').trim().slice(0, 200))
            .filter(Boolean)
            .slice(0, 50)
        : [],
      ...(itemType !== 'etapa' &&
      Array.isArray(raw.breakdownTitles) &&
      raw.breakdownTitles.length > 0
        ? {
            breakdownTitles: raw.breakdownTitles
              .map((title) => String(title ?? '').trim().slice(0, 200))
              .filter(Boolean)
              .slice(0, 50),
          }
        : {}),
    });
  }

  const byId = new Map(normalizedItems.map((item) => [item.tempId, item]));
  const finalItems = normalizedItems.map((item) => {
    if (item.itemType === 'etapa' || !item.parentTempId) {
      return { ...item, parentTempId: null };
    }
    const parent = byId.get(item.parentTempId);
    if (!parent || parent.tempId === item.tempId || parent.itemType === 'marco') {
      return { ...item, parentTempId: null };
    }

    // Break any cycle by walking ancestors
    const visited = new Set<string>([item.tempId]);
    let cursor: TemplateItemBlueprint | undefined = parent;
    while (cursor) {
      if (visited.has(cursor.tempId)) {
        return { ...item, parentTempId: null };
      }
      visited.add(cursor.tempId);
      cursor = cursor.parentTempId ? byId.get(cursor.parentTempId) : undefined;
    }

    return item;
  });

  const parentTempIdsWithChildren = new Set<string>();
  for (const item of finalItems) {
    if (item.parentTempId) parentTempIdsWithChildren.add(item.parentTempId);
  }
  const leafSafeItems = finalItems.map((item): TemplateItemBlueprint => {
    if (
      item.breakdownTitles &&
      item.breakdownTitles.length > 0 &&
      (item.itemType === 'etapa' || parentTempIdsWithChildren.has(item.tempId))
    ) {
      const { breakdownTitles: _ignored, ...rest } = item;
      return rest;
    }
    return item;
  });

  return {
    ok: true,
    data: {
      name: cleanName,
      category: (draft.category ?? '').trim().slice(0, TEMPLATE_LIMITS.CATEGORY_MAX) || 'Geral',
      description: (draft.description ?? '').trim().slice(0, TEMPLATE_LIMITS.DESCRIPTION_MAX),
      items: leafSafeItems,
    },
  };
}

export function buildUpdatedTemplateRecord(
  existing: ListTemplate,
  draft: TemplateDraftOutput,
  updatedDateISO: string
): ListTemplate {
  return {
    id: existing.id,
    tenantId: existing.tenantId,
    createdBy: existing.createdBy,
    name: draft.name,
    category: draft.category,
    description: draft.description,
    items: cloneTemplateItems(draft.items),
    updatedAt: updatedDateISO,
  };
}

function parseTemplateISODateUTC(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function convertWorkItemsToTemplateBlueprints(
  listItems: WorkItem[],
  referenceDateISO: string
): TemplateItemBlueprint[] {
  if (!listItems || listItems.length === 0) return [];

  const listItemIds = new Set(listItems.map((item) => item.id));
  const childrenByParent = new Map<string | null, WorkItem[]>();

  for (const item of listItems) {
    const effectiveParentId =
      item.parentId && listItemIds.has(item.parentId) ? item.parentId : null;
    const siblings = childrenByParent.get(effectiveParentId) ?? [];
    siblings.push(item);
    childrenByParent.set(effectiveParentId, siblings);
  }

  for (const siblings of childrenByParent.values()) {
    siblings.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  }

  // Depth-first traversal so parent blueprints always appear before children
  const ordered: WorkItem[] = [];
  const visited = new Set<string>();
  const visit = (node: WorkItem) => {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    ordered.push(node);
    const kids = childrenByParent.get(node.id) ?? [];
    for (const child of kids) {
      visit(child);
    }
  };

  for (const root of childrenByParent.get(null) ?? []) {
    visit(root);
  }
  for (const item of listItems) {
    visit(item);
  }

  const bounded = ordered.slice(0, TEMPLATE_LIMITS.ITEMS_MAX);

  // Anchor date: earliest valid startDate or dueDate among the items, or referenceDateISO
  const candidateTimestamps: number[] = [];
  for (const item of bounded) {
    const startTs = parseTemplateISODateUTC(item.startDate);
    if (startTs !== null) candidateTimestamps.push(startTs);
    const dueTs = parseTemplateISODateUTC(item.dueDate);
    if (dueTs !== null) candidateTimestamps.push(dueTs);
  }
  const anchorTs =
    candidateTimestamps.length > 0
      ? Math.min(...candidateTimestamps)
      : parseTemplateISODateUTC(referenceDateISO);

  const idToTempId = new Map<string, string>();
  const idToType = new Map<string, ItemType>();
  bounded.forEach((item, idx) => {
    idToTempId.set(item.id, `src-${idx + 1}`);
    idToType.set(item.id, item.itemType);
  });

  return bounded.map((item) => {
    const tempId = idToTempId.get(item.id)!;
    const itemType: ItemType = VALID_ITEM_TYPES.has(item.itemType) ? item.itemType : 'tarefa';
    let parentTempId: string | null = null;
    if (itemType !== 'etapa' && item.parentId && idToTempId.has(item.parentId)) {
      const parentType = idToType.get(item.parentId);
      if (parentType && parentType !== 'marco') {
        parentTempId = idToTempId.get(item.parentId) ?? null;
      }
    }

    const dueTs = parseTemplateISODateUTC(item.dueDate);
    let offsetDays: number | null = null;
    if (dueTs !== null && anchorTs !== null) {
      const diff = Math.round((dueTs - anchorTs) / 86_400_000);
      offsetDays = Math.max(
        TEMPLATE_LIMITS.OFFSET_MIN,
        Math.min(TEMPLATE_LIMITS.OFFSET_MAX, diff)
      );
    }

    return {
      tempId,
      parentTempId,
      itemType,
      name: (item.name || 'Item').trim().slice(0, TEMPLATE_LIMITS.ITEM_NAME_MAX) || 'Item',
      priority: VALID_PRIORITIES.has(item.priority) ? item.priority : 'normal',
      description: (item.description ?? '').trim().slice(0, TEMPLATE_LIMITS.DESCRIPTION_MAX),
      offsetDays,
      checklistTitles: (item.checklist ?? [])
        .map((c) => (c.title ?? '').trim())
        .filter(Boolean)
        .slice(0, 50),
      ...(itemType !== 'etapa' &&
      item.breakdownEnabled &&
      Array.isArray(item.breakdownItems) &&
      item.breakdownItems.length > 0
        ? {
            breakdownTitles: item.breakdownItems
              .map((b) => (b.title ?? '').trim().slice(0, 200))
              .filter(Boolean)
              .slice(0, 50),
          }
        : {}),
    };
  });
}

export function buildDuplicatedTemplateDraft(
  source: ListTemplate,
  existingNames: string[]
): TemplateDraftOutput {
  const taken = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const rawBase = (source.name ?? 'Modelo').trim() || 'Modelo';
  const strippedBase = rawBase.replace(/\s*\(Cópia(?:\s+\d+)?\)$/i, '').trim() || rawBase;

  let suffix = ' (Cópia)';
  let counter = 2;
  let candidate = `${strippedBase.slice(0, TEMPLATE_LIMITS.NAME_MAX - suffix.length)}${suffix}`;

  while (taken.has(candidate.trim().toLowerCase()) && counter < 200) {
    suffix = ` (Cópia ${counter})`;
    candidate = `${strippedBase.slice(0, TEMPLATE_LIMITS.NAME_MAX - suffix.length)}${suffix}`;
    counter += 1;
  }

  const cloned = cloneTemplateItems(source.items ?? []);
  const idMap = new Map<string, string>();
  cloned.forEach((item, idx) => {
    idMap.set(item.tempId, `dup-${idx + 1}`);
  });

  const remappedItems: TemplateItemBlueprint[] = cloned.map((item) => ({
    ...item,
    tempId: idMap.get(item.tempId)!,
    parentTempId:
      item.parentTempId && idMap.has(item.parentTempId)
        ? (idMap.get(item.parentTempId) ?? null)
        : null,
  }));

  return {
    name: candidate.slice(0, TEMPLATE_LIMITS.NAME_MAX),
    category: (source.category ?? '').trim().slice(0, TEMPLATE_LIMITS.CATEGORY_MAX) || 'Geral',
    description: (source.description ?? '').trim().slice(0, TEMPLATE_LIMITS.DESCRIPTION_MAX),
    items: remappedItems,
  };
}
