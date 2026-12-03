import type {
  ActivityEntry,
  ComputedProgress,
  ItemStatus,
  ItemType,
  Project,
  TaskList,
  User,
  WorkItem,
} from '../types/pm';
import { addDaysISO, ITEM_TYPE_LABEL, STATUS_LABEL } from '../utils/format';
import { computeCollectionProgress, matchesDueFilter, parseDateUTC } from './hierarchy';
import { getEffectiveItemStatus } from './views';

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
  projectName?: string;
  progressPercent: number;
  totalItems: number;
  completedTotalCount: number;
  plannedItems: ReportActivityRow[];
  completedItems: ReportActivityRow[];
  earlyItems: ReportActivityRow[];
  delayedItems: ReportActivityRow[];
}

export interface OverviewReportData {
  reportType: OverviewReportType;
  scopeKind: 'projeto' | 'equipe';
  scopeTitle: string;
  scopeSubtitle: string;
  period: ResolvedReportPeriod;
  generatedAt: string;
  authorName: string;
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
  } = params;

  const listsById = Object.fromEntries(lists.map((l) => [l.id, l]));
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

  const rows = items.map(toRow);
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
  const overallProgress = computeCollectionProgress(items, allItems);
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
      ? lists.map((l) => {
          const lItems = items.filter((i) => i.listId === l.id);
          const lRows = rows.filter((r) => r.item.listId === l.id);
          const prog = computeCollectionProgress(lItems, allItems);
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
          const pItems = items.filter((i) => i.projectId === p.id);
          const pRows = rows.filter((r) => r.item.projectId === p.id);
          const prog = computeCollectionProgress(pItems, allItems);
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
    projects.length > 0 ? projects.map((p) => p.id) : items.map((i) => i.projectId)
  );
  const relevantLists = [...lists]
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
    projectName: string | undefined,
    sectionRows: ReportActivityRow[],
    sectionItems: WorkItem[]
  ): ReportListSection => {
    const prog = computeCollectionProgress(sectionItems, allItems);
    return {
      listId,
      listName,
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
      const sectionItems = items.filter((i) => i.listId === l.id);
      return buildListSection(
        l.id,
        l.name,
        scopeKind === 'equipe' ? projectsById[l.projectId]?.name : undefined,
        sectionRows,
        sectionItems
      );
    })
    .filter((sec) => scopeKind === 'projeto' || sec.totalItems > 0);

  const coveredListIds = new Set(byListSections.map((s) => s.listId));
  const orphanRows = rows.filter((r) => !coveredListIds.has(r.item.listId));
  if (orphanRows.length > 0) {
    const orphanItems = items.filter((i) => !coveredListIds.has(i.listId));
    byListSections.push(
      buildListSection('outros', 'Outras atividades', undefined, orphanRows, orphanItems)
    );
  }

  return {
    reportType,
    scopeKind,
    scopeTitle,
    scopeSubtitle,
    period,
    generatedAt,
    authorName,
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
  const { indicators, period } = report;

  lines.push(`# ${REPORT_TYPE_TITLE[report.reportType]} — ${report.scopeTitle}`);
  lines.push(`Escopo: ${report.scopeSubtitle}`);
  lines.push(`Período analisado: ${period.label}`);
  lines.push(`Emitido por: ${report.authorName} em ${report.generatedAt}`);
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
    lines.push('## Cronograma do Período');
    lines.push(
      `Conforme cronograma, as atividades previstas para o período (${formatBRDate(period.startISO)} a ${formatBRDate(period.endISO)}) eram:`
    );
    if (report.plannedItems.length === 0) {
      lines.push('- Nenhuma atividade prevista com vencimento neste período.');
    } else {
      for (const row of report.plannedItems) {
        lines.push(
          `- [${row.itemTypeLabel}] **${row.item.name}** (${row.containerName}) — Prazo: ${row.dueDateLabel} · Responsável: ${row.assigneeName} · Situação: ${row.statusLabel}`
        );
      }
    }
    lines.push('');

    lines.push('### Atividades Realizadas no Período');
    lines.push('Foram realizadas estas no período:');
    if (report.completedItems.length === 0) {
      lines.push('- Nenhuma atividade concluída neste período.');
    } else {
      for (const row of report.completedItems) {
        const doneDate = formatBRDate(row.completionDateISO ?? row.item.dueDate);
        lines.push(
          `- [${row.itemTypeLabel}] **${row.item.name}** (${row.containerName}) — Concluída em: ${doneDate} · Responsável: ${row.assigneeName}`
        );
      }
    }
    lines.push('');

    lines.push('### Atividades em Atraso e Motivos');
    if (report.delayedItems.length === 0) {
      lines.push('Nenhuma atividade em atraso identificada para este período.');
    } else {
      lines.push('Tais atividades estão atrasadas pelos seguintes motivos:');
      for (const row of report.delayedItems) {
        const reason = row.delayReason || 'Motivo não informado';
        lines.push(
          `- [${row.itemTypeLabel}] **${row.item.name}** (Vencimento: ${row.dueDateLabel} · ${row.daysOverdue} dia(s) de atraso · Responsável: ${row.assigneeName}) — **Motivo:** ${reason}`
        );
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}
