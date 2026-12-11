import { useEffect, useMemo, useState } from 'react';
import { Diamond, LayoutTemplate, X } from 'lucide-react';
import type { Project, TaskList, WorkItem } from '../types/pm';
import {
  convertWorkItemsToTemplateBlueprints,
  getTemplateItemDepth,
  sanitizeTemplateDraft,
  type TemplateDraftOutput,
} from '../domain/templates';
import { ITEM_TYPE_LABEL, PRIORITY_LABEL } from '../utils/format';

interface SaveListAsTemplateModalProps {
  project: Project;
  teamName: string;
  list: TaskList;
  listItems: WorkItem[];
  referenceDateISO: string;
  onClose: () => void;
  onSave: (draft: TemplateDraftOutput) => void;
}

const INPUT_CLASS =
  'w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#9CA3AF] dark:placeholder:text-[#64748B] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]';

export function SaveListAsTemplateModal({
  project,
  teamName,
  list,
  listItems,
  referenceDateISO,
  onClose,
  onSave,
}: SaveListAsTemplateModalProps) {
  const blueprints = useMemo(
    () => convertWorkItemsToTemplateBlueprints(listItems, referenceDateISO),
    [listItems, referenceDateISO]
  );

  const [name, setName] = useState(list.name);
  const [category, setCategory] = useState(teamName || 'Operações');
  const [description, setDescription] = useState(
    list.description?.trim() || `Estrutura reutilizável baseada em ${project.name} (${list.name}).`
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const counts = useMemo(() => {
    let etapas = 0;
    let tarefas = 0;
    let marcos = 0;
    for (const bp of blueprints) {
      if (bp.itemType === 'etapa') etapas += 1;
      else if (bp.itemType === 'marco') marcos += 1;
      else tarefas += 1;
    }
    return { etapas, tarefas, marcos };
  }, [blueprints]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = sanitizeTemplateDraft({
      name,
      category,
      description,
      items: blueprints,
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSave(result.data);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-as-template-title"
      data-testid="save-list-as-template-modal"
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <LayoutTemplate className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2
                id="save-as-template-title"
                className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9] truncate"
              >
                Salvar Lista como Modelo
              </h2>
              <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] truncate">
                {project.name} · {list.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de salvar como modelo"
            className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9] rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="px-3 py-2 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/60 text-[#B91C1C] dark:text-[#FCA5A5] text-[12px] font-medium rounded-[2px]"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="save-tpl-name"
                className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1"
              >
                Nome do Modelo *
              </label>
              <input
                id="save-tpl-name"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Ex.: Cronograma de Implantação"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="save-tpl-category"
                className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1"
              >
                Categoria
              </label>
              <input
                id="save-tpl-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Ex.: Operações"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="save-tpl-desc"
              className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1"
            >
              Descrição
            </label>
            <input
              id="save-tpl-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Quando e como este modelo deve ser utilizado..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
            <div className="px-3 py-2 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Estrutura capturada ({blueprints.length} itens)
              </span>
              <span className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
                {counts.etapas} etapa(s) · {counts.tarefas} tarefa(s) · {counts.marcos} marco(s)
              </span>
            </div>

            {blueprints.length === 0 ? (
              <div className="p-4 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                Esta lista ainda não possui etapas, tarefas ou marcos para salvar como modelo.
              </div>
            ) : (
              <div className="max-h-60 overflow-y-auto divide-y divide-[#F1F3F5] dark:divide-[#1E2430]">
                {blueprints.map((bp) => {
                  const depth = getTemplateItemDepth(blueprints, bp);
                  return (
                    <div
                      key={bp.tempId}
                      className="px-3 py-1.5 flex items-center justify-between gap-2 text-[12px]"
                      style={{ paddingLeft: `${12 + depth * 18}px` }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {bp.itemType === 'marco' && (
                          <Diamond className="w-3 h-3 text-[#B45309] dark:text-[#FCD34D] shrink-0" />
                        )}
                        <span className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                          {ITEM_TYPE_LABEL[bp.itemType]}
                        </span>
                        <span className="font-medium text-[#111827] dark:text-[#F1F5F9] truncate">
                          {bp.name}
                        </span>
                        {(bp.breakdownTitles?.length ?? 0) > 0 && (
                          <span className="text-[10px] text-[#2563EB] dark:text-[#60A5FA] shrink-0 tabular-nums">
                            · {bp.breakdownTitles!.length} assentamento(s)
                          </span>
                        )}
                        {bp.checklistTitles.length > 0 && (
                          <span className="text-[10px] text-[#6B7280] dark:text-[#94A3B8] shrink-0 tabular-nums">
                            · {bp.checklistTitles.length} checklist
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0 text-[11px] text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
                        <span>{PRIORITY_LABEL[bp.priority]}</span>
                        <span className="font-mono">
                          {bp.offsetDays !== null ? `+${bp.offsetDays}d` : '—'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
            Os prazos são convertidos automaticamente em dias relativos a partir da data mais antiga do cronograma, prontos para reutilização em novos projetos.
          </p>

          <div className="pt-2 border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] rounded-[2px] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="confirm-save-as-template-btn"
              disabled={blueprints.length === 0}
              className="px-4 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-45 disabled:cursor-not-allowed rounded-[2px] cursor-pointer"
            >
              Salvar na Biblioteca
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
