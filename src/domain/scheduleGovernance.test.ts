import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cancelScheduleModification,
  cloneProjectItemsSnapshot,
  createInitialScheduleGovernance,
  finalizeScheduleGovernance,
  restoreProjectItemsFromSnapshot,
  saveModifiedSchedule,
  startScheduleModification,
  summarizeScheduleChanges,
} from './scheduleGovernance';
import {
  canAddManualHistory,
  canCreateItems,
  canCreateItemsInList,
  canDeleteItems,
  canEditOperationalFields,
  canEditScheduleStructure,
  canManageDependencies,
  canViewFullPlanning,
  canViewOverview,
  getAllowedItemTypesForList,
  getListType,
  isListIncludedInReports,
  isListVersioned,
} from './permissions';
import { INITIAL_ITEMS, INITIAL_USERS } from '../data/seed';

const gestor = INITIAL_USERS.find((u) => u.role === 'gestor')!;
const operador = INITIAL_USERS.find((u) => u.role === 'operador')!;
const visualizador = INITIAL_USERS.find((u) => u.role === 'visualizador')!;
const assistente = INITIAL_USERS.find((u) => u.role === 'assistente')!;

test('gestor and operador manage dependencies and schedule structure, while non-versioned lists bypass em_vigor lock', () => {
  assert.equal(canManageDependencies('gestor', 'em_planejamento'), true);
  assert.equal(canManageDependencies('gestor', 'em_vigor'), false);
  assert.equal(canManageDependencies('gestor', 'em_vigor', false), true);
  assert.equal(canManageDependencies('gestor', 'modificando'), true);

  assert.equal(canManageDependencies('operador', 'em_planejamento'), true);
  assert.equal(canManageDependencies('operador', 'em_vigor', true), false);
  assert.equal(canManageDependencies('operador', 'em_vigor', false), true);
  assert.equal(canManageDependencies('assistente', 'em_planejamento'), false);
  assert.equal(canManageDependencies('visualizador', 'em_planejamento'), false);

  assert.equal(canEditScheduleStructure('operador', 'em_planejamento'), true);
  assert.equal(canDeleteItems('operador', 'em_planejamento'), true);
  assert.equal(canDeleteItems('gestor', 'em_vigor', true), false);
  assert.equal(canDeleteItems('gestor', 'em_vigor', false), true);
  assert.equal(canDeleteItems('gestor', 'modificando'), true);

  // Inserting new activities allowed for gestor and operador even when schedule is em_vigor
  assert.equal(canCreateItems('gestor'), true);
  assert.equal(canCreateItems('operador'), true);
  assert.equal(canCreateItems('assistente'), false);
  assert.equal(canCreateItems('visualizador'), false);
});

test('schedule lifecycle transitions from em_planejamento -> em_vigor -> modificando -> em_vigor with required reason', () => {
  const projectId = 'proj-neoconsig';
  let gov = createInitialScheduleGovernance(projectId);
  assert.equal(gov.status, 'em_planejamento');
  assert.equal(gov.version, 0);

  gov = finalizeScheduleGovernance(gov, gestor, '2026-11-26 09:00');
  assert.equal(gov.status, 'em_vigor');
  assert.equal(gov.version, 1);
  assert.equal(gov.revisions.length, 1);
  assert.equal(gov.revisions[0].action, 'finalizado');

  gov = startScheduleModification(gov);
  assert.equal(gov.status, 'modificando');

  const snapshot = cloneProjectItemsSnapshot(INITIAL_ITEMS, projectId);
  const edited = INITIAL_ITEMS.map((it) =>
    it.id === 't-3' ? { ...it, dueDate: '2026-12-10' } : it
  );
  const afterProjectItems = edited.filter((i) => i.projectId === projectId);

  assert.throws(() =>
    saveModifiedSchedule({
      governance: gov,
      actor: gestor,
      reason: '   ',
      timestamp: '2026-11-26 09:10',
      beforeItems: snapshot,
      afterItems: afterProjectItems,
    })
  );

  gov = saveModifiedSchedule({
    governance: gov,
    actor: gestor,
    reason: 'Ajuste solicitado pelo DPO',
    timestamp: '2026-11-26 09:12',
    beforeItems: snapshot,
    afterItems: afterProjectItems,
  });

  assert.equal(gov.status, 'em_vigor');
  assert.equal(gov.version, 2);
  assert.equal(gov.revisions[0].action, 'modificado');
  assert.equal(gov.revisions[0].reason, 'Ajuste solicitado pelo DPO');
  assert.ok(gov.revisions[0].changesSummary.includes('Prazo alterado'));
});

test('canceling schedule modification restores the baseline snapshot', () => {
  const projectId = 'proj-neoconsig';
  const snapshot = cloneProjectItemsSnapshot(INITIAL_ITEMS, projectId);
  const modified = INITIAL_ITEMS.map((it) =>
    it.id === 't-3' ? { ...it, dueDate: '2026-12-28', name: 'Nome temporário' } : it
  );

  const restored = restoreProjectItemsFromSnapshot(modified, projectId, snapshot);
  const t3 = restored.find((i) => i.id === 't-3')!;
  assert.equal(t3.dueDate, '2026-11-29');
  assert.equal(t3.name, 'Revisão de fluxos com terceiros');

  const summary = summarizeScheduleChanges(snapshot, snapshot);
  assert.ok(summary.includes('sem alterações'));

  const gov = cancelScheduleModification({
    ...createInitialScheduleGovernance(projectId),
    status: 'modificando',
  });
  assert.equal(gov.status, 'em_vigor');
});

test('manual history entry allowed for everyone except visualizador', () => {
  const assistenteTask = INITIAL_ITEMS.find((i) => i.id === 't-2')!;
  const operadorTask = INITIAL_ITEMS.find((i) => i.id === 't-1')!;

  assert.equal(canAddManualHistory('gestor', operadorTask, gestor.id), true);
  assert.equal(canAddManualHistory('operador', assistenteTask, operador.id), true);
  assert.equal(canAddManualHistory('assistente', assistenteTask, assistente.id), true);
  assert.equal(canAddManualHistory('assistente', operadorTask, assistente.id), false);
  assert.equal(canAddManualHistory('visualizador', operadorTask, visualizador.id), false);
  assert.equal(canEditOperationalFields('visualizador', operadorTask, visualizador.id), false);
});

test('assistente cannot view overview or full planning', () => {
  assert.equal(canViewOverview('assistente'), false);
  assert.equal(canViewFullPlanning('assistente'), false);

  assert.equal(canViewOverview('gestor'), true);
  assert.equal(canViewOverview('operador'), true);
  assert.equal(canViewOverview('visualizador'), true);
});

test('3 list types control versioning, closed cronograma creation lock, report inclusion, and allowed item types', () => {
  const cronogramaList = { listType: 'cronograma' as const, versioned: true };
  const additionalList = { listType: 'tarefas_adicionais' as const, versioned: false };
  const extrasList = { listType: 'acoes_extras' as const, versioned: false };

  assert.equal(getListType(cronogramaList), 'cronograma');
  assert.equal(isListVersioned(cronogramaList), true);
  assert.equal(isListIncludedInReports(cronogramaList), true);
  assert.deepEqual(getAllowedItemTypesForList(cronogramaList), ['etapa', 'tarefa', 'marco']);
  assert.equal(canCreateItemsInList('gestor', 'em_planejamento', cronogramaList), true);
  assert.equal(canCreateItemsInList('gestor', 'em_vigor', cronogramaList), false);
  assert.equal(canCreateItemsInList('operador', 'em_vigor', cronogramaList), false);
  assert.equal(canCreateItemsInList('gestor', 'modificando', cronogramaList), true);

  assert.equal(getListType(additionalList), 'tarefas_adicionais');
  assert.equal(isListVersioned(additionalList), false);
  assert.equal(isListIncludedInReports(additionalList), true);
  assert.deepEqual(getAllowedItemTypesForList(additionalList), ['etapa', 'tarefa', 'marco']);
  assert.equal(canCreateItemsInList('operador', 'em_vigor', additionalList), true);

  assert.equal(getListType(extrasList), 'acoes_extras');
  assert.equal(isListVersioned(extrasList), false);
  assert.equal(isListIncludedInReports(extrasList), false);
  assert.deepEqual(getAllowedItemTypesForList(extrasList), ['tarefa']);
  assert.equal(canCreateItemsInList('gestor', 'em_vigor', extrasList), true);
  assert.equal(canCreateItemsInList('assistente', 'em_vigor', extrasList), false);
});

