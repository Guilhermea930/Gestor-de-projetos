import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Download,
  FileText,
  FileUp,
  Layers,
  ListChecks,
  MessageSquare,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  PlanningReport,
  PlanningSection,
  Project,
  ProjectPlanning,
  RiskLevel,
  User,
} from '../types/pm';
import { canEditPlanning } from '../domain/permissions';
import {
  buildPlanningReportMarkdown,
  computeMonthlyReportReminderState,
} from '../domain/planning';
import {
  MAX_PERSISTED_ATTACHMENT_BYTES,
  downloadResourceUrl,
  downloadTextContent,
  isSafeResourceUrl,
  prepareSafeAttachmentUpload,
  validateAttachmentFile,
} from '../domain/security';
import { nowTimestamp } from '../utils/format';
import { exportPlanningReportPDF } from '../utils/pdfReport';

interface PlanningTabProps {
  project: Project;
  teamName: string;
  planning: ProjectPlanning;
  currentUser: User;
  referenceDateISO: string;
  onUpdatePlanning: (next: ProjectPlanning) => void;
  onMarkReportSent?: () => void;
}

export function PlanningTab({
  project,
  teamName,
  planning,
  currentUser,
  referenceDateISO,
  onUpdatePlanning,
  onMarkReportSent,
}: PlanningTabProps) {
  const [activeSection, setActiveSection] = useState<PlanningSection>('escopo');
  const [previewReport, setPreviewReport] = useState<PlanningReport | null>(null);
  const [attachError, setAttachError] = useState('');
  const [isUploadingReport, setIsUploadingReport] = useState(false);

  const canEdit = canEditPlanning(currentUser.role, project, currentUser);
  const restricoes = planning.restricoes ?? [];
  const comunicacao = planning.comunicacao ?? [];
  const qualidade = planning.qualidade ?? [];
  const reminder = computeMonthlyReportReminderState(planning, referenceDateISO);

  const subTabClass = (isActive: boolean) =>
    `px-3 py-1.5 text-[12px] font-medium rounded-[2px] flex items-center gap-1.5 border transition-colors whitespace-nowrap cursor-pointer ${
      isActive
        ? 'bg-[#18191C] dark:bg-[#2563EB] text-white border-[#18191C] dark:border-[#2563EB]'
        : 'bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8] border-[#D1D5DB] dark:border-[#303847] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
    }`;

  const smallPlusBtn = (label: string, onClick: () => void) =>
    canEdit ? (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={label}
        className="w-6 h-6 inline-flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] hover:border-[#9CA3AF] dark:hover:border-[#475569] rounded-[2px] shrink-0 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    ) : null;

  // --- Handlers de inserção em cada tópico (permitem inserir N itens ao clicar em +) ---
  const addEntregavel = () => {
    onUpdatePlanning({
      ...planning,
      escopoEntregaveis: [
        ...planning.escopoEntregaveis,
        { id: `ent-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, text: '' },
      ],
    });
  };

  const addExclusao = () => {
    onUpdatePlanning({
      ...planning,
      escopoExclusoes: [
        ...planning.escopoExclusoes,
        { id: `exc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, text: '' },
      ],
    });
  };

  const addPessoa = () => {
    onUpdatePlanning({
      ...planning,
      pessoas: [
        ...planning.pessoas,
        {
          id: `pes-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          nome: '',
          parte: '',
          funcao: '',
          contato: '',
        },
      ],
    });
  };

  const addPremissa = () => {
    onUpdatePlanning({
      ...planning,
      premissas: [
        ...planning.premissas,
        {
          id: `pre-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          titulo: '',
          descricao: '',
        },
      ],
    });
  };

  const addRestricao = () => {
    onUpdatePlanning({
      ...planning,
      restricoes: [
        ...restricoes,
        {
          id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          titulo: '',
          descricao: '',
        },
      ],
    });
  };

  const addComunicacao = () => {
    onUpdatePlanning({
      ...planning,
      comunicacao: [
        ...comunicacao,
        {
          id: `com-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          publico: '',
          informacao: '',
          canal: '',
          frequencia: '',
          responsavel: '',
        },
      ],
    });
  };

  const addQualidade = () => {
    onUpdatePlanning({
      ...planning,
      qualidade: [
        ...qualidade,
        {
          id: `qua-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          entrega: '',
          criterioAceitacao: '',
          formaAssumir: '',
        },
      ],
    });
  };

  const addRisco = () => {
    onUpdatePlanning({
      ...planning,
      riscos: [
        ...planning.riscos,
        {
          id: `ris-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          risco: '',
          nivel: 'medio',
          remediacao: '',
          responsavel: '',
        },
      ],
    });
  };

  const handleMarkReportSent = () => {
    if (!canEdit) return;
    if (onMarkReportSent) {
      onMarkReportSent();
      return;
    }
    onUpdatePlanning({
      ...planning,
      reportLastSentMonth: reminder.currentMonth,
      reportLastSentAt: nowTimestamp(),
      reportLastSentBy: currentUser.name,
    });
  };

  // --- Relatórios: Gerar e Anexar ---
  const handleGenerateReport = () => {
    const generatedAt = nowTimestamp();
    const markdown = buildPlanningReportMarkdown({
      project,
      teamName,
      planning,
      authorName: currentUser.name,
      generatedAt,
    });
    const bytes = new TextEncoder().encode(markdown).length;
    const sizeLabel = `${Math.max(1, Math.round(bytes / 1024))} KB`;
    const slug = project.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    const report: PlanningReport = {
      id: `rep-${Date.now()}`,
      name: `relatorio_planejamento_${slug || 'projeto'}_${referenceDateISO}.md`,
      kind: 'gerado',
      fileType: 'MD',
      sizeLabel,
      createdAt: referenceDateISO,
      createdBy: currentUser.name,
      content: markdown,
    };

    onUpdatePlanning({
      ...planning,
      relatorios: [report, ...planning.relatorios],
    });
    setPreviewReport(report);
  };

  const handleAttachReport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canEdit) return;
    const check = validateAttachmentFile(
      { name: file.name, size: file.size },
      { maxBytes: MAX_PERSISTED_ATTACHMENT_BYTES, maxLabel: '450 KB' }
    );
    if (!check.valid) {
      setAttachError(check.reason || 'Arquivo inválido.');
      return;
    }
    setAttachError('');
    setIsUploadingReport(true);
    try {
      const prepared = await prepareSafeAttachmentUpload(file, {
        maxBytes: MAX_PERSISTED_ATTACHMENT_BYTES,
        maxLabel: '450 KB',
      });

      const report: PlanningReport = {
        id: `rep-${Date.now()}`,
        name: prepared.safeName,
        kind: 'anexado',
        fileType: prepared.fileType,
        sizeLabel: prepared.sizeLabel,
        createdAt: referenceDateISO,
        createdBy: currentUser.name,
        url: prepared.dataUrl,
      };

      onUpdatePlanning({
        ...planning,
        relatorios: [report, ...planning.relatorios],
      });
    } catch (err) {
      setAttachError(
        err instanceof Error ? err.message : 'Não foi possível salvar o relatório anexado.'
      );
    } finally {
      setIsUploadingReport(false);
    }
  };

  const handleDownloadReport = (rep: PlanningReport) => {
    if (rep.url && isSafeResourceUrl(rep.url)) {
      downloadResourceUrl(rep.url, rep.name);
      return;
    }
    if (rep.kind === 'anexado' && !rep.content) {
      setAttachError(
        `O relatório "${rep.name}" foi registrado antes da persistência de arquivos. Envie-o novamente para habilitar o download.`
      );
      return;
    }
    const content =
      rep.content ??
      buildPlanningReportMarkdown({
        project,
        teamName,
        planning,
        authorName: rep.createdBy,
        generatedAt: rep.createdAt,
      });
    downloadTextContent(content, rep.name, 'text/markdown;charset=utf-8');
  };

  return (
    <div className="w-full p-4 sm:p-6 space-y-5">
      {/* Cabeçalho e Ações de Relatório */}
      <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-4 sm:p-5 rounded-[4px] flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-0 max-w-4xl">
          <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#111827] dark:text-[#F1F5F9] leading-snug">
            Planejamento PMBOK — {project.name}
          </h1>
          <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-0.5">
            Campos opcionais de escopo, partes interessadas, premissas e gestão de riscos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {currentUser.role !== 'visualizador' && (
            <button
              type="button"
              onClick={handleGenerateReport}
              className="h-8 px-3 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[4px] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Gerar Relatório de Planejamento</span>
            </button>
          )}

          {canEdit && (
            <label
              className={`h-8 px-3 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] flex items-center gap-1.5 transition-colors ${
                isUploadingReport ? 'opacity-50 cursor-wait' : 'cursor-pointer'
              }`}
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>{isUploadingReport ? 'Salvando...' : 'Anexar Relatório'}</span>
              <input
                type="file"
                disabled={isUploadingReport}
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.md,.png,.jpg,.jpeg,.webp,.zip"
                aria-label="Anexar relatório de planejamento"
                onChange={(e) => void handleAttachReport(e)}
                className="sr-only"
              />
            </label>
          )}
        </div>
      </div>

      {/* Banner chamativo quando o envio mensal do relatório está nos próximos 5 dias ou vencido */}
      {reminder.shouldRemind && (
        <div
          role="alert"
          data-testid="planning-report-reminder-banner"
          className={`p-4 border-2 rounded-[2px] flex flex-wrap items-center justify-between gap-3 ${
            reminder.isOverdue
              ? 'bg-[#FEF2F2] dark:bg-[#450A0A]/55 border-[#DC2626] text-[#991B1B] dark:text-[#FCA5A5]'
              : 'bg-[#FFFBEB] dark:bg-[#451A03]/50 border-[#D97706] text-[#92400E] dark:text-[#FCD34D]'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Bell
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                reminder.isOverdue ? 'text-[#DC2626] dark:text-[#F87171]' : 'text-[#D97706] dark:text-[#FBBF24]'
              }`}
            />
            <div className="space-y-0.5">
              <div className="text-[13px] font-bold">
                {reminder.isOverdue
                  ? `ATENÇÃO: Envio do relatório mensal em atraso (${reminder.targetDateLabel})`
                  : reminder.daysRemaining === 0
                    ? `LEMBRETE: Relatório mensal vence HOJE (${reminder.targetDateLabel})`
                    : `LEMBRETE: Relatório mensal vence em ${reminder.daysRemaining} dia(s) (${reminder.targetDateLabel})`}
              </div>
              <p className="text-[12px]">
                Este alerta permanece ativo todos os meses nos 5 dias anteriores ao vencimento até que o envio do mês seja confirmado.
              </p>
            </div>
          </div>
          {canEdit && (
            <button
              type="button"
              data-testid="planning-mark-report-sent-btn"
              onClick={handleMarkReportSent}
              className="px-3.5 py-1.5 text-[12px] font-semibold bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Marcar relatório como enviado</span>
            </button>
          )}
        </div>
      )}

      {/* Configuração do Lembrete Mensal de Relatório ao Cliente */}
      <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#111827] dark:text-[#F1F5F9]" />
            <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              Lembrete de relatório mensal
            </h2>
          </div>
          <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
            Defina o dia mensal de envio do relatório ao cliente. O alerta aparece automaticamente nos 5 dias anteriores ao prazo até a confirmação do envio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-[12px] font-medium text-[#111827] dark:text-[#F1F5F9] cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={Boolean(planning.reportReminderEnabled)}
              onChange={(e) => {
                const enabled = e.target.checked;
                onUpdatePlanning({
                  ...planning,
                  reportReminderEnabled: enabled,
                  reportReminderDay:
                    enabled && !planning.reportReminderDay ? 30 : planning.reportReminderDay ?? null,
                });
              }}
            />
            <span>Ativar lembrete</span>
          </label>

          {planning.reportReminderEnabled && (
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="planning-report-day"
                className="text-[12px] font-medium text-[#374151] dark:text-[#CBD5E1] whitespace-nowrap"
              >
                Dia do mês:
              </label>
              <input
                id="planning-report-day"
                type="number"
                min={1}
                max={31}
                disabled={!canEdit}
                value={planning.reportReminderDay ?? 30}
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  const clamped = Number.isFinite(raw)
                    ? Math.max(1, Math.min(31, Math.trunc(raw)))
                    : 30;
                  onUpdatePlanning({
                    ...planning,
                    reportReminderDay: clamped,
                  });
                }}
                className="w-16 px-2 py-1 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
              />
            </div>
          )}

          {planning.reportReminderEnabled && (
            reminder.isSentThisMonth ? (
              <span
                data-testid="planning-report-sent-badge"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border border-[#BBF7D0] dark:border-[#15803D]/50 bg-[#F0FDF4] dark:bg-[#052E16]/55 text-[#15803D] dark:text-[#86EFAC] rounded-[2px]"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  Enviado em {reminder.currentMonth}
                  {planning.reportLastSentBy ? ` (${planning.reportLastSentBy})` : ''}
                </span>
              </span>
            ) : (
              canEdit && (
                <button
                  type="button"
                  onClick={handleMarkReportSent}
                  className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Marcar relatório como enviado</span>
                </button>
              )
            )
          )}
        </div>
      </div>

      {attachError && (
        <div className="px-3 py-2 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/50 text-[#B91C1C] dark:text-[#FCA5A5] text-[12px] rounded-[2px]">
          {attachError}
        </div>
      )}

      {/* Sub-abas do Planejamento */}
      <div
        role="tablist"
        aria-label="Seções do planejamento"
        className="flex flex-wrap items-center gap-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'escopo'}
          onClick={() => setActiveSection('escopo')}
          className={subTabClass(activeSection === 'escopo')}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Escopo</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'pessoas'}
          onClick={() => setActiveSection('pessoas')}
          className={subTabClass(activeSection === 'pessoas')}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Pessoas ({planning.pessoas.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'premissas'}
          onClick={() => setActiveSection('premissas')}
          className={subTabClass(activeSection === 'premissas')}
        >
          <ListChecks className="w-3.5 h-3.5" />
          <span>Premissas e Restrições ({planning.premissas.length + restricoes.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'comunicacao'}
          onClick={() => setActiveSection('comunicacao')}
          className={subTabClass(activeSection === 'comunicacao')}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Plano de Comunicação ({comunicacao.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'qualidade'}
          onClick={() => setActiveSection('qualidade')}
          className={subTabClass(activeSection === 'qualidade')}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Gestão de Qualidade ({qualidade.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'riscos'}
          onClick={() => setActiveSection('riscos')}
          className={subTabClass(activeSection === 'riscos')}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Riscos e Remediação ({planning.riscos.length})</span>
        </button>
      </div>

      {/* Conteúdo da Sub-aba: ESCOPO */}
      {activeSection === 'escopo' && (
        <div className="space-y-4">
          {/* Declaração de Escopo (opcional) */}
          <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="planning-scope-decl"
                className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]"
              >
                Declaração de Escopo (Opcional)
              </label>
              <span className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">PMBOK · Escopo do Projeto</span>
            </div>
            <textarea
              id="planning-scope-decl"
              rows={3}
              disabled={!canEdit}
              value={planning.escopoDeclaracao}
              onChange={(e) =>
                onUpdatePlanning({ ...planning, escopoDeclaracao: e.target.value })
              }
              placeholder="Descreva os limites, objetivos e entregas macro do projeto (opcional)..."
              className="w-full px-3 py-2 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B] disabled:text-[#6B7280]"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Tópico: Entregáveis Principais */}
            <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
              <div className="px-3.5 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  Entregáveis de Escopo ({planning.escopoEntregaveis.length})
                </h2>
                {smallPlusBtn('Adicionar item em Entregáveis de Escopo', addEntregavel)}
              </div>
              <div className="p-3 space-y-2">
                {planning.escopoEntregaveis.length === 0 ? (
                  <p className="text-[12px] text-[#9CA3AF] dark:text-[#64748B] py-2">
                    Nenhum entregável inserido. Clique em + para adicionar.
                  </p>
                ) : (
                  planning.escopoEntregaveis.map((ent, idx) => (
                    <div key={ent.id} className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8] w-5 text-right shrink-0">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        disabled={!canEdit}
                        aria-label={`Entregável ${idx + 1}`}
                        placeholder="Descreva o entregável..."
                        value={ent.text}
                        onChange={(e) =>
                          onUpdatePlanning({
                            ...planning,
                            escopoEntregaveis: planning.escopoEntregaveis.map((x) =>
                              x.id === ent.id ? { ...x, text: e.target.value } : x
                            ),
                          })
                        }
                        className="flex-1 px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                      />
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdatePlanning({
                              ...planning,
                              escopoEntregaveis: planning.escopoEntregaveis.filter(
                                (x) => x.id !== ent.id
                              ),
                            })
                          }
                          aria-label={`Remover entregável ${idx + 1}`}
                          className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Tópico: Exclusões do Escopo */}
            <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
              <div className="px-3.5 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  Exclusões do Escopo ({planning.escopoExclusoes.length})
                </h2>
                {smallPlusBtn('Adicionar item em Exclusões do Escopo', addExclusao)}
              </div>
              <div className="p-3 space-y-2">
                {planning.escopoExclusoes.length === 0 ? (
                  <p className="text-[12px] text-[#9CA3AF] dark:text-[#64748B] py-2">
                    Nenhuma exclusão registrada. Clique em + para adicionar.
                  </p>
                ) : (
                  planning.escopoExclusoes.map((exc, idx) => (
                    <div key={exc.id} className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8] w-5 text-right shrink-0">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        disabled={!canEdit}
                        aria-label={`Exclusão ${idx + 1}`}
                        placeholder="Item fora do escopo..."
                        value={exc.text}
                        onChange={(e) =>
                          onUpdatePlanning({
                            ...planning,
                            escopoExclusoes: planning.escopoExclusoes.map((x) =>
                              x.id === exc.id ? { ...x, text: e.target.value } : x
                            ),
                          })
                        }
                        className="flex-1 px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                      />
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdatePlanning({
                              ...planning,
                              escopoExclusoes: planning.escopoExclusoes.filter(
                                (x) => x.id !== exc.id
                              ),
                            })
                          }
                          aria-label={`Remover exclusão ${idx + 1}`}
                          className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Conteúdo da Sub-aba: PESSOAS */}
      {activeSection === 'pessoas' && (
        <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
          <div className="px-4 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
            <div>
              <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Cadastro de Pessoas e Partes Interessadas ({planning.pessoas.length})
              </h2>
            </div>
            {smallPlusBtn('Adicionar pessoa ao planejamento', addPessoa)}
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[680px]">
              <div className="grid grid-cols-[minmax(160px,1.2fr)_160px_minmax(180px,1.2fr)_minmax(180px,1fr)_36px] gap-2 px-4 py-2 bg-[#FAFAFA] dark:bg-[#1A1F28] border-b border-[#E5E7EB] dark:border-[#252C38] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                <div>Nome</div>
                <div>Parte</div>
                <div>Função</div>
                <div>Contato</div>
                <div />
              </div>

              {planning.pessoas.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#9CA3AF] dark:text-[#64748B]">
                  Nenhuma pessoa cadastrada. Clique no símbolo + acima para inserir.
                </div>
              ) : (
                <div className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
                  {planning.pessoas.map((pes, idx) => (
                    <div
                      key={pes.id}
                      className="grid grid-cols-[minmax(160px,1.2fr)_160px_minmax(180px,1.2fr)_minmax(180px,1fr)_36px] gap-2 items-center px-4 py-2"
                    >
                  <input
                    type="text"
                    disabled={!canEdit}
                    aria-label={`Nome da pessoa ${idx + 1}`}
                    placeholder="Nome completo"
                    value={pes.nome}
                    onChange={(e) =>
                      onUpdatePlanning({
                        ...planning,
                        pessoas: planning.pessoas.map((p) =>
                          p.id === pes.id ? { ...p, nome: e.target.value } : p
                        ),
                      })
                    }
                    className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    aria-label={`Parte da pessoa ${idx + 1}`}
                    placeholder="Ex.: Cliente, Jurídico"
                    value={pes.parte}
                    onChange={(e) =>
                      onUpdatePlanning({
                        ...planning,
                        pessoas: planning.pessoas.map((p) =>
                          p.id === pes.id ? { ...p, parte: e.target.value } : p
                        ),
                      })
                    }
                    className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    aria-label={`Função da pessoa ${idx + 1}`}
                    placeholder="Papel no projeto"
                    value={pes.funcao}
                    onChange={(e) =>
                      onUpdatePlanning({
                        ...planning,
                        pessoas: planning.pessoas.map((p) =>
                          p.id === pes.id ? { ...p, funcao: e.target.value } : p
                        ),
                      })
                    }
                    className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    aria-label={`Contato da pessoa ${idx + 1}`}
                    placeholder="E-mail ou telefone"
                    value={pes.contato}
                    onChange={(e) =>
                      onUpdatePlanning({
                        ...planning,
                        pessoas: planning.pessoas.map((p) =>
                          p.id === pes.id ? { ...p, contato: e.target.value } : p
                        ),
                      })
                    }
                    className="px-2 py-1 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                  />
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePlanning({
                          ...planning,
                          pessoas: planning.pessoas.filter((p) => p.id !== pes.id),
                        })
                      }
                      aria-label={`Remover pessoa ${idx + 1}`}
                      className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] justify-self-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
              ))}
            </div>
          )}
            </div>
          </div>
        </div>
      )}

      {/* Conteúdo da Sub-aba: PREMISSAS E RESTRIÇÕES */}
      {activeSection === 'premissas' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Premissas do Projeto ({planning.premissas.length})
              </h2>
              {smallPlusBtn('Adicionar premissa', addPremissa)}
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[540px]">
                <div className="grid grid-cols-[minmax(200px,1fr)_minmax(280px,1.8fr)_36px] gap-2 px-4 py-2 bg-[#FAFAFA] dark:bg-[#1A1F28] border-b border-[#E5E7EB] dark:border-[#252C38] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                  <div>Premissa</div>
                  <div>Detalhamento / Condição assumida</div>
                  <div />
                </div>

                {planning.premissas.length === 0 ? (
                  <div className="p-6 text-center text-[12px] text-[#9CA3AF] dark:text-[#64748B]">
                    Nenhuma premissa cadastrada. Clique no símbolo + acima para inserir.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
                    {planning.premissas.map((pre, idx) => (
                      <div
                        key={pre.id}
                        className="grid grid-cols-[minmax(200px,1fr)_minmax(280px,1.8fr)_36px] gap-2 items-center px-4 py-2"
                      >
                    <input
                      type="text"
                      disabled={!canEdit}
                      aria-label={`Título da premissa ${idx + 1}`}
                      placeholder="Ex.: Disponibilidade da equipe"
                      value={pre.titulo}
                      onChange={(e) =>
                        onUpdatePlanning({
                          ...planning,
                          premissas: planning.premissas.map((p) =>
                            p.id === pre.id ? { ...p, titulo: e.target.value } : p
                          ),
                        })
                      }
                      className="px-2 py-1 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      aria-label={`Descrição da premissa ${idx + 1}`}
                      placeholder="Condição considerada verdadeira para o planejamento..."
                      value={pre.descricao}
                      onChange={(e) =>
                        onUpdatePlanning({
                          ...planning,
                          premissas: planning.premissas.map((p) =>
                            p.id === pre.id ? { ...p, descricao: e.target.value } : p
                          ),
                        })
                      }
                      className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                    />
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePlanning({
                            ...planning,
                            premissas: planning.premissas.filter((p) => p.id !== pre.id),
                          })
                        }
                        aria-label={`Remover premissa ${idx + 1}`}
                        className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] justify-self-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}
              </div>
            )}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Restrições do Projeto ({restricoes.length})
              </h2>
              {smallPlusBtn('Adicionar restrição', addRestricao)}
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[540px]">
                <div className="grid grid-cols-[minmax(200px,1fr)_minmax(280px,1.8fr)_36px] gap-2 px-4 py-2 bg-[#FAFAFA] dark:bg-[#1A1F28] border-b border-[#E5E7EB] dark:border-[#252C38] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                  <div>Restrição</div>
                  <div>Detalhamento / Limitação imposta</div>
                  <div />
                </div>

                {restricoes.length === 0 ? (
                  <div className="p-6 text-center text-[12px] text-[#9CA3AF] dark:text-[#64748B]">
                    Nenhuma restrição cadastrada. Clique no símbolo + acima para inserir.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
                    {restricoes.map((res, idx) => (
                      <div
                        key={res.id}
                        className="grid grid-cols-[minmax(200px,1fr)_minmax(280px,1.8fr)_36px] gap-2 items-center px-4 py-2"
                      >
                    <input
                      type="text"
                      disabled={!canEdit}
                      aria-label={`Título da restrição ${idx + 1}`}
                      placeholder="Ex.: Prazo regulatório fixo"
                      value={res.titulo}
                      onChange={(e) =>
                        onUpdatePlanning({
                          ...planning,
                          restricoes: restricoes.map((r) =>
                            r.id === res.id ? { ...r, titulo: e.target.value } : r
                          ),
                        })
                      }
                      className="px-2 py-1 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      aria-label={`Descrição da restrição ${idx + 1}`}
                      placeholder="Fator limitante de orçamento, prazo, escopo ou norma..."
                      value={res.descricao}
                      onChange={(e) =>
                        onUpdatePlanning({
                          ...planning,
                          restricoes: restricoes.map((r) =>
                            r.id === res.id ? { ...r, descricao: e.target.value } : r
                          ),
                        })
                      }
                      className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                    />
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePlanning({
                            ...planning,
                            restricoes: restricoes.filter((r) => r.id !== res.id),
                          })
                        }
                        aria-label={`Remover restrição ${idx + 1}`}
                        className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] justify-self-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}
              </div>
            )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Conteúdo da Sub-aba: PLANO DE COMUNICAÇÃO (Opcional) */}
      {activeSection === 'comunicacao' && (
        <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
          <div className="px-4 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
            <div>
              <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Plano de Comunicação (Opcional · {comunicacao.length})
              </h2>
              <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                Registre públicos, conteúdos comunicados, canais, periodicidade e responsáveis.
              </p>
            </div>
            {smallPlusBtn('Adicionar item ao plano de comunicação', addComunicacao)}
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[780px]">
              <div className="grid grid-cols-[minmax(140px,1fr)_minmax(180px,1.4fr)_130px_130px_140px_36px] gap-2 px-4 py-2 bg-[#FAFAFA] dark:bg-[#1A1F28] border-b border-[#E5E7EB] dark:border-[#252C38] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                <div>Público / Stakeholder</div>
                <div>Informação / Conteúdo</div>
                <div>Canal</div>
                <div>Frequência</div>
                <div>Responsável</div>
                <div />
              </div>

              {comunicacao.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#9CA3AF] dark:text-[#64748B]">
                  Nenhum item cadastrado no plano de comunicação. Clique no símbolo + acima para inserir.
                </div>
              ) : (
                <div className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
                  {comunicacao.map((com, idx) => (
                    <div
                      key={com.id}
                      className="grid grid-cols-[minmax(140px,1fr)_minmax(180px,1.4fr)_130px_130px_140px_36px] gap-2 items-center px-4 py-2"
                    >
                      <input
                        type="text"
                        disabled={!canEdit}
                        aria-label={`Público da comunicação ${idx + 1}`}
                        placeholder="Ex.: Comitê Executivo"
                        value={com.publico}
                        onChange={(e) =>
                          onUpdatePlanning({
                            ...planning,
                            comunicacao: comunicacao.map((c) =>
                              c.id === com.id ? { ...c, publico: e.target.value } : c
                            ),
                          })
                        }
                        className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                      />
                      <input
                        type="text"
                        disabled={!canEdit}
                        aria-label={`Informação da comunicação ${idx + 1}`}
                        placeholder="Status report e riscos"
                        value={com.informacao}
                        onChange={(e) =>
                          onUpdatePlanning({
                            ...planning,
                            comunicacao: comunicacao.map((c) =>
                              c.id === com.id ? { ...c, informacao: e.target.value } : c
                            ),
                          })
                        }
                        className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                      />
                      <input
                        type="text"
                        disabled={!canEdit}
                        aria-label={`Canal da comunicação ${idx + 1}`}
                        placeholder="E-mail / Reunião"
                        value={com.canal}
                        onChange={(e) =>
                          onUpdatePlanning({
                            ...planning,
                            comunicacao: comunicacao.map((c) =>
                              c.id === com.id ? { ...c, canal: e.target.value } : c
                            ),
                          })
                        }
                        className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                      />
                      <input
                        type="text"
                        disabled={!canEdit}
                        aria-label={`Frequência da comunicação ${idx + 1}`}
                        placeholder="Mensal / Semanal"
                        value={com.frequencia}
                        onChange={(e) =>
                          onUpdatePlanning({
                            ...planning,
                            comunicacao: comunicacao.map((c) =>
                              c.id === com.id ? { ...c, frequencia: e.target.value } : c
                            ),
                          })
                        }
                        className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                      />
                      <input
                        type="text"
                        disabled={!canEdit}
                        aria-label={`Responsável pela comunicação ${idx + 1}`}
                        placeholder="Responsável"
                        value={com.responsavel}
                        onChange={(e) =>
                          onUpdatePlanning({
                            ...planning,
                            comunicacao: comunicacao.map((c) =>
                              c.id === com.id ? { ...c, responsavel: e.target.value } : c
                            ),
                          })
                        }
                        className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                      />
                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdatePlanning({
                              ...planning,
                              comunicacao: comunicacao.filter((c) => c.id !== com.id),
                            })
                          }
                          aria-label={`Remover item de comunicação ${idx + 1}`}
                          className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] justify-self-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Conteúdo da Sub-aba: GESTÃO DE QUALIDADE */}
      {activeSection === 'qualidade' && (
        <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
          <div className="px-4 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
            <div>
              <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Gestão de Qualidade ({qualidade.length})
              </h2>
              <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                Aponte cada entrega do projeto, seu critério de aceitação e a forma de assumir/validar o critério.
              </p>
            </div>
            {smallPlusBtn('Adicionar entrega e critério de qualidade', addQualidade)}
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[660px]">
              <div className="grid grid-cols-[minmax(180px,1fr)_minmax(220px,1.3fr)_minmax(220px,1.3fr)_36px] gap-2 px-4 py-2 bg-[#FAFAFA] dark:bg-[#1A1F28] border-b border-[#E5E7EB] dark:border-[#252C38] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                <div>Entrega do Projeto</div>
                <div>Critério de Aceitação</div>
                <div>Forma de Assumir o Critério</div>
                <div />
              </div>

              {qualidade.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#9CA3AF] dark:text-[#64748B]">
                  Nenhum critério de qualidade cadastrado. Clique no símbolo + acima para inserir.
                </div>
              ) : (
                <div className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
                  {qualidade.map((q, idx) => (
                    <div
                      key={q.id}
                      className="grid grid-cols-[minmax(180px,1fr)_minmax(220px,1.3fr)_minmax(220px,1.3fr)_36px] gap-2 items-center px-4 py-2"
                    >
                  <input
                    type="text"
                    disabled={!canEdit}
                    aria-label={`Entrega de qualidade ${idx + 1}`}
                    placeholder="Ex.: Relatório de Conformidade"
                    value={q.entrega}
                    onChange={(e) =>
                      onUpdatePlanning({
                        ...planning,
                        qualidade: qualidade.map((item) =>
                          item.id === q.id ? { ...item, entrega: e.target.value } : item
                        ),
                      })
                    }
                    className="px-2 py-1 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    aria-label={`Critério de aceitação ${idx + 1}`}
                    placeholder="Condição objetiva para aceite..."
                    value={q.criterioAceitacao}
                    onChange={(e) =>
                      onUpdatePlanning({
                        ...planning,
                        qualidade: qualidade.map((item) =>
                          item.id === q.id
                            ? { ...item, criterioAceitacao: e.target.value }
                            : item
                        ),
                      })
                    }
                    className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    aria-label={`Forma de assumir critério ${idx + 1}`}
                    placeholder="Ex.: Revisão em pares / Ata assinada"
                    value={q.formaAssumir}
                    onChange={(e) =>
                      onUpdatePlanning({
                        ...planning,
                        qualidade: qualidade.map((item) =>
                          item.id === q.id ? { ...item, formaAssumir: e.target.value } : item
                        ),
                      })
                    }
                    className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                  />
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePlanning({
                          ...planning,
                          qualidade: qualidade.filter((item) => item.id !== q.id),
                        })
                      }
                      aria-label={`Remover critério de qualidade ${idx + 1}`}
                      className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] justify-self-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
              ))}
            </div>
          )}
            </div>
          </div>
        </div>
      )}

      {/* Conteúdo da Sub-aba: RISCOS E REMEDIAÇÃO */}
      {activeSection === 'riscos' && (
        <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
          <div className="px-4 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
            <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              Riscos e Ações de Remediação ({planning.riscos.length})
            </h2>
            {smallPlusBtn('Adicionar risco e ação de remediação', addRisco)}
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[700px]">
              <div className="grid grid-cols-[minmax(190px,1.2fr)_100px_minmax(220px,1.4fr)_150px_36px] gap-2 px-4 py-2 bg-[#FAFAFA] dark:bg-[#1A1F28] border-b border-[#E5E7EB] dark:border-[#252C38] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                <div>Risco Identificado</div>
                <div>Nível</div>
                <div>Ação de Remediação</div>
                <div>Responsável</div>
                <div />
              </div>

              {planning.riscos.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#9CA3AF] dark:text-[#64748B]">
                  Nenhum risco cadastrado. Clique no símbolo + acima para inserir.
                </div>
              ) : (
                <div className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
                  {planning.riscos.map((ris, idx) => (
                    <div
                      key={ris.id}
                      className="grid grid-cols-[minmax(190px,1.2fr)_100px_minmax(220px,1.4fr)_150px_36px] gap-2 items-center px-4 py-2"
                    >
                  <input
                    type="text"
                    disabled={!canEdit}
                    aria-label={`Descrição do risco ${idx + 1}`}
                    placeholder="Evento de risco..."
                    value={ris.risco}
                    onChange={(e) =>
                      onUpdatePlanning({
                        ...planning,
                        riscos: planning.riscos.map((r) =>
                          r.id === ris.id ? { ...r, risco: e.target.value } : r
                        ),
                      })
                    }
                    className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                  />
                  <select
                    disabled={!canEdit}
                    aria-label={`Nível do risco ${idx + 1}`}
                    value={ris.nivel}
                    onChange={(e) =>
                      onUpdatePlanning({
                        ...planning,
                        riscos: planning.riscos.map((r) =>
                          r.id === ris.id
                            ? { ...r, nivel: e.target.value as RiskLevel }
                            : r
                        ),
                      })
                    }
                    className={`px-2 py-1 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B] ${
                      ris.nivel === 'alto'
                        ? 'text-[#DC2626] dark:text-[#F87171]'
                        : ris.nivel === 'medio'
                          ? 'text-[#D97706] dark:text-[#FBBF24]'
                          : 'text-[#15803D] dark:text-[#86EFAC]'
                    }`}
                  >
                    <option value="baixo">Baixo</option>
                    <option value="medio">Médio</option>
                    <option value="alto">Alto</option>
                  </select>
                  <input
                    type="text"
                    disabled={!canEdit}
                    aria-label={`Ação de remediação ${idx + 1}`}
                    placeholder="Plano de mitigação ou contingência..."
                    value={ris.remediacao}
                    onChange={(e) =>
                      onUpdatePlanning({
                        ...planning,
                        riscos: planning.riscos.map((r) =>
                          r.id === ris.id ? { ...r, remediacao: e.target.value } : r
                        ),
                      })
                    }
                    className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    aria-label={`Responsável pelo risco ${idx + 1}`}
                    placeholder="Responsável"
                    value={ris.responsavel}
                    onChange={(e) =>
                      onUpdatePlanning({
                        ...planning,
                        riscos: planning.riscos.map((r) =>
                          r.id === ris.id ? { ...r, responsavel: e.target.value } : r
                        ),
                      })
                    }
                    className="px-2 py-1 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] disabled:bg-[#F9FAFB] dark:disabled:bg-[#1C212B]"
                  />
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePlanning({
                          ...planning,
                          riscos: planning.riscos.filter((r) => r.id !== ris.id),
                        })
                      }
                      aria-label={`Remover risco ${idx + 1}`}
                      className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] justify-self-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
              ))}
            </div>
          )}
            </div>
          </div>
        </div>
      )}

      {/* Relatórios de Planejamento (Gerados e Anexados) */}
      <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
        <div className="px-4 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
            Relatórios de Planejamento ({planning.relatorios.length})
          </h2>
          {canEdit && (
            <button
              type="button"
              onClick={handleGenerateReport}
              aria-label="Gerar novo relatório de planejamento"
              title="Gerar relatório com dados atuais"
              className="w-6 h-6 inline-flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {planning.relatorios.length === 0 ? (
          <div className="p-5 text-center text-[12px] text-[#9CA3AF] dark:text-[#64748B]">
            Nenhum relatório gerado ou anexado neste projeto.
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
            {planning.relatorios.map((rep) => (
              <div
                key={rep.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-[12px]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 border border-[#D1D5DB] dark:border-[#303847] bg-[#F9FAFB] dark:bg-[#1C212B] text-[#374151] dark:text-[#CBD5E1] rounded-[2px]">
                      {rep.kind === 'gerado' ? 'Gerado' : 'Anexado'}
                    </span>
                    <span className="font-medium text-[#111827] dark:text-[#F1F5F9] truncate">{rep.name}</span>
                  </div>
                  <div className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
                    {rep.fileType} · {rep.sizeLabel} · {rep.createdAt} · {rep.createdBy}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {rep.content && (
                    <button
                      type="button"
                      onClick={() => setPreviewReport(rep)}
                      className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
                    >
                      Visualizar
                    </button>
                  )}
                  {(rep.content || (rep.url && isSafeResourceUrl(rep.url))) ? (
                    <button
                      type="button"
                      onClick={() => handleDownloadReport(rep)}
                      className="px-2 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Baixar</span>
                    </button>
                  ) : (
                    <span className="px-2 py-0.5 text-[10px] font-mono text-[#9CA3AF] dark:text-[#64748B] border border-[#E5E7EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px]">
                      Indisponível (legado)
                    </span>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        if (rep.url?.startsWith('blob:')) {
                          URL.revokeObjectURL(rep.url);
                        }
                        onUpdatePlanning({
                          ...planning,
                          relatorios: planning.relatorios.filter((r) => r.id !== rep.id),
                        });
                      }}
                      aria-label={`Remover relatório ${rep.name}`}
                      className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Executivo de Visualização do Relatório Gerado */}
      {previewReport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pré-visualização do Relatório de Planejamento"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-2 sm:p-4"
        >
          <div className="w-full max-w-4xl bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] flex flex-col max-h-[92vh]">
            <div className="px-4 sm:px-5 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-[14px] sm:text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
                  Relatório Executivo de Planejamento — {project.name}
                </h3>
                <div className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8] truncate">
                  {teamName} · {previewReport.name} · Emitido por {previewReport.createdBy} ({previewReport.createdAt})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReport(null)}
                aria-label="Fechar relatório"
                className="p-1.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-6 bg-white dark:bg-[#161B22]" data-testid="planning-executive-preview">
              {/* Resumo quantitativo */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                  <div className="text-[10px] font-medium text-[#6B7280] dark:text-[#94A3B8]">Entregáveis</div>
                  <div className="text-[16px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                    {planning.escopoEntregaveis.length}
                  </div>
                </div>
                <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                  <div className="text-[10px] font-medium text-[#6B7280] dark:text-[#94A3B8]">Stakeholders</div>
                  <div className="text-[16px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                    {planning.pessoas.length}
                  </div>
                </div>
                <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                  <div className="text-[10px] font-medium text-[#6B7280] dark:text-[#94A3B8]">Premissas/Restr.</div>
                  <div className="text-[16px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                    {planning.premissas.length + restricoes.length}
                  </div>
                </div>
                <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                  <div className="text-[10px] font-medium text-[#6B7280] dark:text-[#94A3B8]">Comunicação</div>
                  <div className="text-[16px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                    {comunicacao.length}
                  </div>
                </div>
                <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                  <div className="text-[10px] font-medium text-[#6B7280] dark:text-[#94A3B8]">Qualidade</div>
                  <div className="text-[16px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                    {qualidade.length}
                  </div>
                </div>
                <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                  <div className="text-[10px] font-medium text-[#6B7280] dark:text-[#94A3B8]">Riscos</div>
                  <div className="text-[16px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                    {planning.riscos.length}
                  </div>
                </div>
              </div>

              {/* 1. Escopo */}
              <section className="space-y-3">
                <h4 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] border-b border-[#E4E6EB] dark:border-[#252C38] pb-1">
                  1. Declaração de Escopo, Entregáveis e Exclusões
                </h4>
                <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] p-3 rounded-[2px] text-[12px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                  {planning.escopoDeclaracao.trim() || 'Declaração de escopo não preenchida.'}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-hidden">
                    <div className="px-3 py-1.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Entregáveis Principais ({planning.escopoEntregaveis.length})
                    </div>
                    {planning.escopoEntregaveis.length === 0 ? (
                      <div className="p-3 text-[12px] text-[#6B7280] dark:text-[#94A3B8]">Nenhum entregável cadastrado.</div>
                    ) : (
                      <ul className="divide-y divide-[#F1F3F5] dark:divide-[#1E2430] text-[12px]">
                        {planning.escopoEntregaveis.map((ent, idx) => (
                          <li key={ent.id} className="px-3 py-1.5 text-[#111827] dark:text-[#F1F5F9]">
                            <span className="font-mono text-[#6B7280] dark:text-[#94A3B8] mr-1.5">{idx + 1}.</span>
                            {ent.text || '—'}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-hidden">
                    <div className="px-3 py-1.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Exclusões do Escopo ({planning.escopoExclusoes.length})
                    </div>
                    {planning.escopoExclusoes.length === 0 ? (
                      <div className="p-3 text-[12px] text-[#6B7280] dark:text-[#94A3B8]">Nenhuma exclusão registrada.</div>
                    ) : (
                      <ul className="divide-y divide-[#F1F3F5] dark:divide-[#1E2430] text-[12px]">
                        {planning.escopoExclusoes.map((exc, idx) => (
                          <li key={exc.id} className="px-3 py-1.5 text-[#111827] dark:text-[#F1F5F9]">
                            <span className="font-mono text-[#6B7280] dark:text-[#94A3B8] mr-1.5">{idx + 1}.</span>
                            {exc.text || '—'}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </section>

              {/* 2. Partes Interessadas */}
              <section className="space-y-2">
                <h4 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] border-b border-[#E4E6EB] dark:border-[#252C38] pb-1">
                  2. Partes Interessadas ({planning.pessoas.length})
                </h4>
                {planning.pessoas.length === 0 ? (
                  <div className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                    Nenhuma parte interessada cadastrada.
                  </div>
                ) : (
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                    <table className="w-full min-w-[520px] text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                          <th className="py-1.5 px-3 font-medium">Nome</th>
                          <th className="py-1.5 px-2 font-medium">Parte</th>
                          <th className="py-1.5 px-2 font-medium">Função</th>
                          <th className="py-1.5 px-3 font-medium">Contato</th>
                        </tr>
                      </thead>
                      <tbody>
                        {planning.pessoas.map((p) => (
                          <tr key={p.id} className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0">
                            <td className="py-1.5 px-3 font-medium text-[#111827] dark:text-[#F1F5F9]">{p.nome || '—'}</td>
                            <td className="py-1.5 px-2 text-[#4B5563] dark:text-[#94A3B8]">{p.parte || '—'}</td>
                            <td className="py-1.5 px-2 text-[#4B5563] dark:text-[#94A3B8]">{p.funcao || '—'}</td>
                            <td className="py-1.5 px-3 font-mono text-[#4B5563] dark:text-[#94A3B8]">{p.contato || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* 3. Premissas e Restrições */}
              <section className="space-y-2">
                <h4 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] border-b border-[#E4E6EB] dark:border-[#252C38] pb-1">
                  3. Premissas ({planning.premissas.length}) e Restrições ({restricoes.length})
                </h4>
                {planning.premissas.length === 0 && restricoes.length === 0 ? (
                  <div className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                    Nenhuma premissa ou restrição cadastrada.
                  </div>
                ) : (
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                    <table className="w-full min-w-[500px] text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                          <th className="py-1.5 px-3 font-medium w-28">Tipo</th>
                          <th className="py-1.5 px-2 font-medium">Título</th>
                          <th className="py-1.5 px-3 font-medium">Descrição</th>
                        </tr>
                      </thead>
                      <tbody>
                        {planning.premissas.map((p) => (
                          <tr key={p.id} className="border-b border-[#F1F3F5] dark:border-[#1E2430]">
                            <td className="py-1.5 px-3 font-mono text-[11px] text-[#1D4ED8] dark:text-[#93C5FD]">Premissa</td>
                            <td className="py-1.5 px-2 font-medium text-[#111827] dark:text-[#F1F5F9]">{p.titulo || '—'}</td>
                            <td className="py-1.5 px-3 text-[#4B5563] dark:text-[#94A3B8]">{p.descricao || '—'}</td>
                          </tr>
                        ))}
                        {restricoes.map((r) => (
                          <tr key={r.id} className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0">
                            <td className="py-1.5 px-3 font-mono text-[11px] text-[#B45309] dark:text-[#FCD34D]">Restrição</td>
                            <td className="py-1.5 px-2 font-medium text-[#111827] dark:text-[#F1F5F9]">{r.titulo || '—'}</td>
                            <td className="py-1.5 px-3 text-[#4B5563] dark:text-[#94A3B8]">{r.descricao || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* 4. Plano de Comunicação */}
              <section className="space-y-2">
                <h4 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] border-b border-[#E4E6EB] dark:border-[#252C38] pb-1">
                  4. Plano de Comunicação ({comunicacao.length})
                </h4>
                {comunicacao.length === 0 ? (
                  <div className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                    Nenhum item de comunicação cadastrado.
                  </div>
                ) : (
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                          <th className="py-1.5 px-3 font-medium">Público</th>
                          <th className="py-1.5 px-2 font-medium">Informação</th>
                          <th className="py-1.5 px-2 font-medium">Canal</th>
                          <th className="py-1.5 px-2 font-medium">Frequência</th>
                          <th className="py-1.5 px-3 font-medium">Responsável</th>
                        </tr>
                      </thead>
                      <tbody>
                        {comunicacao.map((c) => (
                          <tr key={c.id} className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0">
                            <td className="py-1.5 px-3 font-medium text-[#111827] dark:text-[#F1F5F9]">{c.publico || '—'}</td>
                            <td className="py-1.5 px-2 text-[#4B5563] dark:text-[#94A3B8]">{c.informacao || '—'}</td>
                            <td className="py-1.5 px-2 text-[#4B5563] dark:text-[#94A3B8]">{c.canal || '—'}</td>
                            <td className="py-1.5 px-2 text-[#4B5563] dark:text-[#94A3B8]">{c.frequencia || '—'}</td>
                            <td className="py-1.5 px-3 text-[#4B5563] dark:text-[#94A3B8]">{c.responsavel || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* 5. Gestão de Qualidade */}
              <section className="space-y-2">
                <h4 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] border-b border-[#E4E6EB] dark:border-[#252C38] pb-1">
                  5. Gestão de Qualidade ({qualidade.length})
                </h4>
                {qualidade.length === 0 ? (
                  <div className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                    Nenhum critério de qualidade cadastrado.
                  </div>
                ) : (
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                    <table className="w-full min-w-[540px] text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                          <th className="py-1.5 px-3 font-medium">Entrega do Projeto</th>
                          <th className="py-1.5 px-2 font-medium">Critério de Aceitação</th>
                          <th className="py-1.5 px-3 font-medium">Forma de Assumir</th>
                        </tr>
                      </thead>
                      <tbody>
                        {qualidade.map((q) => (
                          <tr key={q.id} className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0">
                            <td className="py-1.5 px-3 font-medium text-[#111827] dark:text-[#F1F5F9]">{q.entrega || '—'}</td>
                            <td className="py-1.5 px-2 text-[#4B5563] dark:text-[#94A3B8]">{q.criterioAceitacao || '—'}</td>
                            <td className="py-1.5 px-3 text-[#4B5563] dark:text-[#94A3B8]">{q.formaAssumir || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* 6. Riscos e Remediação */}
              <section className="space-y-2">
                <h4 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] border-b border-[#E4E6EB] dark:border-[#252C38] pb-1">
                  6. Matriz de Riscos e Remediação ({planning.riscos.length})
                </h4>
                {planning.riscos.length === 0 ? (
                  <div className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                    Nenhum risco registrado.
                  </div>
                ) : (
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                    <table className="w-full min-w-[540px] text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                          <th className="py-1.5 px-3 font-medium">Risco</th>
                          <th className="py-1.5 px-2 font-medium">Nível</th>
                          <th className="py-1.5 px-2 font-medium">Ação de Remediação</th>
                          <th className="py-1.5 px-3 font-medium">Responsável</th>
                        </tr>
                      </thead>
                      <tbody>
                        {planning.riscos.map((r) => (
                          <tr key={r.id} className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0">
                            <td className="py-1.5 px-3 font-medium text-[#111827] dark:text-[#F1F5F9]">{r.risco || '—'}</td>
                            <td
                              className={`py-1.5 px-2 font-mono text-[11px] font-semibold uppercase ${
                                r.nivel === 'alto'
                                  ? 'text-[#DC2626] dark:text-[#F87171]'
                                  : r.nivel === 'medio'
                                    ? 'text-[#D97706] dark:text-[#FBBF24]'
                                    : 'text-[#15803D] dark:text-[#86EFAC]'
                              }`}
                            >
                              {r.nivel}
                            </td>
                            <td className="py-1.5 px-2 text-[#4B5563] dark:text-[#94A3B8]">{r.remediacao || '—'}</td>
                            <td className="py-1.5 px-3 text-[#4B5563] dark:text-[#94A3B8]">{r.responsavel || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* 7. Rotina Mensal */}
              <section className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3.5 py-2.5 rounded-[2px] text-[12px] text-[#374151] dark:text-[#CBD5E1]">
                <span className="font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  7. Rotina de Envio de Relatório Mensal:
                </span>{' '}
                {planning.reportReminderEnabled
                  ? `Ativo todo dia ${planning.reportReminderDay ?? 30} · ${
                      planning.reportLastSentMonth
                        ? `Último envio em ${planning.reportLastSentMonth}${
                            planning.reportLastSentBy ? ` por ${planning.reportLastSentBy}` : ''
                          }`
                        : 'Aguardando confirmação do mês atual'
                    }`
                  : 'Lembrete mensal desativado.'}
              </section>
            </div>

            <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewReport(null)}
                className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => handleDownloadReport(previewReport)}
                className="px-3 py-1.5 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar (.md)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportPlanningReportPDF({
                    project,
                    teamName,
                    planning,
                    authorName: previewReport.createdBy,
                    generatedAt: previewReport.createdAt,
                  })
                }
                className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
