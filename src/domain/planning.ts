import type {
  ComputedProgress,
  Project,
  ProjectPlanning,
  TaskList,
  Team,
  User,
  WorkItem,
} from '../types/pm';
import {
  computeCollectionProgress,
  matchesDueFilter,
} from './hierarchy';
import { isItemVisibleToUser, isProjectVisibleToUser } from './permissions';

export interface TeamProjectSummary {
  project: Project;
  listCount: number;
  totalItems: number;
  completedItems: number;
  overdueCount: number;
  due7dCount: number;
  due15dCount: number;
  due30dCount: number;
  progress: ComputedProgress;
}

export interface TeamOverviewStats {
  team: Team;
  overallProgress: ComputedProgress;
  projectSummaries: TeamProjectSummary[];
  totalProjects: number;
  totalEtapas: number;
  completedEtapas: number;
  totalTarefas: number;
  completedTarefas: number;
  totalMarcos: number;
  completedMarcos: number;
  overdueCount: number;
  due7dCount: number;
  due15dCount: number;
  due30dCount: number;
  visibleItems: WorkItem[];
}

export function computeTeamOverviewStats(params: {
  team: Team;
  projects: Project[];
  lists: TaskList[];
  allItems: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  currentUser: User;
  referenceDateISO: string;
}): TeamOverviewStats {
  const { team, projects, lists, allItems, progressMap, currentUser, referenceDateISO } =
    params;

  const projectsById = Object.fromEntries(projects.map((p) => [p.id, p]));
  const teamProjects = projects.filter(
    (p) => p.teamId === team.id && isProjectVisibleToUser(p, currentUser)
  );
  const teamProjectIds = new Set(teamProjects.map((p) => p.id));

  const visibleItems = allItems.filter(
    (item) =>
      teamProjectIds.has(item.projectId) &&
      isItemVisibleToUser(item, currentUser, projectsById)
  );

  const projectSummaries: TeamProjectSummary[] = teamProjects.map((project) => {
    const pLists = lists.filter((l) => l.projectId === project.id);
    const pItems = visibleItems.filter((i) => i.projectId === project.id);
    const prog = computeCollectionProgress(pItems, allItems);
    const completedItems = pItems.filter(
      (i) => progressMap[i.id]?.isCompleted ?? i.completed
    ).length;
    const isOpenItem = (i: WorkItem) =>
      !(progressMap[i.id]?.isCompleted ?? i.completed) && i.status !== 'encerrado';
    const overdueCount = pItems.filter(
      (i) => isOpenItem(i) && matchesDueFilter(i.dueDate, 'overdue', referenceDateISO)
    ).length;
    const due7dCount = pItems.filter(
      (i) => isOpenItem(i) && matchesDueFilter(i.dueDate, '7d', referenceDateISO)
    ).length;
    const due15dCount = pItems.filter(
      (i) => isOpenItem(i) && matchesDueFilter(i.dueDate, '15d', referenceDateISO)
    ).length;
    const due30dCount = pItems.filter(
      (i) => isOpenItem(i) && matchesDueFilter(i.dueDate, '30d', referenceDateISO)
    ).length;

    return {
      project,
      listCount: pLists.length,
      totalItems: pItems.length,
      completedItems,
      overdueCount,
      due7dCount,
      due15dCount,
      due30dCount,
      progress: prog,
    };
  });

  const overallProgress = computeCollectionProgress(visibleItems, allItems);

  const etapas = visibleItems.filter((i) => i.itemType === 'etapa');
  const tarefas = visibleItems.filter((i) => i.itemType === 'tarefa');
  const marcos = visibleItems.filter((i) => i.itemType === 'marco');

  return {
    team,
    overallProgress,
    projectSummaries,
    totalProjects: teamProjects.length,
    totalEtapas: etapas.length,
    completedEtapas: etapas.filter(
      (e) => progressMap[e.id]?.isCompleted ?? e.completed
    ).length,
    totalTarefas: tarefas.length,
    completedTarefas: tarefas.filter(
      (t) => progressMap[t.id]?.isCompleted ?? t.completed
    ).length,
    totalMarcos: marcos.length,
    completedMarcos: marcos.filter((m) => m.completed).length,
    overdueCount: visibleItems.filter(
      (i) =>
        !(progressMap[i.id]?.isCompleted ?? i.completed) &&
        i.status !== 'encerrado' &&
        matchesDueFilter(i.dueDate, 'overdue', referenceDateISO)
    ).length,
    due7dCount: visibleItems.filter(
      (i) =>
        !(progressMap[i.id]?.isCompleted ?? i.completed) &&
        i.status !== 'encerrado' &&
        matchesDueFilter(i.dueDate, '7d', referenceDateISO)
    ).length,
    due15dCount: visibleItems.filter(
      (i) =>
        !(progressMap[i.id]?.isCompleted ?? i.completed) &&
        i.status !== 'encerrado' &&
        matchesDueFilter(i.dueDate, '15d', referenceDateISO)
    ).length,
    due30dCount: visibleItems.filter(
      (i) =>
        !(progressMap[i.id]?.isCompleted ?? i.completed) &&
        i.status !== 'encerrado' &&
        matchesDueFilter(i.dueDate, '30d', referenceDateISO)
    ).length,
    visibleItems,
  };
}

export function createEmptyPlanning(projectId: string): ProjectPlanning {
  return {
    projectId,
    escopoDeclaracao: '',
    escopoEntregaveis: [],
    escopoExclusoes: [],
    pessoas: [],
    premissas: [],
    restricoes: [],
    riscos: [],
    comunicacao: [],
    qualidade: [],
    relatorios: [],
    reportReminderEnabled: false,
    reportReminderDay: null,
    reportLastSentMonth: null,
    reportLastSentAt: null,
    reportLastSentBy: null,
  };
}

export interface MonthlyReportReminderState {
  enabled: boolean;
  targetDay: number | null;
  effectiveTargetDay: number | null;
  currentMonth: string;
  daysRemaining: number | null;
  isOverdue: boolean;
  isSentThisMonth: boolean;
  shouldRemind: boolean;
  targetDateLabel: string | null;
}

export function computeMonthlyReportReminderState(
  planning: Pick<
    ProjectPlanning,
    'reportReminderEnabled' | 'reportReminderDay' | 'reportLastSentMonth'
  > | null | undefined,
  referenceDateISO: string
): MonthlyReportReminderState {
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(referenceDateISO);
  const [yearStr, monthStr, dayStr] = validDate
    ? referenceDateISO.split('-')
    : new Date().toISOString().slice(0, 10).split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const currentDay = Number(dayStr);
  const currentMonth = `${yearStr}-${monthStr}`;
  const rawDay = planning?.reportReminderDay ?? null;
  const enabled = Boolean(
    planning?.reportReminderEnabled &&
      typeof rawDay === 'number' &&
      Number.isFinite(rawDay) &&
      rawDay >= 1 &&
      rawDay <= 31
  );
  const isSentThisMonth = planning?.reportLastSentMonth === currentMonth;

  if (!enabled || rawDay === null) {
    return {
      enabled: false,
      targetDay: rawDay,
      effectiveTargetDay: null,
      currentMonth,
      daysRemaining: null,
      isOverdue: false,
      isSentThisMonth,
      shouldRemind: false,
      targetDateLabel: null,
    };
  }

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const effectiveTargetDay = Math.min(Math.trunc(rawDay), daysInMonth);
  const daysRemaining = effectiveTargetDay - currentDay;
  const isOverdue = daysRemaining < 0;
  const shouldRemind = !isSentThisMonth && daysRemaining <= 5;
  const targetDateLabel = `${String(effectiveTargetDay).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;

  return {
    enabled: true,
    targetDay: Math.trunc(rawDay),
    effectiveTargetDay,
    currentMonth,
    daysRemaining,
    isOverdue,
    isSentThisMonth,
    shouldRemind,
    targetDateLabel,
  };
}

export function buildPlanningReportMarkdown(params: {
  project: Project;
  teamName: string;
  planning: ProjectPlanning;
  authorName: string;
  generatedAt: string;
}): string {
  const { project, teamName, planning, authorName, generatedAt } = params;
  const lines: string[] = [];

  lines.push(`# Relatório de Planejamento — ${project.name}`);
  lines.push(`Equipe: ${teamName}`);
  lines.push(`Gerado por: ${authorName} em ${generatedAt}`);
  lines.push('');

  lines.push('## 1. Escopo do Projeto (PMBOK)');
  lines.push(
    planning.escopoDeclaracao.trim() || '_Declaração de escopo não preenchida._'
  );
  lines.push('');
  lines.push('### Entregáveis Principais');
  if (planning.escopoEntregaveis.length === 0) {
    lines.push('- Nenhum entregável registrado.');
  } else {
    for (const item of planning.escopoEntregaveis) {
      if (item.text.trim()) lines.push(`- ${item.text.trim()}`);
    }
  }
  lines.push('');
  lines.push('### Exclusões do Escopo');
  if (planning.escopoExclusoes.length === 0) {
    lines.push('- Nenhuma exclusão registrada.');
  } else {
    for (const item of planning.escopoExclusoes) {
      if (item.text.trim()) lines.push(`- ${item.text.trim()}`);
    }
  }
  lines.push('');

  lines.push('## 2. Partes Interessadas (Pessoas)');
  if (planning.pessoas.length === 0) {
    lines.push('_Nenhuma pessoa cadastrada._');
  } else {
    lines.push('| Nome | Parte | Função | Contato |');
    lines.push('| --- | --- | --- | --- |');
    for (const p of planning.pessoas) {
      lines.push(
        `| ${p.nome || '—'} | ${p.parte || '—'} | ${p.funcao || '—'} | ${p.contato || '—'} |`
      );
    }
  }
  lines.push('');

  lines.push('## 3. Premissas e Restrições do Projeto');
  lines.push('### Premissas');
  if (planning.premissas.length === 0) {
    lines.push('_Nenhuma premissa cadastrada._');
  } else {
    for (const pr of planning.premissas) {
      const desc = pr.descricao.trim() ? `: ${pr.descricao.trim()}` : '';
      lines.push(`- **${pr.titulo.trim() || 'Premissa sem título'}**${desc}`);
    }
  }
  lines.push('');
  lines.push('### Restrições');
  const restricoes = planning.restricoes ?? [];
  if (restricoes.length === 0) {
    lines.push('_Nenhuma restrição cadastrada._');
  } else {
    for (const r of restricoes) {
      const desc = r.descricao.trim() ? `: ${r.descricao.trim()}` : '';
      lines.push(`- **${r.titulo.trim() || 'Restrição sem título'}**${desc}`);
    }
  }
  lines.push('');

  lines.push('## 4. Riscos e Ações de Remediação');
  if (planning.riscos.length === 0) {
    lines.push('_Nenhum risco cadastrado._');
  } else {
    lines.push('| Risco | Nível | Ação de Remediação | Responsável |');
    lines.push('| --- | --- | --- | --- |');
    for (const r of planning.riscos) {
      lines.push(
        `| ${r.risco || '—'} | ${r.nivel.toUpperCase()} | ${r.remediacao || '—'} | ${r.responsavel || '—'} |`
      );
    }
  }
  lines.push('');

  const comunicacao = planning.comunicacao ?? [];
  lines.push('## 5. Plano de Comunicação');
  if (comunicacao.length === 0) {
    lines.push('_Nenhum item de plano de comunicação cadastrado._');
  } else {
    lines.push('| Público / Stakeholder | Informação / Conteúdo | Canal | Frequência | Responsável |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const c of comunicacao) {
      lines.push(
        `| ${c.publico || '—'} | ${c.informacao || '—'} | ${c.canal || '—'} | ${c.frequencia || '—'} | ${c.responsavel || '—'} |`
      );
    }
  }
  lines.push('');

  const qualidade = planning.qualidade ?? [];
  lines.push('## 6. Gestão de Qualidade');
  if (qualidade.length === 0) {
    lines.push('_Nenhum critério de qualidade cadastrado._');
  } else {
    lines.push('| Entrega do Projeto | Critério de Aceitação | Forma de Assumir o Critério |');
    lines.push('| --- | --- | --- |');
    for (const q of qualidade) {
      lines.push(
        `| ${q.entrega || '—'} | ${q.criterioAceitacao || '—'} | ${q.formaAssumir || '—'} |`
      );
    }
  }
  lines.push('');

  lines.push('## 7. Rotina de Envio de Relatório Mensal');
  if (planning.reportReminderEnabled && planning.reportReminderDay) {
    lines.push(
      `- Lembrete mensal ativo para todo dia **${String(planning.reportReminderDay).padStart(2, '0')}** de cada mês.`
    );
    if (planning.reportLastSentAt) {
      lines.push(
        `- Último envio confirmado: ${planning.reportLastSentAt}${
          planning.reportLastSentBy ? ` por ${planning.reportLastSentBy}` : ''
        }.`
      );
    }
  } else {
    lines.push('- Lembrete mensal recorrente não ativado para este projeto.');
  }

  return lines.join('\n');
}
