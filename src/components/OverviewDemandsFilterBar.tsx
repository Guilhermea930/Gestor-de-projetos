import {
  OVERVIEW_DEMAND_FILTER_OPTIONS,
  type OverviewDemandFilter,
} from '../domain/views';

interface OverviewDemandsFilterBarProps {
  value: OverviewDemandFilter;
  onChange: (next: OverviewDemandFilter) => void;
  testId?: string;
}

export function OverviewDemandsFilterBar({
  value,
  onChange,
  testId,
}: OverviewDemandsFilterBarProps) {
  return (
    <div
      role="group"
      aria-label="Filtrar demandas por prazo e situação"
      data-testid={testId}
      className="inline-flex flex-wrap border border-[#D1D5DB] dark:border-[#303847] bg-[#F3F4F6] dark:bg-[#1E2430] p-0.5 rounded-[2px]"
    >
      {OVERVIEW_DEMAND_FILTER_OPTIONS.map((opt) => {
        const isActive = value === opt.value;
        const activeColor =
          opt.tone === 'danger'
            ? 'text-[#DC2626] dark:text-[#F87171]'
            : opt.tone === 'warn'
              ? 'text-[#B45309] dark:text-[#FCD34D]'
              : 'text-[#111827] dark:text-[#F1F5F9]';

        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(opt.value)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-[1px] whitespace-nowrap cursor-pointer ${
              isActive
                ? `bg-white dark:bg-[#161B22] ${activeColor} border border-[#D1D5DB] dark:border-[#303847]`
                : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
