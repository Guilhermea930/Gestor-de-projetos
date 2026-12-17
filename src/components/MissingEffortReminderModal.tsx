import { useMemo, useState } from 'react';
import { CheckCircle2, Gauge, X } from 'lucide-react';
import type { EffortConfig, Project, WorkItem } from '../types/pm';
import {
  formatEffortHours,
  resolveWorkItemEffortHours,
} from '../domain/effortAllocation';
import { formatShortDate } from '../utils/format';
import { EffortPicker } from './EffortPicker';

interface MissingEffortReminderModalProps {
  initialItemIds: string[];
  itemsById: Record<string, WorkItem>;
  projectsById: Record<string, Project>;
  effortConfig: EffortConfig;
  onUpdateItem: (
    itemId: string,
    patch: Partial<WorkItem>,
    logAction?: string,
    logDetail?: string
  ) => void;
  onOpenItem: (itemId: string) => void;
  onClose: () => void;
}

export function MissingEffortReminderModal({
  initialItemIds,
  itemsById,
  projectsById,
  effortConfig,
  onUpdateItem,
  onOpenItem,
  onClose,
}: MissingEffortReminderModalProps) {
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  const rows = useMemo(() => {
    return initialItemIds
      .map((id) => itemsById[id])
      .filter((item): item is WorkItem => Boolean(item));
  }, [initialItemIds, itemsById]);

  const filledCount = rows.filter(
    (item) => resolveWorkItemEffortHours(item, effortConfig) !== null
  ).length;
  const remainingCount = Math.max(0, rows.length - filledCount);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="missing-effort-modal-title"
      data-testid="missing-effort-reminder-modal"
    >
      <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] w-full max-w-[700px] max-h-[85vh] flex flex-col shadow-xl overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-[#E5E7EB] dark:border-[#252C38] flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[3px] bg-[#F3F4F6] dark:bg-[#1E2430] border border-[#E5E7EB] dark:border-[#303847] flex items-center justify-center shrink-0 mt-0.5">
              <Gauge className="w-4 h-4 text-[#18191C] dark:text-[#93C5FD]" />
            </div>
            <div className="min-w-0">
              <h2
                id="missing-effort-modal-title"
                className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9] leading-snug"
              >
                Ajude a sua equipe a melhorar sua inteligência de alocação
              </h2>
              <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] mt-1 leading-relaxed">
                Sugira o nível de esforço em horas úteis das atividades faltantes abaixo com apenas um clique.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar lembrete de estimativa"
            className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Resumo discreto */}
        <div className="px-5 py-2 bg-[#F9FAFB] dark:bg-[#11151C] border-b border-[#E5E7EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
          <span>
            <strong className="font-mono tabular-nums text-[#111827] dark:text-[#F1F5F9]">
              {filledCount}
            </strong>{' '}
            de{' '}
            <strong className="font-mono tabular-nums text-[#111827] dark:text-[#F1F5F9]">
              {rows.length}
            </strong>{' '}
            atividades estimadas
          </span>
          <span className="font-mono tabular-nums text-[10.5px]">
            PP {formatEffortHours(effortConfig.PP)} · P {formatEffortHours(effortConfig.P)} · M {formatEffortHours(effortConfig.M)} · G {formatEffortHours(effortConfig.G)} · GG {formatEffortHours(effortConfig.GG)}
          </span>
        </div>

        {/* Lista de atividades faltantes */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#EEF0F3] dark:divide-[#252C38]">
          {rows.map((item) => {
            const project = projectsById[item.projectId];
            const resolved = resolveWorkItemEffortHours(item, effortConfig);
            const isFilled = resolved !== null;
            return (
              <div
                key={item.id}
                data-testid={`missing-effort-row-${item.id}`}
                className={`px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
                  isFilled
                    ? 'bg-[#F0FDF4]/55 dark:bg-[#052E16]/25'
                    : 'hover:bg-[#F9FAFB] dark:hover:bg-[#1C212B]/60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isFilled && (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#4ADE80] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenItem(item.id);
                      }}
                      className="text-left text-[12.5px] font-medium text-[#111827] dark:text-[#F1F5F9] hover:text-[#2563EB] dark:hover:text-[#93C5FD] truncate cursor-pointer"
                    >
                      {item.name}
                    </button>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8] flex items-center gap-1.5 flex-wrap">
                    <span className="truncate">{project?.name ?? 'Projeto'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {item.dueDate ? `Prazo ${formatShortDate(item.dueDate)}` : 'Sem prazo'}
                    </span>
                    {savedIds[item.id] && isFilled && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#15803D] dark:text-[#4ADE80] font-medium">
                          Salvo
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  <EffortPicker
                    variant="inline-strip"
                    effortSize={item.effortSize ?? null}
                    estimatedHours={item.estimatedHours ?? null}
                    effortConfig={effortConfig}
                    itemName={item.name}
                    testId={`missing-effort-picker-${item.id}`}
                    onChange={(next) => {
                      onUpdateItem(
                        item.id,
                        {
                          effortSize: next.effortSize,
                          estimatedHours: next.estimatedHours,
                        },
                        next.effortSize ? 'Esforço atualizado' : 'Esforço removido',
                        next.effortSize && next.estimatedHours !== null
                          ? next.effortSize === 'manual'
                            ? `Esforço manual definido para ${formatEffortHours(next.estimatedHours)} úteis.`
                            : `Esforço definido para ${next.effortSize} (${formatEffortHours(next.estimatedHours)} úteis).`
                          : 'Estimativa de esforço removida.'
                      );
                      setSavedIds((prev) => ({
                        ...prev,
                        [item.id]: Boolean(next.effortSize),
                      }));
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-3 border-t border-[#E5E7EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#11151C] flex items-center justify-between gap-3">
          <span className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
            {remainingCount === 0
              ? 'Todas as atividades pendentes foram estimadas.'
              : `${remainingCount} atividade(s) ainda sem estimativa.`}
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
            >
              Lembrar depois
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] cursor-pointer"
            >
              Concluir
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
