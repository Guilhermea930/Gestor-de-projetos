import type {
  Project,
  TaskList,
  Team,
  User,
  WorkItem,
  WorkItemImpediment,
} from '../types/pm';
import {
  normalizeExternalAllocationKey,
  type BreakdownAllocationValue,
} from './breakdownAllocation';
import { isProjectVisibleToUser } from './permissions';

export interface ResolvedImpedimentParty {
  type: 'none' | 'internal' | 'external';
  label: string;
  shortLabel: string;
  userId: string | null;
  externalName: string | null;
  user: User | null;
}

export type ImpedimentStatusFilter = 'all' | 'open' | 'resolved';

export interface ImpedimentPanelFilters {
  partyFilter: string; // 'all' | 'none' | 'external_any' | 'internal:<userId>' | 'external:<normalizedName>'
  teamId: string; // 'all' | teamId
  projectId: string; // 'all' | projectId
  status: ImpedimentStatusFilter;
  search: string;
}

export const DEFAULT_IMPEDIMENT_PANEL_FILTERS: ImpedimentPanelFilters = {
  partyFilter: 'all',
  teamId: 'all',
  projectId: 'all',
  status: 'all',
  search: '',
};

export interface FlattenedImpedimentRow {
  impediment: WorkItemImpediment;
  item: WorkItem;
  project: Project;
  team?: Team;
  list?: TaskList;
  party: ResolvedImpedimentParty;
}

export function resolveImpedimentParty(
  impediment: Pick<WorkItemImpediment, 'partyType' | 'partyUserId' | 'partyExternalName'>,
  usersById: Record<string, User>
): ResolvedImpedimentParty {
  if (impediment.partyType === 'internal' && impediment.partyUserId) {
    const user = usersById[impediment.partyUserId] ?? null;
    const label = user ? user.name : 'Usuário interno';
    return {
      type: 'internal',
      label,
      shortLabel: user ? user.name.split(' ')[0] : 'Interno',
      userId: impediment.partyUserId,
      externalName: null,
      user,
    };
  }
  const extName = impediment.partyExternalName?.trim() ?? '';
  if (impediment.partyType === 'external' && extName) {
    return {
      type: 'external',
      label: extName,
      shortLabel: extName,
      userId: null,
      externalName: extName,
      user: null,
    };
  }
  return {
    type: 'none',
    label: 'Ninguém',
    shortLabel: 'Ninguém',
    userId: null,
    externalName: null,
    user: null,
  };
}

export function impedimentToAllocationValue(
  impediment: Pick<WorkItemImpediment, 'partyType' | 'partyUserId' | 'partyExternalName'>
): BreakdownAllocationValue {
  if (impediment.partyType === 'internal' && impediment.partyUserId) {
    return {
      allocatedType: 'internal',
      allocatedUserId: impediment.partyUserId,
      allocatedExternalName: null,
    };
  }
  if (impediment.partyType === 'external' && impediment.partyExternalName?.trim()) {
    return {
      allocatedType: 'external',
      allocatedUserId: null,
      allocatedExternalName: impediment.partyExternalName.trim(),
    };
  }
  return {
    allocatedType: null,
    allocatedUserId: null,
    allocatedExternalName: null,
  };
}

export function applyImpedimentParty(
  impediment: WorkItemImpediment,
  value: BreakdownAllocationValue
): WorkItemImpediment {
  const next: WorkItemImpediment = { ...impediment };
  delete next.partyType;
  delete next.partyUserId;
  delete next.partyExternalName;

  if (value.allocatedType === 'internal' && value.allocatedUserId) {
    next.partyType = 'internal';
    next.partyUserId = value.allocatedUserId;
  } else if (value.allocatedType === 'external' && value.allocatedExternalName?.trim()) {
    next.partyType = 'external';
    next.partyExternalName = value.allocatedExternalName.trim().slice(0, 120);
  }
  return next;
}

export function getOpenImpedimentsCount(item: Pick<WorkItem, 'impediments'>): number {
  const list = item.impediments ?? [];
  let count = 0;
  for (const imp of list) {
    if (!imp.resolved) count += 1;
  }
  return count;
}

export function hasOpenImpediments(item: Pick<WorkItem, 'impediments'>): boolean {
  return getOpenImpedimentsCount(item) > 0;
}

export function getImpedimentTooltipSummary(item: Pick<WorkItem, 'impediments'>): string {
  const open = (item.impediments ?? []).filter((imp) => !imp.resolved);
  if (open.length === 0) return '';
  if (open.length === 1) {
    return `1 entrave em aberto: ${open[0].description}`;
  }
  return `${open.length} entraves em aberto (${open[0].description})`;
}

export function matchesImpedimentPartyFilter(
  impediment: Pick<WorkItemImpediment, 'partyType' | 'partyUserId' | 'partyExternalName'>,
  filterValue: string | undefined
): boolean {
  if (!filterValue || filterValue === 'all') return true;
  if (filterValue === 'none') {
    return !impediment.partyType;
  }
  if (filterValue === 'external_any') {
    return impediment.partyType === 'external' && Boolean(impediment.partyExternalName?.trim());
  }
  if (filterValue.startsWith('internal:')) {
    const uid = filterValue.slice('internal:'.length);
    return impediment.partyType === 'internal' && impediment.partyUserId === uid;
  }
  if (filterValue.startsWith('external:')) {
    const targetKey = filterValue.slice('external:'.length);
    return (
      impediment.partyType === 'external' &&
      Boolean(impediment.partyExternalName?.trim()) &&
      normalizeExternalAllocationKey(impediment.partyExternalName ?? '') === targetKey
    );
  }
  return true;
}

export function collectDistinctImpedimentExternalParties(
  rows: ReadonlyArray<Pick<FlattenedImpedimentRow, 'impediment'>>
): { key: string; label: string }[] {
  const byKey = new Map<string, string>();
  for (const row of rows) {
    if (row.impediment.partyType === 'external' && row.impediment.partyExternalName?.trim()) {
      const label = row.impediment.partyExternalName.trim();
      const key = normalizeExternalAllocationKey(label);
      if (key && !byKey.has(key)) {
        byKey.set(key, label);
      }
    }
  }
  return Array.from(byKey.entries())
    .map(([key, label]) => ({ key, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
}

export function collectScopedImpediments(params: {
  items: WorkItem[];
  projectsById: Record<string, Project>;
  teamsById: Record<string, Team>;
  listsById: Record<string, TaskList>;
  usersById: Record<string, User>;
  currentUser: User;
}): FlattenedImpedimentRow[] {
  const { items, projectsById, teamsById, listsById, usersById, currentUser } = params;
  if (currentUser.role === 'visualizador' || currentUser.role === 'assistente') {
    return [];
  }

  const rows: FlattenedImpedimentRow[] = [];
  for (const item of items) {
    const impediments = item.impediments ?? [];
    if (impediments.length === 0) continue;
    const project = projectsById[item.projectId];
    if (!project) continue;
    if (currentUser.role === 'operador' && !isProjectVisibleToUser(project, currentUser)) {
      continue;
    }
    if (
      currentUser.role === 'gestor' &&
      currentUser.tenantId &&
      project.tenantId !== currentUser.tenantId
    ) {
      continue;
    }

    const team = teamsById[project.teamId];
    const list = listsById[item.listId];
    for (const impediment of impediments) {
      rows.push({
        impediment,
        item,
        project,
        team,
        list,
        party: resolveImpedimentParty(impediment, usersById),
      });
    }
  }

  // Em aberto primeiro, depois mais recentes
  rows.sort((a, b) => {
    if (a.impediment.resolved !== b.impediment.resolved) {
      return a.impediment.resolved ? 1 : -1;
    }
    return (b.impediment.createdAt ?? '').localeCompare(a.impediment.createdAt ?? '');
  });

  return rows;
}

export function filterImpedimentRows(
  rows: FlattenedImpedimentRow[],
  filters: ImpedimentPanelFilters
): FlattenedImpedimentRow[] {
  const q = filters.search.trim().toLowerCase();
  return rows.filter((row) => {
    if (filters.teamId !== 'all' && row.project.teamId !== filters.teamId) {
      return false;
    }
    if (filters.projectId !== 'all' && row.project.id !== filters.projectId) {
      return false;
    }
    if (filters.status === 'open' && row.impediment.resolved) {
      return false;
    }
    if (filters.status === 'resolved' && !row.impediment.resolved) {
      return false;
    }
    if (!matchesImpedimentPartyFilter(row.impediment, filters.partyFilter)) {
      return false;
    }
    if (q) {
      const hay = [
        row.impediment.description,
        row.item.name,
        row.project.name,
        row.team?.name ?? '',
        row.list?.name ?? '',
        row.party.label,
        row.impediment.createdByName,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
