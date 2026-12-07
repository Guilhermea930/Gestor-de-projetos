import { useState } from 'react';
import { Copy, Diamond, LayoutTemplate, Plus, Trash2 } from 'lucide-react';
import type {
  ItemType,
  ListTemplate,
  Priority,
  Project,
  TemplateItemBlueprint,
} from '../types/pm';
import { ITEM_TYPE_LABEL, PRIORITY_LABEL } from '../utils/format';

interface TemplatesLibraryProps {
  templates: ListTemplate[];
  projects: Project[];
  canDelete?: boolean;
  onCreateTemplate: (template: Omit<ListTemplate, 'id' | 'updatedAt' | 'createdBy'>) => void;
  onDeleteTemplate: (templateId: string) => void;
  onInstantiateTemplate: (templateId: string, projectId: string, listName: string) => void;
}

export function TemplatesLibrary({
  templates,
  projects,
  canDelete = false,
  onCreateTemplate,
  onDeleteTemplate,
  onInstantiateTemplate,
}: TemplatesLibraryProps) {
  const [selectedId, setSelectedId] = useState<string>(templates[0]?.id ?? '');
  const [isCreating, setIsCreating] = useState(false);

  // Instantiate state
  const [targetProjectId, setTargetProjectId] = useState<string>(projects[0]?.id ?? '');
  const [customListName, setCustomListName] = useState<string>('');
  const [instantiatedNotice, setInstantiatedNotice] = useState<string | null>(null);
  const resolvedTargetProjectId = projects.some((p) => p.id === targetProjectId)
    ? targetProjectId
    : (projects[0]?.id ?? '');

  // Builder state
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState('Operações');
  const [tplDesc, setTplDesc] = useState('');
  const [tplItems, setTplItems] = useState<TemplateItemBlueprint[]>([
    {
      tempId: 'b-1',
      parentTempId: null,
      itemType: 'etapa',
      name: 'Etapa 1: Planejamento Inicial',
      priority: 'alta',
      description: '',
      offsetDays: 5,
      checklistTitles: [],
    },
    {
      tempId: 'b-2',
      parentTempId: 'b-1',
      itemType: 'tarefa',
      name: 'Definir responsáveis e cronograma',
      priority: 'normal',
      description: '',
      offsetDays: 3,
      checklistTitles: [],
    },
  ]);

  // Add item to builder
  const [newItemName, setNewItemName] = useState('');
  const [newItemType, setNewItemType] = useState<ItemType>('tarefa');
  const [newItemParent, setNewItemParent] = useState<string>('b-1');
  const [newItemPriority, setNewItemPriority] = useState<Priority>('normal');
  const [newItemOffset, setNewItemOffset] = useState<string>('7');

  const activeTemplate = templates.find((t) => t.id === selectedId) ?? templates[0];

  const handleAddBuilderItem = () => {
    const trimmed = newItemName.trim();
    if (!trimmed) return;
    const tempId = `b-${Date.now()}`;
    const parentTempId = newItemType === 'etapa' ? null : newItemParent || null;
    setTplItems((prev) => [
      ...prev,
      {
        tempId,
        parentTempId,
        itemType: newItemType,
        name: trimmed,
        priority: newItemPriority,
        description: '',
        offsetDays: newItemOffset ? Number(newItemOffset) : null,
        checklistTitles: [],
      },
    ]);
    setNewItemName('');
    if (newItemType === 'etapa') {
      setNewItemParent(tempId);
    }
  };

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || tplItems.length === 0) return;
    onCreateTemplate({
      name: tplName.trim(),
      category: tplCategory.trim() || 'Geral',
      description: tplDesc.trim(),
      items: tplItems,
    });
    setIsCreating(false);
    setTplName('');
    setTplDesc('');
  };

  const handleApplyTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTemplate || !resolvedTargetProjectId) return;
    const listName = customListName.trim() || activeTemplate.name;
    onInstantiateTemplate(activeTemplate.id, resolvedTargetProjectId, listName);
    setCustomListName('');
    const projName = projects.find((p) => p.id === resolvedTargetProjectId)?.name ?? 'projeto';
    setInstantiatedNotice(`Lista "${listName}" criada em ${projName}.`);
  };

  return (
    <div className="w-full p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#111827] dark:text-[#F1F5F9] leading-snug">
            Biblioteca de Modelos
          </h1>
          <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-0.5">
            Crie e instancie estruturas padronizadas de Etapas, Tarefas e Marcos.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setIsCreating((v) => !v);
            setInstantiatedNotice(null);
          }}
          className="h-8 px-3 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[4px] flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isCreating ? 'Voltar aos modelos' : 'Novo Modelo'}</span>
        </button>
      </div>

      {instantiatedNotice && (
        <div className="px-4 py-2.5 bg-[#F0FDF4] dark:bg-[#052E16]/55 border border-[#BBF7D0] dark:border-[#15803D]/50 text-[#15803D] dark:text-[#86EFAC] text-[12px] font-medium rounded-[2px]">
          {instantiatedNotice}
        </div>
      )}

      {isCreating ? (
        <form
          onSubmit={handleSaveTemplate}
          className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] p-5 space-y-4"
        >
          <h2 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9] border-b border-[#E4E6EB] dark:border-[#252C38] pb-2">
            Criar Novo Modelo de Lista
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label htmlFor="tpl-name" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
                Nome do Modelo *
              </label>
              <input
                id="tpl-name"
                required
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="Ex.: Auditoria Trimestral de Segurança"
                className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
              />
            </div>
            <div>
              <label htmlFor="tpl-cat" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
                Categoria
              </label>
              <input
                id="tpl-cat"
                value={tplCategory}
                onChange={(e) => setTplCategory(e.target.value)}
                className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="tpl-desc" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
              Descrição
            </label>
            <input
              id="tpl-desc"
              value={tplDesc}
              onChange={(e) => setTplDesc(e.target.value)}
              placeholder="Objetivo e contexto de aplicação deste modelo..."
              className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
            />
          </div>

          {/* Estrutura do modelo */}
          <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] p-3.5 rounded-[2px] space-y-3">
            <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
              Itens da Estrutura ({tplItems.length})
            </div>

            <div className="divide-y divide-[#E4E6EB] dark:divide-[#252C38] bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
              {tplItems.map((it) => {
                const parent = it.parentTempId
                  ? tplItems.find((p) => p.tempId === it.parentTempId)
                  : null;
                return (
                  <div
                    key={it.tempId}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[10px] font-mono uppercase text-[#6B7280] dark:text-[#94A3B8] w-14 shrink-0">
                        {ITEM_TYPE_LABEL[it.itemType]}
                      </span>
                      <span className="font-medium text-[#111827] dark:text-[#F1F5F9] truncate">{it.name}</span>
                      {parent && (
                        <span className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] truncate">
                          em {parent.name}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                        {PRIORITY_LABEL[it.priority]}
                      </span>
                      <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                        {it.offsetDays !== null ? `+${it.offsetDays}d` : 'Sem prazo'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setTplItems((prev) =>
                            prev.filter(
                              (x) => x.tempId !== it.tempId && x.parentTempId !== it.tempId
                            )
                          )
                        }
                        aria-label={`Remover ${it.name}`}
                        className="text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Adicionar item ao builder */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 pt-1">
              <select
                aria-label="Tipo do item do modelo"
                value={newItemType}
                onChange={(e) => setNewItemType(e.target.value as ItemType)}
                className="md:col-span-2 px-2 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px]"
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
                className="md:col-span-4 px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px]"
              />

              <select
                aria-label="Item pai no modelo"
                disabled={newItemType === 'etapa'}
                value={newItemType === 'etapa' ? '' : newItemParent}
                onChange={(e) => setNewItemParent(e.target.value)}
                className="md:col-span-3 px-2 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430]"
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
                className="md:col-span-1 px-1.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px]"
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
                className="md:col-span-1 px-2 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px]"
              />

              <button
                type="button"
                onClick={handleAddBuilderItem}
                className="md:col-span-1 px-2 py-1.5 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
              >
                Incluir
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="px-3 py-1.5 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] rounded-[2px] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] cursor-pointer"
            >
              Salvar Modelo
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
                    isSelected ? 'bg-[#EFF6FF] dark:bg-[#172554]/55' : 'hover:bg-[#F9FAFB] dark:hover:bg-[#202632]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(tpl.id);
                      setInstantiatedNotice(null);
                    }}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      <LayoutTemplate className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                      <span className="truncate">{tpl.name}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                      {tpl.category} · {tpl.items.length} itens · Atualizado em {tpl.updatedAt}
                    </div>
                    <p className="mt-1 text-[12px] text-[#4B5563] dark:text-[#94A3B8] line-clamp-2">
                      {tpl.description}
                    </p>
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDeleteTemplate(tpl.id)}
                      aria-label={`Excluir modelo ${tpl.name}`}
                      className="p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Detalhes e Instanciação */}
          <div className="lg:col-span-7 bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] p-5 space-y-4">
            {activeTemplate ? (
              <>
                <div className="border-b border-[#E4E6EB] dark:border-[#252C38] pb-3">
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

                {/* Preview da hierarquia */}
                <div>
                  <div className="text-[11px] font-semibold text-[#6B7280] dark:text-[#94A3B8] mb-2">
                    Estrutura Hierárquica do Modelo
                  </div>
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] divide-y divide-[#F1F3F5] dark:divide-[#1E2430] rounded-[2px]">
                    {activeTemplate.items.map((it) => {
                      const depth =
                        it.parentTempId === null
                          ? 0
                          : activeTemplate.items.find((p) => p.tempId === it.parentTempId)
                              ?.parentTempId
                            ? 2
                            : 1;
                      return (
                        <div
                          key={it.tempId}
                          className="px-3 py-2 flex items-center justify-between text-[12px]"
                          style={{ paddingLeft: `${12 + depth * 20}px` }}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {it.itemType === 'marco' && (
                              <Diamond className="w-3 h-3 text-[#B45309] dark:text-[#FCD34D] shrink-0" />
                            )}
                            <span className="text-[10px] font-mono uppercase text-[#6B7280] dark:text-[#94A3B8]">
                              {ITEM_TYPE_LABEL[it.itemType]}
                            </span>
                            <span className="font-medium text-[#111827] dark:text-[#F1F5F9] truncate">
                              {it.name}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                            {it.offsetDays !== null ? `+${it.offsetDays}d` : '—'}
                          </span>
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
                        className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] disabled:bg-[#F3F4F6] dark:disabled:bg-[#1E2430] disabled:text-[#6B7280]"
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
                        className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px]"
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
    </div>
  );
}
