import { useEffect, useState } from 'react';
import { Bell, CalendarRange, CheckCircle2, FileDown, FileText, Info, ListTodo, Pencil, Plus, Trash2, Users } from 'lucide-react';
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
  canManageTemplates,
  canViewFullPlanning,
  canViewOverview,
  getAllowedItemTypesForList,
  isListVersioned,
} from '../domain/permissions';
import type { TemplateDraftOutput } from '../domain/templates';
import { exportProjectTasksHierarchyPDF } from '../utils/pdfReport';
import { BulkActionToolbar } from './BulkActionToolbar';
import { ExecutiveStatusReportModal } from './ExecutiveStatusReportModal';
import { FilterToolbar } from './FilterToolbar';
import { FocalPointsView } from './FocalPointsView';
import { HoverTooltip } from './HoverTooltip';
import { OverviewTab } from './OverviewTab';
import { PlanningTab } from './PlanningTab';
import { SaveListAsTemplateModal } from './SaveListAsTemplateModal';
import { ScheduleGovernanceBar } from './ScheduleGovernanceBar';
import { TaskGanttView } from './TaskGanttView';
import { TaskKanbanView } from './TaskKanbanView';
import { TaskListTree } from './TaskListTree';
import { ViewModeMenuButton } from './ViewModeMenuButton';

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
  onOpenDeleteList?: (list: TaskList) => void;
  onMarkReportSent?: (projectId: string) => void;
  onMoveWorkItem?: (draggedId: string, targetId: string, position: MovePosition) => void;
  onSaveListAsTemplate?: (draft: TemplateDraftOutput) => void;
  onOpenTemplatesLibrary?: () => void;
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
  onOpenDeleteList,
  onMarkReportSent,
  onMoveWorkItem,
  onSaveListAsTemplate,
  onOpenTemplatesLibrary,
}: ProjectViewProps) {
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [isStatusReportOpen, setIsStatusReportOpen] = useState(false);
  const [templateSourceList, setTemplateSourceList] = useState<TaskList | null>(null);
  const [templateSavedNotice, setTemplateSavedNotice] = useState<string | null>(null);
  const isGestor = canManageStructure(currentUser.role);
  const canManageLists = canManageProjectLists(currentUser.role, project, currentUser);
  const canSaveTemplate = canManageTemplates(currentUser.role) && Boolean(onSaveListAsTemplate);
  const allowEditPlanning = canEditPlanning(currentUser.role, project, currentUser);
  const showOverview = canViewOverview(currentUser.role);
  const showFullPlanning = canViewFullPlanning(currentUser.role);
  const isAssistente = currentUser.role === 'assistente';
  const reportReminder = computeMonthlyReportReminderState(planning, referenceDateISO);

  useEffect(() => {
    setSelectedItemIds([]);
    setIsStatusReportOpen(false);
    setTemplateSourceList(null);
    setTemplateSavedNotice(null);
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
      allocatedTo: 'all',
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
    `px-3 py-2.5 flex items-center justify-center border-b-2 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#60A5FA] ${
      isActive
        ? 'border-[#18191C] dark:border-[#2563EB] text-[#111827] dark:text-[#F1F5F9]'
        : 'border-transparent text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
    }`;

  const listsTabLabel = `${isAssistente ? 'Minhas Demandas' : 'Listas de tarefas'} (${
    isAssistente ? roleVisibleProjectItems.length : projectLists.length
  })`;
  const focalPointsTabLabel = `Pontos Focais (${planning.pessoas.length})`;

  return (
    <div className="flex-1 w-full flex flex-col min-h-0">
      {/* Abas do Projeto */}
      <div
        role="tablist"
        aria-label="Abas do projeto"
        className="relative z-20 px-4 sm:px-5 bg-white dark:bg-[#161B22] border-b border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-3 shrink-0"
      >
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {showOverview && (
            <HoverTooltip label="Overview" align="left">
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === 'overview'}
                aria-label="Overview"
                onClick={() => onChangeTab('overview')}
                className={tabClass(effectiveTab === 'overview')}
              >
                <Info className="w-4 h-4" aria-hidden="true" />
              </button>
            </HoverTooltip>
          )}

          {showFullPlanning && (
            <HoverTooltip label="Planejamento" align="left">
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === 'planejamento'}
                aria-label="Planejamento"
                onClick={() => onChangeTab('planejamento')}
                className={tabClass(effectiveTab === 'planejamento')}
              >
                <CalendarRange className="w-4 h-4" aria-hidden="true" />
              </button>
            </HoverTooltip>
          )}

          <HoverTooltip label={listsTabLabel} align="left">
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'listas'}
              aria-label={listsTabLabel}
              onClick={() => onChangeTab('listas')}
              className={tabClass(effectiveTab === 'listas')}
            >
              <ListTodo className="w-4 h-4" aria-hidden="true" />
            </button>
          </HoverTooltip>

          {isAssistente && (
            <HoverTooltip label={focalPointsTabLabel} align="left">
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === 'pontos_focais'}
                aria-label={focalPointsTabLabel}
                onClick={() => onChangeTab('pontos_focais')}
                className={tabClass(effectiveTab === 'pontos_focais')}
              >
                <Users className="w-4 h-4" aria-hidden="true" />
              </button>
            </HoverTooltip>
          )}
        </div>

        {(showOverview || isGestor || canManageLists) && (
          <div className="flex items-center gap-1.5 shrink-0 py-1.5">
            {showOverview && (
              <HoverTooltip label="Status Report" align="right">
                <button
                  type="button"
                  data-testid="open-status-report-btn"
                  onClick={() => setIsStatusReportOpen(true)}
                  aria-label={`Status Report de ${project.name}`}
                  className="h-7 w-7 inline-flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[4px] shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#60A5FA]"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </HoverTooltip>
            )}
            {isGestor && onOpenEditProject && (
              <HoverTooltip label="Editar Projeto" align="right">
                <button
                  type="button"
                  onClick={() => onOpenEditProject(project.id)}
                  aria-label={`Editar projeto ${project.name}`}
                  className="h-7 w-7 inline-flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[4px] shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#60A5FA]"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </HoverTooltip>
            )}
            {isGestor && onOpenDeleteProject && (
              <HoverTooltip label="Excluir Projeto" align="right">
                <button
                  type="button"
                  onClick={() => onOpenDeleteProject(project.id)}
                  aria-label={`Excluir projeto ${project.name}`}
                  className="h-7 w-7 inline-flex items-center justify-center border border-[#FECACA] dark:border-[#B91C1C]/50 bg-[#FEF2F2] dark:bg-[#450A0A]/55 text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/50 rounded-[4px] shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] dark:focus-visible:ring-[#F87171]"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </HoverTooltip>
            )}
            {canManageLists && (
              <HoverTooltip label="Nova Lista" align="right">
                <button
                  type="button"
                  onClick={() => onOpenCreateList(project.id)}
                  aria-label="Nova Lista"
                  className="h-7 w-7 inline-flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[4px] shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#60A5FA]"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </HoverTooltip>
            )}
          </div>
        )}
      </div>

      {templateSavedNotice && (
        <div
          role="status"
          data-testid="list-saved-as-template-notice"
          className="mx-4 sm:mx-5 mt-3 px-4 py-2.5 bg-[#F0FDF4] dark:bg-[#052E16]/55 border border-[#BBF7D0] dark:border-[#15803D]/50 text-[#15803D] dark:text-[#86EFAC] text-[12px] font-medium rounded-[2px] flex flex-wrap items-center justify-between gap-2 shrink-0"
        >
          <span>{templateSavedNotice}</span>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenTemplatesLibrary && (
              <button
                type="button"
                onClick={onOpenTemplatesLibrary}
                className="px-2.5 py-1 text-[11px] font-semibold bg-[#15803D] text-white hover:bg-[#166534] rounded-[2px] cursor-pointer"
              >
                Abrir Biblioteca de Modelos
              </button>
            )}
            <button
              type="button"
              onClick={() => setTemplateSavedNotice(null)}
              className="text-[11px] underline cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Conteúdo da Aba */}
      <div className="flex-1 w-full flex flex-col overflow-y-auto min-h-0">
        {effectiveTab !== 'planejamento' && showFullPlanning && reportReminder.shouldRemind && (
          <div
            role="status"
            data-testid="project-report-reminder-banner"
            className={`mx-4 sm:mx-5 mt-3 px-4 py-3 border-2 rounded-[4px] flex flex-wrap items-center justify-between gap-3 ${
              reportReminder.isOverdue
                ? 'bg-[#FEF2F2] dark:bg-[#450A0A]/55 border-[#DC2626] text-[#7F1D1D] dark:text-[#FECACA]'
                : 'bg-[#FFFBEB] dark:bg-[#451A03]/50 border-[#D97706] text-[#78350F] dark:text-[#FDE68A]'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <Bell
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  reportReminder.isOverdue ? 'text-[#DC2626] dark:text-[#F87171]' : 'text-[#D97706] dark:text-[#FBBF24]'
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
                className="px-2.5 py-1.5 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
              >
                Ir para Planejamento
              </button>
              {allowEditPlanning && onMarkReportSent && (
                <button
                  type="button"
                  onClick={() => onMarkReportSent(project.id)}
                  className="px-3 py-1.5 text-[11px] font-semibold bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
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
          <div className="flex-1 w-full flex flex-col min-h-0">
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
              items={roleVisibleProjectItems}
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

            {/* Barra compartilhada: Filtro de Lista (+ ações compactas fora do modo Lista) */}
            {(projectLists.length > 1 ||
              listViewMode !== 'lista' ||
              projectLists.length === 0) && (
              <div className="px-4 sm:px-5 pt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {projectLists.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => onSelectList(null)}
                        className={`px-2.5 py-1 text-[11px] font-medium border rounded-[2px] whitespace-nowrap cursor-pointer ${
                          selectedListId === null
                            ? 'bg-[#18191C] dark:bg-[#2563EB] text-white border-[#18191C] dark:border-[#2563EB]'
                            : 'bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8] border-[#D1D5DB] dark:border-[#303847] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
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
                              ? 'bg-[#18191C] dark:bg-[#2563EB] text-white border-[#18191C] dark:border-[#2563EB]'
                              : 'bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8] border-[#D1D5DB] dark:border-[#303847] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
                          }`}
                        >
                          {l.name}
                        </button>
                      ))}
                    </>
                  )}
                </div>

                {(listViewMode !== 'lista' || projectLists.length === 0) && (
                  <div className="flex items-center gap-1.5 shrink-0">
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
                        className="h-7 w-7 inline-flex items-center justify-center bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F9FAFB] dark:hover:bg-[#202632] disabled:opacity-50 disabled:cursor-not-allowed border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] transition-colors cursor-pointer shrink-0"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <ViewModeMenuButton
                      mode={listViewMode}
                      onChange={onChangeListViewMode}
                      testId="project-view-mode-trigger"
                    />
                  </div>
                )}
              </div>
            )}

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
                  onOpenDeleteList={onOpenDeleteList}
                  onDeleteItem={onDeleteItem}
                  onMoveWorkItem={onMoveWorkItem}
                  selectedItemIds={visibleSelectedIds}
                  onToggleSelectItem={handleToggleSelectItem}
                  onToggleSelectListItems={handleToggleSelectListItems}
                  listViewMode={listViewMode}
                  onChangeListViewMode={onChangeListViewMode}
                  onExportTasksPDF={
                    currentUser.role !== 'visualizador' ? handleExportTasksPDF : undefined
                  }
                  onSaveListAsTemplate={
                    canSaveTemplate ? (list) => setTemplateSourceList(list) : undefined
                  }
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

      {isStatusReportOpen && showOverview && (
        <ExecutiveStatusReportModal
          project={project}
          teamName={team?.name ?? 'Equipe'}
          lists={projectLists}
          projectItems={roleVisibleProjectItems}
          allItems={allItems}
          progressMap={progressMap}
          usersById={usersById}
          planning={planning}
          governance={scheduleGovernance}
          authorName={currentUser.name}
          referenceDateISO={referenceDateISO}
          onClose={() => setIsStatusReportOpen(false)}
        />
      )}

      {templateSourceList && canSaveTemplate && onSaveListAsTemplate && (
        <SaveListAsTemplateModal
          project={project}
          teamName={team?.name ?? 'Operações'}
          list={templateSourceList}
          listItems={projectItems.filter((item) => item.listId === templateSourceList.id)}
          referenceDateISO={referenceDateISO}
          onClose={() => setTemplateSourceList(null)}
          onSave={(draft) => {
            onSaveListAsTemplate(draft);
            setTemplateSourceList(null);
            setTemplateSavedNotice(
              `Modelo "${draft.name}" salvo na Biblioteca de Modelos (${draft.items.length} itens).`
            );
          }}
        />
      )}
    </div>
  );
}
