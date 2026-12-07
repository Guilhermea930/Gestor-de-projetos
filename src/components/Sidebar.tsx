import { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  ChevronDown,
  ChevronRight,
  Layers,
  LayoutTemplate,
  ListChecks,
  ListTodo,
  Plus,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Project, ScopeMode, TaskList, Team, Tenant, User } from '../types/pm';
import {
  canInviteUsers,
  canManageProjectLists,
  canManageStructure,
  canManageTemplates,
  canManageTenants,
  canUseScopeToggle,
  isProjectVisibleToUser,
  isUserResponsibleForProject,
} from '../domain/permissions';
import type { MainSection } from './LeftRail';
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
  onEnterTenant,
  onExitTenant,
  assignedProjectIds = [],
  isMobileDrawer = false,
  onAfterNavigate,
}: SidebarProps) {
  const [expandedTeams, setExpandedTeams] = useState<Record<string, boolean>>({});
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});

  const isSuperAdmin = canManageTenants(currentUser.role);
  const isGestor = canManageStructure(currentUser.role) || isSuperAdmin;
  const showTemplates = canManageTemplates(currentUser.role) || isSuperAdmin;
  const showInviteUsers = canInviteUsers(currentUser.role) || isSuperAdmin;
  const showScopeToggle = canUseScopeToggle(currentUser.role) || isSuperAdmin;

  const asideClass = isMobileDrawer
    ? 'w-full bg-[#F7F8FA] flex flex-col flex-1 min-h-0 overflow-hidden select-none'
    : 'hidden lg:flex w-[252px] shrink-0 bg-[#F7F8FA] border-r border-[#E4E6EB] flex-col h-full overflow-hidden select-none';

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
        <div className="h-[46px] px-3 flex items-center justify-between border-b border-[#E4E6EB] bg-white">
          <span className="text-[13px] font-semibold text-[#111827] truncate">
            MainProject
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <button
            type="button"
            onClick={handleExitTenantNav}
            className={`w-full flex items-center gap-2 px-2.5 py-2 text-[12px] rounded-[2px] text-left cursor-pointer ${
              activeSection === 'tenants'
                ? 'bg-[#E8EEF8] text-[#1D4ED8] font-medium'
                : 'text-[#374151] hover:bg-[#ECEEF2]'
            }`}
          >
            <Building2 className="w-4 h-4 shrink-0" />
            <span>Tenants e Contratos ({tenants.length})</span>
          </button>

          {tenants.length > 0 && (
            <div className="space-y-1">
              <div className="px-1 text-[11px] font-semibold text-[#6B7280]">
                Acessar Tenant Diretamente
              </div>
              {tenants.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`sidebar-enter-tenant-${t.id}`}
                  onClick={() => handleEnterTenantNav(t.id)}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-[12px] text-[#374151] hover:bg-[#ECEEF2] rounded-[2px] text-left cursor-pointer"
                >
                  <span className="truncate">{t.name}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                </button>
              ))}
            </div>
          )}

          <div className="p-3 bg-white border border-[#E4E6EB] rounded-[2px] space-y-1.5 text-[11px] text-[#4B5563]">
            <div className="font-semibold text-[#111827]">Escopo SuperAdmin</div>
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
        <div className="h-[46px] px-3 flex items-center justify-between border-b border-[#E4E6EB] bg-white">
          <span className="text-[13px] font-semibold text-[#111827] truncate">
            {tenant?.name ?? 'MainProject'}
          </span>
        </div>
        <div className="p-3">
          <div className="p-3 bg-white border border-[#FECACA] rounded-[2px] text-[11px] text-[#991B1B] space-y-1">
            <div className="font-semibold">Ambiente Suspenso</div>
            <p className="leading-relaxed text-[#7F1D1D]">
              A navegação e a criação de registros estão bloqueadas até a reativação pelo SuperAdmin.
            </p>
          </div>
        </div>
      </aside>
    );
  }

  const assignedProjectSet = new Set(assignedProjectIds);
  const visibleProjects = isSuperAdmin
    ? projects
    : projects.filter(
        (p) =>
          isProjectVisibleToUser(p, currentUser) ||
          (currentUser.role === 'assistente' && assignedProjectSet.has(p.id))
      );
  const visibleTeams = teams.filter(
    (t) =>
      isSuperAdmin ||
      currentUser.role === 'gestor' ||
      t.memberIds.includes(currentUser.id) ||
      visibleProjects.some((p) => p.teamId === t.id)
  );

  const toggleTeam = (teamId: string) =>
    setExpandedTeams((prev) => ({ ...prev, [teamId]: !prev[teamId] }));

  const toggleProject = (projectId: string) =>
    setExpandedProjects((prev) => ({ ...prev, [projectId]: !prev[projectId] }));

  return (
    <aside
      aria-label="Barra lateral de equipes e projetos"
      className={asideClass}
    >
      {/* Top sidebar title + Create CTA */}
      <div className="h-[46px] px-3 flex items-center justify-between border-b border-[#E4E6EB] bg-white gap-2">
        <span className="text-[13px] font-semibold text-[#111827] truncate">
          {tenant?.name ?? 'MainProject'}
        </span>
        {isGestor && (
          <button
            type="button"
            onClick={onOpenCreateTeam}
            className="px-2 py-1 text-[11px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] rounded-[2px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Equipe</span>
          </button>
        )}
      </div>

      {isSuperAdmin && onExitTenant && (
        <div className="px-2 pt-2">
          <button
            type="button"
            data-testid="sidebar-back-to-tenants"
            onClick={onExitTenant}
            className="w-full flex items-center gap-1.5 px-2 py-1.5 text-[11px] font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded-[2px] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Todos os Tenants</span>
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-4">
        {/* Visões de escopo (Minhas tarefas vs Projetos associados) */}
        <div>
          <div className="px-2 pb-1 text-[11px] font-semibold text-[#6B7280] tracking-tight">
            Visões Rápidas
          </div>
          <div className="space-y-0.5">
            {currentUser.role === 'assistente' ? (
              <button
                type="button"
                onClick={() => handleSelectScope('minhas_tarefas')}
                className={`w-full flex items-center gap-2 px-2 py-1.5 text-[12px] rounded-[2px] text-left cursor-pointer ${
                  activeSection === 'scope'
                    ? 'bg-[#E8EEF8] text-[#1D4ED8] font-medium'
                    : 'text-[#374151] hover:bg-[#ECEEF2]'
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
                      ? 'bg-[#E8EEF8] text-[#1D4ED8] font-medium'
                      : 'text-[#374151] hover:bg-[#ECEEF2]'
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
                        ? 'bg-[#E8EEF8] text-[#1D4ED8] font-medium'
                        : 'text-[#374151] hover:bg-[#ECEEF2]'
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
                      ? 'bg-[#E8EEF8] text-[#1D4ED8] font-medium'
                      : 'text-[#374151] hover:bg-[#ECEEF2]'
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
                    ? 'bg-[#E8EEF8] text-[#1D4ED8] font-medium'
                    : 'text-[#374151] hover:bg-[#ECEEF2]'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Projetos associados (Leitura)</span>
              </button>
            )}

            {currentUser.role !== 'visualizador' && (
              <button
                type="button"
                data-testid="sidebar-personal-btn"
                onClick={() => handleSelectSec('personal')}
                className={`w-full flex items-center gap-2 px-2 py-1.5 text-[12px] rounded-[2px] text-left cursor-pointer ${
                  activeSection === 'personal'
                    ? 'bg-[#E8EEF8] text-[#1D4ED8] font-medium'
                    : 'text-[#374151] hover:bg-[#ECEEF2]'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Demandas Próprias</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleSelectSec('teams')}
              className={`w-full flex items-center gap-2 px-2 py-1.5 text-[12px] rounded-[2px] text-left cursor-pointer ${
                activeSection === 'teams'
                  ? 'bg-[#E8EEF8] text-[#1D4ED8] font-medium'
                  : 'text-[#374151] hover:bg-[#ECEEF2]'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Gerenciar equipes</span>
            </button>

            {showInviteUsers && (
              <button
                type="button"
                onClick={() => handleSelectSec('users')}
                className={`w-full flex items-center gap-2 px-2 py-1.5 text-[12px] rounded-[2px] text-left cursor-pointer ${
                  activeSection === 'users'
                    ? 'bg-[#E8EEF8] text-[#1D4ED8] font-medium'
                    : 'text-[#374151] hover:bg-[#ECEEF2]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Usuários e Convites</span>
              </button>
            )}
          </div>
        </div>

        {/* Equipes -> Projetos -> Listas */}
        <div className="border-t border-[#E4E6EB] pt-3">
          <div className="px-2 pb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#6B7280]">
              Equipes e Projetos
            </span>
            {isGestor && (
              <button
                type="button"
                onClick={onOpenCreateTeam}
                aria-label="Criar nova equipe"
                className="p-0.5 text-[#6B7280] hover:text-[#111827] hover:bg-[#E4E6EB] rounded-[2px] cursor-pointer"
                title="Nova equipe"
              >
                <Plus className="w-3.5 h-3.5" />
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
                        ? 'bg-[#E5E7EB] text-[#111827] font-semibold'
                        : 'hover:bg-[#ECEEF2]'
                    }`}
                  >
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleTeam(team.id)}
                        aria-label={`Expandir equipe ${team.name}`}
                        className="p-0.5 text-[#6B7280] hover:text-[#111827] shrink-0 cursor-pointer"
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
                        <span className="text-[12px] font-medium text-[#1F2937] truncate">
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
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#6B7280] hover:text-[#111827] hover:bg-[#D1D5DB] rounded-[2px] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {isTeamExpanded && (
                    <div className="pl-3 space-y-0.5">
                      {teamProjects.length === 0 ? (
                        <div className="px-3 py-1 text-[11px] text-[#9CA3AF]">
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
                          const isResponsibleProject =
                            currentUser.role === 'operador' &&
                            isUserResponsibleForProject(project, currentUser);
                          const canEditListsForProject =
                            isSuperAdmin ||
                            canManageProjectLists(currentUser.role, project, currentUser);

                          return (
                            <div key={project.id} className="space-y-0.5">
                              <div
                                className={`group flex items-center justify-between px-1.5 py-1 rounded-[2px] ${
                                  isProjActive
                                    ? 'bg-[#E5E7EB] text-[#111827] font-semibold'
                                    : 'hover:bg-[#ECEEF2] text-[#374151]'
                                }`}
                              >
                                <div className="flex items-center gap-1 flex-1 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => toggleProject(project.id)}
                                    aria-label={`Expandir projeto ${project.name}`}
                                    className="p-0.5 text-[#6B7280] hover:text-[#111827] cursor-pointer"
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
                                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#6B7280] hover:text-[#111827] hover:bg-[#D1D5DB] rounded-[2px] cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                )}
                              </div>

                              {isProjExpanded && (
                                <div className="pl-5 space-y-0.5">
                                  {projLists.map((list) => {
                                    const isListActive =
                                      activeSection === 'project' &&
                                      selectedProjectId === project.id &&
                                      selectedListId === list.id;
                                    return (
                                      <button
                                        key={list.id}
                                        type="button"
                                        onClick={() => handleSelectProject(project.id, list.id)}
                                        className={`w-full flex items-center gap-1.5 px-2 py-1 text-[12px] rounded-[2px] text-left cursor-pointer ${
                                          isListActive
                                            ? 'bg-[#E8EEF8] text-[#1D4ED8] font-medium'
                                            : 'text-[#4B5563] hover:bg-[#ECEEF2]'
                                        }`}
                                      >
                                        <ListTodo className="w-3 h-3 shrink-0" />
                                        <span className="truncate">{list.name}</span>
                                      </button>
                                    );
                                  })}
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

        {/* Biblioteca de Modelos (Apenas Gestor) */}
        {showTemplates && (
          <div className="border-t border-[#E4E6EB] pt-3">
            <div className="px-2 pb-1 text-[11px] font-semibold text-[#6B7280]">
              Padronização
            </div>
            <button
              type="button"
              onClick={() => handleSelectSec('templates')}
              className={`w-full flex items-center gap-2 px-2 py-1.5 text-[12px] rounded-[2px] text-left cursor-pointer ${
                activeSection === 'templates'
                  ? 'bg-[#E8EEF8] text-[#1D4ED8] font-medium'
                  : 'text-[#374151] hover:bg-[#ECEEF2]'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Biblioteca de Modelos</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
