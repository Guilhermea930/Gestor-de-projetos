import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ACTIVITY_FIELD_GLOSSARY,
  APP_VERSION,
  LIST_TYPE_RULES,
  MANUAL_FAQ_ITEMS,
  MANUAL_ROLE_PROFILES,
  MANUAL_SCREENSHOTS,
  MANUAL_SECTIONS,
  PERMISSION_MATRIX_ROWS,
  SPREADSHEET_MOLDE_COLUMNS,
  filterManualContent,
  getManualScreenshotsBySection,
  normalizeManualQuery,
} from './manualData';

test('APP_VERSION follows semantic versioning format', () => {
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
});

test('manual contains all core sections, roles, list types, glossary fields, and molde columns', () => {
  assert.equal(MANUAL_SECTIONS.length, 10);
  assert.equal(MANUAL_ROLE_PROFILES.length, 5);
  assert.equal(LIST_TYPE_RULES.length, 3);
  assert.equal(SPREADSHEET_MOLDE_COLUMNS.length, 8);
  assert.ok(ACTIVITY_FIELD_GLOSSARY.length >= 16);
  assert.ok(PERMISSION_MATRIX_ROWS.length >= 12);
  assert.ok(MANUAL_FAQ_ITEMS.length >= 5);
});

test('filterManualContent returns all sections when query is empty or whitespace', () => {
  const res = filterManualContent('   ');
  assert.equal(res.isFiltering, false);
  assert.equal(res.matchedSectionIds.length, MANUAL_SECTIONS.length);
  assert.equal(res.matchedGlossaryItems.length, ACTIVITY_FIELD_GLOSSARY.length);
  assert.equal(res.matchedFaqItems.length, MANUAL_FAQ_ITEMS.length);
});

test('filterManualContent normalizes accents and matches recurrence rules across glossary and FAQ', () => {
  assert.equal(normalizeManualQuery('Recorrência Automática'), 'recorrencia automatica');
  const res = filterManualContent('recorrencia');
  assert.equal(res.isFiltering, true);
  assert.ok(res.matchedSectionIds.includes('glossario-campos'));
  assert.ok(res.matchedSectionIds.includes('perguntas-frequentes'));
  assert.ok(res.matchedGlossaryItems.some((item) => item.id === 'recorrencia'));
  assert.ok(res.matchedFaqItems.some((faq) => faq.id === 'faq-recorrencia'));
});

test('filterManualContent matches multi-word queries and returns empty state for unknown terms', () => {
  const hit = filterManualContent('450 kb');
  assert.equal(hit.isFiltering, true);
  assert.ok(hit.matchedGlossaryItems.some((item) => item.id === 'anexos'));
  assert.ok(hit.matchedFaqItems.some((faq) => faq.id === 'faq-anexos'));

  const miss = filterManualContent('termoinexistente12345');
  assert.equal(miss.isFiltering, true);
  assert.equal(miss.totalMatches, 0);
  assert.equal(miss.matchedSectionIds.length, 0);
  assert.equal(miss.matchedGlossaryItems.length, 0);
  assert.equal(miss.matchedFaqItems.length, 0);
});

test('MANUAL_SCREENSHOTS maps valid sections, existing public assets, and integrates with search', () => {
  const validSectionIds = new Set(MANUAL_SECTIONS.map((s) => s.id));
  const seenIds = new Set<string>();
  assert.equal(MANUAL_SCREENSHOTS.length, 12);

  for (const shot of MANUAL_SCREENSHOTS) {
    assert.ok(!seenIds.has(shot.id), `Duplicate screenshot id: ${shot.id}`);
    seenIds.add(shot.id);
    assert.ok(validSectionIds.has(shot.sectionId), `Invalid sectionId: ${shot.sectionId}`);
    assert.ok(shot.highlights.length >= 2);
    assert.ok(shot.imageSrc.startsWith('/manual-prints/'));
    const diskPath = path.resolve(process.cwd(), 'public', shot.imageSrc.replace(/^\//, ''));
    assert.equal(fs.existsSync(diskPath), true, `Missing screenshot asset on disk: ${diskPath}`);
  }

  assert.equal(getManualScreenshotsBySection('visao-geral').length, 2);
  assert.equal(getManualScreenshotsBySection('estrutura-trabalho').length, 1);
  assert.equal(getManualScreenshotsBySection('visualizacoes-progresso').length, 2);
  assert.equal(getManualScreenshotsBySection('glossario-campos').length, 3);
  assert.equal(getManualScreenshotsBySection('modelos-planilha').length, 2);

  const ganttSearch = filterManualContent('sub-barras proporcionais');
  assert.ok(ganttSearch.matchedSectionIds.includes('visualizacoes-progresso'));

  const mentionsSearch = filterManualContent('notificacoes');
  assert.ok(mentionsSearch.matchedSectionIds.includes('visao-geral'));
  assert.ok(mentionsSearch.matchedFaqItems.some((faq) => faq.id === 'faq-notificacoes'));

  const planilhaAssentSearch = filterManualContent('ponto e virgula');
  assert.ok(planilhaAssentSearch.matchedSectionIds.includes('modelos-planilha'));
  assert.ok(planilhaAssentSearch.matchedFaqItems.some((faq) => faq.id === 'faq-planilha-assentamentos'));

  const deleteListSearch = filterManualContent('excluir lista');
  assert.ok(deleteListSearch.matchedSectionIds.includes('listas-cronograma'));
  assert.ok(deleteListSearch.matchedFaqItems.some((faq) => faq.id === 'faq-excluir-lista'));
  assert.ok(
    PERMISSION_MATRIX_ROWS.some(
      (row) => row.action.includes('Excluir Listas') && row.operador.includes('Sim') && row.assistente === 'Não'
    )
  );
});


