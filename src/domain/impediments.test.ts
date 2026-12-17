import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Project, TaskList, Team, User, WorkItem } from '../types/pm';
import {
  DEFAULT_IMPEDIMENT_PANEL_FILTERS,
  applyImpedimentParty,
  collectDistinctImpedimentExternalParties,
  collectScopedImpediments,
  filterImpedimentRows,
  getOpenImpedimentsCount,
  hasOpenImpediments,
  resolveImpedimentParty,
} from './impediments';
import {
  canAccessImpedimentsPanel,
  canManageImpediments,
  canViewImpediments,
} from './permissions';
import { buildOverviewReportData, buildOverviewReportMarkdown, resolveReportPeriod } from './reports';
import { buildExecutiveStatusReportData } from './executiveStatusReport';
import { createEmptyPlanning } from './planning';
import { computeAllProgress, toggleWorkItemCompletion } from './hierarchy';
import { applyBulkStatusChange } from './bulkActions';

const users: User[] = [
  { id: 'u-gestor', tenantId: 't1', name: 'Carlos Gestor', initials: 'CG', role: 'gestor', title: 'Gestor', email: 'carlos@example.com' },
  { id: 'u-op1', tenantId: 't1', name: 'Ana Operadora', initials: 'AO', role: 'operador', title: 'Analista', email: 'ana@example.com' },
  { id: 'u-op2', tenantId: 't1', name: 'Bruno Operador', initials: 'BO', role: 'operador', title: 'Analista', email: 'bruno@example.com' },
  { id: 'u-vis', tenantId: 't1', name: 'Vera Visualizadora', initials: 'VV', role: 'visualizador', title: 'Cliente', email: 'vera@example.com' },
  { id: 'u-ass', tenantId: 't1', name: 'Alex Assistente', initials: 'AA', role: 'assistente', title: 'Assistente', email: 'alex@example.com' },
];
const usersById = Object.fromEntries(users.map((u) => [u.id, u]));

const teams: Team[] = [
  { id: 'tm-1', tenantId: 't1', name: 'Engenharia', code: 'ENG', color: '#2563EB', memberIds: ['u-op1'] },
  { id: 'tm-2', tenantId: 't1', name: 'Operações', code: 'OPS', color: '#16A34A', memberIds: ['u-op2'] },
];
const teamsById = Object.fromEntries(teams.map((t) => [t.id, t]));

const projects: Project[] = [
  {
    id: 'p-1',
    tenantId: 't1',
    teamId: 'tm-1',
    name: 'Projeto Alfa',
    description: '',
    memberIds: ['u-op1', 'u-vis'],
    responsibleOperatorIds: ['u-op1'],
    createdAt: '2026-05-01',
  },
  {
    id: 'p-2',
    tenantId: 't1',
    teamId: 'tm-2',
    name: 'Projeto Beta',
    description: '',
    memberIds: ['u-op2'],
    responsibleOperatorIds: ['u-op2'],
    createdAt: '2026-05-01',
  },
];
const projectsById = Object.fromEntries(projects.map((p) => [p.id, p]));

const lists: TaskList[] = [
  { id: 'l-1', tenantId: 't1', projectId: 'p-1', name: 'Cronograma Alfa', description: '', listType: 'cronograma', order: 0 },
  { id: 'l-2', tenantId: 't1', projectId: 'p-2', name: 'Cronograma Beta', description: '', listType: 'cronograma', order: 0 },
];
const listsById = Object.fromEntries(lists.map((l) => [l.id, l]));

const sampleItems: WorkItem[] = [
  {
    id: 'w-1',
    tenantId: 't1',
    projectId: 'p-1',
    listId: 'l-1',
    parentId: null,
    itemType: 'tarefa',
    name: 'Aprovar orçamento',
    description: '',
    assigneeId: 'u-op1',
    status: 'em_andamento',
    priority: 'alta',
    dueDate: '2026-05-20',
    completed: false,
    order: 0,
    checklist: [],
    dependencies: [],
    attachments: [],
    history: [],
    impediments: [
      {
        id: 'imp-1',
        description: 'Aguardando retorno da prefeitura',
        partyType: 'external',
        partyExternalName: 'Prefeitura Municipal',
        resolved: false,
        createdAt: '10/05/2026 09:00',
        createdById: 'u-op1',
        createdByName: 'Ana Operadora',
      },
      {
        id: 'imp-2',
        description: 'Revisão interna já superada',
        partyType: 'internal',
        partyUserId: 'u-op1',
        resolved: true,
        createdAt: '09/05/2026 08:00',
        createdById: 'u-op1',
        createdByName: 'Ana Operadora',
        resolvedAt: '10/05/2026 11:00',
        resolvedByName: 'Ana Operadora',
      },
    ],
  },
  {
    id: 'w-2',
    tenantId: 't1',
    projectId: 'p-2',
    listId: 'l-2',
    parentId: null,
    itemType: 'etapa',
    name: 'Implantação',
    description: '',
    assigneeId: 'u-op2',
    status: 'pendente',
    priority: 'normal',
    dueDate: '2026-05-25',
    completed: false,
    order: 0,
    checklist: [],
    dependencies: [],
    attachments: [],
    history: [],
    impediments: [
      {
        id: 'imp-3',
        description: 'Sem definição de escopo',
        resolved: false,
        createdAt: '11/05/2026 10:00',
        createdById: 'u-op2',
        createdByName: 'Bruno Operador',
      },
    ],
  },
];

describe('Impediments permissions, scoping, filtering and reports', () => {
  it('hides impediments completely from visualizador and restricts panel to operador/gestor', () => {
    assert.equal(canViewImpediments('visualizador'), false);
    assert.equal(canViewImpediments('operador'), true);
    assert.equal(canViewImpediments('gestor'), true);

    assert.equal(canAccessImpedimentsPanel('visualizador'), false);
    assert.equal(canAccessImpedimentsPanel('assistente'), false);
    assert.equal(canAccessImpedimentsPanel('operador'), true);
    assert.equal(canAccessImpedimentsPanel('gestor'), true);

    assert.equal(canManageImpediments('visualizador', sampleItems[0], 'u-vis', projects[0]), false);
    assert.equal(canManageImpediments('operador', sampleItems[0], 'u-op1', projects[0]), true);
    assert.equal(canManageImpediments('gestor', sampleItems[1], 'u-gestor', projects[1]), true);
  });

  it('resolves party types (none, internal, external) and open counts accurately', () => {
    assert.equal(getOpenImpedimentsCount(sampleItems[0]), 1);
    assert.equal(hasOpenImpediments(sampleItems[0]), true);

    const ext = resolveImpedimentParty(sampleItems[0].impediments![0], usersById);
    assert.equal(ext.type, 'external');
    assert.equal(ext.label, 'Prefeitura Municipal');

    const internal = resolveImpedimentParty(sampleItems[0].impediments![1], usersById);
    assert.equal(internal.type, 'internal');
    assert.equal(internal.label, 'Ana Operadora');

    const none = resolveImpedimentParty(sampleItems[1].impediments![0], usersById);
    assert.equal(none.type, 'none');
    assert.equal(none.label, 'Ninguém');

    const cleared = applyImpedimentParty(sampleItems[0].impediments![0], {
      allocatedType: null,
      allocatedUserId: null,
      allocatedExternalName: null,
    });
    assert.equal(cleared.partyType, undefined);
    assert.equal(cleared.partyExternalName, undefined);
  });

  it('scopes Painel de Entraves to own projects for operador, all tenant projects for gestor, empty for visualizador', () => {
    const opRows = collectScopedImpediments({
      items: sampleItems,
      projectsById,
      teamsById,
      listsById,
      usersById,
      currentUser: usersById['u-op1'],
    });
    assert.equal(opRows.length, 2);
    assert.ok(opRows.every((r) => r.project.id === 'p-1'));
    assert.equal(opRows[0].impediment.resolved, false);

    const gestorRows = collectScopedImpediments({
      items: sampleItems,
      projectsById,
      teamsById,
      listsById,
      usersById,
      currentUser: usersById['u-gestor'],
    });
    assert.equal(gestorRows.length, 3);

    const viewerRows = collectScopedImpediments({
      items: sampleItems,
      projectsById,
      teamsById,
      listsById,
      usersById,
      currentUser: usersById['u-vis'],
    });
    assert.equal(viewerRows.length, 0);
  });

  it('filters impediments by party, team, project, and status', () => {
    const allRows = collectScopedImpediments({
      items: sampleItems,
      projectsById,
      teamsById,
      listsById,
      usersById,
      currentUser: usersById['u-gestor'],
    });

    const externals = collectDistinctImpedimentExternalParties(allRows);
    assert.equal(externals.length, 1);
    assert.equal(externals[0].label, 'Prefeitura Municipal');

    const onlyOpen = filterImpedimentRows(allRows, {
      ...DEFAULT_IMPEDIMENT_PANEL_FILTERS,
      status: 'open',
    });
    assert.equal(onlyOpen.length, 2);

    const onlyResolved = filterImpedimentRows(allRows, {
      ...DEFAULT_IMPEDIMENT_PANEL_FILTERS,
      status: 'resolved',
    });
    assert.equal(onlyResolved.length, 1);

    const onlyNone = filterImpedimentRows(allRows, {
      ...DEFAULT_IMPEDIMENT_PANEL_FILTERS,
      partyFilter: 'none',
    });
    assert.equal(onlyNone.length, 1);
    assert.equal(onlyNone[0].impediment.id, 'imp-3');

    const onlyTeam1 = filterImpedimentRows(allRows, {
      ...DEFAULT_IMPEDIMENT_PANEL_FILTERS,
      teamId: 'tm-1',
    });
    assert.equal(onlyTeam1.length, 2);

    const onlyExternalKey = filterImpedimentRows(allRows, {
      ...DEFAULT_IMPEDIMENT_PANEL_FILTERS,
      partyFilter: `external:${externals[0].key}`,
    });
    assert.equal(onlyExternalKey.length, 1);
    assert.equal(onlyExternalKey[0].impediment.id, 'imp-1');
  });

  it('includes impediments in Overview and Executive Status reports ONLY when opted in', () => {
    const period = resolveReportPeriod({ preset: '30d' }, '2026-05-15');
    const excludedOverview = buildOverviewReportData({
      reportType: 'completo',
      scopeKind: 'projeto',
      scopeTitle: 'Projeto Alfa',
      scopeSubtitle: 'Equipe: Engenharia',
      items: [sampleItems[0]],
      allItems: sampleItems,
      progressMap: {},
      lists: [lists[0]],
      projects: [projects[0]],
      usersById,
      activity: [],
      period,
      referenceDateISO: '2026-05-15',
      generatedAt: '15/05/2026 10:00',
      authorName: 'Ana Operadora',
      includeImpediments: false,
    });
    assert.equal(excludedOverview.includeImpediments, false);
    assert.equal(excludedOverview.impediments.length, 0);
    assert.ok(!buildOverviewReportMarkdown(excludedOverview).includes('## Pendências e Entraves'));

    const includedOverview = buildOverviewReportData({
      reportType: 'completo',
      scopeKind: 'projeto',
      scopeTitle: 'Projeto Alfa',
      scopeSubtitle: 'Equipe: Engenharia',
      items: [sampleItems[0]],
      allItems: sampleItems,
      progressMap: {},
      lists: [lists[0]],
      projects: [projects[0]],
      usersById,
      activity: [],
      period,
      referenceDateISO: '2026-05-15',
      generatedAt: '15/05/2026 10:00',
      authorName: 'Ana Operadora',
      includeImpediments: true,
    });
    assert.equal(includedOverview.includeImpediments, true);
    assert.equal(includedOverview.impediments.length, 2);
    const md = buildOverviewReportMarkdown(includedOverview);
    assert.ok(md.includes('## Pendências e Entraves'));
    assert.ok(md.includes('Prefeitura Municipal (Externo)'));

    const execWithout = buildExecutiveStatusReportData({
      project: projects[0],
      teamName: 'Engenharia',
      lists: [lists[0]],
      projectItems: [sampleItems[0]],
      allItems: sampleItems,
      progressMap: {},
      usersById,
      planning: createEmptyPlanning('p-1'),
      authorName: 'Ana Operadora',
      referenceDateISO: '2026-05-15',
      generatedAt: '15/05/2026 10:00',
      includeImpediments: false,
    });
    assert.equal(execWithout.includeImpediments, false);
    assert.equal(execWithout.impediments.length, 0);

    const execWith = buildExecutiveStatusReportData({
      project: projects[0],
      teamName: 'Engenharia',
      lists: [lists[0]],
      projectItems: [sampleItems[0]],
      allItems: sampleItems,
      progressMap: {},
      usersById,
      planning: createEmptyPlanning('p-1'),
      authorName: 'Ana Operadora',
      referenceDateISO: '2026-05-15',
      generatedAt: '15/05/2026 10:00',
      includeImpediments: true,
    });
    assert.equal(execWith.includeImpediments, true);
    assert.equal(execWith.impediments.length, 2);
  });

  it('automatically resolves all open impediments when an activity is completed directly, via hierarchy cascade, or in bulk', () => {
    // 1. Direct completion resolves open impediment and preserves already-resolved metadata
    const completed = toggleWorkItemCompletion(sampleItems, 'w-1', true, '2026-05-16', {
      impedimentResolveMeta: {
        resolvedAt: '16/05/2026 14:30',
        resolvedByName: 'Ana Operadora',
      },
    });
    const w1Done = completed.find((i) => i.id === 'w-1')!;
    assert.equal(w1Done.completed, true);
    assert.equal(w1Done.status, 'concluido');
    assert.equal(hasOpenImpediments(w1Done), false);
    assert.equal(w1Done.impediments![0].resolved, true);
    assert.equal(w1Done.impediments![0].resolvedAt, '16/05/2026 14:30');
    assert.equal(w1Done.impediments![0].resolvedByName, 'Ana Operadora');
    // Pre-existing resolved impediment keeps its original resolution metadata
    assert.equal(w1Done.impediments![1].resolved, true);
    assert.equal(w1Done.impediments![1].resolvedAt, '10/05/2026 11:00');
    assert.equal(w1Done.impediments![1].resolvedByName, 'Ana Operadora');

    // Reopening the activity does not re-open resolved impediments
    const reopened = toggleWorkItemCompletion(completed, 'w-1', false, '2026-05-16');
    const w1Reopened = reopened.find((i) => i.id === 'w-1')!;
    assert.equal(w1Reopened.completed, false);
    assert.equal(w1Reopened.impediments![0].resolved, true);

    // 2. Hierarchy cascade: completing the last child auto-completes parent etapa AND resolves parent's open impediments
    const parentWithChild: WorkItem[] = [
      sampleItems[1], // etapa w-2 with open impediment imp-3
      {
        ...sampleItems[0],
        id: 'w-child',
        projectId: 'p-2',
        listId: 'l-2',
        parentId: 'w-2',
        assigneeId: 'u-op2',
      },
    ];
    const afterChildDone = toggleWorkItemCompletion(parentWithChild, 'w-child', true, '2026-05-16', {
      impedimentResolveMeta: {
        resolvedAt: '16/05/2026 15:00',
        resolvedByName: 'Bruno Operador',
      },
    });
    const childDone = afterChildDone.find((i) => i.id === 'w-child')!;
    const parentDone = afterChildDone.find((i) => i.id === 'w-2')!;
    assert.equal(childDone.completed, true);
    assert.equal(hasOpenImpediments(childDone), false);
    assert.equal(parentDone.completed, true);
    assert.equal(hasOpenImpediments(parentDone), false);
    assert.equal(parentDone.impediments![0].resolved, true);
    assert.equal(parentDone.impediments![0].resolvedAt, '16/05/2026 15:00');
    assert.equal(parentDone.impediments![0].resolvedByName, 'Bruno Operador');

    // 3. Bulk completion resolves open impediments on all completed items (executor-only RBAC respected)
    const gestorOwnedItems = sampleItems.map((it) => ({ ...it, assigneeId: 'u-gestor' }));
    const bulkRes = applyBulkStatusChange({
      items: gestorOwnedItems,
      selectedIds: ['w-1', 'w-2'],
      nextStatus: 'concluido',
      user: usersById['u-gestor'],
      projectsById,
      progressMap: computeAllProgress(gestorOwnedItems),
      completedDateISO: '2026-05-16',
      impedimentResolveMeta: {
        resolvedAt: '16/05/2026 16:00',
        resolvedByName: 'Carlos Gestor',
      },
    });
    assert.deepEqual(bulkRes.updatedIds, ['w-1', 'w-2']);
    for (const it of bulkRes.nextItems) {
      assert.equal(hasOpenImpediments(it), false);
    }
    assert.equal(bulkRes.nextItems.find((i) => i.id === 'w-2')!.impediments![0].resolvedByName, 'Carlos Gestor');
  });
});
