import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  CheckSquare,
  Diamond,
  ExternalLink,
  Layers,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import type {
  Project,
  TaskList,
  Team,
  User,
  WorkItem,
  WorkItemImpediment,
} from '../types/pm';
import {
  DEFAULT_IMPEDIMENT_PANEL_FILTERS,
  applyImpedimentParty,
  collectDistinctImpedimentExternalParties,
  collectScopedImpediments,
  filterImpedimentRows,
  impedimentToAllocationValue,
  type FlattenedImpedimentRow,
  type ImpedimentPanelFilters,
  type ImpedimentStatusFilter,
} from '../domain/impediments';
import { canManageImpediments, isProjectVisibleToUser } from '../domain/permissions';
import type { BreakdownAllocationValue } from '../domain/breakdownAllocation';
import { nowTimestamp } from '../utils/format';
import { BreakdownAllocatorPicker } from './BreakdownAllocatorPicker';
import { FilterPopover, type ActiveFilterTag } from './FilterPopover';
import { HoverTooltip } from './HoverTooltip';

interface ImpedimentsPanelViewProps {
  items: WorkItem[];
  projects: Project[];
  teams: Team[];
  lists: TaskList[];
  users: User[];
  usersById: Record<string, User>;
  projectsById: Record<string, Project>;
  teamsById: Record<string, Team>;
  listsById: Record<string, TaskList>;
  currentUser: User;
  onOpenItem: (itemId: string) => void;
  onUpdateItem: (
    itemId: string,
    patch: Partial<WorkItem>,
    logAction?: string,
    logDetail?: string
  ) => void;
}

const EMPTY_PARTY: BreakdownAllocationValue = {
  allocatedType: null,
  allocatedUserId: null,
  allocatedExternalName: null,
};

const STATUS_FILTER_LABEL: Record<ImpedimentStatusFilter, string> = {
  all: 'Todas',
  open: 'Em aberto',
  resolved: 'Solucionado',
};

export function ImpedimentsPanelView({
  items,
  projects,
  teams,
  lists,
  users,
  usersById,
  projectsById,
  teamsById,
  listsById,
  currentUser,
  onOpenItem,
  onUpdateItem,
}: ImpedimentsPanelViewProps) {
  const [filters, setFilters] = useState<ImpedimentPanelFilters>(
    DEFAULT_IMPEDIMENT_PANEL_FILTERS
  );
  const [draftFilters, setDraftFilters] = useState<ImpedimentPanelFilters>(
    DEFAULT_IMPEDIMENT_PANEL_FILTERS
  );
  const [filterOpen, setFilterOpen] = useState(false);

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [editingParty, setEditingParty] = useState<BreakdownAllocationValue>(EMPTY_PARTY);

  const scopedRows = useMemo(
    () =>
      collectScopedImpediments({
        items,
        projectsById,
        teamsById,
        listsById,
        usersById,
        currentUser,
      }),
    [items, projectsById, teamsById, listsById, usersById, currentUser]
  );

  const visibleProjects = useMemo(() => {
    if (currentUser.role === 'gestor' || currentUser.role === 'superadmin') {
      return projects;
    }
    return projects.filter((p) => isProjectVisibleToUser(p, currentUser));
  }, [projects, currentUser]);

  const visibleTeams = useMemo(() => {
    if (currentUser.role === 'gestor' || currentUser.role === 'superadmin') {
      return teams;
    }
    const teamIds = new Set(visibleProjects.map((p) => p.teamId));
    return teams.filter((t) => teamIds.has(t.id) || t.memberIds.includes(currentUser.id));
  }, [teams, visibleProjects, currentUser]);

  const draftProjectsForSelect = useMemo(() => {
    if (draftFilters.teamId === 'all') return visibleProjects;
    return visibleProjects.filter((p) => p.teamId === draftFilters.teamId);
  }, [visibleProjects, draftFilters.teamId]);

  const externalParties = useMemo(
    () => collectDistinctImpedimentExternalParties(scopedRows),
    [scopedRows]
  );

  const filteredRows = useMemo(
    () => filterImpedimentRows(scopedRows, filters),
    [scopedRows, filters]
  );

  const stats = useMemo(() => {
    let open = 0;
    let resolved = 0;
    let externalOpen = 0;
    for (const row of filteredRows) {
      if (row.impediment.resolved) {
        resolved += 1;
      } else {
        open += 1;
        if (row.impediment.partyType === 'external') {
          externalOpen += 1;
        }
      }
    }
    return { total: filteredRows.length, open, resolved, externalOpen };
  }, [filteredRows]);

  const activeFilterCount =
    (filters.partyFilter !== 'all' ? 1 : 0) +
    (filters.teamId !== 'all' ? 1 : 0) +
    (filters.projectId !== 'all' ? 1 : 0) +
    (filters.status !== 'all' ? 1 : 0);

  const canClearDraft =
    draftFilters.partyFilter !== 'all' ||
    draftFilters.teamId !== 'all' ||
    draftFilters.projectId !== 'all' ||
    draftFilters.status !== 'all';

  const resolvePartyFilterLabel = (value: string): string => {
    if (value === 'none') return 'Ninguém';
    if (value === 'external_any') return 'Qualquer ente externo';
    if (value.startsWith('internal:')) {
      const uid = value.slice('internal:'.length);
      return usersById[uid]?.name ?? 'Interno';
    }
    if (value.startsWith('external:')) {
      const key = value.slice('external:'.length);
      return externalParties.find((p) => p.key === key)?.label ?? key;
    }
    return value;
  };

  const activeTags: ActiveFilterTag[] = [];
  if (filters.status !== 'all') {
    activeTags.push({
      key: 'status',
      label: `Situação: ${STATUS_FILTER_LABEL[filters.status]}`,
      onRemove: () => {
        setFilters((prev) => ({ ...prev, status: 'all' }));
        setDraftFilters((prev) => ({ ...prev, status: 'all' }));
      },
    });
  }
  if (filters.partyFilter !== 'all') {
    activeTags.push({
      key: 'party',
      label: `Com: ${resolvePartyFilterLabel(filters.partyFilter)}`,
      onRemove: () => {
        setFilters((prev) => ({ ...prev, partyFilter: 'all' }));
        setDraftFilters((prev) => ({ ...prev, partyFilter: 'all' }));
      },
    });
  }
  if (filters.teamId !== 'all') {
    activeTags.push({
      key: 'team',
      label: `Equipe: ${teamsById[filters.teamId]?.name ?? filters.teamId}`,
      onRemove: () => {
        setFilters((prev) => ({ ...prev, teamId: 'all' }));
        setDraftFilters((prev) => ({ ...prev, teamId: 'all' }));
      },
    });
  }
  if (filters.projectId !== 'all') {
    activeTags.push({
      key: 'project',
      label: `Projeto: ${projectsById[filters.projectId]?.name ?? filters.projectId}`,
      onRemove: () => {
        setFilters((prev) => ({ ...prev, projectId: 'all' }));
        setDraftFilters((prev) => ({ ...prev, projectId: 'all' }));
      },
    });
  }

  const handleOpenFilterChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraftFilters(filters);
    }
    setFilterOpen(nextOpen);
  };

  const handleApplyFilters = () => {
    setFilters((prev) => ({
      ...draftFilters,
      search: prev.search,
    }));
    setFilterOpen(false);
  };

  const handleClearFilters = () => {
    const cleared: ImpedimentPanelFilters = {
      ...DEFAULT_IMPEDIMENT_PANEL_FILTERS,
      search: filters.search,
    };
    setDraftFilters(cleared);
    setFilters(cleared);
  };

  const mutateItemImpediments = (
    row: FlattenedImpedimentRow,
    updater: (list: WorkItemImpediment[]) => WorkItemImpediment[],
    logAction: string,
    logDetail: string
  ) => {
    const currentList = row.item.impediments ?? [];
    const nextList = updater(currentList);
    onUpdateItem(row.item.id, { impediments: nextList }, logAction, logDetail);
  };

  const handleToggleResolve = (row: FlattenedImpedimentRow) => {
    const nextResolved = !row.impediment.resolved;
    const stamp = nowTimestamp();
    mutateItemImpediments(
      row,
      (list) =>
        list.map((imp) => {
          if (imp.id !== row.impediment.id) return imp;
          if (nextResolved) {
            return {
              ...imp,
              resolved: true,
              resolvedAt: stamp,
              resolvedByName: currentUser.name,
            };
          }
          const reopened: WorkItemImpediment = { ...imp, resolved: false };
          delete reopened.resolvedAt;
          delete reopened.resolvedByName;
          return reopened;
        }),
      nextResolved ? 'Entrave solucionado' : 'Entrave reaberto',
      nextResolved
        ? `Entrave "${row.impediment.description}" concluído em "${row.item.name}".`
        : `Entrave "${row.impediment.description}" reaberto em "${row.item.name}".`
    );
  };

  const handleDeleteImpediment = (row: FlattenedImpedimentRow) => {
    mutateItemImpediments(
      row,
      (list) => list.filter((imp) => imp.id !== row.impediment.id),
      'Entrave excluído',
      `Entrave "${row.impediment.description}" removido de "${row.item.name}".`
    );
    if (editingKey === `${row.item.id}:${row.impediment.id}`) {
      setEditingKey(null);
      setEditingText('');
      setEditingParty(EMPTY_PARTY);
    }
  };

  const startEditing = (row: FlattenedImpedimentRow) => {
    setEditingKey(`${row.item.id}:${row.impediment.id}`);
    setEditingText(row.impediment.description);
    setEditingParty(impedimentToAllocationValue(row.impediment));
  };

  const cancelEditing = () => {
    setEditingKey(null);
    setEditingText('');
    setEditingParty(EMPTY_PARTY);
  };

  const saveEditing = (row: FlattenedImpedimentRow) => {
    const trimmed = editingText.trim();
    if (!trimmed) return;
    const stamp = nowTimestamp();
    mutateItemImpediments(
      row,
      (list) =>
        list.map((imp) => {
          if (imp.id !== row.impediment.id) return imp;
          return applyImpedimentParty(
            {
              ...imp,
              description: trimmed.slice(0, 600),
              updatedAt: stamp,
            },
            editingParty
          );
        }),
      'Entrave editado',
      `Entrave atualizado em "${row.item.name}": "${trimmed.slice(0, 200)}".`
    );
    cancelEditing();
  };

  const selectClass =
    'w-full h-8 px-2 text-[12px] bg-white dark:bg-[#11151C] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] text-[#111827] dark:text-[#F1F5F9] focus:outline-none focus:border-[#2563EB]';

  return (
    <div
      data-testid="impediments-panel-view"
      className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[#F7F8FA] dark:bg-[#0D1117]"
    >
      {/* Header & KPI strip */}
      <div className="px-4 sm:px-6 pt-4 pb-3 bg-white dark:bg-[#161B22] border-b border-[#E4E6EB] dark:border-[#252C38] shrink-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#D97706] dark:text-[#FBBF24] shrink-0" />
            <h1 className="text-[16px] font-semibold text-[#111827] dark:text-[#F1F5F9] tracking-tight truncate">
              Painel de Entraves
            </h1>
            <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
              ({currentUser.role === 'gestor' || currentUser.role === 'superadmin'
                ? 'Todos os projetos'
                : 'Seus projetos'})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[12px]">
            <div className="px-2.5 py-1 bg-[#F9FAFB] dark:bg-[#11151C] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] flex items-center gap-1.5">
              <span className="text-[#6B7280] dark:text-[#94A3B8]">Total</span>
              <span className="font-mono font-semibold text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                {stats.total}
              </span>
            </div>
            <div className="px-2.5 py-1 bg-[#FFFBEB]/70 dark:bg-[#451A03]/25 border border-[#FDE68A] dark:border-[#92400E]/45 rounded-[4px] flex items-center gap-1.5">
              <span className="text-[#92400E] dark:text-[#FCD34D]">Em aberto</span>
              <span
                data-testid="impediments-open-count"
                className="font-mono font-semibold text-[#B45309] dark:text-[#FBBF24] tabular-nums"
              >
                {stats.open}
              </span>
            </div>
            <div className="px-2.5 py-1 bg-[#F0FDF4]/70 dark:bg-[#052E16]/25 border border-[#BBF7D0] dark:border-[#15803D]/45 rounded-[4px] flex items-center gap-1.5">
              <span className="text-[#166534] dark:text-[#86EFAC]">Solucionados</span>
              <span className="font-mono font-semibold text-[#15803D] dark:text-[#4ADE80] tabular-nums">
                {stats.resolved}
              </span>
            </div>
            <div className="px-2.5 py-1 bg-[#F9FAFB] dark:bg-[#11151C] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] flex items-center gap-1.5">
              <span className="text-[#6B7280] dark:text-[#94A3B8]">Externos abertos</span>
              <span className="font-mono font-semibold text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                {stats.externalOpen}
              </span>
            </div>
          </div>
        </div>

        {/* Search + FilterPopover */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-[340px]">
            <Search className="w-3.5 h-3.5 text-[#9CA3AF] dark:text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, search: e.target.value }))
              }
              placeholder="Buscar por entrave, atividade, projeto ou ente..."
              data-testid="impediments-search-input"
              className="w-full h-8 pl-8 pr-7 text-[12px] bg-white dark:bg-[#11151C] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#9CA3AF] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#2563EB]"
            />
            {filters.search && (
              <button
                type="button"
                aria-label="Limpar busca"
                onClick={() => setFilters((prev) => ({ ...prev, search: '' }))}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#374151] dark:hover:text-[#F1F5F9] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <FilterPopover
            isOpen={filterOpen}
            onOpenChange={handleOpenFilterChange}
            activeCount={activeFilterCount}
            activeTags={activeTags}
            canClear={canClearDraft}
            onClear={handleClearFilters}
            onApply={handleApplyFilters}
            title="Filtrar entraves"
            buttonLabel="Filtros"
            testId="impediments-filter-popover"
            width={340}
          >
            <div>
              <label className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
                Com quem é o entrave
              </label>
              <select
                value={draftFilters.partyFilter}
                onChange={(e) =>
                  setDraftFilters((prev) => ({ ...prev, partyFilter: e.target.value }))
                }
                data-testid="impediments-filter-party"
                className={selectClass}
              >
                <option value="all">Todos</option>
                <option value="none">Ninguém</option>
                <option value="external_any">Qualquer ente externo</option>
                {users.length > 0 && (
                  <optgroup label="Entes internos">
                    {users.map((u) => (
                      <option key={u.id} value={`internal:${u.id}`}>
                        {u.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {externalParties.length > 0 && (
                  <optgroup label="Entes externos">
                    {externalParties.map((ext) => (
                      <option key={ext.key} value={`external:${ext.key}`}>
                        {ext.label} (Externo)
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
                Equipe
              </label>
              <select
                value={draftFilters.teamId}
                onChange={(e) => {
                  const nextTeam = e.target.value;
                  setDraftFilters((prev) => {
                    const projectStillValid =
                      nextTeam === 'all' ||
                      prev.projectId === 'all' ||
                      projectsById[prev.projectId]?.teamId === nextTeam;
                    return {
                      ...prev,
                      teamId: nextTeam,
                      projectId: projectStillValid ? prev.projectId : 'all',
                    };
                  });
                }}
                data-testid="impediments-filter-team"
                className={selectClass}
              >
                <option value="all">Todas as equipes</option>
                {visibleTeams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
                Projeto
              </label>
              <select
                value={draftFilters.projectId}
                onChange={(e) =>
                  setDraftFilters((prev) => ({ ...prev, projectId: e.target.value }))
                }
                data-testid="impediments-filter-project"
                className={selectClass}
              >
                <option value="all">Todos os projetos</option>
                {draftProjectsForSelect.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
                Situação
              </label>
              <select
                value={draftFilters.status}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    status: e.target.value as ImpedimentStatusFilter,
                  }))
                }
                data-testid="impediments-filter-status"
                className={selectClass}
              >
                <option value="all">Todas</option>
                <option value="open">Em aberto</option>
                <option value="resolved">Solucionado</option>
              </select>
            </div>
          </FilterPopover>
        </div>
      </div>

      {/* Main list / table */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        {filteredRows.length === 0 ? (
          <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-10 text-center space-y-2">
            <AlertTriangle className="w-6 h-6 text-[#9CA3AF] dark:text-[#64748B] mx-auto" />
            <div className="text-[13px] font-medium text-[#374151] dark:text-[#CBD5E1]">
              {scopedRows.length === 0
                ? 'Nenhum entrave registrado nos projetos visíveis.'
                : 'Nenhum entrave encontrado para os filtros aplicados.'}
            </div>
            {(activeFilterCount > 0 || filters.search) && (
              <button
                type="button"
                onClick={() => {
                  setFilters(DEFAULT_IMPEDIMENT_PANEL_FILTERS);
                  setDraftFilters(DEFAULT_IMPEDIMENT_PANEL_FILTERS);
                }}
                className="px-3 py-1.5 text-[12px] font-medium text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#11151C] text-[11px] font-semibold text-[#6B7280] dark:text-[#94A3B8]">
                  <th className="py-2.5 px-3 w-[108px]">Situação</th>
                  <th className="py-2.5 px-3">Pendência / Entrave</th>
                  <th className="py-2.5 px-3 w-[170px]">Com quem ocorreu</th>
                  <th className="py-2.5 px-3 w-[230px]">Atividade</th>
                  <th className="py-2.5 px-3 w-[190px]">Projeto / Equipe</th>
                  <th className="py-2.5 px-3 w-[110px] text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F4] dark:divide-[#202632] text-[12px]">
                {filteredRows.map((row) => {
                  const rowKey = `${row.item.id}:${row.impediment.id}`;
                  const isEditing = editingKey === rowKey;
                  const canManage = canManageImpediments(
                    currentUser.role,
                    row.item,
                    currentUser.id,
                    row.project
                  );
                  const isResolved = row.impediment.resolved;

                  return (
                    <tr
                      key={rowKey}
                      data-testid={`impediment-panel-row-${row.impediment.id}`}
                      className={`align-top transition-colors ${
                        isResolved
                          ? 'bg-[#FAFAFA]/60 dark:bg-[#12161D]/40 text-[#6B7280] dark:text-[#94A3B8]'
                          : 'hover:bg-[#F9FAFB] dark:hover:bg-[#1B222D]'
                      }`}
                    >
                      {/* Situação */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {isResolved ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803D] dark:text-[#86EFAC]">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Solucionado</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B45309] dark:text-[#FBBF24]">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>Em aberto</span>
                          </span>
                        )}
                      </td>

                      {/* Descrição + inline edit */}
                      <td className="py-2.5 px-3">
                        {isEditing ? (
                          <div className="space-y-2 max-w-[440px]">
                            <textarea
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              rows={2}
                              className="w-full px-2 py-1.5 text-[12px] bg-white dark:bg-[#0D1117] border border-[#2563EB] rounded-[4px] text-[#111827] dark:text-[#F1F5F9] focus:outline-none resize-none"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <BreakdownAllocatorPicker
                                value={editingParty}
                                users={users}
                                usersById={usersById}
                                onChange={setEditingParty}
                                popoverTitle="Com quem ocorreu o entrave"
                                emptyLabel="Ninguém"
                                clearLabel="Ninguém (limpar)"
                                footerNote="Indique se o entrave ocorreu com um colaborador interno, um ente externo ou com ninguém."
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={cancelEditing}
                                  className="px-2 py-1 text-[11px] text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] cursor-pointer"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => saveEditing(row)}
                                  disabled={!editingText.trim()}
                                  className="px-2.5 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white rounded-[3px] hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-40 cursor-pointer"
                                >
                                  Salvar
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <p
                              className={`text-[12px] leading-snug whitespace-pre-wrap break-words ${
                                isResolved
                                  ? 'line-through text-[#6B7280] dark:text-[#94A3B8]'
                                  : 'text-[#111827] dark:text-[#F1F5F9]'
                              }`}
                            >
                              {row.impediment.description}
                            </p>
                            <div className="text-[10px] text-[#6B7280] dark:text-[#94A3B8] font-mono">
                              {row.impediment.createdByName} · {row.impediment.createdAt}
                              {isResolved && row.impediment.resolvedAt && (
                                <>
                                  {' · '}
                                  <span className="text-[#15803D] dark:text-[#86EFAC]">
                                    Concluído em {row.impediment.resolvedAt}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Com quem ocorreu */}
                      <td className="py-2.5 px-3">
                        {row.party.type === 'internal' ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#111827] dark:text-[#F1F5F9]">
                            <UserIcon className="w-3 h-3 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                            <span className="truncate max-w-[140px]" title={row.party.label}>
                              {row.party.label}
                            </span>
                          </span>
                        ) : row.party.type === 'external' ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#9A3412] dark:text-[#FDBA74]">
                            <Building2 className="w-3 h-3 text-[#D97706] dark:text-[#FBBF24] shrink-0" />
                            <span className="truncate max-w-[140px]" title={row.party.label}>
                              {row.party.label}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#9CA3AF] dark:text-[#64748B]">
                            Ninguém
                          </span>
                        )}
                      </td>

                      {/* Atividade */}
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => onOpenItem(row.item.id)}
                          className="group inline-flex items-start gap-1.5 text-left text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] cursor-pointer max-w-full"
                        >
                          <span className="mt-0.5 shrink-0">
                            {row.item.itemType === 'etapa' ? (
                              <Layers className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
                            ) : row.item.itemType === 'marco' ? (
                              <Diamond className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FBBF24]" />
                            ) : (
                              <CheckSquare className="w-3.5 h-3.5 text-[#4B5563] dark:text-[#94A3B8]" />
                            )}
                          </span>
                          <span className="line-clamp-2 break-words">{row.item.name}</span>
                          <ExternalLink className="w-3 h-3 mt-0.5 opacity-0 group-hover:opacity-70 shrink-0 transition-opacity" />
                        </button>
                        {row.list && (
                          <div className="text-[10px] text-[#6B7280] dark:text-[#94A3B8] truncate mt-0.5 pl-5">
                            {row.list.name}
                          </div>
                        )}
                      </td>

                      {/* Projeto / Equipe */}
                      <td className="py-2.5 px-3">
                        <div className="text-[12px] font-medium text-[#374151] dark:text-[#CBD5E1] truncate max-w-[175px]" title={row.project.name}>
                          {row.project.name}
                        </div>
                        {row.team && (
                          <div className="inline-flex items-center gap-1 mt-0.5 text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                            <span
                              className="w-2 h-2 rounded-[2px] shrink-0"
                              style={{ backgroundColor: row.team.color }}
                            />
                            <span className="truncate max-w-[155px]">{row.team.name}</span>
                          </div>
                        )}
                      </td>

                      {/* Ações */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {canManage ? (
                          <div className="inline-flex items-center justify-end gap-0.5">
                            <HoverTooltip
                              label={isResolved ? 'Reabrir entrave' : 'Concluir entrave'}
                              align="right"
                            >
                              <button
                                type="button"
                                onClick={() => handleToggleResolve(row)}
                                aria-label={isResolved ? 'Reabrir entrave' : 'Concluir entrave'}
                                data-testid={`panel-impediment-toggle-${row.impediment.id}`}
                                className={`p-1.5 rounded-[3px] transition-colors cursor-pointer ${
                                  isResolved
                                    ? 'text-[#6B7280] dark:text-[#94A3B8] hover:text-[#B45309] dark:hover:text-[#FBBF24] hover:bg-[#FEF3C7]/60 dark:hover:bg-[#451A03]/40'
                                    : 'text-[#15803D] dark:text-[#4ADE80] hover:bg-[#DCFCE7]/70 dark:hover:bg-[#052E16]/50'
                                }`}
                              >
                                {isResolved ? (
                                  <RotateCcw className="w-3.5 h-3.5" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </HoverTooltip>

                            <HoverTooltip label="Editar entrave" align="right">
                              <button
                                type="button"
                                onClick={() => startEditing(row)}
                                aria-label="Editar entrave"
                                data-testid={`panel-impediment-edit-${row.impediment.id}`}
                                className="p-1.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-[#172554]/50 rounded-[3px] transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </HoverTooltip>

                            <HoverTooltip label="Excluir entrave" align="right">
                              <button
                                type="button"
                                onClick={() => handleDeleteImpediment(row)}
                                aria-label="Excluir entrave"
                                data-testid={`panel-impediment-delete-${row.impediment.id}`}
                                className="p-1.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:bg-[#FEE2E2]/70 dark:hover:bg-[#450A0A]/40 rounded-[3px] transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </HoverTooltip>
                          </div>
                        ) : (
                          <span className="text-[10px] text-[#9CA3AF] dark:text-[#64748B]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
