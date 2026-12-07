import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Mail,
  Send,
  Users,
  X,
} from 'lucide-react';
import type {
  DailyDigestConfig,
  DailyDigestDispatchLog,
  Project,
  TaskList,
  Team,
  Tenant,
  User,
  WorkItem,
} from '../types/pm';
import {
  buildUserDigestTasks,
  createDefaultDigestConfig,
  DEFAULT_DIGEST_SEND_TIME,
  DEFAULT_DIGEST_TIMEZONE,
  formatDateBR,
  isValidSendTime,
  renderDailyDigestEmail,
  summarizeDigestTasks,
} from '../domain/dailyDigest';
import { canBeAssignedToTask } from '../domain/permissions';
import type { DigestProviderStatus } from '../services/digestClient';

interface DailyDigestModalProps {
  isOpen: boolean;
  initialTab?: 'meu' | 'equipe';
  onClose: () => void;
  tenant: Tenant;
  currentUser: User;
  canManageTeamDigests: boolean;
  tenantUsers: User[];
  items: WorkItem[];
  projectsById: Record<string, Project>;
  listsById: Record<string, TaskList>;
  teamsById: Record<string, Team>;
  digestConfigs: Record<string, DailyDigestConfig>;
  digestLogs: DailyDigestDispatchLog[];
  providerStatus: DigestProviderStatus;
  referenceDateISO: string;
  onSaveConfig: (cfg: DailyDigestConfig) => Promise<void>;
  onSendNow: (
    targetUser: User,
    cfg: DailyDigestConfig
  ) => Promise<{
    ok: boolean;
    status: string;
    taskCount: number;
    error?: string | null;
  }>;
  onEnableAllMembers?: (sendTime: string) => Promise<void>;
  onSendAllDueNow?: () => Promise<{ attempted: number; sent: number; providerMissing?: boolean }>;
}

function getStatusBadge(status: DailyDigestConfig['lastStatus']) {
  if (status === 'enviado') {
    return {
      label: 'Enviado',
      cls: 'bg-[#F0FDF4] dark:bg-[#052E16]/55 text-[#15803D] dark:text-[#86EFAC] border-[#BBF7D0] dark:border-[#15803D]/50',
    };
  }
  if (status === 'falha') {
    return {
      label: 'Falha no envio',
      cls: 'bg-[#FEF2F2] dark:bg-[#450A0A]/55 text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#B91C1C]/50',
    };
  }
  if (status === 'sem_provedor') {
    return {
      label: 'SMTP não configurado',
      cls: 'bg-[#FFFBEB] dark:bg-[#451A03]/50 text-[#B45309] dark:text-[#FCD34D] border-[#FDE68A] dark:border-[#B45309]/50',
    };
  }
  return {
    label: 'Aguardando horário',
    cls: 'bg-[#F3F4F6] dark:bg-[#1E2430] text-[#4B5563] dark:text-[#94A3B8] border-[#D1D5DB] dark:border-[#303847]',
  };
}

function getUrgencyBadgeClasses(urgency: string): string {
  if (urgency === 'overdue') {
    return 'bg-[#FEF2F2] dark:bg-[#450A0A]/55 text-[#B91C1C] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#B91C1C]/50';
  }
  if (urgency === 'today') {
    return 'bg-[#FFFBEB] dark:bg-[#451A03]/50 text-[#B45309] dark:text-[#FCD34D] border-[#FDE68A] dark:border-[#B45309]/50';
  }
  if (urgency === 'soon') {
    return 'bg-[#EFF6FF] dark:bg-[#172554]/55 text-[#1D4ED8] dark:text-[#93C5FD] border-[#BFDBFE] dark:border-[#1D4ED8]/50';
  }
  return 'bg-[#F3F4F6] dark:bg-[#1E2430] text-[#4B5563] dark:text-[#94A3B8] border-[#D1D5DB] dark:border-[#303847]';
}

export function DailyDigestModal({
  isOpen,
  initialTab = 'meu',
  onClose,
  tenant,
  currentUser,
  canManageTeamDigests,
  tenantUsers,
  items,
  projectsById,
  listsById,
  teamsById,
  digestConfigs,
  digestLogs,
  providerStatus,
  referenceDateISO,
  onSaveConfig,
  onSendNow,
  onEnableAllMembers,
  onSendAllDueNow,
}: DailyDigestModalProps) {
  const [activeTab, setActiveTab] = useState<'meu' | 'equipe'>(initialTab);
  const [previewUserId, setPreviewUserId] = useState<string>(currentUser.id);
  const [bulkSendTime, setBulkSendTime] = useState<string>(DEFAULT_DIGEST_SEND_TIME);
  const [isSaving, setIsSaving] = useState(false);
  const [sendingUserId, setSendingUserId] = useState<string | null>(null);
  const [isBulkRunning, setIsBulkRunning] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  const savedOwnConfig = useMemo(
    () =>
      digestConfigs[currentUser.id] ??
      createDefaultDigestConfig({
        tenantId: tenant.id,
        profileId: currentUser.id,
        recipientUid: currentUser.uid ?? null,
        recipientName: currentUser.name,
      }),
    [digestConfigs, tenant.id, currentUser.id, currentUser.uid, currentUser.name]
  );

  const [ownDraft, setOwnDraft] = useState<DailyDigestConfig>(savedOwnConfig);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(canManageTeamDigests ? initialTab : 'meu');
    setPreviewUserId(currentUser.id);
    setFeedback(null);
  }, [isOpen, initialTab, canManageTeamDigests, currentUser.id]);

  useEffect(() => {
    setOwnDraft(savedOwnConfig);
  }, [savedOwnConfig]);

  const operationalMembers = useMemo(() => {
    const filtered = tenantUsers.filter((u) => canBeAssignedToTask(u.role));
    if (!filtered.some((u) => u.id === currentUser.id) && canBeAssignedToTask(currentUser.role)) {
      return [currentUser, ...filtered];
    }
    return filtered;
  }, [tenantUsers, currentUser]);

  const ownTasks = useMemo(
    () =>
      buildUserDigestTasks({
        items,
        userId: currentUser.id,
        projectsById,
        listsById,
        teamsById,
        referenceDateISO,
        includeCompleted: ownDraft.includeCompleted,
        includeNoDueDate: ownDraft.includeNoDueDate,
      }),
    [
      items,
      currentUser.id,
      projectsById,
      listsById,
      teamsById,
      referenceDateISO,
      ownDraft.includeCompleted,
      ownDraft.includeNoDueDate,
    ]
  );

  const ownSummary = useMemo(() => summarizeDigestTasks(ownTasks), [ownTasks]);

  const previewMember = useMemo(
    () => operationalMembers.find((m) => m.id === previewUserId) ?? currentUser,
    [operationalMembers, previewUserId, currentUser]
  );

  const previewMemberConfig = useMemo(
    () =>
      digestConfigs[previewMember.id] ??
      createDefaultDigestConfig({
        tenantId: tenant.id,
        profileId: previewMember.id,
        recipientUid: previewMember.uid ?? null,
        recipientName: previewMember.name,
      }),
    [digestConfigs, tenant.id, previewMember]
  );

  const previewMemberTasks = useMemo(
    () =>
      buildUserDigestTasks({
        items,
        userId: previewMember.id,
        projectsById,
        listsById,
        teamsById,
        referenceDateISO,
        includeCompleted: previewMemberConfig.includeCompleted,
        includeNoDueDate: previewMemberConfig.includeNoDueDate,
      }),
    [
      items,
      previewMember.id,
      projectsById,
      listsById,
      teamsById,
      referenceDateISO,
      previewMemberConfig.includeCompleted,
      previewMemberConfig.includeNoDueDate,
    ]
  );

  if (!isOpen) return null;

  const handleSaveOwn = async () => {
    if (!isValidSendTime(ownDraft.sendTime)) {
      setFeedback({
        type: 'error',
        message: 'Informe um horário válido no formato HH:MM (ex.: 08:00).',
      });
      return;
    }
    setIsSaving(true);
    setFeedback(null);
    try {
      await onSaveConfig({
        ...ownDraft,
        recipientUid: currentUser.uid ?? ownDraft.recipientUid ?? null,
        recipientName: currentUser.name,
        timezone: DEFAULT_DIGEST_TIMEZONE,
      });
      setFeedback({
        type: 'success',
        message: ownDraft.enabled
          ? `Relatório diário ativado para ${currentUser.email || currentUser.name} às ${ownDraft.sendTime}.`
          : 'Preferências do relatório diário salvas.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível salvar suas preferências.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendOwnNow = async () => {
    if (!currentUser.email) {
      setFeedback({
        type: 'error',
        message: 'Seu perfil não possui um e-mail associado para disparo.',
      });
      return;
    }
    setSendingUserId(currentUser.id);
    setFeedback(null);
    try {
      const cfgToSend: DailyDigestConfig = {
        ...ownDraft,
        recipientUid: currentUser.uid ?? ownDraft.recipientUid ?? null,
        recipientName: currentUser.name,
      };
      const outcome = await onSendNow(currentUser, cfgToSend);
      if (outcome.ok) {
        setFeedback({
          type: 'success',
          message: `Relatório enviado para ${currentUser.email} com ${outcome.taskCount} tarefa(s).`,
        });
      } else {
        setFeedback({
          type: outcome.status === 'sem_provedor' ? 'warning' : 'error',
          message:
            outcome.error ||
            'Não foi possível concluir o envio do relatório agora.',
        });
      }
    } finally {
      setSendingUserId(null);
    }
  };

  const handleDownloadHtmlPreview = (target: User, tasksList: ReturnType<typeof buildUserDigestTasks>) => {
    const emailPayload = renderDailyDigestEmail({
      tenantId: tenant.id,
      tenantName: tenant.name,
      profileId: target.id,
      recipientName: target.name,
      recipientEmail: target.email || 'sem-email@mainproject.local',
      reportDateISO: referenceDateISO,
      tasks: tasksList,
      appUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
    });
    const blob = new Blob([emailPayload.htmlBody], {
      type: 'text/html;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio-diario-${target.id}-${referenceDateISO}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleToggleMemberDigest = async (member: User, nextEnabled: boolean) => {
    const base =
      digestConfigs[member.id] ??
      createDefaultDigestConfig({
        tenantId: tenant.id,
        profileId: member.id,
        recipientUid: member.uid ?? null,
        recipientName: member.name,
      });
    setFeedback(null);
    try {
      await onSaveConfig({
        ...base,
        recipientUid: member.uid ?? base.recipientUid ?? null,
        recipientName: member.name,
        enabled: nextEnabled,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Erro ao atualizar configuração do usuário.',
      });
    }
  };

  const handleChangeMemberTime = async (member: User, nextTime: string) => {
    if (!isValidSendTime(nextTime)) return;
    const base =
      digestConfigs[member.id] ??
      createDefaultDigestConfig({
        tenantId: tenant.id,
        profileId: member.id,
        recipientUid: member.uid ?? null,
        recipientName: member.name,
      });
    try {
      await onSaveConfig({
        ...base,
        recipientUid: member.uid ?? base.recipientUid ?? null,
        recipientName: member.name,
        sendTime: nextTime,
      });
    } catch {
      // handled silently on invalid transient input
    }
  };

  const handleSendMemberNow = async (member: User) => {
    if (!member.email) {
      setFeedback({
        type: 'warning',
        message: `O usuário ${member.name} ainda não tem e-mail visível neste workspace.`,
      });
      return;
    }
    const cfg =
      digestConfigs[member.id] ??
      createDefaultDigestConfig({
        tenantId: tenant.id,
        profileId: member.id,
        recipientUid: member.uid ?? null,
        recipientName: member.name,
      });
    setSendingUserId(member.id);
    setFeedback(null);
    try {
      const outcome = await onSendNow(member, cfg);
      if (outcome.ok) {
        setFeedback({
          type: 'success',
          message: `Relatório enviado para ${member.name} (${member.email}) com ${outcome.taskCount} tarefa(s).`,
        });
      } else {
        setFeedback({
          type: outcome.status === 'sem_provedor' ? 'warning' : 'error',
          message: outcome.error || `Falha ao enviar para ${member.name}.`,
        });
      }
    } finally {
      setSendingUserId(null);
    }
  };

  const handleBulkEnableAll = async () => {
    if (!onEnableAllMembers) return;
    if (!isValidSendTime(bulkSendTime)) {
      setFeedback({
        type: 'error',
        message: 'Informe um horário padrão válido (HH:MM).',
      });
      return;
    }
    setIsBulkRunning(true);
    setFeedback(null);
    try {
      await onEnableAllMembers(bulkSendTime);
      setFeedback({
        type: 'success',
        message: `Envio diário ativado às ${bulkSendTime} para toda a equipe operacional.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Falha ao ativar relatório para todos os membros.',
      });
    } finally {
      setIsBulkRunning(false);
    }
  };

  const handleBulkSendDue = async () => {
    if (!onSendAllDueNow) return;
    setIsBulkRunning(true);
    setFeedback(null);
    try {
      const res = await onSendAllDueNow();
      if (res.providerMissing) {
        setFeedback({
          type: 'warning',
          message:
            'Configure as variáveis SMTP do Gmail (SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS e EMAIL_FROM) no servidor para disparar os e-mails.',
        });
      } else if (res.attempted === 0) {
        setFeedback({
          type: 'success',
          message:
            'Nenhum usuário com envio diário ativo está pendente para hoje.',
        });
      } else {
        setFeedback({
          type: res.sent > 0 ? 'success' : 'error',
          message: `${res.sent} de ${res.attempted} relatório(s) enviado(s) com sucesso.`,
        });
      }
    } finally {
      setIsBulkRunning(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Relatório Diário de Tarefas por E-mail"
      data-testid="daily-digest-modal"
      className="fixed inset-0 z-50 bg-black/45 dark:bg-black/70 flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-5 py-3.5 bg-[#18191C] dark:bg-[#0B0E14] text-white border-b border-transparent dark:border-[#252C38] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Mail className="w-4 h-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold truncate">
                Relatório Diário de Tarefas por E-mail
              </h2>
              <p className="text-[11px] text-[#9CA3AF] dark:text-[#64748B] truncate">
                Resumo diário automático com Tarefa, Projeto e Vencimento das atividades atribuídas a cada pessoa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de relatório diário"
            className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-white rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status do provedor de e-mail */}
        <div className="px-5 pt-3.5 shrink-0 space-y-2.5">
          {providerStatus.configured ? (
            <div
              data-testid="digest-provider-ready"
              className="px-3 py-2 bg-[#F0FDF4] dark:bg-[#052E16]/55 border border-[#BBF7D0] dark:border-[#15803D]/50 text-[#15803D] dark:text-[#86EFAC] text-[12px] rounded-[2px] flex items-center justify-between gap-2 flex-wrap"
            >
              <span className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                SMTP do Gmail ativo
                {providerStatus.senderHint ? ` · Remetente: ${providerStatus.senderHint}` : ''}
              </span>
              <span className="font-mono text-[11px]">
                Fuso: {providerStatus.timezone}
              </span>
            </div>
          ) : (
            <div
              data-testid="digest-provider-missing"
              className="px-3 py-2 bg-[#FFFBEB] dark:bg-[#451A03]/50 border border-[#FDE68A] dark:border-[#B45309]/50 text-[#92400E] dark:text-[#FCD34D] text-[12px] rounded-[2px] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706] dark:text-[#FBBF24]" />
              <div>
                <strong>Envio automático aguardando credenciais de e-mail no servidor:</strong>{' '}
                você já pode salvar preferências, agendar horários e visualizar/baixar a prévia do relatório. Para disparar e-mails reais todos os dias, configure exclusivamente o SMTP do Gmail no ambiente do servidor: <code className="font-mono">SMTP_HOST</code> (<code className="font-mono">smtp.gmail.com</code>), <code className="font-mono">SMTP_PORT</code> (<code className="font-mono">587</code> ou <code className="font-mono">465</code>), <code className="font-mono">SMTP_SECURE</code>, <code className="font-mono">SMTP_USER</code>, <code className="font-mono">SMTP_PASS</code> (Senha de app) e <code className="font-mono">EMAIL_FROM</code>.
              </div>
            </div>
          )}

          {feedback && (
            <div
              data-testid="digest-feedback-banner"
              className={`px-3 py-2 text-[12px] rounded-[2px] border flex items-center justify-between gap-2 ${
                feedback.type === 'success'
                  ? 'bg-[#F0FDF4] dark:bg-[#052E16]/55 border-[#BBF7D0] dark:border-[#15803D]/50 text-[#15803D] dark:text-[#86EFAC]'
                  : feedback.type === 'warning'
                    ? 'bg-[#FFFBEB] dark:bg-[#451A03]/50 border-[#FDE68A] dark:border-[#B45309]/50 text-[#92400E] dark:text-[#FCD34D]'
                    : 'bg-[#FEF2F2] dark:bg-[#450A0A]/55 border-[#FECACA] dark:border-[#B91C1C]/50 text-[#B91C1C] dark:text-[#FCA5A5]'
              }`}
            >
              <span>{feedback.message}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-[11px] underline cursor-pointer shrink-0"
              >
                Fechar
              </button>
            </div>
          )}

          {/* Abas */}
          <div className="flex items-center gap-1 border-b border-[#E5E7EB] dark:border-[#252C38]">
            <button
              type="button"
              data-testid="digest-tab-meu"
              onClick={() => setActiveTab('meu')}
              className={`px-3 py-2 text-[12px] font-medium border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'meu'
                  ? 'border-[#18191C] dark:border-[#2563EB] text-[#111827] dark:text-[#F1F5F9]'
                  : 'border-transparent text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Meu Relatório Diário</span>
            </button>
            {canManageTeamDigests && (
              <button
                type="button"
                data-testid="digest-tab-equipe"
                onClick={() => setActiveTab('equipe')}
                className={`px-3 py-2 text-[12px] font-medium border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'equipe'
                    ? 'border-[#18191C] dark:border-[#2563EB] text-[#111827] dark:text-[#F1F5F9]'
                    : 'border-transparent text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Equipe e Histórico ({operationalMembers.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Corpo */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === 'meu' && (
            <>
              <div className="border border-[#D1D5DB] dark:border-[#303847] bg-[#F9FAFB] dark:bg-[#1C212B] p-4 rounded-[2px] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      {currentUser.name}
                    </div>
                    <div className="text-[12px] font-mono text-[#4B5563] dark:text-[#94A3B8]">
                      Destinatário: {currentUser.email || 'Sem e-mail vinculado'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 text-[11px] font-medium border rounded-[2px] ${
                        getStatusBadge(ownDraft.lastStatus).cls
                      }`}
                    >
                      {ownDraft.lastSentDate
                        ? `Último envio: ${formatDateBR(ownDraft.lastSentDate)} (${getStatusBadge(ownDraft.lastStatus).label})`
                        : getStatusBadge(ownDraft.lastStatus).label}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center gap-2 text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] px-3 py-2 rounded-[2px] cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="digest-own-enabled"
                      checked={ownDraft.enabled}
                      onChange={(e) =>
                        setOwnDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                      }
                      className="rounded-[2px]"
                    />
                    <span>Receber relatório diário automaticamente por e-mail</span>
                  </label>

                  <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] px-3 py-1.5 rounded-[2px]">
                    <label
                      htmlFor="digest-own-time"
                      className="text-[12px] text-[#374151] dark:text-[#CBD5E1] flex items-center gap-1.5"
                    >
                      <Clock className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#94A3B8]" />
                      <span>Horário diário (BRT):</span>
                    </label>
                    <input
                      id="digest-own-time"
                      data-testid="digest-own-time"
                      type="time"
                      value={ownDraft.sendTime}
                      onChange={(e) =>
                        setOwnDraft((prev) => ({ ...prev, sendTime: e.target.value }))
                      }
                      className="text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] px-2 py-1 rounded-[2px]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#374151] dark:text-[#CBD5E1]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ownDraft.includeNoDueDate}
                      onChange={(e) =>
                        setOwnDraft((prev) => ({
                          ...prev,
                          includeNoDueDate: e.target.checked,
                        }))
                      }
                    />
                    <span>Incluir tarefas sem data de vencimento</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ownDraft.includeCompleted}
                      onChange={(e) =>
                        setOwnDraft((prev) => ({
                          ...prev,
                          includeCompleted: e.target.checked,
                        }))
                      }
                    />
                    <span>Incluir tarefas concluídas (exceto encerradas)</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB] dark:border-[#252C38]">
                  <button
                    type="button"
                    onClick={() => handleDownloadHtmlPreview(currentUser, ownTasks)}
                    className="px-3 py-1.5 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar prévia (.html)</span>
                  </button>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      data-testid="digest-save-own-btn"
                      disabled={isSaving}
                      onClick={() => void handleSaveOwn()}
                      className="px-3.5 py-1.5 text-[12px] font-medium border border-[#18191C] dark:border-[#2563EB] bg-white dark:bg-[#161B22] text-[#18191C] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] disabled:opacity-60 rounded-[2px] cursor-pointer"
                    >
                      {isSaving ? 'Salvando...' : 'Salvar preferência'}
                    </button>
                    <button
                      type="button"
                      data-testid="digest-send-own-btn"
                      disabled={sendingUserId === currentUser.id}
                      onClick={() => void handleSendOwnNow()}
                      className="px-3.5 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-60 rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {sendingUserId === currentUser.id
                          ? 'Enviando...'
                          : 'Enviar meu relatório agora'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Resumo e Prévia exata do conteúdo enviado por e-mail */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#4B5563] dark:text-[#94A3B8]">
                    Prévia do e-mail de hoje ({formatDateBR(referenceDateISO)})
                  </h3>
                  <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                    {ownSummary.total} tarefa(s) encaminhada(s)
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="border border-[#E5E7EB] dark:border-[#252C38] bg-white dark:bg-[#161B22] p-2.5 rounded-[2px]">
                    <div className="text-[10px] uppercase text-[#6B7280] dark:text-[#94A3B8]">Total</div>
                    <div className="text-[18px] font-mono font-semibold text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                      {ownSummary.total}
                    </div>
                  </div>
                  <div className="border border-[#FECACA] dark:border-[#B91C1C]/50 bg-[#FEF2F2] dark:bg-[#450A0A]/55 p-2.5 rounded-[2px]">
                    <div className="text-[10px] uppercase text-[#B91C1C] dark:text-[#FCA5A5]">Vencidas</div>
                    <div className="text-[18px] font-mono font-semibold text-[#B91C1C] dark:text-[#FCA5A5] tabular-nums">
                      {ownSummary.overdue}
                    </div>
                  </div>
                  <div className="border border-[#FDE68A] dark:border-[#B45309]/50 bg-[#FFFBEB] dark:bg-[#451A03]/50 p-2.5 rounded-[2px]">
                    <div className="text-[10px] uppercase text-[#B45309] dark:text-[#FCD34D]">Vence hoje</div>
                    <div className="text-[18px] font-mono font-semibold text-[#B45309] dark:text-[#FCD34D] tabular-nums">
                      {ownSummary.dueToday}
                    </div>
                  </div>
                  <div className="border border-[#BFDBFE] dark:border-[#1D4ED8]/50 bg-[#EFF6FF] dark:bg-[#172554]/55 p-2.5 rounded-[2px]">
                    <div className="text-[10px] uppercase text-[#1D4ED8] dark:text-[#93C5FD]">Próx. 7 dias</div>
                    <div className="text-[18px] font-mono font-semibold text-[#1D4ED8] dark:text-[#93C5FD] tabular-nums">
                      {ownSummary.dueNext7Days}
                    </div>
                  </div>
                </div>

                <div className="border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-[#F3F4F6] dark:bg-[#1E2430] border-b border-[#D1D5DB] dark:border-[#303847] text-[11px] font-semibold text-[#4B5563] dark:text-[#94A3B8]">
                        <th className="px-3 py-2">Tarefa</th>
                        <th className="px-3 py-2">Projeto</th>
                        <th className="px-3 py-2 text-right">Vencimento</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
                      {ownTasks.length === 0 ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="px-4 py-6 text-center text-[#6B7280] dark:text-[#94A3B8]"
                          >
                            Nenhuma tarefa ativa encaminhada para você com os filtros atuais.
                          </td>
                        </tr>
                      ) : (
                        ownTasks.map((t) => (
                          <tr key={t.itemId} className="hover:bg-[#F9FAFB] dark:hover:bg-[#202632]">
                            <td className="px-3 py-2">
                              <div className="text-[10px] font-mono uppercase text-[#6B7280] dark:text-[#94A3B8]">
                                {t.statusLabel} · Prioridade {t.priorityLabel}
                              </div>
                              <div className="font-medium text-[#111827] dark:text-[#F1F5F9]">
                                {t.taskName}
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <div className="font-medium text-[#1F2937] dark:text-[#E2E8F0]">
                                {t.projectName}
                              </div>
                              <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                                {t.teamName ? `${t.teamName} · ${t.listName}` : t.listName}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right whitespace-nowrap">
                              <div className="font-mono font-medium text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                                {t.dueDateFormatted}
                              </div>
                              <span
                                className={`inline-block mt-0.5 px-1.5 py-0.5 text-[10px] font-medium border rounded-[2px] ${getUrgencyBadgeClasses(
                                  t.dueUrgency
                                )}`}
                              >
                                {t.dueUrgencyLabel}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {activeTab === 'equipe' && canManageTeamDigests && (
            <div className="space-y-4">
              {/* Ações em lote */}
              <div className="border border-[#D1D5DB] dark:border-[#303847] bg-[#F9FAFB] dark:bg-[#1C212B] p-3.5 rounded-[2px] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <label
                    htmlFor="digest-bulk-time"
                    className="text-[12px] font-medium text-[#374151] dark:text-[#CBD5E1]"
                  >
                    Horário padrão da equipe:
                  </label>
                  <input
                    id="digest-bulk-time"
                    type="time"
                    value={bulkSendTime}
                    onChange={(e) => setBulkSendTime(e.target.value)}
                    className="text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] px-2 py-1 rounded-[2px]"
                  />
                  {onEnableAllMembers && (
                    <button
                      type="button"
                      disabled={isBulkRunning}
                      onClick={() => void handleBulkEnableAll()}
                      className="px-3 py-1.5 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] disabled:opacity-60 rounded-[2px] cursor-pointer"
                    >
                      Ativar para todos
                    </button>
                  )}
                </div>

                {onSendAllDueNow && (
                  <button
                    type="button"
                    data-testid="digest-send-all-due-btn"
                    disabled={isBulkRunning}
                    onClick={() => void handleBulkSendDue()}
                    className="px-3.5 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-60 rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {isBulkRunning ? 'Processando...' : 'Disparar pendentes de hoje'}
                    </span>
                  </button>
                )}
              </div>

              {/* Tabela de membros */}
              <div className="border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-[#F3F4F6] dark:bg-[#1E2430] border-b border-[#D1D5DB] dark:border-[#303847] text-[11px] font-semibold text-[#4B5563] dark:text-[#94A3B8]">
                      <th className="px-3 py-2">Membro / E-mail</th>
                      <th className="px-3 py-2 text-center">Tarefas ativas</th>
                      <th className="px-3 py-2 text-center">Envio diário</th>
                      <th className="px-3 py-2 text-center">Horário</th>
                      <th className="px-3 py-2">Último disparo</th>
                      <th className="px-3 py-2 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
                    {operationalMembers.map((member) => {
                      const cfg =
                        digestConfigs[member.id] ??
                        createDefaultDigestConfig({
                          tenantId: tenant.id,
                          profileId: member.id,
                          recipientUid: member.uid ?? null,
                          recipientName: member.name,
                        });
                      const memberTasks = buildUserDigestTasks({
                        items,
                        userId: member.id,
                        projectsById,
                        listsById,
                        teamsById,
                        referenceDateISO,
                        includeCompleted: cfg.includeCompleted,
                        includeNoDueDate: cfg.includeNoDueDate,
                      });
                      const statusMeta = getStatusBadge(cfg.lastStatus);

                      return (
                        <tr key={member.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#202632]">
                          <td className="px-3 py-2">
                            <div className="font-medium text-[#111827] dark:text-[#F1F5F9]">
                              {member.name}
                            </div>
                            <div className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                              {member.email || 'E-mail não disponível'}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-center font-mono font-medium text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                            {memberTasks.length}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              aria-label={`Ativar envio diário para ${member.name}`}
                              checked={cfg.enabled}
                              onChange={(e) =>
                                void handleToggleMemberDigest(member, e.target.checked)
                              }
                              className="cursor-pointer"
                            />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="time"
                              aria-label={`Horário diário de ${member.name}`}
                              value={cfg.sendTime}
                              onChange={(e) =>
                                void handleChangeMemberTime(member, e.target.value)
                              }
                              className="text-[11px] font-mono border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] px-1.5 py-0.5 rounded-[2px]"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded-[2px] ${statusMeta.cls}`}
                              title={cfg.lastError ?? undefined}
                            >
                              {statusMeta.label}
                            </span>
                            {cfg.lastSentDate && (
                              <div className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
                                {formatDateBR(cfg.lastSentDate)} ({cfg.lastTaskCount})
                              </div>
                            )}
                            {cfg.lastStatus === 'falha' && cfg.lastError && (
                              <div
                                className="text-[10px] text-[#B91C1C] dark:text-[#FCA5A5] mt-0.5 max-w-[220px] truncate"
                                title={cfg.lastError}
                              >
                                {cfg.lastError}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewUserId(member.id)}
                                className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Prévia</span>
                              </button>
                              <button
                                type="button"
                                disabled={sendingUserId === member.id || !member.email}
                                onClick={() => void handleSendMemberNow(member)}
                                className="px-2 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-50 rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Send className="w-3 h-3" />
                                <span>
                                  {sendingUserId === member.id ? 'Enviando...' : 'Enviar'}
                                </span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Prévia do membro selecionado */}
              <div className="border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] p-3.5 bg-[#FAFAFA] dark:bg-[#1A1F28] space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    Prévia de tarefas: {previewMember.name} ({previewMemberTasks.length} tarefa(s))
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadHtmlPreview(previewMember, previewMemberTasks)
                    }
                    className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Baixar HTML</span>
                  </button>
                </div>

                {previewMemberTasks.length === 0 ? (
                  <div className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] py-2">
                    Nenhuma tarefa ativa atribuída a {previewMember.name}.
                  </div>
                ) : (
                  <div className="border border-[#E5E7EB] dark:border-[#252C38] bg-white dark:bg-[#161B22] rounded-[2px] overflow-hidden">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#F3F4F6] dark:bg-[#1E2430] border-b border-[#E5E7EB] dark:border-[#252C38] text-[#4B5563] dark:text-[#94A3B8]">
                          <th className="px-3 py-1.5">Tarefa</th>
                          <th className="px-3 py-1.5">Projeto</th>
                          <th className="px-3 py-1.5 text-right">Vencimento</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
                        {previewMemberTasks.map((t) => (
                          <tr key={t.itemId}>
                            <td className="px-3 py-1.5 font-medium text-[#111827] dark:text-[#F1F5F9]">
                              {t.taskName}
                            </td>
                            <td className="px-3 py-1.5 text-[#374151] dark:text-[#CBD5E1]">
                              {t.projectName}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono text-[#111827] dark:text-[#F1F5F9]">
                              {t.dueDateFormatted} · {t.dueUrgencyLabel}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Histórico recente de disparos */}
              <div className="space-y-1.5">
                <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#4B5563] dark:text-[#94A3B8]">
                  Histórico recente de disparos
                </h3>
                <div className="border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-[#F3F4F6] dark:bg-[#1E2430] border-b border-[#D1D5DB] dark:border-[#303847] text-[#4B5563] dark:text-[#94A3B8]">
                        <th className="px-3 py-1.5">Data / Hora</th>
                        <th className="px-3 py-1.5">Destinatário</th>
                        <th className="px-3 py-1.5">Modo</th>
                        <th className="px-3 py-1.5 text-center">Tarefas</th>
                        <th className="px-3 py-1.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
                      {digestLogs.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-3 py-4 text-center text-[#6B7280] dark:text-[#94A3B8]"
                          >
                            Nenhum disparo registrado ainda neste tenant.
                          </td>
                        </tr>
                      ) : (
                        digestLogs.slice(0, 15).map((log) => {
                          const badge = getStatusBadge(log.status);
                          return (
                            <tr key={log.id}>
                              <td className="px-3 py-1.5 font-mono text-[#4B5563] dark:text-[#94A3B8]">
                                {log.sentAt.replace('T', ' ').slice(0, 16)}
                              </td>
                              <td className="px-3 py-1.5 font-medium text-[#111827] dark:text-[#F1F5F9]">
                                {log.recipientName}
                              </td>
                              <td className="px-3 py-1.5 text-[#4B5563] dark:text-[#94A3B8]">
                                {log.triggerMode === 'automatico' ? 'Automático' : 'Manual'}
                              </td>
                              <td className="px-3 py-1.5 text-center font-mono">
                                {log.taskCount}
                              </td>
                              <td className="px-3 py-1.5">
                                <span
                                  className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded-[2px] ${badge.cls}`}
                                  title={log.error ?? undefined}
                                >
                                  {badge.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
