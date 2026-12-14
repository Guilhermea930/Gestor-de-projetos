import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarOff,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Role, Tenant, User } from '../types/pm';
import type { TenantInviteRecord } from '../firebase/workspaceService';
import { buildInviteAccessLink, buildMailtoInviteHref } from '../firebase/workspaceService';
import { isPrivateDevOrigin, resolvePublicInviteOrigin } from '../domain/inviteLink';
import { ROLE_METADATA } from '../domain/permissions';
import type { InviteActionOutcome, UserManagementOutcome } from './TenantUsersView';
import {
  canChangeTenantUserRole,
  canChangeTenantUserStatus,
  getTenantSeatUsage,
  getTenantUsers,
  isTenantActive,
  isTenantExpired,
  slugifyTenantName,
} from '../domain/tenants';
import { formatShortDate } from '../utils/format';
import { DateInputBR } from './DateInputBR';
import { RoleShieldBadge } from './RoleShieldBadge';

interface SuperAdminTenantsViewProps {
  tenants: Tenant[];
  users: User[];
  invites?: TenantInviteRecord[];
  referenceDateISO: string;
  onCreateTenant: (data: {
    name: string;
    slug: string;
    expiresAt: string | null;
    maxOperationUsers: number;
    maxViewerUsers: number;
    gestorName: string;
    gestorEmail: string;
    gestorTitle: string;
  }) => Promise<InviteActionOutcome>;
  onUpdateTenantRules: (
    tenantId: string,
    patch: {
      name: string;
      expiresAt: string | null;
      maxOperationUsers: number;
      maxViewerUsers: number;
      manuallyDisabled: boolean;
    }
  ) => void;
  onRegisterTenantGestor: (
    tenantId: string,
    data: { name: string; email: string; title: string }
  ) => Promise<InviteActionOutcome>;
  onResendInvite?: (invite: TenantInviteRecord) => Promise<InviteActionOutcome>;
  onToggleUserStatus?: (
    tenantId: string,
    user: User,
    nextActive: boolean
  ) => Promise<UserManagementOutcome>;
  onChangeUserRole?: (
    tenantId: string,
    user: User,
    nextRole: Exclude<Role, 'superadmin'>
  ) => Promise<UserManagementOutcome>;
  onChangeUserTitle?: (
    tenantId: string,
    user: User,
    nextTitle: string
  ) => Promise<UserManagementOutcome>;
  onDeleteTenant?: (tenantId: string) => Promise<void>;
  onPurgeAllTenants?: () => Promise<void>;
  onEnterTenant: (tenantId: string) => void;
}

export function SuperAdminTenantsView({
  tenants,
  users,
  invites = [],
  referenceDateISO,
  onCreateTenant,
  onUpdateTenantRules,
  onRegisterTenantGestor,
  onResendInvite,
  onToggleUserStatus,
  onChangeUserRole,
  onChangeUserTitle,
  onDeleteTenant,
  onPurgeAllTenants,
  onEnterTenant,
}: SuperAdminTenantsViewProps) {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
  const [gestorModalTenant, setGestorModalTenant] = useState<Tenant | null>(null);
  const [deletingTenant, setDeletingTenant] = useState<Tenant | null>(null);
  const [confirmPurgeAll, setConfirmPurgeAll] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [editingTitleUserId, setEditingTitleUserId] = useState<string | null>(null);
  const [editingTitleDraft, setEditingTitleDraft] = useState('');
  const [expandedUsersByTenant, setExpandedUsersByTenant] = useState<
    Record<string, boolean>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  // Create Tenant Form State
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [expiresAt, setExpiresAt] = useState('2027-12-31');
  const [maxOp, setMaxOp] = useState('5');
  const [maxView, setMaxView] = useState('3');
  const [gestorName, setGestorName] = useState('');
  const [gestorEmail, setGestorEmail] = useState('');
  const [gestorTitle, setGestorTitle] = useState('Gestor do Tenant');
  const [createError, setCreateError] = useState('');

  // Edit Rules State
  const [editName, setEditName] = useState('');
  const [editExpiresAt, setEditExpiresAt] = useState('');
  const [editMaxOp, setEditMaxOp] = useState('1');
  const [editMaxView, setEditMaxView] = useState('0');
  const [editDisabled, setEditDisabled] = useState(false);
  const [editError, setEditError] = useState('');

  // Add Gestor State
  const [newGestorName, setNewGestorName] = useState('');
  const [newGestorEmail, setNewGestorEmail] = useState('');
  const [newGestorTitle, setNewGestorTitle] = useState('Gestor de Projetos');
  const [gestorError, setGestorError] = useState('');

  const activeTenantsCount = tenants.filter((t) =>
    isTenantActive(t, referenceDateISO)
  ).length;
  const expiredOrDisabledCount = tenants.length - activeTenantsCount;
  const totalOpUsers = users.filter(
    (u) =>
      u.status !== 'inativo' &&
      (u.role === 'gestor' || u.role === 'operador' || u.role === 'assistente')
  ).length;
  const totalViewUsers = users.filter(
    (u) => u.status !== 'inativo' && u.role === 'visualizador'
  ).length;

  const inviteByProfileId = new Map(invites.map((i) => [i.profileId, i]));

  const openCreateModal = () => {
    setName('');
    setSlug('');
    setSlugEdited(false);
    setExpiresAt('2027-12-31');
    setMaxOp('5');
    setMaxView('3');
    setGestorName('');
    setGestorEmail('');
    setGestorTitle('Gestor do Tenant');
    setCreateError('');
    setIsCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedOp = Number(maxOp);
    const parsedView = Number(maxView);
    if (!name.trim()) {
      setCreateError('Informe o nome do tenant.');
      return;
    }
    if (!Number.isFinite(parsedOp) || parsedOp < 1) {
      setCreateError('O limite de usuários de operação deve ser pelo menos 1.');
      return;
    }
    if (!Number.isFinite(parsedView) || parsedView < 0) {
      setCreateError('O limite de usuários de visualização não pode ser negativo.');
      return;
    }
    if (!gestorName.trim() || !gestorEmail.trim()) {
      setCreateError('Informe nome e e-mail do usuário Gestor inicial.');
      return;
    }

    setIsSubmitting(true);
    setCreateError('');
    try {
      const res = await onCreateTenant({
        name: name.trim(),
        slug: slug.trim() || slugifyTenantName(name),
        expiresAt: expiresAt.trim() || null,
        maxOperationUsers: parsedOp,
        maxViewerUsers: parsedView,
        gestorName: gestorName.trim(),
        gestorEmail: gestorEmail.trim(),
        gestorTitle: gestorTitle.trim() || 'Gestor do Tenant',
      });

      if (!res.ok) {
        setCreateError(res.error || 'Erro ao criar tenant.');
        return;
      }
      setIsCreateOpen(false);
      if (res.emailSent) {
        setFeedbackBanner({
          kind: 'success',
          text: `Tenant "${name.trim()}" criado e convite enviado por e-mail para ${gestorEmail.trim().toLowerCase()}.`,
        });
      } else {
        setFeedbackBanner({
          kind: 'warning',
          text:
            res.warning ||
            `Tenant "${name.trim()}" criado, mas o envio automático do e-mail falhou. Use "Reenviar" ou copie o link de acesso.`,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditRules = (tenant: Tenant) => {
    setEditingTenant(tenant);
    setEditName(tenant.name);
    setEditExpiresAt(tenant.expiresAt ?? '');
    setEditMaxOp(String(tenant.maxOperationUsers));
    setEditMaxView(String(tenant.maxViewerUsers));
    setEditDisabled(Boolean(tenant.manuallyDisabled));
    setEditError('');
  };

  const handleSaveRules = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTenant) return;
    const parsedOp = Number(editMaxOp);
    const parsedView = Number(editMaxView);
    if (!editName.trim()) {
      setEditError('Informe o nome do tenant.');
      return;
    }
    if (!Number.isFinite(parsedOp) || parsedOp < 1) {
      setEditError('O limite de usuários de operação deve ser pelo menos 1.');
      return;
    }
    if (!Number.isFinite(parsedView) || parsedView < 0) {
      setEditError('O limite de usuários de visualização não pode ser negativo.');
      return;
    }

    onUpdateTenantRules(editingTenant.id, {
      name: editName.trim(),
      expiresAt: editExpiresAt.trim() || null,
      maxOperationUsers: parsedOp,
      maxViewerUsers: parsedView,
      manuallyDisabled: editDisabled,
    });
    setEditingTenant(null);
  };

  const openAddGestor = (tenant: Tenant) => {
    setGestorModalTenant(tenant);
    setNewGestorName('');
    setNewGestorEmail('');
    setNewGestorTitle('Gestor de Projetos');
    setGestorError('');
  };

  const handleRegisterGestor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gestorModalTenant) return;
    setIsSubmitting(true);
    setGestorError('');
    try {
      const res = await onRegisterTenantGestor(gestorModalTenant.id, {
        name: newGestorName,
        email: newGestorEmail,
        title: newGestorTitle,
      });
      if (!res.ok) {
        setGestorError(res.error || 'Não foi possível cadastrar o gestor.');
        return;
      }
      setGestorModalTenant(null);
      if (res.emailSent) {
        setFeedbackBanner({
          kind: 'success',
          text: `Gestor cadastrado e e-mail de convite enviado para ${newGestorEmail.trim().toLowerCase()}.`,
        });
      } else {
        setFeedbackBanner({
          kind: 'warning',
          text:
            res.warning ||
            'Gestor cadastrado, mas o envio automático do e-mail falhou. Use "Reenviar" ou copie o link.',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResend = async (inv: TenantInviteRecord) => {
    if (!onResendInvite) return;
    setResendingId(inv.id);
    try {
      const res = await onResendInvite(inv);
      if (res.ok && res.emailSent) {
        setFeedbackBanner({
          kind: 'success',
          text: `E-mail de convite reenviado para ${inv.email}.`,
        });
      } else {
        setFeedbackBanner({
          kind: 'warning',
          text: res.warning || res.error || 'Falha ao reenviar o e-mail de convite.',
        });
      }
    } finally {
      setResendingId(null);
    }
  };

  const handleCopyInviteLink = async (
    tenantId: string,
    tenantName: string,
    userId: string,
    email: string
  ) => {
    const link = buildInviteAccessLink(email, tenantId, tenantName);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(userId);
      setTimeout(() => setCopiedId((prev) => (prev === userId ? null : prev)), 2500);
    } catch {
      setFeedbackBanner({
        kind: 'warning',
        text: `Link de acesso direto: ${link}`,
      });
    }
  };

  const handleConfirmDeleteTenant = async () => {
    if (!deletingTenant || !onDeleteTenant) return;
    setIsSubmitting(true);
    try {
      const removedName = deletingTenant.name;
      await onDeleteTenant(deletingTenant.id);
      setDeletingTenant(null);
      setFeedbackBanner({
        kind: 'success',
        text: `Tenant "${removedName}" e todos os seus dados foram excluídos permanentemente.`,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmPurgeAll = async () => {
    if (!onPurgeAllTenants) return;
    setIsSubmitting(true);
    try {
      await onPurgeAllTenants();
      setConfirmPurgeAll(false);
      setFeedbackBanner({
        kind: 'success',
        text: 'Banco de dados zerado com sucesso. Apenas a conta SuperAdmin permanece ativa.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleUserStatus = async (
    tenantId: string,
    targetUser: User,
    nextActive: boolean
  ) => {
    if (!onToggleUserStatus) return;
    setUpdatingUserId(targetUser.id);
    try {
      const res = await onToggleUserStatus(tenantId, targetUser, nextActive);
      if (res.ok) {
        setFeedbackBanner({
          kind: 'success',
          text:
            res.message ||
            (nextActive
              ? `${targetUser.name} reativado.`
              : `${targetUser.name} inativado. 1 vaga foi reposta na cota.`),
        });
      } else {
        setFeedbackBanner({
          kind: 'error',
          text: res.error || 'Não foi possível atualizar o status do usuário.',
        });
      }
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleChangeRole = async (
    tenantId: string,
    targetUser: User,
    nextRole: Exclude<Role, 'superadmin'>
  ) => {
    if (!onChangeUserRole || nextRole === targetUser.role) return;
    setUpdatingUserId(targetUser.id);
    try {
      const res = await onChangeUserRole(tenantId, targetUser, nextRole);
      if (res.ok) {
        if (nextRole !== 'gestor') {
          setExpandedUsersByTenant((prev) => ({ ...prev, [tenantId]: true }));
        }
        setFeedbackBanner({
          kind: 'success',
          text:
            res.message ||
            `Tipo de ${targetUser.name} alterado para ${ROLE_METADATA[nextRole].label}.`,
        });
      } else {
        setFeedbackBanner({
          kind: 'error',
          text: res.error || 'Não foi possível alterar o tipo do usuário.',
        });
      }
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleSaveUserTitle = async (tenantId: string, targetUser: User) => {
    if (!onChangeUserTitle) return;
    const trimmed = editingTitleDraft.trim();
    if (!trimmed) {
      setFeedbackBanner({
        kind: 'error',
        text: 'Informe o cargo ou função do colaborador.',
      });
      return;
    }
    if (trimmed === targetUser.title.trim()) {
      setEditingTitleUserId(null);
      setEditingTitleDraft('');
      return;
    }
    setUpdatingUserId(targetUser.id);
    try {
      const res = await onChangeUserTitle(tenantId, targetUser, trimmed);
      if (res.ok) {
        setEditingTitleUserId(null);
        setEditingTitleDraft('');
        setFeedbackBanner({
          kind: 'success',
          text:
            res.message ||
            `Função de ${targetUser.name} atualizada para "${trimmed}".`,
        });
      } else {
        setFeedbackBanner({
          kind: 'error',
          text: res.error || 'Não foi possível atualizar a função do usuário.',
        });
      }
    } finally {
      setUpdatingUserId(null);
    }
  };

  const currentOrigin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const showDevOriginNotice = Boolean(currentOrigin && isPrivateDevOrigin(currentOrigin));
  const resolvedShareOrigin = showDevOriginNotice
    ? resolvePublicInviteOrigin(currentOrigin)
    : currentOrigin;
  const isLocalhostOrigin =
    currentOrigin.includes('localhost') ||
    currentOrigin.includes('127.0.0.1') ||
    currentOrigin.includes('0.0.0.0');

  return (
    <div
      data-testid="superadmin-tenants-view"
      className="w-full p-4 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-0 max-w-4xl">
          <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
            Administração da Plataforma · SuperAdmin
          </div>
          <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#111827] dark:text-[#F1F5F9] leading-snug mt-0.5">
            Tenants e Ambientes Isolados
          </h1>
          <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
            Crie ambientes isolados por empresa, defina vencimento contratual, cotas de operação/visualização e cadastre gestores.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onPurgeAllTenants && tenants.length > 0 && (
            <button
              type="button"
              data-testid="purge-all-tenants-btn"
              onClick={() => setConfirmPurgeAll(true)}
              className="h-8 px-3 text-[12px] font-medium border border-[#FECACA] dark:border-[#B91C1C]/50 bg-[#FEF2F2] dark:bg-[#450A0A]/55 text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/50 rounded-[4px] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Zerar Banco</span>
            </button>
          )}
          <button
            type="button"
            data-testid="new-tenant-btn"
            onClick={openCreateModal}
            className="h-8 px-3.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[4px] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Tenant</span>
          </button>
        </div>
      </div>

      {showDevOriginNotice && (
        <div
          data-testid="superadmin-dev-origin-notice"
          className="px-3.5 py-2.5 bg-[#EFF6FF] dark:bg-[#172554]/55 border border-[#BFDBFE] dark:border-[#1D4ED8]/50 text-[#1E3A8A] dark:text-[#BFDBFE] text-[12px] rounded-[2px] flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#2563EB] dark:text-[#60A5FA]" />
          <div>
            {isLocalhostOrigin ? (
              <span>
                Ambiente local (<code className="font-mono">{currentOrigin}</code>): links gerados localmente funcionam apenas na sua máquina. Para uso por colegas externos, utilize a URL publicada.
              </span>
            ) : (
              <span>
                Você está no preview privado de edição. Os links de convite gerados apontam automaticamente para a URL pública compartilhada ({' '}
                <code className="font-mono">{resolvedShareOrigin}</code>) para evitar erro 404 ou tela do Google na máquina dos convidados. Lembre-se de atualizar a publicação em <strong>Share</strong> após mudanças.
              </span>
            )}
          </div>
        </div>
      )}

      {feedbackBanner && (
        <div
          className={`px-3.5 py-2.5 border rounded-[2px] text-[12px] flex items-start justify-between gap-3 ${
            feedbackBanner.kind === 'success'
              ? 'bg-[#F0FDF4] dark:bg-[#052E16]/55 border-[#BBF7D0] dark:border-[#15803D]/50 text-[#15803D] dark:text-[#86EFAC]'
              : feedbackBanner.kind === 'warning'
                ? 'bg-[#FFFBEB] dark:bg-[#451A03]/50 border-[#FDE68A] dark:border-[#B45309]/50 text-[#92400E] dark:text-[#FCD34D]'
                : 'bg-[#FEF2F2] dark:bg-[#450A0A]/55 border-[#FECACA] dark:border-[#B91C1C]/50 text-[#B91C1C] dark:text-[#FCA5A5]'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedbackBanner.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPIs da Plataforma */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-3.5 rounded-[2px]">
          <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">Tenants Ativos</div>
          <div className="mt-1 text-[20px] font-semibold text-[#111827] dark:text-[#F1F5F9] font-mono tabular-nums">
            {activeTenantsCount}
          </div>
        </div>
        <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-3.5 rounded-[2px]">
          <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
            Expirados / Desativados
          </div>
          <div className="mt-1 text-[20px] font-semibold text-[#111827] dark:text-[#F1F5F9] font-mono tabular-nums">
            {expiredOrDisabledCount}
          </div>
        </div>
        <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-3.5 rounded-[2px]">
          <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
            Usuários de Operação
          </div>
          <div className="mt-1 text-[20px] font-semibold text-[#111827] dark:text-[#F1F5F9] font-mono tabular-nums">
            {totalOpUsers}
          </div>
        </div>
        <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-3.5 rounded-[2px]">
          <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
            Usuários de Visualização
          </div>
          <div className="mt-1 text-[20px] font-semibold text-[#111827] dark:text-[#F1F5F9] font-mono tabular-nums">
            {totalViewUsers}
          </div>
        </div>
      </div>

      {/* Empty State quando o banco está zerado */}
      {tenants.length === 0 ? (
        <div
          data-testid="empty-tenants-state"
          className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] p-10 text-center space-y-3"
        >
          <div className="w-10 h-10 bg-[#F3F4F6] dark:bg-[#1E2430] text-[#374151] dark:text-[#CBD5E1] rounded-[4px] mx-auto flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              Nenhum tenant cadastrado
            </h2>
            <p className="text-[13px] text-[#6B7280] dark:text-[#94A3B8] max-w-md mx-auto">
              O sistema está zerado e pronto para uso. Clique em <strong>Novo Tenant</strong> no canto superior direito para criar seu primeiro ambiente isolado e convidar o Gestor responsável.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {tenants.map((tenant) => {
            const active = isTenantActive(tenant, referenceDateISO);
            const expired = isTenantExpired(tenant, referenceDateISO);
            const tenantUsers = getTenantUsers(users, tenant.id);
            const gestores = tenantUsers.filter((u) => u.role === 'gestor');
            const usage = getTenantSeatUsage(tenant, users);

            return (
              <section
                key={tenant.id}
                data-testid={`tenant-card-${tenant.id}`}
                className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden"
              >
                <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 bg-[#18191C] dark:bg-[#2563EB] text-white flex items-center justify-center rounded-[2px] shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                          {tenant.name}
                        </h2>
                        <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8] bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] px-1.5 py-0.5 rounded-[2px]">
                          /{tenant.slug}
                        </span>
                        {active ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium bg-[#F0FDF4] dark:bg-[#052E16]/55 text-[#15803D] dark:text-[#86EFAC] border border-[#BBF7D0] dark:border-[#15803D]/50 rounded-[2px]">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Ativo</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium bg-[#FEF2F2] dark:bg-[#450A0A]/55 text-[#B91C1C] dark:text-[#FCA5A5] border border-[#FECACA] dark:border-[#B91C1C]/50 rounded-[2px]">
                            <ShieldAlert className="w-3 h-3" />
                            <span>{expired ? 'Contrato expirado' : 'Desativado'}</span>
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
                        Criado em {formatShortDate(tenant.createdAt)} · Ambiente de dados isolado
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid={`enter-tenant-${tenant.id}`}
                      onClick={() => onEnterTenant(tenant.id)}
                      className="px-2.5 py-1.5 text-[11px] font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] rounded-[2px] flex items-center gap-1 cursor-pointer"
                    >
                      <span>Acessar Tenant</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditRules(tenant)}
                      className="px-2.5 py-1.5 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Editar Regras</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openAddGestor(tenant)}
                      className="px-2.5 py-1.5 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3 h-3" />
                      <span>Cadastrar Gestor</span>
                    </button>
                    {onDeleteTenant && (
                      <button
                        type="button"
                        onClick={() => setDeletingTenant(tenant)}
                        className="px-2 py-1.5 text-[11px] font-medium border border-[#FECACA] dark:border-[#B91C1C]/50 bg-white dark:bg-[#161B22] text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/45 rounded-[2px] flex items-center gap-1 cursor-pointer"
                        title="Excluir tenant"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Excluir</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-4 grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {/* Regra 1: Contrato / Desativar no dia */}
                  <div className="p-3 border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px]">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                      <CalendarOff className="w-3.5 h-3.5" />
                      <span>Desativar no dia (Contrato)</span>
                    </div>
                    <div className="mt-1.5 text-[13px] font-mono font-semibold text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                      {tenant.expiresAt ? tenant.expiresAt : 'Sem data de vencimento'}
                    </div>
                    <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
                      {tenant.manuallyDisabled
                        ? 'Desativado manualmente pelo SuperAdmin.'
                        : expired
                          ? 'Acesso bloqueado automaticamente na data limite.'
                          : 'Desativação automática ao atingir esta data.'}
                    </div>
                  </div>

                  {/* Regra 2: Cotas de Usuários */}
                  <div className="p-3 border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px] space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                      <Users className="w-3.5 h-3.5" />
                      <span>Limites de Usuários (Regras do Tenant)</span>
                    </div>
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-[#374151] dark:text-[#CBD5E1]">
                        Operação (Gestor / Operador / Assistente)
                      </span>
                      <span className="font-mono font-semibold text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                        {usage.operationUsed} / {usage.operationMax}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-[#374151] dark:text-[#CBD5E1]">Visualização (Visualizador)</span>
                      <span className="font-mono font-semibold text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                        {usage.viewerUsed} / {usage.viewerMax}
                      </span>
                    </div>
                    {usage.inactiveCount > 0 && (
                      <div className="pt-1 border-t border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                        {usage.inactiveCount} usuário(s) inativo(s) · vagas repostas na cota
                      </div>
                    )}
                  </div>

                  {/* Gestores e usuários do tenant */}
                  <div className="p-3 border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px]">
                    {(() => {
                      const showAllUsers = Boolean(expandedUsersByTenant[tenant.id]);
                      const displayedUsers = showAllUsers ? tenantUsers : gestores;
                      const hasNonGestors = tenantUsers.length > gestores.length;

                      return (
                        <>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                              {showAllUsers
                                ? `Usuários do Tenant (${tenantUsers.length})`
                                : `Gestores Responsáveis (${gestores.length})`}
                            </div>
                            {hasNonGestors && (
                              <button
                                type="button"
                                data-testid={`toggle-tenant-users-${tenant.id}`}
                                onClick={() =>
                                  setExpandedUsersByTenant((prev) => ({
                                    ...prev,
                                    [tenant.id]: !showAllUsers,
                                  }))
                                }
                                className="text-[10px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                              >
                                {showAllUsers
                                  ? `Somente gestores (${gestores.length})`
                                  : `Ver todos (${tenantUsers.length})`}
                              </button>
                            )}
                          </div>

                          {displayedUsers.length === 0 ? (
                            <p className="text-[12px] text-[#9CA3AF] dark:text-[#64748B]">
                              Nenhum gestor cadastrado.
                            </p>
                          ) : (
                            <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
                              {displayedUsers.map((u) => {
                                const inv = inviteByProfileId.get(u.id);
                                const isInactive =
                                  u.status === 'inativo' || inv?.status === 'inativo';
                                const isPendingInvite =
                                  !isInactive &&
                                  (u.status === 'convidado' || inv?.status === 'pendente');
                                const emailStatus = inv?.emailDeliveryStatus ?? 'pendente';
                                const isBusy = updatingUserId === u.id;

                                const statusValidation = canChangeTenantUserStatus({
                                  tenant,
                                  users,
                                  targetUser: u,
                                  nextActive: isInactive,
                                  actorRole: 'superadmin',
                                  referenceDateISO,
                                });

                                return (
                                  <div
                                    key={u.id}
                                    data-testid={`sa-user-card-${u.id}`}
                                    className={`border border-[#E4E6EB] dark:border-[#252C38] px-2.5 py-2 rounded-[2px] space-y-1.5 ${
                                      isInactive ? 'bg-[#F9FAFB] dark:bg-[#1C212B] text-[#6B7280] dark:text-[#94A3B8]' : 'bg-white dark:bg-[#161B22]'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <RoleShieldBadge role={u.role} size="sm" tone="light" />
                                        <div className="min-w-0">
                                          <div
                                            className={`text-[12px] font-medium truncate ${
                                              isInactive
                                                ? 'text-[#6B7280] dark:text-[#94A3B8] line-through'
                                                : 'text-[#111827] dark:text-[#F1F5F9]'
                                            }`}
                                          >
                                            {u.name}
                                          </div>
                                          <div className="text-[10px] text-[#6B7280] dark:text-[#94A3B8] truncate">
                                            {u.email || inv?.email}
                                          </div>
                                          {onChangeUserTitle && editingTitleUserId === u.id ? (
                                            <div className="mt-1 flex items-center gap-1">
                                              <input
                                                type="text"
                                                autoFocus
                                                maxLength={120}
                                                disabled={isBusy}
                                                data-testid={`sa-title-input-${u.id}`}
                                                aria-label={`Função de ${u.name}`}
                                                value={editingTitleDraft}
                                                onChange={(e) => setEditingTitleDraft(e.target.value)}
                                                onKeyDown={(e) => {
                                                  if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    void handleSaveUserTitle(tenant.id, u);
                                                  } else if (e.key === 'Escape') {
                                                    e.preventDefault();
                                                    setEditingTitleUserId(null);
                                                    setEditingTitleDraft('');
                                                  }
                                                }}
                                                placeholder="Cargo / função"
                                                className="flex-1 min-w-0 px-1.5 py-0.5 text-[10px] border border-[#2563EB] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] rounded-[2px] focus:outline-none"
                                              />
                                              <button
                                                type="button"
                                                disabled={isBusy || !editingTitleDraft.trim()}
                                                aria-label={`Salvar função de ${u.name}`}
                                                onClick={() => void handleSaveUserTitle(tenant.id, u)}
                                                className="p-0.5 bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-50 rounded-[2px] cursor-pointer"
                                              >
                                                <Check className="w-2.5 h-2.5" />
                                              </button>
                                              <button
                                                type="button"
                                                disabled={isBusy}
                                                aria-label={`Cancelar edição de função de ${u.name}`}
                                                onClick={() => {
                                                  setEditingTitleUserId(null);
                                                  setEditingTitleDraft('');
                                                }}
                                                className="p-0.5 border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
                                              >
                                                <X className="w-2.5 h-2.5" />
                                              </button>
                                            </div>
                                          ) : (
                                            <div className="flex items-center gap-1 mt-0.5">
                                              <span className="text-[10px] text-[#4B5563] dark:text-[#94A3B8] truncate">
                                                {u.title || 'Sem função'}
                                              </span>
                                              {onChangeUserTitle && (
                                                <button
                                                  type="button"
                                                  disabled={isBusy}
                                                  data-testid={`sa-edit-title-${u.id}`}
                                                  aria-label={`Editar função de ${u.name}`}
                                                  title="Editar cargo / função"
                                                  onClick={() => {
                                                    setEditingTitleUserId(u.id);
                                                    setEditingTitleDraft(u.title || '');
                                                  }}
                                                  className="p-0.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer shrink-0"
                                                >
                                                  <Pencil className="w-2.5 h-2.5" />
                                                </button>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                      <span
                                        className={`px-1.5 py-0.5 text-[9px] font-medium border rounded-[2px] shrink-0 ${
                                          isInactive
                                            ? 'bg-[#F3F4F6] dark:bg-[#1E2430] text-[#4B5563] dark:text-[#94A3B8] border-[#D1D5DB] dark:border-[#303847]'
                                            : isPendingInvite
                                              ? 'bg-[#EFF6FF] dark:bg-[#172554]/55 text-[#1D4ED8] dark:text-[#93C5FD] border-[#BFDBFE] dark:border-[#1D4ED8]/50'
                                              : 'bg-[#F0FDF4] dark:bg-[#052E16]/55 text-[#15803D] dark:text-[#86EFAC] border-[#BBF7D0] dark:border-[#15803D]/50'
                                        }`}
                                      >
                                        {isInactive
                                          ? 'Inativo'
                                          : isPendingInvite
                                            ? 'Convidado'
                                            : 'Ativo'}
                                      </span>
                                    </div>

                                    {(onChangeUserRole || onToggleUserStatus) && (
                                      <div className="pt-1 border-t border-[#F3F4F6] dark:border-[#1E2430] flex items-center justify-between gap-1.5 flex-wrap">
                                        {onChangeUserRole ? (
                                          <select
                                            aria-label={`Alterar tipo de ${u.name}`}
                                            data-testid={`sa-user-role-${u.id}`}
                                            value={u.role}
                                            disabled={isBusy}
                                            onChange={(e) =>
                                              void handleChangeRole(
                                                tenant.id,
                                                u,
                                                e.target.value as Exclude<Role, 'superadmin'>
                                              )
                                            }
                                            className="px-1.5 py-0.5 text-[10px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA] disabled:opacity-60 cursor-pointer"
                                          >
                                            {(
                                              [
                                                'gestor',
                                                'operador',
                                                'assistente',
                                                'visualizador',
                                              ] as const
                                            ).map((r) => {
                                              const roleCheck = canChangeTenantUserRole({
                                                tenant,
                                                users,
                                                targetUser: u,
                                                nextRole: r,
                                                actorRole: 'superadmin',
                                                referenceDateISO,
                                              });
                                              return (
                                                <option
                                                  key={r}
                                                  value={r}
                                                  disabled={!roleCheck.allowed && r !== u.role}
                                                >
                                                  {ROLE_METADATA[r].label}
                                                </option>
                                              );
                                            })}
                                          </select>
                                        ) : (
                                          <span className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                                            {ROLE_METADATA[u.role].label}
                                          </span>
                                        )}

                                        {onToggleUserStatus && (
                                          <button
                                            type="button"
                                            data-testid={`sa-toggle-status-${u.id}`}
                                            disabled={isBusy || !statusValidation.allowed}
                                            title={
                                              !statusValidation.allowed
                                                ? statusValidation.reason
                                                : isInactive
                                                  ? 'Reativar usuário (consome 1 vaga da cota)'
                                                  : 'Inativar usuário (repõe 1 vaga na cota)'
                                            }
                                            onClick={() =>
                                              void handleToggleUserStatus(
                                                tenant.id,
                                                u,
                                                isInactive
                                              )
                                            }
                                            className={`px-1.5 py-0.5 text-[10px] font-medium border rounded-[2px] inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer ${
                                              isInactive
                                                ? 'border-[#BBF7D0] dark:border-[#15803D]/50 bg-[#F0FDF4] dark:bg-[#052E16]/55 text-[#15803D] dark:text-[#86EFAC] hover:bg-[#DCFCE7]'
                                                : 'border-[#FECACA] dark:border-[#B91C1C]/50 bg-white dark:bg-[#161B22] text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/45'
                                            }`}
                                          >
                                            {isInactive ? (
                                              <>
                                                <UserCheck className="w-2.5 h-2.5" />
                                                <span>{isBusy ? 'Ativando...' : 'Reativar'}</span>
                                              </>
                                            ) : (
                                              <>
                                                <UserMinus className="w-2.5 h-2.5" />
                                                <span>{isBusy ? 'Inativando...' : 'Inativar'}</span>
                                              </>
                                            )}
                                          </button>
                                        )}
                                      </div>
                                    )}

                                    {isInactive && (
                                      <div className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                                        Licença reposta na cota do tenant
                                      </div>
                                    )}

                                    {inv && isPendingInvite && (
                                      <div className="pt-1 border-t border-[#F3F4F6] dark:border-[#1E2430] space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                          <span
                                            className={`text-[10px] ${
                                              emailStatus === 'enviado'
                                                ? 'text-[#15803D] dark:text-[#86EFAC]'
                                                : emailStatus === 'falha'
                                                  ? 'text-[#B45309] dark:text-[#FCD34D]'
                                                  : 'text-[#6B7280] dark:text-[#94A3B8]'
                                            }`}
                                          >
                                            {emailStatus === 'enviado'
                                              ? `Convite enviado (${inv.emailSentAt ?? ''})`
                                              : emailStatus === 'falha'
                                                ? 'Falha no envio automático'
                                                : 'Aguardando envio'}
                                          </span>
                                          <div className="flex items-center gap-1">
                                            {onResendInvite && (
                                              <button
                                                type="button"
                                                disabled={resendingId === inv.id}
                                                onClick={() => void handleResend(inv)}
                                                className="px-1.5 py-0.5 text-[10px] border border-[#D1D5DB] dark:border-[#303847] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
                                              >
                                                <RefreshCw className="w-2.5 h-2.5" />
                                                <span>
                                                  {resendingId === inv.id ? 'Enviando...' : 'Reenviar'}
                                                </span>
                                              </button>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void handleCopyInviteLink(
                                                  tenant.id,
                                                  tenant.name,
                                                  u.id,
                                                  u.email || inv.email
                                                )
                                              }
                                              className="px-1.5 py-0.5 text-[10px] border border-[#D1D5DB] dark:border-[#303847] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
                                            >
                                              <Copy className="w-2.5 h-2.5" />
                                              <span>{copiedId === u.id ? 'Copiado!' : 'Link'}</span>
                                            </button>
                                            <a
                                              href={buildMailtoInviteHref(
                                                u.email || inv.email,
                                                tenant.id,
                                                tenant.name
                                              )}
                                              className="px-1.5 py-0.5 text-[10px] border border-[#D1D5DB] dark:border-[#303847] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] inline-flex items-center gap-1"
                                              title="Enviar pelo seu aplicativo de e-mail"
                                            >
                                              <Mail className="w-2.5 h-2.5" />
                                              <span>E-mail</span>
                                            </a>
                                          </div>
                                        </div>
                                        {emailStatus === 'falha' && inv.emailDeliveryError && (
                                          <p className="text-[10px] text-[#92400E] dark:text-[#FCD34D] leading-snug break-words">
                                            {inv.emailDeliveryError}
                                          </p>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Modal: Criar Novo Tenant + Gestor Inicial */}
      {isCreateOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Criar Novo Tenant"
          className="fixed inset-0 z-50 bg-black/35 dark:bg-black/65 flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="w-full max-w-xl bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden"
          >
            <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Novo Tenant e Usuário Gestor
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                aria-label="Fechar modal de novo tenant"
                className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto">
              {createError && (
                <div className="px-3 py-2 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/50 text-[#B91C1C] dark:text-[#FCA5A5] text-[12px] rounded-[2px]">
                  {createError}
                </div>
              )}

              <div className="space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280] dark:text-[#94A3B8]">
                  1. Identificação e Regras do Tenant
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="tenant-name"
                      className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                    >
                      Nome do Tenant *
                    </label>
                    <input
                      id="tenant-name"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setName(val);
                        if (!slugEdited) setSlug(slugifyTenantName(val));
                      }}
                      placeholder="Ex.: Acme Compliance"
                      className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tenant-slug"
                      className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                    >
                      Identificador (Slug)
                    </label>
                    <input
                      id="tenant-slug"
                      type="text"
                      value={slug}
                      onChange={(e) => {
                        setSlug(e.target.value);
                        setSlugEdited(true);
                      }}
                      placeholder="acme-compliance"
                      className="w-full px-3 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="tenant-expires"
                      className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                    >
                      Desativar no dia (Contrato)
                    </label>
                    <DateInputBR
                      id="tenant-expires"
                      ariaLabel="Desativar no dia (Contrato)"
                      value={expiresAt}
                      onChange={(val) => setExpiresAt(val)}
                      className="w-full px-2.5 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tenant-max-op"
                      className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                    >
                      Máx. usuários operação *
                    </label>
                    <input
                      id="tenant-max-op"
                      type="number"
                      min={1}
                      value={maxOp}
                      onChange={(e) => setMaxOp(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tenant-max-view"
                      className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                    >
                      Máx. usuários visualização *
                    </label>
                    <input
                      id="tenant-max-view"
                      type="number"
                      min={0}
                      value={maxView}
                      onChange={(e) => setMaxView(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-[#E4E6EB] dark:border-[#252C38] pt-3 space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280] dark:text-[#94A3B8]">
                  2. Usuário Gestor Inicial do Tenant
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="tenant-gestor-name"
                      className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                    >
                      Nome do Gestor *
                    </label>
                    <input
                      id="tenant-gestor-name"
                      type="text"
                      value={gestorName}
                      onChange={(e) => setGestorName(e.target.value)}
                      placeholder="Ex.: Marcos Silva"
                      className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tenant-gestor-email"
                      className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                    >
                      E-mail do Gestor *
                    </label>
                    <input
                      id="tenant-gestor-email"
                      type="email"
                      value={gestorEmail}
                      onChange={(e) => setGestorEmail(e.target.value)}
                      placeholder="marcos@acme.com.br"
                      className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="tenant-gestor-title"
                    className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                  >
                    Cargo / Função
                  </label>
                  <input
                    id="tenant-gestor-title"
                    type="text"
                    value={gestorTitle}
                    onChange={(e) => setGestorTitle(e.target.value)}
                    className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                  />
                </div>
              </div>
            </div>

            <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-60 rounded-[2px] cursor-pointer"
              >
                {isSubmitting ? 'Criando e enviando convite...' : 'Criar Tenant e Enviar Convite'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Editar Regras do Tenant */}
      {editingTenant && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Editar Regras de ${editingTenant.name}`}
          className="fixed inset-0 z-50 bg-black/35 dark:bg-black/65 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveRules}
            className="w-full max-w-md bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden"
          >
            <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Regras do Tenant · {editingTenant.name}
              </h2>
              <button
                type="button"
                onClick={() => setEditingTenant(null)}
                aria-label="Fechar modal de regras"
                className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {editError && (
                <div className="px-3 py-2 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/50 text-[#B91C1C] dark:text-[#FCA5A5] text-[12px] rounded-[2px]">
                  {editError}
                </div>
              )}

              <div>
                <label
                  htmlFor="edit-tenant-name"
                  className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                >
                  Nome do Tenant
                </label>
                <input
                  id="edit-tenant-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-tenant-expires"
                  className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                >
                  Desativar no dia (Vencimento de contrato)
                </label>
                <DateInputBR
                  id="edit-tenant-expires"
                  ariaLabel="Desativar no dia (Vencimento de contrato)"
                  value={editExpiresAt}
                  onChange={(val) => setEditExpiresAt(val)}
                  className="w-full px-2.5 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="edit-tenant-max-op"
                    className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                  >
                    Máx. operação
                  </label>
                  <input
                    id="edit-tenant-max-op"
                    type="number"
                    min={1}
                    value={editMaxOp}
                    onChange={(e) => setEditMaxOp(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-tenant-max-view"
                    className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                  >
                    Máx. visualização
                  </label>
                  <input
                    id="edit-tenant-max-view"
                    type="number"
                    min={0}
                    value={editMaxView}
                    onChange={(e) => setEditMaxView(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-[12px] text-[#374151] dark:text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editDisabled}
                  onChange={(e) => setEditDisabled(e.target.checked)}
                />
                <span>Desativar tenant manualmente</span>
              </label>
            </div>

            <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTenant(null)}
                className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] rounded-[2px] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] cursor-pointer"
              >
                Salvar Regras
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Cadastrar Gestor em Tenant existente */}
      {gestorModalTenant && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Cadastrar Gestor em ${gestorModalTenant.name}`}
          className="fixed inset-0 z-50 bg-black/35 dark:bg-black/65 flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => void handleRegisterGestor(e)}
            className="w-full max-w-md bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden"
          >
            <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Cadastrar Gestor · {gestorModalTenant.name}
              </h2>
              <button
                type="button"
                onClick={() => setGestorModalTenant(null)}
                aria-label="Fechar modal de cadastro de gestor"
                className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {gestorError && (
                <div className="px-3 py-2 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/50 text-[#B91C1C] dark:text-[#FCA5A5] text-[12px] rounded-[2px]">
                  {gestorError}
                </div>
              )}
              <div>
                <label
                  htmlFor="add-gestor-name"
                  className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                >
                  Nome completo *
                </label>
                <input
                  id="add-gestor-name"
                  type="text"
                  value={newGestorName}
                  onChange={(e) => setNewGestorName(e.target.value)}
                  placeholder="Ex.: Juliana Costa"
                  className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
                />
              </div>
              <div>
                <label
                  htmlFor="add-gestor-email"
                  className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                >
                  E-mail corporativo *
                </label>
                <input
                  id="add-gestor-email"
                  type="email"
                  value={newGestorEmail}
                  onChange={(e) => setNewGestorEmail(e.target.value)}
                  placeholder="juliana@empresa.com.br"
                  className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
                />
              </div>
              <div>
                <label
                  htmlFor="add-gestor-title"
                  className="block text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] mb-1"
                >
                  Cargo / Função
                </label>
                <input
                  id="add-gestor-title"
                  type="text"
                  value={newGestorTitle}
                  onChange={(e) => setNewGestorTitle(e.target.value)}
                  className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
                />
              </div>
            </div>

            <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGestorModalTenant(null)}
                className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] rounded-[2px] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-60 rounded-[2px] cursor-pointer"
              >
                {isSubmitting ? 'Enviando convite...' : 'Cadastrar e Enviar Convite'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Confirmar exclusão de Tenant */}
      {deletingTenant && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Excluir Tenant"
          className="fixed inset-0 z-50 bg-black/35 dark:bg-black/65 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
            <div className="px-4 py-3 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border-b border-[#FECACA] dark:border-[#B91C1C]/50 flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
                Excluir Tenant · {deletingTenant.name}
              </h2>
              <button
                type="button"
                onClick={() => setDeletingTenant(null)}
                className="p-1 text-[#991B1B] dark:text-[#FCA5A5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 text-[13px] text-[#374151] dark:text-[#CBD5E1] space-y-2">
              <p>
                Esta ação remove permanentemente o tenant <strong>{deletingTenant.name}</strong> e todos os seus usuários, equipes, projetos, cronogramas e históricos no Firestore.
              </p>
            </div>
            <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingTenant(null)}
                className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] rounded-[2px] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleConfirmDeleteTenant()}
                className="px-3 py-1.5 text-[12px] font-medium bg-[#DC2626] text-white hover:bg-[#B91C1C] disabled:opacity-60 rounded-[2px] cursor-pointer"
              >
                {isSubmitting ? 'Excluindo...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirmar Zerar Banco de Dados */}
      {confirmPurgeAll && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Zerar Banco de Dados"
          className="fixed inset-0 z-50 bg-black/35 dark:bg-black/65 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
            <div className="px-4 py-3 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border-b border-[#FECACA] dark:border-[#B91C1C]/50 flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
                Zerar Banco de Dados
              </h2>
              <button
                type="button"
                onClick={() => setConfirmPurgeAll(false)}
                className="p-1 text-[#991B1B] dark:text-[#FCA5A5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 text-[13px] text-[#374151] dark:text-[#CBD5E1] space-y-2">
              <p>
                Todos os tenants, usuários convidados, equipes, projetos e tarefas serão excluídos permanentemente do Firestore, mantendo apenas a sua conta SuperAdmin.
              </p>
            </div>
            <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPurgeAll(false)}
                className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] rounded-[2px] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleConfirmPurgeAll()}
                className="px-3 py-1.5 text-[12px] font-medium bg-[#DC2626] text-white hover:bg-[#B91C1C] disabled:opacity-60 rounded-[2px] cursor-pointer"
              >
                {isSubmitting ? 'Zerando...' : 'Zerar Tudo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
