import test from 'node:test';
import assert from 'node:assert/strict';
import type { Project, TaskList, Team, WorkItem } from '../types/pm';
import {
  buildUserDigestTasks,
  compactItemsForDigest,
  escapeHtml,
  formatDateBR,
  isDigestScheduleDue,
  isValidSendTime,
  renderDailyDigestEmail,
  summarizeDigestTasks,
} from './dailyDigest';

const sampleTeams: Record<string, Team> = {
  'team-1': {
    id: 'team-1',
    tenantId: 't-1',
    name: 'Engenharia',
    code: 'EN',
    color: '#2563EB',
    memberIds: ['u-ana', 'u-carlos'],
  },
};

const sampleProjects: Record<string, Project> = {
  'proj-1': {
    id: 'proj-1',
    tenantId: 't-1',
    teamId: 'team-1',
    name: 'Implantação ERP',
    description: '',
    memberIds: ['u-ana'],
    createdAt: '2026-11-01',
  },
  'proj-2': {
    id: 'proj-2',
    tenantId: 't-1',
    teamId: 'team-1',
    name: 'Portal Cliente',
    description: '',
    memberIds: ['u-ana'],
    createdAt: '2026-11-01',
  },
};

const sampleLists: Record<string, TaskList> = {
  'list-1': {
    id: 'list-1',
    tenantId: 't-1',
    projectId: 'proj-1',
    name: 'Cronograma Fase 1',
    description: '',
    order: 1,
  },
  'list-2': {
    id: 'list-2',
    tenantId: 't-1',
    projectId: 'proj-2',
    name: 'Backlog',
    description: '',
    order: 1,
  },
};

function makeItem(overrides: Partial<WorkItem>): WorkItem {
  return {
    id: 'item-1',
    tenantId: 't-1',
    listId: 'list-1',
    projectId: 'proj-1',
    parentId: null,
    itemType: 'tarefa',
    name: 'Tarefa Padrão',
    dueDate: '2026-12-05',
    assigneeId: 'u-ana',
    description: '',
    checklist: [],
    priority: 'normal',
    status: 'em_andamento',
    completed: false,
    attachments: [],
    history: [],
    order: 1,
    ...overrides,
  };
}

test('buildUserDigestTasks filters exclusively to assignee, excludes encerrado and completed by default, and sorts overdue first', () => {
  const items: WorkItem[] = [
    makeItem({ id: 'i-later', name: 'Revisar contrato', projectId: 'proj-2', listId: 'list-2', dueDate: '2026-12-10' }),
    makeItem({ id: 'i-overdue', name: 'Aprovar faturamento', projectId: 'proj-1', listId: 'list-1', dueDate: '2026-11-29', priority: 'alta' }),
    makeItem({ id: 'i-today', name: 'Reunião de alinhamento', projectId: 'proj-1', listId: 'list-1', dueDate: '2026-12-02' }),
    makeItem({ id: 'i-nodate', name: 'Organizar pasta', projectId: 'proj-2', listId: 'list-2', dueDate: null, priority: 'urgente' }),
    makeItem({ id: 'i-done', name: 'Concluída', completed: true, status: 'concluido', dueDate: '2026-12-01' }),
    makeItem({ id: 'i-closed', name: 'Encerrada', status: 'encerrado', dueDate: '2026-12-01' }),
    makeItem({ id: 'i-other', name: 'Outro responsável', assigneeId: 'u-carlos', dueDate: '2026-12-01' }),
  ];

  const rows = buildUserDigestTasks({
    items,
    userId: 'u-ana',
    projectsById: sampleProjects,
    listsById: sampleLists,
    teamsById: sampleTeams,
    referenceDateISO: '2026-12-02',
    includeCompleted: false,
    includeNoDueDate: true,
  });

  assert.deepEqual(
    rows.map((r) => r.itemId),
    ['i-overdue', 'i-today', 'i-later', 'i-nodate']
  );
  assert.equal(rows[0].projectName, 'Implantação ERP');
  assert.equal(rows[0].dueDateFormatted, '29/11/2026');
  assert.equal(rows[0].dueUrgency, 'overdue');
  assert.equal(rows[1].dueUrgency, 'today');
  assert.equal(rows[3].dueUrgency, 'none');

  const summary = summarizeDigestTasks(rows);
  assert.equal(summary.total, 4);
  assert.equal(summary.overdue, 1);
  assert.equal(summary.dueToday, 1);
  assert.equal(summary.noDueDate, 1);
});

test('buildUserDigestTasks respects includeNoDueDate=false and includeCompleted=true', () => {
  const items: WorkItem[] = [
    makeItem({ id: 'i-nodate', dueDate: null }),
    makeItem({ id: 'i-done', completed: true, status: 'concluido', dueDate: '2026-12-01' }),
    makeItem({ id: 'i-closed', status: 'encerrado', dueDate: '2026-12-01' }),
  ];

  const rows = buildUserDigestTasks({
    items,
    userId: 'u-ana',
    projectsById: sampleProjects,
    listsById: sampleLists,
    referenceDateISO: '2026-12-02',
    includeCompleted: true,
    includeNoDueDate: false,
  });

  assert.deepEqual(rows.map((r) => r.itemId), ['i-done']);
});

test('renderDailyDigestEmail includes task, project, due date and escapes HTML payloads safely', () => {
  const xssTask = makeItem({
    id: 'i-xss',
    name: '<script>alert("xss")</script> Validar entrega',
    projectId: 'proj-1',
    listId: 'list-1',
    dueDate: '2026-12-02',
  });
  const rows = buildUserDigestTasks({
    items: [xssTask],
    userId: 'u-ana',
    projectsById: sampleProjects,
    listsById: sampleLists,
    teamsById: sampleTeams,
    referenceDateISO: '2026-12-02',
  });

  const payload = renderDailyDigestEmail({
    tenantId: 't-1',
    tenantName: 'Empresa <Teste>',
    profileId: 'u-ana',
    recipientName: 'Ana "Silva"',
    recipientEmail: 'ANA@empresa.com',
    reportDateISO: '2026-12-02',
    tasks: rows,
    appUrl: 'https://ais-pre-example.run.app/?foo=bar',
  });

  assert.equal(payload.recipientEmail, 'ana@empresa.com');
  assert.equal(formatDateBR('2026-12-02'), '02/12/2026');
  assert.equal(payload.htmlBody.includes('<script>'), false);
  assert.ok(payload.htmlBody.includes(escapeHtml('<script>alert("xss")</script> Validar entrega')));
  assert.ok(payload.htmlBody.includes('Implantação ERP'));
  assert.ok(payload.htmlBody.includes('02/12/2026'));
  assert.ok(payload.htmlBody.includes('Vence hoje'));
  assert.ok(payload.textBody.includes('Tarefa: <script>alert("xss")</script> Validar entrega'));
  assert.ok(payload.textBody.includes('Projeto: Implantação ERP'));
  assert.ok(payload.textBody.includes('Vencimento: 02/12/2026'));
});

test('isDigestScheduleDue prevents duplicate daily dispatch and validates HH:mm', () => {
  assert.equal(isValidSendTime('08:00'), true);
  assert.equal(isValidSendTime('24:00'), false);
  assert.equal(isValidSendTime('8:00'), false);

  assert.equal(
    isDigestScheduleDue({
      enabled: true,
      sendTime: '08:00',
      lastSentDate: null,
      currentDateISO: '2026-12-02',
      currentTimeHHMM: '08:05',
    }),
    true
  );

  // Already sent today -> false
  assert.equal(
    isDigestScheduleDue({
      enabled: true,
      sendTime: '08:00',
      lastSentDate: '2026-12-02',
      currentDateISO: '2026-12-02',
      currentTimeHHMM: '09:30',
    }),
    false
  );

  // Before configured time -> false
  assert.equal(
    isDigestScheduleDue({
      enabled: true,
      sendTime: '08:00',
      lastSentDate: '2026-12-01',
      currentDateISO: '2026-12-02',
      currentTimeHHMM: '07:59',
    }),
    false
  );

  // Disabled -> false
  assert.equal(
    isDigestScheduleDue({
      enabled: false,
      sendTime: '08:00',
      lastSentDate: null,
      currentDateISO: '2026-12-02',
      currentTimeHHMM: '10:00',
    }),
    false
  );
});

test('compactItemsForDigest strips heavy attachments/history while preserving digest rows', () => {
  const heavyItems: WorkItem[] = [
    makeItem({
      description: 'X'.repeat(5000),
      checklist: [{ id: 'c1', title: 'Checklist item', completed: false }],
      attachments: [
        {
          id: 'att-1',
          name: 'contrato.pdf',
          fileType: 'application/pdf',
          sizeLabel: '900 KB',
          uploadedAt: '2026-12-01',
          uploadedBy: 'Ana',
          url: `data:application/pdf;base64,${'A'.repeat(20000)}`,
        },
      ],
      history: [
        {
          id: 'h1',
          timestamp: '2026-12-01T10:00:00Z',
          actorId: 'u-ana',
          actorName: 'Ana',
          action: 'Criou',
          detail: 'Detalhes',
        },
      ],
    }),
  ];

  const compacted = compactItemsForDigest(heavyItems);
  assert.equal(compacted.length, 1);
  assert.equal(compacted[0].attachments.length, 0);
  assert.equal(compacted[0].history.length, 0);
  assert.equal(compacted[0].checklist.length, 0);
  assert.equal(compacted[0].description, '');

  const rowsOriginal = buildUserDigestTasks({
    items: heavyItems,
    userId: 'u-ana',
    projectsById: sampleProjects,
    listsById: sampleLists,
    teamsById: sampleTeams,
    referenceDateISO: '2026-12-02',
  });
  const rowsCompacted = buildUserDigestTasks({
    items: compacted,
    userId: 'u-ana',
    projectsById: sampleProjects,
    listsById: sampleLists,
    teamsById: sampleTeams,
    referenceDateISO: '2026-12-02',
  });
  assert.deepEqual(rowsCompacted, rowsOriginal);
});
