import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, UserCheck } from 'lucide-react';
import type { User } from '../types/pm';
import { ROLE_METADATA } from '../domain/permissions';
import type { AssistantRecommendation } from '../domain/workload';

interface AssigneePickerProps {
  id?: string;
  ariaLabel: string;
  testId?: string;
  value: string | null;
  users: User[];
  recommendation: AssistantRecommendation;
  disabled?: boolean;
  variant?: 'inline' | 'field';
  placeholder?: string;
  onChange: (nextAssigneeId: string | null) => void;
}

function formatLoadLabel(count: number): string {
  return count === 1 ? '1 ativa' : `${count} ativas`;
}

export function AssigneePicker({
  id,
  ariaLabel,
  testId,
  value,
  users,
  recommendation,
  disabled = false,
  variant = 'field',
  placeholder = 'Sem responsável',
  onChange,
}: AssigneePickerProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  }>({ top: 0, left: 0, width: 260, openUp: false });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const selectedUser = useMemo(
    () => (value ? users.find((u) => u.id === value) ?? null : null),
    [users, value]
  );

  const suggestedAssistant = recommendation.suggestedAssistantId
    ? users.find((u) => u.id === recommendation.suggestedAssistantId) ?? null
    : null;

  const updateMenuPosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const minMenuWidth = Math.max(rect.width, 268);
    const maxMenuWidth = Math.min(320, window.innerWidth - 16);
    const width = Math.min(minMenuWidth, maxMenuWidth);
    const estimatedHeight = 290;
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const openUp = spaceBelow < estimatedHeight && rect.top > spaceBelow;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const top = openUp ? Math.max(8, rect.top - 4) : rect.bottom + 4;
    setCoords({ top, left, width, openUp });
  };

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();

    const handleDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleScrollOrResize = (e: Event) => {
      if (e.type === 'scroll' && menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener('mousedown', handleDocMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleDocMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open]);

  const handleSelect = (nextId: string | null) => {
    setOpen(false);
    onChange(nextId);
  };

  const isSelectedSuggested =
    Boolean(selectedUser && suggestedAssistant && selectedUser.id === suggestedAssistant.id);

  const triggerClass =
    variant === 'inline'
      ? `w-full min-w-0 px-1 py-0.5 text-[12px] border rounded-[2px] flex items-center justify-between gap-1 text-left transition-colors focus:outline-none ${
          disabled
            ? 'border-transparent bg-transparent text-[#6B7280] dark:text-[#94A3B8] cursor-not-allowed'
            : open
              ? 'border-[#2563EB] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] cursor-pointer'
              : 'border-transparent hover:border-[#D1D5DB] dark:hover:border-[#475569] bg-transparent focus:border-[#2563EB] dark:focus:border-[#60A5FA] focus:bg-white cursor-pointer'
        }`
      : `w-full min-w-0 px-2.5 py-1.5 text-[12px] font-medium border rounded-[2px] flex items-center justify-between gap-2 text-left transition-colors focus:outline-none ${
          disabled
            ? 'bg-[#F3F4F6] dark:bg-[#1E2430] border-[#D1D5DB] dark:border-[#303847] text-[#6B7280] dark:text-[#94A3B8] cursor-not-allowed'
            : open
              ? 'bg-white dark:bg-[#161B22] border-[#2563EB] text-[#111827] dark:text-[#F1F5F9] cursor-pointer'
              : 'bg-white dark:bg-[#161B22] border-[#D1D5DB] dark:border-[#303847] hover:border-[#9CA3AF] dark:hover:border-[#475569] text-[#111827] dark:text-[#F1F5F9] cursor-pointer'
        }`;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        data-testid={testId}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => {
          if (disabled) return;
          if (!open) updateMenuPosition();
          setOpen((prev) => !prev);
        }}
        className={triggerClass}
      >
        <span className="flex items-center gap-1.5 min-w-0 flex-1">
          {selectedUser ? (
            <>
              <span
                className={`w-5 h-5 text-[10px] font-semibold flex items-center justify-center rounded-[2px] shrink-0 ${
                  isSelectedSuggested
                    ? 'bg-[#D1FAE5] text-[#065F46] dark:text-[#86EFAC] border border-[#6EE7B7]'
                    : 'bg-[#E5E7EB] dark:bg-[#2B3240] text-[#1F2937] dark:text-[#E2E8F0]'
                }`}
              >
                {selectedUser.initials}
              </span>
              <span className="truncate text-[#1F2937] dark:text-[#E2E8F0]">
                {selectedUser.name}
                {variant === 'field' ? ` (${ROLE_METADATA[selectedUser.role].label})` : ''}
              </span>
            </>
          ) : (
            <span className="truncate text-[#9CA3AF] dark:text-[#64748B]">{placeholder}</span>
          )}
        </span>
        {!disabled && <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#94A3B8] shrink-0" />}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            data-testid={testId ? `${testId}-menu` : 'assignee-picker-menu'}
            style={{
              position: 'fixed',
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              ...(coords.openUp
                ? { bottom: `${window.innerHeight - coords.top}px` }
                : { top: `${coords.top}px` }),
            }}
            className="z-[70] bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] shadow-md overflow-hidden flex flex-col max-h-[296px]"
          >
            {suggestedAssistant && (
              <div
                data-testid="assignee-suggested-banner"
                className="px-2.5 py-2 bg-[#ECFDF5] dark:bg-[#052E16]/55 border-b border-[#A7F3D0] flex items-center justify-between gap-2 shrink-0"
              >
                <div className="min-w-0 flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-[1px] bg-[#059669] shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 text-[11px] text-[#065F46] dark:text-[#86EFAC] leading-tight">
                    <span className="font-semibold truncate block">
                      Sugestão: {suggestedAssistant.name}
                    </span>
                    <span className="text-[10px] font-mono text-[#047857] dark:text-[#6EE7B7] tabular-nums">
                      Menor carga ({formatLoadLabel(recommendation.minActiveCount)})
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelect(suggestedAssistant.id)}
                  className="px-2 py-0.5 text-[10px] font-semibold bg-[#059669] hover:bg-[#047857] text-white rounded-[2px] shrink-0 cursor-pointer"
                >
                  Atribuir
                </button>
              </div>
            )}

            <div className="overflow-y-auto py-1 divide-y divide-[#F3F4F6]">
              <button
                type="button"
                role="option"
                aria-selected={value === null}
                onClick={() => handleSelect(null)}
                className={`w-full px-2.5 py-1.5 text-[12px] flex items-center justify-between gap-2 text-left cursor-pointer ${
                  value === null
                    ? 'bg-[#F3F4F6] dark:bg-[#1E2430] text-[#111827] dark:text-[#F1F5F9] font-medium'
                    : 'text-[#6B7280] dark:text-[#94A3B8] hover:bg-[#F9FAFB] dark:hover:bg-[#202632]'
                }`}
              >
                <span>{placeholder}</span>
                {value === null && <Check className="w-3.5 h-3.5 text-[#111827] dark:text-[#F1F5F9] shrink-0" />}
              </button>

              {users.map((u) => {
                const isSelected = value === u.id;
                const isSuggested = u.id === recommendation.suggestedAssistantId;
                const activeCount = recommendation.activeCountByUserId[u.id] ?? 0;

                return (
                  <button
                    key={u.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-suggested-assistant={isSuggested ? 'true' : undefined}
                    data-testid={`assignee-option-${u.id}`}
                    onClick={() => handleSelect(u.id)}
                    className={`w-full px-2.5 py-1.5 text-[12px] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                      isSuggested
                        ? 'bg-[#ECFDF5] dark:bg-[#052E16]/55 hover:bg-[#D1FAE5] border-l-[3px] border-l-[#059669] text-[#065F46] dark:text-[#86EFAC]'
                        : isSelected
                          ? 'bg-[#EFF6FF] dark:bg-[#172554]/55 text-[#1D4ED8] dark:text-[#93C5FD]'
                          : 'text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F9FAFB] dark:hover:bg-[#202632]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className={`w-5 h-5 text-[10px] font-semibold flex items-center justify-center rounded-[2px] shrink-0 ${
                          isSuggested
                            ? 'bg-[#A7F3D0] text-[#065F46] dark:text-[#86EFAC]'
                            : 'bg-[#E5E7EB] dark:bg-[#2B3240] text-[#1F2937] dark:text-[#E2E8F0]'
                        }`}
                      >
                        {u.initials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`truncate ${
                              isSuggested || isSelected ? 'font-semibold' : 'font-medium'
                            }`}
                          >
                            {u.name}
                          </span>
                          {isSuggested && (
                            <span className="px-1 py-0.25 text-[9px] font-semibold uppercase tracking-wide border border-[#6EE7B7] bg-white dark:bg-[#161B22] text-[#047857] dark:text-[#6EE7B7] rounded-[2px] shrink-0">
                              Menor carga
                            </span>
                          )}
                        </div>
                        <div
                          className={`text-[10px] ${
                            isSuggested ? 'text-[#047857] dark:text-[#6EE7B7]' : 'text-[#6B7280] dark:text-[#94A3B8]'
                          }`}
                        >
                          {ROLE_METADATA[u.role].label}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {u.role === 'assistente' && (
                        <span
                          className={`text-[10px] font-mono tabular-nums ${
                            isSuggested ? 'text-[#065F46] dark:text-[#86EFAC] font-semibold' : 'text-[#6B7280] dark:text-[#94A3B8]'
                          }`}
                        >
                          {formatLoadLabel(activeCount)}
                        </span>
                      )}
                      {isSelected && (
                        <Check
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSuggested ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#2563EB] dark:text-[#60A5FA]'
                          }`}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

interface AssistantWorkloadHintProps {
  users: User[];
  recommendation: AssistantRecommendation;
  selectedAssigneeId: string | null;
  onSelectSuggested: (userId: string) => void;
}

export function AssistantWorkloadHint({
  users,
  recommendation,
  selectedAssigneeId,
  onSelectSuggested,
}: AssistantWorkloadHintProps) {
  if (!recommendation.suggestedAssistantId) return null;
  const suggested = users.find((u) => u.id === recommendation.suggestedAssistantId);
  if (!suggested) return null;

  const isAlreadySelected = selectedAssigneeId === suggested.id;

  return (
    <div
      data-testid="assistant-workload-hint"
      className="mt-1.5 px-2.5 py-1.5 bg-[#ECFDF5] dark:bg-[#052E16]/55 border border-[#A7F3D0] rounded-[2px] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#065F46] dark:text-[#86EFAC]"
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <UserCheck className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
        <span className="min-w-0 truncate">
          {isAlreadySelected ? (
            <>
              <strong>{suggested.name}</strong> possui a menor carga atual entre assistentes (
              <span className="font-mono tabular-nums">
                {formatLoadLabel(recommendation.minActiveCount)}
              </span>
              ).
            </>
          ) : (
            <>
              Menor carga (assistente): <strong>{suggested.name}</strong>{' '}
              <span className="font-mono tabular-nums text-[#047857] dark:text-[#6EE7B7]">
                ({formatLoadLabel(recommendation.minActiveCount)})
              </span>
            </>
          )}
        </span>
      </div>
      {!isAlreadySelected && (
        <button
          type="button"
          onClick={() => onSelectSuggested(suggested.id)}
          className="px-2 py-0.5 text-[10px] font-semibold bg-[#059669] hover:bg-[#047857] text-white rounded-[2px] shrink-0 cursor-pointer"
        >
          Atribuir
        </button>
      )}
    </div>
  );
}
