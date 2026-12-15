import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { DueFilter, FilterState, Project, ScopeMode, StatusFilter, Team, User, WorkItem } from '../types/pm';
import { canUseScopeToggle, isUserResponsibleForProject } from '../domain/permissions';
import {
  collectExternalAllocationOptions,
  getAllocatableInternalUsers,
} from '../domain/breakdownAllocation';
import { FilterPopover, type ActiveFilterTag } from './FilterPopover';

interface FilterToolbarProps {
  currentUser: User;
  scope: ScopeMode;
  onChangeScope: (scope: ScopeMode) => void;
  filters: FilterState;
  onChangeFilters: (next: FilterState) => void;
  teams?: Team[];
  projects: Project[];
  users: User[];
  items?: WorkItem[];
  showProjectFilter?: boolean;
  resultsCount?: number;
  rightSlot?: React.ReactNode;
}

interface DraftToolbarFilters {
  teamId: string;
  projectId: string;
  assigneeId: string;
  allocatedTo: string;
  dueFilter: DueFilter;
  statusFilter: StatusFilter;
}

const DUE_LABELS: Record<DueFilter, string> = {
  all: 'Todos os prazos',
  overdue: 'Vencidas',
  today: 'Vence hoje',
  '7d': 'Próx. 7 dias',
  '15d': 'Próx. 15 dias',
  '30d': 'Próx. 30 dias',
  'no-date': 'Sem data',
};

const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  not_closed: 'Não encerradas (padrão)',
  all: 'Todas',
  em_andamento: 'Em andamento',
  concluido: 'Concluídas',
  encerrado: 'Encerradas',
  pendente: 'Pendentes',
  revisao: 'Em revisão',
};

const FIELD_LABEL_CLASS =
  'block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1';
const SELECT_CLASS =
  'w-full h-8 px-2.5 text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] bg-white dark:bg-[#0D1117] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA] cursor-pointer';

export function FilterToolbar({
  currentUser,
  scope,
  onChangeScope,
  filters,
  onChangeFilters,
  teams = [],
  projects,
  users,
  items = [],
  showProjectFilter = true,
  resultsCount,
  rightSlot,
}: FilterToolbarProps) {
  const showScopeToggle =
    canUseScopeToggle(currentUser.role) && currentUser.role !== 'assistente';
  const currentStatusFilter: StatusFilter = filters.statusFilter ?? 'not_closed';
  const activeTeamId = filters.teamId ?? 'all';
  const activeAllocatedTo = filters.allocatedTo ?? 'all';

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [draft, setDraft] = useState<DraftToolbarFilters>({
    teamId: activeTeamId,
    projectId: filters.projectId,
    assigneeId: filters.assigneeId,
    allocatedTo: activeAllocatedTo,
    dueFilter: filters.dueFilter,
    statusFilter: currentStatusFilter,
  });

  const allocatableInternalUsers = useMemo(
    () => getAllocatableInternalUsers(users),
    [users]
  );
  const externalAllocationOptions = useMemo(
    () => collectExternalAllocationOptions(items),
    [items]
  );

  const scopeProjects = useMemo(
    () =>
      currentUser.role === 'operador' && scope === 'meus_projetos'
        ? projects.filter((p) => isUserResponsibleForProject(p, currentUser))
        : projects,
    [currentUser, scope, projects]
  );

  const draftFilteredProjectOptions = useMemo(
    () =>
      draft.teamId === 'all'
        ? scopeProjects
        : scopeProjects.filter((p) => p.teamId === draft.teamId),
    [draft.teamId, scopeProjects]
  );

  const hasDraftExternalMissing =
    draft.allocatedTo.startsWith('external:') &&
    !externalAllocationOptions.some((opt) => opt.value === draft.allocatedTo);

  const allScopeLabel = !showProjectFilter
    ? 'Todas do projeto'
    : currentUser.role === 'gestor' || currentUser.role === 'superadmin'
      ? 'Todos os projetos'
      : 'Projetos associados';

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraft({
        teamId: activeTeamId,
        projectId: filters.projectId,
        assigneeId: filters.assigneeId,
        allocatedTo: activeAllocatedTo,
        dueFilter: filters.dueFilter,
        statusFilter: currentStatusFilter,
      });
    }
    setIsFilterOpen(nextOpen);
  };

  const handleApplyFilters = () => {
    onChangeFilters({
      ...filters,
      teamId: showProjectFilter ? draft.teamId : activeTeamId,
      projectId: showProjectFilter ? draft.projectId : filters.projectId,
      assigneeId: currentUser.role !== 'assistente' ? draft.assigneeId : filters.assigneeId,
      allocatedTo: draft.allocatedTo,
      dueFilter: draft.dueFilter,
      statusFilter: draft.statusFilter,
      globalSearch: false,
    });
    setIsFilterOpen(false);
  };

  const handleClearPopoverFilters = () => {
    const cleared: DraftToolbarFilters = {
      teamId: 'all',
      projectId: 'all',
      assigneeId: 'all',
      allocatedTo: 'all',
      dueFilter: 'all',
      statusFilter: 'not_closed',
    };
    setDraft(cleared);
    onChangeFilters({
      ...filters,
      teamId: 'all',
      projectId: 'all',
      assigneeId: 'all',
      allocatedTo: 'all',
      dueFilter: 'all',
      statusFilter: 'not_closed',
      globalSearch: false,
    });
    setIsFilterOpen(false);
  };

  const activeTags = useMemo<ActiveFilterTag[]>(() => {
    const tags: ActiveFilterTag[] = [];

    if (showProjectFilter && teams.length > 0 && activeTeamId !== 'all') {
      const teamName = teams.find((t) => t.id === activeTeamId)?.name ?? 'Equipe';
      tags.push({
        key: 'team',
        label: `Equipe: ${teamName}`,
        onRemove: () =>
          onChangeFilters({
            ...filters,
            teamId: 'all',
            globalSearch: false,
          }),
      });
    }

    if (showProjectFilter && filters.projectId !== 'all') {
      const projName =
        projects.find((p) => p.id === filters.projectId)?.name ?? 'Projeto';
      tags.push({
        key: 'project',
        label: `Projeto: ${projName}`,
        onRemove: () =>
          onChangeFilters({
            ...filters,
            projectId: 'all',
            globalSearch: false,
          }),
      });
    }

    if (currentUser.role !== 'assistente' && filters.assigneeId !== 'all') {
      const assigneeName =
        filters.assigneeId === 'unassigned'
          ? 'Sem responsável'
          : users.find((u) => u.id === filters.assigneeId)?.name ?? 'Responsável';
      tags.push({
        key: 'assignee',
        label: `Responsável: ${assigneeName}`,
        onRemove: () => onChangeFilters({ ...filters, assigneeId: 'all' }),
      });
    }

    if (activeAllocatedTo !== 'all') {
      let allocLabel = activeAllocatedTo;
      if (activeAllocatedTo === 'none') {
        allocLabel = 'Ninguém';
      } else if (activeAllocatedTo === 'external_any') {
        allocLabel = 'Qualquer externo';
      } else if (activeAllocatedTo.startsWith('internal:')) {
        const uid = activeAllocatedTo.slice('internal:'.length);
        allocLabel = users.find((u) => u.id === uid)?.name ?? 'Interno';
      } else if (activeAllocatedTo.startsWith('external:')) {
        const matched = externalAllocationOptions.find(
          (opt) => opt.value === activeAllocatedTo
        );
        allocLabel = matched?.label ?? activeAllocatedTo.slice('external:'.length);
      }
      tags.push({
        key: 'allocated',
        label: `Alocado: ${allocLabel}`,
        onRemove: () => onChangeFilters({ ...filters, allocatedTo: 'all' }),
      });
    }

    if (filters.dueFilter !== 'all') {
      tags.push({
        key: 'due',
        label: `Prazo: ${DUE_LABELS[filters.dueFilter] ?? filters.dueFilter}`,
        onRemove: () => onChangeFilters({ ...filters, dueFilter: 'all' }),
      });
    }

    if (currentStatusFilter !== 'not_closed') {
      tags.push({
        key: 'status',
        label: `Status: ${STATUS_FILTER_LABELS[currentStatusFilter] ?? currentStatusFilter}`,
        onRemove: () => onChangeFilters({ ...filters, statusFilter: 'not_closed' }),
      });
    }

    return tags;
  }, [
    showProjectFilter,
    teams,
    activeTeamId,
    filters,
    projects,
    currentUser.role,
    users,
    activeAllocatedTo,
    externalAllocationOptions,
    currentStatusFilter,
    onChangeFilters,
  ]);

  const hasDraftFilters =
    (showProjectFilter && (draft.teamId !== 'all' || draft.projectId !== 'all')) ||
    (currentUser.role !== 'assistente' && draft.assigneeId !== 'all') ||
    draft.allocatedTo !== 'all' ||
    draft.dueFilter !== 'all' ||
    draft.statusFilter !== 'not_closed';

  const canClearPopover = activeTags.length > 0 || hasDraftFilters;

  const showLiveCount =
    typeof resultsCount === 'number' && filters.search.trim().length > 0;

  return (
    <div className="px-4 sm:px-5 py-2.5 bg-white dark:bg-[#161B22] border-b border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-2 min-w-0">
      <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
        {/* Escopo: Minhas tarefas vs Todos os projetos / Projetos associados / Todas do projeto */}
        {showScopeToggle && (
          <div
            role="group"
            aria-label="Escopo de visualização"
            className="h-8 inline-flex items-center border border-[#D1D5DB] dark:border-[#303847] bg-[#F3F4F6] dark:bg-[#1E2430] p-0.5 rounded-[4px] max-w-full"
          >
            <button
              type="button"
              onClick={() => {
                onChangeScope('projetos_associados');
                if (showProjectFilter && (activeTeamId !== 'all' || filters.projectId !== 'all')) {
                  onChangeFilters({
                    ...filters,
                    teamId: 'all',
                    projectId: 'all',
                    globalSearch: false,
                  });
                }
              }}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-[1px] transition-colors whitespace-nowrap cursor-pointer ${
                scope === 'projetos_associados'
                  ? 'bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] border border-[#D1D5DB] dark:border-[#303847]'
                  : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
              }`}
            >
              {allScopeLabel}
            </button>
            {currentUser.role === 'operador' && (
              <button
                type="button"
                data-testid="scope-meus-projetos-btn"
                onClick={() => {
                  onChangeScope('meus_projetos');
                  const selectedProj =
                    filters.projectId !== 'all'
                      ? projects.find((p) => p.id === filters.projectId)
                      : undefined;
                  if (
                    showProjectFilter &&
                    selectedProj &&
                    !isUserResponsibleForProject(selectedProj, currentUser)
                  ) {
                    onChangeFilters({
                      ...filters,
                      projectId: 'all',
                      globalSearch: false,
                    });
                  }
                }}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-[1px] transition-colors whitespace-nowrap cursor-pointer ${
                  scope === 'meus_projetos'
                    ? 'bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] border border-[#D1D5DB] dark:border-[#303847]'
                    : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
                }`}
              >
                Meus projetos
              </button>
            )}
            <button
              type="button"
              onClick={() => onChangeScope('minhas_tarefas')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-[1px] transition-colors whitespace-nowrap cursor-pointer ${
                scope === 'minhas_tarefas'
                  ? 'bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] border border-[#D1D5DB] dark:border-[#303847]'
                  : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
              }`}
            >
              Minhas tarefas
            </button>
          </div>
        )}

        {currentUser.role === 'assistente' && (
          <span className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-[#F9FAFB] dark:bg-[#1C212B] text-[#374151] dark:text-[#CBD5E1] rounded-[2px]">
            Somente minhas demandas associadas
          </span>
        )}

        {/* Busca em tempo real (nome, descrição e responsável) */}
        <div className="relative flex items-center w-full sm:w-auto min-w-0">
          <Search className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#94A3B8] absolute left-2 pointer-events-none" />
          <input
            type="text"
            aria-label="Buscar tarefas por nome, descrição ou responsável"
            placeholder="Buscar tarefa, descrição ou responsável..."
            value={filters.search}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                search: e.target.value,
              })
            }
            className={`h-8 pl-7 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] placeholder-[#9CA3AF] dark:placeholder-[#64748B] rounded-[4px] w-full sm:w-[240px] md:w-[265px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA] ${
              filters.search.length > 0 ? 'pr-7' : 'pr-2.5'
            }`}
          />
          {filters.search.length > 0 && (
            <button
              type="button"
              aria-label="Limpar busca"
              onClick={() => onChangeFilters({ ...filters, search: '' })}
              className="absolute right-1.5 p-0.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[3px] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Botão de Filtros com Popover e botão Aplicar */}
        <FilterPopover
          isOpen={isFilterOpen}
          onOpenChange={handleOpenChange}
          activeCount={activeTags.length}
          activeTags={activeTags}
          canClear={canClearPopover}
          onClear={handleClearPopoverFilters}
          onApply={handleApplyFilters}
          title="Filtrar tarefas"
          align="left"
          width={340}
          testId="toolbar-filters"
        >
          {showProjectFilter && teams.length > 0 && (
            <div>
              <label htmlFor="filter-team" className={FIELD_LABEL_CLASS}>
                Equipe
              </label>
              <select
                id="filter-team"
                aria-label="Filtrar por equipe"
                value={draft.teamId}
                onChange={(e) => {
                  const nextTeamId = e.target.value;
                  const currentProjectMatchesTeam =
                    draft.projectId === 'all' ||
                    nextTeamId === 'all' ||
                    projects.some(
                      (p) => p.id === draft.projectId && p.teamId === nextTeamId
                    );
                  setDraft((prev) => ({
                    ...prev,
                    teamId: nextTeamId,
                    projectId: currentProjectMatchesTeam ? prev.projectId : 'all',
                  }));
                }}
                className={SELECT_CLASS}
              >
                <option value="all">Todas</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {showProjectFilter && (
            <div>
              <label htmlFor="filter-project" className={FIELD_LABEL_CLASS}>
                Projeto
              </label>
              <select
                id="filter-project"
                aria-label="Filtrar por projeto"
                value={draft.projectId}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, projectId: e.target.value }))
                }
                className={SELECT_CLASS}
              >
                <option value="all">Todos</option>
                {draftFilteredProjectOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {currentUser.role !== 'assistente' && (
            <div>
              <label htmlFor="filter-assignee" className={FIELD_LABEL_CLASS}>
                Responsável
              </label>
              <select
                id="filter-assignee"
                aria-label="Filtrar por responsável"
                value={draft.assigneeId}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, assigneeId: e.target.value }))
                }
                className={SELECT_CLASS}
              >
                <option value="all">Todos</option>
                <option value="unassigned">Sem responsável</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="filter-allocated" className={FIELD_LABEL_CLASS}>
              Alocado com
            </label>
            <select
              id="filter-allocated"
              data-testid="filter-allocated"
              aria-label="Filtrar por alocado com"
              value={draft.allocatedTo}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, allocatedTo: e.target.value }))
              }
              className={SELECT_CLASS}
            >
              <option value="all">Todos</option>
              <option value="none">Ninguém</option>
              {allocatableInternalUsers.length > 0 && (
                <optgroup label="Internos">
                  {allocatableInternalUsers.map((u) => (
                    <option key={u.id} value={`internal:${u.id}`}>
                      {u.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Externos">
                <option value="external_any">Qualquer externo</option>
                {externalAllocationOptions.map((opt) => (
                  <option key={opt.key} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                {hasDraftExternalMissing && (
                  <option value={draft.allocatedTo}>
                    {draft.allocatedTo.slice('external:'.length)}
                  </option>
                )}
              </optgroup>
            </select>
          </div>

          <div>
            <label htmlFor="filter-due" className={FIELD_LABEL_CLASS}>
              Vencimento
            </label>
            <select
              id="filter-due"
              aria-label="Filtrar por vencimento"
              value={draft.dueFilter}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  dueFilter: e.target.value as DueFilter,
                }))
              }
              className={SELECT_CLASS}
            >
              <option value="all">Todos os prazos</option>
              <option value="overdue">Vencidas</option>
              <option value="today">Vence hoje</option>
              <option value="7d">Vence em menos de 7 dias</option>
              <option value="15d">Vence em menos de 15 dias</option>
              <option value="30d">Vence em menos de 30 dias</option>
              <option value="no-date">Sem data</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-status" className={FIELD_LABEL_CLASS}>
              Status
            </label>
            <select
              id="filter-status"
              aria-label="Filtrar por status"
              value={draft.statusFilter}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  statusFilter: e.target.value as StatusFilter,
                }))
              }
              className={SELECT_CLASS}
            >
              <option value="not_closed">Não encerradas (padrão)</option>
              <option value="all">Todas</option>
              <option value="em_andamento">Em andamento</option>
              <option value="concluido">Concluídas</option>
              <option value="encerrado">Encerradas</option>
              <option value="pendente">Pendentes</option>
              <option value="revisao">Em revisão</option>
            </select>
          </div>
        </FilterPopover>

        {showLiveCount && (
          <span
            data-testid="filter-results-count"
            className="text-[11px] font-mono text-[#4B5563] dark:text-[#94A3B8] tabular-nums whitespace-nowrap px-1"
          >
            {resultsCount} resultado(s)
          </span>
        )}
      </div>

      {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
    </div>
  );
}
