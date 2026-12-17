import type {
  ActivityEntry,
  ComputedProgress,
  ItemStatus,
  ItemType,
  ListType,
  Project,
  TaskList,
  User,
  WorkItem,
} from '../types/pm';
import { addDaysISO, ITEM_TYPE_LABEL, STATUS_LABEL } from '../utils/format';
import {
  buildTreeMaps,
  computeCollectionProgress,
  getEffectiveItemWeight,
  matchesDueFilter,
  parseDateUTC,
} from './hierarchy';
import { getListType, isListIncludedInReports } from './permissions';
import { resolveImpedimentParty } from './impediments';
import { getEffectiveItemStatus } from './views';

export const REPORT_LIST_TYPE_LABEL: Record<ListType, string> = {
  cronograma: 'Lista Cronograma',
  tarefas_adicionais: 'Tarefas adicionais',
  acoes_extras: 'Ações extras',
};

export type OverviewReportType = 'cliente' | 'cronograma' | 'indicadores' | 'completo';

export type ReportPeriodPreset = '7d' | '15d' | '30d' | 'month' | 'custom';

export interface ReportPeriodSpec {
  preset: ReportPeriodPreset;
  monthISO?: string;
  customStartISO?: string;
  customEndISO?: string;
}

export interface ResolvedReportPeriod {
  preset: ReportPeriodPreset;
  startISO: string;
  endISO: string;
  label: string;
  isValid: boolean;
}

export interface BaselineChartPoint {
  dateISO: string;
  label: string;
  plannedPercent: number;
  actualPercent: number | null;
}

export type BaselineStatus = 'adiantado' | 'em_dia' | 'atrasado';

export interface BaselineReportSummary {
  plannedPercent: number;
  actualPercent: number;
  deltaPercent: number;
  status: BaselineStatus;
  statusLabel: string;
  startDateISO: string;
  endDateISO: string;
  series: BaselineChartPoint[];
}

export interface ReportActivityRow {
  item: WorkItem;
  itemTypeLabel: string;
  containerName: string;
  assigneeName: string;
  dueDateLabel: string;
  completionDateISO: string | null;
  effectiveStatus: ItemStatus;
  statusLabel: string;
  isCompleted: boolean;
  daysOverdue: number;
  delayReason: string;
}

export interface ReportContainerBreakdown {
  id: string;
  name: string;
  total: number;
  completed: number;
  delayed: number;
  percent: number;
}

export interface ReportAssigneeBreakdown {
  id: string;
  name: string;
  total: number;
  completed: number;
  delayed: number;
}

export interface OverviewReportIndicators {
  overallProgressPercent: number;
  totalItems: number;
  totalCompletedItems: number;
  periodPlannedCount: number;
  periodCompletedCount: number;
  periodDelayedCount: number;
  periodOnTrackPendingCount: number;
  periodAdherencePercent: number;
  dueNext7dCount: number;
  byType: Record<ItemType, { total: number; completed: number }>;
  byStatus: Record<ItemStatus, number>;
  byContainer: ReportContainerBreakdown[];
  byAssignee: ReportAssigneeBreakdown[];
}

export interface ReportListSection {
  listId: string;
  listName: string;
  listType: ListType;
  listTypeLabel: string;
  projectName?: string;
  progressPercent: number;
  totalItems: number;
  completedTotalCount: number;
  plannedItems: ReportActivityRow[];
  completedItems: ReportActivityRow[];
  earlyItems: ReportActivityRow[];
  delayedItems: ReportActivityRow[];
}

export interface ReportImpedimentRow {
  id: string;
  itemId: string;
  itemName: string;
  itemTypeLabel: string;
  containerName: string;
  description: string;
  partyLabel: string;
  partyType: 'none' | 'internal' | 'external';
  resolved: boolean;
  statusLabel: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface OverviewReportData {
  reportType: OverviewReportType;
  scopeKind: 'projeto' | 'equipe';
  scopeTitle: string;
  scopeSubtitle: string;
  period: ResolvedReportPeriod;
  generatedAt: string;
  authorName: string;
  attentionPoints?: string;
  includeImpediments: boolean;
  impediments: ReportImpedimentRow[];
  baseline: BaselineReportSummary;
  plannedItems: ReportActivityRow[];
  completedItems: ReportActivityRow[];
  earlyItems: ReportActivityRow[];
  delayedItems: ReportActivityRow[];
  byListSections: ReportListSection[];
  indicators: OverviewReportIndicators;
}

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function formatBRDate(isoDate: string | null | undefined): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'Sem data';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function resolveReportPeriod(
  spec: ReportPeriodSpec,
  referenceDateISO: string
): ResolvedReportPeriod {
  if (spec.preset === '7d') {
    const startISO = addDaysISO(referenceDateISO, -7);
    const endISO = referenceDateISO;
    return {
      preset: '7d',
      startISO,
      endISO,
      label: `Últimos 7 dias (${formatBRDate(startISO)} a ${formatBRDate(endISO)})`,
      isValid: true,
    };
  }

  if (spec.preset === '15d') {
    const startISO = addDaysISO(referenceDateISO, -15);
    const endISO = referenceDateISO;
    return {
      preset: '15d',
      startISO,
      endISO,
      label: `Últimos 15 dias (${formatBRDate(startISO)} a ${formatBRDate(endISO)})`,
      isValid: true,
    };
  }

  if (spec.preset === '30d') {
    const startISO = addDaysISO(referenceDateISO, -30);
    const endISO = referenceDateISO;
    return {
      preset: '30d',
      startISO,
      endISO,
      label: `Últimos 30 dias (${formatBRDate(startISO)} a ${formatBRDate(endISO)})`,
      isValid: true,
    };
  }

  if (spec.preset === 'month') {
    const monthStr =
      spec.monthISO && /^\d{4}-\d{2}$/.test(spec.monthISO)
        ? spec.monthISO
        : referenceDateISO.slice(0, 7);
    const [yearNum, monthNum] = monthStr.split('-').map(Number);
    const lastDay = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
    const mm = String(monthNum).padStart(2, '0');
    const dd = String(lastDay).padStart(2, '0');
    const startISO = `${yearNum}-${mm}-01`;
    const endISO = `${yearNum}-${mm}-${dd}`;
    const monthName = MONTH_NAMES_PT[monthNum - 1] ?? mm;
    return {
      preset: 'month',
      startISO,
      endISO,
      label: `${monthName}/${yearNum} (${formatBRDate(startISO)} a ${formatBRDate(endISO)})`,
      isValid: true,
    };
  }

  const startISO = spec.customStartISO ?? '';
  const endISO = spec.customEndISO ?? '';
  const validFormat =
    /^\d{4}-\d{2}-\d{2}$/.test(startISO) && /^\d{4}-\d{2}-\d{2}$/.test(endISO);
  const isValid = validFormat && startISO <= endISO;

  return {
    preset: 'custom',
    startISO,
    endISO,
    label: isValid
      ? `De ${formatBRDate(startISO)} a ${formatBRDate(endISO)}`
      : 'Período personalizado inválido',
    isValid,
  };
}

export function getItemCompletionDateISO(
  item: WorkItem,
  isCompleted: boolean,
  activity: ActivityEntry[]
): string | null {
  if (!isCompleted) return null;

  if (item.completedDate && /^\d{4}-\d{2}-\d{2}$/.test(item.completedDate)) {
    return item.completedDate;
  }

  const isCompletionEntry = (entry: ActivityEntry) => {
    const txt = `${entry.action} ${entry.detail}`.toLowerCase();
    return txt.includes('conclu');
  };

  const fromHistory = item.history.find(isCompletionEntry);
  if (fromHistory && /^\d{4}-\d{2}-\d{2}/.test(fromHistory.timestamp)) {
    return fromHistory.timestamp.slice(0, 10);
  }

  const fromGlobal = activity.find(
    (a) => a.itemId === item.id && isCompletionEntry(a)
  );
  if (fromGlobal && /^\d{4}-\d{2}-\d{2}/.test(fromGlobal.timestamp)) {
    return fromGlobal.timestamp.slice(0, 10);
  }

  return item.dueDate ?? null;
}

export function computeProjectBaseline(params: {
  items: WorkItem[];
  allItems: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  activity: ActivityEntry[];
  referenceDateISO: string;
  actualProgressPercent: number;
  fallbackStartISO: string;
  fallbackEndISO: string;
}): BaselineReportSummary {
  const {
    items,
    allItems,
    progressMap,
    activity,
    referenceDateISO,
    actualProgressPercent,
    fallbackStartISO,
    fallbackEndISO,
  } = params;

  if (items.length === 0) {
    return {
      plannedPercent: 0,
      actualPercent: 0,
      deltaPercent: 0,
      status: 'em_dia',
      statusLabel: 'Em dia / Alinhado ao cronograma (0%)',
      startDateISO: fallbackStartISO,
      endDateISO: fallbackEndISO,
      series: [
        { dateISO: fallbackStartISO, label: formatBRDate(fallbackStartISO).slice(0, 5), plannedPercent: 0, actualPercent: 0 },
        { dateISO: referenceDateISO, label: formatBRDate(referenceDateISO).slice(0, 5), plannedPercent: 0, actualPercent: 0 },
      ],
    };
  }

  const { itemsById, childrenMap } = buildTreeMaps(allItems);
  const scopeIds = new Set(items.map((i) => i.id));
  const roots = items.filter((i) => !i.parentId || !scopeIds.has(i.parentId));
  const completionDateById = new Map<string, string | null>();
  const datePool: string[] = [];

  for (const it of items) {
    const done = progressMap[it.id]?.isCompleted ?? it.completed;
    const compISO = getItemCompletionDateISO(it, done, activity);
    completionDateById.set(it.id, compISO);
    if (it.startDate) datePool.push(it.startDate);
    if (it.dueDate) datePool.push(it.dueDate);
    if (compISO) datePool.push(compISO);
  }
  datePool.push(referenceDateISO);
  datePool.sort();

  const startDateISO = datePool[0] ?? fallbackStartISO;
  const endDateISO = datePool[datePool.length - 1] ?? fallbackEndISO;

  const computeNodePlannedFraction = (itemId: string, atDateISO: string): number => {
    const item = itemsById[itemId];
    if (!item) return 0;
    const children = childrenMap[itemId] ?? [];
    if (children.length > 0) {
      let wSum = 0;
      let wTotal = 0;
      for (const child of children) {
        const w = getEffectiveItemWeight(child);
        wSum += computeNodePlannedFraction(child.id, atDateISO) * w;
        wTotal += w;
      }
      return wTotal > 0 ? wSum / wTotal : 0;
    }

    if (item.startDate && item.dueDate) {
      if (atDateISO < item.startDate) return 0;
      if (atDateISO >= item.dueDate) return 1;
      const totalSpan = Math.max(1, parseDateUTC(item.dueDate) - parseDateUTC(item.startDate));
      return Math.max(0, Math.min(1, (parseDateUTC(atDateISO) - parseDateUTC(item.startDate)) / totalSpan));
    }
    if (item.dueDate) {
      if (atDateISO >= item.dueDate) return 1;
      if (item.itemType === 'marco') return 0;
      const impliedStart = addDaysISO(item.dueDate, -3);
      if (atDateISO <= impliedStart) return 0;
      const totalSpan = Math.max(1, parseDateUTC(item.dueDate) - parseDateUTC(impliedStart));
      return Math.max(0, Math.min(1, (parseDateUTC(atDateISO) - parseDateUTC(impliedStart)) / totalSpan));
    }
    if (item.startDate) {
      return atDateISO >= item.startDate ? 0.5 : 0;
    }
    return 0;
  };

  const computeNodeActualFraction = (itemId: string, atDateISO: string): number => {
    const item = itemsById[itemId];
    if (!item) return 0;
    if (atDateISO === referenceDateISO) {
      return (progressMap[itemId]?.percent ?? (item.completed ? 100 : 0)) / 100;
    }
    const children = childrenMap[itemId] ?? [];
    if (children.length > 0) {
      let wSum = 0;
      let wTotal = 0;
      for (const child of children) {
        const w = getEffectiveItemWeight(child);
        wSum += computeNodeActualFraction(child.id, atDateISO) * w;
        wTotal += w;
      }
      return wTotal > 0 ? wSum / wTotal : 0;
    }
    const compISO = completionDateById.get(itemId);
    if (compISO && compISO <= atDateISO) return 1;
    return 0;
  };

  const evalPlannedAt = (atDateISO: string): number => {
    let wSum = 0;
    let wTotal = 0;
    for (const root of roots) {
      const w = getEffectiveItemWeight(root);
      wSum += computeNodePlannedFraction(root.id, atDateISO) * w;
      wTotal += w;
    }
    return wTotal > 0 ? Math.round((wSum / wTotal) * 100) : 0;
  };

  const evalActualAt = (atDateISO: string): number | null => {
    if (atDateISO > referenceDateISO) return null;
    if (atDateISO === referenceDateISO) return actualProgressPercent;
    let wSum = 0;
    let wTotal = 0;
    for (const root of roots) {
      const w = getEffectiveItemWeight(root);
      wSum += computeNodeActualFraction(root.id, atDateISO) * w;
      wTotal += w;
    }
    return wTotal > 0 ? Math.round((wSum / wTotal) * 100) : 0;
  };

  const startMs = parseDateUTC(startDateISO);
  const endMs = Math.max(startMs, parseDateUTC(endDateISO));
  const totalDays = Math.max(1, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)));
  const checkpointSet = new Set<string>([startDateISO, endDateISO, referenceDateISO]);
  const segments = Math.min(6, Math.max(2, totalDays));
  for (let i = 1; i < segments; i++) {
    const offsetDays = Math.round((totalDays * i) / segments);
    checkpointSet.add(addDaysISO(startDateISO, offsetDays));
  }

  const series: BaselineChartPoint[] = Array.from(checkpointSet)
    .sort()
    .map((dateISO) => ({
      dateISO,
      label: dateISO === referenceDateISO ? `Hoje (${formatBRDate(dateISO).slice(0, 5)})` : formatBRDate(dateISO).slice(0, 5),
      plannedPercent: evalPlannedAt(dateISO),
      actualPercent: evalActualAt(dateISO),
    }));

  const plannedPercent = evalPlannedAt(referenceDateISO);
  const actualPercent = actualProgressPercent;
  const deltaPercent = actualPercent - plannedPercent;
  const status: BaselineStatus =
    deltaPercent >= 3 ? 'adiantado' : deltaPercent <= -3 ? 'atrasado' : 'em_dia';
  const signedDelta = `${deltaPercent >= 0 ? `+${deltaPercent}` : deltaPercent}%`;
  const statusLabel =
    status === 'adiantado'
      ? `Adiantado (${signedDelta} em relação ao cronograma previsto)`
      : status === 'atrasado'
        ? `Atrasado (${signedDelta} em relação ao cronograma previsto)`
        : `Em dia / Alinhado ao cronograma (${signedDelta})`;

  return {
    plannedPercent,
    actualPercent,
    deltaPercent,
    status,
    statusLabel,
    startDateISO,
    endDateISO,
    series,
  };
}

function sortRowsByDateAndOrder(a: ReportActivityRow, b: ReportActivityRow): number {
  const da = a.item.dueDate ?? '9999-12-31';
  const db = b.item.dueDate ?? '9999-12-31';
  if (da !== db) return da.localeCompare(db);
  return a.item.order - b.item.order;
}

export function buildOverviewReportData(params: {
  reportType: OverviewReportType;
  scopeKind: 'projeto' | 'equipe';
  scopeTitle: string;
  scopeSubtitle: string;
  items: WorkItem[];
  allItems: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  lists: TaskList[];
  projects: Project[];
  usersById: Record<string, User>;
  activity: ActivityEntry[];
  period: ResolvedReportPeriod;
  referenceDateISO: string;
  generatedAt: string;
  authorName: string;
  delayReasons?: Record<string, string>;
  attentionPoints?: string;
  includeImpediments?: boolean;
}): OverviewReportData {
  const {
    reportType,
    scopeKind,
    scopeTitle,
    scopeSubtitle,
    items,
    allItems,
    progressMap,
    lists,
    projects,
    usersById,
    activity,
    period,
    referenceDateISO,
    generatedAt,
    authorName,
    delayReasons = {},
    attentionPoints = '',
    includeImpediments = false,
  } = params;

  const excludedListIds = new Set(
    lists.filter((l) => !isListIncludedInReports(l)).map((l) => l.id)
  );
  const includedLists = lists.filter((l) => isListIncludedInReports(l));
  const reportItems = items.filter((i) => !excludedListIds.has(i.listId));
  const reportAllItems = allItems.filter((i) => !excludedListIds.has(i.listId));

  const listsById = Object.fromEntries(includedLists.map((l) => [l.id, l]));
  const projectsById = Object.fromEntries(projects.map((p) => [p.id, p]));
  const refMs = parseDateUTC(referenceDateISO);

  const toRow = (item: WorkItem): ReportActivityRow => {
    const isCompleted = progressMap[item.id]?.isCompleted ?? item.completed;
    const effectiveStatus: ItemStatus = getEffectiveItemStatus(item, progressMap[item.id]);
    const completionDateISO = getItemCompletionDateISO(item, isCompleted, activity);
    const listName = listsById[item.listId]?.name ?? 'Lista';
    const projectName = projectsById[item.projectId]?.name ?? 'Projeto';
    const containerName =
      scopeKind === 'equipe' ? `${projectName} · ${listName}` : listName;
    const assigneeName = item.assigneeId
      ? usersById[item.assigneeId]?.name ?? 'Sem responsável'
      : 'Sem responsável';

    let daysOverdue = 0;
    if (!isCompleted && item.dueDate && item.dueDate < referenceDateISO) {
      daysOverdue = Math.max(
        1,
        Math.round((refMs - parseDateUTC(item.dueDate)) / (1000 * 60 * 60 * 24))
      );
    }

    return {
      item,
      itemTypeLabel: ITEM_TYPE_LABEL[item.itemType],
      containerName,
      assigneeName,
      dueDateLabel: formatBRDate(item.dueDate),
      completionDateISO,
      effectiveStatus,
      statusLabel: STATUS_LABEL[effectiveStatus],
      isCompleted,
      daysOverdue,
      delayReason: (delayReasons[item.id] ?? '').trim(),
    };
  };

  const rows = reportItems.map(toRow);
  const inRange = (iso: string | null | undefined) =>
    Boolean(iso && period.isValid && iso >= period.startISO && iso <= period.endISO);

  const plannedItems = rows
    .filter((r) => inRange(r.item.dueDate))
    .sort(sortRowsByDateAndOrder);

  const completedItems = rows
    .filter(
      (r) =>
        r.isCompleted && (inRange(r.completionDateISO) || inRange(r.item.dueDate))
    )
    .sort(sortRowsByDateAndOrder);

  const isEarlyRow = (r: ReportActivityRow) =>
    r.isCompleted &&
    Boolean(r.completionDateISO) &&
    Boolean(r.item.dueDate) &&
    (r.completionDateISO as string) < (r.item.dueDate as string) &&
    (inRange(r.completionDateISO) || inRange(r.item.dueDate));

  const earlyItems = rows.filter(isEarlyRow).sort(sortRowsByDateAndOrder);

  const delayedItems = rows
    .filter(
      (r) =>
        !r.isCompleted &&
        inRange(r.item.dueDate) &&
        Boolean(r.item.dueDate && r.item.dueDate < referenceDateISO)
    )
    .sort(sortRowsByDateAndOrder);

  const periodOnTrackPendingCount = plannedItems.filter(
    (r) => !r.isCompleted && !(r.item.dueDate && r.item.dueDate < referenceDateISO)
  ).length;

  const totalCompletedItems = rows.filter((r) => r.isCompleted).length;
  const overallProgress = computeCollectionProgress(reportItems, reportAllItems);
  const baseline = computeProjectBaseline({
    items: reportItems,
    allItems: reportAllItems,
    progressMap,
    activity,
    referenceDateISO,
    actualProgressPercent: overallProgress.percent,
    fallbackStartISO: period.startISO || referenceDateISO,
    fallbackEndISO: period.endISO || referenceDateISO,
  });

  const periodAdherencePercent =
    plannedItems.length > 0
      ? Math.round(
          (plannedItems.filter((r) => r.isCompleted).length / plannedItems.length) * 100
        )
      : completedItems.length > 0
        ? 100
        : 0;

  const byType: Record<ItemType, { total: number; completed: number }> = {
    etapa: { total: 0, completed: 0 },
    tarefa: { total: 0, completed: 0 },
    marco: { total: 0, completed: 0 },
  };
  const byStatus: Record<ItemStatus, number> = {
    pendente: 0,
    em_andamento: 0,
    revisao: 0,
    concluido: 0,
    encerrado: 0,
  };

  for (const r of rows) {
    byType[r.item.itemType].total += 1;
    if (r.isCompleted) byType[r.item.itemType].completed += 1;
    byStatus[r.effectiveStatus] += 1;
  }

  const byContainer: ReportContainerBreakdown[] =
    scopeKind === 'projeto'
      ? includedLists.map((l) => {
          const lItems = reportItems.filter((i) => i.listId === l.id);
          const lRows = rows.filter((r) => r.item.listId === l.id);
          const prog = computeCollectionProgress(lItems, reportAllItems);
          return {
            id: l.id,
            name: l.name,
            total: lRows.length,
            completed: lRows.filter((r) => r.isCompleted).length,
            delayed: lRows.filter(
              (r) =>
                !r.isCompleted &&
                Boolean(r.item.dueDate && r.item.dueDate < referenceDateISO)
            ).length,
            percent: prog.percent,
          };
        })
      : projects.map((p) => {
          const pItems = reportItems.filter((i) => i.projectId === p.id);
          const pRows = rows.filter((r) => r.item.projectId === p.id);
          const prog = computeCollectionProgress(pItems, reportAllItems);
          return {
            id: p.id,
            name: p.name,
            total: pRows.length,
            completed: pRows.filter((r) => r.isCompleted).length,
            delayed: pRows.filter(
              (r) =>
                !r.isCompleted &&
                Boolean(r.item.dueDate && r.item.dueDate < referenceDateISO)
            ).length,
            percent: prog.percent,
          };
        });

  const assigneeMap = new Map<string, ReportAssigneeBreakdown>();
  for (const r of rows) {
    const key = r.item.assigneeId ?? 'unassigned';
    const existing = assigneeMap.get(key) ?? {
      id: key,
      name: r.assigneeName,
      total: 0,
      completed: 0,
      delayed: 0,
    };
    existing.total += 1;
    if (r.isCompleted) existing.completed += 1;
    if (!r.isCompleted && r.item.dueDate && r.item.dueDate < referenceDateISO) {
      existing.delayed += 1;
    }
    assigneeMap.set(key, existing);
  }
  const byAssignee = Array.from(assigneeMap.values()).sort((a, b) => b.total - a.total);

  const dueNext7dCount = rows.filter(
    (r) =>
      !r.isCompleted && matchesDueFilter(r.item.dueDate, '7d', referenceDateISO)
  ).length;

  const projectIdsInScope = new Set(
    projects.length > 0 ? projects.map((p) => p.id) : reportItems.map((i) => i.projectId)
  );
  const relevantLists = [...includedLists]
    .filter((l) => projectIdsInScope.has(l.projectId))
    .sort((a, b) => {
      if (scopeKind === 'equipe' && a.projectId !== b.projectId) {
        return (projectsById[a.projectId]?.name ?? '').localeCompare(
          projectsById[b.projectId]?.name ?? ''
        );
      }
      return a.order - b.order;
    });

  const buildListSection = (
    listId: string,
    listName: string,
    listType: ListType,
    projectName: string | undefined,
    sectionRows: ReportActivityRow[],
    sectionItems: WorkItem[]
  ): ReportListSection => {
    const prog = computeCollectionProgress(sectionItems, reportAllItems);
    return {
      listId,
      listName,
      listType,
      listTypeLabel: REPORT_LIST_TYPE_LABEL[listType],
      projectName,
      progressPercent: prog.percent,
      totalItems: sectionRows.length,
      completedTotalCount: sectionRows.filter((r) => r.isCompleted).length,
      plannedItems: sectionRows
        .filter((r) => inRange(r.item.dueDate))
        .sort(sortRowsByDateAndOrder),
      completedItems: sectionRows
        .filter(
          (r) =>
            r.isCompleted &&
            (inRange(r.completionDateISO) || inRange(r.item.dueDate))
        )
        .sort(sortRowsByDateAndOrder),
      earlyItems: sectionRows.filter(isEarlyRow).sort(sortRowsByDateAndOrder),
      delayedItems: sectionRows
        .filter(
          (r) =>
            !r.isCompleted &&
            inRange(r.item.dueDate) &&
            Boolean(r.item.dueDate && r.item.dueDate < referenceDateISO)
        )
        .sort(sortRowsByDateAndOrder),
    };
  };

  const byListSections: ReportListSection[] = relevantLists
    .map((l) => {
      const sectionRows = rows.filter((r) => r.item.listId === l.id);
      const sectionItems = reportItems.filter((i) => i.listId === l.id);
      const listType = getListType(l);
      return buildListSection(
        l.id,
        l.name,
        listType,
        scopeKind === 'equipe' ? projectsById[l.projectId]?.name : undefined,
        sectionRows,
        sectionItems
      );
    })
    .filter((sec) => scopeKind === 'projeto' || sec.totalItems > 0);

  const coveredListIds = new Set(byListSections.map((s) => s.listId));
  const orphanRows = rows.filter((r) => !coveredListIds.has(r.item.listId));
  if (orphanRows.length > 0) {
    const orphanItems = reportItems.filter((i) => !coveredListIds.has(i.listId));
    byListSections.push(
      buildListSection(
        'outros',
        'Outras atividades',
        'tarefas_adicionais',
        undefined,
        orphanRows,
        orphanItems
      )
    );
  }

  const impediments: ReportImpedimentRow[] = [];
  if (includeImpediments) {
    for (const item of reportItems) {
      const itemImps = item.impediments ?? [];
      if (itemImps.length === 0) continue;
      const listName = listsById[item.listId]?.name ?? 'Lista';
      const projectName = projectsById[item.projectId]?.name ?? 'Projeto';
      const containerName =
        scopeKind === 'equipe' ? `${projectName} · ${listName}` : listName;
      for (const imp of itemImps) {
        const party = resolveImpedimentParty(imp, usersById);
        impediments.push({
          id: imp.id,
          itemId: item.id,
          itemName: item.name,
          itemTypeLabel: ITEM_TYPE_LABEL[item.itemType],
          containerName,
          description: imp.description,
          partyLabel:
            party.type === 'external' ? `${party.label} (Externo)` : party.label,
          partyType: party.type,
          resolved: imp.resolved,
          statusLabel: imp.resolved ? 'Solucionado' : 'Em aberto',
          createdAt: imp.createdAt,
          resolvedAt: imp.resolvedAt ?? undefined,
        });
      }
    }
    impediments.sort((a, b) => {
      if (a.resolved !== b.resolved) return a.resolved ? 1 : -1;
      return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
    });
  }

  return {
    reportType,
    scopeKind,
    scopeTitle,
    scopeSubtitle,
    period,
    generatedAt,
    authorName,
    attentionPoints: attentionPoints.trim() || undefined,
    includeImpediments,
    impediments,
    baseline,
    plannedItems,
    completedItems,
    earlyItems,
    delayedItems,
    byListSections,
    indicators: {
      overallProgressPercent: overallProgress.percent,
      totalItems: rows.length,
      totalCompletedItems,
      periodPlannedCount: plannedItems.length,
      periodCompletedCount: completedItems.length,
      periodDelayedCount: delayedItems.length,
      periodOnTrackPendingCount,
      periodAdherencePercent,
      dueNext7dCount,
      byType,
      byStatus,
      byContainer,
      byAssignee,
    },
  };
}

const REPORT_TYPE_TITLE: Record<OverviewReportType, string> = {
  cliente: 'Relatório do Cliente',
  cronograma: 'Relatório de Cronograma',
  indicadores: 'Relatório de Indicadores',
  completo: 'Relatório Executivo Completo',
};

export function buildOverviewReportMarkdown(report: OverviewReportData): string {
  const lines: string[] = [];
  const { indicators, period, baseline } = report;

  lines.push(`# ${REPORT_TYPE_TITLE[report.reportType]} — ${report.scopeTitle}`);
  lines.push(`Escopo: ${report.scopeSubtitle}`);
  lines.push(`Período analisado: ${period.label}`);
  lines.push(`Emitido por: ${report.authorName} em ${report.generatedAt}`);
  lines.push('');

  lines.push('## Linha de Base (Baseline do Cronograma)');
  lines.push(
    `- Previsto até a data de referência: **${baseline.plannedPercent}%** · Realizado: **${baseline.actualPercent}%** · Situação: **${baseline.statusLabel}**`
  );
  lines.push('');

  if (report.reportType === 'cliente') {
    lines.push('## Indicadores Gerais');
    lines.push(
      `- **Porcentagem geral da conclusão:** ${indicators.overallProgressPercent}% (${indicators.totalCompletedItems} de ${indicators.totalItems} atividades concluídas)`
    );
    lines.push(
      `- Esperadas no período: **${indicators.periodPlannedCount}** · Realizadas no período: **${indicators.periodCompletedCount}** · Adiantadas: **${report.earlyItems.length}** · Em atraso: **${indicators.periodDelayedCount}**`
    );
    lines.push('');

    if (report.byListSections.length === 0) {
      lines.push('_Nenhuma lista disponível para este escopo._');
    } else {
      for (const sec of report.byListSections) {
        const headingTitle = sec.projectName
          ? `${sec.projectName} · ${sec.listName}`
          : sec.listName;
        lines.push(
          `## Lista: ${headingTitle} (${sec.progressPercent}% concluída · ${sec.completedTotalCount}/${sec.totalItems})`
        );
        lines.push('');

        lines.push('### No período eram esperadas realizar estas atividades:');
        if (sec.plannedItems.length === 0) {
          lines.push('- Nenhuma atividade prevista para este período nesta lista.');
        } else {
          for (const row of sec.plannedItems) {
            lines.push(
              `- [${row.itemTypeLabel}] **${row.item.name}** — Prazo: ${row.dueDateLabel} · Situação: ${row.statusLabel}`
            );
          }
        }
        lines.push('');

        lines.push('### Foram realizadas estas atividades:');
        if (sec.completedItems.length === 0) {
          lines.push('- Nenhuma atividade concluída neste período nesta lista.');
        } else {
          for (const row of sec.completedItems) {
            const doneDate = formatBRDate(row.completionDateISO ?? row.item.dueDate);
            lines.push(
              `- [${row.itemTypeLabel}] **${row.item.name}** — Concluída em: ${doneDate} · Responsável: ${row.assigneeName}`
            );
          }
        }
        lines.push('');

        lines.push('### Estas atividades foram adiantadas:');
        if (sec.earlyItems.length === 0) {
          lines.push('- Nenhuma atividade adiantada neste período nesta lista.');
        } else {
          for (const row of sec.earlyItems) {
            const doneDate = formatBRDate(row.completionDateISO);
            lines.push(
              `- [${row.itemTypeLabel}] **${row.item.name}** — Concluída em ${doneDate} (prevista para ${row.dueDateLabel})`
            );
          }
        }
        lines.push('');

        lines.push('### Estas estão atrasadas e o porquê:');
        if (sec.delayedItems.length === 0) {
          lines.push('- Nenhuma atividade atrasada nesta lista.');
        } else {
          for (const row of sec.delayedItems) {
            const reason = row.delayReason || 'Motivo não informado';
            lines.push(
              `- [${row.itemTypeLabel}] **${row.item.name}** (Vencimento: ${row.dueDateLabel} · ${row.daysOverdue} dia(s) de atraso) — **Por quê:** ${reason}`
            );
          }
        }
        lines.push('');
      }
    }

    if (report.includeImpediments) {
      lines.push('## Pendências e Entraves');
      if (report.impediments.length === 0) {
        lines.push('- Nenhuma pendência ou entrave registrado para este escopo.');
      } else {
        for (const imp of report.impediments) {
          lines.push(
            `- [${imp.statusLabel}] **${imp.description}** · Com: ${imp.partyLabel} · Atividade: [${imp.itemTypeLabel}] ${imp.itemName} (${imp.containerName})`
          );
        }
      }
      lines.push('');
    }

    if (report.attentionPoints) {
      lines.push('## Pontos de Atenção');
      lines.push(report.attentionPoints);
      lines.push('');
    }

    return lines.join('\n');
  }

  if (report.reportType === 'indicadores' || report.reportType === 'completo') {
    lines.push('## Indicadores de Desempenho');
    lines.push(`- Progresso geral: **${indicators.overallProgressPercent}%** (${indicators.totalCompletedItems} de ${indicators.totalItems} atividades concluídas)`);
    lines.push(`- Previstas no período: **${indicators.periodPlannedCount}**`);
    lines.push(`- Realizadas no período: **${indicators.periodCompletedCount}**`);
    lines.push(`- Aderência ao prazo no período: **${indicators.periodAdherencePercent}%**`);
    lines.push(`- Em atraso no período: **${indicators.periodDelayedCount}**`);
    lines.push(`- Vencimento nos próximos 7 dias: **${indicators.dueNext7dCount}**`);
    lines.push('');
    lines.push('### Distribuição por Hierarquia');
    lines.push(
      `- Etapas: ${indicators.byType.etapa.completed}/${indicators.byType.etapa.total} · Tarefas: ${indicators.byType.tarefa.completed}/${indicators.byType.tarefa.total} · Marcos: ${indicators.byType.marco.completed}/${indicators.byType.marco.total}`
    );
    lines.push('');
    lines.push(`### Andamento por ${report.scopeKind === 'projeto' ? 'Lista' : 'Projeto'}`);
    if (indicators.byContainer.length === 0) {
      lines.push('- Nenhum agrupamento disponível.');
    } else {
      lines.push(
        `| ${report.scopeKind === 'projeto' ? 'Lista' : 'Projeto'} | Concluídas | Em atraso | Progresso |`
      );
      lines.push('| --- | ---: | ---: | ---: |');
      for (const c of indicators.byContainer) {
        lines.push(`| ${c.name} | ${c.completed}/${c.total} | ${c.delayed} | ${c.percent}% |`);
      }
    }
    lines.push('');
  }

  if (report.reportType === 'cronograma' || report.reportType === 'completo') {
    lines.push('## Cronograma do Período (Separado por Lista)');
    lines.push(
      `Conforme cronograma, as atividades previstas para o período (${formatBRDate(period.startISO)} a ${formatBRDate(period.endISO)}) estão organizadas abaixo por lista:`
    );
    lines.push('');

    if (report.byListSections.length === 0) {
      lines.push('_Nenhuma lista disponível para este escopo._');
      lines.push('');
    } else {
      for (const sec of report.byListSections) {
        const headingTitle = sec.projectName
          ? `${sec.projectName} · ${sec.listName}`
          : sec.listName;
        lines.push(
          `### Lista: ${headingTitle} · ${sec.listTypeLabel} (${sec.progressPercent}% concluída · ${sec.completedTotalCount}/${sec.totalItems})`
        );
        lines.push('');

        lines.push('#### Previstas no período:');
        if (sec.plannedItems.length === 0) {
          lines.push('- Nenhuma atividade prevista com vencimento neste período nesta lista.');
        } else {
          for (const row of sec.plannedItems) {
            lines.push(
              `- [${row.itemTypeLabel}] **${row.item.name}** — Prazo: ${row.dueDateLabel} · Responsável: ${row.assigneeName} · Situação: ${row.statusLabel}`
            );
          }
        }
        lines.push('');

        lines.push('#### Foram realizadas estas no período:');
        if (sec.completedItems.length === 0) {
          lines.push('- Nenhuma atividade concluída neste período nesta lista.');
        } else {
          for (const row of sec.completedItems) {
            const doneDate = formatBRDate(row.completionDateISO ?? row.item.dueDate);
            lines.push(
              `- [${row.itemTypeLabel}] **${row.item.name}** — Concluída em: ${doneDate} · Responsável: ${row.assigneeName}`
            );
          }
        }
        lines.push('');

        lines.push('#### Atividades em Atraso e Motivos:');
        if (sec.delayedItems.length === 0) {
          lines.push('- Nenhuma atividade em atraso identificada para este período nesta lista.');
        } else {
          lines.push('Tais atividades estão atrasadas pelos seguintes motivos:');
          for (const row of sec.delayedItems) {
            const reason = row.delayReason || 'Motivo não informado';
            lines.push(
              `- [${row.itemTypeLabel}] **${row.item.name}** (Vencimento: ${row.dueDateLabel} · ${row.daysOverdue} dia(s) de atraso · Responsável: ${row.assigneeName}) — **Motivo:** ${reason}`
            );
          }
        }
        lines.push('');
      }
    }
  }

  if (report.includeImpediments) {
    lines.push('## Pendências e Entraves');
    if (report.impediments.length === 0) {
      lines.push('- Nenhuma pendência ou entrave registrado para este escopo.');
    } else {
      for (const imp of report.impediments) {
        lines.push(
          `- [${imp.statusLabel}] **${imp.description}** · Com: ${imp.partyLabel} · Atividade: [${imp.itemTypeLabel}] ${imp.itemName} (${imp.containerName})`
        );
      }
    }
    lines.push('');
  }

  if (report.attentionPoints) {
    lines.push('## Pontos de Atenção');
    lines.push(report.attentionPoints);
    lines.push('');
  }

  return lines.join('\n');
}
