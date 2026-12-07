import { useEffect, useState } from 'react';
import { CheckSquare, FolderInput, RefreshCw, Trash2, X } from 'lucide-react';
import type { ItemStatus, TaskList } from '../types/pm';

interface BulkActionToolbarProps {
  selectedCount: number;
  projectLists: TaskList[];
  allowedTargetListIds?: string[];
  canBulkStatus: boolean;
  canBulkMove: boolean;
  canBulkDelete: boolean;
  onBulkChangeStatus: (nextStatus: ItemStatus) => void;
  onBulkMoveToList: (targetListId: string) => void;
  onBulkDelete: () => void;
  onClearSelection: () => void;
}

export function BulkActionToolbar({
  selectedCount,
  projectLists,
  allowedTargetListIds,
  canBulkStatus,
  canBulkMove,
  canBulkDelete,
  onBulkChangeStatus,
  onBulkMoveToList,
  onBulkDelete,
  onClearSelection,
}: BulkActionToolbarProps) {
  const selectableLists = allowedTargetListIds
    ? projectLists.filter((l) => allowedTargetListIds.includes(l.id))
    : projectLists;
  const [selectedStatus, setSelectedStatus] = useState<ItemStatus>('em_andamento');
  const [targetListId, setTargetListId] = useState<string>(selectableLists[0]?.id ?? '');
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (selectableLists.length > 0 && !selectableLists.some((l) => l.id === targetListId)) {
      setTargetListId(selectableLists[0].id);
    }
  }, [selectableLists, targetListId]);

  useEffect(() => {
    setConfirmingDelete(false);
  }, [selectedCount]);

  if (selectedCount < 2) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Ações em lote"
      data-testid="bulk-action-toolbar"
      className="mx-4 sm:mx-5 mt-3 px-3.5 py-2 bg-[#18191C] dark:bg-[#1E293B] text-white border border-[#18191C] dark:border-[#334155] rounded-[4px] flex flex-wrap items-center justify-between gap-2.5"
    >
      <div className="flex items-center gap-2.5">
        <span
          data-testid="bulk-selected-count"
          className="inline-flex items-center gap-1.5 text-[12px] font-semibold font-mono tabular-nums"
        >
          <CheckSquare className="w-3.5 h-3.5 text-[#60A5FA]" />
          <span>{selectedCount} itens selecionados</span>
        </span>
        <button
          type="button"
          data-testid="bulk-clear-selection-btn"
          onClick={onClearSelection}
          className="px-2 py-0.5 text-[11px] font-medium text-[#D1D5DB] hover:text-white border border-[#374151] hover:border-[#6B7280] rounded-[2px] flex items-center gap-1 cursor-pointer"
        >
          <X className="w-3 h-3" />
          <span>Desmarcar</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {canBulkStatus && (
          <div className="flex items-center gap-1 bg-[#23252A] border border-[#374151] px-2 py-1 rounded-[2px]">
            <label htmlFor="bulk-status-select" className="text-[11px] text-[#9CA3AF] dark:text-[#64748B] whitespace-nowrap">
              Status:
            </label>
            <select
              id="bulk-status-select"
              aria-label="Novo status em lote"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as ItemStatus)}
              className="text-[11px] font-medium text-white bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="pendente" className="text-[#111827] dark:text-[#F1F5F9]">
                Pendente
              </option>
              <option value="em_andamento" className="text-[#111827] dark:text-[#F1F5F9]">
                Em andamento
              </option>
              <option value="revisao" className="text-[#111827] dark:text-[#F1F5F9]">
                Em revisão
              </option>
              <option value="concluido" className="text-[#111827] dark:text-[#F1F5F9]">
                Concluído
              </option>
              <option value="encerrado" className="text-[#111827] dark:text-[#F1F5F9]">
                Encerrado
              </option>
            </select>
            <button
              type="button"
              data-testid="bulk-status-apply-btn"
              onClick={() => onBulkChangeStatus(selectedStatus)}
              className="ml-1 px-2 py-0.5 text-[11px] font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-[2px] flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Alterar Status</span>
            </button>
          </div>
        )}

        {canBulkMove && selectableLists.length > 0 && (
          <div className="flex items-center gap-1 bg-[#23252A] border border-[#374151] px-2 py-1 rounded-[2px]">
            <label htmlFor="bulk-move-list-select" className="text-[11px] text-[#9CA3AF] dark:text-[#64748B] whitespace-nowrap">
              Lista:
            </label>
            <select
              id="bulk-move-list-select"
              aria-label="Lista de destino em lote"
              value={targetListId}
              onChange={(e) => setTargetListId(e.target.value)}
              className="text-[11px] font-medium text-white bg-transparent focus:outline-none cursor-pointer max-w-[160px]"
            >
              {selectableLists.map((list) => (
                <option key={list.id} value={list.id} className="text-[#111827] dark:text-[#F1F5F9]">
                  {list.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              data-testid="bulk-move-apply-btn"
              disabled={!targetListId}
              onClick={() => onBulkMoveToList(targetListId)}
              className="ml-1 px-2 py-0.5 text-[11px] font-medium bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] disabled:opacity-50 rounded-[2px] flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <FolderInput className="w-3 h-3" />
              <span>Mover</span>
            </button>
          </div>
        )}

        {canBulkDelete && (
          confirmingDelete ? (
            <div className="flex items-center gap-1.5 bg-[#7F1D1D] border border-[#DC2626] px-2 py-1 rounded-[2px]">
              <span className="text-[11px] font-medium text-white whitespace-nowrap">
                Excluir {selectedCount} item(ns)?
              </span>
              <button
                type="button"
                data-testid="bulk-delete-confirm-btn"
                onClick={() => {
                  setConfirmingDelete(false);
                  onBulkDelete();
                }}
                className="px-2 py-0.5 text-[11px] font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-[2px] cursor-pointer"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="px-1.5 py-0.5 text-[11px] text-[#FECACA] hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="bulk-delete-btn"
              onClick={() => setConfirmingDelete(true)}
              className="px-2.5 py-1 text-[11px] font-medium bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-[2px] flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Excluir em lote</span>
            </button>
          )
        )}
      </div>
    </div>
  );
}
