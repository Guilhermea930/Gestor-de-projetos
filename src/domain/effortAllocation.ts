import type {
  ComputedProgress,
  EffortConfig,
  EffortSize,
  EffortSizeKey,
  Project,
  Team,
  User,
  WorkItem,
} from '../types/pm';
import { getTotalDedicatedSeconds } from './timeTracking';
import { isProjectVisibleToUser } from './permissions';

export const EFFORT_SIZE_KEYS: readonly EffortSizeKey[] = ['PP', 'P', 'M', 'G', 'GG'] as const;

export const DEFAULT_EFFORT_CONFIG: EffortConfig = {
  PP: 1,
  P: 2,
  M: 4,
  G: 8,
  GG: 16,
  dailyWorkHours: 8,
  idealMinHours: 4,
  idealMaxHours: 6,
};

function clampHours(raw: unknown, fallback: number, min: number, max: number): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n < min) return fallback;
  return Math.round(Math.min(max, n) * 100) / 100;
}

export function normalizeEffortConfig(raw?: Partial<EffortConfig> | null): EffortConfig {
  const dailyWorkHours = clampHours(raw?.dailyWorkHours, DEFAULT_EFFORT_CONFIG.dailyWorkHours, 1, 24);
  const idealMinHours = clampHours(raw?.idealMinHours, DEFAULT_EFFORT_CONFIG.idealMinHours, 0, dailyWorkHours);
  const rawMax = clampHours(raw?.idealMaxHours, DEFAULT_EFFORT_CONFIG.idealMaxHours, 0, dailyWorkHours);
  const idealMaxHours = Math.max(idealMinHours, Math.min(dailyWorkHours, rawMax));
  return {
    PP: clampHours(raw?.PP, DEFAULT_EFFORT_CONFIG.PP, 0.25, 500),
    P: clampHours(raw?.P, DEFAULT_EFFORT_CONFIG.P, 0.25, 500),
    M: clampHours(raw?.M, DEFAULT_EFFORT_CONFIG.M, 0.25, 500),
    G: clampHours(raw?.G, DEFAULT_EFFORT_CONFIG.G, 0.25, 500),
    GG: clampHours(raw?.GG, DEFAULT_EFFORT_CONFIG.GG, 0.25, 500),
    dailyWorkHours,
    idealMinHours,
    idealMaxHours,
  };
}

export function isPresetEffortSize(value: unknown): value is EffortSizeKey {
  return value === 'PP' || value === 'P' || value === 'M' || value === 'G' || value === 'GG';
}

export function isValidEffortSize(value: unknown): value is EffortSize {
  return isPresetEffortSize(value) || value === 'manual';
}

/**
 * Resolves the effective estimated business hours for a WorkItem.
 * - Preset sizes ('PP'..'GG') dynamically follow the current manager EffortConfig.
 * - 'manual' uses the explicit estimatedHours stored on the item.
 */
export function resolveWorkItemEffortHours(
  item: Pick<WorkItem, 'effortSize' | 'estimatedHours'>,
  config?: EffortConfig | null
): number | null {
  const cfg = normalizeEffortConfig(config);
  if (isPresetEffortSize(item.effortSize)) {
    return cfg[item.effortSize];
  }
  if (item.effortSize === 'manual' || !item.effortSize) {
    const raw = item.estimatedHours;
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
      return Math.round(Math.min(2000, raw) * 100) / 100;
    }
  }
  return null;
}

export function formatEffortHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  if (Math.abs(rounded - Math.round(rounded)) < 0.05) {
    return `${Math.round(rounded)}h`;
  }
  return `${rounded.toFixed(1).replace('.', ',')}h`;
}

export function formatEffortSizeLabel(
  item: Pick<WorkItem, 'effortSize' | 'estimatedHours'>,
  config?: EffortConfig | null
): string {
  const hours = resolveWorkItemEffortHours(item, config);
  if (hours === null) return 'Sem estimativa';
  if (isPresetEffortSize(item.effortSize)) {
    return `${item.effortSize} (${formatEffortHours(hours)})`;
  }
  return `Manual (${formatEffortHours(hours)})`;
}

export function getWorkItemRemainingEffort(
  item: WorkItem,
  config?: EffortConfig | null,
  nowMs?: number
): {
  estimatedHours: number | null;
  loggedHours: number;
  remainingHours: number;
} {
  const estimatedHours = resolveWorkItemEffortHours(item, config);
  const loggedSeconds = getTotalDedicatedSeconds(item.timeLogs, nowMs ?? Date.now());
  const loggedHours = Math.round((loggedSeconds / 3600) * 100) / 100;
  if (estimatedHours === null) {
    return { estimatedHours: null, loggedHours, remainingHours: 0 };
  }
  const remainingHours = Math.max(0, Math.round((estimatedHours - loggedHours) * 100) / 100);
  return { estimatedHours, loggedHours, remainingHours };
}

// ---------------------------------------------------------------------------
// UTC Business Day Helpers (Mon–Fri)
// ---------------------------------------------------------------------------

function parseISODateUTC(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatDateUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysUTC(date: Date, delta: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + delta));
}

export function isBusinessDayISO(iso: string): boolean {
  const day = parseISODateUTC(iso).getUTCDay();
  return day !== 0 && day !== 6;
}

export function getFirstBusinessDayOnOrAfter(iso: string): string {
  let cursor = parseISODateUTC(iso);
  while (cursor.getUTCDay() === 0 || cursor.getUTCDay() === 6) {
    cursor = addDaysUTC(cursor, 1);
  }
  return formatDateUTC(cursor);
}

export function listBusinessDaysInclusive(startISO: string, endISO: string): string[] {
  if (!startISO || !endISO || endISO < startISO) return [];
  const result: string[] = [];
  let cursor = parseISODateUTC(startISO);
  const end = parseISODateUTC(endISO);
  let safety = 0;
  while (cursor.getTime() <= end.getTime() && safety < 2000) {
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      result.push(formatDateUTC(cursor));
    }
    cursor = addDaysUTC(cursor, 1);
    safety += 1;
  }
  return result;
}

export function listNextBusinessDays(referenceDateISO: string, count: number): string[] {
  const safeCount = Math.max(1, Math.min(60, Math.floor(count)));
  const result: string[] = [];
  let cursor = parseISODateUTC(referenceDateISO);
  let safety = 0;
  while (result.length < safeCount && safety < 200) {
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      result.push(formatDateUTC(cursor));
    }
    cursor = addDaysUTC(cursor, 1);
    safety += 1;
  }
  return result;
}

function getMondayOfISO(iso: string): string {
  const d = parseISODateUTC(iso);
  const dow = d.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  return formatDateUTC(addDaysUTC(d, diffToMonday));
}

const WEEKDAY_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;
const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

function formatShortDayBR(iso: string): { label: string; sublabel: string } {
  const d = parseISODateUTC(iso);
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return {
    label: `${day}/${month}`,
    sublabel: WEEKDAY_SHORT_PT[d.getUTCDay()],
  };
}

function formatShortDDMM(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

function getMonthRangeUTC(year: number, monthIndex0: number): {
  key: string;
  label: string;
  fullLabel: string;
  startISO: string;
  endISO: string;
} {
  const startDate = new Date(Date.UTC(year, monthIndex0, 1));
  const endDate = new Date(Date.UTC(year, monthIndex0 + 1, 0));
  const y = startDate.getUTCFullYear();
  const mIdx = startDate.getUTCMonth();
  const mm = String(mIdx + 1).padStart(2, '0');
  const shortYear = String(y).slice(-2);
  return {
    key: `${y}-${mm}`,
    label: `${MONTH_SHORT_PT[mIdx]}/${shortYear}`,
    fullLabel: `${MONTH_SHORT_PT[mIdx]}/${y}`,
    startISO: formatDateUTC(startDate),
    endISO: formatDateUTC(endDate),
  };
}

// ---------------------------------------------------------------------------
// Missing Effort Reminder (Operators on startup)
// ---------------------------------------------------------------------------

/**
 * Returns open, non-completed, non-closed leaf activities assigned to the given user
 * that do not yet have an effort estimate configured.
 */
export function getMissingEffortItemsForUser(params: {
  items: WorkItem[];
  projectsById: Record<string, Project>;
  user: User;
  progressMap: Record<string, ComputedProgress>;
  effortConfig?: EffortConfig | null;
}): WorkItem[] {
  const { items, projectsById, user, progressMap, effortConfig } = params;
  const parentIdsWithChildren = new Set<string>();
  for (const it of items) {
    if (it.parentId) parentIdsWithChildren.add(it.parentId);
  }

  return items
    .filter((item) => {
      if (item.assigneeId !== user.id) return false;
      const proj = projectsById[item.projectId];
      if (!proj || !isProjectVisibleToUser(proj, user)) return false;
      const done = progressMap[item.id]?.isCompleted ?? item.completed;
      if (done || item.status === 'concluido' || item.status === 'encerrado') return false;
      // Skip parent containers that have children (effort is estimated on leaf activities)
      if (parentIdsWithChildren.has(item.id)) return false;
      return resolveWorkItemEffortHours(item, effortConfig) === null;
    })
    .sort((a, b) => {
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
}

// ---------------------------------------------------------------------------
// Team Allocation & Overload Chart Engine (Single or Multi-Team)
// ---------------------------------------------------------------------------

export type AllocationGranularity = 'day' | 'week' | 'month';
export type AllocationZone = 'underutilized' | 'ideal' | 'overloaded';

export interface AllocationContributor {
  itemId: string;
  itemName: string;
  projectId: string;
  assigneeId: string | null;
  hoursInBucket: number;
  remainingTotal: number;
  estimatedTotal: number;
  loggedTotal: number;
  dueDate: string | null;
  isOverdue: boolean;
}

export interface AllocationBucket {
  key: string;
  label: string;
  sublabel: string;
  startISO: string;
  endISO: string;
  businessDaysCount: number;
  allocatedHours: number;
  capacityHours: number;
  idealMinHours: number;
  idealMaxHours: number;
  avgDailyHours: number;
  utilizationPercent: number;
  zone: AllocationZone;
  contributors: AllocationContributor[];
}

export interface TeamAllocationResult {
  granularity: AllocationGranularity;
  config: EffortConfig;
  memberOptions: User[];
  selectedMember: User | null;
  effectiveHeadcount: number;
  buckets: AllocationBucket[];
  maxYHours: number;
  totalRemainingHoursInHorizon: number;
  totalCapacityHoursInHorizon: number;
  overloadedCount: number;
  idealCount: number;
  underutilizedCount: number;
  missingEffortCount: number;
  unscheduledWithEffortCount: number;
  unscheduledHours: number;
  evaluatedItemsCount: number;
}

function resolveScopeTeams(params: { team?: Team; teams?: Team[] }): Team[] {
  if (params.teams && params.teams.length > 0) return params.teams;
  if (params.team) return [params.team];
  return [];
}

function resolveScopeData(params: {
  scopeTeams: Team[];
  projects: Project[];
  items: WorkItem[];
  users: User[];
}) {
  const { scopeTeams, projects, items, users } = params;
  const teamIdSet = new Set(scopeTeams.map((t) => t.id));
  const scopedProjects = projects.filter((p) => teamIdSet.has(p.teamId));
  const scopedProjectIds = new Set(scopedProjects.map((p) => p.id));
  const scopedItems = items.filter((it) => scopedProjectIds.has(it.projectId));

  const memberIdSet = new Set<string>();
  for (const tm of scopeTeams) {
    for (const mId of tm.memberIds) memberIdSet.add(mId);
  }
  for (const p of scopedProjects) {
    for (const mId of p.memberIds) memberIdSet.add(mId);
  }
  for (const it of scopedItems) {
    if (it.assigneeId) memberIdSet.add(it.assigneeId);
  }

  const memberOptions = users
    .filter(
      (u) =>
        memberIdSet.has(u.id) &&
        u.status !== 'inativo' &&
        u.role !== 'visualizador' &&
        u.role !== 'superadmin'
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  return { scopedProjects, scopedItems, memberIdSet, memberOptions };
}

export function computeTeamAllocationSeries(params: {
  team?: Team;
  teams?: Team[];
  projects: Project[];
  items: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  users: User[];
  effortConfig?: EffortConfig | null;
  referenceDateISO: string;
  memberFilterId: string | 'all';
  granularity: AllocationGranularity;
  horizonCount?: number;
  nowMs?: number;
}): TeamAllocationResult {
  const {
    projects,
    items,
    progressMap,
    users,
    effortConfig,
    referenceDateISO,
    memberFilterId,
    granularity,
    nowMs,
  } = params;
  const config = normalizeEffortConfig(effortConfig);
  const scopeTeams = resolveScopeTeams(params);
  const { scopedItems, memberIdSet, memberOptions } = resolveScopeData({
    scopeTeams,
    projects,
    items,
    users,
  });

  const selectedMember =
    memberFilterId !== 'all'
      ? memberOptions.find((u) => u.id === memberFilterId) ?? null
      : null;

  // Headcount used to scale capacity & ideal band:
  // - Single employee filter -> 1 person (4–6h/day ideal, 8h/day capacity)
  // - Whole team / combined teams -> number of operational members in scope (min 1)
  const effectiveHeadcount = selectedMember ? 1 : Math.max(1, memberOptions.length);

  // Build parent->children map so we never double-count parent Etapas whose descendants have effort estimates
  const childrenByParent: Record<string, WorkItem[]> = {};
  for (const it of scopedItems) {
    if (it.parentId) {
      if (!childrenByParent[it.parentId]) childrenByParent[it.parentId] = [];
      childrenByParent[it.parentId].push(it);
    }
  }
  const hasDescendantWithEffort = (itemId: string): boolean => {
    const kids = childrenByParent[itemId] ?? [];
    for (const kid of kids) {
      if (resolveWorkItemEffortHours(kid, config) !== null) return true;
      if (hasDescendantWithEffort(kid.id)) return true;
    }
    return false;
  };

  // Build day / week / month horizon
  const defaultHorizon = granularity === 'day' ? 14 : granularity === 'week' ? 8 : 6;
  const horizonCount = Math.max(1, params.horizonCount ?? defaultHorizon);
  const firstBusinessDay = getFirstBusinessDayOnOrAfter(referenceDateISO);

  let horizonDays: string[] = [];
  let weekGroups: { key: string; mondayISO: string; fridayISO: string; days: string[] }[] = [];
  let monthGroups: {
    key: string;
    label: string;
    fullLabel: string;
    startISO: string;
    endISO: string;
    days: string[];
  }[] = [];

  if (granularity === 'day') {
    horizonDays = listNextBusinessDays(referenceDateISO, horizonCount);
  } else if (granularity === 'week') {
    const firstMonday = getMondayOfISO(firstBusinessDay);
    for (let w = 0; w < horizonCount; w += 1) {
      const mondayDate = addDaysUTC(parseISODateUTC(firstMonday), w * 7);
      const mondayISO = formatDateUTC(mondayDate);
      const fridayISO = formatDateUTC(addDaysUTC(mondayDate, 4));
      const days = listBusinessDaysInclusive(mondayISO, fridayISO);
      weekGroups.push({
        key: mondayISO,
        mondayISO,
        fridayISO,
        days,
      });
      horizonDays.push(...days);
    }
  } else {
    const refDate = parseISODateUTC(firstBusinessDay);
    const startYear = refDate.getUTCFullYear();
    const startMonth0 = refDate.getUTCMonth();
    for (let m = 0; m < horizonCount; m += 1) {
      const range = getMonthRangeUTC(startYear, startMonth0 + m);
      // In the current month, count business days remaining from firstBusinessDay so partial-month capacity is realistic
      const effectiveStart = m === 0 && firstBusinessDay > range.startISO ? firstBusinessDay : range.startISO;
      const days = listBusinessDaysInclusive(effectiveStart, range.endISO);
      monthGroups.push({
        ...range,
        startISO: effectiveStart,
        days,
      });
      horizonDays.push(...days);
    }
  }

  const horizonDaySet = new Set(horizonDays);
  const dailyHoursMap: Record<string, number> = {};
  const dailyContributorsMap: Record<string, AllocationContributor[]> = {};
  for (const dayISO of horizonDays) {
    dailyHoursMap[dayISO] = 0;
    dailyContributorsMap[dayISO] = [];
  }

  let missingEffortCount = 0;
  let unscheduledWithEffortCount = 0;
  let unscheduledHours = 0;
  let evaluatedItemsCount = 0;

  for (const item of scopedItems) {
    const done = progressMap[item.id]?.isCompleted ?? item.completed;
    if (done || item.status === 'concluido' || item.status === 'encerrado') continue;
    if (selectedMember && item.assigneeId !== selectedMember.id) continue;
    if (!selectedMember && item.assigneeId && !memberIdSet.has(item.assigneeId)) continue;

    // Skip parent containers whose children carry effort (avoid double-counting)
    const isParentWithChildren = (childrenByParent[item.id]?.length ?? 0) > 0;
    if (isParentWithChildren && hasDescendantWithEffort(item.id)) continue;

    const { estimatedHours, loggedHours, remainingHours } = getWorkItemRemainingEffort(
      item,
      config,
      nowMs
    );

    if (estimatedHours === null) {
      if (!isParentWithChildren) {
        missingEffortCount += 1;
      }
      continue;
    }

    evaluatedItemsCount += 1;
    if (remainingHours <= 0) continue;

    if (!item.dueDate) {
      unscheduledWithEffortCount += 1;
      unscheduledHours += remainingHours;
      continue;
    }

    const isOverdue = item.dueDate < referenceDateISO;
    let activeBusinessDays: string[];
    if (isOverdue) {
      // Overdue remaining work stacks urgently onto the first business day
      activeBusinessDays = [firstBusinessDay];
    } else {
      const windowStart =
        item.startDate && item.startDate > referenceDateISO && item.startDate <= item.dueDate
          ? item.startDate
          : referenceDateISO;
      activeBusinessDays = listBusinessDaysInclusive(windowStart, item.dueDate);
      if (activeBusinessDays.length === 0) {
        activeBusinessDays = [getFirstBusinessDayOnOrAfter(windowStart)];
      }
    }

    const dailySlice = remainingHours / activeBusinessDays.length;
    for (const dayISO of activeBusinessDays) {
      if (!horizonDaySet.has(dayISO)) continue;
      dailyHoursMap[dayISO] += dailySlice;
      dailyContributorsMap[dayISO].push({
        itemId: item.id,
        itemName: item.name,
        projectId: item.projectId,
        assigneeId: item.assigneeId,
        hoursInBucket: dailySlice,
        remainingTotal: remainingHours,
        estimatedTotal: estimatedHours,
        loggedTotal: loggedHours,
        dueDate: item.dueDate,
        isOverdue,
      });
    }
  }

  const classifyZone = (allocated: number, idealMin: number, idealMax: number): AllocationZone => {
    if (allocated > idealMax + 0.01) return 'overloaded';
    if (allocated >= idealMin - 0.01) return 'ideal';
    return 'underutilized';
  };

  const aggregateGroup = (group: {
    key: string;
    label: string;
    sublabel: string;
    startISO: string;
    endISO: string;
    days: string[];
  }): AllocationBucket => {
    const daysCount = Math.max(1, group.days.length);
    let allocated = 0;
    const mergedByItem: Record<string, AllocationContributor> = {};
    for (const dayISO of group.days) {
      allocated += dailyHoursMap[dayISO] ?? 0;
      for (const c of dailyContributorsMap[dayISO] ?? []) {
        if (!mergedByItem[c.itemId]) {
          mergedByItem[c.itemId] = { ...c };
        } else {
          mergedByItem[c.itemId].hoursInBucket += c.hoursInBucket;
        }
      }
    }
    const allocatedHours = Math.round(allocated * 100) / 100;
    const capacityHours = Math.round(daysCount * effectiveHeadcount * config.dailyWorkHours * 100) / 100;
    const idealMinHours = Math.round(daysCount * effectiveHeadcount * config.idealMinHours * 100) / 100;
    const idealMaxHours = Math.round(daysCount * effectiveHeadcount * config.idealMaxHours * 100) / 100;
    const avgDailyHours = Math.round((allocatedHours / daysCount) * 100) / 100;
    const contributors = Object.values(mergedByItem)
      .map((c) => ({ ...c, hoursInBucket: Math.round(c.hoursInBucket * 100) / 100 }))
      .sort((a, b) => b.hoursInBucket - a.hoursInBucket);

    return {
      key: group.key,
      label: group.label,
      sublabel: group.sublabel,
      startISO: group.startISO,
      endISO: group.endISO,
      businessDaysCount: daysCount,
      allocatedHours,
      capacityHours,
      idealMinHours,
      idealMaxHours,
      avgDailyHours,
      utilizationPercent: capacityHours > 0 ? Math.round((allocatedHours / capacityHours) * 100) : 0,
      zone: classifyZone(allocatedHours, idealMinHours, idealMaxHours),
      contributors,
    };
  };

  let buckets: AllocationBucket[];

  if (granularity === 'day') {
    buckets = horizonDays.map((dayISO) => {
      const allocatedHours = Math.round((dailyHoursMap[dayISO] ?? 0) * 100) / 100;
      const capacityHours = Math.round(effectiveHeadcount * config.dailyWorkHours * 100) / 100;
      const idealMinHours = Math.round(effectiveHeadcount * config.idealMinHours * 100) / 100;
      const idealMaxHours = Math.round(effectiveHeadcount * config.idealMaxHours * 100) / 100;
      const { label, sublabel } = formatShortDayBR(dayISO);
      const contributors = [...(dailyContributorsMap[dayISO] ?? [])].sort(
        (a, b) => b.hoursInBucket - a.hoursInBucket
      );
      return {
        key: dayISO,
        label,
        sublabel,
        startISO: dayISO,
        endISO: dayISO,
        businessDaysCount: 1,
        allocatedHours,
        capacityHours,
        idealMinHours,
        idealMaxHours,
        avgDailyHours: allocatedHours,
        utilizationPercent: capacityHours > 0 ? Math.round((allocatedHours / capacityHours) * 100) : 0,
        zone: classifyZone(allocatedHours, idealMinHours, idealMaxHours),
        contributors,
      };
    });
  } else if (granularity === 'week') {
    buckets = weekGroups.map((wg) =>
      aggregateGroup({
        key: wg.key,
        label: `${formatShortDDMM(wg.mondayISO)}–${formatShortDDMM(wg.fridayISO)}`,
        sublabel: `${wg.days.length}d úteis`,
        startISO: wg.mondayISO,
        endISO: wg.fridayISO,
        days: wg.days,
      })
    );
  } else {
    buckets = monthGroups.map((mg) =>
      aggregateGroup({
        key: mg.key,
        label: mg.label,
        sublabel: `${mg.days.length}d úteis`,
        startISO: mg.startISO,
        endISO: mg.endISO,
        days: mg.days,
      })
    );
  }

  const maxAllocated = buckets.reduce((max, b) => Math.max(max, b.allocatedHours), 0);
  const maxCapacity = buckets.reduce((max, b) => Math.max(max, b.capacityHours), 0);
  const rawMaxY = Math.max(maxAllocated * 1.15, maxCapacity * 1.15, 8);
  const baseUnit = granularity === 'day' ? 2 : granularity === 'week' ? 10 : 20;
  const stepY = Math.max(baseUnit, Math.ceil(rawMaxY / 5 / baseUnit) * baseUnit);
  const maxYHours = Math.ceil(rawMaxY / stepY) * stepY;

  const totalRemainingHoursInHorizon =
    Math.round(buckets.reduce((acc, b) => acc + b.allocatedHours, 0) * 10) / 10;
  const totalCapacityHoursInHorizon =
    Math.round(buckets.reduce((acc, b) => acc + b.capacityHours, 0) * 10) / 10;

  return {
    granularity,
    config,
    memberOptions,
    selectedMember,
    effectiveHeadcount,
    buckets,
    maxYHours,
    totalRemainingHoursInHorizon,
    totalCapacityHoursInHorizon,
    overloadedCount: buckets.filter((b) => b.zone === 'overloaded').length,
    idealCount: buckets.filter((b) => b.zone === 'ideal').length,
    underutilizedCount: buckets.filter((b) => b.zone === 'underutilized').length,
    missingEffortCount,
    unscheduledWithEffortCount,
    unscheduledHours: Math.round(unscheduledHours * 10) / 10,
    evaluatedItemsCount,
  };
}

// ---------------------------------------------------------------------------
// Allocation Report & Monthly Minimum Headcount Forecast Engine
// ---------------------------------------------------------------------------

export interface MonthlyHeadcountForecastRow {
  monthKey: string;
  monthLabel: string;
  fullLabel: string;
  businessDaysCount: number;
  demandedHours: number;
  idealCapacityPerCollaborator: number;
  maxCapacityPerCollaborator: number;
  /** Minimum collaborators needed to keep everyone within Faixa ideal (<= idealMaxHours/day) */
  minCollaboratorsIdeal: number;
  /** Absolute minimum collaborators needed at 100% daily workday capacity (<= dailyWorkHours/day) */
  minCollaboratorsMaxCapacity: number;
  currentActiveCollaborators: number;
  /** Positive = slack, 0 = exact fit, Negative = staffing deficit for Faixa ideal */
  balanceVsIdeal: number;
  utilizationAtCurrentTeamPercent: number;
}

export interface CollaboratorActivityDetail {
  itemId: string;
  name: string;
  projectId: string;
  projectName: string;
  teamId: string;
  teamName: string;
  status: string;
  priority: string;
  dueDate: string | null;
  isOverdue: boolean;
  effortLabel: string;
  estimatedHours: number | null;
  loggedHours: number;
  remainingHours: number;
}

export interface CollaboratorAllocationReportSection {
  user: User;
  dailySeries: TeamAllocationResult;
  weeklySeries: TeamAllocationResult;
  monthlySeries: TeamAllocationResult;
  activities: CollaboratorActivityDetail[];
  totalOpenActivities: number;
  totalEstimatedHours: number;
  totalLoggedHours: number;
  totalRemainingHours: number;
  missingEffortCount: number;
  overloadedWeeksCount: number;
  overloadedMonthsCount: number;
}

export interface AllocationReportData {
  generatedAt: string;
  referenceDateISO: string;
  authorName: string;
  scopeTitle: string;
  scopeTeams: Team[];
  config: EffortConfig;
  currentActiveCollaborators: number;
  combinedWeeklySeries: TeamAllocationResult;
  combinedMonthlySeries: TeamAllocationResult;
  monthlyForecast: MonthlyHeadcountForecastRow[];
  peakMinCollaboratorsIdeal: number;
  peakMinCollaboratorsMaxCapacity: number;
  peakMonthLabel: string | null;
  totalRemainingHoursAllOpen: number;
  totalUnscheduledHours: number;
  totalMissingEffortItems: number;
  collaborators: CollaboratorAllocationReportSection[];
  unassignedActivities: CollaboratorActivityDetail[];
}

export function computeMonthlyHeadcountForecast(params: {
  teams: Team[];
  projects: Project[];
  items: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  users: User[];
  effortConfig?: EffortConfig | null;
  referenceDateISO: string;
  monthsCount?: number;
  nowMs?: number;
}): {
  rows: MonthlyHeadcountForecastRow[];
  currentActiveCollaborators: number;
  unscheduledHours: number;
  missingEffortCount: number;
} {
  const config = normalizeEffortConfig(params.effortConfig);
  const monthsCount = Math.max(1, Math.min(12, params.monthsCount ?? 6));

  const monthlySeries = computeTeamAllocationSeries({
    teams: params.teams,
    projects: params.projects,
    items: params.items,
    progressMap: params.progressMap,
    users: params.users,
    effortConfig: config,
    referenceDateISO: params.referenceDateISO,
    memberFilterId: 'all',
    granularity: 'month',
    horizonCount: monthsCount,
    nowMs: params.nowMs,
  });

  const currentActiveCollaborators = monthlySeries.memberOptions.length;

  const rows: MonthlyHeadcountForecastRow[] = monthlySeries.buckets.map((bucket) => {
    const idealCapPerPerson =
      Math.round(bucket.businessDaysCount * config.idealMaxHours * 100) / 100;
    const maxCapPerPerson =
      Math.round(bucket.businessDaysCount * config.dailyWorkHours * 100) / 100;
    const minCollaboratorsIdeal =
      bucket.allocatedHours > 0 && idealCapPerPerson > 0
        ? Math.ceil(bucket.allocatedHours / idealCapPerPerson)
        : 0;
    const minCollaboratorsMaxCapacity =
      bucket.allocatedHours > 0 && maxCapPerPerson > 0
        ? Math.ceil(bucket.allocatedHours / maxCapPerPerson)
        : 0;

    const [y, m] = bucket.key.split('-').map(Number);
    const fullLabel = `${MONTH_SHORT_PT[(m || 1) - 1]}/${y}`;

    return {
      monthKey: bucket.key,
      monthLabel: bucket.label,
      fullLabel,
      businessDaysCount: bucket.businessDaysCount,
      demandedHours: bucket.allocatedHours,
      idealCapacityPerCollaborator: idealCapPerPerson,
      maxCapacityPerCollaborator: maxCapPerPerson,
      minCollaboratorsIdeal,
      minCollaboratorsMaxCapacity,
      currentActiveCollaborators,
      balanceVsIdeal: currentActiveCollaborators - minCollaboratorsIdeal,
      utilizationAtCurrentTeamPercent: bucket.utilizationPercent,
    };
  });

  return {
    rows,
    currentActiveCollaborators,
    unscheduledHours: monthlySeries.unscheduledHours,
    missingEffortCount: monthlySeries.missingEffortCount,
  };
}

export function buildAllocationReportData(params: {
  teams: Team[];
  projects: Project[];
  items: WorkItem[];
  progressMap: Record<string, ComputedProgress>;
  users: User[];
  effortConfig?: EffortConfig | null;
  referenceDateISO: string;
  generatedAt: string;
  authorName: string;
  monthsCount?: number;
  nowMs?: number;
}): AllocationReportData {
  const {
    teams,
    projects,
    items,
    progressMap,
    users,
    referenceDateISO,
    generatedAt,
    authorName,
    nowMs = Date.now(),
  } = params;
  const config = normalizeEffortConfig(params.effortConfig);
  const monthsCount = Math.max(1, Math.min(12, params.monthsCount ?? 6));

  const teamsById = Object.fromEntries(teams.map((t) => [t.id, t]));
  const projectsById = Object.fromEntries(projects.map((p) => [p.id, p]));
  const { scopedItems, memberOptions } = resolveScopeData({
    scopeTeams: teams,
    projects,
    items,
    users,
  });

  const combinedWeeklySeries = computeTeamAllocationSeries({
    teams,
    projects,
    items,
    progressMap,
    users,
    effortConfig: config,
    referenceDateISO,
    memberFilterId: 'all',
    granularity: 'week',
    horizonCount: 8,
    nowMs,
  });

  const combinedMonthlySeries = computeTeamAllocationSeries({
    teams,
    projects,
    items,
    progressMap,
    users,
    effortConfig: config,
    referenceDateISO,
    memberFilterId: 'all',
    granularity: 'month',
    horizonCount: monthsCount,
    nowMs,
  });

  const forecast = computeMonthlyHeadcountForecast({
    teams,
    projects,
    items,
    progressMap,
    users,
    effortConfig: config,
    referenceDateISO,
    monthsCount,
    nowMs,
  });

  // Build parent->children map to avoid listing parent Etapas whose children carry effort
  const childrenByParent: Record<string, WorkItem[]> = {};
  for (const it of scopedItems) {
    if (it.parentId) {
      if (!childrenByParent[it.parentId]) childrenByParent[it.parentId] = [];
      childrenByParent[it.parentId].push(it);
    }
  }
  const hasDescendantWithEffort = (itemId: string): boolean => {
    const kids = childrenByParent[itemId] ?? [];
    for (const kid of kids) {
      if (resolveWorkItemEffortHours(kid, config) !== null) return true;
      if (hasDescendantWithEffort(kid.id)) return true;
    }
    return false;
  };

  const toActivityDetail = (item: WorkItem): CollaboratorActivityDetail => {
    const { estimatedHours, loggedHours, remainingHours } = getWorkItemRemainingEffort(
      item,
      config,
      nowMs
    );
    const proj = projectsById[item.projectId];
    const tm = proj ? teamsById[proj.teamId] : undefined;
    return {
      itemId: item.id,
      name: item.name,
      projectId: item.projectId,
      projectName: proj?.name ?? 'Projeto',
      teamId: proj?.teamId ?? '',
      teamName: tm?.name ?? 'Equipe',
      status: item.status,
      priority: item.priority,
      dueDate: item.dueDate ?? null,
      isOverdue: Boolean(item.dueDate && item.dueDate < referenceDateISO),
      effortLabel: formatEffortSizeLabel(item, config),
      estimatedHours,
      loggedHours,
      remainingHours,
    };
  };

  const openLeafItems = scopedItems.filter((item) => {
    const done = progressMap[item.id]?.isCompleted ?? item.completed;
    if (done || item.status === 'concluido' || item.status === 'encerrado') return false;
    const isParentWithChildren = (childrenByParent[item.id]?.length ?? 0) > 0;
    if (isParentWithChildren && hasDescendantWithEffort(item.id)) return false;
    // Also skip pure container Etapas with children even if missing effort, so task lists stay clean
    if (isParentWithChildren && item.itemType === 'etapa') return false;
    return true;
  });

  const sortActivities = (list: CollaboratorActivityDetail[]) =>
    list.sort((a, b) => {
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
      return b.remainingHours - a.remainingHours || a.name.localeCompare(b.name, 'pt-BR');
    });

  const collaborators: CollaboratorAllocationReportSection[] = memberOptions.map((member) => {
    const dailySeries = computeTeamAllocationSeries({
      teams,
      projects,
      items,
      progressMap,
      users,
      effortConfig: config,
      referenceDateISO,
      memberFilterId: member.id,
      granularity: 'day',
      horizonCount: 10,
      nowMs,
    });
    const weeklySeries = computeTeamAllocationSeries({
      teams,
      projects,
      items,
      progressMap,
      users,
      effortConfig: config,
      referenceDateISO,
      memberFilterId: member.id,
      granularity: 'week',
      horizonCount: 8,
      nowMs,
    });
    const monthlySeries = computeTeamAllocationSeries({
      teams,
      projects,
      items,
      progressMap,
      users,
      effortConfig: config,
      referenceDateISO,
      memberFilterId: member.id,
      granularity: 'month',
      horizonCount: monthsCount,
      nowMs,
    });

    const memberActivities = sortActivities(
      openLeafItems.filter((it) => it.assigneeId === member.id).map(toActivityDetail)
    );

    const totalEstimatedHours =
      Math.round(memberActivities.reduce((acc, a) => acc + (a.estimatedHours ?? 0), 0) * 10) / 10;
    const totalLoggedHours =
      Math.round(memberActivities.reduce((acc, a) => acc + a.loggedHours, 0) * 10) / 10;
    const totalRemainingHours =
      Math.round(memberActivities.reduce((acc, a) => acc + a.remainingHours, 0) * 10) / 10;
    const missingEffortCount = memberActivities.filter((a) => a.estimatedHours === null).length;

    return {
      user: member,
      dailySeries,
      weeklySeries,
      monthlySeries,
      activities: memberActivities,
      totalOpenActivities: memberActivities.length,
      totalEstimatedHours,
      totalLoggedHours,
      totalRemainingHours,
      missingEffortCount,
      overloadedWeeksCount: weeklySeries.overloadedCount,
      overloadedMonthsCount: monthlySeries.overloadedCount,
    };
  });

  const memberIdSet = new Set(memberOptions.map((m) => m.id));
  const unassignedActivities = sortActivities(
    openLeafItems
      .filter((it) => !it.assigneeId || !memberIdSet.has(it.assigneeId))
      .map(toActivityDetail)
  );

  let peakMinCollaboratorsIdeal = 0;
  let peakMinCollaboratorsMaxCapacity = 0;
  let peakMonthLabel: string | null = null;
  for (const row of forecast.rows) {
    if (
      row.minCollaboratorsIdeal > peakMinCollaboratorsIdeal ||
      (row.minCollaboratorsIdeal === peakMinCollaboratorsIdeal &&
        row.demandedHours > 0 &&
        !peakMonthLabel)
    ) {
      peakMinCollaboratorsIdeal = row.minCollaboratorsIdeal;
      peakMinCollaboratorsMaxCapacity = row.minCollaboratorsMaxCapacity;
      peakMonthLabel = row.demandedHours > 0 ? row.fullLabel : peakMonthLabel;
    } else if (row.minCollaboratorsMaxCapacity > peakMinCollaboratorsMaxCapacity) {
      peakMinCollaboratorsMaxCapacity = row.minCollaboratorsMaxCapacity;
    }
  }

  const totalRemainingHoursAllOpen =
    Math.round(
      (collaborators.reduce((acc, c) => acc + c.totalRemainingHours, 0) +
        unassignedActivities.reduce((acc, a) => acc + a.remainingHours, 0)) *
        10
    ) / 10;

  const scopeTitle =
    teams.length === 1
      ? teams[0].name
      : `Visão Combinada (${teams.map((t) => t.name).join(' + ')})`;

  return {
    generatedAt,
    referenceDateISO,
    authorName,
    scopeTitle,
    scopeTeams: teams,
    config,
    currentActiveCollaborators: forecast.currentActiveCollaborators,
    combinedWeeklySeries,
    combinedMonthlySeries,
    monthlyForecast: forecast.rows,
    peakMinCollaboratorsIdeal,
    peakMinCollaboratorsMaxCapacity,
    peakMonthLabel,
    totalRemainingHoursAllOpen,
    totalUnscheduledHours: forecast.unscheduledHours,
    totalMissingEffortItems: forecast.missingEffortCount,
    collaborators,
    unassignedActivities,
  };
}
