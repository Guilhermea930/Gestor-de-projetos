import { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  Pencil,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import type { Role, Tenant, User } from '../types/pm';
import type { TenantInviteRecord } from '../firebase/workspaceService';
import { buildInviteAccessLink, buildMailtoInviteHref } from '../firebase/workspaceService';
import { isPrivateDevOrigin, resolvePublicInviteOrigin } from '../domain/inviteLink';
import { ROLE_METADATA } from '../domain/permissions';
import {
  canChangeTenantUserRole,
  canChangeTenantUserStatus,
  canCreateTenantUser,
  getTenantSeatUsage,
  getUserSeatCategory,
} from '../domain/tenants';
import { RoleShieldBadge } from './RoleShieldBadge';

export interface InviteActionOutcome {
  ok: boolean;
  emailSent?: boolean;
  error?: string;
  warning?: string;
}

export interface UserManagementOutcome {
  ok: boolean;
  error?: string;
  message?: string;
}

interface TenantUsersViewProps {
  tenant: Tenant;
  users: User[];
  invites?: TenantInviteRecord[];
  currentUserId?: string;
  actorRole?: Role;
  referenceDateISO: string;
  onInviteUser: (data: {
    name: string;
    email: string;
    title: string;
    role: Role;
  }) => Promise<InviteActionOutcome>;
  onResendInvite?: (
    invite: TenantInviteRecord
  ) => Promise<InviteActionOutcome>;
  onToggleUserStatus?: (
    user: User,
    nextActive: boolean
  ) => Promise<UserManagementOutcome>;
  onChangeUserRole?: (
    user: User,
    nextRole: Exclude<Role, 'superadmin'>
  ) => Promise<UserManagementOutcome>;
  onChangeUserTitle?: (
    user: User,
    nextTitle: string
  ) => Promise<UserManagementOutcome>;
  onResetUserBindings?: () => Promise<{
    ok: boolean;
    count?: number;
    error?: string;
  }>;
  onOpenDailyDigest?: () => void;
}

export function TenantUsersView({
  tenant,
  users,
  invites = [],
  currentUserId,
  actorRole = 'gestor',
  referenceDateISO,
  onInviteUser,
  onResendInvite,
  onToggleUserStatus,
  onChangeUserRole,
  onChangeUserTitle,
  onResetUserBindings,
  onOpenDailyDigest,
}: TenantUsersViewProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('');
  const [role, setRole] = useState<Role>('operador');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [editingTitleUserId, setEditingTitleUserId] = useState<string | null>(null);
  const [editingTitleDraft, setEditingTitleDraft] = useState('');
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [isResettingBindings, setIsResettingBindings] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [formWarning, setFormWarning] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [rosterFeedback, setRosterFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const usage = getTenantSeatUsage(tenant, users);
  const preCheck = canCreateTenantUser({
    tenant,
    users,
    targetRole: role,
    email: email || 'check@example.com',
    name: name || 'Check',
    referenceDateISO,
  });

  const selectedCategory = getUserSeatCategory(role);
  const quotaReachedForRole =
    (selectedCategory === 'operation' && usage.operationRemaining <= 0) ||
    (selectedCategory === 'viewer' && usage.viewerRemaining <= 0);

  const inviteByProfileId = new Map(
    invites.filter((i) => i.tenantId === tenant.id).map((i) => [i.profileId, i])
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormWarning('');
    setSuccessMsg('');
    setIsSubmitting(true);

    try {
      const res = await onInviteUser({
        name,
        email,
        title,
        role,
      });
      if (!res.ok) {
        setFormError(res.error || 'Não foi possível criar o convite.');
        return;
      }

      if (res.emailSent) {
        setSuccessMsg(
          `Convite registrado e e-mail enviado para ${email.trim().toLowerCase()} (${ROLE_METADATA[role].label}).`
        );
      } else {
        setFormWarning(
          res.warning ||
            'Usuário cadastrado no tenant, mas o e-mail automático não pôde ser enviado. Use "Reenviar" ou copie o link de acesso abaixo.'
        );
      }
      setName('');
      setEmail('');
      setTitle('');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResend = async (inv: TenantInviteRecord) => {
    if (!onResendInvite) return;
    setFormError('');
    setFormWarning('');
    setSuccessMsg('');
    setResendingId(inv.id);
    try {
      const res = await onResendInvite(inv);
      if (res.ok && res.emailSent) {
        setSuccessMsg(`E-mail de convite reenviado para ${inv.email}.`);
      } else {
        setFormWarning(
          res.warning || res.error || 'Não foi possível reenviar o e-mail de convite.'
        );
      }
    } finally {
      setResendingId(null);
    }
  };

  const handleToggleStatus = async (targetUser: User, nextActive: boolean) => {
    if (!onToggleUserStatus) return;
    setRosterFeedback(null);
    setUpdatingUserId(targetUser.id);
    try {
      const res = await onToggleUserStatus(targetUser, nextActive);
      if (!res.ok) {
        setRosterFeedback({
          kind: 'error',
          text: res.error || 'Não foi possível atualizar o status do usuário.',
        });
        return;
      }
      if (res.message) {
        setRosterFeedback({ kind: 'success', text: res.message });
      }
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleRoleChange = async (
    targetUser: User,
    nextRole: Exclude<Role, 'superadmin'>
  ) => {
    if (!onChangeUserRole || nextRole === targetUser.role) return;
    setRosterFeedback(null);
    setUpdatingUserId(targetUser.id);
    try {
      const res = await onChangeUserRole(targetUser, nextRole);
      if (!res.ok) {
        setRosterFeedback({
          kind: 'error',
          text: res.error || 'Não foi possível alterar o tipo do usuário.',
        });
        return;
      }
      if (res.message) {
        setRosterFeedback({ kind: 'success', text: res.message });
      }
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleStartEditTitle = (targetUser: User) => {
    setRosterFeedback(null);
    setEditingTitleUserId(targetUser.id);
    setEditingTitleDraft(targetUser.title || '');
  };

  const handleCancelEditTitle = () => {
    setEditingTitleUserId(null);
    setEditingTitleDraft('');
  };

  const handleSaveTitle = async (targetUser: User) => {
    if (!onChangeUserTitle) return;
    const trimmed = editingTitleDraft.trim();
    if (!trimmed) {
      setRosterFeedback({
        kind: 'error',
        text: 'Informe o cargo ou função do colaborador.',
      });
      return;
    }
    if (trimmed === targetUser.title.trim()) {
      handleCancelEditTitle();
      return;
    }
    setRosterFeedback(null);
    setUpdatingUserId(targetUser.id);
    try {
      const res = await onChangeUserTitle(targetUser, trimmed);
      if (!res.ok) {
        setRosterFeedback({
          kind: 'error',
          text: res.error || 'Não foi possível atualizar a função do colaborador.',
        });
        return;
      }
      handleCancelEditTitle();
      if (res.message) {
        setRosterFeedback({ kind: 'success', text: res.message });
      }
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleCopyInviteLink = async (userId: string, userEmail: string) => {
    const link = buildInviteAccessLink(userEmail, tenant.id, tenant.name);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(userId);
      setTimeout(() => setCopiedId((prev) => (prev === userId ? null : prev)), 2500);
    } catch {
      setFormWarning(`Link de acesso direto: ${link}`);
    }
  };

  const handleResetBindings = async () => {
    if (!onResetUserBindings) return;
    setFormError('');
    setFormWarning('');
    setSuccessMsg('');
    setIsResettingBindings(true);
    try {
      const res = await onResetUserBindings();
      setConfirmingReset(false);
      if (!res.ok) {
        setFormError(res.error || 'Não foi possível resetar os acessos.');
        return;
      }
      setSuccessMsg(
        res.count && res.count > 0
          ? `${res.count} vínculo(s) de usuário convidado(s) resetado(s). Projetos, listas e tarefas foram mantidos intactos; cada usuário só precisa entrar novamente.`
          : 'Os vínculos dos usuários convidados já estão prontos para novo login. Projetos e tarefas foram preservados.'
      );
    } finally {
      setIsResettingBindings(false);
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
      data-testid="tenant-users-view"
      className="w-full p-4 sm:p-6 space-y-5"
    >
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex-1 min-w-0 max-w-4xl">
          <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
            Ambiente Isolado · {tenant.name}
          </div>
          <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#111827] dark:text-[#F1F5F9] leading-snug mt-0.5">
            Usuários e Convites do Tenant
          </h1>
          <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
            Convide membros, ajuste perfis de acesso e inative ou reative usuários respeitando os limites contratuais. A inativação repõe imediatamente uma vaga na cota.
          </p>
        </div>
        {onOpenDailyDigest && (
          <button
            type="button"
            data-testid="open-daily-digest-from-users"
            onClick={onOpenDailyDigest}
            className="h-8 px-3 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
            <span>Relatório diário por e-mail</span>
          </button>
        )}
      </div>

      {showDevOriginNotice && (
        <div
          data-testid="invite-dev-origin-notice"
          className="px-3.5 py-2.5 bg-[#EFF6FF] dark:bg-[#172554]/55 border border-[#BFDBFE] dark:border-[#1D4ED8]/50 text-[#1E3A8A] dark:text-[#BFDBFE] text-[12px] rounded-[2px] flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#2563EB] dark:text-[#60A5FA]" />
          <div>
            {isLocalhostOrigin ? (
              <span>
                Você está em ambiente local (<code className="font-mono">{currentOrigin}</code>). Links locais funcionam apenas na sua máquina; para convidar colegas, acesse e compartilhe pela URL publicada do app.
              </span>
            ) : (
              <span>
                Você está no preview privado de edição. Para evitar erro 404 ou tela do Google na máquina dos colegas, os links de convite gerados já apontam para a URL compartilhada ({' '}
                <code className="font-mono">{resolvedShareOrigin}</code>). Publique as alterações em <strong>Share</strong> antes de enviar.
              </span>
            )}
          </div>
        </div>
      )}

      {/* Regras e Cotas do Tenant */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] p-3.5 rounded-[2px]">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
            <span>Usuários de Operação</span>
            <span className="font-mono tabular-nums text-[#111827] dark:text-[#F1F5F9]">
              {usage.operationUsed}/{usage.operationMax}
            </span>
          </div>
          <div className="mt-2 h-1.5 bg-[#E5E7EB] dark:bg-[#2B3240] rounded-[1px] overflow-hidden">
            <div
              className={`h-full ${
                usage.operationRemaining === 0 ? 'bg-[#DC2626]' : 'bg-[#2563EB]'
              }`}
              style={{
                width: `${Math.min(
                  100,
                  Math.round((usage.operationUsed / Math.max(1, usage.operationMax)) * 100)
                )}%`,
              }}
            />
          </div>
          <div className="mt-1.5 text-[11px] text-[#4B5563] dark:text-[#94A3B8]">
            Inclui Gestor, Operador e Assistente ·{' '}
            <strong data-testid="op-remaining-count">{usage.operationRemaining}</strong>{' '}
            vaga(s) restante(s)
          </div>
        </div>

        <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] p-3.5 rounded-[2px]">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
            <span>Usuários de Visualização</span>
            <span className="font-mono tabular-nums text-[#111827] dark:text-[#F1F5F9]">
              {usage.viewerUsed}/{usage.viewerMax}
            </span>
          </div>
          <div className="mt-2 h-1.5 bg-[#E5E7EB] dark:bg-[#2B3240] rounded-[1px] overflow-hidden">
            <div
              className={`h-full ${
                usage.viewerRemaining === 0 ? 'bg-[#DC2626]' : 'bg-[#0D9488]'
              }`}
              style={{
                width: `${
                  usage.viewerMax === 0
                    ? 100
                    : Math.min(100, Math.round((usage.viewerUsed / usage.viewerMax) * 100))
                }%`,
              }}
            />
          </div>
          <div className="mt-1.5 text-[11px] text-[#4B5563] dark:text-[#94A3B8]">
            Perfil Visualizador (somente leitura) ·{' '}
            <strong data-testid="viewer-remaining-count">{usage.viewerRemaining}</strong>{' '}
            vaga(s) restante(s)
          </div>
        </div>

        <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] p-3.5 rounded-[2px]">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
            <Calendar className="w-3.5 h-3.5" />
            <span>Vigência do Contrato</span>
          </div>
          <div className="mt-1.5 text-[14px] font-mono font-semibold text-[#111827] dark:text-[#F1F5F9] tabular-nums">
            {tenant.expiresAt ? `Desativação em ${tenant.expiresAt}` : 'Sem expiração'}
          </div>
          <div className="mt-1 text-[11px] text-[#6B7280] dark:text-[#94A3B8] flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-[#16A34A] dark:text-[#4ADE80]" />
            <span>
              {usage.inactiveCount > 0
                ? `${usage.inactiveCount} inativo(s) · vagas repostas`
                : 'Regras gerenciadas pelo SuperAdmin'}
            </span>
          </div>
        </div>
      </div>

      {/* Formulário de Convite */}
      <form
        data-testid="invite-user-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] flex items-center gap-1.5">
            <UserPlus className="w-4 h-4 text-[#4B5563] dark:text-[#94A3B8]" />
            <span>Convidar Novo Usuário</span>
          </h2>
          {quotaReachedForRole && (
            <span className="text-[11px] font-medium text-[#DC2626] dark:text-[#F87171]">
              Limite atingido para {selectedCategory === 'operation' ? 'Operação' : 'Visualização'}
            </span>
          )}
        </div>

        {formError && (
          <div
            data-testid="invite-error-msg"
            className="px-3 py-2 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/50 text-[#B91C1C] dark:text-[#FCA5A5] text-[12px] rounded-[2px]"
          >
            {formError}
          </div>
        )}

        {formWarning && (
          <div
            data-testid="invite-warning-msg"
            className="px-3 py-2 bg-[#FFFBEB] dark:bg-[#451A03]/50 border border-[#FDE68A] dark:border-[#B45309]/50 text-[#92400E] dark:text-[#FCD34D] text-[12px] rounded-[2px] flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{formWarning}</span>
          </div>
        )}

        {successMsg && (
          <div
            data-testid="invite-success-msg"
            className="px-3 py-2 bg-[#F0FDF4] dark:bg-[#052E16]/55 border border-[#BBF7D0] dark:border-[#15803D]/50 text-[#15803D] dark:text-[#86EFAC] text-[12px] rounded-[2px] flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label
              htmlFor="invite-name"
              className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
            >
              Nome completo *
            </label>
            <input
              id="invite-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Ana Paula Souza"
              className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>

          <div>
            <label
              htmlFor="invite-email"
              className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
            >
              E-mail *
            </label>
            <input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ana@empresa.com.br"
              className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>

          <div>
            <label
              htmlFor="invite-title"
              className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
            >
              Cargo / Função
            </label>
            <input
              id="invite-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Analista de Riscos"
              className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
          </div>

          <div>
            <label
              htmlFor="invite-role"
              className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
            >
              Perfil de acesso *
            </label>
            <select
              id="invite-role"
              value={role}
              onChange={(e) => {
                setRole(e.target.value as Role);
                setFormError('');
              }}
              className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            >
              <option value="operador">Operador (Cota: Operação)</option>
              <option value="assistente">Assistente (Cota: Operação)</option>
              <option value="gestor">Gestor (Cota: Operação)</option>
              <option value="visualizador">Visualizador (Cota: Visualização)</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1 flex-wrap">
          <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
            {!preCheck.allowed && quotaReachedForRole
              ? preCheck.reason
              : 'Ao enviar, o sistema dispara o link de acesso por e-mail e registra a confirmação de entrega.'}
          </p>
          <button
            type="submit"
            disabled={isSubmitting}
            data-testid="submit-invite-btn"
            className="px-3.5 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-60 rounded-[2px] flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{isSubmitting ? 'Enviando e-mail...' : 'Enviar Convite'}</span>
          </button>
        </div>
      </form>

      {rosterFeedback && (
        <div
          data-testid="roster-feedback-banner"
          className={`px-3.5 py-2.5 border rounded-[2px] text-[12px] flex items-center gap-2 ${
            rosterFeedback.kind === 'success'
              ? 'bg-[#F0FDF4] dark:bg-[#052E16]/55 border-[#BBF7D0] dark:border-[#15803D]/50 text-[#15803D] dark:text-[#86EFAC]'
              : 'bg-[#FEF2F2] dark:bg-[#450A0A]/55 border-[#FECACA] dark:border-[#B91C1C]/50 text-[#B91C1C] dark:text-[#FCA5A5]'
          }`}
        >
          {rosterFeedback.kind === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{rosterFeedback.text}</span>
        </div>
      )}

      {/* Tabela de Usuários do Tenant */}
      <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
        <div className="px-4 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              Usuários Vinculados ({users.length})
            </h2>
            {usage.inactiveCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#F3F4F6] dark:bg-[#1E2430] text-[#4B5563] dark:text-[#94A3B8] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]">
                {usage.inactiveCount} inativo(s)
              </span>
            )}
          </div>
          {onResetUserBindings && users.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap">
              {confirmingReset ? (
                <>
                  <span className="text-[11px] text-[#92400E] dark:text-[#FCD34D]">
                    Resetar vínculos de login dos convidados (mantém projetos e tarefas)?
                  </span>
                  <button
                    type="button"
                    disabled={isResettingBindings}
                    onClick={() => void handleResetBindings()}
                    className="px-2.5 py-1 text-[11px] font-medium bg-[#B91C1C] text-white hover:bg-[#991B1B] disabled:opacity-60 rounded-[2px] cursor-pointer"
                  >
                    {isResettingBindings ? 'Resetando...' : 'Confirmar reset'}
                  </button>
                  <button
                    type="button"
                    disabled={isResettingBindings}
                    onClick={() => setConfirmingReset(false)}
                    className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingReset(true)}
                  className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
                  title="Desvincula UIDs antigos para que os usuários façam login limpo sem perder tarefas ou projetos"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Resetar acessos dos convidados</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12px] min-w-[860px]">
            <thead>
              <tr className="border-b border-[#E5E7EB] dark:border-[#252C38] bg-[#FAFAFA] dark:bg-[#1A1F28] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                <th className="px-4 py-2">Usuário</th>
                <th className="px-4 py-2">E-mail</th>
                <th className="px-4 py-2">Cargo / Função</th>
                <th className="px-4 py-2">Perfil</th>
                <th className="px-4 py-2">Cota</th>
                <th className="px-4 py-2">Situação / Envio</th>
                <th className="px-4 py-2 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
              {users.map((u) => {
                const cat = getUserSeatCategory(u.role);
                const inv = inviteByProfileId.get(u.id);
                const isInactive = u.status === 'inativo' || inv?.status === 'inativo';
                const isPendingInvite =
                  !isInactive && (u.status === 'convidado' || inv?.status === 'pendente');
                const emailStatus = inv?.emailDeliveryStatus ?? 'pendente';
                const isBusy = updatingUserId === u.id;

                const statusValidation = canChangeTenantUserStatus({
                  tenant,
                  users,
                  targetUser: u,
                  nextActive: isInactive,
                  actorUserId: currentUserId,
                  actorRole,
                  referenceDateISO,
                });

                const isSelfGestorProtected =
                  actorRole !== 'superadmin' &&
                  Boolean(currentUserId && u.id === currentUserId) &&
                  u.role === 'gestor';

                return (
                  <tr
                    key={u.id}
                    data-testid={`tenant-user-row-${u.id}`}
                    className={isInactive ? 'bg-[#FAFAFA] dark:bg-[#1A1F28] text-[#6B7280] dark:text-[#94A3B8]' : 'hover:bg-[#F9FAFB] dark:hover:bg-[#202632]'}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <RoleShieldBadge role={u.role} size="sm" tone="light" />
                        <span className="w-6 h-6 bg-[#E5E7EB] dark:bg-[#2B3240] text-[#111827] dark:text-[#F1F5F9] text-[10px] font-semibold flex items-center justify-center rounded-[2px] shrink-0">
                          {u.initials}
                        </span>
                        <div className="min-w-0">
                          <div
                            className={`font-medium ${
                              isInactive ? 'text-[#6B7280] dark:text-[#94A3B8] line-through' : 'text-[#111827] dark:text-[#F1F5F9]'
                            }`}
                          >
                            {u.name}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-[#4B5563] dark:text-[#94A3B8]">
                      {u.email || inv?.email || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-[12px] text-[#374151] dark:text-[#CBD5E1]">
                      {onChangeUserTitle && editingTitleUserId === u.id ? (
                        <div className="flex items-center gap-1 min-w-[180px]">
                          <input
                            type="text"
                            autoFocus
                            maxLength={120}
                            disabled={isBusy}
                            data-testid={`user-title-input-${u.id}`}
                            aria-label={`Função de ${u.name}`}
                            value={editingTitleDraft}
                            onChange={(e) => setEditingTitleDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleSaveTitle(u);
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                handleCancelEditTitle();
                              }
                            }}
                            placeholder="Ex.: Analista de Riscos"
                            className="flex-1 min-w-0 px-2 py-1 text-[11px] border border-[#2563EB] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] rounded-[2px] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={isBusy || !editingTitleDraft.trim()}
                            data-testid={`save-user-title-${u.id}`}
                            aria-label={`Salvar função de ${u.name}`}
                            title="Salvar função"
                            onClick={() => void handleSaveTitle(u)}
                            className="p-1 bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-50 rounded-[2px] cursor-pointer shrink-0"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Cancelar edição da função de ${u.name}`}
                            title="Cancelar"
                            onClick={handleCancelEditTitle}
                            className="p-1 border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer shrink-0"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`truncate max-w-[200px] ${
                              u.title ? 'text-[#374151] dark:text-[#CBD5E1]' : 'text-[#9CA3AF] dark:text-[#64748B] italic'
                            }`}
                          >
                            {u.title || 'Sem função'}
                          </span>
                          {onChangeUserTitle && (
                            <button
                              type="button"
                              disabled={isBusy}
                              data-testid={`edit-user-title-${u.id}`}
                              aria-label={`Editar função de ${u.name}`}
                              title="Editar cargo / função"
                              onClick={() => handleStartEditTitle(u)}
                              className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer shrink-0 disabled:opacity-50"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-[#111827] dark:text-[#F1F5F9]">
                      {onChangeUserRole ? (
                        <select
                          aria-label={`Alterar perfil de ${u.name}`}
                          data-testid={`user-role-select-${u.id}`}
                          value={u.role}
                          disabled={isBusy || isSelfGestorProtected}
                          title={
                            isSelfGestorProtected
                              ? 'Você não pode alterar seu próprio perfil de Gestor'
                              : 'Alterar tipo de usuário'
                          }
                          onChange={(e) =>
                            void handleRoleChange(
                              u,
                              e.target.value as Exclude<Role, 'superadmin'>
                            )
                          }
                          className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA] disabled:opacity-60 cursor-pointer"
                        >
                          {(['gestor', 'operador', 'assistente', 'visualizador'] as const).map(
                            (r) => {
                              const roleCheck = canChangeTenantUserRole({
                                tenant,
                                users,
                                targetUser: u,
                                nextRole: r,
                                actorUserId: currentUserId,
                                actorRole,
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
                            }
                          )}
                        </select>
                      ) : (
                        ROLE_METADATA[u.role].label
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="px-1.5 py-0.5 text-[10px] font-medium border border-[#E5E7EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] text-[#374151] dark:text-[#CBD5E1] rounded-[2px] whitespace-nowrap">
                        {cat === 'operation' ? 'Operação' : 'Visualização'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-medium border rounded-[2px] whitespace-nowrap ${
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
                              ? 'Aguardando aceite'
                              : 'Ativo'}
                        </span>
                        {isInactive && (
                          <span className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                            Licença reposta na cota
                          </span>
                        )}
                        {isPendingInvite && inv && (
                          <>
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
                                ? `E-mail enviado${inv.emailSentAt ? ` (${inv.emailSentAt})` : ''}`
                                : emailStatus === 'falha'
                                  ? 'Falha no envio do e-mail'
                                  : 'Envio pendente'}
                            </span>
                            {emailStatus === 'falha' && inv.emailDeliveryError && (
                              <span className="text-[10px] text-[#92400E] dark:text-[#FCD34D] leading-snug max-w-[260px] break-words">
                                {inv.emailDeliveryError}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                        {isPendingInvite && inv && (
                          <>
                            {onResendInvite && (
                              <button
                                type="button"
                                disabled={resendingId === inv.id || isBusy}
                                onClick={() => void handleResend(inv)}
                                className="px-2 py-1 text-[10px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] disabled:opacity-60 rounded-[2px] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>{resendingId === inv.id ? 'Enviando...' : 'Reenviar'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleCopyInviteLink(u.id, u.email || inv.email)}
                              className="px-2 py-1 text-[10px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              <span>{copiedId === u.id ? 'Copiado!' : 'Copiar link'}</span>
                            </button>
                            <a
                              href={buildMailtoInviteHref(
                                u.email || inv.email,
                                tenant.id,
                                tenant.name
                              )}
                              className="px-2 py-1 text-[10px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] inline-flex items-center gap-1 whitespace-nowrap"
                              title="Enviar pelo seu aplicativo de e-mail"
                            >
                              <Mail className="w-3 h-3" />
                              <span>E-mail</span>
                            </a>
                          </>
                        )}

                        {onToggleUserStatus && (
                          <button
                            type="button"
                            data-testid={`toggle-user-status-${u.id}`}
                            disabled={isBusy || !statusValidation.allowed}
                            title={
                              !statusValidation.allowed
                                ? statusValidation.reason
                                : isInactive
                                  ? 'Reativar usuário (consome 1 vaga da cota)'
                                  : 'Inativar usuário (repõe 1 vaga na cota)'
                            }
                            onClick={() => void handleToggleStatus(u, isInactive)}
                            className={`px-2 py-1 text-[10px] font-medium border rounded-[2px] inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50 cursor-pointer ${
                              isInactive
                                ? 'border-[#BBF7D0] dark:border-[#15803D]/50 bg-[#F0FDF4] dark:bg-[#052E16]/55 text-[#15803D] dark:text-[#86EFAC] hover:bg-[#DCFCE7]'
                                : 'border-[#FECACA] dark:border-[#B91C1C]/50 bg-white dark:bg-[#161B22] text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/45'
                            }`}
                          >
                            {isInactive ? (
                              <>
                                <UserCheck className="w-3 h-3" />
                                <span>{isBusy ? 'Ativando...' : 'Reativar'}</span>
                              </>
                            ) : (
                              <>
                                <UserMinus className="w-3 h-3" />
                                <span>{isBusy ? 'Inativando...' : 'Inativar'}</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
