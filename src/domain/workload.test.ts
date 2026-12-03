import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAssistantRecommendation } from './workload';
import type { User, WorkItem } from '../types/pm';

function makeUser(id: string, name: string, role: User['role']): User {
  return {
    id,
    tenantId: 'tenant-test',
    name,
    initials: name.slice(0, 2).toUpperCase(),
    role,
    title: role,
    email: `${id}@example.com`,
  };
}

function makeItem(
  id: string,
  assigneeId: string | null,
  overrides: Partial<WorkItem> = {}
): WorkItem {
  return {
    id,
    projectId: 'proj-1',
    listId: 'list-1',
    parentId: null,
    itemType: 'tarefa',
    name: `Item ${id}`,
    dueDate: null,
    assigneeId,
    description: '',
    checklist: [],
    priority: 'normal',
    status: 'pendente',
    completed: false,
    attachments: [],
    blockedByIds: [],
    history: [],
    order: 1,
    ...overrides,
  };
}

test('computeAssistantRecommendation picks assistant with fewest open assigned activities', () => {
  const users = [
    makeUser('u-gestor', 'Guilherme', 'gestor'),
    makeUser('u-op', 'Camila', 'operador'),
    makeUser('u-ana', 'Ana', 'assistente'),
    makeUser('u-bruno', 'Bruno', 'assistente'),
    makeUser('u-clara', 'Clara', 'assistente'),
  ];

  const allItems = [
    // Gestor has 0 tasks — must NEVER be picked as suggested assistant
    // Ana has 2 open tasks + 1 completed task
    makeItem('i1', 'u-ana', { status: 'pendente', completed: false }),
    makeItem('i2', 'u-ana', { status: 'em_andamento', completed: false }),
    makeItem('i3', 'u-ana', { status: 'concluido', completed: true }),
    // Bruno has 1 open task + 3 completed/closed tasks
    makeItem('i4', 'u-bruno', { status: 'revisao', completed: false }),
    makeItem('i5', 'u-bruno', { status: 'concluido', completed: true }),
    makeItem('i6', 'u-bruno', { status: 'encerrado', completed: false }),
    // Clara has 3 open tasks
    makeItem('i7', 'u-clara', { status: 'pendente', completed: false }),
    makeItem('i8', 'u-clara', { status: 'pendente', completed: false }),
    makeItem('i9', 'u-clara', { status: 'em_andamento', completed: false }),
  ];

  const rec = computeAssistantRecommendation({ users, allItems });

  assert.equal(rec.suggestedAssistantId, 'u-bruno');
  assert.equal(rec.minActiveCount, 1);
  assert.equal(rec.workloadsByUserId['u-ana'].activeAssignedCount, 2);
  assert.equal(rec.workloadsByUserId['u-bruno'].activeAssignedCount, 1);
  assert.equal(rec.workloadsByUserId['u-clara'].activeAssignedCount, 3);
  assert.deepEqual(
    rec.rankedAssistants.map((r) => r.userId),
    ['u-bruno', 'u-ana', 'u-clara']
  );
});

test('computeAssistantRecommendation resolves ties deterministically by picking 1 assistant', () => {
  const users = [
    makeUser('u-zeca', 'Zeca', 'assistente'),
    makeUser('u-ana', 'Ana', 'assistente'),
    makeUser('u-op', 'Operador', 'operador'),
  ];

  const allItems = [
    makeItem('i1', 'u-zeca', { status: 'pendente', completed: false }),
    makeItem('i2', 'u-ana', { status: 'em_andamento', completed: false }),
  ];

  const rec = computeAssistantRecommendation({ users, allItems });

  assert.ok(
    rec.suggestedAssistantId === 'u-ana' || rec.suggestedAssistantId === 'u-zeca',
    'Must suggest one of the tied assistants'
  );
  assert.equal(rec.suggestedAssistantId, 'u-ana');
  assert.equal(rec.minActiveCount, 1);
});

test('computeAssistantRecommendation returns null when no assistente exists', () => {
  const users = [
    makeUser('u-gestor', 'Guilherme', 'gestor'),
    makeUser('u-op', 'Camila', 'operador'),
  ];
  const rec = computeAssistantRecommendation({ users, allItems: [] });
  assert.equal(rec.suggestedAssistantId, null);
  assert.equal(rec.rankedAssistants.length, 0);
});

test('computeAssistantRecommendation respects progressMap completion overrides', () => {
  const users = [
    makeUser('u-ana', 'Ana', 'assistente'),
    makeUser('u-bruno', 'Bruno', 'assistente'),
  ];
  const allItems = [
    makeItem('e-ana', 'u-ana', { itemType: 'etapa', status: 'em_andamento', completed: false }),
    makeItem('t-bruno', 'u-bruno', { status: 'pendente', completed: false }),
  ];

  const rec = computeAssistantRecommendation({
    users,
    allItems,
    progressMap: {
      'e-ana': { percent: 100, completedUnits: 1, totalUnits: 1, isCompleted: true },
      't-bruno': { percent: 0, completedUnits: 0, totalUnits: 1, isCompleted: false },
    },
  });

  assert.equal(rec.suggestedAssistantId, 'u-ana');
  assert.equal(rec.minActiveCount, 0);
});
