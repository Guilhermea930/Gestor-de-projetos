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
  MANUAL_SCREEN_GUIDES,
  MANUAL_SECTIONS,
  PERMISSION_MATRIX_ROWS,
  SPREADSHEET_MOLDE_COLUMNS,
  filterManualContent,
  getManualScreenGuidesBySection,
  getManualScreenshotsBySection,
  normalizeManualQuery,
} from './manualData';

test('APP_VERSION follows semantic versioning format', () => {
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
});

test('manual contains all core sections, roles, list types, glossary fields, screen guides, and molde columns', () => {
  assert.equal(MANUAL_SECTIONS.length, 10);
  assert.equal(MANUAL_ROLE_PROFILES.length, 5);
  assert.equal(LIST_TYPE_RULES.length, 3);
  assert.equal(SPREADSHEET_MOLDE_COLUMNS.length, 8);
  assert.ok(ACTIVITY_FIELD_GLOSSARY.length >= 16);
  assert.ok(PERMISSION_MATRIX_ROWS.length >= 12);
  assert.ok(MANUAL_FAQ_ITEMS.length >= 7);
  assert.ok(MANUAL_SCREEN_GUIDES.length >= 10);
});

test('filterManualContent returns all sections when query is empty or whitespace', () => {
  const res = filterManualContent('   ');
  assert.equal(res.isFiltering, false);
  assert.equal(res.matchedSectionIds.length, MANUAL_SECTIONS.length);
  assert.equal(res.matchedGlossaryItems.length, ACTIVITY_FIELD_GLOSSARY.length);
  assert.equal(res.matchedFaqItems.length, MANUAL_FAQ_ITEMS.length);
  assert.equal(res.matchedScreenGuideIds.length, MANUAL_SCREEN_GUIDES.length);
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
  assert.equal(miss.matchedScreenGuideIds.length, 0);
});

test('MANUAL_SCREENSHOTS maps valid sections, existing SVG public assets, and integrates with search', () => {
  const validSectionIds = new Set(MANUAL_SECTIONS.map((s) => s.id));
  const seenIds = new Set<string>();
  assert.equal(MANUAL_SCREENSHOTS.length, 16);

  for (const shot of MANUAL_SCREENSHOTS) {
    assert.ok(!seenIds.has(shot.id), `Duplicate screenshot id: ${shot.id}`);
    seenIds.add(shot.id);
    assert.ok(validSectionIds.has(shot.sectionId), `Invalid sectionId: ${shot.sectionId}`);
    assert.ok(shot.highlights.length >= 2);
    assert.ok(shot.imageSrc.startsWith('/manual-prints/'));
    assert.ok(shot.imageSrc.endsWith('.svg'));
    const diskPath = path.resolve(process.cwd(), 'public', shot.imageSrc.replace(/^\//, ''));
    assert.equal(fs.existsSync(diskPath), true, `Missing screenshot asset on disk: ${diskPath}`);
  }

  assert.equal(getManualScreenshotsBySection('visao-geral').length, 2);
  assert.equal(getManualScreenshotsBySection('estrutura-trabalho').length, 4);
  assert.equal(getManualScreenshotsBySection('planejamento-pmbok').length, 1);
  assert.equal(getManualScreenshotsBySection('listas-cronograma').length, 1);
  assert.equal(getManualScreenshotsBySection('visualizacoes-progresso').length, 2);
  assert.equal(getManualScreenshotsBySection('glossario-campos').length, 4);
  assert.equal(getManualScreenshotsBySection('modelos-planilha').length, 1);
  assert.equal(getManualScreenshotsBySection('relatorios-email').length, 1);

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

test('MANUAL_SCREEN_GUIDES covers all documented screens and integrates with search', () => {
  const validSectionIds = new Set(MANUAL_SECTIONS.map((s) => s.id));
  const seenIds = new Set<string>();

  for (const guide of MANUAL_SCREEN_GUIDES) {
    assert.ok(!seenIds.has(guide.id), `Duplicate screen guide id: ${guide.id}`);
    seenIds.add(guide.id);
    assert.ok(validSectionIds.has(guide.sectionId), `Invalid screen guide sectionId: ${guide.sectionId}`);
    assert.ok(guide.screenName.length > 3);
    assert.ok(guide.whereToFind.length > 3);
    assert.ok(guide.buttons.length >= 2, `Expected at least 2 buttons in ${guide.id}`);
  }

  assert.ok(getManualScreenGuidesBySection('visao-geral').length >= 2);
  assert.ok(getManualScreenGuidesBySection('estrutura-trabalho').length >= 4);
  assert.ok(getManualScreenGuidesBySection('relatorios-email').length >= 1);

  const filterSearch = filterManualContent('aplicar');
  assert.ok(filterSearch.matchedScreenGuideIds.length >= 2);
  assert.ok(filterSearch.matchedFaqItems.some((faq) => faq.id === 'faq-filtros-popover'));

  const alocadoSearch = filterManualContent('alocado com');
  assert.ok(alocadoSearch.matchedScreenGuideIds.length >= 1);
  assert.ok(alocadoSearch.matchedFaqItems.some((faq) => faq.id === 'faq-alocado-com'));

  const teamPanelSearch = filterManualContent('painel da equipe');
  assert.ok(teamPanelSearch.matchedSectionIds.includes('estrutura-trabalho'));
  assert.ok(teamPanelSearch.matchedScreenGuideIds.length >= 1);
});

test('v2.2.0 manual covers effort estimation, Faixa ideal, impediments, Painel de Entraves, and split Comentários/Histórico', () => {
  assert.equal(APP_VERSION, '2.2.0');

  const effortSearch = filterManualContent('faixa ideal');
  assert.ok(effortSearch.matchedSectionIds.includes('estrutura-trabalho'));
  assert.ok(effortSearch.matchedFaqItems.some((faq) => faq.id === 'faq-esforco-alocacao'));
  assert.ok(ACTIVITY_FIELD_GLOSSARY.some((item) => item.id === 'esforco-estimado'));

  const impedimentsSearch = filterManualContent('painel de entraves');
  assert.ok(impedimentsSearch.matchedSectionIds.includes('estrutura-trabalho'));
  assert.ok(impedimentsSearch.matchedScreenGuideIds.includes('screen-painel-entraves'));
  assert.ok(impedimentsSearch.matchedFaqItems.some((faq) => faq.id === 'faq-entraves'));
  assert.ok(ACTIVITY_FIELD_GLOSSARY.some((item) => item.id === 'entraves'));
  assert.ok(
    PERMISSION_MATRIX_ROWS.some(
      (row) => row.action.includes('Entraves') && row.visualizador.toLowerCase().includes('oculto')
    )
  );

  const tabsSearch = filterManualContent('comentarios');
  assert.ok(tabsSearch.matchedGlossaryItems.some((item) => item.id === 'comentarios'));
  assert.ok(tabsSearch.matchedFaqItems.some((faq) => faq.id === 'faq-comentarios-vs-historico'));
});




