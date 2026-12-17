import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CornerDownRight,
  Diamond,
  FileDown,
  GripVertical,
  Layers,
  LayoutTemplate,
  Lock,
  Paperclip,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { ComputedProgress, EffortConfig, ItemType, ListViewMode, Project, ScheduleStatus, TaskList, User, WorkItem } from '../types/pm';
import { getDependencySummary } from '../domain/dependencies';
import {
  collectExpandableItemIds,
  getEffectiveItemStatus,
  getVisibleBreakdownItems,
  updateCollapsedNodesMap,
} from '../domain/views';
import {
  buildTreeMaps,
  computeBreakdownProgress,
  computeCollectionProgress,
  getChecklistCompletionBlock,
  type MovePosition,
} from '../domain/hierarchy';
import { formatDurationCompact, getTotalDedicatedSeconds } from '../domain/timeTracking';
import {
  ROLE_METADATA,
  canArchiveProjectLists,
  canAssumeItem,
  canCreateItems,
  canCreateItemsInList,
  canDeleteItems,
  canDeleteProjectLists,
  canEditBreakdown,
  canEditOperationalFields,
  canEditScheduleStructure,
  canManageProjectLists,
  canReassignTask,
  canToggleCompletion,
  canViewImpediments,
  getAllowedItemTypesForList,
  getAssignableUsers,
  getListType,
  isListVersioned,
} from '../domain/permissions';
import { getImpedimentTooltipSummary, hasOpenImpediments } from '../domain/impediments';
import { RECURRENCE_SHORT_LABEL, canItemUseRecurrence } from '../domain/recurrence';
import {
  applyBreakdownAllocation,
  resolveBreakdownAllocation,
  type BreakdownAllocationValue,
} from '../domain/breakdownAllocation';
import { computeAssistantRecommendation } from '../domain/workload';
import { DEFAULT_EFFORT_CONFIG, formatEffortHours } from '../domain/effortAllocation';
import { AssigneePicker } from './AssigneePicker';
import { AssumeToCompleteModal } from './AssumeToCompleteModal';
import { BreakdownAllocatorPicker } from './BreakdownAllocatorPicker';
import { DateInputBR } from './DateInputBR';
import { EffortPicker } from './EffortPicker';
import { HoverTooltip } from './HoverTooltip';
import { LIST_TYPE_SHORT_LABEL, ListTypeIcon } from './ListTypeIcon';
import { ViewModeMenuButton } from './ViewModeMenuButton';
import { isoToBR } from '../utils/dateInput';
import {
  ITEM_TYPE_LABEL,
  PRIORITY_COLOR,
  PRIORITY_LABEL,
  STATUS_DOT_STYLE,
  STATUS_LABEL,
  STATUS_TEXT_STYLE,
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
  onOpenArchiveList?: (list: TaskList) => void;
  onOpenDeleteList?: (list: TaskList) => void;
  onDeleteItem: (itemId: string) => void;
  onMoveWorkItem?: (draggedId: string, targetId: string, position: MovePosition) => void;
  selectedItemIds?: string[];
  onToggleSelectItem?: (itemId: string) => void;
  onToggleSelectListItems?: (itemIds: string[], selectAll: boolean) => void;
  listViewMode?: ListViewMode;
  onChangeListViewMode?: (mode: ListViewMode) => void;
  onExportTasksPDF?: () => void;
  onSaveListAsTemplate?: (list: TaskList) => void;
  renderScheduleControl?: (list: TaskList) => ReactNode;
  effortConfig?: EffortConfig;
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
  onOpenArchiveList,
  onOpenDeleteList,
  onDeleteItem,
  onMoveWorkItem,
  selectedItemIds = [],
  onToggleSelectItem,
  onToggleSelectListItems,
  listViewMode,
  onChangeListViewMode,
  onExportTasksPDF,
  onSaveListAsTemplate,
  renderScheduleControl,
  effortConfig = DEFAULT_EFFORT_CONFIG,
}: TaskListTreeProps) {
  const [collapsedNodes, setCollapsedNodes] = useState<Record<string, boolean>>({});
  const [quickDraftTitles, setQuickDraftTitles] = useState<Record<string, string>>({});
  const [inlineChildParentId, setInlineChildParentId] = useState<string | null>(null);
  const [inlineChildTitle, setInlineChildTitle] = useState('');
  const [referenceNowMs] = useState<number>(() => Date.now());
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ itemId: string; position: MovePosition } | null>(null);
  const [openCreateMenuListId, setOpenCreateMenuListId] = useState<string | null>(null);
  const [assumePromptItem, setAssumePromptItem] = useState<WorkItem | null>(null);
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
  const canArchiveListsForProject = canArchiveProjectLists(currentUser.role, project, currentUser);
  const canDeleteListsForProject = canDeleteProjectLists(currentUser.role, project, currentUser);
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
      <div className="p-8 text-center bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] m-4 rounded-[2px]">
        <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8]">
          Nenhuma lista encontrada neste projeto.
        </p>
        {canEditProjectLists && (
          <button
            type="button"
            onClick={onOpenCreateList}
            className="mt-3 px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] cursor-pointer"
          >
            Criar primeira lista
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="w-full p-4 sm:p-5 space-y-4">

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
        const listExpandableIds = collectExpandableItemIds(listItems);
        const hasListExpandable = listExpandableIds.length > 0;
        const isListAllExpanded =
          !hasListExpandable || listExpandableIds.every((id) => !collapsedNodes[id]);
        const isListAllCollapsed =
          hasListExpandable && listExpandableIds.every((id) => Boolean(collapsedNodes[id]));

        const handleExpandList = () => {
          setCollapsedNodes((prev) => updateCollapsedNodesMap(prev, listExpandableIds, false));
        };

        const handleCollapseList = () => {
          setCollapsedNodes((prev) => updateCollapsedNodesMap(prev, listExpandableIds, true));
        };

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
          const checklistBlock = getChecklistCompletionBlock(item.id, allItems);
          const isExecutor = canToggleCompletion(currentUser.role, item, currentUser.id);
          const isFinishBlocked = depSummary.isFinishBlocked || checklistBlock.blocked;
          const allowComplete = isExecutor && (prog.isCompleted || !isFinishBlocked);
          const allowAssume =
            canAssumeItem(currentUser.role, project, currentUser) &&
            item.assigneeId !== currentUser.id;
          const breakdown =
            !hasChildren && item.itemType !== 'etapa' ? computeBreakdownProgress(item) : null;
          const visibleBreakdowns = getVisibleBreakdownItems(item, hasChildren);
          const hasBreakdownItems = visibleBreakdowns.length > 0;
          const isExpandable = hasChildren || hasBreakdownItems;
          const allowBreakdownToggle = canEditBreakdown(
            currentUser.role,
            item,
            currentUser.id,
            project
          );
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
                className={`group grid grid-cols-[minmax(260px,1fr)_135px_108px_76px_195px_172px] items-center px-3 border-l-[3px] border-b text-[12px] transition-all ${
                  item.itemType === 'etapa' ? 'py-2.5' : 'py-2'
                } ${
                  dropPosition === 'before'
                    ? 'border-t-2 border-t-[#2563EB] border-l-transparent border-b-[#E5E7EB] dark:border-b-[#252C38]'
                    : dropPosition === 'after'
                      ? 'border-b-2 border-b-[#2563EB] border-l-transparent'
                      : dropPosition === 'inside'
                        ? 'ring-1 ring-inset ring-[#2563EB] bg-[#EFF6FF] dark:bg-[#172554]/55 border-l-[#2563EB] border-b-[#E5E7EB] dark:border-b-[#252C38]'
                        : isSelected
                          ? 'bg-[#EFF6FF] dark:bg-[#172554]/55 hover:bg-[#DBEAFE]/60 border-l-[#2563EB] border-b-[#E5E7EB] dark:border-b-[#252C38]'
                          : item.itemType === 'etapa'
                            ? 'bg-[#F1F5F9]/90 dark:bg-[#1C2330] hover:bg-[#E7EEF7]/90 dark:hover:bg-[#222C3D] border-l-[#64748B]/60 dark:border-l-[#60A5FA]/55 border-b-[#D5DDE8] dark:border-b-[#2B3548]'
                            : 'bg-white dark:bg-[#161B22] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] border-l-transparent border-b-[#E5E7EB] dark:border-b-[#252C38]'
                } ${
                  draggedItemId === item.id
                    ? 'opacity-50'
                    : prog.isCompleted && !isSelected
                      ? 'opacity-55 hover:opacity-85'
                      : ''
                }`}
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
                      className="p-0.5 mr-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#374151] cursor-grab active:cursor-grabbing shrink-0"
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
                      className="w-3.5 h-3.5 rounded-[2px] border-[#D1D5DB] dark:border-[#303847] accent-[#2563EB] cursor-pointer shrink-0 mr-2"
                    />
                  )}
                  <div
                    className="flex items-center gap-1.5 min-w-0 flex-1"
                    style={{ paddingLeft: `${indentPx}px` }}
                  >
                  {isExpandable ? (
                    <button
                      type="button"
                      onClick={() => toggleCollapse(item.id)}
                      aria-label={
                        hasChildren
                          ? `Alternar filhos de ${item.name}`
                          : `Alternar assentamentos de ${item.name}`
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

                  {/* Checkbox de conclusão (oculto para perfil visualizador) */}
                  {!isVisualizador && (() => {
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
                        className={`w-4 h-4 rounded-[2px] border flex items-center justify-center shrink-0 transition-colors ${
                          prog.isCompleted
                            ? 'bg-[#5CA87B] border-[#5CA87B] text-white cursor-pointer'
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

                  {item.itemType === 'etapa' && (
                    <Layers className="w-3.5 h-3.5 text-[#475569] dark:text-[#93C5FD] shrink-0" />
                  )}

                  {item.itemType === 'marco' && (
                    <Diamond className="w-3 h-3 text-[#B45309] dark:text-[#FCD34D] shrink-0" />
                  )}

                  <div className="min-w-0 flex-1 flex items-center gap-1.5">
                    <span
                      className={`font-mono uppercase shrink-0 ${
                        item.itemType === 'etapa'
                          ? 'text-[10px] font-semibold tracking-[0.03em] text-[#475569] dark:text-[#94A3B8]'
                          : 'text-[9.5px] text-[#9CA3AF] dark:text-[#64748B]'
                      }`}
                    >
                      {ITEM_TYPE_LABEL[item.itemType]}
                    </span>
                    {item.itemType === 'etapa' &&
                      typeof item.weight === 'number' &&
                      item.weight > 0 &&
                      item.weight !== 1 && (
                        <span
                          title={`Peso da etapa no cálculo total: ${item.weight}`}
                          className="px-1 py-0 text-[10px] font-mono border border-[#CBD5E1] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#475569] dark:text-[#94A3B8] rounded-[2px] shrink-0"
                        >
                          peso {item.weight}
                        </span>
                      )}
                    <button
                      type="button"
                      onClick={() => onOpenItem(item.id)}
                      className={`text-left truncate hover:text-[#2563EB] dark:hover:text-[#93C5FD] cursor-pointer ${
                        item.itemType === 'etapa'
                          ? 'text-[12.5px] font-semibold tracking-[-0.01em] text-[#0F172A] dark:text-[#F8FAFC]'
                          : item.itemType === 'marco'
                            ? 'text-[12px] font-medium text-[#1F2937] dark:text-[#E2E8F0]'
                            : 'text-[12px] font-normal text-[#1F2937] dark:text-[#E2E8F0]'
                      } ${prog.isCompleted ? 'line-through text-[#6B7280] dark:text-[#94A3B8]' : ''}`}
                    >
                      {item.name}
                    </button>
                    {canViewImpediments(currentUser.role) && hasOpenImpediments(item) && (
                      <span
                        data-testid={`impediment-indicator-${item.id}`}
                        title={getImpedimentTooltipSummary(item)}
                        aria-label={getImpedimentTooltipSummary(item)}
                        className="inline-flex items-center text-[#D97706]/80 dark:text-[#FBBF24]/80 shrink-0"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    )}
                    {isGestor && prog.isCompleted && dedicatedSeconds > 0 && (
                      <span
                        data-testid={`completed-time-${item.id}`}
                        title="Tempo total registrado nesta atividade concluída"
                        className="text-[11px] font-mono text-[#1D4ED8] dark:text-[#93C5FD] shrink-0 tabular-nums"
                      >
                        · {formatDurationCompact(dedicatedSeconds)}
                      </span>
                    )}
                    {parentContext && (
                      <span className="text-[11px] text-[#9CA3AF] dark:text-[#64748B] truncate">
                        ({parentContext.name})
                      </span>
                    )}
                    {(depSummary.isStartBlocked || depSummary.isFinishBlocked) && (
                      <span
                        data-testid={`blocked-badge-${item.id}`}
                        title={`Dependências ativas: ${depSummary.activeBlockerEntries
                          .map((entry) => `[${entry.type}] ${entry.item.name}`)
                          .join(', ')}`}
                        className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#DC2626] dark:text-[#F87171] shrink-0"
                      >
                        <Lock className="w-2.5 h-2.5" />
                        <span>Bloqueada ({depSummary.activeBlockers.length})</span>
                      </span>
                    )}
                    {depSummary.activeBlocking.length > 0 && (
                      <span
                        data-testid={`blocking-badge-${item.id}`}
                        title={`Bloqueia: ${depSummary.activeBlocking.map((b) => b.name).join(', ')}`}
                        className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#B45309] dark:text-[#FCD34D] shrink-0"
                      >
                        <ArrowRight className="w-2.5 h-2.5" />
                        <span>Bloqueia {depSummary.activeBlocking.length}</span>
                      </span>
                    )}
                    {item.recurrence?.frequency && canItemUseRecurrence(item, list) && (
                      <span
                        data-testid={`recurrence-indicator-${item.id}`}
                        title={`Tarefa recorrente (${RECURRENCE_SHORT_LABEL[item.recurrence.frequency]}) — gera próxima ocorrência ao concluir`}
                        className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#2563EB] dark:text-[#60A5FA] shrink-0"
                      >
                        <Repeat className="w-2.5 h-2.5" />
                        <span>{RECURRENCE_SHORT_LABEL[item.recurrence.frequency]}</span>
                      </span>
                    )}
                    {!prog.isCompleted && checklistBlock.ownRemaining > 0 && (
                      <span
                        data-testid={`checklist-pending-badge-${item.id}`}
                        title={checklistBlock.message ?? 'Checklist obrigatório pendente'}
                        className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#B45309] dark:text-[#FCD34D] shrink-0"
                      >
                        <CheckSquare className="w-2.5 h-2.5" />
                        <span>
                          Checklist {checklistBlock.ownCompleted}/{checklistBlock.ownTotal}
                        </span>
                      </span>
                    )}
                    {item.attachments.length > 0 && (
                      <span
                        className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8] shrink-0"
                        title={`${item.attachments.length} anexo(s)`}
                      >
                        <Paperclip className="w-3 h-3" />
                        {item.attachments.length}
                      </span>
                    )}
                    {!hasChildren && (
                      <EffortPicker
                        variant="compact-inline"
                        align="left"
                        effortSize={item.effortSize ?? null}
                        estimatedHours={item.estimatedHours ?? null}
                        effortConfig={effortConfig}
                        disabled={
                          !canEditOperationalFields(
                            currentUser.role,
                            item,
                            currentUser.id,
                            project
                          )
                        }
                        itemName={item.name}
                        testId={`row-effort-picker-${item.id}`}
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
                    )}
                  </div>
                  </div>
                </div>

                {/* Col 2: Progresso proporcional (hierarquia visual: Etapa > Atividade > Assentamento) */}
                <div className="flex items-center gap-1.5 pr-3">
                  {item.itemType === 'etapa' ? (
                    <>
                      <div className="w-[56px] h-[5px] bg-[#E5E7EB]/90 dark:bg-[#252C38] rounded-full overflow-hidden shrink-0">
                        <div
                          className={`h-full rounded-full transition-all ${
                            prog.percent === 100
                              ? 'bg-[#7BC49A] dark:bg-[#529E73]/80'
                              : 'bg-[#7BA4E0] dark:bg-[#5E8BD4]/80'
                          }`}
                          style={{ width: `${prog.percent}%` }}
                        />
                      </div>
                      <span
                        data-testid={`progress-${item.id}`}
                        className="text-[10.5px] font-mono font-medium text-[#4B5563] dark:text-[#94A3B8] tabular-nums whitespace-nowrap"
                      >
                        {prog.percent}%
                        {hasChildren ? ` (${prog.completedUnits}/${prog.totalUnits})` : ''}
                      </span>
                    </>
                  ) : hasChildren ? (
                    <>
                      <div className="w-10 h-[3.5px] bg-[#E5E7EB]/85 dark:bg-[#252C38] rounded-full overflow-hidden shrink-0">
                        <div
                          className={`h-full rounded-full transition-all ${
                            prog.percent === 100
                              ? 'bg-[#8ECFA9] dark:bg-[#5BA87C]/70'
                              : 'bg-[#93B4E8] dark:bg-[#6892D6]/70'
                          }`}
                          style={{ width: `${prog.percent}%` }}
                        />
                      </div>
                      <span
                        data-testid={`progress-${item.id}`}
                        className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8] tabular-nums whitespace-nowrap"
                      >
                        {prog.percent}% ({prog.completedUnits}/{prog.totalUnits})
                      </span>
                    </>
                  ) : breakdown ? (
                    <div
                      className="flex items-center gap-1.5"
                      title={`Assentamentos da atividade: ${breakdown.completedUnits}/${breakdown.totalUnits} (${breakdown.percent}%)`}
                    >
                      <div
                        data-testid={`breakdown-mini-bar-${item.id}`}
                        className="w-10 h-[3.5px] bg-[#E5E7EB]/85 dark:bg-[#252C38] rounded-full overflow-hidden shrink-0"
                      >
                        <div
                          className={`h-full rounded-full transition-all ${
                            prog.percent === 100
                              ? 'bg-[#8ECFA9] dark:bg-[#5BA87C]/70'
                              : 'bg-[#93B4E8] dark:bg-[#6892D6]/70'
                          }`}
                          style={{ width: `${prog.percent}%` }}
                        />
                      </div>
                      <span
                        data-testid={`progress-${item.id}`}
                        className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8] tabular-nums whitespace-nowrap"
                      >
                        {prog.percent}% ({breakdown.completedUnits}/{breakdown.totalUnits})
                      </span>
                    </div>
                  ) : (
                    <span className="text-[10.5px] font-mono text-[#9CA3AF] dark:text-[#64748B] tabular-nums">
                      {prog.percent}%
                    </span>
                  )}
                </div>

                {/* Col 3: Status (discreto: ponto sutil + texto, sem caixa chamativa) */}
                <div className="pr-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-normal whitespace-nowrap ${
                      STATUS_TEXT_STYLE[effectiveStatus]
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_DOT_STYLE[effectiveStatus]}`}
                      aria-hidden="true"
                    />
                    <span>{STATUS_LABEL[effectiveStatus]}</span>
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
                      <span className="w-5 h-5 bg-[#E5E7EB] dark:bg-[#2B3240] text-[#1F2937] dark:text-[#E2E8F0] text-[10px] font-semibold flex items-center justify-center rounded-[2px] shrink-0">
                        {assignee.initials}
                      </span>
                      <span className="text-[12px] text-[#374151] dark:text-[#CBD5E1] truncate">
                        {assignee.name}
                      </span>
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#9CA3AF] dark:text-[#64748B]">Sem responsável</span>
                  )}
                  {allowAssume && !assignee && (
                    <button
                      type="button"
                      onClick={() => onAssumeItem(item.id)}
                      title="Assumir atividade"
                      aria-label={`Assumir atividade ${item.name}`}
                      className="p-1 border border-[#BFDBFE] dark:border-[#1D4ED8]/50 bg-[#EFF6FF] dark:bg-[#172554]/55 text-[#1D4ED8] dark:text-[#93C5FD] hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/60 rounded-[2px] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <UserPlus className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Col 6: Vencimento editável na lista + Ações rápidas */}
                <div className="flex items-center justify-end gap-1.5">
                  <div className="w-[116px] shrink-0 flex justify-end">
                    {allowScheduleDatesForList ? (
                      <DateInputBR
                        compact
                        ariaLabel={`Prazo de ${item.name}`}
                        value={item.dueDate ?? ''}
                        onChange={(val) => {
                          const nextDate = val || null;
                          onUpdateItem(
                            item.id,
                            { dueDate: nextDate },
                            'Prazo atualizado',
                            nextDate
                              ? `Vencimento definido para ${isoToBR(nextDate)}.`
                              : 'Data de vencimento removida.'
                          );
                        }}
                        className={`w-full px-1 py-0.5 text-right text-[11px] font-mono tabular-nums border border-transparent hover:border-[#D1D5DB] dark:hover:border-[#475569] focus:border-[#2563EB] dark:focus:border-[#60A5FA] bg-transparent focus:bg-white dark:focus:bg-[#161B22] rounded-[2px] focus:outline-none cursor-pointer ${
                          dueTone === 'overdue'
                            ? 'text-[#DC2626] dark:text-[#F87171] font-semibold'
                            : dueTone === 'soon'
                              ? 'text-[#D97706] dark:text-[#FBBF24] font-medium'
                              : 'text-[#4B5563] dark:text-[#94A3B8]'
                        }`}
                      />
                    ) : (
                      <span
                        className={`px-1 text-[11px] font-mono tabular-nums whitespace-nowrap text-right ${
                          dueTone === 'overdue'
                            ? 'text-[#DC2626] dark:text-[#F87171] font-semibold'
                            : dueTone === 'soon'
                              ? 'text-[#D97706] dark:text-[#FBBF24] font-medium'
                              : 'text-[#4B5563] dark:text-[#94A3B8]'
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
                        className="opacity-35 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#E5E7EB] dark:hover:bg-[#2A3241] rounded-[2px] cursor-pointer"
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
                        className="opacity-35 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] rounded-[2px] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {!isCollapsed && children.map((child) => renderRow(child, depth + 1))}

              {!isCollapsed &&
                hasBreakdownItems &&
                visibleBreakdowns.map((sub) => {
                  const subDone = Boolean(sub.completed);
                  const handleToggleBreakdownRow = () => {
                    if (!allowBreakdownToggle) return;
                    const nextList = visibleBreakdowns.map((b) =>
                      b.id === sub.id ? { ...b, completed: !b.completed } : b
                    );
                    onUpdateItem(
                      item.id,
                      { breakdownItems: nextList },
                      !subDone ? 'Assentamento concluído' : 'Assentamento reaberto',
                      `${!subDone ? 'Concluiu' : 'Reabriu'} o assentamento "${sub.title}" (${sub.weight}%) em "${item.name}".`
                    );
                  };
                  const handleUpdateBreakdownAllocation = (nextAlloc: BreakdownAllocationValue) => {
                    if (!allowBreakdownToggle) return;
                    const updatedSub = applyBreakdownAllocation(sub, nextAlloc);
                    const nextList = visibleBreakdowns.map((b) =>
                      b.id === sub.id ? updatedSub : b
                    );
                    const resolved = resolveBreakdownAllocation(updatedSub, usersById);
                    onUpdateItem(
                      item.id,
                      { breakdownItems: nextList },
                      'Alocação do assentamento atualizada',
                      resolved.kind !== 'none'
                        ? `Assentamento "${sub.title}" alocado com ${resolved.label} (${resolved.kind === 'internal' ? 'Interno' : 'Externo'}).`
                        : `Alocação removida do assentamento "${sub.title}".`
                    );
                  };

                  return (
                    <div
                      key={sub.id}
                      data-testid={`breakdown-row-${item.id}-${sub.id}`}
                      className={`grid grid-cols-[minmax(260px,1fr)_135px_108px_76px_195px_172px] items-center px-3 py-1.5 border-l-[3px] border-l-transparent border-b border-[#EEF0F3] dark:border-[#1E2430] bg-[#FAFBFC] dark:bg-[#131820] hover:bg-[#F3F4F6]/80 dark:hover:bg-[#1C222E] text-[12px] transition-all ${
                        subDone ? 'opacity-55 hover:opacity-85' : ''
                      }`}
                    >
                      {/* Col 1: Assentamento indentado sob a atividade */}
                      <div className="flex items-center min-w-0 pr-3">
                        {canReorderForList && <span className="w-4 mr-1 shrink-0" />}
                        {canSelectForBulk && <span className="w-3.5 mr-2 shrink-0" />}
                        <div
                          className="flex items-center gap-1.5 min-w-0 flex-1"
                          style={{ paddingLeft: `${(depth + 1) * 22}px` }}
                        >
                          <CornerDownRight
                            className="w-3 h-3 text-[#9CA3AF] dark:text-[#64748B] shrink-0"
                            aria-hidden="true"
                          />
                          {!isVisualizador ? (
                            <button
                              type="button"
                              disabled={!allowBreakdownToggle}
                              onClick={handleToggleBreakdownRow}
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
                                  ? 'bg-[#5CA87B] border-[#5CA87B] text-white'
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
                                subDone ? 'bg-[#5CA87B]' : 'bg-[#CBD5E1] dark:bg-[#475569]'
                              }`}
                              aria-hidden="true"
                            />
                          )}
                          <span className="text-[9px] font-mono uppercase text-[#6B7280] dark:text-[#64748B] shrink-0">
                            Assent.
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenItem(item.id)}
                            title={`Abrir atividade "${item.name}" para editar assentamentos`}
                            className={`text-left truncate hover:text-[#2563EB] dark:hover:text-[#93C5FD] cursor-pointer ${
                              subDone
                                ? 'line-through text-[#6B7280] dark:text-[#94A3B8]'
                                : 'text-[#374151] dark:text-[#CBD5E1]'
                            }`}
                          >
                            {sub.title}
                          </button>
                        </div>
                      </div>

                      {/* Col 2: Peso percentual do assentamento (micro-barra na base da hierarquia) */}
                      <div
                        className="flex items-center gap-1.5 pr-3"
                        title={`Peso proporcional do assentamento: ${sub.weight}%`}
                      >
                        <div className="w-6 h-[2.5px] bg-[#E5E7EB]/80 dark:bg-[#252C38] rounded-full overflow-hidden shrink-0">
                          <div
                            className={`h-full rounded-full transition-all ${
                              subDone
                                ? 'bg-[#A7DCB9] dark:bg-[#5EA37A]/60'
                                : 'bg-[#B6CCF2] dark:bg-[#6088C9]/55'
                            }`}
                            style={{ width: subDone ? '100%' : `${Math.min(100, sub.weight)}%` }}
                          />
                        </div>
                        <span className="text-[9.5px] font-mono text-[#6B7280] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                          {sub.weight}%
                        </span>
                      </div>

                      {/* Col 3: Status do assentamento (discreto, apenas texto + ponto mínimo) */}
                      <div className="pr-2">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[10px] font-normal whitespace-nowrap ${
                            subDone ? STATUS_TEXT_STYLE.concluido : STATUS_TEXT_STYLE.pendente
                          }`}
                        >
                          <span
                            className={`w-1 h-1 rounded-full shrink-0 ${
                              subDone ? STATUS_DOT_STYLE.concluido : STATUS_DOT_STYLE.pendente
                            }`}
                            aria-hidden="true"
                          />
                          <span>{subDone ? 'Concluído' : 'Pendente'}</span>
                        </span>
                      </div>

                      {/* Col 4: Prioridade */}
                      <div className="pr-2 text-[11px] text-[#9CA3AF] dark:text-[#64748B]">—</div>

                      {/* Col 5: Alocado com (controle visual interno ou externo — editável a qualquer hora) */}
                      <div className="pr-2 min-w-0 flex items-center">
                        <BreakdownAllocatorPicker
                          variant="tree"
                          value={{
                            allocatedType: sub.allocatedType ?? null,
                            allocatedUserId: sub.allocatedUserId ?? null,
                            allocatedExternalName: sub.allocatedExternalName ?? null,
                          }}
                          users={users}
                          usersById={usersById}
                          disabled={!allowBreakdownToggle}
                          ariaLabel={`Alocado com no assentamento ${sub.title}`}
                          dataTestId={`breakdown-allocator-${item.id}-${sub.id}`}
                          onChange={handleUpdateBreakdownAllocation}
                        />
                      </div>

                      {/* Col 6: Vencimento */}
                      <div className="flex items-center justify-end gap-1.5">
                        <span className="w-[116px] text-right text-[11px] font-mono text-[#9CA3AF] dark:text-[#64748B]">
                          —
                        </span>
                        <span className="w-[46px] shrink-0" />
                      </div>
                    </div>
                  );
                })}

              {!isCollapsed && canCreateForList && inlineChildParentId === item.id && (
                <div
                  data-testid={`child-quick-add-${item.id}`}
                  className="grid grid-cols-[minmax(260px,1fr)_135px_108px_76px_195px_172px] items-center px-3 py-1.5 border-b border-[#E5E7EB] dark:border-[#252C38] bg-[#F8FAFC] dark:bg-[#1A1F28] text-[12px]"
                >
                  <div
                    className="flex items-center gap-1.5 min-w-0 pr-3 col-span-6"
                    style={{ paddingLeft: `${(depth + 1) * 22}px` }}
                  >
                    <span className="w-4 shrink-0" />
                    <span className="w-4 h-4 rounded-[2px] border border-dashed border-[#9CA3AF] dark:border-[#475569] flex items-center justify-center shrink-0 text-[#6B7280] dark:text-[#94A3B8]">
                      <Plus className="w-2.5 h-2.5" />
                    </span>
                    <span className="text-[10px] font-mono uppercase text-[#6B7280] dark:text-[#94A3B8] shrink-0">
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
                      className="flex-1 min-w-0 px-2 py-1 text-[12px] bg-white dark:bg-[#161B22] border border-[#2563EB] rounded-[2px] text-[#111827] dark:text-[#F1F5F9] focus:outline-none"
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
                      className="px-2.5 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-40 rounded-[2px] cursor-pointer shrink-0"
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
                      className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[2px] cursor-pointer shrink-0"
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
            className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px]"
          >
            {/* Cabeçalho da Lista */}
            <div className="relative z-10 px-3 py-2.5 bg-[#F3F4F6] dark:bg-[#1E2430] border-b border-[#D1D5DB] dark:border-[#303847] rounded-t-[4px] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <HoverTooltip label={LIST_TYPE_SHORT_LABEL[listType]} align="left">
                  <span
                    data-testid={
                      listType === 'cronograma'
                        ? `list-type-badge-${list.id}`
                        : `list-unversioned-badge-${list.id}`
                    }
                    className="inline-flex items-center justify-center shrink-0"
                  >
                    <ListTypeIcon listType={listType} showTitle={false} />
                  </span>
                </HoverTooltip>
                <h3 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
                  {list.name}
                </h3>
                {canEditProjectLists && onOpenEditList && (
                  <button
                    type="button"
                    data-testid={`edit-list-btn-${list.id}`}
                    onClick={() => onOpenEditList(list)}
                    aria-label={`Editar lista ${list.name}`}
                    title="Configurações da lista (nome e tipo)"
                    className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#E5E7EB] dark:hover:bg-[#2A3241] rounded-[2px] cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                {canArchiveListsForProject && onOpenArchiveList && (
                  <button
                    type="button"
                    data-testid={`archive-list-btn-${list.id}`}
                    onClick={() => onOpenArchiveList(list)}
                    aria-label={`Arquivar lista ${list.name}`}
                    title="Arquivar lista"
                    className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#E5E7EB] dark:hover:bg-[#2A3241] rounded-[2px] cursor-pointer shrink-0"
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                )}
                {canDeleteListsForProject && onOpenDeleteList && (
                  <button
                    type="button"
                    data-testid={`delete-list-btn-${list.id}`}
                    onClick={() => onOpenDeleteList(list)}
                    aria-label={`Excluir lista ${list.name}`}
                    title="Excluir lista e suas atividades"
                    className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#F87171] hover:bg-[#FEE2E2] dark:hover:bg-[#450A0A]/50 rounded-[2px] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <div className="flex items-center gap-2">
                  <div className="w-[72px] h-1.5 bg-[#E5E7EB] dark:bg-[#252C38] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#6BBF8E] dark:bg-[#4EA674]/75 transition-all"
                      style={{ width: `${listProgress.percent}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-mono font-medium text-[#4B5563] dark:text-[#94A3B8] tabular-nums">
                    {listProgress.percent}% concluído
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <HoverTooltip label="Expandir tudo" align="right">
                  <button
                    type="button"
                    data-testid={`list-expand-all-btn-${list.id}`}
                    disabled={!hasListExpandable || isListAllExpanded}
                    onClick={handleExpandList}
                    aria-label={`Expandir tudo em ${list.name}`}
                    className="h-7 w-7 inline-flex items-center justify-center bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] disabled:opacity-45 disabled:cursor-not-allowed border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#60A5FA]"
                  >
                    <ChevronsUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </HoverTooltip>
                <HoverTooltip label="Recolher tudo" align="right">
                  <button
                    type="button"
                    data-testid={`list-collapse-all-btn-${list.id}`}
                    disabled={!hasListExpandable || isListAllCollapsed}
                    onClick={handleCollapseList}
                    aria-label={`Recolher tudo em ${list.name}`}
                    className="h-7 w-7 inline-flex items-center justify-center bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] disabled:opacity-45 disabled:cursor-not-allowed border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#60A5FA]"
                  >
                    <ChevronsDownUp className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </HoverTooltip>
                {onSaveListAsTemplate && (
                  <button
                    type="button"
                    data-testid={`save-list-as-template-btn-${list.id}`}
                    onClick={() => onSaveListAsTemplate(list)}
                    title="Salvar esta lista/cronograma como modelo reutilizável"
                    aria-label={`Salvar lista ${list.name} como modelo`}
                    className="h-7 w-7 inline-flex items-center justify-center bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:text-[#2563EB] dark:hover:text-[#60A5FA] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] transition-colors cursor-pointer shrink-0"
                  >
                    <LayoutTemplate className="w-3.5 h-3.5" />
                  </button>
                )}
                  {onExportTasksPDF && (
                    <button
                      type="button"
                      data-testid={`export-project-tasks-pdf-btn-${list.id}`}
                      onClick={onExportTasksPDF}
                      title="Exportar hierarquia de tarefas e marcos visíveis em PDF"
                      aria-label="Exportar tarefas do projeto em PDF"
                      className="h-7 w-7 inline-flex items-center justify-center bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] transition-colors cursor-pointer shrink-0"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {listType === 'cronograma' && renderScheduleControl?.(list)}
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
                        className="h-7 w-7 inline-flex items-center justify-center bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[4px] transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>

                      {openCreateMenuListId === list.id && (
                        <div
                          role="menu"
                          aria-label={`Escolher tipo de item para ${list.name}`}
                          data-testid={`list-add-menu-${list.id}`}
                          className="absolute right-0 top-full mt-1.5 w-48 z-30 bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] shadow-md py-1"
                        >
                          <div className="px-2.5 py-1 text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] border-b border-[#F1F3F5] dark:border-[#1E2430]">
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
                              className="w-full px-2.5 py-1.5 text-left text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] flex items-center gap-2 transition-colors cursor-pointer"
                            >
                              <Layers className="w-3.5 h-3.5 text-[#4B5563] dark:text-[#94A3B8] shrink-0" />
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
                              className="w-full px-2.5 py-1.5 text-left text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] flex items-center gap-2 transition-colors cursor-pointer"
                            >
                              <Diamond className="w-3.5 h-3.5 text-[#B45309] dark:text-[#FCD34D] shrink-0" />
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
                              className="w-full px-2.5 py-1.5 text-left text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] flex items-center gap-2 transition-colors cursor-pointer"
                            >
                              <CheckSquare className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                              <span>Tarefa</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
              </div>
            </div>

            <div className="overflow-x-auto rounded-b-[4px]">
              <div className="min-w-[980px]">
                {/* Cabeçalho das Colunas */}
                <div className="grid grid-cols-[minmax(260px,1fr)_135px_108px_76px_195px_172px] items-center px-3 py-1.5 border-l-[3px] border-l-transparent bg-[#FAFAFA] dark:bg-[#1A1F28] border-b border-[#E5E7EB] dark:border-[#252C38] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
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
                          className="w-3.5 h-3.5 rounded-[2px] border-[#D1D5DB] dark:border-[#303847] accent-[#2563EB] cursor-pointer shrink-0 mr-2"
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
                    <div className="px-4 py-5 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8] border-b border-[#E5E7EB] dark:border-[#252C38]">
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
                        className="grid grid-cols-[minmax(260px,1fr)_135px_108px_76px_195px_172px] items-center px-3 py-2 border-l-[3px] border-l-transparent border-b border-[#E5E7EB] dark:border-[#252C38] bg-[#FAFAFA] dark:bg-[#1A1F28] hover:bg-[#F3F4F6]/60 text-[12px]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0 pr-3 col-span-6">
                          <span className="w-4 shrink-0" />
                          <span className="w-4 h-4 rounded-[2px] border border-dashed border-[#CBD5E1] dark:border-[#303847] flex items-center justify-center shrink-0 text-[#9CA3AF] dark:text-[#64748B]">
                            <Plus className="w-2.5 h-2.5" />
                          </span>
                          <div className="min-w-0 flex-1 flex items-center gap-1.5">
                            <span className="text-[10px] font-mono uppercase text-[#9CA3AF] dark:text-[#64748B] shrink-0">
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
                              className="flex-1 min-w-0 px-2 py-1 text-[12px] text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#9CA3AF] dark:placeholder:text-[#64748B] bg-white dark:bg-[#161B22] border border-[#E5E7EB] dark:border-[#252C38] focus:border-[#2563EB] dark:focus:border-[#60A5FA] rounded-[2px] focus:outline-none"
                            />
                            <button
                              type="button"
                              data-testid={`quick-add-submit-${list.id}`}
                              disabled={!draftTitle.trim()}
                              onClick={submitBottomQuickAdd}
                              className="px-2.5 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-40 rounded-[2px] cursor-pointer shrink-0"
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
