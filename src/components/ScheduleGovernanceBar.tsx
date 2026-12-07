import { useState } from 'react';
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
}: ScheduleGovernanceBarProps) {
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isRevisionsOpen, setIsRevisionsOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');

  const isGestor = canManageScheduleLifecycle(currentUser.role, project, currentUser);
  const { status, version, revisions } = governance;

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

  return (
    <>
      <div
        data-testid="schedule-governance-bar"
        className={`mx-4 sm:mx-5 mt-3 px-4 py-2.5 border rounded-[4px] flex flex-wrap items-center justify-between gap-3 ${
          status === 'em_planejamento'
            ? 'bg-[#EFF6FF] dark:bg-[#172554]/55 border-[#BFDBFE] dark:border-[#1D4ED8]/50'
            : status === 'em_vigor'
              ? 'bg-[#F8FAFC] dark:bg-[#1A1F28] border-[#CBD5E1] dark:border-[#303847]'
              : 'bg-[#FFFBEB] dark:bg-[#451A03]/50 border-[#FDE68A] dark:border-[#B45309]/50'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {status === 'em_planejamento' && (
            <>
              <Edit3 className="w-4 h-4 text-[#1D4ED8] dark:text-[#93C5FD] shrink-0" />
              <div className="text-[12px] text-[#1E3A8A] dark:text-[#BFDBFE]">
                <span className="font-semibold">Cronograma em planejamento</span>
                <span className="text-[#3B82F6] mx-1.5">·</span>
                <span className="text-[#1E40AF] dark:text-[#93C5FD]">
                  Edição livre de prazos, responsáveis e dependências antes de colocar em vigor.
                </span>
              </div>
            </>
          )}

          {status === 'em_vigor' && (
            <>
              <Lock className="w-4 h-4 text-[#334155] dark:text-[#CBD5E1] shrink-0" />
              <div className="text-[12px] text-[#111827] dark:text-[#F1F5F9]">
                <span className="font-semibold">
                  Cronograma em vigor{' '}
                  <span className="font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">v{version}</span>
                </span>
                <span className="text-[#94A3B8] mx-1.5">·</span>
                <span className="text-[#4B5563] dark:text-[#94A3B8]">
                  Inclusões, exclusões, pesos, prazos e bloqueios travados nas listas Cronograma (apenas executor e dados internos editáveis).
                </span>
              </div>
            </>
          )}

          {status === 'modificando' && (
            <>
              <Unlock className="w-4 h-4 text-[#B45309] dark:text-[#FCD34D] shrink-0" />
              <div className="text-[12px] text-[#92400E] dark:text-[#FCD34D]">
                <span className="font-semibold">
                  Modificando planejamento{' '}
                  <span className="font-mono text-[11px]">(base v{version})</span>
                </span>
                <span className="text-[#D97706] dark:text-[#FBBF24] mx-1.5">·</span>
                <span>
                  Edite os itens do cronograma e clique em &ldquo;Salvar Novo Planejamento&rdquo; para registrar o motivo.
                </span>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {revisions.length > 0 && (
            <button
              type="button"
              onClick={() => setIsRevisionsOpen(true)}
              className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>Revisões ({revisions.length})</span>
            </button>
          )}

          {isGestor && status === 'em_planejamento' && (
            <button
              type="button"
              data-testid="finalize-schedule-btn"
              onClick={onFinalizeSchedule}
              className="px-3 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Finalizar Planejamento</span>
            </button>
          )}

          {isGestor && status === 'em_vigor' && (
            <button
              type="button"
              data-testid="modify-schedule-btn"
              onClick={onStartModifySchedule}
              className="px-3 py-1 text-[11px] font-medium border border-[#18191C] dark:border-[#2563EB] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Modificar Planejamento</span>
            </button>
          )}

          {isGestor && status === 'modificando' && (
            <>
              <button
                type="button"
                data-testid="cancel-modify-schedule-btn"
                onClick={onCancelModifySchedule}
                className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
              >
                Cancelar Alterações
              </button>
              <button
                type="button"
                data-testid="save-modified-schedule-btn"
                onClick={() => {
                  setReason('');
                  setReasonError('');
                  setIsSaveModalOpen(true);
                }}
                className="px-3 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Salvar Novo Planejamento</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Modal: Motivo da Alteração do Cronograma */}
      {isSaveModalOpen && (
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
      )}

      {/* Modal: Histórico de Revisões do Cronograma */}
      {isRevisionsOpen && (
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
      )}
    </>
  );
}
