export const PT_BR_MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export const PT_BR_WEEKDAY_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;

export interface CalendarDayCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

function isValidCalendarYMD(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/**
 * Converts an ISO date string (YYYY-MM-DD) into Brazilian format (DD/MM/AAAA).
 * Returns '' for null, undefined, empty, or invalid strings.
 */
export function isoToBR(iso: string | null | undefined): string {
  if (!iso) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarYMD(year, month, day)) return '';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Parses a Brazilian date string (DD/MM/AAAA) or ISO string (AAAA-MM-DD)
 * into a validated ISO date string (YYYY-MM-DD). Returns null if incomplete or invalid.
 */
export function brToISO(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();

  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]);
    const year = Number(brMatch[3]);
    if (!isValidCalendarYMD(year, month, day)) return null;
    return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarYMD(year, month, day)) return null;
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  return null;
}

/**
 * Masks free-typed or pasted text into DD/MM/AAAA format.
 * Automatically converts pasted YYYY-MM-DD strings into DD/MM/AAAA.
 */
export function maskDateBRInput(raw: string): string {
  const trimmed = raw.trim();
  const pastedIso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (pastedIso) {
    const formatted = isoToBR(trimmed);
    if (formatted) return formatted;
  }

  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Builds a 42-cell (6 weeks x 7 days, Sunday-first) calendar grid for a given year and 0-based monthIndex.
 */
export function getMonthCalendarGrid(year: number, monthIndex: number): CalendarDayCell[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const startOffset = firstOfMonth.getUTCDay(); // 0 = Sunday
  const gridStart = new Date(Date.UTC(year, monthIndex, 1 - startOffset));

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const cur = new Date(gridStart.getTime() + i * 24 * 60 * 60 * 1000);
    const y = cur.getUTCFullYear();
    const m = cur.getUTCMonth();
    const d = cur.getUTCDate();
    const iso = `${String(y).padStart(4, '0')}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({
      iso,
      day: d,
      inCurrentMonth: y === year && m === monthIndex,
    });
  }
  return cells;
}
