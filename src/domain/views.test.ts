import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_ITEMS, INITIAL_LISTS, TODAY_ISO } from '../data/seed';
import { buildTreeMaps, computeAllProgress } from './hierarchy';
import {
  buildCollapsedNodesMap,
  buildGanttRows,
  collectExpandableItemIds,
  computeBreakdownGanttSegments,
  computeGanttItemSpan,
  computeGanttTimeline,
  countOverviewDeadlines,
  filterOverviewDemands,
  getEffectiveItemStatus,
  getVisibleBreakdownItems,
  groupItemsByKanban,
  rescheduleGanttSpan,
  updateCollapsedNodesMap,
} from './views';

test('getEffectiveItemStatus treats completed items as concluido and preserves encerrado', () => {
  const progressMap = computeAllProgress(INITIAL_ITEMS);
  const t1 = INITIAL_ITEMS.find((i) => i.id === 't-1')!;
  const t3 = INITIAL_ITEMS.find((i) => i.id === 't-3')!;

  assert.equal(getEffectiveItemStatus(t1, progressMap[t1.id]), 'concluido');
  assert.equal(getEffectiveItemStatus(t3, progressMap[t3.id]), 'em_andamento');
  assert.equal(getEffectiveItemStatus({ ...t1, status: 'encerrado' }, progressMap[t1.id]), 'encerrado');
});

test('groupItemsByKanban distributes all items across the 5 status columns', () => {
  const lgpdItems = INITIAL_ITEMS.filter((i) => i.listId === 'list-lgpd');
  const progressMap = computeAllProgress(INITIAL_ITEMS);
  const grouped = groupItemsByKanban(lgpdItems, progressMap);

  const total =
    grouped.pendente.length +
    grouped.em_andamento.length +
    grouped.revisao.length +
    grouped.concluido.length +
    grouped.encerrado.length;

  assert.equal(total, lgpdItems.length);
  assert.ok(grouped.concluido.some((i) => i.id === 't-1'));
  assert.ok(grouped.concluido.some((i) => i.id === 'm-1'));
  assert.ok(grouped.em_andamento.some((i) => i.id === 'et-1'));
});

test('computeGanttItemSpan derives parent span from children and treats marco as milestone', () => {
  const { itemsById, childrenMap } = buildTreeMaps(INITIAL_ITEMS);

  // et-1 has children with dueDates: 2026-11-22 (t-1 -> starts 2026-11-19), up to 2026-12-06 (t-4)
  const et1Span = computeGanttItemSpan('et-1', itemsById, childrenMap);
  assert.equal(et1Span.unscheduled, false);
  assert.equal(et1Span.isMilestone, false);
  assert.equal(et1Span.startISO, '2026-11-19');
  assert.equal(et1Span.endISO, '2026-12-06');

  // m-1 is a marco on 2026-11-23
  const m1Span = computeGanttItemSpan('m-1', itemsById, childrenMap);
  assert.equal(m1Span.isMilestone, true);
  assert.equal(m1Span.startISO, '2026-11-23');
  assert.equal(m1Span.endISO, '2026-11-23');

  // t-10 has no dueDate -> unscheduled
  const t10Span = computeGanttItemSpan('t-10', itemsById, childrenMap);
  assert.equal(t10Span.unscheduled, true);
  assert.equal(t10Span.startISO, null);
});

test('computeGanttTimeline builds contiguous days, week spans, and locates todayOffsetDays', () => {
  const timeline = computeGanttTimeline({
    spans: [
      { startISO: '2026-11-20', endISO: '2026-11-28', isMilestone: false, unscheduled: false },
    ],
    referenceDateISO: TODAY_ISO,
    padBeforeDays: 2,
    padAfterDays: 2,
  });

  assert.equal(timeline.startISO, '2026-11-18');
  assert.equal(timeline.endISO, '2026-12-11'); // maxMs starts at TODAY + 14d = 2026-12-09 + 2d pad
  assert.equal(timeline.days.length, timeline.totalDays);
  assert.ok(timeline.todayOffsetDays !== null);
  assert.equal(timeline.days[timeline.todayOffsetDays].isToday, true);
  assert.equal(
    timeline.weeks.reduce((sum, w) => sum + w.dayCount, 0),
    timeline.totalDays
  );
});

test('buildGanttRows flattens lists and respects collapsedIds', () => {
  const cronogramaList = INITIAL_LISTS.filter((l) => l.id === 'list-cronograma');
  const cronogramaItems = INITIAL_ITEMS.filter((i) => i.listId === 'list-cronograma');

  const expandedRows = buildGanttRows({
    lists: cronogramaList,
    items: cronogramaItems,
    allItems: INITIAL_ITEMS,
    collapsedIds: {},
  });
  // 1 list row + 1 etapa + 2 tarefas = 4 rows
  assert.equal(expandedRows.length, 4);

  const collapsedRows = buildGanttRows({
    lists: cronogramaList,
    items: cronogramaItems,
    allItems: INITIAL_ITEMS,
    collapsedIds: { 'et-3': true },
  });
  // 1 list row + 1 collapsed etapa = 2 rows
  assert.equal(collapsedRows.length, 2);
});

test('filterOverviewDemands and countOverviewDeadlines filter open items across overdue, 7d, 15d, and 30d windows', () => {
  const base = INITIAL_ITEMS[0];
  const sampleItems = [
    { ...base, id: 'd-overdue', completed: false, status: 'em_andamento' as const, dueDate: '2026-11-24' },
    { ...base, id: 'd-5d', completed: false, status: 'pendente' as const, dueDate: '2026-11-30' },
    { ...base, id: 'd-12d', completed: false, status: 'pendente' as const, dueDate: '2026-12-07' },
    { ...base, id: 'd-25d', completed: false, status: 'revisao' as const, dueDate: '2026-12-20' },
    { ...base, id: 'd-40d', completed: false, status: 'pendente' as const, dueDate: '2027-01-04' },
    { ...base, id: 'd-done', completed: true, status: 'concluido' as const, dueDate: '2026-11-28' },
    { ...base, id: 'd-closed', completed: false, status: 'encerrado' as const, dueDate: '2026-11-29' },
  ];
  const progressMap = computeAllProgress(sampleItems);
  const ref = '2026-11-25';

  assert.deepEqual(
    filterOverviewDemands({ items: sampleItems, filter: 'overdue', progressMap, referenceDateISO: ref }).map((i) => i.id),
    ['d-overdue']
  );
  assert.deepEqual(
    filterOverviewDemands({ items: sampleItems, filter: '7d', progressMap, referenceDateISO: ref }).map((i) => i.id),
    ['d-5d']
  );
  assert.deepEqual(
    filterOverviewDemands({ items: sampleItems, filter: '15d', progressMap, referenceDateISO: ref }).map((i) => i.id),
    ['d-5d', 'd-12d']
  );
  assert.deepEqual(
    filterOverviewDemands({ items: sampleItems, filter: '30d', progressMap, referenceDateISO: ref }).map((i) => i.id),
    ['d-5d', 'd-12d', 'd-25d']
  );
  assert.deepEqual(
    filterOverviewDemands({ items: sampleItems, filter: 'pending', progressMap, referenceDateISO: ref }).map((i) => i.id),
    ['d-overdue', 'd-5d', 'd-12d', 'd-25d', 'd-40d']
  );

  const counts = countOverviewDeadlines({ items: sampleItems, progressMap, referenceDateISO: ref });
  assert.deepEqual(counts, {
    overdueCount: 1,
    due7dCount: 1,
    due15dCount: 2,
    due30dCount: 3,
  });
});

test('rescheduleGanttSpan moves bars preserving duration, clamps start/end resize, and shifts milestones', () => {
  const span = {
    startISO: '2026-11-20',
    endISO: '2026-11-25',
    isMilestone: false,
    unscheduled: false,
  };
  const taskItem = { itemType: 'tarefa' as const, startDate: '2026-11-20', dueDate: '2026-11-25' };

  assert.deepEqual(
    rescheduleGanttSpan({ item: taskItem, currentSpan: span, mode: 'move', deltaDays: 3 }),
    { startDate: '2026-11-23', dueDate: '2026-11-28' }
  );
  assert.deepEqual(
    rescheduleGanttSpan({ item: taskItem, currentSpan: span, mode: 'resize-start', deltaDays: 10 }),
    { startDate: '2026-11-25', dueDate: '2026-11-25' }
  );
  assert.deepEqual(
    rescheduleGanttSpan({ item: taskItem, currentSpan: span, mode: 'resize-end', deltaDays: -10 }),
    { startDate: '2026-11-20', dueDate: '2026-11-20' }
  );

  const milestoneSpan = {
    startISO: '2026-11-23',
    endISO: '2026-11-23',
    isMilestone: true,
    unscheduled: false,
  };
  assert.deepEqual(
    rescheduleGanttSpan({
      item: { itemType: 'marco', startDate: '2026-11-23', dueDate: '2026-11-23' },
      currentSpan: milestoneSpan,
      mode: 'move',
      deltaDays: 2,
    }),
    { startDate: '2026-11-25', dueDate: '2026-11-25' }
  );
});

test('getVisibleBreakdownItems, collectExpandableItemIds, and buildCollapsedNodesMap handle nested assentamentos and children', () => {
  const cronogramaItems = INITIAL_ITEMS.filter((i) => i.listId === 'list-cronograma');
  const withBreakdowns = cronogramaItems.map((it, idx) =>
    idx === 1
      ? {
          ...it,
          breakdownEnabled: true,
          breakdownItems: [
            { id: 'b-1', title: 'Levantamento', weight: 30, completed: true },
            { id: 'b-2', title: 'Execução', weight: 50, completed: false },
            { id: 'b-3', title: 'Validação', weight: 20, completed: false },
          ],
        }
      : it
  );

  const taskWithBreakdown = withBreakdowns[1];
  const etapa = withBreakdowns[0];

  assert.equal(getVisibleBreakdownItems(taskWithBreakdown, false).length, 3);
  assert.equal(getVisibleBreakdownItems(taskWithBreakdown, true).length, 0);
  assert.equal(
    getVisibleBreakdownItems({ ...etapa, breakdownEnabled: true, breakdownItems: taskWithBreakdown.breakdownItems }, false).length,
    0
  );

  const expandableIds = collectExpandableItemIds(withBreakdowns);
  assert.deepEqual(expandableIds, [etapa.id, taskWithBreakdown.id]);

  const collapsedAll = buildCollapsedNodesMap(expandableIds, true);
  assert.deepEqual(collapsedAll, { [etapa.id]: true, [taskWithBreakdown.id]: true });
  assert.deepEqual(buildCollapsedNodesMap(expandableIds, false), {});

  const collapsedWithOtherList = updateCollapsedNodesMap(
    { 'other-list-item': true },
    expandableIds,
    true
  );
  assert.deepEqual(collapsedWithOtherList, {
    'other-list-item': true,
    [etapa.id]: true,
    [taskWithBreakdown.id]: true,
  });

  const expandedTargetListOnly = updateCollapsedNodesMap(
    collapsedWithOtherList,
    expandableIds,
    false
  );
  assert.deepEqual(expandedTargetListOnly, {
    'other-list-item': true,
  });
});

test('computeBreakdownGanttSegments and buildGanttRows render proportional nested assentamentos and respect collapse state', () => {
  const cronogramaList = INITIAL_LISTS.filter((l) => l.id === 'list-cronograma');
  const cronogramaItems = INITIAL_ITEMS.filter((i) => i.listId === 'list-cronograma');
  const targetTask = cronogramaItems.find((i) => i.itemType === 'tarefa')!;

  const breakdowns = [
    { id: 'b-1', title: 'Levantamento', weight: 30, completed: true },
    { id: 'b-2', title: 'Execução', weight: 50, completed: false },
    { id: 'b-3', title: 'Validação', weight: 20, completed: false },
  ];

  const segments = computeBreakdownGanttSegments(breakdowns);
  assert.equal(segments.length, 3);
  assert.ok(Math.abs(segments[0].startRatio - 0) < 1e-6);
  assert.ok(Math.abs(segments[0].widthRatio - 0.3) < 1e-6);
  assert.ok(Math.abs(segments[1].startRatio - 0.3) < 1e-6);
  assert.ok(Math.abs(segments[1].widthRatio - 0.5) < 1e-6);
  assert.ok(Math.abs(segments[2].startRatio - 0.8) < 1e-6);
  assert.ok(Math.abs(segments[2].widthRatio - 0.2) < 1e-6);

  const itemsWithBreakdowns = cronogramaItems.map((it) =>
    it.id === targetTask.id
      ? { ...it, breakdownEnabled: true, breakdownItems: breakdowns }
      : it
  );
  const allWithBreakdowns = INITIAL_ITEMS.map((it) =>
    it.id === targetTask.id
      ? { ...it, breakdownEnabled: true, breakdownItems: breakdowns }
      : it
  );

  const expandedRows = buildGanttRows({
    lists: cronogramaList,
    items: itemsWithBreakdowns,
    allItems: allWithBreakdowns,
    collapsedIds: {},
  });
  const breakdownRows = expandedRows.filter((r) => r.kind === 'breakdown');
  assert.equal(breakdownRows.length, 3);
  assert.equal(expandedRows.length, 7); // 1 list + 1 etapa + 2 tarefas + 3 assentamentos

  const taskRow = expandedRows.find((r) => r.kind === 'item' && r.item.id === targetTask.id);
  assert.ok(taskRow && taskRow.kind === 'item' && taskRow.hasBreakdown === true && taskRow.hasChildren === false);

  const collapsedTaskRows = buildGanttRows({
    lists: cronogramaList,
    items: itemsWithBreakdowns,
    allItems: allWithBreakdowns,
    collapsedIds: { [targetTask.id]: true },
  });
  assert.equal(collapsedTaskRows.filter((r) => r.kind === 'breakdown').length, 0);
  assert.equal(collapsedTaskRows.length, 4);
});
