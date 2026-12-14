import test from 'node:test';
import assert from 'node:assert/strict';
import { brToISO, getMonthCalendarGrid, isoToBR, maskDateBRInput } from './dateInput';

test('isoToBR formats valid ISO dates as DD/MM/AAAA and returns empty string for invalid inputs', () => {
  assert.equal(isoToBR('2026-12-14'), '14/12/2026');
  assert.equal(isoToBR('2024-02-29'), '29/02/2024');
  assert.equal(isoToBR(''), '');
  assert.equal(isoToBR(null), '');
  assert.equal(isoToBR('2026-02-30'), '');
  assert.equal(isoToBR('14/12/2026'), '');
});

test('brToISO parses DD/MM/AAAA and pasted ISO dates while rejecting nonexistent calendar dates', () => {
  assert.equal(brToISO('14/12/2026'), '2026-12-14');
  assert.equal(brToISO('29/02/2024'), '2024-02-29');
  assert.equal(brToISO('2026-12-14'), '2026-12-14');
  assert.equal(brToISO('29/02/2026'), null); // 2026 is not a leap year
  assert.equal(brToISO('31/04/2026'), null); // April has 30 days
  assert.equal(brToISO('15/13/2026'), null);
  assert.equal(brToISO('14/12/20'), null);
  assert.equal(brToISO(''), null);
});

test('maskDateBRInput applies progressive DD/MM/AAAA masking and converts pasted ISO dates', () => {
  assert.equal(maskDateBRInput('1'), '1');
  assert.equal(maskDateBRInput('14'), '14');
  assert.equal(maskDateBRInput('141'), '14/1');
  assert.equal(maskDateBRInput('1412'), '14/12');
  assert.equal(maskDateBRInput('14122026'), '14/12/2026');
  assert.equal(maskDateBRInput('14/12/202699'), '14/12/2026');
  assert.equal(maskDateBRInput('2026-12-14'), '14/12/2026');
});

test('getMonthCalendarGrid generates 42 contiguous cells starting on Sunday', () => {
  const grid = getMonthCalendarGrid(2026, 11); // December 2026
  assert.equal(grid.length, 42);
  const dec1 = grid.find((c) => c.iso === '2026-12-01');
  const dec31 = grid.find((c) => c.iso === '2026-12-31');
  assert.ok(dec1 && dec1.inCurrentMonth && dec1.day === 1);
  assert.ok(dec31 && dec31.inCurrentMonth && dec31.day === 31);
  // First cell must be a Sunday (UTC day 0)
  const firstDate = new Date(`${grid[0].iso}T00:00:00Z`);
  assert.equal(firstDate.getUTCDay(), 0);
});
