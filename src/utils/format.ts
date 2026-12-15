import type { ItemStatus, ItemType, Priority } from '../types/pm';
import { parseDateUTC } from '../domain/hierarchy';

export function formatShortDate(isoDate: string | null): string {
  if (!isoDate) return 'Sem data';
  const [, m, d] = isoDate.split('-');
  const months = [
    'jan',
    'fev',
    'mar',
    'abr',
    'mai',
    'jun',
    'jul',
    'ago',
    'set',
    'out',
    'nov',
    'dez',
  ];
  const monthName = months[Number(m) - 1] ?? m;
  return `${d} ${monthName}`;
}

export function getDueTone(
  isoDate: string | null,
  completed: boolean,
  referenceDateISO: string
): 'overdue' | 'soon' | 'normal' | 'none' {
  if (!isoDate) return 'none';
  if (completed) return 'normal';
  const diffDays = Math.round(
    (parseDateUTC(isoDate) - parseDateUTC(referenceDateISO)) / (1000 * 60 * 60 * 24)
  );
  if (diffDays < 0) return 'overdue';
  if (diffDays <= 7) return 'soon';
  return 'normal';
}

export const ITEM_TYPE_LABEL: Record<ItemType, string> = {
  etapa: 'Etapa',
  tarefa: 'Tarefa',
  marco: 'Marco',
};

export const STATUS_LABEL: Record<ItemStatus, string> = {
  pendente: 'Pendente',
  em_andamento: 'Em andamento',
  revisao: 'Em revisão',
  concluido: 'Concluído',
  encerrado: 'Encerrado',
};

export const STATUS_STYLE: Record<ItemStatus, string> = {
  pendente: 'text-[#4B5563] dark:text-[#94A3B8] border-[#D1D5DB] dark:border-[#303847] bg-[#F9FAFB] dark:bg-[#1C212B]',
  em_andamento: 'text-[#1D4ED8] dark:text-[#93C5FD] border-[#BFDBFE] dark:border-[#1D4ED8]/50 bg-[#EFF6FF] dark:bg-[#172554]/55',
  revisao: 'text-[#B45309] dark:text-[#FCD34D] border-[#FDE68A] dark:border-[#B45309]/50 bg-[#FFFBEB] dark:bg-[#451A03]/50',
  concluido: 'text-[#15803D] dark:text-[#86EFAC] border-[#BBF7D0] dark:border-[#15803D]/50 bg-[#F0FDF4] dark:bg-[#052E16]/55',
  encerrado: 'text-[#334155] dark:text-[#CBD5E1] border-[#CBD5E1] dark:border-[#303847] bg-[#F1F5F9] dark:bg-[#1E2430]',
};

export const STATUS_TEXT_STYLE: Record<ItemStatus, string> = {
  pendente: 'text-[#6B7280] dark:text-[#94A3B8]',
  em_andamento: 'text-[#3B6CB7] dark:text-[#7FA8E8]',
  revisao: 'text-[#A16207] dark:text-[#D9A74A]',
  concluido: 'text-[#3F7D58] dark:text-[#7BB894]',
  encerrado: 'text-[#64748B] dark:text-[#94A3B8]',
};

export const STATUS_DOT_STYLE: Record<ItemStatus, string> = {
  pendente: 'bg-[#9CA3AF]/85 dark:bg-[#64748B]',
  em_andamento: 'bg-[#60A5FA]/80 dark:bg-[#60A5FA]/70',
  revisao: 'bg-[#D97706]/70 dark:bg-[#FBBF24]/70',
  concluido: 'bg-[#5CA87B]/85 dark:bg-[#5CA87B]/75',
  encerrado: 'bg-[#94A3B8] dark:bg-[#64748B]',
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  baixa: 'Baixa',
  normal: 'Normal',
  alta: 'Alta',
  urgente: 'Urgente',
};

export const PRIORITY_COLOR: Record<Priority, string> = {
  baixa: 'text-[#6B7280] dark:text-[#94A3B8]',
  normal: 'text-[#374151] dark:text-[#CBD5E1]',
  alta: 'text-[#B45309] dark:text-[#FCD34D]',
  urgente: 'text-[#B91C1C] dark:text-[#FCA5A5]',
};

export function nowTimestamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const ms = parseDateUTC(baseISO) + days * 24 * 60 * 60 * 1000;
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayISOString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

