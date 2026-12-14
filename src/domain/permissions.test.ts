import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAddManualHistory,
  canAssumeItem,
  canCreateItems,
  canCreateItemsInList,
  canDeleteItems,
  canDeleteProjectLists,
  canDeleteTemplates,
  canEditBreakdown,
  canEditOperationalFields,
  canEditPlanning,
  canEditScheduleStructure,
  canManageDependencies,
  canManageProjectLists,
  canManageScheduleLifecycle,
  canManageTemplates,
  canReassignTask,
  canRenameOrReassignAny,
  canUploadAttachment,
  isUserResponsibleForProject,
} from './permissions';
import { filterWorkItems } from './hierarchy';
import { updateProjectRecord } from './structure';
import type { FilterState, Project, TaskList, User, WorkItem } from '../types/pm';

const gestor: User = {
  id: 'u-gestor',
  tenantId: 'tenant-1',
  name: 'Rodrigo Gestor',
  email: 'rodrigo@empresa.com',
  initials: 'RG',
  role: 'gestor',
  title: 'Gestor',
  status: 'ativo',
};

const opResponsible: User = {
  id: 'u-op-resp',
  tenantId: 'tenant-1',
  name: 'Camila Responsável',
  email: 'camila@empresa.com',
  initials: 'CR',
  role: 'operador',
  title: 'Analista Sr',
  status: 'ativo',
};

const opLinkedOnly: User = {
  id: 'u-op-linked',
  tenantId: 'tenant-1',
  name: 'Lucas Vinculado',
  email: 'lucas@empresa.com',
  initials: 'LV',
  role: 'operador',
  title: 'Analista',
  status: 'ativo',
};

const viewer: User = {
  id: 'u-viewer',
  tenantId: 'tenant-1',
  name: 'Marina Cliente',
  email: 'marina@cliente.com',
  initials: 'MC',
  role: 'visualizador',
  title: 'Cliente',
  status: 'ativo',
};

const otherTenantOp: User = {
  id: 'u-op-resp',
  tenantId: 'tenant-2',
  name: 'Outro Tenant',
  email: 'outro@tenant2.com',
  initials: 'OT',
  role: 'operador',
  title: 'Analista',
  status: 'ativo',
};

const projectAlpha: Project = {
  id: 'proj-alpha',
  tenantId: 'tenant-1',
  teamId: 'team-1',
  name: 'Projeto Alpha',
  description: '',
  memberIds: ['u-gestor', 'u-op-resp', 'u-op-linked', 'u-viewer'],
  responsibleOperatorIds: ['u-op-resp'],
  createdAt: '2026-12-01',
};

const projectBeta: Project = {
  id: 'proj-beta',
  tenantId: 'tenant-1',
  teamId: 'team-1',
  name: 'Projeto Beta',
  description: '',
  memberIds: ['u-gestor', 'u-op-linked'],
  responsibleOperatorIds: [],
  createdAt: '2026-12-01',
};

const versionedList: TaskList = {
  id: 'list-1',
  tenantId: 'tenant-1',
  projectId: 'proj-alpha',
  name: 'Cronograma',
  description: '',
  order: 1,
  listType: 'cronograma',
  versioned: true,
};

const makeItem = (overrides: Partial<WorkItem>): WorkItem => ({
  id: 'item-1',
  tenantId: 'tenant-1',
  projectId: 'proj-alpha',
  listId: 'list-1',
  parentId: null,
  itemType: 'tarefa',
  name: 'Atividade',
  startDate: null,
  dueDate: '2026-12-10',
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
});

const defaultFilters: FilterState = {
  search: '',
  teamId: 'all',
  projectId: 'all',
  assigneeId: 'all',
  dueFilter: 'all',
  statusFilter: 'all',
  globalSearch: false,
};

test('isUserResponsibleForProject separates gestor and responsible operador from linked-only operador and other tenants', () => {
  assert.equal(isUserResponsibleForProject(projectAlpha, gestor), true);
  assert.equal(isUserResponsibleForProject(projectAlpha, opResponsible), true);
  assert.equal(isUserResponsibleForProject(projectAlpha, opLinkedOnly), false);
  assert.equal(isUserResponsibleForProject(projectAlpha, viewer), false);
  assert.equal(isUserResponsibleForProject(projectAlpha, otherTenantOp), false);

  // Responsible operator must also remain in memberIds
  const unlinkedRespProject: Project = {
    ...projectAlpha,
    memberIds: ['u-gestor', 'u-op-linked'],
    responsibleOperatorIds: ['u-op-resp'],
  };
  assert.equal(isUserResponsibleForProject(unlinkedRespProject, opResponsible), false);
});

test('responsible operador has schedule, list, planning, and assignment rights while linked-only operador is restricted to own operational execution', () => {
  const itemAssignedToLinked = makeItem({ id: 'it-linked', assigneeId: opLinkedOnly.id });
  const itemAssignedToOther = makeItem({ id: 'it-other', assigneeId: opResponsible.id });

  // Responsible operator: full project-scoped management
  assert.equal(canManageProjectLists('operador', projectAlpha, opResponsible), true);
  assert.equal(canManageDependencies('operador', 'em_planejamento', true, projectAlpha, opResponsible), true);
  assert.equal(canManageScheduleLifecycle('operador', projectAlpha, opResponsible), true);
  assert.equal(canEditScheduleStructure('operador', 'em_planejamento', true, projectAlpha, opResponsible), true);
  assert.equal(canCreateItems('operador', projectAlpha, opResponsible), true);
  assert.equal(canCreateItemsInList('operador', 'em_planejamento', versionedList, projectAlpha, opResponsible), true);
  assert.equal(canDeleteItems('operador', 'em_planejamento', true, projectAlpha, opResponsible), true);
  assert.equal(canRenameOrReassignAny('operador', 'em_planejamento', true, projectAlpha, opResponsible), true);
  assert.equal(canReassignTask('operador', projectAlpha, opResponsible), true);
  assert.equal(canAssumeItem('operador', projectAlpha, opResponsible), true);
  assert.equal(canEditPlanning('operador', projectAlpha, opResponsible), true);
  assert.equal(canEditOperationalFields('operador', itemAssignedToLinked, opResponsible.id, projectAlpha), true);
  assert.equal(canEditBreakdown('operador', itemAssignedToLinked, opResponsible.id, projectAlpha), true);
  assert.equal(canAddManualHistory('operador', itemAssignedToLinked, opResponsible.id, projectAlpha), true);
  assert.equal(canUploadAttachment('operador', itemAssignedToLinked, opResponsible.id, projectAlpha), true);

  // Linked-only operator: no structural/schedule/list/planning/reassignment rights
  assert.equal(canManageProjectLists('operador', projectAlpha, opLinkedOnly), false);
  assert.equal(canManageDependencies('operador', 'em_planejamento', true, projectAlpha, opLinkedOnly), false);
  assert.equal(canManageScheduleLifecycle('operador', projectAlpha, opLinkedOnly), false);
  assert.equal(canEditScheduleStructure('operador', 'em_planejamento', true, projectAlpha, opLinkedOnly), false);
  assert.equal(canCreateItems('operador', projectAlpha, opLinkedOnly), false);
  assert.equal(canCreateItemsInList('operador', 'em_planejamento', versionedList, projectAlpha, opLinkedOnly), false);
  assert.equal(canDeleteItems('operador', 'em_planejamento', true, projectAlpha, opLinkedOnly), false);
  assert.equal(canRenameOrReassignAny('operador', 'em_planejamento', true, projectAlpha, opLinkedOnly), false);
  assert.equal(canReassignTask('operador', projectAlpha, opLinkedOnly), false);
  assert.equal(canAssumeItem('operador', projectAlpha, opLinkedOnly), false);
  assert.equal(canEditPlanning('operador', projectAlpha, opLinkedOnly), false);

  // Linked-only operator: CAN edit operational fields on own assigned tasks, NOT on others' tasks
  assert.equal(canEditOperationalFields('operador', itemAssignedToLinked, opLinkedOnly.id, projectAlpha), true);
  assert.equal(canEditBreakdown('operador', itemAssignedToLinked, opLinkedOnly.id, projectAlpha), true);
  assert.equal(canAddManualHistory('operador', itemAssignedToLinked, opLinkedOnly.id, projectAlpha), true);
  assert.equal(canUploadAttachment('operador', itemAssignedToLinked, opLinkedOnly.id, projectAlpha), true);

  assert.equal(canEditOperationalFields('operador', itemAssignedToOther, opLinkedOnly.id, projectAlpha), false);
  assert.equal(canEditBreakdown('operador', itemAssignedToOther, opLinkedOnly.id, projectAlpha), false);
  assert.equal(canAddManualHistory('operador', itemAssignedToOther, opLinkedOnly.id, projectAlpha), false);
  assert.equal(canUploadAttachment('operador', itemAssignedToOther, opLinkedOnly.id, projectAlpha), false);
});

test('filterWorkItems with scope meus_projetos returns only projects where the user is responsible', () => {
  const projectsById = {
    [projectAlpha.id]: projectAlpha,
    [projectBeta.id]: projectBeta,
  };
  const items = [
    makeItem({ id: 'it-alpha', projectId: projectAlpha.id, assigneeId: opLinkedOnly.id }),
    makeItem({ id: 'it-beta', projectId: projectBeta.id, assigneeId: opLinkedOnly.id }),
  ];

  // Linked-only operator sees both projects in projetos_associados, but 0 in meus_projetos
  const linkedAssociated = filterWorkItems({
    items,
    user: opLinkedOnly,
    projectsById,
    scope: 'projetos_associados',
    filters: defaultFilters,
    referenceDateISO: '2026-12-07',
  });
  assert.deepEqual(
    linkedAssociated.map((i) => i.id),
    ['it-alpha', 'it-beta']
  );

  const linkedMine = filterWorkItems({
    items,
    user: opLinkedOnly,
    projectsById,
    scope: 'meus_projetos',
    filters: defaultFilters,
    referenceDateISO: '2026-12-07',
  });
  assert.deepEqual(linkedMine, []);

  // Responsible operator sees only projectAlpha in meus_projetos
  const respMine = filterWorkItems({
    items,
    user: opResponsible,
    projectsById,
    scope: 'meus_projetos',
    filters: defaultFilters,
    referenceDateISO: '2026-12-07',
  });
  assert.deepEqual(
    respMine.map((i) => i.id),
    ['it-alpha']
  );
});

test('updateProjectRecord keeps only active operador users who are members in responsibleOperatorIds', () => {
  const usersById: Record<string, User> = {
    [gestor.id]: gestor,
    [opResponsible.id]: opResponsible,
    [opLinkedOnly.id]: opLinkedOnly,
    [viewer.id]: viewer,
  };
  const { updatedProject } = updateProjectRecord({
    projects: [projectAlpha],
    projectId: projectAlpha.id,
    teamId: 'team-1',
    name: 'Projeto Alpha Atualizado',
    description: 'Nova desc',
    memberIds: [gestor.id, opResponsible.id, viewer.id],
    responsibleOperatorIds: [gestor.id, opResponsible.id, opLinkedOnly.id, viewer.id],
    validTeamIds: new Set(['team-1']),
    validUserIds: new Set(Object.keys(usersById)),
    usersById,
  });

  assert.ok(updatedProject);
  assert.deepEqual(updatedProject.responsibleOperatorIds, [opResponsible.id]);
});

test('operadores can access and insert templates in Biblioteca de Modelos but only gestor can delete them', () => {
  assert.equal(canManageTemplates('gestor'), true);
  assert.equal(canManageTemplates('operador'), true);
  assert.equal(canManageTemplates('assistente'), false);
  assert.equal(canManageTemplates('visualizador'), false);
  assert.equal(canManageTemplates('superadmin'), false);

  assert.equal(canDeleteTemplates('gestor'), true);
  assert.equal(canDeleteTemplates('operador'), false);
  assert.equal(canDeleteTemplates('assistente'), false);
  assert.equal(canDeleteTemplates('visualizador'), false);
  assert.equal(canDeleteTemplates('superadmin'), false);
});

test('canDeleteProjectLists allows superadmin, gestor, and project-linked operadores while blocking assistente, visualizador, and unlinked/cross-tenant operadores', () => {
  const superAdmin: User = {
    id: 'u-sa',
    tenantId: 'platform',
    name: 'Super Admin',
    email: 'sa@platform.com',
    initials: 'SA',
    role: 'superadmin',
    title: 'SuperAdmin',
    status: 'ativo',
  };
  const assistente: User = {
    id: 'u-assist',
    tenantId: 'tenant-1',
    name: 'Ana Assistente',
    email: 'ana@empresa.com',
    initials: 'AA',
    role: 'assistente',
    title: 'Assistente',
    status: 'ativo',
  };
  const unlinkedOp: User = {
    id: 'u-op-unlinked',
    tenantId: 'tenant-1',
    name: 'Carlos Externo',
    email: 'carlos@empresa.com',
    initials: 'CE',
    role: 'operador',
    title: 'Analista',
    status: 'ativo',
  };
  const projectWithAssistente: Project = {
    ...projectAlpha,
    memberIds: [...projectAlpha.memberIds, assistente.id],
  };

  assert.equal(canDeleteProjectLists('superadmin', projectWithAssistente, superAdmin), true);
  assert.equal(canDeleteProjectLists('gestor', projectWithAssistente, gestor), true);
  assert.equal(canDeleteProjectLists('operador', projectWithAssistente, opResponsible), true);
  assert.equal(canDeleteProjectLists('operador', projectWithAssistente, opLinkedOnly), true);
  assert.equal(canDeleteProjectLists('operador', projectWithAssistente, unlinkedOp), false);
  assert.equal(canDeleteProjectLists('operador', projectWithAssistente, otherTenantOp), false);
  assert.equal(canDeleteProjectLists('assistente', projectWithAssistente, assistente), false);
  assert.equal(canDeleteProjectLists('visualizador', projectWithAssistente, viewer), false);
});
