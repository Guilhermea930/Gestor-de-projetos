import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, FileText, SlidersHorizontal, User as UserIcon } from 'lucide-react';
import type {
  ComputedProgress,
  EffortConfig,
  Project,
  Team,
  User,
  WorkItem,
} from '../types/pm';
import {
  computeTeamAllocationSeries,
  formatEffortHours,
  type AllocationBucket,
  type AllocationGranularity,
  type AllocationZone,
} from '../domain/effortAllocation';
import { EffortConfigModal } from './EffortConfigModal';
import { AllocationReportModal } from './AllocationReportModal';

interface TeamAllocationChartProps {
  team: Team;
  teams?: Team[];
  projects: Project[];
  items: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  users: User[];
  referenceDateISO: string;
  effortConfig: EffortConfig;
  canEditConfig: boolean;
  authorName?: string;
  onUpdateEffortConfig?: (nextConfig: EffortConfig) => Promise<void> | void;
  onOpenItem: (itemId: string) => void;
}

const ZONE_META: Record<
  AllocationZone,
  {
    label: string;
    barClass: string;
    textClass: string;
  }
> = {
  overloaded: {
    label: 'Superlotado',
    barClass: 'fill-[#DC2626] dark:fill-[#EF4444]',
    textClass: 'text-[#DC2626] dark:text-[#F87171]',
  },
  ideal: {
    label: 'Faixa ideal',
    barClass: 'fill-[#16A34A] dark:fill-[#22C55E]',
    textClass: 'text-[#15803D] dark:text-[#4ADE80]',
  },
  underutilized: {
    label: 'Subaproveitado',
    barClass: 'fill-[#60A5FA] dark:fill-[#3B82F6]',
    textClass: 'text-[#2563EB] dark:text-[#60A5FA]',
  },
};

const GRANULARITY_LABEL: Record<AllocationGranularity, string> = {
  day: 'Visão diária',
  week: 'Visão semanal',
  month: 'Visão mensal',
};

export function TeamAllocationChart({
  team,
  teams,
  projects,
  items,
  progressMap,
  users,
  referenceDateISO,
  effortConfig,
  canEditConfig,
  authorName = 'Gestor',
  onUpdateEffortConfig,
  onOpenItem,
}: TeamAllocationChartProps) {
  // Padrão forçado: visualização semanal, sem filtro de responsável
  const [granularity, setGranularity] = useState<AllocationGranularity>('week');
  const [memberFilterId, setMemberFilterId] = useState<string>('all');
  const [activeBucketKey, setActiveBucketKey] = useState<string | null>(null);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  const scopeTeams = useMemo(
    () => (teams && teams.length > 0 ? teams : [team]),
    [teams, team]
  );
  const scopeKey = useMemo(
    () => scopeTeams.map((t) => t.id).sort().join('|'),
    [scopeTeams]
  );

  // Ao trocar a equipe ou combinação de equipes, limpa o filtro de responsável e o período focado
  useEffect(() => {
    setMemberFilterId('all');
    setActiveBucketKey(null);
  }, [scopeKey]);

  const projectsById = useMemo(
    () => Object.fromEntries(projects.map((p) => [p.id, p])),
    [projects]
  );

  const horizonCount = granularity === 'day' ? 14 : granularity === 'week' ? 8 : 6;

  const series = useMemo(
    () =>
      computeTeamAllocationSeries({
        teams: scopeTeams,
        projects,
        items,
        progressMap,
        users,
        effortConfig,
        referenceDateISO,
        memberFilterId,
        granularity,
        horizonCount,
      }),
    [
      scopeTeams,
      projects,
      items,
      progressMap,
      users,
      effortConfig,
      referenceDateISO,
      memberFilterId,
      granularity,
      horizonCount,
    ]
  );

  const effectiveMemberFilter =
    memberFilterId === 'all' ||
    series.memberOptions.some((u) => u.id === memberFilterId)
      ? memberFilterId
      : 'all';

  const activeBucket: AllocationBucket | null = useMemo(() => {
    if (activeBucketKey) {
      const found = series.buckets.find((b) => b.key === activeBucketKey);
      if (found) return found;
    }
    return (
      series.buckets.find((b) => b.zone === 'overloaded') ??
      series.buckets.find((b) => b.allocatedHours > 0) ??
      series.buckets[0] ??
      null
    );
  }, [activeBucketKey, series.buckets]);

  // Dimensões do gráfico SVG
  const svgWidth = 860;
  const svgHeight = 250;
  const padLeft = 52;
  const padRight = 16;
  const padTop = 22;
  const padBottom = 38;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;

  const maxBucketValue = Math.max(series.maxYHours, 8);

  const yOf = (val: number) => {
    if (maxBucketValue <= 0) return padTop + plotHeight;
    const clamped = Math.max(0, Math.min(val, maxBucketValue));
    return padTop + plotHeight - (clamped / maxBucketValue) * plotHeight;
  };

  // Verifica se os períodos têm quantidade variável de dias úteis (ex.: visão mensal com 1º mês parcial)
  const referenceBucket = series.buckets[0];
  const hasVariableBucketDays = useMemo(() => {
    if (series.buckets.length <= 1) return false;
    const baseDays = series.buckets[0].businessDaysCount;
    return series.buckets.some((b) => b.businessDaysCount !== baseDays);
  }, [series.buckets]);

  const idealMinRef = referenceBucket?.idealMinHours ?? effortConfig.idealMinHours;
  const idealMaxRef = referenceBucket?.idealMaxHours ?? effortConfig.idealMaxHours;
  const capacityRef = referenceBucket?.capacityHours ?? effortConfig.dailyWorkHours;

  const yTicks = useMemo(() => {
    const steps = 4;
    const out: number[] = [];
    for (let i = 0; i <= steps; i += 1) {
      out.push(Math.round((maxBucketValue / steps) * i * 10) / 10);
    }
    return out;
  }, [maxBucketValue]);

  const bucketCount = Math.max(1, series.buckets.length);
  const slotWidth = plotWidth / bucketCount;
  const barWidth = Math.max(
    16,
    Math.min(granularity === 'day' ? 32 : granularity === 'week' ? 50 : 60, slotWidth * 0.54)
  );

  const linePoints = series.buckets
    .map((b, idx) => {
      const cx = padLeft + idx * slotWidth + slotWidth / 2;
      const cy = yOf(b.allocatedHours);
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(' ');

  const handleSaveConfig = async (nextConfig: EffortConfig) => {
    if (!onUpdateEffortConfig) {
      setIsConfigOpen(false);
      return;
    }
    setIsSavingConfig(true);
    try {
      await onUpdateEffortConfig(nextConfig);
      setIsConfigOpen(false);
    } finally {
      setIsSavingConfig(false);
    }
  };

  const scopeHeadcountLabel = series.selectedMember
    ? series.selectedMember.name
    : scopeTeams.length > 1
      ? `${scopeTeams.length} equipes (${series.effectiveHeadcount} colab.)`
      : `Equipe (${series.effectiveHeadcount})`;

  return (
    <section
      data-testid="team-allocation-chart"
      className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] overflow-hidden"
    >
      {/* Cabeçalho com filtro por funcionário, granularidade Dia/Semana/Mês, Relatório e Parâmetros */}
      <div className="px-4 py-3 border-b border-[#E5E7EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              Alocação e Superlotação (Horas Úteis)
            </h2>
            <span className="text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#94A3B8]">
              · {GRANULARITY_LABEL[granularity]} · Faixa ideal{' '}
              {formatEffortHours(series.config.idealMinHours)}–
              {formatEffortHours(series.config.idealMaxHours)}/dia · Jornada{' '}
              {formatEffortHours(series.config.dailyWorkHours)}/dia
            </span>
          </div>
          <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
            Horas restantes estimadas (já descontando o tempo registrado) distribuídas nos dias úteis até o vencimento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Filtro por funcionário */}
          <div className="inline-flex items-center gap-1.5 border border-[#D1D5DB] dark:border-[#303847] bg-[#F9FAFB] dark:bg-[#11151C] rounded-[2px] px-2 py-1">
            <UserIcon
              className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#94A3B8] shrink-0"
              aria-hidden="true"
            />
            <select
              aria-label="Filtrar alocação por funcionário"
              data-testid="allocation-employee-filter"
              value={effectiveMemberFilter}
              onChange={(e) => {
                setMemberFilterId(e.target.value);
                setActiveBucketKey(null);
              }}
              className="text-[11.5px] font-medium bg-transparent text-[#111827] dark:text-[#F1F5F9] focus:outline-none cursor-pointer max-w-[200px]"
            >
              <option value="all">
                Todos os integrantes ({series.memberOptions.length})
              </option>
              {series.memberOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          {/* Toggle Dia / Semana / Mês */}
          <div
            role="group"
            aria-label="Agrupamento do eixo horizontal"
            className="inline-flex border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden bg-white dark:bg-[#161B22]"
          >
            {(
              [
                { id: 'day', label: 'Por dia', testId: 'allocation-granularity-day' },
                { id: 'week', label: 'Por semana', testId: 'allocation-granularity-week' },
                { id: 'month', label: 'Por mês', testId: 'allocation-granularity-month' },
              ] as const
            ).map((opt, idx) => (
              <button
                key={opt.id}
                type="button"
                data-testid={opt.testId}
                aria-pressed={granularity === opt.id}
                onClick={() => {
                  setGranularity(opt.id);
                  setActiveBucketKey(null);
                }}
                className={`px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  idx > 0 ? 'border-l border-[#D1D5DB] dark:border-[#303847]' : ''
                } ${
                  granularity === opt.id
                    ? 'bg-[#18191C] dark:bg-[#2563EB] text-white'
                    : 'text-[#4B5563] dark:text-[#94A3B8] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Relatório completo por colaborador + previsão mensal */}
          <button
            type="button"
            data-testid="open-allocation-report-btn"
            onClick={() => setIsReportOpen(true)}
            title="Gerar relatório com gráficos diário, semanal e mensal por colaborador e previsão mensal de equipe"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] cursor-pointer"
          >
            <FileText className="w-3 h-3" />
            <span>Relatório</span>
          </button>

          {/* Botão discreto de Parâmetros (Gestor) */}
          {canEditConfig && onUpdateEffortConfig && (
            <button
              type="button"
              data-testid="open-effort-config-btn"
              onClick={() => setIsConfigOpen(true)}
              title="Configurar escala PP/P/M/G/GG e faixa ideal"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Parâmetros</span>
            </button>
          )}
        </div>
      </div>

      {/* Faixa de métricas + legenda limpa sem pills */}
      <div className="px-4 py-2 bg-[#F9FAFB] dark:bg-[#11151C] border-b border-[#E5E7EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-3 text-[11px]">
        <div className="flex flex-wrap items-center gap-3 text-[#4B5563] dark:text-[#94A3B8]">
          <span>
            {scopeHeadcountLabel}:{' '}
            <strong className="font-mono tabular-nums text-[#111827] dark:text-[#F1F5F9]">
              {formatEffortHours(series.totalRemainingHoursInHorizon)}
            </strong>{' '}
            /{' '}
            <span className="font-mono tabular-nums">
              {formatEffortHours(series.totalCapacityHoursInHorizon)} úteis
            </span>
          </span>
          <span aria-hidden="true" className="text-[#D1D5DB] dark:text-[#334155]">
            ·
          </span>
          <span>
            Períodos superlotados:{' '}
            <strong
              className={`font-mono tabular-nums ${
                series.overloadedCount > 0
                  ? 'text-[#DC2626] dark:text-[#F87171]'
                  : 'text-[#15803D] dark:text-[#4ADE80]'
              }`}
            >
              {series.overloadedCount}
            </strong>
          </span>
          {series.missingEffortCount > 0 && (
            <>
              <span aria-hidden="true" className="text-[#D1D5DB] dark:text-[#334155]">
                ·
              </span>
              <span className="text-[#6B7280] dark:text-[#94A3B8]">
                Sem estimativa:{' '}
                <strong className="font-mono tabular-nums text-[#111827] dark:text-[#F1F5F9]">
                  {series.missingEffortCount}
                </strong>
              </span>
            </>
          )}
        </div>

        {/* Legenda */}
        <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-[#4B5563] dark:text-[#94A3B8]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[1px] bg-[#DC2626] dark:bg-[#EF4444]" />
            <span>Superlotado</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[1px] bg-[#16A34A] dark:bg-[#22C55E]" />
            <span>Faixa ideal</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[1px] bg-[#60A5FA] dark:bg-[#3B82F6]" />
            <span>Subaproveitado</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-[2px] bg-[#18191C] dark:bg-[#E2E8F0]" />
            <span>Curva de carga</span>
          </span>
        </div>
      </div>

      {/* Área do Gráfico + Detalhe do período selecionado */}
      <div className="p-4 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_270px] gap-4 items-stretch">
        <div className="min-w-0 overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            role="img"
            aria-label="Gráfico de alocação e superlotação em horas úteis"
            className="w-full min-w-[600px] h-auto select-none"
          >
            {/* Linhas de grade Y */}
            {yTicks.map((tick) => {
              const y = yOf(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={svgWidth - padRight}
                    y2={y}
                    className="stroke-[#EEF0F3] dark:stroke-[#232A36]"
                    strokeWidth={1}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-[#6B7280] dark:fill-[#94A3B8] text-[10px] font-mono"
                  >
                    {formatEffortHours(tick)}
                  </text>
                </g>
              );
            })}

            {/* Faixa ideal + Capacidade: contínua (dia/semana) ou escalonada por mês */}
            {hasVariableBucketDays ? (
              <g>
                {series.buckets.map((b, idx) => {
                  const bx = padLeft + idx * slotWidth;
                  const topIdeal = yOf(b.idealMaxHours);
                  const botIdeal = yOf(b.idealMinHours);
                  const capY = yOf(b.capacityHours);
                  return (
                    <g key={`step-band-${b.key}`}>
                      {b.idealMaxHours > b.idealMinHours && (
                        <>
                          <rect
                            x={bx + 3}
                            y={topIdeal}
                            width={Math.max(4, slotWidth - 6)}
                            height={Math.max(1, botIdeal - topIdeal)}
                            className="fill-[#16A34A]/10 dark:fill-[#22C55E]/12"
                          />
                          <line
                            x1={bx + 3}
                            y1={topIdeal}
                            x2={bx + slotWidth - 3}
                            y2={topIdeal}
                            className="stroke-[#16A34A] dark:stroke-[#4ADE80]"
                            strokeWidth={1.2}
                            strokeDasharray="4 3"
                          />
                          <line
                            x1={bx + 3}
                            y1={botIdeal}
                            x2={bx + slotWidth - 3}
                            y2={botIdeal}
                            className="stroke-[#16A34A]/70 dark:stroke-[#4ADE80]/70"
                            strokeWidth={1}
                            strokeDasharray="3 3"
                          />
                        </>
                      )}
                      {b.capacityHours > 0 && (
                        <line
                          x1={bx + 3}
                          y1={capY}
                          x2={bx + slotWidth - 3}
                          y2={capY}
                          className="stroke-[#9CA3AF] dark:stroke-[#64748B]"
                          strokeWidth={1}
                          strokeDasharray="2 3"
                        />
                      )}
                    </g>
                  );
                })}
                <text
                  x={svgWidth - padRight - 4}
                  y={padTop + 9}
                  textAnchor="end"
                  className="fill-[#15803D] dark:fill-[#4ADE80] text-[9.5px] font-medium"
                >
                  Faixa ideal ({formatEffortHours(series.config.idealMinHours)}–
                  {formatEffortHours(series.config.idealMaxHours)}/dia × dias úteis do mês)
                </text>
              </g>
            ) : (
              <>
                {idealMaxRef > idealMinRef && (
                  <g>
                    <rect
                      x={padLeft}
                      y={yOf(idealMaxRef)}
                      width={plotWidth}
                      height={Math.max(0, yOf(idealMinRef) - yOf(idealMaxRef))}
                      className="fill-[#16A34A]/10 dark:fill-[#22C55E]/12"
                    />
                    <line
                      x1={padLeft}
                      y1={yOf(idealMaxRef)}
                      x2={svgWidth - padRight}
                      y2={yOf(idealMaxRef)}
                      className="stroke-[#16A34A] dark:stroke-[#4ADE80]"
                      strokeWidth={1.25}
                      strokeDasharray="4 3"
                    />
                    <line
                      x1={padLeft}
                      y1={yOf(idealMinRef)}
                      x2={svgWidth - padRight}
                      y2={yOf(idealMinRef)}
                      className="stroke-[#16A34A]/70 dark:stroke-[#4ADE80]/70"
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                    <text
                      x={svgWidth - padRight - 4}
                      y={Math.max(padTop + 9, yOf(idealMaxRef) - 4)}
                      textAnchor="end"
                      className="fill-[#15803D] dark:fill-[#4ADE80] text-[9.5px] font-medium"
                    >
                      Faixa ideal ({formatEffortHours(idealMinRef)}–{formatEffortHours(idealMaxRef)})
                    </text>
                  </g>
                )}

                {capacityRef > 0 && (
                  <g>
                    <line
                      x1={padLeft}
                      y1={yOf(capacityRef)}
                      x2={svgWidth - padRight}
                      y2={yOf(capacityRef)}
                      className="stroke-[#9CA3AF] dark:stroke-[#64748B]"
                      strokeWidth={1}
                      strokeDasharray="2 3"
                    />
                    <text
                      x={padLeft + 4}
                      y={Math.max(padTop + 9, yOf(capacityRef) - 4)}
                      textAnchor="start"
                      className="fill-[#6B7280] dark:fill-[#94A3B8] text-[9px] font-mono"
                    >
                      Capacidade {formatEffortHours(capacityRef)}
                    </text>
                  </g>
                )}
              </>
            )}

            {/* Barras por dia, semana ou mês */}
            {series.buckets.map((bucket, idx) => {
              const cx = padLeft + idx * slotWidth + slotWidth / 2;
              const x = cx - barWidth / 2;
              const topY = yOf(bucket.allocatedHours);
              const baseY = padTop + plotHeight;
              const barH = Math.max(bucket.allocatedHours > 0 ? 3 : 1, baseY - topY);
              const isSelected = activeBucket?.key === bucket.key;
              const zoneStyle =
                bucket.allocatedHours === 0
                  ? {
                      barClass: 'fill-[#D1D5DB] dark:fill-[#334155]',
                    }
                  : ZONE_META[bucket.zone];

              return (
                <g
                  key={bucket.key}
                  onMouseEnter={() => setActiveBucketKey(bucket.key)}
                  onClick={() => setActiveBucketKey(bucket.key)}
                  className="cursor-pointer"
                >
                  {/* Área clicável invisível da coluna */}
                  <rect
                    x={padLeft + idx * slotWidth}
                    y={padTop}
                    width={slotWidth}
                    height={plotHeight + padBottom}
                    className={
                      isSelected
                        ? 'fill-[#111827]/[0.04] dark:fill-white/[0.04]'
                        : 'fill-transparent hover:fill-[#111827]/[0.02] dark:hover:fill-white/[0.02]'
                    }
                  />

                  {/* Barra de horas dedicadas */}
                  <rect
                    x={x}
                    y={baseY - barH}
                    width={barWidth}
                    height={barH}
                    rx={2}
                    className={`${zoneStyle.barClass} ${
                      isSelected ? 'opacity-100' : 'opacity-85'
                    } transition-opacity`}
                  />

                  {/* Rótulo de valor acima da barra quando houver demanda */}
                  {bucket.allocatedHours > 0 && (
                    <text
                      x={cx}
                      y={Math.max(padTop + 10, topY - 5)}
                      textAnchor="middle"
                      className={`text-[9.5px] font-mono font-medium ${
                        bucket.zone === 'overloaded'
                          ? 'fill-[#DC2626] dark:fill-[#F87171]'
                          : 'fill-[#374151] dark:fill-[#CBD5E1]'
                      }`}
                    >
                      {formatEffortHours(bucket.allocatedHours)}
                    </text>
                  )}

                  {/* Rótulo do eixo X */}
                  <text
                    x={cx}
                    y={baseY + 15}
                    textAnchor="middle"
                    className={`text-[9.5px] font-mono ${
                      isSelected
                        ? 'fill-[#111827] dark:fill-[#F8FAFC] font-semibold'
                        : 'fill-[#6B7280] dark:fill-[#94A3B8]'
                    }`}
                  >
                    {bucket.label}
                  </text>
                  {bucket.sublabel && (
                    <text
                      x={cx}
                      y={baseY + 27}
                      textAnchor="middle"
                      className="fill-[#9CA3AF] dark:fill-[#64748B] text-[8.5px]"
                    >
                      {bucket.sublabel}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Linha de tendência sobre os topos das barras */}
            {series.buckets.length > 1 && (
              <polyline
                fill="none"
                points={linePoints}
                className="stroke-[#18191C]/80 dark:stroke-[#E2E8F0]/80 pointer-events-none"
                strokeWidth={1.6}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Nós da linha */}
            {series.buckets.map((bucket, idx) => {
              const cx = padLeft + idx * slotWidth + slotWidth / 2;
              const cy = yOf(bucket.allocatedHours);
              const isSelected = activeBucket?.key === bucket.key;
              return (
                <circle
                  key={`dot-${bucket.key}`}
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 3.5 : 2.3}
                  className="fill-white dark:fill-[#161B22] stroke-[#18191C] dark:stroke-[#E2E8F0] pointer-events-none"
                  strokeWidth={1.6}
                />
              );
            })}

            {/* Linha base do eixo X */}
            <line
              x1={padLeft}
              y1={padTop + plotHeight}
              x2={svgWidth - padRight}
              y2={padTop + plotHeight}
              className="stroke-[#D1D5DB] dark:stroke-[#303847]"
              strokeWidth={1}
            />
          </svg>
        </div>

        {/* Painel de inspeção do período focado */}
        <div
          data-testid="allocation-bucket-inspector"
          className="border border-[#E5E7EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#11151C] rounded-[3px] p-3 flex flex-col justify-between gap-2.5 min-w-0"
        >
          {activeBucket ? (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
                    {activeBucket.sublabel
                      ? `${activeBucket.label} · ${activeBucket.sublabel}`
                      : activeBucket.label}
                  </span>
                  <span
                    className={`text-[11px] font-semibold shrink-0 ${
                      activeBucket.allocatedHours === 0
                        ? 'text-[#6B7280] dark:text-[#94A3B8]'
                        : ZONE_META[activeBucket.zone].textClass
                    }`}
                  >
                    {activeBucket.allocatedHours === 0
                      ? 'Subaproveitado'
                      : ZONE_META[activeBucket.zone].label}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#E5E7EB] dark:border-[#252C38]">
                  <div>
                    <div className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                      Demanda / Capacidade
                    </div>
                    <div className="text-[12.5px] font-mono font-semibold tabular-nums text-[#111827] dark:text-[#F1F5F9]">
                      {formatEffortHours(activeBucket.allocatedHours)} /{' '}
                      {formatEffortHours(activeBucket.capacityHours)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                      Média / dia / pessoa
                    </div>
                    <div className="text-[12.5px] font-mono font-semibold tabular-nums text-[#111827] dark:text-[#F1F5F9]">
                      {formatEffortHours(
                        Math.round(
                          (activeBucket.avgDailyHours /
                            Math.max(1, series.effectiveHeadcount)) *
                            10
                        ) / 10
                      )}
                      /dia
                    </div>
                  </div>
                </div>

                {/* Principais atividades que compõem este período */}
                <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#252C38]">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#6B7280] dark:text-[#94A3B8] mb-1.5">
                    Atividades no período ({activeBucket.contributors.length})
                  </div>
                  {activeBucket.contributors.length === 0 ? (
                    <p className="text-[11px] text-[#9CA3AF] dark:text-[#64748B]">
                      Nenhuma atividade estimada alocada neste período.
                    </p>
                  ) : (
                    <ul className="space-y-1 max-h-[120px] overflow-y-auto pr-0.5">
                      {activeBucket.contributors.slice(0, 6).map((c) => (
                        <li
                          key={c.itemId}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenItem(c.itemId)}
                            title={`${c.itemName} — ${projectsById[c.projectId]?.name ?? 'Projeto'}`}
                            className="text-left text-[#374151] dark:text-[#CBD5E1] hover:text-[#2563EB] dark:hover:text-[#93C5FD] truncate cursor-pointer min-w-0 flex-1"
                          >
                            {c.itemName}
                          </button>
                          <span className="font-mono tabular-nums text-[10.5px] text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                            {formatEffortHours(c.hoursInBucket)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#252C38] text-[10.5px] text-[#6B7280] dark:text-[#94A3B8] flex items-center justify-between">
                <span>Ocupação da jornada</span>
                <span className="font-mono tabular-nums font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  {activeBucket.utilizationPercent}%
                </span>
              </div>
            </>
          ) : (
            <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
              Passe o mouse ou clique em uma barra para ver o detalhamento.
            </p>
          )}
        </div>
      </div>

      {/* Nota discreta sobre itens sem prazo */}
      {series.unscheduledWithEffortCount > 0 && (
        <div className="px-4 py-2 border-t border-[#EEF0F3] dark:border-[#252C38] bg-[#F9FAFB]/70 dark:bg-[#11151C]/70 flex items-center gap-1.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#9CA3AF] dark:text-[#64748B]" />
          <span>
            {series.unscheduledWithEffortCount} atividade(s) com esforço estimado (
            <strong className="font-mono tabular-nums">
              {formatEffortHours(series.unscheduledHours)}
            </strong>
            ) ainda não possuem data de vencimento e não entram na distribuição temporal.
          </span>
        </div>
      )}

      {isConfigOpen && (
        <EffortConfigModal
          config={effortConfig}
          isSaving={isSavingConfig}
          onSave={handleSaveConfig}
          onClose={() => setIsConfigOpen(false)}
        />
      )}

      {isReportOpen && (
        <AllocationReportModal
          teams={scopeTeams}
          projects={projects}
          items={items}
          progressMap={progressMap}
          users={users}
          effortConfig={effortConfig}
          referenceDateISO={referenceDateISO}
          authorName={authorName}
          onClose={() => setIsReportOpen(false)}
        />
      )}
    </section>
  );
}
