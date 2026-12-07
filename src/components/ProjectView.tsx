import { useEffect, useState } from 'react';
import { Bell, CalendarRange, CheckCircle2, Columns3, FileDown, GanttChart, Info, ListTodo, Pencil, Plus, Trash2, Users } from 'lucide-react';
import type {
  ActivityEntry,
  ComputedProgress,
  FilterState,
  ItemStatus,
  ItemType,
  ListViewMode,
  Project,
  ProjectPlanning,
  ProjectScheduleGovernance,
  ProjectTab,
  ScopeMode,
  TaskList,
  Team,
  User,
  WorkItem,
} from '../types/pm';
import { filterWorkItems, type MovePosition } from '../domain/hierarchy';
import { buildProjectTasksExportData } from '../domain/projectTasksExport';
import { computeMonthlyReportReminderState } from '../domain/planning';
import {
  canDeleteItems,
  canEditOperationalFields,
  canEditPlanning,
  canEditScheduleStructure,
  canManageProjectLists,
  canManageStructure,
  canViewFullPlanning,
  canViewOverview,
  getAllowedItemTypesForList,
  isListVersioned,
} from '../domain/permissions';
import { exportProjectTasksHierarchyPDF } from '../utils/pdfReport';
import { BulkActionToolbar } from './BulkActionToolbar';
import { FilterToolbar } from './FilterToolbar';
import { FocalPointsView } from './FocalPointsView';
import { OverviewTab } from './OverviewTab';
import { PlanningTab } from './PlanningTab';
import { ScheduleGovernanceBar } from './ScheduleGovernanceBar';
import { TaskGanttView } from './TaskGanttView';
import { TaskKanbanView } from './TaskKanbanView';
import { TaskListTree } from './TaskListTree';

interface ProjectViewProps {
  project: Project;
  team: Team | undefined;
  activeTab: ProjectTab;
  onChangeTab: (tab: ProjectTab) => void;
  lists: TaskList[];
  selectedListId: string | null;
  onSelectList: (listId: string | null) => void;
  listViewMode: ListViewMode;
  onChangeListViewMode: (mode: ListViewMode) => void;
  allItems: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  users: User[];
  usersById: Record<string, User>;
  projectsById: Record<string, Project>;
  currentUser: User;
  scope: ScopeMode;
  onChangeScope: (scope: ScopeMode) => void;
  filters: FilterState;
  onChangeFilters: (filters: FilterState) => void;
  activity: ActivityEntry[];
  referenceDateISO: string;
  onToggleComplete: (itemId: string) => void;
  onChangeItemStatus: (itemId: string, nextStatus: ItemStatus) => void;
  onAssumeItem: (itemId: string) => void;
  onUpdateItem: (
    itemId: string,
    patch: Partial<WorkItem>,
    logAction?: string,
    logDetail?: string
  ) => void;
  onQuickCreateItem: (data: {
    id?: string;
    projectId: string;
    listId: string;
    parentId: string | null;
    itemType: ItemType;
    name: string;
  }) => string;
  onOpenItem: (itemId: string) => void;
  onOpenCreateItem: (params: {
    listId: string;
    parentId: string | null;
    defaultType: 'etapa' | 'tarefa' | 'marco';
  }) => void;
  onOpenCreateList: (projectId: string) => void;
  onDeleteItem: (itemId: string) => void;
  planning: ProjectPlanning;
  onUpdatePlanning: (next: ProjectPlanning) => void;
  scheduleGovernance: ProjectScheduleGovernance;
  baselineSnapshot: WorkItem[] | undefined;
  onFinalizeSchedule: (projectId: string) => void;
  onStartModifySchedule: (projectId: string) => void;
  onCancelModifySchedule: (projectId: string) => void;
  onSaveModifiedSchedule: (projectId: string, reason: string) => void;
  onBulkChangeStatus: (itemIds: string[], nextStatus: ItemStatus) => void;
  onBulkMoveToList: (projectId: string, itemIds: string[], targetListId: string) => void;
  onBulkDeleteItems: (itemIds: string[]) => void;
  onOpenEditProject?: (projectId: string) => void;
  onOpenDeleteProject?: (projectId: string) => void;
  onOpenEditList?: (list: TaskList) => void;
  onMarkReportSent?: (projectId: string) => void;
  onMoveWorkItem?: (draggedId: string, targetId: string, position: MovePosition) => void;
}

export function ProjectView({
  project,
  team,
  activeTab,
  onChangeTab,
  lists,
  selectedListId,
  onSelectList,
  listViewMode,
  onChangeListViewMode,
  allItems,
  progressMap,
  users,
  usersById,
  projectsById,
  currentUser,
  scope,
  onChangeScope,
  filters,
  onChangeFilters,
  activity,
  referenceDateISO,
  onToggleComplete,
  onChangeItemStatus,
  onAssumeItem,
  onUpdateItem,
  onQuickCreateItem,
  onOpenItem,
  onOpenCreateItem,
  onOpenCreateList,
  onDeleteItem,
  planning,
  onUpdatePlanning,
  scheduleGovernance,
  baselineSnapshot,
  onFinalizeSchedule,
  onStartModifySchedule,
  onCancelModifySchedule,
  onSaveModifiedSchedule,
  onBulkChangeStatus,
  onBulkMoveToList,
  onBulkDeleteItems,
  onOpenEditProject,
  onOpenDeleteProject,
  onOpenEditList,
  onMarkReportSent,
  onMoveWorkItem,
}: ProjectViewProps) {
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const isGestor = canManageStructure(currentUser.role);
  const canManageLists = canManageProjectLists(currentUser.role, project, currentUser);
  const allowEditPlanning = canEditPlanning(currentUser.role, project, currentUser);
  const showOverview = canViewOverview(currentUser.role);
  const showFullPlanning = canViewFullPlanning(currentUser.role);
  const isAssistente = currentUser.role === 'assistente';
  const reportReminder = computeMonthlyReportReminderState(planning, referenceDateISO);

  useEffect(() => {
    setSelectedItemIds([]);
  }, [project.id, listViewMode]);

  const effectiveTab: ProjectTab = (() => {
    if (!showOverview && activeTab === 'overview') return 'listas';
    if (!showFullPlanning && activeTab === 'planejamento') return 'listas';
    if (!isAssistente && activeTab === 'pontos_focais') return 'planejamento';
    return activeTab;
  })();

  const projectLists = lists
    .filter((l) => l.projectId === project.id)
    .sort((a, b) => a.order - b.order);

  const projectItems = allItems.filter((i) => i.projectId === project.id);

  const allListsById = Object.fromEntries(lists.map((l) => [l.id, l]));

  // Items belonging to this project visible to currentUser (ignoring toolbar filters for Overview KPIs)
  const roleVisibleProjectItems = filterWorkItems({
    items: allItems,
    user: currentUser,
    projectsById,
    usersById,
    scope: 'projetos_associados',
    filters: {
      projectId: project.id,
      assigneeId: 'all',
      dueFilter: 'all',
      statusFilter: 'all',
      search: '',
    },
    referenceDateISO,
  });

  // Items filtered by toolbar scope + filters for Listas de tarefas tab
  const filteredProjectItems = filterWorkItems({
    items: allItems,
    user: currentUser,
    projectsById,
    usersById,
    scope,
    filters: {
      ...filters,
      projectId: project.id,
      globalSearch: false,
    },
    referenceDateISO,
  });

  const filteredProjectIdSet = new Set(filteredProjectItems.map((i) => i.id));
  const visibleSelectedIds = selectedItemIds.filter((id) => filteredProjectIdSet.has(id));
  const allItemsById = Object.fromEntries(allItems.map((i) => [i.id, i]));

  const canBulkStatus = visibleSelectedIds.some((id) => {
    const item = allItemsById[id];
    return Boolean(item && canEditOperationalFields(currentUser.role, item, currentUser.id, project));
  });
  const movableSelectedItems = visibleSelectedIds
    .map((id) => allItemsById[id])
    .filter(
      (item): item is WorkItem =>
        Boolean(item) &&
        canEditScheduleStructure(
          currentUser.role,
          scheduleGovernance.status,
          isListVersioned(allListsById[item.listId]),
          project,
          currentUser
        )
    );
  const allowedTargetListIds = projectLists
    .filter(
      (l) =>
        canEditScheduleStructure(
          currentUser.role,
          scheduleGovernance.status,
          isListVersioned(l),
          project,
          currentUser
        ) &&
        movableSelectedItems.some(
          (item) => item.listId !== l.id && getAllowedItemTypesForList(l).includes(item.itemType)
        )
    )
    .map((l) => l.id);
  const canBulkMove =
    projectLists.length > 1 && movableSelectedItems.length > 0 && allowedTargetListIds.length > 0;
  const canBulkDelete = visibleSelectedIds.some((id) => {
    const item = allItemsById[id];
    return Boolean(
      item &&
        canDeleteItems(
          currentUser.role,
          scheduleGovernance.status,
          isListVersioned(allListsById[item.listId]),
          project,
          currentUser
        )
    );
  });

  const activeListObj = selectedListId
    ? projectLists.find((l) => l.id === selectedListId)
    : undefined;
  const hasVersionedProjectList = projectLists.some((l) => isListVersioned(l));
  const showScheduleGovernanceBar =
    !isAssistente &&
    (activeListObj ? isListVersioned(activeListObj) : hasVersionedProjectList);

  const handleToggleSelectItem = (itemId: string) => {
    setSelectedItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const handleToggleSelectListItems = (itemIds: string[], selectAll: boolean) => {
    setSelectedItemIds((prev) => {
      const nextSet = new Set(prev);
      for (const id of itemIds) {
        if (selectAll) {
          nextSet.add(id);
        } else {
          nextSet.delete(id);
        }
      }
      return Array.from(nextSet);
    });
  };

  const handleExportTasksPDF = () => {
    const data = buildProjectTasksExportData({
      project,
      team,
      lists: projectLists,
      selectedListId,
      visibleItems: filteredProjectItems,
      allItems,
      progressMap,
      usersById,
      currentUser,
      scope,
      filters,
      referenceDateISO,
    });
    exportProjectTasksHierarchyPDF(data);
  };

  const tabClass = (isActive: boolean) =>
    `px-3 py-2.5 text-[12px] flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
      isActive
        ? 'border-[#18191C] text-[#111827] font-semibold'
        : 'border-transparent text-[#6B7280] hover:text-[#111827] font-medium'
    }`;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Abas do Projeto */}
      <div
        role="tablist"
        aria-label="Abas do projeto"
        className="px-3 sm:px-4 bg-white border-b border-[#E4E6EB] flex items-center justify-between gap-3 shrink-0 overflow-x-auto"
      >
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {showOverview && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'overview'}
              onClick={() => onChangeTab('overview')}
              className={tabClass(effectiveTab === 'overview')}
            >
              <Info className="w-3.5 h-3.5" />
              <span>Overview</span>
            </button>
          )}

          {showFullPlanning && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'planejamento'}
              onClick={() => onChangeTab('planejamento')}
              className={tabClass(effectiveTab === 'planejamento')}
            >
              <CalendarRange className="w-3.5 h-3.5" />
              <span>Planejamento</span>
            </button>
          )}

          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === 'listas'}
            onClick={() => onChangeTab('listas')}
            className={tabClass(effectiveTab === 'listas')}
          >
            <ListTodo className="w-3.5 h-3.5" />
            <span>{isAssistente ? 'Minhas Demandas' : 'Listas de tarefas'}</span>
            <span className="text-[11px] font-mono text-[#6B7280]">
              ({isAssistente ? roleVisibleProjectItems.length : projectLists.length})
            </span>
          </button>

          {isAssistente && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'pontos_focais'}
              onClick={() => onChangeTab('pontos_focais')}
              className={tabClass(effectiveTab === 'pontos_focais')}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Pontos Focais</span>
              <span className="text-[11px] font-mono text-[#6B7280]">
                ({planning.pessoas.length})
              </span>
            </button>
          )}
        </div>

        {(isGestor || canManageLists) && (
          <div className="flex items-center gap-2 shrink-0">
            {isGestor && onOpenEditProject && (
              <button
                type="button"
                onClick={() => onOpenEditProject(project.id)}
                aria-label={`Editar projeto ${project.name}`}
                className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] rounded-[2px] flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                <span>Editar Projeto</span>
              </button>
            )}
            {isGestor && onOpenDeleteProject && (
              <button
                type="button"
                onClick={() => onOpenDeleteProject(project.id)}
                aria-label={`Excluir projeto ${project.name}`}
                className="px-2.5 py-1 text-[11px] font-medium border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] rounded-[2px] flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Excluir Projeto</span>
              </button>
            )}
            {canManageLists && (
              <button
                type="button"
                onClick={() => onOpenCreateList(project.id)}
                className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] rounded-[2px] flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Nova Lista</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Conteúdo da Aba */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {effectiveTab !== 'planejamento' && showFullPlanning && reportReminder.shouldRemind && (
          <div
            role="status"
            data-testid="project-report-reminder-banner"
            className={`mx-4 mt-3 px-4 py-3 border-2 rounded-[2px] flex flex-wrap items-center justify-between gap-3 ${
              reportReminder.isOverdue
                ? 'bg-[#FEF2F2] border-[#DC2626] text-[#7F1D1D]'
                : 'bg-[#FFFBEB] border-[#D97706] text-[#78350F]'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <Bell
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  reportReminder.isOverdue ? 'text-[#DC2626]' : 'text-[#D97706]'
                }`}
              />
              <div className="text-[12px] leading-snug">
                <div className="font-bold">
                  {reportReminder.isOverdue
                    ? `Lembrete urgente: relatório mensal em atraso (previsto para ${reportReminder.targetDateLabel})`
                    : reportReminder.daysRemaining === 0
                      ? `Hoje é o dia de envio do relatório mensal (${reportReminder.targetDateLabel})`
                      : `Lembrete de relatório mensal: faltam ${reportReminder.daysRemaining} dia(s) (${reportReminder.targetDateLabel})`}
                </div>
                <div className="text-[11px] opacity-90 mt-0.5">
                  Este aviso permanece ativo até que o envio do mês atual seja confirmado.
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onChangeTab('planejamento')}
                className="px-2.5 py-1.5 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] rounded-[2px] cursor-pointer"
              >
                Ir para Planejamento
              </button>
              {allowEditPlanning && onMarkReportSent && (
                <button
                  type="button"
                  onClick={() => onMarkReportSent(project.id)}
                  className="px-3 py-1.5 text-[11px] font-semibold bg-[#18191C] text-white hover:bg-[#2C2E33] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Marcar relatório como enviado</span>
                </button>
              )}
            </div>
          </div>
        )}

        {effectiveTab === 'overview' && showOverview && (
          <OverviewTab
            project={project}
            team={team}
            lists={projectLists}
            items={roleVisibleProjectItems}
            allItems={allItems}
            progressMap={progressMap}
            users={users}
            usersById={usersById}
            currentUser={currentUser}
            activity={activity}
            referenceDateISO={referenceDateISO}
            onOpenList={(listId) => {
              onSelectList(listId);
              onChangeTab('listas');
            }}
            onOpenItem={onOpenItem}
            onOpenEditProject={onOpenEditProject}
          />
        )}

        {effectiveTab === 'planejamento' && showFullPlanning && (
          <PlanningTab
            project={project}
            teamName={team?.name ?? 'Equipe'}
            planning={planning}
            currentUser={currentUser}
            referenceDateISO={referenceDateISO}
            onUpdatePlanning={onUpdatePlanning}
            onMarkReportSent={onMarkReportSent ? () => onMarkReportSent(project.id) : undefined}
          />
        )}

        {effectiveTab === 'pontos_focais' && (
          <FocalPointsView
            title={`Pontos Focais — ${project.name}`}
            subtitle="Contatos e partes interessadas associadas a este projeto."
            focalPoints={planning.pessoas}
          />
        )}

        {effectiveTab === 'listas' && (
          <div>
            <FilterToolbar
              currentUser={currentUser}
              scope={scope}
              onChangeScope={onChangeScope}
              filters={{ ...filters, globalSearch: false }}
              onChangeFilters={(next) =>
                onChangeFilters({ ...next, globalSearch: false })
              }
              projects={Object.values(projectsById)}
              users={users}
              showProjectFilter={false}
              resultsCount={
                filters.search.trim().length > 0 ? filteredProjectItems.length : undefined
              }
            />

            {showScheduleGovernanceBar && (
              <ScheduleGovernanceBar
                project={project}
                governance={scheduleGovernance}
                currentUser={currentUser}
                projectItems={projectItems}
                baselineSnapshot={baselineSnapshot}
                onFinalizeSchedule={() => onFinalizeSchedule(project.id)}
                onStartModifySchedule={() => onStartModifySchedule(project.id)}
                onCancelModifySchedule={() => onCancelModifySchedule(project.id)}
                onSaveModifiedSchedule={(reason) =>
                  onSaveModifiedSchedule(project.id, reason)
                }
              />
            )}

            {/* Barra compartilhada: Filtro de Lista + Seletor Lista / Kanban / Gantt */}
            <div className="px-4 pt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {projectLists.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectList(null)}
                      className={`px-2.5 py-1 text-[11px] font-medium border rounded-[2px] whitespace-nowrap cursor-pointer ${
                        selectedListId === null
                          ? 'bg-[#18191C] text-white border-[#18191C]'
                          : 'bg-white text-[#4B5563] border-[#D1D5DB] hover:text-[#111827]'
                      }`}
                    >
                      Todas as listas ({projectLists.length})
                    </button>
                    {projectLists.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => onSelectList(l.id)}
                        className={`px-2.5 py-1 text-[11px] font-medium border rounded-[2px] whitespace-nowrap cursor-pointer ${
                          selectedListId === l.id
                            ? 'bg-[#18191C] text-white border-[#18191C]'
                            : 'bg-white text-[#4B5563] border-[#D1D5DB] hover:text-[#111827]'
                        }`}
                      >
                        {l.name}
                      </button>
                    ))}
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {currentUser.role !== 'visualizador' && (
                  <button
                    type="button"
                    data-testid="export-project-tasks-pdf-btn"
                    disabled={projectLists.length === 0}
                    onClick={handleExportTasksPDF}
                    title={
                      projectLists.length === 0
                        ? 'Crie ao menos uma lista para exportar tarefas em PDF'
                        : 'Exportar hierarquia de tarefas e marcos visíveis em PDF'
                    }
                    aria-label="Exportar tarefas do projeto em PDF"
                    className="px-2.5 py-1.5 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50 disabled:cursor-not-allowed rounded-[2px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Exportar PDF</span>
                  </button>
                )}

                <div
                  role="group"
                  aria-label="Modo de visualização"
                  className="inline-flex border border-[#D1D5DB] bg-[#F3F4F6] p-0.5 rounded-[2px] shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => onChangeListViewMode('lista')}
                    aria-pressed={listViewMode === 'lista'}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-[1px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      listViewMode === 'lista'
                        ? 'bg-white text-[#111827] border border-[#D1D5DB]'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    <ListTodo className="w-3.5 h-3.5" />
                    <span>Lista</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeListViewMode('kanban')}
                    aria-pressed={listViewMode === 'kanban'}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-[1px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      listViewMode === 'kanban'
                        ? 'bg-white text-[#111827] border border-[#D1D5DB]'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    <Columns3 className="w-3.5 h-3.5" />
                    <span>Kanban</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeListViewMode('gantt')}
                    aria-pressed={listViewMode === 'gantt'}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-[1px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      listViewMode === 'gantt'
                        ? 'bg-white text-[#111827] border border-[#D1D5DB]'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    <GanttChart className="w-3.5 h-3.5" />
                    <span>Gantt</span>
                  </button>
                </div>
              </div>
            </div>

            {listViewMode === 'lista' && (
              <>
                <BulkActionToolbar
                  selectedCount={visibleSelectedIds.length}
                  projectLists={projectLists}
                  allowedTargetListIds={allowedTargetListIds}
                  canBulkStatus={canBulkStatus}
                  canBulkMove={canBulkMove}
                  canBulkDelete={canBulkDelete}
                  onBulkChangeStatus={(nextStatus) => {
                    onBulkChangeStatus(visibleSelectedIds, nextStatus);
                    setSelectedItemIds([]);
                  }}
                  onBulkMoveToList={(targetListId) => {
                    onBulkMoveToList(project.id, visibleSelectedIds, targetListId);
                    setSelectedItemIds([]);
                  }}
                  onBulkDelete={() => {
                    onBulkDeleteItems(visibleSelectedIds);
                    setSelectedItemIds([]);
                  }}
                  onClearSelection={() => setSelectedItemIds([])}
                />
                <TaskListTree
                  project={project}
                  lists={projectLists}
                  items={filteredProjectItems}
                  allItems={allItems}
                  progressMap={progressMap}
                  users={users}
                  usersById={usersById}
                  currentUser={currentUser}
                  scheduleStatus={scheduleGovernance.status}
                  referenceDateISO={referenceDateISO}
                  selectedListId={selectedListId}
                  onSelectList={onSelectList}
                  onToggleComplete={onToggleComplete}
                  onAssumeItem={onAssumeItem}
                  onUpdateItem={onUpdateItem}
                  onQuickCreateItem={onQuickCreateItem}
                  onOpenItem={onOpenItem}
                  onOpenCreateItem={onOpenCreateItem}
                  onOpenCreateList={() => onOpenCreateList(project.id)}
                  onOpenEditList={onOpenEditList}
                  onDeleteItem={onDeleteItem}
                  onMoveWorkItem={onMoveWorkItem}
                  selectedItemIds={visibleSelectedIds}
                  onToggleSelectItem={handleToggleSelectItem}
                  onToggleSelectListItems={handleToggleSelectListItems}
                />
              </>
            )}

            {listViewMode === 'kanban' && (
              <TaskKanbanView
                project={project}
                lists={projectLists}
                items={filteredProjectItems}
                allItems={allItems}
                progressMap={progressMap}
                usersById={usersById}
                currentUser={currentUser}
                scheduleStatus={scheduleGovernance.status}
                referenceDateISO={referenceDateISO}
                selectedListId={selectedListId}
                onToggleComplete={onToggleComplete}
                onChangeStatus={onChangeItemStatus}
                onAssumeItem={onAssumeItem}
                onOpenItem={onOpenItem}
                onOpenCreateItem={onOpenCreateItem}
              />
            )}

            {listViewMode === 'gantt' && (
              <TaskGanttView
                project={project}
                lists={projectLists}
                items={filteredProjectItems}
                allItems={allItems}
                progressMap={progressMap}
                usersById={usersById}
                currentUser={currentUser}
                scheduleStatus={scheduleGovernance.status}
                referenceDateISO={referenceDateISO}
                selectedListId={selectedListId}
                onToggleComplete={onToggleComplete}
                onUpdateItem={onUpdateItem}
                onOpenItem={onOpenItem}
                onOpenCreateItem={onOpenCreateItem}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
