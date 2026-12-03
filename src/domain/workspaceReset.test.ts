import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyTenantWorkspaceState,
  createTenantSubscriptionCoordinator,
} from './workspaceReset';

test('createEmptyTenantWorkspaceState returns fresh empty collections and reset filters', () => {
  const s1 = createEmptyTenantWorkspaceState();
  const s2 = createEmptyTenantWorkspaceState();

  assert.deepEqual(s1.items, []);
  assert.deepEqual(s1.projects, []);
  assert.deepEqual(s1.teams, []);
  assert.deepEqual(s1.lists, []);
  assert.deepEqual(s1.scheduleSnapshots, {});
  assert.deepEqual(s1.sessionInsertedIds, {});
  assert.equal(s1.drawerItemId, null);
  assert.equal(s1.selectedListId, null);
  assert.equal(s1.filters.projectId, 'all');
  assert.notEqual(s1.items, s2.items);
  assert.notEqual(s1.filters, s2.filters);
});

test('createTenantSubscriptionCoordinator resets synchronously before new subscription and invalidates stale sessions', () => {
  const coordinator = createTenantSubscriptionCoordinator();
  const events: string[] = [];

  const sessionA = coordinator.beginSession('tenant-a', () => {
    events.push('reset-for-a');
  });
  events.push('subscribe-a');

  assert.equal(sessionA.isCurrent(), true);
  assert.equal(coordinator.isTenantActive('tenant-a'), true);

  const sessionB = coordinator.beginSession('tenant-b', () => {
    events.push('reset-for-b');
  });
  events.push('subscribe-b');

  assert.deepEqual(events, ['reset-for-a', 'subscribe-a', 'reset-for-b', 'subscribe-b']);
  assert.equal(sessionA.isCurrent(), false);
  assert.equal(sessionB.isCurrent(), true);
  assert.equal(coordinator.isTenantActive('tenant-a'), false);
  assert.equal(coordinator.isTenantActive('tenant-b'), true);

  sessionB.invalidate();
  assert.equal(sessionB.isCurrent(), false);
  assert.equal(coordinator.getCurrentTenantId(), null);
});
