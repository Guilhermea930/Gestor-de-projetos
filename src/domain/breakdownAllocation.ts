import type { BreakdownAllocationType, BreakdownItem, User, WorkItem } from '../types/pm';
import { getAssignableUsers } from './permissions';

export interface BreakdownAllocationValue {
  allocatedType: BreakdownAllocationType | null;
  allocatedUserId: string | null;
  allocatedExternalName: string | null;
}

export interface ResolvedBreakdownAllocation {
  kind: 'internal' | 'external' | 'none';
  label: string;
  initials: string;
  userId: string | null;
}

export interface ActiveBreakdownAllocationSummary {
  entries: Array<{
    subId: string;
    subTitle: string;
    allocation: ResolvedBreakdownAllocation;
  }>;
  primaryLabel: string | null;
  extraCount: number;
  tooltip: string;
}

export interface ExternalAllocationOption {
  key: string;
  value: string;
  label: string;
}

export const EMPTY_BREAKDOWN_ALLOCATION: BreakdownAllocationValue = {
  allocatedType: null,
  allocatedUserId: null,
  allocatedExternalName: null,
};

/**
 * Returns active registered users eligible for assentamento allocation
 * (strictly excluding visualizador and inactive profiles).
 */
export function getAllocatableInternalUsers(users: User[]): User[] {
  return getAssignableUsers(users);
}

/**
 * Normalizes an external allocation name for accent/case-insensitive matching.
 */
export function normalizeExternalAllocationKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes a BreakdownItem's allocation into a clean display structure.
 */
export function resolveBreakdownAllocation(
  sub: Pick<BreakdownItem, 'allocatedType' | 'allocatedUserId' | 'allocatedExternalName'>,
  usersById: Record<string, User>
): ResolvedBreakdownAllocation {
  if (sub.allocatedType === 'internal' && sub.allocatedUserId) {
    const user = usersById[sub.allocatedUserId];
    if (user) {
      return {
        kind: 'internal',
        label: user.name,
        initials: user.initials || user.name.slice(0, 2).toUpperCase(),
        userId: user.id,
      };
    }
    if (sub.allocatedExternalName && sub.allocatedExternalName.trim()) {
      const fallback = sub.allocatedExternalName.trim();
      return {
        kind: 'internal',
        label: fallback,
        initials: fallback.slice(0, 2).toUpperCase(),
        userId: sub.allocatedUserId,
      };
    }
  }

  if (sub.allocatedType === 'external' && sub.allocatedExternalName?.trim()) {
    const name = sub.allocatedExternalName.trim();
    return {
      kind: 'external',
      label: name,
      initials: name.slice(0, 2).toUpperCase(),
      userId: null,
    };
  }

  return {
    kind: 'none',
    label: '',
    initials: '',
    userId: null,
  };
}

/**
 * Builds a clean patch object for updating a BreakdownItem's allocation.
 */
export function applyBreakdownAllocation(
  sub: BreakdownItem,
  next: BreakdownAllocationValue
): BreakdownItem {
  if (next.allocatedType === 'internal' && next.allocatedUserId) {
    return {
      ...sub,
      allocatedType: 'internal',
      allocatedUserId: next.allocatedUserId,
      allocatedExternalName: null,
    };
  }
  if (next.allocatedType === 'external' && next.allocatedExternalName?.trim()) {
    return {
      ...sub,
      allocatedType: 'external',
      allocatedUserId: null,
      allocatedExternalName: next.allocatedExternalName.trim().slice(0, 120),
    };
  }
  return {
    ...sub,
    allocatedType: null,
    allocatedUserId: null,
    allocatedExternalName: null,
  };
}

/**
 * Summarizes allocations across incomplete (or all, if all completed) assentamentos
 * for quick visual display on the parent task row in list view.
 */
export function summarizeTaskBreakdownAllocations(
  breakdownItems: BreakdownItem[] | undefined,
  usersById: Record<string, User>
): ActiveBreakdownAllocationSummary {
  const list = breakdownItems ?? [];
  const openItems = list.filter((b) => !b.completed);
  const candidates = openItems.length > 0 ? openItems : list;

  const entries: ActiveBreakdownAllocationSummary['entries'] = [];
  for (const sub of candidates) {
    const resolved = resolveBreakdownAllocation(sub, usersById);
    if (resolved.kind !== 'none') {
      entries.push({
        subId: sub.id,
        subTitle: sub.title,
        allocation: resolved,
      });
    }
  }

  if (entries.length === 0) {
    return { entries: [], primaryLabel: null, extraCount: 0, tooltip: '' };
  }

  const distinctLabels: string[] = [];
  for (const entry of entries) {
    if (!distinctLabels.includes(entry.allocation.label)) {
      distinctLabels.push(entry.allocation.label);
    }
  }

  const primaryLabel = distinctLabels[0];
  const extraCount = Math.max(0, distinctLabels.length - 1);
  const tooltip = entries
    .map(
      (e) =>
        `${e.subTitle}: ${e.allocation.label} (${e.allocation.kind === 'internal' ? 'Interno' : 'Externo'})`
    )
    .join('\n');

  return { entries, primaryLabel, extraCount, tooltip };
}

function hasSubAllocation(sub: BreakdownItem): boolean {
  if (sub.allocatedType === 'internal' && Boolean(sub.allocatedUserId?.trim())) {
    return true;
  }
  if (sub.allocatedType === 'external' && Boolean(sub.allocatedExternalName?.trim())) {
    return true;
  }
  return false;
}

/**
 * Collects distinct external allocation labels present across visible items for filter dropdowns.
 */
export function collectExternalAllocationOptions(items: WorkItem[]): ExternalAllocationOption[] {
  const byKey = new Map<string, string>();
  for (const item of items) {
    if (!item.breakdownEnabled || !item.breakdownItems?.length) continue;
    for (const sub of item.breakdownItems) {
      if (sub.allocatedType !== 'external') continue;
      const trimmed = sub.allocatedExternalName?.trim();
      if (!trimmed) continue;
      const key = normalizeExternalAllocationKey(trimmed);
      if (!key || byKey.has(key)) continue;
      byKey.set(key, trimmed);
    }
  }

  return Array.from(byKey.entries())
    .map(([key, label]) => ({
      key,
      value: `external:${key}`,
      label,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
}

/**
 * Checks whether a WorkItem matches the toolbar "Alocado com" filter.
 * Values: 'all' (default), 'none' (Ninguém), 'external_any', 'internal:<userId>', 'external:<key>'.
 */
export function matchesBreakdownAllocationFilter(
  item: WorkItem,
  allocatedTo?: string
): boolean {
  if (!allocatedTo || allocatedTo === 'all') return true;
  const subs = item.breakdownEnabled ? (item.breakdownItems ?? []) : [];

  if (allocatedTo === 'none') {
    return !subs.some(hasSubAllocation);
  }

  if (allocatedTo === 'external_any') {
    return subs.some(
      (sub) => sub.allocatedType === 'external' && Boolean(sub.allocatedExternalName?.trim())
    );
  }

  if (allocatedTo.startsWith('internal:')) {
    const targetUserId = allocatedTo.slice('internal:'.length);
    if (!targetUserId) return true;
    return subs.some(
      (sub) => sub.allocatedType === 'internal' && sub.allocatedUserId === targetUserId
    );
  }

  if (allocatedTo.startsWith('external:')) {
    const targetKey = allocatedTo.slice('external:'.length);
    if (!targetKey) return true;
    return subs.some(
      (sub) =>
        sub.allocatedType === 'external' &&
        Boolean(sub.allocatedExternalName?.trim()) &&
        normalizeExternalAllocationKey(sub.allocatedExternalName!) === targetKey
    );
  }

  return true;
}

/**
 * Formats an active allocatedTo filter value into a human-readable label (for reports/exports).
 */
export function formatAllocatedToFilterLabel(
  allocatedTo: string | undefined,
  usersById: Record<string, User>,
  items: WorkItem[] = []
): string | null {
  if (!allocatedTo || allocatedTo === 'all') return null;
  if (allocatedTo === 'none') return 'Ninguém';
  if (allocatedTo === 'external_any') return 'Qualquer externo';
  if (allocatedTo.startsWith('internal:')) {
    const userId = allocatedTo.slice('internal:'.length);
    return usersById[userId]?.name ?? userId;
  }
  if (allocatedTo.startsWith('external:')) {
    const key = allocatedTo.slice('external:'.length);
    const match = collectExternalAllocationOptions(items).find((opt) => opt.key === key);
    return match ? `${match.label} (Externo)` : `${key} (Externo)`;
  }
  return allocatedTo;
}
