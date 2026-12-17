import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer, X } from 'lucide-react';
import type {
  ComputedProgress,
  EffortConfig,
  Project,
  Team,
  User,
  WorkItem,
} from '../types/pm';
import {
  buildAllocationReportData,
  formatEffortHours,
  type AllocationZone,
  type TeamAllocationResult,
} from '../domain/effortAllocation';
import { formatBRDate } from '../domain/reports';
import { STATUS_LABEL } from '../utils/format';
import { exportAllocationReportPDF } from '../utils/pdfReport';

interface AllocationReportModalProps {
  teams: Team[];
  projects: Project[];
  items: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  users: User[];
  effortConfig: EffortConfig;
  referenceDateISO: string;
  authorName: string;
  onClose: () => void;
}

const ZONE_FILL: Record<AllocationZone, string> = {
  overloaded: '#DC2626',
  ideal: '#16A34A',
  underutilized: '#60A5FA',
};

function AllocationMiniChart({
  title,
  series,
}: {
  title: string;
  series: TeamAllocationResult;
}) {
  const width = 320;
  const height = 148;
  const padL = 34;
  const padR = 8;
  const padT = 16;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const baseY = padT + plotH;

  const maxY = Math.max(series.maxYHours, 8);
  const yOf = (val: number) => {
    const clamped = Math.max(0, Math.min(val, maxY));
    return baseY - (clamped / maxY) * plotH;
  };

  const buckets = series.buckets;
  const count = Math.max(1, buckets.length);
  const slotW = plotW / count;
  const barW = Math.max(8, Math.min(24, slotW * 0.58));

  const yTicks = [0, Math.round((maxY / 2) * 10) / 10, maxY];

  const linePoints = buckets
    .map((b, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const cy = yOf(b.allocatedHours);
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(' ');

  const labelStep = buckets.length > 8 ? 2 : 1;

  return (
    <div className="border border-[#D1D5DB] rounded-[2px] bg-white p-2.5 flex flex-col">
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <span className="text-[11px] font-semibold text-[#111827]">{title}</span>
        <span className="text-[10px] font-mono tabular-nums text-[#6B7280]">
          {formatEffortHours(series.totalRemainingHoursInHorizon)} /{' '}
          {formatEffortHours(series.totalCapacityHoursInHorizon)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title}
        className="w-full h-auto"
      >
        {/* Gridlines Y */}
        {yTicks.map((tick) => {
          const y = yOf(tick);
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#EEF0F3"
                strokeWidth={1}
              />
              <text
                x={padL - 4}
                y={y + 3}
                textAnchor="end"
                fill="#6B7280"
                fontSize={8.5}
                fontFamily="monospace"
              >
                {formatEffortHours(tick)}
              </text>
            </g>
          );
        })}

        {/* Faixa ideal (per-bucket so partial first month scales accurately) */}
        {buckets.map((b, idx) => {
          const bx = padL + idx * slotW;
          const topIdeal = yOf(b.idealMaxHours);
          const bottomIdeal = yOf(b.idealMinHours);
          const capY = yOf(b.capacityHours);
          return (
            <g key={`band-${b.key}`}>
              {b.idealMaxHours > b.idealMinHours && (
                <>
                  <rect
                    x={bx + 1}
                    y={topIdeal}
                    width={Math.max(2, slotW - 2)}
                    height={Math.max(1, bottomIdeal - topIdeal)}
                    fill="#16A34A"
                    fillOpacity={0.11}
                  />
                  <line
                    x1={bx + 1}
                    y1={topIdeal}
                    x2={bx + slotW - 1}
                    y2={topIdeal}
                    stroke="#16A34A"
                    strokeWidth={0.9}
                    strokeDasharray="3 2"
                  />
                </>
              )}
              {b.capacityHours > 0 && (
                <line
                  x1={bx + 1}
                  y1={capY}
                  x2={bx + slotW - 1}
                  y2={capY}
                  stroke="#9CA3AF"
                  strokeWidth={0.8}
                  strokeDasharray="2 2"
                />
              )}
            </g>
          );
        })}

        {/* Bars & Labels */}
        {buckets.map((b, idx) => {
          const cx = padL + idx * slotW + slotW / 2;
          const topY = yOf(b.allocatedHours);
          const barH = Math.max(b.allocatedHours > 0 ? 2.5 : 1, baseY - topY);
          const fill = b.allocatedHours === 0 ? '#D1D5DB' : ZONE_FILL[b.zone];
          const showLabel = idx % labelStep === 0 || idx === buckets.length - 1;
          const shortXLabel =
            series.granularity === 'week' ? (b.label.split('–')[0] ?? b.label) : b.label;

          return (
            <g key={b.key}>
              <rect
                x={cx - barW / 2}
                y={baseY - barH}
                width={barW}
                height={barH}
                rx={1.5}
                fill={fill}
                fillOpacity={0.9}
              />
              {b.allocatedHours > 0 && (
                <text
                  x={cx}
                  y={Math.max(padT + 7, topY - 3)}
                  textAnchor="middle"
                  fill={b.zone === 'overloaded' ? '#DC2626' : '#374151'}
                  fontSize={7.5}
                  fontFamily="monospace"
                  fontWeight={600}
                >
                  {formatEffortHours(b.allocatedHours)}
                </text>
              )}
              {showLabel && (
                <text
                  x={cx}
                  y={baseY + 12}
                  textAnchor="middle"
                  fill="#4B5563"
                  fontSize={7.5}
                  fontFamily="monospace"
                >
                  {shortXLabel}
                </text>
              )}
              {series.granularity === 'month' && (
                <text
                  x={cx}
                  y={baseY + 21}
                  textAnchor="middle"
                  fill="#9CA3AF"
                  fontSize={6.5}
                >
                  {b.sublabel}
                </text>
              )}
            </g>
          );
        })}

        {/* Trend polyline */}
        {buckets.length > 1 && (
          <polyline
            fill="none"
            points={linePoints}
            stroke="#18191C"
            strokeOpacity={0.8}
            strokeWidth={1.25}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Baseline */}
        <line
          x1={padL}
          y1={baseY}
          x2={width - padR}
          y2={baseY}
          stroke="#D1D5DB"
          strokeWidth={1}
        />
      </svg>
    </div>
  );
}

export function AllocationReportModal({
  teams,
  projects,
  items,
  progressMap,
  users,
  effortConfig,
  referenceDateISO,
  authorName,
  onClose,
}: AllocationReportModalProps) {
  const [monthsCount, setMonthsCount] = useState<6 | 12>(6);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const generatedAt = useMemo(() => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} às ${hh}:${min}`;
  }, []);

  const report = useMemo(
    () =>
      buildAllocationReportData({
        teams,
        projects,
        items,
        progressMap,
        users,
        effortConfig,
        referenceDateISO,
        generatedAt,
        authorName,
        monthsCount,
      }),
    [
      teams,
      projects,
      items,
      progressMap,
      users,
      effortConfig,
      referenceDateISO,
      generatedAt,
      authorName,
      monthsCount,
    ]
  );

  const showTeamColumn = report.scopeTeams.length > 1;

  return createPortal(
    <div
      data-report-modal="true"
      data-testid="allocation-report-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`Relatório de Alocação — ${report.scopeTitle}`}
      className="fixed inset-0 z-50 bg-black/55 flex flex-col overflow-hidden print:static print:bg-white print:block"
    >
      {/* Barra superior (oculta na impressão) */}
      <div className="print:hidden bg-[#18191C] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0 border-b border-white/10">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold truncate">
            Relatório de Alocação e Previsão de Capacidade — {report.scopeTitle}
          </div>
          <div className="text-[11px] text-white/65">
            Gráficos diário, semanal e mensal por colaborador · Previsão mensal de equipe mínima
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Horizonte mensal do relatório"
            className="inline-flex border border-white/20 rounded-[2px] overflow-hidden"
          >
            {([6, 12] as const).map((m) => (
              <button
                key={m}
                type="button"
                data-testid={`allocation-report-months-${m}`}
                aria-pressed={monthsCount === m}
                onClick={() => setMonthsCount(m)}
                className={`px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                  monthsCount === m
                    ? 'bg-white text-[#111827]'
                    : 'bg-transparent text-white/80 hover:bg-white/10'
                }`}
              >
                {m} meses
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid="allocation-report-print-btn"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-medium border border-white/25 text-white hover:bg-white/10 rounded-[2px] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir</span>
          </button>

          <button
            type="button"
            data-testid="allocation-report-pdf-btn"
            onClick={() => exportAllocationReportPDF(report)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-[2px] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar PDF</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar relatório de alocação"
            className="p-1.5 text-white/75 hover:text-white hover:bg-white/10 rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Corpo imprimível em tema claro */}
      <div className="flex-1 overflow-y-auto bg-[#F3F4F6] p-4 sm:p-6 print:p-0 print:bg-white print:overflow-visible">
        <div className="max-w-[1060px] mx-auto bg-white text-[#111827] border border-[#D1D5DB] print:border-0 rounded-[2px] p-6 sm:p-8 print:p-4 space-y-6 shadow-sm print:shadow-none">
          {/* Cabeçalho do documento */}
          <header className="border-b border-[#E5E7EB] pb-4 flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#2563EB]">
                Relatório de Alocação, Esforço e Previsão de Capacidade
              </div>
              <h1 className="text-[20px] font-bold tracking-[-0.015em] text-[#111827]">
                {report.scopeTitle}
              </h1>
              <div className="text-[11.5px] text-[#4B5563]">
                Data-base:{' '}
                <strong className="font-mono text-[#111827]">
                  {formatBRDate(report.referenceDateISO)}
                </strong>{' '}
                · Gerado em {report.generatedAt} · Emitido por {report.authorName}
              </div>
            </div>

            <div className="text-left sm:text-right text-[10.5px] font-mono text-[#4B5563] bg-[#F9FAFB] border border-[#E5E7EB] rounded-[2px] px-3 py-2 space-y-0.5">
              <div>
                Escala: PP {formatEffortHours(report.config.PP)} · P{' '}
                {formatEffortHours(report.config.P)} · M {formatEffortHours(report.config.M)} · G{' '}
                {formatEffortHours(report.config.G)} · GG {formatEffortHours(report.config.GG)}
              </div>
              <div>
                Faixa ideal: {formatEffortHours(report.config.idealMinHours)}–
                {formatEffortHours(report.config.idealMaxHours)}/dia · Jornada:{' '}
                {formatEffortHours(report.config.dailyWorkHours)}/dia
              </div>
            </div>
          </header>

          {/* Resumo Executivo (4 KPIs) */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="border border-[#E5E7EB] bg-[#F9FAFB] rounded-[2px] p-3">
              <div className="text-[10.5px] font-medium text-[#6B7280]">Colaboradores Ativos</div>
              <div className="mt-1 text-[22px] font-bold font-mono tabular-nums text-[#111827]">
                {report.currentActiveCollaborators}
              </div>
              <div className="text-[10px] text-[#6B7280]">
                {report.scopeTeams.length} equipe(s) no escopo
              </div>
            </div>

            <div className="border border-[#E5E7EB] bg-[#F9FAFB] rounded-[2px] p-3">
              <div className="text-[10.5px] font-medium text-[#6B7280]">
                Pico Mínimo (Faixa Ideal)
              </div>
              <div
                data-testid="report-peak-min-ideal"
                className={`mt-1 text-[22px] font-bold font-mono tabular-nums ${
                  report.peakMinCollaboratorsIdeal > report.currentActiveCollaborators
                    ? 'text-[#DC2626]'
                    : 'text-[#15803D]'
                }`}
              >
                {report.peakMinCollaboratorsIdeal}
              </div>
              <div className="text-[10px] text-[#6B7280]">
                {report.peakMonthLabel
                  ? `Mês de pico: ${report.peakMonthLabel}`
                  : 'Sem demanda com prazo no horizonte'}
              </div>
            </div>

            <div className="border border-[#E5E7EB] bg-[#F9FAFB] rounded-[2px] p-3">
              <div className="text-[10.5px] font-medium text-[#6B7280]">
                Pico Mínimo (Cap. 100%)
              </div>
              <div className="mt-1 text-[22px] font-bold font-mono tabular-nums text-[#111827]">
                {report.peakMinCollaboratorsMaxCapacity}
              </div>
              <div className="text-[10px] text-[#6B7280]">
                Considerando {formatEffortHours(report.config.dailyWorkHours)}/dia útil
              </div>
            </div>

            <div className="border border-[#E5E7EB] bg-[#F9FAFB] rounded-[2px] p-3">
              <div className="text-[10.5px] font-medium text-[#6B7280]">
                Horas Restantes em Aberto
              </div>
              <div className="mt-1 text-[22px] font-bold font-mono tabular-nums text-[#111827]">
                {formatEffortHours(report.totalRemainingHoursAllOpen)}
              </div>
              <div className="text-[10px] text-[#6B7280]">
                {report.totalUnscheduledHours > 0
                  ? `${formatEffortHours(report.totalUnscheduledHours)} sem prazo · `
                  : ''}
                {report.totalMissingEffortItems} sem estimativa
              </div>
            </div>
          </section>

          {/* 1. Previsão Mensal de Quantidade Mínima de Colaboradores Necessários */}
          <section data-testid="allocation-report-monthly-forecast" className="space-y-2.5">
            <div className="border-b border-[#E5E7EB] pb-1.5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[14px] font-bold text-[#111827]">
                1. Previsão Mensal — Quantidade Mínima de Colaboradores Necessários
              </h2>
              <span className="text-[10.5px] text-[#6B7280]">
                Horizonte de {monthsCount} meses a partir de {formatBRDate(report.referenceDateISO)}
              </span>
            </div>

            <div className="overflow-x-auto border border-[#D1D5DB] rounded-[2px]">
              <table className="w-full min-w-[680px] text-left border-collapse text-[11.5px]">
                <thead>
                  <tr className="bg-[#F3F4F6] border-b border-[#D1D5DB] text-[10.5px] font-semibold text-[#4B5563]">
                    <th className="py-2 px-3">Mês</th>
                    <th className="py-2 px-2.5 text-right">Dias úteis</th>
                    <th className="py-2 px-2.5 text-right">Demanda estimada</th>
                    <th className="py-2 px-2.5 text-right">Cap. Ideal / colab.</th>
                    <th className="py-2 px-2.5 text-right">Mín. Colab. (Faixa ideal)</th>
                    <th className="py-2 px-2.5 text-right">Mín. Colab. (Cap. máx.)</th>
                    <th className="py-2 px-2.5 text-right">Equipe atual</th>
                    <th className="py-2 px-3 text-right">Saldo (Ideal)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {report.monthlyForecast.map((row) => (
                    <tr key={row.monthKey} className="hover:bg-[#F9FAFB]">
                      <td className="py-2 px-3 font-medium text-[#111827]">{row.fullLabel}</td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#4B5563]">
                        {row.businessDaysCount}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums font-semibold text-[#111827]">
                        {formatEffortHours(row.demandedHours)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#4B5563]">
                        {formatEffortHours(row.idealCapacityPerCollaborator)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-[#111827]">
                        {row.minCollaboratorsIdeal}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#374151]">
                        {row.minCollaboratorsMaxCapacity}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#4B5563]">
                        {row.currentActiveCollaborators}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                          row.balanceVsIdeal < 0 ? 'text-[#DC2626]' : 'text-[#15803D]'
                        }`}
                      >
                        {row.balanceVsIdeal < 0
                          ? `${row.balanceVsIdeal} (déficit)`
                          : `+${row.balanceVsIdeal}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-[10.5px] text-[#6B7280] leading-relaxed">
              Fórmula: <span className="font-mono">Mín. Faixa ideal = ⌈Horas demandadas ÷ (Dias úteis × {formatEffortHours(report.config.idealMaxHours)}/dia)⌉</span> e{' '}
              <span className="font-mono">Mín. Cap. máx. = ⌈Horas demandadas ÷ (Dias úteis × {formatEffortHours(report.config.dailyWorkHours)}/dia)⌉</span>.
              No mês corrente, são considerados os dias úteis restantes a partir da data-base.
            </p>
          </section>

          {/* 2. Detalhamento por Colaborador */}
          <section className="space-y-5">
            <div className="border-b border-[#E5E7EB] pb-1.5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[14px] font-bold text-[#111827]">
                2. Gráficos de Alocação e Atividades por Colaborador ({report.collaborators.length})
              </h2>
              <div className="flex items-center gap-3 text-[10px] text-[#4B5563]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-[#DC2626] rounded-[1px]" />
                  Superlotado
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-[#16A34A] rounded-[1px]" />
                  Faixa ideal
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-[#60A5FA] rounded-[1px]" />
                  Subaproveitado
                </span>
              </div>
            </div>

            {report.collaborators.length === 0 ? (
              <div className="border border-[#E5E7EB] bg-[#F9FAFB] rounded-[2px] p-5 text-center text-[12px] text-[#6B7280]">
                Nenhum colaborador operacional vinculado ao escopo selecionado.
              </div>
            ) : (
              report.collaborators.map((colab) => (
                <article
                  key={colab.user.id}
                  data-testid={`allocation-report-collaborator-${colab.user.id}`}
                  className="border border-[#D1D5DB] rounded-[2px] overflow-hidden break-inside-avoid"
                >
                  {/* Cabeçalho do colaborador */}
                  <div className="px-4 py-2.5 bg-[#F3F4F6] border-b border-[#D1D5DB] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[13.5px] font-bold text-[#111827]">{colab.user.name}</h3>
                      <div className="text-[10.5px] text-[#4B5563]">
                        {colab.user.title ? `${colab.user.title} · ` : ''}
                        <span className="uppercase font-mono">{colab.user.role}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-[#374151]">
                      <span>
                        Abertas: <strong>{colab.totalOpenActivities}</strong>
                      </span>
                      <span>
                        Estimado: <strong>{formatEffortHours(colab.totalEstimatedHours)}</strong>
                      </span>
                      <span>
                        Registrado: <strong>{formatEffortHours(colab.totalLoggedHours)}</strong>
                      </span>
                      <span>
                        Restante:{' '}
                        <strong className="text-[#111827]">
                          {formatEffortHours(colab.totalRemainingHours)}
                        </strong>
                      </span>
                      {colab.overloadedWeeksCount > 0 && (
                        <span className="text-[#DC2626] font-semibold">
                          {colab.overloadedWeeksCount} sem. superlotada(s)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 3 Gráficos: Diário, Semanal e Mensal */}
                  <div className="p-3 bg-[#FAFAFA] border-b border-[#E5E7EB] grid grid-cols-1 lg:grid-cols-3 print:grid-cols-3 gap-2.5">
                    <AllocationMiniChart
                      title="Visão Diária (10 dias úteis)"
                      series={colab.dailySeries}
                    />
                    <AllocationMiniChart
                      title="Visão Semanal (8 semanas)"
                      series={colab.weeklySeries}
                    />
                    <AllocationMiniChart
                      title={`Visão Mensal (${colab.monthlySeries.buckets.length} meses)`}
                      series={colab.monthlySeries}
                    />
                  </div>

                  {/* Lista de atividades com o colaborador */}
                  <div className="overflow-x-auto">
                    {colab.activities.length === 0 ? (
                      <div className="px-4 py-3 text-[11.5px] text-[#6B7280]">
                        Nenhuma atividade em aberto atribuída a {colab.user.name}.
                      </div>
                    ) : (
                      <table className="w-full min-w-[600px] text-left border-collapse text-[11px]">
                        <thead>
                          <tr className="bg-white border-b border-[#E5E7EB] text-[10px] font-semibold uppercase tracking-[0.03em] text-[#6B7280]">
                            <th className="py-1.5 px-3">Atividade em aberto</th>
                            <th className="py-1.5 px-2.5">
                              {showTeamColumn ? 'Projeto / Equipe' : 'Projeto'}
                            </th>
                            <th className="py-1.5 px-2">Status</th>
                            <th className="py-1.5 px-2 text-right">Prazo</th>
                            <th className="py-1.5 px-2 text-right">Estimativa</th>
                            <th className="py-1.5 px-2 text-right">Registrado</th>
                            <th className="py-1.5 px-3 text-right">Restante</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F1F3F5]">
                          {colab.activities.map((act) => (
                            <tr key={act.itemId}>
                              <td className="py-1.5 px-3 font-medium text-[#111827]">{act.name}</td>
                              <td className="py-1.5 px-2.5 text-[#4B5563]">
                                {showTeamColumn
                                  ? `${act.projectName} · ${act.teamName}`
                                  : act.projectName}
                              </td>
                              <td className="py-1.5 px-2 text-[#4B5563]">
                                {STATUS_LABEL[act.status as keyof typeof STATUS_LABEL] ?? act.status}
                              </td>
                              <td
                                className={`py-1.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${
                                  act.isOverdue ? 'text-[#DC2626] font-semibold' : 'text-[#4B5563]'
                                }`}
                              >
                                {act.dueDate ? formatBRDate(act.dueDate) : 'Sem prazo'}
                              </td>
                              <td
                                className={`py-1.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${
                                  act.estimatedHours === null
                                    ? 'text-[#9CA3AF]'
                                    : 'text-[#111827] font-medium'
                                }`}
                              >
                                {act.effortLabel}
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[#6B7280] whitespace-nowrap">
                                {formatEffortHours(act.loggedHours)}
                              </td>
                              <td className="py-1.5 px-3 text-right font-mono tabular-nums font-semibold text-[#111827] whitespace-nowrap">
                                {formatEffortHours(act.remainingHours)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-[#F9FAFB] border-t border-[#D1D5DB] font-mono tabular-nums font-semibold text-[11px]">
                            <td colSpan={4} className="py-1.5 px-3 text-[#4B5563] font-sans">
                              Total ({colab.activities.length} atividade(s))
                            </td>
                            <td className="py-1.5 px-2 text-right text-[#111827]">
                              {formatEffortHours(colab.totalEstimatedHours)}
                            </td>
                            <td className="py-1.5 px-2 text-right text-[#6B7280]">
                              {formatEffortHours(colab.totalLoggedHours)}
                            </td>
                            <td className="py-1.5 px-3 text-right text-[#111827]">
                              {formatEffortHours(colab.totalRemainingHours)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    )}
                  </div>
                </article>
              ))
            )}
          </section>

          {/* 3. Atividades sem responsável (se houver) */}
          {report.unassignedActivities.length > 0 && (
            <section className="space-y-2 break-inside-avoid">
              <div className="border-b border-[#E5E7EB] pb-1.5">
                <h2 className="text-[13.5px] font-bold text-[#111827]">
                  3. Atividades em Aberto Sem Responsável ({report.unassignedActivities.length})
                </h2>
                <p className="text-[10.5px] text-[#6B7280]">
                  Estas horas compõem a previsão mensal de equipe acima e aguardam atribuição.
                </p>
              </div>
              <div className="overflow-x-auto border border-[#D1D5DB] rounded-[2px]">
                <table className="w-full min-w-[580px] text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[#F3F4F6] border-b border-[#D1D5DB] text-[10px] font-semibold uppercase text-[#6B7280]">
                      <th className="py-1.5 px-3">Atividade</th>
                      <th className="py-1.5 px-2.5">
                        {showTeamColumn ? 'Projeto / Equipe' : 'Projeto'}
                      </th>
                      <th className="py-1.5 px-2 text-right">Prazo</th>
                      <th className="py-1.5 px-2 text-right">Estimativa</th>
                      <th className="py-1.5 px-3 text-right">Restante</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F3F5]">
                    {report.unassignedActivities.map((act) => (
                      <tr key={act.itemId}>
                        <td className="py-1.5 px-3 font-medium text-[#111827]">{act.name}</td>
                        <td className="py-1.5 px-2.5 text-[#4B5563]">
                          {showTeamColumn
                            ? `${act.projectName} · ${act.teamName}`
                            : act.projectName}
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right font-mono tabular-nums ${
                            act.isOverdue ? 'text-[#DC2626] font-semibold' : 'text-[#4B5563]'
                          }`}
                        >
                          {act.dueDate ? formatBRDate(act.dueDate) : 'Sem prazo'}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[#111827]">
                          {act.effortLabel}
                        </td>
                        <td className="py-1.5 px-3 text-right font-mono tabular-nums font-semibold text-[#111827]">
                          {formatEffortHours(act.remainingHours)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
