import test from 'node:test';
import assert from 'node:assert/strict';
import type { Project, TaskList, Team, User, WorkItem } from '../types/pm';
import { computeAllProgress } from './hierarchy';
import { buildProjectTasksExportData } from './projectTasksExport';
import { buildProjectTasksHierarchyPDFBytes } from '../utils/pdfReport';

const project: Project = {
  id: 'proj-1',
  tenantId: 'tenant-1',
  teamId: 'team-1',
  name: 'Implantação ERP',
  description: 'Projeto principal',
  memberIds: ['u-gestor', 'u-op'],
  createdAt: '2026-11-01',
};

const team: Team = {
  id: 'team-1',
  tenantId: 'tenant-1',
  name: 'Operações',
  code: 'OP',
  color: '#2563EB',
  memberIds: ['u-gestor', 'u-op'],
};

const gestor: User = {
  id: 'u-gestor',
  tenantId: 'tenant-1',
  name: 'Guilherme Acosta',
  initials: 'GA',
  role: 'gestor',
  title: 'Gestor',
  email: 'guilherme@empresa.com',
  status: 'ativo',
};

const operador: User = {
  id: 'u-op',
  tenantId: 'tenant-1',
  name: 'Nicole Soares',
  initials: 'NS',
  role: 'assistente',
  title: 'Assistente',
  email: 'nicole@empresa.com',
  status: 'ativo',
};

const lists: TaskList[] = [
  { id: 'list-1', tenantId: 'tenant-1', projectId: 'proj-1', name: 'Fase 1', description: 'Setup', order: 1 },
  { id: 'list-2', tenantId: 'tenant-1', projectId: 'proj-1', name: 'Fase 2', description: 'Go-live', order: 2 },
];

function makeItem(overrides: Partial<WorkItem> & { id: string; name: string }): WorkItem {
  return {
    tenantId: 'tenant-1',
    projectId: 'proj-1',
    listId: 'list-1',
    parentId: null,
    itemType: 'tarefa',
    dueDate: '2026-12-05',
    assigneeId: null,
    description: '',
    checklist: [],
    priority: 'normal',
    status: 'pendente',
    completed: false,
    attachments: [],
    history: [],
    order: 1,
    ...overrides,
  };
}

test('buildProjectTasksExportData preserves Etapa -> Tarefa -> Marco hierarchy and ordering', () => {
  const items: WorkItem[] = [
    makeItem({ id: 'etapa-1', name: 'Planejamento Inicial', itemType: 'etapa', order: 1 }),
    makeItem({
      id: 'tarefa-2',
      name: 'Validar acessos',
      parentId: 'etapa-1',
      itemType: 'tarefa',
      order: 2,
      assigneeId: 'u-op',
    }),
    makeItem({
      id: 'tarefa-1',
      name: 'Levantar requisitos',
      parentId: 'etapa-1',
      itemType: 'tarefa',
      order: 1,
      completed: true,
      status: 'concluido',
    }),
    makeItem({
      id: 'marco-1',
      name: 'Aprovação do Escopo',
      parentId: 'tarefa-1',
      itemType: 'marco',
      order: 1,
      completed: true,
      status: 'concluido',
    }),
    makeItem({
      id: 'list2-task',
      listId: 'list-2',
      name: 'Treinamento Final',
      itemType: 'tarefa',
      order: 1,
    }),
  ];

  const progressMap = computeAllProgress(items);
  const data = buildProjectTasksExportData({
    project,
    team,
    lists,
    selectedListId: null,
    visibleItems: items,
    allItems: items,
    progressMap,
    usersById: { [gestor.id]: gestor, [operador.id]: operador },
    currentUser: gestor,
    scope: 'projetos_associados',
    filters: { projectId: 'all', assigneeId: 'all', dueFilter: 'all', search: '' },
    referenceDateISO: '2026-11-30',
  });

  assert.equal(data.lists.length, 2);
  assert.equal(data.totalItems, 5);
  assert.deepEqual(data.countsByType, { etapa: 1, tarefa: 3, marco: 1 });

  const fase1Rows = data.lists[0].rows;
  assert.deepEqual(
    fase1Rows.map((r) => ({ id: r.item.id, depth: r.depth, type: r.itemType })),
    [
      { id: 'etapa-1', depth: 0, type: 'etapa' },
      { id: 'tarefa-1', depth: 1, type: 'tarefa' },
      { id: 'marco-1', depth: 2, type: 'marco' },
      { id: 'tarefa-2', depth: 1, type: 'tarefa' },
    ]
  );

  // Selected list filter narrows export to only that list
  const singleListData = buildProjectTasksExportData({
    project,
    team,
    lists,
    selectedListId: 'list-1',
    visibleItems: items,
    allItems: items,
    progressMap,
    usersById: { [gestor.id]: gestor, [operador.id]: operador },
    currentUser: gestor,
    scope: 'projetos_associados',
    filters: { projectId: 'all', assigneeId: 'all', dueFilter: 'all', search: '' },
    referenceDateISO: '2026-11-30',
  });
  assert.equal(singleListData.lists.length, 1);
  assert.equal(singleListData.selectedListLabel, 'Fase 1');

  const pdfBytes = buildProjectTasksHierarchyPDFBytes(data);
  const header = Buffer.from(pdfBytes.slice(0, 5)).toString('ascii');
  assert.equal(header, '%PDF-');
  assert.ok(pdfBytes.byteLength > 1000);
});

test('buildProjectTasksExportData captures parentContextName when child is visible without parent', () => {
  const items: WorkItem[] = [
    makeItem({ id: 'etapa-1', name: 'Infraestrutura', itemType: 'etapa', order: 1 }),
    makeItem({
      id: 'tarefa-1',
      name: 'Configurar banco',
      parentId: 'etapa-1',
      itemType: 'tarefa',
      assigneeId: 'u-op',
      order: 1,
    }),
  ];

  const progressMap = computeAllProgress(items);
  const data = buildProjectTasksExportData({
    project,
    team,
    lists,
    selectedListId: 'list-1',
    visibleItems: [items[1]],
    allItems: items,
    progressMap,
    usersById: { [gestor.id]: gestor, [operador.id]: operador },
    currentUser: operador,
    scope: 'minhas_tarefas',
    filters: { projectId: 'all', assigneeId: 'all', dueFilter: 'all', search: '' },
    referenceDateISO: '2026-11-30',
  });

  assert.equal(data.lists[0].rows.length, 1);
  assert.equal(data.lists[0].rows[0].depth, 0);
  assert.equal(data.lists[0].rows[0].parentContextName, 'Infraestrutura');
});
