import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_ITEMS,
  INITIAL_PROJECTS,
  INITIAL_PROJECT_ACTIVITY,
  INITIAL_TEAMS,
  INITIAL_USERS,
  TODAY_ISO,
} from '../data/seed';
import { computeAllProgress } from './hierarchy';
import { computeTeamExecutionPanel, resolveTeamPeriodWindow } from './teamMetrics';
import type { PersonalDemand } from '../types/pm';

test('resolveTeamPeriodWindow resolves dia, semana, quinzena (1st & 2nd half), and mes accurately', () => {
  const dia = resolveTeamPeriodWindow('dia', '2026-11-25');
  assert.equal(dia.startISO, '2026-11-25');
  assert.equal(dia.endISO, '2026-11-25');

  // 2026-11-25 is Wednesday -> Monday 2026-11-23 .. Sunday 2026-11-29
  const semana = resolveTeamPeriodWindow('semana', '2026-11-25');
  assert.equal(semana.startISO, '2026-11-23');
  assert.equal(semana.endISO, '2026-11-29');

  const q1 = resolveTeamPeriodWindow('quinzena', '2026-11-10');
  assert.equal(q1.startISO, '2026-11-01');
  assert.equal(q1.endISO, '2026-11-15');

  const q2 = resolveTeamPeriodWindow('quinzena', '2026-11-25');
  assert.equal(q2.startISO, '2026-11-16');
  assert.equal(q2.endISO, '2026-11-30');

  const mes = resolveTeamPeriodWindow('mes', '2026-02-14');
  assert.equal(mes.startISO, '2026-02-01');
  assert.equal(mes.endISO, '2026-02-28');
});

test('computeTeamExecutionPanel counts numeric completed items per team member across period filters and aggregates timeLogs', () => {
  const progressMap = computeAllProgress(INITIAL_ITEMS);
  const grcTeam = INITIAL_TEAMS.find((t) => t.id === 'team-grc')!;

  const itemsWithLogs = INITIAL_ITEMS.map((item) =>
    item.id === 't-1'
      ? {
          ...item,
          timeLogs: [
            {
              id: 'tl-1',
              userId: 'u-assistente',
              userName: 'Lucas Oliveira',
              accumulatedSeconds: 3600,
              status: 'finalized' as const,
              activeStartedAtMs: null,
              startedAt: '2026-11-21 10:00',
              updatedAt: '2026-11-21 11:00',
              endedAt: '2026-11-21 11:00',
            },
          ],
        }
      : item
  );

  const monthPanel = computeTeamExecutionPanel({
    team: grcTeam,
    projects: INITIAL_PROJECTS,
    items: itemsWithLogs,
    progressMap,
    users: INITIAL_USERS,
    activity: INITIAL_PROJECT_ACTIVITY,
    preset: 'mes',
    referenceDateISO: TODAY_ISO,
    nowMs: Date.UTC(2026, 10, 25, 12, 0, 0),
  });

  assert.ok(monthPanel.members.length >= 3);
  assert.ok(monthPanel.totalExecutedInPeriod >= 4);
  assert.equal(monthPanel.totalDedicatedSeconds, 3600);
  const assistenteRow = monthPanel.members.find((m) => m.user.id === 'u-assistente');
  assert.ok(assistenteRow);
  assert.equal(assistenteRow.dedicatedSecondsTotal, 3600);

  const dayPanel = computeTeamExecutionPanel({
    team: grcTeam,
    projects: INITIAL_PROJECTS,
    items: itemsWithLogs,
    progressMap,
    users: INITIAL_USERS,
    activity: INITIAL_PROJECT_ACTIVITY,
    preset: 'dia',
    referenceDateISO: '2026-11-22',
    nowMs: Date.UTC(2026, 10, 25, 12, 0, 0),
  });
  assert.ok(dayPanel.totalExecutedInPeriod <= monthPanel.totalExecutedInPeriod);
});

test('teamMetrics supports desde_sempre, excludes visualizador, aggregates personalDemands, and lists completedActivitiesInPeriod', () => {
  const progressMap = computeAllProgress(INITIAL_ITEMS);
  const grcTeam = INITIAL_TEAMS.find((t) => t.id === 'team-grc')!;
  const visualizador = INITIAL_USERS.find((u) => u.role === 'visualizador')!;
  const assistente = INITIAL_USERS.find((u) => u.role === 'assistente')!;

  const teamWithViewer = {
    ...grcTeam,
    memberIds: Array.from(new Set([...grcTeam.memberIds, visualizador.id])),
  };

  const personalDemands: PersonalDemand[] = [
    {
      id: 'pd-1',
      tenantId: 'tenant-1',
      ownerUid: assistente.uid ?? 'uid-assistente',
      ownerProfileId: assistente.id,
      ownerName: assistente.name,
      title: 'Revisar planilha pessoal',
      completed: true,
      createdAt: '2026-10-10',
      completedDate: '2026-10-15',
      order: 0,
    },
    {
      id: 'pd-2',
      tenantId: 'tenant-1',
      ownerUid: assistente.uid ?? 'uid-assistente',
      ownerProfileId: assistente.id,
      ownerName: assistente.name,
      title: 'Anotação pendente',
      completed: false,
      createdAt: '2026-11-20',
      completedDate: null,
      order: 1,
    },
  ];

  const allTimeWindow = resolveTeamPeriodWindow('desde_sempre', TODAY_ISO);
  assert.equal(allTimeWindow.preset, 'desde_sempre');
  assert.equal(allTimeWindow.startISO, '1970-01-01');

  const panel = computeTeamExecutionPanel({
    team: teamWithViewer,
    projects: INITIAL_PROJECTS,
    items: INITIAL_ITEMS,
    progressMap,
    users: INITIAL_USERS,
    activity: INITIAL_PROJECT_ACTIVITY,
    personalDemands,
    preset: 'desde_sempre',
    referenceDateISO: TODAY_ISO,
    nowMs: Date.UTC(2026, 10, 25, 12, 0, 0),
  });

  // Visualizador must not appear in team execution panel
  assert.equal(panel.members.some((m) => m.user.role === 'visualizador'), false);
  assert.equal(panel.totalPersonalCompletedInPeriod, 1);

  const assistenteRow = panel.members.find((m) => m.user.id === assistente.id)!;
  assert.equal(assistenteRow.personalCompletedInPeriodCount, 1);
  assert.ok(
    assistenteRow.completedActivitiesInPeriod.some(
      (act) => act.kind === 'personal' && act.title === 'Revisar planilha pessoal' && act.projectName === 'Demanda própria'
    )
  );
  assert.ok(
    assistenteRow.completedActivitiesInPeriod.some((act) => act.kind === 'project')
  );
});

test('computeTeamExecutionPanel preserves completed items from archived lists in history without adding pending workload', () => {
  const progressMap = computeAllProgress(INITIAL_ITEMS);
  const targetUser = INITIAL_USERS.find((u) => u.role === 'operador')!;
  const targetProject = INITIAL_PROJECTS[0];

  const archivedCompleted = {
    ...INITIAL_ITEMS[0],
    id: 'archived-done-1',
    listId: 'list-archived',
    projectId: targetProject.id,
    name: 'Entrega concluída em lista arquivada',
    assigneeId: targetUser.id,
    completed: true,
    status: 'concluido' as const,
    completedDate: TODAY_ISO,
    timeLogs: [
      {
        id: 'tlog-archived-1',
        userId: targetUser.id,
        userName: targetUser.name,
        startedAt: TODAY_ISO,
        endedAt: TODAY_ISO,
        accumulatedSeconds: 1800,
        status: 'paused' as const,
        activeStartedAtMs: null,
        updatedAt: TODAY_ISO,
      },
    ],
  };

  const basePanel = computeTeamExecutionPanel({
    team: INITIAL_TEAMS[0],
    projects: INITIAL_PROJECTS,
    items: INITIAL_ITEMS,
    progressMap,
    users: INITIAL_USERS,
    activity: INITIAL_PROJECT_ACTIVITY,
    preset: 'desde_sempre',
    referenceDateISO: TODAY_ISO,
    nowMs: Date.UTC(2026, 10, 25, 12, 0, 0),
  });

  const withArchivedPanel = computeTeamExecutionPanel({
    team: INITIAL_TEAMS[0],
    projects: INITIAL_PROJECTS,
    items: INITIAL_ITEMS,
    archivedCompletedItems: [archivedCompleted],
    progressMap: {
      ...progressMap,
      [archivedCompleted.id]: {
        percent: 100,
        completedUnits: 1,
        totalUnits: 1,
        isCompleted: true,
      },
    },
    users: INITIAL_USERS,
    activity: INITIAL_PROJECT_ACTIVITY,
    preset: 'desde_sempre',
    referenceDateISO: TODAY_ISO,
    nowMs: Date.UTC(2026, 10, 25, 12, 0, 0),
  });

  const baseRow = basePanel.members.find((m) => m.user.id === targetUser.id)!;
  const nextRow = withArchivedPanel.members.find((m) => m.user.id === targetUser.id)!;

  assert.equal(nextRow.executedInPeriodCount, baseRow.executedInPeriodCount + 1);
  assert.equal(nextRow.assignedTotalCount, baseRow.assignedTotalCount);
  assert.equal(nextRow.inProgressCount, baseRow.inProgressCount);
  assert.equal(nextRow.overdueCount, baseRow.overdueCount);
  assert.equal(withArchivedPanel.totalActiveAssigned, basePanel.totalActiveAssigned);
  assert.equal(nextRow.dedicatedSecondsTotal, baseRow.dedicatedSecondsTotal + 1800);
  assert.ok(
    nextRow.completedActivitiesInPeriod.some(
      (a) => a.id === 'archived-done-1' && a.archivedList === true
    )
  );
});
