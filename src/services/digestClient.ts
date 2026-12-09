import { auth } from '../firebase/config';
import {
  compactItemsForDigest,
  type DailyDigestTriggerMode,
} from '../domain/dailyDigest';
import type { EmailProviderKind } from '../domain/smtpConfig';
import type {
  DailyDigestConfig,
  DailyDigestDeliveryStatus,
  Project,
  TaskList,
  Team,
  WorkItem,
} from '../types/pm';

export interface DigestProviderStatus {
  configured: boolean;
  provider: EmailProviderKind;
  senderHint: string | null;
  timezone: string;
}

export interface SendDigestApiResponse {
  ok: boolean;
  skipped?: boolean;
  alreadySent?: boolean;
  status: Exclude<DailyDigestDeliveryStatus, 'pendente'>;
  provider: EmailProviderKind;
  sentAt: string;
  reportDateISO: string;
  taskCount: number;
  subject: string;
  error: string | null;
}

export interface SyncScheduleEntryPayload {
  profileId: string;
  recipientUid?: string | null;
  recipientName: string;
  recipientEmail: string;
  enabled: boolean;
  sendTime: string;
  timezone: string;
  includeCompleted: boolean;
  includeNoDueDate: boolean;
  lastSentDate: string | null;
  lastSentAt: string | null;
  lastStatus: DailyDigestDeliveryStatus;
}

export interface SyncSchedulesApiResponse {
  ok: boolean;
  syncedCount: number;
  serverDispatchedUpdates: Array<
    Pick<
      DailyDigestConfig,
      | 'profileId'
      | 'lastSentDate'
      | 'lastSentAt'
      | 'lastStatus'
      | 'lastError'
      | 'lastTaskCount'
    >
  >;
}

async function getBearerToken(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export async function fetchDigestProviderStatus(): Promise<DigestProviderStatus> {
  const token = await getBearerToken();
  const res = await fetch('/api/digest/status', {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) {
    return {
      configured: false,
      provider: 'none',
      senderHint: null,
      timezone: 'America/Sao_Paulo',
    };
  }
  return (await res.json()) as DigestProviderStatus;
}

export async function sendDailyDigestViaApi(params: {
  tenantId: string;
  tenantName: string;
  profileId: string;
  recipientName: string;
  recipientEmail: string;
  triggerMode?: DailyDigestTriggerMode;
  includeCompleted: boolean;
  includeNoDueDate: boolean;
  timezone: string;
  items: WorkItem[];
  projectsById: Record<string, Project>;
  listsById: Record<string, TaskList>;
  teamsById: Record<string, Team>;
}): Promise<SendDigestApiResponse> {
  const token = await getBearerToken();
  if (!token) {
    return {
      ok: false,
      status: 'falha',
      provider: 'none',
      sentAt: new Date().toISOString(),
      reportDateISO: new Date().toISOString().slice(0, 10),
      taskCount: 0,
      subject: '',
      error: 'Usuário não autenticado para disparo de e-mail.',
    };
  }

  const compactItems = compactItemsForDigest(params.items);

  const res = await fetch('/api/digest/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      tenantId: params.tenantId,
      tenantName: params.tenantName,
      profileId: params.profileId,
      recipientName: params.recipientName,
      recipientEmail: params.recipientEmail,
      triggerMode: params.triggerMode ?? 'manual',
      includeCompleted: params.includeCompleted,
      includeNoDueDate: params.includeNoDueDate,
      timezone: params.timezone,
      appUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
      items: compactItems,
      projectsById: params.projectsById,
      listsById: params.listsById,
      teamsById: params.teamsById,
    }),
  });

  const data = (await res.json().catch(() => null)) as
    | (SendDigestApiResponse & { error?: string })
    | null;
  if (!res.ok || !data) {
    const fallbackError =
      res.status === 413
        ? 'O volume de tarefas excedeu o limite permitido pelo servidor (HTTP 413).'
        : `Falha HTTP ${res.status} ao enviar relatório por e-mail.`;
    return {
      ok: false,
      status: 'falha',
      provider: 'none',
      sentAt: new Date().toISOString(),
      reportDateISO: new Date().toISOString().slice(0, 10),
      taskCount: 0,
      subject: '',
      error: data?.error || fallbackError,
    };
  }
  return data;
}

export async function syncDailyDigestSchedulesViaApi(params: {
  tenantId: string;
  tenantName: string;
  schedules: SyncScheduleEntryPayload[];
  items: WorkItem[];
  projectsById: Record<string, Project>;
  listsById: Record<string, TaskList>;
  teamsById: Record<string, Team>;
}): Promise<SyncSchedulesApiResponse | null> {
  const token = await getBearerToken();
  if (!token) return null;

  const compactItems = compactItemsForDigest(params.items);

  try {
    const res = await fetch('/api/digest/schedule/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        tenantId: params.tenantId,
        tenantName: params.tenantName,
        appUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
        schedules: params.schedules,
        items: compactItems,
        projectsById: params.projectsById,
        listsById: params.listsById,
        teamsById: params.teamsById,
      }),
    });
    if (!res.ok) return null;
    return (await res.json()) as SyncSchedulesApiResponse;
  } catch {
    return null;
  }
}
