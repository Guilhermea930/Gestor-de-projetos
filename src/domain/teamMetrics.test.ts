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
