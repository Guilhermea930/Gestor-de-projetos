import { Search, X } from 'lucide-react';
import type { DueFilter, FilterState, Project, ScopeMode, StatusFilter, Team, User } from '../types/pm';
import { canUseScopeToggle, isUserResponsibleForProject } from '../domain/permissions';

interface FilterToolbarProps {
  currentUser: User;
  scope: ScopeMode;
  onChangeScope: (scope: ScopeMode) => void;
  filters: FilterState;
  onChangeFilters: (next: FilterState) => void;
  teams?: Team[];
  projects: Project[];
  users: User[];
  showProjectFilter?: boolean;
  resultsCount?: number;
  rightSlot?: React.ReactNode;
}

export function FilterToolbar({
  currentUser,
  scope,
  onChangeScope,
  filters,
  onChangeFilters,
  teams = [],
  projects,
  users,
  showProjectFilter = true,
  resultsCount,
  rightSlot,
}: FilterToolbarProps) {
  const showScopeToggle =
    canUseScopeToggle(currentUser.role) && currentUser.role !== 'assistente';
  const currentStatusFilter: StatusFilter = filters.statusFilter ?? 'not_closed';
  const activeTeamId = filters.teamId ?? 'all';
  const scopeProjects =
    currentUser.role === 'operador' && scope === 'meus_projetos'
      ? projects.filter((p) => isUserResponsibleForProject(p, currentUser))
      : projects;
  const filteredProjectOptions =
    activeTeamId === 'all' ? scopeProjects : scopeProjects.filter((p) => p.teamId === activeTeamId);
  const allScopeLabel = !showProjectFilter
    ? 'Todas do projeto'
    : currentUser.role === 'gestor' || currentUser.role === 'superadmin'
      ? 'Todos os projetos'
      : 'Projetos associados';

  const hasActiveFilters =
    (showProjectFilter && (activeTeamId !== 'all' || filters.projectId !== 'all')) ||
    filters.assigneeId !== 'all' ||
    filters.dueFilter !== 'all' ||
    currentStatusFilter !== 'not_closed' ||
    filters.search.trim().length > 0;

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

        {/* Filtro de Equipe (tela consolidada Tarefas) */}
        {showProjectFilter && teams.length > 0 && (
          <div className="h-8 flex items-center gap-1 border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] px-2.5 rounded-[4px]">
            <label htmlFor="filter-team" className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] whitespace-nowrap">
              Equipe:
            </label>
            <select
              id="filter-team"
              aria-label="Filtrar por equipe"
              value={activeTeamId}
              onChange={(e) => {
                const nextTeamId = e.target.value;
                const currentProjectMatchesTeam =
                  filters.projectId === 'all' ||
                  nextTeamId === 'all' ||
                  projects.some(
                    (p) => p.id === filters.projectId && p.teamId === nextTeamId
                  );
                onChangeFilters({
                  ...filters,
                  teamId: nextTeamId,
                  projectId: currentProjectMatchesTeam ? filters.projectId : 'all',
                  globalSearch: false,
                });
              }}
              className="text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] bg-transparent focus:outline-none cursor-pointer"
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

        {/* Filtro de Projeto */}
        {showProjectFilter && (
          <div className="h-8 flex items-center gap-1 border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] px-2.5 rounded-[4px]">
            <label htmlFor="filter-project" className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] whitespace-nowrap">
              Projeto:
            </label>
            <select
              id="filter-project"
              aria-label="Filtrar por projeto"
              value={filters.projectId}
              onChange={(e) =>
                onChangeFilters({
                  ...filters,
                  projectId: e.target.value,
                  globalSearch: false,
                })
              }
              className="text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="all">Todos</option>
              {filteredProjectOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Filtro de Responsável (oculto para Assistente que vê apenas suas próprias demandas) */}
        {currentUser.role !== 'assistente' && (
          <div className="h-8 flex items-center gap-1 border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] px-2.5 rounded-[4px]">
            <label htmlFor="filter-assignee" className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] whitespace-nowrap">
              Responsável:
            </label>
            <select
              id="filter-assignee"
              aria-label="Filtrar por responsável"
              value={filters.assigneeId}
              onChange={(e) => onChangeFilters({ ...filters, assigneeId: e.target.value })}
              className="text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] bg-transparent focus:outline-none cursor-pointer"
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

        {/* Filtro de Vencimento */}
        <div className="h-8 flex items-center gap-1 border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] px-2.5 rounded-[4px]">
          <label htmlFor="filter-due" className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] whitespace-nowrap">
            Vencimento:
          </label>
          <select
            id="filter-due"
            aria-label="Filtrar por vencimento"
            value={filters.dueFilter}
            onChange={(e) =>
              onChangeFilters({ ...filters, dueFilter: e.target.value as DueFilter })
            }
            className="text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] bg-transparent focus:outline-none cursor-pointer"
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

        {/* Filtro de Status / Situação */}
        <div className="h-8 flex items-center gap-1 border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] px-2.5 rounded-[4px]">
          <label htmlFor="filter-status" className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] whitespace-nowrap">
            Status:
          </label>
          <select
            id="filter-status"
            aria-label="Filtrar por status"
            value={currentStatusFilter}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                statusFilter: e.target.value as StatusFilter,
              })
            }
            className="text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] bg-transparent focus:outline-none cursor-pointer"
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

        {showLiveCount && (
          <span
            data-testid="filter-results-count"
            className="text-[11px] font-mono text-[#4B5563] dark:text-[#94A3B8] tabular-nums whitespace-nowrap px-1"
          >
            {resultsCount} resultado(s)
          </span>
        )}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                teamId: 'all',
                projectId: 'all',
                assigneeId: 'all',
                dueFilter: 'all',
                statusFilter: 'not_closed',
                search: '',
                globalSearch: false,
              })
            }
            className="h-8 px-2.5 text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] border border-[#D1D5DB] dark:border-[#303847] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[4px] flex items-center gap-1 transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Limpar</span>
          </button>
        )}
      </div>

      {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
    </div>
  );
}
