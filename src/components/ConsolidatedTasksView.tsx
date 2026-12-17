import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, AtSign, Check, CheckSquare, Diamond, Lock, Paperclip, UserPlus } from 'lucide-react';
import type {
  ComputedProgress,
  Project,
  ScopeMode,
  TaskList,
  Team,
  User,
  WorkItem,
} from '../types/pm';
import { getDependencySummary } from '../domain/dependencies';
import {
  buildTreeMaps,
  computeBreakdownProgress,
  getChecklistCompletionBlock,
} from '../domain/hierarchy';
import { findLatestMentionContext } from '../domain/mentions';
import {
  canAssumeItem,
  canToggleCompletion,
  canViewImpediments,
  isProjectVisibleToUser,
} from '../domain/permissions';
import { getImpedimentTooltipSummary, hasOpenImpediments } from '../domain/impediments';
import { formatDurationCompact, getTotalDedicatedSeconds } from '../domain/timeTracking';
import { getEffectiveItemStatus } from '../domain/views';
import { AssumeToCompleteModal } from './AssumeToCompleteModal';
import { MentionHighlightedText } from './MentionTextarea';
import {
  ITEM_TYPE_LABEL,
  PRIORITY_COLOR,
  PRIORITY_LABEL,
  STATUS_LABEL,
  STATUS_STYLE,
  formatShortDate,
  getDueTone,
} from '../utils/format';

export type ConsolidatedTasksTab = 'tasks' | 'mentions';

interface ConsolidatedTasksViewProps {
  scope: ScopeMode;
  items: WorkItem[];
  mentionedItems?: WorkItem[];
  activeTab?: ConsolidatedTasksTab;
  onChangeTab?: (tab: ConsolidatedTasksTab) => void;
  allItems: WorkItem[];
  projectsById: Record<string, Project>;
  teamsById?: Record<string, Team>;
  listsById: Record<string, TaskList>;
  usersById: Record<string, User>;
  progressMap: Record<string, ComputedProgress>;
  currentUser: User;
  referenceDateISO: string;
  searchQuery?: string;
  isGlobalSearch?: boolean;
  onExitGlobalSearch?: () => void;
  onToggleComplete: (itemId: string) => void;
  onAssumeItem: (itemId: string) => void;
  onOpenItem: (itemId: string) => void;
}

export function ConsolidatedTasksView({
  scope,
  items,
  mentionedItems = [],
  activeTab = 'tasks',
  onChangeTab,
  allItems,
  projectsById,
  teamsById = {},
  listsById,
  usersById,
  progressMap,
  currentUser,
  referenceDateISO,
  searchQuery = '',
  isGlobalSearch = false,
  onExitGlobalSearch,
  onToggleComplete,
  onAssumeItem,
  onOpenItem,
}: ConsolidatedTasksViewProps) {
  const [referenceNowMs] = useState<number>(() => Date.now());
  const [assumePromptItem, setAssumePromptItem] = useState<WorkItem | null>(null);
  const { itemsById: allById, childrenMap: allChildrenMap } = buildTreeMaps(allItems);
  const allUsersList = useMemo(() => Object.values(usersById), [usersById]);
  const hasSearchQuery = searchQuery.trim().length > 0;
  const isGestorScope = currentUser.role === 'gestor' || currentUser.role === 'superadmin';
  const isMentionsTab = activeTab === 'mentions';
  const displayedItems = isMentionsTab ? mentionedItems : items;

  const title = isMentionsTab
    ? `Menções — ${currentUser.name}`
    : isGlobalSearch
      ? scope === 'minhas_tarefas'
        ? 'Busca — Minhas tarefas'
        : scope === 'meus_projetos'
          ? 'Busca — Meus projetos'
          : isGestorScope
            ? 'Tarefas — Todos os projetos'
            : 'Tarefas dos projetos associados'
      : scope === 'minhas_tarefas'
        ? `Minhas tarefas — ${currentUser.name}`
        : scope === 'meus_projetos'
          ? `Meus projetos — ${currentUser.name}`
          : isGestorScope
            ? 'Tarefas — Todos os projetos'
            : 'Tarefas dos projetos associados';

  return (
    <div className="w-full p-4 sm:p-6 space-y-4" data-testid="consolidated-tasks-view">
      {onChangeTab && (
        <div className="flex items-center justify-between gap-3 border-b border-[#E4E6EB] dark:border-[#252C38] pb-3">
          <div
            role="tablist"
            aria-label="Abas de atividades"
            className="inline-flex items-center border border-[#D1D5DB] dark:border-[#303847] bg-[#F3F4F6] dark:bg-[#1E2430] p-0.5 rounded-[4px]"
          >
            {currentUser.role !== 'visualizador' && (
              <button
                type="button"
                role="tab"
                aria-selected={!isMentionsTab}
                data-testid="consolidated-tab-tasks"
                onClick={() => onChangeTab('tasks')}
                className={`px-3 py-1.5 text-[12px] font-medium rounded-[2px] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  !isMentionsTab
                    ? 'bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] border border-[#D1D5DB] dark:border-[#303847]'
                    : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] border border-transparent'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>Atividades</span>
                <span className="font-mono text-[11px] tabular-nums text-[#6B7280] dark:text-[#94A3B8]">
                  ({items.length})
                </span>
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={isMentionsTab}
              data-testid="consolidated-tab-mentions"
              onClick={() => onChangeTab('mentions')}
              className={`px-3 py-1.5 text-[12px] font-medium rounded-[2px] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                isMentionsTab
                  ? 'bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] border border-[#D1D5DB] dark:border-[#303847]'
                  : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] border border-transparent'
              }`}
            >
              <AtSign className="w-3.5 h-3.5" />
              <span>Menções</span>
              <span className="font-mono text-[11px] tabular-nums text-[#6B7280] dark:text-[#94A3B8]">
                ({mentionedItems.length})
              </span>
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#111827] dark:text-[#F1F5F9] leading-snug">
            {title}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {onExitGlobalSearch && !isMentionsTab && (
            <button
              type="button"
              onClick={onExitGlobalSearch}
              className="h-7 px-2.5 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] transition-colors cursor-pointer"
            >
              Voltar à visão do projeto
            </button>
          )}
          <span className="text-[12px] font-mono text-[#4B5563] dark:text-[#94A3B8] tabular-nums">
            {displayedItems.length} registro(s)
          </span>
        </div>
      </div>

      <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] overflow-x-auto">
        <div className="min-w-[920px]">
          <div className="border-l-[4px] border-l-transparent grid grid-cols-[minmax(210px,1fr)_140px_165px_110px_106px_74px_110px_82px] px-3 py-2 bg-[#F3F4F6] dark:bg-[#1E2430] border-b border-[#D1D5DB] dark:border-[#303847] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
            <div>Ação</div>
            <div>Equipe</div>
            <div>Projeto / Lista</div>
            <div>Progresso</div>
            <div>Status</div>
            <div>Prioridade</div>
            <div>Responsável</div>
            <div className="text-right">Vencimento</div>
          </div>

          {displayedItems.length === 0 ? (
            <div className="p-8 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
              {isMentionsTab
                ? 'Você ainda não foi mencionado(a) em nenhuma atividade. Quando alguém usar @usuário nos comentários, a atividade aparecerá aqui.'
                : 'Nenhuma tarefa encontrada para o escopo e filtros selecionados.'}
            </div>
          ) : (
            <div className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
              {displayedItems.map((item) => {
                const project = projectsById[item.projectId];
                const isExternalProject =
                  isMentionsTab && Boolean(project) && !isProjectVisibleToUser(project, currentUser);
                const mentionContext = isMentionsTab
                  ? findLatestMentionContext(item, currentUser, allUsersList)
                  : null;
                const team = project ? teamsById[project.teamId] : undefined;
                const list = listsById[item.listId];
                const assignee = item.assigneeId ? usersById[item.assigneeId] : null;
                const prog = progressMap[item.id] ?? {
                  percent: item.completed ? 100 : 0,
                  completedUnits: item.completed ? 1 : 0,
                  totalUnits: 1,
                  isCompleted: item.completed,
                };
                const effectiveStatus = getEffectiveItemStatus(item, prog);
                const dueTone = getDueTone(item.dueDate, prog.isCompleted, referenceDateISO);
                const depSummary = getDependencySummary(item.id, allItems, allById, progressMap);
                const checklistBlock = getChecklistCompletionBlock(item.id, allItems);
                const isExecutor = canToggleCompletion(currentUser.role, item, currentUser.id);
                const isFinishBlocked = depSummary.isFinishBlocked || checklistBlock.blocked;
                const allowComplete = isExecutor && (prog.isCompleted || !isFinishBlocked);
                const allowAssume =
                  canAssumeItem(currentUser.role, project, currentUser) &&
                  item.assigneeId !== currentUser.id;
                const hasChildren = (allChildrenMap[item.id] ?? []).length > 0;
                const breakdown =
                  !hasChildren && item.itemType !== 'etapa' ? computeBreakdownProgress(item) : null;
                const dedicatedSeconds =
                  currentUser.role === 'gestor' && prog.isCompleted
                    ? getTotalDedicatedSeconds(item.timeLogs, referenceNowMs)
                    : 0;

                return (
                  <div
                    key={item.id}
                    data-team-id={team?.id ?? ''}
                    style={{ borderLeftColor: team?.color ?? '#D1D5DB' }}
                    className="border-l-[4px] grid grid-cols-[minmax(210px,1fr)_140px_165px_110px_106px_74px_110px_82px] items-center px-3 py-2 text-[12px] hover:bg-[#F9FAFB] dark:hover:bg-[#202632]"
                  >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-2 min-w-0">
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
                                : `Concluir ${item.name}`
                            }
                            className={`w-4 h-4 rounded-[2px] border flex items-center justify-center shrink-0 ${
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

                      {item.itemType === 'marco' && (
                        <Diamond className="w-3 h-3 text-[#B45309] dark:text-[#FCD34D] shrink-0" />
                      )}

                      <span className="text-[10px] font-mono uppercase text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                        {ITEM_TYPE_LABEL[item.itemType]}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenItem(item.id)}
                        className={`text-left truncate hover:text-[#2563EB] dark:hover:text-[#93C5FD] cursor-pointer ${
                          prog.isCompleted ? 'line-through text-[#6B7280] dark:text-[#94A3B8]' : 'font-medium text-[#111827] dark:text-[#F1F5F9]'
                        }`}
                      >
                        {item.name}
                      </button>
                      {canViewImpediments(currentUser.role) && hasOpenImpediments(item) && (
                        <span
                          data-testid={`consolidated-impediment-indicator-${item.id}`}
                          title={getImpedimentTooltipSummary(item)}
                          aria-label={getImpedimentTooltipSummary(item)}
                          className="inline-flex items-center text-[#D97706]/80 dark:text-[#FBBF24]/80 shrink-0"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                      )}
                      {dedicatedSeconds > 0 && (
                        <span
                          data-testid={`consolidated-completed-time-${item.id}`}
                          title="Tempo registrado nesta atividade"
                          className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8] tabular-nums shrink-0"
                        >
                          · {formatDurationCompact(dedicatedSeconds)}
                        </span>
                      )}
                      {depSummary.isBlocked && (
                        <span
                          title={`Bloqueada por: ${depSummary.activeBlockers.map((b) => b.name).join(', ')}`}
                          className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#DC2626] dark:text-[#F87171] shrink-0"
                        >
                          <Lock className="w-2.5 h-2.5" />
                          <span>Bloqueada ({depSummary.activeBlockers.length})</span>
                        </span>
                      )}
                      {depSummary.activeBlocking.length > 0 && (
                        <span
                          title={`Bloqueia: ${depSummary.activeBlocking.map((b) => b.name).join(', ')}`}
                          className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#B45309] dark:text-[#FCD34D] shrink-0"
                        >
                          <ArrowRight className="w-2.5 h-2.5" />
                          <span>Bloqueia {depSummary.activeBlocking.length}</span>
                        </span>
                      )}
                      {item.attachments.length > 0 && (
                        <Paperclip className="w-3 h-3 text-[#6B7280] dark:text-[#94A3B8] shrink-0" />
                      )}
                    </div>
                    {isMentionsTab && mentionContext && (
                      <div className="pl-6 mt-1 text-[11px] text-[#4B5563] dark:text-[#94A3B8] line-clamp-2 break-words">
                        <span className="font-medium text-[#374151] dark:text-[#CBD5E1]">
                          {mentionContext.actorName}:
                        </span>{' '}
                        <MentionHighlightedText text={mentionContext.snippet} users={allUsersList} />
                      </div>
                    )}
                    {!isMentionsTab && (hasSearchQuery || isGlobalSearch) && item.description.trim().length > 0 && (
                      <p className="pl-6 mt-0.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8] truncate">
                        {item.description}
                      </p>
                    )}
                  </div>

                  <div className="min-w-0 pr-2 flex items-center gap-1.5">
                    {team ? (
                      <>
                        <span
                          className="w-4 h-4 text-[9px] font-bold text-white flex items-center justify-center rounded-[2px] shrink-0"
                          style={{ backgroundColor: team.color }}
                          title={team.name}
                        >
                          {team.code}
                        </span>
                        <span className="text-[12px] text-[#374151] dark:text-[#CBD5E1] truncate" title={team.name}>
                          {team.name}
                        </span>
                      </>
                    ) : (
                      <span className="text-[11px] text-[#9CA3AF] dark:text-[#64748B]">—</span>
                    )}
                  </div>

                  <div className="min-w-0 pr-2">
                    <div className="text-[12px] font-medium text-[#374151] dark:text-[#CBD5E1] truncate">
                      {project?.name}
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-[#6B7280] dark:text-[#94A3B8] truncate">
                      <span className="truncate">{list?.name}</span>
                      {isExternalProject && (
                        <span
                          data-testid={`external-project-tag-${item.id}`}
                          className="text-[10px] font-mono text-[#1D4ED8] dark:text-[#93C5FD] shrink-0"
                        >
                          · Externo
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pr-3">
                    {hasChildren || item.itemType === 'etapa' ? (
                      <>
                        <div className="flex-1 h-1.5 bg-[#E5E7EB] dark:bg-[#2B3240] rounded-[1px] overflow-hidden">
                          <div
                            className={`h-full ${
                              prog.percent === 100 ? 'bg-[#16A34A]' : 'bg-[#2563EB]'
                            }`}
                            style={{ width: `${prog.percent}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                          {prog.percent}%
                        </span>
                      </>
                    ) : breakdown ? (
                      <div className="flex items-center gap-1.5">
                        <div className="w-10 h-1 bg-[#E5E7EB] dark:bg-[#2B3240] rounded-[1px] overflow-hidden shrink-0">
                          <div
                            className={`h-full ${
                              prog.percent === 100 ? 'bg-[#16A34A]' : 'bg-[#3B82F6]'
                            }`}
                            style={{ width: `${prog.percent}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-[#4B5563] dark:text-[#94A3B8] tabular-nums">
                          {prog.percent}%
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
                        {prog.percent}%
                      </span>
                    )}
                  </div>

                  <div className="pr-2">
                    <span
                      className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded-[2px] whitespace-nowrap ${
                        STATUS_STYLE[effectiveStatus]
                      }`}
                    >
                      {STATUS_LABEL[effectiveStatus]}
                    </span>
                  </div>

                  <div className="pr-2">
                    <span className={`text-[11px] font-medium ${PRIORITY_COLOR[item.priority]}`}>
                      {PRIORITY_LABEL[item.priority]}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 min-w-0 pr-1">
                    {assignee ? (
                      <span className="text-[12px] text-[#374151] dark:text-[#CBD5E1] truncate">
                        {assignee.name}
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#9CA3AF] dark:text-[#64748B]">—</span>
                    )}
                    {allowAssume && (
                      <button
                        type="button"
                        onClick={() => onAssumeItem(item.id)}
                        title="Assumir atividade"
                        className="p-0.5 text-[#1D4ED8] dark:text-[#93C5FD] hover:bg-[#EFF6FF] dark:hover:bg-[#172554]/60 rounded-[2px] cursor-pointer shrink-0"
                      >
                        <UserPlus className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <div className="text-right">
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        dueTone === 'overdue'
                          ? 'text-[#DC2626] dark:text-[#F87171] font-semibold'
                          : dueTone === 'soon'
                            ? 'text-[#D97706] dark:text-[#FBBF24] font-medium'
                            : 'text-[#4B5563] dark:text-[#94A3B8]'
                      }`}
                    >
                      {formatShortDate(item.dueDate)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </div>
      </div>

      {assumePromptItem && (
        <AssumeToCompleteModal
          itemName={assumePromptItem.name}
          canAssume={
            canAssumeItem(currentUser.role, projectsById[assumePromptItem.projectId], currentUser) &&
            assumePromptItem.assigneeId !== currentUser.id
          }
          onAssume={() => onAssumeItem(assumePromptItem.id)}
          onClose={() => setAssumePromptItem(null)}
        />
      )}
    </div>
  );
}
