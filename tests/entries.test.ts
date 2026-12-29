import assert from 'node:assert/strict';
import test from 'node:test';
import { bringToFront, diaryMonths, removeSelection, reorderEntries, visibleEntries } from '../src/lib/entries';
import type { Note } from '../src/types';

const row = (id: string, order: number, folderId?: string): Note => ({
  id, title: id, content: '正文', order, updatedAt: order, folderId,
});
const data = [row('a', 4, 'f'), row('b', 3, 'g'), row('c', 2, 'f'), row('d', 1)];

test('paging diaries preserves the month order and the prefix already on screen', () => {
  const dates = ['2025-02-16', '2026-03-04', '2025-02-17', '2026-02-18'];
  const diaries = dates.map(date => ({ ...row(date, 1), date, mood: 'smile', weather: 'sun' }));
  const months = diaryMonths(diaries);
  assert.deepEqual([...months.keys()], ['2025-02', '2026-03', '2026-02']);
  const ordered = [...months.values()].flat();
  assert.deepEqual(ordered, [diaries[0], diaries[2], diaries[1], diaries[3]]);
  for (let n = 1; n <= ordered.length; n++) {
    const prefix = ordered.slice(0, n);
    assert.deepEqual([...diaryMonths(prefix).values()].flat(), prefix);
  }
});

test('dragging only reorders the visible folder without mutating the original array', () => {
  const visible = visibleEntries(data, 'f', 'custom');
  const changed = reorderEntries(data, visible, 'c', 'a', 5000);
  assert.deepEqual(visibleEntries(changed, 'f', 'custom').map(entry => entry.id), ['c', 'a']);
  assert.equal(data[0].order, 4);
  assert.equal(changed[1], data[1]);
  assert.equal(changed[3], data[3]);
  assert.equal(reorderEntries(data, visible, 'b', 'a'), data);
});

test('opening a note affects manual order only and leaves the editing time untouched', () => {
  const ordered = bringToFront(data, 'd', 5);
  assert.equal(visibleEntries(ordered, null, 'custom')[0].id, 'd');
  assert.equal(visibleEntries(ordered, null, 'newest')[0].id, 'a');
  assert.equal(visibleEntries(ordered, null, 'oldest')[0].id, 'd');
  assert.equal(ordered[3].updatedAt, 1);
});

test('batch deletion removes selected entries but retains other contents of removed folders', () => {
  const result = removeSelection(data, new Set(['c']), new Set(['f']));
  assert.deepEqual(result, [{ ...data[0], folderId: null }, data[1], data[3]]);
});

test('reordering ten thousand entries retains each id once', () => {
  const entries = Array.from({ length: 10000 }, (_, i) => row(String(i), 10000 - i));
  const result = reorderEntries(entries, entries, '9999', '0');
  assert.equal(visibleEntries(result, null, 'custom')[0].id, '9999');
  assert.equal(new Set(result.map(x => x.id)).size, 10000);
});
