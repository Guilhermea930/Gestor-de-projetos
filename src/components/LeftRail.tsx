import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckSquare,
  FolderKanban,
  LayoutTemplate,
  ListChecks,
  LogOut,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Role, Tenant, User } from '../types/pm';
import {
  ROLE_METADATA,
  canAccessImpedimentsPanel,
  canInviteUsers,
  canManageTemplates,
  canManageTenants,
} from '../domain/permissions';
import { isTenantActive } from '../domain/tenants';
import { RoleShieldBadge } from './RoleShieldBadge';

export type MainSection =
  | 'project'
  | 'team'
  | 'scope'
  | 'personal'
  | 'impediments'
  | 'templates'
  | 'teams'
  | 'tenants'
  | 'users'
  | 'manual';

interface LeftRailProps {
  activeSection: MainSection;
  onSelectSection: (section: MainSection) => void;
  currentUser: User;
  role: Role;
  tenants: Tenant[];
  activeTenantId?: string | null;
  referenceDateISO: string;
  onEnterTenant?: (tenantId: string) => void;
  onExitTenant?: () => void;
  firebaseEmail?: string | null;
  onSignOut?: () => void;
}

export function LeftRail({
  activeSection,
  onSelectSection,
  currentUser,
  tenants,
  activeTenantId = null,
  referenceDateISO,
  onEnterTenant,
  onExitTenant,
  firebaseEmail,
  onSignOut,
}: LeftRailProps) {
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  const isSuperAdmin = canManageTenants(currentUser.role);
  const showTenantNav = !isSuperAdmin || (Boolean(activeTenantId) && activeSection !== 'tenants');
  const showTemplates =
    canManageTemplates(currentUser.role) || (isSuperAdmin && showTenantNav);
  const showUsersInvite =
    canInviteUsers(currentUser.role) || (isSuperAdmin && showTenantNav);

  useEffect(() => {
    if (!isSwitcherOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setIsSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [isSwitcherOpen]);

  const navButtonClass = (isActive: boolean) =>
    `w-full flex flex-col items-center justify-center py-2.5 px-1 text-[10px] font-medium transition-colors border-r-2 cursor-pointer ${
      isActive
        ? 'bg-[#26282D] text-white border-[#3B82F6]'
        : 'text-[#9CA3AF] hover:text-white hover:bg-[#222429] border-transparent'
    }`;

  return (
    <aside
      aria-label="Navegação principal"
      className="hidden lg:flex relative w-[58px] shrink-0 bg-[#18191C] dark:bg-[#0B0E14] text-white flex-col justify-between border-r border-[#272A30] dark:border-[#1E2430] select-none z-30"
    >
      <div className="flex flex-col items-center">
        <div
          className="h-[48px] w-full flex items-center justify-center border-b border-[#272A30] dark:border-[#1E2430]"
          title="MainProject"
        >
          <span className="w-7 h-7 bg-[#2563EB] text-white text-[12px] font-bold flex items-center justify-center rounded-[4px] tracking-tight">
            MP
          </span>
        </div>

        <nav className="w-full flex flex-col pt-2 gap-0.5">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => (onExitTenant ? onExitTenant() : onSelectSection('tenants'))}
              className={navButtonClass(activeSection === 'tenants')}
              aria-label="Tenants"
            >
              <Building2 className="w-4 h-4 mb-1" />
              <span>Tenants</span>
            </button>
          )}

          {showTenantNav && (
            <>
              {isSuperAdmin && <div className="mx-2 my-1 border-t border-[#272A30]" />}

              <button
                type="button"
                onClick={() => onSelectSection('project')}
                className={navButtonClass(activeSection === 'project')}
                aria-label="Projetos"
              >
                <FolderKanban className="w-4 h-4 mb-1" />
                <span>Projetos</span>
              </button>

              {currentUser.role !== 'visualizador' && (
                <>
                  <button
                    type="button"
                    onClick={() => onSelectSection('scope')}
                    className={navButtonClass(activeSection === 'scope')}
                    aria-label="Tarefas"
                  >
                    <CheckSquare className="w-4 h-4 mb-1" />
                    <span>Tarefas</span>
                  </button>

                  <button
                    type="button"
                    data-testid="rail-personal-btn"
                    onClick={() => onSelectSection('personal')}
                    className={navButtonClass(activeSection === 'personal')}
                    aria-label="Demandas Próprias"
                    title="Demandas Próprias"
                  >
                    <ListChecks className="w-4 h-4 mb-1" />
                    <span>Próprias</span>
                  </button>
                </>
              )}

              {canAccessImpedimentsPanel(currentUser.role) && (
                <button
                  type="button"
                  data-testid="rail-impediments-btn"
                  onClick={() => onSelectSection('impediments')}
                  className={navButtonClass(activeSection === 'impediments')}
                  aria-label="Painel de Entraves"
                  title="Painel de Entraves"
                >
                  <AlertTriangle className="w-4 h-4 mb-1" />
                  <span>Entraves</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onSelectSection('teams')}
                className={navButtonClass(
                  activeSection === 'teams' || activeSection === 'team'
                )}
                aria-label="Equipes"
              >
                <Users className="w-4 h-4 mb-1" />
                <span>Equipes</span>
              </button>

              {showTemplates && (
                <button
                  type="button"
                  onClick={() => onSelectSection('templates')}
                  className={navButtonClass(activeSection === 'templates')}
                  aria-label="Modelos"
                >
                  <LayoutTemplate className="w-4 h-4 mb-1" />
                  <span>Modelos</span>
                </button>
              )}

              {showUsersInvite && (
                <button
                  type="button"
                  onClick={() => onSelectSection('users')}
                  className={navButtonClass(activeSection === 'users')}
                  aria-label="Usuários"
                >
                  <UserPlus className="w-4 h-4 mb-1" />
                  <span>Usuários</span>
                </button>
              )}
            </>
          )}
        </nav>
      </div>

      {/* Canto esquerdo inferior: Identidade autenticada & troca de Tenant (apenas SuperAdmin) */}
      <div
        ref={switcherRef}
        className="relative p-2 border-t border-[#272A30] flex flex-col items-center"
      >
        <button
          type="button"
          data-testid="role-switcher-trigger"
          onClick={() => setIsSwitcherOpen((prev) => !prev)}
          aria-expanded={isSwitcherOpen}
          aria-label={`Conta e ambiente (${ROLE_METADATA[currentUser.role].label} — ${currentUser.name})`}
          title={`${ROLE_METADATA[currentUser.role].label} — ${currentUser.name}`}
          className="w-full py-1 px-1 flex flex-col items-center gap-1 rounded-[2px] hover:bg-[#26282D] transition-colors cursor-pointer"
        >
          <RoleShieldBadge role={currentUser.role} size="md" tone="dark-rail" />
          <span
            data-testid="bottom-left-initials"
            className="w-7 h-7 bg-[#374151] text-white text-[11px] font-semibold flex items-center justify-center rounded-[2px]"
          >
            {currentUser.initials}
          </span>
        </button>

        {isSwitcherOpen && (
          <div
            data-testid="role-switcher-popover"
            role="dialog"
            aria-label="Conta autenticada e acesso a tenants"
            className="fixed left-[64px] bottom-2 z-50 w-[300px] max-h-[75vh] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] shadow-md flex flex-col overflow-hidden"
          >
            <div className="px-3 py-2 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#4B5563] dark:text-[#94A3B8]">
                {isSuperAdmin ? 'Conta & Tenants' : 'Conta Autenticada'}
              </span>
              <span className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                {ROLE_METADATA[currentUser.role].label}
              </span>
            </div>

            <div className="overflow-y-auto divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
              <div className="p-3 space-y-1.5">
                <div className="flex items-center gap-2">
                  <RoleShieldBadge role={currentUser.role} size="sm" tone="light" />
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] truncate">
                      {currentUser.name}
                    </div>
                    <div className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                      {ROLE_METADATA[currentUser.role].label}
                    </div>
                  </div>
                </div>
              </div>

              {isSuperAdmin && (
                <div className="p-2 space-y-1">
                  <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#6B7280] dark:text-[#94A3B8]">
                    Acesso aos Tenants
                  </div>

                  <button
                    type="button"
                    data-testid="rail-platform-tenants-btn"
                    onClick={() => {
                      if (onExitTenant) {
                        onExitTenant();
                      } else {
                        onSelectSection('tenants');
                      }
                      setIsSwitcherOpen(false);
                    }}
                    className={`w-full px-2 py-1.5 rounded-[2px] flex items-center justify-between gap-2 text-left cursor-pointer ${
                      activeSection === 'tenants'
                        ? 'bg-[#EFF6FF] dark:bg-[#172554]/55 text-[#1D4ED8] dark:text-[#93C5FD]'
                        : 'hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] text-[#111827] dark:text-[#F1F5F9]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-[12px] font-medium truncate">
                        Todos os Tenants (Plataforma)
                      </span>
                    </div>
                    {activeSection === 'tenants' && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>

                  {tenants.map((tenant) => {
                    const active = isTenantActive(tenant, referenceDateISO);
                    const selected =
                      activeSection !== 'tenants' && activeTenantId === tenant.id;
                    return (
                      <button
                        key={tenant.id}
                        type="button"
                        data-testid={`rail-enter-tenant-${tenant.id}`}
                        onClick={() => {
                          onEnterTenant?.(tenant.id);
                          setIsSwitcherOpen(false);
                        }}
                        className={`w-full px-2 py-1.5 rounded-[2px] flex items-center justify-between gap-2 text-left cursor-pointer ${
                          selected
                            ? 'bg-[#EFF6FF] dark:bg-[#172554]/55 text-[#1D4ED8] dark:text-[#93C5FD]'
                            : 'hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] text-[#111827] dark:text-[#F1F5F9]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-medium truncate">
                            {tenant.name}
                          </div>
                          <div className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8] truncate">
                            {tenant.slug}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[9px] font-mono px-1 border rounded-[2px] ${
                              active
                                ? 'bg-[#F0FDF4] dark:bg-[#052E16]/55 text-[#15803D] dark:text-[#86EFAC] border-[#BBF7D0] dark:border-[#15803D]/50'
                                : 'bg-[#FEF2F2] dark:bg-[#450A0A]/55 text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#B91C1C]/50'
                            }`}
                          >
                            {active ? 'Ativo' : 'Expirado'}
                          </span>
                          {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {onSignOut && (
              <div className="px-3 py-2 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8] truncate">
                  {firebaseEmail ?? 'Conta autenticada'}
                </span>
                <button
                  type="button"
                  data-testid="firebase-signout-btn"
                  onClick={() => {
                    setIsSwitcherOpen(false);
                    onSignOut();
                  }}
                  className="px-2 py-1 text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#E5E7EB] dark:hover:bg-[#242B38] rounded-[2px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Sair</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
