import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Diamond, FileDown, Printer, X } from 'lucide-react';
import type {
  ComputedProgress,
  Project,
  ProjectPlanning,
  ProjectScheduleGovernance,
  TaskList,
  User,
  WorkItem,
} from '../types/pm';
import { buildExecutiveStatusReportData } from '../domain/executiveStatusReport';
import { exportExecutiveStatusReportPDF } from '../utils/pdfReport';
import { nowTimestamp } from '../utils/format';

interface ExecutiveStatusReportModalProps {
  project: Project;
  teamName: string;
  lists: TaskList[];
  projectItems: WorkItem[];
  allItems: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  usersById: Record<string, User>;
  planning: ProjectPlanning;
  governance?: ProjectScheduleGovernance;
  authorName: string;
  referenceDateISO: string;
  canIncludeImpediments?: boolean;
  onClose: () => void;
}

export function ExecutiveStatusReportModal({
  project,
  teamName,
  lists,
  projectItems,
  allItems,
  progressMap,
  usersById,
  planning,
  governance,
  authorName,
  referenceDateISO,
  canIncludeImpediments = true,
  onClose,
}: ExecutiveStatusReportModalProps) {
  const [executiveNotes, setExecutiveNotes] = useState('');
  const [includeImpediments, setIncludeImpediments] = useState(false);
  const [generatedAt] = useState(() => nowTimestamp());
  const [snapshotNowMs] = useState(() => Date.now());

  const totalImpedimentsCount = useMemo(
    () => projectItems.reduce((acc, it) => acc + (it.impediments?.length ?? 0), 0),
    [projectItems]
  );

  useEffect(() => {
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const report = useMemo(
    () =>
      buildExecutiveStatusReportData({
        project,
        teamName,
        lists,
        projectItems,
        allItems,
        progressMap,
        usersById,
        planning,
        governance,
        authorName,
        referenceDateISO,
        generatedAt,
        nowMs: snapshotNowMs,
        executiveNotes,
        includeImpediments: canIncludeImpediments && includeImpediments,
      }),
    [
      project,
      teamName,
      lists,
      projectItems,
      allItems,
      progressMap,
      usersById,
      planning,
      governance,
      authorName,
      referenceDateISO,
      generatedAt,
      snapshotNowMs,
      executiveNotes,
      canIncludeImpediments,
      includeImpediments,
    ]
  );

  const healthColorClass =
    report.health.status === 'critico'
      ? 'text-[#DC2626] dark:text-[#F87171]'
      : report.health.status === 'atencao'
        ? 'text-[#D97706] dark:text-[#FBBF24]'
        : 'text-[#16A34A] dark:text-[#4ADE80]';

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="executive-status-report-title"
      data-report-modal="true"
      data-testid="executive-status-report-modal"
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-5 print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] overflow-hidden print:max-w-none print:max-h-none print:border-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra superior de ações (oculta na impressão) */}
        <div className="px-5 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-3 shrink-0 print:hidden">
          <div className="min-w-0">
            <h2
              id="executive-status-report-title"
              className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]"
            >
              Status Report Executivo
            </h2>
            <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
              {project.name} · Pronto para apresentação, impressão ou exportação em PDF
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="print-status-report-btn"
              onClick={() => window.print()}
              className="h-8 px-3 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir</span>
            </button>
            <button
              type="button"
              data-testid="download-status-report-pdf-btn"
              onClick={() => exportExecutiveStatusReportPDF(report)}
              className="h-8 px-3 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[4px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Baixar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar Status Report Executivo"
              className="p-1.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9] rounded-[4px] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Comentário executivo e opções (ocultos na impressão; seu conteúdo entra no documento abaixo) */}
        <div className="px-5 py-3 bg-white dark:bg-[#161B22] border-b border-[#E4E6EB] dark:border-[#252C38] shrink-0 print:hidden space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="executive-status-notes"
              className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8]"
            >
              Considerações Executivas / Próximos Passos (opcional — incluído no PDF e impressão)
            </label>
            {canIncludeImpediments && (
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] cursor-pointer select-none">
                <input
                  type="checkbox"
                  data-testid="executive-include-impediments-checkbox"
                  checked={includeImpediments}
                  onChange={(e) => setIncludeImpediments(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#18191C] rounded-[2px] cursor-pointer"
                />
                <span>Incluir pendências e entraves ({totalImpedimentsCount})</span>
              </label>
            )}
          </div>
          <textarea
            id="executive-status-notes"
            rows={2}
            value={executiveNotes}
            onChange={(e) => setExecutiveNotes(e.target.value)}
            placeholder="Ex.: Homologação concluída com o time financeiro; aprovação final prevista para sexta-feira..."
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#0E1117] text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#9CA3AF] dark:placeholder:text-[#64748B] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA] resize-none"
          />
        </div>

        {/* Folha do Relatório (Imprimível) */}
        <div
          id="executive-status-report-printable"
          className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9]"
        >
          {/* Cabeçalho do documento */}
          <header className="border-b border-[#D1D5DB] dark:border-[#303847] pb-4 flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                {report.teamName} · Status Report Executivo · {report.governanceLabel}
              </div>
              <h1 className="text-[22px] font-semibold tracking-[-0.015em] text-[#111827] dark:text-[#F1F5F9] leading-tight">
                {report.project.name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
                <span className={`font-semibold ${healthColorClass}`}>
                  Situação: {report.health.label}
                </span>
                <span className="text-[#9CA3AF]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#4B5563] dark:text-[#94A3B8]">{report.health.summary}</span>
              </div>
            </div>
            <div className="text-left sm:text-right text-[11px] text-[#6B7280] dark:text-[#94A3B8] space-y-0.5 shrink-0 tabular-nums">
              <div>Referência: {report.referenceDateLabel}</div>
              <div>Emitido em: {report.generatedAt}</div>
              <div>Responsável: {report.authorName}</div>
            </div>
          </header>

          {/* Resumo Executivo e Escopo */}
          {(report.scopeDeclaration || report.executiveNotes) && (
            <section className="space-y-2.5">
              <h3 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Resumo Executivo e Escopo
              </h3>
              {report.scopeDeclaration && (
                <p className="text-[12px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                  {report.scopeDeclaration}
                </p>
              )}
              {report.executiveNotes && (
                <div className="p-3 bg-[#F9FAFB] dark:bg-[#1C212B] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] text-[12px] text-[#111827] dark:text-[#F1F5F9] whitespace-pre-line">
                  <div className="text-[11px] font-semibold text-[#4B5563] dark:text-[#94A3B8] mb-1">
                    Considerações e Próximos Passos
                  </div>
                  {report.executiveNotes}
                </div>
              )}
            </section>
          )}

          {/* KPI Strip (4 colunas) */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
              <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">Progresso Geral</div>
              <div className="mt-1 text-[22px] font-semibold text-[#16A34A] dark:text-[#4ADE80] tabular-nums">
                {report.kpis.overallProgressPercent}%
              </div>
              <div className="mt-0.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
                {report.kpis.totalCompletedItems}/{report.kpis.totalItems} itens concluídos
              </div>
            </div>

            <div className="p-3.5 border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
              <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">Marcos Atingidos</div>
              <div className="mt-1 text-[22px] font-semibold text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
                {report.kpis.marcosCompleted}/{report.kpis.marcosTotal}
              </div>
              <div className="mt-0.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
                {report.kpis.etapasCompleted}/{report.kpis.etapasTotal} etapas ·{' '}
                {report.kpis.tarefasCompleted}/{report.kpis.tarefasTotal} tarefas
              </div>
            </div>

            <div className="p-3.5 border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
              <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">Prazos Críticos</div>
              <div
                className={`mt-1 text-[22px] font-semibold tabular-nums ${
                  report.kpis.overdueCount > 0
                    ? 'text-[#DC2626] dark:text-[#F87171]'
                    : 'text-[#111827] dark:text-[#F1F5F9]'
                }`}
              >
                {report.kpis.overdueCount}
              </div>
              <div className="mt-0.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
                em atraso · {report.kpis.due15dCount} a vencer em 15d
              </div>
            </div>

            <div className="p-3.5 border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
              <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">Horas Apontadas</div>
              <div className="mt-1 text-[22px] font-semibold text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                {report.kpis.totalLoggedLabel}
              </div>
              <div className="mt-0.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
                {report.kpis.activeRisksCount} risco(s) · {report.kpis.highRisksCount} alto(s)
              </div>
            </div>
          </section>

          {/* Andamento por Lista / Cronograma */}
          <section className="space-y-2">
            <h3 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              Andamento por Lista / Cronograma
            </h3>
            {report.listsSummary.length === 0 ? (
              <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                Nenhuma lista incluída em relatórios neste projeto.
              </p>
            ) : (
              <div className="overflow-x-auto border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                      <th className="px-3 py-2 font-medium">Lista</th>
                      <th className="px-3 py-2 font-medium">Tipo</th>
                      <th className="px-3 py-2 font-medium text-right">Concluídos</th>
                      <th className="px-3 py-2 font-medium text-right">Em Atraso</th>
                      <th className="px-3 py-2 font-medium text-right">Horas</th>
                      <th className="px-3 py-2 font-medium text-right">Avanço</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F3F5] dark:divide-[#1E2430]">
                    {report.listsSummary.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2 font-medium text-[#111827] dark:text-[#F1F5F9]">
                          {row.name}
                        </td>
                        <td className="px-3 py-2 text-[#4B5563] dark:text-[#94A3B8]">
                          {row.listTypeLabel}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {row.completedItems}/{row.totalItems}
                        </td>
                        <td
                          className={`px-3 py-2 text-right tabular-nums ${
                            row.delayedItems > 0
                              ? 'text-[#DC2626] dark:text-[#F87171] font-medium'
                              : 'text-[#6B7280] dark:text-[#94A3B8]'
                          }`}
                        >
                          {row.delayedItems}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-[#4B5563] dark:text-[#94A3B8]">
                          {row.loggedLabel}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-semibold">
                          {row.progressPercent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Marcos do Projeto */}
          <section className="space-y-2">
            <h3 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              Marcos do Projeto ({report.milestones.length})
            </h3>
            {report.milestones.length === 0 ? (
              <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                Nenhum marco cadastrado neste projeto.
              </p>
            ) : (
              <div className="overflow-x-auto border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                      <th className="px-3 py-2 font-medium">Marco</th>
                      <th className="px-3 py-2 font-medium">Lista</th>
                      <th className="px-3 py-2 font-medium">Responsável</th>
                      <th className="px-3 py-2 font-medium text-right">Prazo</th>
                      <th className="px-3 py-2 font-medium text-right">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F3F5] dark:divide-[#1E2430]">
                    {report.milestones.map((m) => (
                      <tr key={m.id}>
                        <td className="px-3 py-2 font-medium text-[#111827] dark:text-[#F1F5F9]">
                          <span className="inline-flex items-center gap-1.5">
                            <Diamond className="w-3 h-3 text-[#B45309] dark:text-[#FCD34D] shrink-0" />
                            <span>{m.name}</span>
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[#4B5563] dark:text-[#94A3B8]">
                          {m.listName}
                        </td>
                        <td className="px-3 py-2 text-[#4B5563] dark:text-[#94A3B8]">
                          {m.assigneeName}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{m.dueDateLabel}</td>
                        <td
                          className={`px-3 py-2 text-right font-medium ${
                            m.status === 'atingido'
                              ? 'text-[#16A34A] dark:text-[#4ADE80]'
                              : m.status === 'atrasado'
                                ? 'text-[#DC2626] dark:text-[#F87171]'
                                : 'text-[#4B5563] dark:text-[#94A3B8]'
                          }`}
                        >
                          {m.statusLabel}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Pendências em Atraso e Próximos Vencimentos (15d) */}
          <section className="space-y-2">
            <h3 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              Pendências em Atraso e Próximos Vencimentos (15 dias)
            </h3>
            {report.attentionItems.length === 0 ? (
              <p className="text-[12px] text-[#16A34A] dark:text-[#4ADE80]">
                Nenhuma pendência em atraso ou com vencimento nos próximos 15 dias.
              </p>
            ) : (
              <div className="overflow-x-auto border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                      <th className="px-3 py-2 font-medium">Atividade</th>
                      <th className="px-3 py-2 font-medium">Responsável</th>
                      <th className="px-3 py-2 font-medium">Prioridade</th>
                      <th className="px-3 py-2 font-medium text-right">Prazo</th>
                      <th className="px-3 py-2 font-medium text-right">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F3F5] dark:divide-[#1E2430]">
                    {report.attentionItems.map((it) => (
                      <tr key={it.id}>
                        <td className="px-3 py-2">
                          <span className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8] mr-1.5">
                            {it.itemTypeLabel}
                          </span>
                          <span className="font-medium text-[#111827] dark:text-[#F1F5F9]">
                            {it.name}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[#4B5563] dark:text-[#94A3B8]">
                          {it.assigneeName}
                        </td>
                        <td className="px-3 py-2 text-[#4B5563] dark:text-[#94A3B8]">
                          {it.priorityLabel}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{it.dueDateLabel}</td>
                        <td
                          className={`px-3 py-2 text-right tabular-nums font-medium ${
                            it.isOverdue
                              ? 'text-[#DC2626] dark:text-[#F87171]'
                              : 'text-[#D97706] dark:text-[#FBBF24]'
                          }`}
                        >
                          {it.isOverdue ? `+${it.daysDelta}d atraso` : `Em ${it.daysDelta}d`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Riscos do Planejamento & Horas por Colaborador */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-7 space-y-2">
              <h3 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Riscos Ativos do Planejamento ({report.risks.length})
              </h3>
              {report.risks.length === 0 ? (
                <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                  Nenhum risco cadastrado na aba Planejamento.
                </p>
              ) : (
                <div className="overflow-x-auto border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                        <th className="px-3 py-2 font-medium">Risco</th>
                        <th className="px-3 py-2 font-medium">Nível</th>
                        <th className="px-3 py-2 font-medium">Mitigação</th>
                        <th className="px-3 py-2 font-medium">Responsável</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5] dark:divide-[#1E2430]">
                      {report.risks.map((risk) => (
                        <tr key={risk.id}>
                          <td className="px-3 py-2 font-medium text-[#111827] dark:text-[#F1F5F9]">
                            {risk.risco}
                          </td>
                          <td
                            className={`px-3 py-2 font-medium whitespace-nowrap ${
                              risk.nivel === 'alto'
                                ? 'text-[#DC2626] dark:text-[#F87171]'
                                : risk.nivel === 'medio'
                                  ? 'text-[#D97706] dark:text-[#FBBF24]'
                                  : 'text-[#16A34A] dark:text-[#4ADE80]'
                            }`}
                          >
                            {risk.nivel === 'alto'
                              ? 'Alto'
                              : risk.nivel === 'medio'
                                ? 'Médio'
                                : 'Baixo'}
                          </td>
                          <td className="px-3 py-2 text-[#4B5563] dark:text-[#94A3B8]">
                            {risk.remediacao || '—'}
                          </td>
                          <td className="px-3 py-2 text-[#4B5563] dark:text-[#94A3B8]">
                            {risk.responsavel || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="lg:col-span-5 space-y-2">
              <h3 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Horas Registradas por Colaborador
              </h3>
              {report.timeByCollaborator.length === 0 ? (
                <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                  Nenhum apontamento de horas registrado neste projeto.
                </p>
              ) : (
                <div className="overflow-x-auto border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                        <th className="px-3 py-2 font-medium">Colaborador</th>
                        <th className="px-3 py-2 font-medium text-right">Sessões</th>
                        <th className="px-3 py-2 font-medium text-right">Tempo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5] dark:divide-[#1E2430]">
                      {report.timeByCollaborator.map((entry) => (
                        <tr key={entry.userId}>
                          <td className="px-3 py-2 font-medium text-[#111827] dark:text-[#F1F5F9]">
                            {entry.userName}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-[#4B5563] dark:text-[#94A3B8]">
                            {entry.sessionCount}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-semibold">
                            {entry.formattedDuration}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Pendências e Entraves (opcional) */}
          {report.includeImpediments && (
            <section
              data-testid="executive-impediments-section"
              className="space-y-2"
            >
              <h3 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FBBF24]" />
                <span>Pendências e Entraves ({report.impediments.length})</span>
              </h3>
              {report.impediments.length === 0 ? (
                <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                  Nenhuma pendência ou entrave registrado neste projeto.
                </p>
              ) : (
                <div className="overflow-x-auto border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                        <th className="px-3 py-2 font-medium w-[110px]">Situação</th>
                        <th className="px-3 py-2 font-medium">Pendência / Entrave</th>
                        <th className="px-3 py-2 font-medium w-[170px]">Com quem ocorreu</th>
                        <th className="px-3 py-2 font-medium w-[220px]">Atividade / Lista</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5] dark:divide-[#1E2430]">
                      {report.impediments.map((imp) => (
                        <tr key={`${imp.itemId}:${imp.id}`}>
                          <td
                            className={`px-3 py-2 font-medium whitespace-nowrap ${
                              imp.resolved
                                ? 'text-[#16A34A] dark:text-[#4ADE80]'
                                : 'text-[#D97706] dark:text-[#FBBF24]'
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
                              {imp.listName}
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
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
