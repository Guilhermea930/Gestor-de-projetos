import type {
  BreakdownItem,
  ComputedProgress,
  DueFilter,
  ItemStatus,
  TaskList,
  WorkItem,
} from '../types/pm';
import { buildTreeMaps, matchesDueFilter, parseDateUTC } from './hierarchy';

export type OverviewDemandFilter = 'all' | 'pending' | 'overdue' | '7d' | '15d' | '30d';

export const OVERVIEW_DEMAND_FILTER_OPTIONS: Array<{
  value: OverviewDemandFilter;
  label: string;
  tone?: 'danger' | 'warn';
}> = [
  { value: 'all', label: 'Todas' },
  { value: 'pending', label: 'Em aberto' },
  { value: 'overdue', label: 'Vencidas', tone: 'danger' },
  { value: '7d', label: 'Próx. 7 dias', tone: 'warn' },
  { value: '15d', label: 'Próx. 15 dias' },
  { value: '30d', label: 'Próx. 30 dias' },
];

export const KANBAN_COLUMNS: Array<{
  status: ItemStatus;
  label: string;
  accentHex: string;
}> = [
  { status: 'pendente', label: 'Pendente', accentHex: '#6B7280' },
  { status: 'em_andamento', label: 'Em andamento', accentHex: '#2563EB' },
  { status: 'revisao', label: 'Em revisão', accentHex: '#D97706' },
  { status: 'concluido', label: 'Concluído', accentHex: '#16A34A' },
  { status: 'encerrado', label: 'Encerrado', accentHex: '#334155' },
];

export function getEffectiveItemStatus(
  item: WorkItem,
  progress?: ComputedProgress
): ItemStatus {
  if (item.status === 'encerrado') return 'encerrado';
  const isCompleted = progress ? progress.isCompleted : item.completed;
  if (isCompleted) return 'concluido';
  if (item.status === 'concluido') return 'em_andamento';
  return item.status;
}

export function filterOverviewDemands(params: {
  items: WorkItem[];
  filter: OverviewDemandFilter;
  progressMap: Record<string, ComputedProgress>;
  referenceDateISO: string;
}): WorkItem[] {
  const { items, filter, progressMap, referenceDateISO } = params;
  if (filter === 'all') return items;

  return items.filter((item) => {
    const effectiveStatus = getEffectiveItemStatus(item, progressMap[item.id]);
    const isClosedOrDone =
      (progressMap[item.id]?.isCompleted ?? item.completed) ||
      effectiveStatus === 'encerrado';

    if (isClosedOrDone) return false;
    if (filter === 'pending') return true;
    return matchesDueFilter(item.dueDate, filter as DueFilter, referenceDateISO);
  });
}

export function countOverviewDeadlines(params: {
  items: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  referenceDateISO: string;
}): {
  overdueCount: number;
  due7dCount: number;
  due15dCount: number;
  due30dCount: number;
} {
  const { items, progressMap, referenceDateISO } = params;
  let overdueCount = 0;
  let due7dCount = 0;
  let due15dCount = 0;
  let due30dCount = 0;

  for (const item of items) {
    const effectiveStatus = getEffectiveItemStatus(item, progressMap[item.id]);
    const isClosedOrDone =
      (progressMap[item.id]?.isCompleted ?? item.completed) ||
      effectiveStatus === 'encerrado';
    if (isClosedOrDone) continue;

    if (matchesDueFilter(item.dueDate, 'overdue', referenceDateISO)) overdueCount += 1;
    if (matchesDueFilter(item.dueDate, '7d', referenceDateISO)) due7dCount += 1;
    if (matchesDueFilter(item.dueDate, '15d', referenceDateISO)) due15dCount += 1;
    if (matchesDueFilter(item.dueDate, '30d', referenceDateISO)) due30dCount += 1;
  }

  return { overdueCount, due7dCount, due15dCount, due30dCount };
}

export function groupItemsByKanban(
  items: WorkItem[],
  progressMap: Record<string, ComputedProgress>
): Record<ItemStatus, WorkItem[]> {
  const grouped: Record<ItemStatus, WorkItem[]> = {
    pendente: [],
    em_andamento: [],
    revisao: [],
    concluido: [],
    encerrado: [],
  };

  for (const item of items) {
    const colStatus = getEffectiveItemStatus(item, progressMap[item.id]);
    grouped[colStatus].push(item);
  }

  return grouped;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function formatDateUTC(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysUTC(isoDate: string, days: number): string {
  return formatDateUTC(parseDateUTC(isoDate) + days * MS_PER_DAY);
}

export function diffDaysUTC(fromISO: string, toISO: string): number {
  return Math.round((parseDateUTC(toISO) - parseDateUTC(fromISO)) / MS_PER_DAY);
}

export interface GanttSpan {
  startISO: string | null;
  endISO: string | null;
  isMilestone: boolean;
  unscheduled: boolean;
}

/**
 * Computes the timeline start/end ISO dates for an item:
 * - If item has children with dates, parent spans min(childStart) .. max(childEnd, item.dueDate).
 * - If item is a 'marco' with dueDate: 1-day milestone point on dueDate.
 * - If item is a leaf 'tarefa' or 'etapa' with dueDate: uses explicit startDate if valid,
 *   otherwise defaults to a deterministic 4-day execution window ending on dueDate.
 * - If neither item nor descendants have dates: marked unscheduled.
 */
export function computeGanttItemSpan(
  itemId: string,
  itemsById: Record<string, WorkItem>,
  childrenMap: Record<string, WorkItem[]>
): GanttSpan {
  const item = itemsById[itemId];
  if (!item) {
    return { startISO: null, endISO: null, isMilestone: false, unscheduled: true };
  }

  const children = childrenMap[itemId] ?? [];
  if (children.length > 0) {
    let minStartMs: number | null = null;
    let maxEndMs: number | null = null;

    for (const child of children) {
      const childSpan = computeGanttItemSpan(child.id, itemsById, childrenMap);
      if (childSpan.startISO && childSpan.endISO) {
        const s = parseDateUTC(childSpan.startISO);
        const e = parseDateUTC(childSpan.endISO);
        if (minStartMs === null || s < minStartMs) minStartMs = s;
        if (maxEndMs === null || e > maxEndMs) maxEndMs = e;
      }
    }

    if (item.dueDate) {
      const dueMs = parseDateUTC(item.dueDate);
      if (maxEndMs === null || dueMs > maxEndMs) maxEndMs = dueMs;
      if (minStartMs === null) {
        minStartMs = dueMs - 4 * MS_PER_DAY;
      }
    }

    if (item.startDate) {
      const explicitStartMs = parseDateUTC(item.startDate);
      if (minStartMs === null || explicitStartMs < minStartMs) {
        minStartMs = explicitStartMs;
      }
    }

    if (minStartMs !== null && maxEndMs !== null) {
      if (minStartMs > maxEndMs) minStartMs = maxEndMs;
      return {
        startISO: formatDateUTC(minStartMs),
        endISO: formatDateUTC(maxEndMs),
        isMilestone: false,
        unscheduled: false,
      };
    }

    return { startISO: null, endISO: null, isMilestone: false, unscheduled: true };
  }

  if (!item.dueDate) {
    if (item.startDate) {
      return {
        startISO: item.startDate,
        endISO: item.startDate,
        isMilestone: item.itemType === 'marco',
        unscheduled: false,
      };
    }
    return {
      startISO: null,
      endISO: null,
      isMilestone: item.itemType === 'marco',
      unscheduled: true,
    };
  }

  if (item.itemType === 'marco') {
    return {
      startISO: item.dueDate,
      endISO: item.dueDate,
      isMilestone: true,
      unscheduled: false,
    };
  }

  const defaultDurationDays = item.itemType === 'etapa' ? 5 : 3;
  const endISO = item.dueDate;
  let startISO = item.startDate || addDaysUTC(endISO, -defaultDurationDays);
  if (parseDateUTC(startISO) > parseDateUTC(endISO)) {
    startISO = endISO;
  }

  return {
    startISO,
    endISO,
    isMilestone: false,
    unscheduled: false,
  };
}

export interface GanttDayCell {
  iso: string;
  dayOfMonth: string;
  weekdayShort: string;
  isWeekend: boolean;
  isToday: boolean;
}

export interface GanttWeekSpan {
  key: string;
  label: string;
  startIndex: number;
  dayCount: number;
}

export interface GanttTimeline {
  startISO: string;
  endISO: string;
  totalDays: number;
  todayOffsetDays: number | null;
  days: GanttDayCell[];
  weeks: GanttWeekSpan[];
}

const WEEKDAY_PT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MONTH_PT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

function getIsoWeekNumber(ms: number): number {
  const date = new Date(ms);
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / MS_PER_DAY + 1) / 7);
}

export function computeGanttTimeline(params: {
  spans: GanttSpan[];
  referenceDateISO: string;
  padBeforeDays?: number;
  padAfterDays?: number;
}): GanttTimeline {
  const { spans, referenceDateISO, padBeforeDays = 3, padAfterDays = 5 } = params;
  const refMs = parseDateUTC(referenceDateISO);

  let minMs = refMs - 5 * MS_PER_DAY;
  let maxMs = refMs + 14 * MS_PER_DAY;

  for (const s of spans) {
    if (s.startISO) {
      const ms = parseDateUTC(s.startISO);
      if (ms < minMs) minMs = ms;
    }
    if (s.endISO) {
      const ms = parseDateUTC(s.endISO);
      if (ms > maxMs) maxMs = ms;
    }
  }

  const startMs = minMs - padBeforeDays * MS_PER_DAY;
  const endMs = maxMs + padAfterDays * MS_PER_DAY;
  const startISO = formatDateUTC(startMs);
  const endISO = formatDateUTC(endMs);
  const totalDays = Math.max(1, diffDaysUTC(startISO, endISO) + 1);

  const days: GanttDayCell[] = [];
  const weeks: GanttWeekSpan[] = [];

  for (let i = 0; i < totalDays; i++) {
    const ms = startMs + i * MS_PER_DAY;
    const d = new Date(ms);
    const iso = formatDateUTC(ms);
    const dow = d.getUTCDay();
    const dayOfMonth = String(d.getUTCDate()).padStart(2, '0');
    const isWeekend = dow === 0 || dow === 6;

    days.push({
      iso,
      dayOfMonth,
      weekdayShort: WEEKDAY_PT[dow],
      isWeekend,
      isToday: iso === referenceDateISO,
    });

    // Group into Monday-Sunday weeks
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const mondayMs = ms + mondayOffset * MS_PER_DAY;
    const sundayMs = mondayMs + 6 * MS_PER_DAY;
    const mondayDate = new Date(mondayMs);
    const sundayDate = new Date(sundayMs);
    const weekNum = getIsoWeekNumber(mondayMs);
    const weekKey = formatDateUTC(mondayMs);

    const lastWeek = weeks[weeks.length - 1];
    if (lastWeek && lastWeek.key === weekKey) {
      lastWeek.dayCount += 1;
    } else {
      const mStart = MONTH_PT[mondayDate.getUTCMonth()];
      const mEnd = MONTH_PT[sundayDate.getUTCMonth()];
      const dStart = mondayDate.getUTCDate();
      const dEnd = sundayDate.getUTCDate();
      const rangeText =
        mStart === mEnd ? `${mStart} ${dStart} - ${dEnd}` : `${mStart} ${dStart} - ${mEnd} ${dEnd}`;
      weeks.push({
        key: weekKey,
        label: `S${weekNum} · ${rangeText}`,
        startIndex: i,
        dayCount: 1,
      });
    }
  }

  const todayIdx = diffDaysUTC(startISO, referenceDateISO);
  const todayOffsetDays = todayIdx >= 0 && todayIdx < totalDays ? todayIdx : null;

  return {
    startISO,
    endISO,
    totalDays,
    todayOffsetDays,
    days,
    weeks,
  };
}

export function getVisibleBreakdownItems(
  item: Pick<WorkItem, 'itemType' | 'breakdownEnabled' | 'breakdownItems'>,
  hasChildren: boolean
): BreakdownItem[] {
  if (
    hasChildren ||
    item.itemType === 'etapa' ||
    !item.breakdownEnabled ||
    !Array.isArray(item.breakdownItems) ||
    item.breakdownItems.length === 0
  ) {
    return [];
  }
  return item.breakdownItems;
}

export function collectExpandableItemIds(items: WorkItem[]): string[] {
  const { childrenMap } = buildTreeMaps(items);
  const expandableIds: string[] = [];
  for (const item of items) {
    const hasChildren = (childrenMap[item.id]?.length ?? 0) > 0;
    const hasBreakdown = getVisibleBreakdownItems(item, hasChildren).length > 0;
    if (hasChildren || hasBreakdown) {
      expandableIds.push(item.id);
    }
  }
  return expandableIds;
}

export function buildCollapsedNodesMap(
  expandableIds: string[],
  collapsed: boolean
): Record<string, boolean> {
  if (!collapsed) return {};
  const next: Record<string, boolean> = {};
  for (const id of expandableIds) {
    next[id] = true;
  }
  return next;
}

export function updateCollapsedNodesMap(
  prev: Record<string, boolean>,
  targetIds: string[],
  collapsed: boolean
): Record<string, boolean> {
  const next: Record<string, boolean> = { ...prev };
  for (const id of targetIds) {
    if (collapsed) {
      next[id] = true;
    } else {
      delete next[id];
    }
  }
  return next;
}

export interface BreakdownGanttSegment {
  item: BreakdownItem;
  startRatio: number;
  widthRatio: number;
}

export function computeBreakdownGanttSegments(
  breakdownItems: BreakdownItem[]
): BreakdownGanttSegment[] {
  if (breakdownItems.length === 0) return [];
  const weights = breakdownItems.map((b) =>
    typeof b.weight === 'number' && Number.isFinite(b.weight) && b.weight > 0 ? b.weight : 1
  );
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  if (totalWeight <= 0) return [];

  let cursor = 0;
  return breakdownItems.map((item, idx) => {
    const widthRatio = weights[idx] / totalWeight;
    const startRatio = cursor;
    cursor += widthRatio;
    return {
      item,
      startRatio,
      widthRatio,
    };
  });
}

export type GanttRow =
  | {
      kind: 'list';
      list: TaskList;
      itemCount: number;
    }
  | {
      kind: 'item';
      item: WorkItem;
      depth: number;
      hasChildren: boolean;
      hasBreakdown: boolean;
      isCollapsed: boolean;
      span: GanttSpan;
    }
  | {
      kind: 'breakdown';
      parentItem: WorkItem;
      breakdown: BreakdownItem;
      index: number;
      totalCount: number;
      depth: number;
      parentSpan: GanttSpan;
      segmentStartRatio: number;
      segmentWidthRatio: number;
    };

export function buildGanttRows(params: {
  lists: TaskList[];
  items: WorkItem[];
  allItems: WorkItem[];
  collapsedIds: Record<string, boolean>;
}): GanttRow[] {
  const { lists, items, allItems, collapsedIds } = params;
  const { itemsById: allById, childrenMap: allChildrenMap } = buildTreeMaps(allItems);
  const rows: GanttRow[] = [];

  for (const list of lists) {
    const listItems = items.filter((i) => i.listId === list.id);
    const visibleIds = new Set(listItems.map((i) => i.id));
    const { childrenMap } = buildTreeMaps(listItems);

    rows.push({
      kind: 'list',
      list,
      itemCount: listItems.length,
    });

    const roots = listItems
      .filter((i) => !i.parentId || !visibleIds.has(i.parentId))
      .sort((a, b) => a.order - b.order);

    const visit = (item: WorkItem, depth: number) => {
      const children = childrenMap[item.id] ?? [];
      const hasChildren = children.length > 0;
      const visibleBreakdowns = getVisibleBreakdownItems(item, hasChildren);
      const hasBreakdown = visibleBreakdowns.length > 0;
      const isCollapsed = Boolean(collapsedIds[item.id]);
      const span = computeGanttItemSpan(item.id, allById, allChildrenMap);

      rows.push({
        kind: 'item',
        item,
        depth,
        hasChildren,
        hasBreakdown,
        isCollapsed,
        span,
      });

      if (!isCollapsed) {
        if (hasChildren) {
          for (const child of children) {
            visit(child, depth + 1);
          }
        } else if (hasBreakdown) {
          const segments = computeBreakdownGanttSegments(visibleBreakdowns);
          segments.forEach((seg, idx) => {
            rows.push({
              kind: 'breakdown',
              parentItem: item,
              breakdown: seg.item,
              index: idx,
              totalCount: segments.length,
              depth: depth + 1,
              parentSpan: span,
              segmentStartRatio: seg.startRatio,
              segmentWidthRatio: seg.widthRatio,
            });
          });
        }
      }
    };

    for (const root of roots) {
      visit(root, 0);
    }
  }

  return rows;
}

export type GanttDragMode = 'move' | 'resize-start' | 'resize-end';

export function rescheduleGanttSpan(params: {
  item: Pick<WorkItem, 'itemType' | 'startDate' | 'dueDate'>;
  currentSpan: GanttSpan;
  mode: GanttDragMode;
  deltaDays: number;
}): { startDate: string; dueDate: string } {
  const { item, currentSpan, mode, deltaDays } = params;
  const fallbackEnd = currentSpan.endISO ?? item.dueDate ?? currentSpan.startISO ?? item.startDate ?? '';
  const fallbackStart = currentSpan.startISO ?? item.startDate ?? fallbackEnd;

  if (!fallbackEnd || !fallbackStart || deltaDays === 0) {
    return { startDate: fallbackStart, dueDate: fallbackEnd };
  }

  if (item.itemType === 'marco') {
    const nextDue = addDaysUTC(fallbackEnd, deltaDays);
    return { startDate: nextDue, dueDate: nextDue };
  }

  if (mode === 'move') {
    return {
      startDate: addDaysUTC(fallbackStart, deltaDays),
      dueDate: addDaysUTC(fallbackEnd, deltaDays),
    };
  }

  if (mode === 'resize-start') {
    let nextStart = addDaysUTC(fallbackStart, deltaDays);
    if (parseDateUTC(nextStart) > parseDateUTC(fallbackEnd)) {
      nextStart = fallbackEnd;
    }
    return { startDate: nextStart, dueDate: fallbackEnd };
  }

  let nextEnd = addDaysUTC(fallbackEnd, deltaDays);
  if (parseDateUTC(nextEnd) < parseDateUTC(fallbackStart)) {
    nextEnd = fallbackStart;
  }
  return { startDate: fallbackStart, dueDate: nextEnd };
}

