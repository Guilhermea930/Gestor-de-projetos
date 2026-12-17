import test from 'node:test';
import assert from 'node:assert/strict';
import type { Project, User, WorkItem } from '../types/pm';
import {
  collectWorkItemMentions,
  detectActiveMentionQuery,
  extractMentionedUsers,
  filterMentionCandidates,
  findLatestMentionContext,
  getUserMentionHandle,
  insertMentionAtCursor,
  isUserMentionedInItem,
  tokenizeTextWithMentions,
} from './mentions';
import {
  canAddComment,
  getMentionedItemsForUser,
  isProjectVisibleToUser,
} from './permissions';

const USERS: User[] = [
  {
    id: 'u-gestor',
    uid: 'uid-gestor',
    tenantId: 't-1',
    name: 'Guilherme Acosta',
    initials: 'GA',
    role: 'gestor',
    title: 'Gestor',
    email: 'guilherme@example.com',
    status: 'ativo',
  },
  {
    id: 'u-op-1',
    uid: 'uid-op-1',
    tenantId: 't-1',
    name: 'Camila Ferreira',
    initials: 'CF',
    role: 'operador',
    title: 'Operadora',
    email: 'camila@example.com',
    status: 'ativo',
  },
  {
    id: 'u-op-2',
    uid: 'uid-op-2',
    tenantId: 't-1',
    name: 'João Pedro Silva',
    initials: 'JP',
    role: 'operador',
    title: 'Analista',
    email: 'joao@example.com',
    status: 'ativo',
  },
  {
    id: 'u-assist',
    uid: 'uid-assist',
    tenantId: 't-1',
    name: 'Marina Souza',
    initials: 'MS',
    role: 'assistente',
    title: 'Assistente',
    email: 'marina@example.com',
    status: 'ativo',
  },
  {
    id: 'u-inativo',
    uid: 'uid-inativo',
    tenantId: 't-1',
    name: 'Carlos Inativo',
    initials: 'CI',
    role: 'operador',
    title: 'Ex-membro',
    email: 'carlos@example.com',
    status: 'inativo',
  },
];

test('getUserMentionHandle generates accent-free dot-separated handle and disambiguates duplicates', () => {
  assert.equal(getUserMentionHandle(USERS[1], USERS), 'camila.ferreira');
  assert.equal(getUserMentionHandle(USERS[2], USERS), 'joao.pedro.silva');

  const duplicateUsers: User[] = [
    ...USERS,
    {
      ...USERS[1],
      id: 'u-op-dup',
      uid: 'uid-op-dup',
      name: 'Camila Ferreira',
    },
  ];
  assert.equal(getUserMentionHandle(duplicateUsers[1], duplicateUsers), 'camila.ferreira');
  assert.equal(getUserMentionHandle(duplicateUsers[5], duplicateUsers), 'camila.ferreira.2');
});

test('detectActiveMentionQuery and insertMentionAtCursor handle @ autocomplete cleanly', () => {
  const q1 = detectActiveMentionQuery('Oi @cam', 7);
  assert.deepEqual(q1, { startIndex: 3, endIndex: 7, query: 'cam' });

  const q2 = detectActiveMentionQuery('email@domain.com', 16);
  assert.equal(q2, null);

  const candidates = filterMentionCandidates(USERS, 'cam');
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].id, 'u-op-1');

  const inserted = insertMentionAtCursor('Oi @cam favor revisar', 7, USERS[1], USERS);
  assert.equal(inserted.nextText, 'Oi @camila.ferreira  favor revisar');
  assert.equal(inserted.handle, 'camila.ferreira');
});

test('extractMentionedUsers parses @handles and unambiguous @firstname while ignoring inactive users', () => {
  const text = 'Por favor @camila.ferreira e @marina, validem com @carlos.inativo.';
  const mentioned = extractMentionedUsers(text, USERS);
  assert.deepEqual(
    mentioned.map((u) => u.id),
    ['u-op-1', 'u-assist']
  );
});

test('collectWorkItemMentions aggregates ONLY comment mentions and ignores description/history', () => {
  const item: Pick<
    WorkItem,
    'description' | 'history' | 'comments' | 'mentionedProfileIds' | 'mentionedUids'
  > = {
    description: 'Texto na descrição com @marina não deve gerar menção.',
    history: [
      {
        id: 'h-1',
        timestamp: '2026-12-11 10:00',
        actorId: 'u-gestor',
        actorName: 'Guilherme Acosta',
        action: 'Movimentação',
        detail: 'Registro no histórico com @guilherme.acosta não deve gerar menção.',
      },
    ],
    comments: [
      {
        id: 'c-1',
        timestamp: '2026-12-11 10:05',
        actorId: 'u-gestor',
        actorName: 'Guilherme Acosta',
        text: 'Apoio de @camila.ferreira e @joao.pedro.silva neste ponto.',
      },
    ],
    mentionedProfileIds: [],
    mentionedUids: [],
  };

  const aggregated = collectWorkItemMentions(item, USERS);
  assert.deepEqual(aggregated.mentionedProfileIds.sort(), ['u-op-1', 'u-op-2']);
  assert.deepEqual(aggregated.mentionedUids.sort(), ['uid-op-1', 'uid-op-2']);
});

test('cross-project mention visibility via comments surfaces activity in Menções tab even without project access', () => {
  const secretProject: Project = {
    id: 'p-secret',
    tenantId: 't-1',
    teamId: 'team-1',
    name: 'Projeto Confidencial',
    description: '',
    memberIds: ['u-gestor'], // u-op-2 is NOT a member!
    createdAt: '2026-12-01',
  };
  const projectsById = { [secretProject.id]: secretProject };

  const item: WorkItem = {
    id: 'item-1',
    tenantId: 't-1',
    listId: 'list-1',
    projectId: secretProject.id,
    parentId: null,
    itemType: 'tarefa',
    name: 'Auditoria de segurança',
    dueDate: '2026-12-20',
    assigneeId: 'u-gestor',
    description: '',
    checklist: [],
    priority: 'alta',
    status: 'em_andamento',
    completed: false,
    attachments: [],
    history: [],
    comments: [
      {
        id: 'c-1',
        timestamp: '2026-12-11 11:00',
        actorId: 'u-gestor',
        actorName: 'Guilherme Acosta',
        text: 'Precisamos do parecer de @joao.pedro.silva.',
      },
    ],
    order: 1,
    mentionedProfileIds: ['u-op-2'],
    mentionedUids: ['uid-op-2'],
  };

  const joao = USERS[2];
  assert.equal(isProjectVisibleToUser(secretProject, joao), false);
  assert.equal(isUserMentionedInItem(item, joao, USERS), true);

  const mentionedList = getMentionedItemsForUser(
    [item],
    joao,
    projectsById,
    (it, u) => isUserMentionedInItem(it, u, USERS)
  );
  assert.equal(mentionedList.length, 1);
  assert.equal(mentionedList[0].id, 'item-1');

  // Mentioned operational user can reply in comments, while visualizador still cannot
  assert.equal(canAddComment('operador', item, joao.id, secretProject), true);
  assert.equal(canAddComment('visualizador', item, 'u-viewer', secretProject), false);

  const preview = findLatestMentionContext(item, joao, USERS);
  assert.ok(preview);
  assert.equal(preview.source, 'comment');
});

test('tokenizeTextWithMentions highlights valid mentions safely without HTML injection', () => {
  const segments = tokenizeTextWithMentions('Oi @camila.ferreira, confira <script>!', USERS);
  assert.equal(segments.length, 3);
  assert.equal(segments[0].text, 'Oi ');
  assert.equal(segments[0].isMention, false);
  assert.equal(segments[1].text, '@camila.ferreira');
  assert.equal(segments[1].isMention, true);
  assert.equal(segments[1].user?.id, 'u-op-1');
  assert.equal(segments[2].text, ', confira <script>!');
  assert.equal(segments[2].isMention, false);
});
