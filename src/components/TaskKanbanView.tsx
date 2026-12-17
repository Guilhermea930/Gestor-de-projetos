import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Diamond,
  Lock,
  Paperclip,
  Plus,
  UserPlus,
} from 'lucide-react';
import type {
  ComputedProgress,
  EffortConfig,
  ItemStatus,
  Project,
  ScheduleStatus,
  TaskList,
  User,
  WorkItem,
} from '../types/pm';
import { getDependencySummary } from '../domain/dependencies';
import {
  buildTreeMaps,
  computeBreakdownProgress,
  getChecklistCompletionBlock,
} from '../domain/hierarchy';
import { KANBAN_COLUMNS, groupItemsByKanban } from '../domain/views';
import {
  canAssumeItem,
  canCreateItemsInList,
  canEditOperationalFields,
  canToggleCompletion,
  canViewImpediments,
} from '../domain/permissions';
import { getImpedimentTooltipSummary, hasOpenImpediments } from '../domain/impediments';
import { DEFAULT_EFFORT_CONFIG, formatEffortHours } from '../domain/effortAllocation';
import { AssumeToCompleteModal } from './AssumeToCompleteModal';
import { EffortPicker } from './EffortPicker';
import {
  ITEM_TYPE_LABEL,
  PRIORITY_COLOR,
  PRIORITY_LABEL,
  STATUS_LABEL,
  formatShortDate,
  getDueTone,
} from '../utils/format';

interface TaskKanbanViewProps {
  project?: Project;
  lists: TaskList[];
  items: WorkItem[];
  allItems: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  usersById: Record<string, User>;
  currentUser: User;
  scheduleStatus?: ScheduleStatus;
  referenceDateISO: string;
  selectedListId: string | null;
  onToggleComplete: (itemId: string) => void;
  onChangeStatus: (itemId: string, nextStatus: ItemStatus) => void;
  onAssumeItem: (itemId: string) => void;
  onUpdateItem?: (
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
  effortConfig?: EffortConfig;
}

export function TaskKanbanView({
  project,
  lists,
  items,
  allItems,
  progressMap,
  usersById,
  currentUser,
  scheduleStatus = 'em_planejamento',
  referenceDateISO,
  selectedListId,
  onToggleComplete,
  onChangeStatus,
  onAssumeItem,
  onUpdateItem,
  onOpenItem,
  onOpenCreateItem,
  effortConfig = DEFAULT_EFFORT_CONFIG,
}: TaskKanbanViewProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<ItemStatus | null>(null);
  const [assumePromptItem, setAssumePromptItem] = useState<WorkItem | null>(null);

  const listsById = Object.fromEntries(lists.map((l) => [l.id, l]));
  const { itemsById: allById, childrenMap: allChildrenMap } = buildTreeMaps(allItems);

  const scopedItems = selectedListId
    ? items.filter((i) => i.listId === selectedListId)
    : items;

  const grouped = groupItemsByKanban(scopedItems, progressMap);
  const defaultCreateListId = selectedListId
    ? canCreateItemsInList(
        currentUser.role,
        scheduleStatus,
        listsById[selectedListId],
        project,
        currentUser
      )
      ? selectedListId
      : ''
    : lists.find((l) =>
        canCreateItemsInList(currentUser.role, scheduleStatus, l, project, currentUser)
      )?.id ?? '';

  return (
    <div className="flex-1 w-full p-4 sm:p-5 flex flex-col min-h-0">
      <div
        data-testid="kanban-board"
        className="flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5 items-stretch"
      >
        {KANBAN_COLUMNS.map((col) => {
          const colItems = grouped[col.status];
          const isDropActive = dragOverCol === col.status;

          return (
            <section
              key={col.status}
              aria-label={`Coluna ${col.label}`}
              data-testid={`kanban-col-${col.status}`}
              onDragOver={(e) => {
                if (!draggingId) return;
                e.preventDefault();
                if (dragOverCol !== col.status) setDragOverCol(col.status);
              }}
              onDragLeave={() => {
                if (dragOverCol === col.status) setDragOverCol(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const droppedId = e.dataTransfer.getData('text/plain') || draggingId;
                setDragOverCol(null);
                setDraggingId(null);
                if (droppedId) {
                  const targetItem = scopedItems.find((i) => i.id === droppedId);
                  if (
                    targetItem &&
                    canEditOperationalFields(currentUser.role, targetItem, currentUser.id, project)
                  ) {
                    const targetDep = getDependencySummary(
                      targetItem.id,
                      allItems,
                      allById,
                      progressMap
                    );
                    const isExecutor = canToggleCompletion(
                      currentUser.role,
                      targetItem,
                      currentUser.id
                    );
                    const targetAllowAssume =
                      canAssumeItem(currentUser.role, project, currentUser) &&
                      targetItem.assigneeId !== currentUser.id;
                    if (
                      (col.status === 'concluido' || col.status === 'encerrado') &&
                      targetDep.isFinishBlocked
                    ) {
                      return;
                    }
                    if (
                      col.status === 'concluido' &&
                      getChecklistCompletionBlock(targetItem.id, allItems).blocked
                    ) {
                      return;
                    }
                    if (
                      (col.status === 'concluido' ||
                        col.status === 'encerrado' ||
                        targetItem.completed ||
                        targetItem.status === 'encerrado') &&
                      !isExecutor
                    ) {
                      if (targetAllowAssume) {
                        setAssumePromptItem(targetItem);
                      }
                      return;
                    }
                    if (
                      (col.status === 'em_andamento' || col.status === 'revisao') &&
                      targetDep.isStartBlocked
                    ) {
                      return;
                    }
                    onChangeStatus(droppedId, col.status);
                  }
                }
              }}
              className={`bg-[#F7F8FA] dark:bg-[#11151C] border rounded-[4px] flex flex-col min-h-[420px] transition-colors ${
                isDropActive
                  ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-[#172554]/55'
                  : 'border-[#D1D5DB] dark:border-[#303847]'
              }`}
            >
              {/* Cabeçalho da coluna */}
              <div className="px-3 py-2.5 bg-white dark:bg-[#161B22] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-[1px] shrink-0"
                    style={{ backgroundColor: col.accentHex }}
                    aria-hidden="true"
                  />
                  <h3 className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
                    {col.label}
                  </h3>
                  <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
                    {colItems.length}
                  </span>
                </div>

                {defaultCreateListId && col.status === 'pendente' && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCreateItem({
                        listId: defaultCreateListId,
                        parentId: null,
                        defaultType: 'tarefa',
                      })
                    }
                    aria-label="Nova ação em Pendente"
                    title="Nova ação"
                    className="w-6 h-6 inline-flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Cartões da coluna */}
              <div className="p-2 space-y-2 flex-1">
                {colItems.length === 0 ? (
                  <div className="py-8 px-3 text-center text-[11px] text-[#9CA3AF] dark:text-[#64748B] border border-dashed border-[#D1D5DB] dark:border-[#303847] bg-white/60 rounded-[2px]">
                    Nenhum item em {col.label.toLowerCase()}.
                  </div>
                ) : (
                  colItems.map((item) => {
                    const prog = progressMap[item.id] ?? {
                      percent: item.completed ? 100 : 0,
                      completedUnits: item.completed ? 1 : 0,
                      totalUnits: 1,
                      isCompleted: item.completed,
                    };
                    const hasChildren = (allChildrenMap[item.id] ?? []).length > 0;
                    const assignee = item.assigneeId ? usersById[item.assigneeId] : null;
                    const parentItem = item.parentId ? allById[item.parentId] : null;
                    const listName = listsById[item.listId]?.name ?? 'Lista';
                    const dueTone = getDueTone(
                      item.dueDate,
                      prog.isCompleted,
                      referenceDateISO
                    );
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
                    const allowStatusEdit = canEditOperationalFields(
                      currentUser.role,
                      item,
                      currentUser.id,
                      project
                    );
                    const allowAssume =
                      canAssumeItem(currentUser.role, project, currentUser) &&
                      item.assigneeId !== currentUser.id;
                    const breakdown =
                      !hasChildren && item.itemType !== 'etapa'
                        ? computeBreakdownProgress(item)
                        : null;

                    return (
                      <article
                        key={item.id}
                        data-testid={`kanban-card-${item.id}`}
                        draggable={allowStatusEdit}
                        onDragStart={(e) => {
                          setDraggingId(item.id);
                          e.dataTransfer.setData('text/plain', item.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverCol(null);
                        }}
                        className={`group bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] p-3 space-y-2 hover:border-[#9CA3AF] dark:hover:border-[#475569] transition-colors ${
                          allowStatusEdit ? 'cursor-grab active:cursor-grabbing' : ''
                        } ${draggingId === item.id ? 'opacity-60' : ''}`}
                      >
                        {/* Kicker discreto sem pills */}
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                          <div className="truncate min-w-0">
                            <span>{listName}</span>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono">{ITEM_TYPE_LABEL[item.itemType]}</span>
                            {parentItem && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="text-[#9CA3AF] dark:text-[#64748B]">{parentItem.name}</span>
                              </>
                            )}
                          </div>
                          {item.attachments.length > 0 && (
                            <span
                              className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8] shrink-0"
                              title={`${item.attachments.length} anexo(s)`}
                            >
                              <Paperclip className="w-3 h-3" />
                              {item.attachments.length}
                            </span>
                          )}
                        </div>

                        {/* Checkbox + Título */}
                        <div className="flex items-start gap-2">
                          {currentUser.role !== 'visualizador' && (() => {
                            const canPromptAssume =
                              !isExecutor && allowAssume && (prog.isCompleted || !isFinishBlocked);
                            return (
                              <button
                                type="button"
                                disabled={!allowComplete && !canPromptAssume}
                                onClick={() => {
                                  if (!isExecutor) {
                                    if (allowAssume) {
                                      setAssumePromptItem(item);
                                    }
                                    return;
                                  }
                                  onToggleComplete(item.id);
                                }}
                                title={
                                  !prog.isCompleted && depSummary.isFinishBlocked
                                    ? `Bloqueada para concluir por: ${depSummary.activeBlockers.map((b) => b.name).join(', ')}`
                                    : !prog.isCompleted && checklistBlock.blocked
                                      ? (checklistBlock.message ?? 'Preencha o checklist obrigatório antes de finalizar.')
                                      : undefined
                                }
                                aria-label={
                                  !prog.isCompleted && isFinishBlocked
                                    ? `${item.name} bloqueada para conclusão`
                                    : prog.isCompleted
                                      ? `Desmarcar conclusão de ${item.name}`
                                      : `Concluir ${item.name}`
                                }
                                className={`mt-0.5 w-4 h-4 rounded-[2px] border flex items-center justify-center shrink-0 transition-colors ${
                                  prog.isCompleted
                                    ? 'bg-[#16A34A] border-[#16A34A] text-white cursor-pointer'
                                    : isFinishBlocked
                                      ? 'bg-[#FEF2F2] dark:bg-[#450A0A]/55 border-[#FCA5A5] dark:border-[#B91C1C]/60 text-[#DC2626] dark:text-[#F87171] cursor-not-allowed'
                                      : allowComplete || canPromptAssume
                                        ? 'bg-white dark:bg-[#161B22] border-[#9CA3AF] dark:border-[#475569] hover:border-[#111827] dark:hover:border-[#64748B] cursor-pointer'
                                        : 'bg-[#F3F4F6] dark:bg-[#1E2430] border-[#D1D5DB] dark:border-[#303847] cursor-not-allowed opacity-60'
                                }`}
                              >
                                {prog.isCompleted ? (
                                  <Check className="w-3 h-3 stroke-[2.5]" />
                                ) : isFinishBlocked ? (
                                  <Lock className="w-2.5 h-2.5" />
                                ) : null}
                              </button>
                            );
                          })()}

                          <div className="min-w-0 flex-1 flex items-start gap-1">
                            {item.itemType === 'marco' && (
                              <Diamond className="w-3 h-3 text-[#B45309] dark:text-[#FCD34D] mt-0.5 shrink-0" />
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenItem(item.id)}
                              className={`text-left text-[13px] leading-snug hover:text-[#2563EB] dark:hover:text-[#93C5FD] cursor-pointer ${
                                prog.isCompleted
                                  ? 'line-through text-[#6B7280] dark:text-[#94A3B8]'
                                  : 'font-medium text-[#111827] dark:text-[#F1F5F9]'
                              }`}
                            >
                              {item.name}
                            </button>
                            {canViewImpediments(currentUser.role) && hasOpenImpediments(item) && (
                              <span
                                data-testid={`kanban-impediment-indicator-${item.id}`}
                                title={getImpedimentTooltipSummary(item)}
                                aria-label={getImpedimentTooltipSummary(item)}
                                className="inline-flex items-center text-[#D97706]/80 dark:text-[#FBBF24]/80 mt-0.5 shrink-0"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                              </span>
                            )}
                          </div>
                        </div>

                        {(depSummary.isBlocked || depSummary.activeBlocking.length > 0) && (
                          <div className="flex flex-wrap items-center gap-2.5 text-[10px]">
                            {depSummary.isBlocked && (
                              <span
                                data-testid={`kanban-blocked-${item.id}`}
                                title={`Bloqueada por: ${depSummary.activeBlockers.map((b) => b.name).join(', ')}`}
                                className="inline-flex items-center gap-1 font-medium text-[#DC2626] dark:text-[#F87171]"
                              >
                                <Lock className="w-2.5 h-2.5 shrink-0" />
                                <span>Bloqueada ({depSummary.activeBlockers.length})</span>
                              </span>
                            )}
                            {depSummary.activeBlocking.length > 0 && (
                              <span
                                data-testid={`kanban-blocking-${item.id}`}
                                title={`Bloqueia: ${depSummary.activeBlocking.map((b) => b.name).join(', ')}`}
                                className="inline-flex items-center gap-1 font-medium text-[#B45309] dark:text-[#FCD34D]"
                              >
                                <ArrowRight className="w-2.5 h-2.5 shrink-0" />
                                <span>Bloqueia {depSummary.activeBlocking.length}</span>
                              </span>
                            )}
                          </div>
                        )}

                        {/* Progresso proporcional (etapa/pai maior; quebra da atividade menor) */}
                        {hasChildren || item.itemType === 'etapa' ? (
                          <div className="flex items-center gap-2 pt-0.5">
                            <div className="flex-1 h-1.5 bg-[#E5E7EB] dark:bg-[#2B3240] rounded-[1px] overflow-hidden">
                              <div
                                className={`h-full ${
                                  prog.percent === 100 ? 'bg-[#16A34A]' : 'bg-[#2563EB]'
                                }`}
                                style={{ width: `${prog.percent}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-mono text-[#374151] dark:text-[#CBD5E1] tabular-nums whitespace-nowrap">
                              {prog.percent}%
                              {hasChildren ? ` (${prog.completedUnits}/${prog.totalUnits})` : ''}
                            </span>
                          </div>
                        ) : breakdown ? (
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <div className="w-12 h-1 bg-[#E5E7EB] dark:bg-[#2B3240] rounded-[1px] overflow-hidden shrink-0">
                              <div
                                className={`h-full ${
                                  prog.percent === 100 ? 'bg-[#16A34A]' : 'bg-[#3B82F6]'
                                }`}
                                style={{ width: `${prog.percent}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-mono text-[#4B5563] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                              {prog.percent}% ({breakdown.completedUnits}/{breakdown.totalUnits})
                            </span>
                          </div>
                        ) : null}

                        {/* Rodapé: Prioridade, Vencimento, Responsável e Seletor de coluna */}
                        <div className="pt-2 border-t border-[#F1F3F5] dark:border-[#1E2430] flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className={`font-medium ${PRIORITY_COLOR[item.priority]}`}>
                              {PRIORITY_LABEL[item.priority]}
                            </span>
                            <span aria-hidden="true" className="text-[#D1D5DB]">
                              ·
                            </span>
                            <span
                              className={`font-mono tabular-nums ${
                                dueTone === 'overdue'
                                  ? 'text-[#DC2626] dark:text-[#F87171] font-semibold'
                                  : dueTone === 'soon'
                                    ? 'text-[#D97706] dark:text-[#FBBF24] font-medium'
                                    : 'text-[#4B5563] dark:text-[#94A3B8]'
                              }`}
                            >
                              {formatShortDate(item.dueDate)}
                            </span>
                            {!hasChildren && onUpdateItem && (
                              <>
                                <span aria-hidden="true" className="text-[#D1D5DB]">
                                  ·
                                </span>
                                <EffortPicker
                                  variant="compact-inline"
                                  align="left"
                                  effortSize={item.effortSize ?? null}
                                  estimatedHours={item.estimatedHours ?? null}
                                  effortConfig={effortConfig}
                                  disabled={!allowStatusEdit}
                                  itemName={item.name}
                                  testId={`kanban-effort-picker-${item.id}`}
                                  onChange={(next) => {
                                    onUpdateItem(
                                      item.id,
                                      {
                                        effortSize: next.effortSize,
                                        estimatedHours: next.estimatedHours,
                                      },
                                      next.effortSize ? 'Esforço atualizado' : 'Esforço removido',
                                      next.effortSize && next.estimatedHours !== null
                                        ? next.effortSize === 'manual'
                                          ? `Esforço manual definido para ${formatEffortHours(next.estimatedHours)} úteis.`
                                          : `Esforço definido para ${next.effortSize} (${formatEffortHours(next.estimatedHours)} úteis).`
                                        : 'Estimativa de esforço removida.'
                                    );
                                  }}
                                />
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {assignee ? (
                              <span
                                title={assignee.name}
                                className="w-5 h-5 bg-[#E5E7EB] dark:bg-[#2B3240] text-[#1F2937] dark:text-[#E2E8F0] text-[10px] font-semibold flex items-center justify-center rounded-[2px]"
                              >
                                {assignee.initials}
                              </span>
                            ) : allowAssume ? (
                              <button
                                type="button"
                                onClick={() => onAssumeItem(item.id)}
                                className="px-1.5 py-0.5 text-[10px] font-medium border border-[#BFDBFE] dark:border-[#1D4ED8]/50 bg-[#EFF6FF] dark:bg-[#172554]/55 text-[#1D4ED8] dark:text-[#93C5FD] hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/60 rounded-[2px] flex items-center gap-0.5 cursor-pointer"
                              >
                                <UserPlus className="w-2.5 h-2.5" />
                                <span>Assumir</span>
                              </button>
                            ) : (
                              <span className="text-[10px] text-[#9CA3AF] dark:text-[#64748B]">Sem resp.</span>
                            )}

                            {allowStatusEdit && (
                              <select
                                aria-label={`Alterar status de ${item.name}`}
                                value={col.status}
                                onChange={(e) => {
                                  const nextStatus = e.target.value as ItemStatus;
                                  const isCompletionChange =
                                    nextStatus === 'concluido' ||
                                    nextStatus === 'encerrado' ||
                                    item.completed ||
                                    item.status === 'encerrado';
                                  if (isCompletionChange && !isExecutor) {
                                    if (allowAssume) {
                                      setAssumePromptItem(item);
                                    }
                                    return;
                                  }
                                  onChangeStatus(item.id, nextStatus);
                                }}
                                className="min-w-0 max-w-[136px] truncate text-[11px] border border-[#D1D5DB] dark:border-[#303847] bg-[#F9FAFB] dark:bg-[#1C212B] text-[#374151] dark:text-[#CBD5E1] px-1.5 py-0.5 rounded-[2px] cursor-pointer focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                              >
                                {KANBAN_COLUMNS.map((opt) => {
                                  const blockedByChecklist =
                                    opt.status === 'concluido' && checklistBlock.blocked;
                                  const blockedByFinish =
                                    ((opt.status === 'concluido' || opt.status === 'encerrado') &&
                                      (depSummary.isFinishBlocked ||
                                        (!isExecutor && !allowAssume))) ||
                                    blockedByChecklist;
                                  const blockedByStart =
                                    (opt.status === 'em_andamento' || opt.status === 'revisao') &&
                                    depSummary.isStartBlocked;
                                  const blockedReopen =
                                    item.completed &&
                                    !isExecutor &&
                                    !allowAssume &&
                                    opt.status !== col.status;
                                  const optionDisabled =
                                    blockedByFinish || blockedByStart || blockedReopen;
                                  return (
                                    <option
                                      key={opt.status}
                                      value={opt.status}
                                      disabled={optionDisabled}
                                    >
                                      {depSummary.isFinishBlocked &&
                                      (opt.status === 'concluido' || opt.status === 'encerrado')
                                        ? `${STATUS_LABEL[opt.status]} (bloqueada)`
                                        : blockedByChecklist
                                          ? `${STATUS_LABEL[opt.status]} (checklist obrigatório pendente)`
                                          : blockedByStart
                                            ? `${STATUS_LABEL[opt.status]} (aguardando início)`
                                            : STATUS_LABEL[opt.status]}
                                    </option>
                                  );
                                })}
                              </select>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>

      {assumePromptItem && (
        <AssumeToCompleteModal
          itemName={assumePromptItem.name}
          canAssume={
            canAssumeItem(currentUser.role, project, currentUser) &&
            assumePromptItem.assigneeId !== currentUser.id
          }
          onAssume={() => onAssumeItem(assumePromptItem.id)}
          onClose={() => setAssumePromptItem(null)}
        />
      )}
    </div>
  );
}
