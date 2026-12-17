import type {
  ActivityEntry,
  ComputedProgress,
  PersonalDemand,
  Project,
  Team,
  User,
  WorkItem,
} from '../types/pm';
import { addDaysISO } from '../utils/format';
import { matchesDueFilter, parseDateUTC } from './hierarchy';
import { formatBRDate, getItemCompletionDateISO } from './reports';
import { getTotalDedicatedSeconds } from './timeTracking';
import { getEffectiveItemStatus } from './views';

export type TeamPeriodPreset = 'dia' | 'semana' | 'quinzena' | 'mes' | 'desde_sempre';

export interface TeamPeriodWindow {
  preset: TeamPeriodPreset;
  startISO: string;
  endISO: string;
  label: string;
}

export interface TeamMemberCompletedActivity {
  id: string;
  kind: 'project' | 'personal';
  title: string;
  projectId: string | null;
  projectName: string;
  completionDateISO: string | null;
  dedicatedSeconds: number;
  archivedList?: boolean;
}

export interface TeamMemberExecutionRow {
  user: User;
  executedInPeriodCount: number;
  personalCompletedInPeriodCount: number;
  sharePercent: number;
  assignedTotalCount: number;
  inProgressCount: number;
  overdueCount: number;
  dedicatedSecondsTotal: number;
  completedActivitiesInPeriod: TeamMemberCompletedActivity[];
}

export interface TeamExecutionPanelData {
  team: Team;
  window: TeamPeriodWindow;
  totalExecutedInPeriod: number;
  totalPersonalCompletedInPeriod: number;
  unassignedExecutedInPeriod: number;
  totalActiveAssigned: number;
  totalDedicatedSeconds: number;
  maxExecutedByMember: number;
  members: TeamMemberExecutionRow[];
}

export function resolveTeamPeriodWindow(
  preset: TeamPeriodPreset,
  referenceDateISO: string
): TeamPeriodWindow {
  if (preset === 'desde_sempre') {
    return {
      preset: 'desde_sempre',
      startISO: '1970-01-01',
      endISO: '9999-12-31',
      label: 'Desde sempre (histórico completo)',
    };
  }

  const safeRef = /^\d{4}-\d{2}-\d{2}$/.test(referenceDateISO)
    ? referenceDateISO
    : new Date().toISOString().slice(0, 10);

  if (preset === 'dia') {
    return {
      preset,
      startISO: safeRef,
      endISO: safeRef,
      label: `Dia ${formatBRDate(safeRef)}`,
    };
  }

  if (preset === 'semana') {
    const dow = new Date(parseDateUTC(safeRef)).getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const startISO = addDaysISO(safeRef, mondayOffset);
    const endISO = addDaysISO(startISO, 6);
    return {
      preset,
      startISO,
      endISO,
      label: `Semana (${formatBRDate(startISO)} a ${formatBRDate(endISO)})`,
    };
  }

  const [yearStr, monthStr, dayStr] = safeRef.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const ddLast = String(lastDayOfMonth).padStart(2, '0');

  if (preset === 'quinzena') {
    if (day <= 15) {
      const startISO = `${yearStr}-${monthStr}-01`;
      const endISO = `${yearStr}-${monthStr}-15`;
      return {
        preset,
        startISO,
        endISO,
        label: `1ª Quinzena (${formatBRDate(startISO)} a ${formatBRDate(endISO)})`,
      };
    }
    const startISO = `${yearStr}-${monthStr}-16`;
    const endISO = `${yearStr}-${monthStr}-${ddLast}`;
    return {
      preset,
      startISO,
      endISO,
      label: `2ª Quinzena (${formatBRDate(startISO)} a ${formatBRDate(endISO)})`,
    };
  }

  const startISO = `${yearStr}-${monthStr}-01`;
  const endISO = `${yearStr}-${monthStr}-${ddLast}`;
  return {
    preset: 'mes',
    startISO,
    endISO,
    label: `Mês ${monthStr}/${yearStr} (${formatBRDate(startISO)} a ${formatBRDate(endISO)})`,
  };
}

export function computeTeamExecutionPanel(params: {
  team: Team;
  teams?: Team[];
  projects: Project[];
  items: WorkItem[];
  archivedCompletedItems?: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  users: User[];
  activity: ActivityEntry[];
  personalDemands?: PersonalDemand[];
  preset: TeamPeriodPreset;
  referenceDateISO: string;
  nowMs?: number;
}): TeamExecutionPanelData {
  const {
    team,
    teams,
    projects,
    items,
    archivedCompletedItems = [],
    progressMap,
    users,
    activity,
    personalDemands = [],
    preset,
    referenceDateISO,
    nowMs = Date.now(),
  } = params;

  const scopeTeams = teams && teams.length > 0 ? teams : [team];
  const scopeTeamIds = new Set(scopeTeams.map((t) => t.id));
  const window = resolveTeamPeriodWindow(preset, referenceDateISO);
  const teamProjects = projects.filter((p) => scopeTeamIds.has(p.teamId));
  const teamProjectIds = new Set(teamProjects.map((p) => p.id));
  const projectsById = Object.fromEntries(teamProjects.map((p) => [p.id, p]));
  const teamItems = items.filter((i) => teamProjectIds.has(i.projectId));
  const archivedTeamCompletedItems = archivedCompletedItems.filter((i) =>
    teamProjectIds.has(i.projectId)
  );

  const usersById = Object.fromEntries(users.map((u) => [u.id, u]));
  const memberIdSet = new Set<string>();
  for (const tm of scopeTeams) {
    for (const uid of tm.memberIds) memberIdSet.add(uid);
  }
  for (const p of teamProjects) {
    for (const uid of p.memberIds) memberIdSet.add(uid);
  }
  for (const item of teamItems) {
    if (item.assigneeId && usersById[item.assigneeId]) {
      memberIdSet.add(item.assigneeId);
    }
  }
  for (const item of archivedTeamCompletedItems) {
    if (item.assigneeId && usersById[item.assigneeId]) {
      memberIdSet.add(item.assigneeId);
    }
  }

  const isInWindow = (iso: string | null | undefined) =>
    preset === 'desde_sempre' || Boolean(iso && iso >= window.startISO && iso <= window.endISO);

  const memberBuckets = new Map<string, TeamMemberExecutionRow>();
  const memberByUid = new Map<string, TeamMemberExecutionRow>();

  for (const userId of memberIdSet) {
    const user = usersById[userId];
    if (!user || user.role === 'visualizador' || user.role === 'superadmin') continue;
    const row: TeamMemberExecutionRow = {
      user,
      executedInPeriodCount: 0,
      personalCompletedInPeriodCount: 0,
      sharePercent: 0,
      assignedTotalCount: 0,
      inProgressCount: 0,
      overdueCount: 0,
      dedicatedSecondsTotal: 0,
      completedActivitiesInPeriod: [],
    };
    memberBuckets.set(userId, row);
    if (user.uid) {
      memberByUid.set(user.uid, row);
    }
  }

  let unassignedExecutedInPeriod = 0;
  let totalActiveAssigned = 0;
  let totalDedicatedSeconds = 0;

  for (const item of teamItems) {
    const prog = progressMap[item.id];
    const isCompleted = prog?.isCompleted ?? item.completed;
    const effectiveStatus = getEffectiveItemStatus(item, prog);
    const completionDateISO = getItemCompletionDateISO(item, isCompleted, activity);
    const completedInWindow = isCompleted && isInWindow(completionDateISO);

    const itemDedicated = getTotalDedicatedSeconds(item.timeLogs, nowMs);
    totalDedicatedSeconds += itemDedicated;

    for (const log of item.timeLogs ?? []) {
      const bucket = memberBuckets.get(log.userId);
      if (bucket) {
        const secs =
          Math.max(0, Math.round(log.accumulatedSeconds || 0)) +
          (log.status === 'running' && typeof log.activeStartedAtMs === 'number'
            ? Math.max(0, Math.floor((nowMs - log.activeStartedAtMs) / 1000))
            : 0);
        bucket.dedicatedSecondsTotal += secs;
      }
    }

    if (item.assigneeId && memberBuckets.has(item.assigneeId)) {
      const row = memberBuckets.get(item.assigneeId)!;
      row.assignedTotalCount += 1;
      if (completedInWindow) {
        row.executedInPeriodCount += 1;
        row.completedActivitiesInPeriod.push({
          id: item.id,
          kind: 'project',
          title: item.name,
          projectId: item.projectId,
          projectName: projectsById[item.projectId]?.name ?? 'Projeto',
          completionDateISO,
          dedicatedSeconds: itemDedicated,
        });
      }
      if (!isCompleted && effectiveStatus !== 'encerrado') {
        totalActiveAssigned += 1;
        if (effectiveStatus === 'em_andamento' || effectiveStatus === 'revisao') {
          row.inProgressCount += 1;
        }
        if (matchesDueFilter(item.dueDate, 'overdue', referenceDateISO)) {
          row.overdueCount += 1;
        }
      }
    } else if (completedInWindow) {
      unassignedExecutedInPeriod += 1;
    }
  }

  // Operações já concluídas de listas arquivadas permanecem no histórico de entregas feitas,
  // sem somar pendências, atrasos ou itens ativos em aberto.
  for (const item of archivedTeamCompletedItems) {
    const prog = progressMap[item.id];
    const isCompleted = prog?.isCompleted ?? item.completed;
    if (!isCompleted) continue;
    const completionDateISO = getItemCompletionDateISO(item, true, activity);
    const completedInWindow = isInWindow(completionDateISO);

    const itemDedicated = getTotalDedicatedSeconds(item.timeLogs, nowMs);
    totalDedicatedSeconds += itemDedicated;

    for (const log of item.timeLogs ?? []) {
      const bucket = memberBuckets.get(log.userId);
      if (bucket) {
        const secs = Math.max(0, Math.round(log.accumulatedSeconds || 0));
        bucket.dedicatedSecondsTotal += secs;
      }
    }

    if (item.assigneeId && memberBuckets.has(item.assigneeId)) {
      const row = memberBuckets.get(item.assigneeId)!;
      if (completedInWindow) {
        row.executedInPeriodCount += 1;
        row.completedActivitiesInPeriod.push({
          id: item.id,
          kind: 'project',
          title: item.name,
          projectId: item.projectId,
          projectName: projectsById[item.projectId]?.name ?? 'Projeto',
          completionDateISO,
          dedicatedSeconds: itemDedicated,
          archivedList: true,
        });
      }
    } else if (completedInWindow) {
      unassignedExecutedInPeriod += 1;
    }
  }

  for (const demand of personalDemands) {
    if (!demand.completed) continue;
    const row =
      memberBuckets.get(demand.ownerProfileId) ??
      (demand.ownerUid ? memberByUid.get(demand.ownerUid) : undefined);
    if (!row) continue;
    const completionDateISO = demand.completedDate ?? demand.createdAt ?? null;
    if (!isInWindow(completionDateISO)) continue;
    row.personalCompletedInPeriodCount += 1;
    row.completedActivitiesInPeriod.push({
      id: demand.id,
      kind: 'personal',
      title: demand.title,
      projectId: null,
      projectName: 'Demanda própria',
      completionDateISO,
      dedicatedSeconds: 0,
    });
  }

  const rows = Array.from(memberBuckets.values());
  const totalExecutedInPeriod =
    rows.reduce((sum, r) => sum + r.executedInPeriodCount, 0) + unassignedExecutedInPeriod;
  const totalPersonalCompletedInPeriod = rows.reduce(
    (sum, r) => sum + r.personalCompletedInPeriodCount,
    0
  );

  for (const r of rows) {
    r.sharePercent =
      totalExecutedInPeriod > 0
        ? Math.round((r.executedInPeriodCount / totalExecutedInPeriod) * 100)
        : 0;
    r.completedActivitiesInPeriod.sort((a, b) => {
      const da = a.completionDateISO ?? '';
      const db = b.completionDateISO ?? '';
      if (da !== db) return db.localeCompare(da);
      return a.title.localeCompare(b.title);
    });
  }

  rows.sort((a, b) => {
    if (b.executedInPeriodCount !== a.executedInPeriodCount) {
      return b.executedInPeriodCount - a.executedInPeriodCount;
    }
    if (b.assignedTotalCount !== a.assignedTotalCount) {
      return b.assignedTotalCount - a.assignedTotalCount;
    }
    return a.user.name.localeCompare(b.user.name);
  });

  const maxExecutedByMember = rows.reduce(
    (max, r) => (r.executedInPeriodCount > max ? r.executedInPeriodCount : max),
    0
  );

  return {
    team,
    window,
    totalExecutedInPeriod,
    totalPersonalCompletedInPeriod,
    unassignedExecutedInPeriod,
    totalActiveAssigned,
    totalDedicatedSeconds,
    maxExecutedByMember,
    members: rows,
  };
}

