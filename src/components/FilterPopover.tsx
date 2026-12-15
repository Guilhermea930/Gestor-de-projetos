import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SlidersHorizontal, X } from 'lucide-react';

export interface ActiveFilterTag {
  key: string;
  label: string;
  onRemove: () => void;
}

interface FilterPopoverProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  activeCount: number;
  activeTags?: ActiveFilterTag[];
  canClear: boolean;
  onClear: () => void;
  onApply: () => void;
  title?: string;
  buttonLabel?: string;
  align?: 'left' | 'right';
  width?: number;
  testId?: string;
  children: React.ReactNode;
}

export function FilterPopover({
  isOpen,
  onOpenChange,
  activeCount,
  activeTags = [],
  canClear,
  onClear,
  onApply,
  title = 'Filtros',
  buttonLabel = 'Filtros',
  align = 'left',
  width = 320,
  testId,
  children,
}: FilterPopoverProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  const computePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;

    const rect = triggerEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const effectiveWidth = Math.min(width, vw - margin * 2);
    const measuredHeight = popoverRef.current?.offsetHeight ?? 340;

    let left = align === 'right' ? rect.right - effectiveWidth : rect.left;
    if (left + effectiveWidth > vw - margin) {
      left = vw - effectiveWidth - margin;
    }
    if (left < margin) {
      left = margin;
    }

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    let top = rect.bottom + 6;
    if (spaceBelow < measuredHeight && spaceAbove > spaceBelow) {
      top = Math.max(margin, rect.top - measuredHeight - 6);
    } else {
      top = Math.min(top, Math.max(margin, vh - measuredHeight - margin));
    }

    setCoords({ top, left });
  }, [align, width]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setCoords(null);
      return;
    }
    computePosition();
  }, [isOpen, computePosition]);

  useEffect(() => {
    if (!isOpen) return;

    // Re-measure once popover mounts with actual height
    const frame = requestAnimationFrame(() => computePosition());

    const handlePointerDown = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        onOpenChange(false);
      }
    };

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onOpenChange(false);
        triggerRef.current?.focus();
      }
    };

    const handleReposition = () => computePosition();

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, onOpenChange, computePosition]);

  const hasActive = activeCount > 0;

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5" data-testid={testId}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={hasActive ? `${buttonLabel} (${activeCount} ativo${activeCount > 1 ? 's' : ''})` : buttonLabel}
        title={buttonLabel}
        data-testid={testId ? `${testId}-trigger` : 'filter-popover-trigger'}
        onClick={() => onOpenChange(!isOpen)}
        className={`h-8 px-2.5 text-[12px] font-medium rounded-[4px] border inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
          isOpen || hasActive
            ? 'border-[#93C5FD] dark:border-[#1D4ED8]/60 bg-[#EFF6FF]/80 dark:bg-[#172554]/50 text-[#1D4ED8] dark:text-[#93C5FD] hover:bg-[#DBEAFE]/70 dark:hover:bg-[#1E3A8A]/55'
            : 'border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F9FAFB] dark:hover:bg-[#202632]'
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{buttonLabel}</span>
        {hasActive && (
          <span
            data-testid={testId ? `${testId}-count` : 'filter-popover-count'}
            className="px-1.5 min-w-[18px] h-[18px] inline-flex items-center justify-center rounded-[3px] bg-[#2563EB] text-white text-[10px] font-mono font-semibold tabular-nums leading-none"
          >
            {activeCount}
          </span>
        )}
      </button>

      {activeTags.length > 0 && (
        <div className="inline-flex flex-wrap items-center gap-1">
          {activeTags.map((tag) => (
            <span
              key={tag.key}
              className="h-7 px-2 inline-flex items-center gap-1 text-[11px] text-[#374151] dark:text-[#CBD5E1] bg-[#F3F4F6] dark:bg-[#1E2430] border border-[#E5E7EB] dark:border-[#303847] rounded-[4px] max-w-[220px]"
            >
              <span className="truncate">{tag.label}</span>
              <button
                type="button"
                aria-label={`Remover filtro ${tag.label}`}
                onClick={tag.onRemove}
                className="p-0.5 -mr-0.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[2px] cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={title}
            data-testid={testId ? `${testId}-panel` : 'filter-popover-panel'}
            style={{
              position: 'fixed',
              top: coords ? `${coords.top}px` : '-9999px',
              left: coords ? `${coords.left}px` : '-9999px',
              width: `min(${width}px, calc(100vw - 16px))`,
              visibility: coords ? 'visible' : 'hidden',
            }}
            className="z-50 bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[6px] shadow-lg overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="px-3.5 py-2.5 border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between gap-2 bg-[#FAFAFA] dark:bg-[#1A1F28]">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#94A3B8]" />
                <span>{title}</span>
              </div>
              <button
                type="button"
                aria-label="Fechar filtros"
                onClick={() => onOpenChange(false)}
                className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#E5E7EB] dark:hover:bg-[#2A3241] rounded-[3px] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-3.5 space-y-3 max-h-[min(65vh,420px)] overflow-y-auto">
              {children}
            </div>

            {/* Footer */}
            <div className="px-3.5 py-2.5 bg-[#F9FAFB] dark:bg-[#12161D] border-t border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={!canClear}
                data-testid={testId ? `${testId}-clear` : 'filter-popover-clear'}
                onClick={onClear}
                className="px-2.5 py-1.5 text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed rounded-[4px] hover:bg-[#E5E7EB]/60 dark:hover:bg-[#242B38] transition-colors cursor-pointer"
              >
                Limpar
              </button>
              <button
                type="button"
                data-testid={testId ? `${testId}-apply` : 'filter-popover-apply'}
                onClick={onApply}
                className="px-3.5 py-1.5 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[4px] transition-colors cursor-pointer"
              >
                Aplicar
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
