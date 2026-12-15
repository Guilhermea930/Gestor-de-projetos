import type {
  ComputedProgress,
  FilterState,
  ItemStatus,
  ItemType,
  Project,
  ScopeMode,
  TaskList,
  Team,
  User,
  WorkItem,
} from '../types/pm';
import { ITEM_TYPE_LABEL, PRIORITY_LABEL, STATUS_LABEL } from '../utils/format';
import { getDependencySummary } from './dependencies';
import { buildTreeMaps, computeCollectionProgress } from './hierarchy';
import { formatBRDate } from './reports';
import { getEffectiveItemStatus } from './views';
import { formatAllocatedToFilterLabel } from './breakdownAllocation';

export interface ProjectTaskHierarchyExportRow {
  item: WorkItem;
  depth: number;
  hasChildren: boolean;
  itemType: ItemType;
  itemTypeLabel: string;
  parentContextName: string | null;
  assigneeName: string;
  status: ItemStatus;
  statusLabel: string;
  priorityLabel: string;
  dueDateLabel: string;
  progressPercent: number;
  isCompleted: boolean;
  isBlocked: boolean;
}

export interface ProjectListExportGroup {
  list: TaskList;
  progressPercent: number;
  totalItems: number;
  completedItems: number;
  rows: ProjectTaskHierarchyExportRow[];
}

export interface ProjectTasksExportData {
  project: Project;
  teamName: string;
  authorName: string;
  referenceDateISO: string;
  generatedAtLabel: string;
  scopeLabel: string;
  selectedListLabel: string;
  activeFilterSummary: string;
  totalItems: number;
  countsByType: Record<ItemType, number>;
  lists: ProjectListExportGroup[];
}

export function buildProjectTasksExportData(params: {
  project: Project;
  team?: Team;
  lists: TaskList[];
  selectedListId: string | null;
  visibleItems: WorkItem[];
  allItems: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  usersById: Record<string, User>;
  currentUser: User;
  scope: ScopeMode;
  filters: FilterState;
  referenceDateISO: string;
}): ProjectTasksExportData {
  const {
    project,
    team,
    lists,
    selectedListId,
    visibleItems,
    allItems,
    progressMap,
    usersById,
    currentUser,
    scope,
    filters,
    referenceDateISO,
  } = params;

  const projectLists = lists
    .filter((l) => l.projectId === project.id)
    .sort((a, b) => a.order - b.order);

  const displayedLists = selectedListId
    ? projectLists.filter((l) => l.id === selectedListId)
    : projectLists;

  const { itemsById: allById } = buildTreeMaps(allItems);

  const countsByType: Record<ItemType, number> = {
    etapa: 0,
    tarefa: 0,
    marco: 0,
  };
  let totalItems = 0;

  const listGroups: ProjectListExportGroup[] = displayedLists.map((list) => {
    const listItems = visibleItems.filter((i) => i.listId === list.id);
    const visibleIds = new Set(listItems.map((i) => i.id));
    const { childrenMap } = buildTreeMaps(listItems);

    const roots = listItems
      .filter((i) => !i.parentId || !visibleIds.has(i.parentId))
      .sort((a, b) => a.order - b.order);

    const listProgress = computeCollectionProgress(
      allItems.filter((i) => i.listId === list.id && visibleIds.has(i.id)),
      allItems
    );

    const rows: ProjectTaskHierarchyExportRow[] = [];
    const visited = new Set<string>();

    const visit = (item: WorkItem, depth: number) => {
      if (visited.has(item.id)) return;
      visited.add(item.id);

      const children = childrenMap[item.id] ?? [];
      const prog = progressMap[item.id] ?? {
        percent: item.completed ? 100 : 0,
        completedUnits: item.completed ? 1 : 0,
        totalUnits: 1,
        isCompleted: item.completed,
      };
      const effectiveStatus: ItemStatus = getEffectiveItemStatus(item, prog);
      const depSummary = getDependencySummary(item.id, allItems, allById, progressMap);
      const parentContextName =
        item.parentId && !visibleIds.has(item.parentId)
          ? allById[item.parentId]?.name ?? null
          : null;

      countsByType[item.itemType] += 1;
      totalItems += 1;

      rows.push({
        item,
        depth,
        hasChildren: children.length > 0,
        itemType: item.itemType,
        itemTypeLabel: ITEM_TYPE_LABEL[item.itemType],
        parentContextName,
        assigneeName: item.assigneeId
          ? usersById[item.assigneeId]?.name ?? 'Sem responsável'
          : 'Sem responsável',
        status: effectiveStatus,
        statusLabel: STATUS_LABEL[effectiveStatus],
        priorityLabel: PRIORITY_LABEL[item.priority],
        dueDateLabel: formatBRDate(item.dueDate),
        progressPercent: prog.percent,
        isCompleted: prog.isCompleted,
        isBlocked: depSummary.isBlocked,
      });

      for (const child of children) {
        visit(child, depth + 1);
      }
    };

    for (const root of roots) {
      visit(root, 0);
    }

    const completedItems = rows.filter((r) => r.isCompleted).length;

    return {
      list,
      progressPercent: listProgress.percent,
      totalItems: rows.length,
      completedItems,
      rows,
    };
  });

  const selectedListObj = selectedListId
    ? projectLists.find((l) => l.id === selectedListId)
    : null;

  const filterTags: string[] = [];
  if (filters.assigneeId === 'unassigned') {
    filterTags.push('Responsável: Sem responsável');
  } else if (filters.assigneeId !== 'all') {
    filterTags.push(`Responsável: ${usersById[filters.assigneeId]?.name ?? filters.assigneeId}`);
  }
  const allocatedLabel = formatAllocatedToFilterLabel(filters.allocatedTo, usersById, allItems);
  if (allocatedLabel) {
    filterTags.push(`Alocado com: ${allocatedLabel}`);
  }
  if (filters.dueFilter !== 'all') {
    const dueLabels: Record<string, string> = {
      overdue: 'Em atraso',
      today: 'Vence hoje',
      '7d': 'Menos de 7 dias',
      '15d': 'Menos de 15 dias',
      '30d': 'Menos de 30 dias',
      'no-date': 'Sem prazo',
    };
    filterTags.push(`Prazo: ${dueLabels[filters.dueFilter] ?? filters.dueFilter}`);
  }
  if (filters.statusFilter && filters.statusFilter !== 'not_closed') {
    const statusLabels: Record<string, string> = {
      all: 'Todos os status',
      pendente: 'Pendentes',
      em_andamento: 'Em andamento',
      revisao: 'Em revisão',
      concluido: 'Concluídas',
      encerrado: 'Encerradas',
    };
    filterTags.push(`Status: ${statusLabels[filters.statusFilter] ?? filters.statusFilter}`);
  }
  if (filters.search.trim()) {
    filterTags.push(`Busca: "${filters.search.trim()}"`);
  }

  return {
    project,
    teamName: team?.name ?? 'Equipe',
    authorName: currentUser.name,
    referenceDateISO,
    generatedAtLabel: formatBRDate(referenceDateISO),
    scopeLabel:
      currentUser.role === 'assistente' || scope === 'minhas_tarefas'
        ? 'Minhas tarefas'
        : scope === 'meus_projetos'
          ? 'Meus projetos'
          : 'Projetos associados',
    selectedListLabel: selectedListObj
      ? selectedListObj.name
      : `Todas as listas (${displayedLists.length})`,
    activeFilterSummary: filterTags.length > 0 ? filterTags.join(' · ') : 'Sem filtros adicionais',
    totalItems,
    countsByType,
    lists: listGroups,
  };
}
