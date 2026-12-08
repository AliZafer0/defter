import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStore, createLocalStore, migrateFromLocal, openStore, MIGRATION_KEY } from '../src/storage.js';
import { contract } from './storage-contract.js';

/** localStorage'ın küçük bir taklidi: isteğe bağlı kota ve tamamen kapalı mod. */
class FakeLocalStorage {
  constructor({ quota = Infinity, broken = false } = {}) {
    this.map = new Map();
    this.quota = quota;
    this.broken = broken;
  }
  get length() {
    return this.map.size;
  }
  key(i) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k) {
    if (this.broken) throw new Error('SecurityError');
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    if (this.broken) throw new Error('SecurityError');
    const size = [...this.map].reduce((n, [key, val]) => n + (key === k ? 0 : key.length + val.length), 0) + k.length + String(v).length;
    if (size > this.quota) throw Object.assign(new Error('kota'), { name: 'QuotaExceededError' });
    this.map.set(k, String(v));
  }
  removeItem(k) {
    this.map.delete(k);
  }
}

for (const [name, make] of [
  ['bellek', async () => createMemoryStore()],
  ['localStorage', async () => createLocalStore(new FakeLocalStorage())],
]) {
  for (const [title, fn] of contract(make, assert)) test(`${name}: ${title}`, fn);
}

test('localStorage: kota dolunca reason=quota', async () => {
  const s = createLocalStore(new FakeLocalStorage({ quota: 100 }));
  assert.deepEqual(await s.set('k', 'x'.repeat(200)), { ok: false, reason: 'quota' });
  assert.deepEqual(await s.set('k', 'kısa'), { ok: true });
});

test('localStorage: bozuk JSON fallback döner', async () => {
  const ls = new FakeLocalStorage();
  ls.setItem('k', '{bozuk');
  assert.equal(await createLocalStore(ls).get('k', 'yedek'), 'yedek');
});

const legacy = () => {
  const ls = new FakeLocalStorage();
  ls.setItem('defter:belge', JSON.stringify({ title: 'Eski', html: '<p>eski</p>', at: 1 }));
  ls.setItem('defter:surumler', JSON.stringify([{ id: 'a', html: '<p>eski</p>', at: 1 }]));
  return ls;
};

test('göç: eski veriler taşınır, localStorage kopyası korunur', async () => {
  const ls = legacy();
  const target = createMemoryStore();
  const r = await migrateFromLocal(target, ls);
  assert.deepEqual(r.moved, ['defter:belge', 'defter:surumler']);
  assert.equal(r.done, true);
  assert.equal((await target.get('defter:belge')).title, 'Eski');
  assert.ok(ls.getItem('defter:belge'), 'yedek silinmez');
  assert.ok(await target.get(MIGRATION_KEY, null));
});

test('göç: bir kez yapılır, hedefteki yeni veri ezilmez', async () => {
  const ls = legacy();
  const target = createMemoryStore();
  await target.set('defter:belge', { title: 'Yeni', html: '<p>yeni</p>', at: 2 });
  const r = await migrateFromLocal(target, ls);
  assert.deepEqual(r.skipped, ['defter:belge']);
  assert.equal((await target.get('defter:belge')).title, 'Yeni');

  ls.setItem('defter:belge', JSON.stringify({ title: 'Sonradan', html: '', at: 3 }));
  const again = await migrateFromLocal(target, ls);
  assert.equal(again.done, true);
  assert.deepEqual(again.moved, []);
  assert.equal((await target.get('defter:belge')).title, 'Yeni');
});

test('göç: yazma başarısızsa tamamlanmış sayılmaz, sonra yeniden denenir', async () => {
  const ls = legacy();
  const target = createMemoryStore();
  const realSet = target.set;
  target.set = async () => ({ ok: false, reason: 'quota' });
  const r = await migrateFromLocal(target, ls);
  assert.equal(r.done, false);
  assert.deepEqual(r.failed, ['defter:belge', 'defter:surumler']);
  assert.equal(await target.get(MIGRATION_KEY, null), null);

  target.set = realSet;
  const retry = await migrateFromLocal(target, ls);
  assert.equal(retry.done, true);
  assert.equal(retry.moved.length, 2);
});

test('openStore: IndexedDB yoksa localStorage, o da kapalıysa bellek', async () => {
  const a = await openStore({ indexedDB: undefined, localStorage: new FakeLocalStorage() });
  assert.equal(a.store.kind, 'localstorage');
  const b = await openStore({ indexedDB: undefined, localStorage: new FakeLocalStorage({ broken: true }) });
  assert.equal(b.store.kind, 'memory');
  const c = await openStore({ indexedDB: undefined, localStorage: null });
  assert.equal(c.store.kind, 'memory');
});

test('openStore: IndexedDB açılamazsa hata bildirilir ve yedeğe geçilir', async () => {
  const broken = { open() { throw Object.assign(new Error('kapalı'), { name: 'InvalidStateError' }); } };
  const r = await openStore({ indexedDB: broken, localStorage: new FakeLocalStorage() });
  assert.equal(r.store.kind, 'localstorage');
  assert.equal(r.error.message, 'kapalı');
});
