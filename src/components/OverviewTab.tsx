import { useState } from 'react';
import { Clock, FileText, Pencil, Star } from 'lucide-react';
import type {
  ActivityEntry,
  ComputedProgress,
  Project,
  TaskList,
  Team,
  User,
  WorkItem,
} from '../types/pm';
import { computeCollectionProgress } from '../domain/hierarchy';
import { canManageStructure } from '../domain/permissions';
import {
  countOverviewDeadlines,
  filterOverviewDemands,
  getEffectiveItemStatus,
  type OverviewDemandFilter,
} from '../domain/views';
import {
  ITEM_TYPE_LABEL,
  STATUS_LABEL,
  STATUS_STYLE,
  formatShortDate,
  getDueTone,
} from '../utils/format';
import { OverviewDemandsFilterBar } from './OverviewDemandsFilterBar';
import { OverviewReportModal } from './OverviewReportModal';

interface OverviewTabProps {
  project: Project;
  team: Team | undefined;
  lists: TaskList[];
  items: WorkItem[];
  allItems: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  users: User[];
  usersById: Record<string, User>;
  currentUser: User;
  activity: ActivityEntry[];
  referenceDateISO: string;
  onOpenList: (listId: string) => void;
  onOpenItem?: (itemId: string) => void;
  onOpenEditProject?: (projectId: string) => void;
}

export function OverviewTab({
  project,
  team,
  lists,
  items,
  allItems,
  progressMap,
  users,
  usersById,
  currentUser,
  activity,
  referenceDateISO,
  onOpenList,
  onOpenItem,
  onOpenEditProject,
}: OverviewTabProps) {
  const [demandFilter, setDemandFilter] = useState<OverviewDemandFilter>('all');
  const [isReportOpen, setIsReportOpen] = useState(false);
  const isGestor = canManageStructure(currentUser.role);
  const projectProgress = computeCollectionProgress(items, allItems);
  const etapas = items.filter((i) => i.itemType === 'etapa');
  const tarefas = items.filter((i) => i.itemType === 'tarefa');
  const marcos = items.filter((i) => i.itemType === 'marco');

  const { overdueCount, due7dCount, due15dCount, due30dCount } = countOverviewDeadlines({
    items,
    progressMap,
    referenceDateISO,
  });
  const filteredDemands = filterOverviewDemands({
    items,
    filter: demandFilter,
    progressMap,
    referenceDateISO,
  });
  const listsById = Object.fromEntries(lists.map((l) => [l.id, l]));

  const projectActivity = activity.filter((a) => a.projectId === project.id).slice(0, 10);
  const projectMembers = users.filter((u) => project.memberIds.includes(u.id));
  const responsibleSet = new Set(project.responsibleOperatorIds ?? []);
  const responsibleOperators = projectMembers.filter(
    (u) => u.role === 'operador' && responsibleSet.has(u.id)
  );

  return (
    <div className="p-4 sm:p-6 max-w-[1180px] space-y-5 sm:space-y-6">
      {/* Cabeçalho descritivo do Projeto */}
      <div className="bg-white border border-[#E4E6EB] p-4 sm:p-5 rounded-[2px]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl min-w-0">
            <div className="text-[11px] font-medium text-[#6B7280]">
              {team ? team.name : 'Equipe'} · Criado em {formatShortDate(project.createdAt)}
            </div>
            <h1 className="text-[18px] font-semibold text-[#111827]">{project.name}</h1>
            <p className="text-[13px] text-[#4B5563] leading-relaxed">
              {project.description || 'Sem descrição cadastrada para este projeto.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center sm:items-start justify-between sm:justify-end gap-4 sm:gap-6 w-full sm:w-auto">
            {currentUser.role !== 'visualizador' && (
              <button
                type="button"
                onClick={() => setIsReportOpen(true)}
                className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] rounded-[2px] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Gerar Relatório</span>
              </button>
            )}
            <div className="text-left sm:text-right">
              <div className="text-[11px] font-medium text-[#6B7280]">Progresso Geral</div>
              <div className="text-[28px] font-semibold font-mono text-[#111827] tabular-nums leading-tight">
                {projectProgress.percent}%
              </div>
              <div className="w-36 sm:w-40 h-2 bg-[#E5E7EB] mt-1.5 rounded-[1px] overflow-hidden">
                <div
                  className="h-full bg-[#16A34A] transition-all"
                  style={{ width: `${projectProgress.percent}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E4E6EB] p-4 rounded-[2px]">
          <div className="text-[11px] font-medium text-[#6B7280]">Etapas</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-[22px] font-semibold font-mono text-[#111827] tabular-nums">
              {etapas.filter((e) => (progressMap[e.id]?.isCompleted ?? e.completed)).length}/
              {etapas.length}
            </span>
            <span className="text-[11px] text-[#6B7280]">concluídas</span>
          </div>
        </div>

        <div className="bg-white border border-[#E4E6EB] p-4 rounded-[2px]">
          <div className="text-[11px] font-medium text-[#6B7280]">Tarefas</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-[22px] font-semibold font-mono text-[#111827] tabular-nums">
              {tarefas.filter((t) => (progressMap[t.id]?.isCompleted ?? t.completed)).length}/
              {tarefas.length}
            </span>
            <span className="text-[11px] text-[#6B7280]">concluídas</span>
          </div>
        </div>

        <div className="bg-white border border-[#E4E6EB] p-4 rounded-[2px]">
          <div className="text-[11px] font-medium text-[#6B7280]">Marcos</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-[22px] font-semibold font-mono text-[#111827] tabular-nums">
              {marcos.filter((m) => m.completed).length}/{marcos.length}
            </span>
            <span className="text-[11px] text-[#6B7280]">atingidos</span>
          </div>
        </div>

        <div className="bg-white border border-[#E4E6EB] p-4 rounded-[2px]">
          <div className="text-[11px] font-medium text-[#6B7280]">Atenção de Prazo</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="text-[22px] font-semibold font-mono text-[#DC2626] tabular-nums">
              {overdueCount}
            </span>
            <span className="text-[11px] text-[#6B7280]">
              vencidas · <strong className="font-mono text-[#D97706]">{due7dCount}</strong> em 7d ·{' '}
              <strong className="font-mono text-[#111827]">{due15dCount}</strong> em 15d ·{' '}
              <strong className="font-mono text-[#111827]">{due30dCount}</strong> em 30d
            </span>
          </div>
        </div>
      </div>

      {/* Duas colunas: Progresso por Lista + Últimas Ações */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-4">
          {/* Tabela de listas */}
          <div className="bg-white border border-[#E4E6EB] rounded-[2px]">
            <div className="px-4 py-3 border-b border-[#E4E6EB] flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-[#111827]">
                Andamento por Lista de Tarefas
              </h2>
              <span className="text-[11px] font-mono text-[#6B7280]">
                {lists.length} listas
              </span>
            </div>
            {lists.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[#6B7280]">
                Nenhuma lista visível neste projeto.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[460px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E4E6EB] bg-[#F9FAFB] text-[11px] font-medium text-[#6B7280]">
                      <th className="py-2 px-4">Lista</th>
                      <th className="py-2 px-3 text-right">Itens</th>
                      <th className="py-2 px-4 w-44">Conclusão</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lists.map((list) => {
                      const listItems = items.filter((i) => i.listId === list.id);
                      const prog = computeCollectionProgress(listItems, allItems);
                      return (
                        <tr
                          key={list.id}
                          className="border-b border-[#F1F3F5] last:border-b-0 hover:bg-[#F9FAFB]"
                        >
                          <td className="py-2.5 px-4">
                            <button
                              type="button"
                              onClick={() => onOpenList(list.id)}
                              className="text-[13px] font-medium text-[#111827] hover:text-[#2563EB] hover:underline text-left cursor-pointer"
                            >
                              {list.name}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-right text-[12px] font-mono text-[#4B5563] tabular-nums">
                            {listItems.length}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 bg-[#E5E7EB] rounded-[1px] overflow-hidden">
                                <div
                                  className="h-full bg-[#2563EB]"
                                  style={{ width: `${prog.percent}%` }}
                                />
                              </div>
                              <span className="text-[11px] font-mono font-medium text-[#111827] w-9 text-right tabular-nums">
                                {prog.percent}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Operador responsável e equipe vinculada */}
          <div className="bg-white border border-[#E4E6EB] rounded-[2px] px-4 py-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[12px] font-semibold text-[#111827]">
                Responsabilidade e Equipe Vinculada
              </div>
              {isGestor && onOpenEditProject && (
                <button
                  type="button"
                  onClick={() => onOpenEditProject(project.id)}
                  className="text-[11px] font-medium text-[#2563EB] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Editar equipe e responsáveis</span>
                </button>
              )}
            </div>
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-[#6B7280] flex items-center gap-1">
                <Star className="w-3 h-3 text-[#D97706] fill-[#F59E0B]" />
                <span>Operador(es) responsável(eis)</span>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-[#111827]">
                {responsibleOperators.length === 0 ? (
                  <span className="text-[#6B7280]">Nenhum operador responsável definido (somente Gestor).</span>
                ) : (
                  responsibleOperators.map((m) => (
                    <span key={m.id} className="font-medium">
                      {m.name} <span className="text-[#B45309] font-normal">(responsável)</span>
                    </span>
                  ))
                )}
              </div>
            </div>
            <div className="pt-2 border-t border-[#F1F3F5] space-y-1">
              <div className="text-[11px] font-medium text-[#6B7280]">Equipe vinculada</div>
              <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[12px] text-[#374151]">
                {projectMembers.length === 0 ? (
                  <span className="text-[#6B7280]">Nenhum participante vinculado.</span>
                ) : (
                  projectMembers.map((m) => (
                    <span key={m.id}>
                      {m.name} <span className="text-[#9CA3AF]">({m.role})</span>
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Histórico de últimas ações */}
        <div className="lg:col-span-5 bg-white border border-[#E4E6EB] rounded-[2px] flex flex-col">
          <div className="px-4 py-3 border-b border-[#E4E6EB] flex items-center justify-between">
            <h2 className="text-[13px] font-semibold text-[#111827]">
              Histórico de Atividades Recentes
            </h2>
            <Clock className="w-3.5 h-3.5 text-[#6B7280]" />
          </div>
          <div className="divide-y divide-[#F1F3F5] flex-1">
            {projectActivity.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[#6B7280]">
                Nenhuma movimentação registrada ainda.
              </div>
            ) : (
              projectActivity.map((act) => (
                <div key={act.id} className="px-4 py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#111827]">{act.actorName}</span>
                    <span className="font-mono text-[#6B7280] tabular-nums">
                      {act.timestamp}
                    </span>
                  </div>
                  <div className="text-[12px] text-[#374151]">
                    <span className="font-medium text-[#1D4ED8]">{act.action}:</span>{' '}
                    {act.detail}
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="px-4 py-2 border-t border-[#E4E6EB] bg-[#F9FAFB] text-[11px] text-[#6B7280] flex items-center gap-1.5">
            <FileText className="w-3 h-3" />
            <span>Registro automático de conclusões, responsáveis e anexos</span>
          </div>
        </div>
      </div>

      {/* Demandas do Projeto por Prazo */}
      <div className="bg-white border border-[#E4E6EB] rounded-[2px] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E4E6EB] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[13px] font-semibold text-[#111827]">
              Demandas do Projeto por Prazo ({filteredDemands.length})
            </h2>
            <p className="text-[11px] text-[#6B7280]">
              Filtre demandas em aberto com vencimento nos próximos 7, 15 ou 30 dias.
            </p>
          </div>
          <OverviewDemandsFilterBar
            value={demandFilter}
            onChange={setDemandFilter}
            testId="project-overview-demands-filter"
          />
        </div>
        <div className="overflow-x-auto">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-[minmax(220px,1fr)_160px_115px_140px_90px] px-4 py-2 bg-[#F9FAFB] border-b border-[#E4E6EB] text-[11px] font-medium text-[#6B7280]">
              <div>Demanda</div>
              <div>Lista</div>
              <div>Status</div>
              <div>Responsável</div>
              <div className="text-right">Vencimento</div>
            </div>
            {filteredDemands.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[#6B7280]">
                Nenhuma demanda encontrada neste filtro.
              </div>
            ) : (
              <div className="divide-y divide-[#F1F3F5]">
                {filteredDemands.map((item) => {
                  const list = listsById[item.listId];
                  const assignee = item.assigneeId ? usersById[item.assigneeId] : null;
                  const done = progressMap[item.id]?.isCompleted ?? item.completed;
                  const effectiveStatus = getEffectiveItemStatus(item, progressMap[item.id]);
                  const dueTone = getDueTone(item.dueDate, done, referenceDateISO);

                  return (
                    <div
                      key={item.id}
                      className="grid grid-cols-[minmax(220px,1fr)_160px_115px_140px_90px] items-center px-4 py-2 text-[12px] hover:bg-[#F9FAFB]"
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <span className="text-[10px] font-mono uppercase text-[#6B7280] shrink-0">
                          {ITEM_TYPE_LABEL[item.itemType]}
                        </span>
                        {onOpenItem ? (
                          <button
                            type="button"
                            onClick={() => onOpenItem(item.id)}
                            className={`text-left truncate hover:text-[#2563EB] cursor-pointer ${
                              done ? 'line-through text-[#6B7280]' : 'font-medium text-[#111827]'
                            }`}
                          >
                            {item.name}
                          </button>
                        ) : (
                          <span
                            className={`truncate ${
                              done ? 'line-through text-[#6B7280]' : 'font-medium text-[#111827]'
                            }`}
                          >
                            {item.name}
                          </span>
                        )}
                      </div>
                      <div className="pr-2 truncate">
                        {list ? (
                          <button
                            type="button"
                            onClick={() => onOpenList(list.id)}
                            className="text-[12px] text-[#374151] hover:text-[#2563EB] hover:underline truncate cursor-pointer"
                          >
                            {list.name}
                          </button>
                        ) : (
                          <span className="text-[12px] text-[#9CA3AF]">—</span>
                        )}
                      </div>
                      <div className="pr-2">
                        <span
                          className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded-[2px] whitespace-nowrap ${
                            STATUS_STYLE[effectiveStatus]
                          }`}
                        >
                          {STATUS_LABEL[effectiveStatus]}
                        </span>
                      </div>
                      <div className="pr-2 truncate text-[12px] text-[#374151]">
                        {assignee ? assignee.name : 'Sem responsável'}
                      </div>
                      <div className="text-right">
                        <span
                          className={`text-[11px] font-mono tabular-nums ${
                            dueTone === 'overdue'
                              ? 'text-[#DC2626] font-semibold'
                              : dueTone === 'soon'
                                ? 'text-[#D97706] font-medium'
                                : 'text-[#4B5563]'
                          }`}
                        >
                          {formatShortDate(item.dueDate)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {isReportOpen && (
        <OverviewReportModal
          onClose={() => setIsReportOpen(false)}
          scopeKind="projeto"
          scopeTitle={project.name}
          scopeSubtitle={team ? `Equipe: ${team.name}` : 'Projeto'}
          items={items}
          allItems={allItems}
          progressMap={progressMap}
          lists={lists}
          projects={[project]}
          usersById={usersById}
          activity={activity}
          referenceDateISO={referenceDateISO}
          authorName={currentUser.name}
        />
      )}
    </div>
  );
}
