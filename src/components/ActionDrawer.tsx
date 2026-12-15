import { useEffect, useMemo, useRef, useState } from 'react';
import { isoToBR } from '../utils/dateInput';
import { DateInputBR } from './DateInputBR';
import {
  AlertTriangle,
  ArrowRight,
  AtSign,
  Check,
  Clock,
  Download,
  FileUp,
  Link2,
  Lock,
  Paperclip,
  Pause,
  Play,
  Plus,
  Repeat,
  Square,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  BreakdownItem,
  ComputedProgress,
  DependencyType,
  ItemStatus,
  ItemType,
  Priority,
  Project,
  RecurrenceFrequency,
  ScheduleStatus,
  TaskList,
  User,
  WorkItem,
} from '../types/pm';
import {
  DEPENDENCY_TYPE_LABELS,
  DEPENDENCY_TYPE_OPTIONS,
  formatWorkItemHierarchyLabel,
  getCandidateBlockers,
  getCandidateToBlock,
  getDependencySummary,
  isItemEffectivelyCompleted,
  normalizeItemDependencies,
} from '../domain/dependencies';
import {
  computeBreakdownProgress,
  computeBreakdownWeightSummary,
  getChecklistCompletionBlock,
  getNextBreakdownDefaultWeight,
} from '../domain/hierarchy';
import {
  ROLE_METADATA,
  canAddManualHistory,
  canAssumeItem,
  canDeleteItems,
  canEditBreakdown,
  canEditOperationalFields,
  canEditScheduleStructure,
  canManageDependencies,
  canManageScheduleLifecycle,
  canReassignTask,
  canToggleCompletion,
  canUploadAttachment,
  getAllowedItemTypesForList,
  getAssignableUsers,
  isListVersioned,
  isProjectVisibleToUser,
} from '../domain/permissions';
import {
  collectWorkItemMentions,
  getUserMentionHandle,
  isUserMentionedInItem,
} from '../domain/mentions';
import { MentionHighlightedText, MentionTextarea } from './MentionTextarea';
import {
  RECURRENCE_FREQUENCY_OPTIONS,
  RECURRENCE_SHORT_LABEL,
  canItemUseRecurrence,
} from '../domain/recurrence';
import {
  MAX_PERSISTED_ATTACHMENT_BYTES,
  downloadResourceUrl,
  isSafeResourceUrl,
  prepareSafeAttachmentUpload,
  validateAttachmentFile,
} from '../domain/security';
import {
  discardActiveTimer,
  finalizeTimer,
  formatDurationCompact,
  formatDurationHMS,
  getActiveCollaboratorSession,
  getSessionElapsedSeconds,
  getTotalDedicatedSeconds,
  pauseTimer,
  startOrResumeTimer,
  summarizeTimeByCollaborator,
} from '../domain/timeTracking';
import { computeAssistantRecommendation } from '../domain/workload';
import {
  EMPTY_BREAKDOWN_ALLOCATION,
  applyBreakdownAllocation,
  resolveBreakdownAllocation,
  type BreakdownAllocationValue,
} from '../domain/breakdownAllocation';
import { AssigneePicker, AssistantWorkloadHint } from './AssigneePicker';
import { BreakdownAllocatorPicker } from './BreakdownAllocatorPicker';
import { ITEM_TYPE_LABEL, STATUS_LABEL, nowTimestamp } from '../utils/format';

interface ActionDrawerProps {
  item: WorkItem;
  parentItem: WorkItem | undefined;
  project: Project | undefined;
  list: TaskList | undefined;
  progress: ComputedProgress;
  allItems: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  users: User[];
  currentUser: User;
  scheduleStatus: ScheduleStatus;
  onClose: () => void;
  onOpenItem: (itemId: string) => void;
  onToggleComplete: (itemId: string) => void;
  onUpdateItem: (itemId: string, patch: Partial<WorkItem>, logAction?: string, logDetail?: string) => void;
  onAssumeItem: (itemId: string) => void;
  onAddBlockingLink: (blockerId: string, blockedId: string, type?: DependencyType) => void;
  onRemoveBlockingLink: (blockerId: string, blockedId: string) => void;
  onAddChecklist: (itemId: string, title: string) => void;
  onToggleChecklist: (itemId: string, checklistId: string) => void;
  onRemoveChecklist: (itemId: string, checklistId: string) => void;
  onAddAttachment: (
    itemId: string,
    attachment: { name: string; fileType: string; sizeLabel: string; url?: string }
  ) => void;
  onRemoveAttachment: (itemId: string, attachmentId: string) => void;
  onAddManualHistory: (itemId: string, note: string) => void;
  onDeleteItem: (itemId: string) => void;
  closeBlockedAttemptToken?: number;
}

export function ActionDrawer({
  item,
  parentItem,
  project,
  list,
  progress,
  allItems,
  progressMap,
  users,
  currentUser,
  scheduleStatus,
  onClose,
  onOpenItem,
  onToggleComplete,
  onUpdateItem,
  onAssumeItem,
  onAddBlockingLink,
  onRemoveBlockingLink,
  onAddChecklist,
  onToggleChecklist,
  onRemoveChecklist,
  onAddAttachment,
  onRemoveAttachment,
  onAddManualHistory,
  onDeleteItem,
  closeBlockedAttemptToken = 0,
}: ActionDrawerProps) {
  const [newCheckText, setNewCheckText] = useState('');
  const [editingName, setEditingName] = useState(item.name);
  const [editingDesc, setEditingDesc] = useState(item.description);
  const [draftCompletedDate, setDraftCompletedDate] = useState(item.completedDate ?? '');
  const [isLinkingPredecessor, setIsLinkingPredecessor] = useState(false);
  const [linkDirection, setLinkDirection] = useState<'predecessor' | 'successor'>('predecessor');
  const [selectedBlockerId, setSelectedBlockerId] = useState('');
  const [blockerDepType, setBlockerDepType] = useState<DependencyType>('FS');
  const [selectedBlockedId, setSelectedBlockedId] = useState('');
  const [blockedDepType, setBlockedDepType] = useState<DependencyType>('FS');
  const [newBreakdownTitle, setNewBreakdownTitle] = useState('');
  const [newBreakdownWeight, setNewBreakdownWeight] = useState(() =>
    String(getNextBreakdownDefaultWeight(item.breakdownItems))
  );
  const [newBreakdownAllocation, setNewBreakdownAllocation] = useState<BreakdownAllocationValue>(
    EMPTY_BREAKDOWN_ALLOCATION
  );
  const [weightDrafts, setWeightDrafts] = useState<Record<string, string>>({});
  const [breakdownAddError, setBreakdownAddError] = useState<string | null>(null);
  const [breakdownCloseError, setBreakdownCloseError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isAddingMovement, setIsAddingMovement] = useState(false);
  const [movementNote, setMovementNote] = useState('');
  const [attachError, setAttachError] = useState('');
  const [isUploadingAttach, setIsUploadingAttach] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const breakdownSectionRef = useRef<HTMLDivElement | null>(null);

  const usersById = useMemo(
    () => Object.fromEntries(users.map((u) => [u.id, u])),
    [users]
  );

  useEffect(() => {
    setDraftCompletedDate(item.completedDate ?? '');
  }, [item.id, item.completedDate]);

  useEffect(() => {
    setEditingName(item.name);
    setEditingDesc(item.description);
  }, [item.id, item.name, item.description]);

  useEffect(() => {
    setIsLinkingPredecessor(false);
    setLinkDirection('predecessor');
    setSelectedBlockerId('');
    setSelectedBlockedId('');
    setBreakdownAddError(null);
    setBreakdownCloseError(null);
    setNewBreakdownAllocation(EMPTY_BREAKDOWN_ALLOCATION);
    setWeightDrafts({});
  }, [item.id]);

  const hasAnyRunningTimer = (item.timeLogs ?? []).some((l) => l.status === 'running');
  useEffect(() => {
    setNowMs(Date.now());
    if (!hasAnyRunningTimer) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasAnyRunningTimer, item.id]);

  const itemsById = Object.fromEntries(allItems.map((i) => [i.id, i]));
  const depSummary = getDependencySummary(item.id, allItems, itemsById, progressMap);
  const candidateBlockers = getCandidateBlockers(item.id, allItems, itemsById);
  const candidateToBlock = getCandidateToBlock(item.id, allItems, itemsById);
  const listVersioned = isListVersioned(list);
  const allowedItemTypes = getAllowedItemTypesForList(list);
  const hasChildren = allItems.some((it) => it.parentId === item.id);
  const canShowBreakdown = (!hasChildren && item.itemType !== 'etapa') || Boolean(item.breakdownEnabled);
  const breakdownItems = useMemo(() => item.breakdownItems ?? [], [item.breakdownItems]);
  const breakdownWeightKey = useMemo(
    () => breakdownItems.map((b) => `${b.id}:${b.weight}`).join('|'),
    [breakdownItems]
  );
  const breakdownProgress = computeBreakdownProgress(item);
  const breakdownWeightSummary = useMemo(
    () =>
      computeBreakdownWeightSummary({
        breakdownEnabled: item.breakdownEnabled,
        breakdownItems,
      }),
    [item.breakdownEnabled, breakdownItems]
  );

  const allowComplete = canToggleCompletion(currentUser.role, item, currentUser.id);
  const allowOperational = canEditOperationalFields(currentUser.role, item, currentUser.id, project);
  const allowBreakdown = canEditBreakdown(currentUser.role, item, currentUser.id, project);
  const allowScheduleEdit = canEditScheduleStructure(
    currentUser.role,
    scheduleStatus,
    listVersioned,
    project,
    currentUser
  );
  const allowReassign = canReassignTask(currentUser.role, project, currentUser);
  const allowDependencies = canManageDependencies(
    currentUser.role,
    scheduleStatus,
    listVersioned,
    project,
    currentUser
  );
  const canShowDependencyToggle = canManageScheduleLifecycle(currentUser.role, project, currentUser);
  const allowDelete = canDeleteItems(
    currentUser.role,
    scheduleStatus,
    listVersioned,
    project,
    currentUser
  );
  const allowAssume =
    canAssumeItem(currentUser.role, project, currentUser) && item.assigneeId !== currentUser.id;
  const allowAttach = canUploadAttachment(currentUser.role, item, currentUser.id, project);
  const isCurrentUserMentioned = useMemo(
    () => isUserMentionedInItem(item, currentUser, users),
    [item, currentUser, users]
  );
  const isExternalMentioned = Boolean(
    project && !isProjectVisibleToUser(project, currentUser) && isCurrentUserMentioned
  );
  const mentionedUsers = useMemo(() => {
    const { mentionedProfileIds } = collectWorkItemMentions(item, users);
    const byId = new Map(users.map((u) => [u.id, u]));
    return mentionedProfileIds
      .map((id) => byId.get(id))
      .filter((u): u is User => Boolean(u));
  }, [item, users]);
  const allowManualHistory =
    canAddManualHistory(currentUser.role, item, currentUser.id, project) ||
    (currentUser.role !== 'visualizador' &&
      currentUser.role !== 'superadmin' &&
      isCurrentUserMentioned);
  const canUseRecurrence = canItemUseRecurrence(item, list);
  const showExecutorNotice =
    (currentUser.role === 'gestor' || currentUser.role === 'operador') &&
    !allowComplete &&
    !isExternalMentioned;
  const mustBalanceBeforeClose = allowBreakdown && !breakdownWeightSummary.isValid100;

  useEffect(() => {
    setNewBreakdownWeight(String(getNextBreakdownDefaultWeight(breakdownItems)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, item.breakdownEnabled, breakdownWeightKey]);

  useEffect(() => {
    if (breakdownWeightSummary.isValid100) {
      setBreakdownCloseError(null);
    }
  }, [breakdownWeightSummary.isValid100]);

  useEffect(() => {
    if (closeBlockedAttemptToken > 0 && mustBalanceBeforeClose) {
      setBreakdownCloseError(
        breakdownWeightSummary.errorMessage ??
          'A soma dos assentamentos deve totalizar 100% antes de fechar.'
      );
      breakdownSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [closeBlockedAttemptToken, mustBalanceBeforeClose, breakdownWeightSummary.errorMessage]);

  const validateCanLeaveDrawer = (): boolean => {
    if (!mustBalanceBeforeClose) {
      return true;
    }
    setBreakdownCloseError(
      breakdownWeightSummary.errorMessage ??
        'A soma dos assentamentos deve totalizar 100% antes de fechar.'
    );
    breakdownSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return false;
  };

  const handleAttemptClose = () => {
    if (!validateCanLeaveDrawer()) return;
    onClose();
  };

  const handleAttemptOpenItem = (targetId: string) => {
    if (targetId !== item.id && !validateCanLeaveDrawer()) return;
    onOpenItem(targetId);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (!validateCanLeaveDrawer()) {
        e.preventDefault();
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });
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

  const handleSaveName = () => {
    const trimmed = editingName.trim();
    if (trimmed && trimmed !== item.name && allowScheduleEdit) {
      onUpdateItem(item.id, { name: trimmed }, 'Título editado', `Renomeado para "${trimmed}".`);
    }
  };

  const handleSaveDesc = () => {
    if (editingDesc !== item.description && allowOperational) {
      onUpdateItem(
        item.id,
        { description: editingDesc },
        'Descrição atualizada',
        'Conteúdo operacional da descrição atualizado.'
      );
    }
  };

  const handleChecklistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newCheckText.trim();
    if (!title || !allowOperational) return;
    onAddChecklist(item.id, title);
    setNewCheckText('');
  };

  const handleMovementSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = movementNote.trim();
    if (!trimmed || !allowManualHistory) return;
    onAddManualHistory(item.id, trimmed);
    setMovementNote('');
    setIsAddingMovement(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !allowAttach) return;
    const check = validateAttachmentFile(
      { name: file.name, size: file.size },
      { maxBytes: MAX_PERSISTED_ATTACHMENT_BYTES, maxLabel: '450 KB' }
    );
    if (!check.valid) {
      setAttachError(check.reason || 'Arquivo inválido.');
      return;
    }
    setAttachError('');
    setIsUploadingAttach(true);
    try {
      const prepared = await prepareSafeAttachmentUpload(file, {
        maxBytes: MAX_PERSISTED_ATTACHMENT_BYTES,
        maxLabel: '450 KB',
      });
      onAddAttachment(item.id, {
        name: prepared.safeName,
        fileType: prepared.fileType,
        sizeLabel: prepared.sizeLabel,
        url: prepared.dataUrl,
      });
    } catch (err) {
      setAttachError(
        err instanceof Error ? err.message : 'Não foi possível preparar o anexo para salvamento.'
      );
    } finally {
      setIsUploadingAttach(false);
    }
  };

  const handleCompletedDateChange = (rawVal: string) => {
    if (!allowOperational) return;
    setDraftCompletedDate(rawVal);
    if (rawVal === '') {
      if (item.completedDate) {
        onUpdateItem(
          item.id,
          { completedDate: null },
          'Data de finalização removida',
          `Removeu a data de finalização de "${item.name}".`
        );
      }
      return;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawVal) && rawVal !== (item.completedDate ?? '')) {
      onUpdateItem(
        item.id,
        { completedDate: rawVal },
        'Data de finalização registrada',
        `Definiu a data de finalização para ${rawVal}.`
      );
    }
  };

  const handleToggleBreakdownEnabled = (checked: boolean) => {
    if (!allowBreakdown) return;
    setBreakdownAddError(null);
    if (!checked) {
      setBreakdownCloseError(null);
    } else {
      setNewBreakdownWeight(String(getNextBreakdownDefaultWeight(breakdownItems)));
    }
    onUpdateItem(
      item.id,
      { breakdownEnabled: checked, breakdownItems },
      checked ? 'Divisão em assentamentos ativada' : 'Divisão em assentamentos desativada',
      checked
        ? `Habilitou a divisão em assentamentos em "${item.name}".`
        : `Desabilitou a divisão em assentamentos em "${item.name}".`
    );
  };

  const handleAddBreakdownSubitem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowBreakdown) return;
    const trimmed = newBreakdownTitle.trim();
    if (!trimmed) return;
    const parsed = Number(newBreakdownWeight);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setBreakdownAddError(
        'Informe um percentual maior que 0%. Se já atingiu 100%, reduza um assentamento antes de incluir.'
      );
      return;
    }
    setBreakdownAddError(null);
    const weight = Math.round(parsed * 100) / 100;
    const nextSub = applyBreakdownAllocation(
      {
        id: `brk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title: trimmed,
        weight,
        completed: false,
      },
      newBreakdownAllocation
    );
    const resolvedAlloc = resolveBreakdownAllocation(nextSub, usersById);
    const allocSuffix =
      resolvedAlloc.kind !== 'none'
        ? ` — alocado com ${resolvedAlloc.label} (${resolvedAlloc.kind === 'internal' ? 'Interno' : 'Externo'})`
        : '';
    const nextList = [...breakdownItems, nextSub];
    onUpdateItem(
      item.id,
      { breakdownEnabled: true, breakdownItems: nextList },
      'Assentamento adicionado',
      `Adicionou "${trimmed}" (${weight}%)${allocSuffix} aos assentamentos da atividade.`
    );
    setNewBreakdownTitle('');
    setNewBreakdownAllocation(EMPTY_BREAKDOWN_ALLOCATION);
    setNewBreakdownWeight(String(getNextBreakdownDefaultWeight(nextList)));
  };

  const handleToggleBreakdownSubitem = (subId: string) => {
    if (!allowBreakdown) return;
    const nextList = breakdownItems.map((b) =>
      b.id === subId ? { ...b, completed: !b.completed } : b
    );
    onUpdateItem(item.id, { breakdownItems: nextList });
  };

  const handleUpdateBreakdownSubitemAllocation = (
    sub: BreakdownItem,
    nextAlloc: BreakdownAllocationValue
  ) => {
    if (!allowBreakdown) return;
    const updatedSub = applyBreakdownAllocation(sub, nextAlloc);
    const nextList = breakdownItems.map((b) => (b.id === sub.id ? updatedSub : b));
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

  const handleUpdateBreakdownSubitemWeight = (subId: string, rawWeight: string) => {
    if (!allowBreakdown) return;
    setWeightDrafts((prev) => ({ ...prev, [subId]: rawWeight }));
    if (rawWeight.trim() === '') return;
    const parsed = Number(rawWeight);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const rounded = Math.round(parsed * 100) / 100;
    const nextList = breakdownItems.map((b) =>
      b.id === subId ? { ...b, weight: rounded } : b
    );
    onUpdateItem(item.id, { breakdownItems: nextList });
  };

  const handleCommitBreakdownSubitemWeight = (sub: BreakdownItem) => {
    const draft = weightDrafts[sub.id];
    if (draft === undefined) return;
    const parsed = Number(draft);
    setWeightDrafts((prev) => {
      const next = { ...prev };
      delete next[sub.id];
      return next;
    });
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const rounded = Math.round(parsed * 100) / 100;
    if (rounded !== sub.weight) {
      const nextList = breakdownItems.map((b) =>
        b.id === sub.id ? { ...b, weight: rounded } : b
      );
      onUpdateItem(item.id, { breakdownItems: nextList });
    }
  };

  const handleRemoveBreakdownSubitem = (subId: string) => {
    if (!allowBreakdown) return;
    const nextList = breakdownItems.filter((b) => b.id !== subId);
    setWeightDrafts((prev) => {
      if (!(subId in prev)) return prev;
      const next = { ...prev };
      delete next[subId];
      return next;
    });
    setBreakdownAddError(null);
    onUpdateItem(item.id, { breakdownItems: nextList });
  };

  const checklistDone = item.checklist.filter((c) => c.completed).length;
  const checklistBlock = getChecklistCompletionBlock(item.id, allItems);
  const finishBlockedByChecklistOrDep = depSummary.isFinishBlocked || checklistBlock.blocked;

  const activeTimerSession = getActiveCollaboratorSession(item.timeLogs, currentUser.id);
  const activeTimerElapsed = activeTimerSession
    ? getSessionElapsedSeconds(activeTimerSession, nowMs)
    : 0;
  const collaboratorTimeSummaries = summarizeTimeByCollaborator(item.timeLogs, nowMs);
  const totalDedicatedSeconds = getTotalDedicatedSeconds(item.timeLogs, nowMs);

  const handleTimerPlay = () => {
    if (!allowOperational) return;
    const ts = Date.now();
    const { nextLogs } = startOrResumeTimer({
      logs: item.timeLogs,
      userId: currentUser.id,
      userName: currentUser.name,
      nowMs: ts,
      stamp: nowTimestamp(),
    });
    setNowMs(ts);
    onUpdateItem(item.id, { timeLogs: nextLogs });
  };

  const handleTimerPause = () => {
    if (!allowOperational) return;
    const ts = Date.now();
    const nextLogs = pauseTimer({
      logs: item.timeLogs,
      userId: currentUser.id,
      nowMs: ts,
      stamp: nowTimestamp(),
    });
    setNowMs(ts);
    onUpdateItem(item.id, { timeLogs: nextLogs });
  };

  const handleTimerFinalize = () => {
    if (!allowOperational) return;
    const ts = Date.now();
    const { nextLogs, finalizedSession } = finalizeTimer({
      logs: item.timeLogs,
      userId: currentUser.id,
      nowMs: ts,
      stamp: nowTimestamp(),
    });
    if (!finalizedSession) return;
    setNowMs(ts);
    onUpdateItem(
      item.id,
      { timeLogs: nextLogs },
      'Tempo registrado',
      `Registrou ${formatDurationCompact(finalizedSession.accumulatedSeconds)} dedicados à atividade.`
    );
  };

  const handleTimerDiscard = () => {
    if (!allowOperational) return;
    const nextLogs = discardActiveTimer({
      logs: item.timeLogs,
      userId: currentUser.id,
    });
    onUpdateItem(item.id, { timeLogs: nextLogs });
  };

  return (
    <div
      role="dialog"
      aria-label={`Detalhes de ${item.name}`}
      className="fixed inset-y-0 right-0 z-40 w-full max-w-[480px] bg-white dark:bg-[#161B22] border-l border-[#D1D5DB] dark:border-[#303847] flex flex-col"
    >
      {/* Top bar */}
      <div className="px-4 py-3 border-b border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] flex items-center justify-between gap-2">
        <div className="min-w-0 text-[11px] text-[#6B7280] dark:text-[#94A3B8] flex items-center gap-1.5 truncate">
          <span className="font-mono uppercase text-[#111827] dark:text-[#F1F5F9] font-semibold">
            {ITEM_TYPE_LABEL[item.itemType]}
          </span>
          {project && (
            <>
              <span>·</span>
              <span className="truncate">{project.name}</span>
            </>
          )}
          {list && (
            <>
              <span>/</span>
              <span className="truncate">{list.name}</span>
            </>
          )}
          {parentItem && (
            <>
              <span>/</span>
              <span className="truncate">{parentItem.name}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {allowDelete && !confirmDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Excluir registro"
              title="Excluir registro"
              className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/50 rounded-[2px] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            data-testid="drawer-close-btn"
            onClick={handleAttemptClose}
            aria-label="Fechar painel de detalhes"
            className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#E5E7EB] dark:hover:bg-[#2A3241] rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {breakdownCloseError && (
        <div
          data-testid="drawer-close-blocked-banner"
          role="alert"
          className="px-4 py-2 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border-b border-[#FECACA] dark:border-[#B91C1C]/50 flex items-center gap-2 text-[11px] text-[#991B1B] dark:text-[#FCA5A5] font-medium shrink-0"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#F87171] shrink-0" />
          <span>{breakdownCloseError}</span>
        </div>
      )}

      {allowDelete && confirmDelete && (
        <div className="px-4 py-2 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border-b border-[#FECACA] dark:border-[#B91C1C]/50 flex items-center justify-between gap-2 text-[12px]">
          <span className="text-[#991B1B] dark:text-[#FCA5A5] font-medium">
            Excluir este registro e subitens?
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-2 py-0.5 text-[11px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] rounded-[2px] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => onDeleteItem(item.id)}
              className="px-2 py-0.5 text-[11px] font-medium bg-[#DC2626] text-white hover:bg-[#B91C1C] rounded-[2px] cursor-pointer"
            >
              Confirmar exclusão
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {/* Conclusão + Nome */}
        <div className="space-y-2">
          <div className="flex items-start gap-2.5">
            {currentUser.role !== 'visualizador' && (
              <button
                type="button"
                disabled={!allowComplete || (!progress.isCompleted && finishBlockedByChecklistOrDep)}
                onClick={() => onToggleComplete(item.id)}
                title={
                  !progress.isCompleted && depSummary.isFinishBlocked
                    ? `Bloqueada para concluir por: ${depSummary.activeBlockers.map((b) => b.name).join(', ')}`
                    : !progress.isCompleted && checklistBlock.blocked
                      ? (checklistBlock.message ?? 'Preencha o checklist obrigatório antes de finalizar.')
                      : !allowComplete
                        ? 'Somente o executor atribuído pode finalizar esta atividade.'
                        : undefined
                }
                aria-label={progress.isCompleted ? 'Reabrir atividade' : 'Concluir atividade'}
                className={`mt-1 w-5 h-5 rounded-[2px] border flex items-center justify-center shrink-0 ${
                  progress.isCompleted
                    ? 'bg-[#16A34A] border-[#16A34A] text-white'
                    : finishBlockedByChecklistOrDep
                      ? 'bg-[#FEF2F2] dark:bg-[#450A0A]/55 border-[#FCA5A5] dark:border-[#B91C1C]/60 text-[#DC2626] dark:text-[#F87171] cursor-not-allowed'
                      : allowComplete
                        ? 'bg-white dark:bg-[#161B22] border-[#9CA3AF] dark:border-[#475569] hover:border-[#111827] dark:hover:border-[#64748B] cursor-pointer'
                        : 'bg-[#F3F4F6] dark:bg-[#1E2430] border-[#D1D5DB] dark:border-[#303847] cursor-not-allowed opacity-60'
                }`}
              >
                {progress.isCompleted ? (
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                ) : finishBlockedByChecklistOrDep ? (
                  <Lock className="w-3 h-3" />
                ) : null}
              </button>
            )}

            <div className="flex-1 min-w-0">
              {allowScheduleEdit ? (
                <input
                  type="text"
                  aria-label="Nome da ação"
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  onBlur={handleSaveName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveName();
                  }}
                  className="w-full text-[16px] font-semibold text-[#111827] dark:text-[#F1F5F9] border border-transparent hover:border-[#D1D5DB] dark:hover:border-[#475569] focus:border-[#2563EB] dark:focus:border-[#60A5FA] px-1.5 py-0.5 -ml-1.5 rounded-[2px] focus:outline-none"
                />
              ) : (
                <h2 className="text-[16px] font-semibold text-[#111827] dark:text-[#F1F5F9]">{item.name}</h2>
              )}
              {progress.totalUnits > 1 && (
                <div className="mt-1 flex items-center gap-2 text-[11px] font-mono text-[#4B5563] dark:text-[#94A3B8]">
                  <div className="w-28 h-1.5 bg-[#E5E7EB] dark:bg-[#2B3240] rounded-[1px] overflow-hidden">
                    <div
                      className="h-full bg-[#2563EB]"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                  <span>
                    {progress.percent}% ({progress.completedUnits}/{progress.totalUnits}{' '}
                    {hasChildren ? 'itens filhos' : 'assentamentos'})
                  </span>
                </div>
              )}
            </div>
          </div>

          {isExternalMentioned && (
            <div
              data-testid="external-mention-notice"
              className="px-2.5 py-2 bg-[#EFF6FF] dark:bg-[#172554]/55 border border-[#BFDBFE] dark:border-[#1D4ED8]/50 rounded-[2px] text-[11px] text-[#1E3A8A] dark:text-[#BFDBFE] flex items-start gap-2"
            >
              <AtSign className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#2563EB] dark:text-[#60A5FA]" />
              <span>
                <strong>Você foi mencionado(a) nesta atividade</strong> (pertence a um projeto fora da sua lista de projetos).
                {allowManualHistory
                  ? ' Você pode responder usando o histórico de movimentações abaixo.'
                  : ' Visualização disponível para consulta.'}
              </span>
            </div>
          )}

          {showExecutorNotice && (
            <div
              data-testid="executor-only-notice"
              className="px-2.5 py-1.5 bg-[#EFF6FF] dark:bg-[#172554]/55 border border-[#BFDBFE] dark:border-[#1D4ED8]/50 rounded-[2px] text-[11px] text-[#1E3A8A] dark:text-[#BFDBFE] flex items-center justify-between gap-2"
            >
              <span>
                Somente o executor atribuído pode concluir ou encerrar esta atividade.
              </span>
              {allowAssume && (
                <button
                  type="button"
                  onClick={() => onAssumeItem(item.id)}
                  className="px-2 py-0.5 text-[10px] font-semibold bg-[#1D4ED8] text-white hover:bg-[#1E40AF] rounded-[2px] shrink-0 cursor-pointer"
                >
                  Assumir
                </button>
              )}
            </div>
          )}

          {(currentUser.role === 'gestor' || currentUser.role === 'operador') &&
            scheduleStatus === 'em_vigor' &&
            listVersioned && (
            <div className="px-2.5 py-1.5 bg-[#F8FAFC] dark:bg-[#1A1F28] border border-[#CBD5E1] dark:border-[#303847] rounded-[2px] text-[11px] text-[#475563] flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-[#475563] shrink-0" />
              <span>
                Cronograma em vigor — clique em &ldquo;Modificar Planejamento&rdquo; para alterar título, nível, peso, prazo ou bloqueios.
              </span>
            </div>
          )}
        </div>

        {/* Grade de Metadados Operacionais */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] p-3.5 rounded-[2px]">
          {/* Nível hierárquico (Tarefa / Etapa / Marco) */}
          <div>
            <label htmlFor="drawer-item-type" className="block text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] mb-1">
              Nível hierárquico
            </label>
            <select
              id="drawer-item-type"
              disabled={!allowScheduleEdit || allowedItemTypes.length <= 1}
              value={item.itemType}
              onChange={(e) => {
                const nextType = e.target.value as ItemType;
                const patch: Partial<WorkItem> = { itemType: nextType };
                if (nextType !== 'tarefa' && item.recurrence) {
                  patch.recurrence = null;
                }
                onUpdateItem(
                  item.id,
                  patch,
                  'Nível hierárquico alterado',
                  `Alterou "${item.name}" para ${ITEM_TYPE_LABEL[nextType]}.`
                );
              }}
              className="w-full px-2 py-1.5 text-[12px] font-medium bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] text-[#111827] dark:text-[#F1F5F9] disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430] disabled:text-[#6B7280]"
            >
              {allowedItemTypes.includes('tarefa') && <option value="tarefa">Tarefa</option>}
              {allowedItemTypes.includes('etapa') && <option value="etapa">Etapa</option>}
              {allowedItemTypes.includes('marco') && <option value="marco">Marco</option>}
            </select>
          </div>

          {/* Peso manual da etapa */}
          {item.itemType === 'etapa' && (
            <div>
              <label htmlFor="drawer-weight" className="block text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] mb-1">
                Peso da etapa
              </label>
              <input
                id="drawer-weight"
                type="number"
                min="0.1"
                step="0.1"
                disabled={!allowScheduleEdit}
                value={item.weight ?? 1}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  if (!Number.isFinite(parsed) || parsed <= 0) return;
                  onUpdateItem(
                    item.id,
                    { weight: parsed },
                    'Peso atualizado',
                    `Peso da etapa "${item.name}" ajustado para ${parsed}.`
                  );
                }}
                className="w-full px-2 py-1.5 text-[12px] font-mono bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] text-[#111827] dark:text-[#F1F5F9] disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430] disabled:text-[#6B7280]"
              />
            </div>
          )}

          {/* Status */}
          <div>
            <label htmlFor="drawer-status" className="block text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] mb-1">
              Status
            </label>
            <select
              id="drawer-status"
              disabled={!allowOperational}
              value={
                item.status === 'encerrado'
                  ? 'encerrado'
                  : progress.isCompleted
                    ? 'concluido'
                    : item.status
              }
              onChange={(e) => {
                const nextStatus = e.target.value as ItemStatus;
                onUpdateItem(
                  item.id,
                  {
                    status: nextStatus,
                    completed: nextStatus === 'concluido',
                  },
                  'Status alterado',
                  `Status alterado para ${STATUS_LABEL[nextStatus]}.`
                );
              }}
              className="w-full px-2 py-1.5 text-[12px] font-medium bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] text-[#111827] dark:text-[#F1F5F9] disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430] disabled:text-[#6B7280]"
            >
              <option value="pendente" disabled={item.completed && !allowComplete}>
                Pendente
              </option>
              <option
                value="em_andamento"
                disabled={depSummary.isStartBlocked || (item.completed && !allowComplete)}
              >
                {depSummary.isStartBlocked ? 'Em andamento (aguardando início)' : 'Em andamento'}
              </option>
              <option
                value="revisao"
                disabled={depSummary.isStartBlocked || (item.completed && !allowComplete)}
              >
                {depSummary.isStartBlocked ? 'Em revisão (aguardando início)' : 'Em revisão'}
              </option>
              <option
                value="concluido"
                disabled={depSummary.isFinishBlocked || checklistBlock.blocked || !allowComplete}
              >
                {depSummary.isFinishBlocked
                  ? 'Concluído (bloqueada)'
                  : checklistBlock.blocked
                    ? 'Concluído (checklist obrigatório pendente)'
                    : !allowComplete
                      ? 'Concluído (só executor)'
                      : 'Concluído'}
              </option>
              <option value="encerrado" disabled={depSummary.isFinishBlocked || !allowComplete}>
                {depSummary.isFinishBlocked
                  ? 'Encerrado (bloqueada)'
                  : !allowComplete
                    ? 'Encerrado (só executor)'
                    : 'Encerrado'}
              </option>
            </select>
          </div>

          {/* Prioridade */}
          <div>
            <label htmlFor="drawer-priority" className="block text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] mb-1">
              Prioridade
            </label>
            <select
              id="drawer-priority"
              disabled={!allowOperational}
              value={item.priority}
              onChange={(e) => {
                const nextPriority = e.target.value as Priority;
                onUpdateItem(
                  item.id,
                  { priority: nextPriority },
                  'Prioridade alterada',
                  `Prioridade alterada para ${nextPriority}.`
                );
              }}
              className="w-full px-2 py-1.5 text-[12px] font-medium bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] text-[#111827] dark:text-[#F1F5F9] disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430] disabled:text-[#6B7280]"
            >
              <option value="baixa">Baixa</option>
              <option value="normal">Normal</option>
              <option value="alta">Alta</option>
              <option value="urgente">Urgente</option>
            </select>
          </div>

          {/* Data de início (quando não for marco) */}
          {item.itemType !== 'marco' && (
            <div>
              <label htmlFor="drawer-startdate" className="block text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] mb-1">
                Data de início
              </label>
              <DateInputBR
                id="drawer-startdate"
                disabled={!allowScheduleEdit}
                value={item.startDate ?? ''}
                ariaLabel="Data de início"
                onChange={(val) => {
                  const nextStart = val || null;
                  const patch: Partial<WorkItem> = { startDate: nextStart };
                  if (nextStart && item.dueDate && nextStart > item.dueDate) {
                    patch.dueDate = nextStart;
                  }
                  onUpdateItem(
                    item.id,
                    patch,
                    'Início atualizado',
                    nextStart
                      ? `Data de início definida para ${isoToBR(nextStart)}.`
                      : 'Data de início removida.'
                  );
                }}
                className="w-full px-2 py-1.5 text-[12px] font-mono bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] text-[#111827] dark:text-[#F1F5F9] disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430] disabled:text-[#6B7280]"
              />
            </div>
          )}

          {/* Vencimento */}
          <div>
            <label htmlFor="drawer-duedate" className="block text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] mb-1">
              {item.itemType === 'marco' ? 'Data do marco' : 'Vencimento / Término'}
            </label>
            <DateInputBR
              id="drawer-duedate"
              disabled={!allowScheduleEdit}
              value={item.dueDate ?? ''}
              ariaLabel={item.itemType === 'marco' ? 'Data do marco' : 'Vencimento / Término'}
              onChange={(val) => {
                const nextDate = val || null;
                const patch: Partial<WorkItem> = { dueDate: nextDate };
                if (nextDate && item.startDate && item.startDate > nextDate) {
                  patch.startDate = nextDate;
                }
                onUpdateItem(
                  item.id,
                  patch,
                  'Prazo atualizado',
                  nextDate
                    ? `Vencimento definido para ${isoToBR(nextDate)}.`
                    : 'Data de vencimento removida.'
                );
              }}
              className="w-full px-2 py-1.5 text-[12px] font-mono bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] text-[#111827] dark:text-[#F1F5F9] disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430] disabled:text-[#6B7280]"
            />
          </div>

          {/* Data de finalização (campo operacional dedicado — oculto para visualizador) */}
          {currentUser.role !== 'visualizador' && (
            <div className={item.itemType === 'marco' ? 'sm:col-span-2' : ''}>
              <label htmlFor="drawer-completeddate" className="block text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] mb-1">
                Data de finalização
              </label>
              <DateInputBR
                id="drawer-completeddate"
                disabled={!allowOperational}
                value={draftCompletedDate}
                ariaLabel="Data de finalização"
                onChange={(val) => handleCompletedDateChange(val)}
                onBlur={() => {
                  if (draftCompletedDate !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(draftCompletedDate)) {
                    setDraftCompletedDate(item.completedDate ?? '');
                  }
                }}
                className="w-full px-2 py-1.5 text-[12px] font-mono bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] text-[#111827] dark:text-[#F1F5F9] disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430] disabled:text-[#6B7280]"
              />
              <p className="mt-0.5 text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                Registro operacional da data efetiva de conclusão.
              </p>
            </div>
          )}

          {/* Recorrência (exclusiva para Tarefas em listas que NÃO são Cronograma) */}
          {canUseRecurrence && (
            <div className="sm:col-span-2" data-testid="drawer-recurrence-field">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="drawer-recurrence"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]"
                >
                  <Repeat className="w-3 h-3 text-[#2563EB] dark:text-[#60A5FA]" />
                  <span>Recorrência automática</span>
                </label>
                {item.recurrence?.frequency && (
                  <span className="text-[10px] font-mono text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
                    Ciclo #{item.recurrence.occurrenceNumber ?? 1}
                    {item.recurrence.lastSpawnedItemId ? ' · próxima gerada' : ''}
                  </span>
                )}
              </div>
              <select
                id="drawer-recurrence"
                data-testid="drawer-recurrence-select"
                disabled={!allowOperational}
                value={item.recurrence?.frequency ?? ''}
                onChange={(e) => {
                  const val = e.target.value as RecurrenceFrequency | '';
                  if (!val) {
                    onUpdateItem(
                      item.id,
                      { recurrence: null },
                      'Recorrência removida',
                      `Desativou a recorrência de "${item.name}".`
                    );
                    return;
                  }
                  onUpdateItem(
                    item.id,
                    {
                      recurrence: {
                        frequency: val,
                        lastSpawnedItemId: item.recurrence?.lastSpawnedItemId ?? null,
                        originItemId: item.recurrence?.originItemId ?? null,
                        occurrenceNumber: item.recurrence?.occurrenceNumber ?? 1,
                      },
                    },
                    'Recorrência configurada',
                    `Definiu recorrência ${RECURRENCE_SHORT_LABEL[val]} para "${item.name}".`
                  );
                }}
                className="w-full px-2 py-1.5 text-[12px] font-medium bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] text-[#111827] dark:text-[#F1F5F9] disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430] disabled:text-[#6B7280]"
              >
                <option value="">Sem recorrência</option>
                {RECURRENCE_FREQUENCY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {item.recurrence?.frequency && (
                <p className="mt-0.5 text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                  Ao concluir, gera automaticamente a próxima ocorrência com checklist zerado e prazo atualizado.
                </p>
              )}
            </div>
          )}

          {/* Responsável + Botão Assumir + Sugestão de menor carga */}
          <div className="sm:col-span-2">
            <label htmlFor="drawer-assignee" className="block text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] mb-1">
              Responsável
            </label>
            <div className="flex items-center gap-1.5">
              <div className="flex-1 min-w-0">
                <AssigneePicker
                  id="drawer-assignee"
                  variant="field"
                  ariaLabel="Responsável"
                  testId="drawer-assignee-picker"
                  disabled={!allowReassign}
                  value={item.assigneeId ?? null}
                  users={assignableUsers}
                  recommendation={assistantRecommendation}
                  onChange={(val) => {
                    const targetUser = val ? assignableUsers.find((u) => u.id === val) : null;
                    onUpdateItem(
                      item.id,
                      { assigneeId: val },
                      'Responsável alterado',
                      targetUser
                        ? `Atribuído para ${targetUser.name}.`
                        : 'Responsável removido.'
                    );
                  }}
                />
              </div>

              {allowAssume && (
                <button
                  type="button"
                  onClick={() => onAssumeItem(item.id)}
                  className="px-2 py-1.5 text-[11px] font-medium bg-[#1D4ED8] text-white hover:bg-[#1E40AF] rounded-[2px] flex items-center gap-1 shrink-0 cursor-pointer"
                  title="Assumir responsabilidade desta atividade"
                >
                  <UserPlus className="w-3 h-3" />
                  <span>Assumir</span>
                </button>
              )}
            </div>

            {allowReassign && (
              <AssistantWorkloadHint
                users={assignableUsers}
                recommendation={assistantRecommendation}
                selectedAssigneeId={item.assigneeId ?? null}
                onSelectSuggested={(suggestedId) => {
                  const targetUser = assignableUsers.find((u) => u.id === suggestedId);
                  onUpdateItem(
                    item.id,
                    { assigneeId: suggestedId },
                    'Responsável alterado',
                    targetUser
                      ? `Atribuído para ${targetUser.name}.`
                      : 'Responsável alterado.'
                  );
                }}
              />
            )}
          </div>
        </div>

        {/* Timer Discreto + Tempo Dedicado por Colaborador (Opcional) */}
        <div
          data-testid="drawer-time-tracker"
          className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2.5 rounded-[2px] space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-[#4B5563] dark:text-[#94A3B8]">
              <Clock className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#94A3B8]" />
              <span className="font-medium text-[#111827] dark:text-[#F1F5F9]">Tempo dedicado</span>
              <span className="font-mono text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
                · Total: {formatDurationCompact(totalDedicatedSeconds)}
              </span>
            </div>

            {allowOperational && (
              <div className="flex items-center gap-1.5">
                {activeTimerSession && (
                  <span
                    data-testid="drawer-timer-display"
                    className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 border rounded-[2px] ${
                      activeTimerSession.status === 'running'
                        ? 'border-[#BFDBFE] dark:border-[#1D4ED8]/50 bg-[#EFF6FF] dark:bg-[#172554]/55 text-[#1D4ED8] dark:text-[#93C5FD] font-semibold'
                        : 'border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8]'
                    }`}
                  >
                    {formatDurationHMS(activeTimerElapsed)}
                  </span>
                )}

                {activeTimerSession?.status === 'running' ? (
                  <button
                    type="button"
                    data-testid="drawer-timer-pause"
                    onClick={handleTimerPause}
                    aria-label="Pausar timer da atividade"
                    title="Pausar (pode retomar depois ou em outro dia)"
                    className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pause className="w-3 h-3" />
                    <span>Pausar</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="drawer-timer-play"
                    onClick={handleTimerPlay}
                    aria-label={
                      activeTimerSession ? 'Retomar timer da atividade' : 'Iniciar timer da atividade'
                    }
                    title="Timer opcional de dedicação"
                    className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>{activeTimerSession ? 'Retomar' : 'Iniciar'}</span>
                  </button>
                )}

                {activeTimerSession && (
                  <>
                    <button
                      type="button"
                      data-testid="drawer-timer-finalize"
                      onClick={handleTimerFinalize}
                      aria-label="Finalizar e registrar tempo dedicado"
                      title="Finalizar contagem atual"
                      className="px-2 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Square className="w-2.5 h-2.5 fill-current" />
                      <span>Finalizar</span>
                    </button>
                    <button
                      type="button"
                      data-testid="drawer-timer-discard"
                      onClick={handleTimerDiscard}
                      aria-label="Descartar contagem em aberto"
                      title="Descartar sessão em aberto"
                      className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] rounded-[2px] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {activeTimerSession?.status === 'paused' && (
            <div className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
              Timer pausado — salvo automaticamente para retomar ou finalizar quando preferir, inclusive em outro dia.
            </div>
          )}

          {collaboratorTimeSummaries.length > 0 && (
            <div className="pt-1 border-t border-[#E5E7EB] dark:border-[#252C38] flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
              {collaboratorTimeSummaries.map((sum) => (
                <div key={sum.userId} className="inline-flex items-center gap-1.5 text-[#374151] dark:text-[#CBD5E1]">
                  <span className="font-medium text-[#111827] dark:text-[#F1F5F9]">{sum.userName}:</span>
                  <span className="font-mono tabular-nums text-[#2563EB] dark:text-[#60A5FA]">
                    {formatDurationCompact(sum.totalSeconds)}
                  </span>
                  {sum.hasRunning && (
                    <span className="text-[10px] text-[#15803D] dark:text-[#86EFAC]">(ativo)</span>
                  )}
                  {!sum.hasRunning && sum.hasPaused && (
                    <span className="text-[10px] text-[#D97706] dark:text-[#FBBF24]">(pausado)</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Descrição */}
        <div className="space-y-2">
          <label htmlFor="drawer-desc" className="block text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
            Descrição
          </label>
          {allowOperational ? (
            <MentionTextarea
              id="drawer-desc"
              testId="drawer-desc-input"
              rows={3}
              value={editingDesc}
              onChange={setEditingDesc}
              onBlur={handleSaveDesc}
              users={users}
              placeholder="Adicione orientações, critérios de aceite ou use @usuário para mencionar alguém..."
              helperHint="Digite @ seguido do usuário para mencionar alguém da equipe (mesmo fora deste projeto)."
              className="w-full px-3 py-2 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          ) : (
            <div
              id="drawer-desc"
              className="w-full min-h-[64px] px-3 py-2 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-[#F9FAFB] dark:bg-[#1C212B] text-[#374151] dark:text-[#CBD5E1] whitespace-pre-wrap break-words"
            >
              {item.description.trim() ? (
                <MentionHighlightedText text={item.description} users={users} />
              ) : (
                <span className="text-[#9CA3AF] dark:text-[#64748B]">Sem descrição informada.</span>
              )}
            </div>
          )}

          {mentionedUsers.length > 0 && (
            <div
              data-testid="drawer-mentioned-users"
              className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-[#4B5563] dark:text-[#94A3B8]"
            >
              <span className="inline-flex items-center gap-1 font-medium text-[#374151] dark:text-[#CBD5E1]">
                <AtSign className="w-3 h-3 text-[#2563EB] dark:text-[#60A5FA]" />
                <span>Mencionados:</span>
              </span>
              {mentionedUsers.map((u) => (
                <span
                  key={u.id}
                  title={`${u.name} (${ROLE_METADATA[u.role].label})`}
                  className="px-1.5 py-0.5 text-[11px] font-mono text-[#1D4ED8] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#172554]/55 border border-[#BFDBFE] dark:border-[#1D4ED8]/45 rounded-[2px]"
                >
                  @{getUserMentionHandle(u, users)}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Dividir em assentamentos (soma obrigatória de 100%) */}
        {canShowBreakdown && (
          <div
            ref={breakdownSectionRef}
            data-testid="drawer-breakdown"
            className="border-t border-[#E4E6EB] dark:border-[#252C38] pt-4 space-y-2.5"
          >
            {currentUser.role !== 'visualizador' ? (
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  data-testid="drawer-breakdown-toggle"
                  disabled={!allowBreakdown}
                  checked={Boolean(item.breakdownEnabled)}
                  onChange={(e) => handleToggleBreakdownEnabled(e.target.checked)}
                  className="mt-0.5 w-3.5 h-3.5 accent-[#18191C] rounded-[2px] cursor-pointer disabled:opacity-60"
                />
                <span className="text-[12px] leading-snug">
                  <strong className="text-[#111827] dark:text-[#F1F5F9]">Dividir em assentamentos</strong>
                  <span className="block text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                    Permite dividir a execução em assentamentos com percentuais que somam 100% e exibir uma barra proporcional de progresso.
                  </span>
                </span>
              </label>
            ) : (
              <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Assentamentos da atividade
              </div>
            )}

            {item.breakdownEnabled && (
              <div
                className={`p-3 border rounded-[2px] space-y-2.5 ${
                  mustBalanceBeforeClose
                    ? 'border-[#FCA5A5] dark:border-[#B91C1C]/60 bg-[#FEF2F2]/40'
                    : 'border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-1 bg-[#E5E7EB] dark:bg-[#2B3240] rounded-[1px] overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          (breakdownProgress?.percent ?? 0) === 100
                            ? 'bg-[#16A34A]'
                            : 'bg-[#3B82F6]'
                        }`}
                        style={{ width: `${breakdownProgress?.percent ?? 0}%` }}
                      />
                    </div>
                    <span
                      data-testid="drawer-breakdown-percent"
                      className="font-mono font-semibold text-[#111827] dark:text-[#F1F5F9] tabular-nums"
                    >
                      {breakdownProgress?.percent ?? 0}%
                    </span>
                  </div>
                  <span
                    data-testid="drawer-breakdown-total-weight"
                    className={`text-[10px] font-mono font-semibold tabular-nums ${
                      breakdownItems.length === 0
                        ? 'text-[#6B7280] dark:text-[#94A3B8]'
                        : breakdownWeightSummary.isValid100
                          ? 'text-[#15803D] dark:text-[#86EFAC]'
                          : 'text-[#DC2626] dark:text-[#F87171]'
                    }`}
                  >
                    Soma: {breakdownWeightSummary.totalWeight}% / 100%
                    {breakdownItems.length > 0 && !breakdownWeightSummary.isValid100
                      ? breakdownWeightSummary.totalWeight < 100
                        ? ` (faltam ${breakdownWeightSummary.remainingTo100}%)`
                        : ` (excede ${breakdownWeightSummary.excessOver100}%)`
                      : ''}
                  </span>
                </div>

                {breakdownCloseError && (
                  <div
                    data-testid="drawer-breakdown-validation-error"
                    className="px-2.5 py-1.5 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/50 rounded-[2px] text-[11px] text-[#991B1B] dark:text-[#FCA5A5]"
                  >
                    {breakdownCloseError}
                  </div>
                )}

                {breakdownItems.length === 0 ? (
                  <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                    Nenhum assentamento cadastrado ainda. Sem assentamentos, a conclusão conta como 0% ou 100%.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {breakdownItems.map((sub) => {
                      const subAlloc: BreakdownAllocationValue = {
                        allocatedType: sub.allocatedType ?? null,
                        allocatedUserId: sub.allocatedUserId ?? null,
                        allocatedExternalName: sub.allocatedExternalName ?? null,
                      };
                      const hasAlloc = resolveBreakdownAllocation(subAlloc, usersById).kind !== 'none';
                      return (
                        <li
                          key={sub.id}
                          className="px-2 py-1.5 bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                              {currentUser.role !== 'visualizador' ? (
                                <input
                                  type="checkbox"
                                  disabled={!allowBreakdown}
                                  checked={sub.completed}
                                  onChange={() => handleToggleBreakdownSubitem(sub.id)}
                                  className="rounded-[2px] border-[#9CA3AF] dark:border-[#475569]"
                                />
                              ) : (
                                <span
                                  className={`w-3.5 h-3.5 rounded-[2px] border flex items-center justify-center shrink-0 ${
                                    sub.completed
                                      ? 'bg-[#16A34A] border-[#16A34A] text-white'
                                      : 'bg-white dark:bg-[#161B22] border-[#D1D5DB] dark:border-[#303847]'
                                  }`}
                                >
                                  {sub.completed && <Check className="w-2.5 h-2.5 stroke-[2.5]" />}
                                </span>
                              )}
                              <span
                                className={`text-[12px] truncate ${
                                  sub.completed ? 'line-through text-[#6B7280] dark:text-[#94A3B8]' : 'text-[#111827] dark:text-[#F1F5F9]'
                                }`}
                              >
                                {sub.title}
                              </span>
                            </label>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <div className="relative flex items-center">
                                <input
                                  type="number"
                                  min="0.1"
                                  max="100"
                                  step="0.1"
                                  aria-label={`Percentual de ${sub.title}`}
                                  disabled={!allowBreakdown}
                                  value={weightDrafts[sub.id] ?? String(sub.weight)}
                                  onChange={(e) =>
                                    handleUpdateBreakdownSubitemWeight(sub.id, e.target.value)
                                  }
                                  onBlur={() => handleCommitBreakdownSubitemWeight(sub)}
                                  className="w-20 pr-5 pl-1.5 py-0.5 text-[11px] font-mono text-right border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430]"
                                />
                                <span className="pointer-events-none absolute right-1.5 text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                                  %
                                </span>
                              </div>
                              {allowBreakdown && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveBreakdownSubitem(sub.id)}
                                  aria-label={`Remover assentamento ${sub.title}`}
                                  className="text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] p-0.5 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {(allowBreakdown || hasAlloc) && (
                            <div className="pl-5 flex items-center gap-1.5 min-w-0">
                              <span className="text-[10px] text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                                Alocado com:
                              </span>
                              <div className="min-w-0">
                                <BreakdownAllocatorPicker
                                  variant="drawer"
                                  value={subAlloc}
                                  users={users}
                                  usersById={usersById}
                                  disabled={!allowBreakdown}
                                  ariaLabel={`Alocado com no assentamento ${sub.title}`}
                                  dataTestId={`drawer-breakdown-allocator-${sub.id}`}
                                  onChange={(nextAlloc) =>
                                    handleUpdateBreakdownSubitemAllocation(sub, nextAlloc)
                                  }
                                />
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {allowBreakdown && (
                  <div className="space-y-1.5 pt-1">
                    <form onSubmit={handleAddBreakdownSubitem} className="space-y-1.5">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          aria-label="Ação do assentamento"
                          placeholder="Ex.: Marcar a reunião..."
                          value={newBreakdownTitle}
                          onChange={(e) => setNewBreakdownTitle(e.target.value)}
                          className="flex-1 min-w-0 px-2.5 py-1 text-[12px] bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                        />
                        <div className="relative flex items-center shrink-0">
                          <input
                            type="number"
                            min="0.1"
                            max="100"
                            step="0.1"
                            aria-label="Percentual do assentamento"
                            title="Percentual (%) do assentamento"
                            value={newBreakdownWeight}
                            onChange={(e) => {
                              setBreakdownAddError(null);
                              setNewBreakdownWeight(e.target.value);
                            }}
                            className="w-20 pr-5 pl-2 py-1 text-[12px] font-mono bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] text-right"
                          />
                          <span className="pointer-events-none absolute right-1.5 text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                            %
                          </span>
                        </div>
                        <button
                          type="submit"
                          data-testid="drawer-breakdown-add-btn"
                          disabled={!newBreakdownTitle.trim()}
                          className="px-2.5 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-45 rounded-[2px] cursor-pointer shrink-0"
                        >
                          Incluir
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10.5px] text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                          Alocado com:
                        </span>
                        <BreakdownAllocatorPicker
                          variant="drawer"
                          value={newBreakdownAllocation}
                          users={users}
                          usersById={usersById}
                          ariaLabel="Alocado com no novo assentamento"
                          dataTestId="drawer-new-breakdown-allocator"
                          onChange={setNewBreakdownAllocation}
                        />
                      </div>
                    </form>
                    {breakdownAddError && (
                      <p className="text-[10px] text-[#DC2626] dark:text-[#F87171]">{breakdownAddError}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Dependências (Bloqueios FS/SS/FF/SF) */}
        <div
          data-testid="drawer-dependencies"
          className="border-t border-[#E4E6EB] dark:border-[#252C38] pt-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#94A3B8]" />
              <span>Dependências e Bloqueios</span>
            </h3>
            {(depSummary.isStartBlocked || depSummary.isFinishBlocked) && (
              <span className="text-[11px] font-medium text-[#DC2626] dark:text-[#F87171] shrink-0">
                Bloqueada ({depSummary.activeBlockers.length})
              </span>
            )}
          </div>

          {canShowDependencyToggle && (
            <label
              className={`flex items-start gap-2.5 select-none ${
                allowDependencies ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'
              }`}
            >
              <input
                type="checkbox"
                data-testid="toggle-link-predecessor-btn"
                disabled={!allowDependencies}
                checked={allowDependencies && isLinkingPredecessor}
                onChange={(e) => setIsLinkingPredecessor(e.target.checked)}
                className="mt-0.5 w-3.5 h-3.5 accent-[#18191C] rounded-[2px] cursor-pointer disabled:cursor-not-allowed"
              />
              <span className="text-[12px] leading-snug">
                <strong className="text-[#111827] dark:text-[#F1F5F9] inline-flex items-center gap-1">
                  <Link2 className="w-3 h-3 text-[#4B5563] dark:text-[#94A3B8]" />
                  <span>Associar predecessor</span>
                </strong>
                <span className="block text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                  {allowDependencies
                    ? 'Marque para escolher o modo (FS, SS, FF ou SF) e vincular uma atividade predecessora ou sucessora.'
                    : 'Cronograma em vigor — clique em "Modificar Planejamento" no projeto para associar predecessores.'}
                </span>
              </span>
            </label>
          )}

          {depSummary.isStartBlocked && (
            <div className="px-3 py-2 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/50 rounded-[2px] text-[11px] text-[#991B1B] dark:text-[#FCA5A5]">
              Início e conclusão bloqueados por:{' '}
              <strong>
                {depSummary.activeBlockerEntries
                  .filter((e) => e.blocksStart)
                  .map((e) => `[${e.type}] "${e.item.name}"`)
                  .join(', ')}
              </strong>
              .
            </div>
          )}

          {depSummary.isFinishBlocked && !depSummary.isStartBlocked && (
            <div className="px-3 py-2 bg-[#FFFBEB] dark:bg-[#451A03]/50 border border-[#FDE68A] dark:border-[#B45309]/50 rounded-[2px] text-[11px] text-[#92400E] dark:text-[#FCD34D]">
              Pode ser iniciada, porém a conclusão aguarda:{' '}
              <strong>
                {depSummary.activeBlockerEntries
                  .filter((e) => e.blocksFinish)
                  .map((e) => `[${e.type}] "${e.item.name}"`)
                  .join(', ')}
              </strong>
              .
            </div>
          )}

          {allowDependencies && isLinkingPredecessor && (
            <div
              data-testid="link-predecessor-panel"
              className="p-3 border border-[#CBD5E1] dark:border-[#303847] bg-[#F8FAFC] dark:bg-[#1A1F28] rounded-[2px] space-y-2.5"
            >
              <div className="flex items-center gap-1 p-0.5 bg-[#E5E7EB]/70 rounded-[2px]">
                <button
                  type="button"
                  onClick={() => {
                    setLinkDirection('predecessor');
                    setSelectedBlockedId('');
                  }}
                  className={`flex-1 px-2 py-1 text-[11px] font-medium rounded-[2px] transition-colors cursor-pointer ${
                    linkDirection === 'predecessor'
                      ? 'bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9]'
                      : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  Predecessora (bloqueia esta)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLinkDirection('successor');
                    setSelectedBlockerId('');
                  }}
                  className={`flex-1 px-2 py-1 text-[11px] font-medium rounded-[2px] transition-colors cursor-pointer ${
                    linkDirection === 'successor'
                      ? 'bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9]'
                      : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  Sucessora (bloqueada por esta)
                </button>
              </div>

              {linkDirection === 'predecessor' ? (
                candidateBlockers.length === 0 ? (
                  <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                    Nenhuma outra atividade disponível para vincular como predecessora.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-[170px_1fr] gap-1.5">
                      <div>
                        <label
                          htmlFor="predecessor-mode-select"
                          className="block text-[10px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-0.5"
                        >
                          Modo do vínculo
                        </label>
                        <select
                          id="predecessor-mode-select"
                          aria-label="Tipo de vínculo da predecessora"
                          value={blockerDepType}
                          onChange={(e) => setBlockerDepType(e.target.value as DependencyType)}
                          className="w-full px-2 py-1.5 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] text-[#111827] dark:text-[#F1F5F9]"
                        >
                          {DEPENDENCY_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.type} value={opt.type}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="min-w-0">
                        <label
                          htmlFor="predecessor-item-select"
                          className="block text-[10px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-0.5"
                        >
                          Atividade predecessora
                        </label>
                        <select
                          id="predecessor-item-select"
                          aria-label="Selecionar atividade predecessora"
                          value={selectedBlockerId}
                          onChange={(e) => setSelectedBlockerId(e.target.value)}
                          className="w-full min-w-0 px-2 py-1.5 text-[11px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] text-[#111827] dark:text-[#F1F5F9]"
                        >
                          <option value="">Selecionar atividade predecessora...</option>
                          {candidateBlockers.map((cand) => (
                            <option key={cand.id} value={cand.id}>
                              {formatWorkItemHierarchyLabel(cand, itemsById)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <p className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                      {DEPENDENCY_TYPE_OPTIONS.find((opt) => opt.type === blockerDepType)?.rule}
                    </p>
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsLinkingPredecessor(false);
                          setSelectedBlockerId('');
                        }}
                        className="px-2.5 py-1 text-[11px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        data-testid="confirm-link-predecessor-btn"
                        disabled={!selectedBlockerId}
                        onClick={() => {
                          if (!selectedBlockerId) return;
                          onAddBlockingLink(selectedBlockerId, item.id, blockerDepType);
                          setSelectedBlockerId('');
                          setIsLinkingPredecessor(false);
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-45 rounded-[2px] cursor-pointer"
                      >
                        Vincular
                      </button>
                    </div>
                  </div>
                )
              ) : candidateToBlock.length === 0 ? (
                <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                  Nenhuma outra atividade disponível para vincular como sucessora.
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-[170px_1fr] gap-1.5">
                    <div>
                      <label
                        htmlFor="successor-mode-select"
                        className="block text-[10px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-0.5"
                      >
                        Modo do vínculo
                      </label>
                      <select
                        id="successor-mode-select"
                        aria-label="Tipo de vínculo ao bloquear sucessora"
                        value={blockedDepType}
                        onChange={(e) => setBlockedDepType(e.target.value as DependencyType)}
                        className="w-full px-2 py-1.5 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] text-[#111827] dark:text-[#F1F5F9]"
                      >
                        {DEPENDENCY_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.type} value={opt.type}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label
                        htmlFor="successor-item-select"
                        className="block text-[10px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-0.5"
                      >
                        Atividade sucessora
                      </label>
                      <select
                        id="successor-item-select"
                        aria-label="Selecionar atividade bloqueada por esta"
                        value={selectedBlockedId}
                        onChange={(e) => setSelectedBlockedId(e.target.value)}
                        className="w-full min-w-0 px-2 py-1.5 text-[11px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] text-[#111827] dark:text-[#F1F5F9]"
                      >
                        <option value="">Selecionar atividade sucessora...</option>
                        {candidateToBlock.map((cand) => (
                          <option key={cand.id} value={cand.id}>
                            {formatWorkItemHierarchyLabel(cand, itemsById)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <p className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                    {DEPENDENCY_TYPE_OPTIONS.find((opt) => opt.type === blockedDepType)?.rule}
                  </p>
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsLinkingPredecessor(false);
                        setSelectedBlockedId('');
                      }}
                      className="px-2.5 py-1 text-[11px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={!selectedBlockedId}
                      onClick={() => {
                        if (!selectedBlockedId) return;
                        onAddBlockingLink(item.id, selectedBlockedId, blockedDepType);
                        setSelectedBlockedId('');
                        setIsLinkingPredecessor(false);
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-45 rounded-[2px] cursor-pointer"
                    >
                      Vincular
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Predecessoras vinculadas (somente quando existirem) */}
          {depSummary.blockerEntries.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8]">
                Bloqueada por ({depSummary.blockerEntries.length})
              </div>
              <ul className="space-y-1">
                {depSummary.blockerEntries.map((entry) => {
                  const b = entry.item;
                  const bLabel = formatWorkItemHierarchyLabel(b, itemsById);
                  return (
                    <li
                      key={b.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px] text-[12px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Lock
                          className={`w-3 h-3 shrink-0 ${
                            entry.satisfied ? 'text-[#16A34A] dark:text-[#4ADE80]' : 'text-[#DC2626] dark:text-[#F87171]'
                          }`}
                        />
                        {allowDependencies ? (
                          <select
                            aria-label={`Tipo de dependência com ${b.name}`}
                            value={entry.type}
                            onChange={(e) =>
                              onAddBlockingLink(b.id, item.id, e.target.value as DependencyType)
                            }
                            title={DEPENDENCY_TYPE_LABELS[entry.type].description}
                            className="px-1 py-0.5 text-[10px] font-mono font-semibold border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] text-[#111827] dark:text-[#F1F5F9] shrink-0"
                          >
                            {DEPENDENCY_TYPE_OPTIONS.map((opt) => (
                              <option key={opt.type} value={opt.type}>
                                {opt.type}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            title={DEPENDENCY_TYPE_LABELS[entry.type].label}
                            className="px-1 py-0.5 text-[10px] font-mono font-semibold border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] text-[#374151] dark:text-[#CBD5E1] shrink-0"
                          >
                            {entry.type}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAttemptOpenItem(b.id)}
                          title={`Abrir "${bLabel}"`}
                          className={`text-left truncate hover:text-[#2563EB] dark:hover:text-[#93C5FD] hover:underline cursor-pointer ${
                            entry.satisfied ? 'line-through text-[#6B7280] dark:text-[#94A3B8]' : 'font-medium text-[#111827] dark:text-[#F1F5F9]'
                          }`}
                        >
                          {bLabel}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[10px] font-mono ${
                            entry.satisfied ? 'text-[#16A34A] dark:text-[#4ADE80]' : 'text-[#DC2626] dark:text-[#F87171]'
                          }`}
                        >
                          {entry.satisfied ? 'Liberado' : STATUS_LABEL[b.status]}
                        </span>
                        {allowDependencies && (
                          <button
                            type="button"
                            onClick={() => onRemoveBlockingLink(b.id, item.id)}
                            aria-label={`Remover bloqueador ${b.name}`}
                            className="text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] p-0.5 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Sucessoras bloqueadas por esta (somente quando existirem) */}
          {depSummary.blocking.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8]">
                Bloqueia ({depSummary.blocking.length})
              </div>
              <ul className="space-y-1">
                {depSummary.blocking.map((b) => {
                  const bDone = isItemEffectivelyCompleted(b, progressMap);
                  const selfDone = progress.isCompleted;
                  const bLabel = formatWorkItemHierarchyLabel(b, itemsById);
                  const linkType: DependencyType =
                    normalizeItemDependencies(b).find((d) => d.itemId === item.id)?.type ?? 'FS';
                  const isActiveBlock = depSummary.activeBlocking.some((ab) => ab.id === b.id);
                  return (
                    <li
                      key={b.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px] text-[12px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ArrowRight
                          className={`w-3 h-3 shrink-0 ${
                            !isActiveBlock ? 'text-[#16A34A] dark:text-[#4ADE80]' : 'text-[#B45309] dark:text-[#FCD34D]'
                          }`}
                        />
                        <span
                          title={DEPENDENCY_TYPE_LABELS[linkType].label}
                          className="px-1 py-0.5 text-[10px] font-mono font-semibold border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] text-[#374151] dark:text-[#CBD5E1] shrink-0"
                        >
                          {linkType}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAttemptOpenItem(b.id)}
                          title={`Abrir "${bLabel}"`}
                          className={`text-left truncate hover:text-[#2563EB] dark:hover:text-[#93C5FD] hover:underline cursor-pointer ${
                            bDone ? 'line-through text-[#6B7280] dark:text-[#94A3B8]' : 'font-medium text-[#111827] dark:text-[#F1F5F9]'
                          }`}
                        >
                          {bLabel}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[10px] font-mono ${
                            bDone || !isActiveBlock ? 'text-[#16A34A] dark:text-[#4ADE80]' : 'text-[#B45309] dark:text-[#FCD34D]'
                          }`}
                        >
                          {bDone
                            ? 'Concluído'
                            : !isActiveBlock || selfDone
                              ? 'Liberada'
                              : `Bloqueada · ${STATUS_LABEL[b.status]}`}
                        </span>
                        {allowDependencies && (
                          <button
                            type="button"
                            onClick={() => onRemoveBlockingLink(item.id, b.id)}
                            aria-label={`Desvincular bloqueio de ${b.name}`}
                            className="text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] p-0.5 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Checklist obrigatório */}
        <div
          data-testid="mandatory-checklist-section"
          className="border-t border-[#E4E6EB] dark:border-[#252C38] pt-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              Checklist obrigatório
            </h3>
            <span
              className={`text-[11px] font-mono tabular-nums ${
                checklistBlock.ownRemaining > 0
                  ? 'text-[#B45309] dark:text-[#FCD34D] font-semibold'
                  : item.checklist.length > 0
                    ? 'text-[#15803D] dark:text-[#86EFAC] font-semibold'
                    : 'text-[#6B7280] dark:text-[#94A3B8]'
              }`}
            >
              {checklistDone}/{item.checklist.length} concluídos
            </span>
          </div>

          {checklistBlock.ownRemaining > 0 && (
            <div
              role="status"
              data-testid="mandatory-checklist-pending-warning"
              className="px-2.5 py-1.5 text-[11px] bg-[#FFFBEB] dark:bg-[#451A03]/45 border border-[#FDE68A] dark:border-[#B45309]/50 text-[#92400E] dark:text-[#FCD34D] rounded-[2px] flex items-center gap-1.5"
            >
              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>
                Preencha todos os itens do checklist obrigatório para poder finalizar esta atividade.
              </span>
            </div>
          )}

          {item.checklist.length === 0 ? (
            <p className="text-[12px] text-[#9CA3AF] dark:text-[#64748B]">
              Nenhum item de checklist obrigatório cadastrado.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {item.checklist.map((chk) => (
                <li
                  key={chk.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px]"
                >
                  <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                    {currentUser.role !== 'visualizador' ? (
                      <input
                        type="checkbox"
                        disabled={!allowOperational}
                        checked={chk.completed}
                        onChange={() => onToggleChecklist(item.id, chk.id)}
                        className="rounded-[2px] border-[#9CA3AF] dark:border-[#475569]"
                      />
                    ) : (
                      <span
                        className={`w-3.5 h-3.5 rounded-[2px] border flex items-center justify-center shrink-0 ${
                          chk.completed
                            ? 'bg-[#16A34A] border-[#16A34A] text-white'
                            : 'bg-white dark:bg-[#161B22] border-[#D1D5DB] dark:border-[#303847]'
                        }`}
                      >
                        {chk.completed && <Check className="w-2.5 h-2.5 stroke-[2.5]" />}
                      </span>
                    )}
                    <span
                      className={`text-[12px] truncate ${
                        chk.completed ? 'line-through text-[#6B7280] dark:text-[#94A3B8]' : 'text-[#111827] dark:text-[#F1F5F9]'
                      }`}
                    >
                      {chk.title}
                    </span>
                  </label>
                  {allowOperational && (
                    <button
                      type="button"
                      onClick={() => onRemoveChecklist(item.id, chk.id)}
                      aria-label={`Remover item ${chk.title}`}
                      className="text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] p-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {allowOperational && (
            <form onSubmit={handleChecklistSubmit} className="flex gap-1.5 pt-1">
              <input
                type="text"
                aria-label="Novo item do checklist obrigatório"
                placeholder="Adicionar item ao checklist obrigatório..."
                value={newCheckText}
                onChange={(e) => setNewCheckText(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar</span>
              </button>
            </form>
          )}
        </div>

        {/* Anexos */}
        <div className="border-t border-[#E4E6EB] dark:border-[#252C38] pt-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9] flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#94A3B8]" />
                <span>Anexos ({item.attachments.length})</span>
              </h3>
              <p className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                Arquivos até 450 KB ficam salvos para download por toda a equipe.
              </p>
            </div>
            {allowAttach && (
              <div className="flex items-center gap-1.5 shrink-0">
                <label
                  className={`px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1 ${
                    isUploadingAttach ? 'opacity-50 cursor-wait' : 'cursor-pointer'
                  }`}
                >
                  <FileUp className="w-3 h-3" />
                  <span>{isUploadingAttach ? 'Salvando...' : 'Enviar arquivo'}</span>
                  <input
                    type="file"
                    disabled={isUploadingAttach}
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.md,.png,.jpg,.jpeg,.webp,.zip"
                    onChange={(e) => void handleFileChange(e)}
                    className="sr-only"
                    aria-label="Enviar anexo"
                  />
                </label>
              </div>
            )}
          </div>

          {attachError && (
            <div className="px-2.5 py-1.5 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/50 text-[#B91C1C] dark:text-[#FCA5A5] text-[11px] rounded-[2px]">
              {attachError}
            </div>
          )}

          {item.attachments.length === 0 ? (
            <p className="text-[12px] text-[#9CA3AF] dark:text-[#64748B]">Nenhum arquivo anexado.</p>
          ) : (
            <ul className="divide-y divide-[#E4E6EB] dark:divide-[#252C38] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
              {item.attachments.map((att) => {
                const canDownload = Boolean(att.url && isSafeResourceUrl(att.url));
                return (
                  <li
                    key={att.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 bg-white dark:bg-[#161B22] text-[12px]"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#111827] dark:text-[#F1F5F9] truncate">{att.name}</div>
                      <div className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                        {att.fileType} · {att.sizeLabel} · {att.uploadedAt} · {att.uploadedBy}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canDownload ? (
                        <button
                          type="button"
                          onClick={() => downloadResourceUrl(att.url!, att.name)}
                          aria-label={`Baixar anexo ${att.name}`}
                          className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Baixar</span>
                        </button>
                      ) : (
                        <span
                          title="Anexo registrado antes da persistência de arquivos; envie novamente para disponibilizar o download."
                          className="px-2 py-0.5 text-[10px] font-mono text-[#9CA3AF] dark:text-[#64748B] border border-[#E5E7EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px]"
                        >
                          Indisponível (legado)
                        </span>
                      )}
                      {allowAttach && (
                        <button
                          type="button"
                          onClick={() => {
                            if (att.url?.startsWith('blob:')) {
                              URL.revokeObjectURL(att.url);
                            }
                            onRemoveAttachment(item.id, att.id);
                          }}
                          aria-label={`Remover anexo ${att.name}`}
                          className="text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Histórico / Log de Alterações */}
        <div
          data-testid="drawer-history"
          className="border-t border-[#E4E6EB] dark:border-[#252C38] pt-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#94A3B8]" />
              <span>Histórico e Comentários ({item.history.length})</span>
            </h3>
            {allowManualHistory && !isAddingMovement && (
              <button
                type="button"
                data-testid="add-movement-btn"
                onClick={() => setIsAddingMovement(true)}
                className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Adicionar movimentação</span>
              </button>
            )}
          </div>

          {allowManualHistory && isAddingMovement && (
            <form
              onSubmit={handleMovementSubmit}
              className="p-2.5 border border-[#CBD5E1] dark:border-[#303847] bg-[#F8FAFC] dark:bg-[#1A1F28] rounded-[2px] space-y-2"
            >
              <label
                htmlFor="manual-movement-note"
                className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1]"
              >
                Descreva a movimentação realizada
              </label>
              <MentionTextarea
                id="manual-movement-note"
                testId="manual-movement-textarea"
                rows={2}
                autoFocus
                value={movementNote}
                onChange={setMovementNote}
                users={users}
                placeholder="Ex.: @camila.ferreira pode validar o contrato enviado hoje?"
                helperHint="Use @usuário para mencionar alguém e enviar uma notificação direta."
                className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingMovement(false);
                    setMovementNote('');
                  }}
                  className="px-2.5 py-1 text-[11px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!movementNote.trim()}
                  className="px-2.5 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-45 rounded-[2px] cursor-pointer"
                >
                  Registrar
                </button>
              </div>
            </form>
          )}

          {item.history.length === 0 ? (
            <p className="text-[12px] text-[#9CA3AF] dark:text-[#64748B]">
              Nenhuma alteração registrada neste item ainda.
            </p>
          ) : (
            <ul className="space-y-2">
              {item.history.map((h) => (
                <li
                  key={h.id}
                  className="px-3 py-2 border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px] text-[11px]"
                >
                  <div className="flex items-center justify-between text-[#6B7280] dark:text-[#94A3B8]">
                    <span className="font-semibold text-[#111827] dark:text-[#F1F5F9]">{h.actorName}</span>
                    <span className="font-mono tabular-nums">{h.timestamp}</span>
                  </div>
                  <div className="mt-0.5 text-[#374151] dark:text-[#CBD5E1] break-words">
                    <span className="font-medium">{h.action}:</span>{' '}
                    <MentionHighlightedText text={h.detail} users={users} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
