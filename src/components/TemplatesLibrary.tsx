import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  CopyPlus,
  Diamond,
  Download,
  FileSpreadsheet,
  LayoutTemplate,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ItemType,
  ListTemplate,
  Priority,
  Project,
  TemplateItemBlueprint,
} from '../types/pm';
import { ITEM_TYPE_LABEL, PRIORITY_LABEL } from '../utils/format';
import {
  buildDuplicatedTemplateDraft,
  cloneTemplateItems,
  createDefaultTemplateBuilderItems,
  getTemplateItemDepth,
  getValidParentOptionsForTemplateItem,
  moveTemplateItem,
  parseTemplateBreakdownInput,
  parseTemplateOffsetDays,
  removeTemplateItemCascade,
  sanitizeTemplateDraft,
  updateTemplateItemInList,
} from '../domain/templates';
import { distributeEqualBreakdownWeights } from '../domain/hierarchy';
import { downloadSpreadsheetTemplateXLSX } from '../utils/spreadsheetFile';
import { SpreadsheetImportModal } from './SpreadsheetImportModal';

interface TemplatesLibraryProps {
  templates: ListTemplate[];
  projects: Project[];
  canDelete?: boolean;
  onCreateTemplate: (
    template: Omit<ListTemplate, 'id' | 'updatedAt' | 'createdBy'>
  ) => string | void;
  onUpdateTemplate: (
    templateId: string,
    template: Omit<ListTemplate, 'id' | 'updatedAt' | 'createdBy'>
  ) => void;
  onDeleteTemplate: (templateId: string) => void;
  onInstantiateTemplate: (templateId: string, projectId: string, listName: string) => void;
}

type EditorMode =
  | { kind: 'browse' }
  | { kind: 'create' }
  | { kind: 'edit'; templateId: string };

const INPUT_CLASS =
  'px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#9CA3AF] dark:placeholder:text-[#64748B] rounded-[2px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]';

export function TemplatesLibrary({
  templates,
  projects,
  canDelete = false,
  onCreateTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
  onInstantiateTemplate,
}: TemplatesLibraryProps) {
  const [selectedId, setSelectedId] = useState<string>(templates[0]?.id ?? '');
  const [editorMode, setEditorMode] = useState<EditorMode>({ kind: 'browse' });

  // Instantiate state
  const [targetProjectId, setTargetProjectId] = useState<string>(projects[0]?.id ?? '');
  const [customListName, setCustomListName] = useState<string>('');
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSpreadsheetModalOpen, setIsSpreadsheetModalOpen] = useState(false);

  const resolvedTargetProjectId = projects.some((p) => p.id === targetProjectId)
    ? targetProjectId
    : (projects[0]?.id ?? '');

  // Builder state (shared between create and edit)
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState('Operações');
  const [tplDesc, setTplDesc] = useState('');
  const [tplItems, setTplItems] = useState<TemplateItemBlueprint[]>(() =>
    createDefaultTemplateBuilderItems()
  );

  // Add item to builder
  const [newItemName, setNewItemName] = useState('');
  const [newItemType, setNewItemType] = useState<ItemType>('tarefa');
  const [newItemParent, setNewItemParent] = useState<string>('b-1');
  const [newItemPriority, setNewItemPriority] = useState<Priority>('normal');
  const [newItemOffset, setNewItemOffset] = useState<string>('7');
  const [newItemBreakdowns, setNewItemBreakdowns] = useState<string>('');
  const [itemBreakdownInputs, setItemBreakdownInputs] = useState<Record<string, string>>({});

  const activeTemplate = templates.find((t) => t.id === selectedId) ?? templates[0];
  const isEditing = editorMode.kind === 'edit';
  const isFormOpen = editorMode.kind !== 'browse';

  const buildBreakdownInputMap = (items: TemplateItemBlueprint[]): Record<string, string> => {
    const map: Record<string, string> = {};
    for (const it of items) {
      map[it.tempId] = (it.breakdownTitles ?? []).join(', ');
    }
    return map;
  };

  const openCreateForm = () => {
    const defaults = createDefaultTemplateBuilderItems();
    setTplName('');
    setTplCategory('Operações');
    setTplDesc('');
    setTplItems(defaults);
    setItemBreakdownInputs(buildBreakdownInputMap(defaults));
    setNewItemName('');
    setNewItemType('tarefa');
    setNewItemParent(defaults[0]?.tempId ?? '');
    setNewItemPriority('normal');
    setNewItemOffset('7');
    setNewItemBreakdowns('');
    setFormError(null);
    setNotice(null);
    setEditorMode({ kind: 'create' });
  };

  const openEditForm = (tpl: ListTemplate) => {
    const cloned = cloneTemplateItems(tpl.items);
    const firstValidParent = cloned.find((it) => it.itemType !== 'marco')?.tempId ?? '';
    setSelectedId(tpl.id);
    setTplName(tpl.name);
    setTplCategory(tpl.category || 'Geral');
    setTplDesc(tpl.description || '');
    setTplItems(cloned);
    setItemBreakdownInputs(buildBreakdownInputMap(cloned));
    setNewItemName('');
    setNewItemType('tarefa');
    setNewItemParent(firstValidParent);
    setNewItemPriority('normal');
    setNewItemOffset('7');
    setNewItemBreakdowns('');
    setFormError(null);
    setNotice(null);
    setEditorMode({ kind: 'edit', templateId: tpl.id });
  };

  const closeForm = () => {
    setFormError(null);
    setEditorMode({ kind: 'browse' });
  };

  const handleAddBuilderItem = () => {
    const trimmed = newItemName.trim();
    if (!trimmed) return;
    const tempId = `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const parentTempId = newItemType === 'etapa' ? null : newItemParent || null;
    const parsedBreakdowns =
      newItemType === 'etapa' ? [] : parseTemplateBreakdownInput(newItemBreakdowns);
    setTplItems((prev) => [
      ...prev,
      {
        tempId,
        parentTempId,
        itemType: newItemType,
        name: trimmed,
        priority: newItemPriority,
        description: '',
        offsetDays: parseTemplateOffsetDays(newItemOffset),
        checklistTitles: [],
        ...(parsedBreakdowns.length > 0 ? { breakdownTitles: parsedBreakdowns } : {}),
      },
    ]);
    setItemBreakdownInputs((prev) => ({
      ...prev,
      [tempId]: parsedBreakdowns.join(', '),
    }));
    setNewItemName('');
    setNewItemBreakdowns('');
    setFormError(null);
    if (newItemType === 'etapa') {
      setNewItemParent(tempId);
    }
  };

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const sanitized = sanitizeTemplateDraft({
      name: tplName,
      category: tplCategory,
      description: tplDesc,
      items: tplItems,
    });
    if (!sanitized.ok) {
      setFormError(sanitized.error);
      return;
    }

    if (editorMode.kind === 'edit') {
      onUpdateTemplate(editorMode.templateId, sanitized.data);
      setSelectedId(editorMode.templateId);
      setNotice(`Modelo "${sanitized.data.name}" atualizado com sucesso.`);
    } else {
      const createdId = onCreateTemplate(sanitized.data);
      if (typeof createdId === 'string' && createdId) {
        setSelectedId(createdId);
      }
      setNotice(`Modelo "${sanitized.data.name}" criado com sucesso.`);
    }

    setFormError(null);
    setEditorMode({ kind: 'browse' });
  };

  const handleDuplicateTemplate = (tpl: ListTemplate) => {
    const duplicated = buildDuplicatedTemplateDraft(
      tpl,
      templates.map((t) => t.name)
    );
    const createdId = onCreateTemplate(duplicated);
    if (typeof createdId === 'string' && createdId) {
      setSelectedId(createdId);
    }
    setFormError(null);
    setEditorMode({ kind: 'browse' });
    setNotice(
      `Modelo "${duplicated.name}" duplicado com sucesso. Clique em Editar Modelo para personalizar.`
    );
  };

  const handleApplyTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTemplate || !resolvedTargetProjectId) return;
    const listName = customListName.trim() || activeTemplate.name;
    onInstantiateTemplate(activeTemplate.id, resolvedTargetProjectId, listName);
    setCustomListName('');
    const projName = projects.find((p) => p.id === resolvedTargetProjectId)?.name ?? 'projeto';
    setNotice(`Lista "${listName}" criada em ${projName}.`);
  };

  const editingTarget =
    editorMode.kind === 'edit'
      ? templates.find((t) => t.id === editorMode.templateId)
      : undefined;

  return (
    <div className="w-full p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#111827] dark:text-[#F1F5F9] leading-snug">
            Biblioteca de Modelos
          </h1>
          <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-0.5">
            Crie, edite e instancie estruturas padronizadas de Etapas, Tarefas e Marcos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="download-spreadsheet-molde-btn"
            onClick={downloadSpreadsheetTemplateXLSX}
            title="Baixar Planilha Molde oficial (.xlsx) para preencher e importar listas ou modelos"
            className="h-8 px-3 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#1C212B] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
            <span>Planilha Molde (.xlsx)</span>
          </button>
          <button
            type="button"
            data-testid="import-template-excel-btn"
            onClick={() => setIsSpreadsheetModalOpen(true)}
            className="h-8 px-3 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#1C212B] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#111827] dark:text-[#CBD5E1]" />
            <span>Importar Excel/CSV</span>
          </button>
          <button
            type="button"
            data-testid="new-template-btn"
            onClick={() => {
              if (isFormOpen) {
                closeForm();
              } else {
                openCreateForm();
              }
            }}
            className="h-8 px-3 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[4px] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isFormOpen ? 'Voltar aos modelos' : 'Novo Modelo'}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          data-testid="template-notice"
          className="px-4 py-2.5 bg-[#F0FDF4] dark:bg-[#052E16]/55 border border-[#BBF7D0] dark:border-[#15803D]/50 text-[#15803D] dark:text-[#86EFAC] text-[12px] font-medium rounded-[2px]"
        >
          {notice}
        </div>
      )}

      {isFormOpen ? (
        <form
          onSubmit={handleSaveTemplate}
          data-testid="template-editor-form"
          className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E6EB] dark:border-[#252C38] pb-2">
            <h2 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              {isEditing
                ? `Editar Modelo${editingTarget ? ` — ${editingTarget.name}` : ''}`
                : 'Criar Novo Modelo de Cronograma'}
            </h2>
            {isEditing && editingTarget && (
              <span className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                Criado por {editingTarget.createdBy} · Última atualização em {editingTarget.updatedAt}
              </span>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="px-3 py-2 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/60 text-[#B91C1C] dark:text-[#FCA5A5] text-[12px] font-medium rounded-[2px]"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label
                htmlFor="tpl-name"
                className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1"
              >
                Nome do Modelo *
              </label>
              <input
                id="tpl-name"
                required
                value={tplName}
                onChange={(e) => {
                  setTplName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Ex.: Auditoria Trimestral de Segurança"
                className={`w-full ${INPUT_CLASS}`}
              />
            </div>
            <div>
              <label
                htmlFor="tpl-cat"
                className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1"
              >
                Categoria
              </label>
              <input
                id="tpl-cat"
                value={tplCategory}
                onChange={(e) => setTplCategory(e.target.value)}
                className={`w-full ${INPUT_CLASS}`}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="tpl-desc"
              className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1"
            >
              Descrição
            </label>
            <input
              id="tpl-desc"
              value={tplDesc}
              onChange={(e) => setTplDesc(e.target.value)}
              placeholder="Objetivo e contexto de aplicação deste modelo..."
              className={`w-full ${INPUT_CLASS}`}
            />
          </div>

          {/* Estrutura do modelo (edição inline completa) */}
          <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] p-3.5 rounded-[2px] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Itens da Estrutura ({tplItems.length})
              </div>
              <span className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                Edite tipo, nome, hierarquia, prioridade, prazo em dias ou reordene os itens.
              </span>
            </div>

            <div className="divide-y divide-[#E4E6EB] dark:divide-[#252C38] bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
              {tplItems.length === 0 ? (
                <div className="px-3 py-4 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                  Nenhum item na estrutura. Utilize os campos abaixo para incluir etapas, tarefas ou marcos.
                </div>
              ) : (
                tplItems.map((it, idx) => {
                  const validParents = getValidParentOptionsForTemplateItem(tplItems, it.tempId);
                  const hasChildren = tplItems.some((child) => child.parentTempId === it.tempId);
                  const canEditBreakdowns = it.itemType !== 'etapa' && !hasChildren;
                  const breakdownInputValue =
                    itemBreakdownInputs[it.tempId] ?? (it.breakdownTitles ?? []).join(', ');
                  return (
                    <div
                      key={it.tempId}
                      data-testid={`template-editor-item-${idx}`}
                      className="p-2.5 space-y-2 text-[12px]"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                        <select
                          aria-label={`Tipo do item ${idx + 1}`}
                          value={it.itemType}
                          onChange={(e) => {
                            const nextType = e.target.value as ItemType;
                            setTplItems((prev) =>
                              updateTemplateItemInList(prev, it.tempId, {
                                itemType: nextType,
                              })
                            );
                            if (nextType === 'etapa') {
                              setItemBreakdownInputs((prev) => ({ ...prev, [it.tempId]: '' }));
                            }
                          }}
                          className={`md:col-span-2 ${INPUT_CLASS}`}
                        >
                          <option value="etapa">Etapa</option>
                          <option value="tarefa">Tarefa</option>
                          <option value="marco">Marco</option>
                        </select>

                        <input
                          type="text"
                          aria-label={`Nome do item ${idx + 1}`}
                          value={it.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTplItems((prev) =>
                              updateTemplateItemInList(prev, it.tempId, { name: val })
                            );
                            if (formError) setFormError(null);
                          }}
                          placeholder="Nome do item..."
                          className={`md:col-span-3 ${INPUT_CLASS}`}
                        />

                        <select
                          aria-label={`Item pai do item ${idx + 1}`}
                          disabled={it.itemType === 'etapa'}
                          value={it.itemType === 'etapa' ? '' : (it.parentTempId ?? '')}
                          onChange={(e) =>
                            setTplItems((prev) =>
                              updateTemplateItemInList(prev, it.tempId, {
                                parentTempId: e.target.value || null,
                              })
                            )
                          }
                          className={`md:col-span-3 ${INPUT_CLASS} disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430] disabled:text-[#6B7280] dark:disabled:text-[#64748B]`}
                        >
                          <option value="">Sem item pai</option>
                          {validParents.map((parentOption) => (
                            <option key={parentOption.tempId} value={parentOption.tempId}>
                              {ITEM_TYPE_LABEL[parentOption.itemType]}: {parentOption.name}
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label={`Prioridade do item ${idx + 1}`}
                          value={it.priority}
                          onChange={(e) =>
                            setTplItems((prev) =>
                              updateTemplateItemInList(prev, it.tempId, {
                                priority: e.target.value as Priority,
                              })
                            )
                          }
                          className={`md:col-span-1 px-1.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] rounded-[2px]`}
                        >
                          <option value="baixa">Baixa</option>
                          <option value="normal">Normal</option>
                          <option value="alta">Alta</option>
                          <option value="urgente">Urgente</option>
                        </select>

                        <input
                          type="number"
                          aria-label={`Prazo em dias do item ${idx + 1}`}
                          placeholder="Dias"
                          value={it.offsetDays === null ? '' : String(it.offsetDays)}
                          onChange={(e) =>
                            setTplItems((prev) =>
                              updateTemplateItemInList(prev, it.tempId, {
                                offsetDays: parseTemplateOffsetDays(e.target.value),
                              })
                            )
                          }
                          className={`md:col-span-1 font-mono ${INPUT_CLASS}`}
                        />

                        <div className="md:col-span-2 flex items-center justify-end gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              setTplItems((prev) => moveTemplateItem(prev, it.tempId, 'up'))
                            }
                            aria-label={`Mover ${it.name} para cima`}
                            title="Mover para cima"
                            className="p-1.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === tplItems.length - 1}
                            onClick={() =>
                              setTplItems((prev) => moveTemplateItem(prev, it.tempId, 'down'))
                            }
                            aria-label={`Mover ${it.name} para baixo`}
                            title="Mover para baixo"
                            className="p-1.5 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setTplItems((prev) => removeTemplateItemCascade(prev, it.tempId))
                            }
                            aria-label={`Remover ${it.name}`}
                            title="Remover item e subitens"
                            className="p-1.5 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 rounded-[2px] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {canEditBreakdowns && (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 pl-0 md:pl-2">
                          <span className="text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] shrink-0">
                            Assentamentos:
                          </span>
                          <input
                            type="text"
                            aria-label={`Assentamentos do item ${idx + 1}`}
                            value={breakdownInputValue}
                            onChange={(e) => {
                              const rawVal = e.target.value;
                              setItemBreakdownInputs((prev) => ({ ...prev, [it.tempId]: rawVal }));
                              setTplItems((prev) =>
                                updateTemplateItemInList(prev, it.tempId, {
                                  breakdownTitles: parseTemplateBreakdownInput(rawVal),
                                })
                              );
                            }}
                            placeholder="Opcional: separe os assentamentos por vírgula (ex.: Levantamento, Execução, Validação)"
                            className={`flex-1 ${INPUT_CLASS} text-[11px]`}
                          />
                          {(it.breakdownTitles?.length ?? 0) > 0 && (
                            <span className="text-[10px] font-mono text-[#2563EB] dark:text-[#60A5FA] shrink-0">
                              {it.breakdownTitles!.length} item(ns) · 100%
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Adicionar novo item ao builder */}
            <div className="pt-1 space-y-1.5">
              <div className="text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8]">
                Adicionar novo item à estrutura
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                <select
                  aria-label="Tipo do item do modelo"
                  value={newItemType}
                  onChange={(e) => {
                    const nextType = e.target.value as ItemType;
                    setNewItemType(nextType);
                    if (nextType === 'etapa') setNewItemBreakdowns('');
                  }}
                  className={`md:col-span-2 ${INPUT_CLASS}`}
                >
                  <option value="etapa">Etapa</option>
                  <option value="tarefa">Tarefa</option>
                  <option value="marco">Marco</option>
                </select>

                <input
                  type="text"
                  aria-label="Nome do item do modelo"
                  placeholder="Nome da etapa, tarefa ou marco..."
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddBuilderItem();
                    }
                  }}
                  className={`md:col-span-4 ${INPUT_CLASS}`}
                />

                <select
                  aria-label="Item pai no modelo"
                  disabled={newItemType === 'etapa'}
                  value={newItemType === 'etapa' ? '' : newItemParent}
                  onChange={(e) => setNewItemParent(e.target.value)}
                  className={`md:col-span-3 ${INPUT_CLASS} disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430] disabled:text-[#6B7280] dark:disabled:text-[#64748B]`}
                >
                  <option value="">Sem item pai</option>
                  {tplItems
                    .filter((x) => x.itemType !== 'marco')
                    .map((x) => (
                      <option key={x.tempId} value={x.tempId}>
                        {ITEM_TYPE_LABEL[x.itemType]}: {x.name}
                      </option>
                    ))}
                </select>

                <select
                  aria-label="Prioridade no modelo"
                  value={newItemPriority}
                  onChange={(e) => setNewItemPriority(e.target.value as Priority)}
                  className="md:col-span-1 px-1.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] rounded-[2px]"
                >
                  <option value="baixa">Baixa</option>
                  <option value="normal">Normal</option>
                  <option value="alta">Alta</option>
                  <option value="urgente">Urgente</option>
                </select>

                <input
                  type="number"
                  aria-label="Dias de prazo"
                  placeholder="Dias"
                  value={newItemOffset}
                  onChange={(e) => setNewItemOffset(e.target.value)}
                  className={`md:col-span-1 font-mono ${INPUT_CLASS}`}
                />

                <button
                  type="button"
                  onClick={handleAddBuilderItem}
                  className="md:col-span-1 px-2 py-1.5 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
                >
                  Incluir
                </button>
              </div>
              {newItemType !== 'etapa' && (
                <input
                  type="text"
                  aria-label="Assentamentos do novo item"
                  placeholder="Assentamentos opcionais (separados por vírgula, ex.: Conferir escopo, Validar entrega)"
                  value={newItemBreakdowns}
                  onChange={(e) => setNewItemBreakdowns(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddBuilderItem();
                    }
                  }}
                  className={`w-full ${INPUT_CLASS} text-[11px]`}
                />
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeForm}
              className="px-3 py-1.5 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] rounded-[2px] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="save-template-btn"
              className="px-4 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] cursor-pointer"
            >
              {isEditing ? 'Salvar Alterações' : 'Salvar Modelo'}
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Lista de modelos */}
          <div className="lg:col-span-5 bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] divide-y divide-[#E4E6EB] dark:divide-[#252C38]">
            <div className="px-4 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] text-[11px] font-semibold text-[#6B7280] dark:text-[#94A3B8]">
              Modelos Disponíveis ({templates.length})
            </div>
            {templates.map((tpl) => {
              const isSelected = activeTemplate?.id === tpl.id;
              return (
                <div
                  key={tpl.id}
                  className={`p-3.5 flex items-start justify-between gap-2 ${
                    isSelected
                      ? 'bg-[#EFF6FF] dark:bg-[#172554]/55'
                      : 'hover:bg-[#F9FAFB] dark:hover:bg-[#202632]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(tpl.id);
                      setNotice(null);
                    }}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      <LayoutTemplate className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                      <span className="truncate">{tpl.name}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                      {tpl.category} · {tpl.items.length} itens
                      {(() => {
                        const totalBreakdowns = tpl.items.reduce(
                          (acc, item) => acc + (item.breakdownTitles?.length ?? 0),
                          0
                        );
                        return totalBreakdowns > 0
                          ? ` · ${totalBreakdowns} assentamento(s)`
                          : '';
                      })()}{' '}
                      · Atualizado em {tpl.updatedAt}
                    </div>
                    <p className="mt-1 text-[12px] text-[#4B5563] dark:text-[#94A3B8] line-clamp-2">
                      {tpl.description}
                    </p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      data-testid={`duplicate-template-row-${tpl.id}`}
                      onClick={() => handleDuplicateTemplate(tpl)}
                      aria-label={`Duplicar modelo ${tpl.name}`}
                      title="Duplicar modelo"
                      className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#2563EB] dark:hover:text-[#60A5FA] cursor-pointer"
                    >
                      <CopyPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      data-testid={`edit-template-row-${tpl.id}`}
                      onClick={() => openEditForm(tpl)}
                      aria-label={`Editar modelo ${tpl.name}`}
                      title="Editar modelo"
                      className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#2563EB] dark:hover:text-[#60A5FA] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => onDeleteTemplate(tpl.id)}
                        aria-label={`Excluir modelo ${tpl.name}`}
                        title="Excluir modelo"
                        className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Detalhes e Instanciação */}
          <div className="lg:col-span-7 bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] p-5 space-y-4">
            {activeTemplate ? (
              <>
                <div className="border-b border-[#E4E6EB] dark:border-[#252C38] pb-3 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                      {activeTemplate.category} · Criado por {activeTemplate.createdBy}
                    </div>
                    <h2 className="text-[16px] font-semibold text-[#111827] dark:text-[#F1F5F9] mt-0.5">
                      {activeTemplate.name}
                    </h2>
                    <p className="text-[12px] text-[#4B5563] dark:text-[#94A3B8] mt-1">
                      {activeTemplate.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid="duplicate-template-btn"
                      onClick={() => handleDuplicateTemplate(activeTemplate)}
                      className="h-8 px-3 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#1C212B] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CopyPlus className="w-3.5 h-3.5" />
                      <span>Duplicar</span>
                    </button>
                    <button
                      type="button"
                      data-testid="edit-template-btn"
                      onClick={() => openEditForm(activeTemplate)}
                      className="h-8 px-3 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#1C212B] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Editar Modelo</span>
                    </button>
                  </div>
                </div>

                {/* Preview da hierarquia */}
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#6B7280] dark:text-[#94A3B8] mb-2">
                    <span>Estrutura Hierárquica do Modelo</span>
                    {(() => {
                      const totalBreakdowns = activeTemplate.items.reduce(
                        (acc, item) => acc + (item.breakdownTitles?.length ?? 0),
                        0
                      );
                      return totalBreakdowns > 0 ? (
                        <span className="font-mono text-[#2563EB] dark:text-[#60A5FA]">
                          {totalBreakdowns} assentamento(s)
                        </span>
                      ) : null;
                    })()}
                  </div>
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] divide-y divide-[#F1F3F5] dark:divide-[#1E2430] rounded-[2px]">
                    {activeTemplate.items.map((it) => {
                      const depth = getTemplateItemDepth(activeTemplate.items, it);
                      const breakdowns = it.breakdownTitles ?? [];
                      const weights =
                        breakdowns.length > 0
                          ? distributeEqualBreakdownWeights(breakdowns.length)
                          : [];
                      return (
                        <div
                          key={it.tempId}
                          className="px-3 py-2 text-[12px]"
                          style={{ paddingLeft: `${12 + depth * 20}px` }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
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
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                                {PRIORITY_LABEL[it.priority]}
                              </span>
                              <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                                {it.offsetDays !== null ? `+${it.offsetDays}d` : '—'}
                              </span>
                            </div>
                          </div>
                          {breakdowns.length > 0 && (
                            <div
                              data-testid={`template-item-breakdowns-${it.tempId}`}
                              className="mt-1.5 pl-3 border-l-2 border-[#DBEAFE] dark:border-[#1E3A8A] space-y-0.5"
                            >
                              {breakdowns.map((title, bIdx) => (
                                <div
                                  key={`${it.tempId}-bd-${bIdx}`}
                                  className="flex items-center justify-between gap-2 text-[11px] text-[#4B5563] dark:text-[#94A3B8]"
                                >
                                  <span className="truncate">• {title}</span>
                                  <span className="font-mono text-[10px] text-[#2563EB] dark:text-[#60A5FA] tabular-nums shrink-0">
                                    {weights[bIdx]}%
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Formulário para instanciar em um projeto */}
                <form
                  onSubmit={handleApplyTemplate}
                  className="border border-[#D1D5DB] dark:border-[#303847] bg-[#F9FAFB] dark:bg-[#1C212B] p-4 rounded-[2px] space-y-3"
                >
                  <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    Instanciar Modelo como Nova Lista
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="apply-project"
                        className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1"
                      >
                        Projeto de destino
                      </label>
                      <select
                        id="apply-project"
                        value={resolvedTargetProjectId}
                        disabled={projects.length === 0}
                        onChange={(e) => setTargetProjectId(e.target.value)}
                        className={`w-full ${INPUT_CLASS} disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430] disabled:text-[#6B7280]`}
                      >
                        {projects.length === 0 ? (
                          <option value="">Nenhum projeto disponível</option>
                        ) : (
                          projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="apply-list-name"
                        className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1"
                      >
                        Nome da nova lista (opcional)
                      </label>
                      <input
                        id="apply-list-name"
                        type="text"
                        placeholder={activeTemplate.name}
                        value={customListName}
                        onChange={(e) => setCustomListName(e.target.value)}
                        className={`w-full ${INPUT_CLASS}`}
                      />
                    </div>
                  </div>
                  {projects.length === 0 && (
                    <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                      Para aplicar um modelo em um projeto, você precisa ser Gestor ou Operador responsável do projeto.
                    </p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!resolvedTargetProjectId}
                      className="px-3.5 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Aplicar Modelo no Projeto</span>
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="p-8 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                Selecione ou crie um modelo para visualizar sua estrutura.
              </div>
            )}
          </div>
        </div>
      )}

      <SpreadsheetImportModal
        isOpen={isSpreadsheetModalOpen}
        onClose={() => setIsSpreadsheetModalOpen(false)}
        onImportTemplate={(draft) => {
          const createdId = onCreateTemplate(draft);
          if (typeof createdId === 'string' && createdId) {
            setSelectedId(createdId);
          }
          setEditorMode({ kind: 'browse' });
          const totalBreakdowns = draft.items.reduce(
            (acc, item) => acc + (item.breakdownTitles?.length ?? 0),
            0
          );
          setNotice(
            totalBreakdowns > 0
              ? `Modelo "${draft.name}" importado da planilha com ${draft.items.length} item(ns) e ${totalBreakdowns} assentamento(s).`
              : `Modelo "${draft.name}" importado da planilha com ${draft.items.length} item(ns).`
          );
        }}
      />
    </div>
  );
}
