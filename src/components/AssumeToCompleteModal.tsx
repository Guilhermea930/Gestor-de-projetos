import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { UserPlus, X } from 'lucide-react';

interface AssumeToCompleteModalProps {
  itemName: string;
  canAssume: boolean;
  onAssume: () => void;
  onClose: () => void;
}

export function AssumeToCompleteModal({
  itemName,
  canAssume,
  onAssume,
  onClose,
}: AssumeToCompleteModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="assume-to-complete-title"
      data-testid="assume-to-complete-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[400px] bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <UserPlus className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0" />
            <h3
              id="assume-to-complete-title"
              className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9] truncate"
            >
              Assumir atividade para concluir
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar aviso"
            className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#E5E7EB] dark:hover:bg-[#2A3241] rounded-[2px] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-4 space-y-2 text-[12px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
          <p>
            Para concluir ou encerrar <strong className="text-[#111827] dark:text-[#F1F5F9]">{itemName}</strong>, você precisa primeiro assumir a execução desta atividade.
          </p>
        </div>

        <div className="px-4 py-3 border-t border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
          >
            {canAssume ? 'Cancelar' : 'Fechar'}
          </button>
          {canAssume && (
            <button
              type="button"
              data-testid="confirm-assume-to-complete-btn"
              onClick={() => {
                onAssume();
                onClose();
              }}
              className="px-3 py-1.5 text-[12px] font-medium bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Assumir atividade</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
