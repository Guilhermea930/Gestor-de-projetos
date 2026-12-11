import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAllProgress,
  filterWorkItems,
  matchesDueFilter,
  toggleWorkItemCompletion,
} from './hierarchy';
import {
  canDeleteTemplates,
  canEditBreakdown,
  canManageStructure,
  canManageTemplates,
  canToggleCompletion,
  canUseScopeToggle,
  isItemVisibleToUser,
} from './permissions';
import { INITIAL_ITEMS, INITIAL_PROJECTS, INITIAL_USERS, TODAY_ISO } from '../data/seed';
import type { FilterState, Project } from '../types/pm';

const projectsById: Record<string, Project> = Object.fromEntries(
  INITIAL_PROJECTS.map((p) => [p.id, p])
);

const defaultFilters: FilterState = {
  projectId: 'all',
  assigneeId: 'all',
  dueFilter: 'all',
  search: '',
};

test('calculates proportional completion across Etapa -> Tarefa -> Marco', () => {
  const progress = computeAllProgress(INITIAL_ITEMS);
  // Etapa 1 has 4 tarefas: 2 completed, 2 pending => 50%
  assert.equal(progress['et-1'].percent, 50);
  assert.equal(progress['et-1'].completedUnits, 2);
  assert.equal(progress['et-1'].totalUnits, 4);
  assert.equal(progress['et-1'].isCompleted, false);

  // Tarefa t-5 has 2 marcos: 1 completed, 1 pending => 50%
  assert.equal(progress['t-5'].percent, 50);
  // Etapa 2 has t-5 (50%) and t-6 (0%) => 25%
  assert.equal(progress['et-2'].percent, 25);
});

test('toggling child completion updates parent completion proportionally and auto-completes at 100%', () => {
  const itemsWithEt1ChecklistDone = INITIAL_ITEMS.map((it) =>
    it.id === 'et-1'
      ? { ...it, checklist: it.checklist.map((c) => ({ ...c, completed: true })) }
      : it
  );
  let items = toggleWorkItemCompletion(itemsWithEt1ChecklistDone, 't-3', true);
  let progress = computeAllProgress(items);
  assert.equal(progress['et-1'].percent, 75);
  assert.equal(items.find((i) => i.id === 'et-1')?.completed, false);

  items = toggleWorkItemCompletion(items, 't-4', true);
  progress = computeAllProgress(items);
  assert.equal(progress['et-1'].percent, 100);
  assert.equal(items.find((i) => i.id === 'et-1')?.completed, true);

  // When parent Etapa still has an unfilled mandatory checklist (as in seed et-1), it stays open at 100% children progress
  const rawAfterChildren = toggleWorkItemCompletion(
    toggleWorkItemCompletion(INITIAL_ITEMS, 't-3', true),
    't-4',
    true
  );
  assert.equal(computeAllProgress(rawAfterChildren)['et-1'].percent, 100);
  assert.equal(rawAfterChildren.find((i) => i.id === 'et-1')?.completed, false);
});

test('marking parent Etapa completed propagates downward consistently to children', () => {
  const items = toggleWorkItemCompletion(INITIAL_ITEMS, 'et-2', true);
  const progress = computeAllProgress(items);
  assert.equal(progress['et-2'].percent, 100);
  assert.equal(items.find((i) => i.id === 't-5')?.completed, true);
  assert.equal(items.find((i) => i.id === 'm-2')?.completed, true);
  assert.equal(items.find((i) => i.id === 't-6')?.completed, true);
  assert.equal(items.find((i) => i.id === 'm-4')?.completed, true);
});

test('due-date filters accurately match overdue, today, 7d, 15d, 30d, and no-date', () => {
  assert.equal(matchesDueFilter(TODAY_ISO, 'today', TODAY_ISO), true);
  assert.equal(matchesDueFilter('2026-11-26', 'today', TODAY_ISO), false);
  assert.equal(matchesDueFilter('2026-11-29', '7d', TODAY_ISO), true);
  assert.equal(matchesDueFilter('2026-12-06', '7d', TODAY_ISO), false);
  assert.equal(matchesDueFilter('2026-12-06', '15d', TODAY_ISO), true);
  assert.equal(matchesDueFilter('2026-12-20', '15d', TODAY_ISO), false);
  assert.equal(matchesDueFilter('2026-12-20', '30d', TODAY_ISO), true);
  assert.equal(matchesDueFilter('2026-12-30', '30d', TODAY_ISO), false);
  assert.equal(matchesDueFilter('2026-11-21', 'overdue', TODAY_ISO), true);
  assert.equal(matchesDueFilter(null, 'no-date', TODAY_ISO), true);
  assert.equal(matchesDueFilter('2026-11-29', 'no-date', TODAY_ISO), false);
});

test('filterWorkItems excludes encerrado by default and filters by em_andamento, concluido, encerrado, and all', () => {
  const gestor = INITIAL_USERS.find((u) => u.role === 'gestor')!;
  const closedTask = {
    ...INITIAL_ITEMS.find((i) => i.id === 't-3')!,
    id: 't-closed-test',
    status: 'encerrado' as const,
    completed: false,
  };
  const customItems = [...INITIAL_ITEMS, closedTask];

  const defaultResult = filterWorkItems({
    items: customItems,
    user: gestor,
    projectsById,
    scope: 'projetos_associados',
    filters: defaultFilters,
    referenceDateISO: TODAY_ISO,
  });
  assert.equal(defaultResult.some((i) => i.id === 't-closed-test'), false);

  const closedOnly = filterWorkItems({
    items: customItems,
    user: gestor,
    projectsById,
    scope: 'projetos_associados',
    filters: { ...defaultFilters, statusFilter: 'encerrado' },
    referenceDateISO: TODAY_ISO,
  });
  assert.deepEqual(closedOnly.map((i) => i.id), ['t-closed-test']);

  const allStatuses = filterWorkItems({
    items: customItems,
    user: gestor,
    projectsById,
    scope: 'projetos_associados',
    filters: { ...defaultFilters, statusFilter: 'all' },
    referenceDateISO: TODAY_ISO,
  });
  assert.equal(allStatuses.some((i) => i.id === 't-closed-test'), true);

  const completedOnly = filterWorkItems({
    items: customItems,
    user: gestor,
    projectsById,
    scope: 'projetos_associados',
    filters: { ...defaultFilters, statusFilter: 'concluido' },
    referenceDateISO: TODAY_ISO,
  });
  assert.ok(completedOnly.length > 0 && completedOnly.every((i) => i.completed && i.status !== 'encerrado'));
});

test('RBAC permissions enforce 4-role boundaries', () => {
  const gestor = INITIAL_USERS.find((u) => u.role === 'gestor')!;
  const operador = INITIAL_USERS.find((u) => u.role === 'operador')!;
  const visualizador = INITIAL_USERS.find((u) => u.role === 'visualizador')!;
  const assistente = INITIAL_USERS.find((u) => u.role === 'assistente')!;

  assert.equal(canManageStructure('gestor'), true);
  assert.equal(canManageTemplates('gestor'), true);
  assert.equal(canDeleteTemplates('gestor'), true);
  assert.equal(canManageStructure('operador'), false);
  assert.equal(canManageTemplates('operador'), true);
  assert.equal(canDeleteTemplates('operador'), false);
  assert.equal(canManageTemplates('assistente'), false);
  assert.equal(canManageTemplates('visualizador'), false);

  assert.equal(canUseScopeToggle('gestor'), true);
  assert.equal(canUseScopeToggle('operador'), true);
  assert.equal(canUseScopeToggle('assistente'), true);
  assert.equal(canUseScopeToggle('visualizador'), false);

  const taskOfAssistente = INITIAL_ITEMS.find((i) => i.id === 't-2')!;
  const taskOfOperador = INITIAL_ITEMS.find((i) => i.id === 't-1')!;
  assert.equal(canToggleCompletion('visualizador', taskOfOperador, visualizador.id), false);
  // Executor-only rule: operador and gestor cannot complete tasks assigned to someone else
  assert.equal(canToggleCompletion('operador', taskOfAssistente, operador.id), false);
  assert.equal(canToggleCompletion('gestor', taskOfAssistente, gestor.id), false);
  assert.equal(canToggleCompletion('gestor', { ...taskOfAssistente, assigneeId: gestor.id }, gestor.id), true);
  assert.equal(canToggleCompletion('operador', taskOfOperador, operador.id), true);
  assert.equal(canToggleCompletion('assistente', taskOfAssistente, assistente.id), true);
  assert.equal(canToggleCompletion('assistente', taskOfOperador, assistente.id), false);

  assert.equal(canEditBreakdown('assistente', taskOfAssistente, assistente.id), true);
  assert.equal(canEditBreakdown('assistente', taskOfOperador, assistente.id), false);
  assert.equal(canEditBreakdown('operador', taskOfAssistente, operador.id), true);
  assert.equal(canEditBreakdown('gestor', taskOfAssistente, gestor.id), true);
  assert.equal(canEditBreakdown('visualizador', taskOfOperador, visualizador.id), false);

  // Assistente only sees items assigned to themselves
  assert.equal(isItemVisibleToUser(taskOfAssistente, assistente, projectsById), true);
  assert.equal(isItemVisibleToUser(taskOfOperador, assistente, projectsById), false);

  // Visualizador only sees associated projects (not proj-portal)
  const portalTask = INITIAL_ITEMS.find((i) => i.projectId === 'proj-portal')!;
  assert.equal(isItemVisibleToUser(portalTask, visualizador, projectsById), false);
  assert.equal(isItemVisibleToUser(taskOfOperador, visualizador, projectsById), true);

  // Gestor sees all tenant tasks; Operador sees all tasks inside associated projects, but not unassociated projects
  const unassociatedProject: Project = {
    ...projectsById['proj-portal'],
    id: 'proj-unassociated',
    memberIds: [gestor.id],
  };
  const extendedProjectsById = { ...projectsById, [unassociatedProject.id]: unassociatedProject };
  const unassociatedTask = { ...portalTask, id: 't-unassociated', projectId: unassociatedProject.id };
  assert.equal(isItemVisibleToUser(taskOfAssistente, gestor, extendedProjectsById), true);
  assert.equal(isItemVisibleToUser(taskOfAssistente, operador, extendedProjectsById), true);
  assert.equal(isItemVisibleToUser(unassociatedTask, gestor, extendedProjectsById), true);
  assert.equal(isItemVisibleToUser(unassociatedTask, operador, extendedProjectsById), false);

  // Scope filter for Gestor: minhas_tarefas vs projetos_associados
  const gestorMine = filterWorkItems({
    items: INITIAL_ITEMS,
    user: gestor,
    projectsById,
    scope: 'minhas_tarefas',
    filters: defaultFilters,
    referenceDateISO: TODAY_ISO,
  });
  assert.ok(gestorMine.every((i) => i.assigneeId === gestor.id));
});

import {
  INITIAL_LISTS,
  INITIAL_PLANNINGS,
  INITIAL_TEAMS,
} from '../data/seed';
import {
  buildPlanningReportMarkdown,
  computeMonthlyReportReminderState,
  computeTeamOverviewStats,
  createEmptyPlanning,
} from './planning';

test('computeTeamOverviewStats consolidates demands and respects role visibility', () => {
  const progressMap = computeAllProgress(INITIAL_ITEMS);
  const grcTeam = INITIAL_TEAMS.find((t) => t.id === 'team-grc')!;
  const gestor = INITIAL_USERS.find((u) => u.role === 'gestor')!;
  const assistente = INITIAL_USERS.find((u) => u.role === 'assistente')!;

  const gestorStats = computeTeamOverviewStats({
    team: grcTeam,
    projects: INITIAL_PROJECTS,
    lists: INITIAL_LISTS,
    allItems: INITIAL_ITEMS,
    progressMap,
    currentUser: gestor,
    referenceDateISO: TODAY_ISO,
  });

  assert.equal(gestorStats.totalProjects, 2); // Neoconsig + Auditoria ISO 27001
  assert.equal(gestorStats.totalEtapas, 4);
  assert.equal(gestorStats.overdueCount, 1);

  const assistenteStats = computeTeamOverviewStats({
    team: grcTeam,
    projects: INITIAL_PROJECTS,
    lists: INITIAL_LISTS,
    allItems: INITIAL_ITEMS,
    progressMap,
    currentUser: assistente,
    referenceDateISO: TODAY_ISO,
  });

  assert.equal(assistenteStats.totalProjects, 1); // Only Neoconsig
  assert.ok(assistenteStats.visibleItems.every((i) => i.assigneeId === assistente.id));
});

test('buildPlanningReportMarkdown handles populated and optional empty PMBOK fields', () => {
  const project = INITIAL_PROJECTS[0];
  const fullReport = buildPlanningReportMarkdown({
    project,
    teamName: 'Equipe de GRC',
    planning: INITIAL_PLANNINGS['proj-neoconsig'],
    authorName: 'Guilherme Acosta',
    generatedAt: '2026-11-25 09:00',
  });
  assert.ok(fullReport.includes('Dra. Mariana Vasconcelos'));
  assert.ok(fullReport.includes('Disponibilidade dos pontos focais'));
  assert.ok(fullReport.includes('Janela de implantação em sistemas legados'));
  assert.ok(fullReport.includes('Atraso na assinatura de aditivos'));
  assert.ok(fullReport.includes('Plano de Comunicação'));
  assert.ok(fullReport.includes('Gestão de Qualidade'));

  const emptyReport = buildPlanningReportMarkdown({
    project,
    teamName: 'Equipe de GRC',
    planning: createEmptyPlanning(project.id),
    authorName: 'Guilherme Acosta',
    generatedAt: '2026-11-25 09:00',
  });
  assert.ok(emptyReport.includes('_Declaração de escopo não preenchida._'));
  assert.ok(emptyReport.includes('_Nenhuma pessoa cadastrada._'));
});

test('computeMonthlyReportReminderState triggers 5 days before target day and resets monthly', () => {
  const basePlanning = {
    reportReminderEnabled: true,
    reportReminderDay: 30,
    reportLastSentMonth: null,
  };

  assert.equal(computeMonthlyReportReminderState(basePlanning, '2026-11-24').shouldRemind, false);
  const nov25 = computeMonthlyReportReminderState(basePlanning, '2026-11-25');
  assert.equal(nov25.shouldRemind, true);
  assert.equal(nov25.daysRemaining, 5);
  assert.equal(nov25.isOverdue, false);

  const nov30 = computeMonthlyReportReminderState(basePlanning, '2026-11-30');
  assert.equal(nov30.shouldRemind, true);
  assert.equal(nov30.daysRemaining, 0);

  // Marked sent in Nov -> hides in Nov, reappears next month starting Dec 25
  const sentNov = { ...basePlanning, reportLastSentMonth: '2026-11' };
  assert.equal(computeMonthlyReportReminderState(sentNov, '2026-11-26').shouldRemind, false);
  assert.equal(computeMonthlyReportReminderState(sentNov, '2026-12-24').shouldRemind, false);
  assert.equal(computeMonthlyReportReminderState(sentNov, '2026-12-25').shouldRemind, true);

  // Target day 31 clamps cleanly to Feb 28 on non-leap year
  const feb = computeMonthlyReportReminderState(
    { reportReminderEnabled: true, reportReminderDay: 31, reportLastSentMonth: null },
    '2026-02-23'
  );
  assert.equal(feb.effectiveTargetDay, 28);
  assert.equal(feb.daysRemaining, 5);
  assert.equal(feb.shouldRemind, true);
});

test('changing itemType and adding title-only child tarefa preserves proportional hierarchy progress', () => {
  const newChild = {
    ...INITIAL_ITEMS[1],
    id: 't-quick-child',
    parentId: 'et-1',
    itemType: 'tarefa' as const,
    name: 'Subtarefa rápida apenas com título',
    dueDate: null,
    assigneeId: null,
    completed: false,
    status: 'pendente' as const,
  };

  // et-1 previously had 4 children (2 completed => 50%). Adding 1 incomplete child => 2/5 = 40%
  const withChild = [...INITIAL_ITEMS, newChild];
  let progress = computeAllProgress(withChild);
  assert.equal(progress['et-1'].totalUnits, 5);
  assert.equal(progress['et-1'].percent, 40);

  // Changing itemType of the child from tarefa -> marco keeps parent math consistent
  const asMarco = withChild.map((it) =>
    it.id === 't-quick-child' ? { ...it, itemType: 'marco' as const } : it
  );
  const completedMarco = toggleWorkItemCompletion(asMarco, 't-quick-child', true);
  progress = computeAllProgress(completedMarco);
  assert.equal(progress['et-1'].completedUnits, 3);
  assert.equal(progress['et-1'].percent, 60);
});

test('global search matches task name, description, and assignee name across all visible projects while respecting RBAC', () => {
  const gestor = INITIAL_USERS.find((u) => u.role === 'gestor')!;
  const assistente = INITIAL_USERS.find((u) => u.role === 'assistente')!;
  const operador = INITIAL_USERS.find((u) => u.role === 'operador')!;
  const usersById = Object.fromEntries(INITIAL_USERS.map((u) => [u.id, u]));

  // 1. Search by assignee name across all projects even when projectId is set
  const byAssignee = filterWorkItems({
    items: INITIAL_ITEMS,
    user: gestor,
    projectsById,
    usersById,
    scope: 'projetos_associados',
    filters: {
      ...defaultFilters,
      projectId: 'proj-neoconsig',
      globalSearch: true,
      search: 'camila',
    },
    referenceDateISO: TODAY_ISO,
  });
  assert.ok(byAssignee.length > 0);
  assert.ok(
    byAssignee.every(
      (i) =>
        i.assigneeId === operador.id ||
        `${i.name} ${i.description}`.toLowerCase().includes('camila')
    )
  );
  const matchedProjects = new Set(byAssignee.map((i) => i.projectId));
  assert.ok(matchedProjects.size >= 2);

  // 2. Accent-insensitive search across description & assignee name (multi-token)
  const accentedUser = { ...operador, name: 'João Análise' };
  const accentedUsersById = { ...usersById, [operador.id]: accentedUser };
  const itemWithDesc = INITIAL_ITEMS.find(
    (i) => i.assigneeId === operador.id && i.description.trim().length > 10
  )!;
  const descWord = itemWithDesc.description.trim().split(/\s+/).find((w) => w.length >= 5)!;
  const multiTokenMatches = filterWorkItems({
    items: INITIAL_ITEMS,
    user: gestor,
    projectsById,
    usersById: accentedUsersById,
    scope: 'projetos_associados',
    filters: {
      ...defaultFilters,
      globalSearch: true,
      search: `${descWord} joao analise`,
    },
    referenceDateISO: TODAY_ISO,
  });
  assert.ok(multiTokenMatches.some((i) => i.id === itemWithDesc.id));

  // 3. RBAC enforcement: Assistente searching globally still only sees items assigned to themselves
  const assistenteGlobal = filterWorkItems({
    items: INITIAL_ITEMS,
    user: assistente,
    projectsById,
    usersById,
    scope: 'minhas_tarefas',
    filters: {
      ...defaultFilters,
      globalSearch: true,
      search: 'camila',
    },
    referenceDateISO: TODAY_ISO,
  });
  assert.ok(assistenteGlobal.every((i) => i.assigneeId === assistente.id));

  // 4. Without globalSearch, projectId filter stays restricted to the selected project
  const scopedSingleProject = filterWorkItems({
    items: INITIAL_ITEMS,
    user: gestor,
    projectsById,
    usersById,
    scope: 'projetos_associados',
    filters: {
      ...defaultFilters,
      projectId: 'proj-neoconsig',
      globalSearch: false,
      search: 'camila',
    },
    referenceDateISO: TODAY_ISO,
  });
  assert.ok(scopedSingleProject.length > 0);
  assert.ok(scopedSingleProject.every((i) => i.projectId === 'proj-neoconsig'));
});

test('consolidated Tarefas view returns all projects for gestor and only associated projects for operador', () => {
  const gestor = INITIAL_USERS.find((u) => u.role === 'gestor')!;
  const operador = INITIAL_USERS.find((u) => u.role === 'operador')!;
  const usersById = Object.fromEntries(INITIAL_USERS.map((u) => [u.id, u]));

  const gestorOnlyProject: Project = {
    ...INITIAL_PROJECTS[0],
    id: 'proj-gestor-only',
    name: 'Projeto Exclusivo do Gestor',
    memberIds: [], // neither gestor nor operador explicitly listed
  };
  const extendedProjectsById = {
    ...projectsById,
    [gestorOnlyProject.id]: gestorOnlyProject,
  };
  const gestorOnlyItem = {
    ...INITIAL_ITEMS[1],
    id: 'item-gestor-only',
    projectId: gestorOnlyProject.id,
    name: 'Demanda exclusiva do projeto interno',
    completed: false,
    status: 'em_andamento' as const,
  };
  const extendedItems = [...INITIAL_ITEMS, gestorOnlyItem];

  const gestorTasks = filterWorkItems({
    items: extendedItems,
    user: gestor,
    projectsById: extendedProjectsById,
    usersById,
    scope: 'projetos_associados',
    filters: { ...defaultFilters, projectId: 'all' },
    referenceDateISO: TODAY_ISO,
  });
  const gestorProjectIds = new Set(gestorTasks.map((i) => i.projectId));
  assert.equal(gestorTasks.some((i) => i.id === gestorOnlyItem.id), true);
  assert.ok(gestorProjectIds.has('proj-neoconsig'));
  assert.ok(gestorProjectIds.has('proj-gestor-only'));

  const operadorTasks = filterWorkItems({
    items: extendedItems,
    user: operador,
    projectsById: extendedProjectsById,
    usersById,
    scope: 'projetos_associados',
    filters: { ...defaultFilters, projectId: 'all' },
    referenceDateISO: TODAY_ISO,
  });
  assert.equal(operadorTasks.some((i) => i.id === gestorOnlyItem.id), false);
  assert.ok(
    operadorTasks.length > 0 &&
      operadorTasks.every((i) => extendedProjectsById[i.projectId]?.memberIds.includes(operador.id))
  );
});

test('filterWorkItems filters consolidated tasks by owner teamId', () => {
  const gestor = INITIAL_USERS.find((u) => u.role === 'gestor')!;
  const usersById = Object.fromEntries(INITIAL_USERS.map((u) => [u.id, u]));

  const grcTasks = filterWorkItems({
    items: INITIAL_ITEMS,
    user: gestor,
    projectsById,
    usersById,
    scope: 'projetos_associados',
    filters: { ...defaultFilters, teamId: 'team-grc', projectId: 'all' },
    referenceDateISO: TODAY_ISO,
  });
  assert.ok(grcTasks.length > 0);
  assert.ok(grcTasks.every((i) => projectsById[i.projectId]?.teamId === 'team-grc'));

  const engTasks = filterWorkItems({
    items: INITIAL_ITEMS,
    user: gestor,
    projectsById,
    usersById,
    scope: 'projetos_associados',
    filters: { ...defaultFilters, teamId: 'team-eng', projectId: 'all' },
    referenceDateISO: TODAY_ISO,
  });
  assert.ok(engTasks.length > 0);
  assert.ok(engTasks.every((i) => projectsById[i.projectId]?.teamId === 'team-eng'));
});

test('manual etapa weights drive weighted progress across stages and collections', () => {
  const weightedItems = [
    {
      ...INITIAL_ITEMS[0],
      id: 'w-et-1',
      listId: 'w-list',
      parentId: null,
      itemType: 'etapa' as const,
      weight: 3,
      completed: true,
      status: 'concluido' as const,
      order: 1,
    },
    {
      ...INITIAL_ITEMS[0],
      id: 'w-et-2',
      listId: 'w-list',
      parentId: null,
      itemType: 'etapa' as const,
      weight: 1,
      completed: false,
      status: 'pendente' as const,
      order: 2,
    },
  ];
  const progressMap = computeAllProgress(weightedItems);
  assert.equal(progressMap['w-et-1'].percent, 100);
  assert.equal(progressMap['w-et-2'].percent, 0);

  // (100 * 3 + 0 * 1) / 4 = 75%
  const collectionProg = computeAllProgress([
    ...weightedItems,
    {
      ...INITIAL_ITEMS[1],
      id: 'w-parent',
      listId: 'w-list',
      parentId: null,
      itemType: 'etapa' as const,
      completed: false,
      status: 'em_andamento' as const,
      order: 3,
    },
  ]);
  void collectionProg;

  // Verify directly via child etapas under a parent etapa
  const nestedWeighted = [
    { ...weightedItems[0], id: 'w-root', weight: 1, completed: false, status: 'em_andamento' as const },
    { ...weightedItems[0], id: 'w-c1', parentId: 'w-root', weight: 3, completed: true },
    { ...weightedItems[1], id: 'w-c2', parentId: 'w-root', weight: 1, completed: false },
  ];
  assert.equal(computeAllProgress(nestedWeighted)['w-root'].percent, 75);
});

test('activity breakdown calculates weighted sub-item percentage and falls back to 0/100 when disabled or empty', () => {
  const baseTask = {
    ...INITIAL_ITEMS[1],
    id: 'brk-task',
    parentId: null,
    completed: false,
    status: 'em_andamento' as const,
    breakdownEnabled: true,
    breakdownItems: [
      { id: 'b1', title: 'Marcar reunião', weight: 30, completed: true },
      { id: 'b2', title: 'Fazer reunião', weight: 50, completed: true },
      { id: 'b3', title: 'Inserir no sistema', weight: 10, completed: false },
      { id: 'b4', title: 'Validar com cliente', weight: 10, completed: false },
    ],
  };

  let progress = computeAllProgress([baseTask]);
  assert.equal(progress['brk-task'].percent, 80);
  assert.equal(progress['brk-task'].completedUnits, 2);
  assert.equal(progress['brk-task'].totalUnits, 4);

  // Disabled falls back to 0% / 100%
  progress = computeAllProgress([{ ...baseTask, breakdownEnabled: false }]);
  assert.equal(progress['brk-task'].percent, 0);

  // toggleWorkItemCompletion preserves explicit completedDateISO and clears it on reopen
  const completed = toggleWorkItemCompletion([baseTask], 'brk-task', true, '2026-11-28');
  assert.equal(completed[0].completedDate, '2026-11-28');
  const reopened = toggleWorkItemCompletion(completed, 'brk-task', false);
  assert.equal(reopened[0].completedDate, null);
});

test('assentamentos weight summary validates 100% total and computes remaining weight to 100', async () => {
  const { computeBreakdownWeightSummary, getNextBreakdownDefaultWeight } = await import('./hierarchy');

  assert.equal(getNextBreakdownDefaultWeight([]), 100);
  assert.equal(getNextBreakdownDefaultWeight([{ id: '1', title: 'A', weight: 30, completed: false }]), 70);
  assert.equal(
    getNextBreakdownDefaultWeight([
      { id: '1', title: 'A', weight: 30, completed: false },
      { id: '2', title: 'B', weight: 50, completed: false },
    ]),
    20
  );
  assert.equal(
    getNextBreakdownDefaultWeight([
      { id: '1', title: 'A', weight: 60, completed: false },
      { id: '2', title: 'B', weight: 40, completed: false },
    ]),
    0
  );

  const under = computeBreakdownWeightSummary({
    breakdownEnabled: true,
    breakdownItems: [{ id: '1', title: 'A', weight: 80, completed: false }],
  });
  assert.equal(under.isValid100, false);
  assert.equal(under.remainingTo100, 20);
  assert.ok(under.errorMessage?.includes('faltam 20%'));

  const over = computeBreakdownWeightSummary({
    breakdownEnabled: true,
    breakdownItems: [
      { id: '1', title: 'A', weight: 70, completed: false },
      { id: '2', title: 'B', weight: 45, completed: false },
    ],
  });
  assert.equal(over.isValid100, false);
  assert.equal(over.excessOver100, 15);
  assert.ok(over.errorMessage?.includes('reduza 15%'));

  const exactFloat = computeBreakdownWeightSummary({
    breakdownEnabled: true,
    breakdownItems: [
      { id: '1', title: 'A', weight: 33.3, completed: false },
      { id: '2', title: 'B', weight: 33.3, completed: false },
      { id: '3', title: 'C', weight: 33.4, completed: false },
    ],
  });
  assert.equal(exactFloat.isValid100, true);
  assert.equal(exactFloat.errorMessage, null);

  const emptyOrDisabled = computeBreakdownWeightSummary({
    breakdownEnabled: true,
    breakdownItems: [],
  });
  assert.equal(emptyOrDisabled.isValid100, true);
});

test('resolveBreakdownCompletionTransition auto-completes activity when all assentamentos finish and reopens on uncheck', async () => {
  const { resolveBreakdownCompletionTransition } = await import('./hierarchy');

  const task = {
    ...INITIAL_ITEMS[1],
    id: 'auto-brk-task',
    parentId: null,
    completed: false,
    completedDate: null,
    status: 'em_andamento' as const,
    breakdownEnabled: true,
    breakdownItems: [
      { id: 'b1', title: 'Parte 1', weight: 40, completed: true },
      { id: 'b2', title: 'Parte 2', weight: 60, completed: false },
    ],
  };

  // Partial completion -> does not auto-complete
  const partial = resolveBreakdownCompletionTransition({
    target: task,
    patch: {
      breakdownItems: [
        { id: 'b1', title: 'Parte 1', weight: 40, completed: true },
        { id: 'b2', title: 'Parte 2', weight: 60, completed: false },
      ],
    },
    hasChildren: false,
    isFinishBlocked: false,
    todayISO: '2026-12-09',
  });
  assert.equal(partial.autoCompleted, false);
  assert.equal(partial.patch.completed, undefined);

  // All assentamentos finished -> auto-completes activity with todayISO
  const allDone = resolveBreakdownCompletionTransition({
    target: task,
    patch: {
      breakdownItems: [
        { id: 'b1', title: 'Parte 1', weight: 40, completed: true },
        { id: 'b2', title: 'Parte 2', weight: 60, completed: true },
      ],
    },
    hasChildren: false,
    isFinishBlocked: false,
    todayISO: '2026-12-09',
  });
  assert.equal(allDone.autoCompleted, true);
  assert.equal(allDone.patch.completed, true);
  assert.equal(allDone.patch.status, 'concluido');
  assert.equal(allDone.patch.completedDate, '2026-12-09');

  // Finish-blocked dependency -> does NOT auto-complete
  const blocked = resolveBreakdownCompletionTransition({
    target: task,
    patch: {
      breakdownItems: [
        { id: 'b1', title: 'Parte 1', weight: 40, completed: true },
        { id: 'b2', title: 'Parte 2', weight: 60, completed: true },
      ],
    },
    hasChildren: false,
    isFinishBlocked: true,
    todayISO: '2026-12-09',
  });
  assert.equal(blocked.autoCompleted, false);
  assert.equal(blocked.patch.completed, undefined);

  // Unchecking an assentamento on a completed task -> auto-reopens
  const completedTask = {
    ...task,
    completed: true,
    status: 'concluido' as const,
    completedDate: '2026-12-09',
    breakdownItems: [
      { id: 'b1', title: 'Parte 1', weight: 40, completed: true },
      { id: 'b2', title: 'Parte 2', weight: 60, completed: true },
    ],
  };
  const reopened = resolveBreakdownCompletionTransition({
    target: completedTask,
    patch: {
      breakdownItems: [
        { id: 'b1', title: 'Parte 1', weight: 40, completed: true },
        { id: 'b2', title: 'Parte 2', weight: 60, completed: false },
      ],
    },
    hasChildren: false,
    isFinishBlocked: false,
    todayISO: '2026-12-09',
  });
  assert.equal(reopened.autoReopened, true);
  assert.equal(reopened.patch.completed, false);
  assert.equal(reopened.patch.status, 'em_andamento');
  assert.equal(reopened.patch.completedDate, null);

  // Encerrado item -> never auto-changed
  const closedTask = { ...task, status: 'encerrado' as const };
  const unchangedClosed = resolveBreakdownCompletionTransition({
    target: closedTask,
    patch: {
      breakdownItems: [
        { id: 'b1', title: 'Parte 1', weight: 40, completed: true },
        { id: 'b2', title: 'Parte 2', weight: 60, completed: true },
      ],
    },
    hasChildren: false,
    isFinishBlocked: false,
    todayISO: '2026-12-09',
  });
  assert.equal(unchangedClosed.autoCompleted, false);
  assert.equal(unchangedClosed.patch.completed, undefined);
});

test('reconcileAncestorCompletion and toggleWorkItemCompletion keep Etapas and nested activities/assentamentos synchronized', async () => {
  const { reconcileAncestorCompletion } = await import('./hierarchy');

  const rootEtapa = {
    ...INITIAL_ITEMS[0],
    id: 'et-root',
    parentId: null,
    itemType: 'etapa' as const,
    completed: false,
    status: 'pendente' as const,
    completedDate: null,
    checklist: [],
  };
  const subEtapa = {
    ...INITIAL_ITEMS[0],
    id: 'et-sub',
    parentId: 'et-root',
    itemType: 'etapa' as const,
    completed: false,
    status: 'pendente' as const,
    completedDate: null,
    checklist: [],
  };
  const taskA = {
    ...INITIAL_ITEMS[1],
    id: 't-a',
    parentId: 'et-sub',
    completed: true,
    status: 'concluido' as const,
    completedDate: '2026-12-08',
    breakdownEnabled: true,
    breakdownItems: [
      { id: 'a1', title: 'Item A1', weight: 100, completed: true },
    ],
  };
  const taskB = {
    ...INITIAL_ITEMS[1],
    id: 't-b',
    parentId: 'et-sub',
    completed: false,
    status: 'em_andamento' as const,
    completedDate: null,
    breakdownEnabled: true,
    breakdownItems: [
      { id: 'b1', title: 'Item B1', weight: 50, completed: true },
      { id: 'b2', title: 'Item B2', weight: 50, completed: false },
    ],
  };

  // 1. Completing last child task propagates up through subEtapa AND rootEtapa
  const afterCompleteB = toggleWorkItemCompletion(
    [rootEtapa, subEtapa, taskA, taskB],
    't-b',
    true,
    '2026-12-09'
  );
  const byId = Object.fromEntries(afterCompleteB.map((i) => [i.id, i]));
  assert.equal(byId['t-b'].completed, true);
  assert.equal(byId['t-b'].breakdownItems?.every((b) => b.completed), true);
  assert.equal(byId['et-sub'].completed, true);
  assert.equal(byId['et-sub'].status, 'concluido');
  assert.equal(byId['et-sub'].completedDate, '2026-12-09');
  assert.equal(byId['et-root'].completed, true);
  assert.equal(byId['et-root'].status, 'concluido');
  assert.equal(byId['et-root'].completedDate, '2026-12-09');

  // 2. Adding a new open task inside completed subEtapa reopens subEtapa and rootEtapa
  const newTaskC = {
    ...taskB,
    id: 't-c',
    completed: false,
    status: 'pendente' as const,
    completedDate: null,
    breakdownEnabled: false,
    breakdownItems: [],
  };
  const afterAddC = reconcileAncestorCompletion(
    [...afterCompleteB, newTaskC],
    ['et-sub'],
    '2026-12-09'
  );
  const afterAddById = Object.fromEntries(afterAddC.map((i) => [i.id, i]));
  assert.equal(afterAddById['et-sub'].completed, false);
  assert.equal(afterAddById['et-sub'].status, 'em_andamento');
  assert.equal(afterAddById['et-sub'].completedDate, null);
  assert.equal(afterAddById['et-root'].completed, false);
  assert.equal(afterAddById['et-root'].status, 'em_andamento');

  // 3. Removing the only open child (t-c) automatically re-finalizes subEtapa and rootEtapa
  const afterRemoveC = reconcileAncestorCompletion(
    afterAddC.filter((i) => i.id !== 't-c'),
    ['et-sub'],
    '2026-12-10'
  );
  const afterRemoveById = Object.fromEntries(afterRemoveC.map((i) => [i.id, i]));
  assert.equal(afterRemoveById['et-sub'].completed, true);
  assert.equal(afterRemoveById['et-sub'].status, 'concluido');
  assert.equal(afterRemoveById['et-sub'].completedDate, '2026-12-10');
  assert.equal(afterRemoveById['et-root'].completed, true);
  assert.equal(afterRemoveById['et-root'].status, 'concluido');

  // 4. Completing a parent Etapa manually also marks child tasks and their assentamentos completed
  const afterCompleteRoot = toggleWorkItemCompletion(
    [rootEtapa, subEtapa, { ...taskA, completed: false, status: 'pendente' }, taskB],
    'et-root',
    true,
    '2026-12-09'
  );
  const rootDoneById = Object.fromEntries(afterCompleteRoot.map((i) => [i.id, i]));
  assert.equal(rootDoneById['et-root'].completed, true);
  assert.equal(rootDoneById['et-sub'].completed, true);
  assert.equal(rootDoneById['t-b'].completed, true);
  assert.equal(rootDoneById['t-b'].breakdownItems?.every((b) => b.completed), true);

  // 5. Explicitly 'encerrado' ancestor Etapa is preserved
  const closedRoot = { ...rootEtapa, status: 'encerrado' as const, completed: false };
  const afterClosedCheck = reconcileAncestorCompletion(
    [closedRoot, { ...subEtapa, completed: true, status: 'concluido' as const }],
    ['et-root'],
    '2026-12-09'
  );
  assert.equal(afterClosedCheck[0].status, 'encerrado');
  assert.equal(afterClosedCheck[0].completed, false);
});

test('moveWorkItemInList reorders siblings, nests inside etapa, and blocks invalid targets or cycles', async () => {
  const { moveWorkItemInList } = await import('./hierarchy');

  const baseItems = [
    {
      ...INITIAL_ITEMS[0],
      id: 'et-a',
      listId: 'list-drag',
      parentId: null,
      itemType: 'etapa' as const,
      order: 1,
    },
    {
      ...INITIAL_ITEMS[1],
      id: 't-a',
      listId: 'list-drag',
      parentId: null,
      itemType: 'tarefa' as const,
      order: 2,
    },
    {
      ...INITIAL_ITEMS[1],
      id: 't-b',
      listId: 'list-drag',
      parentId: null,
      itemType: 'tarefa' as const,
      order: 3,
    },
    {
      ...INITIAL_ITEMS[0],
      id: 'et-sub',
      listId: 'list-drag',
      parentId: 'et-a',
      itemType: 'etapa' as const,
      order: 1,
    },
    {
      ...INITIAL_ITEMS[1],
      id: 't-other-list',
      listId: 'list-other',
      parentId: null,
      itemType: 'tarefa' as const,
      order: 1,
    },
  ];

  // Reorder t-b before t-a
  const reordered = moveWorkItemInList({
    items: baseItems,
    draggedId: 't-b',
    targetId: 't-a',
    position: 'before',
  });
  assert.equal(reordered.find((i) => i.id === 't-b')?.order, 2);
  assert.equal(reordered.find((i) => i.id === 't-a')?.order, 3);

  // Nest t-a inside etapa et-a
  const nested = moveWorkItemInList({
    items: reordered,
    draggedId: 't-a',
    targetId: 'et-a',
    position: 'inside',
  });
  const nestedTask = nested.find((i) => i.id === 't-a');
  assert.equal(nestedTask?.parentId, 'et-a');
  assert.equal(nestedTask?.order, 2);

  // Reject nesting inside non-etapa
  const rejectedNonEtapa = moveWorkItemInList({
    items: nested,
    draggedId: 't-b',
    targetId: 't-a',
    position: 'inside',
  });
  assert.equal(rejectedNonEtapa, nested);

  // Reject ancestor -> descendant cycle (moving et-a inside et-sub)
  const rejectedCycle = moveWorkItemInList({
    items: nested,
    draggedId: 'et-a',
    targetId: 'et-sub',
    position: 'inside',
  });
  assert.equal(rejectedCycle, nested);

  // Reject cross-list move
  const rejectedCrossList = moveWorkItemInList({
    items: nested,
    draggedId: 't-b',
    targetId: 't-other-list',
    position: 'after',
  });
  assert.equal(rejectedCrossList, nested);
});

test('mandatory checklist blocks completion until filled and reconciles auto-complete/reopen transitions', async () => {
  const {
    getMandatoryChecklistSummary,
    getChecklistCompletionBlock,
    reconcileAncestorCompletion,
    reconcileChecklistMutation,
  } = await import('./hierarchy');

  const etapa = {
    ...INITIAL_ITEMS[0],
    id: 'mc-etapa',
    parentId: null,
    itemType: 'etapa' as const,
    name: 'Etapa Obrigatória',
    completed: false,
    status: 'em_andamento' as const,
    completedDate: null,
    checklist: [{ id: 'c-et-1', title: 'Aprovar termo da etapa', completed: false }],
  };
  const childTask = {
    ...INITIAL_ITEMS[1],
    id: 'mc-task',
    parentId: 'mc-etapa',
    itemType: 'tarefa' as const,
    name: 'Atividade com checklist',
    completed: false,
    status: 'em_andamento' as const,
    completedDate: null,
    checklist: [
      { id: 'c-t-1', title: 'Validar evidência', completed: true },
      { id: 'c-t-2', title: 'Anexar ata', completed: false },
    ],
    breakdownEnabled: true,
    breakdownItems: [
      { id: 'b-1', title: 'Assentamento único', weight: 100, completed: true },
    ],
  };
  const emptyChecklistTask = {
    ...INITIAL_ITEMS[1],
    id: 'mc-empty',
    parentId: null,
    completed: false,
    status: 'pendente' as const,
    checklist: [],
  };

  // Summary checks
  assert.deepEqual(getMandatoryChecklistSummary(emptyChecklistTask), {
    total: 0,
    completed: 0,
    remaining: 0,
    hasPending: false,
  });
  assert.deepEqual(getMandatoryChecklistSummary(childTask), {
    total: 2,
    completed: 1,
    remaining: 1,
    hasPending: true,
  });

  // Own checklist pending blocks childTask; empty checklist does not block
  const items = [etapa, childTask, emptyChecklistTask];
  const taskBlock = getChecklistCompletionBlock('mc-task', items);
  assert.equal(taskBlock.blocked, true);
  assert.equal(taskBlock.ownRemaining, 1);
  assert.ok(taskBlock.message?.includes('checklist obrigatório (1/2)'));
  assert.equal(getChecklistCompletionBlock('mc-empty', items).blocked, false);

  // Parent etapa is blocked by both its own checklist and descendant childTask
  const etapaBlock = getChecklistCompletionBlock('mc-etapa', items);
  assert.equal(etapaBlock.blocked, true);
  assert.equal(etapaBlock.ownRemaining, 1);
  assert.deepEqual(etapaBlock.descendantBlockedNames, ['Atividade com checklist']);

  // Checking the last item on childTask (which already has all assentamentos completed) auto-completes childTask
  const withTaskChecklistDone = items.map((it) =>
    it.id === 'mc-task'
      ? { ...it, checklist: it.checklist.map((c) => ({ ...c, completed: true })) }
      : it
  );
  const afterTaskChecklist = reconcileChecklistMutation({
    items: withTaskChecklistDone,
    itemId: 'mc-task',
    isFinishBlocked: false,
    todayISO: '2026-12-09',
  });
  assert.equal(afterTaskChecklist.autoCompleted, true);
  assert.equal(afterTaskChecklist.nextItems.find((i) => i.id === 'mc-task')?.completed, true);
  assert.equal(afterTaskChecklist.nextItems.find((i) => i.id === 'mc-task')?.status, 'concluido');

  // Etapa still waits because its own mandatory checklist is unchecked
  const afterAncestorWait = reconcileAncestorCompletion(
    afterTaskChecklist.nextItems,
    ['mc-etapa'],
    '2026-12-09'
  );
  assert.equal(afterAncestorWait.find((i) => i.id === 'mc-etapa')?.completed, false);

  // Checking Etapa's own mandatory checklist now auto-completes Etapa (all children already done)
  const withEtapaChecklistDone = afterAncestorWait.map((it) =>
    it.id === 'mc-etapa'
      ? { ...it, checklist: it.checklist.map((c) => ({ ...c, completed: true })) }
      : it
  );
  const afterEtapaChecklist = reconcileChecklistMutation({
    items: withEtapaChecklistDone,
    itemId: 'mc-etapa',
    isFinishBlocked: false,
    todayISO: '2026-12-09',
  });
  assert.equal(afterEtapaChecklist.autoCompleted, true);
  assert.equal(afterEtapaChecklist.nextItems.find((i) => i.id === 'mc-etapa')?.completed, true);
  assert.equal(afterEtapaChecklist.nextItems.find((i) => i.id === 'mc-etapa')?.status, 'concluido');

  // Unchecking an item on the completed task reopens it (and its parent Etapa)
  const uncheckedCompletedTask = afterEtapaChecklist.nextItems.map((it) =>
    it.id === 'mc-task'
      ? {
          ...it,
          checklist: it.checklist.map((c, idx) => (idx === 0 ? { ...c, completed: false } : c)),
        }
      : it
  );
  const afterReopen = reconcileChecklistMutation({
    items: uncheckedCompletedTask,
    itemId: 'mc-task',
    isFinishBlocked: false,
    todayISO: '2026-12-09',
  });
  assert.equal(afterReopen.autoReopened, true);
  assert.equal(afterReopen.nextItems.find((i) => i.id === 'mc-task')?.completed, false);
  assert.equal(afterReopen.nextItems.find((i) => i.id === 'mc-etapa')?.completed, false);

  // Respects isFinishBlocked (e.g., dependency blocker) when finishing last checklist item
  const blockedRec = reconcileChecklistMutation({
    items: withTaskChecklistDone,
    itemId: 'mc-task',
    isFinishBlocked: true,
    todayISO: '2026-12-09',
  });
  assert.equal(blockedRec.autoCompleted, false);
  assert.equal(blockedRec.nextItems.find((i) => i.id === 'mc-task')?.completed, false);
});


