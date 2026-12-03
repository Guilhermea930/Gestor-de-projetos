import test from 'node:test';
import assert from 'node:assert/strict';
import type { WorkItem } from '../types/pm';
import {
  applyPendingOverridesToItems,
  createDebouncedItemsPersister,
  type WorkItemDiffUpdate,
} from './debouncedItemPersist';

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

test('createDebouncedItemsPersister coalesces rapid edits on the same item into a single flush', async () => {
  const flushes: {
    tenantId: string;
    updates: WorkItemDiffUpdate[];
    baselineById: Map<string, WorkItem>;
  }[] = [];

  const persister = createDebouncedItemsPersister({
    delayMs: 40,
    maxWaitMs: 300,
    onFlush: (tenantId, updates, baselineById) => {
      flushes.push({ tenantId, updates, baselineById });
    },
  });

  const item0 = makeItem({ id: 'item-1', name: 'Original', description: 'A' });
  const item1 = { ...item0, description: 'AB' };
  const item2 = { ...item1, description: 'ABC', priority: 'alta' as const };

  persister.enqueueDiff('tenant-1', [item0], [item1]);
  persister.enqueueDiff('tenant-1', [item1], [item2]);

  assert.equal(flushes.length, 0);
  assert.equal(persister.getPendingCount('tenant-1'), 1);

  await new Promise((resolve) => setTimeout(resolve, 75));

  assert.equal(flushes.length, 1);
  assert.equal(flushes[0].tenantId, 'tenant-1');
  assert.equal(flushes[0].updates.length, 1);
  assert.equal(flushes[0].updates[0].item.description, 'ABC');
  assert.deepEqual(flushes[0].updates[0].changedKeys.sort(), ['description', 'priority']);
  assert.equal(flushes[0].baselineById.get('item-1')?.description, 'A');
  assert.equal(persister.getPendingCount('tenant-1'), 0);

  persister.dispose();
});

test('createDebouncedItemsPersister skips flush when rapid edits revert back to baseline', async () => {
  let flushCount = 0;
  const persister = createDebouncedItemsPersister({
    delayMs: 30,
    maxWaitMs: 200,
    onFlush: () => {
      flushCount += 1;
    },
  });

  const item0 = makeItem({ id: 'item-1', name: 'Tarefa', completed: false, status: 'pendente' });
  const item1 = { ...item0, completed: true, status: 'concluido' as const };
  const item2 = { ...item1, completed: false, status: 'pendente' as const };

  persister.enqueueDiff('tenant-1', [item0], [item1]);
  persister.enqueueDiff('tenant-1', [item1], [item2]);

  assert.equal(persister.getPendingCount('tenant-1'), 0);

  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(flushCount, 0);
  persister.dispose();
});

test('createDebouncedItemsPersister batches multiple items and protects pending edits from stale server snapshots', async () => {
  const flushes: WorkItemDiffUpdate[][] = [];
  const persister = createDebouncedItemsPersister({
    delayMs: 80,
    maxWaitMs: 300,
    onFlush: (_tenantId, updates) => {
      flushes.push(updates);
    },
  });

  const a0 = makeItem({ id: 'a', name: 'Item A', description: '' });
  const b0 = makeItem({ id: 'b', name: 'Item B', order: 2, description: '' });

  const a1 = { ...a0, description: 'Editado local' };
  const b1 = { ...b0, completed: true, status: 'concluido' as const };

  persister.enqueueDiff('tenant-1', [a0, b0], [a1, b0]);
  persister.enqueueDiff('tenant-1', [a1, b0], [a1, b1]);

  // Simulate stale Firestore snapshot arriving before debounce flush
  const serverSnapshot = [
    { ...a0, description: '' },
    { ...b0, name: 'Item B' },
  ];
  const merged = persister.mergeWithServerSnapshot('tenant-1', serverSnapshot);
  assert.equal(merged[0].description, 'Editado local');
  assert.equal(merged[1].completed, true);

  await persister.flush('tenant-1');
  assert.equal(flushes.length, 1);
  assert.equal(flushes[0].length, 2);
  persister.dispose();
});

test('cancelIds removes deleted items from pending debounced queue before flush', async () => {
  const flushes: WorkItemDiffUpdate[][] = [];
  const persister = createDebouncedItemsPersister({
    delayMs: 30,
    maxWaitMs: 200,
    onFlush: (_tenantId, updates) => {
      flushes.push(updates);
    },
  });

  const a0 = makeItem({ id: 'a', name: 'Item A' });
  const b0 = makeItem({ id: 'b', name: 'Item B', blockedByIds: ['a'] });

  const a1 = { ...a0, name: 'Editado antes de excluir' };
  const b1 = { ...b0, blockedByIds: [] };

  persister.enqueueDiff('tenant-1', [a0, b0], [a1, b0]);
  persister.enqueueDiff('tenant-1', [a1, b0], [a1, b1]);
  persister.cancelIds('tenant-1', ['a']);

  await persister.flush('tenant-1');
  assert.equal(flushes.length, 1);
  assert.equal(flushes[0].length, 1);
  assert.equal(flushes[0][0].item.id, 'b');

  // Verify pure override helper returns server array untouched when maps are empty
  const pristine = applyPendingOverridesToItems([b0]);
  assert.deepEqual(pristine, [b0]);
  persister.dispose();
});
