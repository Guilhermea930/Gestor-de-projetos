import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  Project,
  ProjectPlanning,
  ProjectScheduleGovernance,
  TaskList,
  User,
  WorkItem,
} from '../types/pm';
import { computeAllProgress } from './hierarchy';
import { buildExecutiveStatusReportData } from './executiveStatusReport';
import { buildExecutiveStatusReportPDFBytes } from '../utils/pdfReport';

const project: Project = {
  id: 'proj-1',
  tenantId: 't-1',
  teamId: 'team-1',
  name: 'Migração ERP 2026',
  description: 'Modernização do núcleo financeiro e fiscal.',
  memberIds: ['u-1', 'u-2'],
  createdAt: '2026-10-01',
};

const usersById: Record<string, User> = {
  'u-1': {
    id: 'u-1',
    tenantId: 't-1',
    name: 'Carla Mendes',
    initials: 'CM',
    role: 'gestor',
    title: 'Gerente de Projetos',
    email: 'carla@empresa.com',
  },
  'u-2': {
    id: 'u-2',
    tenantId: 't-1',
    name: 'Diego Silva',
    initials: 'DS',
    role: 'operador',
    title: 'Analista Sênior',
    email: 'diego@empresa.com',
  },
};

const lists: TaskList[] = [
  {
    id: 'list-1',
    tenantId: 't-1',
    projectId: 'proj-1',
    name: 'Cronograma Principal',
    description: '',
    order: 0,
    listType: 'cronograma',
    versioned: true,
  },
  {
    id: 'list-extra',
    tenantId: 't-1',
    projectId: 'proj-1',
    name: 'Ações Extras',
    description: '',
    order: 1,
    listType: 'acoes_extras',
    versioned: false,
  },
];

const items: WorkItem[] = [
  {
    id: 'e-1',
    listId: 'list-1',
    projectId: 'proj-1',
    parentId: null,
    itemType: 'etapa',
    name: 'Etapa 1: Diagnóstico',
    dueDate: '2026-12-20',
    assigneeId: 'u-1',
    description: '',
    checklist: [],
    priority: 'alta',
    status: 'em_andamento',
    completed: false,
    attachments: [],
    timeLogs: [],
    history: [],
    order: 0,
  },
  {
    id: 't-1',
    listId: 'list-1',
    projectId: 'proj-1',
    parentId: 'e-1',
    itemType: 'tarefa',
    name: 'Mapear integrações legadas',
    dueDate: '2026-12-05', // overdue relative to 2026-12-09
    assigneeId: 'u-2',
    description: '',
    checklist: [],
    priority: 'urgente',
    status: 'em_andamento',
    completed: false,
    attachments: [],
    timeLogs: [
      {
        id: 'tl-1',
        userId: 'u-2',
        userName: 'Diego Silva',
        accumulatedSeconds: 5400, // 1h 30m
        status: 'finalized',
        activeStartedAtMs: null,
        startedAt: '2026-12-04 09:00',
        updatedAt: '2026-12-04 10:30',
        endedAt: '2026-12-04 10:30',
      },
    ],
    history: [],
    order: 1,
  },
  {
    id: 't-2',
    listId: 'list-1',
    projectId: 'proj-1',
    parentId: 'e-1',
    itemType: 'tarefa',
    name: 'Configurar ambiente de homologação',
    dueDate: '2026-12-15', // due in 6 days
    assigneeId: 'u-1',
    description: '',
    checklist: [],
    priority: 'normal',
    status: 'pendente',
    completed: false,
    attachments: [],
    timeLogs: [
      {
        id: 'tl-2',
        userId: 'u-1',
        userName: 'Carla Mendes',
        accumulatedSeconds: 3600, // 1h
        status: 'finalized',
        activeStartedAtMs: null,
        startedAt: '2026-12-08 14:00',
        updatedAt: '2026-12-08 15:00',
        endedAt: '2026-12-08 15:00',
      },
    ],
    history: [],
    order: 2,
  },
  {
    id: 'm-1',
    listId: 'list-1',
    projectId: 'proj-1',
    parentId: 'e-1',
    itemType: 'marco',
    name: 'Kickoff Aprovado',
    dueDate: '2026-12-01',
    assigneeId: 'u-1',
    description: '',
    checklist: [],
    priority: 'alta',
    status: 'concluido',
    completed: true,
    completedDate: '2026-12-01',
    attachments: [],
    timeLogs: [],
    history: [],
    order: 3,
  },
  {
    id: 'extra-1',
    listId: 'list-extra',
    projectId: 'proj-1',
    parentId: null,
    itemType: 'tarefa',
    name: 'Apoio pontual fora do relatório',
    dueDate: '2026-12-01',
    assigneeId: 'u-2',
    description: '',
    checklist: [],
    priority: 'baixa',
    status: 'pendente',
    completed: false,
    attachments: [],
    timeLogs: [],
    history: [],
    order: 0,
  },
];

const planning: ProjectPlanning = {
  projectId: 'proj-1',
  escopoDeclaracao: 'Entregar ERP em produção sem downtime no fechamento contábil.',
  escopoEntregaveis: [],
  escopoExclusoes: [],
  pessoas: [
    {
      id: 'p-1',
      nome: 'Roberto Lima',
      parte: 'Diretoria Financeira',
      funcao: 'Sponsor',
      contato: 'roberto@cliente.com',
    },
  ],
  premissas: [],
  riscos: [
    {
      id: 'r-1',
      risco: 'Atraso na API fiscal do fornecedor',
      nivel: 'baixo',
      remediacao: 'Monitorar janela semanal',
      responsavel: 'Diego Silva',
    },
    {
      id: 'r-2',
      risco: 'Indisponibilidade da base legada na virada',
      nivel: 'alto',
      remediacao: 'Executar ensaio de rollback 72h antes',
      responsavel: 'Carla Mendes',
    },
  ],
  relatorios: [],
};

const governance: ProjectScheduleGovernance = {
  projectId: 'proj-1',
  status: 'em_vigor',
  version: 2,
  publishedAt: '2026-12-02 10:00',
  publishedBy: 'Carla Mendes',
  revisions: [],
};

test('buildExecutiveStatusReportData aggregates KPIs, excludes acoes_extras, sorts risks, and sums logged hours', () => {
  const progressMap = computeAllProgress(items);
  const report = buildExecutiveStatusReportData({
    project,
    teamName: 'Operações TI',
    lists,
    projectItems: items,
    allItems: items,
    progressMap,
    usersById,
    planning,
    governance,
    authorName: 'Carla Mendes',
    referenceDateISO: '2026-12-09',
    generatedAt: '09/12/2026 10:00',
    nowMs: Date.parse('2026-12-09T10:00:00Z'),
    executiveNotes: 'Próxima reunião com sponsor na sexta-feira.',
  });

  // acoes_extras list excluded from report metrics and listsSummary
  assert.equal(report.listsSummary.length, 1);
  assert.equal(report.listsSummary[0].name, 'Cronograma Principal');

  // Milestones
  assert.equal(report.kpis.marcosTotal, 1);
  assert.equal(report.kpis.marcosCompleted, 1);
  assert.equal(report.milestones[0].status, 'atingido');

  // Overdue & upcoming
  assert.equal(report.kpis.overdueCount, 1);
  assert.equal(report.kpis.due15dCount, 2); // e-1 (2026-12-20, 11d) and t-2 (2026-12-15, 6d)
  assert.equal(report.attentionItems[0].id, 't-1');
  assert.equal(report.attentionItems[0].isOverdue, true);
  assert.equal(report.attentionItems[0].daysDelta, 4);

  // Risks sorted Alto first
  assert.equal(report.risks.length, 2);
  assert.equal(report.risks[0].nivel, 'alto');
  assert.equal(report.risks[1].nivel, 'baixo');

  // Logged hours (5400s + 3600s = 9000s = 2h 30m)
  assert.equal(report.kpis.totalLoggedSeconds, 9000);
  assert.equal(report.kpis.totalLoggedLabel, '2h 30m');
  assert.equal(report.timeByCollaborator.length, 2);
  assert.equal(report.timeByCollaborator[0].userName, 'Diego Silva');
  assert.equal(report.timeByCollaborator[0].formattedDuration, '1h 30m');

  // Health & Governance
  assert.equal(report.health.status, 'atencao');
  assert.equal(report.governanceLabel, 'Cronograma v2 · Em vigor');
  assert.equal(report.executiveNotes, 'Próxima reunião com sponsor na sexta-feira.');
});

test('buildExecutiveStatusReportData reports no_prazo when no overdue items or high risks exist', () => {
  const cleanItems = items.filter((i) => i.id === 'm-1' || i.id === 't-2');
  const progressMap = computeAllProgress(cleanItems);
  const report = buildExecutiveStatusReportData({
    project,
    teamName: 'Operações TI',
    lists,
    projectItems: cleanItems,
    allItems: cleanItems,
    progressMap,
    usersById,
    planning: { ...planning, riscos: [] },
    authorName: 'Carla Mendes',
    referenceDateISO: '2026-12-09',
    generatedAt: '09/12/2026 10:00',
  });

  assert.equal(report.health.status, 'no_prazo');
  assert.equal(report.kpis.overdueCount, 0);
  assert.equal(report.kpis.highRisksCount, 0);
});

test('buildExecutiveStatusReportPDFBytes produces a valid non-empty PDF document', () => {
  const progressMap = computeAllProgress(items);
  const report = buildExecutiveStatusReportData({
    project,
    teamName: 'Operações TI',
    lists,
    projectItems: items,
    allItems: items,
    progressMap,
    usersById,
    planning,
    governance,
    authorName: 'Carla Mendes',
    referenceDateISO: '2026-12-09',
    generatedAt: '09/12/2026 10:00',
    nowMs: Date.parse('2026-12-09T10:00:00Z'),
    executiveNotes: 'Alinhamento executivo concluído.',
  });

  const pdfBytes = buildExecutiveStatusReportPDFBytes(report);
  assert.ok(pdfBytes.length > 1000, 'PDF bytes should be non-empty');
  const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
  assert.equal(header, '%PDF-');
});
