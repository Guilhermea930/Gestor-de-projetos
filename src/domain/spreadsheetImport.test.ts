import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPREADSHEET_MOLDE_HEADERS,
  SPREADSHEET_TEMPLATE_SAMPLE_ROWS,
  buildWorkItemsFromSpreadsheetImport,
  parseCsvTextToRows,
  parseSpreadsheetRowsToBlueprints,
} from './spreadsheetImport';
import {
  computeBreakdownWeightSummary,
  distributeEqualBreakdownWeights,
} from './hierarchy';

function sampleRowsAsObjects(): Record<string, unknown>[] {
  return SPREADSHEET_TEMPLATE_SAMPLE_ROWS.map((row) => {
    const obj: Record<string, unknown> = {};
    SPREADSHEET_MOLDE_HEADERS.forEach((h, i) => {
      obj[h] = row[i];
    });
    return obj;
  });
}

test('official sample rows parse cleanly into hierarchical blueprints and equal-weight assentamentos', () => {
  assert.equal(SPREADSHEET_MOLDE_HEADERS[7], 'ASSENTAMENTOS');

  const result = parseSpreadsheetRowsToBlueprints(sampleRowsAsObjects(), {
    mode: 'template',
    referenceDateISO: '2026-12-09',
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.equal(result.summary.total, 4);
  assert.equal(result.summary.etapas, 1);
  assert.equal(result.summary.tarefas, 2);
  assert.equal(result.summary.marcos, 1);
  assert.equal(result.summary.breakdowns, 5);
  assert.equal(result.summary.checklists, 0);

  const [etapa, t1, t2, marco] = result.items;
  assert.equal(etapa.itemType, 'etapa');
  assert.equal(etapa.parentTempId, null);
  assert.equal(t1.parentTempId, etapa.tempId);
  assert.equal(t2.parentTempId, etapa.tempId);
  assert.equal(marco.itemType, 'marco');
  assert.equal(marco.parentTempId, etapa.tempId);
  assert.deepEqual(t1.breakdownTitles, ['Confirmar pauta', 'Enviar convite', 'Registrar ata']);
  assert.deepEqual(t2.breakdownTitles, ['Revisar anexos', 'Conferir aprovações']);
  assert.deepEqual(t1.checklistTitles, []);

  const workItems = buildWorkItemsFromSpreadsheetImport({
    items: result.items,
    explicitDueDatesByTempId: result.explicitDueDatesByTempId,
    tenantId: 't1',
    projectId: 'p1',
    listId: 'list-1',
    referenceDateISO: '2026-12-09',
    actorId: 'u1',
    actorName: 'Gestor',
    timestamp: '2026-12-09 10:00',
    idPrefix: 'imp-test',
  });

  assert.equal(workItems.length, 4);
  assert.equal(workItems[0].dueDate, '2026-12-16'); // +7d
  assert.equal(workItems[0].breakdownEnabled, false);
  assert.equal(workItems[1].parentId, workItems[0].id);
  assert.equal(workItems[1].breakdownEnabled, true);
  assert.equal(workItems[1].breakdownItems?.length, 3);
  assert.deepEqual(
    workItems[1].breakdownItems?.map((b) => b.weight),
    [33.33, 33.33, 33.34]
  );
  assert.equal(
    computeBreakdownWeightSummary({
      breakdownEnabled: workItems[1].breakdownEnabled,
      breakdownItems: workItems[1].breakdownItems,
    }).isValid100,
    true
  );
  assert.equal(workItems[1].breakdownItems?.[0].completed, false);
  assert.equal(workItems[2].breakdownEnabled, true);
  assert.deepEqual(
    workItems[2].breakdownItems?.map((b) => b.weight),
    [50, 50]
  );
});

test('distributeEqualBreakdownWeights always sums to exactly 100 for 1..50 items', () => {
  for (let n = 1; n <= 50; n += 1) {
    const weights = distributeEqualBreakdownWeights(n);
    assert.equal(weights.length, n);
    assert.ok(weights.every((w) => w > 0));
    const summary = computeBreakdownWeightSummary({
      breakdownEnabled: true,
      breakdownItems: weights.map((weight, idx) => ({
        id: `b-${idx}`,
        title: `Item ${idx}`,
        weight,
        completed: false,
      })),
    });
    assert.equal(summary.totalWeight, 100, `failed sum for n=${n}: ${summary.totalWeight}`);
    assert.equal(summary.isValid100, true, `invalid 100 for n=${n}`);
  }
});

test('ignores ASSENTAMENTOS on Etapa or parent Tarefa with warnings while keeping leaf Tarefa breakdowns', () => {
  const rows = [
    {
      ID: '1',
      ID_PAI: '',
      TIPO: 'Etapa',
      NOME: 'Etapa Raiz',
      PRIORIDADE: 'Alta',
      PRAZO_DIAS_OU_DATA: '10',
      DESCRICAO: '',
      ASSENTAMENTOS: 'A, B',
    },
    {
      ID: '2',
      ID_PAI: '1',
      TIPO: 'Tarefa',
      NOME: 'Tarefa Pai',
      PRIORIDADE: 'Normal',
      PRAZO_DIAS_OU_DATA: '5',
      DESCRICAO: '',
      ASSENTAMENTOS: 'X, Y',
    },
    {
      ID: '3',
      ID_PAI: '2',
      TIPO: 'Tarefa',
      NOME: 'Subtarefa Folha',
      PRIORIDADE: 'Normal',
      PRAZO_DIAS_OU_DATA: '4',
      DESCRICAO: '',
      ASSENTAMENTOS: 'Passo 1, Passo 2, Passo 3, Passo 4',
    },
  ];

  const res = parseSpreadsheetRowsToBlueprints(rows, {
    mode: 'template',
    referenceDateISO: '2026-12-09',
  });

  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.warnings.length, 2);
  assert.equal(res.items[0].breakdownTitles, undefined);
  assert.equal(res.items[1].breakdownTitles, undefined);
  assert.deepEqual(res.items[2].breakdownTitles, ['Passo 1', 'Passo 2', 'Passo 3', 'Passo 4']);
  assert.equal(res.summary.breakdowns, 4);
});

test('strict molde validation rejects arbitrary spreadsheets with mismatched columns', () => {
  const badRows = [{ ColunaA: 'Algo', ColunaB: 'Outro', Valor: 100 }];
  const result = parseSpreadsheetRowsToBlueprints(badRows, {
    mode: 'list',
    listType: 'cronograma',
    referenceDateISO: '2026-12-09',
  });

  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.errors[0], /Planilha Molde oficial/);
});

test('acoes_extras list mode strictly rejects Etapa and Marco rows', () => {
  const result = parseSpreadsheetRowsToBlueprints(sampleRowsAsObjects(), {
    mode: 'list',
    listType: 'acoes_extras',
    referenceDateISO: '2026-12-09',
  });

  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.ok(result.errors.some((e) => e.includes('Ações extras')));
});

test('supports explicit ISO and DD/MM/YYYY dates, legacy CHECKLIST column, and rejects Marco as parent', () => {
  const withDates = [
    {
      ID: '1',
      ID_PAI: '',
      TIPO: 'Tarefa',
      NOME: 'Entrega ISO',
      PRIORIDADE: 'Alta',
      PRAZO_DIAS_OU_DATA: '2026-12-20',
      DESCRICAO: '',
      CHECKLIST: '',
    },
    {
      ID: '2',
      ID_PAI: '1',
      TIPO: 'Tarefa',
      NOME: 'Entrega BR',
      PRIORIDADE: 'Urgente',
      PRAZO_DIAS_OU_DATA: '25/12/2026',
      DESCRICAO: '',
      CHECKLIST: 'Checar item',
    },
  ];
  const okRes = parseSpreadsheetRowsToBlueprints(withDates, {
    mode: 'list',
    listType: 'tarefas_adicionais',
    referenceDateISO: '2026-12-09',
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.explicitDueDatesByTempId[okRes.items[0].tempId], '2026-12-20');
    assert.equal(okRes.explicitDueDatesByTempId[okRes.items[1].tempId], '2026-12-25');
    assert.equal(okRes.items[0].offsetDays, 11);
    assert.deepEqual(okRes.items[1].checklistTitles, ['Checar item']);
  }

  const marcoParent = [
    {
      ID: '1',
      ID_PAI: '',
      TIPO: 'Marco',
      NOME: 'Marco Zero',
      PRIORIDADE: 'Normal',
      PRAZO_DIAS_OU_DATA: '5',
      DESCRICAO: '',
      ASSENTAMENTOS: '',
    },
    {
      ID: '2',
      ID_PAI: '1',
      TIPO: 'Tarefa',
      NOME: 'Filha inválida',
      PRIORIDADE: 'Normal',
      PRAZO_DIAS_OU_DATA: '6',
      DESCRICAO: '',
      ASSENTAMENTOS: '',
    },
  ];
  const errRes = parseSpreadsheetRowsToBlueprints(marcoParent, {
    mode: 'template',
    referenceDateISO: '2026-12-09',
  });
  assert.equal(errRes.ok, false);
  if (!errRes.ok) {
    assert.ok(errRes.errors.some((e) => e.includes('Marco')));
  }
});

test('parseCsvTextToRows handles UTF-8 BOM, semicolon delimiter, and comma-heavy ASSENTAMENTOS', () => {
  const csv = [
    '\uFEFFID;ID_PAI;TIPO;NOME;PRIORIDADE;PRAZO_DIAS_OU_DATA;DESCRICAO;ASSENTAMENTOS',
    '1;;Etapa;Fase 1;Alta;10;Etapa inicial;',
    '2;1;Tarefa;Implantação completa;Alta;5;Descrição, com, várias, vírgulas;A1, A2, A3, A4, A5, A6, A7, A8, A9, A10',
    '3;1;Marco;Entrega final;Urgente;10;;Validar termo, Assinar aceite',
  ].join('\r\n');

  const rows = parseCsvTextToRows(csv);
  const res = parseSpreadsheetRowsToBlueprints(rows, {
    mode: 'template',
    referenceDateISO: '2026-12-09',
  });

  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.summary.etapas, 1);
  assert.equal(res.summary.tarefas, 1);
  assert.equal(res.summary.marcos, 1);
  assert.equal(res.summary.breakdowns, 12);
  assert.equal(res.items[1].breakdownTitles?.length, 10);
  assert.deepEqual(res.items[2].breakdownTitles, ['Validar termo', 'Assinar aceite']);
});

test('parseCsvTextToRows handles Excel sep=; directive, leading blank lines, trailing semicolons, and overflow semicolons in ASSENTAMENTOS', () => {
  const csv = [
    '',
    'sep=;',
    ';;;;;;;',
    'ID;ID_PAI;TIPO;NOME;PRIORIDADE;PRAZO_DIAS_OU_DATA;DESCRICAO;Assentamentos (separados por vírgula);;',
    '1;;Etapa;Fase 1;Normal;7;;;',
    '2;1;Tarefa;Tarefa com overflow;Alta;3;Desc;Item 1; Item 2; Item 3',
  ].join('\n');

  const rows = parseCsvTextToRows(csv);
  const res = parseSpreadsheetRowsToBlueprints(rows, {
    mode: 'template',
    referenceDateISO: '2026-12-09',
  });

  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.summary.breakdowns, 3);
  assert.deepEqual(res.items[1].breakdownTitles, ['Item 1', 'Item 2', 'Item 3']);
});

test('rejects TIPO=Assentamento with clear guidance and warns on legacy CHECKLIST without ASSENTAMENTOS', () => {
  const wrongTypeRows = parseCsvTextToRows(
    [
      'ID;ID_PAI;TIPO;NOME;PRIORIDADE;PRAZO_DIAS_OU_DATA;DESCRICAO;ASSENTAMENTOS',
      '1;;Tarefa;Tarefa 1;Normal;5;;',
      '2;1;Assentamento;Subitem A;Normal;5;;',
    ].join('\n')
  );
  const wrongTypeRes = parseSpreadsheetRowsToBlueprints(wrongTypeRows, {
    mode: 'template',
    referenceDateISO: '2026-12-09',
  });
  assert.equal(wrongTypeRes.ok, false);
  if (!wrongTypeRes.ok) {
    assert.ok(wrongTypeRes.errors[0].includes('coluna ASSENTAMENTOS'));
  }

  const legacyRows = parseCsvTextToRows(
    [
      'ID;ID_PAI;TIPO;NOME;PRIORIDADE;PRAZO_DIAS_OU_DATA;DESCRICAO;CHECKLIST',
      '1;;Tarefa;Tarefa Legada;Normal;5;;"Item A; Item B"',
    ].join('\n')
  );
  const legacyRes = parseSpreadsheetRowsToBlueprints(legacyRows, {
    mode: 'template',
    referenceDateISO: '2026-12-09',
  });
  assert.equal(legacyRes.ok, true);
  if (legacyRes.ok) {
    assert.deepEqual(legacyRes.items[0].checklistTitles, ['Item A', 'Item B']);
    assert.ok(legacyRes.warnings.some((w) => w.includes('ASSENTAMENTOS')));
  }
});
