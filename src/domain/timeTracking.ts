import type { TaskTimeLog } from '../types/pm';

export const MAX_TASK_TIME_LOGS = 80;

export interface CollaboratorTimeSummary {
  userId: string;
  userName: string;
  totalSeconds: number;
  sessionCount: number;
  hasRunning: boolean;
  hasPaused: boolean;
  lastUpdatedAt: string;
}

export function getSessionElapsedSeconds(
  session: Pick<TaskTimeLog, 'accumulatedSeconds' | 'status' | 'activeStartedAtMs'>,
  nowMs: number
): number {
  const base = Math.max(0, Math.round(session.accumulatedSeconds || 0));
  if (session.status === 'running' && typeof session.activeStartedAtMs === 'number') {
    const delta = Math.max(0, Math.floor((nowMs - session.activeStartedAtMs) / 1000));
    return base + delta;
  }
  return base;
}

export function getActiveCollaboratorSession(
  logs: TaskTimeLog[] | undefined,
  userId: string
): TaskTimeLog | null {
  const list = logs ?? [];
  const running = list.find((l) => l.userId === userId && l.status === 'running');
  if (running) return running;
  const paused = list.find((l) => l.userId === userId && l.status === 'paused');
  return paused ?? null;
}

export function startOrResumeTimer(params: {
  logs: TaskTimeLog[] | undefined;
  userId: string;
  userName: string;
  nowMs: number;
  stamp: string;
}): { nextLogs: TaskTimeLog[]; activeSession: TaskTimeLog } {
  const { logs = [], userId, userName, nowMs, stamp } = params;
  const alreadyRunning = logs.find((l) => l.userId === userId && l.status === 'running');
  if (alreadyRunning) {
    return { nextLogs: logs, activeSession: alreadyRunning };
  }

  const paused = logs.find((l) => l.userId === userId && l.status === 'paused');
  if (paused) {
    const resumed: TaskTimeLog = {
      ...paused,
      userName: userName.trim() || paused.userName,
      status: 'running',
      activeStartedAtMs: nowMs,
      updatedAt: stamp,
      endedAt: null,
    };
    return {
      nextLogs: logs.map((l) => (l.id === paused.id ? resumed : l)),
      activeSession: resumed,
    };
  }

  const created: TaskTimeLog = {
    id: `tl-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    userId,
    userName: userName.trim() || 'Colaborador',
    accumulatedSeconds: 0,
    status: 'running',
    activeStartedAtMs: nowMs,
    startedAt: stamp,
    updatedAt: stamp,
    endedAt: null,
  };
  const trimmed =
    logs.length >= MAX_TASK_TIME_LOGS ? logs.slice(0, MAX_TASK_TIME_LOGS - 1) : logs;
  return {
    nextLogs: [created, ...trimmed],
    activeSession: created,
  };
}

export function pauseTimer(params: {
  logs: TaskTimeLog[] | undefined;
  userId: string;
  nowMs: number;
  stamp: string;
}): TaskTimeLog[] {
  const { logs = [], userId, nowMs, stamp } = params;
  return logs.map((l) => {
    if (l.userId !== userId || l.status !== 'running') return l;
    return {
      ...l,
      accumulatedSeconds: getSessionElapsedSeconds(l, nowMs),
      status: 'paused',
      activeStartedAtMs: null,
      updatedAt: stamp,
    };
  });
}

export function finalizeTimer(params: {
  logs: TaskTimeLog[] | undefined;
  userId: string;
  nowMs: number;
  stamp: string;
}): { nextLogs: TaskTimeLog[]; finalizedSession: TaskTimeLog | null } {
  const { logs = [], userId, nowMs, stamp } = params;
  const active = getActiveCollaboratorSession(logs, userId);
  if (!active) {
    return { nextLogs: logs, finalizedSession: null };
  }
  const finalized: TaskTimeLog = {
    ...active,
    accumulatedSeconds: getSessionElapsedSeconds(active, nowMs),
    status: 'finalized',
    activeStartedAtMs: null,
    updatedAt: stamp,
    endedAt: stamp,
  };
  return {
    nextLogs: logs.map((l) => (l.id === active.id ? finalized : l)),
    finalizedSession: finalized,
  };
}

export function discardActiveTimer(params: {
  logs: TaskTimeLog[] | undefined;
  userId: string;
}): TaskTimeLog[] {
  const { logs = [], userId } = params;
  const active = getActiveCollaboratorSession(logs, userId);
  if (!active) return logs;
  return logs.filter((l) => l.id !== active.id);
}

export function summarizeTimeByCollaborator(
  logs: TaskTimeLog[] | undefined,
  nowMs: number
): CollaboratorTimeSummary[] {
  const list = logs ?? [];
  const map = new Map<string, CollaboratorTimeSummary>();
  for (const log of list) {
    const secs = getSessionElapsedSeconds(log, nowMs);
    const prev = map.get(log.userId);
    if (!prev) {
      map.set(log.userId, {
        userId: log.userId,
        userName: log.userName,
        totalSeconds: secs,
        sessionCount: 1,
        hasRunning: log.status === 'running',
        hasPaused: log.status === 'paused',
        lastUpdatedAt: log.updatedAt,
      });
    } else {
      prev.totalSeconds += secs;
      prev.sessionCount += 1;
      if (log.status === 'running') prev.hasRunning = true;
      if (log.status === 'paused') prev.hasPaused = true;
      if (log.updatedAt > prev.lastUpdatedAt) {
        prev.lastUpdatedAt = log.updatedAt;
        if (log.userName.trim()) prev.userName = log.userName;
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (b.totalSeconds !== a.totalSeconds) return b.totalSeconds - a.totalSeconds;
    return a.userName.localeCompare(b.userName);
  });
}

export function getTotalDedicatedSeconds(
  logs: TaskTimeLog[] | undefined,
  nowMs: number
): number {
  return (logs ?? []).reduce((sum, l) => sum + getSessionElapsedSeconds(l, nowMs), 0);
}

export function formatDurationHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe === 0) return '0m';
  if (safe < 60) return `${safe}s`;
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function hasUserRunningTimer(
  items: { timeLogs?: TaskTimeLog[] }[],
  userId: string
): boolean {
  if (!userId) return false;
  for (const item of items) {
    if ((item.timeLogs ?? []).some((log) => log.userId === userId && log.status === 'running')) {
      return true;
    }
  }
  return false;
}

