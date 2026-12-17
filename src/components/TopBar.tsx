import { AlertTriangle, ArrowLeft, Bell, BookOpen, Building2, Menu } from 'lucide-react';
import type { ListType, Project, Team, User } from '../types/pm';
import { isUserResponsibleForProject } from '../domain/permissions';
import type { MainSection } from './LeftRail';
import { ListTypeIcon } from './ListTypeIcon';
import { ProjectFolderIcon } from './ProjectFolderIcon';
import { ThemeToggleButton } from './ThemeToggleButton';
import { HelpManualButton } from './HelpManualButton';
import { HoverTooltip } from './HoverTooltip';

interface TopBarProps {
  activeSection: MainSection;
  team: Team | undefined;
  project: Project | undefined;
  selectedListName: string | null;
  selectedListType?: ListType | null;
  currentUser: User;
  canQuickCreate?: boolean;
  onBackToTenants?: () => void;
  onOpenQuickAction: () => void;
  onOpenMobileMenu?: () => void;
  onOpenManual?: () => void;
  unreadNotificationsCount?: number;
  isNotificationsOpen?: boolean;
  onOpenNotifications?: () => void;
}

export function TopBar({
  activeSection,
  team,
  project,
  selectedListName,
  selectedListType,
  currentUser,
  onBackToTenants,
  onOpenMobileMenu,
  onOpenManual,
  unreadNotificationsCount = 0,
  isNotificationsOpen = false,
  onOpenNotifications,
}: TopBarProps) {

  const renderBreadcrumb = () => {
    if (activeSection === 'tenants') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <Building2 className="w-4 h-4 text-[#4B5563] dark:text-[#94A3B8] shrink-0" />
          <span className="font-semibold text-[#111827] dark:text-[#F1F5F9] whitespace-nowrap">
            MainProject
          </span>
          <span className="text-[#9CA3AF] dark:text-[#64748B] hidden sm:inline">/</span>
          <span className="text-[#6B7280] dark:text-[#94A3B8] truncate hidden sm:inline">
            Tenants, Contratos e Gestores
          </span>
        </div>
      );
    }

    if (activeSection === 'users') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <span className="font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
            Usuários e Convites
          </span>
        </div>
      );
    }

    if (activeSection === 'templates') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <span className="font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
            Biblioteca de Modelos
          </span>
          <span className="text-[#9CA3AF] dark:text-[#64748B] hidden sm:inline">/</span>
          <span className="text-[#6B7280] dark:text-[#94A3B8] truncate hidden sm:inline">
            Templates de Listas e Hierarquias
          </span>
        </div>
      );
    }

    if (activeSection === 'teams') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <span className="font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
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
          <span className="font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">{team.name}</span>
          <span className="text-[#9CA3AF] dark:text-[#64748B] hidden sm:inline">/</span>
          <span className="text-[#6B7280] dark:text-[#94A3B8] whitespace-nowrap hidden sm:inline">
            {currentUser.role === 'assistente' ? 'Minhas Demandas' : 'Overview da Equipe'}
          </span>
        </div>
      );
    }

    if (activeSection === 'scope') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <span className="font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
            Visão Consolidada de Tarefas
          </span>
        </div>
      );
    }

    if (activeSection === 'personal') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <span className="font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
            Demandas Próprias
          </span>
        </div>
      );
    }

    if (activeSection === 'impediments') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <AlertTriangle className="w-4 h-4 text-[#D97706] dark:text-[#FBBF24] shrink-0" />
          <span className="font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
            Painel de Entraves
          </span>
        </div>
      );
    }

    if (activeSection === 'manual') {
      return (
        <div className="flex items-center gap-2 text-[13px] min-w-0">
          <BookOpen className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
          <span className="font-semibold text-[#111827] dark:text-[#F1F5F9] whitespace-nowrap">
            Manual do Usuário
          </span>
          <span className="text-[#9CA3AF] dark:text-[#64748B] hidden sm:inline">/</span>
          <span className="text-[#6B7280] dark:text-[#94A3B8] truncate hidden sm:inline">
            Guia para esclarecer dúvidas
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
            <span className="text-[#4B5563] dark:text-[#94A3B8] whitespace-nowrap truncate max-w-[100px] sm:max-w-[160px] hidden sm:inline">
              {team.name}
            </span>
            <span className="text-[#9CA3AF] dark:text-[#64748B] hidden sm:inline">/</span>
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
            <span className="font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
              {project.name}
            </span>
          </div>
        )}
        {selectedListName && (
          <>
            <span className="text-[#9CA3AF] dark:text-[#64748B] shrink-0">/</span>
            <span className="inline-flex items-center gap-1.5 min-w-0">
              {selectedListType && (
                <span className="hidden sm:inline-flex shrink-0">
                  <ListTypeIcon listType={selectedListType} />
                </span>
              )}
              <span className="text-[#374151] dark:text-[#CBD5E1] font-medium truncate max-w-[120px] sm:max-w-none">
                {selectedListName}
              </span>
            </span>
          </>
        )}
      </div>
    );
  };

  return (
    <header className="relative z-30 h-[48px] px-4 sm:px-5 bg-white dark:bg-[#161B22] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between gap-3 sm:gap-4 shrink-0 min-w-0">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {onOpenMobileMenu && (
          <button
            type="button"
            data-testid="mobile-menu-trigger"
            onClick={onOpenMobileMenu}
            aria-label="Abrir menu de navegação"
            className="lg:hidden h-8 w-8 flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] shrink-0 transition-colors cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}
        {renderBreadcrumb()}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {currentUser.role === 'superadmin' && activeSection !== 'tenants' && onBackToTenants && (
          <HoverTooltip label="Todos os Tenants" align="right">
            <button
              type="button"
              data-testid="topbar-back-to-tenants"
              onClick={onBackToTenants}
              aria-label="Todos os Tenants"
              className="h-8 w-8 inline-flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[4px] shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#60A5FA]"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </HoverTooltip>
        )}
        {onOpenNotifications && (
          <HoverTooltip
            label={
              unreadNotificationsCount > 0
                ? `Notificações (${unreadNotificationsCount} não lida${unreadNotificationsCount > 1 ? 's' : ''})`
                : 'Notificações'
            }
            align="right"
          >
            <button
              type="button"
              data-testid="topbar-notifications-btn"
              onClick={onOpenNotifications}
              aria-label={
                unreadNotificationsCount > 0
                  ? `Notificações (${unreadNotificationsCount} não lidas)`
                  : 'Notificações'
              }
              aria-expanded={isNotificationsOpen}
              className={`relative h-8 w-8 inline-flex items-center justify-center border rounded-[4px] shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#60A5FA] ${
                isNotificationsOpen
                  ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-[#172554]/60 text-[#1D4ED8] dark:text-[#93C5FD]'
                  : 'border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
              }`}
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {unreadNotificationsCount > 0 && (
                <span
                  data-testid="topbar-notifications-badge"
                  className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 flex items-center justify-center bg-[#2563EB] text-white text-[9px] font-mono font-bold tabular-nums rounded-[3px] border border-white dark:border-[#161B22] leading-none"
                >
                  {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                </span>
              )}
            </button>
          </HoverTooltip>
        )}
        {onOpenManual && (
          <HelpManualButton
            testId="topbar-manual-btn"
            isActive={activeSection === 'manual'}
            onClick={onOpenManual}
            iconOnly
          />
        )}
        <ThemeToggleButton testId="topbar-theme-toggle" useHoverTooltip />
      </div>
    </header>
  );
}
