import test from 'node:test';
import assert from 'node:assert/strict';
import { batchReader, resolveStored } from '../src/lib/storage';
import { revision } from '../src/lib/idb';

function withMirror(values: Record<string, string>, check: () => void) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const localStorage = { getItem: (key: string) => values[key] ?? null };
  Object.defineProperty(globalThis, 'window', { value: { localStorage }, configurable: true });
  try {
    check();
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  }
}

test('an empty device and an incomplete large-record write are distinct', () => {
  withMirror({}, () => assert.equal(resolveStored('notes'), undefined));
  withMirror({ notes__idb_only: '1', notes__ts: '12', notes: '[]' }, () => {
    assert.throws(() => resolveStored('notes'), /尚未保存/);
    assert.throws(() => resolveStored('notes', { ts: 11, value: [] }), /尚未保存/);
    assert.deepEqual(resolveStored('notes', { ts: 12, value: ['正文'] }), ['正文']);
  });
});

test('the most recent persisted value wins, including valid empty arrays', () => {
  withMirror({ notes__ts: '15', notes: '[]' }, () => {
    assert.deepEqual(resolveStored('notes', { ts: 14, value: ['旧'] }), []);
    assert.deepEqual(resolveStored('notes', { ts: 16, value: ['新'] }), ['新']);
  });
  withMirror({ notes__ts: '15' }, () => {
    assert.throws(() => resolveStored('notes', { ts: 14, value: [] }), /缺少最新/);
  });
});

test('legacy timestamp records and distinct revisions made in the same millisecond are supported', () => {
  const original = { ts: 10, value: [] };
  assert.equal(revision(original), 10);
  assert.notEqual(revision({ ...original, revision: 'a' }), revision({ ...original, revision: 'b' }));
});

test('a view reads its keys together and never reuses the previous transaction', async () => {
  const calls: string[][] = [];
  const read = batchReader(async keys => {
    calls.push(keys);
    return new Map(keys.map(key => [key, { value: key + calls.length, ts: 1 }]));
  });
  const [items, folders, again] = await Promise.all([read('items'), read('folders'), read('items')]);
  assert.deepEqual(calls, [['items', 'folders']]);
  assert.equal(items.value, 'items1');
  assert.equal(folders.value, 'folders1');
  assert.equal(again, items);
  assert.equal((await read('items')).value, 'items2');
});

test('a failed read releases the batch for a later retry', async () => {
  let calls = 0;
  const read = batchReader(async () => {
    if (++calls === 1) throw new Error('unavailable');
    return new Map();
  });
  await assert.rejects(Promise.all([read('items'), read('folders')]), /unavailable/);
  assert.equal(await read('items'), null);
  assert.equal(calls, 2);
});
