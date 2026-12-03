import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  buildUserDigestTasks,
  compactItemsForDigest,
  DEFAULT_DIGEST_SEND_TIME,
  DEFAULT_DIGEST_TIMEZONE,
  getNowInTimezone,
  isDigestScheduleDue,
  isValidSendTime,
  renderDailyDigestEmail,
  sanitizeHeaderText,
} from './src/domain/dailyDigest.ts';
import {
  formatGmailSmtpErrorMessage,
  resolveGmailSmtpConfiguration,
  type EmailProviderKind,
} from './src/domain/smtpConfig.ts';
import type {
  DailyDigestConfig,
  DailyDigestDeliveryStatus,
  Project,
  Role,
  TaskList,
  Team,
  WorkItem,
} from './src/types/pm.ts';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

interface StoredScheduleEntry {
  key: string; // `${tenantId}::${profileId}`
  tenantId: string;
  tenantName: string;
  profileId: string;
  recipientUid: string | null;
  recipientName: string;
  recipientEmail: string;
  enabled: boolean;
  sendTime: string;
  timezone: string;
  includeCompleted: boolean;
  includeNoDueDate: boolean;
  lastSentDate: string | null;
  lastAttemptDate: string | null;
  lastAttemptAt?: string | null;
  lastSentAt: string | null;
  lastStatus: DailyDigestDeliveryStatus;
  lastError: string | null;
  lastTaskCount: number;
  appUrl?: string;
  items: WorkItem[];
  projectsById: Record<string, Project>;
  listsById: Record<string, TaskList>;
  teamsById: Record<string, Team>;
  updatedAt: string;
  dirtyForClient?: boolean;
}

interface SendDigestRequestBody {
  tenantId?: unknown;
  tenantName?: unknown;
  profileId?: unknown;
  recipientName?: unknown;
  recipientEmail?: unknown;
  includeCompleted?: unknown;
  includeNoDueDate?: unknown;
  timezone?: unknown;
  appUrl?: unknown;
  items?: unknown;
  projectsById?: unknown;
  listsById?: unknown;
  teamsById?: unknown;
}

interface SyncScheduleItemInput {
  profileId?: unknown;
  recipientUid?: unknown;
  recipientName?: unknown;
  recipientEmail?: unknown;
  enabled?: unknown;
  sendTime?: unknown;
  timezone?: unknown;
  includeCompleted?: unknown;
  includeNoDueDate?: unknown;
  lastSentDate?: unknown;
  lastSentAt?: unknown;
  lastStatus?: unknown;
}

interface SyncSchedulesRequestBody {
  tenantId?: unknown;
  tenantName?: unknown;
  appUrl?: unknown;
  schedules?: unknown;
  items?: unknown;
  projectsById?: unknown;
  listsById?: unknown;
  teamsById?: unknown;
}

interface AuthenticatedCaller {
  uid: string;
  email: string;
  token: string;
  isSuperAdmin: boolean;
  role: Role;
}

const BOOTSTRAPPED_ADMIN_EMAIL = 'guilhermeacosta.pf@gmail.com';
const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(import.meta.dirname, '.data');
const SCHEDULE_STORE_PATH = path.join(DATA_DIR, 'digest-schedules.json');

function loadFirebaseConfig(): FirebaseAppletConfig {
  const raw = fs.readFileSync(
    path.resolve(import.meta.dirname, 'firebase-applet-config.json'),
    'utf8'
  );
  return JSON.parse(raw) as FirebaseAppletConfig;
}

const firebaseConfig = loadFirebaseConfig();
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const RETRY_COOLDOWN_MS = 15 * 60 * 1000;

function getProviderConfiguration() {
  return resolveGmailSmtpConfiguration(process.env);
}

function maskEmail(raw: string | null): string | null {
  if (!raw) return null;
  const match = raw.match(/([^<\s@]+)@([^\s>]+)/);
  if (!match) return '***';
  const local = match[1];
  const domain = match[2];
  const prefix = local.slice(0, 2);
  return `${prefix}***@${domain}`;
}

async function dispatchEmailViaProvider(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{
  sent: boolean;
  status: 'enviado' | 'falha' | 'sem_provedor';
  provider: EmailProviderKind;
  error: string | null;
  sentAt: string;
}> {
  const sentAt = new Date().toISOString();
  const cfg = getProviderConfiguration();
  const cleanTo = sanitizeHeaderText(params.to).toLowerCase();
  const cleanSubject = sanitizeHeaderText(params.subject).slice(0, 240);

  if (!cfg.configured || !cfg.fromAddress) {
    const missingHint = cfg.missingVars.length
      ? ` Variáveis ausentes: ${cfg.missingVars.join(', ')}.`
      : '';
    return {
      sent: false,
      status: 'sem_provedor',
      provider: 'none',
      error: `SMTP do Gmail não configurado no servidor. Defina SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS e EMAIL_FROM.${missingHint}`.slice(
        0,
        290
      ),
      sentAt,
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      requireTLS: cfg.requireTLS,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 20_000,
    });
    await transporter.sendMail({
      from: cfg.fromAddress,
      to: cleanTo,
      subject: cleanSubject,
      html: params.html,
      text: params.text,
    });
    return {
      sent: true,
      status: 'enviado',
      provider: 'smtp',
      error: null,
      sentAt,
    };
  } catch (err) {
    return {
      sent: false,
      status: 'falha',
      provider: 'smtp',
      error: formatGmailSmtpErrorMessage(err),
      sentAt,
    };
  }
}

async function authenticateCallerForTenant(
  req: Request,
  tenantId: string
): Promise<{ caller?: AuthenticatedCaller; status?: number; error?: string }> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { status: 401, error: 'Token de autenticação ausente.' };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { status: 401, error: 'Token de autenticação inválido.' };
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch {
    return { status: 401, error: 'Sessão expirada ou token inválido.' };
  }

  const email = (decoded.email ?? '').trim().toLowerCase();
  if (!email || decoded.email_verified !== true) {
    return { status: 403, error: 'E-mail verificado obrigatório.' };
  }

  if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return {
      caller: {
        uid: decoded.uid,
        email,
        token,
        isSuperAdmin: true,
        role: 'superadmin',
      },
    };
  }

  const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${dbId}/documents/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(
    decoded.uid
  )}`;

  try {
    const resp = await fetch(docUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!resp.ok) {
      return { status: 403, error: 'Membro ativo não encontrado neste tenant.' };
    }
    const json = (await resp.json()) as {
      fields?: {
        status?: { stringValue?: string };
        role?: { stringValue?: string };
      };
    };
    const memberStatus = json.fields?.status?.stringValue;
    const memberRole = json.fields?.role?.stringValue as Role | undefined;
    if (
      memberStatus !== 'ativo' ||
      !memberRole ||
      !['gestor', 'operador', 'assistente'].includes(memberRole)
    ) {
      return {
        status: 403,
        error: 'Seu perfil não tem permissão para disparar ou agendar relatórios neste tenant.',
      };
    }
    return {
      caller: {
        uid: decoded.uid,
        email,
        token,
        isSuperAdmin: false,
        role: memberRole,
      },
    };
  } catch {
    return { status: 403, error: 'Não foi possível validar sua permissão no tenant.' };
  }
}

function loadStoredSchedules(): Map<string, StoredScheduleEntry> {
  try {
    if (!fs.existsSync(SCHEDULE_STORE_PATH)) return new Map();
    const raw = fs.readFileSync(SCHEDULE_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoredScheduleEntry[];
    if (!Array.isArray(parsed)) return new Map();
    const map = new Map<string, StoredScheduleEntry>();
    for (const entry of parsed) {
      if (entry && typeof entry.key === 'string') {
        map.set(entry.key, entry);
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

function persistStoredSchedules(map: Map<string, StoredScheduleEntry>): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const tmpPath = `${SCHEDULE_STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(Array.from(map.values())), {
      encoding: 'utf8',
      mode: 0o600,
    });
    fs.renameSync(tmpPath, SCHEDULE_STORE_PATH);
  } catch (err) {
    console.warn('[MainProject][DigestScheduler] Falha ao gravar agendamentos:', err);
  }
}

const scheduleStore = loadStoredSchedules();
let schedulerRunning = false;

async function runScheduledDigestSweep(): Promise<void> {
  if (schedulerRunning) return;
  schedulerRunning = true;
  try {
    let changed = false;
    const now = new Date();
    for (const [key, entry] of scheduleStore.entries()) {
      const tzNow = getNowInTimezone(entry.timezone || DEFAULT_DIGEST_TIMEZONE, now);
      if (!entry.enabled || !EMAIL_REGEX.test(entry.recipientEmail)) continue;
      if (entry.lastSentDate === tzNow.dateISO) continue;
      if (entry.lastAttemptDate === tzNow.dateISO && entry.lastAttemptAt) {
        const lastAttemptMs = Date.parse(entry.lastAttemptAt);
        if (Number.isFinite(lastAttemptMs) && now.getTime() - lastAttemptMs < RETRY_COOLDOWN_MS) {
          continue;
        }
      }
      if (
        !isDigestScheduleDue({
          enabled: entry.enabled,
          sendTime: entry.sendTime,
          lastSentDate: entry.lastSentDate,
          currentDateISO: tzNow.dateISO,
          currentTimeHHMM: tzNow.timeHHMM,
        })
      ) {
        continue;
      }

      const tasks = buildUserDigestTasks({
        items: entry.items,
        userId: entry.profileId,
        projectsById: entry.projectsById,
        listsById: entry.listsById,
        teamsById: entry.teamsById,
        referenceDateISO: tzNow.dateISO,
        includeCompleted: entry.includeCompleted,
        includeNoDueDate: entry.includeNoDueDate,
      });

      const payload = renderDailyDigestEmail({
        tenantId: entry.tenantId,
        tenantName: entry.tenantName,
        profileId: entry.profileId,
        recipientName: entry.recipientName,
        recipientEmail: entry.recipientEmail,
        reportDateISO: tzNow.dateISO,
        tasks,
        appUrl: entry.appUrl,
      });

      const dispatch = await dispatchEmailViaProvider({
        to: payload.recipientEmail,
        subject: payload.subject,
        html: payload.htmlBody,
        text: payload.textBody,
      });

      const nextEntry: StoredScheduleEntry = {
        ...entry,
        lastAttemptDate: tzNow.dateISO,
        lastAttemptAt: dispatch.sentAt,
        lastSentDate: dispatch.sent ? tzNow.dateISO : entry.lastSentDate,
        lastSentAt: dispatch.sentAt,
        lastStatus: dispatch.status,
        lastError: dispatch.error,
        lastTaskCount: tasks.length,
        updatedAt: dispatch.sentAt,
        dirtyForClient: true,
      };
      scheduleStore.set(key, nextEntry);
      changed = true;
    }

    if (changed) {
      persistStoredSchedules(scheduleStore);
    }
  } finally {
    schedulerRunning = false;
  }
}

function sanitizeArray<T>(raw: unknown): T[] {
  return Array.isArray(raw) ? (raw as T[]) : [];
}

function sanitizeRecord<T>(raw: unknown): Record<string, T> {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, T>)
    : {};
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/digest/status', (req: Request, res: Response) => {
    const cfg = getProviderConfiguration();
    const hasBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
    res.json({
      ok: true,
      configured: cfg.configured,
      provider: cfg.provider,
      senderHint: hasBearer ? maskEmail(cfg.fromAddress) : null,
      timezone: DEFAULT_DIGEST_TIMEZONE,
    });
  });

  app.post('/api/digest/send', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as SendDigestRequestBody;
    const tenantId = typeof body.tenantId === 'string' ? body.tenantId.trim() : '';
    const tenantName = typeof body.tenantName === 'string' ? body.tenantName.trim() : 'MainProject';
    const profileId = typeof body.profileId === 'string' ? body.profileId.trim() : '';
    const recipientName =
      typeof body.recipientName === 'string' ? body.recipientName.trim() : 'Usuário';
    const recipientEmail =
      typeof body.recipientEmail === 'string' ? body.recipientEmail.trim().toLowerCase() : '';

    if (
      !ID_REGEX.test(tenantId) ||
      tenantId.length > 128 ||
      !ID_REGEX.test(profileId) ||
      profileId.length > 128 ||
      !EMAIL_REGEX.test(recipientEmail)
    ) {
      res.status(400).json({
        ok: false,
        error: 'Parâmetros inválidos para envio do relatório diário.',
      });
      return;
    }

    const authResult = await authenticateCallerForTenant(req, tenantId);
    if (!authResult.caller) {
      res.status(authResult.status ?? 401).json({
        ok: false,
        error: authResult.error ?? 'Não autorizado.',
      });
      return;
    }

    const canManageTeamDigests =
      authResult.caller.isSuperAdmin || authResult.caller.role === 'gestor';
    if (!canManageTeamDigests && recipientEmail !== authResult.caller.email) {
      res.status(403).json({
        ok: false,
        error: 'Você só pode disparar o relatório diário para o seu próprio e-mail.',
      });
      return;
    }

    const timezone =
      typeof body.timezone === 'string' && body.timezone.trim()
        ? body.timezone.trim().slice(0, 64)
        : DEFAULT_DIGEST_TIMEZONE;
    const tzNow = getNowInTimezone(timezone);

    const tasks = buildUserDigestTasks({
      items: compactItemsForDigest(sanitizeArray<WorkItem>(body.items)),
      userId: profileId,
      projectsById: sanitizeRecord<Project>(body.projectsById),
      listsById: sanitizeRecord<TaskList>(body.listsById),
      teamsById: sanitizeRecord<Team>(body.teamsById),
      referenceDateISO: tzNow.dateISO,
      includeCompleted: Boolean(body.includeCompleted),
      includeNoDueDate: body.includeNoDueDate !== false,
    });

    const payload = renderDailyDigestEmail({
      tenantId,
      tenantName: tenantName || 'MainProject',
      profileId,
      recipientName: recipientName || 'Usuário',
      recipientEmail,
      reportDateISO: tzNow.dateISO,
      tasks,
      appUrl: typeof body.appUrl === 'string' ? body.appUrl : undefined,
    });

    const dispatch = await dispatchEmailViaProvider({
      to: payload.recipientEmail,
      subject: payload.subject,
      html: payload.htmlBody,
      text: payload.textBody,
    });

    // Update cached lastSentDate so automatic background scheduler won't re-send on the same day
    const storeKey = `${tenantId}::${profileId}`;
    const existing = scheduleStore.get(storeKey);
    if (existing && dispatch.sent) {
      scheduleStore.set(storeKey, {
        ...existing,
        lastSentDate: tzNow.dateISO,
        lastAttemptDate: tzNow.dateISO,
        lastAttemptAt: dispatch.sentAt,
        lastSentAt: dispatch.sentAt,
        lastStatus: dispatch.status,
        lastError: null,
        lastTaskCount: tasks.length,
        dirtyForClient: false,
      });
      persistStoredSchedules(scheduleStore);
    }

    res.json({
      ok: dispatch.sent,
      status: dispatch.status,
      provider: dispatch.provider,
      sentAt: dispatch.sentAt,
      reportDateISO: tzNow.dateISO,
      taskCount: tasks.length,
      subject: payload.subject,
      error: dispatch.error,
    });
  });

  app.post('/api/digest/schedule/sync', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as SyncSchedulesRequestBody;
    const tenantId = typeof body.tenantId === 'string' ? body.tenantId.trim() : '';
    const tenantName = typeof body.tenantName === 'string' ? body.tenantName.trim() : 'MainProject';
    if (!ID_REGEX.test(tenantId) || tenantId.length > 128) {
      res.status(400).json({ ok: false, error: 'Tenant inválido.' });
      return;
    }

    const authResult = await authenticateCallerForTenant(req, tenantId);
    if (!authResult.caller) {
      res.status(authResult.status ?? 401).json({
        ok: false,
        error: authResult.error ?? 'Não autorizado.',
      });
      return;
    }

    const canManageTeamDigests =
      authResult.caller.isSuperAdmin || authResult.caller.role === 'gestor';
    const rawSchedules = sanitizeArray<SyncScheduleItemInput>(body.schedules);
    const items = compactItemsForDigest(sanitizeArray<WorkItem>(body.items));
    const projectsById = sanitizeRecord<Project>(body.projectsById);
    const listsById = sanitizeRecord<TaskList>(body.listsById);
    const teamsById = sanitizeRecord<Team>(body.teamsById);
    const appUrl = typeof body.appUrl === 'string' ? body.appUrl : undefined;

    const serverDispatchedUpdates: Array<
      Pick<
        DailyDigestConfig,
        'profileId' | 'lastSentDate' | 'lastSentAt' | 'lastStatus' | 'lastError' | 'lastTaskCount'
      >
    > = [];

    for (const s of rawSchedules) {
      const profileId = typeof s.profileId === 'string' ? s.profileId.trim() : '';
      const recipientEmail =
        typeof s.recipientEmail === 'string' ? s.recipientEmail.trim().toLowerCase() : '';
      if (!ID_REGEX.test(profileId) || profileId.length > 128 || !EMAIL_REGEX.test(recipientEmail)) {
        continue;
      }
      if (!canManageTeamDigests && recipientEmail !== authResult.caller.email) {
        continue;
      }

      const key = `${tenantId}::${profileId}`;
      const prev = scheduleStore.get(key);
      const clientLastSentDate = typeof s.lastSentDate === 'string' ? s.lastSentDate : null;

      // If background scheduler already dispatched today while client was away, preserve & report back
      if (prev?.dirtyForClient) {
        serverDispatchedUpdates.push({
          profileId,
          lastSentDate: prev.lastSentDate,
          lastSentAt: prev.lastSentAt,
          lastStatus: prev.lastStatus,
          lastError: prev.lastError,
          lastTaskCount: prev.lastTaskCount,
        });
      }

      const resolvedLastSentDate =
        prev?.lastSentDate && (!clientLastSentDate || prev.lastSentDate >= clientLastSentDate)
          ? prev.lastSentDate
          : clientLastSentDate;

      const sendTime =
        typeof s.sendTime === 'string' && isValidSendTime(s.sendTime)
          ? s.sendTime.trim()
          : DEFAULT_DIGEST_SEND_TIME;
      const timezone =
        typeof s.timezone === 'string' && s.timezone.trim()
          ? s.timezone.trim().slice(0, 64)
          : DEFAULT_DIGEST_TIMEZONE;
      const enabled = Boolean(s.enabled);
      const includeCompleted = Boolean(s.includeCompleted);
      const includeNoDueDate = s.includeNoDueDate !== false;

      const scheduleChanged =
        !prev ||
        prev.enabled !== enabled ||
        prev.sendTime !== sendTime ||
        prev.timezone !== timezone ||
        prev.includeCompleted !== includeCompleted ||
        prev.includeNoDueDate !== includeNoDueDate ||
        prev.recipientEmail !== recipientEmail;

      const shouldKeepAttempt =
        !scheduleChanged &&
        prev?.lastAttemptDate &&
        (resolvedLastSentDate === prev.lastAttemptDate || prev.lastStatus === 'falha' || prev.lastStatus === 'sem_provedor');

      scheduleStore.set(key, {
        key,
        tenantId,
        tenantName: tenantName || 'MainProject',
        profileId,
        recipientUid: typeof s.recipientUid === 'string' ? s.recipientUid : null,
        recipientName:
          typeof s.recipientName === 'string' && s.recipientName.trim()
            ? s.recipientName.trim().slice(0, 120)
            : 'Usuário',
        recipientEmail,
        enabled,
        sendTime,
        timezone,
        includeCompleted,
        includeNoDueDate,
        lastSentDate: resolvedLastSentDate,
        lastAttemptDate: shouldKeepAttempt ? prev!.lastAttemptDate : null,
        lastAttemptAt: shouldKeepAttempt ? prev!.lastAttemptAt ?? null : null,
        lastSentAt: prev?.lastSentAt ?? (typeof s.lastSentAt === 'string' ? s.lastSentAt : null),
        lastStatus: prev?.lastStatus ?? ((s.lastStatus as DailyDigestDeliveryStatus) || 'pendente'),
        lastError: prev?.lastError ?? null,
        lastTaskCount: prev?.lastTaskCount ?? 0,
        appUrl,
        items,
        projectsById,
        listsById,
        teamsById,
        updatedAt: new Date().toISOString(),
        dirtyForClient: false,
      });
    }

    persistStoredSchedules(scheduleStore);
    res.json({
      ok: true,
      syncedCount: rawSchedules.length,
      serverDispatchedUpdates,
    });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api/')) {
      next(err);
      return;
    }
    const status =
      typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      typeof (err as { status?: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    const type =
      typeof err === 'object' && err !== null && 'type' in err
        ? String((err as { type?: unknown }).type ?? '')
        : '';

    if (status === 413 || type === 'entity.too.large') {
      res.status(413).json({
        ok: false,
        error: 'O volume de dados enviado para o relatório excedeu o limite do servidor (413).',
      });
      return;
    }
    if (status === 400 || type === 'entity.parse.failed') {
      res.status(400).json({
        ok: false,
        error: 'Corpo JSON inválido na requisição.',
      });
      return;
    }
    res.status(status >= 400 && status < 600 ? status : 500).json({
      ok: false,
      error: 'Erro interno ao processar o serviço de e-mail.',
    });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  setInterval(() => {
    void runScheduledDigestSweep();
  }, 60_000);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[MainProject] Servidor ativo em http://0.0.0.0:${PORT}`);
  });
}

void startServer();
