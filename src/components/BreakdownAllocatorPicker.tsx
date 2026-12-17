import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Building2, Check, ChevronDown, Search, UserCheck, UserPlus, X } from 'lucide-react';
import type { BreakdownAllocationType, User } from '../types/pm';
import {
  EMPTY_BREAKDOWN_ALLOCATION,
  getAllocatableInternalUsers,
  resolveBreakdownAllocation,
  type BreakdownAllocationValue,
} from '../domain/breakdownAllocation';
import { ROLE_METADATA } from '../domain/permissions';

interface BreakdownAllocatorPickerProps {
  value: BreakdownAllocationValue;
  users: User[];
  usersById: Record<string, User>;
  disabled?: boolean;
  variant?: 'drawer' | 'tree';
  ariaLabel?: string;
  popoverTitle?: string;
  emptyLabel?: string;
  clearLabel?: string;
  footerNote?: string;
  dataTestId?: string;
  onChange: (next: BreakdownAllocationValue) => void;
}

const POPOVER_WIDTH = 264;
const POPOVER_HEIGHT = 304;

export function BreakdownAllocatorPicker({
  value,
  users,
  usersById,
  disabled = false,
  variant = 'drawer',
  ariaLabel = 'Alocado com',
  popoverTitle = 'Alocado com',
  emptyLabel,
  clearLabel = 'Limpar',
  footerNote = 'Campo de controle visual — não envia nem exibe o assentamento nas atividades do alocado.',
  dataTestId,
  onChange,
}: BreakdownAllocatorPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [tab, setTab] = useState<BreakdownAllocationType>(() =>
    value.allocatedType === 'external' ? 'external' : 'internal'
  );
  const [search, setSearch] = useState('');
  const [externalDraft, setExternalDraft] = useState(value.allocatedExternalName ?? '');
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const resolved = useMemo(
    () => resolveBreakdownAllocation(value, usersById),
    [value, usersById]
  );

  const internalCandidates = useMemo(() => {
    const eligible = getAllocatableInternalUsers(users);
    const q = search.trim().toLowerCase();
    if (!q) return eligible;
    return eligible.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.title ?? '').toLowerCase().includes(q) ||
        ROLE_METADATA[u.role].label.toLowerCase().includes(q)
    );
  }, [users, search]);

  const computePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;

    const spaceBelow = vh - rect.bottom;
    const top =
      spaceBelow >= POPOVER_HEIGHT + margin || rect.top < POPOVER_HEIGHT + margin
        ? Math.min(rect.bottom + 4, vh - POPOVER_HEIGHT - margin)
        : Math.max(margin, rect.top - POPOVER_HEIGHT - 4);

    let left = variant === 'tree' ? rect.right - POPOVER_WIDTH : rect.left;
    if (left + POPOVER_WIDTH > vw - margin) {
      left = vw - POPOVER_WIDTH - margin;
    }
    if (left < margin) {
      left = margin;
    }
    setCoords({ top, left });
  };

  useEffect(() => {
    if (!isOpen) return;
    computePosition();

    const handlePointerDown = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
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
    const handleReposition = () => computePosition();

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
  }, [isOpen, variant]);

  const handleToggleOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    if (!isOpen) {
      setTab(value.allocatedType === 'external' ? 'external' : 'internal');
      setExternalDraft(value.allocatedExternalName ?? '');
      setSearch('');
    }
    setIsOpen((prev) => !prev);
  };

  const handleSelectInternal = (user: User) => {
    onChange({
      allocatedType: 'internal',
      allocatedUserId: user.id,
      allocatedExternalName: null,
    });
    setIsOpen(false);
  };

  const handleApplyExternal = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = externalDraft.trim();
    if (!trimmed) {
      onChange(EMPTY_BREAKDOWN_ALLOCATION);
      setIsOpen(false);
      return;
    }
    onChange({
      allocatedType: 'external',
      allocatedUserId: null,
      allocatedExternalName: trimmed.slice(0, 120),
    });
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(EMPTY_BREAKDOWN_ALLOCATION);
    setExternalDraft('');
    setIsOpen(false);
  };

  // Read-only rendering
  if (disabled) {
    if (resolved.kind === 'none') {
      return variant === 'tree' ? (
        <span className="text-[11px] text-[#9CA3AF] dark:text-[#64748B]">—</span>
      ) : null;
    }
    return (
      <span
        data-testid={dataTestId}
        title={`Alocado com: ${resolved.label} (${resolved.kind === 'internal' ? 'Interno' : 'Externo'})`}
        className={
          variant === 'tree'
            ? 'inline-flex items-center gap-1 max-w-full px-1 py-0.5 text-[10.5px] rounded-[2px] text-[#6B7280] dark:text-[#94A3B8] truncate'
            : `inline-flex items-center gap-1 max-w-full px-1.5 py-0.5 text-[10.5px] rounded-[2px] border truncate ${
                resolved.kind === 'external'
                  ? 'bg-[#FFFBEB] dark:bg-[#451A03]/45 border-[#FDE68A] dark:border-[#B45309]/50 text-[#92400E] dark:text-[#FCD34D]'
                  : 'bg-[#EFF6FF] dark:bg-[#172554]/45 border-[#BFDBFE] dark:border-[#1D4ED8]/50 text-[#1E40AF] dark:text-[#93C5FD]'
              }`
        }
      >
        {resolved.kind === 'external' ? (
          <Building2 className="w-2.5 h-2.5 shrink-0 opacity-75" />
        ) : (
          <UserCheck className="w-2.5 h-2.5 shrink-0 opacity-75" />
        )}
        <span className="truncate">{resolved.label}</span>
      </span>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid={dataTestId}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        onClick={handleToggleOpen}
        title={
          resolved.kind !== 'none'
            ? `Alocado com: ${resolved.label} (${resolved.kind === 'internal' ? 'Interno' : 'Externo'}) — clique para alterar`
            : 'Definir com quem este assentamento está alocado (interno ou externo — opcional)'
        }
        className={
          variant === 'tree'
            ? `group/alloc inline-flex items-center gap-1 max-w-full px-1.5 py-0.5 text-[10.5px] rounded-[2px] border transition-colors cursor-pointer ${
                resolved.kind === 'external'
                  ? 'bg-transparent border-transparent hover:border-[#D1D5DB] dark:hover:border-[#303847] hover:bg-white dark:hover:bg-[#161B22] text-[#6B7280] dark:text-[#94A3B8] hover:text-[#374151] dark:hover:text-[#CBD5E1]'
                  : resolved.kind === 'internal'
                    ? 'bg-transparent border-transparent hover:border-[#D1D5DB] dark:hover:border-[#303847] hover:bg-white dark:hover:bg-[#161B22] text-[#6B7280] dark:text-[#94A3B8] hover:text-[#374151] dark:hover:text-[#CBD5E1]'
                    : 'border-transparent hover:border-[#D1D5DB] dark:hover:border-[#303847] text-[#9CA3AF]/80 dark:text-[#64748B]/80 hover:text-[#4B5563] dark:hover:text-[#CBD5E1] hover:bg-white dark:hover:bg-[#161B22]'
              }`
            : `inline-flex items-center gap-1.5 max-w-full px-2 py-0.5 text-[11px] rounded-[2px] border transition-colors cursor-pointer ${
                resolved.kind === 'external'
                  ? 'bg-[#FFFBEB] dark:bg-[#451A03]/45 border-[#FDE68A] dark:border-[#B45309]/50 text-[#92400E] dark:text-[#FCD34D] hover:border-[#F59E0B]'
                  : resolved.kind === 'internal'
                    ? 'bg-[#EFF6FF] dark:bg-[#172554]/45 border-[#BFDBFE] dark:border-[#1D4ED8]/50 text-[#1E40AF] dark:text-[#93C5FD] hover:border-[#3B82F6]'
                    : 'bg-white dark:bg-[#161B22] border-dashed border-[#D1D5DB] dark:border-[#303847] text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9] hover:border-[#9CA3AF]'
              }`
        }
      >
        {resolved.kind === 'external' ? (
          <>
            <Building2
              className={
                variant === 'tree'
                  ? 'w-2.5 h-2.5 shrink-0 text-[#9CA3AF] dark:text-[#64748B]'
                  : 'w-3 h-3 shrink-0'
              }
            />
            <span className="truncate">{resolved.label}</span>
            <span
              className={
                variant === 'tree'
                  ? 'text-[8.5px] uppercase font-mono text-[#9CA3AF] dark:text-[#64748B] shrink-0'
                  : 'text-[9px] uppercase font-mono opacity-75 shrink-0'
              }
            >
              Ext
            </span>
          </>
        ) : resolved.kind === 'internal' ? (
          <>
            <span
              className={
                variant === 'tree'
                  ? 'w-3.5 h-3.5 rounded-[2px] bg-[#E5E7EB]/85 dark:bg-[#252C38] text-[#6B7280] dark:text-[#94A3B8] text-[8.5px] font-medium flex items-center justify-center shrink-0'
                  : 'w-4 h-4 rounded-[2px] bg-[#2563EB]/15 dark:bg-[#3B82F6]/25 text-[#1D4ED8] dark:text-[#93C5FD] text-[9px] font-semibold flex items-center justify-center shrink-0'
              }
            >
              {resolved.initials}
            </span>
            <span className="truncate">{resolved.label}</span>
          </>
        ) : (
          <>
            <UserPlus
              className={
                variant === 'tree'
                  ? 'w-2.5 h-2.5 shrink-0 opacity-60'
                  : 'w-3 h-3 shrink-0 opacity-75'
              }
            />
            <span className="truncate">
              {emptyLabel ?? (variant === 'tree' ? 'Alocado com...' : 'Alocado com (opcional)')}
            </span>
          </>
        )}
        <ChevronDown
          className={
            variant === 'tree'
              ? 'w-2.5 h-2.5 shrink-0 opacity-0 group-hover/alloc:opacity-60 transition-opacity'
              : 'w-2.5 h-2.5 shrink-0 opacity-60'
          }
        />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={popoverTitle}
            style={{ top: coords.top, left: coords.left, width: POPOVER_WIDTH }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[130] bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] shadow-lg overflow-hidden text-[#111827] dark:text-[#F1F5F9]"
          >
            {/* Header + Tabs */}
            <div className="px-2.5 py-2 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  {popoverTitle}
                </span>
                {resolved.kind !== 'none' && (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#6B7280] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#F87171] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>{clearLabel}</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#E5E7EB]/70 dark:bg-[#0E1117] rounded-[2px]">
                <button
                  type="button"
                  onClick={() => setTab('internal')}
                  className={`py-1 text-[11px] font-medium rounded-[2px] flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    tab === 'internal'
                      ? 'bg-white dark:bg-[#1E2532] text-[#111827] dark:text-[#F1F5F9] shadow-xs'
                      : 'text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#E2E8F0]'
                  }`}
                >
                  <UserCheck className="w-3 h-3" />
                  <span>Interno</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('external')}
                  className={`py-1 text-[11px] font-medium rounded-[2px] flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    tab === 'external'
                      ? 'bg-white dark:bg-[#1E2532] text-[#111827] dark:text-[#F1F5F9] shadow-xs'
                      : 'text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#E2E8F0]'
                  }`}
                >
                  <Building2 className="w-3 h-3" />
                  <span>Externo</span>
                </button>
              </div>
            </div>

            {tab === 'internal' ? (
              <div className="p-2 space-y-1.5">
                <div className="relative">
                  <Search className="w-3 h-3 text-[#9CA3AF] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar colaborador..."
                    aria-label="Buscar colaborador interno"
                    className="w-full pl-6 pr-2 py-1 text-[11.5px] bg-white dark:bg-[#0E1117] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="max-h-44 overflow-y-auto space-y-0.5">
                  {internalCandidates.length === 0 ? (
                    <p className="px-2 py-3 text-center text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                      Nenhum usuário operacional encontrado.
                    </p>
                  ) : (
                    internalCandidates.map((u) => {
                      const isSelected =
                        value.allocatedType === 'internal' && value.allocatedUserId === u.id;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => handleSelectInternal(u)}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 text-left rounded-[2px] cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#EFF6FF] dark:bg-[#1E2D4A] text-[#1D4ED8] dark:text-[#93C5FD]'
                              : 'hover:bg-[#F3F4F6] dark:hover:bg-[#1E2532] text-[#111827] dark:text-[#E2E8F0]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-[2px] bg-[#E5E7EB] dark:bg-[#2B3240] text-[#374151] dark:text-[#CBD5E1] text-[9.5px] font-semibold flex items-center justify-center shrink-0">
                              {u.initials}
                            </span>
                            <div className="min-w-0">
                              <div className="text-[11.5px] font-medium truncate">{u.name}</div>
                              <div className="text-[10px] text-[#6B7280] dark:text-[#94A3B8] truncate">
                                {u.title || ROLE_METADATA[u.role].label}
                              </div>
                            </div>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleApplyExternal} className="p-2.5 space-y-2">
                <div>
                  <label
                    htmlFor="breakdown-external-name"
                    className="block text-[10.5px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1"
                  >
                    Nome da pessoa, órgão ou empresa externa
                  </label>
                  <input
                    id="breakdown-external-name"
                    type="text"
                    maxLength={120}
                    autoFocus
                    value={externalDraft}
                    onChange={(e) => setExternalDraft(e.target.value)}
                    placeholder="Ex.: Cliente João, Prefeitura, TI..."
                    className="w-full px-2.5 py-1.5 text-[12px] bg-white dark:bg-[#0E1117] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="px-2.5 py-1 text-[11px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-2.5 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white rounded-[2px] cursor-pointer"
                  >
                    Aplicar
                  </button>
                </div>
              </form>
            )}

            <div className="px-2.5 py-1.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
              {footerNote}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
