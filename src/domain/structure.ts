import type {
  ActivityEntry,
  Project,
  ProjectPlanning,
  ProjectScheduleGovernance,
  TaskList,
  Team,
  User,
  WorkItem,
} from '../types/pm';

export function updateTeamRecord(params: {
  teams: Team[];
  teamId: string;
  name: string;
  code?: string;
  color: string;
  memberIds: string[];
  validUserIds: Set<string>;
}): { nextTeams: Team[]; updatedTeam: Team | null } {
  const cleanName = params.name.trim().slice(0, 120);
  if (!cleanName) {
    return { nextTeams: params.teams, updatedTeam: null };
  }

  const target = params.teams.find((t) => t.id === params.teamId);
  if (!target) {
    return { nextTeams: params.teams, updatedTeam: null };
  }

  const cleanCodeRaw = (params.code ?? '').trim().toUpperCase().slice(0, 4);
  const resolvedCode = cleanCodeRaw || cleanName.charAt(0).toUpperCase() || target.code || 'E';
  const cleanMemberIds = Array.from(
    new Set(params.memberIds.filter((id) => params.validUserIds.has(id)))
  );

  const updatedTeam: Team = {
    ...target,
    name: cleanName,
    code: resolvedCode,
    color: params.color || target.color,
    memberIds: cleanMemberIds,
  };

  return {
    nextTeams: params.teams.map((t) => (t.id === params.teamId ? updatedTeam : t)),
    updatedTeam,
  };
}

export function updateProjectRecord(params: {
  projects: Project[];
  projectId: string;
  teamId: string;
  name: string;
  description: string;
  memberIds: string[];
  responsibleOperatorIds?: string[];
  validTeamIds: Set<string>;
  validUserIds: Set<string>;
  usersById?: Record<string, User>;
}): { nextProjects: Project[]; updatedProject: Project | null } {
  const cleanName = params.name.trim().slice(0, 160);
  if (!cleanName || !params.validTeamIds.has(params.teamId)) {
    return { nextProjects: params.projects, updatedProject: null };
  }

  const target = params.projects.find((p) => p.id === params.projectId);
  if (!target) {
    return { nextProjects: params.projects, updatedProject: null };
  }

  const cleanMemberIds = Array.from(
    new Set(params.memberIds.filter((id) => params.validUserIds.has(id)))
  );
  const memberIdSet = new Set(cleanMemberIds);
  const sourceResponsible = params.responsibleOperatorIds ?? target.responsibleOperatorIds ?? [];
  const cleanResponsibleIds = Array.from(
    new Set(
      sourceResponsible.filter((id) => {
        if (!memberIdSet.has(id)) return false;
        if (params.usersById) {
          const u = params.usersById[id];
          return Boolean(u && u.role === 'operador' && u.status !== 'inativo');
        }
        return true;
      })
    )
  );

  const updatedProject: Project = {
    ...target,
    teamId: params.teamId,
    name: cleanName,
    description: params.description.trim().slice(0, 1000),
    memberIds: cleanMemberIds,
    responsibleOperatorIds: cleanResponsibleIds,
  };

  return {
    nextProjects: params.projects.map((p) => (p.id === params.projectId ? updatedProject : p)),
    updatedProject,
  };
}

export function removeProjectCascadeFromState(params: {
  projectId: string;
  projects: Project[];
  lists: TaskList[];
  items: WorkItem[];
  plannings: Record<string, ProjectPlanning>;
  governances: Record<string, ProjectScheduleGovernance>;
  snapshots: Record<string, WorkItem[]>;
  activities: ActivityEntry[];
}): {
  deletedProject: Project | null;
  nextProjects: Project[];
  nextLists: TaskList[];
  nextItems: WorkItem[];
  nextPlannings: Record<string, ProjectPlanning>;
  nextGovernances: Record<string, ProjectScheduleGovernance>;
  nextSnapshots: Record<string, WorkItem[]>;
  nextActivities: ActivityEntry[];
  deletedListIds: string[];
  deletedItemIds: string[];
  deletedActivityIds: string[];
  nextSelectedProjectId: string;
} {
  const deletedProject = params.projects.find((p) => p.id === params.projectId) ?? null;
  if (!deletedProject) {
    return {
      deletedProject: null,
      nextProjects: params.projects,
      nextLists: params.lists,
      nextItems: params.items,
      nextPlannings: params.plannings,
      nextGovernances: params.governances,
      nextSnapshots: params.snapshots,
      nextActivities: params.activities,
      deletedListIds: [],
      deletedItemIds: [],
      deletedActivityIds: [],
      nextSelectedProjectId: params.projects[0]?.id ?? '',
    };
  }

  const deletedListIds = params.lists
    .filter((l) => l.projectId === params.projectId)
    .map((l) => l.id);
  const deletedListIdSet = new Set(deletedListIds);

  const deletedItemIds = params.items
    .filter((i) => i.projectId === params.projectId || deletedListIdSet.has(i.listId))
    .map((i) => i.id);
  const deletedItemIdSet = new Set(deletedItemIds);

  const deletedActivityIds = params.activities
    .filter(
      (a) =>
        a.projectId === params.projectId ||
        (a.itemId !== undefined && deletedItemIdSet.has(a.itemId))
    )
    .map((a) => a.id);
  const deletedActivityIdSet = new Set(deletedActivityIds);

  const nextProjects = params.projects.filter((p) => p.id !== params.projectId);
  const nextLists = params.lists.filter((l) => l.projectId !== params.projectId);
  const nextItems = params.items.filter((i) => !deletedItemIdSet.has(i.id));
  const nextActivities = params.activities.filter((a) => !deletedActivityIdSet.has(a.id));

  const nextPlannings = { ...params.plannings };
  delete nextPlannings[params.projectId];

  const nextGovernances = { ...params.governances };
  delete nextGovernances[params.projectId];

  const nextSnapshots = { ...params.snapshots };
  delete nextSnapshots[params.projectId];

  const sameTeamProject = nextProjects.find((p) => p.teamId === deletedProject.teamId);
  const nextSelectedProjectId = sameTeamProject?.id ?? nextProjects[0]?.id ?? '';

  return {
    deletedProject,
    nextProjects,
    nextLists,
    nextItems,
    nextPlannings,
    nextGovernances,
    nextSnapshots,
    nextActivities,
    deletedListIds,
    deletedItemIds,
    deletedActivityIds,
    nextSelectedProjectId,
  };
}
