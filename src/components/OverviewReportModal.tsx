import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileText,
  Printer,
  X,
} from 'lucide-react';
import type {
  ActivityEntry,
  ComputedProgress,
  Project,
  TaskList,
  User,
  WorkItem,
} from '../types/pm';
import {
  buildOverviewReportData,
  buildOverviewReportMarkdown,
  formatBRDate,
  resolveReportPeriod,
  type OverviewReportData,
  type OverviewReportType,
  type ReportPeriodPreset,
} from '../domain/reports';
import { addDaysISO, nowTimestamp, STATUS_STYLE } from '../utils/format';
import { exportOverviewReportPDF } from '../utils/pdfReport';
import { DateInputBR } from './DateInputBR';

interface OverviewReportModalProps {
  onClose: () => void;
  scopeKind: 'projeto' | 'equipe';
  scopeTitle: string;
  scopeSubtitle: string;
  items: WorkItem[];
  allItems: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  lists: TaskList[];
  projects: Project[];
  usersById: Record<string, User>;
  activity: ActivityEntry[];
  referenceDateISO: string;
  authorName: string;
  canIncludeImpediments?: boolean;
}

const REPORT_TYPE_OPTIONS: {
  id: OverviewReportType;
  label: string;
  description: string;
}[] = [
  {
    id: 'cliente',
    label: 'Relatório do Cliente',
    description:
      'Conclusão geral e listas separadas (esperadas, realizadas, adiantadas e atrasadas c/ porquê).',
  },
  {
    id: 'completo',
    label: 'Completo',
    description: 'Indicadores gerenciais + cronograma completo e motivos de atraso.',
  },
  {
    id: 'cronograma',
    label: 'Cronograma',
    description: 'Atividades previstas, realizadas no período e justificativa de atrasos.',
  },
  {
    id: 'indicadores',
    label: 'Indicadores',
    description: 'Métricas de avanço, aderência ao prazo e distribuição por equipe.',
  },
];

const PERIOD_PRESETS: { id: ReportPeriodPreset; label: string }[] = [
  { id: '7d', label: 'Últimos 7 dias' },
  { id: '15d', label: 'Últimos 15 dias' },
  { id: '30d', label: 'Últimos 30 dias' },
  { id: 'month', label: 'Mês específico' },
  { id: 'custom', label: 'Período X a Y' },
];

export function OverviewReportModal({
  onClose,
  scopeKind,
  scopeTitle,
  scopeSubtitle,
  items,
  allItems,
  progressMap,
  lists,
  projects,
  usersById,
  activity,
  referenceDateISO,
  authorName,
  canIncludeImpediments = true,
}: OverviewReportModalProps) {
  const [step, setStep] = useState<'configure' | 'preview'>('configure');
  const [reportType, setReportType] = useState<OverviewReportType>('completo');
  const [preset, setPreset] = useState<ReportPeriodPreset>('7d');
  const [monthISO, setMonthISO] = useState<string>(referenceDateISO.slice(0, 7));
  const [customStartISO, setCustomStartISO] = useState<string>(
    addDaysISO(referenceDateISO, -15)
  );
  const [customEndISO, setCustomEndISO] = useState<string>(referenceDateISO);
  const [delayReasons, setDelayReasons] = useState<Record<string, string>>({});
  const [includeImpediments, setIncludeImpediments] = useState(false);
  const [hasAttentionPoints, setHasAttentionPoints] = useState(false);
  const [attentionPoints, setAttentionPoints] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [generatedReport, setGeneratedReport] = useState<OverviewReportData | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  const totalImpedimentsInScope = useMemo(
    () => items.reduce((acc, it) => acc + (it.impediments?.length ?? 0), 0),
    [items]
  );

  const resolvedPeriod = useMemo(
    () =>
      resolveReportPeriod(
        { preset, monthISO, customStartISO, customEndISO },
        referenceDateISO
      ),
    [preset, monthISO, customStartISO, customEndISO, referenceDateISO]
  );

  const previewDraft = useMemo(
    () =>
      buildOverviewReportData({
        reportType,
        scopeKind,
        scopeTitle,
        scopeSubtitle,
        items,
        allItems,
        progressMap,
        lists,
        projects,
        usersById,
        activity,
        period: resolvedPeriod,
        referenceDateISO,
        generatedAt: nowTimestamp(),
        authorName,
        delayReasons,
        attentionPoints: hasAttentionPoints ? attentionPoints : '',
        includeImpediments: canIncludeImpediments && includeImpediments,
      }),
    [
      reportType,
      scopeKind,
      scopeTitle,
      scopeSubtitle,
      items,
      allItems,
      progressMap,
      lists,
      projects,
      usersById,
      activity,
      resolvedPeriod,
      referenceDateISO,
      authorName,
      delayReasons,
      hasAttentionPoints,
      attentionPoints,
      canIncludeImpediments,
      includeImpediments,
    ]
  );

  const requiresDelayReasons =
    reportType === 'cliente' ||
    reportType === 'cronograma' ||
    reportType === 'completo';

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setAttemptedSubmit(true);

    if (!resolvedPeriod.isValid) {
      setValidationError(
        'Informe um período válido com data inicial menor ou igual à data final.'
      );
      return;
    }

    if (requiresDelayReasons && previewDraft.delayedItems.length > 0) {
      const missing = previewDraft.delayedItems.filter(
        (row) => !(delayReasons[row.item.id] ?? '').trim()
      );
      if (missing.length > 0) {
        setValidationError(
          `Informe o motivo do atraso para ${missing.length === 1 ? 'a atividade vencida' : `todas as ${missing.length} atividades vencidas`} antes de gerar o relatório.`
        );
        return;
      }
    }

    setValidationError(null);
    const finalized = buildOverviewReportData({
      reportType,
      scopeKind,
      scopeTitle,
      scopeSubtitle,
      items,
      allItems,
      progressMap,
      lists,
      projects,
      usersById,
      activity,
      period: resolvedPeriod,
      referenceDateISO,
      generatedAt: nowTimestamp(),
      authorName,
      delayReasons,
      attentionPoints: hasAttentionPoints ? attentionPoints : '',
      includeImpediments: canIncludeImpediments && includeImpediments,
    });
    setGeneratedReport(finalized);
    setStep('preview');
  };

  const handleCopyMarkdown = async () => {
    if (!generatedReport) return;
    const text = buildOverviewReportMarkdown(generatedReport);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored cleanly in headless contexts
    }
  };

  const handleDownloadMarkdown = () => {
    if (!generatedReport) return;
    const content = buildOverviewReportMarkdown(generatedReport);
    const slug = scopeTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio_${generatedReport.reportType}_${slug || 'overview'}_${referenceDateISO}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = () => {
    if (!generatedReport) return;
    exportOverviewReportPDF(generatedReport, referenceDateISO);
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      data-report-modal="true"
      aria-label={
        step === 'configure'
          ? `Configurar Relatório — ${scopeTitle}`
          : `Relatório — ${scopeTitle}`
      }
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-2 sm:p-4 print:static print:bg-transparent print:p-0"
    >
      {step === 'configure' && (
        <form
          onSubmit={handleGenerate}
          className="w-full max-w-2xl bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] flex flex-col max-h-[92vh]"
        >
          {/* Cabeçalho */}
          <div className="px-4 sm:px-5 py-3.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h2 className="text-[14px] sm:text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
                Gerar Relatório — {scopeTitle}
              </h2>
              <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
                {scopeSubtitle} · Selecione o tipo, o período e informe justificativas se houver atrasos.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar gerador de relatório"
              className="p-1.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 sm:p-5 overflow-y-auto space-y-5">
            {/* 1. Tipo de Relatório */}
            <div className="space-y-2">
              <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                1. Tipo de Relatório
              </div>
              <div
                role="radiogroup"
                aria-label="Tipo de relatório"
                className="grid grid-cols-1 sm:grid-cols-2 gap-2"
              >
                {REPORT_TYPE_OPTIONS.map((opt) => {
                  const selected = reportType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setReportType(opt.id);
                        setValidationError(null);
                      }}
                      className={`text-left p-3 border rounded-[2px] transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#18191C] dark:border-[#2563EB] bg-[#F9FAFB] dark:bg-[#1C212B]'
                          : 'border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] hover:border-[#9CA3AF] dark:hover:border-[#475569]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                          {opt.label}
                        </span>
                        <span
                          className={`w-3 h-3 border rounded-[2px] flex items-center justify-center ${
                            selected
                              ? 'border-[#18191C] dark:border-[#2563EB] bg-[#18191C] dark:bg-[#2563EB]'
                              : 'border-[#9CA3AF] dark:border-[#475569] bg-white dark:bg-[#161B22]'
                          }`}
                        >
                          {selected && <span className="w-1.5 h-1.5 bg-white dark:bg-[#161B22]" />}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] mt-1 leading-snug">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Período do Relatório */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  2. Período do Relatório
                </div>
                <div className="text-[11px] font-mono text-[#4B5563] dark:text-[#94A3B8] tabular-nums">
                  {resolvedPeriod.label}
                </div>
              </div>

              <div
                role="group"
                aria-label="Predefinições de período"
                className="flex flex-wrap gap-1.5"
              >
                {PERIOD_PRESETS.map((p) => {
                  const active = preset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setPreset(p.id);
                        setValidationError(null);
                      }}
                      className={`px-3 py-1.5 text-[11px] font-medium border rounded-[2px] whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#18191C] dark:bg-[#2563EB] text-white border-[#18191C] dark:border-[#2563EB]'
                          : 'bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] border-[#D1D5DB] dark:border-[#303847] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              {preset === 'month' && (
                <div className="pt-1 flex items-center gap-3">
                  <label
                    htmlFor="report-month-input"
                    className="text-[12px] font-medium text-[#374151] dark:text-[#CBD5E1]"
                  >
                    Selecione o mês:
                  </label>
                  <input
                    id="report-month-input"
                    type="month"
                    value={monthISO}
                    onChange={(e) => {
                      setMonthISO(e.target.value);
                      setValidationError(null);
                    }}
                    className="px-2.5 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9]"
                  />
                </div>
              )}

              {preset === 'custom' && (
                <div className="pt-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="report-custom-start"
                      className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                    >
                      Data inicial (De)
                    </label>
                    <DateInputBR
                      id="report-custom-start"
                      value={customStartISO}
                      ariaLabel="Data inicial (De)"
                      onChange={(val) => {
                        setCustomStartISO(val);
                        setValidationError(null);
                      }}
                      className="w-full px-2.5 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="report-custom-end"
                      className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                    >
                      Data final (Até)
                    </label>
                    <DateInputBR
                      id="report-custom-end"
                      value={customEndISO}
                      ariaLabel="Data final (Até)"
                      onChange={(val) => {
                        setCustomEndISO(val);
                        setValidationError(null);
                      }}
                      className="w-full px-2.5 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9]"
                    />
                  </div>
                </div>
              )}

              {/* Resumo prévio do período */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                  <div className="text-[10px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                    Previstas no período
                  </div>
                  <div className="text-[16px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                    {previewDraft.plannedItems.length}
                  </div>
                </div>
                <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                  <div className="text-[10px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                    Realizadas no período
                  </div>
                  <div className="text-[16px] font-semibold font-mono text-[#15803D] dark:text-[#86EFAC] tabular-nums">
                    {previewDraft.completedItems.length}
                  </div>
                </div>
                <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                  <div className="text-[10px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                    Em atraso no período
                  </div>
                  <div
                    className={`text-[16px] font-semibold font-mono tabular-nums ${
                      previewDraft.delayedItems.length > 0
                        ? 'text-[#DC2626] dark:text-[#F87171]'
                        : 'text-[#111827] dark:text-[#F1F5F9]'
                    }`}
                  >
                    {previewDraft.delayedItems.length}
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Pergunta dinâmica sobre os atrasos antes de gerar */}
            {previewDraft.delayedItems.length > 0 ? (
              <div className="border border-[#FECACA] dark:border-[#B91C1C]/50 bg-[#FEF2F2]/60 p-4 rounded-[2px] space-y-3">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[#DC2626] dark:text-[#F87171] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-[12px] font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
                      3. Atividades em Atraso Detectadas — Qual o motivo?
                    </h3>
                    <p className="text-[11px] text-[#7F1D1D] dark:text-[#FECACA] mt-0.5">
                      Foram encontradas {previewDraft.delayedItems.length} atividade(s) vencida(s) neste período.{' '}
                      {requiresDelayReasons
                        ? 'Informe o porquê de cada atraso antes de gerar o relatório.'
                        : 'Campo opcional no relatório somente de Indicadores.'}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {previewDraft.delayedItems.map((row) => {
                    const reasonVal = delayReasons[row.item.id] ?? '';
                    const isMissing =
                      attemptedSubmit && requiresDelayReasons && !reasonVal.trim();
                    return (
                      <div
                        key={row.item.id}
                        className="bg-white dark:bg-[#161B22] border border-[#E5E7EB] dark:border-[#252C38] p-3 rounded-[2px] space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                            [{row.itemTypeLabel}] {row.item.name}
                          </div>
                          <div className="text-[11px] font-mono text-[#DC2626] dark:text-[#F87171] tabular-nums">
                            Venceu em {row.dueDateLabel} · {row.daysOverdue} dia(s) de atraso
                          </div>
                        </div>
                        <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                          {row.containerName} · Responsável: {row.assigneeName}
                        </div>
                        <div>
                          <label
                            htmlFor={`delay-reason-${row.item.id}`}
                            className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                          >
                            Motivo do atraso {requiresDelayReasons ? '*' : '(opcional)'}
                          </label>
                          <input
                            id={`delay-reason-${row.item.id}`}
                            type="text"
                            value={reasonVal}
                            onChange={(e) => {
                              setDelayReasons((prev) => ({
                                ...prev,
                                [row.item.id]: e.target.value,
                              }));
                              setValidationError(null);
                            }}
                            placeholder="Descreva o motivo do atraso desta atividade..."
                            className={`w-full px-2.5 py-1.5 text-[12px] border rounded-[2px] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] focus:outline-none ${
                              isMissing
                                ? 'border-[#DC2626] focus:border-[#DC2626]'
                                : 'border-[#D1D5DB] dark:border-[#303847] focus:border-[#18191C]'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3.5 py-2.5 rounded-[2px] text-[12px] text-[#4B5563] dark:text-[#94A3B8]">
                Nenhuma atividade em atraso identificada para este período.
              </div>
            )}

            {/* Pendências e entraves (opcional — apenas para perfis com acesso) */}
            {canIncludeImpediments && (
              <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] p-3.5 rounded-[2px]">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    id="report-impediments-checkbox"
                    data-testid="report-impediments-checkbox"
                    type="checkbox"
                    checked={includeImpediments}
                    onChange={(e) => setIncludeImpediments(e.target.checked)}
                    className="mt-0.5 w-3.5 h-3.5 accent-[#18191C] rounded-[2px] cursor-pointer"
                  />
                  <div>
                    <span className="block text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Incluir pendências e entraves no relatório ({totalImpedimentsInScope})
                    </span>
                    <span className="block text-[11px] text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
                      Anexa os registros de entraves das atividades com situação e parte envolvida.
                    </span>
                  </div>
                </label>
              </div>
            )}

            {/* 4. Pontos de Atenção */}
            <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] p-3.5 rounded-[2px] space-y-2.5">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  id="report-attention-checkbox"
                  data-testid="report-attention-checkbox"
                  type="checkbox"
                  checked={hasAttentionPoints}
                  onChange={(e) => {
                    setHasAttentionPoints(e.target.checked);
                    setValidationError(null);
                  }}
                  className="mt-0.5 w-3.5 h-3.5 accent-[#18191C] rounded-[2px] cursor-pointer"
                />
                <div>
                  <span className="block text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    Houve pontos de atenção?
                  </span>
                  <span className="block text-[11px] text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
                    Marque esta opção para abrir um campo de texto livre que será anexado ao relatório.
                  </span>
                </div>
              </label>

              {hasAttentionPoints && (
                <div>
                  <label
                    htmlFor="report-attention-points"
                    className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                  >
                    Descrição dos pontos de atenção
                  </label>
                  <textarea
                    id="report-attention-points"
                    data-testid="report-attention-points"
                    rows={4}
                    value={attentionPoints}
                    onChange={(e) => setAttentionPoints(e.target.value)}
                    placeholder="Descreva bloqueios, riscos, dependências externas ou alinhamentos que merecem destaque no relatório..."
                    className="w-full px-2.5 py-2 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] focus:outline-none focus:border-[#18191C] resize-y"
                  />
                </div>
              )}
            </div>

            {validationError && (
              <div
                role="alert"
                className="px-3 py-2 border border-[#FCA5A5] dark:border-[#B91C1C]/60 bg-[#FEF2F2] dark:bg-[#450A0A]/55 text-[12px] font-medium text-[#B91C1C] dark:text-[#FCA5A5] rounded-[2px]"
              >
                {validationError}
              </div>
            )}
          </div>

          <div className="px-5 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Gerar Relatório</span>
            </button>
          </div>
        </form>
      )}

      {step === 'preview' && generatedReport && (
        <div
          id="overview-report-printable"
          className="w-full max-w-4xl bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] flex flex-col max-h-[92vh] print:max-h-none print:border-0 print:w-full print:max-w-none"
        >
          {/* Barra superior da pré-visualização */}
          <div className="px-5 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-3 shrink-0 print:hidden">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setStep('configure')}
                className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Ajustar parâmetros</span>
              </button>
              <span className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Visualização do Relatório
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3 h-3 text-[#16A34A] dark:text-[#4ADE80]" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copied ? 'Copiado' : 'Copiar texto'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3 h-3" />
                <span>Imprimir</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>Baixar (.md)</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPDF}
                className="px-3 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>Baixar PDF</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar visualização do relatório"
                className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Conteúdo do Documento */}
          <div className="p-4 sm:p-6 overflow-y-auto space-y-6 bg-white dark:bg-[#161B22] print:overflow-visible print:p-0">
            {/* Cabeçalho do Relatório */}
            <div className="border-b border-[#E4E6EB] dark:border-[#252C38] pb-4 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                  {generatedReport.scopeSubtitle} ·{' '}
                  {generatedReport.reportType === 'cliente'
                    ? 'Relatório do Cliente'
                    : generatedReport.reportType === 'completo'
                      ? 'Relatório Completo'
                      : generatedReport.reportType === 'cronograma'
                        ? 'Relatório de Cronograma'
                        : 'Relatório de Indicadores'}
                </div>
                <h1 className="text-[18px] sm:text-[20px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  {generatedReport.scopeTitle}
                </h1>
                <div className="text-[12px] text-[#374151] dark:text-[#CBD5E1] font-mono tabular-nums">
                  Período: {generatedReport.period.label}
                </div>
              </div>
              <div className="sm:text-right text-[11px] text-[#6B7280] dark:text-[#94A3B8] font-mono tabular-nums">
                <div>Emitido por: {generatedReport.authorName}</div>
                <div>Data/Hora: {generatedReport.generatedAt}</div>
              </div>
            </div>

            {/* LINHA DE BASE (BASELINE DO CRONOGRAMA) */}
            <section
              data-testid="report-baseline-section"
              className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB]/70 p-4 rounded-[2px] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    Linha de Base (Baseline do Cronograma)
                  </h2>
                  <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                    Comparativo entre a curva prevista do cronograma e o avanço realizado até {formatBRDate(referenceDateISO)}.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold border rounded-[2px] ${
                    generatedReport.baseline.status === 'adiantado'
                      ? 'border-[#BBF7D0] dark:border-[#15803D]/50 bg-[#F0FDF4] dark:bg-[#052E16]/55 text-[#15803D] dark:text-[#86EFAC]'
                      : generatedReport.baseline.status === 'atrasado'
                        ? 'border-[#FECACA] dark:border-[#B91C1C]/50 bg-[#FEF2F2] dark:bg-[#450A0A]/55 text-[#DC2626] dark:text-[#F87171]'
                        : 'border-[#BFDBFE] dark:border-[#1D4ED8]/50 bg-[#EFF6FF] dark:bg-[#172554]/55 text-[#1D4ED8] dark:text-[#93C5FD]'
                  }`}
                >
                  {generatedReport.baseline.statusLabel}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-white dark:bg-[#161B22] px-3 py-2 rounded-[2px]">
                  <div className="text-[10px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                    Previsto até a data
                  </div>
                  <div className="text-[16px] font-semibold font-mono text-[#475569] dark:text-[#94A3B8] tabular-nums">
                    {generatedReport.baseline.plannedPercent}%
                  </div>
                </div>
                <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-white dark:bg-[#161B22] px-3 py-2 rounded-[2px]">
                  <div className="text-[10px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                    Realizado atual
                  </div>
                  <div className="text-[16px] font-semibold font-mono text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
                    {generatedReport.baseline.actualPercent}%
                  </div>
                </div>
                <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-white dark:bg-[#161B22] px-3 py-2 rounded-[2px]">
                  <div className="text-[10px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                    Desvio (Baseline)
                  </div>
                  <div
                    className={`text-[16px] font-semibold font-mono tabular-nums ${
                      generatedReport.baseline.status === 'adiantado'
                        ? 'text-[#15803D] dark:text-[#86EFAC]'
                        : generatedReport.baseline.status === 'atrasado'
                          ? 'text-[#DC2626] dark:text-[#F87171]'
                          : 'text-[#1D4ED8] dark:text-[#93C5FD]'
                    }`}
                  >
                    {generatedReport.baseline.deltaPercent >= 0
                      ? `+${generatedReport.baseline.deltaPercent}`
                      : generatedReport.baseline.deltaPercent}
                    %
                  </div>
                </div>
              </div>

              {(() => {
                const pts = generatedReport.baseline.series;
                const width = 640;
                const height = 185;
                const padLeft = 42;
                const padRight = 24;
                const padTop = 16;
                const padBottom = 34;
                const plotW = width - padLeft - padRight;
                const plotH = height - padTop - padBottom;
                const xForIdx = (idx: number) =>
                  pts.length <= 1
                    ? padLeft + plotW / 2
                    : padLeft + (idx / (pts.length - 1)) * plotW;
                const yForPct = (pct: number) =>
                  padTop + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH;

                const plannedPoly = pts
                  .map((p, i) => `${xForIdx(i).toFixed(1)},${yForPct(p.plannedPercent).toFixed(1)}`)
                  .join(' ');
                const actualEntries = pts
                  .map((p, i) => ({ ...p, idx: i }))
                  .filter((p) => p.actualPercent !== null);
                const actualPoly = actualEntries
                  .map(
                    (p) =>
                      `${xForIdx(p.idx).toFixed(1)},${yForPct(p.actualPercent as number).toFixed(1)}`
                  )
                  .join(' ');

                return (
                  <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8]">
                        Evolução Acumulada (%) — {formatBRDate(generatedReport.baseline.startDateISO)} a{' '}
                        {formatBRDate(generatedReport.baseline.endDateISO)}
                      </span>
                      <div className="flex items-center gap-4 text-[11px] text-[#374151] dark:text-[#CBD5E1]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-4 border-t-2 border-dashed border-[#64748B]" />
                          <span>Previsto (Cronograma)</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-4 border-t-2 border-[#2563EB]" />
                          <span>Realizado (Projeto)</span>
                        </span>
                      </div>
                    </div>
                    <svg
                      viewBox={`0 0 ${width} ${height}`}
                      data-testid="report-baseline-chart"
                      className="w-full h-44 select-none overflow-visible"
                      role="img"
                      aria-label="Gráfico de linha de base comparando previsto e realizado"
                    >
                      {[0, 25, 50, 75, 100].map((tick) => {
                        const ty = yForPct(tick);
                        return (
                          <g key={tick}>
                            <line
                              x1={padLeft}
                              y1={ty}
                              x2={width - padRight}
                              y2={ty}
                              stroke={tick === 0 ? '#CBD5E1' : '#E2E8F0'}
                              strokeDasharray={tick === 0 ? undefined : '3 3'}
                              strokeWidth={1}
                            />
                            <text
                              x={padLeft - 6}
                              y={ty + 3}
                              textAnchor="end"
                              fontSize="10"
                              fill="#64748B"
                              fontFamily="monospace"
                            >
                              {tick}%
                            </text>
                          </g>
                        );
                      })}

                      {pts.length >= 2 && (
                        <polyline
                          fill="none"
                          stroke="#64748B"
                          strokeWidth={2}
                          strokeDasharray="5 4"
                          points={plannedPoly}
                        />
                      )}

                      {actualEntries.length >= 2 && (
                        <polyline
                          fill="none"
                          stroke="#2563EB"
                          strokeWidth={2.4}
                          points={actualPoly}
                        />
                      )}

                      {pts.map((p, i) => {
                        const cx = xForIdx(i);
                        const py = yForPct(p.plannedPercent);
                        const ay =
                          p.actualPercent !== null ? yForPct(p.actualPercent) : null;
                        return (
                          <g key={p.dateISO}>
                            <circle
                              cx={cx}
                              cy={py}
                              r={3}
                              fill="#FFFFFF"
                              stroke="#64748B"
                              strokeWidth={1.6}
                            />
                            {ay !== null && (
                              <circle
                                cx={cx}
                                cy={ay}
                                r={3.6}
                                fill="#2563EB"
                                stroke="#FFFFFF"
                                strokeWidth={1.2}
                              />
                            )}
                            <text
                              x={cx}
                              y={height - 12}
                              textAnchor="middle"
                              fontSize="9.5"
                              fill={p.dateISO === referenceDateISO ? '#1D4ED8' : '#64748B'}
                              fontWeight={p.dateISO === referenceDateISO ? '600' : '400'}
                              fontFamily="monospace"
                            >
                              {p.label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                );
              })()}
            </section>

            {/* SEÇÃO DO RELATÓRIO DO CLIENTE (SEPARADO POR LISTA) */}
            {generatedReport.reportType === 'cliente' && (
              <section className="space-y-5" data-testid="client-report-preview">
                <div className="space-y-3">
                  <h2 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9] border-b border-[#E4E6EB] dark:border-[#252C38] pb-1.5">
                    Indicadores Gerais
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] p-3 rounded-[2px]">
                      <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                        Porcentagem geral da conclusão
                      </div>
                      <div className="text-[24px] font-semibold font-mono text-[#16A34A] dark:text-[#4ADE80] tabular-nums leading-tight mt-0.5">
                        {generatedReport.indicators.overallProgressPercent}%
                      </div>
                      <div className="w-full h-1.5 bg-[#E5E7EB] dark:bg-[#2B3240] mt-1.5 rounded-[1px] overflow-hidden">
                        <div
                          className="h-full bg-[#16A34A]"
                          style={{
                            width: `${generatedReport.indicators.overallProgressPercent}%`,
                          }}
                        />
                      </div>
                      <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] font-mono tabular-nums mt-1">
                        {generatedReport.indicators.totalCompletedItems}/
                        {generatedReport.indicators.totalItems} atividades concluídas
                      </div>
                    </div>

                    <div className="border border-[#E4E6EB] dark:border-[#252C38] p-3 rounded-[2px]">
                      <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">Esperadas no Período</div>
                      <div className="text-[22px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums mt-0.5">
                        {generatedReport.indicators.periodPlannedCount}
                      </div>
                      <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] font-mono tabular-nums mt-1">
                        Aderência: {generatedReport.indicators.periodAdherencePercent}%
                      </div>
                    </div>

                    <div className="border border-[#E4E6EB] dark:border-[#252C38] p-3 rounded-[2px]">
                      <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">Realizadas / Adiantadas</div>
                      <div className="text-[22px] font-semibold font-mono text-[#2563EB] dark:text-[#60A5FA] tabular-nums mt-0.5">
                        {generatedReport.indicators.periodCompletedCount}{' '}
                        <span className="text-[14px] text-[#6B7280] dark:text-[#94A3B8]">
                          / {generatedReport.earlyItems.length}
                        </span>
                      </div>
                    </div>

                    <div className="border border-[#E4E6EB] dark:border-[#252C38] p-3 rounded-[2px]">
                      <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">Em Atraso no Período</div>
                      <div
                        className={`text-[22px] font-semibold font-mono tabular-nums mt-0.5 ${
                          generatedReport.indicators.periodDelayedCount > 0
                            ? 'text-[#DC2626] dark:text-[#F87171]'
                            : 'text-[#111827] dark:text-[#F1F5F9]'
                        }`}
                      >
                        {generatedReport.indicators.periodDelayedCount}
                      </div>
                      <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] font-mono tabular-nums mt-1">
                        {generatedReport.indicators.periodOnTrackPendingCount} no prazo em aberto
                      </div>
                    </div>
                  </div>
                </div>

                {generatedReport.byListSections.length === 0 ? (
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-4 py-3 text-[12px] text-[#6B7280] dark:text-[#94A3B8] rounded-[2px]">
                    Nenhuma lista disponível para este escopo.
                  </div>
                ) : (
                  <div className="space-y-5">
                    {generatedReport.byListSections.map((sec) => {
                      const headingTitle = sec.projectName
                        ? `${sec.projectName} · ${sec.listName}`
                        : sec.listName;
                      return (
                        <div
                          key={sec.listId}
                          className="border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden"
                        >
                          <div className="px-4 py-2.5 bg-[#F3F4F6] dark:bg-[#1E2430] border-b border-[#D1D5DB] dark:border-[#303847] flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                                Lista: {headingTitle}
                              </h3>
                              <span className="px-1.5 py-0.5 text-[10px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8] rounded-[2px]">
                                {sec.listTypeLabel}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono font-medium text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
                              {sec.progressPercent}% concluída ({sec.completedTotalCount}/
                              {sec.totalItems})
                            </span>
                          </div>

                          <div className="p-4 space-y-4 bg-white dark:bg-[#161B22]">
                            {/* 1. Esperadas */}
                            <div className="space-y-1.5">
                              <h4 className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                                No período eram esperadas realizar estas atividades:
                              </h4>
                              {sec.plannedItems.length === 0 ? (
                                <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] bg-[#F9FAFB] dark:bg-[#1C212B] border border-[#E4E6EB] dark:border-[#252C38] px-3 py-2 rounded-[2px]">
                                  Nenhuma atividade esperada no período nesta lista.
                                </p>
                              ) : (
                                <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                                  <table className="w-full min-w-[480px] text-left border-collapse text-[12px]">
                                    <thead>
                                      <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                                        <th className="py-1.5 px-3 font-medium">Atividade</th>
                                        <th className="py-1.5 px-2 font-medium">Responsável</th>
                                        <th className="py-1.5 px-2 font-medium">Situação</th>
                                        <th className="py-1.5 px-3 text-right font-medium">Prazo</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {sec.plannedItems.map((row) => (
                                        <tr
                                          key={row.item.id}
                                          className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0"
                                        >
                                          <td className="py-1.5 px-3 text-[#111827] dark:text-[#F1F5F9] font-medium">
                                            <span className="text-[10px] font-mono uppercase text-[#6B7280] dark:text-[#94A3B8] mr-1.5">
                                              {row.itemTypeLabel}
                                            </span>
                                            {row.item.name}
                                          </td>
                                          <td className="py-1.5 px-2 text-[#4B5563] dark:text-[#94A3B8]">
                                            {row.assigneeName}
                                          </td>
                                          <td className="py-1.5 px-2">
                                            <span
                                              className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded-[2px] whitespace-nowrap ${
                                                STATUS_STYLE[row.effectiveStatus]
                                              }`}
                                            >
                                              {row.statusLabel}
                                            </span>
                                          </td>
                                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-[#374151] dark:text-[#CBD5E1]">
                                            {row.dueDateLabel}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>

                            {/* 2. Realizadas */}
                            <div className="space-y-1.5">
                              <h4 className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                                Foram realizadas estas atividades:
                              </h4>
                              {sec.completedItems.length === 0 ? (
                                <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] bg-[#F9FAFB] dark:bg-[#1C212B] border border-[#E4E6EB] dark:border-[#252C38] px-3 py-2 rounded-[2px]">
                                  Nenhuma atividade realizada no período nesta lista.
                                </p>
                              ) : (
                                <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                                  <table className="w-full min-w-[440px] text-left border-collapse text-[12px]">
                                    <thead>
                                      <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                                        <th className="py-1.5 px-3 font-medium">
                                          Atividade Concluída
                                        </th>
                                        <th className="py-1.5 px-2 font-medium">Responsável</th>
                                        <th className="py-1.5 px-3 text-right font-medium">
                                          Conclusão
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {sec.completedItems.map((row) => (
                                        <tr
                                          key={row.item.id}
                                          className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0"
                                        >
                                          <td className="py-1.5 px-3 text-[#111827] dark:text-[#F1F5F9] font-medium">
                                            <span className="text-[10px] font-mono uppercase text-[#15803D] dark:text-[#86EFAC] mr-1.5">
                                              {row.itemTypeLabel}
                                            </span>
                                            {row.item.name}
                                          </td>
                                          <td className="py-1.5 px-2 text-[#4B5563] dark:text-[#94A3B8]">
                                            {row.assigneeName}
                                          </td>
                                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-[#15803D] dark:text-[#86EFAC]">
                                            {formatBRDate(
                                              row.completionDateISO ?? row.item.dueDate
                                            )}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>

                            {/* 3. Adiantadas */}
                            <div className="space-y-1.5">
                              <h4 className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                                Estas atividades foram adiantadas:
                              </h4>
                              {sec.earlyItems.length === 0 ? (
                                <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] bg-[#F9FAFB] dark:bg-[#1C212B] border border-[#E4E6EB] dark:border-[#252C38] px-3 py-2 rounded-[2px]">
                                  Nenhuma atividade adiantada nesta lista no período.
                                </p>
                              ) : (
                                <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                                  <table className="w-full min-w-[480px] text-left border-collapse text-[12px]">
                                    <thead>
                                      <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                                        <th className="py-1.5 px-3 font-medium">
                                          Atividade Adiantada
                                        </th>
                                        <th className="py-1.5 px-2 font-medium">Responsável</th>
                                        <th className="py-1.5 px-2 text-right font-medium">
                                          Previsto
                                        </th>
                                        <th className="py-1.5 px-3 text-right font-medium">
                                          Concluída em
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {sec.earlyItems.map((row) => (
                                        <tr
                                          key={row.item.id}
                                          className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0"
                                        >
                                          <td className="py-1.5 px-3 text-[#111827] dark:text-[#F1F5F9] font-medium">
                                            <span className="text-[10px] font-mono uppercase text-[#2563EB] dark:text-[#60A5FA] mr-1.5">
                                              {row.itemTypeLabel}
                                            </span>
                                            {row.item.name}
                                          </td>
                                          <td className="py-1.5 px-2 text-[#4B5563] dark:text-[#94A3B8]">
                                            {row.assigneeName}
                                          </td>
                                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[#6B7280] dark:text-[#94A3B8]">
                                            {row.dueDateLabel}
                                          </td>
                                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-[#2563EB] dark:text-[#60A5FA]">
                                            {formatBRDate(row.completionDateISO)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>

                            {/* 4. Atrasadas e o porquê */}
                            <div className="space-y-1.5">
                              <h4 className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                                Estas estão atrasadas e o porquê:
                              </h4>
                              {sec.delayedItems.length === 0 ? (
                                <div className="border border-[#BBF7D0] dark:border-[#15803D]/50 bg-[#F0FDF4] dark:bg-[#052E16]/55 px-3 py-2 text-[12px] text-[#15803D] dark:text-[#86EFAC] rounded-[2px]">
                                  Nenhuma atividade atrasada nesta lista para este período.
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  {sec.delayedItems.map((row) => (
                                    <div
                                      key={row.item.id}
                                      className="border border-[#FECACA] dark:border-[#B91C1C]/50 bg-[#FEF2F2]/60 p-3 rounded-[2px] space-y-1"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                                          [{row.itemTypeLabel}] {row.item.name}
                                        </div>
                                        <div className="text-[11px] font-mono text-[#DC2626] dark:text-[#F87171] tabular-nums">
                                          Prazo: {row.dueDateLabel} · {row.daysOverdue} dia(s) de atraso
                                        </div>
                                      </div>
                                      <div className="text-[12px] text-[#7F1D1D] dark:text-[#FECACA]">
                                        <span className="font-semibold">Por quê:</span>{' '}
                                        {row.delayReason || 'Motivo não informado.'}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* SEÇÃO DE INDICADORES (Indicadores ou Completo) */}
            {(generatedReport.reportType === 'indicadores' ||
              generatedReport.reportType === 'completo') && (
              <section className="space-y-4">
                <h2 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9] border-b border-[#E4E6EB] dark:border-[#252C38] pb-1.5">
                  Indicadores de Desempenho
                </h2>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] p-3 rounded-[2px]">
                    <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">Progresso Geral</div>
                    <div className="text-[22px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                      {generatedReport.indicators.overallProgressPercent}%
                    </div>
                    <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] font-mono tabular-nums">
                      {generatedReport.indicators.totalCompletedItems}/
                      {generatedReport.indicators.totalItems} itens concluídos
                    </div>
                  </div>

                  <div className="border border-[#E4E6EB] dark:border-[#252C38] p-3 rounded-[2px]">
                    <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">Previstas no Período</div>
                    <div className="text-[22px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                      {generatedReport.indicators.periodPlannedCount}
                    </div>
                    <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] font-mono tabular-nums">
                      Aderência: {generatedReport.indicators.periodAdherencePercent}%
                    </div>
                  </div>

                  <div className="border border-[#E4E6EB] dark:border-[#252C38] p-3 rounded-[2px]">
                    <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">Realizadas no Período</div>
                    <div className="text-[22px] font-semibold font-mono text-[#15803D] dark:text-[#86EFAC] tabular-nums">
                      {generatedReport.indicators.periodCompletedCount}
                    </div>
                    <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] font-mono tabular-nums">
                      concluídas no intervalo
                    </div>
                  </div>

                  <div className="border border-[#E4E6EB] dark:border-[#252C38] p-3 rounded-[2px]">
                    <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">Em Atraso no Período</div>
                    <div
                      className={`text-[22px] font-semibold font-mono tabular-nums ${
                        generatedReport.indicators.periodDelayedCount > 0
                          ? 'text-[#DC2626] dark:text-[#F87171]'
                          : 'text-[#111827] dark:text-[#F1F5F9]'
                      }`}
                    >
                      {generatedReport.indicators.periodDelayedCount}
                    </div>
                    <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] font-mono tabular-nums">
                      {generatedReport.indicators.periodOnTrackPendingCount} no prazo em aberto
                    </div>
                  </div>
                </div>

                {/* Tabelas de Indicadores */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Distribuição por Hierarquia e Status */}
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                    <div className="px-3.5 py-2 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Distribuição por Hierarquia e Status
                    </div>
                    <table className="w-full min-w-[360px] text-left border-collapse text-[12px]">
                      <tbody>
                        <tr className="border-b border-[#F1F3F5] dark:border-[#1E2430]">
                          <td className="py-2 px-3.5 text-[#374151] dark:text-[#CBD5E1]">Etapas</td>
                          <td className="py-2 px-3.5 text-right font-mono tabular-nums">
                            {generatedReport.indicators.byType.etapa.completed}/
                            {generatedReport.indicators.byType.etapa.total} concluídas
                          </td>
                        </tr>
                        <tr className="border-b border-[#F1F3F5] dark:border-[#1E2430]">
                          <td className="py-2 px-3.5 text-[#374151] dark:text-[#CBD5E1]">Tarefas</td>
                          <td className="py-2 px-3.5 text-right font-mono tabular-nums">
                            {generatedReport.indicators.byType.tarefa.completed}/
                            {generatedReport.indicators.byType.tarefa.total} concluídas
                          </td>
                        </tr>
                        <tr className="border-b border-[#E4E6EB] dark:border-[#252C38]">
                          <td className="py-2 px-3.5 text-[#374151] dark:text-[#CBD5E1]">Marcos</td>
                          <td className="py-2 px-3.5 text-right font-mono tabular-nums">
                            {generatedReport.indicators.byType.marco.completed}/
                            {generatedReport.indicators.byType.marco.total} atingidos
                          </td>
                        </tr>
                        <tr className="border-b border-[#F1F3F5] dark:border-[#1E2430] bg-[#FAFAFA] dark:bg-[#1A1F28]">
                          <td className="py-1.5 px-3.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                            Pendente / Em andamento / Revisão / Concluído / Encerrado
                          </td>
                          <td className="py-1.5 px-3.5 text-right text-[11px] font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                            {generatedReport.indicators.byStatus.pendente} ·{' '}
                            {generatedReport.indicators.byStatus.em_andamento} ·{' '}
                            {generatedReport.indicators.byStatus.revisao} ·{' '}
                            {generatedReport.indicators.byStatus.concluido} ·{' '}
                            {generatedReport.indicators.byStatus.encerrado ?? 0}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Andamento por Lista / Projeto */}
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                    <div className="px-3.5 py-2 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Andamento por {generatedReport.scopeKind === 'projeto' ? 'Lista' : 'Projeto'}
                    </div>
                    <table className="w-full min-w-[380px] text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                          <th className="py-1.5 px-3.5 font-medium">Nome</th>
                          <th className="py-1.5 px-2 text-right font-medium">Itens</th>
                          <th className="py-1.5 px-2 text-right font-medium">Atraso</th>
                          <th className="py-1.5 px-3.5 text-right font-medium">%</th>
                        </tr>
                      </thead>
                      <tbody>
                        {generatedReport.indicators.byContainer.map((c) => (
                          <tr key={c.id} className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0">
                            <td className="py-1.5 px-3.5 text-[#111827] dark:text-[#F1F5F9] font-medium">
                              {c.name}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[#4B5563] dark:text-[#94A3B8]">
                              {c.completed}/{c.total}
                            </td>
                            <td
                              className={`py-1.5 px-2 text-right font-mono tabular-nums ${
                                c.delayed > 0 ? 'text-[#DC2626] dark:text-[#F87171] font-semibold' : 'text-[#6B7280] dark:text-[#94A3B8]'
                              }`}
                            >
                              {c.delayed}
                            </td>
                            <td className="py-1.5 px-3.5 text-right font-mono tabular-nums font-medium text-[#111827] dark:text-[#F1F5F9]">
                              {c.percent}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Distribuição por Responsável (no modo Indicadores ou Completo) */}
                {generatedReport.indicators.byAssignee.length > 0 && (
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                    <div className="px-3.5 py-2 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Carga e Entregas por Responsável
                    </div>
                    <table className="w-full min-w-[400px] text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                          <th className="py-1.5 px-3.5 font-medium">Responsável</th>
                          <th className="py-1.5 px-3 text-right font-medium">Total</th>
                          <th className="py-1.5 px-3 text-right font-medium">Concluídas</th>
                          <th className="py-1.5 px-3.5 text-right font-medium">Em atraso</th>
                        </tr>
                      </thead>
                      <tbody>
                        {generatedReport.indicators.byAssignee.map((a) => (
                          <tr key={a.id} className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0">
                            <td className="py-1.5 px-3.5 text-[#111827] dark:text-[#F1F5F9]">{a.name}</td>
                            <td className="py-1.5 px-3 text-right font-mono tabular-nums">
                              {a.total}
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono tabular-nums text-[#15803D] dark:text-[#86EFAC]">
                              {a.completed}
                            </td>
                            <td
                              className={`py-1.5 px-3.5 text-right font-mono tabular-nums ${
                                a.delayed > 0 ? 'text-[#DC2626] dark:text-[#F87171] font-semibold' : 'text-[#6B7280] dark:text-[#94A3B8]'
                              }`}
                            >
                              {a.delayed}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* SEÇÃO DE CRONOGRAMA (Cronograma ou Completo — separado por lista) */}
            {(generatedReport.reportType === 'cronograma' ||
              generatedReport.reportType === 'completo') && (
              <section className="space-y-5">
                <h2 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9] border-b border-[#E4E6EB] dark:border-[#252C38] pb-1.5">
                  Cronograma e Execução do Período (
                  <span className="font-mono tabular-nums font-normal text-[13px]">
                    {formatBRDate(generatedReport.period.startISO)} a{' '}
                    {formatBRDate(generatedReport.period.endISO)}
                  </span>
                  )
                </h2>

                {generatedReport.byListSections.length === 0 ? (
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-4 py-3 text-[12px] text-[#6B7280] dark:text-[#94A3B8] rounded-[2px]">
                    Nenhuma lista disponível para este escopo.
                  </div>
                ) : (
                  <div className="space-y-5">
                    {generatedReport.byListSections.map((sec) => {
                      const headingTitle = sec.projectName
                        ? `${sec.projectName} · ${sec.listName}`
                        : sec.listName;
                      return (
                        <div
                          key={sec.listId}
                          data-testid={`schedule-report-list-${sec.listId}`}
                          className="border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden"
                        >
                          <div className="px-4 py-2.5 bg-[#F3F4F6] dark:bg-[#1E2430] border-b border-[#D1D5DB] dark:border-[#303847] flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                                Lista: {headingTitle}
                              </h3>
                              <span className="px-1.5 py-0.5 text-[10px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8] rounded-[2px]">
                                {sec.listTypeLabel}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono font-medium text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
                              {sec.progressPercent}% concluída ({sec.completedTotalCount}/
                              {sec.totalItems})
                            </span>
                          </div>

                          <div className="p-4 space-y-4 bg-white dark:bg-[#161B22]">
                            {/* 1. Previstas */}
                            <div className="space-y-1.5">
                              <h4 className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                                Conforme cronograma, as atividades previstas para o período eram:
                              </h4>
                              {sec.plannedItems.length === 0 ? (
                                <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] bg-[#F9FAFB] dark:bg-[#1C212B] border border-[#E4E6EB] dark:border-[#252C38] px-3 py-2 rounded-[2px]">
                                  Nenhuma atividade prevista com vencimento neste período nesta lista.
                                </p>
                              ) : (
                                <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                                  <table className="w-full min-w-[480px] text-left border-collapse text-[12px]">
                                    <thead>
                                      <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                                        <th className="py-1.5 px-3 font-medium">Atividade</th>
                                        <th className="py-1.5 px-2 font-medium">Responsável</th>
                                        <th className="py-1.5 px-2 font-medium">Situação</th>
                                        <th className="py-1.5 px-3 text-right font-medium">Prazo</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {sec.plannedItems.map((row) => (
                                        <tr
                                          key={row.item.id}
                                          className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0"
                                        >
                                          <td className="py-1.5 px-3 text-[#111827] dark:text-[#F1F5F9] font-medium">
                                            <span className="text-[10px] font-mono uppercase text-[#6B7280] dark:text-[#94A3B8] mr-1.5">
                                              {row.itemTypeLabel}
                                            </span>
                                            {row.item.name}
                                          </td>
                                          <td className="py-1.5 px-2 text-[#4B5563] dark:text-[#94A3B8]">
                                            {row.assigneeName}
                                          </td>
                                          <td className="py-1.5 px-2">
                                            <span
                                              className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded-[2px] whitespace-nowrap ${
                                                STATUS_STYLE[row.effectiveStatus]
                                              }`}
                                            >
                                              {row.statusLabel}
                                            </span>
                                          </td>
                                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-[#374151] dark:text-[#CBD5E1]">
                                            {row.dueDateLabel}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>

                            {/* 2. Realizadas */}
                            <div className="space-y-1.5">
                              <h4 className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                                Foram realizadas estas no período:
                              </h4>
                              {sec.completedItems.length === 0 ? (
                                <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] bg-[#F9FAFB] dark:bg-[#1C212B] border border-[#E4E6EB] dark:border-[#252C38] px-3 py-2 rounded-[2px]">
                                  Nenhuma atividade concluída neste período nesta lista.
                                </p>
                              ) : (
                                <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                                  <table className="w-full min-w-[440px] text-left border-collapse text-[12px]">
                                    <thead>
                                      <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                                        <th className="py-1.5 px-3 font-medium">
                                          Atividade Concluída
                                        </th>
                                        <th className="py-1.5 px-2 font-medium">Responsável</th>
                                        <th className="py-1.5 px-3 text-right font-medium">
                                          Data de Conclusão
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {sec.completedItems.map((row) => (
                                        <tr
                                          key={row.item.id}
                                          className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0"
                                        >
                                          <td className="py-1.5 px-3 text-[#111827] dark:text-[#F1F5F9] font-medium">
                                            <span className="text-[10px] font-mono uppercase text-[#15803D] dark:text-[#86EFAC] mr-1.5">
                                              {row.itemTypeLabel}
                                            </span>
                                            {row.item.name}
                                          </td>
                                          <td className="py-1.5 px-2 text-[#4B5563] dark:text-[#94A3B8]">
                                            {row.assigneeName}
                                          </td>
                                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-[#15803D] dark:text-[#86EFAC]">
                                            {formatBRDate(
                                              row.completionDateISO ?? row.item.dueDate
                                            )}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>

                            {/* 3. Adiantadas */}
                            {sec.earlyItems.length > 0 && (
                              <div className="space-y-1.5">
                                <h4 className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                                  Atividades adiantadas no período:
                                </h4>
                                <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-x-auto">
                                  <table className="w-full min-w-[480px] text-left border-collapse text-[12px]">
                                    <thead>
                                      <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                                        <th className="py-1.5 px-3 font-medium">
                                          Atividade Adiantada
                                        </th>
                                        <th className="py-1.5 px-2 font-medium">Responsável</th>
                                        <th className="py-1.5 px-2 text-right font-medium">
                                          Previsto
                                        </th>
                                        <th className="py-1.5 px-3 text-right font-medium">
                                          Concluída em
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {sec.earlyItems.map((row) => (
                                        <tr
                                          key={row.item.id}
                                          className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0"
                                        >
                                          <td className="py-1.5 px-3 text-[#111827] dark:text-[#F1F5F9] font-medium">
                                            <span className="text-[10px] font-mono uppercase text-[#2563EB] dark:text-[#60A5FA] mr-1.5">
                                              {row.itemTypeLabel}
                                            </span>
                                            {row.item.name}
                                          </td>
                                          <td className="py-1.5 px-2 text-[#4B5563] dark:text-[#94A3B8]">
                                            {row.assigneeName}
                                          </td>
                                          <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[#6B7280] dark:text-[#94A3B8]">
                                            {row.dueDateLabel}
                                          </td>
                                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-[#2563EB] dark:text-[#60A5FA]">
                                            {formatBRDate(row.completionDateISO)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}

                            {/* 4. Atrasadas e Motivos */}
                            <div className="space-y-1.5">
                              <h4 className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                                {sec.delayedItems.length > 0
                                  ? 'Tais atividades estão atrasadas pelos seguintes motivos:'
                                  : 'Situação de atrasos no período:'}
                              </h4>
                              {sec.delayedItems.length === 0 ? (
                                <div className="border border-[#BBF7D0] dark:border-[#15803D]/50 bg-[#F0FDF4] dark:bg-[#052E16]/55 px-3 py-2 text-[12px] text-[#15803D] dark:text-[#86EFAC] rounded-[2px]">
                                  Nenhuma atividade em atraso identificada nesta lista para o período selecionado.
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  {sec.delayedItems.map((row) => (
                                    <div
                                      key={row.item.id}
                                      className="border border-[#FECACA] dark:border-[#B91C1C]/50 bg-[#FEF2F2]/50 p-3 rounded-[2px] space-y-1"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                                          [{row.itemTypeLabel}] {row.item.name}
                                        </div>
                                        <div className="text-[11px] font-mono text-[#DC2626] dark:text-[#F87171] tabular-nums">
                                          Prazo: {row.dueDateLabel} · {row.daysOverdue} dia(s) de atraso
                                        </div>
                                      </div>
                                      <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                                        Responsável: {row.assigneeName}
                                      </div>
                                      <div className="text-[12px] text-[#7F1D1D] dark:text-[#FECACA] pt-1">
                                        <span className="font-semibold">Motivo:</span>{' '}
                                        {row.delayReason || 'Motivo não informado.'}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* PENDÊNCIAS E ENTRAVES (OPCIONAL) */}
            {generatedReport.includeImpediments && (
              <section
                data-testid="report-impediments-preview"
                className="space-y-2"
              >
                <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FBBF24]" />
                  <span>Pendências e Entraves ({generatedReport.impediments.length})</span>
                </h2>
                {generatedReport.impediments.length === 0 ? (
                  <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] px-3 py-2 rounded-[2px]">
                    Nenhuma pendência ou entrave registrado para este escopo.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
                    <table className="w-full text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                          <th className="px-3 py-2 font-medium w-[110px]">Situação</th>
                          <th className="px-3 py-2 font-medium">Pendência / Entrave</th>
                          <th className="px-3 py-2 font-medium w-[170px]">Com quem ocorreu</th>
                          <th className="px-3 py-2 font-medium w-[230px]">Atividade / Origem</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F3F5] dark:divide-[#1E2430]">
                        {generatedReport.impediments.map((imp) => (
                          <tr key={`${imp.itemId}:${imp.id}`}>
                            <td
                              className={`px-3 py-2 font-medium whitespace-nowrap ${
                                imp.resolved
                                  ? 'text-[#15803D] dark:text-[#86EFAC]'
                                  : 'text-[#B45309] dark:text-[#FBBF24]'
                              }`}
                            >
                              {imp.statusLabel}
                            </td>
                            <td className="px-3 py-2 text-[#111827] dark:text-[#F1F5F9]">
                              {imp.description}
                            </td>
                            <td className="px-3 py-2 text-[#4B5563] dark:text-[#94A3B8]">
                              {imp.partyLabel}
                            </td>
                            <td className="px-3 py-2 text-[#4B5563] dark:text-[#94A3B8]">
                              <span className="font-medium text-[#111827] dark:text-[#F1F5F9]">
                                [{imp.itemTypeLabel}] {imp.itemName}
                              </span>
                              <div className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                                {imp.containerName}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* PONTOS DE ATENÇÃO */}
            {generatedReport.attentionPoints && (
              <section
                data-testid="report-attention-preview"
                className="border border-[#FCD34D] bg-[#FFFBEB] dark:bg-[#451A03]/50 p-4 rounded-[2px] space-y-1.5"
              >
                <h2 className="text-[13px] font-semibold text-[#92400E] dark:text-[#FCD34D]">
                  Pontos de Atenção
                </h2>
                <p className="text-[12px] text-[#78350F] dark:text-[#FDE68A] whitespace-pre-wrap leading-relaxed">
                  {generatedReport.attentionPoints}
                </p>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return createPortal(modalContent, document.body);
}
