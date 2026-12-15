import test from 'node:test';
import assert from 'node:assert/strict';
import type { BreakdownItem, User, WorkItem } from '../types/pm';
import {
  EMPTY_BREAKDOWN_ALLOCATION,
  applyBreakdownAllocation,
  collectExternalAllocationOptions,
  formatAllocatedToFilterLabel,
  getAllocatableInternalUsers,
  matchesBreakdownAllocationFilter,
  normalizeExternalAllocationKey,
  resolveBreakdownAllocation,
  summarizeTaskBreakdownAllocations,
} from './breakdownAllocation';

const SAMPLE_USERS: User[] = [
  {
    id: 'u-gestor',
    tenantId: 't-1',
    name: 'Carla Gestora',
    email: 'carla@empresa.com',
    role: 'gestor',
    title: 'Gestora de Projetos',
    status: 'ativo',
    initials: 'CG',
  },
  {
    id: 'u-op',
    tenantId: 't-1',
    name: 'Lucas Operador',
    email: 'lucas@empresa.com',
    role: 'operador',
    title: 'Operador de PMO',
    status: 'ativo',
    initials: 'LO',
  },
  {
    id: 'u-assist',
    tenantId: 't-1',
    name: 'Marina Assistente',
    email: 'marina@empresa.com',
    role: 'assistente',
    title: 'Assistente Operacional',
    status: 'ativo',
    initials: 'MA',
  },
  {
    id: 'u-viewer',
    tenantId: 't-1',
    name: 'Paulo Visualizador',
    email: 'paulo@empresa.com',
    role: 'visualizador',
    title: 'Diretor',
    status: 'ativo',
    initials: 'PV',
  },
  {
    id: 'u-inactive',
    tenantId: 't-1',
    name: 'Ana Inativa',
    email: 'ana@empresa.com',
    role: 'operador',
    title: 'Operadora',
    status: 'inativo',
    initials: 'AI',
  },
];

const USERS_BY_ID: Record<string, User> = Object.fromEntries(
  SAMPLE_USERS.map((u) => [u.id, u])
);

test('getAllocatableInternalUsers returns only active gestor, operador, and assistente users (excluding visualizador and inativo)', () => {
  const eligible = getAllocatableInternalUsers(SAMPLE_USERS);
  assert.deepEqual(
    eligible.map((u) => u.id),
    ['u-gestor', 'u-op', 'u-assist']
  );
  assert.equal(
    eligible.some((u) => u.role === 'visualizador' || u.status === 'inativo'),
    false
  );
});

test('applyBreakdownAllocation and resolveBreakdownAllocation support internal user, external free-text, clamping, and clearing', () => {
  const baseSub: BreakdownItem = {
    id: 'b-1',
    title: 'Aprovação jurídica',
    weight: 40,
    completed: false,
  };

  // Internal allocation
  const internalSub = applyBreakdownAllocation(baseSub, {
    allocatedType: 'internal',
    allocatedUserId: 'u-op',
    allocatedExternalName: 'Ignored External',
  });
  assert.equal(internalSub.allocatedType, 'internal');
  assert.equal(internalSub.allocatedUserId, 'u-op');
  assert.equal(internalSub.allocatedExternalName, null);

  const resolvedInternal = resolveBreakdownAllocation(internalSub, USERS_BY_ID);
  assert.deepEqual(resolvedInternal, {
    kind: 'internal',
    label: 'Lucas Operador',
    initials: 'LO',
    userId: 'u-op',
  });

  // External allocation (trims and clamps to 120 chars)
  const longExternal = `  ${'Fornecedor '.repeat(20)}  `;
  const externalSub = applyBreakdownAllocation(internalSub, {
    allocatedType: 'external',
    allocatedUserId: 'u-op',
    allocatedExternalName: longExternal,
  });
  assert.equal(externalSub.allocatedType, 'external');
  assert.equal(externalSub.allocatedUserId, null);
  assert.equal(externalSub.allocatedExternalName?.length, 120);

  const resolvedExternal = resolveBreakdownAllocation(externalSub, USERS_BY_ID);
  assert.equal(resolvedExternal.kind, 'external');
  assert.equal(resolvedExternal.userId, null);
  assert.equal(resolvedExternal.label.length, 120);

  // Whitespace-only external clears allocation
  const blankExternal = applyBreakdownAllocation(externalSub, {
    allocatedType: 'external',
    allocatedUserId: null,
    allocatedExternalName: '    ',
  });
  assert.equal(blankExternal.allocatedType, null);
  assert.equal(blankExternal.allocatedUserId, null);
  assert.equal(blankExternal.allocatedExternalName, null);
  assert.equal(resolveBreakdownAllocation(blankExternal, USERS_BY_ID).kind, 'none');

  // Explicit clear
  const cleared = applyBreakdownAllocation(internalSub, EMPTY_BREAKDOWN_ALLOCATION);
  assert.equal(cleared.allocatedType, null);
  assert.equal(cleared.allocatedUserId, null);
  assert.equal(cleared.allocatedExternalName, null);
});

test('summarizeTaskBreakdownAllocations prioritizes open assentamentos, deduplicates names, and falls back when all completed', () => {
  const breakdownItems: BreakdownItem[] = [
    {
      id: 'b-done',
      title: 'Levantamento',
      weight: 20,
      completed: true,
      allocatedType: 'external',
      allocatedExternalName: 'Consultoria Concluída',
    },
    {
      id: 'b-open-1',
      title: 'Revisão técnica',
      weight: 30,
      completed: false,
      allocatedType: 'internal',
      allocatedUserId: 'u-op',
    },
    {
      id: 'b-open-2',
      title: 'Validação de campo',
      weight: 25,
      completed: false,
      allocatedType: 'internal',
      allocatedUserId: 'u-op',
    },
    {
      id: 'b-open-3',
      title: 'Assinatura cliente',
      weight: 25,
      completed: false,
      allocatedType: 'external',
      allocatedExternalName: 'Cliente ACME',
    },
  ];

  // Open items exist -> ignores completed item, deduplicates Lucas Operador, extraCount = 1 (Cliente ACME)
  const openSummary = summarizeTaskBreakdownAllocations(breakdownItems, USERS_BY_ID);
  assert.equal(openSummary.primaryLabel, 'Lucas Operador');
  assert.equal(openSummary.extraCount, 1);
  assert.equal(openSummary.entries.length, 3);
  assert.match(openSummary.tooltip, /Revisão técnica: Lucas Operador \(Interno\)/);
  assert.match(openSummary.tooltip, /Assinatura cliente: Cliente ACME \(Externo\)/);
  assert.doesNotMatch(openSummary.tooltip, /Consultoria Concluída/);

  // All completed -> falls back to all items
  const allCompleted = breakdownItems.map((b) => ({ ...b, completed: true }));
  const completedSummary = summarizeTaskBreakdownAllocations(allCompleted, USERS_BY_ID);
  assert.equal(completedSummary.primaryLabel, 'Consultoria Concluída');
  assert.equal(completedSummary.extraCount, 2);
  assert.equal(completedSummary.entries.length, 4);

  // None allocated -> empty summary
  const noneSummary = summarizeTaskBreakdownAllocations(
    [{ id: 'b-empty', title: 'Sem alocação', weight: 100, completed: false }],
    USERS_BY_ID
  );
  assert.equal(noneSummary.primaryLabel, null);
  assert.equal(noneSummary.extraCount, 0);
  assert.equal(noneSummary.entries.length, 0);
  assert.equal(noneSummary.tooltip, '');
});

function makeItem(id: string, overrides: Partial<WorkItem> = {}): WorkItem {
  return {
    id,
    tenantId: 't-1',
    listId: 'list-1',
    projectId: 'proj-1',
    parentId: null,
    itemType: 'tarefa',
    name: `Item ${id}`,
    startDate: null,
    dueDate: null,
    assigneeId: 'u-op',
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

test('matchesBreakdownAllocationFilter and collectExternalAllocationOptions filter by Ninguém, Interno, and Externo', () => {
  const itemNoBreakdown = makeItem('t-no-brk', { breakdownEnabled: false, breakdownItems: [] });
  const itemUnallocatedBrk = makeItem('t-unalloc-brk', {
    breakdownEnabled: true,
    breakdownItems: [{ id: 'b1', title: 'Etapa A', weight: 100, completed: false }],
  });
  const itemInternal = makeItem('t-int', {
    breakdownEnabled: true,
    breakdownItems: [
      {
        id: 'b2',
        title: 'Revisão',
        weight: 100,
        completed: false,
        allocatedType: 'internal',
        allocatedUserId: 'u-assist',
      },
    ],
  });
  const itemExternal = makeItem('t-ext', {
    breakdownEnabled: true,
    breakdownItems: [
      {
        id: 'b3',
        title: 'Aprovação Órgão',
        weight: 50,
        completed: false,
        allocatedType: 'external',
        allocatedExternalName: 'Órgão Regulador',
      },
      {
        id: 'b4',
        title: 'Protocolo',
        weight: 50,
        completed: false,
        allocatedType: 'external',
        allocatedExternalName: 'orgao   regulador',
      },
    ],
  });

  const allItems = [itemNoBreakdown, itemUnallocatedBrk, itemInternal, itemExternal];

  // External options deduplicate accent/case/whitespace variants
  const extOptions = collectExternalAllocationOptions(allItems);
  assert.equal(extOptions.length, 1);
  assert.equal(extOptions[0].key, normalizeExternalAllocationKey('Órgão Regulador'));
  assert.equal(extOptions[0].value, 'external:orgao regulador');
  assert.equal(extOptions[0].label, 'Órgão Regulador');

  // 'all' matches everything
  assert.deepEqual(
    allItems.filter((it) => matchesBreakdownAllocationFilter(it, 'all')).map((it) => it.id),
    ['t-no-brk', 't-unalloc-brk', 't-int', 't-ext']
  );

  // 'none' ("Ninguém") matches items with no allocated assentamentos
  assert.deepEqual(
    allItems.filter((it) => matchesBreakdownAllocationFilter(it, 'none')).map((it) => it.id),
    ['t-no-brk', 't-unalloc-brk']
  );

  // 'internal:<id>' matches only tasks with an assentamento allocated to that internal user
  assert.deepEqual(
    allItems
      .filter((it) => matchesBreakdownAllocationFilter(it, 'internal:u-assist'))
      .map((it) => it.id),
    ['t-int']
  );

  // 'external_any' and 'external:<key>' match external allocations
  assert.deepEqual(
    allItems
      .filter((it) => matchesBreakdownAllocationFilter(it, 'external_any'))
      .map((it) => it.id),
    ['t-ext']
  );
  assert.deepEqual(
    allItems
      .filter((it) => matchesBreakdownAllocationFilter(it, 'external:orgao regulador'))
      .map((it) => it.id),
    ['t-ext']
  );

  // Export label formatting
  assert.equal(formatAllocatedToFilterLabel('all', USERS_BY_ID, allItems), null);
  assert.equal(formatAllocatedToFilterLabel('none', USERS_BY_ID, allItems), 'Ninguém');
  assert.equal(
    formatAllocatedToFilterLabel('internal:u-assist', USERS_BY_ID, allItems),
    'Marina Assistente'
  );
  assert.equal(
    formatAllocatedToFilterLabel('external:orgao regulador', USERS_BY_ID, allItems),
    'Órgão Regulador (Externo)'
  );
});
