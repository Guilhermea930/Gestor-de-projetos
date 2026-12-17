import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Gauge, X } from 'lucide-react';
import type { EffortConfig, EffortSize, EffortSizeKey } from '../types/pm';
import {
  EFFORT_SIZE_KEYS,
  formatEffortHours,
  isPresetEffortSize,
  resolveWorkItemEffortHours,
} from '../domain/effortAllocation';

export interface EffortSelectionPatch {
  effortSize: EffortSize | null;
  estimatedHours: number | null;
}

interface EffortPickerProps {
  effortSize?: EffortSize | null;
  estimatedHours?: number | null;
  effortConfig: EffortConfig;
  disabled?: boolean;
  variant?: 'compact-inline' | 'inline-strip';
  align?: 'left' | 'right';
  itemName?: string;
  testId?: string;
  onChange: (next: EffortSelectionPatch) => void;
}

export function EffortPicker({
  effortSize = null,
  estimatedHours = null,
  effortConfig,
  disabled = false,
  variant = 'compact-inline',
  align = 'right',
  itemName,
  testId,
  onChange,
}: EffortPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const closeTimeoutRef = useRef<number | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState<{
    top: number;
    left: number;
    placement: 'top' | 'bottom';
  } | null>(null);
  const [showManualInput, setShowManualInput] = useState(effortSize === 'manual');
  const [manualDraft, setManualDraft] = useState<string>(
    effortSize === 'manual' && typeof estimatedHours === 'number' && estimatedHours > 0
      ? String(estimatedHours)
      : ''
  );

  const resolvedHours = resolveWorkItemEffortHours(
    { effortSize, estimatedHours },
    effortConfig
  );
  const hasEffort = resolvedHours !== null;

  const updatePopoverPosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const approxWidth = showManualInput ? 310 : 230;
    const placeAbove = rect.top > 56;
    const rawLeft = align === 'right' ? rect.right - approxWidth : rect.left;
    const clampedLeft = Math.max(8, Math.min(rawLeft, window.innerWidth - approxWidth - 8));
    setPopoverCoords({
      top: placeAbove ? rect.top : rect.bottom,
      left: clampedLeft,
      placement: placeAbove ? 'top' : 'bottom',
    });
  }, [align, showManualInput]);

  useEffect(() => {
    if (effortSize === 'manual' && typeof estimatedHours === 'number' && estimatedHours > 0) {
      setManualDraft(String(estimatedHours));
    } else if (effortSize !== 'manual') {
      setManualDraft('');
      if (variant === 'inline-strip') {
        setShowManualInput(false);
      }
    }
  }, [effortSize, estimatedHours, variant]);

  useEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      const inTrigger = containerRef.current?.contains(target);
      const inPopover = popoverRef.current?.contains(target);
      if (!inTrigger && !inPopover) {
        setIsOpen(false);
        setIsPinned(false);
        if (effortSize !== 'manual') {
          setShowManualInput(false);
        }
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setIsPinned(false);
      }
    };
    const handleViewportChange = () => {
      updatePopoverPosition();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [isOpen, effortSize, updatePopoverPosition]);

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current !== null) {
        window.clearTimeout(closeTimeoutRef.current);
      }
    };
  }, []);

  const clearCloseTimer = () => {
    if (closeTimeoutRef.current !== null) {
      window.clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  const scheduleCloseIfUnpinned = () => {
    clearCloseTimer();
    if (isPinned || showManualInput) return;
    closeTimeoutRef.current = window.setTimeout(() => {
      setIsOpen(false);
    }, 140);
  };

  const handleSelectPreset = (key: EffortSizeKey) => {
    if (disabled) return;
    if (effortSize === key) {
      onChange({ effortSize: null, estimatedHours: null });
    } else {
      onChange({
        effortSize: key,
        estimatedHours: effortConfig[key],
      });
    }
    setShowManualInput(false);
    setIsPinned(false);
    setIsOpen(false);
  };

  const handleOpenManual = () => {
    if (disabled) return;
    setShowManualInput(true);
    setIsPinned(true);
    setIsOpen(true);
    if (!manualDraft && resolvedHours !== null) {
      setManualDraft(String(resolvedHours));
    }
    window.requestAnimationFrame(() => {
      updatePopoverPosition();
      manualInputRef.current?.focus();
      manualInputRef.current?.select();
    });
  };

  const handleCommitManual = () => {
    if (disabled) return;
    const normalized = manualDraft.replace(',', '.').trim();
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      onChange({ effortSize: null, estimatedHours: null });
      setShowManualInput(false);
      setIsPinned(false);
      setIsOpen(false);
      return;
    }
    const clamped = Math.round(Math.min(2000, Math.max(0.25, parsed)) * 100) / 100;
    onChange({
      effortSize: 'manual',
      estimatedHours: clamped,
    });
    setManualDraft(String(clamped));
    setIsPinned(false);
    setIsOpen(false);
  };

  const handleClear = () => {
    if (disabled) return;
    onChange({ effortSize: null, estimatedHours: null });
    setManualDraft('');
    setShowManualInput(false);
    setIsPinned(false);
    setIsOpen(false);
  };

  const compactLabel = hasEffort
    ? isPresetEffortSize(effortSize)
      ? `${effortSize}·${formatEffortHours(resolvedHours)}`
      : formatEffortHours(resolvedHours)
    : '';

  const compactTitle = hasEffort
    ? isPresetEffortSize(effortSize)
      ? `Esforço estimado: ${effortSize} (${formatEffortHours(resolvedHours)} úteis)`
      : `Esforço manual: ${formatEffortHours(resolvedHours)} úteis`
    : 'Definir estimativa de esforço em horas úteis';

  if (variant === 'inline-strip') {
    return (
      <div
        ref={containerRef}
        data-testid={testId}
        onClick={(e) => e.stopPropagation()}
        className="flex flex-wrap items-center gap-1"
      >
        <div
          role="group"
          aria-label={itemName ? `Esforço estimado de ${itemName}` : 'Esforço estimado'}
          className="inline-flex items-center border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden bg-white dark:bg-[#161B22]"
        >
          {EFFORT_SIZE_KEYS.map((key) => {
            const active = effortSize === key;
            const hrs = effortConfig[key];
            return (
              <button
                key={key}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectPreset(key)}
                title={`${key} (${formatEffortHours(hrs)} úteis)`}
                aria-pressed={active}
                className={`px-2 py-1 text-[11px] font-medium border-r border-[#E5E7EB] dark:border-[#252C38] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-baseline gap-1 ${
                  active
                    ? 'bg-[#18191C] dark:bg-[#2563EB] text-white'
                    : 'text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
                }`}
              >
                <span>{key}</span>
                <span
                  className={`text-[9.5px] font-mono tabular-nums ${
                    active ? 'text-white/75' : 'text-[#9CA3AF] dark:text-[#64748B]'
                  }`}
                >
                  {formatEffortHours(hrs)}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            disabled={disabled}
            onClick={handleOpenManual}
            title="Definir horas úteis manualmente"
            aria-pressed={effortSize === 'manual' || showManualInput}
            className={`px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              effortSize === 'manual' || showManualInput
                ? 'bg-[#18191C] dark:bg-[#2563EB] text-white'
                : 'text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
            }`}
          >
            Manual
          </button>
        </div>

        {(showManualInput || effortSize === 'manual') && !disabled && (
          <div className="inline-flex items-center gap-1">
            <div className="inline-flex items-center border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] focus-within:border-[#2563EB] dark:focus-within:border-[#60A5FA]">
              <input
                ref={manualInputRef}
                type="number"
                min={0.25}
                max={2000}
                step={0.5}
                value={manualDraft}
                onChange={(e) => setManualDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCommitManual();
                  } else if (e.key === 'Escape') {
                    setShowManualInput(false);
                  }
                }}
                placeholder="h"
                aria-label="Horas úteis manuais"
                className="w-[58px] px-1.5 py-1 text-[11px] font-mono tabular-nums bg-transparent text-[#111827] dark:text-[#F1F5F9] focus:outline-none"
              />
              <span className="pr-1.5 text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                h
              </span>
            </div>
            <button
              type="button"
              onClick={handleCommitManual}
              title="Salvar horas manuais"
              aria-label="Salvar horas manuais"
              className="w-6 h-6 inline-flex items-center justify-center rounded-[2px] bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] cursor-pointer"
            >
              <Check className="w-3 h-3" />
            </button>
          </div>
        )}

        {hasEffort && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            title="Limpar estimativa de esforço"
            aria-label="Limpar estimativa de esforço"
            className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#F87171] rounded-[2px] cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>
    );
  }

  // variant === 'compact-inline'
  if (disabled) {
    if (!hasEffort) return null;
    return (
      <span
        data-testid={testId}
        title={compactTitle}
        className="text-[10px] font-mono tabular-nums text-[#6B7280] dark:text-[#94A3B8] shrink-0"
      >
        {compactLabel}
      </span>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid={testId}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onMouseEnter={() => {
        clearCloseTimer();
        setIsOpen(true);
      }}
      onMouseLeave={scheduleCloseIfUnpinned}
      className="relative inline-flex items-center shrink-0"
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (isPinned) {
            setIsPinned(false);
            setIsOpen(false);
          } else {
            setIsPinned(true);
            setIsOpen(true);
          }
        }}
        title={compactTitle}
        aria-label={
          itemName
            ? `Esforço de ${itemName}: ${compactLabel || 'não definido'}`
            : compactTitle
        }
        aria-expanded={isOpen}
        className={`inline-flex items-center gap-0.5 px-1 py-0.5 rounded-[2px] text-[10px] font-mono tabular-nums transition-all cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#2563EB] ${
          hasEffort
            ? 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9] hover:bg-[#ECEEF2] dark:hover:bg-[#242B38]'
            : 'text-[#9CA3AF] dark:text-[#64748B] opacity-40 group-hover:opacity-100 focus:opacity-100 hover:text-[#374151] dark:hover:text-[#CBD5E1] hover:bg-[#ECEEF2] dark:hover:bg-[#242B38]'
        }`}
      >
        {hasEffort ? (
          <span>{compactLabel}</span>
        ) : (
          <Gauge className="w-3 h-3" aria-hidden="true" />
        )}
      </button>

      {isOpen &&
        popoverCoords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Selecionar esforço em horas úteis"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleCloseIfUnpinned}
            style={{
              position: 'fixed',
              top: popoverCoords.top,
              left: popoverCoords.left,
              transform: popoverCoords.placement === 'top' ? 'translateY(-100%)' : 'none',
            }}
            className={`z-[90] ${popoverCoords.placement === 'top' ? 'pb-1' : 'pt-1'}`}
          >
            <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[3px] shadow-lg p-1 flex items-center gap-0.5 whitespace-nowrap">
              {EFFORT_SIZE_KEYS.map((key) => {
                const active = effortSize === key;
                const hrs = effortConfig[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectPreset(key)}
                    title={`${key} · ${formatEffortHours(hrs)} úteis`}
                    aria-pressed={active}
                    className={`px-1.5 py-0.5 text-[10.5px] font-medium rounded-[2px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#18191C] dark:bg-[#2563EB] text-white'
                        : 'text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
                    }`}
                  >
                    {key}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={handleOpenManual}
                title="Informar horas úteis manualmente"
                aria-pressed={effortSize === 'manual' || showManualInput}
                className={`px-1.5 py-0.5 text-[10.5px] font-medium rounded-[2px] transition-colors cursor-pointer ${
                  effortSize === 'manual' || showManualInput
                    ? 'bg-[#18191C] dark:bg-[#2563EB] text-white'
                    : 'text-[#4B5563] dark:text-[#94A3B8] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
                }`}
              >
                Man.
              </button>

              {showManualInput && (
                <div className="inline-flex items-center gap-0.5 pl-1 ml-0.5 border-l border-[#E5E7EB] dark:border-[#252C38]">
                  <input
                    ref={manualInputRef}
                    type="number"
                    min={0.25}
                    max={2000}
                    step={0.5}
                    value={manualDraft}
                    onChange={(e) => setManualDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCommitManual();
                      } else if (e.key === 'Escape') {
                        setShowManualInput(false);
                        setIsPinned(false);
                        setIsOpen(false);
                      }
                    }}
                    placeholder="h"
                    aria-label="Horas úteis manuais"
                    className="w-[46px] px-1 py-0.5 text-[10.5px] font-mono tabular-nums border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#0D1117] text-[#111827] dark:text-[#F1F5F9] focus:outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="button"
                    onClick={handleCommitManual}
                    title="Salvar horas"
                    aria-label="Salvar horas"
                    className="w-5 h-5 inline-flex items-center justify-center rounded-[2px] bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] cursor-pointer"
                  >
                    <Check className="w-2.5 h-2.5" />
                  </button>
                </div>
              )}

              {hasEffort && (
                <button
                  type="button"
                  onClick={handleClear}
                  title="Limpar esforço"
                  aria-label="Limpar esforço"
                  className="p-0.5 ml-0.5 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#F87171] rounded-[2px] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
