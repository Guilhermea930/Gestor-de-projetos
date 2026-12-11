import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBulkDelete,
  applyBulkMoveToList,
  applyBulkStatusChange,
} from './bulkActions';
import { computeAllProgress } from './hierarchy';
import { getDependencySummary } from './dependencies';
import {
  INITIAL_ITEMS,
  INITIAL_LISTS,
  INITIAL_PROJECTS,
  INITIAL_USERS,
} from '../data/seed';
import type { Project, TaskList, WorkItem } from '../types/pm';

const projectsById: Record<string, Project> = Object.fromEntries(
  INITIAL_PROJECTS.map((p) => [p.id, p])
);

const gestor = INITIAL_USERS.find((u) => u.role === 'gestor')!;
const operador = INITIAL_USERS.find((u) => u.role === 'operador')!;
const assistente = INITIAL_USERS.find((u) => u.role === 'assistente')!;
const visualizador = INITIAL_USERS.find((u) => u.role === 'visualizador')!;

test('applyBulkStatusChange updates multiple items, enforces executor-only completion, skips dependency-blocked completions, and updates parent progress', () => {
  const initialProgress = computeAllProgress(INITIAL_ITEMS);
  const initialById = Object.fromEntries(INITIAL_ITEMS.map((i) => [i.id, i]));
  const rawBlocked = INITIAL_ITEMS.find(
    (i) => i.id !== 't-4' && getDependencySummary(i.id, INITIAL_ITEMS, initialById, initialProgress).isBlocked
  );
  assert.ok(rawBlocked, 'Expected a genuinely blocked item in INITIAL_ITEMS');
  const itemsWithExecutor = INITIAL_ITEMS.map((it) => {
    if (it.id === 'et-1') {
      return { ...it, checklist: it.checklist.map((c) => ({ ...c, completed: true })) };
    }
    if (it.id === 't-3') {
      return {
        ...it,
        assigneeId: gestor.id,
        checklist: it.checklist.map((c) => ({ ...c, completed: true })),
      };
    }
    if (it.id === 't-4' || it.id === rawBlocked.id) {
      return { ...it, assigneeId: gestor.id };
    }
    return it;
  });
  const progressMap = computeAllProgress(itemsWithExecutor);
  const itemsById = Object.fromEntries(itemsWithExecutor.map((i) => [i.id, i]));
  const externallyBlockedItem = itemsById[rawBlocked.id];
  assert.ok(externallyBlockedItem, 'Expected a genuinely blocked item assigned to gestor');
  const unassignedToGestor = itemsWithExecutor.find(
    (i) => i.assigneeId && i.assigneeId !== gestor.id && !i.completed
  )!;
  const selectedIds = ['t-4', 't-3', externallyBlockedItem.id, unassignedToGestor.id];

  const res = applyBulkStatusChange({
    items: itemsWithExecutor,
    selectedIds,
    nextStatus: 'concluido',
    user: gestor,
    projectsById,
    progressMap,
    completedDateISO: '2026-11-26',
  });

  // t-3 and chained t-4 both complete regardless of selection order; unassigned task to gestor is unauthorized
  assert.ok(res.updatedIds.includes('t-3'));
  assert.ok(res.updatedIds.includes('t-4'));
  assert.equal(res.nextItems.find((i) => i.id === 't-3')?.completedDate, '2026-11-26');
  assert.ok(res.skippedBlockedIds.includes(externallyBlockedItem.id));
  assert.ok(res.skippedUnauthorizedIds.includes(unassignedToGestor.id));
  const updatedProgress = computeAllProgress(res.nextItems);
  assert.equal(updatedProgress['et-1'].percent, 100);
  assert.equal(res.nextItems.find((i) => i.id === 'et-1')?.completed, true);

  // Reopen in bulk back to em_andamento by the executor
  const reopened = applyBulkStatusChange({
    items: res.nextItems,
    selectedIds: ['t-3', 't-4'],
    nextStatus: 'em_andamento',
    user: gestor,
    projectsById,
    progressMap: updatedProgress,
  });
  assert.equal(reopened.nextItems.find((i) => i.id === 't-3')?.completed, false);
  assert.equal(reopened.nextItems.find((i) => i.id === 't-3')?.completedDate, null);
  assert.equal(reopened.nextItems.find((i) => i.id === 't-3')?.status, 'em_andamento');
  assert.equal(reopened.nextItems.find((i) => i.id === 'et-1')?.completed, false);
});

test('applyBulkStatusChange enforces assistente and visualizador RBAC limits', () => {
  const progressMap = computeAllProgress(INITIAL_ITEMS);
  const ownTask = INITIAL_ITEMS.find((i) => i.assigneeId === assistente.id)!;
  const otherTask = INITIAL_ITEMS.find((i) => i.assigneeId !== assistente.id)!;

  const assistRes = applyBulkStatusChange({
    items: INITIAL_ITEMS,
    selectedIds: [ownTask.id, otherTask.id],
    nextStatus: 'revisao',
    user: assistente,
    projectsById,
    progressMap,
  });
  assert.deepEqual(assistRes.updatedIds, [ownTask.id]);
  assert.deepEqual(assistRes.skippedUnauthorizedIds, [otherTask.id]);

  const vizRes = applyBulkStatusChange({
    items: INITIAL_ITEMS,
    selectedIds: [ownTask.id, otherTask.id],
    nextStatus: 'revisao',
    user: visualizador,
    projectsById,
    progressMap,
  });
  assert.equal(vizRes.updatedIds.length, 0);
  assert.equal(vizRes.skippedUnauthorizedIds.length, 2);
});

test('applyBulkMoveToList moves selected parent with descendants and detaches parentId when child is moved alone', () => {
  const project = projectsById['proj-neoconsig'];
  const projLists: TaskList[] = [
    ...INITIAL_LISTS.filter((l) => l.projectId === project.id),
    {
      id: 'list-dest',
      tenantId: project.tenantId,
      projectId: project.id,
      name: 'Lista Destino',
      description: '',
      order: 99,
    },
  ];

  // Move parent etapa et-2 (which has children t-5, t-6, m-2, m-4) AND standalone t-3
  const res = applyBulkMoveToList({
    items: INITIAL_ITEMS,
    selectedIds: ['et-2', 't-3'],
    targetListId: 'list-dest',
    projectId: project.id,
    projectLists: projLists,
    user: gestor,
    project,
    scheduleStatus: 'em_planejamento',
  });

  // et-2 + its descendants + t-3 moved
  assert.ok(res.movedIds.includes('et-2'));
  assert.ok(res.movedIds.includes('t-5'));
  assert.ok(res.movedIds.includes('t-3'));
  // t-3 was moved without its parent et-1, so its parentId is detached to null
  assert.ok(res.detachedParentIds.includes('t-3'));
  assert.equal(res.nextItems.find((i) => i.id === 't-3')?.parentId, null);
  assert.equal(res.nextItems.find((i) => i.id === 't-3')?.listId, 'list-dest');
  // t-5 moved WITH its parent et-2, so its parentId stays 'et-2'
  assert.equal(res.nextItems.find((i) => i.id === 't-5')?.parentId, 'et-2');
  assert.equal(res.nextItems.find((i) => i.id === 't-5')?.listId, 'list-dest');

  // Responsible operador CAN perform bulk move when schedule permits; linked-only operador, unassociated operador, and em_vigor versioned are denied
  const projectWithResponsibleOperador: Project = {
    ...project,
    responsibleOperatorIds: [operador.id],
  };
  const allowedResponsibleOperador = applyBulkMoveToList({
    items: INITIAL_ITEMS,
    selectedIds: ['et-2', 't-3'],
    targetListId: 'list-dest',
    projectId: project.id,
    projectLists: projLists,
    user: operador,
    project: projectWithResponsibleOperador,
    scheduleStatus: 'em_planejamento',
  });
  assert.ok(allowedResponsibleOperador.movedIds.includes('et-2'));

  const linkedOnlyProject: Project = {
    ...project,
    responsibleOperatorIds: [],
  };
  const deniedLinkedOnlyOperador = applyBulkMoveToList({
    items: INITIAL_ITEMS,
    selectedIds: ['et-2', 't-3'],
    targetListId: 'list-dest',
    projectId: project.id,
    projectLists: projLists,
    user: operador,
    project: linkedOnlyProject,
    scheduleStatus: 'em_planejamento',
  });
  assert.equal(deniedLinkedOnlyOperador.movedIds.length, 0);

  const unassociatedProject: Project = {
    ...project,
    memberIds: [gestor.id],
    responsibleOperatorIds: [],
  };
  const deniedUnassociatedOperador = applyBulkMoveToList({
    items: INITIAL_ITEMS,
    selectedIds: ['et-2', 't-3'],
    targetListId: 'list-dest',
    projectId: project.id,
    projectLists: projLists,
    user: operador,
    project: unassociatedProject,
    scheduleStatus: 'em_planejamento',
  });
  assert.equal(deniedUnassociatedOperador.movedIds.length, 0);

  const deniedVigor = applyBulkMoveToList({
    items: INITIAL_ITEMS,
    selectedIds: ['et-2', 't-3'],
    targetListId: 'list-dest',
    projectId: project.id,
    projectLists: projLists,
    user: gestor,
    project,
    scheduleStatus: 'em_vigor',
  });
  assert.equal(deniedVigor.movedIds.length, 0);

  // Moving between two unversioned lists works even when schedule is em_vigor for responsible operador
  const unversionedLists = projLists.map((l) => ({ ...l, versioned: false }));
  const allowedUnversionedVigor = applyBulkMoveToList({
    items: INITIAL_ITEMS,
    selectedIds: ['et-2', 't-3'],
    targetListId: 'list-dest',
    projectId: project.id,
    projectLists: unversionedLists,
    user: operador,
    project: projectWithResponsibleOperador,
    scheduleStatus: 'em_vigor',
  });
  assert.ok(allowedUnversionedVigor.movedIds.includes('et-2'));

  // acoes_extras rejects etapa/marco moves and accepts tarefa moves
  const extrasLists: TaskList[] = [
    ...unversionedLists,
    {
      id: 'list-extras',
      tenantId: project.tenantId,
      projectId: project.id,
      name: 'Ações Extras',
      description: '',
      order: 100,
      listType: 'acoes_extras',
      versioned: false,
    },
  ];
  const rejectedEtapaMove = applyBulkMoveToList({
    items: INITIAL_ITEMS,
    selectedIds: ['et-2'],
    targetListId: 'list-extras',
    projectId: project.id,
    projectLists: extrasLists,
    user: gestor,
    project,
    scheduleStatus: 'em_planejamento',
  });
  assert.equal(rejectedEtapaMove.movedIds.length, 0);

  const acceptedTarefaMove = applyBulkMoveToList({
    items: INITIAL_ITEMS,
    selectedIds: ['t-3'],
    targetListId: 'list-extras',
    projectId: project.id,
    projectLists: extrasLists,
    user: gestor,
    project,
    scheduleStatus: 'em_vigor',
  });
  assert.deepEqual(acceptedTarefaMove.movedIds, ['t-3']);
});

test('applyBulkDelete deletes selected items with descendants and cleans dangling dependencies', () => {
  const blockerItem = INITIAL_ITEMS[0];
  const dependentItem: WorkItem = {
    ...INITIAL_ITEMS[1],
    id: 't-dep-check',
    blockedByIds: ['t-5', blockerItem.id],
  };
  const customItems = [...INITIAL_ITEMS, dependentItem];

  const res = applyBulkDelete({
    items: customItems,
    selectedIds: ['et-2', 't-3'],
    user: gestor,
    projectsById,
    getScheduleStatus: () => 'em_planejamento',
  });

  // et-2, t-5 (child of et-2), t-3 should all be deleted
  assert.ok(res.deletedIds.has('et-2'));
  assert.ok(res.deletedIds.has('t-5'));
  assert.ok(res.deletedIds.has('t-3'));
  assert.equal(res.nextItems.some((i) => i.id === 't-5'), false);

  // Dangling blocker 't-5' must be removed from t-dep-check.blockedByIds
  const survivingDep = res.nextItems.find((i) => i.id === 't-dep-check')!;
  assert.deepEqual(survivingDep.blockedByIds, [blockerItem.id]);

  // Unassociated operador cannot bulk delete
  const restrictedProjectsById = {
    ...projectsById,
    'proj-neoconsig': {
      ...projectsById['proj-neoconsig'],
      memberIds: [gestor.id],
    },
  };
  const deniedOp = applyBulkDelete({
    items: customItems,
    selectedIds: ['et-2', 't-3'],
    user: operador,
    projectsById: restrictedProjectsById,
    getScheduleStatus: () => 'em_planejamento',
  });
  assert.equal(deniedOp.deletedIds.size, 0);

  // Assistente cannot bulk delete
  const deniedAssist = applyBulkDelete({
    items: customItems,
    selectedIds: ['et-2', 't-3'],
    user: assistente,
    projectsById,
    getScheduleStatus: () => 'em_planejamento',
  });
  assert.equal(deniedAssist.deletedIds.size, 0);
});

test('applyBulkStatusChange blocks bulk completion when mandatory checklist is pending while allowing non-completion transitions', () => {
  // In INITIAL_ITEMS, t-3 has 1 unchecked checklist item (chk-t3-2)
  const itemsForGestor = INITIAL_ITEMS.map((it) =>
    it.id === 't-3' ? { ...it, assigneeId: gestor.id } : it
  );
  const progressMap = computeAllProgress(itemsForGestor);

  const blockedRes = applyBulkStatusChange({
    items: itemsForGestor,
    selectedIds: ['t-3'],
    nextStatus: 'concluido',
    user: gestor,
    projectsById,
    progressMap,
    completedDateISO: '2026-12-09',
  });
  assert.equal(blockedRes.updatedIds.length, 0);
  assert.deepEqual(blockedRes.skippedBlockedIds, ['t-3']);
  assert.equal(blockedRes.nextItems.find((i) => i.id === 't-3')?.completed, false);

  // Moving to 'revisao' or 'encerrado' is still permitted even with pending checklist items
  const reviewRes = applyBulkStatusChange({
    items: itemsForGestor,
    selectedIds: ['t-3'],
    nextStatus: 'revisao',
    user: gestor,
    projectsById,
    progressMap,
  });
  assert.deepEqual(reviewRes.updatedIds, ['t-3']);
  assert.equal(reviewRes.nextItems.find((i) => i.id === 't-3')?.status, 'revisao');

  const closedRes = applyBulkStatusChange({
    items: itemsForGestor,
    selectedIds: ['t-3'],
    nextStatus: 'encerrado',
    user: gestor,
    projectsById,
    progressMap,
  });
  assert.deepEqual(closedRes.updatedIds, ['t-3']);
  assert.equal(closedRes.nextItems.find((i) => i.id === 't-3')?.status, 'encerrado');
});

