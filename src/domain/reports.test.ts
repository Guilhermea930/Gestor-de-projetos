import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_ITEMS,
  INITIAL_LISTS,
  INITIAL_PROJECT_ACTIVITY,
  INITIAL_PROJECTS,
  INITIAL_USERS,
  TODAY_ISO,
} from '../data/seed';
import { computeAllProgress } from './hierarchy';
import { createEmptyPlanning } from './planning';
import {
  buildOverviewReportData,
  buildOverviewReportMarkdown,
  resolveReportPeriod,
} from './reports';
import {
  buildOverviewReportPDFBytes,
  buildPlanningReportPDFBytes,
} from '../utils/pdfReport';

test('resolveReportPeriod resolves 7d, 15d, 30d, specific month, and custom X-to-Y ranges', () => {
  const p7 = resolveReportPeriod({ preset: '7d' }, TODAY_ISO);
  assert.equal(p7.isValid, true);
  assert.equal(p7.startISO, '2026-11-18');
  assert.equal(p7.endISO, '2026-11-25');

  const p15 = resolveReportPeriod({ preset: '15d' }, TODAY_ISO);
  assert.equal(p15.startISO, '2026-11-10');
  assert.equal(p15.endISO, '2026-11-25');

  const p30 = resolveReportPeriod({ preset: '30d' }, TODAY_ISO);
  assert.equal(p30.startISO, '2026-10-26');
  assert.equal(p30.endISO, '2026-11-25');

  const pMonth = resolveReportPeriod({ preset: 'month', monthISO: '2026-11' }, TODAY_ISO);
  assert.equal(pMonth.isValid, true);
  assert.equal(pMonth.startISO, '2026-11-01');
  assert.equal(pMonth.endISO, '2026-11-30');
  assert.ok(pMonth.label.includes('Novembro/2026'));

  const pCustomInvalid = resolveReportPeriod(
    { preset: 'custom', customStartISO: '2026-11-28', customEndISO: '2026-11-20' },
    TODAY_ISO
  );
  assert.equal(pCustomInvalid.isValid, false);

  const pCustomValid = resolveReportPeriod(
    { preset: 'custom', customStartISO: '2026-11-18', customEndISO: '2026-11-29' },
    TODAY_ISO
  );
  assert.equal(pCustomValid.isValid, true);
  assert.equal(pCustomValid.startISO, '2026-11-18');
  assert.equal(pCustomValid.endISO, '2026-11-29');
});

test('buildOverviewReportData extracts planned, completed, and overdue items with delay reasons for a period', () => {
  const progressMap = computeAllProgress(INITIAL_ITEMS);
  const usersById = Object.fromEntries(INITIAL_USERS.map((u) => [u.id, u]));
  const neoconsigItems = INITIAL_ITEMS.filter((i) => i.projectId === 'proj-neoconsig');
  const neoconsigLists = INITIAL_LISTS.filter((l) => l.projectId === 'proj-neoconsig');
  const period = resolveReportPeriod({ preset: '7d' }, TODAY_ISO);

  const report = buildOverviewReportData({
    reportType: 'completo',
    scopeKind: 'projeto',
    scopeTitle: 'Neoconsig',
    scopeSubtitle: 'Equipe de GRC',
    items: neoconsigItems,
    allItems: INITIAL_ITEMS,
    progressMap,
    lists: neoconsigLists,
    projects: INITIAL_PROJECTS,
    usersById,
    activity: INITIAL_PROJECT_ACTIVITY,
    period,
    referenceDateISO: TODAY_ISO,
    generatedAt: '2026-11-25 10:00',
    authorName: 'Guilherme Acosta',
    delayReasons: {
      't-9': 'Aguardando resposta do atendimento ao titular',
    },
  });

  // In 2026-11-18..2026-11-25, Neoconsig has t-7 (20/11), t-9 (21/11), t-1 (22/11), m-1 (23/11), t-2 (24/11)
  assert.equal(report.plannedItems.length, 5);
  assert.equal(report.completedItems.length, 4);
  assert.equal(report.delayedItems.length, 1);
  assert.equal(report.delayedItems[0].item.id, 't-9');
  assert.equal(report.delayedItems[0].daysOverdue, 4);
  assert.equal(
    report.delayedItems[0].delayReason,
    'Aguardando resposta do atendimento ao titular'
  );
  assert.equal(report.indicators.periodPlannedCount, 5);
  assert.equal(report.indicators.periodCompletedCount, 4);
  assert.equal(report.indicators.periodDelayedCount, 1);
  assert.equal(report.indicators.periodAdherencePercent, 80);

  const md = buildOverviewReportMarkdown(report);
  assert.ok(md.includes('Conforme cronograma, as atividades previstas para o período'));
  assert.ok(md.includes('Foram realizadas estas no período:'));
  assert.ok(md.includes('Tais atividades estão atrasadas pelos seguintes motivos:'));
  assert.ok(md.includes('Aguardando resposta do atendimento ao titular'));
  assert.ok(md.includes('Indicadores de Desempenho'));
});

test('future period reports zero delayed items and indicadores mode omits schedule narrative in markdown', () => {
  const progressMap = computeAllProgress(INITIAL_ITEMS);
  const usersById = Object.fromEntries(INITIAL_USERS.map((u) => [u.id, u]));
  const neoconsigItems = INITIAL_ITEMS.filter((i) => i.projectId === 'proj-neoconsig');
  const neoconsigLists = INITIAL_LISTS.filter((l) => l.projectId === 'proj-neoconsig');
  const decPeriod = resolveReportPeriod(
    { preset: 'custom', customStartISO: '2026-12-01', customEndISO: '2026-12-10' },
    TODAY_ISO
  );

  const report = buildOverviewReportData({
    reportType: 'indicadores',
    scopeKind: 'projeto',
    scopeTitle: 'Neoconsig',
    scopeSubtitle: 'Equipe de GRC',
    items: neoconsigItems,
    allItems: INITIAL_ITEMS,
    progressMap,
    lists: neoconsigLists,
    projects: INITIAL_PROJECTS,
    usersById,
    activity: INITIAL_PROJECT_ACTIVITY,
    period: decPeriod,
    referenceDateISO: TODAY_ISO,
    generatedAt: '2026-11-25 10:00',
    authorName: 'Guilherme Acosta',
  });

  assert.equal(report.delayedItems.length, 0);
  assert.ok(report.plannedItems.length > 0);

  const md = buildOverviewReportMarkdown(report);
  assert.ok(md.includes('Indicadores de Desempenho'));
  assert.ok(!md.includes('Conforme cronograma, as atividades previstas'));
});

test('buildOverviewReportPDFBytes generates valid PDF bytes for Completo, Cronograma, and Indicadores', () => {
  const progressMap = computeAllProgress(INITIAL_ITEMS);
  const usersById = Object.fromEntries(INITIAL_USERS.map((u) => [u.id, u]));
  const neoconsigItems = INITIAL_ITEMS.filter((i) => i.projectId === 'proj-neoconsig');
  const neoconsigLists = INITIAL_LISTS.filter((l) => l.projectId === 'proj-neoconsig');
  const period = resolveReportPeriod({ preset: '7d' }, TODAY_ISO);

  for (const reportType of ['completo', 'cronograma', 'indicadores'] as const) {
    const report = buildOverviewReportData({
      reportType,
      scopeKind: 'projeto',
      scopeTitle: 'Neoconsig',
      scopeSubtitle: 'Equipe de GRC',
      items: neoconsigItems,
      allItems: INITIAL_ITEMS,
      progressMap,
      lists: neoconsigLists,
      projects: INITIAL_PROJECTS,
      usersById,
      activity: INITIAL_PROJECT_ACTIVITY,
      period,
      referenceDateISO: TODAY_ISO,
      generatedAt: '2026-11-25 11:05',
      authorName: 'Guilherme Acosta',
      delayReasons: { 't-9': 'Aguardando validação jurídica' },
    });

    const bytes = buildOverviewReportPDFBytes(report);
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    assert.equal(header, '%PDF-');
    assert.ok(bytes.length > 1000);
  }
});

test('cliente report separates activities by list with expected, completed, early, and delayed with reason', () => {
  const progressMap = computeAllProgress(INITIAL_ITEMS);
  const usersById = Object.fromEntries(INITIAL_USERS.map((u) => [u.id, u]));
  const neoconsigItems = INITIAL_ITEMS.filter((i) => i.projectId === 'proj-neoconsig').map((it) =>
    it.id === 't-4'
      ? {
          ...it,
          completed: true,
          status: 'concluido' as const,
          history: [
            {
              id: 'h-early',
              timestamp: '2026-11-24 14:00',
              actorId: 'u-ana',
              actorName: 'Ana',
              action: 'Atividade concluída',
              detail: 'Concluída antes do prazo.',
            },
            ...it.history,
          ],
        }
      : it
  );
  const neoconsigLists = INITIAL_LISTS.filter((l) => l.projectId === 'proj-neoconsig');
  const period = resolveReportPeriod({ preset: '7d' }, TODAY_ISO);

  const report = buildOverviewReportData({
    reportType: 'cliente',
    scopeKind: 'projeto',
    scopeTitle: 'Neoconsig',
    scopeSubtitle: 'Equipe de GRC',
    items: neoconsigItems,
    allItems: neoconsigItems,
    progressMap: computeAllProgress(neoconsigItems),
    lists: neoconsigLists,
    projects: INITIAL_PROJECTS,
    usersById,
    activity: INITIAL_PROJECT_ACTIVITY,
    period,
    referenceDateISO: TODAY_ISO,
    generatedAt: '2026-11-25 12:00',
    authorName: 'Guilherme Acosta',
    delayReasons: { 't-9': 'Aguardando retorno do cliente' },
  });

  assert.equal(report.byListSections.length, neoconsigLists.length);
  assert.ok(report.earlyItems.some((r) => r.item.id === 't-4'));
  const lgpdSection = report.byListSections.find((s) => s.listId === 'list-lgpd');
  assert.ok(lgpdSection);
  assert.ok(lgpdSection.plannedItems.length > 0);
  assert.ok(lgpdSection.completedItems.length > 0);
  assert.ok(lgpdSection.earlyItems.some((r) => r.item.id === 't-4'));
  const isoladasSection = report.byListSections.find((s) => s.listId === 'list-isoladas');
  assert.ok(isoladasSection);
  assert.ok(isoladasSection.delayedItems.some((r) => r.item.id === 't-9'));

  const md = buildOverviewReportMarkdown(report);
  assert.ok(md.includes('Porcentagem geral da conclusão:'));
  assert.ok(md.includes('No período eram esperadas realizar estas atividades:'));
  assert.ok(md.includes('Foram realizadas estas atividades:'));
  assert.ok(md.includes('Estas atividades foram adiantadas:'));
  assert.ok(md.includes('Estas estão atrasadas e o porquê:'));
  assert.ok(md.includes('Aguardando retorno do cliente'));

  const clientPdfBytes = buildOverviewReportPDFBytes(report);
  assert.equal(new TextDecoder().decode(clientPdfBytes.slice(0, 5)), '%PDF-');
  assert.ok(clientPdfBytes.length > 1000);

  const planning = {
    ...createEmptyPlanning('proj-neoconsig'),
    escopoDeclaracao: 'Escopo executivo teste.',
    restricoes: [{ id: 'r1', titulo: 'Prazo', descricao: 'Entrega em Q4' }],
    comunicacao: [
      {
        id: 'c1',
        publico: 'Diretoria',
        informacao: 'Status',
        canal: 'Comitê',
        frequencia: 'Semanal',
        responsavel: 'Gestor',
      },
    ],
    qualidade: [
      {
        id: 'q1',
        entrega: 'Mapeamento',
        criterioAceitacao: 'Aprovação DPO',
        formaAssumir: 'Ata assinada',
      },
    ],
  };
  const planningPdf = buildPlanningReportPDFBytes({
    project: INITIAL_PROJECTS[0],
    teamName: 'Equipe de GRC',
    planning,
    authorName: 'Guilherme Acosta',
    generatedAt: '2026-11-25 12:00',
  });
  assert.equal(new TextDecoder().decode(planningPdf.slice(0, 5)), '%PDF-');
  assert.ok(planningPdf.length > 1000);
});

