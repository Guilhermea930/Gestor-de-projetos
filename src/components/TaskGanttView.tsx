import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CornerDownRight,
  Diamond,
  Lock,
  Plus,
} from 'lucide-react';
import type { ComputedProgress, Project, ScheduleStatus, TaskList, User, WorkItem } from '../types/pm';
import { getDependencySummary } from '../domain/dependencies';
import { buildTreeMaps, getChecklistCompletionBlock } from '../domain/hierarchy';
import {
  buildCollapsedNodesMap,
  buildGanttRows,
  collectExpandableItemIds,
  computeGanttTimeline,
  diffDaysUTC,
  rescheduleGanttSpan,
  type GanttDragMode,
  type GanttSpan,
} from '../domain/views';
import {
  canCreateItemsInList,
  canEditBreakdown,
  canEditScheduleStructure,
  canToggleCompletion,
  getAllowedItemTypesForList,
  isListVersioned,
} from '../domain/permissions';
import { formatShortDate, getDueTone } from '../utils/format';

type GanttScale = 'dia' | 'semana' | 'mes';

const SCALE_DAY_WIDTH: Record<GanttScale, number> = {
  dia: 46,
  semana: 30,
  mes: 16,
};

interface TaskGanttViewProps {
  project?: Project;
  lists: TaskList[];
  items: WorkItem[];
  allItems: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  usersById: Record<string, User>;
  currentUser: User;
  scheduleStatus: ScheduleStatus;
  referenceDateISO: string;
  selectedListId: string | null;
  onToggleComplete: (itemId: string) => void;
  onUpdateItem: (
    itemId: string,
    patch: Partial<WorkItem>,
    logAction?: string,
    logDetail?: string
  ) => void;
  onOpenItem: (itemId: string) => void;
  onOpenCreateItem: (params: {
    listId: string;
    parentId: string | null;
    defaultType: 'etapa' | 'tarefa' | 'marco';
  }) => void;
}

export function TaskGanttView({
  project,
  lists,
  items,
  allItems,
  progressMap,
  usersById,
  currentUser,
  scheduleStatus,
  referenceDateISO,
  selectedListId,
  onToggleComplete,
  onUpdateItem,
  onOpenItem,
  onOpenCreateItem,
}: TaskGanttViewProps) {
  const [scale, setScale] = useState<GanttScale>('semana');
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [dragState, setDragState] = useState<{
    itemId: string;
    mode: GanttDragMode;
    startClientX: number;
    deltaDays: number;
    originSpan: GanttSpan;
    item: WorkItem;
  } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const didDragRef = useRef(false);

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const leftPaneWidth = isMobileViewport ? 205 : 420;
  const displayedLists = selectedListId
    ? lists.filter((l) => l.id === selectedListId)
    : lists;

  const displayedListIds = new Set(displayedLists.map((l) => l.id));
  const visibleItemsInDisplayedLists = items.filter((i) => displayedListIds.has(i.listId));
  const expandableIds = collectExpandableItemIds(visibleItemsInDisplayedLists);
  const hasExpandable = expandableIds.length > 0;
  const allExpanded = !hasExpandable || expandableIds.every((id) => !collapsedIds[id]);
  const allCollapsed = hasExpandable && expandableIds.every((id) => Boolean(collapsedIds[id]));

  const rows = buildGanttRows({
    lists: displayedLists,
    items,
    allItems,
    collapsedIds,
  });

  const itemSpans = rows
    .filter((r): r is Extract<typeof r, { kind: 'item' }> => r.kind === 'item')
    .map((r) => r.span);

  const timeline = computeGanttTimeline({
    spans: itemSpans,
    referenceDateISO,
    padBeforeDays: 3,
    padAfterDays: 6,
  });

  const dayWidth = SCALE_DAY_WIDTH[scale];
  const timelineWidth = timeline.totalDays * dayWidth;
  const listsById = Object.fromEntries(lists.map((l) => [l.id, l]));
  const creatableList = displayedLists.find((l) =>
    canCreateItemsInList(currentUser.role, scheduleStatus, l, project, currentUser)
  );
  const defaultListId = creatableList?.id ?? '';
  const allowEtapaInDefaultList = creatableList
    ? getAllowedItemTypesForList(creatableList).includes('etapa')
    : false;
  const { itemsById: allById } = buildTreeMaps(allItems);

  useEffect(() => {
    if (!dragState) return;
    const handlePointerMove = (ev: PointerEvent) => {
      const dx = ev.clientX - dragState.startClientX;
      if (Math.abs(dx) > 4) {
        didDragRef.current = true;
      }
      const nextDelta = Math.round(dx / dayWidth);
      setDragState((prev) => (prev && prev.deltaDays !== nextDelta ? { ...prev, deltaDays: nextDelta } : prev));
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const finalDelta = Math.round((ev.clientX - dragState.startClientX) / dayWidth);
      if (finalDelta !== 0) {
        const nextDates = rescheduleGanttSpan({
          item: dragState.item,
          currentSpan: dragState.originSpan,
          mode: dragState.mode,
          deltaDays: finalDelta,
        });
        const patch: Partial<WorkItem> =
          dragState.item.itemType === 'marco'
            ? { dueDate: nextDates.dueDate }
            : { startDate: nextDates.startDate, dueDate: nextDates.dueDate };
        const detail =
          dragState.item.itemType === 'marco'
            ? `Data do marco ajustada no Gantt para ${formatShortDate(nextDates.dueDate)}.`
            : `Período ajustado no Gantt para ${formatShortDate(nextDates.startDate)} → ${formatShortDate(nextDates.dueDate)}.`;
        onUpdateItem(dragState.item.id, patch, 'Cronograma ajustado no Gantt', detail);
      }
      setDragState(null);
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 0);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragState, dayWidth, onUpdateItem]);

  const getEffectiveSpanForRow = (item: WorkItem, span: GanttSpan): GanttSpan => {
    if (!dragState || dragState.itemId !== item.id || span.unscheduled) {
      return span;
    }
    const next = rescheduleGanttSpan({
      item,
      currentSpan: span,
      mode: dragState.mode,
      deltaDays: dragState.deltaDays,
    });
    return {
      ...span,
      startISO: next.startDate,
      endISO: next.dueDate,
    };
  };

  // Compute pixel layout for visible rows so SVG dependency lines align with bars
  let totalRowsHeight = 0;
  const itemLayouts: Record<
    string,
    { centerY: number; startX: number; endX: number; isCompleted: boolean }
  > = {};
  for (const row of rows) {
    if (row.kind === 'list') {
      totalRowsHeight += 34;
      continue;
    }
    if (row.kind === 'breakdown') {
      totalRowsHeight += 30;
      continue;
    }
    const rowHeight = 38;
    const centerY = totalRowsHeight + rowHeight / 2;
    const effectiveSpan = getEffectiveSpanForRow(row.item, row.span);
    if (!effectiveSpan.unscheduled && effectiveSpan.startISO && effectiveSpan.endISO) {
      const startIdx = diffDaysUTC(timeline.startISO, effectiveSpan.startISO);
      const durationDays = Math.max(
        1,
        diffDaysUTC(effectiveSpan.startISO, effectiveSpan.endISO) + 1
      );
      const barLeftPx = startIdx * dayWidth;
      const barWidthPx = durationDays * dayWidth;
      const startX = effectiveSpan.isMilestone
        ? barLeftPx + dayWidth / 2 - 6
        : barLeftPx + 2;
      const endX = effectiveSpan.isMilestone
        ? barLeftPx + dayWidth / 2 + 6
        : barLeftPx + Math.max(18, barWidthPx - 4);
      const prog = progressMap[row.item.id];
      itemLayouts[row.item.id] = {
        centerY,
        startX,
        endX,
        isCompleted: prog?.isCompleted ?? row.item.completed,
      };
    }
    totalRowsHeight += rowHeight;
  }

  const dependencyEdges: Array<{
    key: string;
    blockerId: string;
    blockedId: string;
    active: boolean;
    d: string;
  }> = [];

  for (const row of rows) {
    if (row.kind !== 'item') continue;
    const to = itemLayouts[row.item.id];
    if (!to) continue;
    const rowDepSummary = getDependencySummary(row.item.id, allItems, allById, progressMap);
    for (const entry of rowDepSummary.blockerEntries) {
      const from = itemLayouts[entry.item.id];
      if (!from) continue;
      const x1 = entry.type === 'SS' || entry.type === 'SF' ? from.startX : from.endX;
      const y1 = from.centerY;
      const x2 = entry.type === 'FF' || entry.type === 'SF' ? to.endX : to.startX;
      const y2 = to.centerY;
      let pathD: string;
      if (x2 >= x1 + 14) {
        const midX = x1 + Math.min(12, (x2 - x1) / 2);
        pathD = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2 - 4} ${y2}`;
      } else {
        const midY = (y1 + y2) / 2;
        const exitX = entry.type === 'SS' || entry.type === 'SF' ? x1 - 8 : x1 + 8;
        const enterX = entry.type === 'FF' || entry.type === 'SF' ? x2 + 10 : x2 - 10;
        const arrowX = entry.type === 'FF' || entry.type === 'SF' ? x2 + 4 : x2 - 4;
        pathD = `M ${x1} ${y1} L ${exitX} ${y1} L ${exitX} ${midY} L ${enterX} ${midY} L ${enterX} ${y2} L ${arrowX} ${y2}`;
      }
      dependencyEdges.push({
        key: `${entry.item.id}->${row.item.id}-${entry.type}`,
        blockerId: entry.item.id,
        blockedId: row.item.id,
        active: !entry.satisfied,
        d: pathD,
      });
    }
  }

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleExpandAll = () => {
    setCollapsedIds(buildCollapsedNodesMap(expandableIds, false));
  };

  const handleCollapseAll = () => {
    setCollapsedIds(buildCollapsedNodesMap(expandableIds, true));
  };

  const handleJumpToday = () => {
    if (!scrollContainerRef.current || timeline.todayOffsetDays === null) return;
    const targetLeft = Math.max(
      0,
      timeline.todayOffsetDays * dayWidth - 180
    );
    scrollContainerRef.current.scrollTo({ left: targetLeft, behavior: 'smooth' });
  };

  if (displayedLists.length === 0) {
    return (
      <div className="p-8 text-center bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] m-4 rounded-[2px]">
        <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8]">
          Nenhuma lista encontrada para exibição no Gantt.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full p-4 sm:p-5">
      <div
        data-testid="gantt-view"
        className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] overflow-hidden"
      >
        {/* Barra de controles do Gantt (inspirada no ClickUp) */}
        <div className="px-3 py-2 bg-[#F3F4F6] dark:bg-[#1E2430] border-b border-[#D1D5DB] dark:border-[#303847] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleJumpToday}
              className="px-2.5 py-1 text-[11px] font-medium bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] rounded-[2px] cursor-pointer"
            >
              Hoje
            </button>

            <div
              role="group"
              aria-label="Escala do Gantt"
              className="inline-flex border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] p-0.5"
            >
              {(
                [
                  { id: 'dia', label: 'Dia' },
                  { id: 'semana', label: 'Semana' },
                  { id: 'mes', label: 'Mês' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScale(opt.id)}
                  aria-pressed={scale === opt.id}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded-[1px] cursor-pointer ${
                    scale === opt.id
                      ? 'bg-[#18191C] dark:bg-[#2563EB] text-white'
                      : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 pl-1 border-l border-[#D1D5DB] dark:border-[#303847]">
              <button
                type="button"
                data-testid="gantt-expand-all-btn"
                disabled={!hasExpandable || allExpanded}
                onClick={handleExpandAll}
                title="Expandir todas as etapas, subtarefas e assentamentos"
                className="px-2 py-1 text-[11px] font-medium bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] disabled:opacity-45 disabled:cursor-not-allowed rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronsUpDown className="w-3 h-3" aria-hidden="true" />
                <span className="hidden sm:inline">Expandir tudo</span>
              </button>
              <button
                type="button"
                data-testid="gantt-collapse-all-btn"
                disabled={!hasExpandable || allCollapsed}
                onClick={handleCollapseAll}
                title="Recolher todas as etapas, subtarefas e assentamentos"
                className="px-2 py-1 text-[11px] font-medium bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] disabled:opacity-45 disabled:cursor-not-allowed rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronsDownUp className="w-3 h-3" aria-hidden="true" />
                <span className="hidden sm:inline">Recolher tudo</span>
              </button>
            </div>

            {defaultListId && (
              <div className="flex items-center gap-1.5 pl-1 border-l border-[#D1D5DB] dark:border-[#303847]">
                {allowEtapaInDefaultList && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCreateItem({
                        listId: defaultListId,
                        parentId: null,
                        defaultType: 'etapa',
                      })
                    }
                    className="px-2 py-1 text-[11px] font-medium bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] rounded-[2px] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Nova Etapa</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onOpenCreateItem({
                      listId: defaultListId,
                      parentId: null,
                      defaultType: 'tarefa',
                    })
                  }
                  className="px-2 py-1 text-[11px] font-medium bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] rounded-[2px] flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Nova Tarefa</span>
                </button>
              </div>
            )}
          </div>

          {/* Legenda compacta */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#4B5563] dark:text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2 bg-[#1E293B] rounded-[1px]" aria-hidden="true" />
              <span>Etapa</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2 bg-[#2563EB] rounded-[1px]" aria-hidden="true" />
              <span>Tarefa</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 bg-[#D97706] rotate-45 inline-block"
                aria-hidden="true"
              />
              <span>Marco</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-0.5 h-3 bg-[#EF4444] inline-block" aria-hidden="true" />
              <span>Hoje</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-[#DC2626] inline-block" aria-hidden="true" />
              <span>Bloqueio</span>
            </span>
          </div>
        </div>

        {/* Grade dividida com scroll sincronizado */}
        <div
          ref={scrollContainerRef}
          className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-310px)]"
        >
          <div style={{ width: `${leftPaneWidth + timelineWidth}px` }}>
            {/* Cabeçalho fixo */}
            <div className="sticky top-0 z-30 flex bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#D1D5DB] dark:border-[#303847]">
              {/* Cabeçalho painel esquerdo */}
              <div
                style={{ width: `${leftPaneWidth}px` }}
                className="sticky left-0 z-40 shrink-0 bg-[#F9FAFB] dark:bg-[#1C212B] border-r border-[#D1D5DB] dark:border-[#303847] px-2.5 sm:px-3 flex items-end pb-2 text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] gap-2"
              >
                <div className="flex-1 min-w-0">Nome</div>
                {!isMobileViewport && (
                  <div className="w-[58px] text-right shrink-0">Início</div>
                )}
                <div className="w-[58px] text-right shrink-0">Término</div>
              </div>

              {/* Cabeçalho calendário */}
              <div
                style={{ width: `${timelineWidth}px` }}
                className="shrink-0 flex flex-col select-none"
              >
                {/* Faixa de Semanas */}
                <div className="h-[24px] flex border-b border-[#E5E7EB] dark:border-[#252C38]">
                  {timeline.weeks.map((w) => (
                    <div
                      key={w.key}
                      style={{ width: `${w.dayCount * dayWidth}px` }}
                      className="shrink-0 border-r border-[#E5E7EB] dark:border-[#252C38] px-2 flex items-center text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] truncate font-mono"
                    >
                      {w.label}
                    </div>
                  ))}
                </div>

                {/* Faixa de Dias */}
                <div className="h-[28px] flex relative">
                  {timeline.days.map((d) => (
                    <div
                      key={d.iso}
                      style={{ width: `${dayWidth}px` }}
                      className={`shrink-0 border-r border-[#E5E7EB] dark:border-[#252C38] flex items-center justify-center text-[10px] font-mono tabular-nums ${
                        d.isToday
                          ? 'bg-[#FEF2F2] dark:bg-[#450A0A]/55 text-[#DC2626] dark:text-[#F87171] font-semibold'
                          : d.isWeekend
                            ? 'bg-[#F3F4F6] dark:bg-[#1E2430] text-[#9CA3AF] dark:text-[#64748B]'
                            : 'text-[#6B7280] dark:text-[#94A3B8]'
                      }`}
                      title={d.iso}
                    >
                      {scale === 'mes' ? d.dayOfMonth : `${d.weekdayShort[0]} ${d.dayOfMonth}`}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Linhas + Overlay SVG de Dependências */}
            {rows.length === 0 ? (
              <div className="p-8 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                Nenhum item encontrado para os filtros aplicados.
              </div>
            ) : (
              <div className="relative">
                {dependencyEdges.length > 0 && (
                  <svg
                    aria-label="Conectores de dependência no Gantt"
                    width={timelineWidth}
                    height={totalRowsHeight}
                    style={{ left: `${leftPaneWidth}px`, top: 0 }}
                    className="absolute pointer-events-none z-[8]"
                  >
                    <defs>
                      <marker
                        id="gantt-arrow-active"
                        markerWidth="6"
                        markerHeight="6"
                        refX="5"
                        refY="3"
                        orient="auto"
                      >
                        <path d="M0,0 L6,3 L0,6 Z" fill="#DC2626" />
                      </marker>
                      <marker
                        id="gantt-arrow-resolved"
                        markerWidth="6"
                        markerHeight="6"
                        refX="5"
                        refY="3"
                        orient="auto"
                      >
                        <path d="M0,0 L6,3 L0,6 Z" fill="#9CA3AF" />
                      </marker>
                    </defs>
                    {dependencyEdges.map((edge) => (
                      <path
                        key={edge.key}
                        data-testid={`gantt-dep-${edge.blockerId}-${edge.blockedId}`}
                        d={edge.d}
                        fill="none"
                        stroke={edge.active ? '#DC2626' : '#9CA3AF'}
                        strokeWidth={1.5}
                        strokeDasharray={edge.active ? undefined : '3 2'}
                        markerEnd={
                          edge.active
                            ? 'url(#gantt-arrow-active)'
                            : 'url(#gantt-arrow-resolved)'
                        }
                      />
                    ))}
                  </svg>
                )}

                {rows.map((row) => {
                if (row.kind === 'list') {
                  return (
                    <div
                      key={`list-${row.list.id}`}
                      className="flex h-[34px] border-b border-[#E5E7EB] dark:border-[#252C38] bg-[#F8FAFC] dark:bg-[#1A1F28]"
                    >
                      <div
                        style={{ width: `${leftPaneWidth}px` }}
                        className="sticky left-0 z-20 shrink-0 bg-[#F8FAFC] dark:bg-[#1A1F28] border-r border-[#D1D5DB] dark:border-[#303847] px-2.5 sm:px-3 flex items-center justify-between gap-2"
                      >
                        <span className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
                          {row.list.name}
                        </span>
                        <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
                          {row.itemCount} itens
                        </span>
                      </div>

                      <div
                        style={{ width: `${timelineWidth}px` }}
                        className="relative shrink-0 flex"
                      >
                        {timeline.days.map((d) => (
                          <div
                            key={d.iso}
                            style={{
                              width: `${dayWidth}px`,
                              backgroundImage: d.isWeekend
                                ? 'repeating-linear-gradient(-45deg, transparent, transparent 4px, rgba(203, 213, 225, 0.35) 4px, rgba(203, 213, 225, 0.35) 8px)'
                                : undefined,
                            }}
                            className="shrink-0 h-full border-r border-[#F1F3F5] dark:border-[#1E2430]"
                          />
                        ))}
                        {timeline.todayOffsetDays !== null && (
                          <div
                            style={{
                              left: `${timeline.todayOffsetDays * dayWidth + dayWidth / 2}px`,
                            }}
                            className="absolute top-0 bottom-0 w-[1.5px] bg-[#EF4444]/80 pointer-events-none"
                          />
                        )}
                      </div>
                    </div>
                  );
                }

                if (row.kind === 'breakdown') {
                  const { parentItem, breakdown: sub, depth, parentSpan, segmentStartRatio, segmentWidthRatio } = row;
                  const effectiveParentSpan = getEffectiveSpanForRow(parentItem, parentSpan);
                  const subDone = Boolean(sub.completed);
                  const allowBreakdownToggle = canEditBreakdown(
                    currentUser.role,
                    parentItem,
                    currentUser.id,
                    project
                  );
                  const allBreakdowns = parentItem.breakdownItems ?? [];

                  let segLeftPx = 0;
                  let segWidthPx = 0;
                  const hasScheduledBar =
                    !effectiveParentSpan.unscheduled &&
                    Boolean(effectiveParentSpan.startISO) &&
                    Boolean(effectiveParentSpan.endISO);

                  if (hasScheduledBar && effectiveParentSpan.startISO && effectiveParentSpan.endISO) {
                    const startIdx = diffDaysUTC(timeline.startISO, effectiveParentSpan.startISO);
                    const durationDays = Math.max(
                      1,
                      diffDaysUTC(effectiveParentSpan.startISO, effectiveParentSpan.endISO) + 1
                    );
                    const parentBarLeftPx = startIdx * dayWidth + 2;
                    const parentBarWidthPx = Math.max(18, durationDays * dayWidth - 4);
                    segLeftPx = parentBarLeftPx + segmentStartRatio * parentBarWidthPx;
                    segWidthPx = Math.max(10, segmentWidthRatio * parentBarWidthPx);
                  }

                  const handleToggleBreakdownGantt = () => {
                    if (!allowBreakdownToggle) return;
                    const nextList = allBreakdowns.map((b) =>
                      b.id === sub.id ? { ...b, completed: !b.completed } : b
                    );
                    onUpdateItem(
                      parentItem.id,
                      { breakdownItems: nextList },
                      !subDone ? 'Assentamento concluído' : 'Assentamento reaberto',
                      `${!subDone ? 'Concluiu' : 'Reabriu'} o assentamento "${sub.title}" (${sub.weight}%) em "${parentItem.name}".`
                    );
                  };

                  return (
                    <div
                      key={`breakdown-${parentItem.id}-${sub.id}`}
                      data-testid={`gantt-breakdown-row-${parentItem.id}-${sub.id}`}
                      className="flex h-[30px] border-b border-[#EEF0F3] dark:border-[#1E2430] bg-[#FAFBFC] dark:bg-[#131820] hover:bg-[#F3F4F6]/80 dark:hover:bg-[#1C222E]"
                    >
                      {/* Painel esquerdo fixo */}
                      <div
                        style={{ width: `${leftPaneWidth}px` }}
                        className="sticky left-0 z-20 shrink-0 border-r border-[#D1D5DB] dark:border-[#303847] px-2.5 sm:px-3 flex items-center justify-between gap-2 bg-[#FAFBFC] dark:bg-[#131820]"
                      >
                        <div
                          className="flex items-center gap-1.5 min-w-0 flex-1"
                          style={{ paddingLeft: `${depth * (isMobileViewport ? 10 : 16)}px` }}
                        >
                          <CornerDownRight
                            className="w-3 h-3 text-[#9CA3AF] dark:text-[#64748B] shrink-0"
                            aria-hidden="true"
                          />
                          {currentUser.role !== 'visualizador' ? (
                            <button
                              type="button"
                              disabled={!allowBreakdownToggle}
                              onClick={handleToggleBreakdownGantt}
                              title={
                                allowBreakdownToggle
                                  ? subDone
                                    ? 'Desmarcar assentamento'
                                    : 'Marcar assentamento como concluído'
                                  : 'Sem permissão para alterar assentamentos desta atividade'
                              }
                              aria-label={
                                subDone
                                  ? `Desmarcar assentamento ${sub.title}`
                                  : `Concluir assentamento ${sub.title}`
                              }
                              className={`w-3.5 h-3.5 rounded-[2px] border flex items-center justify-center shrink-0 transition-colors ${
                                subDone
                                  ? 'bg-[#16A34A] border-[#16A34A] text-white'
                                  : allowBreakdownToggle
                                    ? 'bg-white dark:bg-[#161B22] border-[#9CA3AF] dark:border-[#475569] hover:border-[#111827] dark:hover:border-[#64748B] cursor-pointer'
                                    : 'bg-[#F3F4F6] dark:bg-[#1E2430] border-[#D1D5DB] dark:border-[#303847] cursor-not-allowed opacity-60'
                              }`}
                            >
                              {subDone && <Check className="w-2.5 h-2.5 stroke-[2.5]" />}
                            </button>
                          ) : (
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                subDone ? 'bg-[#16A34A]' : 'bg-[#CBD5E1] dark:bg-[#475569]'
                              }`}
                              aria-hidden="true"
                            />
                          )}
                          <span className="text-[9px] font-mono uppercase text-[#2563EB] dark:text-[#60A5FA] shrink-0">
                            Assent.
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenItem(parentItem.id)}
                            title={`${sub.title} (${sub.weight}%) — clique para abrir "${parentItem.name}"`}
                            className={`text-left text-[11px] truncate hover:text-[#2563EB] dark:hover:text-[#93C5FD] cursor-pointer ${
                              subDone
                                ? 'line-through text-[#6B7280] dark:text-[#94A3B8]'
                                : 'text-[#374151] dark:text-[#CBD5E1]'
                            }`}
                          >
                            {sub.title}
                          </button>
                        </div>

                        <span
                          className="text-[10px] font-mono font-medium tabular-nums text-[#4B5563] dark:text-[#94A3B8] shrink-0"
                          title={`Peso proporcional do assentamento: ${sub.weight}%`}
                        >
                          {sub.weight}%
                        </span>
                      </div>

                      {/* Faixa de linha do tempo */}
                      <div
                        style={{ width: `${timelineWidth}px` }}
                        className="relative shrink-0 flex items-center"
                      >
                        <div className="absolute inset-0 flex pointer-events-none">
                          {timeline.days.map((d) => (
                            <div
                              key={d.iso}
                              style={{
                                width: `${dayWidth}px`,
                                backgroundImage: d.isWeekend
                                  ? 'repeating-linear-gradient(-45deg, transparent, transparent 4px, rgba(203, 213, 225, 0.35) 4px, rgba(203, 213, 225, 0.35) 8px)'
                                  : undefined,
                              }}
                              className={`shrink-0 h-full border-r border-[#F1F3F5] dark:border-[#1E2430] ${
                                d.isToday ? 'bg-[#FEF2F2]/50' : ''
                              }`}
                            />
                          ))}
                        </div>

                        {timeline.todayOffsetDays !== null && (
                          <div
                            style={{
                              left: `${timeline.todayOffsetDays * dayWidth + dayWidth / 2}px`,
                            }}
                            className="absolute top-0 bottom-0 w-[1.5px] bg-[#EF4444]/85 pointer-events-none z-10"
                          />
                        )}

                        {hasScheduledBar ? (
                          <button
                            type="button"
                            onClick={() => onOpenItem(parentItem.id)}
                            data-testid={`gantt-breakdown-bar-${parentItem.id}-${sub.id}`}
                            style={{
                              left: `${segLeftPx}px`,
                              width: `${segWidthPx}px`,
                            }}
                            title={`Assentamento: ${sub.title} (${sub.weight}%) · ${subDone ? 'Concluído' : 'Pendente'}`}
                            className={`absolute z-10 h-[16px] px-1.5 rounded-[2px] text-[10px] font-medium truncate flex items-center gap-1 text-left transition-opacity hover:opacity-90 cursor-pointer ${
                              subDone
                                ? 'bg-[#16A34A]/85 border border-[#15803D] text-white'
                                : 'bg-[#DBEAFE] dark:bg-[#1E3A8A]/75 border border-[#60A5FA] dark:border-[#3B82F6] text-[#1E3A8A] dark:text-[#DBEAFE]'
                            }`}
                          >
                            <span className="truncate">{sub.title}</span>
                            <span className="font-mono text-[9px] opacity-85 shrink-0 tabular-nums">
                              {sub.weight}%
                            </span>
                          </button>
                        ) : (
                          <span className="relative z-10 ml-3 text-[10px] text-[#9CA3AF] dark:text-[#64748B]">
                            Assentamento ({sub.weight}%) — defina prazo na atividade
                          </span>
                        )}
                      </div>
                    </div>
                  );
                }

                const { item, depth, hasChildren, hasBreakdown, isCollapsed, span } = row;
                const isExpandable = hasChildren || hasBreakdown;
                const effectiveSpan = getEffectiveSpanForRow(item, span);
                const listVersioned = isListVersioned(listsById[item.listId]);
                const canDragDates =
                  !hasChildren &&
                  !effectiveSpan.unscheduled &&
                  canEditScheduleStructure(
                    currentUser.role,
                    scheduleStatus,
                    listVersioned,
                    project,
                    currentUser
                  );
                const prog = progressMap[item.id] ?? {
                  percent: item.completed ? 100 : 0,
                  completedUnits: item.completed ? 1 : 0,
                  totalUnits: 1,
                  isCompleted: item.completed,
                };
                const depSummary = getDependencySummary(
                  item.id,
                  allItems,
                  allById,
                  progressMap
                );
                const checklistBlock = getChecklistCompletionBlock(item.id, allItems);
                const isExecutor = canToggleCompletion(
                  currentUser.role,
                  item,
                  currentUser.id
                );
                const isFinishBlocked = depSummary.isFinishBlocked || checklistBlock.blocked;
                const allowComplete = isExecutor && (prog.isCompleted || !isFinishBlocked);
                const effectiveEndISO = effectiveSpan.endISO ?? item.dueDate;
                const dueTone = getDueTone(effectiveEndISO, prog.isCompleted, referenceDateISO);
                const assignee = item.assigneeId ? usersById[item.assigneeId] : null;
                const rowBg = item.itemType === 'etapa' ? 'bg-[#F9FAFB] dark:bg-[#1C212B]' : 'bg-white dark:bg-[#161B22]';

                let barLeftPx = 0;
                let barWidthPx = 0;
                if (!effectiveSpan.unscheduled && effectiveSpan.startISO && effectiveSpan.endISO) {
                  const startIdx = diffDaysUTC(timeline.startISO, effectiveSpan.startISO);
                  const durationDays = Math.max(
                    1,
                    diffDaysUTC(effectiveSpan.startISO, effectiveSpan.endISO) + 1
                  );
                  barLeftPx = startIdx * dayWidth;
                  barWidthPx = durationDays * dayWidth;
                }

                const startDrag = (mode: GanttDragMode, ev: React.PointerEvent) => {
                  if (!canDragDates || ev.button !== 0) return;
                  ev.preventDefault();
                  ev.stopPropagation();
                  didDragRef.current = false;
                  setDragState({
                    itemId: item.id,
                    mode,
                    startClientX: ev.clientX,
                    deltaDays: 0,
                    originSpan: span,
                    item,
                  });
                };

                return (
                  <div
                    key={item.id}
                    data-testid={`gantt-row-${item.id}`}
                    className={`flex h-[38px] border-b border-[#E5E7EB] dark:border-[#252C38] ${rowBg} hover:bg-[#F3F4F6]/60`}
                  >
                    {/* Painel esquerdo fixo (Nome + Início + Término) */}
                    <div
                      style={{ width: `${leftPaneWidth}px` }}
                      className={`sticky left-0 z-20 shrink-0 border-r border-[#D1D5DB] dark:border-[#303847] px-2.5 sm:px-3 flex items-center justify-between gap-2 ${rowBg}`}
                    >
                      <div
                        className="flex items-center gap-1.5 min-w-0 flex-1"
                        style={{ paddingLeft: `${depth * (isMobileViewport ? 10 : 16)}px` }}
                      >
                        {isExpandable ? (
                          <button
                            type="button"
                            onClick={() => toggleCollapse(item.id)}
                            aria-label={
                              hasChildren
                                ? `Alternar filhos de ${item.name} no Gantt`
                                : `Alternar assentamentos de ${item.name} no Gantt`
                            }
                            className="p-0.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] shrink-0 cursor-pointer"
                          >
                            {isCollapsed ? (
                              <ChevronRight className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        ) : (
                          <span className="w-4 shrink-0" />
                        )}

                        {currentUser.role !== 'visualizador' && (
                          <button
                            type="button"
                            disabled={!allowComplete}
                            onClick={() => onToggleComplete(item.id)}
                            title={
                              !prog.isCompleted && depSummary.isFinishBlocked
                                ? `Bloqueada para concluir por: ${depSummary.activeBlockers.map((b) => b.name).join(', ')}`
                                : !prog.isCompleted && checklistBlock.blocked
                                  ? (checklistBlock.message ?? 'Preencha o checklist obrigatório antes de finalizar.')
                                  : !isExecutor
                                    ? 'Somente o executor atribuído pode finalizar esta atividade.'
                                    : undefined
                            }
                            aria-label={
                              !prog.isCompleted && isFinishBlocked
                                ? `${item.name} bloqueada para conclusão`
                                : prog.isCompleted
                                  ? `Desmarcar conclusão de ${item.name}`
                                  : `Concluir ${item.name}`
                            }
                            className={`w-3.5 h-3.5 rounded-[2px] border flex items-center justify-center shrink-0 ${
                              prog.isCompleted
                                ? 'bg-[#16A34A] border-[#16A34A] text-white'
                                : isFinishBlocked
                                  ? 'bg-[#FEF2F2] dark:bg-[#450A0A]/55 border-[#FCA5A5] dark:border-[#B91C1C]/60 text-[#DC2626] dark:text-[#F87171] cursor-not-allowed'
                                  : allowComplete
                                    ? 'bg-white dark:bg-[#161B22] border-[#9CA3AF] dark:border-[#475569] hover:border-[#111827] dark:hover:border-[#64748B] cursor-pointer'
                                    : 'bg-[#F3F4F6] dark:bg-[#1E2430] border-[#D1D5DB] dark:border-[#303847] cursor-not-allowed opacity-60'
                            }`}
                          >
                            {prog.isCompleted ? (
                              <Check className="w-2.5 h-2.5 stroke-[2.5]" />
                            ) : isFinishBlocked ? (
                              <Lock className="w-2 h-2" />
                            ) : null}
                          </button>
                        )}

                        {item.itemType === 'marco' && (
                          <Diamond className="w-3 h-3 text-[#B45309] dark:text-[#FCD34D] shrink-0" />
                        )}

                        <button
                          type="button"
                          onClick={() => onOpenItem(item.id)}
                          className={`text-left text-[12px] truncate hover:text-[#2563EB] dark:hover:text-[#93C5FD] cursor-pointer ${
                            item.itemType === 'etapa'
                              ? 'font-semibold text-[#111827] dark:text-[#F1F5F9]'
                              : 'text-[#1F2937] dark:text-[#E2E8F0]'
                          } ${prog.isCompleted ? 'line-through text-[#6B7280] dark:text-[#94A3B8]' : ''}`}
                          title={item.name}
                        >
                          {item.name}
                        </button>

                        {depSummary.isBlocked && (
                          <span
                            title={`Bloqueada por: ${depSummary.activeBlockers.map((b) => b.name).join(', ')}`}
                            className="inline-flex items-center text-[#DC2626] dark:text-[#F87171] shrink-0"
                          >
                            <Lock className="w-3 h-3" />
                          </span>
                        )}
                      </div>

                      {!isMobileViewport && (
                        <span
                          className="w-[58px] text-right text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#94A3B8] shrink-0"
                          title="Data de início"
                        >
                          {formatShortDate(effectiveSpan.startISO ?? item.startDate ?? null)}
                        </span>
                      )}

                      <span
                        className={`w-[58px] text-right text-[11px] font-mono tabular-nums shrink-0 ${
                          dueTone === 'overdue'
                            ? 'text-[#DC2626] dark:text-[#F87171] font-semibold'
                            : dueTone === 'soon'
                              ? 'text-[#D97706] dark:text-[#FBBF24] font-medium'
                              : 'text-[#6B7280] dark:text-[#94A3B8]'
                        }`}
                        title="Data de término / vencimento"
                      >
                        {formatShortDate(effectiveEndISO)}
                      </span>
                    </div>

                    {/* Faixa de linha do tempo */}
                    <div
                      style={{ width: `${timelineWidth}px` }}
                      className="relative shrink-0 flex items-center"
                    >
                      {/* Grade de dias + fins de semana hachurados */}
                      <div className="absolute inset-0 flex pointer-events-none">
                        {timeline.days.map((d) => (
                          <div
                            key={d.iso}
                            style={{
                              width: `${dayWidth}px`,
                              backgroundImage: d.isWeekend
                                ? 'repeating-linear-gradient(-45deg, transparent, transparent 4px, rgba(203, 213, 225, 0.42) 4px, rgba(203, 213, 225, 0.42) 8px)'
                                : undefined,
                            }}
                            className={`shrink-0 h-full border-r border-[#F1F3F5] dark:border-[#1E2430] ${
                              d.isToday ? 'bg-[#FEF2F2]/60' : ''
                            }`}
                          />
                        ))}
                      </div>

                      {/* Linha vertical Hoje */}
                      {timeline.todayOffsetDays !== null && (
                        <div
                          style={{
                            left: `${timeline.todayOffsetDays * dayWidth + dayWidth / 2}px`,
                          }}
                          className="absolute top-0 bottom-0 w-[1.5px] bg-[#EF4444]/85 pointer-events-none z-10"
                        />
                      )}

                      {/* Barra / Marco */}
                      {effectiveSpan.unscheduled ? (
                        <button
                          type="button"
                          onClick={() => onOpenItem(item.id)}
                          className="relative z-10 ml-3 px-2 py-0.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8] border border-dashed border-[#D1D5DB] dark:border-[#303847] bg-white/90 hover:border-[#2563EB] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[2px] cursor-pointer"
                        >
                          Sem data definida — definir prazo
                        </button>
                      ) : effectiveSpan.isMilestone ? (
                        <button
                          type="button"
                          onPointerDown={(e) => startDrag('move', e)}
                          onClick={() => {
                            if (didDragRef.current) return;
                            onOpenItem(item.id);
                          }}
                          data-testid={`gantt-bar-${item.id}`}
                          style={{ left: `${barLeftPx + dayWidth / 2 - 6}px` }}
                          title={`${item.name} · ${formatShortDate(effectiveEndISO)}${
                            assignee ? ` · ${assignee.name}` : ''
                          }${canDragDates ? ' · Arraste para mover data' : ''}`}
                          className={`absolute z-10 flex items-center gap-2 group select-none ${
                            canDragDates ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                          }`}
                        >
                          <span
                            className={`w-3 h-3 rotate-45 border shrink-0 transition-transform group-hover:scale-110 ${
                              prog.isCompleted
                                ? 'bg-[#16A34A] border-[#15803D]'
                                : dueTone === 'overdue'
                                  ? 'bg-[#DC2626] border-[#B91C1C]'
                                  : 'bg-[#F59E0B] border-[#B45309]'
                            }`}
                          />
                          <span className="text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] whitespace-nowrap bg-white/90 px-1 rounded-[1px]">
                            {item.name}
                          </span>
                        </button>
                      ) : (
                        <div
                          data-testid={`gantt-bar-${item.id}`}
                          style={{
                            left: `${barLeftPx + 2}px`,
                            width: `${Math.max(18, barWidthPx - 4)}px`,
                          }}
                          className={`absolute z-10 h-[22px] rounded-[2px] overflow-hidden flex items-center select-none ${
                            dragState?.itemId === item.id ? 'ring-2 ring-[#111827] z-20 opacity-95' : 'hover:opacity-90'
                          } ${
                            item.itemType === 'etapa'
                              ? 'bg-[#334155] border border-[#1E293B]'
                              : prog.isCompleted
                                ? 'bg-[#16A34A] border border-[#15803D]'
                                : dueTone === 'overdue'
                                  ? 'bg-[#DC2626] border border-[#B91C1C]'
                                  : 'bg-[#2563EB] border border-[#1D4ED8]'
                          }`}
                        >
                          {(item.itemType === 'etapa' || (hasBreakdown && !prog.isCompleted && prog.percent > 0)) && (
                            <span
                              className="absolute inset-y-0 left-0 bg-[#16A34A]/85 pointer-events-none"
                              style={{ width: `${prog.percent}%` }}
                              aria-hidden="true"
                            />
                          )}

                          {canDragDates && (
                            <button
                              type="button"
                              aria-label={`Ajustar início de ${item.name}`}
                              data-testid={`gantt-resize-start-${item.id}`}
                              onPointerDown={(e) => startDrag('resize-start', e)}
                              onClick={(e) => e.stopPropagation()}
                              className="relative z-20 w-1.5 h-full shrink-0 cursor-ew-resize hover:bg-white/35"
                              title="Arraste para alterar a data de início"
                            />
                          )}

                          <button
                            type="button"
                            onPointerDown={(e) => startDrag('move', e)}
                            onClick={() => {
                              if (didDragRef.current) return;
                              onOpenItem(item.id);
                            }}
                            title={`${item.name} · ${prog.percent}% · ${formatShortDate(
                              effectiveSpan.startISO
                            )} → ${formatShortDate(effectiveSpan.endISO)}${
                              assignee ? ` · ${assignee.name}` : ''
                            }${canDragDates ? ' · Arraste para mover no calendário' : ''}`}
                            className={`relative z-10 flex-1 min-w-0 h-full px-1.5 text-[11px] font-medium text-white truncate flex items-center gap-1.5 text-left ${
                              canDragDates ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                            }`}
                          >
                            <span className="truncate">{item.name}</span>
                            {(hasChildren || hasBreakdown || item.itemType === 'etapa') && (
                              <span className="font-mono text-[10px] opacity-90 shrink-0 tabular-nums">
                                {prog.percent}%
                              </span>
                            )}
                          </button>

                          {canDragDates && (
                            <button
                              type="button"
                              aria-label={`Ajustar término de ${item.name}`}
                              data-testid={`gantt-resize-end-${item.id}`}
                              onPointerDown={(e) => startDrag('resize-end', e)}
                              onClick={(e) => e.stopPropagation()}
                              className="relative z-20 w-1.5 h-full shrink-0 cursor-ew-resize hover:bg-white/35"
                              title="Arraste para alterar a data de término"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
