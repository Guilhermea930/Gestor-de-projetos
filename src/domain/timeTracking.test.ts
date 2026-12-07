import test from 'node:test';
import assert from 'node:assert/strict';
import {
  discardActiveTimer,
  finalizeTimer,
  formatDurationCompact,
  formatDurationHMS,
  getActiveCollaboratorSession,
  getSessionElapsedSeconds,
  getTotalDedicatedSeconds,
  pauseTimer,
  startOrResumeTimer,
  summarizeTimeByCollaborator,
} from './timeTracking';

test('timer supports play, pause, cross-day resume, and delayed finalization per collaborator', () => {
  const day1Start = Date.UTC(2026, 10, 25, 10, 0, 0);
  const day1Pause = day1Start + 90 * 60 * 1000; // +1h30m = 5400s
  const day2Resume = Date.UTC(2026, 10, 26, 9, 0, 0);
  const day2Finish = day2Resume + 45 * 60 * 1000; // +45m = 2700s

  const { nextLogs: started } = startOrResumeTimer({
    logs: [],
    userId: 'u-ana',
    userName: 'Ana',
    nowMs: day1Start,
    stamp: '2026-11-25 10:00',
  });
  assert.equal(started.length, 1);
  assert.equal(started[0].status, 'running');
  assert.equal(getSessionElapsedSeconds(started[0], day1Start + 5000), 5);

  const paused = pauseTimer({
    logs: started,
    userId: 'u-ana',
    nowMs: day1Pause,
    stamp: '2026-11-25 11:30',
  });
  assert.equal(paused[0].status, 'paused');
  assert.equal(paused[0].accumulatedSeconds, 5400);
  assert.equal(paused[0].activeStartedAtMs, null);
  assert.ok(getActiveCollaboratorSession(paused, 'u-ana'));

  // Another collaborator starts their own independent timer
  const { nextLogs: withBruno } = startOrResumeTimer({
    logs: paused,
    userId: 'u-bruno',
    userName: 'Bruno',
    nowMs: day1Pause + 60_000,
    stamp: '2026-11-25 11:31',
  });
  assert.equal(withBruno.length, 2);
  assert.equal(getActiveCollaboratorSession(withBruno, 'u-ana')?.status, 'paused');
  assert.equal(getActiveCollaboratorSession(withBruno, 'u-bruno')?.status, 'running');

  // Day 2: Ana resumes paused timer and finishes later
  const { nextLogs: resumedAna } = startOrResumeTimer({
    logs: withBruno,
    userId: 'u-ana',
    userName: 'Ana',
    nowMs: day2Resume,
    stamp: '2026-11-26 09:00',
  });
  const anaResumed = getActiveCollaboratorSession(resumedAna, 'u-ana')!;
  assert.equal(anaResumed.status, 'running');
  assert.equal(getSessionElapsedSeconds(anaResumed, day2Finish), 8100);

  const { nextLogs: finalizedLogs, finalizedSession } = finalizeTimer({
    logs: resumedAna,
    userId: 'u-ana',
    nowMs: day2Finish,
    stamp: '2026-11-26 09:45',
  });
  assert.equal(finalizedSession?.status, 'finalized');
  assert.equal(finalizedSession?.accumulatedSeconds, 8100);
  assert.equal(finalizedSession?.endedAt, '2026-11-26 09:45');
  assert.equal(getActiveCollaboratorSession(finalizedLogs, 'u-ana'), null);

  // Summarization groups accurately per collaborator
  const summary = summarizeTimeByCollaborator(finalizedLogs, day2Finish);
  assert.equal(summary.length, 2);
  const brunoSecs = getSessionElapsedSeconds(
    finalizedLogs.find((l) => l.userId === 'u-bruno')!,
    day2Finish
  );
  const anaRow = summary.find((s) => s.userId === 'u-ana')!;
  assert.equal(anaRow.totalSeconds, 8100);
  assert.equal(anaRow.hasRunning, false);
  assert.equal(getTotalDedicatedSeconds(finalizedLogs, day2Finish), 8100 + brunoSecs);
});

test('discardActiveTimer cancels only active session and leaves finalized history intact', () => {
  const t0 = Date.UTC(2026, 10, 25, 10, 0, 0);
  const { nextLogs: s1 } = startOrResumeTimer({
    logs: [],
    userId: 'u-1',
    userName: 'Carla',
    nowMs: t0,
    stamp: '2026-11-25 10:00',
  });
  const { nextLogs: done1 } = finalizeTimer({
    logs: s1,
    userId: 'u-1',
    nowMs: t0 + 120_000,
    stamp: '2026-11-25 10:02',
  });
  const { nextLogs: s2 } = startOrResumeTimer({
    logs: done1,
    userId: 'u-1',
    userName: 'Carla',
    nowMs: t0 + 300_000,
    stamp: '2026-11-25 10:05',
  });
  const afterDiscard = discardActiveTimer({ logs: s2, userId: 'u-1' });
  assert.equal(afterDiscard.length, 1);
  assert.equal(afterDiscard[0].status, 'finalized');
  assert.equal(formatDurationHMS(8105), '02:15:05');
  assert.equal(formatDurationCompact(8105), '2h 15m');
  assert.equal(formatDurationCompact(42), '42s');
});

test('hasUserRunningTimer detects only active running timer for the specified user', async () => {
  const { hasUserRunningTimer } = await import('./timeTracking');
  const now = Date.UTC(2026, 10, 25, 10, 0, 0);
  const { nextLogs: runningLogs } = startOrResumeTimer({
    logs: [],
    userId: 'u-1',
    userName: 'Ana',
    nowMs: now,
    stamp: '2026-11-25 10:00',
  });
  const pausedLogs = pauseTimer({
    logs: runningLogs,
    userId: 'u-1',
    nowMs: now + 60_000,
    stamp: '2026-11-25 10:01',
  });

  assert.equal(hasUserRunningTimer([{ timeLogs: pausedLogs }], 'u-1'), false);
  assert.equal(hasUserRunningTimer([{ timeLogs: runningLogs }], 'u-1'), true);
  assert.equal(hasUserRunningTimer([{ timeLogs: runningLogs }], 'u-2'), false);
  assert.equal(hasUserRunningTimer([{ timeLogs: runningLogs }], ''), false);
});

