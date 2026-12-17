import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Project, Team, User, WorkItem } from '../types/pm';
import {
  DEFAULT_EFFORT_CONFIG,
  buildAllocationReportData,
  computeMonthlyHeadcountForecast,
  computeTeamAllocationSeries,
  getMissingEffortItemsForUser,
  listBusinessDaysInclusive,
  resolveWorkItemEffortHours,
} from './effortAllocation';
import { computeAllProgress } from './hierarchy';

const users: User[] = [
  { id: 'u-gestor', tenantId: 't1', name: 'Carlos Gestor', initials: 'CG', role: 'gestor', title: 'Gestor', email: 'c@ex.com' },
  { id: 'u-ana', tenantId: 't1', name: 'Ana Operadora', initials: 'AO', role: 'operador', title: 'Analista', email: 'a@ex.com' },
  { id: 'u-bruno', tenantId: 't1', name: 'Bruno Operador', initials: 'BO', role: 'operador', title: 'Analista', email: 'b@ex.com' },
  { id: 'u-vis', tenantId: 't1', name: 'Vera Cliente', initials: 'VC', role: 'visualizador', title: 'Cliente', email: 'v@ex.com' },
];

const team: Team = {
  id: 'tm-1',
  tenantId: 't1',
  name: 'Engenharia',
  code: 'ENG',
  color: '#2563EB',
  memberIds: ['u-ana', 'u-bruno', 'u-vis'],
};

const projects: Project[] = [
  {
    id: 'p-1',
    tenantId: 't1',
    teamId: 'tm-1',
    name: 'Projeto Alfa',
    description: '',
    memberIds: ['u-ana', 'u-bruno', 'u-vis'],
    responsibleOperatorIds: ['u-ana'],
    createdAt: '2026-05-01',
  },
];

const projectsById = Object.fromEntries(projects.map((p) => [p.id, p]));

function makeItem(overrides: Partial<WorkItem> & { id: string }): WorkItem {
  return {
    tenantId: 't1',
    projectId: 'p-1',
    listId: 'l-1',
    parentId: null,
    itemType: 'tarefa',
    name: overrides.id,
    description: '',
    assigneeId: 'u-ana',
    status: 'em_andamento',
    priority: 'normal',
    dueDate: '2026-06-03', // Wednesday
    completed: false,
    order: 0,
    checklist: [],
    dependencies: [],
    attachments: [],
    history: [],
    timeLogs: [],
    ...overrides,
  };
}

describe('Effort parametrization and business-hour allocation engine', () => {
  it('resolves preset effort sizes dynamically from EffortConfig and preserves manual hours', () => {
    const customConfig = { ...DEFAULT_EFFORT_CONFIG, M: 6 };
    assert.equal(resolveWorkItemEffortHours({ effortSize: 'M', estimatedHours: 4 }, customConfig), 6);
    assert.equal(resolveWorkItemEffortHours({ effortSize: 'manual', estimatedHours: 10 }, customConfig), 10);
    assert.equal(resolveWorkItemEffortHours({ effortSize: null, estimatedHours: null }, customConfig), null);
  });

  it('implements exact business-day division (2x 10h over 3 business days = 20/24h = 6.67h/day overloaded) and subtracts logged timeLogs', () => {
    // 2026-06-01 (Mon), 2026-06-02 (Tue), 2026-06-03 (Wed) = 3 business days
    assert.deepEqual(listBusinessDaysInclusive('2026-06-01', '2026-06-03'), [
      '2026-06-01',
      '2026-06-02',
      '2026-06-03',
    ]);

    const items: WorkItem[] = [
      makeItem({ id: 't-1', effortSize: 'manual', estimatedHours: 10, dueDate: '2026-06-03' }),
      makeItem({ id: 't-2', effortSize: 'manual', estimatedHours: 10, dueDate: '2026-06-03' }),
    ];

    const res = computeTeamAllocationSeries({
      team,
      projects,
      items,
      progressMap: computeAllProgress(items),
      users,
      effortConfig: DEFAULT_EFFORT_CONFIG,
      referenceDateISO: '2026-06-01',
      memberFilterId: 'u-ana',
      granularity: 'day',
      horizonCount: 5,
    });

    assert.equal(res.effectiveHeadcount, 1);
    assert.equal(res.buckets[0].allocatedHours, 6.67);
    assert.equal(res.buckets[0].capacityHours, 8);
    assert.equal(res.buckets[0].utilizationPercent, 83); // 20 / 24 = 83.3%
    assert.equal(res.buckets[0].zone, 'overloaded'); // 6.67 > 6h idealMax
    assert.equal(res.overloadedCount, 3);
    assert.equal(res.buckets[3].allocatedHours, 0);
    assert.equal(res.buckets[3].zone, 'underutilized');

    // Now log 5 hours (18000s) already worked on t-1 -> remaining = (10-5) + 10 = 15h over 3 days = 5h/day (IDEAL 4–6h!)
    const withLogged: WorkItem[] = [
      makeItem({
        id: 't-1',
        effortSize: 'manual',
        estimatedHours: 10,
        dueDate: '2026-06-03',
        timeLogs: [
          {
            id: 'log-1',
            userId: 'u-ana',
            userName: 'Ana Operadora',
            startedAt: '2026-06-01T09:00:00Z',
            endedAt: '2026-06-01T14:00:00Z',
            activeStartedAtMs: null,
            updatedAt: '2026-06-01T14:00:00Z',
            accumulatedSeconds: 18000,
            status: 'paused',
          },
        ],
      }),
      makeItem({ id: 't-2', effortSize: 'manual', estimatedHours: 10, dueDate: '2026-06-03' }),
    ];

    const resAfterLog = computeTeamAllocationSeries({
      team,
      projects,
      items: withLogged,
      progressMap: computeAllProgress(withLogged),
      users,
      effortConfig: DEFAULT_EFFORT_CONFIG,
      referenceDateISO: '2026-06-01',
      memberFilterId: 'u-ana',
      granularity: 'day',
      horizonCount: 5,
    });

    assert.equal(resAfterLog.buckets[0].allocatedHours, 5);
    assert.equal(resAfterLog.buckets[0].zone, 'ideal'); // 4 <= 5 <= 6
    assert.equal(resAfterLog.overloadedCount, 0);
    assert.equal(resAfterLog.idealCount, 3);
  });

  it('aggregates weekly buckets properly and filters by employee', () => {
    const items: WorkItem[] = [
      makeItem({ id: 't-ana', assigneeId: 'u-ana', effortSize: 'GG', dueDate: '2026-06-05' }), // 16h across Mon-Fri = 16h week 1 (< 20h idealMin -> underutilized)
      makeItem({ id: 't-ana-2', assigneeId: 'u-ana', effortSize: 'GG', dueDate: '2026-06-05' }), // +16h = 32h week 1 (> 30h idealMax -> overloaded)
      makeItem({ id: 't-bruno', assigneeId: 'u-bruno', effortSize: 'G', dueDate: '2026-06-05' }), // 8h week 1
    ];

    const anaWeekly = computeTeamAllocationSeries({
      team,
      projects,
      items,
      progressMap: computeAllProgress(items),
      users,
      effortConfig: DEFAULT_EFFORT_CONFIG,
      referenceDateISO: '2026-06-01',
      memberFilterId: 'u-ana',
      granularity: 'week',
      horizonCount: 4,
    });

    assert.equal(anaWeekly.buckets[0].allocatedHours, 32);
    assert.equal(anaWeekly.buckets[0].capacityHours, 40);
    assert.equal(anaWeekly.buckets[0].idealMinHours, 20);
    assert.equal(anaWeekly.buckets[0].idealMaxHours, 30);
    assert.equal(anaWeekly.buckets[0].zone, 'overloaded');

    const brunoWeekly = computeTeamAllocationSeries({
      team,
      projects,
      items,
      progressMap: computeAllProgress(items),
      users,
      effortConfig: DEFAULT_EFFORT_CONFIG,
      referenceDateISO: '2026-06-01',
      memberFilterId: 'u-bruno',
      granularity: 'week',
      horizonCount: 4,
    });

    assert.equal(brunoWeekly.buckets[0].allocatedHours, 8);
    assert.equal(brunoWeekly.buckets[0].zone, 'underutilized');
  });

  it('lists only open, non-completed, non-parent activities missing effort for an operator', () => {
    const items: WorkItem[] = [
      makeItem({ id: 'et-1', itemType: 'etapa', assigneeId: 'u-ana' }),
      makeItem({ id: 't-missing', parentId: 'et-1', assigneeId: 'u-ana', dueDate: '2026-06-02' }),
      makeItem({ id: 't-estimated', parentId: 'et-1', assigneeId: 'u-ana', effortSize: 'M' }),
      makeItem({ id: 't-done', assigneeId: 'u-ana', completed: true, status: 'concluido' }),
      makeItem({ id: 't-other', assigneeId: 'u-bruno' }),
    ];

    const missing = getMissingEffortItemsForUser({
      items,
      projectsById,
      user: users[1], // u-ana
      progressMap: computeAllProgress(items),
      effortConfig: DEFAULT_EFFORT_CONFIG,
    });

    assert.deepEqual(missing.map((i) => i.id), ['t-missing']);
  });

  it('computes monthly buckets with realistic remaining business days in partial first month and full future months', () => {
    // 2026-06-15 (Mon) through 2026-06-30 (Tue) = 12 business days remaining in June 2026
    // July 2026 = 23 business days
    const items: WorkItem[] = [
      makeItem({
        id: 't-jun',
        assigneeId: 'u-ana',
        effortSize: 'manual',
        estimatedHours: 80,
        dueDate: '2026-06-30',
      }),
      makeItem({
        id: 't-jul',
        assigneeId: 'u-ana',
        effortSize: 'manual',
        estimatedHours: 115,
        startDate: '2026-07-01',
        dueDate: '2026-07-31',
      }),
    ];

    const monthly = computeTeamAllocationSeries({
      team,
      projects,
      items,
      progressMap: computeAllProgress(items),
      users,
      effortConfig: DEFAULT_EFFORT_CONFIG,
      referenceDateISO: '2026-06-15',
      memberFilterId: 'u-ana',
      granularity: 'month',
      horizonCount: 3,
    });

    assert.equal(monthly.buckets.length, 3);
    assert.equal(monthly.buckets[0].key, '2026-06');
    assert.equal(monthly.buckets[0].businessDaysCount, 12);
    assert.equal(monthly.buckets[0].allocatedHours, 80);
    assert.equal(monthly.buckets[0].idealMaxHours, 72); // 12 * 6h
    assert.equal(monthly.buckets[0].capacityHours, 96); // 12 * 8h
    assert.equal(monthly.buckets[0].zone, 'overloaded'); // 80 > 72

    assert.equal(monthly.buckets[1].key, '2026-07');
    assert.equal(monthly.buckets[1].businessDaysCount, 23);
    assert.equal(monthly.buckets[1].allocatedHours, 115);
    assert.equal(monthly.buckets[1].idealMinHours, 92); // 23 * 4h
    assert.equal(monthly.buckets[1].idealMaxHours, 138); // 23 * 6h
    assert.equal(monthly.buckets[1].zone, 'ideal'); // 92 <= 115 <= 138
  });

  it('combines multiple teams deduplicating shared members and computes monthly minimum collaborators needed', () => {
    const team2: Team = {
      id: 'tm-2',
      tenantId: 't1',
      name: 'Operações',
      code: 'OPS',
      color: '#16A34A',
      // u-bruno is shared across both teams; u-carla is exclusive to tm-2
      memberIds: ['u-bruno', 'u-carla'],
    };
    const extendedUsers: User[] = [
      ...users,
      {
        id: 'u-carla',
        tenantId: 't1',
        name: 'Carla Operadora',
        initials: 'CO',
        role: 'operador',
        title: 'Especialista',
        email: 'carla@ex.com',
      },
    ];
    const extendedProjects: Project[] = [
      ...projects,
      {
        id: 'p-2',
        tenantId: 't1',
        teamId: 'tm-2',
        name: 'Projeto Beta',
        description: '',
        memberIds: ['u-bruno', 'u-carla'],
        responsibleOperatorIds: ['u-carla'],
        createdAt: '2026-05-01',
      },
    ];

    // June 2026 has 22 business days (2026-06-01 to 2026-06-30)
    // Ideal capacity per collaborator in June = 22 * 6 = 132h
    // Max capacity per collaborator in June = 22 * 8 = 176h
    // Combined demand in June = 200h + 150h + 100h = 450h
    // Min collaborators (Ideal) = ceil(450 / 132) = 4
    // Min collaborators (Max 8h) = ceil(450 / 176) = 3
    // Active collaborators across tm-1 + tm-2 = 3 (u-ana, u-bruno, u-carla) -> balanceVsIdeal = 3 - 4 = -1
    const items: WorkItem[] = [
      makeItem({
        id: 't-tm1-a',
        projectId: 'p-1',
        assigneeId: 'u-ana',
        effortSize: 'manual',
        estimatedHours: 200,
        dueDate: '2026-06-30',
      }),
      makeItem({
        id: 't-tm2-b',
        projectId: 'p-2',
        assigneeId: 'u-carla',
        effortSize: 'manual',
        estimatedHours: 150,
        dueDate: '2026-06-30',
      }),
      makeItem({
        id: 't-tm2-unassigned',
        projectId: 'p-2',
        assigneeId: null,
        effortSize: 'manual',
        estimatedHours: 100,
        dueDate: '2026-06-30',
      }),
    ];

    const progressMap = computeAllProgress(items);

    const combinedSeries = computeTeamAllocationSeries({
      teams: [team, team2],
      projects: extendedProjects,
      items,
      progressMap,
      users: extendedUsers,
      effortConfig: DEFAULT_EFFORT_CONFIG,
      referenceDateISO: '2026-06-01',
      memberFilterId: 'all',
      granularity: 'month',
      horizonCount: 2,
    });

    assert.equal(combinedSeries.effectiveHeadcount, 3); // Ana, Bruno, Carla (Vis excluded, Bruno deduped)
    assert.equal(combinedSeries.buckets[0].allocatedHours, 450);

    const forecast = computeMonthlyHeadcountForecast({
      teams: [team, team2],
      projects: extendedProjects,
      items,
      progressMap,
      users: extendedUsers,
      effortConfig: DEFAULT_EFFORT_CONFIG,
      referenceDateISO: '2026-06-01',
      monthsCount: 3,
    });

    assert.equal(forecast.currentActiveCollaborators, 3);
    assert.equal(forecast.rows[0].businessDaysCount, 22);
    assert.equal(forecast.rows[0].demandedHours, 450);
    assert.equal(forecast.rows[0].idealCapacityPerCollaborator, 132);
    assert.equal(forecast.rows[0].maxCapacityPerCollaborator, 176);
    assert.equal(forecast.rows[0].minCollaboratorsIdeal, 4);
    assert.equal(forecast.rows[0].minCollaboratorsMaxCapacity, 3);
    assert.equal(forecast.rows[0].balanceVsIdeal, -1);

    const report = buildAllocationReportData({
      teams: [team, team2],
      projects: extendedProjects,
      items,
      progressMap,
      users: extendedUsers,
      effortConfig: DEFAULT_EFFORT_CONFIG,
      referenceDateISO: '2026-06-01',
      generatedAt: '01/06/2026 às 09:00',
      authorName: 'Carlos Gestor',
      monthsCount: 6,
    });

    assert.equal(report.scopeTeams.length, 2);
    assert.equal(report.peakMinCollaboratorsIdeal, 4);
    assert.equal(report.peakMinCollaboratorsMaxCapacity, 3);
    assert.equal(report.peakMonthLabel, 'Jun/2026');
    assert.equal(report.collaborators.length, 3);

    const anaSection = report.collaborators.find((c) => c.user.id === 'u-ana');
    assert.ok(anaSection);
    assert.equal(anaSection.dailySeries.granularity, 'day');
    assert.equal(anaSection.weeklySeries.granularity, 'week');
    assert.equal(anaSection.monthlySeries.granularity, 'month');
    assert.equal(anaSection.activities.length, 1);
    assert.equal(anaSection.activities[0].estimatedHours, 200);
    assert.equal(anaSection.totalRemainingHours, 200);

    assert.equal(report.unassignedActivities.length, 1);
    assert.equal(report.unassignedActivities[0].itemId, 't-tm2-unassigned');
  });
});

