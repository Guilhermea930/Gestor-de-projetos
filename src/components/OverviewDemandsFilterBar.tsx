import { useState } from 'react';
import { Check } from 'lucide-react';
import {
  OVERVIEW_DEMAND_FILTER_OPTIONS,
  type OverviewDemandFilter,
} from '../domain/views';
import { FilterPopover, type ActiveFilterTag } from './FilterPopover';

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
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<OverviewDemandFilter>(value);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraft(value);
    }
    setIsOpen(nextOpen);
  };

  const handleApply = () => {
    onChange(draft);
    setIsOpen(false);
  };

  const handleClear = () => {
    setDraft('all');
    onChange('all');
    setIsOpen(false);
  };

  const activeOption = OVERVIEW_DEMAND_FILTER_OPTIONS.find((opt) => opt.value === value);
  const activeTags: ActiveFilterTag[] =
    value !== 'all' && activeOption
      ? [
          {
            key: value,
            label: activeOption.label,
            onRemove: () => onChange('all'),
          },
        ]
      : [];

  return (
    <FilterPopover
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
      activeCount={activeTags.length}
      activeTags={activeTags}
      canClear={value !== 'all' || draft !== 'all'}
      onClear={handleClear}
      onApply={handleApply}
      title="Filtrar demandas"
      align="right"
      width={256}
      testId={testId}
    >
      <div
        role="radiogroup"
        aria-label="Filtrar demandas por prazo e situação"
        className="space-y-1"
      >
        {OVERVIEW_DEMAND_FILTER_OPTIONS.map((opt) => {
          const isSelected = draft === opt.value;
          const toneColor =
            opt.tone === 'danger'
              ? 'text-[#DC2626] dark:text-[#F87171]'
              : opt.tone === 'warn'
                ? 'text-[#B45309] dark:text-[#FCD34D]'
                : 'text-[#111827] dark:text-[#F1F5F9]';

          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => setDraft(opt.value)}
              className={`w-full px-2.5 py-2 text-left text-[12px] rounded-[4px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#EFF6FF] dark:bg-[#172554]/55 font-medium border border-[#BFDBFE] dark:border-[#1D4ED8]/50'
                  : 'border border-transparent hover:bg-[#F3F4F6] dark:hover:bg-[#1E2430]'
              }`}
            >
              <span className={toneColor}>{opt.label}</span>
              {isSelected && (
                <Check className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
              )}
            </button>
          );
        })}
      </div>
    </FilterPopover>
  );
}
