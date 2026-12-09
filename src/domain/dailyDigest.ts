import type {
  DailyDigestConfig,
  ItemStatus,
  ItemType,
  Priority,
  Project,
  TaskList,
  Team,
  WorkItem,
} from '../types/pm';

export type DigestDueUrgency = 'overdue' | 'today' | 'soon' | 'normal' | 'none';

export interface DigestTaskRow {
  itemId: string;
  itemType: ItemType;
  taskName: string;
  projectId: string;
  projectName: string;
  listName: string;
  teamName: string;
  dueDate: string | null;
  dueDateFormatted: string;
  dueUrgency: DigestDueUrgency;
  dueUrgencyLabel: string;
  status: ItemStatus;
  statusLabel: string;
  priority: Priority;
  priorityLabel: string;
  completed: boolean;
}

export interface DailyDigestSummary {
  total: number;
  overdue: number;
  dueToday: number;
  dueNext7Days: number;
  noDueDate: number;
}

export interface DailyDigestPayload {
  tenantId: string;
  tenantName: string;
  profileId: string;
  recipientName: string;
  recipientEmail: string;
  reportDateISO: string;
  subject: string;
  summary: DailyDigestSummary;
  tasks: DigestTaskRow[];
  htmlBody: string;
  textBody: string;
}

export const DEFAULT_DIGEST_TIMEZONE = 'America/Sao_Paulo';
export const DEFAULT_DIGEST_SEND_TIME = '08:00';

const ITEM_TYPE_LABELS: Record<ItemType, string> = {
  etapa: 'Etapa',
  tarefa: 'Tarefa',
  marco: 'Marco',
};

const STATUS_LABELS: Record<ItemStatus, string> = {
  pendente: 'Pendente',
  em_andamento: 'Em andamento',
  revisao: 'Em revisão',
  concluido: 'Concluído',
  encerrado: 'Encerrado',
};

const PRIORITY_LABELS: Record<Priority, string> = {
  baixa: 'Baixa',
  normal: 'Normal',
  alta: 'Alta',
  urgente: 'Urgente',
};

const PRIORITY_WEIGHT: Record<Priority, number> = {
  urgente: 0,
  alta: 1,
  normal: 2,
  baixa: 3,
};

export function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHeaderText(raw: string): string {
  return String(raw ?? '').replace(/[\r\n]+/g, ' ').trim();
}

export function formatDateBR(isoDate: string | null | undefined): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'Sem data';
  const [yyyy, mm, dd] = isoDate.split('-');
  return `${dd}/${mm}/${yyyy}`;
}

function parseIsoDateUtcMs(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function isValidSendTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim());
}

export function getNowInTimezone(
  timezone = DEFAULT_DIGEST_TIMEZONE,
  now = new Date()
): { dateISO: string; timeHHMM: string } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || DEFAULT_DIGEST_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const byType: Record<string, string> = {};
    for (const p of parts) {
      byType[p.type] = p.value;
    }
    const yyyy = byType.year ?? now.toISOString().slice(0, 4);
    const mm = byType.month ?? now.toISOString().slice(5, 7);
    const dd = byType.day ?? now.toISOString().slice(8, 10);
    const rawHour = byType.hour ?? '00';
    const hh = rawHour === '24' ? '00' : rawHour;
    const min = byType.minute ?? '00';
    return {
      dateISO: `${yyyy}-${mm}-${dd}`,
      timeHHMM: `${hh}:${min}`,
    };
  } catch {
    return {
      dateISO: now.toISOString().slice(0, 10),
      timeHHMM: now.toISOString().slice(11, 16),
    };
  }
}

export function isDigestScheduleDue(params: {
  enabled: boolean;
  sendTime: string;
  lastSentDate: string | null;
  currentDateISO: string;
  currentTimeHHMM: string;
}): boolean {
  if (!params.enabled) return false;
  if (!isValidSendTime(params.sendTime)) return false;
  if (params.lastSentDate === params.currentDateISO) return false;
  return params.currentTimeHHMM >= params.sendTime;
}

export function evaluateDigestDueUrgency(
  dueDate: string | null,
  completed: boolean,
  referenceDateISO: string
): { urgency: DigestDueUrgency; label: string } {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return { urgency: 'none', label: 'Sem data' };
  }
  if (completed) {
    return { urgency: 'normal', label: 'Concluída' };
  }
  const diffDays = Math.round(
    (parseIsoDateUtcMs(dueDate) - parseIsoDateUtcMs(referenceDateISO)) /
      (1000 * 60 * 60 * 24)
  );
  if (diffDays < 0) {
    const absDays = Math.abs(diffDays);
    return {
      urgency: 'overdue',
      label: absDays === 1 ? 'Vencida há 1 dia' : `Vencida há ${absDays} dias`,
    };
  }
  if (diffDays === 0) {
    return { urgency: 'today', label: 'Vence hoje' };
  }
  if (diffDays <= 7) {
    return {
      urgency: 'soon',
      label: diffDays === 1 ? 'Vence em 1 dia' : `Vence em ${diffDays} dias`,
    };
  }
  return { urgency: 'normal', label: 'No prazo' };
}

export function createDefaultDigestConfig(params: {
  tenantId: string;
  profileId: string;
  recipientUid?: string | null;
  recipientName: string;
}): DailyDigestConfig {
  return {
    id: params.profileId,
    tenantId: params.tenantId,
    profileId: params.profileId,
    recipientUid: params.recipientUid ?? null,
    recipientName: params.recipientName,
    enabled: false,
    sendTime: DEFAULT_DIGEST_SEND_TIME,
    timezone: DEFAULT_DIGEST_TIMEZONE,
    includeCompleted: false,
    includeNoDueDate: true,
    lastSentDate: null,
    lastSentAt: null,
    lastStatus: 'pendente',
    lastError: null,
    lastTaskCount: 0,
  };
}

export function buildUserDigestTasks(params: {
  items: WorkItem[];
  userId: string;
  projectsById: Record<string, Project>;
  listsById: Record<string, TaskList>;
  teamsById?: Record<string, Team>;
  referenceDateISO: string;
  includeCompleted?: boolean;
  includeNoDueDate?: boolean;
}): DigestTaskRow[] {
  const includeCompleted = Boolean(params.includeCompleted);
  const includeNoDueDate = params.includeNoDueDate !== false;
  const teamsById = params.teamsById ?? {};

  const rows: DigestTaskRow[] = [];

  for (const item of params.items) {
    if (item.assigneeId !== params.userId) continue;
    if (item.status === 'encerrado') continue;

    const isDone = item.completed || item.status === 'concluido';
    if (!includeCompleted && isDone) continue;
    if (!includeNoDueDate && !item.dueDate) continue;

    const project = params.projectsById[item.projectId];
    if (!project) continue;
    const list = params.listsById[item.listId];
    const team = teamsById[project.teamId];

    const dueEval = evaluateDigestDueUrgency(
      item.dueDate,
      isDone,
      params.referenceDateISO
    );

    rows.push({
      itemId: item.id,
      itemType: item.itemType,
      taskName: item.name,
      projectId: project.id,
      projectName: project.name,
      listName: list?.name ?? 'Cronograma',
      teamName: team?.name ?? '',
      dueDate: item.dueDate ?? null,
      dueDateFormatted: formatDateBR(item.dueDate),
      dueUrgency: dueEval.urgency,
      dueUrgencyLabel: dueEval.label,
      status: item.status,
      statusLabel: STATUS_LABELS[item.status] ?? item.status,
      priority: item.priority,
      priorityLabel: PRIORITY_LABELS[item.priority] ?? item.priority,
      completed: isDone,
    });
  }

  rows.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.dueDate && b.dueDate) {
      const cmp = a.dueDate.localeCompare(b.dueDate);
      if (cmp !== 0) return cmp;
    } else if (a.dueDate && !b.dueDate) {
      return -1;
    } else if (!a.dueDate && b.dueDate) {
      return 1;
    }
    const prioDiff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
    if (prioDiff !== 0) return prioDiff;
    return a.taskName.localeCompare(b.taskName, 'pt-BR');
  });

  return rows;
}

export function summarizeDigestTasks(tasks: DigestTaskRow[]): DailyDigestSummary {
  let overdue = 0;
  let dueToday = 0;
  let dueNext7Days = 0;
  let noDueDate = 0;

  for (const t of tasks) {
    if (t.dueUrgency === 'overdue') overdue += 1;
    else if (t.dueUrgency === 'today') dueToday += 1;
    else if (t.dueUrgency === 'soon') dueNext7Days += 1;
    else if (t.dueUrgency === 'none') noDueDate += 1;
  }

  return {
    total: tasks.length,
    overdue,
    dueToday,
    dueNext7Days,
    noDueDate,
  };
}

function getUrgencyBadgeStyle(urgency: DigestDueUrgency): string {
  if (urgency === 'overdue') {
    return 'background:#FEF2F2;color:#B91C1C;border:1px solid #FECACA;';
  }
  if (urgency === 'today') {
    return 'background:#FFFBEB;color:#B45309;border:1px solid #FDE68A;';
  }
  if (urgency === 'soon') {
    return 'background:#EFF6FF;color:#1D4ED8;border:1px solid #BFDBFE;';
  }
  return 'background:#F3F4F6;color:#374151;border:1px solid #D1D5DB;';
}

function sanitizeSafeHttpUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    return null;
  }
  return null;
}

export function renderDailyDigestEmail(params: {
  tenantId: string;
  tenantName: string;
  profileId: string;
  recipientName: string;
  recipientEmail: string;
  reportDateISO: string;
  tasks: DigestTaskRow[];
  appUrl?: string;
}): DailyDigestPayload {
  const summary = summarizeDigestTasks(params.tasks);
  const dateBR = formatDateBR(params.reportDateISO);
  const cleanRecipientName = sanitizeHeaderText(params.recipientName || 'Usuário');
  const cleanTenantName = sanitizeHeaderText(params.tenantName || 'MainProject');
  const subject =
    summary.total > 0
      ? `[${cleanTenantName}] Relatório diário (${dateBR}) — ${summary.total} tarefa(s) encaminhada(s)`
      : `[${cleanTenantName}] Relatório diário (${dateBR}) — Nenhuma tarefa pendente`;

  const safeAppUrl = sanitizeSafeHttpUrl(params.appUrl);

  const tableRowsHtml =
    params.tasks.length === 0
      ? `<tr>
          <td colspan="3" style="padding:20px;text-align:center;color:#6B7280;font-size:13px;border-top:1px solid #E5E7EB;">
            Nenhuma tarefa ativa encaminhada para você hoje.
          </td>
        </tr>`
      : params.tasks
          .map((t) => {
            const typeLabel = ITEM_TYPE_LABELS[t.itemType] ?? 'Tarefa';
            const badgeStyle = getUrgencyBadgeStyle(t.dueUrgency);
            return `<tr>
              <td style="padding:10px 12px;border-top:1px solid #E5E7EB;vertical-align:top;">
                <div style="font-size:10px;font-family:monospace;text-transform:uppercase;color:#6B7280;margin-bottom:2px;">
                  ${escapeHtml(typeLabel)} · ${escapeHtml(t.statusLabel)} · Prioridade ${escapeHtml(t.priorityLabel)}
                </div>
                <div style="font-size:13px;font-weight:600;color:#111827;">
                  ${escapeHtml(t.taskName)}
                </div>
              </td>
              <td style="padding:10px 12px;border-top:1px solid #E5E7EB;vertical-align:top;">
                <div style="font-size:13px;font-weight:500;color:#1F2937;">
                  ${escapeHtml(t.projectName)}
                </div>
                <div style="font-size:11px;color:#6B7280;">
                  ${escapeHtml(t.teamName ? `${t.teamName} · ${t.listName}` : t.listName)}
                </div>
              </td>
              <td style="padding:10px 12px;border-top:1px solid #E5E7EB;vertical-align:top;text-align:right;white-space:nowrap;">
                <div style="font-size:12px;font-family:monospace;font-weight:600;color:#111827;">
                  ${escapeHtml(t.dueDateFormatted)}
                </div>
                <span style="display:inline-block;margin-top:4px;padding:2px 6px;font-size:10px;font-weight:600;border-radius:2px;${badgeStyle}">
                  ${escapeHtml(t.dueUrgencyLabel)}
                </span>
              </td>
            </tr>`;
          })
          .join('\n');

  const ctaHtml = safeAppUrl
    ? `<div style="margin-top:20px;">
        <a href="${escapeHtml(safeAppUrl)}" style="display:inline-block;padding:9px 16px;background:#18191C;color:#FFFFFF;text-decoration:none;font-size:12px;font-weight:600;border-radius:2px;">
          Abrir MainProject
        </a>
      </div>`
    : '';

  const htmlBody = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#F3F4F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="680" cellspacing="0" cellpadding="0" style="max-width:680px;width:100%;background:#FFFFFF;border:1px solid #D1D5DB;border-radius:2px;overflow:hidden;">
          <tr>
            <td style="background:#18191C;color:#FFFFFF;padding:16px 20px;">
              <div style="font-size:11px;font-family:monospace;letter-spacing:0.06em;text-transform:uppercase;color:#9CA3AF;">
                MainProject · ${escapeHtml(cleanTenantName)}
              </div>
              <div style="font-size:17px;font-weight:600;margin-top:4px;">
                Relatório Diário de Tarefas — ${escapeHtml(dateBR)}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:20px;">
              <p style="margin:0 0 14px 0;font-size:13px;color:#374151;line-height:1.5;">
                Olá, <strong>${escapeHtml(cleanRecipientName)}</strong>. Segue o resumo diário das atividades encaminhadas para você em <strong>${escapeHtml(cleanTenantName)}</strong>:
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:16px;border:1px solid #E5E7EB;background:#F9FAFB;border-radius:2px;">
                <tr>
                  <td style="padding:10px 12px;border-right:1px solid #E5E7EB;">
                    <div style="font-size:10px;text-transform:uppercase;color:#6B7280;">Total</div>
                    <div style="font-size:18px;font-weight:700;color:#111827;">${summary.total}</div>
                  </td>
                  <td style="padding:10px 12px;border-right:1px solid #E5E7EB;">
                    <div style="font-size:10px;text-transform:uppercase;color:#B91C1C;">Vencidas</div>
                    <div style="font-size:18px;font-weight:700;color:#B91C1C;">${summary.overdue}</div>
                  </td>
                  <td style="padding:10px 12px;border-right:1px solid #E5E7EB;">
                    <div style="font-size:10px;text-transform:uppercase;color:#B45309;">Vence hoje</div>
                    <div style="font-size:18px;font-weight:700;color:#B45309;">${summary.dueToday}</div>
                  </td>
                  <td style="padding:10px 12px;">
                    <div style="font-size:10px;text-transform:uppercase;color:#1D4ED8;">Próx. 7 dias</div>
                    <div style="font-size:18px;font-weight:700;color:#1D4ED8;">${summary.dueNext7Days}</div>
                  </td>
                </tr>
              </table>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #D1D5DB;border-radius:2px;border-collapse:collapse;">
                <thead>
                  <tr style="background:#F3F4F6;text-align:left;">
                    <th style="padding:9px 12px;font-size:11px;font-weight:600;color:#4B5563;">Tarefa</th>
                    <th style="padding:9px 12px;font-size:11px;font-weight:600;color:#4B5563;">Projeto</th>
                    <th style="padding:9px 12px;font-size:11px;font-weight:600;color:#4B5563;text-align:right;">Vencimento</th>
                  </tr>
                </thead>
                <tbody>
                  ${tableRowsHtml}
                </tbody>
              </table>

              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:12px 20px;background:#F9FAFB;border-top:1px solid #E5E7EB;font-size:11px;color:#6B7280;">
              Envio diário automático configurado no MainProject. Para ajustar horário ou preferências, acesse Tarefas &rarr; Relatório diário.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines: string[] = [
    `MainProject (${cleanTenantName}) — Relatório Diário de Tarefas (${dateBR})`,
    `Destinatário: ${cleanRecipientName}`,
    `Resumo: ${summary.total} tarefa(s) | Vencidas: ${summary.overdue} | Vence hoje: ${summary.dueToday} | Próximos 7 dias: ${summary.dueNext7Days}`,
    '',
  ];

  if (params.tasks.length === 0) {
    textLines.push('Nenhuma tarefa ativa encaminhada para você hoje.');
  } else {
    params.tasks.forEach((t, idx) => {
      textLines.push(
        `${idx + 1}. Tarefa: ${t.taskName} | Projeto: ${t.projectName} | Vencimento: ${t.dueDateFormatted} (${t.dueUrgencyLabel})`
      );
    });
  }

  if (safeAppUrl) {
    textLines.push('', `Acessar plataforma: ${safeAppUrl}`);
  }

  return {
    tenantId: params.tenantId,
    tenantName: cleanTenantName,
    profileId: params.profileId,
    recipientName: cleanRecipientName,
    recipientEmail: params.recipientEmail.trim().toLowerCase(),
    reportDateISO: params.reportDateISO,
    subject,
    summary,
    tasks: params.tasks,
    htmlBody,
    textBody: textLines.join('\n'),
  };
}

export function compactItemsForDigest(items: WorkItem[]): WorkItem[] {
  return items.map((item) => ({
    id: item.id,
    tenantId: item.tenantId,
    listId: item.listId,
    projectId: item.projectId,
    parentId: item.parentId ?? null,
    itemType: item.itemType,
    name: item.name,
    startDate: item.startDate ?? null,
    dueDate: item.dueDate ?? null,
    assigneeId: item.assigneeId ?? null,
    description: '',
    checklist: [],
    priority: item.priority,
    status: item.status,
    completed: Boolean(item.completed),
    attachments: [],
    history: [],
    order: typeof item.order === 'number' ? item.order : 0,
    blockedByIds: Array.isArray(item.blockedByIds) ? item.blockedByIds : [],
  }));
}

export type DailyDigestTriggerMode = 'manual' | 'automatico';

export const DIGEST_CLAIM_TTL_MS = 2 * 60 * 1000;
export const DIGEST_RETRY_COOLDOWN_MS = 15 * 60 * 1000;

export function isValidDigestTriggerMode(value: unknown): value is DailyDigestTriggerMode {
  return value === 'manual' || value === 'automatico';
}

export function buildDigestDispatchLockKey(
  tenantId: string,
  profileId: string,
  reportDateISO: string
): string {
  return `${tenantId.trim()}::${profileId.trim()}::${reportDateISO.trim()}`;
}

export function buildAutomaticDigestLogId(profileId: string, reportDateISO: string): string {
  const safeDate = reportDateISO.replace(/[^0-9]/g, '').slice(0, 8) || '00000000';
  const safeProfile =
    profileId
      .trim()
      .replace(/[^a-zA-Z0-9_\-]/g, '_')
      .slice(0, 100) || 'user';
  return `dlog-auto-${safeProfile}-${safeDate}`.slice(0, 128);
}

export type AutomaticDigestGuardReason =
  | 'manual_override'
  | 'allowed'
  | 'in_flight'
  | 'already_sent_server'
  | 'already_sent_ledger'
  | 'already_sent_firestore'
  | 'already_logged_firestore';

export function evaluateAutomaticDigestGuard(params: {
  triggerMode: DailyDigestTriggerMode;
  reportDateISO: string;
  inFlight: boolean;
  serverLastSentDate?: string | null;
  ledgerLastSentDate?: string | null;
  firestoreLastSentDate?: string | null;
  firestoreLastStatus?: string | null;
  firestoreAutoLogExists?: boolean;
}): { allow: boolean; reason: AutomaticDigestGuardReason } {
  if (params.triggerMode === 'manual') {
    return { allow: true, reason: 'manual_override' };
  }
  if (params.inFlight) {
    return { allow: false, reason: 'in_flight' };
  }
  if (params.serverLastSentDate && params.serverLastSentDate === params.reportDateISO) {
    return { allow: false, reason: 'already_sent_server' };
  }
  if (params.ledgerLastSentDate && params.ledgerLastSentDate === params.reportDateISO) {
    return { allow: false, reason: 'already_sent_ledger' };
  }
  if (params.firestoreAutoLogExists) {
    return { allow: false, reason: 'already_logged_firestore' };
  }
  if (
    params.firestoreLastSentDate &&
    params.firestoreLastSentDate === params.reportDateISO &&
    params.firestoreLastStatus === 'enviado'
  ) {
    return { allow: false, reason: 'already_sent_firestore' };
  }
  return { allow: true, reason: 'allowed' };
}

export type FirestoreClaimReason =
  | 'claimable'
  | 'already_logged'
  | 'already_sent'
  | 'claim_in_flight'
  | 'retry_cooldown';

export function evaluateFirestoreClaimState(params: {
  reportDateISO: string;
  nowMs: number;
  existingLastSentDate?: string | null;
  existingLastStatus?: string | null;
  existingLastSentAt?: string | null;
  autoLogExists: boolean;
  claimTtlMs?: number;
  retryCooldownMs?: number;
}): { canClaim: boolean; reason: FirestoreClaimReason } {
  const claimTtlMs = params.claimTtlMs ?? DIGEST_CLAIM_TTL_MS;
  const retryCooldownMs = params.retryCooldownMs ?? DIGEST_RETRY_COOLDOWN_MS;

  if (params.autoLogExists) {
    return { canClaim: false, reason: 'already_logged' };
  }

  if (params.existingLastSentDate === params.reportDateISO) {
    if (params.existingLastStatus === 'enviado') {
      return { canClaim: false, reason: 'already_sent' };
    }
    if (params.existingLastStatus === 'pendente' && params.existingLastSentAt) {
      const claimedMs = Date.parse(params.existingLastSentAt);
      if (Number.isFinite(claimedMs) && params.nowMs - claimedMs < claimTtlMs) {
        return { canClaim: false, reason: 'claim_in_flight' };
      }
    }
  }

  if (
    (params.existingLastStatus === 'falha' || params.existingLastStatus === 'sem_provedor') &&
    params.existingLastSentAt
  ) {
    const lastAttemptMs = Date.parse(params.existingLastSentAt);
    if (Number.isFinite(lastAttemptMs) && params.nowMs - lastAttemptMs < retryCooldownMs) {
      return { canClaim: false, reason: 'retry_cooldown' };
    }
  }

  return { canClaim: true, reason: 'claimable' };
}

export function shouldReportServerDispatchToClient(params: {
  serverDirtyForClient?: boolean;
  serverLastSentDate?: string | null;
  clientLastSentDate?: string | null;
}): boolean {
  if (params.serverDirtyForClient) return true;
  if (!params.serverLastSentDate) return false;
  if (!params.clientLastSentDate) return true;
  return params.serverLastSentDate > params.clientLastSentDate;
}


