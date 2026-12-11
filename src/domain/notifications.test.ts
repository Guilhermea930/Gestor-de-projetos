import test from 'node:test';
import assert from 'node:assert/strict';
import type { Project, User } from '../types/pm';
import {
  buildAssignmentNotification,
  buildMentionNotifications,
  countUnreadNotifications,
  filterNotificationsByTab,
  isNotificationForUser,
} from './notifications';
import { serializeUserNotification } from '../firebase/payloads';

const ACTOR: User = {
  id: 'u-gestor',
  uid: 'uid-gestor',
  tenantId: 't-1',
  name: 'Guilherme Acosta',
  initials: 'GA',
  role: 'gestor',
  title: 'Gestor',
  email: 'guilherme@example.com',
  status: 'ativo',
};

const RECIPIENT: User = {
  id: 'u-op-1',
  uid: 'uid-op-1',
  tenantId: 't-1',
  name: 'Camila Ferreira',
  initials: 'CF',
  role: 'operador',
  title: 'Operadora',
  email: 'camila@example.com',
  status: 'ativo',
};

const PROJECT: Project = {
  id: 'p-1',
  tenantId: 't-1',
  teamId: 'team-1',
  name: 'Implantação ERP',
  description: '',
  memberIds: ['u-gestor'],
  createdAt: '2026-12-01',
};

test('buildAssignmentNotification skips self-assignment and creates valid assignment alert', () => {
  const selfNotif = buildAssignmentNotification({
    tenantId: 't-1',
    actor: ACTOR,
    actorUid: ACTOR.uid,
    recipient: ACTOR,
    recipientUid: ACTOR.uid,
    item: { id: 'item-1', name: 'Revisar SLA', projectId: 'p-1', listId: 'list-1' },
    project: PROJECT,
    timestamp: '2026-12-11 09:30',
  });
  assert.equal(selfNotif, null);

  const notif = buildAssignmentNotification({
    tenantId: 't-1',
    actor: ACTOR,
    actorUid: ACTOR.uid,
    recipient: RECIPIENT,
    recipientUid: RECIPIENT.uid,
    item: { id: 'item-1', name: 'Revisar SLA', projectId: 'p-1', listId: 'list-1' },
    project: PROJECT,
    timestamp: '2026-12-11 09:30',
    nowMs: 1700000000000,
  });

  assert.ok(notif);
  assert.equal(notif.type, 'assignment');
  assert.equal(notif.recipientProfileId, RECIPIENT.id);
  assert.equal(notif.recipientUid, RECIPIENT.uid);
  assert.equal(notif.read, false);
  assert.match(notif.message, /Revisar SLA/);

  const serialized = serializeUserNotification(notif, 't-1', ACTOR.uid!);
  assert.equal(serialized.type, 'assignment');
  assert.equal(serialized.ownerUid, ACTOR.uid);
  assert.equal(serialized.actorUid, ACTOR.uid);
  assert.equal(serialized.recipientUid, RECIPIENT.uid);
});

test('buildMentionNotifications notifies only newly added @mentions and never self', () => {
  const firstBatch = buildMentionNotifications({
    tenantId: 't-1',
    actor: ACTOR,
    actorUid: ACTOR.uid,
    text: 'Olá @camila.ferreira e @guilherme.acosta, favor conferir.',
    users: [ACTOR, RECIPIENT],
    item: { id: 'item-2', name: 'Aprovar orçamento', projectId: 'p-1', listId: 'list-1' },
    project: PROJECT,
    source: 'description',
    timestamp: '2026-12-11 10:00',
    nowMs: 1700000010000,
  });

  assert.equal(firstBatch.length, 1);
  assert.equal(firstBatch[0].type, 'mention');
  assert.equal(firstBatch[0].recipientProfileId, RECIPIENT.id);
  assert.ok(firstBatch[0].contextSnippet?.includes('@camila.ferreira'));

  // Re-editing description without adding new mentions should NOT re-notify Camila
  const secondBatch = buildMentionNotifications({
    tenantId: 't-1',
    actor: ACTOR,
    actorUid: ACTOR.uid,
    text: 'Olá @camila.ferreira, ajustei o texto.',
    previousText: 'Olá @camila.ferreira e @guilherme.acosta, favor conferir.',
    users: [ACTOR, RECIPIENT],
    item: { id: 'item-2', name: 'Aprovar orçamento', projectId: 'p-1', listId: 'list-1' },
    project: PROJECT,
    source: 'description',
    timestamp: '2026-12-11 10:05',
  });
  assert.equal(secondBatch.length, 0);
});

test('filterNotificationsByTab and countUnreadNotifications separate Atribuições and Menções accurately', () => {
  const n1 = buildAssignmentNotification({
    tenantId: 't-1',
    actor: ACTOR,
    actorUid: ACTOR.uid,
    recipient: RECIPIENT,
    recipientUid: RECIPIENT.uid,
    item: { id: 'item-1', name: 'Task 1', projectId: 'p-1', listId: 'l-1' },
    project: PROJECT,
    timestamp: '2026-12-11 09:00',
    nowMs: 1000,
  })!;
  const [n2] = buildMentionNotifications({
    tenantId: 't-1',
    actor: ACTOR,
    actorUid: ACTOR.uid,
    text: 'Veja @camila.ferreira',
    users: [ACTOR, RECIPIENT],
    item: { id: 'item-2', name: 'Task 2', projectId: 'p-1', listId: 'l-1' },
    project: PROJECT,
    source: 'history',
    timestamp: '2026-12-11 10:00',
    nowMs: 2000,
  });

  const all = [n1, { ...n2, read: true }];
  assert.equal(isNotificationForUser(n1, RECIPIENT, RECIPIENT.uid), true);
  assert.equal(isNotificationForUser(n1, ACTOR, ACTOR.uid), false);

  assert.equal(filterNotificationsByTab(all, 'assignments').length, 1);
  assert.equal(filterNotificationsByTab(all, 'mentions').length, 1);

  const counts = countUnreadNotifications(all);
  assert.deepEqual(counts, { total: 1, assignments: 1, mentions: 0 });
});
