import assert from 'node:assert/strict';
import test from 'node:test';
import type { ListTemplate, TemplateItemBlueprint, WorkItem } from '../types/pm';
import {
  buildDuplicatedTemplateDraft,
  buildUpdatedTemplateRecord,
  cloneTemplateItems,
  convertWorkItemsToTemplateBlueprints,
  getTemplateItemDepth,
  getValidParentOptionsForTemplateItem,
  moveTemplateItem,
  parseTemplateOffsetDays,
  removeTemplateItemCascade,
  sanitizeTemplateDraft,
  updateTemplateItemInList,
} from './templates';

const sampleItems: TemplateItemBlueprint[] = [
  {
    tempId: 'e-1',
    parentTempId: null,
    itemType: 'etapa',
    name: 'Etapa 1: Descoberta',
    priority: 'alta',
    description: '',
    offsetDays: 5,
    checklistTitles: ['Reunião inicial'],
  },
  {
    tempId: 't-1',
    parentTempId: 'e-1',
    itemType: 'tarefa',
    name: 'Mapear requisitos',
    priority: 'normal',
    description: '',
    offsetDays: 3,
    checklistTitles: [],
  },
  {
    tempId: 't-2',
    parentTempId: 't-1',
    itemType: 'tarefa',
    name: 'Validar checklist com cliente',
    priority: 'baixa',
    description: '',
    offsetDays: 4,
    checklistTitles: [],
  },
  {
    tempId: 'm-1',
    parentTempId: 'e-1',
    itemType: 'marco',
    name: 'Aprovação do escopo',
    priority: 'urgente',
    description: '',
    offsetDays: 5,
    checklistTitles: [],
  },
];

test('cloneTemplateItems deep-clones items and checklistTitles without mutating source', () => {
  const cloned = cloneTemplateItems(sampleItems);
  cloned[0].name = 'Alterado';
  cloned[0].checklistTitles.push('Extra');

  assert.equal(sampleItems[0].name, 'Etapa 1: Descoberta');
  assert.deepEqual(sampleItems[0].checklistTitles, ['Reunião inicial']);
});

test('removeTemplateItemCascade removes target and all recursive descendants (children + grandchildren)', () => {
  const remaining = removeTemplateItemCascade(sampleItems, 'e-1');
  assert.equal(remaining.length, 0);

  const withoutT1 = removeTemplateItemCascade(sampleItems, 't-1');
  assert.deepEqual(
    withoutT1.map((i) => i.tempId),
    ['e-1', 'm-1']
  );
});

test('updateTemplateItemInList enforces parent invariants when changing itemType', () => {
  // Converting a tarefa with parent into an etapa clears its parentTempId
  const asEtapa = updateTemplateItemInList(sampleItems, 't-1', { itemType: 'etapa' });
  const t1 = asEtapa.find((i) => i.tempId === 't-1');
  assert.equal(t1?.parentTempId, null);

  // Converting a parent tarefa into a marco detaches its children
  const asMarco = updateTemplateItemInList(sampleItems, 't-1', { itemType: 'marco' });
  const t2 = asMarco.find((i) => i.tempId === 't-2');
  assert.equal(t2?.parentTempId, null);

  // Trying to parent an item under its own descendant is rejected (resets to null)
  const circularAttempt = updateTemplateItemInList(sampleItems, 't-1', { parentTempId: 't-2' });
  assert.equal(circularAttempt.find((i) => i.tempId === 't-1')?.parentTempId, null);
});

test('getValidParentOptionsForTemplateItem excludes self, descendants, and marcos', () => {
  const optionsForT1 = getValidParentOptionsForTemplateItem(sampleItems, 't-1');
  assert.deepEqual(
    optionsForT1.map((i) => i.tempId),
    ['e-1']
  );
});

test('moveTemplateItem reorders items safely within bounds', () => {
  const movedUp = moveTemplateItem(sampleItems, 't-2', 'up');
  assert.deepEqual(
    movedUp.map((i) => i.tempId),
    ['e-1', 't-2', 't-1', 'm-1']
  );

  // Moving first item up is a no-op
  const noopUp = moveTemplateItem(sampleItems, 'e-1', 'up');
  assert.deepEqual(
    noopUp.map((i) => i.tempId),
    ['e-1', 't-1', 't-2', 'm-1']
  );

  // Moving last item down is a no-op
  const noopDown = moveTemplateItem(sampleItems, 'm-1', 'down');
  assert.deepEqual(
    noopDown.map((i) => i.tempId),
    ['e-1', 't-1', 't-2', 'm-1']
  );
});

test('getTemplateItemDepth computes nested depth accurately and guards cycles', () => {
  assert.equal(getTemplateItemDepth(sampleItems, sampleItems[0]), 0);
  assert.equal(getTemplateItemDepth(sampleItems, sampleItems[1]), 1);
  assert.equal(getTemplateItemDepth(sampleItems, sampleItems[2]), 2);
});

test('parseTemplateOffsetDays handles blank, numeric, and out-of-range values', () => {
  assert.equal(parseTemplateOffsetDays(''), null);
  assert.equal(parseTemplateOffsetDays('  12 '), 12);
  assert.equal(parseTemplateOffsetDays('7.9'), 7);
  assert.equal(parseTemplateOffsetDays('99999'), 3650);
  assert.equal(parseTemplateOffsetDays('abc'), null);
});

test('sanitizeTemplateDraft trims, enforces non-empty names, defaults category, and breaks invalid parents', () => {
  const emptyName = sanitizeTemplateDraft({
    name: '   ',
    category: 'TI',
    description: '',
    items: sampleItems,
  });
  assert.equal(emptyName.ok, false);

  const emptyItemName = sanitizeTemplateDraft({
    name: 'Modelo A',
    category: '',
    description: '',
    items: [{ ...sampleItems[0], name: '   ' }],
  });
  assert.equal(emptyItemName.ok, false);

  const valid = sanitizeTemplateDraft({
    name: '  Onboarding Corporativo  ',
    category: '  ',
    description: '  Fluxo padrão  ',
    items: [
      { ...sampleItems[0], parentTempId: 'm-1' }, // etapa must clear parent
      { ...sampleItems[1], parentTempId: 'missing-id' }, // invalid parent cleared
      { ...sampleItems[3], parentTempId: 'e-1' },
    ],
  });

  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.name, 'Onboarding Corporativo');
    assert.equal(valid.data.category, 'Geral');
    assert.equal(valid.data.description, 'Fluxo padrão');
    assert.equal(valid.data.items[0].parentTempId, null);
    assert.equal(valid.data.items[1].parentTempId, null);
    assert.equal(valid.data.items[2].parentTempId, 'e-1');
  }
});

test('buildUpdatedTemplateRecord preserves immutable id, tenantId, and createdBy while updating editable fields', () => {
  const existing: ListTemplate = {
    id: 'tpl-123',
    tenantId: 'tenant-alpha',
    name: 'Modelo Original',
    category: 'Operações',
    description: 'Antiga descrição',
    updatedAt: '2026-11-01',
    createdBy: 'Maria Gestora',
    items: sampleItems,
  };

  const updated = buildUpdatedTemplateRecord(
    existing,
    {
      name: 'Modelo Revisado',
      category: 'Implantação',
      description: 'Nova descrição',
      items: sampleItems.slice(0, 2),
    },
    '2026-12-09'
  );

  assert.equal(updated.id, 'tpl-123');
  assert.equal(updated.tenantId, 'tenant-alpha');
  assert.equal(updated.createdBy, 'Maria Gestora');
  assert.equal(updated.name, 'Modelo Revisado');
  assert.equal(updated.category, 'Implantação');
  assert.equal(updated.description, 'Nova descrição');
  assert.equal(updated.updatedAt, '2026-12-09');
  assert.equal(updated.items.length, 2);
});

test('convertWorkItemsToTemplateBlueprints preserves hierarchy order, remaps parents, checklists, and computes relative offsetDays', () => {
  const workItems: WorkItem[] = [
    {
      id: 'w-child',
      listId: 'l-1',
      projectId: 'p-1',
      parentId: 'w-stage',
      itemType: 'tarefa',
      name: 'Executar homologação',
      startDate: '2026-12-12',
      dueDate: '2026-12-15',
      assigneeId: 'u-1',
      description: 'Validar cenários críticos',
      checklist: [
        { id: 'c1', title: 'Cenário fiscal', completed: true },
        { id: 'c2', title: '  ', completed: false },
      ],
      priority: 'alta',
      status: 'em_andamento',
      completed: false,
      attachments: [],
      history: [],
      order: 1,
    },
    {
      id: 'w-stage',
      listId: 'l-1',
      projectId: 'p-1',
      parentId: null,
      itemType: 'etapa',
      name: 'Etapa de Homologação',
      startDate: '2026-12-10',
      dueDate: '2026-12-18',
      assigneeId: null,
      description: '',
      checklist: [],
      priority: 'normal',
      status: 'pendente',
      completed: false,
      attachments: [],
      history: [],
      order: 0,
    },
    {
      id: 'w-milestone',
      listId: 'l-1',
      projectId: 'p-1',
      parentId: 'w-stage',
      itemType: 'marco',
      name: 'Go-Live Autorizado',
      dueDate: null,
      assigneeId: null,
      description: '',
      checklist: [],
      priority: 'urgente',
      status: 'pendente',
      completed: false,
      attachments: [],
      history: [],
      order: 2,
    },
  ];

  const blueprints = convertWorkItemsToTemplateBlueprints(workItems, '2026-12-09');
  assert.equal(blueprints.length, 3);
  // Parent etapa ordered before child tarefa
  assert.equal(blueprints[0].name, 'Etapa de Homologação');
  assert.equal(blueprints[0].parentTempId, null);
  assert.equal(blueprints[0].offsetDays, 8); // 2026-12-18 minus anchor 2026-12-10

  assert.equal(blueprints[1].name, 'Executar homologação');
  assert.equal(blueprints[1].parentTempId, blueprints[0].tempId);
  assert.equal(blueprints[1].offsetDays, 5); // 2026-12-15 minus anchor 2026-12-10
  assert.deepEqual(blueprints[1].checklistTitles, ['Cenário fiscal']);

  assert.equal(blueprints[2].name, 'Go-Live Autorizado');
  assert.equal(blueprints[2].parentTempId, blueprints[0].tempId);
  assert.equal(blueprints[2].offsetDays, null);
});

test('buildDuplicatedTemplateDraft generates unique copy names and remaps fresh tempIds cleanly', () => {
  const source: ListTemplate = {
    id: 'tpl-1',
    name: 'Implantação Padrão',
    category: 'Operações',
    description: 'Fluxo base',
    updatedAt: '2026-12-01',
    createdBy: 'Maria',
    items: sampleItems,
  };

  const firstCopy = buildDuplicatedTemplateDraft(source, ['Implantação Padrão']);
  assert.equal(firstCopy.name, 'Implantação Padrão (Cópia)');
  assert.equal(firstCopy.items.length, sampleItems.length);
  assert.notEqual(firstCopy.items[0].tempId, sampleItems[0].tempId);
  assert.equal(firstCopy.items[1].parentTempId, firstCopy.items[0].tempId);

  const secondCopy = buildDuplicatedTemplateDraft(source, [
    'Implantação Padrão',
    'Implantação Padrão (Cópia)',
  ]);
  assert.equal(secondCopy.name, 'Implantação Padrão (Cópia 2)');
});

test('updateTemplateItemInList and sanitizeTemplateDraft preserve breakdownTitles on leaf items and clear on etapa/parents', () => {
  const updated = updateTemplateItemInList(sampleItems, 't-2', {
    breakdownTitles: ['Passo A', 'Passo B'],
  });
  assert.deepEqual(updated.find((i) => i.tempId === 't-2')?.breakdownTitles, [
    'Passo A',
    'Passo B',
  ]);

  const convertedToEtapa = updateTemplateItemInList(updated, 't-2', { itemType: 'etapa' });
  assert.equal(convertedToEtapa.find((i) => i.tempId === 't-2')?.breakdownTitles, undefined);

  const sanitized = sanitizeTemplateDraft({
    name: 'Modelo com Assentamentos',
    category: 'Operações',
    description: '',
    items: [
      { ...sampleItems[0], breakdownTitles: ['Ignorar em etapa'] },
      { ...sampleItems[1], breakdownTitles: ['Ignorar em tarefa pai'] },
      { ...sampleItems[2], breakdownTitles: ['Executar', 'Revisar'] },
    ],
  });
  assert.equal(sanitized.ok, true);
  if (sanitized.ok) {
    assert.equal(sanitized.data.items[0].breakdownTitles, undefined);
    assert.equal(sanitized.data.items[1].breakdownTitles, undefined);
    assert.deepEqual(sanitized.data.items[2].breakdownTitles, ['Executar', 'Revisar']);
  }
});
