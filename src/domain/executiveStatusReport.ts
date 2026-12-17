import type {
  ComputedProgress,
  Project,
  ProjectPlanning,
  ProjectRisk,
  ProjectScheduleGovernance,
  RiskLevel,
  StakeholderPerson,
  TaskList,
  User,
  WorkItem,
} from '../types/pm';
import { computeCollectionProgress } from './hierarchy';
import { getListType, isListIncludedInReports } from './permissions';
import { formatBRDate } from './reports';
import { resolveImpedimentParty } from './impediments';
import { formatDurationCompact, getSessionElapsedSeconds } from './timeTracking';
import { ITEM_TYPE_LABEL, PRIORITY_LABEL } from '../utils/format';

export type ExecutiveHealthStatus = 'no_prazo' | 'atencao' | 'critico';

export interface ExecutiveMilestoneRow {
  id: string;
  name: string;
  listName: string;
  assigneeName: string;
  dueDateISO: string | null;
  dueDateLabel: string;
  status: 'atingido' | 'atrasado' | 'previsto';
  statusLabel: string;
}

export interface ExecutiveListRow {
  id: string;
  name: string;
  listTypeLabel: string;
  totalItems: number;
  completedItems: number;
  delayedItems: number;
  progressPercent: number;
  loggedSeconds: number;
  loggedLabel: string;
}

export interface ExecutiveAttentionItemRow {
  id: string;
  name: string;
  itemTypeLabel: string;
  listName: string;
  assigneeName: string;
  priorityLabel: string;
  dueDateISO: string;
  dueDateLabel: string;
  isOverdue: boolean;
  daysDelta: number; // positive = days overdue when isOverdue, or days remaining when !isOverdue
}

export interface ExecutiveCollaboratorHoursRow {
  userId: string;
  userName: string;
  totalSeconds: number;
  formattedDuration: string;
  sessionCount: number;
}

export interface ExecutiveImpedimentRow {
  id: string;
  itemId: string;
  itemName: string;
  itemTypeLabel: string;
  listName: string;
  description: string;
  partyLabel: string;
  partyType: 'none' | 'internal' | 'external';
  resolved: boolean;
  statusLabel: string;
  createdAt: string;
}

export interface ExecutiveStatusReportData {
  project: Project;
  teamName: string;
  authorName: string;
  referenceDateISO: string;
  referenceDateLabel: string;
  generatedAt: string;
  governanceLabel: string;
  scopeDeclaration: string;
  executiveNotes: string;
  includeImpediments: boolean;
  impediments: ExecutiveImpedimentRow[];
  health: {
    status: ExecutiveHealthStatus;
    label: string;
    summary: string;
  };
  kpis: {
    overallProgressPercent: number;
    totalItems: number;
    totalCompletedItems: number;
    etapasCompleted: number;
    etapasTotal: number;
    tarefasCompleted: number;
    tarefasTotal: number;
    marcosCompleted: number;
    marcosTotal: number;
    overdueCount: number;
    due15dCount: number;
    totalLoggedSeconds: number;
    totalLoggedLabel: string;
    activeRisksCount: number;
    highRisksCount: number;
  };
  milestones: ExecutiveMilestoneRow[];
  listsSummary: ExecutiveListRow[];
  attentionItems: ExecutiveAttentionItemRow[];
  risks: ProjectRisk[];
  timeByCollaborator: ExecutiveCollaboratorHoursRow[];
  focalPoints: StakeholderPerson[];
}

function parseISODateUTC(iso: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function diffCalendarDays(fromISO: string, toISO: string): number {
  const a = parseISODateUTC(fromISO);
  const b = parseISODateUTC(toISO);
  if (a === null || b === null) return 0;
  return Math.round((b - a) / 86_400_000);
}

const RISK_ORDER: Record<RiskLevel, number> = {
  alto: 0,
  medio: 1,
  baixo: 2,
};

function formatGovernanceLabel(governance?: ProjectScheduleGovernance): string {
  if (!governance) return 'Cronograma em planejamento';
  const versionTag = governance.version > 0 ? `v${governance.version}` : 'Inicial';
  if (governance.status === 'em_vigor') {
    return `Cronograma ${versionTag} · Em vigor`;
  }
  if (governance.status === 'modificando') {
    return `Cronograma ${versionTag} · Em revisão`;
  }
  return `Cronograma ${versionTag} · Em planejamento`;
}

export function buildExecutiveStatusReportData(params: {
  project: Project;
  teamName: string;
  lists: TaskList[];
  projectItems: WorkItem[];
  allItems: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  usersById: Record<string, User>;
  planning: ProjectPlanning;
  governance?: ProjectScheduleGovernance;
  authorName: string;
  referenceDateISO: string;
  generatedAt: string;
  nowMs?: number;
  executiveNotes?: string;
  includeImpediments?: boolean;
}): ExecutiveStatusReportData {
  const {
    project,
    teamName,
    lists,
    projectItems,
    allItems,
    progressMap,
    usersById,
    planning,
    governance,
    authorName,
    referenceDateISO,
    generatedAt,
    nowMs = Date.now(),
    executiveNotes = '',
    includeImpediments = false,
  } = params;

  const includedLists = lists
    .filter((l) => l.projectId === project.id && isListIncludedInReports(l))
    .sort((a, b) => a.order - b.order);
  const includedListIds = new Set(includedLists.map((l) => l.id));
  const listsById = Object.fromEntries(includedLists.map((l) => [l.id, l]));

  const reportItems = projectItems.filter(
    (item) => item.projectId === project.id && includedListIds.has(item.listId)
  );

  const isCompletedItem = (item: WorkItem): boolean =>
    Boolean(progressMap[item.id]?.isCompleted ?? item.completed) || item.status === 'encerrado';

  const isOverdueItem = (item: WorkItem): boolean => {
    if (isCompletedItem(item) || !item.dueDate) return false;
    return diffCalendarDays(referenceDateISO, item.dueDate) < 0;
  };

  const overall = computeCollectionProgress(reportItems, allItems);
  const etapas = reportItems.filter((i) => i.itemType === 'etapa');
  const tarefas = reportItems.filter((i) => i.itemType === 'tarefa');
  const marcos = reportItems.filter((i) => i.itemType === 'marco');

  const overdueItems = reportItems.filter(isOverdueItem);
  const due15dItems = reportItems.filter((item) => {
    if (isCompletedItem(item) || !item.dueDate) return false;
    const delta = diffCalendarDays(referenceDateISO, item.dueDate);
    return delta >= 0 && delta <= 15;
  });

  // Aggregate logged time across ALL project items (including extra actions if work was logged)
  const collaboratorMap = new Map<
    string,
    { userId: string; userName: string; totalSeconds: number; sessionCount: number }
  >();
  let totalLoggedSeconds = 0;

  for (const item of projectItems.filter((i) => i.projectId === project.id)) {
    for (const log of item.timeLogs ?? []) {
      const secs = getSessionElapsedSeconds(log, nowMs);
      totalLoggedSeconds += secs;
      const resolvedName = usersById[log.userId]?.name || log.userName || 'Colaborador';
      const existing = collaboratorMap.get(log.userId);
      if (!existing) {
        collaboratorMap.set(log.userId, {
          userId: log.userId,
          userName: resolvedName,
          totalSeconds: secs,
          sessionCount: 1,
        });
      } else {
        existing.totalSeconds += secs;
        existing.sessionCount += 1;
      }
    }
  }

  const timeByCollaborator: ExecutiveCollaboratorHoursRow[] = Array.from(collaboratorMap.values())
    .filter((entry) => entry.totalSeconds > 0)
    .sort((a, b) => b.totalSeconds - a.totalSeconds || a.userName.localeCompare(b.userName))
    .map((entry) => ({
      ...entry,
      formattedDuration: formatDurationCompact(entry.totalSeconds),
    }));

  // Milestones
  const milestones: ExecutiveMilestoneRow[] = [...marcos]
    .sort((a, b) => {
      if (!a.dueDate && !b.dueDate) return a.name.localeCompare(b.name);
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    })
    .map((m) => {
      const achieved = isCompletedItem(m);
      const overdue = !achieved && isOverdueItem(m);
      const status: ExecutiveMilestoneRow['status'] = achieved
        ? 'atingido'
        : overdue
          ? 'atrasado'
          : 'previsto';
      return {
        id: m.id,
        name: m.name,
        listName: listsById[m.listId]?.name ?? 'Lista',
        assigneeName: m.assigneeId ? (usersById[m.assigneeId]?.name ?? 'Sem responsável') : 'Sem responsável',
        dueDateISO: m.dueDate,
        dueDateLabel: m.dueDate ? formatBRDate(m.dueDate) : 'Sem data',
        status,
        statusLabel:
          status === 'atingido'
            ? 'Atingido'
            : status === 'atrasado'
              ? 'Em atraso'
              : 'Previsto',
      };
    });

  // Lists summary
  const listsSummary: ExecutiveListRow[] = includedLists.map((list) => {
    const itemsInList = reportItems.filter((i) => i.listId === list.id);
    const listProgress = computeCollectionProgress(itemsInList, allItems);
    const completedItems = itemsInList.filter(isCompletedItem).length;
    const delayedItems = itemsInList.filter(isOverdueItem).length;
    const listLoggedSeconds = itemsInList.reduce(
      (sum, item) =>
        sum +
        (item.timeLogs ?? []).reduce(
          (itemSum, log) => itemSum + getSessionElapsedSeconds(log, nowMs),
          0
        ),
      0
    );
    const lt = getListType(list);
    return {
      id: list.id,
      name: list.name,
      listTypeLabel: lt === 'cronograma' ? 'Cronograma' : 'Tarefas adicionais',
      totalItems: itemsInList.length,
      completedItems,
      delayedItems,
      progressPercent: listProgress.percent,
      loggedSeconds: listLoggedSeconds,
      loggedLabel: formatDurationCompact(listLoggedSeconds),
    };
  });

  // Critical & Upcoming items (overdue sorted oldest first, then upcoming within 15d sorted soonest first)
  const sortedOverdue = [...overdueItems].sort((a, b) =>
    (a.dueDate ?? '').localeCompare(b.dueDate ?? '')
  );
  const sortedUpcoming = [...due15dItems].sort((a, b) =>
    (a.dueDate ?? '').localeCompare(b.dueDate ?? '')
  );
  const attentionItems: ExecutiveAttentionItemRow[] = [...sortedOverdue, ...sortedUpcoming]
    .slice(0, 20)
    .map((item) => {
      const dueDateISO = item.dueDate ?? referenceDateISO;
      const rawDelta = diffCalendarDays(referenceDateISO, dueDateISO);
      const isOverdue = rawDelta < 0;
      return {
        id: item.id,
        name: item.name,
        itemTypeLabel: ITEM_TYPE_LABEL[item.itemType],
        listName: listsById[item.listId]?.name ?? 'Lista',
        assigneeName: item.assigneeId
          ? (usersById[item.assigneeId]?.name ?? 'Sem responsável')
          : 'Sem responsável',
        priorityLabel: PRIORITY_LABEL[item.priority],
        dueDateISO,
        dueDateLabel: formatBRDate(dueDateISO),
        isOverdue,
        daysDelta: Math.abs(rawDelta),
      };
    });

  // Risks sorted Alto -> Médio -> Baixo
  const risks = [...(planning.riscos ?? [])].sort(
    (a, b) => (RISK_ORDER[a.nivel] ?? 9) - (RISK_ORDER[b.nivel] ?? 9)
  );
  const highRisksCount = risks.filter((r) => r.nivel === 'alto').length;

  // Grounded executive health indicator
  const overdueMilestones = milestones.filter((m) => m.status === 'atrasado').length;
  let health: ExecutiveStatusReportData['health'];
  if (overdueMilestones > 0 || overdueItems.length >= 3 || highRisksCount >= 2) {
    health = {
      status: 'critico',
      label: 'Crítico',
      summary: `${overdueItems.length} item(ns) em atraso e ${highRisksCount} risco(s) alto(s) demandam ação imediata.`,
    };
  } else if (overdueItems.length > 0 || highRisksCount > 0) {
    health = {
      status: 'atencao',
      label: 'Atenção',
      summary: `${overdueItems.length} pendência(s) vencida(s) e ${highRisksCount} risco(s) alto(s) em acompanhamento.`,
    };
  } else {
    health = {
      status: 'no_prazo',
      label: 'No prazo',
      summary: 'Cronograma em dia, sem pendências vencidas ou riscos críticos em aberto.',
    };
  }

  const impediments: ExecutiveImpedimentRow[] = [];
  if (includeImpediments) {
    for (const item of reportItems) {
      const itemImps = item.impediments ?? [];
      if (itemImps.length === 0) continue;
      const listName = listsById[item.listId]?.name ?? 'Lista';
      for (const imp of itemImps) {
        const party = resolveImpedimentParty(imp, usersById);
        impediments.push({
          id: imp.id,
          itemId: item.id,
          itemName: item.name,
          itemTypeLabel: ITEM_TYPE_LABEL[item.itemType],
          listName,
          description: imp.description,
          partyLabel:
            party.type === 'external' ? `${party.label} (Externo)` : party.label,
          partyType: party.type,
          resolved: imp.resolved,
          statusLabel: imp.resolved ? 'Solucionado' : 'Em aberto',
          createdAt: imp.createdAt,
        });
      }
    }
    impediments.sort((a, b) => {
      if (a.resolved !== b.resolved) return a.resolved ? 1 : -1;
      return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
    });
  }

  return {
    project,
    teamName,
    authorName,
    referenceDateISO,
    referenceDateLabel: formatBRDate(referenceDateISO),
    generatedAt,
    governanceLabel: formatGovernanceLabel(governance),
    scopeDeclaration: (planning.escopoDeclaracao ?? '').trim(),
    executiveNotes: executiveNotes.trim(),
    includeImpediments,
    impediments,
    health,
    kpis: {
      overallProgressPercent: overall.percent,
      totalItems: reportItems.length,
      totalCompletedItems: reportItems.filter(isCompletedItem).length,
      etapasCompleted: etapas.filter(isCompletedItem).length,
      etapasTotal: etapas.length,
      tarefasCompleted: tarefas.filter(isCompletedItem).length,
      tarefasTotal: tarefas.length,
      marcosCompleted: marcos.filter(isCompletedItem).length,
      marcosTotal: marcos.length,
      overdueCount: overdueItems.length,
      due15dCount: due15dItems.length,
      totalLoggedSeconds,
      totalLoggedLabel: formatDurationCompact(totalLoggedSeconds),
      activeRisksCount: risks.length,
      highRisksCount,
    },
    milestones,
    listsSummary,
    attentionItems,
    risks,
    timeByCollaborator,
    focalPoints: planning.pessoas ?? [],
  };
}
