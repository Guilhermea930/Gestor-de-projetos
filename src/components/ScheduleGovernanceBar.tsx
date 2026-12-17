import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Edit3,
  History,
  Lock,
  Unlock,
  X,
} from 'lucide-react';
import type {
  Project,
  ProjectScheduleGovernance,
  User,
  WorkItem,
} from '../types/pm';
import { canManageScheduleLifecycle } from '../domain/permissions';
import { summarizeScheduleChanges } from '../domain/scheduleGovernance';
import { HoverTooltip } from './HoverTooltip';

interface ScheduleGovernanceBarProps {
  project?: Project;
  governance: ProjectScheduleGovernance;
  currentUser: User;
  projectItems: WorkItem[];
  baselineSnapshot: WorkItem[] | undefined;
  onFinalizeSchedule: () => void;
  onStartModifySchedule: () => void;
  onCancelModifySchedule: () => void;
  onSaveModifiedSchedule: (reason: string) => void;
  testId?: string;
}

export function ScheduleGovernanceBar({
  project,
  governance,
  currentUser,
  projectItems,
  baselineSnapshot,
  onFinalizeSchedule,
  onStartModifySchedule,
  onCancelModifySchedule,
  onSaveModifiedSchedule,
  testId = 'schedule-governance-bar',
}: ScheduleGovernanceBarProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isRevisionsOpen, setIsRevisionsOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isGestor = canManageScheduleLifecycle(currentUser.role, project, currentUser);
  const { status, version, revisions } = governance;

  useEffect(() => {
    if (!isMenuOpen) return;
    const handlePointerDown = (ev: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  const changesPreview = baselineSnapshot
    ? summarizeScheduleChanges(baselineSnapshot, projectItems)
    : 'Nenhuma alteração estrutural detectada.';

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setReasonError('Informe o motivo da alteração para salvar o novo planejamento.');
      return;
    }
    onSaveModifiedSchedule(trimmed);
    setReason('');
    setReasonError('');
    setIsSaveModalOpen(false);
  };

  const tooltipLabel =
    status === 'em_planejamento'
      ? 'Cronograma em planejamento'
      : status === 'em_vigor'
        ? `Cronograma em vigor (v${version})`
        : `Modificando planejamento (v${version})`;

  const statusHeading =
    status === 'em_planejamento'
      ? 'Em planejamento'
      : status === 'em_vigor'
        ? 'Em vigor'
        : 'Em edição';

  const hasActions = isGestor || revisions.length > 0;

  const saveModal = isSaveModalOpen ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Salvar Novo Planejamento"
      className="fixed inset-0 z-50 bg-black/35 dark:bg-black/65 flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleConfirmSave}
        className="w-full max-w-lg bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden"
      >
        <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
            Salvar Novo Planejamento (v{version + 1})
          </h2>
          <button
            type="button"
            onClick={() => setIsSaveModalOpen(false)}
            aria-label="Fechar modal de alteração de planejamento"
            className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="p-3 bg-[#F9FAFB] dark:bg-[#1C212B] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] space-y-1">
            <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
              Resumo das alterações identificadas
            </div>
            <p className="text-[12px] text-[#111827] dark:text-[#F1F5F9] leading-relaxed">
              {changesPreview}
            </p>
          </div>

          <div>
            <label
              htmlFor="schedule-change-reason"
              className="block text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9] mb-1"
            >
              Motivo da alteração do cronograma *
            </label>
            <textarea
              id="schedule-change-reason"
              rows={3}
              autoFocus
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (reasonError) setReasonError('');
              }}
              placeholder="Ex.: Readequação de prazo solicitada pelo jurídico em função da auditoria..."
              className="w-full px-3 py-2 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
            />
            {reasonError && (
              <p className="mt-1 text-[11px] text-[#DC2626] dark:text-[#F87171] font-medium">
                {reasonError}
              </p>
            )}
          </div>
        </div>

        <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setIsSaveModalOpen(false)}
            className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
          >
            Continuar editando
          </button>
          <button
            type="submit"
            className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] cursor-pointer"
          >
            Confirmar e colocar em vigor
          </button>
        </div>
      </form>
    </div>
  ) : null;

  const revisionsModal = isRevisionsOpen ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Revisões do Cronograma"
      className="fixed inset-0 z-50 bg-black/35 dark:bg-black/65 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden flex flex-col max-h-[80vh]">
        <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
            Histórico de Publicações e Alterações do Cronograma
          </h2>
          <button
            type="button"
            onClick={() => setIsRevisionsOpen(false)}
            aria-label="Fechar histórico de revisões"
            className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5">
          {revisions.map((rev) => (
            <div
              key={rev.id}
              className="p-3 border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px] space-y-1"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-[#111827] dark:text-[#F1F5F9] px-1.5 py-0.5 border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px]">
                    v{rev.version}
                  </span>
                  <span className="font-semibold text-[#111827] dark:text-[#F1F5F9]">{rev.actorName}</span>
                  <span className="text-[#6B7280] dark:text-[#94A3B8]">
                    ({rev.action === 'finalizado' ? 'Planejamento finalizado' : 'Planejamento modificado'})
                  </span>
                </div>
                <span className="font-mono text-[#6B7280] dark:text-[#94A3B8] tabular-nums">{rev.timestamp}</span>
              </div>
              <div className="text-[12px] text-[#111827] dark:text-[#F1F5F9]">
                <span className="font-semibold">Motivo:</span> {rev.reason}
              </div>
              <div className="text-[11px] text-[#4B5563] dark:text-[#94A3B8]">
                {rev.changesSummary}
              </div>
            </div>
          ))}
        </div>

        <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end">
          <button
            type="button"
            onClick={() => setIsRevisionsOpen(false)}
            className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] rounded-[2px] cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div ref={menuRef} data-testid={testId} className="relative shrink-0">
        <HoverTooltip label={tooltipLabel} align="right" disabled={isMenuOpen}>
          <button
            type="button"
            data-testid="schedule-governance-trigger"
            onClick={() => {
              if (hasActions) setIsMenuOpen((prev) => !prev);
            }}
            aria-label={tooltipLabel}
            aria-haspopup={hasActions ? 'menu' : undefined}
            aria-expanded={hasActions ? isMenuOpen : undefined}
            className={`h-7 inline-flex items-center justify-center gap-1 border rounded-[4px] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#60A5FA] ${
              status === 'modificando'
                ? 'px-2 border-[#E5D3A8] dark:border-[#92400E]/60 bg-[#FFFDF7] dark:bg-[#2A2112] text-[#92400E] dark:text-[#FCD34D] hover:bg-[#FEF7E0] dark:hover:bg-[#3A2C16]'
                : status === 'em_vigor'
                  ? 'px-1.5 border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F9FAFB] dark:hover:bg-[#202632]'
                  : 'w-7 border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#3B82F6]/85 dark:text-[#60A5FA] hover:text-[#1D4ED8] dark:hover:text-[#93C5FD] hover:bg-[#F9FAFB] dark:hover:bg-[#202632]'
            } ${hasActions ? 'cursor-pointer' : 'cursor-default'}`}
          >
            {status === 'em_planejamento' && (
              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {status === 'em_vigor' && (
              <>
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="text-[10px] font-mono tabular-nums text-[#6B7280] dark:text-[#94A3B8]">
                  v{version}
                </span>
              </>
            )}
            {status === 'modificando' && (
              <>
                <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="text-[10.5px] font-medium">Edição</span>
              </>
            )}
          </button>
        </HoverTooltip>

        {isMenuOpen && hasActions && (
          <div
            role="menu"
            aria-label="Controle do cronograma"
            className="absolute right-0 top-full mt-1.5 w-52 z-40 bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] shadow-md py-1"
          >
            <div className="px-2.5 py-1.5 text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] border-b border-[#F1F3F5] dark:border-[#1E2430] flex items-center justify-between gap-2">
              <span>{statusHeading}</span>
              {version > 0 && (
                <span className="font-mono text-[10px] tabular-nums">v{version}</span>
              )}
            </div>

            {isGestor && status === 'em_planejamento' && (
              <button
                type="button"
                role="menuitem"
                data-testid="finalize-schedule-btn"
                onClick={() => {
                  setIsMenuOpen(false);
                  onFinalizeSchedule();
                }}
                className="w-full px-2.5 py-1.5 text-left text-[12px] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] flex items-center gap-2 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#4B5563] dark:text-[#94A3B8] shrink-0" />
                <span>Finalizar planejamento</span>
              </button>
            )}

            {isGestor && status === 'em_vigor' && (
              <button
                type="button"
                role="menuitem"
                data-testid="modify-schedule-btn"
                onClick={() => {
                  setIsMenuOpen(false);
                  onStartModifySchedule();
                }}
                className="w-full px-2.5 py-1.5 text-left text-[12px] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#4B5563] dark:text-[#94A3B8] shrink-0" />
                <span>Modificar planejamento</span>
              </button>
            )}

            {isGestor && status === 'modificando' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="save-modified-schedule-btn"
                  onClick={() => {
                    setIsMenuOpen(false);
                    setReason('');
                    setReasonError('');
                    setIsSaveModalOpen(true);
                  }}
                  className="w-full px-2.5 py-1.5 text-left text-[12px] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] dark:text-[#86EFAC] shrink-0" />
                  <span>Salvar planejamento</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="cancel-modify-schedule-btn"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onCancelModifySchedule();
                  }}
                  className="w-full px-2.5 py-1.5 text-left text-[12px] text-[#4B5563] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 shrink-0" />
                  <span>Cancelar alterações</span>
                </button>
              </>
            )}

            {revisions.length > 0 && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsMenuOpen(false);
                  setIsRevisionsOpen(true);
                }}
                className="w-full px-2.5 py-1.5 text-left text-[12px] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] flex items-center gap-2 transition-colors cursor-pointer border-t border-[#F1F3F5] dark:border-[#1E2430]"
              >
                <History className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#94A3B8] shrink-0" />
                <span>Revisões ({revisions.length})</span>
              </button>
            )}
          </div>
        )}
      </div>

      {typeof document !== 'undefined' ? (
        <>
          {saveModal && createPortal(saveModal, document.body)}
          {revisionsModal && createPortal(revisionsModal, document.body)}
        </>
      ) : (
        <>
          {saveModal}
          {revisionsModal}
        </>
      )}
    </>
  );
}
