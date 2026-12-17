import { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Building2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Layers,
  Plus,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { Project, ScopeMode, TaskList, Team, Tenant, User } from '../types/pm';
import {
  canAccessImpedimentsPanel,
  canArchiveProjectLists,
  canDeleteProjectLists,
  canManageProjectLists,
  canManageStructure,
  canManageTenants,
  canUseScopeToggle,
  getListType,
  isProjectVisibleToUser,
  isUserResponsibleForProject,
} from '../domain/permissions';
import type { MainSection } from './LeftRail';
import { ListTypeIcon } from './ListTypeIcon';
import { ProjectFolderIcon } from './ProjectFolderIcon';

interface SidebarProps {
  tenant?: Tenant;
  tenants?: Tenant[];
  isTenantBlocked?: boolean;
  teams: Team[];
  projects: Project[];
  lists: TaskList[];
  currentUser: User;
  activeSection: MainSection;
  selectedTeamId: string;
  selectedProjectId: string;
  selectedListId: string | null;
  scope: ScopeMode;
  onSelectTeam: (teamId: string) => void;
  onSelectProject: (projectId: string, listId?: string | null) => void;
  onSelectScopeView: (scope: ScopeMode) => void;
  onSelectSection: (section: MainSection) => void;
  onOpenCreateTeam: () => void;
  onOpenCreateProject: (teamId: string) => void;
  onOpenCreateList: (projectId: string) => void;
  onOpenArchiveList?: (list: TaskList) => void;
  onUnarchiveList?: (list: TaskList) => void;
  onOpenDeleteList?: (list: TaskList) => void;
  onEnterTenant?: (tenantId: string) => void;
  onExitTenant?: () => void;
  assignedProjectIds?: string[];
  isMobileDrawer?: boolean;
  onAfterNavigate?: () => void;
}

export function Sidebar({
  tenant,
  tenants = [],
  isTenantBlocked = false,
  teams,
  projects,
  lists,
  currentUser,
  activeSection,
  selectedTeamId,
  selectedProjectId,
  selectedListId,
  scope,
  onSelectTeam,
  onSelectProject,
  onSelectScopeView,
  onSelectSection,
  onOpenCreateTeam,
  onOpenCreateProject,
  onOpenCreateList,
  onOpenArchiveList,
  onUnarchiveList,
  onOpenDeleteList,
  onEnterTenant,
  onExitTenant,
  assignedProjectIds = [],
  isMobileDrawer = false,
  onAfterNavigate,
}: SidebarProps) {
  const [expandedTeams, setExpandedTeams] = useState<Record<string, boolean>>({});
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});
  const [expandedArchivedProjects, setExpandedArchivedProjects] = useState<Record<string, boolean>>({});

  const isSuperAdmin = canManageTenants(currentUser.role);
  const isGestor = canManageStructure(currentUser.role) || isSuperAdmin;
  const showScopeToggle = canUseScopeToggle(currentUser.role) || isSuperAdmin;

  const asideClass = isMobileDrawer
    ? 'w-full bg-[#F7F8FA] dark:bg-[#11151C] flex flex-col flex-1 min-h-0 overflow-hidden select-none'
    : 'hidden lg:flex w-[252px] shrink-0 bg-[#F7F8FA] dark:bg-[#11151C] border-r border-[#E4E6EB] dark:border-[#252C38] flex-col h-full overflow-hidden select-none';

  const handleSelectTeam = (teamId: string) => {
    onSelectTeam(teamId);
    onAfterNavigate?.();
  };
  const handleSelectProject = (projectId: string, listId?: string | null) => {
    onSelectProject(projectId, listId);
    onAfterNavigate?.();
  };
  const handleSelectScope = (nextScope: ScopeMode) => {
    onSelectScopeView(nextScope);
    onAfterNavigate?.();
  };
  const handleSelectSec = (sec: MainSection) => {
    onSelectSection(sec);
    onAfterNavigate?.();
  };
  const handleEnterTenantNav = (tenantId: string) => {
    onEnterTenant?.(tenantId);
    onAfterNavigate?.();
  };
  const handleExitTenantNav = () => {
    if (onExitTenant) {
      onExitTenant();
    } else {
      onSelectSection('tenants');
    }
    onAfterNavigate?.();
  };

  if (isSuperAdmin && (activeSection === 'tenants' || !tenant)) {
    return (
      <aside
        aria-label="Barra lateral da plataforma"
        className={asideClass}
      >
        <div className="h-[48px] px-3.5 flex items-center justify-between border-b border-[#E4E6EB] dark:border-[#252C38] bg-white dark:bg-[#161B22]">
          <span className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
            MainProject
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <button
            type="button"
            onClick={handleExitTenantNav}
            className={`w-full flex items-center gap-2 px-2.5 py-2 text-[12px] rounded-[2px] text-left cursor-pointer ${
              activeSection === 'tenants'
                ? 'bg-[#E8EEF8] dark:bg-[#1E2D4A] text-[#1D4ED8] dark:text-[#93C5FD] font-medium'
                : 'text-[#374151] dark:text-[#CBD5E1] hover:bg-[#ECEEF2] dark:hover:bg-[#1E2532]'
            }`}
          >
            <Building2 className="w-4 h-4 shrink-0" />
            <span>Tenants e Contratos ({tenants.length})</span>
          </button>

          {tenants.length > 0 && (
            <div className="space-y-1">
              <div className="px-1 text-[11px] font-semibold text-[#6B7280] dark:text-[#94A3B8]">
                Acessar Tenant Diretamente
              </div>
              {tenants.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`sidebar-enter-tenant-${t.id}`}
                  onClick={() => handleEnterTenantNav(t.id)}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-[12px] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#ECEEF2] dark:hover:bg-[#1E2532] rounded-[2px] text-left cursor-pointer"
                >
                  <span className="truncate">{t.name}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#9CA3AF] dark:text-[#64748B] shrink-0" />
                </button>
              ))}
            </div>
          )}

          <div className="p-3 bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] space-y-1.5 text-[11px] text-[#4B5563] dark:text-[#94A3B8]">
            <div className="font-semibold text-[#111827] dark:text-[#F1F5F9]">Escopo SuperAdmin</div>
            <p className="leading-relaxed">
              Acesse qualquer tenant diretamente com sua conta SuperAdmin, sem entrar na conta de outros usuários.
            </p>
          </div>
        </div>
      </aside>
    );
  }

  if (isTenantBlocked) {
    return (
      <aside
        aria-label="Barra lateral do tenant suspenso"
        className={asideClass}
      >
        <div className="h-[48px] px-3.5 flex items-center justify-between border-b border-[#E4E6EB] dark:border-[#252C38] bg-white dark:bg-[#161B22]">
          <span className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
            {tenant?.name ?? 'MainProject'}
          </span>
        </div>
        <div className="p-3">
          <div className="p-3 bg-white dark:bg-[#161B22] border border-[#FECACA] dark:border-[#B91C1C]/50 rounded-[2px] text-[11px] text-[#991B1B] dark:text-[#FCA5A5] space-y-1">
            <div className="font-semibold">Ambiente Suspenso</div>
            <p className="leading-relaxed text-[#7F1D1D] dark:text-[#FECACA]">
              A navegação e a criação de registros estão bloqueadas até a reativação pelo SuperAdmin.
            </p>
          </div>
        </div>
      </aside>
    );
  }

  const assignedProjectSet = new Set(assignedProjectIds);
  const visibleProjects = (
    isSuperAdmin
      ? [...projects]
      : projects.filter(
          (p) =>
            isProjectVisibleToUser(p, currentUser) ||
            (currentUser.role === 'assistente' && assignedProjectSet.has(p.id))
        )
  ).sort((a, b) =>
    a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base', numeric: true })
  );
  const visibleTeams = teams.filter(
    (t) =>
      isSuperAdmin ||
      currentUser.role === 'gestor' ||
      t.memberIds.includes(currentUser.id) ||
      visibleProjects.some((p) => p.teamId === t.id)
  );

  const toggleTeam = (teamId: string) =>
    setExpandedTeams((prev) => ({ ...prev, [teamId]: !(prev[teamId] ?? true) }));

  const toggleProject = (projectId: string) =>
    setExpandedProjects((prev) => ({ ...prev, [projectId]: !(prev[projectId] ?? true) }));

  const anyProjectExpanded = visibleProjects.some(
    (p) => (expandedTeams[p.teamId] ?? true) && (expandedProjects[p.id] ?? true)
  );

  const handleToggleAllProjects = () => {
    if (anyProjectExpanded) {
      setExpandedProjects((prev) => {
        const next = { ...prev };
        for (const p of visibleProjects) {
          next[p.id] = false;
        }
        return next;
      });
      return;
    }

    setExpandedTeams((prev) => {
      const next = { ...prev };
      for (const t of visibleTeams) {
        next[t.id] = true;
      }
      return next;
    });
    setExpandedProjects((prev) => {
      const next = { ...prev };
      for (const p of visibleProjects) {
        next[p.id] = true;
      }
      return next;
    });
  };

  return (
    <aside
      aria-label="Barra lateral de equipes e projetos"
      className={asideClass}
    >
      {/* Top sidebar title + Create CTA */}
      <div className="h-[48px] px-3.5 flex items-center justify-between border-b border-[#E4E6EB] dark:border-[#252C38] bg-white dark:bg-[#161B22] gap-2">
        <span className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
          {tenant?.name ?? 'MainProject'}
        </span>
        {isGestor && (
          <button
            type="button"
            onClick={onOpenCreateTeam}
            className="h-7 px-2.5 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[4px] flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Equipe</span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-4">
        {/* Visões de escopo (Minhas tarefas vs Projetos associados) */}
        <div>
          <div className="px-2 pb-1 text-[11px] font-semibold text-[#6B7280] dark:text-[#94A3B8] tracking-tight">
            Visões Rápidas
          </div>
          <div className="space-y-0.5">
            {currentUser.role === 'assistente' ? (
              <button
                type="button"
                onClick={() => handleSelectScope('minhas_tarefas')}
                className={`w-full flex items-center gap-2 px-2 py-1.5 text-[12px] rounded-[2px] text-left cursor-pointer ${
                  activeSection === 'scope'
                    ? 'bg-[#E8EEF8] dark:bg-[#1E2D4A] text-[#1D4ED8] dark:text-[#93C5FD] font-medium'
                    : 'text-[#374151] dark:text-[#CBD5E1] hover:bg-[#ECEEF2] dark:hover:bg-[#1E2532]'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Minhas demandas</span>
              </button>
            ) : showScopeToggle ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSelectScope('minhas_tarefas')}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 text-[12px] rounded-[2px] text-left cursor-pointer ${
                    activeSection === 'scope' && scope === 'minhas_tarefas'
                      ? 'bg-[#E8EEF8] dark:bg-[#1E2D4A] text-[#1D4ED8] dark:text-[#93C5FD] font-medium'
                      : 'text-[#374151] dark:text-[#CBD5E1] hover:bg-[#ECEEF2] dark:hover:bg-[#1E2532]'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Minhas tarefas</span>
                </button>
                {currentUser.role === 'operador' && (
                  <button
                    type="button"
                    data-testid="sidebar-my-projects-btn"
                    onClick={() => handleSelectScope('meus_projetos')}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 text-[12px] rounded-[2px] text-left cursor-pointer ${
                      activeSection === 'scope' && scope === 'meus_projetos'
                        ? 'bg-[#E8EEF8] dark:bg-[#1E2D4A] text-[#1D4ED8] dark:text-[#93C5FD] font-medium'
                        : 'text-[#374151] dark:text-[#CBD5E1] hover:bg-[#ECEEF2] dark:hover:bg-[#1E2532]'
                    }`}
                  >
                    <ProjectFolderIcon isResponsible className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Meus projetos</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleSelectScope('projetos_associados')}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 text-[12px] rounded-[2px] text-left cursor-pointer ${
                    activeSection === 'scope' && scope === 'projetos_associados'
                      ? 'bg-[#E8EEF8] dark:bg-[#1E2D4A] text-[#1D4ED8] dark:text-[#93C5FD] font-medium'
                      : 'text-[#374151] dark:text-[#CBD5E1] hover:bg-[#ECEEF2] dark:hover:bg-[#1E2532]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {isGestor ? 'Todos os projetos' : 'Projetos associados'}
                  </span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleSelectSec('project')}
                className={`w-full flex items-center gap-2 px-2 py-1.5 text-[12px] rounded-[2px] text-left cursor-pointer ${
                  activeSection === 'project'
                    ? 'bg-[#E8EEF8] dark:bg-[#1E2D4A] text-[#1D4ED8] dark:text-[#93C5FD] font-medium'
                    : 'text-[#374151] dark:text-[#CBD5E1] hover:bg-[#ECEEF2] dark:hover:bg-[#1E2532]'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Projetos associados (Leitura)</span>
              </button>
            )}

            {canAccessImpedimentsPanel(currentUser.role) && (
              <button
                type="button"
                data-testid="sidebar-impediments-btn"
                onClick={() => handleSelectSec('impediments')}
                className={`w-full flex items-center gap-2 px-2 py-1.5 text-[12px] rounded-[2px] text-left cursor-pointer ${
                  activeSection === 'impediments'
                    ? 'bg-[#E8EEF8] dark:bg-[#1E2D4A] text-[#1D4ED8] dark:text-[#93C5FD] font-medium'
                    : 'text-[#374151] dark:text-[#CBD5E1] hover:bg-[#ECEEF2] dark:hover:bg-[#1E2532]'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#D97706] dark:text-[#FBBF24]" />
                <span className="truncate">Painel de entraves</span>
              </button>
            )}
          </div>
        </div>

        {/* Equipes -> Projetos -> Listas */}
        <div className="border-t border-[#E4E6EB] dark:border-[#252C38] pt-3">
          <div className="px-2 pb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#6B7280] dark:text-[#94A3B8]">
              Equipes e Projetos
            </span>
            {visibleProjects.length > 0 && (
              <button
                type="button"
                data-testid="sidebar-toggle-all-projects-btn"
                onClick={handleToggleAllProjects}
                title={anyProjectExpanded ? 'Recolher todas as pastas' : 'Expandir todas as pastas'}
                aria-label={anyProjectExpanded ? 'Recolher todas as pastas' : 'Expandir todas as pastas'}
                className="p-0.5 rounded-[2px] text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#ECEEF2] dark:hover:bg-[#1E2532] transition-colors cursor-pointer"
              >
                {anyProjectExpanded ? (
                  <ChevronsDownUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          <div className="space-y-1">
            {visibleTeams.map((team) => {
              const isTeamExpanded = expandedTeams[team.id] ?? true;
              const isTeamActive =
                activeSection === 'team' && selectedTeamId === team.id;
              const teamProjects = visibleProjects.filter((p) => p.teamId === team.id);

              return (
                <div key={team.id} className="space-y-0.5">
                  <div
                    className={`group flex items-center justify-between px-1.5 py-1 rounded-[2px] ${
                      isTeamActive
                        ? 'bg-[#E5E7EB] dark:bg-[#2B3240] text-[#111827] dark:text-[#F1F5F9] font-semibold'
                        : 'hover:bg-[#ECEEF2] dark:hover:bg-[#1E2532]'
                    }`}
                  >
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleTeam(team.id)}
                        aria-label={`Expandir equipe ${team.name}`}
                        className="p-0.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] shrink-0 cursor-pointer"
                      >
                        {isTeamExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectTeam(team.id)}
                        className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <span
                          className="w-4 h-4 text-[10px] font-bold text-white flex items-center justify-center rounded-[2px] shrink-0"
                          style={{ backgroundColor: team.color }}
                        >
                          {team.code}
                        </span>
                        <span className="text-[12px] font-medium text-[#1F2937] dark:text-[#E2E8F0] truncate">
                          {team.name}
                        </span>
                      </button>
                    </div>
                    {isGestor && (
                      <button
                        type="button"
                        onClick={() => onOpenCreateProject(team.id)}
                        aria-label={`Novo projeto em ${team.name}`}
                        title={`Novo projeto em ${team.name}`}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#D1D5DB] rounded-[2px] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {isTeamExpanded && (
                    <div className="pl-3 space-y-0.5">
                      {teamProjects.length === 0 ? (
                        <div className="px-3 py-1 text-[11px] text-[#9CA3AF] dark:text-[#64748B]">
                          Nenhum projeto acessível
                        </div>
                      ) : (
                        teamProjects.map((project) => {
                          const isProjExpanded = expandedProjects[project.id] ?? true;
                          const isProjActive =
                            activeSection === 'project' &&
                            selectedProjectId === project.id &&
                            selectedListId === null;
                          const projLists = lists
                            .filter((l) => l.projectId === project.id)
                            .sort((a, b) => a.order - b.order);
                          const activeProjLists = projLists.filter((l) => !l.archived);
                          const archivedProjLists = projLists.filter((l) => Boolean(l.archived));
                          const isResponsibleProject =
                            currentUser.role === 'operador' &&
                            isUserResponsibleForProject(project, currentUser);
                          const canEditListsForProject =
                            isSuperAdmin ||
                            canManageProjectLists(currentUser.role, project, currentUser);
                          const canArchiveListsForProject =
                            isSuperAdmin ||
                            canArchiveProjectLists(currentUser.role, project, currentUser);
                          const canDeleteListsForProject =
                            isSuperAdmin ||
                            canDeleteProjectLists(currentUser.role, project, currentUser);
                          const isArchivedSectionExpanded = Boolean(
                            expandedArchivedProjects[project.id] ||
                              archivedProjLists.some((l) => l.id === selectedListId)
                          );

                          return (
                            <div key={project.id} className="space-y-0.5">
                              <div
                                className={`group flex items-center justify-between px-1.5 py-1 rounded-[2px] ${
                                  isProjActive
                                    ? 'bg-[#E5E7EB] dark:bg-[#2B3240] text-[#111827] dark:text-[#F1F5F9] font-semibold'
                                    : 'hover:bg-[#ECEEF2] dark:hover:bg-[#1E2532] text-[#374151] dark:text-[#CBD5E1]'
                                }`}
                              >
                                <div className="flex items-center gap-1 flex-1 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => toggleProject(project.id)}
                                    aria-label={`Expandir projeto ${project.name}`}
                                    className="p-0.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] cursor-pointer"
                                  >
                                    {isProjExpanded ? (
                                      <ChevronDown className="w-3 h-3" />
                                    ) : (
                                      <ChevronRight className="w-3 h-3" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSelectProject(project.id, null)}
                                    className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer"
                                  >
                                    <ProjectFolderIcon isResponsible={isResponsibleProject} />
                                    <span className="text-[12px] truncate">
                                      {project.name}
                                    </span>
                                  </button>
                                </div>
                                {canEditListsForProject && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenCreateList(project.id)}
                                    aria-label={`Nova lista em ${project.name}`}
                                    title={`Nova lista em ${project.name}`}
                                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#D1D5DB] rounded-[2px] cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                )}
                              </div>

                              {isProjExpanded && (
                                <div className="pl-5 space-y-0.5">
                                  {activeProjLists.map((list) => {
                                    const isListActive =
                                      activeSection === 'project' &&
                                      selectedProjectId === project.id &&
                                      selectedListId === list.id;
                                    return (
                                      <div
                                        key={list.id}
                                        className={`group flex items-center justify-between gap-1 px-2 py-1 text-[12px] rounded-[2px] ${
                                          isListActive
                                            ? 'bg-[#E8EEF8] dark:bg-[#1E2D4A] text-[#1D4ED8] dark:text-[#93C5FD] font-medium'
                                            : 'text-[#4B5563] dark:text-[#94A3B8] hover:bg-[#ECEEF2] dark:hover:bg-[#1E2532]'
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          onClick={() => handleSelectProject(project.id, list.id)}
                                          className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer"
                                        >
                                          <ListTypeIcon listType={getListType(list)} />
                                          <span className="truncate">{list.name}</span>
                                        </button>
                                        {(canArchiveListsForProject || canDeleteListsForProject) && (
                                          <div className="flex items-center gap-0.5 shrink-0">
                                            {canArchiveListsForProject && onOpenArchiveList && (
                                              <button
                                                type="button"
                                                data-testid={`sidebar-archive-list-btn-${list.id}`}
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  onOpenArchiveList(list);
                                                }}
                                                aria-label={`Arquivar lista ${list.name}`}
                                                title="Arquivar lista"
                                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#D1D5DB] dark:hover:bg-[#2B3240] rounded-[2px] cursor-pointer shrink-0 transition-opacity"
                                              >
                                                <Archive className="w-3 h-3" />
                                              </button>
                                            )}
                                            {canDeleteListsForProject && onOpenDeleteList && (
                                              <button
                                                type="button"
                                                data-testid={`sidebar-delete-list-btn-${list.id}`}
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  onOpenDeleteList(list);
                                                }}
                                                aria-label={`Excluir lista ${list.name}`}
                                                title={`Excluir lista ${list.name}`}
                                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#F87171] hover:bg-[#FEE2E2] dark:hover:bg-[#450A0A]/60 rounded-[2px] cursor-pointer shrink-0 transition-opacity"
                                              >
                                                <Trash2 className="w-3 h-3" />
                                              </button>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}

                                  {canArchiveListsForProject && archivedProjLists.length > 0 && (
                                    <div className="pt-0.5">
                                      <button
                                        type="button"
                                        data-testid={`sidebar-archived-toggle-${project.id}`}
                                        onClick={() =>
                                          setExpandedArchivedProjects((prev) => ({
                                            ...prev,
                                            [project.id]: !isArchivedSectionExpanded,
                                          }))
                                        }
                                        className="w-full flex items-center gap-1 px-2 py-0.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8] hover:text-[#374151] dark:hover:text-[#CBD5E1] rounded-[2px] cursor-pointer"
                                      >
                                        {isArchivedSectionExpanded ? (
                                          <ChevronDown className="w-2.5 h-2.5 shrink-0" />
                                        ) : (
                                          <ChevronRight className="w-2.5 h-2.5 shrink-0" />
                                        )}
                                        <Archive className="w-2.5 h-2.5 shrink-0 opacity-75" />
                                        <span className="truncate">
                                          Arquivadas ({archivedProjLists.length})
                                        </span>
                                      </button>

                                      {isArchivedSectionExpanded && (
                                        <div className="pl-3 mt-0.5 space-y-0.5">
                                          {archivedProjLists.map((list) => {
                                            const isListActive =
                                              activeSection === 'project' &&
                                              selectedProjectId === project.id &&
                                              selectedListId === list.id;
                                            return (
                                              <div
                                                key={list.id}
                                                className={`group flex items-center justify-between gap-1 px-2 py-1 text-[11px] rounded-[2px] ${
                                                  isListActive
                                                    ? 'bg-[#E5E7EB] dark:bg-[#252C38] text-[#111827] dark:text-[#F1F5F9] font-medium'
                                                    : 'text-[#6B7280] dark:text-[#94A3B8] hover:bg-[#ECEEF2] dark:hover:bg-[#1E2532]'
                                                }`}
                                              >
                                                <button
                                                  type="button"
                                                  data-testid={`sidebar-archived-list-btn-${list.id}`}
                                                  onClick={() =>
                                                    handleSelectProject(project.id, list.id)
                                                  }
                                                  className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer"
                                                >
                                                  <Archive className="w-3 h-3 shrink-0 opacity-65" />
                                                  <span className="truncate">{list.name}</span>
                                                </button>
                                                <div className="flex items-center gap-0.5 shrink-0">
                                                  {onUnarchiveList && (
                                                    <button
                                                      type="button"
                                                      data-testid={`sidebar-unarchive-list-btn-${list.id}`}
                                                      onClick={(e) => {
                                                        e.stopPropagation();
                                                        onUnarchiveList(list);
                                                      }}
                                                      aria-label={`Desarquivar lista ${list.name}`}
                                                      title="Desarquivar lista"
                                                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#1D4ED8] dark:hover:text-[#93C5FD] hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/60 rounded-[2px] cursor-pointer shrink-0 transition-opacity"
                                                    >
                                                      <ArchiveRestore className="w-3 h-3" />
                                                    </button>
                                                  )}
                                                  {canDeleteListsForProject && onOpenDeleteList && (
                                                    <button
                                                      type="button"
                                                      data-testid={`sidebar-delete-list-btn-${list.id}`}
                                                      onClick={(e) => {
                                                        e.stopPropagation();
                                                        onOpenDeleteList(list);
                                                      }}
                                                      aria-label={`Excluir lista ${list.name}`}
                                                      title={`Excluir lista ${list.name}`}
                                                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#F87171] hover:bg-[#FEE2E2] dark:hover:bg-[#450A0A]/60 rounded-[2px] cursor-pointer shrink-0 transition-opacity"
                                                    >
                                                      <Trash2 className="w-3 h-3" />
                                                    </button>
                                                  )}
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </aside>
  );
}
