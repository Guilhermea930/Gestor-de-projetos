import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Download,
  FileUp,
  Lock,
  Paperclip,
  Pause,
  Play,
  Plus,
  Square,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  ComputedProgress,
  ItemStatus,
  ItemType,
  Priority,
  Project,
  ScheduleStatus,
  TaskList,
  User,
  WorkItem,
} from '../types/pm';
import {
  formatWorkItemHierarchyLabel,
  getCandidateBlockers,
  getCandidateToBlock,
  getDependencySummary,
  isItemEffectivelyCompleted,
} from '../domain/dependencies';
import {
  ROLE_METADATA,
  canAddManualHistory,
  canAssumeItem,
  canDeleteItems,
  canEditOperationalFields,
  canEditScheduleStructure,
  canManageDependencies,
  canReassignTask,
  canToggleCompletion,
  canUploadAttachment,
  getAssignableUsers,
  isListVersioned,
} from '../domain/permissions';
import {
  MAX_PERSISTED_ATTACHMENT_BYTES,
  downloadResourceUrl,
  isSafeResourceUrl,
  readFileAsDataUrl,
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
import { AssigneePicker, AssistantWorkloadHint } from './AssigneePicker';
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
  onAddBlockingLink: (blockerId: string, blockedId: string) => void;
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
}: ActionDrawerProps) {
  const [newCheckText, setNewCheckText] = useState('');
  const [editingName, setEditingName] = useState(item.name);
  const [editingDesc, setEditingDesc] = useState(item.description);
  const [selectedBlockerId, setSelectedBlockerId] = useState('');
  const [selectedBlockedId, setSelectedBlockedId] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isAddingMovement, setIsAddingMovement] = useState(false);
  const [movementNote, setMovementNote] = useState('');
  const [attachError, setAttachError] = useState('');
  const [isUploadingAttach, setIsUploadingAttach] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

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

  const allowComplete = canToggleCompletion(currentUser.role, item, currentUser.id);
  const allowOperational = canEditOperationalFields(currentUser.role, item, currentUser.id);
  const allowScheduleEdit = canEditScheduleStructure(currentUser.role, scheduleStatus, listVersioned);
  const allowReassign = canReassignTask(currentUser.role);
  const allowDependencies = canManageDependencies(currentUser.role, scheduleStatus, listVersioned);
  const allowDelete = canDeleteItems(currentUser.role, scheduleStatus, listVersioned);
  const allowAssume = canAssumeItem(currentUser.role) && item.assigneeId !== currentUser.id;
  const allowAttach = canUploadAttachment(currentUser.role, item, currentUser.id);
  const allowManualHistory = canAddManualHistory(currentUser.role, item, currentUser.id);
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
      const dataUrl = await readFileAsDataUrl(file);
      const kb = Math.max(1, Math.round(file.size / 1024));
      const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
      onAddAttachment(item.id, {
        name: file.name,
        fileType: check.ext,
        sizeLabel,
        url: dataUrl,
      });
    } catch (err) {
      setAttachError(
        err instanceof Error ? err.message : 'Não foi possível preparar o anexo para salvamento.'
      );
    } finally {
      setIsUploadingAttach(false);
    }
  };

  const checklistDone = item.checklist.filter((c) => c.completed).length;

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
      className="fixed inset-y-0 right-0 z-40 w-full max-w-[480px] bg-white border-l border-[#D1D5DB] flex flex-col"
    >
      {/* Top bar */}
      <div className="px-4 py-3 border-b border-[#E4E6EB] bg-[#F9FAFB] flex items-center justify-between gap-2">
        <div className="min-w-0 text-[11px] text-[#6B7280] flex items-center gap-1.5 truncate">
          <span className="font-mono uppercase text-[#111827] font-semibold">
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
              className="p-1 text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEE2E2] rounded-[2px] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel de detalhes"
            className="p-1 text-[#6B7280] hover:text-[#111827] hover:bg-[#E5E7EB] rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {allowDelete && confirmDelete && (
        <div className="px-4 py-2 bg-[#FEF2F2] border-b border-[#FECACA] flex items-center justify-between gap-2 text-[12px]">
          <span className="text-[#991B1B] font-medium">
            Excluir este registro e subitens?
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-2 py-0.5 text-[11px] border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F9FAFB] rounded-[2px] cursor-pointer"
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
            <button
              type="button"
              disabled={!allowComplete || depSummary.isBlocked}
              onClick={() => onToggleComplete(item.id)}
              title={
                depSummary.isBlocked
                  ? `Bloqueada por: ${depSummary.activeBlockers.map((b) => b.name).join(', ')}`
                  : undefined
              }
              aria-label={progress.isCompleted ? 'Reabrir atividade' : 'Concluir atividade'}
              className={`mt-1 w-5 h-5 rounded-[2px] border flex items-center justify-center shrink-0 ${
                progress.isCompleted
                  ? 'bg-[#16A34A] border-[#16A34A] text-white'
                  : depSummary.isBlocked
                    ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#DC2626] cursor-not-allowed'
                    : allowComplete
                      ? 'bg-white border-[#9CA3AF] hover:border-[#111827] cursor-pointer'
                      : 'bg-[#F3F4F6] border-[#D1D5DB] cursor-not-allowed opacity-60'
              }`}
            >
              {progress.isCompleted ? (
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              ) : depSummary.isBlocked ? (
                <Lock className="w-3 h-3" />
              ) : null}
            </button>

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
                  className="w-full text-[16px] font-semibold text-[#111827] border border-transparent hover:border-[#D1D5DB] focus:border-[#2563EB] px-1.5 py-0.5 -ml-1.5 rounded-[2px] focus:outline-none"
                />
              ) : (
                <h2 className="text-[16px] font-semibold text-[#111827]">{item.name}</h2>
              )}
              {progress.totalUnits > 1 && (
                <div className="mt-1 flex items-center gap-2 text-[11px] font-mono text-[#4B5563]">
                  <div className="w-28 h-1.5 bg-[#E5E7EB] rounded-[1px] overflow-hidden">
                    <div
                      className="h-full bg-[#2563EB]"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                  <span>
                    {progress.percent}% ({progress.completedUnits}/{progress.totalUnits} itens filhos)
                  </span>
                </div>
              )}
            </div>
          </div>

          {(currentUser.role === 'gestor' || currentUser.role === 'operador') &&
            scheduleStatus === 'em_vigor' &&
            listVersioned && (
            <div className="px-2.5 py-1.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-[2px] text-[11px] text-[#475563] flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-[#475563] shrink-0" />
              <span>
                Cronograma em vigor — clique em &ldquo;Modificar Planejamento&rdquo; para alterar título, nível, prazo ou bloqueios.
              </span>
            </div>
          )}
        </div>

        {/* Grade de Metadados Operacionais */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-[#E4E6EB] bg-[#F9FAFB] p-3.5 rounded-[2px]">
          {/* Nível hierárquico (Tarefa / Etapa / Marco) */}
          <div>
            <label htmlFor="drawer-item-type" className="block text-[11px] font-medium text-[#6B7280] mb-1">
              Nível hierárquico
            </label>
            <select
              id="drawer-item-type"
              disabled={!allowScheduleEdit}
              value={item.itemType}
              onChange={(e) => {
                const nextType = e.target.value as ItemType;
                onUpdateItem(
                  item.id,
                  { itemType: nextType },
                  'Nível hierárquico alterado',
                  `Alterou "${item.name}" para ${ITEM_TYPE_LABEL[nextType]}.`
                );
              }}
              className="w-full px-2 py-1.5 text-[12px] font-medium bg-white border border-[#D1D5DB] rounded-[2px] text-[#111827] disabled:bg-[#F3F4F6] disabled:text-[#6B7280]"
            >
              <option value="tarefa">Tarefa</option>
              <option value="etapa">Etapa</option>
              <option value="marco">Marco</option>
            </select>
          </div>

          {/* Status */}
          <div>
            <label htmlFor="drawer-status" className="block text-[11px] font-medium text-[#6B7280] mb-1">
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
              className="w-full px-2 py-1.5 text-[12px] font-medium bg-white border border-[#D1D5DB] rounded-[2px] text-[#111827] disabled:bg-[#F3F4F6] disabled:text-[#6B7280]"
            >
              <option value="pendente">Pendente</option>
              <option value="em_andamento">Em andamento</option>
              <option value="revisao">Em revisão</option>
              <option value="concluido" disabled={depSummary.isBlocked}>
                {depSummary.isBlocked ? 'Concluído (bloqueada)' : 'Concluído'}
              </option>
              <option value="encerrado">Encerrado</option>
            </select>
          </div>

          {/* Prioridade */}
          <div>
            <label htmlFor="drawer-priority" className="block text-[11px] font-medium text-[#6B7280] mb-1">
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
              className="w-full px-2 py-1.5 text-[12px] font-medium bg-white border border-[#D1D5DB] rounded-[2px] text-[#111827] disabled:bg-[#F3F4F6] disabled:text-[#6B7280]"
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
              <label htmlFor="drawer-startdate" className="block text-[11px] font-medium text-[#6B7280] mb-1">
                Data de início
              </label>
              <input
                id="drawer-startdate"
                type="date"
                disabled={!allowScheduleEdit}
                value={item.startDate ?? ''}
                onChange={(e) => {
                  const nextStart = e.target.value || null;
                  const patch: Partial<WorkItem> = { startDate: nextStart };
                  if (nextStart && item.dueDate && nextStart > item.dueDate) {
                    patch.dueDate = nextStart;
                  }
                  onUpdateItem(
                    item.id,
                    patch,
                    'Início atualizado',
                    nextStart ? `Data de início definida para ${nextStart}.` : 'Data de início removida.'
                  );
                }}
                className="w-full px-2 py-1.5 text-[12px] font-mono bg-white border border-[#D1D5DB] rounded-[2px] text-[#111827] disabled:bg-[#F3F4F6] disabled:text-[#6B7280]"
              />
            </div>
          )}

          {/* Vencimento */}
          <div className={item.itemType === 'marco' ? '' : 'sm:col-span-2'}>
            <label htmlFor="drawer-duedate" className="block text-[11px] font-medium text-[#6B7280] mb-1">
              {item.itemType === 'marco' ? 'Data do marco' : 'Vencimento / Término'}
            </label>
            <input
              id="drawer-duedate"
              type="date"
              disabled={!allowScheduleEdit}
              value={item.dueDate ?? ''}
              onChange={(e) => {
                const nextDate = e.target.value || null;
                const patch: Partial<WorkItem> = { dueDate: nextDate };
                if (nextDate && item.startDate && item.startDate > nextDate) {
                  patch.startDate = nextDate;
                }
                onUpdateItem(
                  item.id,
                  patch,
                  'Prazo atualizado',
                  nextDate ? `Vencimento definido para ${nextDate}.` : 'Data de vencimento removida.'
                );
              }}
              className="w-full px-2 py-1.5 text-[12px] font-mono bg-white border border-[#D1D5DB] rounded-[2px] text-[#111827] disabled:bg-[#F3F4F6] disabled:text-[#6B7280]"
            />
          </div>

          {/* Responsável + Botão Assumir + Sugestão de menor carga */}
          <div className="sm:col-span-2">
            <label htmlFor="drawer-assignee" className="block text-[11px] font-medium text-[#6B7280] mb-1">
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
          className="border border-[#E4E6EB] bg-[#F9FAFB] px-3 py-2.5 rounded-[2px] space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-[#4B5563]">
              <Clock className="w-3.5 h-3.5 text-[#6B7280]" />
              <span className="font-medium text-[#111827]">Tempo dedicado</span>
              <span className="font-mono text-[#6B7280] tabular-nums">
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
                        ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                        : 'border-[#D1D5DB] bg-white text-[#4B5563]'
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
                    className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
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
                    className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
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
                      className="px-2 py-1 text-[11px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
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
                      className="p-1 text-[#9CA3AF] hover:text-[#DC2626] rounded-[2px] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {activeTimerSession?.status === 'paused' && (
            <div className="text-[10px] text-[#6B7280]">
              Timer pausado — salvo automaticamente para retomar ou finalizar quando preferir, inclusive em outro dia.
            </div>
          )}

          {collaboratorTimeSummaries.length > 0 && (
            <div className="pt-1 border-t border-[#E5E7EB] flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
              {collaboratorTimeSummaries.map((sum) => (
                <div key={sum.userId} className="inline-flex items-center gap-1.5 text-[#374151]">
                  <span className="font-medium text-[#111827]">{sum.userName}:</span>
                  <span className="font-mono tabular-nums text-[#2563EB]">
                    {formatDurationCompact(sum.totalSeconds)}
                  </span>
                  {sum.hasRunning && (
                    <span className="text-[10px] text-[#15803D]">(ativo)</span>
                  )}
                  {!sum.hasRunning && sum.hasPaused && (
                    <span className="text-[10px] text-[#D97706]">(pausado)</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Descrição */}
        <div>
          <label htmlFor="drawer-desc" className="block text-[12px] font-semibold text-[#111827] mb-1.5">
            Descrição
          </label>
          <textarea
            id="drawer-desc"
            rows={3}
            disabled={!allowOperational}
            value={editingDesc}
            onChange={(e) => setEditingDesc(e.target.value)}
            onBlur={handleSaveDesc}
            placeholder="Adicione orientações, critérios de aceite ou observações..."
            className="w-full px-3 py-2 text-[12px] border border-[#D1D5DB] rounded-[2px] bg-white text-[#111827] focus:outline-none focus:border-[#2563EB] disabled:bg-[#F9FAFB] disabled:text-[#6B7280]"
          />
        </div>

        {/* Dependências (Bloqueios) */}
        <div
          data-testid="drawer-dependencies"
          className="border-t border-[#E4E6EB] pt-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-semibold text-[#111827] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#6B7280]" />
              <span>Dependências e Bloqueios</span>
            </h3>
            {depSummary.isBlocked && (
              <span className="text-[11px] font-medium text-[#DC2626]">
                Bloqueada ({depSummary.activeBlockers.length} pendente)
              </span>
            )}
          </div>

          {depSummary.isBlocked && (
            <div className="px-3 py-2 bg-[#FEF2F2] border border-[#FECACA] rounded-[2px] text-[11px] text-[#991B1B]">
              Conclusão bloqueada enquanto{' '}
              <strong>
                {depSummary.activeBlockers.map((b) => `"${b.name}"`).join(', ')}
              </strong>{' '}
              não for(em) concluída(s).
            </div>
          )}

          {!allowDependencies && (
            <div
              data-testid="dependencies-restricted-note"
              className="px-2.5 py-1.5 bg-[#F9FAFB] border border-[#E4E6EB] rounded-[2px] text-[11px] text-[#6B7280]"
            >
              {currentUser.role !== 'gestor' && currentUser.role !== 'operador'
                ? 'Apenas Gestor ou Operador associado pode vincular ou remover bloqueios estruturais.'
                : 'Cronograma em vigor — clique em "Modificar Planejamento" para editar bloqueios.'}
            </div>
          )}

          {/* Bloqueada por (predecessores) */}
          <div className="space-y-1.5">
            <div>
              <div className="text-[11px] font-medium text-[#4B5563]">
                Bloqueada por ({depSummary.blockers.length})
              </div>
              <p className="text-[10px] text-[#6B7280]">
                Vínculo espelhado automaticamente no campo &ldquo;Bloqueia&rdquo; da atividade bloqueadora.
              </p>
            </div>
            {depSummary.blockers.length === 0 ? (
              <p className="text-[11px] text-[#9CA3AF]">
                Nenhuma atividade bloqueadora vinculada.
              </p>
            ) : (
              <ul className="space-y-1">
                {depSummary.blockers.map((b) => {
                  const bDone = isItemEffectivelyCompleted(b, progressMap);
                  const bLabel = formatWorkItemHierarchyLabel(b, itemsById);
                  return (
                    <li
                      key={b.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[#E4E6EB] bg-[#F9FAFB] rounded-[2px] text-[12px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Lock
                          className={`w-3 h-3 shrink-0 ${
                            bDone ? 'text-[#16A34A]' : 'text-[#DC2626]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => onOpenItem(b.id)}
                          title={`Abrir "${bLabel}"`}
                          className={`text-left truncate hover:text-[#2563EB] hover:underline cursor-pointer ${
                            bDone ? 'line-through text-[#6B7280]' : 'font-medium text-[#111827]'
                          }`}
                        >
                          {bLabel}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[10px] font-mono ${
                            bDone ? 'text-[#16A34A]' : 'text-[#DC2626]'
                          }`}
                        >
                          {bDone ? 'Resolvido' : STATUS_LABEL[b.status]}
                        </span>
                        {allowDependencies && (
                          <button
                            type="button"
                            onClick={() => onRemoveBlockingLink(b.id, item.id)}
                            aria-label={`Remover bloqueador ${b.name}`}
                            className="text-[#9CA3AF] hover:text-[#DC2626] p-0.5 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {allowDependencies && candidateBlockers.length > 0 && (
              <div className="flex gap-1.5 pt-1">
                <select
                  aria-label="Selecionar atividade que bloqueia esta"
                  value={selectedBlockerId}
                  onChange={(e) => setSelectedBlockerId(e.target.value)}
                  className="flex-1 min-w-0 px-2 py-1 text-[11px] border border-[#D1D5DB] bg-white rounded-[2px]"
                >
                  <option value="">Adicionar bloqueadora...</option>
                  {candidateBlockers.map((cand) => (
                    <option key={cand.id} value={cand.id}>
                      {formatWorkItemHierarchyLabel(cand, itemsById)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedBlockerId}
                  onClick={() => {
                    if (!selectedBlockerId) return;
                    onAddBlockingLink(selectedBlockerId, item.id);
                    setSelectedBlockerId('');
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50 rounded-[2px] cursor-pointer"
                >
                  Vincular
                </button>
              </div>
            )}
          </div>

          {/* Bloqueia (sucessores) */}
          <div className="space-y-1.5 pt-1">
            <div>
              <div className="text-[11px] font-medium text-[#4B5563]">
                Bloqueia ({depSummary.blocking.length})
              </div>
              <p className="text-[10px] text-[#6B7280]">
                Cada atividade abaixo recebe este item em &ldquo;Bloqueada por&rdquo; automaticamente.
              </p>
            </div>
            {depSummary.blocking.length === 0 ? (
              <p className="text-[11px] text-[#9CA3AF]">
                Esta atividade não bloqueia nenhuma outra.
              </p>
            ) : (
              <ul className="space-y-1">
                {depSummary.blocking.map((b) => {
                  const bDone = isItemEffectivelyCompleted(b, progressMap);
                  const selfDone = progress.isCompleted;
                  const bLabel = formatWorkItemHierarchyLabel(b, itemsById);
                  return (
                    <li
                      key={b.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[#E4E6EB] bg-[#F9FAFB] rounded-[2px] text-[12px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ArrowRight
                          className={`w-3 h-3 shrink-0 ${
                            selfDone || bDone ? 'text-[#16A34A]' : 'text-[#B45309]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => onOpenItem(b.id)}
                          title={`Abrir "${bLabel}"`}
                          className={`text-left truncate hover:text-[#2563EB] hover:underline cursor-pointer ${
                            bDone ? 'line-through text-[#6B7280]' : 'font-medium text-[#111827]'
                          }`}
                        >
                          {bLabel}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[10px] font-mono ${
                            bDone
                              ? 'text-[#16A34A]'
                              : selfDone
                                ? 'text-[#16A34A]'
                                : 'text-[#B45309]'
                          }`}
                        >
                          {bDone ? 'Concluído' : selfDone ? 'Liberada' : `Bloqueada · ${STATUS_LABEL[b.status]}`}
                        </span>
                        {allowDependencies && (
                          <button
                            type="button"
                            onClick={() => onRemoveBlockingLink(item.id, b.id)}
                            aria-label={`Desvincular bloqueio de ${b.name}`}
                            className="text-[#9CA3AF] hover:text-[#DC2626] p-0.5 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {allowDependencies && candidateToBlock.length > 0 && (
              <div className="flex gap-1.5 pt-1">
                <select
                  aria-label="Selecionar atividade bloqueada por esta"
                  value={selectedBlockedId}
                  onChange={(e) => setSelectedBlockedId(e.target.value)}
                  className="flex-1 min-w-0 px-2 py-1 text-[11px] border border-[#D1D5DB] bg-white rounded-[2px]"
                >
                  <option value="">Marcar atividade como bloqueada...</option>
                  {candidateToBlock.map((cand) => (
                    <option key={cand.id} value={cand.id}>
                      {formatWorkItemHierarchyLabel(cand, itemsById)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedBlockedId}
                  onClick={() => {
                    if (!selectedBlockedId) return;
                    onAddBlockingLink(item.id, selectedBlockedId);
                    setSelectedBlockedId('');
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50 rounded-[2px] cursor-pointer"
                >
                  Bloquear
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Checklist Interno */}
        <div className="border-t border-[#E4E6EB] pt-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-semibold text-[#111827]">
              Checklist Interno
            </h3>
            <span className="text-[11px] font-mono text-[#6B7280] tabular-nums">
              {checklistDone}/{item.checklist.length} concluídos
            </span>
          </div>

          {item.checklist.length === 0 ? (
            <p className="text-[12px] text-[#9CA3AF]">
              Nenhum item de checklist cadastrado.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {item.checklist.map((chk) => (
                <li
                  key={chk.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[#E4E6EB] bg-[#F9FAFB] rounded-[2px]"
                >
                  <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!allowOperational}
                      checked={chk.completed}
                      onChange={() => onToggleChecklist(item.id, chk.id)}
                      className="rounded-[2px] border-[#9CA3AF]"
                    />
                    <span
                      className={`text-[12px] truncate ${
                        chk.completed ? 'line-through text-[#6B7280]' : 'text-[#111827]'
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
                      className="text-[#9CA3AF] hover:text-[#DC2626] p-0.5 cursor-pointer"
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
                aria-label="Novo item do checklist"
                placeholder="Adicionar subitem ao checklist..."
                value={newCheckText}
                onChange={(e) => setNewCheckText(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px] focus:outline-none focus:border-[#2563EB]"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 text-[12px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] rounded-[2px] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar</span>
              </button>
            </form>
          )}
        </div>

        {/* Anexos */}
        <div className="border-t border-[#E4E6EB] pt-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[12px] font-semibold text-[#111827] flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-[#6B7280]" />
                <span>Anexos ({item.attachments.length})</span>
              </h3>
              <p className="text-[10px] text-[#6B7280]">
                Arquivos até 450 KB ficam salvos para download por toda a equipe.
              </p>
            </div>
            {allowAttach && (
              <div className="flex items-center gap-1.5 shrink-0">
                <label
                  className={`px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] rounded-[2px] flex items-center gap-1 ${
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
            <div className="px-2.5 py-1.5 bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[11px] rounded-[2px]">
              {attachError}
            </div>
          )}

          {item.attachments.length === 0 ? (
            <p className="text-[12px] text-[#9CA3AF]">Nenhum arquivo anexado.</p>
          ) : (
            <ul className="divide-y divide-[#E4E6EB] border border-[#E4E6EB] rounded-[2px]">
              {item.attachments.map((att) => {
                const canDownload = Boolean(att.url && isSafeResourceUrl(att.url));
                return (
                  <li
                    key={att.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 bg-white text-[12px]"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#111827] truncate">{att.name}</div>
                      <div className="text-[11px] font-mono text-[#6B7280]">
                        {att.fileType} · {att.sizeLabel} · {att.uploadedAt} · {att.uploadedBy}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canDownload ? (
                        <button
                          type="button"
                          onClick={() => downloadResourceUrl(att.url!, att.name)}
                          aria-label={`Baixar anexo ${att.name}`}
                          className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] rounded-[2px] flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Baixar</span>
                        </button>
                      ) : (
                        <span
                          title="Anexo registrado antes da persistência de arquivos; envie novamente para disponibilizar o download."
                          className="px-2 py-0.5 text-[10px] font-mono text-[#9CA3AF] border border-[#E5E7EB] bg-[#F9FAFB] rounded-[2px]"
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
                          className="text-[#9CA3AF] hover:text-[#DC2626] p-1 cursor-pointer"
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
          className="border-t border-[#E4E6EB] pt-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[12px] font-semibold text-[#111827] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#6B7280]" />
              <span>Histórico de Alterações ({item.history.length})</span>
            </h3>
            {allowManualHistory && !isAddingMovement && (
              <button
                type="button"
                data-testid="add-movement-btn"
                onClick={() => setIsAddingMovement(true)}
                className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] rounded-[2px] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Adicionar movimentação</span>
              </button>
            )}
          </div>

          {allowManualHistory && isAddingMovement && (
            <form
              onSubmit={handleMovementSubmit}
              className="p-2.5 border border-[#CBD5E1] bg-[#F8FAFC] rounded-[2px] space-y-2"
            >
              <label
                htmlFor="manual-movement-note"
                className="block text-[11px] font-medium text-[#374151]"
              >
                Descreva a movimentação realizada
              </label>
              <textarea
                id="manual-movement-note"
                rows={2}
                autoFocus
                value={movementNote}
                onChange={(e) => setMovementNote(e.target.value)}
                placeholder="Ex.: Mandei por e-mail hoje para validação do fornecedor..."
                className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px] bg-white text-[#111827] focus:outline-none focus:border-[#2563EB]"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingMovement(false);
                    setMovementNote('');
                  }}
                  className="px-2.5 py-1 text-[11px] border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F3F4F6] rounded-[2px] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!movementNote.trim()}
                  className="px-2.5 py-1 text-[11px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] disabled:opacity-45 rounded-[2px] cursor-pointer"
                >
                  Registrar
                </button>
              </div>
            </form>
          )}

          {item.history.length === 0 ? (
            <p className="text-[12px] text-[#9CA3AF]">
              Nenhuma alteração registrada neste item ainda.
            </p>
          ) : (
            <ul className="space-y-2">
              {item.history.map((h) => (
                <li
                  key={h.id}
                  className="px-3 py-2 border border-[#E4E6EB] bg-[#F9FAFB] rounded-[2px] text-[11px]"
                >
                  <div className="flex items-center justify-between text-[#6B7280]">
                    <span className="font-semibold text-[#111827]">{h.actorName}</span>
                    <span className="font-mono tabular-nums">{h.timestamp}</span>
                  </div>
                  <div className="mt-0.5 text-[#374151]">
                    <span className="font-medium">{h.action}:</span> {h.detail}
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
