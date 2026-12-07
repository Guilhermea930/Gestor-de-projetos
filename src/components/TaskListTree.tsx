import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Diamond,
  FileDown,
  GripVertical,
  Layers,
  Lock,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { ComputedProgress, ItemType, ListViewMode, Project, ScheduleStatus, TaskList, User, WorkItem } from '../types/pm';
import { getDependencySummary } from '../domain/dependencies';
import { getEffectiveItemStatus } from '../domain/views';
import {
  buildTreeMaps,
  computeBreakdownProgress,
  computeCollectionProgress,
  type MovePosition,
} from '../domain/hierarchy';
import { formatDurationCompact, getTotalDedicatedSeconds } from '../domain/timeTracking';
import {
  ROLE_METADATA,
  canAssumeItem,
  canCreateItems,
  canCreateItemsInList,
  canDeleteItems,
  canEditScheduleStructure,
  canManageProjectLists,
  canReassignTask,
  canToggleCompletion,
  getAllowedItemTypesForList,
  getAssignableUsers,
  getListType,
  isListVersioned,
} from '../domain/permissions';
import { computeAssistantRecommendation } from '../domain/workload';
import { AssigneePicker } from './AssigneePicker';
import { ViewModeMenuButton } from './ViewModeMenuButton';
import {
  ITEM_TYPE_LABEL,
  PRIORITY_COLOR,
  PRIORITY_LABEL,
  STATUS_LABEL,
  STATUS_STYLE,
  formatShortDate,
  getDueTone,
} from '../utils/format';

interface TaskListTreeProps {
  project?: Project;
  lists: TaskList[];
  items: WorkItem[];
  allItems: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  users: User[];
  usersById: Record<string, User>;
  currentUser: User;
  scheduleStatus: ScheduleStatus;
  referenceDateISO: string;
  selectedListId: string | null;
  onSelectList: (listId: string | null) => void;
  onToggleComplete: (itemId: string) => void;
  onAssumeItem: (itemId: string) => void;
  onUpdateItem: (
    itemId: string,
    patch: Partial<WorkItem>,
    logAction?: string,
    logDetail?: string
  ) => void;
  onQuickCreateItem: (data: {
    id?: string;
    projectId: string;
    listId: string;
    parentId: string | null;
    itemType: ItemType;
    name: string;
  }) => string;
  onOpenItem: (itemId: string) => void;
  onOpenCreateItem: (params: {
    listId: string;
    parentId: string | null;
    defaultType: 'etapa' | 'tarefa' | 'marco';
  }) => void;
  onOpenCreateList: () => void;
  onOpenEditList?: (list: TaskList) => void;
  onDeleteItem: (itemId: string) => void;
  onMoveWorkItem?: (draggedId: string, targetId: string, position: MovePosition) => void;
  selectedItemIds?: string[];
  onToggleSelectItem?: (itemId: string) => void;
  onToggleSelectListItems?: (itemIds: string[], selectAll: boolean) => void;
  listViewMode?: ListViewMode;
  onChangeListViewMode?: (mode: ListViewMode) => void;
  onExportTasksPDF?: () => void;
}

export function TaskListTree({
  project,
  lists,
  items,
  allItems,
  progressMap,
  users,
  usersById,
  currentUser,
  scheduleStatus,
  referenceDateISO,
  selectedListId,
  onSelectList,
  onToggleComplete,
  onAssumeItem,
  onUpdateItem,
  onQuickCreateItem,
  onOpenItem,
  onOpenCreateItem,
  onOpenCreateList,
  onOpenEditList,
  onDeleteItem,
  onMoveWorkItem,
  selectedItemIds = [],
  onToggleSelectItem,
  onToggleSelectListItems,
  listViewMode,
  onChangeListViewMode,
  onExportTasksPDF,
}: TaskListTreeProps) {
  const [collapsedNodes, setCollapsedNodes] = useState<Record<string, boolean>>({});
  const [quickDraftTitles, setQuickDraftTitles] = useState<Record<string, string>>({});
  const [inlineChildParentId, setInlineChildParentId] = useState<string | null>(null);
  const [inlineChildTitle, setInlineChildTitle] = useState('');
  const [referenceNowMs] = useState<number>(() => Date.now());
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ itemId: string; position: MovePosition } | null>(null);
  const [openCreateMenuListId, setOpenCreateMenuListId] = useState<string | null>(null);
  const createMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openCreateMenuListId) return;
    const handlePointerDown = (ev: MouseEvent) => {
      if (createMenuRef.current && !createMenuRef.current.contains(ev.target as Node)) {
        setOpenCreateMenuListId(null);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setOpenCreateMenuListId(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openCreateMenuListId]);

  const canCreate = canCreateItems(currentUser.role, project, currentUser);
  const canEditProjectLists = canManageProjectLists(currentUser.role, project, currentUser);
  const allowReassign = canReassignTask(currentUser.role, project, currentUser);
  const assignableUsers = useMemo(() => getAssignableUsers(users), [users]);
  const assistantRecommendation = useMemo(
    () =>
      computeAssistantRecommendation({
        users,
        allItems,
        progressMap,
      }),
    [users, allItems, progressMap]
  );
  const canSelectForBulk = currentUser.role !== 'visualizador' && Boolean(onToggleSelectItem);
  const selectedIdSet = new Set(selectedItemIds);

  const displayedLists = selectedListId
    ? lists.filter((l) => l.id === selectedListId)
    : lists;

  const { itemsById: allById } = buildTreeMaps(allItems);

  const toggleCollapse = (id: string) => {
    setCollapsedNodes((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (displayedLists.length === 0) {
    return (
      <div className="p-8 text-center bg-white border border-[#E4E6EB] m-4 rounded-[2px]">
        <p className="text-[13px] text-[#4B5563]">
          Nenhuma lista encontrada neste projeto.
        </p>
        {canEditProjectLists && (
          <button
            type="button"
            onClick={onOpenCreateList}
            className="mt-3 px-3 py-1.5 text-[12px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] rounded-[2px] cursor-pointer"
          >
            Criar primeira lista
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="w-full p-4 sm:p-5 space-y-5">
      {displayedLists.map((list) => {
        const listType = getListType(list);
        const listVersioned = isListVersioned(list);
        const canCreateForList = canCreateItemsInList(
          currentUser.role,
          scheduleStatus,
          list,
          project,
          currentUser
        );
        const allowedTypesForList = getAllowedItemTypesForList(list);
        const canDeleteForList = canDeleteItems(
          currentUser.role,
          scheduleStatus,
          listVersioned,
          project,
          currentUser
        );
        const allowScheduleDatesForList = canEditScheduleStructure(
          currentUser.role,
          scheduleStatus,
          listVersioned,
          project,
          currentUser
        );
        const canReorderForList = allowScheduleDatesForList && Boolean(onMoveWorkItem);
        const listItems = items.filter((i) => i.listId === list.id);
        const visibleIds = new Set(listItems.map((i) => i.id));
        const { childrenMap } = buildTreeMaps(listItems);

        // Roots in visible set: either parentId === null OR parentId is not in visibleIds (e.g. Assistente view)
        const roots = listItems
          .filter((i) => !i.parentId || !visibleIds.has(i.parentId))
          .sort((a, b) => a.order - b.order);

        const listProgress = computeCollectionProgress(
          allItems.filter((i) => i.listId === list.id && visibleIds.has(i.id)),
          allItems
        );

        const renderRow = (item: WorkItem, depth: number) => {
          const children = childrenMap[item.id] ?? [];
          const hasChildren = children.length > 0;
          const isCollapsed = collapsedNodes[item.id] ?? false;
          const prog = progressMap[item.id] ?? {
            percent: item.completed ? 100 : 0,
            completedUnits: item.completed ? 1 : 0,
            totalUnits: 1,
            isCompleted: item.completed,
          };
          const effectiveStatus = getEffectiveItemStatus(item, prog);
          const assignee = item.assigneeId ? usersById[item.assigneeId] : null;
          const dueTone = getDueTone(item.dueDate, prog.isCompleted, referenceDateISO);
          const depSummary = getDependencySummary(item.id, allItems, allById, progressMap);
          const isExecutor = canToggleCompletion(currentUser.role, item, currentUser.id);
          const allowComplete = isExecutor && !depSummary.isFinishBlocked;
          const allowAssume =
            canAssumeItem(currentUser.role, project, currentUser) &&
            item.assigneeId !== currentUser.id;
          const breakdown =
            !hasChildren && item.itemType !== 'etapa' ? computeBreakdownProgress(item) : null;
          const parentContext =
            item.parentId && !visibleIds.has(item.parentId) ? allById[item.parentId] : null;

          const indentPx = depth * 22;
          const isSelected = selectedIdSet.has(item.id);
          const isVisualizador = currentUser.role === 'visualizador';
          const isGestor = currentUser.role === 'gestor';
          const dedicatedSeconds = prog.isCompleted
            ? getTotalDedicatedSeconds(item.timeLogs, referenceNowMs)
            : 0;
          const isDropTarget = dropTarget?.itemId === item.id;
          const dropPosition = isDropTarget ? dropTarget.position : null;

          const resolveDropPosition = (clientY: number, rect: DOMRect): MovePosition => {
            const ratio = (clientY - rect.top) / Math.max(1, rect.height);
            if (item.itemType === 'etapa') {
              if (ratio < 0.28) return 'before';
              if (ratio > 0.72) return 'after';
              return 'inside';
            }
            return ratio < 0.5 ? 'before' : 'after';
          };

          return (
            <div key={item.id}>
              <div
                data-testid={`work-item-row-${item.id}`}
                onDragOver={(e) => {
                  if (!canReorderForList || !draggedItemId || draggedItemId === item.id) return;
                  const sourceItem = allById[draggedItemId];
                  if (!sourceItem || sourceItem.listId !== list.id) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  const nextPos = resolveDropPosition(
                    e.clientY,
                    e.currentTarget.getBoundingClientRect()
                  );
                  if (dropTarget?.itemId !== item.id || dropTarget.position !== nextPos) {
                    setDropTarget({ itemId: item.id, position: nextPos });
                  }
                }}
                onDragLeave={(e) => {
                  if (
                    dropTarget?.itemId === item.id &&
                    !e.currentTarget.contains(e.relatedTarget as Node | null)
                  ) {
                    setDropTarget(null);
                  }
                }}
                onDrop={(e) => {
                  if (!canReorderForList || !onMoveWorkItem) return;
                  const sourceId = draggedItemId || e.dataTransfer.getData('text/plain');
                  setDropTarget(null);
                  setDraggedItemId(null);
                  if (!sourceId || sourceId === item.id) return;
                  const sourceItem = allById[sourceId];
                  if (!sourceItem || sourceItem.listId !== list.id) return;
                  e.preventDefault();
                  const pos = resolveDropPosition(
                    e.clientY,
                    e.currentTarget.getBoundingClientRect()
                  );
                  onMoveWorkItem(sourceId, item.id, pos);
                }}
                className={`group grid grid-cols-[minmax(260px,1fr)_135px_108px_76px_195px_172px] items-center px-3 py-2 border-b border-[#E5E7EB] text-[12px] transition-colors ${
                  dropPosition === 'before'
                    ? 'border-t-2 border-t-[#2563EB]'
                    : dropPosition === 'after'
                      ? 'border-b-2 border-b-[#2563EB]'
                      : dropPosition === 'inside'
                        ? 'ring-1 ring-inset ring-[#2563EB] bg-[#EFF6FF]'
                        : isSelected
                          ? 'bg-[#EFF6FF] hover:bg-[#DBEAFE]/60'
                          : item.itemType === 'etapa'
                            ? 'bg-[#F8FAFC] hover:bg-[#F1F5F9]'
                            : 'bg-white hover:bg-[#F9FAFB]'
                } ${draggedItemId === item.id ? 'opacity-50' : ''}`}
              >
                {/* Col 1: Alça + Seleção + Hierarquia + Nome */}
                <div className="flex items-center min-w-0 pr-3">
                  {canReorderForList && (
                    <span
                      role="button"
                      tabIndex={0}
                      draggable
                      data-testid={`drag-handle-${item.id}`}
                      aria-label={`Arrastar ${item.name} para reorganizar`}
                      title="Arrastar para reordenar ou mover para dentro de uma etapa"
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', item.id);
                        setDraggedItemId(item.id);
                      }}
                      onDragEnd={() => {
                        setDraggedItemId(null);
                        setDropTarget(null);
                      }}
                      className="p-0.5 mr-1 text-[#9CA3AF] hover:text-[#374151] cursor-grab active:cursor-grabbing shrink-0"
                    >
                      <GripVertical className="w-3 h-3" />
                    </span>
                  )}
                  {canSelectForBulk && (
                    <input
                      type="checkbox"
                      data-testid={`select-item-checkbox-${item.id}`}
                      checked={isSelected}
                      onChange={() => onToggleSelectItem?.(item.id)}
                      aria-label={`Selecionar ${item.name}`}
                      className="w-3.5 h-3.5 rounded-[2px] border-[#D1D5DB] accent-[#2563EB] cursor-pointer shrink-0 mr-2"
                    />
                  )}
                  <div
                    className="flex items-center gap-1.5 min-w-0 flex-1"
                    style={{ paddingLeft: `${indentPx}px` }}
                  >
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={() => toggleCollapse(item.id)}
                      aria-label={`Alternar filhos de ${item.name}`}
                      className="p-0.5 text-[#6B7280] hover:text-[#111827] shrink-0 cursor-pointer"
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

                  {/* Checkbox de conclusão (oculto para perfil visualizador) */}
                  {!isVisualizador && (
                    <button
                      type="button"
                      disabled={!allowComplete}
                      onClick={() => onToggleComplete(item.id)}
                      title={
                        depSummary.isFinishBlocked
                          ? `Bloqueada para concluir por: ${depSummary.activeBlockers.map((b) => b.name).join(', ')}`
                          : !isExecutor
                            ? 'Somente o executor atribuído pode finalizar esta atividade.'
                            : undefined
                      }
                      aria-label={
                        depSummary.isFinishBlocked
                          ? `${item.name} bloqueada por pendências`
                          : prog.isCompleted
                            ? `Desmarcar conclusão de ${item.name}`
                            : `Concluir ${item.name}`
                      }
                      className={`w-4 h-4 rounded-[2px] border flex items-center justify-center shrink-0 transition-colors ${
                        prog.isCompleted
                          ? 'bg-[#16A34A] border-[#16A34A] text-white'
                          : depSummary.isFinishBlocked
                            ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#DC2626] cursor-not-allowed'
                            : allowComplete
                              ? 'bg-white border-[#9CA3AF] hover:border-[#111827] cursor-pointer'
                              : 'bg-[#F3F4F6] border-[#D1D5DB] cursor-not-allowed opacity-60'
                      }`}
                    >
                      {prog.isCompleted ? (
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      ) : depSummary.isFinishBlocked ? (
                        <Lock className="w-2.5 h-2.5" />
                      ) : null}
                    </button>
                  )}

                  {item.itemType === 'marco' && (
                    <Diamond className="w-3 h-3 text-[#B45309] shrink-0" />
                  )}

                  <div className="min-w-0 flex-1 flex items-center gap-1.5">
                    <span className="text-[10px] font-mono uppercase text-[#6B7280] shrink-0">
                      {ITEM_TYPE_LABEL[item.itemType]}
                    </span>
                    {item.itemType === 'etapa' &&
                      typeof item.weight === 'number' &&
                      item.weight > 0 &&
                      item.weight !== 1 && (
                        <span
                          title={`Peso da etapa no cálculo total: ${item.weight}`}
                          className="px-1 py-0 text-[10px] font-mono border border-[#CBD5E1] bg-white text-[#475569] rounded-[2px] shrink-0"
                        >
                          peso {item.weight}
                        </span>
                      )}
                    <button
                      type="button"
                      onClick={() => onOpenItem(item.id)}
                      className={`text-left truncate hover:text-[#2563EB] cursor-pointer ${
                        item.itemType === 'etapa'
                          ? 'font-semibold text-[#111827]'
                          : 'font-medium text-[#1F2937]'
                      } ${prog.isCompleted ? 'line-through text-[#6B7280]' : ''}`}
                    >
                      {item.name}
                    </button>
                    {isGestor && prog.isCompleted && dedicatedSeconds > 0 && (
                      <span
                        data-testid={`completed-time-${item.id}`}
                        title="Tempo total registrado nesta atividade concluída"
                        className="text-[11px] font-mono text-[#1D4ED8] shrink-0 tabular-nums"
                      >
                        · {formatDurationCompact(dedicatedSeconds)}
                      </span>
                    )}
                    {parentContext && (
                      <span className="text-[11px] text-[#9CA3AF] truncate">
                        ({parentContext.name})
                      </span>
                    )}
                    {(depSummary.isStartBlocked || depSummary.isFinishBlocked) && (
                      <span
                        data-testid={`blocked-badge-${item.id}`}
                        title={`Dependências ativas: ${depSummary.activeBlockerEntries
                          .map((entry) => `[${entry.type}] ${entry.item.name}`)
                          .join(', ')}`}
                        className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#DC2626] shrink-0"
                      >
                        <Lock className="w-2.5 h-2.5" />
                        <span>Bloqueada ({depSummary.activeBlockers.length})</span>
                      </span>
                    )}
                    {depSummary.activeBlocking.length > 0 && (
                      <span
                        data-testid={`blocking-badge-${item.id}`}
                        title={`Bloqueia: ${depSummary.activeBlocking.map((b) => b.name).join(', ')}`}
                        className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#B45309] shrink-0"
                      >
                        <ArrowRight className="w-2.5 h-2.5" />
                        <span>Bloqueia {depSummary.activeBlocking.length}</span>
                      </span>
                    )}
                    {item.attachments.length > 0 && (
                      <span
                        className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#6B7280] shrink-0"
                        title={`${item.attachments.length} anexo(s)`}
                      >
                        <Paperclip className="w-3 h-3" />
                        {item.attachments.length}
                      </span>
                    )}
                  </div>
                  </div>
                </div>

                {/* Col 2: Progresso proporcional */}
                <div className="flex items-center gap-2 pr-3">
                  {hasChildren || item.itemType === 'etapa' ? (
                    <>
                      <div className="flex-1 h-1.5 bg-[#E5E7EB] rounded-[1px] overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            prog.percent === 100 ? 'bg-[#16A34A]' : 'bg-[#2563EB]'
                          }`}
                          style={{ width: `${prog.percent}%` }}
                        />
                      </div>
                      <span
                        data-testid={`progress-${item.id}`}
                        className="text-[11px] font-mono font-medium text-[#111827] tabular-nums whitespace-nowrap"
                      >
                        {prog.percent}%
                        {hasChildren ? ` (${prog.completedUnits}/${prog.totalUnits})` : ''}
                      </span>
                    </>
                  ) : breakdown ? (
                    <div
                      className="flex items-center gap-1.5"
                      title={`Assentamentos da atividade: ${breakdown.completedUnits}/${breakdown.totalUnits} (${breakdown.percent}%)`}
                    >
                      <div
                        data-testid={`breakdown-mini-bar-${item.id}`}
                        className="w-12 h-1 bg-[#E5E7EB] rounded-[1px] overflow-hidden shrink-0"
                      >
                        <div
                          className={`h-full transition-all ${
                            prog.percent === 100 ? 'bg-[#16A34A]' : 'bg-[#3B82F6]'
                          }`}
                          style={{ width: `${prog.percent}%` }}
                        />
                      </div>
                      <span
                        data-testid={`progress-${item.id}`}
                        className="text-[10px] font-mono text-[#4B5563] tabular-nums whitespace-nowrap"
                      >
                        {prog.percent}% ({breakdown.completedUnits}/{breakdown.totalUnits})
                      </span>
                    </div>
                  ) : (
                    <span className="text-[11px] font-mono text-[#6B7280] tabular-nums">
                      {prog.percent}%
                    </span>
                  )}
                </div>

                {/* Col 3: Status */}
                <div className="pr-2">
                  <span
                    className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded-[2px] whitespace-nowrap ${
                      STATUS_STYLE[effectiveStatus]
                    }`}
                  >
                    {STATUS_LABEL[effectiveStatus]}
                  </span>
                </div>

                {/* Col 4: Prioridade */}
                <div className="pr-2">
                  <span className={`text-[11px] font-medium ${PRIORITY_COLOR[item.priority]}`}>
                    {PRIORITY_LABEL[item.priority]}
                  </span>
                </div>

                {/* Col 5: Responsável editável na lista + botão Assumir */}
                <div className="flex items-center justify-between gap-1.5 pr-2 min-w-0">
                  {allowReassign ? (
                    <div className="flex items-center gap-1 min-w-0 flex-1">
                      <AssigneePicker
                        variant="inline"
                        ariaLabel={`Responsável de ${item.name}`}
                        testId={`row-assignee-picker-${item.id}`}
                        value={item.assigneeId ?? null}
                        users={assignableUsers}
                        recommendation={assistantRecommendation}
                        onChange={(nextAssigneeId) => {
                          const targetUser = nextAssigneeId ? usersById[nextAssigneeId] : null;
                          onUpdateItem(
                            item.id,
                            { assigneeId: nextAssigneeId },
                            'Responsável alterado',
                            targetUser
                              ? `Atribuído para ${targetUser.name}.`
                              : 'Responsável removido.'
                          );
                        }}
                      />
                    </div>
                  ) : assignee ? (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-5 h-5 bg-[#E5E7EB] text-[#1F2937] text-[10px] font-semibold flex items-center justify-center rounded-[2px] shrink-0">
                        {assignee.initials}
                      </span>
                      <span className="text-[12px] text-[#374151] truncate">
                        {assignee.name}
                      </span>
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#9CA3AF]">Sem responsável</span>
                  )}
                  {allowAssume && !assignee && (
                    <button
                      type="button"
                      onClick={() => onAssumeItem(item.id)}
                      title="Assumir atividade"
                      className="px-1.5 py-0.5 text-[10px] font-medium border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] rounded-[2px] flex items-center gap-0.5 shrink-0 cursor-pointer"
                    >
                      <UserPlus className="w-2.5 h-2.5" />
                      <span>Assumir</span>
                    </button>
                  )}
                </div>

                {/* Col 6: Vencimento editável na lista + Ações rápidas */}
                <div className="flex items-center justify-end gap-1.5">
                  <div className="w-[116px] shrink-0 flex justify-end">
                    {allowScheduleDatesForList ? (
                      <input
                        type="date"
                        aria-label={`Prazo de ${item.name}`}
                        value={item.dueDate ?? ''}
                        onChange={(e) => {
                          const nextDate = e.target.value || null;
                          onUpdateItem(
                            item.id,
                            { dueDate: nextDate },
                            'Prazo atualizado',
                            nextDate
                              ? `Vencimento definido para ${nextDate}.`
                              : 'Data de vencimento removida.'
                          );
                        }}
                        className={`w-full px-1 py-0.5 text-right text-[11px] font-mono tabular-nums border border-transparent hover:border-[#D1D5DB] focus:border-[#2563EB] bg-transparent focus:bg-white rounded-[2px] focus:outline-none cursor-pointer ${
                          dueTone === 'overdue'
                            ? 'text-[#DC2626] font-semibold'
                            : dueTone === 'soon'
                              ? 'text-[#D97706] font-medium'
                              : 'text-[#4B5563]'
                        }`}
                      />
                    ) : (
                      <span
                        className={`px-1 text-[11px] font-mono tabular-nums whitespace-nowrap text-right ${
                          dueTone === 'overdue'
                            ? 'text-[#DC2626] font-semibold'
                            : dueTone === 'soon'
                              ? 'text-[#D97706] font-medium'
                              : 'text-[#4B5563]'
                        }`}
                      >
                        {formatShortDate(item.dueDate)}
                      </span>
                    )}
                  </div>

                  <div className="w-[46px] shrink-0 flex items-center justify-end gap-0.5">
                    {canCreateForList && item.itemType !== 'marco' && (
                      <button
                        type="button"
                        onClick={() => {
                          setCollapsedNodes((prev) => ({ ...prev, [item.id]: false }));
                          setInlineChildParentId(item.id);
                          setInlineChildTitle('');
                        }}
                        aria-label={`Adicionar tarefa filha em ${item.name}`}
                        title="Adicionar tarefa abaixo"
                        className="opacity-35 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#6B7280] hover:text-[#111827] hover:bg-[#E5E7EB] rounded-[2px] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {canDeleteForList && (
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        aria-label={`Excluir ${item.name}`}
                        title="Excluir item"
                        className="opacity-35 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#9CA3AF] hover:text-[#DC2626] rounded-[2px] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {!isCollapsed && children.map((child) => renderRow(child, depth + 1))}

              {!isCollapsed && canCreateForList && inlineChildParentId === item.id && (
                <div
                  data-testid={`child-quick-add-${item.id}`}
                  className="grid grid-cols-[minmax(260px,1fr)_135px_108px_76px_195px_172px] items-center px-3 py-1.5 border-b border-[#E5E7EB] bg-[#F8FAFC] text-[12px]"
                >
                  <div
                    className="flex items-center gap-1.5 min-w-0 pr-3 col-span-6"
                    style={{ paddingLeft: `${(depth + 1) * 22}px` }}
                  >
                    <span className="w-4 shrink-0" />
                    <span className="w-4 h-4 rounded-[2px] border border-dashed border-[#9CA3AF] flex items-center justify-center shrink-0 text-[#6B7280]">
                      <Plus className="w-2.5 h-2.5" />
                    </span>
                    <span className="text-[10px] font-mono uppercase text-[#6B7280] shrink-0">
                      Tarefa
                    </span>
                    <input
                      type="text"
                      autoFocus
                      data-testid={`child-quick-input-${item.id}`}
                      aria-label={`Nova tarefa filha em ${item.name}`}
                      value={inlineChildTitle}
                      onChange={(e) => setInlineChildTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = inlineChildTitle.trim();
                          if (!trimmed) return;
                          onQuickCreateItem({
                            projectId: item.projectId,
                            listId: item.listId,
                            parentId: item.id,
                            itemType: 'tarefa',
                            name: trimmed,
                          });
                          setInlineChildTitle('');
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setInlineChildParentId(null);
                          setInlineChildTitle('');
                        }
                      }}
                      placeholder={`Nova tarefa em ${item.name} (Enter para adicionar)...`}
                      className="flex-1 min-w-0 px-2 py-1 text-[12px] bg-white border border-[#2563EB] rounded-[2px] text-[#111827] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!inlineChildTitle.trim()}
                      onClick={() => {
                        const trimmed = inlineChildTitle.trim();
                        if (!trimmed) return;
                        onQuickCreateItem({
                          projectId: item.projectId,
                          listId: item.listId,
                          parentId: item.id,
                          itemType: 'tarefa',
                          name: trimmed,
                        });
                        setInlineChildTitle('');
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] disabled:opacity-40 rounded-[2px] cursor-pointer shrink-0"
                    >
                      Adicionar
                    </button>
                    <button
                      type="button"
                      aria-label="Fechar adição rápida de tarefa filha"
                      onClick={() => {
                        setInlineChildParentId(null);
                        setInlineChildTitle('');
                      }}
                      className="p-1 text-[#6B7280] hover:text-[#111827] rounded-[2px] cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        };

        return (
          <section
            key={list.id}
            aria-label={`Lista ${list.name}`}
            className="bg-white border border-[#D1D5DB] rounded-[4px]"
          >
            {/* Cabeçalho da Lista */}
            <div className="px-3 py-2.5 bg-[#F3F4F6] border-b border-[#D1D5DB] rounded-t-[4px] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                <h3 className="text-[13px] font-semibold text-[#111827] truncate">
                  {list.name}
                </h3>
                {listType === 'cronograma' ? (
                  <span
                    data-testid={`list-type-badge-${list.id}`}
                    className="px-1.5 py-0.5 text-[10px] font-medium border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] rounded-[2px] shrink-0"
                  >
                    Lista Cronograma
                  </span>
                ) : listType === 'tarefas_adicionais' ? (
                  <span
                    data-testid={`list-unversioned-badge-${list.id}`}
                    className="px-1.5 py-0.5 text-[10px] font-medium border border-[#CBD5E1] bg-white text-[#475569] rounded-[2px] shrink-0"
                  >
                    Tarefas adicionais · sem versionamento
                  </span>
                ) : (
                  <span
                    data-testid={`list-unversioned-badge-${list.id}`}
                    className="px-1.5 py-0.5 text-[10px] font-medium border border-[#E5E7EB] bg-white text-[#6B7280] rounded-[2px] shrink-0"
                  >
                    Ações extras · sem versionamento · fora dos relatórios · só tarefas
                  </span>
                )}
                {canCreate && !canCreateForList && (
                  <span
                    data-testid={`list-locked-insert-badge-${list.id}`}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium border border-[#CBD5E1] bg-white text-[#475569] rounded-[2px] shrink-0"
                  >
                    <Lock className="w-2.5 h-2.5" />
                    <span>Inclusões bloqueadas</span>
                  </span>
                )}
                {canEditProjectLists && onOpenEditList && (
                  <button
                    type="button"
                    data-testid={`edit-list-btn-${list.id}`}
                    onClick={() => onOpenEditList(list)}
                    aria-label={`Editar lista ${list.name}`}
                    title="Configurações da lista (nome e tipo)"
                    className="p-1 text-[#6B7280] hover:text-[#111827] hover:bg-[#E5E7EB] rounded-[2px] cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                <div className="flex items-center gap-2">
                  <div className="w-20 h-1.5 bg-[#D1D5DB] rounded-[1px] overflow-hidden">
                    <div
                      className="h-full bg-[#16A34A]"
                      style={{ width: `${listProgress.percent}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-[#374151] tabular-nums">
                    {listProgress.percent}% concluído
                  </span>
                </div>
              </div>

              {(canCreateForList ||
                (listViewMode && onChangeListViewMode) ||
                onExportTasksPDF) && (
                <div className="flex items-center gap-1.5 shrink-0">
                  {onExportTasksPDF && (
                    <button
                      type="button"
                      data-testid={`export-project-tasks-pdf-btn-${list.id}`}
                      onClick={onExportTasksPDF}
                      title="Exportar hierarquia de tarefas e marcos visíveis em PDF"
                      aria-label="Exportar tarefas do projeto em PDF"
                      className="h-7 w-7 inline-flex items-center justify-center bg-white text-[#374151] hover:text-[#111827] hover:bg-[#F9FAFB] border border-[#D1D5DB] rounded-[4px] transition-colors cursor-pointer shrink-0"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {listViewMode && onChangeListViewMode && (
                    <ViewModeMenuButton
                      mode={listViewMode}
                      onChange={onChangeListViewMode}
                      testId={`list-view-mode-trigger-${list.id}`}
                    />
                  )}
                  {canCreateForList && (
                    <div
                      ref={openCreateMenuListId === list.id ? createMenuRef : null}
                      className="relative shrink-0"
                    >
                      <button
                        type="button"
                        data-testid={`list-add-menu-trigger-${list.id}`}
                        onClick={() =>
                          setOpenCreateMenuListId((prev) => (prev === list.id ? null : list.id))
                        }
                        aria-label={`Adicionar item em ${list.name}`}
                        aria-haspopup="menu"
                        aria-expanded={openCreateMenuListId === list.id}
                        title="Adicionar etapa, marco ou tarefa"
                        className="h-7 w-7 inline-flex items-center justify-center bg-[#18191C] text-white hover:bg-[#2C2E33] rounded-[4px] transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>

                      {openCreateMenuListId === list.id && (
                        <div
                          role="menu"
                          aria-label={`Escolher tipo de item para ${list.name}`}
                          data-testid={`list-add-menu-${list.id}`}
                          className="absolute right-0 top-full mt-1.5 w-48 z-30 bg-white border border-[#D1D5DB] rounded-[4px] shadow-md py-1"
                        >
                          <div className="px-2.5 py-1 text-[11px] font-medium text-[#6B7280] border-b border-[#F1F3F5]">
                            O que deseja adicionar?
                          </div>
                          {allowedTypesForList.includes('etapa') && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenCreateMenuListId(null);
                                onOpenCreateItem({
                                  listId: list.id,
                                  parentId: null,
                                  defaultType: 'etapa',
                                });
                              }}
                              className="w-full px-2.5 py-1.5 text-left text-[12px] font-medium text-[#111827] hover:bg-[#F3F4F6] flex items-center gap-2 transition-colors cursor-pointer"
                            >
                              <Layers className="w-3.5 h-3.5 text-[#4B5563] shrink-0" />
                              <span>Etapa</span>
                            </button>
                          )}
                          {allowedTypesForList.includes('marco') && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenCreateMenuListId(null);
                                onOpenCreateItem({
                                  listId: list.id,
                                  parentId: null,
                                  defaultType: 'marco',
                                });
                              }}
                              className="w-full px-2.5 py-1.5 text-left text-[12px] font-medium text-[#111827] hover:bg-[#F3F4F6] flex items-center gap-2 transition-colors cursor-pointer"
                            >
                              <Diamond className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                              <span>Marco</span>
                            </button>
                          )}
                          {allowedTypesForList.includes('tarefa') && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenCreateMenuListId(null);
                                onOpenCreateItem({
                                  listId: list.id,
                                  parentId: null,
                                  defaultType: 'tarefa',
                                });
                              }}
                              className="w-full px-2.5 py-1.5 text-left text-[12px] font-medium text-[#111827] hover:bg-[#F3F4F6] flex items-center gap-2 transition-colors cursor-pointer"
                            >
                              <CheckSquare className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                              <span>Tarefa</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="overflow-x-auto rounded-b-[4px]">
              <div className="min-w-[980px]">
                {/* Cabeçalho das Colunas */}
                <div className="grid grid-cols-[minmax(260px,1fr)_135px_108px_76px_195px_172px] items-center px-3 py-1.5 bg-[#FAFAFA] border-b border-[#E5E7EB] text-[11px] font-medium text-[#6B7280]">
                  <div className="flex items-center">
                    {canSelectForBulk && listItems.length > 0 && (() => {
                      const listItemIds = listItems.map((it) => it.id);
                      const selectedInListCount = listItemIds.filter((id) => selectedIdSet.has(id)).length;
                      const allSelected = selectedInListCount === listItemIds.length;
                      const someSelected = selectedInListCount > 0 && !allSelected;
                      return (
                        <input
                          type="checkbox"
                          ref={(el) => {
                            if (el) el.indeterminate = someSelected;
                          }}
                          data-testid={`select-all-list-${list.id}`}
                          checked={allSelected}
                          onChange={() => onToggleSelectListItems?.(listItemIds, !allSelected)}
                          aria-label={`Selecionar todos os itens de ${list.name}`}
                          className="w-3.5 h-3.5 rounded-[2px] border-[#D1D5DB] accent-[#2563EB] cursor-pointer shrink-0 mr-2"
                        />
                      );
                    })()}
                    <span>Etapa / Tarefa / Marco</span>
                  </div>
                  <div>Progresso</div>
                  <div>Status</div>
                  <div>Prioridade</div>
                  <div>Responsável</div>
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="w-[116px] text-right">Vencimento</span>
                    <span className="w-[46px] shrink-0" />
                  </div>
                </div>

                {/* Linhas + Última linha de criação automática */}
                <div>
                  {roots.length === 0 ? (
                    <div className="px-4 py-5 text-center text-[12px] text-[#6B7280] border-b border-[#E5E7EB]">
                      Nenhum item corresponde aos filtros atuais nesta lista.
                    </div>
                  ) : (
                    roots.map((root) => renderRow(root, 0))
                  )}

                  {canCreateForList && (() => {
                    const draftTitle = quickDraftTitles[list.id] ?? '';
                    const submitBottomQuickAdd = () => {
                      const trimmed = draftTitle.trim();
                      if (!trimmed) return;
                      onQuickCreateItem({
                        projectId: list.projectId,
                        listId: list.id,
                        parentId: null,
                        itemType: 'tarefa',
                        name: trimmed,
                      });
                      setQuickDraftTitles((prev) => ({
                        ...prev,
                        [list.id]: '',
                      }));
                    };
                    return (
                      <div
                        data-testid={`quick-add-row-${list.id}`}
                        className="grid grid-cols-[minmax(260px,1fr)_135px_108px_76px_195px_172px] items-center px-3 py-2 border-b border-[#E5E7EB] bg-[#FAFAFA] hover:bg-[#F3F4F6]/60 text-[12px]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0 pr-3 col-span-6">
                          <span className="w-4 shrink-0" />
                          <span className="w-4 h-4 rounded-[2px] border border-dashed border-[#CBD5E1] flex items-center justify-center shrink-0 text-[#9CA3AF]">
                            <Plus className="w-2.5 h-2.5" />
                          </span>
                          <div className="min-w-0 flex-1 flex items-center gap-1.5">
                            <span className="text-[10px] font-mono uppercase text-[#9CA3AF] shrink-0">
                              Tarefa
                            </span>
                            <input
                              type="text"
                              data-testid={`quick-add-input-${list.id}`}
                              aria-label={`Adicionar tarefa na última linha de ${list.name}`}
                              value={draftTitle}
                              onChange={(e) =>
                                setQuickDraftTitles((prev) => ({
                                  ...prev,
                                  [list.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  submitBottomQuickAdd();
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setQuickDraftTitles((prev) => ({
                                    ...prev,
                                    [list.id]: '',
                                  }));
                                }
                              }}
                              placeholder="Escreva aqui para criar uma nova tarefa (Enter para adicionar)..."
                              className="flex-1 min-w-0 px-2 py-1 text-[12px] text-[#111827] placeholder:text-[#9CA3AF] bg-white border border-[#E5E7EB] focus:border-[#2563EB] rounded-[2px] focus:outline-none"
                            />
                            <button
                              type="button"
                              data-testid={`quick-add-submit-${list.id}`}
                              disabled={!draftTitle.trim()}
                              onClick={submitBottomQuickAdd}
                              className="px-2.5 py-1 text-[11px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] disabled:opacity-40 rounded-[2px] cursor-pointer shrink-0"
                            >
                              Adicionar
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
