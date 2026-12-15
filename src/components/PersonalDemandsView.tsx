import { useMemo, useState } from 'react';
import { Check, ListChecks, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { PersonalDemand, User } from '../types/pm';
import { formatShortDate } from '../utils/format';
import { FilterPopover, type ActiveFilterTag } from './FilterPopover';

type PersonalDemandFilter = 'pending' | 'completed' | 'all';

interface PersonalDemandsViewProps {
  demands: PersonalDemand[];
  currentUser: User;
  onCreateDemand: (title: string) => void;
  onToggleDemand: (demandId: string) => void;
  onUpdateDemandTitle: (demandId: string, nextTitle: string) => void;
  onDeleteDemand: (demandId: string) => void;
}

export function PersonalDemandsView({
  demands,
  currentUser,
  onCreateDemand,
  onToggleDemand,
  onUpdateDemandTitle,
  onDeleteDemand,
}: PersonalDemandsViewProps) {
  const [newTitle, setNewTitle] = useState('');
  const [filter, setFilter] = useState<PersonalDemandFilter>('all');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [draftFilter, setDraftFilter] = useState<PersonalDemandFilter>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const sortedDemands = useMemo(
    () => [...demands].sort((a, b) => a.order - b.order),
    [demands]
  );

  const pendingCount = useMemo(
    () => sortedDemands.filter((d) => !d.completed).length,
    [sortedDemands]
  );
  const completedCount = sortedDemands.length - pendingCount;

  const visibleDemands = useMemo(() => {
    if (filter === 'pending') return sortedDemands.filter((d) => !d.completed);
    if (filter === 'completed') return sortedDemands.filter((d) => d.completed);
    return sortedDemands;
  }, [sortedDemands, filter]);

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onCreateDemand(trimmed);
    setNewTitle('');
  };

  const handleStartEdit = (demand: PersonalDemand) => {
    setEditingId(demand.id);
    setEditingTitle(demand.title);
  };

  const handleSaveEdit = (demandId: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) {
      onUpdateDemandTitle(demandId, trimmed);
    }
    setEditingId(null);
    setEditingTitle('');
  };

  return (
    <div
      className="flex-1 w-full overflow-y-auto p-4 sm:p-6"
      data-testid="personal-demands-view"
    >
      <div className="w-full space-y-5">
        {/* Cabeçalho */}
        <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-4 sm:p-5 rounded-[4px] flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 flex-1 min-w-0 max-w-4xl">
            <div className="flex items-center gap-2 text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
              <ListChecks className="w-3.5 h-3.5 text-[#111827] dark:text-[#F1F5F9]" />
              <span>Lista Individual · {currentUser.name}</span>
            </div>
            <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#111827] dark:text-[#F1F5F9] leading-snug">
              Demandas Próprias
            </h1>
          </div>

          <div className="flex items-center gap-2.5 text-[12px] font-mono tabular-nums shrink-0">
            <div className="px-3 py-1.5 bg-[#F9FAFB] dark:bg-[#1C212B] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px]">
              <span className="text-[#6B7280] dark:text-[#94A3B8]">Pendentes: </span>
              <span className="font-semibold text-[#111827] dark:text-[#F1F5F9]" data-testid="personal-pending-count">
                {pendingCount}
              </span>
            </div>
            <div className="px-3 py-1.5 bg-[#F0FDF4] dark:bg-[#052E16]/55 border border-[#BBF7D0] dark:border-[#15803D]/50 rounded-[4px]">
              <span className="text-[#15803D] dark:text-[#86EFAC]">Concluídas: </span>
              <span className="font-semibold text-[#15803D] dark:text-[#86EFAC]" data-testid="personal-completed-count">
                {completedCount}
              </span>
            </div>
          </div>
        </div>

        {/* Formulário de criação rápida */}
        <form
          onSubmit={handleSubmitNew}
          className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] p-3 rounded-[4px] flex items-center gap-2"
        >
          <input
            type="text"
            data-testid="personal-demand-input"
            aria-label="Nova demanda própria"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Escreva uma demanda própria e pressione Enter para adicionar..."
            className="flex-1 min-w-0 h-9 px-3 text-[13px] bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#9CA3AF] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
          <button
            type="submit"
            data-testid="personal-demand-submit"
            disabled={!newTitle.trim()}
            className="h-9 px-3.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] disabled:opacity-45 rounded-[4px] flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar</span>
          </button>
        </form>

        {/* Lista + Filtros */}
        <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
          <div className="px-4 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-2">
            <FilterPopover
              isOpen={isFilterOpen}
              onOpenChange={(nextOpen) => {
                if (nextOpen) setDraftFilter(filter);
                setIsFilterOpen(nextOpen);
              }}
              activeCount={filter === 'all' ? 0 : 1}
              activeTags={
                filter === 'all'
                  ? ([] as ActiveFilterTag[])
                  : [
                      {
                        key: filter,
                        label: filter === 'pending' ? 'Pendentes' : 'Concluídas',
                        onRemove: () => setFilter('all'),
                      },
                    ]
              }
              canClear={filter !== 'all' || draftFilter !== 'all'}
              onClear={() => {
                setDraftFilter('all');
                setFilter('all');
                setIsFilterOpen(false);
              }}
              onApply={() => {
                setFilter(draftFilter);
                setIsFilterOpen(false);
              }}
              title="Filtrar demandas próprias"
              align="left"
              width={248}
              testId="personal-demands-filter"
            >
              <div
                role="radiogroup"
                aria-label="Filtrar demandas próprias"
                className="space-y-1"
              >
                {(
                  [
                    { id: 'all', label: 'Todas', count: sortedDemands.length },
                    { id: 'pending', label: 'Pendentes', count: pendingCount },
                    { id: 'completed', label: 'Concluídas', count: completedCount },
                  ] as { id: PersonalDemandFilter; label: string; count: number }[]
                ).map((opt) => {
                  const isSelected = draftFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setDraftFilter(opt.id)}
                      className={`w-full px-2.5 py-2 text-left text-[12px] rounded-[4px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#EFF6FF] dark:bg-[#172554]/55 text-[#111827] dark:text-[#F1F5F9] font-medium border border-[#BFDBFE] dark:border-[#1D4ED8]/50'
                          : 'text-[#374151] dark:text-[#CBD5E1] border border-transparent hover:bg-[#F3F4F6] dark:hover:bg-[#1E2430]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#94A3B8]">
                          {opt.count}
                        </span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </FilterPopover>

            <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
              {visibleDemands.length} item(ns)
            </span>
          </div>

          {visibleDemands.length === 0 ? (
            <div className="p-8 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
              {sortedDemands.length === 0
                ? 'Nenhuma demanda própria cadastrada ainda. Adicione a primeira acima.'
                : 'Nenhuma demanda própria corresponde a este filtro.'}
            </div>
          ) : (
            <ul className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
              {visibleDemands.map((demand) => {
                const isEditing = editingId === demand.id;
                return (
                  <li
                    key={demand.id}
                    data-testid={`personal-demand-row-${demand.id}`}
                    className="group flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#F9FAFB] dark:hover:bg-[#202632] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        data-testid={`personal-demand-toggle-${demand.id}`}
                        onClick={() => onToggleDemand(demand.id)}
                        aria-label={
                          demand.completed
                            ? `Reabrir demanda ${demand.title}`
                            : `Concluir demanda ${demand.title}`
                        }
                        className={`w-4 h-4 rounded-[2px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          demand.completed
                            ? 'bg-[#16A34A] border-[#16A34A] text-white'
                            : 'bg-white dark:bg-[#161B22] border-[#9CA3AF] dark:border-[#475569] hover:border-[#111827] dark:hover:border-[#64748B]'
                        }`}
                      >
                        {demand.completed && <Check className="w-3 h-3 stroke-[2.5]" />}
                      </button>

                      {isEditing ? (
                        <input
                          type="text"
                          autoFocus
                          aria-label={`Editar título de ${demand.title}`}
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onBlur={() => handleSaveEdit(demand.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveEdit(demand.id);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              setEditingId(null);
                              setEditingTitle('');
                            }
                          }}
                          className="flex-1 min-w-0 px-2 py-1 text-[13px] bg-white dark:bg-[#161B22] border border-[#2563EB] rounded-[2px] text-[#111827] dark:text-[#F1F5F9] focus:outline-none"
                        />
                      ) : (
                        <span
                          onDoubleClick={() => handleStartEdit(demand)}
                          className={`text-[13px] truncate flex-1 ${
                            demand.completed
                              ? 'line-through text-[#6B7280] dark:text-[#94A3B8]'
                              : 'font-medium text-[#111827] dark:text-[#F1F5F9]'
                          }`}
                        >
                          {demand.title}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {demand.completed && demand.completedDate && (
                        <span className="text-[11px] font-mono text-[#15803D] dark:text-[#86EFAC] tabular-nums">
                          Concluída em {formatShortDate(demand.completedDate)}
                        </span>
                      )}

                      {isEditing ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditingTitle('');
                          }}
                          aria-label="Cancelar edição"
                          className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[2px] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStartEdit(demand)}
                          aria-label={`Editar ${demand.title}`}
                          title="Editar demanda"
                          className="opacity-40 group-hover:opacity-100 focus:opacity-100 p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#E5E7EB] dark:hover:bg-[#2A3241] rounded-[2px] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        data-testid={`personal-demand-delete-${demand.id}`}
                        onClick={() => onDeleteDemand(demand.id)}
                        aria-label={`Excluir ${demand.title}`}
                        title="Excluir demanda"
                        className="opacity-40 group-hover:opacity-100 focus:opacity-100 p-1 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] rounded-[2px] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
