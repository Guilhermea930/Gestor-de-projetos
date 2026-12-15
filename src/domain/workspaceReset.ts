import type {
  ActivityEntry,
  DailyDigestConfig,
  DailyDigestDispatchLog,
  FilterState,
  ListTemplate,
  PersonalDemand,
  Project,
  ProjectPlanning,
  ProjectScheduleGovernance,
  TaskList,
  Team,
  UserNotification,
  WorkItem,
} from '../types/pm';

export interface EmptyTenantWorkspaceState {
  teams: Team[];
  projects: Project[];
  lists: TaskList[];
  items: WorkItem[];
  templates: ListTemplate[];
  plannings: Record<string, ProjectPlanning>;
  scheduleGovernances: Record<string, ProjectScheduleGovernance>;
  scheduleSnapshots: Record<string, WorkItem[]>;
  sessionInsertedIds: Record<string, boolean>;
  projectActivity: ActivityEntry[];
  digestConfigs: Record<string, DailyDigestConfig>;
  digestLogs: DailyDigestDispatchLog[];
  personalDemands: PersonalDemand[];
  notifications: UserNotification[];
  selectedTeamId: string;
  selectedProjectId: string;
  selectedListId: string | null;
  drawerItemId: string | null;
  filters: FilterState;
  syncError: string | null;
  membershipConsistencyWarning: string | null;
}

export function createEmptyTenantWorkspaceState(): EmptyTenantWorkspaceState {
  return {
    teams: [],
    projects: [],
    lists: [],
    items: [],
    templates: [],
    plannings: {},
    scheduleGovernances: {},
    scheduleSnapshots: {},
    sessionInsertedIds: {},
    projectActivity: [],
    digestConfigs: {},
    digestLogs: [],
    personalDemands: [],
    notifications: [],
    selectedTeamId: '',
    selectedProjectId: '',
    selectedListId: null,
    drawerItemId: null,
    filters: {
      teamId: 'all',
      projectId: 'all',
      assigneeId: 'all',
      allocatedTo: 'all',
      dueFilter: 'all',
      statusFilter: 'not_closed',
      search: '',
      globalSearch: false,
    },
    syncError: null,
    membershipConsistencyWarning: null,
  };
}

export interface TenantSubscriptionSession {
  token: number;
  tenantId: string | null;
  isCurrent: () => boolean;
  invalidate: () => void;
}

export interface TenantSubscriptionCoordinator {
  beginSession: (tenantId: string | null, onBeforeSubscribeReset: () => void) => TenantSubscriptionSession;
  getCurrentTenantId: () => string | null;
  isTenantActive: (tenantId: string) => boolean;
}

export function createTenantSubscriptionCoordinator(): TenantSubscriptionCoordinator {
  let latestToken = 0;
  let currentTenantId: string | null = null;

  const beginSession = (
    tenantId: string | null,
    onBeforeSubscribeReset: () => void
  ): TenantSubscriptionSession => {
    latestToken += 1;
    const sessionToken = latestToken;
    currentTenantId = tenantId;

    // Clear residual state from the previous tenant synchronously before starting the new subscription.
    onBeforeSubscribeReset();

    let disposed = false;
    return {
      token: sessionToken,
      tenantId,
      isCurrent: () => !disposed && latestToken === sessionToken && currentTenantId === tenantId,
      invalidate: () => {
        disposed = true;
        if (latestToken === sessionToken) {
          currentTenantId = null;
        }
      },
    };
  };

  return {
    beginSession,
    getCurrentTenantId: () => currentTenantId,
    isTenantActive: (tenantId: string) => currentTenantId === tenantId,
  };
}
