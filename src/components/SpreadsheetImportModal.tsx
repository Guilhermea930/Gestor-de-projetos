import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Diamond,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import type { ListTemplate } from '../types/pm';
import {
  SPREADSHEET_MOLDE_HEADERS,
  parseSpreadsheetRowsToBlueprints,
  type ParsedSpreadsheetResultOk,
} from '../domain/spreadsheetImport';
import { getTemplateItemDepth } from '../domain/templates';
import {
  downloadSpreadsheetTemplateXLSX,
  readSpreadsheetFile,
} from '../utils/spreadsheetFile';
import { ITEM_TYPE_LABEL, PRIORITY_LABEL, todayISOString } from '../utils/format';

interface SpreadsheetImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportTemplate: (
    template: Omit<ListTemplate, 'id' | 'updatedAt' | 'createdBy'>
  ) => void;
}

const INPUT_CLASS =
  'w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#9CA3AF] dark:placeholder:text-[#64748B] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]';

export function SpreadsheetImportModal({
  isOpen,
  onClose,
  onImportTemplate,
}: SpreadsheetImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [tplName, setTplName] = useState<string>('');
  const [tplCategory, setTplCategory] = useState<string>('Operações');
  const [tplDescription, setTplDescription] = useState<string>('');
  const [parsed, setParsed] = useState<ParsedSpreadsheetResultOk | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [isReading, setIsReading] = useState(false);

  if (!isOpen) return null;

  const resetState = () => {
    setFileName('');
    setTplName('');
    setTplCategory('Operações');
    setTplDescription('');
    setParsed(null);
    setErrors([]);
    setIsReading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsReading(true);
    setErrors([]);
    setParsed(null);
    setFileName(file.name);

    try {
      const rows = await readSpreadsheetFile(file);
      const res = parseSpreadsheetRowsToBlueprints(rows, {
        mode: 'template',
        referenceDateISO: todayISOString(),
      });
      if (!res.ok) {
        setErrors(res.errors);
        return;
      }
      setParsed(res);
      if (!tplName.trim()) {
        const cleanBase = file.name.replace(/\.(xlsx|xls|csv)$/i, '').replace(/[_\-]+/g, ' ').trim();
        setTplName(cleanBase.slice(0, 120) || 'Modelo Importado');
      }
    } catch (err) {
      setErrors([
        err instanceof Error
          ? err.message
          : 'Não foi possível ler a planilha. Verifique se o arquivo segue a Planilha Molde oficial.',
      ]);
    } finally {
      setIsReading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed) return;
    const cleanName = tplName.trim();
    if (!cleanName) {
      setErrors(['Informe o nome do modelo antes de salvar.']);
      return;
    }
    onImportTemplate({
      name: cleanName.slice(0, 160),
      category: tplCategory.trim().slice(0, 80) || 'Geral',
      description:
        tplDescription.trim().slice(0, 1000) ||
        `Modelo importado via planilha (${parsed.summary.total} itens).`,
      items: parsed.items,
    });
    handleClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 dark:bg-black/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Importar modelo por Excel ou CSV"
      data-testid="template-spreadsheet-import-modal"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden max-h-[92vh] flex flex-col"
      >
        <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
            <h2 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              Importar Modelo via Planilha (Excel / CSV)
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar modal de importação"
            className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Passo 1: Baixar Planilha Molde */}
          <div className="p-3 bg-[#F9FAFB] dark:bg-[#1C212B] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                1. Utilize a Planilha Molde Oficial
              </div>
              <p className="text-[11px] text-[#4B5563] dark:text-[#94A3B8] leading-snug">
                A importação exige exatamente as colunas do molde ({SPREADSHEET_MOLDE_HEADERS.join(', ')}).
              </p>
            </div>
            <button
              type="button"
              data-testid="modal-download-molde-btn"
              onClick={downloadSpreadsheetTemplateXLSX}
              className="h-8 px-3 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
              <span>Baixar Planilha Molde (.xlsx)</span>
            </button>
          </div>

          {/* Passo 2: Enviar arquivo preenchido */}
          <div className="space-y-2">
            <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              2. Enviar Planilha Preenchida (.xlsx, .xls ou .csv)
            </div>
            <div className="border border-dashed border-[#CBD5E1] dark:border-[#3A4354] bg-[#F8FAFC] dark:bg-[#12161E] rounded-[2px] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-[12px] text-[#4B5563] dark:text-[#94A3B8] min-w-0">
                {fileName ? (
                  <span className="font-mono text-[#111827] dark:text-[#F1F5F9]">{fileName}</span>
                ) : (
                  <span>Nenhum arquivo selecionado. Envie o molde preenchido com etapas, tarefas e marcos.</span>
                )}
              </div>
              <label className="h-8 px-3 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>{isReading ? 'Lendo...' : fileName ? 'Trocar arquivo' : 'Selecionar arquivo'}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  data-testid="template-spreadsheet-file-input"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileSelected}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {errors.length > 0 && (
            <div
              role="alert"
              data-testid="template-spreadsheet-errors"
              className="p-3 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/60 text-[#991B1B] dark:text-[#FCA5A5] rounded-[2px] space-y-1 text-[11px]"
            >
              <div className="flex items-center gap-1.5 font-semibold text-[12px]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Não foi possível validar a planilha</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {errors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {parsed && (
            <div className="space-y-3" data-testid="template-spreadsheet-preview">
              <div className="p-2.5 bg-[#F0FDF4] dark:bg-[#052E16]/55 border border-[#BBF7D0] dark:border-[#15803D]/50 text-[#15803D] dark:text-[#86EFAC] rounded-[2px] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Planilha validada conforme o molde oficial.</span>
                </div>
                <span className="font-mono tabular-nums">
                  {parsed.summary.etapas} etapa(s) · {parsed.summary.tarefas} tarefa(s) ·{' '}
                  {parsed.summary.marcos} marco(s) · {parsed.summary.breakdowns} assentamento(s)
                  {parsed.summary.checklists > 0
                    ? ` · ${parsed.summary.checklists} checklist`
                    : ''}
                </span>
              </div>

              {parsed.warnings.length > 0 && (
                <div className="p-2.5 bg-[#FFFBEB] dark:bg-[#451A03]/45 border border-[#FDE68A] dark:border-[#B45309]/50 text-[#92400E] dark:text-[#FCD34D] rounded-[2px] text-[11px] space-y-0.5">
                  {parsed.warnings.map((w, idx) => (
                    <div key={idx}>{w}</div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="imp-tpl-name"
                    className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1"
                  >
                    Nome do Modelo *
                  </label>
                  <input
                    id="imp-tpl-name"
                    required
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="Ex.: Onboarding de Cliente Enterprise"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="imp-tpl-cat"
                    className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1"
                  >
                    Categoria
                  </label>
                  <input
                    id="imp-tpl-cat"
                    value={tplCategory}
                    onChange={(e) => setTplCategory(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="imp-tpl-desc"
                  className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1"
                >
                  Descrição
                </label>
                <input
                  id="imp-tpl-desc"
                  value={tplDescription}
                  onChange={(e) => setTplDescription(e.target.value)}
                  placeholder="Contexto e aplicação deste modelo..."
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <div className="text-[11px] font-semibold text-[#6B7280] dark:text-[#94A3B8] mb-1.5">
                  Pré-visualização da Estrutura ({parsed.items.length} itens)
                </div>
                <div className="border border-[#E4E6EB] dark:border-[#252C38] divide-y divide-[#F1F3F5] dark:divide-[#1E2430] rounded-[2px] max-h-52 overflow-y-auto bg-white dark:bg-[#161B22]">
                  {parsed.items.map((it) => {
                    const depth = getTemplateItemDepth(parsed.items, it);
                    const breakdowns = it.breakdownTitles ?? [];
                    return (
                      <div
                        key={it.tempId}
                        className="px-3 py-1.5 text-[11px]"
                        style={{ paddingLeft: `${12 + depth * 18}px` }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {it.itemType === 'marco' && (
                              <Diamond className="w-3 h-3 text-[#B45309] dark:text-[#FCD34D] shrink-0" />
                            )}
                            <span className="text-[10px] font-mono uppercase text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                              {ITEM_TYPE_LABEL[it.itemType]}
                            </span>
                            <span className="font-medium text-[#111827] dark:text-[#F1F5F9] truncate">
                              {it.name}
                            </span>
                            {breakdowns.length > 0 && (
                              <span className="text-[10px] font-mono text-[#2563EB] dark:text-[#60A5FA] shrink-0">
                                · {breakdowns.length} assentamento(s)
                              </span>
                            )}
                            {it.checklistTitles.length > 0 && (
                              <span className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                                · {it.checklistTitles.length} checklist
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0 font-mono text-[10px] text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
                            <span>{PRIORITY_LABEL[it.priority]}</span>
                            <span>{it.offsetDays !== null ? `+${it.offsetDays}d` : '—'}</span>
                          </div>
                        </div>
                        {breakdowns.length > 0 && (
                          <div className="mt-1 pl-2.5 border-l-2 border-[#DBEAFE] dark:border-[#1E3A8A] text-[10px] text-[#4B5563] dark:text-[#94A3B8] truncate">
                            {breakdowns.join(' · ')}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={handleClose}
            className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] rounded-[2px] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!parsed || !tplName.trim()}
            data-testid="confirm-import-template-btn"
            className="px-3.5 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-45 disabled:cursor-not-allowed rounded-[2px] cursor-pointer"
          >
            Criar Modelo da Planilha
          </button>
        </div>
      </form>
    </div>
  );
}
