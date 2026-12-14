import test from 'node:test';
import assert from 'node:assert/strict';
import {
  removeListCascadeFromState,
  removeProjectCascadeFromState,
  updateProjectRecord,
  updateTeamRecord,
} from './structure';
import type {
  ActivityEntry,
  Project,
  ProjectPlanning,
  ProjectScheduleGovernance,
  TaskList,
  Team,
  WorkItem,
} from '../types/pm';

const makeTeam = (id: string, name: string, memberIds: string[]): Team => ({
  id,
  tenantId: 't1',
  name,
  code: name.charAt(0).toUpperCase(),
  color: '#2563EB',
  memberIds,
});

const makeProject = (id: string, teamId: string, name: string, memberIds: string[]): Project => ({
  id,
  tenantId: 't1',
  teamId,
  name,
  description: 'Desc',
  memberIds,
  createdAt: '2026-11-26',
});

test('updateTeamRecord updates name, color, code and deduplicates valid memberIds', () => {
  const teams = [makeTeam('team-1', 'Alpha', ['u1'])];
  const { nextTeams, updatedTeam } = updateTeamRecord({
    teams,
    teamId: 'team-1',
    name: '  Operações Sul  ',
    color: '#0F766E',
    memberIds: ['u1', 'u2', 'u2', 'unknown'],
    validUserIds: new Set(['u1', 'u2', 'u3']),
  });

  assert.ok(updatedTeam);
  assert.equal(updatedTeam.name, 'Operações Sul');
  assert.equal(updatedTeam.code, 'O');
  assert.equal(updatedTeam.color, '#0F766E');
  assert.deepEqual(updatedTeam.memberIds, ['u1', 'u2']);
  assert.equal(nextTeams[0].name, 'Operações Sul');
});

test('updateProjectRecord reassigns teamId, edits metadata, and adds/removes project members', () => {
  const projects = [makeProject('p1', 'team-1', 'Projeto A', ['u1'])];
  const { nextProjects, updatedProject } = updateProjectRecord({
    projects,
    projectId: 'p1',
    teamId: 'team-2',
    name: 'Projeto A Revisado',
    description: 'Nova descrição',
    memberIds: ['u1', 'u3', 'ghost'],
    validTeamIds: new Set(['team-1', 'team-2']),
    validUserIds: new Set(['u1', 'u2', 'u3']),
  });

  assert.ok(updatedProject);
  assert.equal(updatedProject.teamId, 'team-2');
  assert.equal(updatedProject.name, 'Projeto A Revisado');
  assert.equal(updatedProject.description, 'Nova descrição');
  assert.deepEqual(updatedProject.memberIds, ['u1', 'u3']);
  assert.equal(nextProjects[0].teamId, 'team-2');
});

test('updateProjectRecord rejects invalid teamId or blank name without mutating projects', () => {
  const projects = [makeProject('p1', 'team-1', 'Projeto A', ['u1'])];
  const resBadTeam = updateProjectRecord({
    projects,
    projectId: 'p1',
    teamId: 'missing-team',
    name: 'Nome válido',
    description: '',
    memberIds: ['u1'],
    validTeamIds: new Set(['team-1']),
    validUserIds: new Set(['u1']),
  });
  assert.equal(resBadTeam.updatedProject, null);
  assert.equal(resBadTeam.nextProjects, projects);

  const resBlankName = updateProjectRecord({
    projects,
    projectId: 'p1',
    teamId: 'team-1',
    name: '   ',
    description: '',
    memberIds: ['u1'],
    validTeamIds: new Set(['team-1']),
    validUserIds: new Set(['u1']),
  });
  assert.equal(resBlankName.updatedProject, null);
});

test('removeProjectCascadeFromState cleanly strips project, lists, items, planning, governance, snapshots and activities', () => {
  const p1 = makeProject('p1', 'team-1', 'Projeto 1', ['u1']);
  const p2 = makeProject('p2', 'team-1', 'Projeto 2', ['u1']);
  const lists: TaskList[] = [
    { id: 'l1', tenantId: 't1', projectId: 'p1', name: 'L1', description: '', order: 1 },
    { id: 'l2', tenantId: 't1', projectId: 'p2', name: 'L2', description: '', order: 1 },
  ];
  const makeItem = (id: string, projectId: string, listId: string): WorkItem => ({
    id,
    tenantId: 't1',
    projectId,
    listId,
    parentId: null,
    itemType: 'tarefa',
    name: id,
    dueDate: null,
    assigneeId: null,
    description: '',
    checklist: [],
    priority: 'normal',
    status: 'pendente',
    completed: false,
    attachments: [],
    history: [],
    order: 1,
    blockedByIds: [],
  });
  const items = [makeItem('i1', 'p1', 'l1'), makeItem('i2', 'p2', 'l2')];
  const plannings: Record<string, ProjectPlanning> = {
    p1: { projectId: 'p1', escopoDeclaracao: '', escopoEntregaveis: [], escopoExclusoes: [], pessoas: [], premissas: [], riscos: [], relatorios: [] },
    p2: { projectId: 'p2', escopoDeclaracao: '', escopoEntregaveis: [], escopoExclusoes: [], pessoas: [], premissas: [], riscos: [], relatorios: [] },
  };
  const governances: Record<string, ProjectScheduleGovernance> = {
    p1: { projectId: 'p1', status: 'em_planejamento', version: 0, publishedAt: null, publishedBy: null, revisions: [] },
    p2: { projectId: 'p2', status: 'em_vigor', version: 1, publishedAt: '2026-11-26', publishedBy: 'G', revisions: [] },
  };
  const snapshots: Record<string, WorkItem[]> = {
    p1: [makeItem('i1', 'p1', 'l1')],
  };
  const activities: ActivityEntry[] = [
    { id: 'a1', tenantId: 't1', timestamp: '2026-11-26', actorId: 'u1', actorName: 'G', action: 'A', detail: 'D', projectId: 'p1', itemId: 'i1' },
    { id: 'a2', tenantId: 't1', timestamp: '2026-11-26', actorId: 'u1', actorName: 'G', action: 'B', detail: 'D', projectId: 'p2', itemId: 'i2' },
  ];

  const out = removeProjectCascadeFromState({
    projectId: 'p1',
    projects: [p1, p2],
    lists,
    items,
    plannings,
    governances,
    snapshots,
    activities,
  });

  assert.equal(out.deletedProject?.id, 'p1');
  assert.deepEqual(out.nextProjects.map((p) => p.id), ['p2']);
  assert.deepEqual(out.nextLists.map((l) => l.id), ['l2']);
  assert.deepEqual(out.nextItems.map((i) => i.id), ['i2']);
  assert.deepEqual(out.nextActivities.map((a) => a.id), ['a2']);
  assert.deepEqual(out.deletedListIds, ['l1']);
  assert.deepEqual(out.deletedItemIds, ['i1']);
  assert.deepEqual(out.deletedActivityIds, ['a1']);
  assert.equal(out.nextPlannings.p1, undefined);
  assert.ok(out.nextPlannings.p2);
  assert.equal(out.nextGovernances.p1, undefined);
  assert.equal(out.nextSnapshots.p1, undefined);
  assert.equal(out.nextSelectedProjectId, 'p2');
});

test('removeListCascadeFromState removes list, its items, linked activities, and cleans dangling dependencies on surviving items', () => {
  const lists: TaskList[] = [
    { id: 'l1', tenantId: 't1', projectId: 'p1', name: 'Cronograma', description: '', order: 1 },
    { id: 'l2', tenantId: 't1', projectId: 'p1', name: 'Adicionais', description: '', order: 2 },
  ];
  const makeItem = (
    id: string,
    listId: string,
    overrides: Partial<WorkItem> = {}
  ): WorkItem => ({
    id,
    tenantId: 't1',
    projectId: 'p1',
    listId,
    parentId: null,
    itemType: 'tarefa',
    name: id,
    dueDate: null,
    assigneeId: null,
    description: '',
    checklist: [],
    priority: 'normal',
    status: 'pendente',
    completed: false,
    attachments: [],
    history: [],
    order: 1,
    blockedByIds: [],
    ...overrides,
  });

  const items: WorkItem[] = [
    makeItem('i1', 'l1'),
    makeItem('i2', 'l1', { parentId: 'i1' }),
    makeItem('i3', 'l2', {
      blockedByIds: ['i1', 'i4'],
      dependencies: [
        { itemId: 'i1', type: 'FS' },
        { itemId: 'i4', type: 'SS' },
      ],
    }),
    makeItem('i4', 'l2'),
  ];
  const activities: ActivityEntry[] = [
    { id: 'a1', tenantId: 't1', timestamp: '2026-12-01', actorId: 'u1', actorName: 'G', action: 'X', detail: 'D', projectId: 'p1', itemId: 'i1' },
    { id: 'a2', tenantId: 't1', timestamp: '2026-12-01', actorId: 'u1', actorName: 'G', action: 'Y', detail: 'D', projectId: 'p1', itemId: 'i3' },
  ];

  const res = removeListCascadeFromState({ listId: 'l1', lists, items, activities });
  assert.equal(res.deletedList?.id, 'l1');
  assert.deepEqual(res.nextLists.map((l) => l.id), ['l2']);
  assert.deepEqual(res.deletedItemIds, ['i1', 'i2']);
  assert.deepEqual(res.nextItems.map((i) => i.id), ['i3', 'i4']);
  assert.deepEqual(res.cleanedSurvivingItemIds, ['i3']);
  assert.deepEqual(res.nextItems[0].blockedByIds, ['i4']);
  assert.deepEqual(res.nextItems[0].dependencies, [{ itemId: 'i4', type: 'SS' }]);
  assert.deepEqual(res.deletedActivityIds, ['a1']);
  assert.deepEqual(res.nextActivities.map((a) => a.id), ['a2']);
});
