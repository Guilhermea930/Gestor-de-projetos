import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_ITEMS } from '../data/seed';
import { computeAllProgress, toggleWorkItemCompletion } from './hierarchy';
import {
  addBlockingLink,
  cleanDependenciesOnDelete,
  formatWorkItemHierarchyLabel,
  getCandidateBlockers,
  getCandidateToBlock,
  getDependencySummary,
  removeBlockingLink,
  wouldCreateCycle,
} from './dependencies';

test('addBlockingLink and removeBlockingLink manage dependencies without cycles', () => {
  let items = addBlockingLink(INITIAL_ITEMS, 't-1', 't-3');
  let byId = Object.fromEntries(items.map((i) => [i.id, i]));
  assert.ok(byId['t-3'].blockedByIds?.includes('t-1'));

  // Direct cycle (t-3 -> t-1) must be rejected
  assert.equal(wouldCreateCycle(byId, 't-3', 't-1'), true);
  const afterCycleAttempt = addBlockingLink(items, 't-3', 't-1');
  byId = Object.fromEntries(afterCycleAttempt.map((i) => [i.id, i]));
  assert.ok(!byId['t-1'].blockedByIds?.includes('t-3'));

  // Transitive cycle: add t-3 -> t-4, then attempt t-4 -> t-1
  items = addBlockingLink(items, 't-3', 't-4');
  byId = Object.fromEntries(items.map((i) => [i.id, i]));
  assert.equal(wouldCreateCycle(byId, 't-4', 't-1'), true);

  // Removal works cleanly
  items = removeBlockingLink(items, 't-1', 't-3');
  byId = Object.fromEntries(items.map((i) => [i.id, i]));
  assert.ok(!byId['t-3'].blockedByIds?.includes('t-1'));
});

test('getDependencySummary keeps Bloqueia and Bloqueada por 100% reciprocal across completion transitions', () => {
  // t-3 is incomplete, t-4 is incomplete => t-4 is blocked by t-3
  let items = addBlockingLink(INITIAL_ITEMS, 't-3', 't-4');
  let byId = Object.fromEntries(items.map((i) => [i.id, i]));
  let progress = computeAllProgress(items);

  let t4Summary = getDependencySummary('t-4', items, byId, progress);
  assert.equal(t4Summary.isBlocked, true);
  assert.equal(t4Summary.activeBlockers.length, 1);
  assert.equal(t4Summary.resolvedBlockers.length, 0);

  let t3Summary = getDependencySummary('t-3', items, byId, progress);
  assert.equal(t3Summary.blocking.length, 1);
  assert.equal(t3Summary.activeBlocking.length, 1);
  assert.equal(t3Summary.activeBlocking[0].id, 't-4');

  // Complete t-3 => t-4 becomes unblocked AND t-3 activeBlocking clears symmetrically
  items = toggleWorkItemCompletion(items, 't-3', true);
  byId = Object.fromEntries(items.map((i) => [i.id, i]));
  progress = computeAllProgress(items);

  t4Summary = getDependencySummary('t-4', items, byId, progress);
  assert.equal(t4Summary.isBlocked, false);
  assert.equal(t4Summary.activeBlockers.length, 0);
  assert.equal(t4Summary.resolvedBlockers.length, 1);

  t3Summary = getDependencySummary('t-3', items, byId, progress);
  assert.equal(t3Summary.blocking.length, 1);
  assert.equal(t3Summary.activeBlocking.length, 0);

  // Removing link clears both sides
  items = removeBlockingLink(items, 't-3', 't-4');
  byId = Object.fromEntries(items.map((i) => [i.id, i]));
  progress = computeAllProgress(items);
  assert.equal(getDependencySummary('t-3', items, byId, progress).blocking.length, 0);
  assert.equal(getDependencySummary('t-4', items, byId, progress).blockers.length, 0);
});

test('getCandidateBlockers, getCandidateToBlock, cleanDependenciesOnDelete, and formatWorkItemHierarchyLabel work safely', () => {
  const items = addBlockingLink(INITIAL_ITEMS, 't-3', 't-4');
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));

  const blockersForT4 = getCandidateBlockers('t-4', items, byId);
  assert.ok(!blockersForT4.some((i) => i.id === 't-4'));
  assert.ok(!blockersForT4.some((i) => i.id === 't-3')); // already blocking
  assert.ok(blockersForT4.every((i) => i.projectId === 'proj-neoconsig'));

  const toBlockFromT4 = getCandidateToBlock('t-4', items, byId);
  assert.ok(!toBlockFromT4.some((i) => i.id === 't-3')); // would create cycle

  const nestedChild = items.find((i) => Boolean(i.parentId));
  if (nestedChild && byId[nestedChild.parentId!]) {
    assert.equal(
      formatWorkItemHierarchyLabel(nestedChild, byId),
      `${byId[nestedChild.parentId!].name} › ${nestedChild.name}`
    );
  }

  const cleaned = cleanDependenciesOnDelete(items, new Set(['t-3']));
  const cleanedById = Object.fromEntries(cleaned.map((i) => [i.id, i]));
  assert.equal(cleanedById['t-3'], undefined);
  assert.ok(!cleanedById['t-4'].blockedByIds?.includes('t-3'));
});

test('FS, SS, FF, and SF dependency types enforce distinct start/finish rules', () => {
  const baseItems = INITIAL_ITEMS.map((it) =>
    it.id === 't-3' || it.id === 't-4'
      ? { ...it, status: 'pendente' as const, completed: false }
      : it
  );

  // 1. SS: t-3 (pendente) blocks t-4 start & finish; once t-3 is em_andamento, both unblock
  let items = addBlockingLink(baseItems, 't-3', 't-4', 'SS');
  let byId = Object.fromEntries(items.map((i) => [i.id, i]));
  let progress = computeAllProgress(items);
  let summary = getDependencySummary('t-4', items, byId, progress);
  assert.equal(summary.isStartBlocked, true);
  assert.equal(summary.isFinishBlocked, true);

  items = items.map((it) => (it.id === 't-3' ? { ...it, status: 'em_andamento' as const } : it));
  byId = Object.fromEntries(items.map((i) => [i.id, i]));
  progress = computeAllProgress(items);
  summary = getDependencySummary('t-4', items, byId, progress);
  assert.equal(summary.isStartBlocked, false);
  assert.equal(summary.isFinishBlocked, false);

  // 2. FF: t-3 (em_andamento) allows t-4 start, but blocks t-4 finish until t-3 completes
  items = addBlockingLink(items, 't-3', 't-4', 'FF');
  byId = Object.fromEntries(items.map((i) => [i.id, i]));
  progress = computeAllProgress(items);
  summary = getDependencySummary('t-4', items, byId, progress);
  assert.equal(summary.isStartBlocked, false);
  assert.equal(summary.isFinishBlocked, true);

  items = toggleWorkItemCompletion(items, 't-3', true);
  byId = Object.fromEntries(items.map((i) => [i.id, i]));
  progress = computeAllProgress(items);
  summary = getDependencySummary('t-4', items, byId, progress);
  assert.equal(summary.isFinishBlocked, false);

  // 3. SF: t-3 (pendente) allows t-4 start, blocks t-4 finish until t-3 starts
  items = addBlockingLink(baseItems, 't-3', 't-4', 'SF');
  byId = Object.fromEntries(items.map((i) => [i.id, i]));
  progress = computeAllProgress(items);
  summary = getDependencySummary('t-4', items, byId, progress);
  assert.equal(summary.isStartBlocked, false);
  assert.equal(summary.isFinishBlocked, true);

  items = items.map((it) => (it.id === 't-3' ? { ...it, status: 'em_andamento' as const } : it));
  byId = Object.fromEntries(items.map((i) => [i.id, i]));
  progress = computeAllProgress(items);
  summary = getDependencySummary('t-4', items, byId, progress);
  assert.equal(summary.isFinishBlocked, false);
});

