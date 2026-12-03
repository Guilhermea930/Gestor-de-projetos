import test from 'node:test';
import assert from 'node:assert/strict';
import type { WorkItem } from '../types/pm';
import {
  deduplicateWorkItemsPreservingFirst,
  hasAffectedItemCollision,
  validateWorkItemIdUniqueness,
} from './workItemValidation';

function makeItem(overrides: Partial<WorkItem> & { id: string; name: string }): WorkItem {
  return {
    tenantId: 'tenant-1',
    projectId: 'proj-1',
    listId: 'list-1',
    parentId: null,
    itemType: 'tarefa',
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
    ...overrides,
  };
}

test('validateWorkItemIdUniqueness returns valid when all item IDs are unique', () => {
  const items = [
    makeItem({ id: 'item-1', name: 'Primeira tarefa' }),
    makeItem({ id: 'item-2', name: 'Segunda tarefa', order: 2 }),
  ];

  const result = validateWorkItemIdUniqueness(items);
  assert.equal(result.isValid, true);
  assert.equal(result.collisions.length, 0);
  assert.equal(result.uniqueIdsCount, 2);
  assert.equal(result.message, null);
});

test('validateWorkItemIdUniqueness detects exact ID collision between different items', () => {
  const items = [
    makeItem({ id: 'quick-list-1-2', name: 'Conferir contrato', listId: 'list-1' }),
    makeItem({ id: 'item-ok', name: 'Item normal', order: 2 }),
    makeItem({ id: 'quick-list-1-2', name: 'Enviar relatório', listId: 'list-2', order: 3 }),
  ];

  const result = validateWorkItemIdUniqueness(items);
  assert.equal(result.isValid, false);
  assert.equal(result.collisions.length, 1);
  assert.equal(result.collisions[0].collisionKind, 'exact_id');
  assert.equal(result.collisions[0].differsInContent, true);
  assert.equal(result.collisions[0].entries.length, 2);
  assert.equal(hasAffectedItemCollision(result, ['quick-list-1-2']), true);
  assert.equal(hasAffectedItemCollision(result, ['item-ok']), false);
  assert.match(result.message ?? '', /Conferir contrato/);
  assert.match(result.message ?? '', /Enviar relatório/);
});

test('validateWorkItemIdUniqueness detects normalized Firestore document ID collisions', () => {
  const items = [
    makeItem({ id: 'task/10', name: 'Ação A' }),
    makeItem({ id: 'task_10', name: 'Ação B' }),
  ];

  const result = validateWorkItemIdUniqueness(items);
  assert.equal(result.isValid, false);
  assert.equal(result.collisions.length, 1);
  assert.equal(result.collisions[0].collisionKind, 'firestore_doc_id');
  assert.equal(result.collisions[0].normalizedId, 'task_10');
  assert.equal(hasAffectedItemCollision(result, ['task/10']), true);
});

test('validateWorkItemIdUniqueness flags incoming items colliding with existing items', () => {
  const existing = [makeItem({ id: 'item-abc', name: 'Existente' })];
  const incoming = [makeItem({ id: 'item-abc', name: 'Novo item duplicado' })];

  const result = validateWorkItemIdUniqueness(existing, incoming);
  assert.equal(result.isValid, false);
  assert.equal(result.collisions[0].entries.length, 2);
  assert.equal(hasAffectedItemCollision(result, ['item-abc']), true);
});

test('validateWorkItemIdUniqueness detects empty IDs and deduplicateWorkItemsPreservingFirst removes duplicates', () => {
  const items = [
    makeItem({ id: 'item-1', name: 'Primeiro' }),
    makeItem({ id: 'item-1', name: 'Duplicado' }),
    makeItem({ id: '   ', name: 'Sem ID' }),
  ];

  const result = validateWorkItemIdUniqueness(items);
  assert.equal(result.isValid, false);
  assert.equal(result.collisions.length, 2);

  const deduped = deduplicateWorkItemsPreservingFirst(items);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].name, 'Primeiro');
});
