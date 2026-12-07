import { ArrowLeft, Building2, Menu, Plus } from 'lucide-react';
import type { Project, Team, User } from '../types/pm';
import { canManageStructure, isUserResponsibleForProject } from '../domain/permissions';
import type { MainSection } from './LeftRail';
import { ProjectFolderIcon } from './ProjectFolderIcon';

interface TopBarProps {
  activeSection: MainSection;
  team: Team | undefined;
  project: Project | undefined;
  selectedListName: string | null;
  currentUser: User;
  canQuickCreate?: boolean;
  onBackToTenants?: () => void;
  onOpenQuickAction: () => void;
  onOpenMobileMenu?: () => void;
}

export function TopBar({
  activeSection,
  team,
  project,
  selectedListName,
  currentUser,
  canQuickCreate,
  onBackToTenants,
  onOpenQuickAction,
  onOpenMobileMenu,
}: TopBarProps) {
  const isGestor = canQuickCreate ?? canManageStructure(currentUser.role);

  const renderBreadcrumb = () => {
    if (activeSection === 'tenants') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <Building2 className="w-4 h-4 text-[#4B5563] shrink-0" />
          <span className="font-semibold text-[#111827] whitespace-nowrap">
            MainProject
          </span>
          <span className="text-[#9CA3AF] hidden sm:inline">/</span>
          <span className="text-[#6B7280] truncate hidden sm:inline">
            Tenants, Contratos e Gestores
          </span>
        </div>
      );
    }

    if (activeSection === 'users') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <span className="font-semibold text-[#111827] truncate">
            Usuários e Convites
          </span>
        </div>
      );
    }

    if (activeSection === 'templates') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <span className="font-semibold text-[#111827] truncate">
            Biblioteca de Modelos
          </span>
          <span className="text-[#9CA3AF] hidden sm:inline">/</span>
          <span className="text-[#6B7280] truncate hidden sm:inline">
            Templates de Listas e Hierarquias
          </span>
        </div>
      );
    }

    if (activeSection === 'teams') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <span className="font-semibold text-[#111827] truncate">
            Equipes e Membros
          </span>
        </div>
      );
    }

    if (activeSection === 'team' && team) {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <span
            className="w-4 h-4 text-[10px] font-bold text-white flex items-center justify-center rounded-[2px] shrink-0"
            style={{ backgroundColor: team.color }}
          >
            {team.code}
          </span>
          <span className="font-semibold text-[#111827] truncate">{team.name}</span>
          <span className="text-[#9CA3AF] hidden sm:inline">/</span>
          <span className="text-[#6B7280] whitespace-nowrap hidden sm:inline">
            {currentUser.role === 'assistente' ? 'Minhas Demandas' : 'Overview da Equipe'}
          </span>
        </div>
      );
    }

    if (activeSection === 'scope') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <span className="font-semibold text-[#111827] truncate">
            Visão Consolidada de Tarefas
          </span>
        </div>
      );
    }

    if (activeSection === 'personal') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <span className="font-semibold text-[#111827] truncate">
            Demandas Próprias
          </span>
        </div>
      );
    }

    return (
      <div className="flex items-center gap-1.5 sm:gap-2 text-[13px] min-w-0">
        {team && (
          <>
            <span
              className="w-4 h-4 text-[10px] font-bold text-white flex items-center justify-center rounded-[2px] shrink-0"
              style={{ backgroundColor: team.color }}
            >
              {team.code}
            </span>
            <span className="text-[#4B5563] whitespace-nowrap truncate max-w-[100px] sm:max-w-[160px] hidden sm:inline">
              {team.name}
            </span>
            <span className="text-[#9CA3AF] hidden sm:inline">/</span>
          </>
        )}
        {project && (
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="hidden sm:inline-flex shrink-0">
              <ProjectFolderIcon
                isResponsible={
                  currentUser.role === 'operador' &&
                  isUserResponsibleForProject(project, currentUser)
                }
              />
            </span>
            <span className="font-semibold text-[#111827] truncate">
              {project.name}
            </span>
          </div>
        )}
        {selectedListName && (
          <>
            <span className="text-[#9CA3AF] shrink-0">/</span>
            <span className="text-[#374151] font-medium truncate max-w-[120px] sm:max-w-none">
              {selectedListName}
            </span>
          </>
        )}
      </div>
    );
  };

  return (
    <header className="h-[46px] px-3 sm:px-4 bg-white border-b border-[#E4E6EB] flex items-center justify-between gap-2 sm:gap-4 shrink-0 min-w-0">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {onOpenMobileMenu && (
          <button
            type="button"
            data-testid="mobile-menu-trigger"
            onClick={onOpenMobileMenu}
            aria-label="Abrir menu de navegação"
            className="lg:hidden min-h-[36px] min-w-[36px] flex items-center justify-center border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] rounded-[2px] shrink-0 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}
        {renderBreadcrumb()}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {currentUser.role === 'superadmin' && activeSection !== 'tenants' && (
          <>
            <span className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-mono font-medium bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] rounded-[2px]">
              SuperAdmin
            </span>
            {onBackToTenants && (
              <button
                type="button"
                data-testid="topbar-back-to-tenants"
                onClick={onBackToTenants}
                className="px-2 sm:px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F3F4F6] rounded-[2px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                <span className="hidden sm:inline">Todos Tenants</span>
                <span className="sm:hidden">Tenants</span>
              </button>
            )}
          </>
        )}

        {isGestor && activeSection === 'project' && project && (
          <button
            type="button"
            onClick={onOpenQuickAction}
            className="px-2.5 sm:px-3 py-1.5 text-[12px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] rounded-[2px] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Adicionar Ação</span>
            <span className="sm:hidden">Ação</span>
          </button>
        )}
      </div>
    </header>
  );
}
