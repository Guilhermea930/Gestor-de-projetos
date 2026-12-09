import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPREADSHEET_MOLDE_HEADERS,
  SPREADSHEET_TEMPLATE_SAMPLE_ROWS,
  buildWorkItemsFromSpreadsheetImport,
  parseSpreadsheetRowsToBlueprints,
} from './spreadsheetImport';

function sampleRowsAsObjects(): Record<string, unknown>[] {
  return SPREADSHEET_TEMPLATE_SAMPLE_ROWS.map((row) => {
    const obj: Record<string, unknown> = {};
    SPREADSHEET_MOLDE_HEADERS.forEach((h, i) => {
      obj[h] = row[i];
    });
    return obj;
  });
}

test('official sample rows parse cleanly into hierarchical blueprints and work items', () => {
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
  assert.equal(result.summary.checklists, 5);

  const [etapa, t1, t2, marco] = result.items;
  assert.equal(etapa.itemType, 'etapa');
  assert.equal(etapa.parentTempId, null);
  assert.equal(t1.parentTempId, etapa.tempId);
  assert.equal(t2.parentTempId, etapa.tempId);
  assert.equal(marco.itemType, 'marco');
  assert.equal(marco.parentTempId, etapa.tempId);
  assert.deepEqual(t1.checklistTitles, ['Confirmar pauta', 'Enviar convite', 'Registrar ata']);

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
  assert.equal(workItems[1].parentId, workItems[0].id);
  assert.equal(workItems[1].checklist.length, 3);
  assert.equal(workItems[1].checklist[0].completed, false);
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

test('supports explicit ISO and DD/MM/YYYY dates and rejects cycles or Marco as parent', () => {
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
      CHECKLIST: '',
    },
    {
      ID: '2',
      ID_PAI: '1',
      TIPO: 'Tarefa',
      NOME: 'Filha inválida',
      PRIORIDADE: 'Normal',
      PRAZO_DIAS_OU_DATA: '6',
      DESCRICAO: '',
      CHECKLIST: '',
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
