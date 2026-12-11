import { useEffect, useRef, useState } from 'react';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useThemePreference, type ThemePreference } from '../utils/theme';
import { HoverTooltip } from './HoverTooltip';

interface ThemeToggleButtonProps {
  testId?: string;
  useHoverTooltip?: boolean;
}

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  description: string;
  Icon: typeof Sun;
}> = [
  {
    value: 'light',
    label: 'Claro',
    description: 'Interface clara padrão',
    Icon: Sun,
  },
  {
    value: 'dark',
    label: 'Escuro',
    description: 'Conforto visual noturno',
    Icon: Moon,
  },
  {
    value: 'system',
    label: 'Automático',
    description: 'Segue o sistema',
    Icon: Monitor,
  },
];

export function ThemeToggleButton({
  testId = 'theme-toggle-btn',
  useHoverTooltip = false,
}: ThemeToggleButtonProps) {
  const { preference, resolvedTheme, setPreference } = useThemePreference();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const ActiveIcon = preference === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun;
  const activeLabel =
    preference === 'system'
      ? `Tema automático (${resolvedTheme === 'dark' ? 'escuro' : 'claro'})`
      : resolvedTheme === 'dark'
        ? 'Tema escuro'
        : 'Tema claro';

  const triggerButton = (
    <button
      type="button"
      data-testid={testId}
      onClick={() => setOpen((prev) => !prev)}
      aria-label={`Alternar tema da interface — ${activeLabel}`}
      aria-haspopup="menu"
      aria-expanded={open}
      title={useHoverTooltip ? undefined : activeLabel}
      className="h-8 w-8 inline-flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[4px] transition-colors cursor-pointer shrink-0"
    >
      <ActiveIcon className="w-3.5 h-3.5" aria-hidden="true" />
    </button>
  );

  return (
    <div ref={containerRef} className="relative shrink-0">
      {useHoverTooltip ? (
        <HoverTooltip label={activeLabel} align="right" disabled={open}>
          {triggerButton}
        </HoverTooltip>
      ) : (
        triggerButton
      )}

      {open && (
        <div
          role="menu"
          aria-label="Selecionar aparência da interface"
          data-testid={`${testId}-menu`}
          className="absolute right-0 top-full mt-1.5 w-48 z-50 bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] shadow-md py-1"
        >
          <div className="px-2.5 py-1 text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] border-b border-[#F1F3F5] dark:border-[#252C38]">
            Aparência
          </div>
          {THEME_OPTIONS.map(({ value, label, description, Icon }) => {
            const isSelected = preference === value;
            return (
              <button
                key={value}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                data-testid={`${testId}-option-${value}`}
                onClick={() => {
                  setPreference(value);
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#EFF6FF] dark:bg-[#172554]/60 text-[#1D4ED8] dark:text-[#93C5FD]'
                    : 'text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected
                        ? 'text-[#1D4ED8] dark:text-[#93C5FD]'
                        : 'text-[#4B5563] dark:text-[#94A3B8]'
                    }`}
                  />
                  <span className="min-w-0">
                    <span className="block text-[12px] font-medium leading-tight">{label}</span>
                    <span className="block text-[10px] text-[#6B7280] dark:text-[#94A3B8] leading-tight">
                      {description}
                    </span>
                  </span>
                </span>
                {isSelected && (
                  <Check className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#93C5FD] shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
