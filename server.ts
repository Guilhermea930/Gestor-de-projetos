import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  buildAutomaticDigestLogId,
  buildDigestDispatchLockKey,
  buildUserDigestTasks,
  compactItemsForDigest,
  DEFAULT_DIGEST_SEND_TIME,
  DEFAULT_DIGEST_TIMEZONE,
  evaluateAutomaticDigestGuard,
  getNowInTimezone,
  isDigestScheduleDue,
  isValidDigestTriggerMode,
  isValidSendTime,
  renderDailyDigestEmail,
  sanitizeHeaderText,
  shouldReportServerDispatchToClient,
  type DailyDigestTriggerMode,
} from './src/domain/dailyDigest.ts';
import {
  formatGmailSmtpErrorMessage,
  resolveGmailSmtpConfiguration,
  type EmailProviderKind,
} from './src/domain/smtpConfig.ts';
import {
  clampArray,
  createSlidingWindowRateLimiter,
  isCorsOriginAllowed,
  parseAllowedOrigins,
  resolveSafeDigestAppUrl,
  sanitizeBoundedRecord,
} from './src/domain/serverSecurity.ts';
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
  triggerMode?: unknown;
  includeCompleted?: unknown;
  includeNoDueDate?: unknown;
  timezone?: unknown;
  appUrl?: unknown;
  items?: unknown;
  projectsById?: unknown;
  listsById?: unknown;
  teamsById?: unknown;
}

interface DispatchedLedgerEntry {
  key: string; // `${tenantId}::${profileId}`
  lastSentDate: string;
  lastSentAt: string;
  lastTaskCount: number;
  lastStatus: DailyDigestDeliveryStatus;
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
  profileId: string | null;
}

const BOOTSTRAPPED_ADMIN_EMAIL = 'guilhermeacosta.pf@gmail.com';
const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(import.meta.dirname, '.data');
const SCHEDULE_STORE_PATH = path.join(DATA_DIR, 'digest-schedules.json');
const DISPATCH_LEDGER_PATH = path.join(DATA_DIR, 'digest-dispatch-ledger.json');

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
const MAX_SCHEDULES_PER_SYNC = 50;
const MAX_ITEMS_PER_REQUEST = 1000;
const MAX_PROJECTS_PER_REQUEST = 200;
const MAX_LISTS_PER_REQUEST = 500;
const MAX_TEAMS_PER_REQUEST = 100;
const MAX_TOTAL_STORED_SCHEDULES = 1000;

const ALLOWED_ORIGINS = parseAllowedOrigins(process.env.ALLOWED_ORIGINS, process.env.APP_URL);
const statusRateLimiter = createSlidingWindowRateLimiter({
  windowMs: 60_000,
  maxRequests: 60,
});
const sendDigestRateLimiter = createSlidingWindowRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
});
const syncDigestRateLimiter = createSlidingWindowRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
});

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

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
    return {
      sent: false,
      status: 'sem_provedor',
      provider: 'none',
      error: 'Serviço de envio de e-mail não configurado no servidor. Solicite ao administrador a configuração SMTP.',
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
  if (!ID_REGEX.test(tenantId) || tenantId.length > 128) {
    return { status: 400, error: 'Identificador de organização inválido.' };
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { status: 401, error: 'Token de autenticação ausente.' };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 4096) {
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
        profileId: null,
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
        profileId?: { stringValue?: string };
      };
    };
    const memberStatus = json.fields?.status?.stringValue;
    const memberRole = json.fields?.role?.stringValue as Role | undefined;
    const rawProfileId = json.fields?.profileId?.stringValue?.trim() ?? null;
    const memberProfileId =
      rawProfileId && ID_REGEX.test(rawProfileId) && rawProfileId.length <= 128
        ? rawProfileId
        : null;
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
        profileId: memberProfileId,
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
    const errName = err instanceof Error ? err.name : 'UnknownError';
    console.warn(`[MainProject][DigestScheduler] Falha ao gravar agendamentos (${errName}).`);
  }
}

function loadDispatchLedger(): Map<string, DispatchedLedgerEntry> {
  try {
    if (!fs.existsSync(DISPATCH_LEDGER_PATH)) return new Map();
    const raw = fs.readFileSync(DISPATCH_LEDGER_PATH, 'utf8');
    const parsed = JSON.parse(raw) as DispatchedLedgerEntry[];
    if (!Array.isArray(parsed)) return new Map();
    const map = new Map<string, DispatchedLedgerEntry>();
    for (const entry of parsed) {
      if (
        entry &&
        typeof entry.key === 'string' &&
        typeof entry.lastSentDate === 'string' &&
        entry.lastSentDate.length === 10
      ) {
        map.set(entry.key, entry);
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

function persistDispatchLedger(map: Map<string, DispatchedLedgerEntry>): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const pruned = Array.from(map.values()).filter((e) => e.lastSentDate >= cutoff);
    const tmpPath = `${DISPATCH_LEDGER_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(pruned), {
      encoding: 'utf8',
      mode: 0o600,
    });
    fs.renameSync(tmpPath, DISPATCH_LEDGER_PATH);
  } catch (err) {
    const errName = err instanceof Error ? err.name : 'UnknownError';
    console.warn(`[MainProject][DigestScheduler] Falha ao gravar registro de envios (${errName}).`);
  }
}

const scheduleStore = loadStoredSchedules();
const dispatchLedger = loadDispatchLedger();
const inFlightAutoDispatches = new Set<string>();
let schedulerRunning = false;

function recordConfirmedDispatch(params: {
  storeKey: string;
  reportDateISO: string;
  sentAt: string;
  taskCount: number;
  status: DailyDigestDeliveryStatus;
  dirtyForClient: boolean;
}): void {
  const prevLedger = dispatchLedger.get(params.storeKey);
  if (!prevLedger || params.reportDateISO >= prevLedger.lastSentDate) {
    dispatchLedger.set(params.storeKey, {
      key: params.storeKey,
      lastSentDate: params.reportDateISO,
      lastSentAt: params.sentAt,
      lastTaskCount: params.taskCount,
      lastStatus: params.status,
    });
    persistDispatchLedger(dispatchLedger);
  }

  const existing = scheduleStore.get(params.storeKey);
  if (existing) {
    scheduleStore.set(params.storeKey, {
      ...existing,
      lastSentDate: params.reportDateISO,
      lastAttemptDate: params.reportDateISO,
      lastAttemptAt: params.sentAt,
      lastSentAt: params.sentAt,
      lastStatus: params.status,
      lastError: null,
      lastTaskCount: params.taskCount,
      updatedAt: params.sentAt,
      dirtyForClient: params.dirtyForClient,
    });
    persistStoredSchedules(scheduleStore);
  }
}

async function checkFirestoreDigestAlreadySent(params: {
  tenantId: string;
  profileId: string;
  reportDateISO: string;
  bearerToken: string;
}): Promise<{
  firestoreLastSentDate: string | null;
  firestoreLastStatus: DailyDigestDeliveryStatus | null;
  firestoreLastSentAt: string | null;
  firestoreLastTaskCount: number;
  firestoreAutoLogExists: boolean;
}> {
  const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
  const baseDocsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${dbId}/documents/tenants/${encodeURIComponent(params.tenantId)}`;
  const cfgUrl = `${baseDocsUrl}/digestConfigs/${encodeURIComponent(params.profileId)}`;
  const autoLogId = buildAutomaticDigestLogId(params.profileId, params.reportDateISO);
  const logUrl = `${baseDocsUrl}/digestLogs/${encodeURIComponent(autoLogId)}`;
  const headers = { Authorization: `Bearer ${params.bearerToken}` };

  try {
    const [cfgResp, logResp] = await Promise.all([
      fetch(cfgUrl, { headers }),
      fetch(logUrl, { headers }),
    ]);

    let firestoreLastSentDate: string | null = null;
    let firestoreLastStatus: DailyDigestDeliveryStatus | null = null;
    let firestoreLastSentAt: string | null = null;
    let firestoreLastTaskCount = 0;

    if (cfgResp.ok) {
      const cfgJson = (await cfgResp.json()) as {
        fields?: {
          lastSentDate?: { stringValue?: string };
          lastStatus?: { stringValue?: string };
          lastSentAt?: { stringValue?: string };
          lastTaskCount?: { integerValue?: string; doubleValue?: number };
        };
      };
      firestoreLastSentDate = cfgJson.fields?.lastSentDate?.stringValue ?? null;
      firestoreLastStatus =
        (cfgJson.fields?.lastStatus?.stringValue as DailyDigestDeliveryStatus | undefined) ?? null;
      firestoreLastSentAt = cfgJson.fields?.lastSentAt?.stringValue ?? null;
      const rawCount =
        cfgJson.fields?.lastTaskCount?.integerValue ?? cfgJson.fields?.lastTaskCount?.doubleValue;
      firestoreLastTaskCount = rawCount !== undefined ? Number(rawCount) || 0 : 0;
    }

    const firestoreAutoLogExists = logResp.ok;
    if (firestoreAutoLogExists && !firestoreLastSentAt) {
      const logJson = (await logResp.json().catch(() => null)) as {
        fields?: {
          sentAt?: { stringValue?: string };
          taskCount?: { integerValue?: string; doubleValue?: number };
        };
      } | null;
      firestoreLastSentAt = logJson?.fields?.sentAt?.stringValue ?? null;
      const rawLogCount =
        logJson?.fields?.taskCount?.integerValue ?? logJson?.fields?.taskCount?.doubleValue;
      if (rawLogCount !== undefined) {
        firestoreLastTaskCount = Number(rawLogCount) || 0;
      }
    }

    return {
      firestoreLastSentDate,
      firestoreLastStatus,
      firestoreLastSentAt,
      firestoreLastTaskCount,
      firestoreAutoLogExists,
    };
  } catch {
    return {
      firestoreLastSentDate: null,
      firestoreLastStatus: null,
      firestoreLastSentAt: null,
      firestoreLastTaskCount: 0,
      firestoreAutoLogExists: false,
    };
  }
}

async function runScheduledDigestSweep(): Promise<void> {
  if (schedulerRunning) return;
  schedulerRunning = true;
  try {
    let changed = false;
    const now = new Date();
    for (const [key, entry] of scheduleStore.entries()) {
      const tzNow = getNowInTimezone(entry.timezone || DEFAULT_DIGEST_TIMEZONE, now);
      if (!entry.enabled || !EMAIL_REGEX.test(entry.recipientEmail)) continue;

      const lockKey = buildDigestDispatchLockKey(entry.tenantId, entry.profileId, tzNow.dateISO);
      const ledgerEntry = dispatchLedger.get(key);
      const guard = evaluateAutomaticDigestGuard({
        triggerMode: 'automatico',
        reportDateISO: tzNow.dateISO,
        inFlight: inFlightAutoDispatches.has(lockKey),
        serverLastSentDate: entry.lastSentDate,
        ledgerLastSentDate: ledgerEntry?.lastSentDate ?? null,
      });
      if (!guard.allow) continue;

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

      inFlightAutoDispatches.add(lockKey);
      try {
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

        if (dispatch.sent) {
          dispatchLedger.set(key, {
            key,
            lastSentDate: tzNow.dateISO,
            lastSentAt: dispatch.sentAt,
            lastTaskCount: tasks.length,
            lastStatus: dispatch.status,
          });
          persistDispatchLedger(dispatchLedger);
          persistStoredSchedules(scheduleStore);
        }
      } finally {
        inFlightAutoDispatches.delete(lockKey);
      }
    }

    if (changed) {
      persistStoredSchedules(scheduleStore);
    }
  } finally {
    schedulerRunning = false;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (no X-Frame-Options to preserve embedded iframe preview)
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  // Explicit CORS policy on API routes (same-origin or explicit ALLOWED_ORIGINS allowlist; never '*')
  app.use('/api/', (req: Request, res: Response, next: NextFunction) => {
    const originHeader = req.headers.origin;
    const hostHeader = req.headers.host;
    if (originHeader) {
      if (!isCorsOriginAllowed(originHeader, hostHeader, ALLOWED_ORIGINS)) {
        res.status(403).json({
          ok: false,
          error: 'Origem não autorizada pela política de CORS.',
        });
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', originHeader);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use('/api/', express.json({ limit: '1mb' }));

  app.get('/api/digest/status', async (req: Request, res: Response) => {
    const limit = statusRateLimiter.consume(`status:${getClientIp(req)}`);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        error: 'Muitas requisições em curto período. Tente novamente em instantes.',
      });
      return;
    }

    const cfg = getProviderConfiguration();
    let verifiedUser = false;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      if (token && token.length <= 4096) {
        try {
          const decoded = await adminAuth.verifyIdToken(token);
          verifiedUser = Boolean(decoded.uid && decoded.email_verified === true);
        } catch {
          verifiedUser = false;
        }
      }
    }

    res.json({
      ok: true,
      configured: cfg.configured,
      provider: cfg.provider,
      senderHint: verifiedUser ? maskEmail(cfg.fromAddress) : null,
      timezone: DEFAULT_DIGEST_TIMEZONE,
    });
  });

  app.post('/api/digest/send', async (req: Request, res: Response) => {
    const ipLimit = sendDigestRateLimiter.consume(`send-ip:${getClientIp(req)}`);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        error: 'Limite de envios atingido temporariamente. Aguarde alguns segundos.',
      });
      return;
    }

    const body = (req.body ?? {}) as SendDigestRequestBody;
    const tenantId = typeof body.tenantId === 'string' ? body.tenantId.trim() : '';
    const tenantName =
      typeof body.tenantName === 'string'
        ? body.tenantName.trim().slice(0, 120)
        : 'MainProject';
    const profileId = typeof body.profileId === 'string' ? body.profileId.trim() : '';
    const recipientName =
      typeof body.recipientName === 'string'
        ? body.recipientName.trim().slice(0, 120)
        : 'Usuário';
    const recipientEmail =
      typeof body.recipientEmail === 'string' ? body.recipientEmail.trim().toLowerCase() : '';

    if (body.triggerMode !== undefined && !isValidDigestTriggerMode(body.triggerMode)) {
      res.status(400).json({
        ok: false,
        error: 'Modo de disparo inválido para o relatório diário.',
      });
      return;
    }
    const triggerMode: DailyDigestTriggerMode = isValidDigestTriggerMode(body.triggerMode)
      ? body.triggerMode
      : 'manual';

    if (
      !ID_REGEX.test(tenantId) ||
      tenantId.length > 128 ||
      !ID_REGEX.test(profileId) ||
      profileId.length > 128 ||
      recipientEmail.length > 200 ||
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

    const userLimit = sendDigestRateLimiter.consume(`send-uid:${authResult.caller.uid}`);
    if (!userLimit.allowed) {
      res.setHeader('Retry-After', String(userLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        error: 'Limite de disparos por usuário atingido temporariamente.',
      });
      return;
    }

    const canManageTeamDigests =
      authResult.caller.isSuperAdmin || authResult.caller.role === 'gestor';
    if (!canManageTeamDigests) {
      if (recipientEmail !== authResult.caller.email) {
        res.status(403).json({
          ok: false,
          error: 'Você só pode disparar o relatório diário para o seu próprio e-mail.',
        });
        return;
      }
      if (authResult.caller.profileId && profileId !== authResult.caller.profileId) {
        res.status(403).json({
          ok: false,
          error: 'Você só pode disparar o relatório diário para o seu próprio perfil.',
        });
        return;
      }
    }

    const timezone =
      typeof body.timezone === 'string' && body.timezone.trim()
        ? body.timezone.trim().slice(0, 64)
        : DEFAULT_DIGEST_TIMEZONE;
    const tzNow = getNowInTimezone(timezone);
    const storeKey = `${tenantId}::${profileId}`;
    const lockKey = buildDigestDispatchLockKey(tenantId, profileId, tzNow.dateISO);

    const buildSkippedResponse = (fallbackSentAt?: string | null, fallbackTaskCount?: number) => {
      const existingEntry = scheduleStore.get(storeKey);
      const ledgerEntry = dispatchLedger.get(storeKey);
      return {
        ok: true,
        skipped: true,
        alreadySent: true,
        status: 'enviado' as const,
        provider: getProviderConfiguration().provider,
        sentAt:
          fallbackSentAt ||
          ledgerEntry?.lastSentAt ||
          existingEntry?.lastSentAt ||
          new Date().toISOString(),
        reportDateISO: tzNow.dateISO,
        taskCount:
          fallbackTaskCount ??
          ledgerEntry?.lastTaskCount ??
          existingEntry?.lastTaskCount ??
          0,
        subject: '',
        error: null,
      };
    };

    if (triggerMode === 'automatico') {
      const preGuard = evaluateAutomaticDigestGuard({
        triggerMode,
        reportDateISO: tzNow.dateISO,
        inFlight: inFlightAutoDispatches.has(lockKey),
        serverLastSentDate: scheduleStore.get(storeKey)?.lastSentDate ?? null,
        ledgerLastSentDate: dispatchLedger.get(storeKey)?.lastSentDate ?? null,
      });
      if (!preGuard.allow) {
        res.json(buildSkippedResponse());
        return;
      }
      inFlightAutoDispatches.add(lockKey);
    }

    try {
      if (triggerMode === 'automatico') {
        const fsCheck = await checkFirestoreDigestAlreadySent({
          tenantId,
          profileId,
          reportDateISO: tzNow.dateISO,
          bearerToken: authResult.caller.token,
        });
        const fsGuard = evaluateAutomaticDigestGuard({
          triggerMode,
          reportDateISO: tzNow.dateISO,
          inFlight: false,
          serverLastSentDate: scheduleStore.get(storeKey)?.lastSentDate ?? null,
          ledgerLastSentDate: dispatchLedger.get(storeKey)?.lastSentDate ?? null,
          firestoreLastSentDate: fsCheck.firestoreLastSentDate,
          firestoreLastStatus: fsCheck.firestoreLastStatus,
          firestoreAutoLogExists: fsCheck.firestoreAutoLogExists,
        });
        if (!fsGuard.allow) {
          recordConfirmedDispatch({
            storeKey,
            reportDateISO: tzNow.dateISO,
            sentAt: fsCheck.firestoreLastSentAt || new Date().toISOString(),
            taskCount: fsCheck.firestoreLastTaskCount,
            status: 'enviado',
            dirtyForClient: false,
          });
          res.json(buildSkippedResponse(fsCheck.firestoreLastSentAt, fsCheck.firestoreLastTaskCount));
          return;
        }
      }

      const safeAppUrl = resolveSafeDigestAppUrl(
        body.appUrl,
        process.env.APP_URL,
        ALLOWED_ORIGINS
      );

      const tasks = buildUserDigestTasks({
        items: compactItemsForDigest(clampArray<WorkItem>(body.items, MAX_ITEMS_PER_REQUEST)),
        userId: profileId,
        projectsById: sanitizeBoundedRecord<Project>(body.projectsById, MAX_PROJECTS_PER_REQUEST),
        listsById: sanitizeBoundedRecord<TaskList>(body.listsById, MAX_LISTS_PER_REQUEST),
        teamsById: sanitizeBoundedRecord<Team>(body.teamsById, MAX_TEAMS_PER_REQUEST),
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
        appUrl: safeAppUrl,
      });

      const dispatch = await dispatchEmailViaProvider({
        to: payload.recipientEmail,
        subject: payload.subject,
        html: payload.htmlBody,
        text: payload.textBody,
      });

      // Always record successful dispatches in ledger + scheduleStore so automatic scheduler won't re-send today
      if (dispatch.sent) {
        recordConfirmedDispatch({
          storeKey,
          reportDateISO: tzNow.dateISO,
          sentAt: dispatch.sentAt,
          taskCount: tasks.length,
          status: dispatch.status,
          dirtyForClient: false,
        });
      }

      res.json({
        ok: dispatch.sent,
        skipped: false,
        alreadySent: false,
        status: dispatch.status,
        provider: dispatch.provider,
        sentAt: dispatch.sentAt,
        reportDateISO: tzNow.dateISO,
        taskCount: tasks.length,
        subject: payload.subject,
        error: dispatch.error,
      });
    } finally {
      if (triggerMode === 'automatico') {
        inFlightAutoDispatches.delete(lockKey);
      }
    }
  });

  app.post('/api/digest/schedule/sync', async (req: Request, res: Response) => {
    const ipLimit = syncDigestRateLimiter.consume(`sync-ip:${getClientIp(req)}`);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        error: 'Muitas sincronizações em curto período. Aguarde alguns segundos.',
      });
      return;
    }

    const body = (req.body ?? {}) as SyncSchedulesRequestBody;
    const tenantId = typeof body.tenantId === 'string' ? body.tenantId.trim() : '';
    const tenantName =
      typeof body.tenantName === 'string'
        ? body.tenantName.trim().slice(0, 120)
        : 'MainProject';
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

    const userLimit = syncDigestRateLimiter.consume(`sync-uid:${authResult.caller.uid}`);
    if (!userLimit.allowed) {
      res.setHeader('Retry-After', String(userLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        error: 'Limite de sincronizações por usuário atingido temporariamente.',
      });
      return;
    }

    const canManageTeamDigests =
      authResult.caller.isSuperAdmin || authResult.caller.role === 'gestor';
    const rawSchedules = clampArray<SyncScheduleItemInput>(
      body.schedules,
      MAX_SCHEDULES_PER_SYNC
    );
    const items = compactItemsForDigest(clampArray<WorkItem>(body.items, MAX_ITEMS_PER_REQUEST));
    const projectsById = sanitizeBoundedRecord<Project>(body.projectsById, MAX_PROJECTS_PER_REQUEST);
    const listsById = sanitizeBoundedRecord<TaskList>(body.listsById, MAX_LISTS_PER_REQUEST);
    const teamsById = sanitizeBoundedRecord<Team>(body.teamsById, MAX_TEAMS_PER_REQUEST);
    const appUrl = resolveSafeDigestAppUrl(
      body.appUrl,
      process.env.APP_URL,
      ALLOWED_ORIGINS
    );

    const serverDispatchedUpdates: Array<
      Pick<
        DailyDigestConfig,
        'profileId' | 'lastSentDate' | 'lastSentAt' | 'lastStatus' | 'lastError' | 'lastTaskCount'
      >
    > = [];
    let ledgerChanged = false;
    let syncedCount = 0;

    for (const s of rawSchedules) {
      const profileId = typeof s.profileId === 'string' ? s.profileId.trim() : '';
      const recipientEmail =
        typeof s.recipientEmail === 'string' ? s.recipientEmail.trim().toLowerCase() : '';
      if (
        !ID_REGEX.test(profileId) ||
        profileId.length > 128 ||
        recipientEmail.length > 200 ||
        !EMAIL_REGEX.test(recipientEmail)
      ) {
        continue;
      }
      if (!canManageTeamDigests) {
        if (recipientEmail !== authResult.caller.email) {
          continue;
        }
        if (authResult.caller.profileId && profileId !== authResult.caller.profileId) {
          continue;
        }
      }

      const key = `${tenantId}::${profileId}`;
      if (!scheduleStore.has(key) && scheduleStore.size >= MAX_TOTAL_STORED_SCHEDULES) {
        break;
      }
      syncedCount += 1;
      const prev = scheduleStore.get(key);
      const ledgerEntry = dispatchLedger.get(key);
      const rawClientLastSentDate = typeof s.lastSentDate === 'string' ? s.lastSentDate : null;
      const clientStatus = (s.lastStatus as DailyDigestDeliveryStatus) || 'pendente';
      // Only treat clientLastSentDate as confirmed sent when status is not a transient in-flight claim
      const confirmedClientLastSentDate =
        rawClientLastSentDate && clientStatus !== 'pendente' ? rawClientLastSentDate : null;

      const effectiveServerLastSentDate =
        prev?.lastSentDate && ledgerEntry?.lastSentDate
          ? prev.lastSentDate >= ledgerEntry.lastSentDate
            ? prev.lastSentDate
            : ledgerEntry.lastSentDate
          : prev?.lastSentDate || ledgerEntry?.lastSentDate || null;

      // Report back whenever server has an unsynced dispatch OR a newer confirmed lastSentDate than client
      if (
        shouldReportServerDispatchToClient({
          serverDirtyForClient: prev?.dirtyForClient,
          serverLastSentDate: effectiveServerLastSentDate,
          clientLastSentDate: confirmedClientLastSentDate,
        })
      ) {
        const useLedger =
          ledgerEntry &&
          (!prev?.lastSentDate || ledgerEntry.lastSentDate > prev.lastSentDate);
        serverDispatchedUpdates.push({
          profileId,
          lastSentDate: effectiveServerLastSentDate,
          lastSentAt: useLedger ? ledgerEntry.lastSentAt : prev?.lastSentAt ?? ledgerEntry?.lastSentAt ?? null,
          lastStatus: useLedger ? ledgerEntry.lastStatus : prev?.lastStatus ?? ledgerEntry?.lastStatus ?? 'enviado',
          lastError: useLedger ? null : prev?.lastError ?? null,
          lastTaskCount: useLedger ? ledgerEntry.lastTaskCount : prev?.lastTaskCount ?? ledgerEntry?.lastTaskCount ?? 0,
        });
      }

      const resolvedLastSentDate =
        effectiveServerLastSentDate &&
        (!confirmedClientLastSentDate || effectiveServerLastSentDate >= confirmedClientLastSentDate)
          ? effectiveServerLastSentDate
          : confirmedClientLastSentDate;

      if (
        confirmedClientLastSentDate &&
        clientStatus === 'enviado' &&
        (!ledgerEntry || confirmedClientLastSentDate > ledgerEntry.lastSentDate)
      ) {
        dispatchLedger.set(key, {
          key,
          lastSentDate: confirmedClientLastSentDate,
          lastSentAt: typeof s.lastSentAt === 'string' ? s.lastSentAt : new Date().toISOString(),
          lastTaskCount: prev?.lastTaskCount ?? 0,
          lastStatus: 'enviado',
        });
        ledgerChanged = true;
      }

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
        (resolvedLastSentDate === prev.lastAttemptDate ||
          prev.lastStatus === 'falha' ||
          prev.lastStatus === 'sem_provedor');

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
        lastSentAt:
          prev?.lastSentAt ??
          ledgerEntry?.lastSentAt ??
          (typeof s.lastSentAt === 'string' ? s.lastSentAt : null),
        lastStatus: prev?.lastStatus ?? ledgerEntry?.lastStatus ?? clientStatus,
        lastError: prev?.lastError ?? null,
        lastTaskCount: prev?.lastTaskCount ?? ledgerEntry?.lastTaskCount ?? 0,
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
    if (ledgerChanged) {
      persistDispatchLedger(dispatchLedger);
    }
    res.json({
      ok: true,
      syncedCount,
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
