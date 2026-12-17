import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckSquare,
  Clock,
  FolderKanban,
  LayoutTemplate,
  ListChecks,
  LogOut,
  Mail,
  Menu,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ActivityEntry,
  DailyDigestConfig,
  DailyDigestDispatchLog,
  DependencyType,
  EffortConfig,
  FilterState,
  ItemStatus,
  ItemType,
  ListTemplate,
  ListType,
  ListViewMode,
  PersonalDemand,
  Priority,
  Project,
  ProjectPlanning,
  ProjectScheduleGovernance,
  ProjectTab,
  Role,
  ScopeMode,
  TaskList,
  Team,
  TeamTab,
  Tenant,
  User,
  UserNotification,
  WorkDependency,
  WorkItem,
  WorkItemComment,
} from './types/pm';
import {
  addBlockingLink,
  cleanDependenciesOnDelete,
  getDependencySummary,
  normalizeItemDependencies,
  removeBlockingLink,
} from './domain/dependencies';
import {
  computeAllProgress,
  computeBreakdownWeightSummary,
  filterWorkItems,
  buildEqualWeightBreakdownItems,
  getChecklistCompletionBlock,
  moveWorkItemInList,
  reconcileAncestorCompletion,
  reconcileChecklistMutation,
  resolveBreakdownCompletionTransition,
  resolveOpenImpedimentsOnItem,
  toggleWorkItemCompletion,
  type MovePosition,
} from './domain/hierarchy';
import { hasUserRunningTimer } from './domain/timeTracking';
import {
  getMissingEffortItemsForUser,
  isValidEffortSize,
  normalizeEffortConfig,
} from './domain/effortAllocation';
import {
  applyBulkDelete,
  applyBulkMoveToList,
  applyBulkStatusChange,
} from './domain/bulkActions';
import {
  computeMonthlyReportReminderState,
  createEmptyPlanning,
} from './domain/planning';
import {
  ROLE_METADATA,
  canAccessImpedimentsPanel,
  canAddComment,
  canAddManualHistory,
  canAssumeItem,
  canBeAssignedToTask,
  canCreateItems,
  canCreateItemsInList,
  canArchiveProjectLists,
  canDeleteItems,
  canDeleteProjectLists,
  canDeleteTemplates,
  canEditBreakdown,
  canEditOperationalFields,
  canEditPlanning,
  canEditScheduleStructure,
  canInviteUsers,
  canManageDependencies,
  canManageProjectLists,
  canManageScheduleLifecycle,
  canManageStructure,
  canManageTemplates,
  canManageTenants,
  canReassignTask,
  canToggleCompletion,
  canUploadAttachment,
  getAllowedItemTypesForList,
  getListType,
  getMentionedItemsForUser,
  isListVersioned,
  isProjectVisibleToUser,
} from './domain/permissions';
import {
  collectWorkItemMentions,
  isUserMentionedInItem,
} from './domain/mentions';
import {
  buildAssignmentNotification,
  buildMentionNotifications,
  countUnreadNotifications,
  filterNotificationsByTab,
  isNotificationForUser,
  type NotificationTab,
} from './domain/notifications';
import { canMutateTenantProject } from './domain/security';
import {
  cancelScheduleModification,
  cloneProjectItemsSnapshot,
  createInitialScheduleGovernance,
  finalizeScheduleGovernance,
  restoreProjectItemsFromSnapshot,
  saveModifiedSchedule,
  startScheduleModification,
} from './domain/scheduleGovernance';
import {
  canChangeTenantUserRole,
  canChangeTenantUserStatus,
  canChangeTenantUserTitle,
  createTenantWithGestor,
  inviteUserToTenant,
  isTenantActive,
} from './domain/tenants';
import {
  removeListCascadeFromState,
  removeProjectCascadeFromState,
  updateProjectRecord,
  updateTeamRecord,
} from './domain/structure';
import { buildUpdatedTemplateRecord } from './domain/templates';
import {
  RECURRENCE_SHORT_LABEL,
  buildNextRecurringWorkItem,
  canItemTypeUseRecurrence,
  canListUseRecurrence,
  shouldSpawnNextRecurringItem,
} from './domain/recurrence';
import { buildWorkItemsFromSpreadsheetImport } from './domain/spreadsheetImport';
import { addDaysISO, nowTimestamp } from './utils/format';
import { LeftRail, type MainSection } from './components/LeftRail';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { ProjectView } from './components/ProjectView';
import { TeamView } from './components/TeamView';
import {
  ConsolidatedTasksView,
  type ConsolidatedTasksTab,
} from './components/ConsolidatedTasksView';
import { FilterToolbar } from './components/FilterToolbar';
import { TeamsView } from './components/TeamsView';
import { TemplatesLibrary } from './components/TemplatesLibrary';
import { ActionDrawer } from './components/ActionDrawer';
import { NotificationsPanel } from './components/NotificationsPanel';
import { CreateModals, type ModalState } from './components/CreateModals';
import { SuperAdminTenantsView } from './components/SuperAdminTenantsView';
import { TenantUsersView, type InviteActionOutcome } from './components/TenantUsersView';
import { DailyDigestModal } from './components/DailyDigestModal';
import { PersonalDemandsView } from './components/PersonalDemandsView';
import { ImpedimentsPanelView } from './components/ImpedimentsPanelView';
import { MissingEffortReminderModal } from './components/MissingEffortReminderModal';
import { UserManualView } from './components/UserManualView';
import {
  InviteAccountMismatchScreen,
  PendingInviteScreen,
  SignInScreen,
  SuspendedAccessScreen,
  VerifyEmailScreen,
} from './components/AuthGate';
import { useFirebase } from './firebase/FirebaseContext';
import {
  bootstrapWorkspaceForUser,
  claimAutomaticDigestDispatchInFirestore,
  createActivityInFirestore,
  createDailyDigestLogInFirestore,
  createNotificationsBatchInFirestore,
  createPersonalDemandInFirestore,
  createProfileAndInviteInFirestore,
  createProjectWithDefaultsInFirestore,
  createTaskListInFirestore,
  createTeamInFirestore,
  createTemplateInFirestore,
  createTenantInFirestore,
  createWorkItemInFirestore,
  createWorkItemsBatchInFirestore,
  deleteNotificationInFirestore,
  deletePersonalDemandInFirestore,
  deleteTemplateInFirestore,
  deleteTenantCascadeInFirestore,
  deleteProjectCascadeInFirestore,
  deleteTaskListCascadeInFirestore,
  deleteWorkItemsBatchInFirestore,
  ensureOwnTenantMembership,
  tryRepairOwnMembershipForTenant,
  fetchTenantAuthorizationSnapshot,
  markNotificationReadInFirestore,
  markNotificationsReadBatchInFirestore,
  purgeAllTenantsInFirestore,
  resendInviteEmailInFirestore,
  resetTenantUserBindingsInFirestore,
  saveActiveTenantPreference,
  saveDailyDigestConfigInFirestore,
  setTaskListArchivedInFirestore,
  subscribeAllTenantRosters,
  subscribeTenantsForUser,
  subscribeTenantWorkspace,
  syncTenantSubcollectionMemberUids,
  updateGovernanceInFirestore,
  updatePersonalDemandInFirestore,
  updatePlanningInFirestore,
  updateProjectInFirestore,
  updateTaskListInFirestore,
  updateTeamInFirestore,
  updateTemplateInFirestore,
  updateTenantEffortConfigInFirestore,
  updateTenantRulesInFirestore,
  updateTenantUserRoleInFirestore,
  updateTenantUserStatusInFirestore,
  updateTenantUserTitleInFirestore,
  updateWorkItemsBatchInFirestore,
  type TenantInviteRecord,
  type TenantMemberRoleInfo,
} from './firebase/workspaceService';
import {
  buildAutomaticDigestLogId,
  createDefaultDigestConfig,
  DEFAULT_DIGEST_TIMEZONE,
  getNowInTimezone,
  isDigestScheduleDue,
} from './domain/dailyDigest';
import {
  fetchDigestProviderStatus,
  sendDailyDigestViaApi,
  syncDailyDigestSchedulesViaApi,
  type DigestProviderStatus,
  type SyncSchedulesApiResponse,
} from './services/digestClient';
import { evaluateMemberUidsConsistency } from './firebase/itemWriteDiagnostics';
import { sanitizeMemberUids } from './firebase/payloads';
import {
  deduplicateWorkItemsPreservingFirst,
  hasAffectedItemCollision,
  validateWorkItemIdUniqueness,
} from './domain/workItemValidation';
import {
  createDebouncedItemsPersister,
  MUTABLE_WORK_ITEM_KEYS,
  type DebouncedItemsPersister,
  type WorkItemDiffUpdate,
} from './firebase/debouncedItemPersist';
import {
  createEmptyTenantWorkspaceState,
  createTenantSubscriptionCoordinator,
  type TenantSubscriptionCoordinator,
} from './domain/workspaceReset';

function formatActionError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message?.trim();
  if (!raw) return fallback;
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw) as { error?: unknown; path?: unknown };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        const pathSuffix =
          typeof parsed.path === 'string' && parsed.path.trim()
            ? ` (${parsed.path})`
            : '';
        return `${parsed.error}${pathSuffix}`;
      }
    } catch {
      // ignore non-JSON
    }
  }
  return raw;
}

export default function App() {
  const {
    firebaseUser,
    emailVerified,
    authReady,
    authError,
    authNotice,
    isSigningIn,
    isRefreshingAuth,
    pendingEmailLink,
    inviteContext,
    clearAuthFeedback,
    dismissInviteContext,
    clearPendingEmailLink,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    completeEmailLinkSignIn,
    requestEmailAccessLink,
    sendPasswordReset,
    resendVerificationEmail,
    refreshAuthUser,
    signOutUser,
  } = useFirebase();

  const todayISO = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [bootstrapping, setBootstrapping] = useState(false);
  const [bootstrapDoneUid, setBootstrapDoneUid] = useState<string | null>(null);
  const [isBootstrappedSuperAdmin, setIsBootstrappedSuperAdmin] = useState(false);
  const [tenantsLoaded, setTenantsLoaded] = useState(false);
  const [rostersLoadedKey, setRostersLoadedKey] = useState<string | null>(null);
  const [activeTenantId, setActiveTenantId] = useState<string | null>(null);
  const [tenantOwnerMap, setTenantOwnerMap] = useState<
    Record<string, { ownerUid: string; memberUids: string[] }>
  >({});
  const [memberRolesByTenant, setMemberRolesByTenant] = useState<
    Record<string, TenantMemberRoleInfo>
  >({});
  const [syncError, setSyncError] = useState<string | null>(null);
  const [membershipConsistencyWarning, setMembershipConsistencyWarning] = useState<string | null>(null);
  const [isVerifyingMembership, setIsVerifyingMembership] = useState(false);

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantProfiles, setTenantProfiles] = useState<User[]>([]);
  const [tenantInvites, setTenantInvites] = useState<TenantInviteRecord[]>([]);

  const [teams, setTeams] = useState<Team[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [lists, setLists] = useState<TaskList[]>([]);
  const [items, setItemsRaw] = useState<WorkItem[]>([]);
  const [hydratedItemsTenantId, setHydratedItemsTenantId] = useState<string | null>(null);
  const [missingEffortModalIds, setMissingEffortModalIds] = useState<string[] | null>(null);
  const itemsRef = useRef<WorkItem[]>(items);
  itemsRef.current = items;
  const [templates, setTemplates] = useState<ListTemplate[]>([]);
  const [plannings, setPlannings] = useState<Record<string, ProjectPlanning>>({});
  const [scheduleGovernances, setScheduleGovernances] = useState<
    Record<string, ProjectScheduleGovernance>
  >({});
  const [scheduleSnapshots, setScheduleSnapshots] = useState<Record<string, WorkItem[]>>({});
  const [sessionInsertedIds, setSessionInsertedIds] = useState<Record<string, boolean>>({});
  const [projectActivity, setProjectActivity] = useState<ActivityEntry[]>([]);
  const [digestConfigs, setDigestConfigs] = useState<Record<string, DailyDigestConfig>>({});
  const [digestLogs, setDigestLogs] = useState<DailyDigestDispatchLog[]>([]);
  const [personalDemands, setPersonalDemands] = useState<PersonalDemand[]>([]);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [consolidatedTab, setConsolidatedTab] = useState<ConsolidatedTasksTab>('tasks');
  const [isDigestModalOpen, setIsDigestModalOpen] = useState(false);
  const [digestModalTab, setDigestModalTab] = useState<'meu' | 'equipe'>('meu');
  const [digestProviderStatus, setDigestProviderStatus] = useState<DigestProviderStatus>({
    configured: false,
    provider: 'none',
    senderHint: null,
    timezone: DEFAULT_DIGEST_TIMEZONE,
  });

  const validateItemsBeforeMutation = useCallback(
    (
      sourceItems: WorkItem[],
      actionLabel: string,
      options?: { targetIds?: string[]; incomingItems?: WorkItem[] }
    ): boolean => {
      const incoming = options?.incomingItems ?? [];
      const validation = validateWorkItemIdUniqueness(sourceItems, incoming);
      if (validation.isValid) return true;

      console.error(
        `[WorkItem ID Validation] Colisão de IDs detectada antes de "${actionLabel}": ${validation.message}`,
        {
          action: actionLabel,
          collisions: validation.collisions,
        }
      );

      const incomingIds = incoming.map((item) => item.id);
      const checkedIds = [...(options?.targetIds ?? []), ...incomingIds];
      const blocksMutation =
        checkedIds.length === 0 || hasAffectedItemCollision(validation, checkedIds);

      if (blocksMutation) {
        setSyncError(
          `Alteração bloqueada para evitar afetar dois itens com ID duplicado (${validation.collisions
            .map((c) => c.normalizedId || 'sem-id')
            .join(', ')}).`
        );
        return false;
      }

      return true;
    },
    []
  );

  const setItems = useCallback(
    (
      nextOrUpdater: WorkItem[] | ((prev: WorkItem[]) => WorkItem[]),
      actionLabel = 'atualização da lista items'
    ) => {
      setItemsRaw((prev) => {
        const prevValidation = validateWorkItemIdUniqueness(prev);
        if (!prevValidation.isValid) {
          console.error(
            `[WorkItem ID Validation] Colisão de IDs encontrada em items antes de "${actionLabel}": ${prevValidation.message}`,
            {
              action: actionLabel,
              collisions: prevValidation.collisions,
            }
          );
        }

        const candidate =
          typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : nextOrUpdater;
        const nextValidation = validateWorkItemIdUniqueness(candidate);
        if (!nextValidation.isValid) {
          console.error(
            `[WorkItem ID Validation] Colisão de IDs detectada no resultado de "${actionLabel}": ${nextValidation.message}`,
            {
              action: actionLabel,
              collisions: nextValidation.collisions,
            }
          );
          return deduplicateWorkItemsPreservingFirst(candidate);
        }

        return candidate;
      });
    },
    []
  );

  // Navigation & UI state
  const [activeSection, setActiveSection] = useState<MainSection>('tenants');
  const lastNonManualSectionRef = useRef<MainSection>('project');
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [teamTab, setTeamTab] = useState<TeamTab>('overview');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [projectTab, setProjectTab] = useState<ProjectTab>('overview');
  const [listViewMode, setListViewMode] = useState<ListViewMode>('lista');
  const [scope, setScope] = useState<ScopeMode>('projetos_associados');
  const [projectScope, setProjectScope] = useState<ScopeMode>('projetos_associados');
  const [filters, setFilters] = useState<FilterState>({
    teamId: 'all',
    projectId: 'all',
    assigneeId: 'all',
    allocatedTo: 'all',
    dueFilter: 'all',
    statusFilter: 'not_closed',
    search: '',
    globalSearch: false,
  });
  const [drawerItemId, setDrawerItemId] = useState<string | null>(null);
  const [drawerCloseBlockedToken, setDrawerCloseBlockedToken] = useState(0);
  const [modal, setModal] = useState<ModalState>({ kind: 'none' });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const runBootstrap = useCallback(async () => {
    if (!firebaseUser || !emailVerified) return;
    setBootstrapping(true);
    try {
      const res = await bootstrapWorkspaceForUser(firebaseUser);
      setIsBootstrappedSuperAdmin(res.isSuperAdmin);
      setActiveTenantId(res.activeTenantId);
      if (res.isSuperAdmin) {
        setActiveSection('tenants');
        setSelectedTeamId('');
        setSelectedProjectId('');
        setSelectedListId(null);
      }
      setBootstrapDoneUid(firebaseUser.uid);
    } finally {
      setBootstrapping(false);
    }
  }, [firebaseUser, emailVerified]);

  const tenantSubscriptionCoordinatorRef = useRef<TenantSubscriptionCoordinator | null>(null);
  if (!tenantSubscriptionCoordinatorRef.current) {
    tenantSubscriptionCoordinatorRef.current = createTenantSubscriptionCoordinator();
  }

  const resetTenantWorkspaceState = useCallback(() => {
    const empty = createEmptyTenantWorkspaceState();
    setTeams(empty.teams);
    setProjects(empty.projects);
    setLists(empty.lists);
    setItems(empty.items, 'resetTenantWorkspaceState');
    setTemplates(empty.templates);
    setPlannings(empty.plannings);
    setScheduleGovernances(empty.scheduleGovernances);
    setScheduleSnapshots(empty.scheduleSnapshots);
    setSessionInsertedIds(empty.sessionInsertedIds);
    setProjectActivity(empty.projectActivity);
    setDigestConfigs(empty.digestConfigs);
    setDigestLogs(empty.digestLogs);
    setPersonalDemands(empty.personalDemands);
    setNotifications(empty.notifications);
    setIsNotificationsOpen(false);
    setIsDigestModalOpen(false);
    setSelectedTeamId(empty.selectedTeamId);
    setSelectedProjectId(empty.selectedProjectId);
    setSelectedListId(empty.selectedListId);
    setDrawerItemId(empty.drawerItemId);
    setFilters(empty.filters);
    setModal({ kind: 'none' });
    setSyncError(empty.syncError);
    setMembershipConsistencyWarning(empty.membershipConsistencyWarning);
  }, [setItems]);

  useEffect(() => {
    if (!firebaseUser) {
      setBootstrapDoneUid(null);
      setIsBootstrappedSuperAdmin(false);
      setTenantsLoaded(false);
      setRostersLoadedKey(null);
      setActiveTenantId(null);
      setActiveSection('tenants');
      setMemberRolesByTenant({});
      setTenants([]);
      setTenantProfiles([]);
      setTenantInvites([]);
      setMobileNavOpen(false);
      resetTenantWorkspaceState();
      return;
    }
    if (!emailVerified) return;
    void runBootstrap();
  }, [firebaseUser, emailVerified, runBootstrap, resetTenantWorkspaceState]);

  // Subscribe to visible tenants once bootstrap completes
  useEffect(() => {
    if (!firebaseUser || bootstrapDoneUid !== firebaseUser.uid) return;
    const unsub = subscribeTenantsForUser(
      firebaseUser.uid,
      (nextTenants, nextOwnerMap) => {
        setTenants(nextTenants);
        setTenantOwnerMap(nextOwnerMap);
        setTenantsLoaded(true);
        const invitedTenantId = inviteContext?.tenantId;
        const matchedInvitedTenant =
          invitedTenantId && nextTenants.some((t) => t.id === invitedTenantId)
            ? invitedTenantId
            : null;
        if (matchedInvitedTenant) {
          setActiveTenantId(matchedInvitedTenant);
          void saveActiveTenantPreference(firebaseUser.uid, matchedInvitedTenant);
          dismissInviteContext();
          return;
        }
        setActiveTenantId((prev) => {
          if (prev && nextTenants.some((t) => t.id === prev)) return prev;
          return nextTenants[0]?.id ?? null;
        });
      },
      isBootstrappedSuperAdmin
    );
    return () => unsub();
  }, [firebaseUser, bootstrapDoneUid, isBootstrappedSuperAdmin, inviteContext?.tenantId, dismissInviteContext]);

  const subscribedTenantId = activeTenantId ?? tenants[0]?.id ?? null;
  const tenantIdsKey = tenants.map((t) => t.id).join(',');

  // Subscribe to rosters across all visible tenants
  useEffect(() => {
    if (!firebaseUser || bootstrapDoneUid !== firebaseUser.uid || !tenantsLoaded) return;
    const ids = tenantIdsKey ? tenantIdsKey.split(',') : [];
    const unsub = subscribeAllTenantRosters(
      ids,
      firebaseUser.uid,
      firebaseUser.email ?? '',
      (nextProfiles, nextInvites, nextMemberRoles, ready) => {
        setTenantProfiles(nextProfiles);
        setTenantInvites(nextInvites);
        setMemberRolesByTenant(nextMemberRoles);
        if (ready) {
          setRostersLoadedKey(tenantIdsKey);
        }
      },
      isBootstrappedSuperAdmin
    );
    return () => unsub();
  }, [firebaseUser, bootstrapDoneUid, tenantsLoaded, tenantIdsKey, isBootstrappedSuperAdmin]);

  const isCurrentUserSuspendedInActiveTenant = useMemo(() => {
    if (!firebaseUser || isBootstrappedSuperAdmin || !subscribedTenantId) return false;
    const memberInfo = memberRolesByTenant[subscribedTenantId];
    if (memberInfo?.status === 'suspenso') return true;
    const authEmail = (firebaseUser.email ?? '').trim().toLowerCase();
    const matchedInvite = tenantInvites.find(
      (inv) =>
        inv.tenantId === subscribedTenantId &&
        (inv.acceptedUid === firebaseUser.uid ||
          (Boolean(authEmail) && inv.email.toLowerCase() === authEmail))
    );
    if (matchedInvite?.status === 'inativo') return true;
    const matchedProfile = tenantProfiles.find(
      (p) =>
        p.tenantId === subscribedTenantId &&
        (p.uid === firebaseUser.uid || (matchedInvite && p.id === matchedInvite.profileId))
    );
    return matchedProfile?.status === 'inativo';
  }, [
    firebaseUser,
    isBootstrappedSuperAdmin,
    subscribedTenantId,
    memberRolesByTenant,
    tenantInvites,
    tenantProfiles,
  ]);

  // Subscribe to the active tenant's collections (synchronously clearing prior tenant state first)
  useEffect(() => {
    if (!firebaseUser || bootstrapDoneUid !== firebaseUser.uid) {
      tenantSubscriptionCoordinatorRef.current?.beginSession(null, resetTenantWorkspaceState);
      return;
    }

    const session = tenantSubscriptionCoordinatorRef.current!.beginSession(
      subscribedTenantId,
      resetTenantWorkspaceState
    );

    if (!subscribedTenantId || isCurrentUserSuspendedInActiveTenant) {
      return () => {
        session.invalidate();
      };
    }

    const unsub = subscribeTenantWorkspace(
      subscribedTenantId,
      firebaseUser.uid,
      {
        onProfiles: () => {},
        onInvites: () => {},
        onTeams: (nextTeams) => {
          if (!session.isCurrent()) return;
          setTeams(nextTeams);
        },
        onProjects: (nextProjects) => {
          if (!session.isCurrent()) return;
          setProjects(nextProjects);
        },
        onLists: (nextLists) => {
          if (!session.isCurrent()) return;
          setLists(nextLists);
        },
        onItems: (nextItems) => {
          if (!session.isCurrent()) return;
          const snapshotCheck = validateWorkItemIdUniqueness(nextItems);
          if (!snapshotCheck.isValid) {
            console.error(
              `[WorkItem ID Validation] Colisão de IDs recebida na sincronização do Firestore: ${snapshotCheck.message}`,
              {
                action: 'onItems',
                collisions: snapshotCheck.collisions,
              }
            );
          }
          const deduplicated = deduplicateWorkItemsPreservingFirst(nextItems);
          const merged = itemsPersisterRef.current
            ? itemsPersisterRef.current.mergeWithServerSnapshot(subscribedTenantId, deduplicated)
            : deduplicated;
          setItems(merged, 'onItems');
          setHydratedItemsTenantId(subscribedTenantId);
        },
        onTemplates: (nextTemplates) => {
          if (!session.isCurrent()) return;
          setTemplates(nextTemplates);
        },
        onPlannings: (nextPlannings) => {
          if (!session.isCurrent()) return;
          setPlannings(nextPlannings);
        },
        onGovernances: (nextGovernances) => {
          if (!session.isCurrent()) return;
          setScheduleGovernances(nextGovernances);
        },
        onActivities: (nextActivities) => {
          if (!session.isCurrent()) return;
          setProjectActivity(nextActivities);
        },
        onDigestConfigs: (nextConfigs) => {
          if (!session.isCurrent()) return;
          setDigestConfigs(nextConfigs);
        },
        onDigestLogs: (nextLogs) => {
          if (!session.isCurrent()) return;
          setDigestLogs(nextLogs);
        },
        onPersonalDemands: (nextPersonalDemands) => {
          if (!session.isCurrent()) return;
          setPersonalDemands(nextPersonalDemands);
        },
        onNotifications: (nextNotifications) => {
          if (!session.isCurrent()) return;
          setNotifications(nextNotifications);
        },
      },
      isBootstrappedSuperAdmin
    );
    return () => {
      session.invalidate();
      void itemsPersisterRef.current?.flush(subscribedTenantId);
      unsub();
    };
  }, [
    firebaseUser,
    bootstrapDoneUid,
    subscribedTenantId,
    isCurrentUserSuspendedInActiveTenant,
    isBootstrappedSuperAdmin,
    resetTenantWorkspaceState,
    setItems,
  ]);

  const activeTenantMemberUidsKey = subscribedTenantId
    ? (tenantOwnerMap[subscribedTenantId]?.memberUids ?? []).join(',')
    : '';

  const users = useMemo<User[]>(() => {
    const inviteByProfileId = new Map(tenantInvites.map((inv) => [inv.profileId, inv]));
    const enrichedProfiles = tenantProfiles.map((p) => {
      const inv = inviteByProfileId.get(p.id);
      return {
        ...p,
        email: inv?.email ?? p.email ?? '',
        status:
          p.status === 'inativo' || inv?.status === 'inativo'
            ? ('inativo' as const)
            : inv?.status === 'aceito'
              ? ('ativo' as const)
              : p.status,
      };
    });

    if (isBootstrappedSuperAdmin && firebaseUser) {
      const displayName =
        firebaseUser.displayName?.trim() || 'SuperAdmin';
      const initials = displayName
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => s[0]?.toUpperCase() ?? '')
        .join('') || 'SA';
      const superAdminUser: User = {
        id: 'u-superadmin',
        tenantId: null,
        name: displayName,
        initials,
        role: 'superadmin',
        title: 'SuperAdmin da Plataforma',
        email: firebaseUser.email ?? '',
        status: 'ativo',
      };
      return [superAdminUser, ...enrichedProfiles];
    }
    return enrichedProfiles;
  }, [tenantProfiles, tenantInvites, isBootstrappedSuperAdmin, firebaseUser]);

  const currentUser = useMemo<User>(() => {
    const authEmail = (firebaseUser?.email ?? '').trim().toLowerCase();
    const authDisplayName =
      firebaseUser?.displayName?.trim() || authEmail.split('@')[0] || 'Usuário';
    const authInitials =
      authDisplayName
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => s[0]?.toUpperCase() ?? '')
        .join('') || 'US';
    const memberInfo = subscribedTenantId ? memberRolesByTenant[subscribedTenantId] : undefined;

    const fallback: User = {
      id: isBootstrappedSuperAdmin ? 'u-superadmin' : (firebaseUser?.uid ?? 'u-anon'),
      uid: firebaseUser?.uid ?? null,
      tenantId: isBootstrappedSuperAdmin ? null : subscribedTenantId,
      name: isBootstrappedSuperAdmin ? (firebaseUser?.displayName?.trim() || 'SuperAdmin') : authDisplayName,
      initials: authInitials,
      role: isBootstrappedSuperAdmin ? 'superadmin' : (memberInfo?.role ?? 'visualizador'),
      title: isBootstrappedSuperAdmin ? 'SuperAdmin da Plataforma' : '',
      email: firebaseUser?.email ?? '',
      status: 'ativo',
    };

    if (isBootstrappedSuperAdmin) {
      return users.find((u) => u.id === 'u-superadmin') ?? fallback;
    }

    if (firebaseUser) {
      const uidMatched =
        users.find((u) => u.uid === firebaseUser.uid && u.tenantId === subscribedTenantId) ??
        users.find((u) => u.uid === firebaseUser.uid);
      if (uidMatched) {
        return {
          ...uidMatched,
          role: memberInfo?.role ?? uidMatched.role,
          email: uidMatched.email || (firebaseUser.email ?? ''),
          status:
            memberInfo?.status === 'suspenso' || uidMatched.status === 'inativo'
              ? ('inativo' as const)
              : uidMatched.status,
        };
      }

      const myInvite =
        tenantInvites.find(
          (inv) =>
            inv.tenantId === subscribedTenantId &&
            (inv.acceptedUid === firebaseUser.uid || inv.email.toLowerCase() === authEmail)
        ) ??
        tenantInvites.find(
          (inv) => inv.acceptedUid === firebaseUser.uid || inv.email.toLowerCase() === authEmail
        );

      if (myInvite) {
        const matched = users.find((u) => u.id === myInvite.profileId);
        if (matched) {
          return {
            ...matched,
            role: memberInfo?.role ?? matched.role,
            email: matched.email || myInvite.email,
            status:
              memberInfo?.status === 'suspenso' ||
              myInvite.status === 'inativo' ||
              matched.status === 'inativo'
                ? ('inativo' as const)
                : matched.status,
          };
        }
        const invName = myInvite.name.trim() || authDisplayName;
        const invInitials =
          invName
            .split(/\s+/)
            .slice(0, 2)
            .map((s) => s[0]?.toUpperCase() ?? '')
            .join('') || authInitials;
        return {
          id: myInvite.profileId,
          uid: firebaseUser.uid,
          tenantId: myInvite.tenantId,
          name: invName,
          initials: invInitials,
          role: memberInfo?.role ?? myInvite.role,
          title: myInvite.title ?? '',
          email: myInvite.email,
          status:
            memberInfo?.status === 'suspenso' || myInvite.status === 'inativo'
              ? ('inativo' as const)
              : ('ativo' as const),
        };
      }
    }

    return fallback;
  }, [users, isBootstrappedSuperAdmin, firebaseUser, tenantInvites, subscribedTenantId, memberRolesByTenant]);

  const activeWorkspaceTenantId =
    currentUser.role === 'superadmin'
      ? activeSection === 'tenants'
        ? null
        : subscribedTenantId
      : currentUser.tenantId;

  const workspaceActor = useMemo<User>(() => {
    if (currentUser.role === 'superadmin' && activeWorkspaceTenantId) {
      const authEmail = (firebaseUser?.email ?? '').trim().toLowerCase();
      const ownInvite = tenantInvites.find(
        (inv) =>
          inv.tenantId === activeWorkspaceTenantId &&
          (inv.acceptedUid === firebaseUser?.uid || inv.email.toLowerCase() === authEmail)
      );
      const ownProfile =
        users.find((u) => u.uid === firebaseUser?.uid && u.tenantId === activeWorkspaceTenantId) ??
        (ownInvite ? users.find((u) => u.id === ownInvite.profileId) : undefined);
      return {
        ...currentUser,
        id: ownProfile?.id ?? currentUser.id,
        tenantId: activeWorkspaceTenantId,
        role: 'gestor',
      };
    }
    return currentUser;
  }, [currentUser, activeWorkspaceTenantId, firebaseUser, tenantInvites, users]);

  const needsProfileUidBinding = useMemo(() => {
    if (!subscribedTenantId) return false;
    return tenantInvites.some((inv) => {
      if (inv.tenantId !== subscribedTenantId || inv.status !== 'aceito' || !inv.acceptedUid) {
        return false;
      }
      const profile = tenantProfiles.find((p) => p.id === inv.profileId);
      return Boolean(
        profile &&
          profile.status !== 'inativo' &&
          (profile.uid !== inv.acceptedUid || profile.status !== 'ativo')
      );
    });
  }, [subscribedTenantId, tenantInvites, tenantProfiles]);

  const hasAcceptedTenantInvite = useMemo(
    () =>
      Boolean(subscribedTenantId) &&
      tenantInvites.some(
        (inv) =>
          inv.tenantId === subscribedTenantId &&
          inv.status === 'aceito' &&
          Boolean(inv.acceptedUid)
      ),
    [subscribedTenantId, tenantInvites]
  );

  const needsProjectResponsibilitySync = useMemo(() => {
    if (!subscribedTenantId) return false;
    const profilesById = new Map(
      tenantProfiles
        .filter((p) => p.tenantId === subscribedTenantId)
        .map((p) => [p.id, p] as const)
    );
    const inviteUidByProfileId = new Map<string, string>();
    for (const inv of tenantInvites) {
      if (inv.tenantId === subscribedTenantId && inv.acceptedUid) {
        inviteUidByProfileId.set(inv.profileId, inv.acceptedUid);
      }
    }
    return projects.some((p) => {
      if (p.tenantId !== subscribedTenantId) return false;
      const expectedAssociated = sanitizeMemberUids(
        p.memberIds
          .map((pid) => profilesById.get(pid)?.uid || inviteUidByProfileId.get(pid) || null)
          .filter((uid): uid is string => typeof uid === 'string' && uid.length > 0)
      );
      const currentAssociated = Array.isArray(p.associatedUids) ? p.associatedUids : [];
      if (
        expectedAssociated.length !== currentAssociated.length ||
        expectedAssociated.some((uid) => !currentAssociated.includes(uid))
      ) {
        return true;
      }

      const memberSet = new Set(p.memberIds);
      const expectedResponsible = sanitizeMemberUids(
        (p.responsibleOperatorIds ?? [])
          .filter((pid) => {
            if (!memberSet.has(pid)) return false;
            const prof = profilesById.get(pid);
            return Boolean(prof && prof.role === 'operador' && prof.status !== 'inativo');
          })
          .map((pid) => profilesById.get(pid)?.uid || inviteUidByProfileId.get(pid) || null)
          .filter((uid): uid is string => typeof uid === 'string' && uid.length > 0)
      );
      const currentResponsible = Array.isArray(p.responsibleUids) ? p.responsibleUids : [];
      return (
        expectedResponsible.length !== currentResponsible.length ||
        expectedResponsible.some((uid) => !currentResponsible.includes(uid))
      );
    });
  }, [subscribedTenantId, projects, tenantProfiles, tenantInvites]);

  useEffect(() => {
    if (
      !firebaseUser ||
      !emailVerified ||
      bootstrapDoneUid !== firebaseUser.uid ||
      !subscribedTenantId ||
      !activeTenantMemberUidsKey ||
      (!isBootstrappedSuperAdmin && currentUser.role !== 'gestor')
    ) {
      return;
    }
    const uids = activeTenantMemberUidsKey.split(',').filter(Boolean);
    if (
      uids.length > 1 ||
      needsProfileUidBinding ||
      hasAcceptedTenantInvite ||
      needsProjectResponsibilitySync
    ) {
      void syncTenantSubcollectionMemberUids(
        subscribedTenantId,
        uids,
        firebaseUser.uid,
        isBootstrappedSuperAdmin
      ).catch((err) => {
        setSyncError(formatActionError(err, 'Falha ao sincronizar permissões dos membros no Firestore.'));
      });
    }
  }, [
    firebaseUser,
    emailVerified,
    bootstrapDoneUid,
    subscribedTenantId,
    activeTenantMemberUidsKey,
    isBootstrappedSuperAdmin,
    currentUser.role,
    needsProfileUidBinding,
    hasAcceptedTenantInvite,
    needsProjectResponsibilitySync,
  ]);

  useEffect(() => {
    if (
      !firebaseUser ||
      !emailVerified ||
      isBootstrappedSuperAdmin ||
      bootstrapDoneUid !== firebaseUser.uid ||
      !subscribedTenantId ||
      rostersLoadedKey !== tenantIdsKey
    ) {
      return;
    }
    const authEmail = (firebaseUser.email ?? '').trim().toLowerCase();
    const myInvite = tenantInvites.find(
      (inv) =>
        inv.tenantId === subscribedTenantId &&
        (inv.acceptedUid === firebaseUser.uid ||
          (Boolean(authEmail) && inv.email.toLowerCase() === authEmail))
    );
    const memberInfo = memberRolesByTenant[subscribedTenantId];
    const isTenantOwner = tenantOwnerMap[subscribedTenantId]?.ownerUid === firebaseUser.uid;
    if (!myInvite) {
      if (memberInfo && memberInfo.status === 'ativo' && memberInfo.inviteId && !memberInfo.profileId) {
        void tryRepairOwnMembershipForTenant(subscribedTenantId);
      }
      if (!memberInfo && !isTenantOwner) {
        setSyncError(
          'Permissão de membro não encontrada no servidor para este usuário. Solicite ao Gestor reenviar seu convite ou abrir o workspace para sincronizar.'
        );
      } else if (memberInfo?.status === 'ativo' || isTenantOwner) {
        setSyncError((prev) =>
          prev &&
          (prev.includes('Permissão de membro') || prev.includes('validar sua permissão'))
            ? null
            : prev
        );
      }
      return;
    }
    if (myInvite.status === 'inativo' || memberInfo?.status === 'suspenso') {
      return;
    }
    const myProfile = tenantProfiles.find(
      (p) => p.tenantId === subscribedTenantId && p.id === myInvite.profileId
    );
    const expectedRole =
      myProfile && myProfile.status !== 'inativo' ? myProfile.role : myInvite.role;
    const needsProfileIdSync = Boolean(
      myInvite.profileId && memberInfo?.profileId !== myInvite.profileId
    );
    if (
      !memberInfo ||
      memberInfo.role !== expectedRole ||
      memberInfo.status !== 'ativo' ||
      memberInfo.inviteId !== myInvite.id ||
      needsProfileIdSync
    ) {
      void ensureOwnTenantMembership(subscribedTenantId, firebaseUser.uid, myInvite)
        .then(() => {
          setSyncError((prev) =>
            prev &&
            (prev.includes('Permissão de membro') || prev.includes('validar sua permissão'))
              ? null
              : prev
          );
        })
        .catch((err) => {
          setSyncError(
            formatActionError(err, 'Falha ao validar sua permissão de membro no servidor.')
          );
        });
    } else {
      setSyncError((prev) =>
        prev &&
        (prev.includes('Permissão de membro') || prev.includes('validar sua permissão'))
          ? null
          : prev
      );
    }
  }, [
    firebaseUser,
    emailVerified,
    isBootstrappedSuperAdmin,
    bootstrapDoneUid,
    subscribedTenantId,
    rostersLoadedKey,
    tenantIdsKey,
    tenantInvites,
    tenantProfiles,
    memberRolesByTenant,
    tenantOwnerMap,
  ]);

  const verifyTenantMembershipConsistency = useCallback(
    async (tenantId: string, uid: string) => {
      const snap = await fetchTenantAuthorizationSnapshot(tenantId, uid);
      if (!snap.tenantDocReadable) {
        if (!isBootstrappedSuperAdmin) {
          setMembershipConsistencyWarning(
            'Aviso preventivo: não foi possível confirmar sua autorização (memberUids) no Firestore para este tenant.'
          );
        }
        return;
      }
      const localMeta = tenantOwnerMap[tenantId];
      const localOwnerUid = localMeta?.ownerUid ?? null;
      const localMemberUids = localMeta?.memberUids ?? [];
      const result = evaluateMemberUidsConsistency({
        currentUid: uid,
        isSuperAdmin: isBootstrappedSuperAdmin,
        localOwnerUid,
        localMemberUids,
        remoteOwnerUid: snap.remoteOwnerUid,
        remoteMemberUids: snap.remoteMemberUids,
        memberDocActive: snap.memberDocActive,
      });

      if (result.divergentUids.length > 0 && snap.remoteOwnerUid) {
        setTenantOwnerMap((prev) => ({
          ...prev,
          [tenantId]: {
            ownerUid: snap.remoteOwnerUid!,
            memberUids: snap.remoteMemberUids,
          },
        }));
      }

      if (!result.isConsistent && result.warningMessage) {
        console.warn('[MainProject][Consistency] Divergência de memberUids detectada:', {
          tenantId,
          uid,
          localMemberUids,
          remoteMemberUids: snap.remoteMemberUids,
          memberDocActive: snap.memberDocActive,
          result,
        });
        setMembershipConsistencyWarning(result.warningMessage);
      } else {
        setMembershipConsistencyWarning(null);
      }
    },
    [isBootstrappedSuperAdmin, tenantOwnerMap]
  );

  useEffect(() => {
    if (
      !firebaseUser ||
      !emailVerified ||
      bootstrapDoneUid !== firebaseUser.uid ||
      !tenantsLoaded ||
      !subscribedTenantId
    ) {
      setMembershipConsistencyWarning(null);
      return;
    }
    if (!isBootstrappedSuperAdmin && rostersLoadedKey !== tenantIdsKey) {
      return;
    }
    let cancelled = false;
    void (async () => {
      if (cancelled) return;
      await verifyTenantMembershipConsistency(subscribedTenantId, firebaseUser.uid);
    })();
    return () => {
      cancelled = true;
    };
  }, [
    firebaseUser,
    emailVerified,
    bootstrapDoneUid,
    tenantsLoaded,
    rostersLoadedKey,
    tenantIdsKey,
    subscribedTenantId,
    activeTenantMemberUidsKey,
    isBootstrappedSuperAdmin,
    memberRolesByTenant,
    verifyTenantMembershipConsistency,
  ]);

  const handleResyncMembershipAccess = async () => {
    if (!firebaseUser || !subscribedTenantId) return;
    setIsVerifyingMembership(true);
    try {
      const authEmail = (firebaseUser.email ?? '').trim().toLowerCase();
      const myInvite = tenantInvites.find(
        (inv) =>
          inv.tenantId === subscribedTenantId &&
          (inv.acceptedUid === firebaseUser.uid ||
            (Boolean(authEmail) && inv.email.toLowerCase() === authEmail))
      );
      if (myInvite) {
        await ensureOwnTenantMembership(subscribedTenantId, firebaseUser.uid, myInvite);
      } else {
        await tryRepairOwnMembershipForTenant(subscribedTenantId);
      }
      await runBootstrap();
      await verifyTenantMembershipConsistency(subscribedTenantId, firebaseUser.uid);
    } catch (err) {
      setSyncError(
        formatActionError(err, 'Falha ao ressincronizar acesso ao tenant.')
      );
    } finally {
      setIsVerifyingMembership(false);
    }
  };

  const activeTenant = activeWorkspaceTenantId
    ? tenants.find((t) => t.id === activeWorkspaceTenantId)
    : tenants.find((t) => t.id === subscribedTenantId);
  const activeEffortConfig = useMemo(
    () => normalizeEffortConfig(activeTenant?.effortConfig),
    [activeTenant?.effortConfig]
  );
  const isTenantBlocked =
    currentUser.role !== 'superadmin' &&
    Boolean(activeTenant) &&
    !isTenantActive(activeTenant!, todayISO);

  const getTenantOwnerAndMembers = useCallback(
    (tenantId: string) => {
      const meta = tenantOwnerMap[tenantId];
      const ownerUid = meta?.ownerUid ?? firebaseUser?.uid ?? 'system';
      const memberUids = Array.from(
        new Set([
          ownerUid,
          ...(firebaseUser?.uid ? [firebaseUser.uid] : []),
          ...(meta?.memberUids ?? []),
        ])
      );
      return {
        ownerUid,
        memberUids,
      };
    },
    [tenantOwnerMap, firebaseUser]
  );

  const flushItemsToFirestoreRef = useRef<
    (
      tenantId: string,
      updates: WorkItemDiffUpdate[],
      baselineById: Map<string, WorkItem>
    ) => Promise<void>
  >(async () => {});

  flushItemsToFirestoreRef.current = async (tenantId, updates, baselineById) => {
    if (!firebaseUser || !tenantId || updates.length === 0) return;
    const { ownerUid, memberUids } = getTenantOwnerAndMembers(tenantId);
    try {
      await updateWorkItemsBatchInFirestore(tenantId, updates, ownerUid, memberUids);
    } catch (err) {
      if (tenantSubscriptionCoordinatorRef.current?.isTenantActive(tenantId)) {
        const failedIds = new Set(updates.map((u) => u.item.id));
        setItems(
          (current) =>
            current.map((it) => (failedIds.has(it.id) ? (baselineById.get(it.id) ?? it) : it)),
          'persistItemsDiff:rollback'
        );
        setSyncError(formatActionError(err, 'Não foi possível salvar a alteração no servidor.'));
      }
    }
  };

  const itemsPersisterRef = useRef<DebouncedItemsPersister | null>(null);
  if (!itemsPersisterRef.current) {
    itemsPersisterRef.current = createDebouncedItemsPersister({
      delayMs: 350,
      maxWaitMs: 1500,
      mutableKeys: MUTABLE_WORK_ITEM_KEYS,
      onFlush: (tenantId, updates, baselineById) =>
        flushItemsToFirestoreRef.current(tenantId, updates, baselineById),
    });
  }

  useEffect(() => {
    const handleVisibilityOrHide = () => {
      if (document.visibilityState === 'hidden') {
        void itemsPersisterRef.current?.flush();
      }
    };
    const handlePageHide = () => {
      void itemsPersisterRef.current?.flush();
    };
    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
      window.removeEventListener('pagehide', handlePageHide);
      void itemsPersisterRef.current?.flush();
      itemsPersisterRef.current?.dispose();
    };
  }, []);

  const persistItemsDiff = useCallback(
    (prevItems: WorkItem[], nextItems: WorkItem[], tenantId: string) => {
      if (!firebaseUser || !tenantId) return;
      itemsPersisterRef.current?.enqueueDiff(tenantId, prevItems, nextItems);
    },
    [firebaseUser]
  );

  // Isolamento estrito por Tenant
  const tenantUsers = useMemo(
    () =>
      activeWorkspaceTenantId
        ? users.filter((u) => u.tenantId === activeWorkspaceTenantId)
        : [],
    [users, activeWorkspaceTenantId]
  );

  const tenantTeams = useMemo(
    () =>
      activeWorkspaceTenantId
        ? teams.filter((t) => t.tenantId === activeWorkspaceTenantId)
        : [],
    [teams, activeWorkspaceTenantId]
  );

  const tenantProjects = useMemo(
    () =>
      activeWorkspaceTenantId
        ? projects
            .filter((p) => p.tenantId === activeWorkspaceTenantId)
            .sort((a, b) =>
              a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base', numeric: true })
            )
        : [],
    [projects, activeWorkspaceTenantId]
  );

  const tenantProjectIds = useMemo(
    () => new Set(tenantProjects.map((p) => p.id)),
    [tenantProjects]
  );

  const tenantLists = useMemo(
    () =>
      activeWorkspaceTenantId
        ? lists.filter((l) => l.tenantId === activeWorkspaceTenantId)
        : [],
    [lists, activeWorkspaceTenantId]
  );

  const archivedListIds = useMemo(
    () => new Set(tenantLists.filter((l) => Boolean(l.archived)).map((l) => l.id)),
    [tenantLists]
  );

  const activeTenantLists = useMemo(
    () => tenantLists.filter((l) => !l.archived),
    [tenantLists]
  );

  const tenantItems = useMemo(
    () => items.filter((i) => tenantProjectIds.has(i.projectId)),
    [items, tenantProjectIds]
  );

  const archivedItemIds = useMemo(
    () => new Set(tenantItems.filter((i) => archivedListIds.has(i.listId)).map((i) => i.id)),
    [tenantItems, archivedListIds]
  );

  const activeTenantItems = useMemo(
    () => tenantItems.filter((i) => !archivedListIds.has(i.listId)),
    [tenantItems, archivedListIds]
  );

  const tenantTemplates = useMemo(
    () =>
      activeWorkspaceTenantId
        ? templates.filter(
            (t) => !t.tenantId || t.tenantId === activeWorkspaceTenantId
          )
        : [],
    [templates, activeWorkspaceTenantId]
  );

  const tenantActivity = useMemo(
    () =>
      projectActivity.filter(
        (a) =>
          (a.projectId && tenantProjectIds.has(a.projectId)) ||
          (activeWorkspaceTenantId && a.tenantId === activeWorkspaceTenantId)
      ),
    [projectActivity, tenantProjectIds, activeWorkspaceTenantId]
  );

  const tenantPersonalDemands = useMemo(
    () =>
      activeWorkspaceTenantId
        ? personalDemands.filter((d) => d.tenantId === activeWorkspaceTenantId)
        : [],
    [personalDemands, activeWorkspaceTenantId]
  );

  const myPersonalDemands = useMemo(
    () =>
      tenantPersonalDemands.filter(
        (d) =>
          d.ownerProfileId === workspaceActor.id ||
          (firebaseUser && d.ownerUid === firebaseUser.uid)
      ),
    [tenantPersonalDemands, workspaceActor.id, firebaseUser]
  );

  const tenantGestorUids = useMemo(() => {
    if (!activeWorkspaceTenantId) return [];
    const uids = new Set<string>();
    const ownerUid = tenantOwnerMap[activeWorkspaceTenantId]?.ownerUid;
    if (ownerUid) uids.add(ownerUid);
    for (const prof of tenantProfiles) {
      if (
        prof.tenantId === activeWorkspaceTenantId &&
        prof.role === 'gestor' &&
        prof.status !== 'inativo' &&
        prof.uid
      ) {
        uids.add(prof.uid);
      }
    }
    for (const inv of tenantInvites) {
      if (
        inv.tenantId === activeWorkspaceTenantId &&
        inv.role === 'gestor' &&
        inv.status === 'aceito' &&
        inv.acceptedUid
      ) {
        uids.add(inv.acceptedUid);
      }
    }
    return Array.from(uids);
  }, [activeWorkspaceTenantId, tenantOwnerMap, tenantProfiles, tenantInvites]);

  const getGestorUidsForTenant = useCallback(
    (targetTenantId: string): string[] => {
      const uids = new Set<string>();
      const ownerUid = tenantOwnerMap[targetTenantId]?.ownerUid;
      if (ownerUid) uids.add(ownerUid);
      for (const prof of tenantProfiles) {
        if (
          prof.tenantId === targetTenantId &&
          prof.role === 'gestor' &&
          prof.status !== 'inativo' &&
          prof.uid
        ) {
          uids.add(prof.uid);
        }
      }
      for (const inv of tenantInvites) {
        if (
          inv.tenantId === targetTenantId &&
          inv.role === 'gestor' &&
          inv.status === 'aceito' &&
          inv.acceptedUid
        ) {
          uids.add(inv.acceptedUid);
        }
      }
      return sanitizeMemberUids(Array.from(uids));
    },
    [tenantOwnerMap, tenantProfiles, tenantInvites]
  );

  const showNoTimerReminderBar =
    Boolean(activeWorkspaceTenantId) &&
    !isTenantBlocked &&
    activeSection !== 'tenants' &&
    workspaceActor.role !== 'visualizador' &&
    workspaceActor.role !== 'superadmin' &&
    !hasUserRunningTimer(activeTenantItems, workspaceActor.id);

  const getProjectGovernance = (projectId: string): ProjectScheduleGovernance =>
    scheduleGovernances[projectId] ?? createInitialScheduleGovernance(projectId);

  const resolveProjectAssociatedUids = useCallback(
    (memberIds: string[]): string[] =>
      sanitizeMemberUids(
        memberIds
          .map(
            (pid) =>
              tenantUsers.find((u) => u.id === pid)?.uid ||
              tenantInvites.find((inv) => inv.profileId === pid)?.acceptedUid ||
              null
          )
          .filter((uid): uid is string => typeof uid === 'string' && uid.length > 0)
      ),
    [tenantUsers, tenantInvites]
  );

  const resolveProjectResponsibleUids = useCallback(
    (memberIds: string[], responsibleOperatorIds: string[]): string[] => {
      const memberSet = new Set(memberIds);
      return sanitizeMemberUids(
        responsibleOperatorIds
          .filter((pid) => {
            if (!memberSet.has(pid)) return false;
            const u = tenantUsers.find((usr) => usr.id === pid);
            return Boolean(u && u.role === 'operador' && u.status !== 'inativo');
          })
          .map(
            (pid) =>
              tenantUsers.find((u) => u.id === pid)?.uid ||
              tenantInvites.find((inv) => inv.profileId === pid)?.acceptedUid ||
              null
          )
          .filter((uid): uid is string => typeof uid === 'string' && uid.length > 0)
      );
    },
    [tenantUsers, tenantInvites]
  );

  const resolveUserUid = useCallback(
    (profileId: string): string | null =>
      tenantUsers.find((u) => u.id === profileId)?.uid ||
      tenantInvites.find((inv) => inv.profileId === profileId)?.acceptedUid ||
      null,
    [tenantUsers, tenantInvites]
  );

  const dispatchNotifications = useCallback(
    (incoming: UserNotification[]) => {
      if (incoming.length === 0 || !activeWorkspaceTenantId || !firebaseUser) return;
      const tId = activeWorkspaceTenantId;
      const ownerUid = firebaseUser.uid;
      void createNotificationsBatchInFirestore(incoming, tId, ownerUid).catch((err) => {
        console.warn('[MainProject] Aviso ao gravar notificações:', err);
      });
    },
    [activeWorkspaceTenantId, firebaseUser]
  );

  const teamsById = useMemo(
    () => Object.fromEntries(tenantTeams.map((t) => [t.id, t])),
    [tenantTeams]
  );
  const usersById = useMemo(
    () => Object.fromEntries(tenantUsers.map((u) => [u.id, u])),
    [tenantUsers]
  );
  const projectsById = useMemo(
    () => Object.fromEntries(tenantProjects.map((p) => [p.id, p])),
    [tenantProjects]
  );
  const listsById = useMemo(
    () => Object.fromEntries(tenantLists.map((l) => [l.id, l])),
    [tenantLists]
  );
  const itemsById = useMemo(
    () => Object.fromEntries(tenantItems.map((i) => [i.id, i])),
    [tenantItems]
  );

  const progressMap = useMemo(() => computeAllProgress(tenantItems), [tenantItems]);

  const archivedCompletedTenantItems = useMemo(
    () =>
      tenantItems.filter(
        (i) => archivedListIds.has(i.listId) && (progressMap[i.id]?.isCompleted ?? i.completed)
      ),
    [tenantItems, archivedListIds, progressMap]
  );

  useEffect(() => {
    if (
      !activeWorkspaceTenantId ||
      hydratedItemsTenantId !== activeWorkspaceTenantId ||
      isTenantBlocked ||
      workspaceActor.role !== 'operador'
    ) {
      return;
    }
    const storageKey = `effort_reminder_seen:${activeWorkspaceTenantId}:${workspaceActor.id}`;
    try {
      if (window.sessionStorage.getItem(storageKey) === '1') {
        return;
      }
    } catch {
      // sessionStorage pode estar indisponível em contextos restritos
    }
    const missing = getMissingEffortItemsForUser({
      items: activeTenantItems,
      projectsById,
      user: workspaceActor,
      progressMap,
      effortConfig: activeEffortConfig,
    });
    if (missing.length > 0) {
      try {
        window.sessionStorage.setItem(storageKey, '1');
      } catch {
        // noop
      }
      setMissingEffortModalIds(missing.map((it) => it.id));
    }
  }, [
    activeWorkspaceTenantId,
    hydratedItemsTenantId,
    isTenantBlocked,
    workspaceActor,
    activeTenantItems,
    projectsById,
    progressMap,
    activeEffortConfig,
  ]);

  const assignedProjectIdsForAssistente = useMemo(() => {
    if (workspaceActor.role !== 'assistente') return [];
    const set = new Set<string>();
    for (const item of activeTenantItems) {
      if (item.assigneeId === workspaceActor.id) {
        set.add(item.projectId);
      }
    }
    return Array.from(set);
  }, [workspaceActor.role, workspaceActor.id, activeTenantItems]);

  const visibleProjects = useMemo(() => {
    const assignedSet = new Set(assignedProjectIdsForAssistente);
    return tenantProjects.filter(
      (p) =>
        isProjectVisibleToUser(p, workspaceActor) ||
        (workspaceActor.role === 'assistente' && assignedSet.has(p.id))
    );
  }, [tenantProjects, workspaceActor, assignedProjectIdsForAssistente]);

  const visibleTeamsForScope = useMemo(() => {
    if (workspaceActor.role === 'gestor') {
      return tenantTeams;
    }
    const visibleTeamIds = new Set(visibleProjects.map((p) => p.teamId));
    return tenantTeams.filter((t) => visibleTeamIds.has(t.id));
  }, [tenantTeams, visibleProjects, workspaceActor.role]);

  const effectiveProjectScope: ScopeMode =
    workspaceActor.role === 'assistente' ? 'minhas_tarefas' : projectScope;

  useEffect(() => {
    if (workspaceActor.role === 'assistente') {
      if (scope !== 'minhas_tarefas') setScope('minhas_tarefas');
      if (projectScope !== 'minhas_tarefas') setProjectScope('minhas_tarefas');
    }
  }, [workspaceActor.role, scope, projectScope]);

  useEffect(() => {
    if (!tenantsLoaded) return;
    if (currentUser.role === 'superadmin') {
      if (activeSection !== 'tenants' && !subscribedTenantId) {
        setActiveSection('tenants');
      }
      return;
    }
    if (activeSection === 'tenants') {
      setActiveSection(visibleProjects.length > 0 ? 'project' : 'teams');
    }
  }, [tenantsLoaded, currentUser.role, activeSection, subscribedTenantId, visibleProjects.length]);

  const activeProject =
    visibleProjects.find((p) => p.id === selectedProjectId) ?? visibleProjects[0];
  const activeTeam =
    activeSection === 'team'
      ? tenantTeams.find((t) => t.id === selectedTeamId) ?? tenantTeams[0]
      : activeProject
        ? tenantTeams.find((t) => t.id === activeProject.teamId)
        : tenantTeams[0];

  const logActivity = (
    action: string,
    detail: string,
    projectId?: string,
    itemId?: string,
    baseItems?: WorkItem[],
    prevBaselineItems?: WorkItem[]
  ) => {
    const tId = activeWorkspaceTenantId ?? undefined;
    const entry: ActivityEntry = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: tId,
      timestamp: nowTimestamp(),
      actorId: currentUser.id,
      actorName: currentUser.name,
      action,
      detail,
      projectId,
      itemId,
    };
    setProjectActivity((prev) => [entry, ...prev]);
    if (tId && firebaseUser) {
      const { ownerUid, memberUids } = getTenantOwnerAndMembers(tId);
      void createActivityInFirestore(entry, tId, ownerUid, memberUids).catch((err) => {
        setProjectActivity((prev) => prev.filter((a) => a.id !== entry.id));
        setSyncError(formatActionError(err, 'Falha ao registrar movimentação no servidor.'));
      });
    }
    const prevSnapshot = prevBaselineItems ?? itemsRef.current;
    if (itemId) {
      const source = baseItems ?? prevSnapshot;
      if (!validateItemsBeforeMutation(source, 'logActivity', { targetIds: [itemId] })) {
        return source;
      }
      const nextItems = source.map((it) =>
        it.id === itemId ? { ...it, history: [entry, ...it.history] } : it
      );
      itemsRef.current = nextItems;
      setItems(nextItems, 'logActivity');
      if (tId) {
        persistItemsDiff(prevSnapshot, nextItems, tId);
      }
      return nextItems;
    }
    if (baseItems && tId) {
      itemsRef.current = baseItems;
      persistItemsDiff(prevSnapshot, baseItems, tId);
    }
    return baseItems;
  };

  const handleEnterTenant = (tenantId: string) => {
    if (!isBootstrappedSuperAdmin || !tenants.some((t) => t.id === tenantId)) return;
    if (tenantId !== subscribedTenantId) {
      if (subscribedTenantId) {
        void itemsPersisterRef.current?.flush(subscribedTenantId);
      }
      resetTenantWorkspaceState();
    } else {
      setDrawerItemId(null);
      setModal({ kind: 'none' });
      setFilters({
        teamId: 'all',
        projectId: 'all',
        assigneeId: 'all',
        allocatedTo: 'all',
        dueFilter: 'all',
        statusFilter: 'not_closed',
        search: '',
        globalSearch: false,
      });
      setSelectedTeamId('');
      setSelectedProjectId('');
      setSelectedListId(null);
    }
    if (tenantId !== activeTenantId) {
      setActiveTenantId(tenantId);
      if (firebaseUser) {
        void saveActiveTenantPreference(firebaseUser.uid, tenantId);
      }
    }
    setProjectTab('overview');
    setTeamTab('overview');
    setScope('projetos_associados');
    setProjectScope('projetos_associados');
    setActiveSection('project');
  };

  const handleExitTenant = () => {
    setDrawerItemId(null);
    setModal({ kind: 'none' });
    setActiveSection('tenants');
  };

  const applyRecurrenceSpawns = (
    prevSnapshot: WorkItem[],
    completedItems: WorkItem[],
    completedIds: string[]
  ): { nextItems: WorkItem[]; spawnedItems: WorkItem[] } => {
    if (completedIds.length === 0) {
      return { nextItems: completedItems, spawnedItems: [] };
    }
    const prevById = new Map(prevSnapshot.map((i) => [i.id, i]));
    const existingIds = new Set(completedItems.map((i) => i.id));
    let workingItems = completedItems;
    const spawnedItems: WorkItem[] = [];
    const stamp = nowTimestamp();

    for (const id of completedIds) {
      const prevItem = prevById.get(id);
      if (!prevItem) continue;
      const list = listsById[prevItem.listId];
      if (!shouldSpawnNextRecurringItem({ prevItem, nextCompleted: true, list })) {
        continue;
      }

      let newId = `item-rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      while (existingIds.has(newId)) {
        newId = `item-rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      }
      existingIds.add(newId);

      const siblingsCount = workingItems.filter(
        (it) => it.listId === prevItem.listId && it.parentId === prevItem.parentId
      ).length;

      const { updatedSourceRecurrence, nextItem } = buildNextRecurringWorkItem({
        sourceItem: prevItem,
        newId,
        order: siblingsCount + 1,
        referenceDateISO: todayISO,
        actorId: workspaceActor.id,
        actorName: workspaceActor.name,
        timestamp: stamp,
      });

      workingItems = workingItems.map((it) =>
        it.id === prevItem.id ? { ...it, recurrence: updatedSourceRecurrence } : it
      );
      workingItems = [...workingItems, nextItem];
      spawnedItems.push(nextItem);
    }

    return { nextItems: workingItems, spawnedItems };
  };

  const persistSpawnedRecurringItems = (spawnedItems: WorkItem[], sourceLabel?: string) => {
    if (spawnedItems.length === 0 || !activeWorkspaceTenantId) return;
    const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
    const tId = activeWorkspaceTenantId;
    if (spawnedItems.length === 1) {
      const single = spawnedItems[0];
      void createWorkItemInFirestore(single, tId, ownerUid, memberUids).catch((err) => {
        setItems((prev) => prev.filter((it) => it.id !== single.id), 'recurrence:rollback');
        setSyncError(formatActionError(err, 'Falha ao salvar a próxima ocorrência recorrente.'));
      });
    } else {
      void createWorkItemsBatchInFirestore(spawnedItems, tId, ownerUid, memberUids).catch((err) => {
        const spawnedIdSet = new Set(spawnedItems.map((s) => s.id));
        setItems((prev) => prev.filter((it) => !spawnedIdSet.has(it.id)), 'recurrence:rollback');
        setSyncError(formatActionError(err, 'Falha ao salvar as próximas ocorrências recorrentes.'));
      });
    }
    const first = spawnedItems[0];
    const freqLabel = first.recurrence?.frequency
      ? RECURRENCE_SHORT_LABEL[first.recurrence.frequency]
      : 'recorrente';
    logActivity(
      'Ocorrência recorrente gerada',
      spawnedItems.length === 1
        ? `Gerou automaticamente a próxima ocorrência (${freqLabel}) de "${sourceLabel ?? first.name}" para ${first.dueDate ?? 'sem prazo'}.`
        : `Gerou automaticamente ${spawnedItems.length} próximas ocorrências recorrentes.`,
      first.projectId
    );
  };

  const handleToggleComplete = (itemId: string) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    if (!validateItemsBeforeMutation(prevSnapshot, 'handleToggleComplete', { targetIds: [itemId] })) {
      return;
    }
    const currentById = Object.fromEntries(prevSnapshot.map((i) => [i.id, i]));
    const target = currentById[itemId];
    if (
      !target ||
      !canMutateTenantProject(workspaceActor, projectsById[target.projectId], isTenantBlocked) ||
      !canToggleCompletion(workspaceActor.role, target, workspaceActor.id)
    ) {
      return;
    }
    const nextCompleted = !target.completed;
    const liveProgressMap = computeAllProgress(prevSnapshot);
    if (
      nextCompleted &&
      (getDependencySummary(itemId, prevSnapshot, currentById, liveProgressMap).isFinishBlocked ||
        getChecklistCompletionBlock(itemId, prevSnapshot).blocked)
    ) {
      return;
    }
    const impedimentResolveMeta = {
      resolvedAt: nowTimestamp(),
      resolvedByName: workspaceActor.name,
    };
    const toggledItems = toggleWorkItemCompletion(prevSnapshot, itemId, nextCompleted, todayISO, {
      impedimentResolveMeta,
    });
    const { nextItems, spawnedItems } = nextCompleted
      ? applyRecurrenceSpawns(prevSnapshot, toggledItems, [itemId])
      : { nextItems: toggledItems, spawnedItems: [] };
    itemsRef.current = nextItems;
    setItems(nextItems, 'handleToggleComplete');
    logActivity(
      nextCompleted ? 'Atividade concluída' : 'Atividade reaberta',
      `${nextCompleted ? 'Concluiu' : 'Reabriu'} "${target.name}".`,
      target.projectId,
      target.id,
      nextItems,
      prevSnapshot
    );
    if (spawnedItems.length > 0) {
      persistSpawnedRecurringItems(spawnedItems, target.name);
    }
  };

  const handleChangeItemStatus = (itemId: string, nextStatus: ItemStatus) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    if (!validateItemsBeforeMutation(prevSnapshot, 'handleChangeItemStatus', { targetIds: [itemId] })) {
      return;
    }
    const currentById = Object.fromEntries(prevSnapshot.map((i) => [i.id, i]));
    const target = currentById[itemId];
    if (
      !target ||
      !canMutateTenantProject(workspaceActor, projectsById[target.projectId], isTenantBlocked) ||
      !canEditOperationalFields(
        workspaceActor.role,
        target,
        workspaceActor.id,
        projectsById[target.projectId]
      )
    ) {
      return;
    }

    const isExecutor = canToggleCompletion(workspaceActor.role, target, workspaceActor.id);
    if (nextStatus === 'concluido' || nextStatus === 'encerrado' || target.completed) {
      if (!isExecutor) return;
    }

    const liveProgressMap = computeAllProgress(prevSnapshot);
    const depSummary = getDependencySummary(itemId, prevSnapshot, currentById, liveProgressMap);

    if (nextStatus === 'concluido') {
      if (depSummary.isFinishBlocked || getChecklistCompletionBlock(itemId, prevSnapshot).blocked) {
        return;
      }
      const impedimentResolveMeta = {
        resolvedAt: nowTimestamp(),
        resolvedByName: workspaceActor.name,
      };
      const toggledItems = !target.completed
        ? toggleWorkItemCompletion(prevSnapshot, itemId, true, todayISO, {
            impedimentResolveMeta,
          })
        : reconcileAncestorCompletion(
            prevSnapshot.map((it) =>
              it.id === itemId
                ? resolveOpenImpedimentsOnItem(
                    {
                      ...it,
                      status: 'concluido' as const,
                      completedDate: it.completedDate ?? todayISO,
                    },
                    impedimentResolveMeta
                  )
                : it
            ),
            [target.parentId],
            todayISO,
            impedimentResolveMeta
          );
      const { nextItems, spawnedItems } = !target.completed
        ? applyRecurrenceSpawns(prevSnapshot, toggledItems, [itemId])
        : { nextItems: toggledItems, spawnedItems: [] };
      itemsRef.current = nextItems;
      setItems(nextItems, 'handleChangeItemStatus');
      logActivity(
        'Atividade concluída',
        `Moveu "${target.name}" para Concluído.`,
        target.projectId,
        target.id,
        nextItems,
        prevSnapshot
      );
      if (spawnedItems.length > 0) {
        persistSpawnedRecurringItems(spawnedItems, target.name);
      }
      return;
    }

    if (nextStatus === 'encerrado') {
      if (depSummary.isFinishBlocked) {
        return;
      }
      const toggled = target.completed
        ? toggleWorkItemCompletion(prevSnapshot, itemId, false, todayISO)
        : prevSnapshot;
      const nextItems = reconcileAncestorCompletion(
        toggled.map((it) =>
          it.id === itemId
            ? {
                ...it,
                status: 'encerrado' as const,
                completed: false,
                completedDate: it.completedDate ?? todayISO,
              }
            : it
        ),
        [target.parentId],
        todayISO
      );
      itemsRef.current = nextItems;
      setItems(nextItems, 'handleChangeItemStatus');
      logActivity(
        'Atividade encerrada',
        `Atualizou "${target.name}" para Encerrado.`,
        target.projectId,
        target.id,
        nextItems,
        prevSnapshot
      );
      return;
    }

    if (
      (nextStatus === 'em_andamento' || nextStatus === 'revisao') &&
      depSummary.isStartBlocked
    ) {
      return;
    }

    const toggled = target.completed
      ? toggleWorkItemCompletion(prevSnapshot, itemId, false, todayISO)
      : prevSnapshot;
    const nextItems = reconcileAncestorCompletion(
      toggled.map((it) =>
        it.id === itemId
          ? { ...it, status: nextStatus, completed: false, completedDate: null }
          : it
      ),
      [target.parentId],
      todayISO
    );
    itemsRef.current = nextItems;
    setItems(nextItems, 'handleChangeItemStatus');
    logActivity(
      'Status alterado',
      `Atualizou "${target.name}" para ${nextStatus.replace('_', ' ')}.`,
      target.projectId,
      target.id,
      nextItems,
      prevSnapshot
    );
  };

  const handleAssumeItem = (itemId: string) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    if (!validateItemsBeforeMutation(prevSnapshot, 'handleAssumeItem', { targetIds: [itemId] })) {
      return;
    }
    const target = prevSnapshot.find((i) => i.id === itemId);
    if (
      !target ||
      !canMutateTenantProject(workspaceActor, projectsById[target.projectId], isTenantBlocked) ||
      !canAssumeItem(workspaceActor.role, projectsById[target.projectId], workspaceActor)
    ) {
      return;
    }
    const nextItems = prevSnapshot.map((it) =>
      it.id === itemId
        ? {
            ...it,
            assigneeId: workspaceActor.id,
            status: it.status === 'pendente' ? ('em_andamento' as const) : it.status,
          }
        : it
    );
    itemsRef.current = nextItems;
    setItems(nextItems, 'handleAssumeItem');
    logActivity(
      'Atividade assumida',
      `${workspaceActor.name} assumiu a responsabilidade por "${target.name}".`,
      target.projectId,
      target.id,
      nextItems,
      prevSnapshot
    );
  };

  const handleUpdateItem = (
    itemId: string,
    patch: Partial<WorkItem>,
    logAction?: string,
    logDetail?: string
  ) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    if (!validateItemsBeforeMutation(prevSnapshot, 'handleUpdateItem', { targetIds: [itemId] })) {
      return;
    }
    const currentById = Object.fromEntries(prevSnapshot.map((i) => [i.id, i]));
    const target = currentById[itemId];
    if (
      !target ||
      !canMutateTenantProject(workspaceActor, projectsById[target.projectId], isTenantBlocked)
    ) {
      return;
    }

    const targetList = listsById[target.listId];
    const gov = getProjectGovernance(target.projectId);
    const targetListVersioned = isListVersioned(targetList);

    const touchesStructuralSchedule =
      patch.itemType !== undefined ||
      patch.name !== undefined ||
      patch.weight !== undefined ||
      patch.dueDate !== undefined ||
      patch.startDate !== undefined;

    if (
      touchesStructuralSchedule &&
      !canEditScheduleStructure(
        workspaceActor.role,
        gov.status,
        targetListVersioned,
        projectsById[target.projectId],
        workspaceActor
      )
    ) {
      return;
    }

    if (patch.itemType !== undefined && !getAllowedItemTypesForList(targetList).includes(patch.itemType)) {
      return;
    }

    if (patch.weight !== undefined && (!Number.isFinite(patch.weight) || patch.weight <= 0)) {
      return;
    }

    if (patch.assigneeId !== undefined) {
      if (!canReassignTask(workspaceActor.role, projectsById[target.projectId], workspaceActor)) {
        return;
      }
      if (patch.assigneeId !== null) {
        const targetAssignee = usersById[patch.assigneeId];
        if (!targetAssignee || !canBeAssignedToTask(targetAssignee.role)) {
          return;
        }
      }
    }

    if (patch.breakdownEnabled !== undefined || patch.breakdownItems !== undefined) {
      if (
        !canEditBreakdown(
          workspaceActor.role,
          target,
          workspaceActor.id,
          projectsById[target.projectId]
        )
      ) {
        return;
      }
    }

    if (
      patch.completedDate !== undefined &&
      patch.completedDate !== null &&
      !/^\d{4}-\d{2}-\d{2}$/.test(patch.completedDate)
    ) {
      return;
    }

    if (
      patch.effortSize !== undefined &&
      patch.effortSize !== null &&
      !isValidEffortSize(patch.effortSize)
    ) {
      return;
    }

    if (
      patch.estimatedHours !== undefined &&
      patch.estimatedHours !== null &&
      (typeof patch.estimatedHours !== 'number' ||
        !Number.isFinite(patch.estimatedHours) ||
        patch.estimatedHours < 0 ||
        patch.estimatedHours > 2000)
    ) {
      return;
    }

    const touchesOperational =
      patch.status !== undefined ||
      patch.priority !== undefined ||
      patch.description !== undefined ||
      patch.completed !== undefined ||
      patch.completedDate !== undefined ||
      patch.timeLogs !== undefined ||
      patch.recurrence !== undefined ||
      patch.effortSize !== undefined ||
      patch.estimatedHours !== undefined;
    if (
      touchesOperational &&
      !canEditOperationalFields(
        workspaceActor.role,
        target,
        workspaceActor.id,
        projectsById[target.projectId]
      )
    ) {
      return;
    }

    const resultingItemType = patch.itemType ?? target.itemType;
    if (patch.recurrence && !canItemTypeUseRecurrence(resultingItemType, targetList)) {
      return;
    }

    const touchesCompletionBoundary =
      patch.completed !== undefined ||
      patch.status === 'concluido' ||
      patch.status === 'encerrado' ||
      (target.completed && patch.status !== undefined);
    if (
      touchesCompletionBoundary &&
      !canToggleCompletion(workspaceActor.role, target, workspaceActor.id)
    ) {
      return;
    }

    const liveProgressMap = computeAllProgress(prevSnapshot);
    const depSummary = getDependencySummary(itemId, prevSnapshot, currentById, liveProgressMap);
    const checklistBlock = getChecklistCompletionBlock(itemId, prevSnapshot);
    if (
      (patch.completed === true || patch.status === 'concluido' || patch.status === 'encerrado') &&
      depSummary.isFinishBlocked
    ) {
      return;
    }
    if ((patch.completed === true || patch.status === 'concluido') && checklistBlock.blocked) {
      return;
    }
    if (
      (patch.status === 'em_andamento' || patch.status === 'revisao') &&
      depSummary.isStartBlocked
    ) {
      return;
    }

    const normalizedPatch: Partial<WorkItem> = { ...patch };
    if (resultingItemType !== 'tarefa' && (target.recurrence || normalizedPatch.recurrence)) {
      normalizedPatch.recurrence = null;
    }
    if (patch.completedDate === undefined) {
      if (patch.status === 'encerrado') {
        normalizedPatch.completedDate = target.completedDate ?? todayISO;
      } else if (
        patch.status !== undefined &&
        patch.status !== 'concluido' &&
        patch.completed !== true
      ) {
        normalizedPatch.completedDate = null;
      }
    }

    const hasChildren = prevSnapshot.some((it) => it.parentId === itemId);
    const breakdownTransition = resolveBreakdownCompletionTransition({
      target,
      patch: normalizedPatch,
      hasChildren,
      isFinishBlocked: depSummary.isFinishBlocked || checklistBlock.blocked,
      todayISO,
    });
    const finalPatch = breakdownTransition.patch;

    const impedimentResolveMeta = {
      resolvedAt: nowTimestamp(),
      resolvedByName: workspaceActor.name,
    };
    let baseNextItems: WorkItem[];
    if (finalPatch.completed !== undefined && finalPatch.completed !== target.completed) {
      const merged = prevSnapshot.map((it) =>
        it.id === itemId ? { ...it, ...finalPatch } : it
      );
      baseNextItems = toggleWorkItemCompletion(merged, itemId, finalPatch.completed, todayISO, {
        syncBreakdownItems: !breakdownTransition.autoReopened,
        impedimentResolveMeta,
      });
    } else {
      const completesItem = finalPatch.status === 'concluido' || finalPatch.completed === true;
      const mapped = prevSnapshot.map((it) => {
        if (it.id !== itemId) return it;
        const mergedItem = { ...it, ...finalPatch };
        return completesItem
          ? resolveOpenImpedimentsOnItem(mergedItem, impedimentResolveMeta)
          : mergedItem;
      });
      baseNextItems =
        finalPatch.status !== undefined ||
        finalPatch.breakdownItems !== undefined ||
        finalPatch.breakdownEnabled !== undefined
          ? reconcileAncestorCompletion(mapped, [target.parentId], todayISO, impedimentResolveMeta)
          : mapped;
    }

    const completedNow = finalPatch.completed === true && !target.completed;
    const { nextItems, spawnedItems } = completedNow
      ? applyRecurrenceSpawns(prevSnapshot, baseNextItems, [itemId])
      : { nextItems: baseNextItems, spawnedItems: [] };

    itemsRef.current = nextItems;
    setItems(nextItems, 'handleUpdateItem');

    const effectiveLogAction = breakdownTransition.autoCompleted
      ? 'Atividade concluída via assentamentos'
      : breakdownTransition.autoReopened
        ? (logAction ?? 'Atividade reaberta via assentamentos')
        : logAction;
    const effectiveLogDetail = breakdownTransition.autoCompleted
      ? logDetail
        ? `${logDetail} Todos os assentamentos foram finalizados e "${target.name}" foi concluída automaticamente.`
        : `Todos os assentamentos de "${target.name}" foram finalizados e a atividade foi concluída automaticamente.`
      : breakdownTransition.autoReopened
        ? logDetail
          ? `${logDetail} "${target.name}" foi reaberta automaticamente.`
          : `Um assentamento de "${target.name}" foi reaberto e "${target.name}" foi reaberta automaticamente.`
        : logDetail;

    if (effectiveLogAction && effectiveLogDetail) {
      logActivity(
        effectiveLogAction,
        effectiveLogDetail,
        target.projectId,
        target.id,
        nextItems,
        prevSnapshot
      );
    } else if (activeWorkspaceTenantId) {
      persistItemsDiff(prevSnapshot, nextItems, activeWorkspaceTenantId);
    }

    // Emit notifications for reassignment
    if (activeWorkspaceTenantId && firebaseUser) {
      const pendingNotifs: UserNotification[] = [];
      const stamp = nowTimestamp();
      if (
        patch.assigneeId !== undefined &&
        patch.assigneeId !== target.assigneeId &&
        patch.assigneeId !== null
      ) {
        const assigneeUser = usersById[patch.assigneeId];
        if (assigneeUser) {
          const asgNotif = buildAssignmentNotification({
            tenantId: activeWorkspaceTenantId,
            actor: workspaceActor,
            actorUid: firebaseUser.uid,
            recipient: assigneeUser,
            recipientUid: resolveUserUid(assigneeUser.id),
            item: {
              id: target.id,
              name: patch.name ?? target.name,
              projectId: target.projectId,
              listId: target.listId,
            },
            project: projectsById[target.projectId],
            timestamp: stamp,
          });
          if (asgNotif) pendingNotifs.push(asgNotif);
        }
      }
      if (pendingNotifs.length > 0) {
        dispatchNotifications(pendingNotifs);
      }
    }
    if (spawnedItems.length > 0) {
      persistSpawnedRecurringItems(spawnedItems, target.name);
    }
  };

  const handleQuickCreateItem = (data: {
    id?: string;
    projectId: string;
    listId: string;
    parentId: string | null;
    itemType: ItemType;
    name: string;
  }): string => {
    const trimmedName = data.name.trim();
    if (!trimmedName) {
      return '';
    }
    const prevSnapshot = itemsRef.current;
    const targetList = listsById[data.listId];
    if (
      isTenantBlocked ||
      !targetList ||
      targetList.projectId !== data.projectId ||
      !canMutateTenantProject(workspaceActor, projectsById[data.projectId], isTenantBlocked)
    ) {
      return '';
    }
    const gov = getProjectGovernance(data.projectId);
    if (
      !canCreateItemsInList(
        workspaceActor.role,
        gov.status,
        targetList,
        projectsById[data.projectId],
        workspaceActor
      )
    ) {
      return '';
    }
    const allowedTypes = getAllowedItemTypesForList(targetList);
    const effectiveItemType: ItemType = allowedTypes.includes(data.itemType)
      ? data.itemType
      : allowedTypes[0];

    const existingIds = new Set(prevSnapshot.map((i) => i.id));
    const rawCandidateId = data.id?.trim();
    if (rawCandidateId && existingIds.has(rawCandidateId)) {
      console.error(
        `[WorkItem ID Validation] ID candidato "${rawCandidateId}" já existe na lista items antes de "handleQuickCreateItem". Gerando novo ID exclusivo.`,
        { rawCandidateId, name: trimmedName, listId: data.listId }
      );
    }
    let newId =
      rawCandidateId && !existingIds.has(rawCandidateId)
        ? rawCandidateId
        : `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    while (existingIds.has(newId)) {
      newId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    }
    const siblings = prevSnapshot.filter(
      (i) => i.listId === data.listId && i.parentId === data.parentId
    );
    const tId = activeWorkspaceTenantId ?? '';
    const newItem: WorkItem = {
      id: newId,
      tenantId: tId || undefined,
      projectId: data.projectId,
      listId: data.listId,
      parentId: data.parentId,
      itemType: effectiveItemType,
      name: trimmedName,
      weight: effectiveItemType === 'etapa' ? 1 : undefined,
      startDate: null,
      dueDate: null,
      completedDate: null,
      assigneeId: null,
      description: '',
      checklist: [],
      breakdownEnabled: false,
      breakdownItems: [],
      priority: 'normal',
      status: 'pendente',
      completed: false,
      attachments: [],
      timeLogs: [],
      blockedByIds: [],
      dependencies: [],
      history: [
        {
          id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowTimestamp(),
          actorId: currentUser.id,
          actorName: currentUser.name,
          action: 'Ação criada',
          detail: `Criou ${effectiveItemType} "${trimmedName}".`,
        },
      ],
      order: siblings.length + 1,
    };
    if (
      !validateItemsBeforeMutation(prevSnapshot, 'handleQuickCreateItem', {
        incomingItems: [newItem],
      })
    ) {
      return '';
    }
    const rawWithNew = prevSnapshot.some((it) => it.id === newItem.id)
      ? prevSnapshot
      : [...prevSnapshot, newItem];
    const nextWithNew = newItem.parentId
      ? reconcileAncestorCompletion(rawWithNew, [newItem.parentId], todayISO)
      : rawWithNew;
    itemsRef.current = nextWithNew;
    setItems(nextWithNew, 'handleQuickCreateItem');
    if (tId) {
      const { ownerUid, memberUids } = getTenantOwnerAndMembers(tId);
      void createWorkItemInFirestore(newItem, tId, ownerUid, memberUids).catch((err) => {
        setItems((prev) => prev.filter((it) => it.id !== newItem.id), 'handleQuickCreateItem:rollback');
        setSyncError(formatActionError(err, 'Sem permissão ou falha ao salvar o item no servidor.'));
      });
      if (newItem.parentId && nextWithNew !== rawWithNew) {
        persistItemsDiff(rawWithNew, nextWithNew, tId);
      }
    }
    logActivity('Ação criada', `Criou "${trimmedName}".`, data.projectId);
    return newId;
  };

  const handleAddBlockingLink = (
    blockerId: string,
    blockedId: string,
    type: DependencyType = 'FS'
  ) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    if (
      !validateItemsBeforeMutation(prevSnapshot, 'handleAddBlockingLink', {
        targetIds: [blockerId, blockedId],
      })
    ) {
      return;
    }
    const currentById = Object.fromEntries(prevSnapshot.map((i) => [i.id, i]));
    const blocker = currentById[blockerId];
    const blocked = currentById[blockedId];
    if (
      !blocker ||
      !blocked ||
      blocker.projectId !== blocked.projectId ||
      !canMutateTenantProject(workspaceActor, projectsById[blocked.projectId], isTenantBlocked)
    ) {
      return;
    }
    const gov = getProjectGovernance(blocked.projectId);
    const blockedListVersioned = isListVersioned(listsById[blocked.listId]);
    const blockerListVersioned = isListVersioned(listsById[blocker.listId]);
    if (
      !canManageDependencies(
        workspaceActor.role,
        gov.status,
        blockedListVersioned,
        projectsById[blocked.projectId],
        workspaceActor
      ) ||
      !canManageDependencies(
        workspaceActor.role,
        gov.status,
        blockerListVersioned,
        projectsById[blocked.projectId],
        workspaceActor
      )
    ) {
      return;
    }
    const nextItems = addBlockingLink(prevSnapshot, blockerId, blockedId, type);
    if (nextItems === prevSnapshot) return;

    const tId = activeWorkspaceTenantId;
    const stamp = nowTimestamp();
    const baseRand = Math.random().toString(36).slice(2, 6);
    const blockedHistoryEntry = {
      id: `act-${Date.now()}-${baseRand}-d`,
      timestamp: stamp,
      actorId: currentUser.id,
      actorName: currentUser.name,
      action: 'Dependência adicionada',
      detail: `Dependência [${type}] vinculada a "${blocker.name}".`,
    };
    const blockerHistoryEntry = {
      id: `act-${Date.now()}-${baseRand}-s`,
      timestamp: stamp,
      actorId: currentUser.id,
      actorName: currentUser.name,
      action: 'Dependência adicionada',
      detail: `Passou a restringir [${type}] "${blocked.name}".`,
    };
    const nextItemsWithHistory = nextItems.map((it) => {
      if (it.id === blocked.id) {
        return { ...it, history: [blockedHistoryEntry, ...it.history] };
      }
      if (it.id === blocker.id) {
        return { ...it, history: [blockerHistoryEntry, ...it.history] };
      }
      return it;
    });

    itemsRef.current = nextItemsWithHistory;
    setItems(nextItemsWithHistory, 'handleAddBlockingLink');
    logActivity(
      'Dependência adicionada',
      `"${blocker.name}" -> "${blocked.name}" (${type}).`,
      blocked.projectId,
      undefined,
      nextItemsWithHistory,
      prevSnapshot
    );
    if (tId) {
      void itemsPersisterRef.current?.flush(tId);
    }
  };

  const handleRemoveBlockingLink = (blockerId: string, blockedId: string) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    if (
      !validateItemsBeforeMutation(prevSnapshot, 'handleRemoveBlockingLink', {
        targetIds: [blockerId, blockedId],
      })
    ) {
      return;
    }
    const currentById = Object.fromEntries(prevSnapshot.map((i) => [i.id, i]));
    const blocker = currentById[blockerId];
    const blocked = currentById[blockedId];
    if (
      !blocker ||
      !blocked ||
      blocker.projectId !== blocked.projectId ||
      !canMutateTenantProject(workspaceActor, projectsById[blocked.projectId], isTenantBlocked)
    ) {
      return;
    }
    const gov = getProjectGovernance(blocked.projectId);
    const blockedListVersioned = isListVersioned(listsById[blocked.listId]);
    const blockerListVersioned = isListVersioned(listsById[blocker.listId]);
    if (
      !canManageDependencies(
        workspaceActor.role,
        gov.status,
        blockedListVersioned,
        projectsById[blocked.projectId],
        workspaceActor
      ) ||
      !canManageDependencies(
        workspaceActor.role,
        gov.status,
        blockerListVersioned,
        projectsById[blocked.projectId],
        workspaceActor
      )
    ) {
      return;
    }
    const nextItems = removeBlockingLink(prevSnapshot, blockerId, blockedId);
    const tId = activeWorkspaceTenantId;
    const stamp = nowTimestamp();
    const baseRand = Math.random().toString(36).slice(2, 6);
    const blockedHistoryEntry = {
      id: `act-${Date.now()}-${baseRand}-d`,
      timestamp: stamp,
      actorId: currentUser.id,
      actorName: currentUser.name,
      action: 'Dependência removida',
      detail: `Removido bloqueio de "${blocker.name}".`,
    };
    const blockerHistoryEntry = {
      id: `act-${Date.now()}-${baseRand}-s`,
      timestamp: stamp,
      actorId: currentUser.id,
      actorName: currentUser.name,
      action: 'Dependência removida',
      detail: `Deixou de bloquear "${blocked.name}".`,
    };
    const nextItemsWithHistory = nextItems.map((it) => {
      if (it.id === blocked.id) {
        return { ...it, history: [blockedHistoryEntry, ...it.history] };
      }
      if (it.id === blocker.id) {
        return { ...it, history: [blockerHistoryEntry, ...it.history] };
      }
      return it;
    });

    itemsRef.current = nextItemsWithHistory;
    setItems(nextItemsWithHistory, 'handleRemoveBlockingLink');
    logActivity(
      'Dependência removida',
      `Removeu o bloqueio de "${blocker.name}" sobre "${blocked.name}".`,
      blocked.projectId,
      undefined,
      nextItemsWithHistory,
      prevSnapshot
    );
    if (tId) {
      void itemsPersisterRef.current?.flush(tId);
    }
  };

  const handleAddChecklist = (itemId: string, title: string) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    if (!validateItemsBeforeMutation(prevSnapshot, 'handleAddChecklist', { targetIds: [itemId] })) {
      return;
    }
    const target = prevSnapshot.find((i) => i.id === itemId);
    const trimmed = title.trim();
    if (
      !target ||
      !trimmed ||
      !canMutateTenantProject(workspaceActor, projectsById[target.projectId], isTenantBlocked) ||
      !canEditOperationalFields(
        workspaceActor.role,
        target,
        workspaceActor.id,
        projectsById[target.projectId]
      )
    ) {
      return;
    }
    const newChk = {
      id: `chk-${Date.now()}`,
      title,
      completed: false,
    };
    const rawNextItems = prevSnapshot.map((it) =>
      it.id === itemId ? { ...it, checklist: [...it.checklist, newChk] } : it
    );
    const { nextItems } = reconcileChecklistMutation({
      items: rawNextItems,
      itemId,
      isFinishBlocked: false,
      todayISO,
      impedimentResolveMeta: {
        resolvedAt: nowTimestamp(),
        resolvedByName: workspaceActor.name,
      },
    });
    itemsRef.current = nextItems;
    setItems(nextItems, 'handleAddChecklist');
    logActivity(
      'Checklist obrigatório atualizado',
      `Adicionou item "${title}" ao checklist obrigatório.`,
      target.projectId,
      target.id,
      nextItems,
      prevSnapshot
    );
  };

  const handleToggleChecklist = (itemId: string, checklistId: string) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    if (!validateItemsBeforeMutation(prevSnapshot, 'handleToggleChecklist', { targetIds: [itemId] })) {
      return;
    }
    const target = prevSnapshot.find((i) => i.id === itemId);
    if (
      !target ||
      !canMutateTenantProject(workspaceActor, projectsById[target.projectId], isTenantBlocked) ||
      !canEditOperationalFields(
        workspaceActor.role,
        target,
        workspaceActor.id,
        projectsById[target.projectId]
      )
    ) {
      return;
    }
    const rawNextItems = prevSnapshot.map((it) =>
      it.id === itemId
        ? {
            ...it,
            checklist: it.checklist.map((c) =>
              c.id === checklistId ? { ...c, completed: !c.completed } : c
            ),
          }
        : it
    );
    const currentById = Object.fromEntries(rawNextItems.map((i) => [i.id, i]));
    const liveProgress = computeAllProgress(rawNextItems);
    const isFinishBlocked = getDependencySummary(
      itemId,
      rawNextItems,
      currentById,
      liveProgress
    ).isFinishBlocked;
    const { nextItems: reconciledItems, autoCompleted } = reconcileChecklistMutation({
      items: rawNextItems,
      itemId,
      isFinishBlocked,
      todayISO,
      impedimentResolveMeta: {
        resolvedAt: nowTimestamp(),
        resolvedByName: workspaceActor.name,
      },
    });
    const { nextItems, spawnedItems } = autoCompleted
      ? applyRecurrenceSpawns(prevSnapshot, reconciledItems, [itemId])
      : { nextItems: reconciledItems, spawnedItems: [] };
    itemsRef.current = nextItems;
    setItems(nextItems, 'handleToggleChecklist');
    if (autoCompleted) {
      logActivity(
        'Atividade concluída',
        `Checklist obrigatório de "${target.name}" concluído e atividade finalizada automaticamente.`,
        target.projectId,
        target.id,
        nextItems,
        prevSnapshot
      );
    } else if (activeWorkspaceTenantId) {
      persistItemsDiff(prevSnapshot, nextItems, activeWorkspaceTenantId);
    }
    if (spawnedItems.length > 0) {
      persistSpawnedRecurringItems(spawnedItems, target.name);
    }
  };

  const handleRemoveChecklist = (itemId: string, checklistId: string) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    if (!validateItemsBeforeMutation(prevSnapshot, 'handleRemoveChecklist', { targetIds: [itemId] })) {
      return;
    }
    const target = prevSnapshot.find((i) => i.id === itemId);
    if (
      !target ||
      !canMutateTenantProject(workspaceActor, projectsById[target.projectId], isTenantBlocked) ||
      !canEditOperationalFields(
        workspaceActor.role,
        target,
        workspaceActor.id,
        projectsById[target.projectId]
      )
    ) {
      return;
    }
    const rawNextItems = prevSnapshot.map((it) =>
      it.id === itemId
        ? { ...it, checklist: it.checklist.filter((c) => c.id !== checklistId) }
        : it
    );
    const currentById = Object.fromEntries(rawNextItems.map((i) => [i.id, i]));
    const liveProgress = computeAllProgress(rawNextItems);
    const isFinishBlocked = getDependencySummary(
      itemId,
      rawNextItems,
      currentById,
      liveProgress
    ).isFinishBlocked;
    const { nextItems: reconciledItems, autoCompleted } = reconcileChecklistMutation({
      items: rawNextItems,
      itemId,
      isFinishBlocked,
      todayISO,
      impedimentResolveMeta: {
        resolvedAt: nowTimestamp(),
        resolvedByName: workspaceActor.name,
      },
    });
    const { nextItems, spawnedItems } = autoCompleted
      ? applyRecurrenceSpawns(prevSnapshot, reconciledItems, [itemId])
      : { nextItems: reconciledItems, spawnedItems: [] };
    itemsRef.current = nextItems;
    setItems(nextItems, 'handleRemoveChecklist');
    if (activeWorkspaceTenantId) persistItemsDiff(prevSnapshot, nextItems, activeWorkspaceTenantId);
    if (spawnedItems.length > 0) {
      persistSpawnedRecurringItems(spawnedItems, target.name);
    }
  };

  const handleAddAttachment = (
    itemId: string,
    att: { name: string; fileType: string; sizeLabel: string; url?: string }
  ) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    if (!validateItemsBeforeMutation(prevSnapshot, 'handleAddAttachment', { targetIds: [itemId] })) {
      return;
    }
    const target = prevSnapshot.find((i) => i.id === itemId);
    if (
      !target ||
      !canMutateTenantProject(workspaceActor, projectsById[target.projectId], isTenantBlocked) ||
      !canUploadAttachment(
        workspaceActor.role,
        target,
        workspaceActor.id,
        projectsById[target.projectId]
      )
    ) {
      return;
    }
    const newAtt = {
      id: `att-${Date.now()}`,
      name: att.name,
      fileType: att.fileType,
      sizeLabel: att.sizeLabel,
      uploadedAt: todayISO,
      uploadedBy: currentUser.name,
      url: att.url,
    };
    const nextItems = prevSnapshot.map((it) =>
      it.id === itemId
        ? { ...it, attachments: [...it.attachments, newAtt] }
        : it
    );
    itemsRef.current = nextItems;
    setItems(nextItems, 'handleAddAttachment');
    logActivity(
      'Anexo enviado',
      `Anexou "${att.name}" em "${target.name}".`,
      target.projectId,
      target.id,
      nextItems,
      prevSnapshot
    );
    if (activeWorkspaceTenantId) {
      void itemsPersisterRef.current?.flush(activeWorkspaceTenantId);
    }
  };

  const handleRemoveAttachment = (itemId: string, attachmentId: string) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    if (!validateItemsBeforeMutation(prevSnapshot, 'handleRemoveAttachment', { targetIds: [itemId] })) {
      return;
    }
    const target = prevSnapshot.find((i) => i.id === itemId);
    if (
      !target ||
      !canMutateTenantProject(workspaceActor, projectsById[target.projectId], isTenantBlocked) ||
      !canUploadAttachment(
        workspaceActor.role,
        target,
        workspaceActor.id,
        projectsById[target.projectId]
      )
    ) {
      return;
    }
    const nextItems = prevSnapshot.map((it) =>
      it.id === itemId
        ? {
            ...it,
            attachments: it.attachments.filter((a) => a.id !== attachmentId),
          }
        : it
    );
    itemsRef.current = nextItems;
    setItems(nextItems, 'handleRemoveAttachment');
    if (activeWorkspaceTenantId) persistItemsDiff(prevSnapshot, nextItems, activeWorkspaceTenantId);
  };

  const handleMoveWorkItem = (draggedId: string, targetId: string, position: MovePosition) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    if (
      !validateItemsBeforeMutation(prevSnapshot, 'handleMoveWorkItem', {
        targetIds: [draggedId, targetId],
      })
    ) {
      return;
    }
    const dragged = prevSnapshot.find((i) => i.id === draggedId);
    const target = prevSnapshot.find((i) => i.id === targetId);
    if (
      !dragged ||
      !target ||
      dragged.listId !== target.listId ||
      dragged.projectId !== target.projectId ||
      !canMutateTenantProject(workspaceActor, projectsById[dragged.projectId], isTenantBlocked)
    ) {
      return;
    }
    const targetList = listsById[dragged.listId];
    const gov = getProjectGovernance(dragged.projectId);
    if (
      !canEditScheduleStructure(
        workspaceActor.role,
        gov.status,
        isListVersioned(targetList),
        projectsById[dragged.projectId],
        workspaceActor
      )
    ) {
      return;
    }
    const movedItems = moveWorkItemInList({
      items: prevSnapshot,
      draggedId,
      targetId,
      position,
      allowedItemTypes: getAllowedItemTypesForList(targetList),
    });
    if (movedItems === prevSnapshot) return;
    const movedDragged = movedItems.find((i) => i.id === draggedId);
    const nextItems = reconcileAncestorCompletion(
      movedItems,
      [dragged.parentId, movedDragged?.parentId],
      todayISO,
      { resolvedAt: nowTimestamp(), resolvedByName: workspaceActor.name }
    );
    itemsRef.current = nextItems;
    setItems(nextItems, 'handleMoveWorkItem');
    if (activeWorkspaceTenantId) {
      persistItemsDiff(prevSnapshot, nextItems, activeWorkspaceTenantId);
    }
  };

  const handleCreatePersonalDemand = (title: string) => {
    if (
      isTenantBlocked ||
      !activeWorkspaceTenantId ||
      !firebaseUser ||
      workspaceActor.role === 'visualizador'
    ) {
      return;
    }
    const trimmed = title.trim();
    if (!trimmed) return;
    const maxOrder = myPersonalDemands.reduce((max, d) => Math.max(max, d.order), 0);
    const newDemand: PersonalDemand = {
      id: `pd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: activeWorkspaceTenantId,
      ownerProfileId: workspaceActor.id,
      ownerUid: firebaseUser.uid,
      ownerName: workspaceActor.name,
      title: trimmed,
      completed: false,
      completedDate: null,
      order: maxOrder + 1,
      createdAt: todayISO,
    };
    setPersonalDemands((prev) => [...prev, newDemand]);
    void createPersonalDemandInFirestore(newDemand, activeWorkspaceTenantId, tenantGestorUids).catch(
      (err) => {
        setPersonalDemands((prev) => prev.filter((d) => d.id !== newDemand.id));
        setSyncError(formatActionError(err, 'Falha ao salvar demanda própria no servidor.'));
      }
    );
  };

  const handleTogglePersonalDemand = (demandId: string) => {
    if (isTenantBlocked || !activeWorkspaceTenantId || workspaceActor.role === 'visualizador') {
      return;
    }
    const existing = personalDemands.find((d) => d.id === demandId);
    if (!existing) return;
    const isOwner =
      existing.ownerProfileId === workspaceActor.id ||
      (firebaseUser && existing.ownerUid === firebaseUser.uid);
    if (!isOwner) return;

    const nextCompleted = !existing.completed;
    const updated: PersonalDemand = {
      ...existing,
      completed: nextCompleted,
      completedDate: nextCompleted ? todayISO : null,
    };
    setPersonalDemands((prev) => prev.map((d) => (d.id === demandId ? updated : d)));
    void updatePersonalDemandInFirestore(updated, activeWorkspaceTenantId, tenantGestorUids).catch(
      (err) => {
        setPersonalDemands((prev) => prev.map((d) => (d.id === demandId ? existing : d)));
        setSyncError(formatActionError(err, 'Falha ao atualizar demanda própria no servidor.'));
      }
    );
  };

  const handleUpdatePersonalDemandTitle = (demandId: string, nextTitle: string) => {
    if (isTenantBlocked || !activeWorkspaceTenantId || workspaceActor.role === 'visualizador') {
      return;
    }
    const trimmed = nextTitle.trim();
    if (!trimmed) return;
    const existing = personalDemands.find((d) => d.id === demandId);
    if (!existing || existing.title === trimmed) return;
    const isOwner =
      existing.ownerProfileId === workspaceActor.id ||
      (firebaseUser && existing.ownerUid === firebaseUser.uid);
    if (!isOwner) return;

    const updated: PersonalDemand = {
      ...existing,
      title: trimmed,
    };
    setPersonalDemands((prev) => prev.map((d) => (d.id === demandId ? updated : d)));
    void updatePersonalDemandInFirestore(updated, activeWorkspaceTenantId, tenantGestorUids).catch(
      (err) => {
        setPersonalDemands((prev) => prev.map((d) => (d.id === demandId ? existing : d)));
        setSyncError(formatActionError(err, 'Falha ao renomear demanda própria no servidor.'));
      }
    );
  };

  const handleDeletePersonalDemand = (demandId: string) => {
    if (isTenantBlocked || !activeWorkspaceTenantId || workspaceActor.role === 'visualizador') {
      return;
    }
    const existing = personalDemands.find((d) => d.id === demandId);
    if (!existing) return;
    const isOwner =
      existing.ownerProfileId === workspaceActor.id ||
      (firebaseUser && existing.ownerUid === firebaseUser.uid);
    if (!isOwner) return;

    setPersonalDemands((prev) => prev.filter((d) => d.id !== demandId));
    void deletePersonalDemandInFirestore(activeWorkspaceTenantId, demandId).catch((err) => {
      setPersonalDemands((prev) => [...prev, existing].sort((a, b) => a.order - b.order));
      setSyncError(formatActionError(err, 'Falha ao excluir demanda própria no servidor.'));
    });
  };

  const handleAddManualHistory = (itemId: string, note: string) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    const target = prevSnapshot.find((i) => i.id === itemId);
    const trimmed = note.trim();
    if (
      !target ||
      !trimmed ||
      !canMutateTenantProject(workspaceActor, projectsById[target.projectId], isTenantBlocked)
    ) {
      return;
    }
    if (
      !canAddManualHistory(
        workspaceActor.role,
        target,
        workspaceActor.id,
        projectsById[target.projectId]
      )
    ) {
      return;
    }

    logActivity(
      'Movimentação',
      trimmed,
      target.projectId,
      target.id,
      prevSnapshot,
      prevSnapshot
    );
  };

  const handleAddComment = (itemId: string, text: string) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    const target = prevSnapshot.find((i) => i.id === itemId);
    const trimmed = text.trim();
    if (
      !target ||
      !trimmed ||
      !canMutateTenantProject(workspaceActor, projectsById[target.projectId], isTenantBlocked)
    ) {
      return;
    }
    const isMentionedInItem = isUserMentionedInItem(target, workspaceActor, tenantUsers);
    const canPostAsMentioned =
      workspaceActor.role !== 'visualizador' &&
      workspaceActor.role !== 'superadmin' &&
      isMentionedInItem;
    if (
      !canAddComment(
        workspaceActor.role,
        target,
        workspaceActor.id,
        projectsById[target.projectId]
      ) &&
      !canPostAsMentioned
    ) {
      return;
    }

    const stamp = nowTimestamp();
    const newComment: WorkItemComment = {
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: stamp,
      actorId: workspaceActor.id,
      actorName: workspaceActor.name,
      text: trimmed.slice(0, 1000),
    };
    const nextComments = [newComment, ...(target.comments ?? [])].slice(0, 150);
    const updatedMentions = collectWorkItemMentions(
      {
        ...target,
        comments: nextComments,
      },
      tenantUsers,
      resolveUserUid
    );

    const nextItems = prevSnapshot.map((it) =>
      it.id === itemId
        ? {
            ...it,
            comments: nextComments,
            mentionedProfileIds: updatedMentions.mentionedProfileIds,
            mentionedUids: updatedMentions.mentionedUids,
          }
        : it
    );

    itemsRef.current = nextItems;
    setItems(nextItems, 'handleAddComment');

    if (activeWorkspaceTenantId) {
      persistItemsDiff(prevSnapshot, nextItems, activeWorkspaceTenantId);
    }

    if (activeWorkspaceTenantId && firebaseUser) {
      const mentionNotifs = buildMentionNotifications({
        tenantId: activeWorkspaceTenantId,
        actor: workspaceActor,
        actorUid: firebaseUser.uid,
        text: trimmed,
        users: tenantUsers,
        resolveUserUid,
        item: {
          id: target.id,
          name: target.name,
          projectId: target.projectId,
          listId: target.listId,
        },
        project: projectsById[target.projectId],
        source: 'comment',
        timestamp: stamp,
      });
      if (mentionNotifs.length > 0) {
        dispatchNotifications(mentionNotifs);
      }
    }
  };

  const handleFinalizeSchedule = (projectId: string) => {
    if (
      isTenantBlocked ||
      !canManageScheduleLifecycle(workspaceActor.role, projectsById[projectId], workspaceActor) ||
      !canMutateTenantProject(workspaceActor, projectsById[projectId], isTenantBlocked)
    ) {
      return;
    }
    const currentGov = getProjectGovernance(projectId);
    const nextGov = finalizeScheduleGovernance(currentGov, workspaceActor, nowTimestamp());
    setScheduleGovernances((prev) => ({ ...prev, [projectId]: nextGov }));
    setSessionInsertedIds({});
    if (activeWorkspaceTenantId) {
      const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
      void updateGovernanceInFirestore(activeWorkspaceTenantId, nextGov, ownerUid, memberUids);
    }
    logActivity(
      'Planejamento finalizado',
      `Cronograma colocado em vigor (v${nextGov.version}).`,
      projectId
    );
  };

  const handleStartModifySchedule = (projectId: string) => {
    if (
      isTenantBlocked ||
      !canManageScheduleLifecycle(workspaceActor.role, projectsById[projectId], workspaceActor) ||
      !canMutateTenantProject(workspaceActor, projectsById[projectId], isTenantBlocked)
    ) {
      return;
    }
    const currentGov = getProjectGovernance(projectId);
    if (currentGov.status !== 'em_vigor') return;
    const nextGov = startScheduleModification(currentGov);
    setScheduleSnapshots((prev) => ({
      ...prev,
      [projectId]: cloneProjectItemsSnapshot(items, projectId),
    }));
    setScheduleGovernances((prev) => ({
      ...prev,
      [projectId]: nextGov,
    }));
    if (activeWorkspaceTenantId) {
      const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
      void updateGovernanceInFirestore(activeWorkspaceTenantId, nextGov, ownerUid, memberUids);
    }
  };

  const handleCancelModifySchedule = (projectId: string) => {
    if (
      isTenantBlocked ||
      !canManageScheduleLifecycle(workspaceActor.role, projectsById[projectId], workspaceActor) ||
      !canMutateTenantProject(workspaceActor, projectsById[projectId], isTenantBlocked)
    ) {
      return;
    }
    const currentGov = getProjectGovernance(projectId);
    const snapshot = scheduleSnapshots[projectId];
    if (snapshot) {
      const prevSnapshot = itemsRef.current;
      if (!validateItemsBeforeMutation(prevSnapshot, 'handleCancelModifySchedule')) {
        return;
      }
      const nextItems = restoreProjectItemsFromSnapshot(prevSnapshot, projectId, snapshot);
      itemsRef.current = nextItems;
      setItems(nextItems, 'handleCancelModifySchedule');
      if (activeWorkspaceTenantId) {
        persistItemsDiff(prevSnapshot, nextItems, activeWorkspaceTenantId);
      }
    }
    setScheduleSnapshots((prev) => {
      const next = { ...prev };
      delete next[projectId];
      return next;
    });
    const nextGov = cancelScheduleModification(currentGov);
    setScheduleGovernances((prev) => ({
      ...prev,
      [projectId]: nextGov,
    }));
    if (activeWorkspaceTenantId) {
      const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
      void updateGovernanceInFirestore(activeWorkspaceTenantId, nextGov, ownerUid, memberUids);
    }
  };

  const handleSaveModifiedSchedule = (projectId: string, reason: string) => {
    if (
      isTenantBlocked ||
      !canManageScheduleLifecycle(workspaceActor.role, projectsById[projectId], workspaceActor) ||
      !canMutateTenantProject(workspaceActor, projectsById[projectId], isTenantBlocked)
    ) {
      return;
    }
    const currentGov = getProjectGovernance(projectId);
    const beforeItems = scheduleSnapshots[projectId] ?? [];
    const afterItems = items.filter((i) => i.projectId === projectId);
    const nextGov = saveModifiedSchedule({
      governance: currentGov,
      actor: workspaceActor,
      reason,
      timestamp: nowTimestamp(),
      beforeItems,
      afterItems,
    });
    setScheduleGovernances((prev) => ({ ...prev, [projectId]: nextGov }));
    setScheduleSnapshots((prev) => {
      const next = { ...prev };
      delete next[projectId];
      return next;
    });
    setSessionInsertedIds({});
    if (activeWorkspaceTenantId) {
      const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
      void updateGovernanceInFirestore(activeWorkspaceTenantId, nextGov, ownerUid, memberUids);
    }
    logActivity(
      `Planejamento alterado (v${nextGov.version})`,
      `Motivo: ${reason.trim()}`,
      projectId
    );
  };

  const handleDeleteItem = (itemId: string) => {
    if (isTenantBlocked) return;
    const prevSnapshot = itemsRef.current;
    if (!validateItemsBeforeMutation(prevSnapshot, 'handleDeleteItem', { targetIds: [itemId] })) {
      return;
    }
    const target = prevSnapshot.find((i) => i.id === itemId);
    if (
      !target ||
      !canMutateTenantProject(workspaceActor, projectsById[target.projectId], isTenantBlocked)
    ) {
      return;
    }
    const gov = getProjectGovernance(target.projectId);
    const targetListVersioned = isListVersioned(listsById[target.listId]);
    if (
      !canDeleteItems(
        workspaceActor.role,
        gov.status,
        targetListVersioned,
        projectsById[target.projectId],
        workspaceActor
      )
    ) {
      return;
    }

    const toRemove = new Set<string>([itemId]);
    let added = true;
    while (added) {
      added = false;
      for (const it of prevSnapshot) {
        if (it.parentId && toRemove.has(it.parentId) && !toRemove.has(it.id)) {
          toRemove.add(it.id);
          added = true;
        }
      }
    }

    const cleanedItems = cleanDependenciesOnDelete(prevSnapshot, toRemove);
    const nextItems =
      target.parentId && !toRemove.has(target.parentId)
        ? reconcileAncestorCompletion(cleanedItems, [target.parentId], todayISO, {
            resolvedAt: nowTimestamp(),
            resolvedByName: workspaceActor.name,
          })
        : cleanedItems;
    itemsRef.current = nextItems;
    setItems(nextItems, 'handleDeleteItem');
    if (activeWorkspaceTenantId) {
      itemsPersisterRef.current?.cancelIds(activeWorkspaceTenantId, toRemove);
      void deleteWorkItemsBatchInFirestore(activeWorkspaceTenantId, Array.from(toRemove));
      persistItemsDiff(prevSnapshot, nextItems, activeWorkspaceTenantId);
    }
    if (drawerItemId && toRemove.has(drawerItemId)) {
      setDrawerItemId(null);
    }
    logActivity(
      'Item excluído',
      `Removeu "${target.name}" e seus subitens.`,
      target.projectId
    );
  };

  const handleBulkChangeStatus = (itemIds: string[], nextStatus: ItemStatus) => {
    if (isTenantBlocked || itemIds.length === 0) return;
    const prevSnapshot = itemsRef.current;
    if (
      !validateItemsBeforeMutation(prevSnapshot, 'handleBulkChangeStatus', {
        targetIds: itemIds,
      })
    ) {
      return;
    }
    const liveProgressMap = computeAllProgress(prevSnapshot);
    const { nextItems: bulkItems, updatedIds } = applyBulkStatusChange({
      items: prevSnapshot,
      selectedIds: itemIds,
      nextStatus,
      user: workspaceActor,
      projectsById,
      progressMap: liveProgressMap,
      isTenantBlocked,
      completedDateISO: todayISO,
      impedimentResolveMeta: {
        resolvedAt: nowTimestamp(),
        resolvedByName: workspaceActor.name,
      },
    });
    if (updatedIds.length === 0) return;

    const { nextItems, spawnedItems } =
      nextStatus === 'concluido'
        ? applyRecurrenceSpawns(prevSnapshot, bulkItems, updatedIds)
        : { nextItems: bulkItems, spawnedItems: [] };

    const firstTarget = prevSnapshot.find((i) => i.id === updatedIds[0]);
    itemsRef.current = nextItems;
    setItems(nextItems, 'handleBulkChangeStatus');
    if (activeWorkspaceTenantId) {
      persistItemsDiff(prevSnapshot, nextItems, activeWorkspaceTenantId);
      void itemsPersisterRef.current?.flush(activeWorkspaceTenantId);
    }
    if (firstTarget) {
      logActivity(
        'Status atualizado em lote',
        `Atualizou ${updatedIds.length} item(ns) para ${nextStatus.replace('_', ' ')}.`,
        firstTarget.projectId
      );
    }
    if (spawnedItems.length > 0) {
      persistSpawnedRecurringItems(spawnedItems);
    }
  };

  const handleBulkMoveToList = (
    projectId: string,
    itemIds: string[],
    targetListId: string
  ) => {
    if (isTenantBlocked || itemIds.length === 0) return;
    const prevSnapshot = itemsRef.current;
    if (
      !validateItemsBeforeMutation(prevSnapshot, 'handleBulkMoveToList', {
        targetIds: itemIds,
      })
    ) {
      return;
    }
    const projectLists = tenantLists.filter((l) => l.projectId === projectId);
    const gov = getProjectGovernance(projectId);
    const { nextItems: movedItems, movedIds } = applyBulkMoveToList({
      items: prevSnapshot,
      selectedIds: itemIds,
      targetListId,
      projectId,
      projectLists,
      user: workspaceActor,
      project: projectsById[projectId],
      scheduleStatus: gov.status,
      isTenantBlocked,
    });
    if (movedIds.length === 0) return;

    const targetList = listsById[targetListId];
    const movedIdSet = new Set(movedIds);
    const afterRecurrenceReset =
      targetList && !canListUseRecurrence(targetList)
        ? movedItems.map((it) =>
            movedIdSet.has(it.id) && it.recurrence ? { ...it, recurrence: null } : it
          )
        : movedItems;
    const oldAffectedParentIds = prevSnapshot
      .filter((it) => movedIdSet.has(it.id) && it.parentId && !movedIdSet.has(it.parentId))
      .map((it) => it.parentId);
    const nextItems = reconcileAncestorCompletion(
      afterRecurrenceReset,
      oldAffectedParentIds,
      todayISO,
      { resolvedAt: nowTimestamp(), resolvedByName: workspaceActor.name }
    );
    itemsRef.current = nextItems;
    setItems(nextItems, 'handleBulkMoveToList');
    if (activeWorkspaceTenantId) {
      persistItemsDiff(prevSnapshot, nextItems, activeWorkspaceTenantId);
      void itemsPersisterRef.current?.flush(activeWorkspaceTenantId);
    }
    logActivity(
      'Itens movidos em lote',
      `Moveu ${movedIds.length} item(ns) para a lista "${targetList?.name ?? targetListId}".`,
      projectId
    );
  };

  const handleBulkDeleteItems = (itemIds: string[]) => {
    if (isTenantBlocked || itemIds.length === 0) return;
    const prevSnapshot = itemsRef.current;
    if (
      !validateItemsBeforeMutation(prevSnapshot, 'handleBulkDeleteItems', {
        targetIds: itemIds,
      })
    ) {
      return;
    }
    const { nextItems: cleanedItems, deletedIds, deletedRootCount } = applyBulkDelete({
      items: prevSnapshot,
      selectedIds: itemIds,
      user: workspaceActor,
      projectsById,
      listsById,
      getScheduleStatus: (pid) => getProjectGovernance(pid).status,
      isTenantBlocked,
    });
    if (deletedIds.size === 0) return;

    const affectedParentIds = prevSnapshot
      .filter((it) => deletedIds.has(it.id) && it.parentId && !deletedIds.has(it.parentId))
      .map((it) => it.parentId);
    const nextItems = reconcileAncestorCompletion(cleanedItems, affectedParentIds, todayISO, {
      resolvedAt: nowTimestamp(),
      resolvedByName: workspaceActor.name,
    });
    const firstDeleted = prevSnapshot.find((i) => deletedIds.has(i.id));
    itemsRef.current = nextItems;
    setItems(nextItems, 'handleBulkDeleteItems');
    if (activeWorkspaceTenantId) {
      itemsPersisterRef.current?.cancelIds(activeWorkspaceTenantId, deletedIds);
      void deleteWorkItemsBatchInFirestore(
        activeWorkspaceTenantId,
        Array.from(deletedIds)
      );
      persistItemsDiff(prevSnapshot, nextItems, activeWorkspaceTenantId);
      void itemsPersisterRef.current?.flush(activeWorkspaceTenantId);
    }
    if (drawerItemId && deletedIds.has(drawerItemId)) {
      setDrawerItemId(null);
    }
    if (firstDeleted) {
      logActivity(
        'Exclusão em lote',
        `Removeu ${deletedRootCount} item(ns) selecionado(s) (${deletedIds.size} registro(s) no total).`,
        firstDeleted.projectId
      );
    }
  };

  const handleUpdateTeam = (data: {
    teamId: string;
    name: string;
    code: string;
    color: string;
    memberIds: string[];
  }) => {
    if (isTenantBlocked || !canManageStructure(workspaceActor.role) || !activeWorkspaceTenantId) {
      return;
    }
    const prevTeams = teams;
    const { nextTeams, updatedTeam } = updateTeamRecord({
      teams,
      teamId: data.teamId,
      name: data.name,
      code: data.code,
      color: data.color,
      memberIds: data.memberIds,
      validUserIds: new Set(Object.keys(usersById)),
    });
    if (!updatedTeam) return;

    setTeams(nextTeams);
    const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
    void updateTeamInFirestore(updatedTeam, ownerUid, memberUids).catch((err) => {
      setTeams(prevTeams);
      setSyncError(formatActionError(err, 'Falha ao atualizar equipe no servidor.'));
    });
    logActivity('Equipe atualizada', `Atualizou a equipe "${updatedTeam.name}".`);
    setModal({ kind: 'none' });
  };

  const handleUpdateProject = (data: {
    projectId: string;
    teamId: string;
    name: string;
    description: string;
    memberIds: string[];
    responsibleOperatorIds: string[];
  }) => {
    if (isTenantBlocked || !canManageStructure(workspaceActor.role) || !activeWorkspaceTenantId) {
      return;
    }
    const existingProject = projectsById[data.projectId];
    if (
      !existingProject ||
      !canMutateTenantProject(workspaceActor, existingProject, isTenantBlocked)
    ) {
      return;
    }
    const prevProjects = projects;
    const { nextProjects, updatedProject } = updateProjectRecord({
      projects,
      projectId: data.projectId,
      teamId: data.teamId,
      name: data.name,
      description: data.description,
      memberIds: data.memberIds,
      responsibleOperatorIds: data.responsibleOperatorIds,
      validTeamIds: new Set(tenantTeams.map((t) => t.id)),
      validUserIds: new Set(Object.keys(usersById)),
      usersById,
    });
    if (!updatedProject) return;

    const projectWithAssociatedUids: Project = {
      ...updatedProject,
      associatedUids: resolveProjectAssociatedUids(updatedProject.memberIds),
      responsibleUids: resolveProjectResponsibleUids(
        updatedProject.memberIds,
        updatedProject.responsibleOperatorIds ?? []
      ),
    };
    const nextProjectsWithUids = nextProjects.map((p) =>
      p.id === projectWithAssociatedUids.id ? projectWithAssociatedUids : p
    );

    setProjects(nextProjectsWithUids);
    const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
    void updateProjectInFirestore(projectWithAssociatedUids, ownerUid, memberUids).catch((err) => {
      setProjects(prevProjects);
      setSyncError(formatActionError(err, 'Falha ao atualizar projeto no servidor.'));
    });
    logActivity(
      'Projeto atualizado',
      `Atualizou equipe, participantes e responsáveis de "${projectWithAssociatedUids.name}".`,
      projectWithAssociatedUids.id
    );
    setModal({ kind: 'none' });
  };

  const handleDeleteProject = (projectId: string) => {
    if (isTenantBlocked || !canManageStructure(workspaceActor.role) || !activeWorkspaceTenantId) {
      return;
    }
    const existingProject = projectsById[projectId];
    if (
      !existingProject ||
      !canMutateTenantProject(workspaceActor, existingProject, isTenantBlocked)
    ) {
      return;
    }

    const prevProjects = projects;
    const prevLists = lists;
    const prevItems = items;
    const prevPlannings = plannings;
    const prevGovernances = scheduleGovernances;
    const prevSnapshots = scheduleSnapshots;
    const prevActivities = projectActivity;

    const result = removeProjectCascadeFromState({
      projectId,
      projects,
      lists,
      items,
      plannings,
      governances: scheduleGovernances,
      snapshots: scheduleSnapshots,
      activities: projectActivity,
    });
    if (!result.deletedProject) return;

    itemsPersisterRef.current?.cancelIds(activeWorkspaceTenantId, result.deletedItemIds);
    setProjects(result.nextProjects);
    setLists(result.nextLists);
    setItems(result.nextItems, 'handleDeleteProject');
    setPlannings(result.nextPlannings);
    setScheduleGovernances(result.nextGovernances);
    setScheduleSnapshots(result.nextSnapshots);
    setProjectActivity(result.nextActivities);

    if (drawerItemId && result.deletedItemIds.includes(drawerItemId)) {
      setDrawerItemId(null);
    }
    if (selectedProjectId === projectId) {
      setSelectedProjectId(result.nextSelectedProjectId);
      setSelectedListId(null);
    } else if (selectedListId && result.deletedListIds.includes(selectedListId)) {
      setSelectedListId(null);
    }
    setModal({ kind: 'none' });

    void deleteProjectCascadeInFirestore({
      tenantId: activeWorkspaceTenantId,
      projectId,
      actorUid: firebaseUser?.uid ?? null,
      isSuperAdmin: isBootstrappedSuperAdmin,
      knownListIds: result.deletedListIds,
      knownItemIds: result.deletedItemIds,
      knownActivityIds: result.deletedActivityIds,
    }).catch((err) => {
      setProjects(prevProjects);
      setLists(prevLists);
      setItems(prevItems, 'handleDeleteProject:rollback');
      setPlannings(prevPlannings);
      setScheduleGovernances(prevGovernances);
      setScheduleSnapshots(prevSnapshots);
      setProjectActivity(prevActivities);
      setSyncError(formatActionError(err, 'Falha ao excluir projeto no servidor.'));
    });
  };

  const handleMarkMonthlyReportSent = (projectId: string) => {
    if (
      isTenantBlocked ||
      !canEditPlanning(workspaceActor.role, projectsById[projectId], workspaceActor) ||
      !canMutateTenantProject(workspaceActor, projectsById[projectId], isTenantBlocked)
    ) {
      return;
    }
    const currentPlan = plannings[projectId] ?? createEmptyPlanning(projectId);
    const reminder = computeMonthlyReportReminderState(currentPlan, todayISO);
    const nextPlan: ProjectPlanning = {
      ...currentPlan,
      reportLastSentMonth: reminder.currentMonth,
      reportLastSentAt: nowTimestamp(),
      reportLastSentBy: currentUser.name,
    };
    setPlannings((prev) => ({ ...prev, [projectId]: nextPlan }));
    if (activeWorkspaceTenantId) {
      const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
      void updatePlanningInFirestore(activeWorkspaceTenantId, nextPlan, ownerUid, memberUids).catch(
        (err) => {
          setPlannings((prev) => ({ ...prev, [projectId]: currentPlan }));
          setSyncError(formatActionError(err, 'Falha ao registrar envio do relatório mensal.'));
        }
      );
    }
    logActivity(
      'Relatório mensal enviado',
      `Confirmou o envio do relatório mensal referente a ${reminder.currentMonth}.`,
      projectId
    );
  };

  const handleUpdateList = (data: {
    listId: string;
    name: string;
    description: string;
    listType?: ListType;
    versioned: boolean;
  }) => {
    if (isTenantBlocked || !activeWorkspaceTenantId) {
      return;
    }
    const existingList = listsById[data.listId];
    if (
      !existingList ||
      !canManageProjectLists(
        workspaceActor.role,
        projectsById[existingList.projectId],
        workspaceActor
      ) ||
      !canMutateTenantProject(workspaceActor, projectsById[existingList.projectId], isTenantBlocked)
    ) {
      return;
    }
    const cleanName = data.name.trim();
    if (!cleanName) return;

    const prevLists = lists;
    const prevType = getListType(existingList);
    const nextListType: ListType =
      data.listType ?? (data.versioned ? 'cronograma' : 'tarefas_adicionais');
    const nextVersioned = nextListType === 'cronograma';
    const updatedList: TaskList = {
      ...existingList,
      name: cleanName,
      description: data.description.trim(),
      listType: nextListType,
      versioned: nextVersioned,
    };
    setLists((prev) => prev.map((l) => (l.id === updatedList.id ? updatedList : l)));
    const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
    void updateTaskListInFirestore(updatedList, ownerUid, memberUids).catch((err) => {
      setLists(prevLists);
      setSyncError(formatActionError(err, 'Falha ao atualizar lista no servidor.'));
    });

    // Garantir que listas alteradas para Cronograma não mantenham tarefas recorrentes
    if (nextListType === 'cronograma' && prevType !== 'cronograma') {
      const prevItemsSnap = itemsRef.current;
      const hasRecurring = prevItemsSnap.some(
        (it) => it.listId === updatedList.id && Boolean(it.recurrence)
      );
      if (hasRecurring) {
        const cleanedItems = prevItemsSnap.map((it) =>
          it.listId === updatedList.id && it.recurrence ? { ...it, recurrence: null } : it
        );
        itemsRef.current = cleanedItems;
        setItems(cleanedItems, 'handleUpdateList:stripRecurrence');
        persistItemsDiff(prevItemsSnap, cleanedItems, activeWorkspaceTenantId);
      }
    }

    const LIST_TYPE_LABEL: Record<ListType, string> = {
      cronograma: 'Lista Cronograma',
      tarefas_adicionais: 'Tarefas adicionais',
      acoes_extras: 'Ações extras',
    };
    const changes: string[] = [];
    if (existingList.name !== updatedList.name) {
      changes.push(`nome alterado para "${updatedList.name}"`);
    }
    if ((existingList.description ?? '') !== updatedList.description) {
      changes.push('descrição atualizada');
    }
    if (prevType !== nextListType) {
      changes.push(`tipo alterado para ${LIST_TYPE_LABEL[nextListType]}`);
    }
    const detail =
      changes.length > 0
        ? `Atualizou a lista "${updatedList.name}": ${changes.join('; ')}.`
        : `Atualizou configurações da lista "${updatedList.name}".`;
    logActivity('Lista atualizada', detail, existingList.projectId);
    setModal({ kind: 'none' });
  };

  const handleDeleteList = (listId: string) => {
    if (isTenantBlocked || !activeWorkspaceTenantId) {
      return;
    }
    const existingList = listsById[listId];
    if (!existingList) return;
    const existingProject = projectsById[existingList.projectId];
    if (
      !canDeleteProjectLists(workspaceActor.role, existingProject, workspaceActor) ||
      !canMutateTenantProject(workspaceActor, existingProject, isTenantBlocked)
    ) {
      return;
    }

    const prevLists = lists;
    const prevItems = itemsRef.current;

    const result = removeListCascadeFromState({
      listId,
      lists,
      items: prevItems,
      activities: projectActivity,
    });
    if (!result.deletedList) return;

    itemsPersisterRef.current?.cancelIds(activeWorkspaceTenantId, result.deletedItemIds);
    setLists(result.nextLists);
    itemsRef.current = result.nextItems;
    setItems(result.nextItems, 'handleDeleteList');

    if (drawerItemId && result.deletedItemIds.includes(drawerItemId)) {
      setDrawerItemId(null);
    }
    if (selectedListId === listId) {
      setSelectedListId(null);
    }
    setModal({ kind: 'none' });

    const canCleanCrossListDeps = canManageProjectLists(
      workspaceActor.role,
      existingProject,
      workspaceActor
    );
    if (result.cleanedSurvivingItemIds.length > 0 && canCleanCrossListDeps) {
      const survivingPrev = prevItems.filter((it) => it.listId !== listId);
      persistItemsDiff(survivingPrev, result.nextItems, activeWorkspaceTenantId);
    }

    logActivity(
      'Lista excluída',
      `Excluiu a lista "${existingList.name}" e ${result.deletedItemIds.length} atividade(s) vinculada(s).`,
      existingList.projectId
    );

    void deleteTaskListCascadeInFirestore({
      tenantId: activeWorkspaceTenantId,
      listId,
      actorUid: firebaseUser?.uid ?? null,
      isSuperAdmin: isBootstrappedSuperAdmin,
      knownItemIds: result.deletedItemIds,
    }).catch((err) => {
      setLists(prevLists);
      itemsRef.current = prevItems;
      setItems(prevItems, 'handleDeleteList:rollback');
      setSyncError(formatActionError(err, 'Falha ao excluir lista no servidor.'));
    });
  };

  const handleSetListArchived = (listId: string, archived: boolean) => {
    if (isTenantBlocked || !activeWorkspaceTenantId) {
      return;
    }
    const existingList = listsById[listId];
    if (!existingList) return;
    const existingProject = projectsById[existingList.projectId];
    if (
      !canArchiveProjectLists(workspaceActor.role, existingProject, workspaceActor) ||
      !canMutateTenantProject(workspaceActor, existingProject, isTenantBlocked)
    ) {
      return;
    }
    if (Boolean(existingList.archived) === archived) {
      setModal({ kind: 'none' });
      return;
    }

    const prevLists = lists;
    const archivedAt = archived ? nowTimestamp() : null;
    const archivedBy = archived ? workspaceActor.name : null;
    const updatedList: TaskList = {
      ...existingList,
      archived,
      archivedAt,
      archivedBy,
    };

    setLists((prev) => prev.map((l) => (l.id === listId ? updatedList : l)));

    if (archived) {
      if (drawerItemId && itemsById[drawerItemId]?.listId === listId) {
        setDrawerItemId(null);
        setDrawerCloseBlockedToken(0);
      }
      if (selectedListId === listId) {
        setSelectedListId(null);
      }
    }
    setModal({ kind: 'none' });

    logActivity(
      archived ? 'Lista arquivada' : 'Lista desarquivada',
      archived
        ? `Arquivou a lista "${existingList.name}". Atividades pendentes e comentários foram removidos das visualizações ativas.`
        : `Desarquivou a lista "${existingList.name}", restaurando suas atividades no projeto.`,
      existingList.projectId
    );

    void setTaskListArchivedInFirestore({
      tenantId: activeWorkspaceTenantId,
      listId,
      archived,
      archivedAt,
      archivedBy,
    }).catch((err) => {
      setLists(prevLists);
      setSyncError(
        formatActionError(
          err,
          archived
            ? 'Falha ao arquivar lista no servidor.'
            : 'Falha ao desarquivar lista no servidor.'
        )
      );
    });
  };

  const handleInstantiateTemplate = (
    templateId: string,
    projectId: string,
    listName: string,
    versioned = true,
    listType?: ListType
  ) => {
    if (
      isTenantBlocked ||
      !canManageTemplates(workspaceActor.role) ||
      !activeWorkspaceTenantId ||
      !canMutateTenantProject(workspaceActor, projectsById[projectId], isTenantBlocked)
    ) {
      return;
    }
    const tpl = tenantTemplates.find((t) => t.id === templateId);
    if (!tpl) return;

    const resolvedListType: ListType =
      listType ?? (versioned ? 'cronograma' : 'tarefas_adicionais');
    const resolvedVersioned = resolvedListType === 'cronograma';
    const newListId = `list-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const projLists = tenantLists.filter((l) => l.projectId === projectId);
    const newList: TaskList = {
      id: newListId,
      tenantId: activeWorkspaceTenantId,
      projectId,
      name: listName,
      description: tpl.description,
      order: projLists.length + 1,
      listType: resolvedListType,
      versioned: resolvedVersioned,
    };

    const existingIds = new Set(itemsRef.current.map((i) => i.id));
    const tempToRealId: Record<string, string> = {};
    tpl.items.forEach((b, idx) => {
      let candidate = `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${idx}`;
      while (existingIds.has(candidate)) {
        candidate = `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${idx}`;
      }
      existingIds.add(candidate);
      tempToRealId[b.tempId] = candidate;
    });

    const onlyTasks = resolvedListType === 'acoes_extras';
    const parentTempIdsWithChildren = new Set<string>();
    for (const b of tpl.items) {
      if (b.parentTempId) parentTempIdsWithChildren.add(b.parentTempId);
    }
    const newWorkItems: WorkItem[] = tpl.items.map((b, idx) => {
      const effectiveItemType: ItemType = onlyTasks ? 'tarefa' : b.itemType;
      const realItemId = tempToRealId[b.tempId];
      const canHaveBreakdowns =
        effectiveItemType !== 'etapa' && !parentTempIdsWithChildren.has(b.tempId);
      const breakdownItems =
        canHaveBreakdowns && b.breakdownTitles && b.breakdownTitles.length > 0
          ? buildEqualWeightBreakdownItems(b.breakdownTitles, realItemId)
          : [];
      return {
        id: realItemId,
        tenantId: activeWorkspaceTenantId,
        listId: newListId,
        projectId,
        parentId: b.parentTempId ? tempToRealId[b.parentTempId] ?? null : null,
        itemType: effectiveItemType,
        name: b.name,
        weight: effectiveItemType === 'etapa' ? 1 : undefined,
        startDate: null,
        dueDate: b.offsetDays !== null ? addDaysISO(todayISO, b.offsetDays) : null,
        completedDate: null,
        assigneeId: null,
        description: b.description,
        checklist: b.checklistTitles.map((title, cIdx) => ({
          id: `chk-${Date.now()}-${idx}-${cIdx}`,
          title,
          completed: false,
        })),
        breakdownEnabled: breakdownItems.length > 0,
        breakdownItems,
        priority: b.priority,
        status: 'pendente',
        completed: false,
        attachments: [],
        timeLogs: [],
        blockedByIds: [],
        dependencies: [],
        history: [],
        order: idx + 1,
      };
    });

    if (
      !validateItemsBeforeMutation(itemsRef.current, 'handleInstantiateTemplate', {
        incomingItems: newWorkItems,
      })
    ) {
      return;
    }

    setLists((prev) => [...prev, newList]);
    setItems((prev) => [...prev, ...newWorkItems], 'handleInstantiateTemplate');
    const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
    void (async () => {
      await createTaskListInFirestore(newList, ownerUid, memberUids);
      await createWorkItemsBatchInFirestore(
        newWorkItems,
        activeWorkspaceTenantId,
        ownerUid,
        memberUids
      );
    })();
    logActivity(
      'Lista criada por modelo',
      `Aplicou o modelo "${tpl.name}" criando a lista "${listName}".`,
      projectId
    );
  };

  // SuperAdmin: criar tenant + gestor inicial e disparar convite por e-mail
  const handleCreateTenant = async (data: {
    name: string;
    slug: string;
    expiresAt: string | null;
    maxOperationUsers: number;
    maxViewerUsers: number;
    gestorName: string;
    gestorEmail: string;
    gestorTitle: string;
  }): Promise<InviteActionOutcome> => {
    if (!canManageTenants(currentUser.role) || !firebaseUser) {
      return { ok: false, error: 'Apenas SuperAdmin pode criar tenants.' };
    }
    try {
      const { tenant, gestor, initialTeam } = createTenantWithGestor({
        ...data,
        createdAt: todayISO,
      });
      const dispatch = await createTenantInFirestore(tenant, gestor, firebaseUser.uid);
      await createTeamInFirestore(initialTeam, firebaseUser.uid, [firebaseUser.uid]);
      setTenants((prev) => (prev.some((t) => t.id === tenant.id) ? prev : [...prev, tenant]));
      return {
        ok: true,
        emailSent: dispatch.sent,
        warning: dispatch.error ?? undefined,
      };
    } catch (err) {
      return {
        ok: false,
        error: formatActionError(err, 'Erro ao criar tenant.'),
      };
    }
  };

  const handleUpdateTenantRules = (
    tenantId: string,
    patch: {
      name: string;
      expiresAt: string | null;
      maxOperationUsers: number;
      maxViewerUsers: number;
      manuallyDisabled: boolean;
    }
  ) => {
    if (!canManageTenants(currentUser.role)) return;
    setTenants((prev) =>
      prev.map((t) => (t.id === tenantId ? { ...t, ...patch } : t))
    );
    void updateTenantRulesInFirestore(tenantId, patch);
  };

  const handleUpdateTenantEffortConfig = async (nextConfig: EffortConfig) => {
    if (!activeTenant || isTenantBlocked || !canManageStructure(workspaceActor.role)) {
      return;
    }
    const normalized = normalizeEffortConfig(nextConfig);
    const previousConfig = activeTenant.effortConfig;
    const targetTenantId = activeTenant.id;
    setTenants((prev) =>
      prev.map((t) =>
        t.id === targetTenantId ? { ...t, effortConfig: normalized } : t
      )
    );
    try {
      await updateTenantEffortConfigInFirestore(targetTenantId, normalized);
      logActivity(
        'Parâmetros de esforço atualizados',
        `PP ${normalized.PP}h · P ${normalized.P}h · M ${normalized.M}h · G ${normalized.G}h · GG ${normalized.GG}h · Faixa ideal ${normalized.idealMinHours}–${normalized.idealMaxHours}h/dia.`
      );
    } catch (err) {
      setTenants((prev) =>
        prev.map((t) =>
          t.id === targetTenantId ? { ...t, effortConfig: previousConfig } : t
        )
      );
      setSyncError(
        formatActionError(err, 'Não foi possível salvar os parâmetros de esforço.')
      );
    }
  };

  const handleRegisterTenantGestor = async (
    tenantId: string,
    data: { name: string; email: string; title: string }
  ): Promise<InviteActionOutcome> => {
    if (!canManageTenants(currentUser.role)) {
      return { ok: false, error: 'Apenas SuperAdmin pode cadastrar gestores.' };
    }
    const targetTenant = tenants.find((t) => t.id === tenantId);
    if (!targetTenant) {
      return { ok: false, error: 'Tenant não encontrado.' };
    }
    try {
      const newGestor = inviteUserToTenant({
        tenant: targetTenant,
        users,
        name: data.name,
        email: data.email,
        title: data.title || 'Gestor do Tenant',
        role: 'gestor',
        referenceDateISO: todayISO,
      });
      const { ownerUid, memberUids } = getTenantOwnerAndMembers(tenantId);
      const dispatch = await createProfileAndInviteInFirestore(
        tenantId,
        { ...newGestor, status: 'ativo' },
        ownerUid,
        memberUids,
        firebaseUser?.uid,
        targetTenant.name,
        getGestorUidsForTenant(tenantId)
      );
      return {
        ok: true,
        emailSent: dispatch.sent,
        warning: dispatch.error ?? undefined,
      };
    } catch (err) {
      return {
        ok: false,
        error: formatActionError(err, 'Erro ao cadastrar gestor.'),
      };
    }
  };

  // Gestor ou SuperAdmin (dentro do tenant): convidar usuário dentro das regras do tenant e enviar e-mail
  const handleInviteUser = async (data: {
    name: string;
    email: string;
    title: string;
    role: Role;
  }): Promise<InviteActionOutcome> => {
    if (!canInviteUsers(workspaceActor.role) || !activeTenant) {
      return { ok: false, error: 'Apenas o Gestor do tenant ou SuperAdmin pode convidar usuários.' };
    }
    try {
      const invited = inviteUserToTenant({
        tenant: activeTenant,
        users,
        name: data.name,
        email: data.email,
        title: data.title,
        role: data.role,
        referenceDateISO: todayISO,
      });
      const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeTenant.id);
      const dispatch = await createProfileAndInviteInFirestore(
        activeTenant.id,
        invited,
        ownerUid,
        memberUids,
        firebaseUser?.uid,
        activeTenant.name,
        getGestorUidsForTenant(activeTenant.id)
      );
      return {
        ok: true,
        emailSent: dispatch.sent,
        warning: dispatch.error ?? undefined,
      };
    } catch (err) {
      return {
        ok: false,
        error: formatActionError(err, 'Não foi possível convidar o usuário.'),
      };
    }
  };

  const handleResendInvite = async (
    invite: TenantInviteRecord
  ): Promise<InviteActionOutcome> => {
    if (!canManageTenants(currentUser.role) && !canInviteUsers(workspaceActor.role)) {
      return { ok: false, error: 'Sem permissão para reenviar convite.' };
    }
    try {
      const inviteTenantName = tenants.find((t) => t.id === invite.tenantId)?.name;
      const dispatch = await resendInviteEmailInFirestore(
        invite.tenantId,
        invite.id,
        invite.email,
        firebaseUser?.uid,
        inviteTenantName
      );
      return {
        ok: true,
        emailSent: dispatch.sent,
        warning: dispatch.error ?? undefined,
      };
    } catch (err) {
      return {
        ok: false,
        error: formatActionError(err, 'Erro ao reenviar convite.'),
      };
    }
  };

  const handleToggleTenantUserStatus = async (
    tenantId: string,
    targetUser: User,
    nextActive: boolean
  ): Promise<{ ok: boolean; error?: string; message?: string }> => {
    const targetTenant = tenants.find((t) => t.id === tenantId);
    if (!targetTenant) {
      return { ok: false, error: 'Tenant não encontrado.' };
    }
    const actorRole: Role = isBootstrappedSuperAdmin ? 'superadmin' : workspaceActor.role;
    const check = canChangeTenantUserStatus({
      tenant: targetTenant,
      users,
      targetUser,
      nextActive,
      actorUserId: workspaceActor.id,
      actorRole,
      referenceDateISO: todayISO,
    });
    if (!check.allowed) {
      return { ok: false, error: check.reason || 'Alteração de status não permitida.' };
    }

    const matchedInvite = tenantInvites.find(
      (inv) => inv.tenantId === tenantId && inv.profileId === targetUser.id
    );
    const boundUid = targetUser.uid ?? matchedInvite?.acceptedUid ?? null;
    const nextProfileStatus: User['status'] = nextActive
      ? boundUid
        ? 'ativo'
        : 'convidado'
      : 'inativo';
    const nextInviteStatus: TenantInviteRecord['status'] = nextActive
      ? boundUid
        ? 'aceito'
        : 'pendente'
      : 'inativo';

    try {
      await updateTenantUserStatusInFirestore({
        tenantId,
        profileId: targetUser.id,
        nextActive,
        boundUid,
        inviteId: matchedInvite?.id ?? null,
        actorUid: firebaseUser?.uid,
        isSuperAdmin: isBootstrappedSuperAdmin,
      });

      setTenantProfiles((prev) =>
        prev.map((p) =>
          p.id === targetUser.id && p.tenantId === tenantId
            ? { ...p, status: nextProfileStatus }
            : p
        )
      );
      if (matchedInvite) {
        setTenantInvites((prev) =>
          prev.map((inv) =>
            inv.id === matchedInvite.id && inv.tenantId === tenantId
              ? { ...inv, status: nextInviteStatus }
              : inv
          )
        );
      }

      if (activeWorkspaceTenantId === tenantId) {
        logActivity(
          nextActive ? 'Usuário reativado' : 'Usuário inativado',
          nextActive
            ? `Reativou o acesso de ${targetUser.name} (${ROLE_METADATA[targetUser.role].label}).`
            : `Inativou ${targetUser.name} (${ROLE_METADATA[targetUser.role].label}), repondo 1 vaga na cota.`
        );
      }

      return {
        ok: true,
        message: nextActive
          ? `${targetUser.name} reativado(a) com sucesso.`
          : `${targetUser.name} inativado(a) — 1 licença reposta na cota do tenant.`,
      };
    } catch (err) {
      return {
        ok: false,
        error: formatActionError(err, 'Não foi possível atualizar o status do usuário.'),
      };
    }
  };

  const handleChangeTenantUserRole = async (
    tenantId: string,
    targetUser: User,
    nextRole: Exclude<Role, 'superadmin'>
  ): Promise<{ ok: boolean; error?: string; message?: string }> => {
    const targetTenant = tenants.find((t) => t.id === tenantId);
    if (!targetTenant) {
      return { ok: false, error: 'Tenant não encontrado.' };
    }
    const actorRole: Role = isBootstrappedSuperAdmin ? 'superadmin' : workspaceActor.role;
    const check = canChangeTenantUserRole({
      tenant: targetTenant,
      users,
      targetUser,
      nextRole,
      actorUserId: workspaceActor.id,
      actorRole,
      referenceDateISO: todayISO,
    });
    if (!check.allowed) {
      return { ok: false, error: check.reason || 'Alteração de perfil não permitida.' };
    }

    if (targetUser.role === nextRole) {
      return { ok: true };
    }

    const matchedInvite = tenantInvites.find(
      (inv) => inv.tenantId === tenantId && inv.profileId === targetUser.id
    );
    const boundUid = targetUser.uid ?? matchedInvite?.acceptedUid ?? null;

    try {
      await updateTenantUserRoleInFirestore({
        tenantId,
        profileId: targetUser.id,
        nextRole,
        boundUid,
        inviteId: matchedInvite?.id ?? null,
        actorUid: firebaseUser?.uid,
        isSuperAdmin: isBootstrappedSuperAdmin,
        extraGestorUids: getGestorUidsForTenant(tenantId),
      });

      setTenantProfiles((prev) =>
        prev.map((p) =>
          p.id === targetUser.id && p.tenantId === tenantId
            ? { ...p, role: nextRole }
            : p
        )
      );
      if (matchedInvite) {
        setTenantInvites((prev) =>
          prev.map((inv) =>
            inv.id === matchedInvite.id && inv.tenantId === tenantId
              ? { ...inv, role: nextRole }
              : inv
          )
        );
      }

      if (targetUser.role === 'operador' && nextRole !== 'operador') {
        const affectedProjects = projects.filter(
          (p) => p.tenantId === tenantId && p.responsibleOperatorIds?.includes(targetUser.id)
        );
        if (affectedProjects.length > 0) {
          const updatedById = new Map<string, Project>();
          for (const proj of affectedProjects) {
            const nextResponsibleIds = (proj.responsibleOperatorIds ?? []).filter(
              (id) => id !== targetUser.id
            );
            const nextResponsibleUids = sanitizeMemberUids(
              nextResponsibleIds
                .map(
                  (pid) =>
                    tenantProfiles.find((prof) => prof.tenantId === tenantId && prof.id === pid)?.uid ||
                    tenantInvites.find((inv) => inv.tenantId === tenantId && inv.profileId === pid)?.acceptedUid ||
                    null
                )
                .filter((uid): uid is string => typeof uid === 'string' && uid.length > 0)
            );
            updatedById.set(proj.id, {
              ...proj,
              responsibleOperatorIds: nextResponsibleIds,
              responsibleUids: nextResponsibleUids,
            });
          }
          setProjects((prev) => prev.map((p) => updatedById.get(p.id) ?? p));
          const { ownerUid, memberUids } = getTenantOwnerAndMembers(tenantId);
          for (const updatedProj of updatedById.values()) {
            void updateProjectInFirestore(updatedProj, ownerUid, memberUids).catch((err) => {
              setSyncError(
                formatActionError(err, 'Falha ao atualizar responsáveis do projeto no servidor.')
              );
            });
          }
        }
      }

      if (activeWorkspaceTenantId === tenantId) {
        logActivity(
          'Perfil de usuário alterado',
          `Alterou o tipo de ${targetUser.name} de ${ROLE_METADATA[targetUser.role].label} para ${ROLE_METADATA[nextRole].label}.`
        );
      }

      return {
        ok: true,
        message: `Tipo de ${targetUser.name} alterado para ${ROLE_METADATA[nextRole].label}.`,
      };
    } catch (err) {
      return {
        ok: false,
        error: formatActionError(err, 'Não foi possível alterar o tipo do usuário.'),
      };
    }
  };

  const handleChangeTenantUserTitle = async (
    tenantId: string,
    targetUser: User,
    nextTitle: string
  ): Promise<{ ok: boolean; error?: string; message?: string }> => {
    const targetTenant = tenants.find((t) => t.id === tenantId);
    if (!targetTenant) {
      return { ok: false, error: 'Tenant não encontrado.' };
    }
    const actorRole: Role = isBootstrappedSuperAdmin ? 'superadmin' : workspaceActor.role;
    const check = canChangeTenantUserTitle({
      tenant: targetTenant,
      targetUser,
      nextTitle,
      actorRole,
    });
    if (!check.allowed) {
      return {
        ok: false,
        error: check.reason || 'Não é possível editar a função deste colaborador.',
      };
    }

    if (check.sanitizedTitle === targetUser.title.trim()) {
      return { ok: true };
    }

    const matchedInvite = tenantInvites.find(
      (inv) => inv.tenantId === tenantId && inv.profileId === targetUser.id
    );
    const boundUid = targetUser.uid ?? matchedInvite?.acceptedUid ?? null;

    try {
      const savedTitle = await updateTenantUserTitleInFirestore({
        tenantId,
        profileId: targetUser.id,
        nextTitle: check.sanitizedTitle,
        boundUid,
        inviteId: matchedInvite?.id ?? null,
        actorUid: firebaseUser?.uid,
        isSuperAdmin: isBootstrappedSuperAdmin,
      });

      setTenantProfiles((prev) =>
        prev.map((p) =>
          p.id === targetUser.id && p.tenantId === tenantId
            ? { ...p, title: savedTitle }
            : p
        )
      );
      if (matchedInvite) {
        setTenantInvites((prev) =>
          prev.map((inv) =>
            inv.id === matchedInvite.id && inv.tenantId === tenantId
              ? { ...inv, title: savedTitle }
              : inv
          )
        );
      }

      if (activeWorkspaceTenantId === tenantId) {
        logActivity(
          'Função de usuário alterada',
          `Alterou a função de ${targetUser.name} para "${savedTitle}".`
        );
      }

      return {
        ok: true,
        message: `Função de ${targetUser.name} atualizada para "${savedTitle}".`,
      };
    } catch (err) {
      return {
        ok: false,
        error: formatActionError(err, 'Não foi possível atualizar a função do usuário.'),
      };
    }
  };

  const handleResetTenantUserBindings = async (): Promise<{
    ok: boolean;
    count?: number;
    error?: string;
  }> => {
    if (!canInviteUsers(workspaceActor.role) || !activeTenant || !firebaseUser) {
      return {
        ok: false,
        error: 'Apenas o Gestor do tenant ou SuperAdmin pode resetar vínculos de acesso.',
      };
    }
    try {
      const { ownerUid } = getTenantOwnerAndMembers(activeTenant.id);
      const count = await resetTenantUserBindingsInFirestore(
        activeTenant.id,
        ownerUid,
        firebaseUser.uid,
        isBootstrappedSuperAdmin
      );
      return { ok: true, count };
    } catch (err) {
      return {
        ok: false,
        error: formatActionError(err, 'Não foi possível resetar os acessos dos usuários.'),
      };
    }
  };

  const handleDeleteTenant = async (tenantId: string) => {
    if (!canManageTenants(currentUser.role) || !firebaseUser) return;
    await deleteTenantCascadeInFirestore(tenantId);
    setTenants((prev) => prev.filter((t) => t.id !== tenantId));
    setTenantProfiles((prev) => prev.filter((p) => p.tenantId !== tenantId));
    setTenantInvites((prev) => prev.filter((i) => i.tenantId !== tenantId));
    if (activeTenantId === tenantId) {
      setActiveTenantId(null);
      setTeams([]);
      setProjects([]);
      setLists([]);
      setItems([]);
      setTemplates([]);
      setPlannings({});
      setScheduleGovernances({});
      setProjectActivity([]);
      setDigestConfigs({});
      setDigestLogs([]);
      setIsDigestModalOpen(false);
      setSelectedTeamId('');
      setSelectedProjectId('');
      setSelectedListId(null);
      setActiveSection('tenants');
      await saveActiveTenantPreference(firebaseUser.uid, null);
    }
  };

  const handlePurgeAllTenants = async () => {
    if (!canManageTenants(currentUser.role) || !firebaseUser) return;
    await purgeAllTenantsInFirestore(firebaseUser.uid);
    setTenants([]);
    setTenantProfiles([]);
    setTenantInvites([]);
    setTenantOwnerMap({});
    setActiveTenantId(null);
    setTeams([]);
    setProjects([]);
    setLists([]);
    setItems([]);
    setTemplates([]);
    setPlannings({});
    setScheduleGovernances({});
    setProjectActivity([]);
    setDigestConfigs({});
    setDigestLogs([]);
    setIsDigestModalOpen(false);
    setSelectedTeamId('');
    setSelectedProjectId('');
    setSelectedListId(null);
    setDrawerItemId(null);
    setModal({ kind: 'none' });
    setActiveSection('tenants');
  };

  useEffect(() => {
    if (!firebaseUser || !emailVerified) return;
    let cancelled = false;
    void fetchDigestProviderStatus().then((status) => {
      if (!cancelled) {
        setDigestProviderStatus(status);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, emailVerified]);

  const handleSaveDigestConfig = useCallback(
    async (cfg: DailyDigestConfig) => {
      if (!activeWorkspaceTenantId || !firebaseUser || isTenantBlocked) return;
      const isSelf = cfg.profileId === workspaceActor.id;
      const normalized: DailyDigestConfig = {
        ...cfg,
        id: cfg.profileId,
        tenantId: activeWorkspaceTenantId,
        recipientUid:
          cfg.recipientUid ??
          (isSelf ? firebaseUser.uid : tenantUsers.find((u) => u.id === cfg.profileId)?.uid ?? null),
      };
      setDigestConfigs((prev) => ({ ...prev, [normalized.profileId]: normalized }));
      const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
      await saveDailyDigestConfigInFirestore(
        normalized,
        activeWorkspaceTenantId,
        ownerUid,
        memberUids
      );
    },
    [activeWorkspaceTenantId, firebaseUser, isTenantBlocked, workspaceActor.id, tenantUsers, getTenantOwnerAndMembers]
  );

  const handleSendDigestNow = useCallback(
    async (
      targetUser: User,
      cfg: DailyDigestConfig,
      triggerMode: 'manual' | 'automatico' = 'manual'
    ): Promise<{
      ok: boolean;
      status: string;
      taskCount: number;
      error?: string | null;
      skipped?: boolean;
    }> => {
      if (!activeTenant || !firebaseUser || isTenantBlocked) {
        return {
          ok: false,
          status: 'falha',
          taskCount: 0,
          error: 'Tenant inativo ou sessão inválida.',
        };
      }

      const timezone = cfg.timezone || DEFAULT_DIGEST_TIMEZONE;
      if (triggerMode === 'automatico') {
        const tzNow = getNowInTimezone(timezone);
        const claim = await claimAutomaticDigestDispatchInFirestore({
          tenantId: activeTenant.id,
          profileId: targetUser.id,
          reportDateISO: tzNow.dateISO,
        });
        if (!claim.claimed) {
          if (claim.reason === 'already_sent' || claim.reason === 'already_logged') {
            const syncedDate = claim.existingLastSentDate || tzNow.dateISO;
            const syncedTaskCount = claim.existingLastTaskCount ?? cfg.lastTaskCount;
            setDigestConfigs((prev) => ({
              ...prev,
              [targetUser.id]: {
                ...(prev[targetUser.id] ?? cfg),
                lastSentDate: syncedDate,
                lastSentAt: claim.existingLastSentAt ?? cfg.lastSentAt,
                lastStatus: 'enviado',
                lastError: null,
                lastTaskCount: syncedTaskCount,
              },
            }));
            return {
              ok: true,
              status: 'enviado',
              taskCount: syncedTaskCount,
              error: null,
              skipped: true,
            };
          }
          return {
            ok: false,
            status: cfg.lastStatus,
            taskCount: cfg.lastTaskCount,
            error: null,
            skipped: true,
          };
        }
      }

      const outcome = await sendDailyDigestViaApi({
        tenantId: activeTenant.id,
        tenantName: activeTenant.name,
        profileId: targetUser.id,
        recipientName: targetUser.name,
        recipientEmail: targetUser.email,
        triggerMode,
        includeCompleted: cfg.includeCompleted,
        includeNoDueDate: cfg.includeNoDueDate,
        timezone,
        items: activeTenantItems,
        projectsById,
        listsById,
        teamsById,
      });

      const wasSkippedDuplicate = Boolean(outcome.skipped || outcome.alreadySent);
      const updatedConfig: DailyDigestConfig = {
        ...cfg,
        id: targetUser.id,
        tenantId: activeTenant.id,
        profileId: targetUser.id,
        recipientUid:
          cfg.recipientUid ??
          targetUser.uid ??
          (targetUser.id === workspaceActor.id ? firebaseUser.uid : null),
        recipientName: targetUser.name,
        lastSentDate: outcome.ok ? outcome.reportDateISO : cfg.lastSentDate,
        lastSentAt: outcome.sentAt,
        lastStatus: outcome.status,
        lastError: outcome.error,
        lastTaskCount: outcome.taskCount,
      };

      const logId =
        triggerMode === 'automatico' && outcome.ok
          ? buildAutomaticDigestLogId(targetUser.id, outcome.reportDateISO)
          : `dlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const logEntry: DailyDigestDispatchLog = {
        id: logId,
        tenantId: activeTenant.id,
        profileId: targetUser.id,
        recipientName: targetUser.name,
        triggerMode,
        reportDate: outcome.reportDateISO,
        taskCount: outcome.taskCount,
        status: outcome.status,
        error: outcome.error,
        sentAt: outcome.sentAt,
      };

      setDigestConfigs((prev) => ({ ...prev, [targetUser.id]: updatedConfig }));
      if (!wasSkippedDuplicate) {
        setDigestLogs((prev) => [logEntry, ...prev.filter((l) => l.id !== logEntry.id)]);
      }

      const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeTenant.id);
      const persistOps: Promise<unknown>[] = [
        saveDailyDigestConfigInFirestore(updatedConfig, activeTenant.id, ownerUid, memberUids),
      ];
      if (!wasSkippedDuplicate || (triggerMode === 'automatico' && outcome.ok)) {
        persistOps.push(
          createDailyDigestLogInFirestore(logEntry, activeTenant.id, ownerUid, memberUids)
        );
      }
      await Promise.all(persistOps).catch((err) => {
        console.warn('[MainProject][Digest] Falha ao gravar status/log no Firestore:', err);
      });

      return {
        ok: outcome.ok,
        status: outcome.status,
        taskCount: outcome.taskCount,
        error: outcome.error,
        skipped: wasSkippedDuplicate,
      };
    },
    [
      activeTenant,
      firebaseUser,
      isTenantBlocked,
      activeTenantItems,
      projectsById,
      listsById,
      teamsById,
      workspaceActor.id,
      getTenantOwnerAndMembers,
    ]
  );

  const handleEnableAllDigests = useCallback(
    async (sendTime: string) => {
      if (!activeTenant || !firebaseUser || isTenantBlocked || !canInviteUsers(workspaceActor.role)) {
        return;
      }
      const operational = tenantUsers.filter((u) => canBeAssignedToTask(u.role));
      for (const member of operational) {
        const base =
          digestConfigs[member.id] ??
          createDefaultDigestConfig({
            tenantId: activeTenant.id,
            profileId: member.id,
            recipientUid: member.uid ?? null,
            recipientName: member.name,
          });
        await handleSaveDigestConfig({
          ...base,
          enabled: true,
          sendTime,
        });
      }
    },
    [activeTenant, firebaseUser, isTenantBlocked, workspaceActor.role, tenantUsers, digestConfigs, handleSaveDigestConfig]
  );

  const handleSendAllDueDigests = useCallback(async () => {
    if (!activeTenant || isTenantBlocked || !canInviteUsers(workspaceActor.role)) {
      return { attempted: 0, sent: 0 };
    }
    if (!digestProviderStatus.configured) {
      return { attempted: 0, sent: 0, providerMissing: true };
    }
    const operational = tenantUsers.filter((u) => canBeAssignedToTask(u.role) && Boolean(u.email));
    let attempted = 0;
    let sent = 0;
    for (const member of operational) {
      const cfg =
        digestConfigs[member.id] ??
        createDefaultDigestConfig({
          tenantId: activeTenant.id,
          profileId: member.id,
          recipientUid: member.uid ?? null,
          recipientName: member.name,
        });
      const tzNow = getNowInTimezone(cfg.timezone || DEFAULT_DIGEST_TIMEZONE);
      if (!cfg.enabled || cfg.lastSentDate === tzNow.dateISO) continue;
      attempted += 1;
      const res = await handleSendDigestNow(member, cfg, 'manual');
      if (res.ok) sent += 1;
    }
    return { attempted, sent };
  }, [
    activeTenant,
    isTenantBlocked,
    workspaceActor.role,
    digestProviderStatus.configured,
    tenantUsers,
    digestConfigs,
    handleSendDigestNow,
  ]);

  const applyServerDispatchedUpdates = useCallback(
    async (
      updates: SyncSchedulesApiResponse['serverDispatchedUpdates'] | undefined,
      usersList: User[]
    ): Promise<Map<string, string>> => {
      const confirmedSentDates = new Map<string, string>();
      if (!activeTenant || !updates?.length) return confirmedSentDates;
      const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeTenant.id);
      const persistJobs: Promise<unknown>[] = [];

      for (const upd of updates) {
        if (upd.lastStatus === 'enviado' && upd.lastSentDate) {
          confirmedSentDates.set(upd.profileId, upd.lastSentDate);
        }
        const targetUser = usersList.find((u) => u.id === upd.profileId);
        if (!targetUser) continue;
        const prevCfg =
          digestConfigs[upd.profileId] ??
          createDefaultDigestConfig({
            tenantId: activeTenant.id,
            profileId: upd.profileId,
            recipientUid: targetUser.uid ?? null,
            recipientName: targetUser.name,
          });
        const mergedCfg: DailyDigestConfig = {
          ...prevCfg,
          lastSentDate: upd.lastSentDate,
          lastSentAt: upd.lastSentAt,
          lastStatus: upd.lastStatus,
          lastError: upd.lastError,
          lastTaskCount: upd.lastTaskCount,
        };
        setDigestConfigs((prev) => ({ ...prev, [upd.profileId]: mergedCfg }));
        persistJobs.push(
          saveDailyDigestConfigInFirestore(mergedCfg, activeTenant.id, ownerUid, memberUids)
        );
        if (upd.lastStatus !== 'pendente' && upd.lastSentAt) {
          const reportDate = upd.lastSentDate || todayISO;
          const safeSentToken = upd.lastSentAt.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
          const logId =
            upd.lastStatus === 'enviado'
              ? buildAutomaticDigestLogId(upd.profileId, reportDate)
              : `dlog-srv-${upd.profileId}-${reportDate.replace(/[^a-zA-Z0-9]/g, '')}-${safeSentToken}`.slice(
                  0,
                  128
                );
          const logEntry: DailyDigestDispatchLog = {
            id: logId,
            tenantId: activeTenant.id,
            profileId: upd.profileId,
            recipientName: targetUser.name,
            triggerMode: 'automatico',
            reportDate,
            taskCount: upd.lastTaskCount,
            status: upd.lastStatus,
            error: upd.lastError,
            sentAt: upd.lastSentAt,
          };
          setDigestLogs((prev) => [logEntry, ...prev.filter((l) => l.id !== logEntry.id)]);
          persistJobs.push(
            createDailyDigestLogInFirestore(logEntry, activeTenant.id, ownerUid, memberUids)
          );
        }
      }

      if (persistJobs.length > 0) {
        await Promise.all(persistJobs).catch((err) => {
          console.warn('[MainProject][Digest] Falha ao sincronizar envios do servidor no Firestore:', err);
        });
      }
      return confirmedSentDates;
    },
    [activeTenant, digestConfigs, getTenantOwnerAndMembers, todayISO]
  );

  // Synchronize enabled digest schedules with backend 60s daily scheduler
  useEffect(() => {
    if (
      !firebaseUser ||
      !emailVerified ||
      !activeTenant ||
      isTenantBlocked ||
      workspaceActor.role === 'visualizador'
    ) {
      return;
    }
    const canManageTeam = canInviteUsers(workspaceActor.role);
    const managedUsers = canManageTeam
      ? tenantUsers.filter((u) => canBeAssignedToTask(u.role) && Boolean(u.email))
      : workspaceActor.email
        ? [workspaceActor]
        : [];
    const eligibleUsers =
      canManageTeam &&
      workspaceActor.email &&
      !managedUsers.some((u) => u.id === workspaceActor.id)
        ? [workspaceActor, ...managedUsers]
        : managedUsers;
    if (eligibleUsers.length === 0) return;

    const schedules = eligibleUsers.map((u) => {
      const cfg =
        digestConfigs[u.id] ??
        createDefaultDigestConfig({
          tenantId: activeTenant.id,
          profileId: u.id,
          recipientUid: u.uid ?? (u.id === workspaceActor.id ? firebaseUser.uid : null),
          recipientName: u.name,
        });
      return {
        profileId: u.id,
        recipientUid: cfg.recipientUid ?? u.uid ?? null,
        recipientName: u.name,
        recipientEmail: u.email,
        enabled: cfg.enabled,
        sendTime: cfg.sendTime,
        timezone: cfg.timezone || DEFAULT_DIGEST_TIMEZONE,
        includeCompleted: cfg.includeCompleted,
        includeNoDueDate: cfg.includeNoDueDate,
        lastSentDate: cfg.lastSentDate,
        lastSentAt: cfg.lastSentAt,
        lastStatus: cfg.lastStatus,
      };
    });

    const timer = window.setTimeout(() => {
      void syncDailyDigestSchedulesViaApi({
        tenantId: activeTenant.id,
        tenantName: activeTenant.name,
        schedules,
        items: activeTenantItems,
        projectsById,
        listsById,
        teamsById,
      }).then((resp) => {
        if (!resp?.serverDispatchedUpdates?.length) return;
        void applyServerDispatchedUpdates(resp.serverDispatchedUpdates, eligibleUsers);
      });
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [
    firebaseUser,
    emailVerified,
    activeTenant,
    isTenantBlocked,
    workspaceActor,
    tenantUsers,
    digestConfigs,
    activeTenantItems,
    projectsById,
    listsById,
    teamsById,
    applyServerDispatchedUpdates,
  ]);

  // Client-side backup sweep every 60s when email provider is configured
  const autoDigestSweepRef = useRef(false);
  useEffect(() => {
    if (
      !firebaseUser ||
      !emailVerified ||
      !activeTenant ||
      isTenantBlocked ||
      !digestProviderStatus.configured ||
      workspaceActor.role === 'visualizador'
    ) {
      return;
    }

    const runSweep = async () => {
      if (autoDigestSweepRef.current) return;
      autoDigestSweepRef.current = true;
      try {
        const canManageTeam = canInviteUsers(workspaceActor.role);
        const managedCandidates = canManageTeam
          ? tenantUsers.filter(
              (u) => canBeAssignedToTask(u.role) && u.status !== 'inativo' && Boolean(u.email)
            )
          : workspaceActor.email
            ? [workspaceActor]
            : [];
        const candidates =
          canManageTeam &&
          workspaceActor.email &&
          !managedCandidates.some((u) => u.id === workspaceActor.id)
            ? [workspaceActor, ...managedCandidates]
            : managedCandidates;

        const dueCandidates: Array<{ member: User; cfg: DailyDigestConfig; dateISO: string }> = [];
        for (const member of candidates) {
          const cfg = digestConfigs[member.id];
          if (!cfg || !cfg.enabled) continue;
          const tzNow = getNowInTimezone(cfg.timezone || DEFAULT_DIGEST_TIMEZONE);
          if (
            isDigestScheduleDue({
              enabled: cfg.enabled,
              sendTime: cfg.sendTime,
              lastSentDate: cfg.lastSentDate,
              currentDateISO: tzNow.dateISO,
              currentTimeHHMM: tzNow.timeHHMM,
            })
          ) {
            dueCandidates.push({ member, cfg, dateISO: tzNow.dateISO });
          }
        }

        if (dueCandidates.length === 0) return;

        // First pull any background dispatches from the server so the browser never duplicates
        // an email the server scheduler already sent today.
        const syncSchedules = dueCandidates.map(({ member, cfg }) => ({
          profileId: member.id,
          recipientUid: cfg.recipientUid ?? member.uid ?? null,
          recipientName: member.name,
          recipientEmail: member.email,
          enabled: cfg.enabled,
          sendTime: cfg.sendTime,
          timezone: cfg.timezone || DEFAULT_DIGEST_TIMEZONE,
          includeCompleted: cfg.includeCompleted,
          includeNoDueDate: cfg.includeNoDueDate,
          lastSentDate: cfg.lastSentDate,
          lastSentAt: cfg.lastSentAt,
          lastStatus: cfg.lastStatus,
        }));

        const syncResp = await syncDailyDigestSchedulesViaApi({
          tenantId: activeTenant.id,
          tenantName: activeTenant.name,
          schedules: syncSchedules,
          items: activeTenantItems,
          projectsById,
          listsById,
          teamsById,
        });
        const serverConfirmedSentDates = await applyServerDispatchedUpdates(
          syncResp?.serverDispatchedUpdates,
          candidates
        );

        for (const { member, cfg, dateISO } of dueCandidates) {
          if (serverConfirmedSentDates.get(member.id) === dateISO) {
            continue;
          }
          await handleSendDigestNow(member, cfg, 'automatico');
        }
      } finally {
        autoDigestSweepRef.current = false;
      }
    };

    const intervalId = window.setInterval(() => {
      void runSweep();
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, [
    firebaseUser,
    emailVerified,
    activeTenant,
    isTenantBlocked,
    digestProviderStatus.configured,
    workspaceActor,
    tenantUsers,
    digestConfigs,
    activeTenantItems,
    projectsById,
    listsById,
    teamsById,
    applyServerDispatchedUpdates,
    handleSendDigestNow,
  ]);

  const consolidatedItems = useMemo(
    () =>
      filterWorkItems({
        items: activeTenantItems,
        user: workspaceActor,
        projectsById,
        usersById,
        scope,
        filters,
        referenceDateISO: todayISO,
      }),
    [activeTenantItems, workspaceActor, projectsById, usersById, scope, filters, todayISO]
  );

  const userNotifications = useMemo(
    () =>
      notifications.filter(
        (n) =>
          !archivedItemIds.has(n.itemId) &&
          isNotificationForUser(n, workspaceActor, firebaseUser?.uid ?? null)
      ),
    [notifications, archivedItemIds, workspaceActor, firebaseUser?.uid]
  );

  const unreadNotificationCounts = useMemo(
    () => countUnreadNotifications(userNotifications),
    [userNotifications]
  );

  const mentionedConsolidatedItems = useMemo(() => {
    const base = getMentionedItemsForUser(
      activeTenantItems,
      workspaceActor,
      projectsById,
      (item, u) => isUserMentionedInItem(item, u, tenantUsers)
    );
    const searchNorm = filters.search.trim().toLowerCase();
    const statusFilter = filters.statusFilter ?? 'not_closed';
    return base.filter((item) => {
      if (statusFilter === 'not_closed' && item.status === 'encerrado') return false;
      if (statusFilter !== 'all' && statusFilter !== 'not_closed' && item.status !== statusFilter) {
        return false;
      }
      if (!searchNorm) return true;
      const projName = projectsById[item.projectId]?.name?.toLowerCase() ?? '';
      const assigneeName = item.assigneeId ? (usersById[item.assigneeId]?.name?.toLowerCase() ?? '') : '';
      return (
        item.name.toLowerCase().includes(searchNorm) ||
        item.description.toLowerCase().includes(searchNorm) ||
        projName.includes(searchNorm) ||
        assigneeName.includes(searchNorm)
      );
    });
  }, [activeTenantItems, workspaceActor, projectsById, tenantUsers, filters.search, filters.statusFilter, usersById]);

  const effectiveConsolidatedTab: ConsolidatedTasksTab =
    workspaceActor.role === 'visualizador' ? 'mentions' : consolidatedTab;

  const handleOpenNotification = (notification: UserNotification) => {
    if (!notification.read && activeWorkspaceTenantId) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n))
      );
      void markNotificationReadInFirestore(activeWorkspaceTenantId, notification.id, true).catch(
        (err) => {
          console.warn('[MainProject] Falha ao marcar notificação como lida:', err);
        }
      );
    }
    setIsNotificationsOpen(false);
    const target = itemsById[notification.itemId];
    if (!target) {
      setSyncError('Esta atividade não está mais disponível ou foi excluída.');
      return;
    }
    requestDrawerItem(target.id);
  };

  const handleDeleteNotification = (notificationId: string) => {
    const existing = notifications.find((n) => n.id === notificationId);
    setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
    if (activeWorkspaceTenantId) {
      void deleteNotificationInFirestore(activeWorkspaceTenantId, notificationId).catch((err) => {
        if (existing) {
          setNotifications((prev) => [existing, ...prev]);
        }
        setSyncError(formatActionError(err, 'Falha ao excluir notificação no servidor.'));
      });
    }
  };

  const handleMarkAllNotificationsRead = (tab: NotificationTab) => {
    const unreadInTab = filterNotificationsByTab(userNotifications, tab).filter((n) => !n.read);
    if (unreadInTab.length === 0) return;
    const ids = unreadInTab.map((n) => n.id);
    const idSet = new Set(ids);
    setNotifications((prev) =>
      prev.map((n) => (idSet.has(n.id) ? { ...n, read: true } : n))
    );
    if (activeWorkspaceTenantId) {
      void markNotificationsReadBatchInFirestore(activeWorkspaceTenantId, ids).catch((err) => {
        console.warn('[MainProject] Falha ao marcar notificações como lidas:', err);
      });
    }
  };

  const drawerItem =
    drawerItemId && !archivedItemIds.has(drawerItemId) ? itemsById[drawerItemId] : undefined;

  if (!authReady) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#F8F9FB] dark:bg-[#0E1117] text-[13px] text-[#4B5563] dark:text-[#94A3B8]">
        Carregando MainProject...
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <SignInScreen
        isSigningIn={isSigningIn}
        pendingEmailLink={pendingEmailLink}
        inviteContext={inviteContext}
        authError={authError}
        authNotice={authNotice}
        onClearFeedback={clearAuthFeedback}
        onDismissInvite={dismissInviteContext}
        onSwitchToPasswordInvite={clearPendingEmailLink}
        onGoogleSignIn={() => void signInWithGoogle()}
        onEmailSignIn={(email, password) => void signInWithEmail(email, password)}
        onEmailSignUp={(name, email, password) => void signUpWithEmail(name, email, password)}
        onCompleteEmailLink={(email) => void completeEmailLinkSignIn(email)}
        onRequestEmailAccessLink={(email) => void requestEmailAccessLink(email)}
        onPasswordReset={(email) => void sendPasswordReset(email)}
      />
    );
  }

  if (!emailVerified) {
    return (
      <VerifyEmailScreen
        email={firebaseUser.email ?? ''}
        isChecking={isRefreshingAuth}
        authError={authError}
        authNotice={authNotice}
        onCheckVerified={() => void refreshAuthUser()}
        onResend={() => void resendVerificationEmail()}
        onSignOut={() => void signOutUser()}
      />
    );
  }

  if (
    inviteContext?.email &&
    (firebaseUser.email ?? '').trim().toLowerCase() !== inviteContext.email
  ) {
    return (
      <InviteAccountMismatchScreen
        currentEmail={firebaseUser.email ?? ''}
        invitedEmail={inviteContext.email}
        tenantName={inviteContext.tenantName || undefined}
        onSwitchAccount={() => void signOutUser()}
        onContinueCurrent={dismissInviteContext}
      />
    );
  }

  const awaitingRosters =
    !isBootstrappedSuperAdmin && tenants.length > 0 && rostersLoadedKey !== tenantIdsKey;

  if (bootstrapping || bootstrapDoneUid !== firebaseUser.uid || !tenantsLoaded || awaitingRosters) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#F8F9FB] dark:bg-[#0E1117] text-[13px] text-[#4B5563] dark:text-[#94A3B8]">
        Sincronizando ambientes e dados no Firebase...
      </div>
    );
  }

  if (!isBootstrappedSuperAdmin && tenants.length === 0) {
    return (
      <PendingInviteScreen
        email={firebaseUser.email ?? ''}
        isChecking={bootstrapping}
        onRetry={() => void runBootstrap()}
        onSignOut={() => void signOutUser()}
      />
    );
  }

  if (isCurrentUserSuspendedInActiveTenant) {
    const authEmail = (firebaseUser.email ?? '').trim().toLowerCase();
    const otherActiveTenants = tenants.filter((t) => {
      if (t.id === subscribedTenantId) return false;
      const mInfo = memberRolesByTenant[t.id];
      if (mInfo?.status === 'suspenso') return false;
      const inv = tenantInvites.find(
        (i) =>
          i.tenantId === t.id &&
          (i.acceptedUid === firebaseUser.uid || (Boolean(authEmail) && i.email.toLowerCase() === authEmail))
      );
      if (inv?.status === 'inativo') return false;
      const prof = tenantProfiles.find(
        (p) => p.tenantId === t.id && (p.uid === firebaseUser.uid || p.id === inv?.profileId)
      );
      return prof?.status !== 'inativo';
    });

    return (
      <SuspendedAccessScreen
        email={firebaseUser.email ?? ''}
        tenantName={activeTenant?.name}
        otherActiveTenants={otherActiveTenants.map((t) => ({ id: t.id, name: t.name }))}
        isChecking={bootstrapping}
        onSelectTenant={(tid) => handleEnterTenant(tid)}
        onRetry={() => void runBootstrap()}
        onSignOut={() => void signOutUser()}
      />
    );
  }

  const canLeaveOpenDrawer = (): boolean => {
    if (!drawerItem) return true;
    if (
      !canEditBreakdown(
        workspaceActor.role,
        drawerItem,
        workspaceActor.id,
        projectsById[drawerItem.projectId]
      )
    ) {
      return true;
    }
    const summary = computeBreakdownWeightSummary(drawerItem);
    if (summary.isValid100) return true;
    setDrawerCloseBlockedToken((prev) => prev + 1);
    return false;
  };

  const requestDrawerItem = (nextId: string | null) => {
    if (nextId && archivedItemIds.has(nextId)) return;
    if (nextId === drawerItemId) return;
    if (!canLeaveOpenDrawer()) return;
    setDrawerCloseBlockedToken(0);
    setDrawerItemId(nextId);
  };

  const handleSelectMainSection = (sec: MainSection) => {
    if (sec === 'personal' && workspaceActor.role === 'visualizador') {
      setMobileNavOpen(false);
      return;
    }
    if (sec === 'impediments' && !canAccessImpedimentsPanel(workspaceActor.role)) {
      setMobileNavOpen(false);
      return;
    }
    if (!canLeaveOpenDrawer()) {
      setMobileNavOpen(false);
      return;
    }
    if (sec === 'scope') {
      setScope(
        workspaceActor.role === 'assistente'
          ? 'minhas_tarefas'
          : 'projetos_associados'
      );
      setFilters((prev) => ({
        ...prev,
        teamId: 'all',
        projectId: 'all',
        globalSearch: false,
      }));
    } else if (sec === 'project') {
      setFilters((prev) =>
        prev.globalSearch ? { ...prev, globalSearch: false } : prev
      );
    }
    if (sec !== 'manual') {
      lastNonManualSectionRef.current = sec;
    }
    setActiveSection(sec);
    setDrawerItemId(null);
    setDrawerCloseBlockedToken(0);
    setMobileNavOpen(false);
  };

  const handleToggleManual = () => {
    if (activeSection === 'manual') {
      const fallbackSec: MainSection =
        lastNonManualSectionRef.current && lastNonManualSectionRef.current !== 'manual'
          ? lastNonManualSectionRef.current
          : canManageTenants(currentUser.role) && !activeWorkspaceTenantId
            ? 'tenants'
            : 'project';
      handleSelectMainSection(fallbackSec);
      return;
    }
    lastNonManualSectionRef.current = activeSection;
    handleSelectMainSection('manual');
  };

  const handleSelectTeamFromSidebar = (teamId: string) => {
    if (!canLeaveOpenDrawer()) {
      setMobileNavOpen(false);
      return;
    }
    setSelectedTeamId(teamId);
    setTeamTab(workspaceActor.role === 'assistente' ? 'projetos' : 'overview');
    setActiveSection('team');
    setDrawerItemId(null);
    setDrawerCloseBlockedToken(0);
  };

  const handleSelectProjectFromSidebar = (projectId: string, listId: string | null = null) => {
    if (!canLeaveOpenDrawer()) {
      setMobileNavOpen(false);
      return;
    }
    const targetList = listId ? listsById[listId] : undefined;
    const safeListId =
      targetList &&
      targetList.archived &&
      !canArchiveProjectLists(workspaceActor.role, projectsById[projectId], workspaceActor)
        ? null
        : listId;
    setSelectedProjectId(projectId);
    setSelectedListId(safeListId);
    setFilters((prev) =>
      prev.globalSearch ? { ...prev, globalSearch: false } : prev
    );
    setProjectScope(
      workspaceActor.role === 'assistente' ? 'minhas_tarefas' : 'projetos_associados'
    );
    setActiveSection('project');
    setProjectTab(
      safeListId || workspaceActor.role === 'assistente' ? 'listas' : 'overview'
    );
    setDrawerItemId(null);
    setDrawerCloseBlockedToken(0);
  };

  const handleSelectScopeFromSidebar = (nextScope: ScopeMode) => {
    if (!canLeaveOpenDrawer()) {
      setMobileNavOpen(false);
      return;
    }
    setScope(nextScope);
    setFilters((prev) => ({
      ...prev,
      teamId: 'all',
      projectId: 'all',
      globalSearch: false,
    }));
    setActiveSection('scope');
    setDrawerItemId(null);
    setDrawerCloseBlockedToken(0);
  };

  const isSuperAdminRole = canManageTenants(currentUser.role);
  const showMobileTenantNav =
    !isSuperAdminRole || (Boolean(activeWorkspaceTenantId) && activeSection !== 'tenants');
  const showTenantWorkspaceNav = showMobileTenantNav && !isTenantBlocked;
  const showMobileTemplates =
    canManageTemplates(currentUser.role) || (isSuperAdminRole && showMobileTenantNav);
  const showMobileUsers =
    canInviteUsers(currentUser.role) || (isSuperAdminRole && showMobileTenantNav);

  return (
    <div className="h-dvh w-full overflow-hidden flex bg-[#F8F9FB] dark:bg-[#0E1117] text-[#111827] dark:text-[#F1F5F9]">
      {/* Coluna 1: Dark Left Rail */}
      <LeftRail
        activeSection={activeSection}
        onSelectSection={handleSelectMainSection}
        currentUser={currentUser}
        role={currentUser.role}
        tenants={tenants}
        activeTenantId={activeWorkspaceTenantId}
        referenceDateISO={todayISO}
        onEnterTenant={handleEnterTenant}
        onExitTenant={handleExitTenant}
        firebaseEmail={firebaseUser.email}
        onSignOut={() => {
          void (async () => {
            await itemsPersisterRef.current?.flush();
            await signOutUser();
          })();
        }}
      />

      {/* Coluna 2: Sidebar Hierárquica */}
      <Sidebar
        tenant={activeTenant}
        tenants={tenants}
        isTenantBlocked={isTenantBlocked}
        teams={tenantTeams}
        projects={tenantProjects}
        lists={tenantLists}
        currentUser={currentUser}
        assignedProjectIds={assignedProjectIdsForAssistente}
        activeSection={activeSection}
        selectedTeamId={activeTeam?.id ?? selectedTeamId}
        selectedProjectId={activeProject?.id ?? ''}
        selectedListId={selectedListId}
        scope={scope}
        onEnterTenant={handleEnterTenant}
        onExitTenant={handleExitTenant}
        onSelectTeam={handleSelectTeamFromSidebar}
        onSelectProject={handleSelectProjectFromSidebar}
        onSelectScopeView={handleSelectScopeFromSidebar}
        onSelectSection={handleSelectMainSection}
        onOpenCreateTeam={() => setModal({ kind: 'create-team' })}
        onOpenCreateProject={(teamId) =>
          setModal({ kind: 'create-project', defaultTeamId: teamId })
        }
        onOpenCreateList={(projectId) =>
          setModal({ kind: 'create-list', projectId })
        }
        onOpenArchiveList={(list) =>
          setModal({ kind: 'archive-list', listId: list.id })
        }
        onUnarchiveList={(list) => handleSetListArchived(list.id, false)}
        onOpenDeleteList={(list) =>
          setModal({ kind: 'delete-list', listId: list.id })
        }
      />

      {/* Coluna 3: Workspace Principal */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <TopBar
          activeSection={activeSection}
          team={activeTeam}
          project={activeProject}
          selectedListName={
            selectedListId ? listsById[selectedListId]?.name ?? null : null
          }
          selectedListType={
            selectedListId && listsById[selectedListId]
              ? getListType(listsById[selectedListId])
              : null
          }
          currentUser={currentUser}
          canQuickCreate={
            canManageStructure(workspaceActor.role) ||
            (canCreateItems(workspaceActor.role, activeProject, workspaceActor) &&
              Boolean(activeProject))
          }
          onBackToTenants={currentUser.role === 'superadmin' ? handleExitTenant : undefined}
          onOpenMobileMenu={() => setMobileNavOpen(true)}
          onOpenManual={handleToggleManual}
          unreadNotificationsCount={showTenantWorkspaceNav ? unreadNotificationCounts.total : 0}
          isNotificationsOpen={isNotificationsOpen}
          onOpenNotifications={
            showTenantWorkspaceNav && activeWorkspaceTenantId
              ? () => setIsNotificationsOpen((prev) => !prev)
              : undefined
          }
          onOpenQuickAction={() => {
            if (isTenantBlocked || activeSection === 'templates') return;
            if (activeProject) {
              const gov = getProjectGovernance(activeProject.id);
              const selectedObj = selectedListId ? listsById[selectedListId] : undefined;
              const targetList =
                selectedObj &&
                !selectedObj.archived &&
                selectedObj.projectId === activeProject.id &&
                canCreateItemsInList(
                  workspaceActor.role,
                  gov.status,
                  selectedObj,
                  activeProject,
                  workspaceActor
                )
                  ? selectedObj
                  : activeTenantLists.find(
                      (l) =>
                        l.projectId === activeProject.id &&
                        canCreateItemsInList(
                          workspaceActor.role,
                          gov.status,
                          l,
                          activeProject,
                          workspaceActor
                        )
                    );
              if (targetList) {
                setModal({
                  kind: 'create-item',
                  projectId: activeProject.id,
                  listId: targetList.id,
                  parentId: null,
                  defaultType: 'tarefa',
                });
              } else if (
                canManageProjectLists(workspaceActor.role, activeProject, workspaceActor)
              ) {
                setModal({ kind: 'create-list', projectId: activeProject.id });
              }
            }
          }}
        />

        <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {membershipConsistencyWarning && (
            <div
              role="status"
              data-testid="membership-consistency-warning"
              className="mx-4 mt-3 px-3 py-2 bg-[#FFFBEB] dark:bg-[#451A03]/50 border border-[#FDE68A] dark:border-[#B45309]/50 text-[#92400E] dark:text-[#FCD34D] text-[12px] rounded-[2px] flex items-center justify-between gap-3 shrink-0 flex-wrap"
            >
              <span>{membershipConsistencyWarning}</span>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  disabled={isVerifyingMembership}
                  onClick={() => void handleResyncMembershipAccess()}
                  className="text-[11px] font-semibold underline hover:text-[#78350F] disabled:opacity-60 cursor-pointer"
                >
                  {isVerifyingMembership ? 'Ressincronizando...' : 'Ressincronizar acesso'}
                </button>
                <button
                  type="button"
                  onClick={() => setMembershipConsistencyWarning(null)}
                  className="text-[11px] font-medium underline hover:text-[#78350F] cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          )}
          {syncError && (
            <div
              role="alert"
              className="mx-4 mt-3 px-3 py-2 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/50 text-[#991B1B] dark:text-[#FCA5A5] text-[12px] rounded-[2px] flex items-center justify-between gap-3 shrink-0"
            >
              <span>{syncError}</span>
              <button
                type="button"
                onClick={() => setSyncError(null)}
                className="text-[11px] font-medium underline hover:text-[#7F1D1D] shrink-0 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          )}
          {activeSection === 'manual' ? (
            <UserManualView onBack={handleToggleManual} />
          ) : isTenantBlocked ? (
            <div
              data-testid="tenant-deactivated-banner"
              className="m-6 p-6 bg-white dark:bg-[#161B22] border border-[#FECACA] dark:border-[#B91C1C]/50 rounded-[2px] max-w-xl space-y-2"
            >
              <div className="text-[12px] font-mono uppercase text-[#B91C1C] dark:text-[#FCA5A5] font-semibold">
                Tenant Desativado
              </div>
              <h1 className="text-[18px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                {activeTenant?.name} está com acesso suspenso
              </h1>
              <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8]">
                {activeTenant?.manuallyDisabled
                  ? 'Este ambiente foi desativado manualmente pelo SuperAdmin.'
                  : `O contrato deste tenant venceu na data ${activeTenant?.expiresAt ?? ''}. Solicite renovação ao SuperAdmin para reativar o ambiente.`}
              </p>
            </div>
          ) : (
            <>
              {activeSection === 'tenants' && canManageTenants(currentUser.role) && (
                <div className="flex-1 w-full overflow-y-auto">
                  <SuperAdminTenantsView
                    tenants={tenants}
                    users={users}
                    invites={tenantInvites}
                    referenceDateISO={todayISO}
                    onCreateTenant={handleCreateTenant}
                    onUpdateTenantRules={handleUpdateTenantRules}
                    onRegisterTenantGestor={handleRegisterTenantGestor}
                    onResendInvite={handleResendInvite}
                    onDeleteTenant={handleDeleteTenant}
                    onPurgeAllTenants={handlePurgeAllTenants}
                    onEnterTenant={handleEnterTenant}
                    onToggleUserStatus={handleToggleTenantUserStatus}
                    onChangeUserRole={handleChangeTenantUserRole}
                    onChangeUserTitle={handleChangeTenantUserTitle}
                  />
                </div>
              )}

              {activeSection === 'users' &&
                canInviteUsers(workspaceActor.role) &&
                activeTenant && (
                  <div className="flex-1 w-full overflow-y-auto">
                    <TenantUsersView
                      tenant={activeTenant}
                      users={tenantUsers}
                      invites={tenantInvites}
                      currentUserId={workspaceActor.id}
                      actorRole={isBootstrappedSuperAdmin ? 'superadmin' : workspaceActor.role}
                      referenceDateISO={todayISO}
                      onInviteUser={handleInviteUser}
                      onResendInvite={handleResendInvite}
                      onToggleUserStatus={(targetUser, nextActive) =>
                        handleToggleTenantUserStatus(activeTenant.id, targetUser, nextActive)
                      }
                      onChangeUserRole={(targetUser, nextRole) =>
                        handleChangeTenantUserRole(activeTenant.id, targetUser, nextRole)
                      }
                      onChangeUserTitle={(targetUser, nextTitle) =>
                        handleChangeTenantUserTitle(activeTenant.id, targetUser, nextTitle)
                      }
                      onResetUserBindings={handleResetTenantUserBindings}
                      onOpenDailyDigest={() => {
                        setDigestModalTab('equipe');
                        setIsDigestModalOpen(true);
                      }}
                    />
                  </div>
                )}

              {activeSection === 'project' && activeProject && (
                <ProjectView
                  project={activeProject}
                  team={activeTeam}
                  activeTab={projectTab}
                  onChangeTab={setProjectTab}
                  lists={tenantLists}
                  selectedListId={selectedListId}
                  onSelectList={setSelectedListId}
                  listViewMode={listViewMode}
                  onChangeListViewMode={setListViewMode}
                  allItems={activeTenantItems}
                  archivedCompletedItems={archivedCompletedTenantItems}
                  progressMap={progressMap}
                  users={tenantUsers}
                  usersById={usersById}
                  projectsById={projectsById}
                  currentUser={workspaceActor}
                  scope={effectiveProjectScope}
                  onChangeScope={setProjectScope}
                  filters={filters}
                  onChangeFilters={setFilters}
                  activity={tenantActivity}
                  referenceDateISO={todayISO}
                  onToggleComplete={handleToggleComplete}
                  onChangeItemStatus={handleChangeItemStatus}
                  onAssumeItem={handleAssumeItem}
                  onUpdateItem={handleUpdateItem}
                  onQuickCreateItem={handleQuickCreateItem}
                  onOpenItem={(id) => requestDrawerItem(id)}
                  onOpenCreateItem={({ listId, parentId, defaultType }) =>
                    setModal({
                      kind: 'create-item',
                      projectId: activeProject.id,
                      listId,
                      parentId,
                      defaultType,
                    })
                  }
                  onOpenCreateList={(projectId) =>
                    setModal({ kind: 'create-list', projectId })
                  }
                  onDeleteItem={handleDeleteItem}
                  planning={
                    plannings[activeProject.id] ??
                    createEmptyPlanning(activeProject.id)
                  }
                  onUpdatePlanning={(next) => {
                    if (
                      isTenantBlocked ||
                      !canEditPlanning(workspaceActor.role, activeProject, workspaceActor) ||
                      !canMutateTenantProject(workspaceActor, activeProject, isTenantBlocked)
                    ) {
                      return;
                    }
                    setPlannings((prev) => ({ ...prev, [activeProject.id]: next }));
                    if (activeWorkspaceTenantId) {
                      const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
                      void updatePlanningInFirestore(activeWorkspaceTenantId, next, ownerUid, memberUids);
                    }
                  }}
                  scheduleGovernance={getProjectGovernance(activeProject.id)}
                  baselineSnapshot={scheduleSnapshots[activeProject.id]}
                  onFinalizeSchedule={handleFinalizeSchedule}
                  onStartModifySchedule={handleStartModifySchedule}
                  onCancelModifySchedule={handleCancelModifySchedule}
                  onSaveModifiedSchedule={handleSaveModifiedSchedule}
                  onBulkChangeStatus={handleBulkChangeStatus}
                  onBulkMoveToList={handleBulkMoveToList}
                  onBulkDeleteItems={handleBulkDeleteItems}
                  onOpenEditProject={(projectId) =>
                    setModal({ kind: 'edit-project', projectId })
                  }
                  onOpenDeleteProject={(projectId) =>
                    setModal({ kind: 'delete-project', projectId })
                  }
                  onOpenEditList={(list) =>
                    setModal({ kind: 'edit-list', listId: list.id })
                  }
                  onOpenArchiveList={(list) =>
                    setModal({ kind: 'archive-list', listId: list.id })
                  }
                  onUnarchiveList={(list) => handleSetListArchived(list.id, false)}
                  onOpenDeleteList={(list) =>
                    setModal({ kind: 'delete-list', listId: list.id })
                  }
                  onMarkReportSent={handleMarkMonthlyReportSent}
                  onMoveWorkItem={handleMoveWorkItem}
                  onSaveListAsTemplate={
                    canManageTemplates(workspaceActor.role)
                      ? (tplData) => {
                          if (isTenantBlocked || !activeWorkspaceTenantId) return;
                          const newTpl: ListTemplate = {
                            ...tplData,
                            id: `tpl-${Date.now()}`,
                            tenantId: activeWorkspaceTenantId,
                            updatedAt: todayISO,
                            createdBy: currentUser.name,
                          };
                          setTemplates((prev) => [newTpl, ...prev]);
                          const { ownerUid, memberUids } = getTenantOwnerAndMembers(
                            activeWorkspaceTenantId
                          );
                          void createTemplateInFirestore(
                            newTpl,
                            activeWorkspaceTenantId,
                            ownerUid,
                            memberUids
                          ).catch(() => {
                            setTemplates((prev) => prev.filter((t) => t.id !== newTpl.id));
                            setSyncError(
                              'Não foi possível salvar o modelo na Biblioteca de Modelos. Tente novamente.'
                            );
                          });
                          logActivity(
                            'Modelo criado a partir de lista',
                            `Modelo "${newTpl.name}" salvo com ${newTpl.items.length} itens.`,
                            activeProject.id
                          );
                        }
                      : undefined
                  }
                  onOpenTemplatesLibrary={
                    canManageTemplates(workspaceActor.role)
                      ? () => setActiveSection('templates')
                      : undefined
                  }
                  effortConfig={activeEffortConfig}
                />
              )}

              {activeSection === 'project' && !activeProject && (
                <div className="p-8 text-center text-[13px] text-[#6B7280] dark:text-[#94A3B8] space-y-3">
                  <p>Nenhum projeto cadastrado ou associado neste tenant.</p>
                  <div className="flex items-center justify-center gap-2">
                    {canManageStructure(workspaceActor.role) && activeTeam && (
                      <button
                        type="button"
                        onClick={() =>
                          setModal({
                            kind: 'create-project',
                            defaultTeamId: activeTeam.id,
                          })
                        }
                        className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] cursor-pointer"
                      >
                        Criar primeiro projeto
                      </button>
                    )}
                    {canManageStructure(workspaceActor.role) && !activeTeam && (
                      <button
                        type="button"
                        onClick={() => setModal({ kind: 'create-team' })}
                        className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] cursor-pointer"
                      >
                        Criar primeira equipe
                      </button>
                    )}
                  </div>
                </div>
              )}

              {activeSection === 'team' && activeTeam && (
                <TeamView
                  team={activeTeam}
                  allTeams={tenantTeams}
                  projects={tenantProjects}
                  lists={activeTenantLists}
                  plannings={plannings}
                  allItems={activeTenantItems}
                  archivedCompletedItems={archivedCompletedTenantItems}
                  personalDemands={tenantPersonalDemands}
                  progressMap={progressMap}
                  users={tenantUsers}
                  usersById={usersById}
                  currentUser={workspaceActor}
                  activity={tenantActivity}
                  referenceDateISO={todayISO}
                  activeTab={teamTab}
                  onChangeTab={setTeamTab}
                  onSelectProject={(projectId) => {
                    setSelectedProjectId(projectId);
                    setSelectedListId(null);
                    setProjectScope(
                      workspaceActor.role === 'assistente' ? 'minhas_tarefas' : 'projetos_associados'
                    );
                    setProjectTab(
                      workspaceActor.role === 'assistente' ? 'listas' : 'overview'
                    );
                    setActiveSection('project');
                  }}
                  onOpenCreateProject={(teamId) =>
                    setModal({ kind: 'create-project', defaultTeamId: teamId })
                  }
                  onOpenEditTeam={(teamId) => setModal({ kind: 'edit-team', teamId })}
                  onOpenEditProject={(projectId) =>
                    setModal({ kind: 'edit-project', projectId })
                  }
                  onOpenDeleteProject={(projectId) =>
                    setModal({ kind: 'delete-project', projectId })
                  }
                  onOpenItem={(id) => requestDrawerItem(id)}
                  effortConfig={activeEffortConfig}
                  onUpdateEffortConfig={handleUpdateTenantEffortConfig}
                />
              )}

              {activeSection === 'scope' && (
                <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
                  <FilterToolbar
                    currentUser={workspaceActor}
                    scope={scope}
                    onChangeScope={setScope}
                    filters={filters}
                    onChangeFilters={setFilters}
                    teams={visibleTeamsForScope}
                    projects={visibleProjects}
                    users={tenantUsers}
                    items={activeTenantItems}
                    showProjectFilter={effectiveConsolidatedTab === 'tasks'}
                    resultsCount={
                      effectiveConsolidatedTab === 'mentions'
                        ? mentionedConsolidatedItems.length
                        : consolidatedItems.length
                    }
                    rightSlot={
                      workspaceActor.role !== 'visualizador' ? (
                        <button
                          type="button"
                          data-testid="open-daily-digest-btn"
                          onClick={() => {
                            setDigestModalTab('meu');
                            setIsDigestModalOpen(true);
                          }}
                          className={`px-2.5 py-1 text-[11px] font-medium border rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            digestConfigs[workspaceActor.id]?.enabled
                              ? 'border-[#BFDBFE] dark:border-[#1D4ED8]/50 bg-[#EFF6FF] dark:bg-[#172554]/55 text-[#1D4ED8] dark:text-[#93C5FD] hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/60'
                              : 'border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
                          }`}
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>
                            {digestConfigs[workspaceActor.id]?.enabled
                              ? `Relatório diário (${digestConfigs[workspaceActor.id]?.sendTime})`
                              : 'Relatório diário por e-mail'}
                          </span>
                        </button>
                      ) : undefined
                    }
                  />
                  <ConsolidatedTasksView
                    scope={scope}
                    items={consolidatedItems}
                    mentionedItems={mentionedConsolidatedItems}
                    activeTab={effectiveConsolidatedTab}
                    onChangeTab={setConsolidatedTab}
                    allItems={activeTenantItems}
                    projectsById={projectsById}
                    teamsById={teamsById}
                    listsById={listsById}
                    usersById={usersById}
                    progressMap={progressMap}
                    currentUser={workspaceActor}
                    referenceDateISO={todayISO}
                    searchQuery={filters.search}
                    isGlobalSearch={filters.search.trim().length > 0 && filters.projectId === 'all'}
                    onToggleComplete={handleToggleComplete}
                    onAssumeItem={handleAssumeItem}
                    onOpenItem={(id) => requestDrawerItem(id)}
                  />
                </div>
              )}

              {activeSection === 'personal' && workspaceActor.role !== 'visualizador' && (
                <PersonalDemandsView
                  demands={myPersonalDemands}
                  currentUser={workspaceActor}
                  onCreateDemand={handleCreatePersonalDemand}
                  onToggleDemand={handleTogglePersonalDemand}
                  onUpdateDemandTitle={handleUpdatePersonalDemandTitle}
                  onDeleteDemand={handleDeletePersonalDemand}
                />
              )}

              {activeSection === 'impediments' &&
                canAccessImpedimentsPanel(workspaceActor.role) && (
                  <ImpedimentsPanelView
                    items={activeTenantItems}
                    projects={tenantProjects}
                    teams={tenantTeams}
                    lists={activeTenantLists}
                    users={tenantUsers}
                    usersById={usersById}
                    projectsById={projectsById}
                    teamsById={teamsById}
                    listsById={listsById}
                    currentUser={workspaceActor}
                    onOpenItem={(id) => requestDrawerItem(id)}
                    onUpdateItem={handleUpdateItem}
                  />
                )}

              {activeSection === 'teams' && (
                <div className="flex-1 w-full overflow-y-auto">
                  <TeamsView
                    teams={tenantTeams}
                    projects={tenantProjects}
                    users={tenantUsers}
                    currentUser={workspaceActor}
                    onOpenCreateTeam={() => setModal({ kind: 'create-team' })}
                    onOpenEditTeam={(teamId) => setModal({ kind: 'edit-team', teamId })}
                    onOpenCreateProject={(teamId) =>
                      setModal({ kind: 'create-project', defaultTeamId: teamId })
                    }
                    onOpenEditProject={(projectId) =>
                      setModal({ kind: 'edit-project', projectId })
                    }
                    onOpenDeleteProject={(projectId) =>
                      setModal({ kind: 'delete-project', projectId })
                    }
                    onOpenInviteUsers={() => setActiveSection('users')}
                    onSelectProject={(projectId) => {
                      setSelectedProjectId(projectId);
                      setSelectedListId(null);
                      setProjectScope(
                        workspaceActor.role === 'assistente' ? 'minhas_tarefas' : 'projetos_associados'
                      );
                      setProjectTab(
                        workspaceActor.role === 'assistente' ? 'listas' : 'overview'
                      );
                      setActiveSection('project');
                    }}
                    onSelectTeam={(teamId) => {
                      setSelectedTeamId(teamId);
                      setTeamTab(
                        workspaceActor.role === 'assistente' ? 'projetos' : 'overview'
                      );
                      setActiveSection('team');
                    }}
                    onOpenTeamPanel={(teamId) => {
                      setSelectedTeamId(teamId);
                      setTeamTab('painel');
                      setActiveSection('team');
                    }}
                  />
                </div>
              )}

              {activeSection === 'templates' &&
                canManageTemplates(workspaceActor.role) && (
                  <div className="flex-1 w-full overflow-y-auto">
                    <TemplatesLibrary
                      templates={tenantTemplates}
                      projects={tenantProjects.filter((p) =>
                        canMutateTenantProject(workspaceActor, p, isTenantBlocked)
                      )}
                      canDelete={canDeleteTemplates(workspaceActor.role)}
                      onCreateTemplate={(tplData) => {
                        if (
                          isTenantBlocked ||
                          !activeWorkspaceTenantId ||
                          !canManageTemplates(workspaceActor.role)
                        ) {
                          return;
                        }
                        const newTpl: ListTemplate = {
                          ...tplData,
                          id: `tpl-${Date.now()}`,
                          tenantId: activeWorkspaceTenantId,
                          updatedAt: todayISO,
                          createdBy: currentUser.name,
                        };
                        setTemplates((prev) => [newTpl, ...prev]);
                        const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
                        void createTemplateInFirestore(newTpl, activeWorkspaceTenantId, ownerUid, memberUids).catch(
                          () => {
                            setTemplates((prev) => prev.filter((t) => t.id !== newTpl.id));
                            setSyncError(
                              'Não foi possível salvar o novo modelo. Tente novamente.'
                            );
                          }
                        );
                        logActivity(
                          'Modelo criado',
                          `Modelo "${newTpl.name}" salvo na Biblioteca de Modelos (${newTpl.items.length} itens).`
                        );
                        return newTpl.id;
                      }}
                      onUpdateTemplate={(templateId, tplData) => {
                        if (
                          isTenantBlocked ||
                          !activeWorkspaceTenantId ||
                          !canManageTemplates(workspaceActor.role)
                        ) {
                          return;
                        }
                        const existing = templates.find((t) => t.id === templateId);
                        if (!existing) return;
                        const updatedTpl = buildUpdatedTemplateRecord(
                          existing,
                          tplData,
                          todayISO
                        );
                        setTemplates((prev) =>
                          prev.map((t) => (t.id === templateId ? updatedTpl : t))
                        );
                        const { ownerUid, memberUids } = getTenantOwnerAndMembers(
                          activeWorkspaceTenantId
                        );
                        void updateTemplateInFirestore(
                          updatedTpl,
                          activeWorkspaceTenantId,
                          ownerUid,
                          memberUids
                        ).catch(() => {
                          setTemplates((prev) =>
                            prev.map((t) => (t.id === templateId ? existing : t))
                          );
                          setSyncError(
                            'Não foi possível salvar as alterações do modelo. Tente novamente.'
                          );
                        });
                        logActivity(
                          'Modelo atualizado',
                          `Modelo "${updatedTpl.name}" atualizado (${updatedTpl.items.length} itens).`
                        );
                      }}
                      onDeleteTemplate={(templateId) => {
                        if (
                          isTenantBlocked ||
                          !activeWorkspaceTenantId ||
                          !canDeleteTemplates(workspaceActor.role)
                        ) {
                          return;
                        }
                        setTemplates((prev) =>
                          prev.filter((t) => t.id !== templateId)
                        );
                        void deleteTemplateInFirestore(activeWorkspaceTenantId, templateId);
                      }}
                      onInstantiateTemplate={handleInstantiateTemplate}
                    />
                  </div>
                )}
            </>
          )}
        </main>

        {showNoTimerReminderBar && (
          <div
            role="status"
            data-testid="no-timer-reminder-bar"
            className="h-[24px] px-3 bg-[#D97706] text-white border-t border-[#B45309] flex items-center justify-center gap-1.5 text-[11px] font-medium tracking-tight shrink-0 z-20"
          >
            <Clock className="w-3 h-3 shrink-0" />
            <span>Você não está contabilizando tempo de atividade</span>
          </div>
        )}

        {/* Barra de navegação inferior no Mobile (< lg) */}
        <nav
          aria-label="Navegação rápida mobile"
          data-testid="mobile-bottom-nav"
          className="lg:hidden h-[54px] shrink-0 bg-[#18191C] dark:bg-[#0B0E14] text-white border-t border-[#272A30] dark:border-[#1E2430] flex items-center justify-around px-1 z-30"
        >
          {isSuperAdminRole && (
            <button
              type="button"
              onClick={() => handleExitTenant()}
              className={`min-h-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                activeSection === 'tenants' ? 'text-[#60A5FA]' : 'text-[#9CA3AF] dark:text-[#64748B]'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Tenants</span>
            </button>
          )}
          {showMobileTenantNav && (
            <>
              <button
                type="button"
                onClick={() => handleSelectMainSection('project')}
                className={`min-h-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                  activeSection === 'project' ? 'text-[#60A5FA]' : 'text-[#9CA3AF] dark:text-[#64748B]'
                }`}
              >
                <FolderKanban className="w-4 h-4" />
                <span>Projetos</span>
              </button>
              {currentUser.role !== 'visualizador' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSelectMainSection('scope')}
                    className={`min-h-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                      activeSection === 'scope' ? 'text-[#60A5FA]' : 'text-[#9CA3AF] dark:text-[#64748B]'
                    }`}
                  >
                    <CheckSquare className="w-4 h-4" />
                    <span>Tarefas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectMainSection('personal')}
                    className={`min-h-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                      activeSection === 'personal' ? 'text-[#60A5FA]' : 'text-[#9CA3AF] dark:text-[#64748B]'
                    }`}
                  >
                    <ListChecks className="w-4 h-4" />
                    <span>Próprias</span>
                  </button>
                </>
              )}
              {canAccessImpedimentsPanel(workspaceActor.role) && (
                <button
                  type="button"
                  onClick={() => handleSelectMainSection('impediments')}
                  className={`min-h-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                    activeSection === 'impediments' ? 'text-[#60A5FA]' : 'text-[#9CA3AF] dark:text-[#64748B]'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>Entraves</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSelectMainSection('teams')}
                className={`min-h-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                  activeSection === 'teams' || activeSection === 'team'
                    ? 'text-[#60A5FA]'
                    : 'text-[#9CA3AF] dark:text-[#64748B]'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Equipes</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="min-h-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#9CA3AF] dark:text-[#64748B] cursor-pointer"
          >
            <Menu className="w-4 h-4" />
            <span>Menu</span>
          </button>
        </nav>
      </div>

      {/* Gaveta de navegação Mobile (< lg) */}
      {mobileNavOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navegação mobile"
          data-testid="mobile-nav-drawer"
          className="fixed inset-0 z-50 lg:hidden flex"
        >
          <div
            className="fixed inset-0 bg-black/45 dark:bg-black/70"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 w-[290px] max-w-[86vw] h-full bg-white dark:bg-[#161B22] border-r border-[#D1D5DB] dark:border-[#303847] flex flex-col overflow-hidden">
            <div className="px-3 py-2.5 bg-[#18191C] dark:bg-[#0B0E14] text-white border-b border-transparent dark:border-[#1E2430] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center rounded-[2px] shrink-0">
                  MP
                </span>
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold truncate">
                    {currentUser.name}
                  </div>
                  <div className="text-[10px] text-[#9CA3AF] dark:text-[#64748B] truncate">
                    {ROLE_METADATA[currentUser.role].label}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Fechar menu de navegação"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#9CA3AF] dark:text-[#64748B] hover:text-white rounded-[2px] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {showMobileTenantNav && (showMobileTemplates || showMobileUsers) && (
              <div className="p-2 bg-[#222429] border-b border-[#272A30] grid grid-cols-2 gap-1.5 shrink-0">
                {showMobileTemplates && (
                  <button
                    type="button"
                    onClick={() => handleSelectMainSection('templates')}
                    className={`px-2 py-2 rounded-[4px] flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                      activeSection === 'templates'
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#D1D5DB] hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6]'
                    }`}
                  >
                    <LayoutTemplate className="w-3.5 h-3.5" />
                    <span>Modelos</span>
                  </button>
                )}
                {showMobileUsers && (
                  <button
                    type="button"
                    onClick={() => handleSelectMainSection('users')}
                    className={`px-2 py-2 rounded-[4px] flex items-center justify-center gap-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                      activeSection === 'users'
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#D1D5DB] hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6]'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Usuários</span>
                  </button>
                )}
              </div>
            )}

            <Sidebar
              isMobileDrawer
              onAfterNavigate={() => setMobileNavOpen(false)}
              tenant={activeTenant}
              tenants={tenants}
              isTenantBlocked={isTenantBlocked}
              teams={tenantTeams}
              projects={tenantProjects}
              lists={tenantLists}
              currentUser={currentUser}
              assignedProjectIds={assignedProjectIdsForAssistente}
              activeSection={activeSection}
              selectedTeamId={activeTeam?.id ?? selectedTeamId}
              selectedProjectId={activeProject?.id ?? ''}
              selectedListId={selectedListId}
              scope={scope}
              onEnterTenant={handleEnterTenant}
              onExitTenant={handleExitTenant}
              onSelectTeam={handleSelectTeamFromSidebar}
              onSelectProject={handleSelectProjectFromSidebar}
              onSelectScopeView={handleSelectScopeFromSidebar}
              onSelectSection={handleSelectMainSection}
              onOpenCreateTeam={() => {
                setMobileNavOpen(false);
                setModal({ kind: 'create-team' });
              }}
              onOpenCreateProject={(teamId) => {
                setMobileNavOpen(false);
                setModal({ kind: 'create-project', defaultTeamId: teamId });
              }}
              onOpenCreateList={(projectId) => {
                setMobileNavOpen(false);
                setModal({ kind: 'create-list', projectId });
              }}
              onOpenArchiveList={(list) => {
                setMobileNavOpen(false);
                setModal({ kind: 'archive-list', listId: list.id });
              }}
              onUnarchiveList={(list) => {
                setMobileNavOpen(false);
                handleSetListArchived(list.id, false);
              }}
              onOpenDeleteList={(list) => {
                setMobileNavOpen(false);
                setModal({ kind: 'delete-list', listId: list.id });
              }}
            />

            <div className="px-3 py-2 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between gap-2 shrink-0">
              <span className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8] truncate">
                {firebaseUser.email ?? 'Conta autenticada'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  void (async () => {
                    await itemsPersisterRef.current?.flush();
                    await signOutUser();
                  })();
                }}
                className="px-2.5 py-1.5 text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#E5E7EB] dark:hover:bg-[#2A3241] rounded-[2px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Painel Lateral de Detalhes da Ação */}
      {drawerItem && (
        <ActionDrawer
          key={drawerItem.id}
          item={drawerItem}
          parentItem={
            drawerItem.parentId ? itemsById[drawerItem.parentId] : undefined
          }
          project={projectsById[drawerItem.projectId]}
          list={listsById[drawerItem.listId]}
          progress={
            progressMap[drawerItem.id] ?? {
              percent: drawerItem.completed ? 100 : 0,
              completedUnits: drawerItem.completed ? 1 : 0,
              totalUnits: 1,
              isCompleted: drawerItem.completed,
            }
          }
          users={tenantUsers}
          allItems={activeTenantItems}
          progressMap={progressMap}
          currentUser={workspaceActor}
          scheduleStatus={getProjectGovernance(drawerItem.projectId).status}
          onClose={() => requestDrawerItem(null)}
          onOpenItem={(id) => requestDrawerItem(id)}
          closeBlockedAttemptToken={drawerCloseBlockedToken}
          onToggleComplete={handleToggleComplete}
          onUpdateItem={handleUpdateItem}
          onAssumeItem={handleAssumeItem}
          onAddBlockingLink={handleAddBlockingLink}
          onRemoveBlockingLink={handleRemoveBlockingLink}
          onAddChecklist={handleAddChecklist}
          onToggleChecklist={handleToggleChecklist}
          onRemoveChecklist={handleRemoveChecklist}
          onAddAttachment={handleAddAttachment}
          onRemoveAttachment={handleRemoveAttachment}
          onAddComment={handleAddComment}
          onAddManualHistory={handleAddManualHistory}
          onDeleteItem={handleDeleteItem}
          effortConfig={activeEffortConfig}
        />
      )}

      {/* Lembrete inicial de estimativa de esforço para operadores */}
      {missingEffortModalIds && missingEffortModalIds.length > 0 && (
        <MissingEffortReminderModal
          initialItemIds={missingEffortModalIds}
          itemsById={itemsById}
          projectsById={projectsById}
          effortConfig={activeEffortConfig}
          onUpdateItem={handleUpdateItem}
          onOpenItem={(id) => requestDrawerItem(id)}
          onClose={() => setMissingEffortModalIds(null)}
        />
      )}

      {/* Painel de Notificações (Atribuições & Menções) */}
      {showTenantWorkspaceNav && activeWorkspaceTenantId && (
        <NotificationsPanel
          isOpen={isNotificationsOpen}
          notifications={userNotifications}
          users={tenantUsers}
          projectsById={projectsById}
          currentUser={workspaceActor}
          onClose={() => setIsNotificationsOpen(false)}
          onOpenNotification={handleOpenNotification}
          onDeleteNotification={handleDeleteNotification}
          onMarkAllRead={handleMarkAllNotificationsRead}
          onOpenMentionsTabInTasks={() => {
            setConsolidatedTab('mentions');
            setActiveSection('scope');
          }}
        />
      )}

      {/* Modais de Criação */}
      <CreateModals
        modal={modal}
        teams={tenantTeams}
        projects={tenantProjects}
        lists={tenantLists}
        users={tenantUsers}
        templates={canManageTemplates(workspaceActor.role) ? tenantTemplates : []}
        items={tenantItems}
        progressMap={progressMap}
        onClose={() => setModal({ kind: 'none' })}
        onUpdateTeam={handleUpdateTeam}
        onUpdateProject={handleUpdateProject}
        onDeleteProject={handleDeleteProject}
        onUpdateList={handleUpdateList}
        onArchiveList={(listId) => handleSetListArchived(listId, true)}
        onRequestArchiveList={(listId) => setModal({ kind: 'archive-list', listId })}
        canArchiveList={(list) =>
          !isTenantBlocked &&
          canArchiveProjectLists(workspaceActor.role, projectsById[list.projectId], workspaceActor)
        }
        onDeleteList={handleDeleteList}
        onRequestDeleteList={(listId) => setModal({ kind: 'delete-list', listId })}
        canDeleteList={(list) =>
          !isTenantBlocked &&
          canDeleteProjectLists(workspaceActor.role, projectsById[list.projectId], workspaceActor)
        }
        scheduleGovernances={scheduleGovernances}
        onCreateTeam={({ name, code, color, memberIds }) => {
          if (isTenantBlocked || !canManageStructure(workspaceActor.role) || !activeWorkspaceTenantId) return;
          const newTeam: Team = {
            id: `team-${Date.now()}`,
            tenantId: activeWorkspaceTenantId,
            name,
            code,
            color,
            memberIds: memberIds.filter((id) => Boolean(usersById[id])),
          };
          setTeams((prev) => [...prev, newTeam]);
          const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
          void createTeamInFirestore(newTeam, ownerUid, memberUids).catch((err) => {
            setSyncError(formatActionError(err, 'Falha ao criar equipe no servidor.'));
          });
          setModal({ kind: 'none' });
        }}
        onCreateProject={({ teamId, name, description, memberIds, responsibleOperatorIds }) => {
          if (isTenantBlocked || !canManageStructure(workspaceActor.role) || !activeWorkspaceTenantId) return;
          if (!tenantTeams.some((t) => t.id === teamId)) return;
          const safeMemberIds = Array.from(
            new Set(memberIds.filter((id) => Boolean(usersById[id])))
          );
          const safeMemberSet = new Set(safeMemberIds);
          const safeResponsibleIds = Array.from(
            new Set(
              responsibleOperatorIds.filter((id) => {
                if (!safeMemberSet.has(id)) return false;
                const u = usersById[id];
                return Boolean(u && u.role === 'operador' && u.status !== 'inativo');
              })
            )
          );
          const newProj: Project = {
            id: `proj-${Date.now()}`,
            tenantId: activeWorkspaceTenantId,
            teamId,
            name,
            description,
            memberIds: safeMemberIds,
            associatedUids: resolveProjectAssociatedUids(safeMemberIds),
            responsibleOperatorIds: safeResponsibleIds,
            responsibleUids: resolveProjectResponsibleUids(safeMemberIds, safeResponsibleIds),
            createdAt: todayISO,
          };
          const initGov = createInitialScheduleGovernance(newProj.id);
          const initPlan = createEmptyPlanning(newProj.id);
          setProjects((prev) => [...prev, newProj]);
          setPlannings((prev) => ({ ...prev, [newProj.id]: initPlan }));
          setScheduleGovernances((prev) => ({
            ...prev,
            [newProj.id]: initGov,
          }));
          const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);
          void createProjectWithDefaultsInFirestore(
            newProj,
            initPlan,
            initGov,
            ownerUid,
            memberUids
          ).catch((err) => {
            setSyncError(formatActionError(err, 'Falha ao criar projeto no servidor.'));
          });
          setSelectedProjectId(newProj.id);
          setSelectedListId(null);
          setProjectScope('projetos_associados');
          setActiveSection('project');
          setModal({ kind: 'none' });
        }}
        onCreateList={({
          projectId,
          name,
          description,
          templateId,
          listType,
          versioned,
          importedData,
        }) => {
          if (
            isTenantBlocked ||
            !canManageProjectLists(workspaceActor.role, projectsById[projectId], workspaceActor) ||
            !activeWorkspaceTenantId ||
            !canMutateTenantProject(workspaceActor, projectsById[projectId], isTenantBlocked)
          ) {
            return;
          }
          const resolvedListType: ListType =
            listType ?? (versioned ? 'cronograma' : 'tarefas_adicionais');
          const resolvedVersioned = resolvedListType === 'cronograma';
          if (templateId && canManageTemplates(workspaceActor.role)) {
            handleInstantiateTemplate(
              templateId,
              projectId,
              name,
              resolvedVersioned,
              resolvedListType
            );
          } else {
            const projLists = tenantLists.filter((l) => l.projectId === projectId);
            const newListId = `list-${Date.now()}`;
            const newList: TaskList = {
              id: newListId,
              tenantId: activeWorkspaceTenantId,
              projectId,
              name,
              description,
              order: projLists.length + 1,
              listType: resolvedListType,
              versioned: resolvedVersioned,
            };
            setLists((prev) => [...prev, newList]);
            setSelectedListId(newList.id);
            const { ownerUid, memberUids } = getTenantOwnerAndMembers(activeWorkspaceTenantId);

            const hasImportedItems = Boolean(importedData && importedData.items.length > 0);
            const importedWorkItems: WorkItem[] = hasImportedItems
              ? buildWorkItemsFromSpreadsheetImport({
                  items: importedData!.items,
                  explicitDueDatesByTempId: importedData!.explicitDueDatesByTempId,
                  tenantId: activeWorkspaceTenantId,
                  projectId,
                  listId: newListId,
                  referenceDateISO: todayISO,
                  actorId: currentUser.id,
                  actorName: currentUser.name,
                  timestamp: nowTimestamp(),
                  idPrefix: `imp-${Date.now()}`,
                })
              : [];

            if (importedWorkItems.length > 0) {
              const prevSnap = itemsRef.current;
              const nextWithImported = [...prevSnap, ...importedWorkItems];
              itemsRef.current = nextWithImported;
              setItems(nextWithImported, 'onCreateList:spreadsheetImport');
            }

            const tId = activeWorkspaceTenantId;
            void createTaskListInFirestore(newList, ownerUid, memberUids)
              .then(() => {
                if (importedWorkItems.length > 0) {
                  return createWorkItemsBatchInFirestore(
                    importedWorkItems,
                    tId,
                    ownerUid,
                    memberUids
                  );
                }
                return undefined;
              })
              .catch((err) => {
                if (importedWorkItems.length > 0) {
                  const importedIds = new Set(importedWorkItems.map((i) => i.id));
                  setItems(
                    (prev) => prev.filter((it) => !importedIds.has(it.id)),
                    'onCreateList:spreadsheetImport:rollback'
                  );
                }
                setSyncError(formatActionError(err, 'Falha ao criar lista no servidor.'));
              });

            const listTypeLabel =
              resolvedListType === 'cronograma'
                ? 'Lista Cronograma'
                : resolvedListType === 'tarefas_adicionais'
                  ? 'Tarefas adicionais'
                  : 'Ações extras';
            logActivity(
              importedWorkItems.length > 0 ? 'Lista importada via planilha' : 'Lista criada',
              importedWorkItems.length > 0
                ? `Criou a lista "${name}" (${listTypeLabel}) com ${importedWorkItems.length} item(ns) importados.`
                : `Criou a lista "${name}" (${listTypeLabel}).`,
              projectId
            );
          }
          setActiveSection('project');
          setProjectTab('listas');
          setModal({ kind: 'none' });
        }}
        onCreateItem={({
          projectId,
          listId,
          parentId,
          itemType,
          name,
          weight,
          startDate,
          dueDate,
          assigneeId,
          priority,
          description,
          blockedByIds,
          dependencies,
          recurrenceFrequency,
        }) => {
          const prevSnapshot = itemsRef.current;
          const targetList = listsById[listId];
          if (
            isTenantBlocked ||
            !targetList ||
            targetList.projectId !== projectId ||
            !canMutateTenantProject(workspaceActor, projectsById[projectId], isTenantBlocked)
          ) {
            return;
          }
          const gov = getProjectGovernance(projectId);
          if (
            !canCreateItemsInList(
              workspaceActor.role,
              gov.status,
              targetList,
              projectsById[projectId],
              workspaceActor
            )
          ) {
            return;
          }
          const allowedTypes = getAllowedItemTypesForList(targetList);
          if (!allowedTypes.includes(itemType)) {
            return;
          }
          const siblings = prevSnapshot.filter(
            (i) => i.listId === listId && i.parentId === parentId
          );
          const safeAssigneeId =
            assigneeId &&
            usersById[assigneeId] &&
            canBeAssignedToTask(usersById[assigneeId].role)
              ? assigneeId
              : null;
          const normalizedDeps: WorkDependency[] = normalizeItemDependencies({
            dependencies,
            blockedByIds,
          }).filter((d) => prevSnapshot.some((it) => it.id === d.itemId && it.projectId === projectId));
          const safeBlockedByIds = normalizedDeps.map((d) => d.itemId);
          const normalizedStartDate =
            itemType === 'marco'
              ? null
              : startDate && dueDate && startDate > dueDate
                ? dueDate
                : startDate ?? null;
          const tId = activeWorkspaceTenantId ?? '';
          const existingIds = new Set(prevSnapshot.map((i) => i.id));
          let newId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          while (existingIds.has(newId)) {
            newId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          }
          const normalizedWeight =
            itemType === 'etapa' && typeof weight === 'number' && Number.isFinite(weight) && weight > 0
              ? weight
              : itemType === 'etapa'
                ? 1
                : undefined;
          const safeRecurrence =
            recurrenceFrequency && canItemTypeUseRecurrence(itemType, targetList)
              ? {
                  frequency: recurrenceFrequency,
                  lastSpawnedItemId: null,
                  originItemId: null,
                  occurrenceNumber: 1,
                }
              : null;
          const initialMentions = collectWorkItemMentions(
            {
              description,
              history: [],
              mentionedProfileIds: [],
              mentionedUids: [],
            },
            tenantUsers,
            resolveUserUid
          );
          const newItem: WorkItem = {
            id: newId,
            tenantId: tId || undefined,
            projectId,
            listId,
            parentId,
            itemType: itemType as ItemType,
            name,
            weight: normalizedWeight,
            startDate: normalizedStartDate,
            dueDate,
            completedDate: null,
            assigneeId: safeAssigneeId,
            description,
            checklist: [],
            breakdownEnabled: false,
            breakdownItems: [],
            priority: priority as Priority,
            status: 'pendente',
            completed: false,
            attachments: [],
            timeLogs: [],
            blockedByIds: safeBlockedByIds,
            dependencies: normalizedDeps,
            recurrence: safeRecurrence,
            mentionedProfileIds: initialMentions.mentionedProfileIds,
            mentionedUids: initialMentions.mentionedUids,
            history: [
              {
                id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                timestamp: nowTimestamp(),
                actorId: currentUser.id,
                actorName: currentUser.name,
                action: 'Ação criada',
                detail: `Criou ${itemType} "${name}".`,
              },
            ],
            order: siblings.length + 1,
          };
          if (
            !validateItemsBeforeMutation(prevSnapshot, 'onCreateItem', {
              incomingItems: [newItem],
            })
          ) {
            return;
          }
          const rawWithNew = prevSnapshot.some((it) => it.id === newItem.id)
            ? prevSnapshot
            : [...prevSnapshot, newItem];
          const nextWithNew = newItem.parentId
            ? reconcileAncestorCompletion(rawWithNew, [newItem.parentId], todayISO)
            : rawWithNew;
          itemsRef.current = nextWithNew;
          setItems(nextWithNew, 'onCreateItem');
          if (tId) {
            const { ownerUid, memberUids } = getTenantOwnerAndMembers(tId);
            void createWorkItemInFirestore(newItem, tId, ownerUid, memberUids)
              .then(() => {
                if (!firebaseUser) return;
                const createdNotifs: UserNotification[] = [];
                const stamp = nowTimestamp();
                if (safeAssigneeId && usersById[safeAssigneeId]) {
                  const asgNotif = buildAssignmentNotification({
                    tenantId: tId,
                    actor: workspaceActor,
                    actorUid: firebaseUser.uid,
                    recipient: usersById[safeAssigneeId],
                    recipientUid: resolveUserUid(safeAssigneeId),
                    item: newItem,
                    project: projectsById[projectId],
                    timestamp: stamp,
                  });
                  if (asgNotif) createdNotifs.push(asgNotif);
                }
                if (description.trim()) {
                  createdNotifs.push(
                    ...buildMentionNotifications({
                      tenantId: tId,
                      actor: workspaceActor,
                      actorUid: firebaseUser.uid,
                      text: description,
                      users: tenantUsers,
                      resolveUserUid,
                      item: newItem,
                      project: projectsById[projectId],
                      source: 'description',
                      timestamp: stamp,
                    })
                  );
                }
                if (createdNotifs.length > 0) {
                  dispatchNotifications(createdNotifs);
                }
              })
              .catch((err) => {
                setItems((prev) => prev.filter((it) => it.id !== newItem.id), 'onCreateItem:rollback');
                setSyncError(formatActionError(err, 'Sem permissão ou falha ao salvar a ação no servidor.'));
              });
            if (newItem.parentId && nextWithNew !== rawWithNew) {
              persistItemsDiff(rawWithNew, nextWithNew, tId);
            }
          }
          logActivity('Ação criada', `Criou "${name}".`, projectId);
          setModal({ kind: 'none' });
        }}
      />

      {activeTenant && workspaceActor.role !== 'visualizador' && (
        <DailyDigestModal
          isOpen={isDigestModalOpen}
          initialTab={digestModalTab}
          onClose={() => setIsDigestModalOpen(false)}
          tenant={activeTenant}
          currentUser={workspaceActor}
          canManageTeamDigests={canInviteUsers(workspaceActor.role)}
          tenantUsers={tenantUsers}
          items={activeTenantItems}
          projectsById={projectsById}
          listsById={listsById}
          teamsById={teamsById}
          digestConfigs={digestConfigs}
          digestLogs={digestLogs}
          providerStatus={digestProviderStatus}
          referenceDateISO={todayISO}
          onSaveConfig={handleSaveDigestConfig}
          onSendNow={(targetUser, cfg) => handleSendDigestNow(targetUser, cfg, 'manual')}
          onEnableAllMembers={handleEnableAllDigests}
          onSendAllDueNow={handleSendAllDueDigests}
        />
      )}
    </div>
  );
}
