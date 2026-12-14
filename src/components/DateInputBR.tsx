import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  PT_BR_MONTH_NAMES,
  PT_BR_WEEKDAY_SHORT,
  brToISO,
  getMonthCalendarGrid,
  isoToBR,
  maskDateBRInput,
} from '../utils/dateInput';
import { todayISOString } from '../utils/format';

export interface DateInputBRProps {
  id?: string;
  value: string;
  onChange: (nextISO: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  required?: boolean;
  ariaLabel?: string;
  title?: string;
  placeholder?: string;
  className?: string;
  compact?: boolean;
  allowClear?: boolean;
  dataTestId?: string;
}

interface PopoverCoords {
  top: number;
  left: number;
}

const POPOVER_WIDTH = 252;
const POPOVER_HEIGHT = 286;

export function DateInputBR({
  id,
  value,
  onChange,
  onBlur,
  disabled = false,
  required = false,
  ariaLabel,
  title,
  placeholder = 'DD/MM/AAAA',
  className = '',
  compact = false,
  allowClear = true,
  dataTestId,
}: DateInputBRProps) {
  const [draft, setDraft] = useState<string>(() => isoToBR(value));
  const [isFocused, setIsFocused] = useState(false);
  const [isInvalidDraft, setIsInvalidDraft] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords>({ top: 0, left: 0 });

  const todayISO = todayISOString();
  const initialRefISO = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayISO;
  const [viewYear, setViewYear] = useState<number>(() => Number(initialRefISO.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState<number>(() => Number(initialRefISO.slice(5, 7)) - 1);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Keep visible DD/MM/AAAA text synchronized whenever external ISO value changes
  useEffect(() => {
    if (!isFocused) {
      setDraft(isoToBR(value));
      setIsInvalidDraft(false);
    }
  }, [value, isFocused]);

  // Close popover if field becomes disabled
  useEffect(() => {
    if (disabled && isOpen) {
      setIsOpen(false);
    }
  }, [disabled, isOpen]);

  const computePopoverPosition = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 8;

    const spaceBelow = viewportH - rect.bottom;
    const top =
      spaceBelow >= POPOVER_HEIGHT + margin || rect.top < POPOVER_HEIGHT + margin
        ? Math.min(rect.bottom + 4, viewportH - POPOVER_HEIGHT - margin)
        : Math.max(margin, rect.top - POPOVER_HEIGHT - 4);

    let left = compact ? rect.right - POPOVER_WIDTH : rect.left;
    if (left + POPOVER_WIDTH > viewportW - margin) {
      left = viewportW - POPOVER_WIDTH - margin;
    }
    if (left < margin) {
      left = margin;
    }

    setCoords({ top, left });
  };

  useEffect(() => {
    if (!isOpen) return;
    computePopoverPosition();

    const handlePointerDown = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setIsOpen(false);
      }
    };
    const handleReposition = () => computePopoverPosition();

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, compact]);

  const openCalendar = () => {
    if (disabled) return;
    const base = brToISO(draft) ?? (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayISO);
    setViewYear(Number(base.slice(0, 4)));
    setViewMonth(Number(base.slice(5, 7)) - 1);
    setIsOpen((prev) => !prev);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const masked = maskDateBRInput(e.target.value);
    setDraft(masked);

    if (masked === '') {
      setIsInvalidDraft(false);
      if (allowClear && value !== '') {
        onChange('');
      }
      return;
    }

    if (masked.length === 10) {
      const parsed = brToISO(masked);
      if (parsed) {
        setIsInvalidDraft(false);
        if (parsed !== value) {
          onChange(parsed);
        }
        setViewYear(Number(parsed.slice(0, 4)));
        setViewMonth(Number(parsed.slice(5, 7)) - 1);
      } else {
        setIsInvalidDraft(true);
      }
    } else {
      setIsInvalidDraft(false);
    }
  };

  const handleInputBlur = () => {
    setIsFocused(false);
    if (draft === '') {
      if (allowClear) {
        if (value !== '') onChange('');
      } else {
        setDraft(isoToBR(value));
      }
      setIsInvalidDraft(false);
      onBlur?.();
      return;
    }

    const parsed = brToISO(draft);
    if (parsed) {
      setDraft(isoToBR(parsed));
      setIsInvalidDraft(false);
      if (parsed !== value) {
        onChange(parsed);
      }
    } else {
      // Revert invalid/incomplete date back to last committed valid value
      setDraft(isoToBR(value));
      setIsInvalidDraft(false);
    }
    onBlur?.();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const parsed = brToISO(draft);
      if (parsed) {
        setDraft(isoToBR(parsed));
        setIsInvalidDraft(false);
        if (parsed !== value) onChange(parsed);
        setIsOpen(false);
      } else if (draft === '' && allowClear) {
        if (value !== '') onChange('');
        setIsOpen(false);
      }
    } else if (e.key === 'Escape') {
      setDraft(isoToBR(value));
      setIsInvalidDraft(false);
      setIsOpen(false);
      inputRef.current?.blur();
    }
  };

  const handleSelectDate = (iso: string) => {
    setDraft(isoToBR(iso));
    setIsInvalidDraft(false);
    setIsOpen(false);
    if (iso !== value) {
      onChange(iso);
    }
  };

  const handleClear = () => {
    if (!allowClear) return;
    setDraft('');
    setIsInvalidDraft(false);
    setIsOpen(false);
    if (value !== '') {
      onChange('');
    }
  };

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => Math.max(1900, y - 1));
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => Math.min(2199, y + 1));
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const gridCells = useMemo(() => getMonthCalendarGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const yearOptions = useMemo(() => {
    const currentYear = Number(todayISO.slice(0, 4));
    const minY = Math.min(currentYear - 10, viewYear - 5);
    const maxY = Math.max(currentYear + 15, viewYear + 5);
    const list: number[] = [];
    for (let y = minY; y <= maxY; y++) list.push(y);
    return list;
  }, [todayISO, viewYear]);

  const invalidRingClass = isInvalidDraft
    ? 'border-[#DC2626] dark:border-[#F87171] ring-1 ring-[#DC2626]/40'
    : '';

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center ${compact ? 'w-full' : 'w-full'}`}
    >
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        disabled={disabled}
        required={required}
        aria-label={ariaLabel}
        title={title}
        data-testid={dataTestId}
        placeholder={placeholder}
        value={draft}
        onFocus={() => setIsFocused(true)}
        onChange={handleInputChange}
        onBlur={handleInputBlur}
        onKeyDown={handleInputKeyDown}
        className={`${className} ${compact ? 'pr-5' : 'pr-7'} ${invalidRingClass}`}
      />
      {!disabled && (
        <button
          type="button"
          tabIndex={-1}
          onClick={openCalendar}
          aria-label={ariaLabel ? `Abrir calendário: ${ariaLabel}` : 'Abrir calendário'}
          title="Selecionar data no calendário"
          className={`absolute ${
            compact ? 'right-0.5 p-0.5' : 'right-1.5 p-1'
          } text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[2px] cursor-pointer flex items-center justify-center`}
        >
          <Calendar className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        </button>
      )}

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Seletor de data"
            style={{ top: coords.top, left: coords.left, width: POPOVER_WIDTH }}
            className="fixed z-[120] bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] shadow-lg p-2.5 select-none text-[#111827] dark:text-[#F1F5F9]"
          >
            {/* Header mês/ano */}
            <div className="flex items-center justify-between gap-1 mb-2">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Mês anterior"
                className="p-1 text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center gap-1 min-w-0">
                <select
                  aria-label="Selecionar mês"
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  className="px-1 py-0.5 text-[11px] font-semibold bg-white dark:bg-[#1C212B] border border-[#E4E6EB] dark:border-[#303847] rounded-[2px] text-[#111827] dark:text-[#F1F5F9] cursor-pointer"
                >
                  {PT_BR_MONTH_NAMES.map((mName, idx) => (
                    <option key={mName} value={idx}>
                      {mName}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Selecionar ano"
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="px-1 py-0.5 text-[11px] font-mono font-semibold bg-white dark:bg-[#1C212B] border border-[#E4E6EB] dark:border-[#303847] rounded-[2px] text-[#111827] dark:text-[#F1F5F9] cursor-pointer"
                >
                  {yearOptions.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Próximo mês"
                className="p-1 text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Dias da semana */}
            <div className="grid grid-cols-7 gap-0.5 mb-1">
              {PT_BR_WEEKDAY_SHORT.map((dayLabel, i) => (
                <div
                  key={`${dayLabel}-${i}`}
                  className="text-center text-[10px] font-semibold text-[#6B7280] dark:text-[#94A3B8] py-0.5"
                >
                  {dayLabel}
                </div>
              ))}
            </div>

            {/* Grade de dias */}
            <div className="grid grid-cols-7 gap-0.5">
              {gridCells.map((cell) => {
                const isSelected = cell.iso === value;
                const isToday = cell.iso === todayISO;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleSelectDate(cell.iso)}
                    className={`h-7 w-full text-[11px] font-mono tabular-nums rounded-[2px] flex items-center justify-center cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#2563EB] text-white font-semibold'
                        : isToday
                          ? 'border border-[#2563EB] dark:border-[#60A5FA] text-[#1D4ED8] dark:text-[#93C5FD] font-semibold hover:bg-[#EFF6FF] dark:hover:bg-[#1E2D4A]'
                          : cell.inCurrentMonth
                            ? 'text-[#111827] dark:text-[#E2E8F0] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
                            : 'text-[#9CA3AF] dark:text-[#475569] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
                    }`}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            {/* Rodapé: Hoje / Limpar */}
            <div className="mt-2 pt-2 border-t border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleSelectDate(todayISO)}
                className="px-2 py-0.5 text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-[#1E2D4A] rounded-[2px] cursor-pointer"
              >
                Hoje
              </button>
              {allowClear && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-2 py-0.5 text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 rounded-[2px] cursor-pointer"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
