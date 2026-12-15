import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLUEPRINT_LIMITS,
  makeInviteDocId,
  resolveDocumentAccessUids,
  sanitizeAttachmentsForFirestore,
  sanitizeMemberUids,
  serializePersonalDemand,
  serializeProject,
  serializeProjectPlanning,
  serializeTaskList,
  serializeWorkItem,
} from './payloads';
import type { PersonalDemand, Project, ProjectPlanning, TaskList, WorkItem } from '../types/pm';

test('serializeWorkItem enforces blueprint maxLength, strips blob URLs, and persists safe data URLs', () => {
  const longName = 'X'.repeat(400);
  const longDesc = 'D'.repeat(5000);
  const dataUrl = 'data:text/plain;base64,SGVsbG8=';
  const item: WorkItem = {
    id: 'item_1!',
    tenantId: 'tenant-alpha',
    listId: 'list-1',
    projectId: 'proj-1',
    parentId: null,
    itemType: 'tarefa',
    name: longName,
    startDate: '2026-11-20',
    dueDate: '2026-11-30',
    assigneeId: 'u-operador',
    description: longDesc,
    checklist: [],
    priority: 'alta',
    status: 'em_andamento',
    completed: false,
    attachments: [
      {
        id: 'att-1',
        name: 'doc.pdf',
        fileType: 'PDF',
        sizeLabel: '12 KB',
        uploadedAt: '2026-11-26 10:00',
        uploadedBy: 'Camila',
        url: 'blob:http://localhost:3000/abc',
      },
      {
        id: 'att-2',
        name: 'link.pdf',
        fileType: 'PDF',
        sizeLabel: '10 KB',
        uploadedAt: '2026-11-26 10:00',
        uploadedBy: 'Camila',
        url: 'https://example.com/doc.pdf',
      },
      {
        id: 'att-3',
        name: 'nota.txt',
        fileType: 'TXT',
        sizeLabel: '1 KB',
        uploadedAt: '2026-11-26 10:05',
        uploadedBy: 'Ana',
        url: dataUrl,
      },
    ],
    history: [],
    order: 1,
    blockedByIds: [],
  };

  const out = serializeWorkItem(item, 'tenant-alpha', 'uid-owner', ['uid-1']);
  assert.equal(out.id, 'item_1-');
  assert.equal(out.name.length, BLUEPRINT_LIMITS.WORK_ITEM_NAME_MAX);
  assert.equal(out.description.length, BLUEPRINT_LIMITS.WORK_ITEM_DESC_MAX);
  assert.equal(out.attachments[0].url, undefined);
  assert.equal(out.attachments[1].url, 'https://example.com/doc.pdf');
  assert.equal(out.attachments[2].url, dataUrl);
  assert.deepEqual(out.memberUids, ['uid-owner', 'uid-1']);
});

test('serializeProject maps createdAt to createdDate, serializes associatedUids/responsibleOperatorIds/responsibleUids, and bounds memberUids', () => {
  const project: Project = {
    id: 'proj-1',
    tenantId: 'tenant-alpha',
    teamId: 'team-1',
    name: 'Projeto Teste',
    description: 'Desc',
    memberIds: ['u-1', 'u-2'],
    associatedUids: ['uid-op-1', 'bad uid!'],
    responsibleOperatorIds: ['u-1', 'bad id!'],
    responsibleUids: ['uid-op-1', 'bad uid!'],
    createdAt: '2026-11-25',
  };
  const uids = Array.from({ length: 40 }, (_, i) => `uid-${i}`);
  const out = serializeProject(project, 'owner-uid', uids);
  assert.equal(out.createdDate, '2026-11-25');
  assert.deepEqual(out.associatedUids, ['uid-op-1']);
  assert.deepEqual(out.responsibleOperatorIds, ['u-1', 'bad-id-']);
  assert.deepEqual(out.responsibleUids, ['uid-op-1']);
  assert.equal(out.memberUids.length, BLUEPRINT_LIMITS.MEMBER_UIDS_MAX);
  assert.equal(sanitizeMemberUids(['bad id!', 'good-id']).length, 1);
  assert.equal(sanitizeAttachmentsForFirestore([]).length, 0);
  assert.equal(makeInviteDocId('Camila.Silva@gmail.com'), 'inv_camila_silva_gmail_com');
});

test('serializeTaskList and serializeProjectPlanning preserve versioned flag and new planning sections', () => {
  const unversionedList: TaskList = {
    id: 'list-unv',
    tenantId: 'tenant-alpha',
    projectId: 'proj-1',
    name: 'Rotina Contínua',
    description: '',
    order: 2,
    versioned: false,
  };
  const outList = serializeTaskList(unversionedList, 'owner-uid', ['uid-1']);
  assert.equal(outList.versioned, false);

  const defaultList: TaskList = {
    id: 'list-def',
    tenantId: 'tenant-alpha',
    projectId: 'proj-1',
    name: 'Principal',
    description: '',
    order: 1,
  };
  assert.equal(serializeTaskList(defaultList, 'owner-uid', ['uid-1']).versioned, true);

  const planning: ProjectPlanning = {
    projectId: 'proj-1',
    escopoDeclaracao: 'Escopo',
    escopoEntregaveis: [],
    escopoExclusoes: [],
    pessoas: [],
    premissas: [],
    restricoes: [{ id: 'r1', titulo: 'Restrição A', descricao: 'Orçamento limitado' }],
    riscos: [],
    comunicacao: [
      {
        id: 'c1',
        publico: 'Cliente',
        informacao: 'Status semanal',
        canal: 'Reunião',
        frequencia: 'Semanal',
        responsavel: 'Gestor',
      },
    ],
    qualidade: [
      {
        id: 'q1',
        entrega: 'Entrega 1',
        criterioAceitacao: '0 erros',
        formaAssumir: 'Homologação',
      },
    ],
    relatorios: [],
    reportReminderEnabled: true,
    reportReminderDay: 30,
    reportLastSentMonth: '2026-12',
    reportLastSentAt: '2026-12-01 10:00',
    reportLastSentBy: 'Camila',
  };
  const outPlanning = serializeProjectPlanning(planning, 'tenant-alpha', 'owner-uid', ['uid-1']);
  assert.equal(outPlanning.restricoes.length, 1);
  assert.equal(outPlanning.restricoes[0].titulo, 'Restrição A');
  assert.equal(outPlanning.comunicacao.length, 1);
  assert.equal(outPlanning.comunicacao[0].publico, 'Cliente');
  assert.equal(outPlanning.qualidade.length, 1);
  assert.equal(outPlanning.qualidade[0].entrega, 'Entrega 1');
  assert.equal(outPlanning.reportReminderEnabled, true);
  assert.equal(outPlanning.reportReminderDay, 30);
  assert.equal(outPlanning.reportLastSentMonth, '2026-12');
});

test('serializeWorkItem preserves ownerUid and writer UID even with full member list', () => {
  const manyUids = Array.from({ length: 30 }, (_, i) => `member-${i}`);
  const item: WorkItem = {
    id: 'quick-list-1-1795806459174-abc1',
    tenantId: 'tenant-mwzaepq3-jzic',
    listId: 'list-1',
    projectId: 'proj-1',
    parentId: null,
    itemType: 'tarefa',
    name: 'Nova atividade',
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
  };
  const out = serializeWorkItem(item, 'tenant-mwzaepq3-jzic', 'owner-uid', [
    'writer-uid',
    ...manyUids,
  ]);
  assert.equal(out.ownerUid, 'owner-uid');
  assert.equal(out.tenantId, 'tenant-mwzaepq3-jzic');
  assert.equal(out.memberUids[0], 'owner-uid');
  assert.equal(out.memberUids[1], 'writer-uid');
  assert.equal(out.memberUids.length, BLUEPRINT_LIMITS.MEMBER_UIDS_MAX);
});

test('resolveDocumentAccessUids always includes both target owner and creator in memberUids even when member list exceeds cap', () => {
  const fullList = Array.from({ length: 30 }, (_, i) => `uid-${i}`);
  const resolved = resolveDocumentAccessUids({
    ownerUid: 'target-owner-uid',
    creatorUid: 'creator-gestor-uid',
    memberUids: fullList,
    cachedMemberUids: ['cached-member-uid'],
  });
  assert.equal(resolved.ownerUid, 'target-owner-uid');
  assert.equal(resolved.memberUids.includes('target-owner-uid'), true);
  assert.equal(resolved.memberUids.includes('creator-gestor-uid'), true);
  assert.equal(resolved.memberUids[0], 'target-owner-uid');
  assert.equal(resolved.memberUids[1], 'creator-gestor-uid');
  assert.equal(resolved.memberUids.length, BLUEPRINT_LIMITS.MEMBER_UIDS_MAX);

  const fallbackOwner = resolveDocumentAccessUids({
    ownerUid: 'system',
    creatorUid: 'creator-uid',
    cachedOwnerUid: 'cached-owner-uid',
    memberUids: [],
  });
  assert.equal(fallbackOwner.ownerUid, 'cached-owner-uid');
  assert.deepEqual(fallbackOwner.memberUids, ['cached-owner-uid', 'creator-uid']);
});

test('serializeWorkItem sanitizes timeLogs across running, paused, and finalized sessions', () => {
  const item: WorkItem = {
    id: 'item-tl',
    tenantId: 'tenant-alpha',
    listId: 'list-1',
    projectId: 'proj-1',
    parentId: null,
    itemType: 'tarefa',
    name: 'Com timer',
    dueDate: '2026-12-01',
    assigneeId: 'u-1',
    description: '',
    checklist: [],
    priority: 'normal',
    status: 'em_andamento',
    completed: false,
    attachments: [],
    timeLogs: [
      {
        id: 'tl 1!',
        userId: 'u-1',
        userName: 'Ana',
        accumulatedSeconds: 1850,
        status: 'paused',
        activeStartedAtMs: null,
        startedAt: '2026-11-25 10:00',
        updatedAt: '2026-11-26 09:30',
        endedAt: null,
      },
    ],
    history: [],
    order: 1,
  };
  const out = serializeWorkItem(item, 'tenant-alpha', 'owner-uid', ['uid-1']);
  assert.equal(out.timeLogs.length, 1);
  assert.equal(out.timeLogs[0].id, 'tl-1-');
  assert.equal(out.timeLogs[0].accumulatedSeconds, 1850);
  assert.equal(out.timeLogs[0].status, 'paused');
});

test('serializeWorkItem preserves weight, completedDate, breakdown, and typed dependencies while serializeTaskList preserves listType', () => {
  const item: WorkItem = {
    id: 'item-custom',
    tenantId: 'tenant-alpha',
    listId: 'list-1',
    projectId: 'proj-1',
    parentId: null,
    itemType: 'etapa',
    name: 'Etapa com peso',
    weight: 4,
    startDate: '2026-11-20',
    dueDate: '2026-11-30',
    completedDate: '2026-11-28',
    assigneeId: 'u-1',
    description: '',
    checklist: [],
    breakdownEnabled: true,
    breakdownItems: [
      {
        id: 'b 1',
        title: 'Passo 1',
        weight: 30,
        completed: true,
        allocatedType: 'internal',
        allocatedUserId: 'u-op',
      },
      {
        id: 'b 2',
        title: 'Passo 2',
        weight: 50,
        completed: false,
        allocatedType: 'external',
        allocatedExternalName: '  Fornecedor XPTO  ',
      },
      {
        id: 'b 3',
        title: 'Passo 3',
        weight: 20,
        completed: false,
        allocatedType: 'external',
        allocatedExternalName: '   ',
      },
    ],
    priority: 'normal',
    status: 'em_andamento',
    completed: false,
    attachments: [],
    history: [],
    order: 1,
    dependencies: [{ itemId: 'pred-1', type: 'FF' }],
    blockedByIds: ['pred-1'],
  };

  const out = serializeWorkItem(item, 'tenant-alpha', 'owner-uid', ['uid-1']);
  assert.equal(out.weight, 4);
  assert.equal(out.completedDate, '2026-11-28');
  assert.equal(out.breakdownEnabled, true);
  assert.equal(out.breakdownItems.length, 3);
  assert.equal(out.breakdownItems[0].id, 'b-1');
  assert.equal(out.breakdownItems[0].weight, 30);
  assert.equal(out.breakdownItems[0].allocatedType, 'internal');
  assert.equal(out.breakdownItems[0].allocatedUserId, 'u-op');
  assert.equal('allocatedExternalName' in out.breakdownItems[0], false);
  assert.equal(out.breakdownItems[1].allocatedType, 'external');
  assert.equal(out.breakdownItems[1].allocatedExternalName, 'Fornecedor XPTO');
  assert.equal('allocatedUserId' in out.breakdownItems[1], false);
  assert.equal('allocatedType' in out.breakdownItems[2], false);
  assert.deepEqual(out.dependencies, [{ itemId: 'pred-1', type: 'FF' }]);
  assert.deepEqual(out.blockedByIds, ['pred-1']);

  const extrasList: TaskList = {
    id: 'list-extra',
    tenantId: 'tenant-alpha',
    projectId: 'proj-1',
    name: 'Ações Extras',
    description: '',
    order: 3,
    listType: 'acoes_extras',
  };
  const outList = serializeTaskList(extrasList, 'owner-uid', ['uid-1']);
  assert.equal(outList.listType, 'acoes_extras');
  assert.equal(outList.versioned, false);
});

test('serializePersonalDemand enforces blueprint limits, optional completedDate, and gestorUids', () => {
  const demand: PersonalDemand = {
    id: 'pd 1!',
    tenantId: 'tenant-alpha',
    ownerProfileId: 'u-op',
    ownerUid: 'uid-op',
    ownerName: 'Lucas',
    title: 'A'.repeat(300),
    completed: true,
    completedDate: '2026-12-05',
    order: 3,
    createdAt: '2026-12-04',
  };
  const out = serializePersonalDemand(demand, 'tenant-alpha', ['uid-gestor-1', 'bad uid']);
  assert.equal(out.id, 'pd-1-');
  assert.equal(out.title.length, BLUEPRINT_LIMITS.WORK_ITEM_NAME_MAX);
  assert.equal(out.completed, true);
  assert.equal(out.completedDate, '2026-12-05');
  assert.equal(out.createdDate, '2026-12-04');
  assert.deepEqual(out.gestorUids, ['uid-gestor-1']);
});






