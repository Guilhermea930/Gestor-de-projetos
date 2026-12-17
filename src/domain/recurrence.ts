import type {
  ItemType,
  RecurrenceFrequency,
  TaskList,
  WorkItem,
  WorkItemRecurrence,
} from '../types/pm';
import { getListType } from './permissions';

export const RECURRENCE_FREQUENCY_OPTIONS: ReadonlyArray<{
  value: RecurrenceFrequency;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: 'semanal',
    label: 'Semanal (a cada 7 dias)',
    shortLabel: 'Semanal',
    description: 'Cria automaticamente a próxima ocorrência com prazo +7 dias ao concluir.',
  },
  {
    value: 'quinzenal',
    label: 'Quinzenal (a cada 15 dias)',
    shortLabel: 'Quinzenal',
    description: 'Cria automaticamente a próxima ocorrência com prazo +15 dias ao concluir.',
  },
  {
    value: 'mensal',
    label: 'Mensal (próximo mês)',
    shortLabel: 'Mensal',
    description: 'Cria automaticamente a próxima ocorrência no mês seguinte ao concluir.',
  },
];

export const RECURRENCE_SHORT_LABEL: Record<RecurrenceFrequency, string> = {
  semanal: 'Semanal',
  quinzenal: 'Quinzenal',
  mensal: 'Mensal',
};

export function isValidRecurrenceFrequency(val: unknown): val is RecurrenceFrequency {
  return val === 'semanal' || val === 'quinzenal' || val === 'mensal';
}

/**
 * Recorrência é permitida EXCLUSIVAMENTE em listas que NÃO são do tipo cronograma
 * (isto é, 'tarefas_adicionais' e 'acoes_extras').
 */
export function canListUseRecurrence(
  list: Pick<TaskList, 'listType' | 'versioned'> | undefined | null
): boolean {
  if (!list) return false;
  return getListType(list) !== 'cronograma';
}

/**
 * Recorrência aplica-se somente a atividades do tipo Tarefa em listas não-cronograma.
 */
export function canItemTypeUseRecurrence(
  itemType: ItemType,
  list: Pick<TaskList, 'listType' | 'versioned'> | undefined | null
): boolean {
  return itemType === 'tarefa' && canListUseRecurrence(list);
}

export function canItemUseRecurrence(
  item: Pick<WorkItem, 'itemType'> | undefined | null,
  list: Pick<TaskList, 'listType' | 'versioned'> | undefined | null
): boolean {
  if (!item) return false;
  return canItemTypeUseRecurrence(item.itemType, list);
}

export function normalizeWorkItemRecurrence(
  raw: WorkItemRecurrence | null | undefined
): WorkItemRecurrence | null {
  if (!raw || !isValidRecurrenceFrequency(raw.frequency)) return null;
  const occ =
    typeof raw.occurrenceNumber === 'number' &&
    Number.isFinite(raw.occurrenceNumber) &&
    raw.occurrenceNumber >= 1
      ? Math.min(10000, Math.floor(raw.occurrenceNumber))
      : 1;
  return {
    frequency: raw.frequency,
    lastSpawnedItemId:
      typeof raw.lastSpawnedItemId === 'string' && raw.lastSpawnedItemId.trim()
        ? raw.lastSpawnedItemId.trim()
        : null,
    originItemId:
      typeof raw.originItemId === 'string' && raw.originItemId.trim()
        ? raw.originItemId.trim()
        : null,
    occurrenceNumber: occ,
  };
}

function parseIsoDateUTC(iso: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatUtcDateISO(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToIsoDate(baseISO: string, days: number): string {
  const parsed = parseIsoDateUTC(baseISO);
  if (!parsed) return baseISO;
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + days));
  return formatUtcDateISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffDaysBetweenIsoDates(fromISO: string, toISO: string): number | null {
  const a = parseIsoDateUTC(fromISO);
  const b = parseIsoDateUTC(toISO);
  if (!a || !b) return null;
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86400000);
}

/**
 * Calcula a próxima data de vencimento respeitando:
 * - semanal: +7 dias
 * - quinzenal: +15 dias
 * - mensal: +1 mês calendário com ajuste para o último dia do mês (ex.: 31/01 -> 28/02 ou 29/02)
 */
export function computeNextRecurrenceDateISO(
  baseDateISO: string,
  frequency: RecurrenceFrequency
): string {
  const parsed = parseIsoDateUTC(baseDateISO);
  if (!parsed) return baseDateISO;

  if (frequency === 'semanal') {
    return addDaysToIsoDate(baseDateISO, 7);
  }
  if (frequency === 'quinzenal') {
    return addDaysToIsoDate(baseDateISO, 15);
  }

  // mensal: +1 mês calendário preservando o dia ou ajustando ao último dia do mês destino
  const nextMonthZeroBased = parsed.month; // parsed.month é 1..12, então +1 em 0-based é parsed.month
  const targetYear = parsed.year + Math.floor(nextMonthZeroBased / 12);
  const targetMonthIndex = nextMonthZeroBased % 12; // 0..11
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
  const clampedDay = Math.min(parsed.day, lastDayOfTargetMonth);
  return formatUtcDateISO(targetYear, targetMonthIndex + 1, clampedDay);
}

export function shouldSpawnNextRecurringItem(params: {
  prevItem: WorkItem;
  nextCompleted: boolean;
  list: Pick<TaskList, 'listType' | 'versioned'> | undefined | null;
}): boolean {
  const { prevItem, nextCompleted, list } = params;
  if (prevItem.completed || !nextCompleted) return false;
  if (!canItemUseRecurrence(prevItem, list)) return false;
  const rec = normalizeWorkItemRecurrence(prevItem.recurrence);
  if (!rec) return false;
  if (rec.lastSpawnedItemId) return false;
  return true;
}

export function buildNextRecurringWorkItem(params: {
  sourceItem: WorkItem;
  newId: string;
  order: number;
  referenceDateISO: string;
  actorId: string;
  actorName: string;
  timestamp: string;
}): {
  updatedSourceRecurrence: WorkItemRecurrence;
  nextItem: WorkItem;
} {
  const { sourceItem, newId, order, referenceDateISO, actorId, actorName, timestamp } = params;
  const rec = normalizeWorkItemRecurrence(sourceItem.recurrence);
  if (!rec) {
    throw new Error('Cannot spawn recurring item without valid recurrence configuration.');
  }

  const baseDueISO = sourceItem.dueDate ?? referenceDateISO;
  const nextDueDate = computeNextRecurrenceDateISO(baseDueISO, rec.frequency);

  let nextStartDate: string | null = null;
  if (sourceItem.startDate && sourceItem.dueDate) {
    const durationDays = diffDaysBetweenIsoDates(sourceItem.startDate, sourceItem.dueDate);
    if (durationDays !== null && durationDays >= 0) {
      nextStartDate = addDaysToIsoDate(nextDueDate, -durationDays);
    } else {
      nextStartDate = computeNextRecurrenceDateISO(sourceItem.startDate, rec.frequency);
    }
  } else if (sourceItem.startDate) {
    nextStartDate = computeNextRecurrenceDateISO(sourceItem.startDate, rec.frequency);
  }

  const nextOccurrenceNumber = (rec.occurrenceNumber ?? 1) + 1;
  const originItemId = rec.originItemId ?? sourceItem.id;

  const resetChecklist = (sourceItem.checklist ?? []).map((chk, idx) => ({
    id: `chk-${newId}-${idx + 1}`,
    title: chk.title,
    completed: false,
  }));

  const resetBreakdownItems = (sourceItem.breakdownItems ?? []).map((brk, idx) => ({
    id: `brk-${newId}-${idx + 1}`,
    title: brk.title,
    weight: brk.weight,
    completed: false,
  }));

  const updatedSourceRecurrence: WorkItemRecurrence = {
    frequency: rec.frequency,
    lastSpawnedItemId: newId,
    originItemId: rec.originItemId ?? null,
    occurrenceNumber: rec.occurrenceNumber ?? 1,
  };

  const nextItem: WorkItem = {
    id: newId,
    tenantId: sourceItem.tenantId,
    listId: sourceItem.listId,
    projectId: sourceItem.projectId,
    parentId: sourceItem.parentId,
    itemType: 'tarefa',
    name: sourceItem.name,
    startDate: nextStartDate,
    dueDate: nextDueDate,
    completedDate: null,
    assigneeId: sourceItem.assigneeId,
    description: sourceItem.description,
    checklist: resetChecklist,
    breakdownEnabled: Boolean(sourceItem.breakdownEnabled),
    breakdownItems: resetBreakdownItems,
    priority: sourceItem.priority,
    status: 'pendente',
    completed: false,
    attachments: [],
    timeLogs: [],
    blockedByIds: [],
    dependencies: [],
    recurrence: {
      frequency: rec.frequency,
      lastSpawnedItemId: null,
      originItemId: sourceItem.id,
      occurrenceNumber: nextOccurrenceNumber,
    },
    history: [
      {
        id: `h-${newId}-1`,
        timestamp,
        actorId,
        actorName,
        action: 'Ocorrência recorrente gerada',
        detail: `Criada automaticamente (${RECURRENCE_SHORT_LABEL[rec.frequency]} · ciclo #${nextOccurrenceNumber}) após conclusão da ocorrência anterior${originItemId ? '' : ''}.`,
      },
    ],
    comments: [],
    impediments: [],
    order,
  };

  return {
    updatedSourceRecurrence,
    nextItem,
  };
}
