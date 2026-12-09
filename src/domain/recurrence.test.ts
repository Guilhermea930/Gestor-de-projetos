import test from 'node:test';
import assert from 'node:assert/strict';
import type { TaskList, WorkItem } from '../types/pm';
import {
  buildNextRecurringWorkItem,
  canItemUseRecurrence,
  canListUseRecurrence,
  computeNextRecurrenceDateISO,
  shouldSpawnNextRecurringItem,
} from './recurrence';

const cronogramaList: TaskList = {
  id: 'list-crono',
  tenantId: 't1',
  projectId: 'p1',
  name: 'Cronograma Principal',
  description: '',
  order: 1,
  listType: 'cronograma',
  versioned: true,
};

const additionalList: TaskList = {
  id: 'list-add',
  tenantId: 't1',
  projectId: 'p1',
  name: 'Rotinas Operacionais',
  description: '',
  order: 2,
  listType: 'tarefas_adicionais',
  versioned: false,
};

const extraActionsList: TaskList = {
  id: 'list-extra',
  tenantId: 't1',
  projectId: 'p1',
  name: 'Ações Extras',
  description: '',
  order: 3,
  listType: 'acoes_extras',
  versioned: false,
};

function makeTask(overrides: Partial<WorkItem> = {}): WorkItem {
  return {
    id: 'item-1',
    tenantId: 't1',
    listId: 'list-add',
    projectId: 'p1',
    parentId: null,
    itemType: 'tarefa',
    name: 'Revisão semanal de indicadores',
    startDate: '2026-01-29',
    dueDate: '2026-01-31',
    completedDate: null,
    assigneeId: 'u-1',
    description: 'Verificar relatórios de fechamento.',
    checklist: [
      { id: 'c1', title: 'Extrair planilha base', completed: true },
      { id: 'c2', title: 'Validar métricas', completed: true },
    ],
    breakdownEnabled: false,
    breakdownItems: [],
    priority: 'alta',
    status: 'em_andamento',
    completed: false,
    attachments: [
      {
        id: 'att-1',
        name: 'evidencia.pdf',
        fileType: 'PDF',
        sizeLabel: '120 KB',
        uploadedAt: '2026-01-31 10:00',
        uploadedBy: 'Ana',
      },
    ],
    timeLogs: [
      {
        id: 'tl-1',
        userId: 'u-1',
        userName: 'Ana',
        accumulatedSeconds: 1800,
        status: 'finalized',
        activeStartedAtMs: null,
        startedAt: '2026-01-31 09:00',
        updatedAt: '2026-01-31 09:30',
        endedAt: '2026-01-31 09:30',
      },
    ],
    history: [],
    order: 1,
    recurrence: { frequency: 'mensal', occurrenceNumber: 1, lastSpawnedItemId: null },
    ...overrides,
  };
}

test('canListUseRecurrence and canItemUseRecurrence strictly exclude cronograma lists and non-tarefa items', () => {
  assert.equal(canListUseRecurrence(cronogramaList), false);
  assert.equal(canListUseRecurrence(additionalList), true);
  assert.equal(canListUseRecurrence(extraActionsList), true);

  const tarefa = makeTask();
  const etapa = makeTask({ itemType: 'etapa' });
  const marco = makeTask({ itemType: 'marco' });

  assert.equal(canItemUseRecurrence(tarefa, cronogramaList), false);
  assert.equal(canItemUseRecurrence(tarefa, additionalList), true);
  assert.equal(canItemUseRecurrence(tarefa, extraActionsList), true);
  assert.equal(canItemUseRecurrence(etapa, additionalList), false);
  assert.equal(canItemUseRecurrence(marco, additionalList), false);
});

test('computeNextRecurrenceDateISO handles semanal, quinzenal, mensal end-of-month, and leap years', () => {
  assert.equal(computeNextRecurrenceDateISO('2026-03-10', 'semanal'), '2026-03-17');
  assert.equal(computeNextRecurrenceDateISO('2026-03-10', 'quinzenal'), '2026-03-25');
  assert.equal(computeNextRecurrenceDateISO('2026-01-31', 'mensal'), '2026-02-28');
  assert.equal(computeNextRecurrenceDateISO('2028-01-31', 'mensal'), '2028-02-29');
  assert.equal(computeNextRecurrenceDateISO('2026-12-15', 'mensal'), '2027-01-15');
});

test('shouldSpawnNextRecurringItem prevents spawning on cronograma lists and prevents duplicate spawns', () => {
  const task = makeTask();

  assert.equal(
    shouldSpawnNextRecurringItem({ prevItem: task, nextCompleted: true, list: additionalList }),
    true
  );
  assert.equal(
    shouldSpawnNextRecurringItem({ prevItem: task, nextCompleted: true, list: cronogramaList }),
    false
  );
  assert.equal(
    shouldSpawnNextRecurringItem({ prevItem: task, nextCompleted: false, list: additionalList }),
    false
  );

  const alreadySpawned = makeTask({
    recurrence: { frequency: 'mensal', lastSpawnedItemId: 'item-2', occurrenceNumber: 1 },
  });
  assert.equal(
    shouldSpawnNextRecurringItem({
      prevItem: alreadySpawned,
      nextCompleted: true,
      list: additionalList,
    }),
    false
  );
});

test('buildNextRecurringWorkItem resets checklist, shifts dates preserving duration, and clears logs/attachments', () => {
  const source = makeTask();
  const { updatedSourceRecurrence, nextItem } = buildNextRecurringWorkItem({
    sourceItem: source,
    newId: 'item-2',
    order: 2,
    referenceDateISO: '2026-01-31',
    actorId: 'u-1',
    actorName: 'Ana',
    timestamp: '2026-01-31 14:00',
  });

  assert.equal(updatedSourceRecurrence.lastSpawnedItemId, 'item-2');
  assert.equal(nextItem.id, 'item-2');
  assert.equal(nextItem.dueDate, '2026-02-28');
  // Original duration was 2 days (Jan 29 -> Jan 31), so next startDate is Feb 26
  assert.equal(nextItem.startDate, '2026-02-26');
  assert.equal(nextItem.status, 'pendente');
  assert.equal(nextItem.completed, false);
  assert.equal(nextItem.completedDate, null);
  assert.equal(nextItem.attachments.length, 0);
  assert.equal(nextItem.timeLogs?.length, 0);
  assert.equal(nextItem.checklist.length, 2);
  assert.deepEqual(
    nextItem.checklist.map((c) => ({ title: c.title, completed: c.completed })),
    [
      { title: 'Extrair planilha base', completed: false },
      { title: 'Validar métricas', completed: false },
    ]
  );
  assert.equal(nextItem.recurrence?.frequency, 'mensal');
  assert.equal(nextItem.recurrence?.occurrenceNumber, 2);
  assert.equal(nextItem.recurrence?.originItemId, 'item-1');
  assert.equal(nextItem.recurrence?.lastSpawnedItemId, null);
});
