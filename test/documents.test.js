import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStore } from '../src/storage.js';
import { openLibrary, newId, docKey, histKey, KEY_INDEX, LEGACY_DOC, LEGACY_HIST } from '../src/documents.js';

let clock = 1_733_900_000_000;
const opts = () => ({ now: () => (clock += 1000) });

test('boş depoda tek, boş bir belge açılır', async () => {
  const store = createMemoryStore();
  const { library, report, error } = await openLibrary(store, opts());
  assert.equal(error, null);
  assert.ok(report.created);
  assert.equal(library.docs.length, 1);
  assert.equal(library.active, library.docs[0].id);
  assert.deepEqual((await library.load(library.active)).history, []);
  assert.ok(await store.get(KEY_INDEX, null));
});

test('eski tek belge ve geçmişi taşınır, eski anahtarlar yedek kalır', async () => {
  const store = createMemoryStore();
  const legacy = { title: 'Günlük', html: '<p>eski</p>', at: 1_700_000_000_000 };
  const hist = [{ id: 'x', at: 1, title: 'Günlük', html: '<p>e</p>', auto: true }];
  await store.set(LEGACY_DOC, legacy);
  await store.set(LEGACY_HIST, hist);
  const { library, report } = await openLibrary(store, opts());
  assert.ok(report.migrated);
  const id = library.active;
  const { doc, history } = await library.load(id);
  assert.equal(doc.html, '<p>eski</p>');
  assert.equal(doc.title, 'Günlük');
  assert.deepEqual(history, hist);
  assert.deepEqual(library.docs[0], { id, title: 'Günlük', created: legacy.at, updated: legacy.at });
  assert.deepEqual(await store.get(LEGACY_DOC, null), legacy, 'eski kopya silinmez');

  // İkinci açılış yeniden taşımaz
  const again = await openLibrary(store, opts());
  assert.ok(!again.report.migrated);
  assert.equal(again.library.docs.length, 1);
  assert.equal(again.library.active, id);
});

test('taşıma doğrulanamazsa yarım kopya bırakılmaz', async () => {
  const store = createMemoryStore();
  await store.set(LEGACY_DOC, { title: 'A', html: '<p>a</p>', at: 5 });
  const broken = { ...store, set: async (k, v) => (k.startsWith('defter:belge:') ? { ok: false, reason: 'quota' } : store.set(k, v)) };
  const res = await openLibrary(broken, opts());
  assert.equal(res.library, null);
  assert.ok(res.error);
  assert.deepEqual((await store.keys()).sort(), [LEGACY_DOC]);
});

test('belge yazmak dizindeki başlığı ve tarihi günceller; sıra en son değişen önce', async () => {
  const store = createMemoryStore();
  const { library } = await openLibrary(store, opts());
  const first = library.active;
  const second = await library.create({ title: 'İkinci', html: '<p>2</p>' });
  assert.equal(library.docs[0].id, second);
  await library.saveDoc(first, { title: 'Birinci', html: '<p>1</p>', at: clock + 10_000 });
  assert.equal(library.docs[0].id, first);
  assert.equal(library.docs[0].title, 'Birinci');
  const idx = await store.get(KEY_INDEX, null);
  assert.equal(idx.belgeler.find((d) => d.id === first).title, 'Birinci');
  assert.equal((await library.saveDoc('yokboyle1', { title: '', html: '' })).ok, false);
});

test('etkin belge seçimi kalıcıdır', async () => {
  const store = createMemoryStore();
  const { library } = await openLibrary(store, opts());
  const b = await library.create({ title: 'B' });
  assert.ok(await library.setActive(b));
  assert.equal((await openLibrary(store, opts())).library.active, b);
  assert.equal(await library.setActive('yokboyle1'), false);
});

test('silme: belge ve sürümleri gider, etkin olan silinirse öteki etkin olur, son belge silinirse yenisi açılır', async () => {
  const store = createMemoryStore();
  const { library } = await openLibrary(store, opts());
  const a = library.active;
  const b = await library.create({ title: 'B' });
  await library.saveHistory(b, [{ id: 's', html: '<p>s</p>' }]);
  await library.setActive(b);
  assert.ok(await library.remove(b));
  assert.equal(library.active, a);
  assert.equal(await store.get(docKey(b), null), null);
  assert.equal(await store.get(histKey(b), null), null);
  await library.remove(a);
  assert.equal(library.docs.length, 1);
  assert.notEqual(library.active, a);
});

test('dizin bozulursa belge anahtarlarından yeniden kurulur', async () => {
  const store = createMemoryStore();
  const { library } = await openLibrary(store, opts());
  const b = await library.create({ title: 'Kurtarılacak', html: '<p>k</p>' });
  await library.saveDoc(b, { title: 'Kurtarılacak', html: '<p>k</p>', at: clock + 99_999 });
  await store.set(KEY_INDEX, { bozuk: true });
  const { library: again, report } = await openLibrary(store, opts());
  assert.ok(report.rebuilt);
  assert.equal(again.docs.length, 2);
  assert.equal(again.active, b, 'en son değişen etkin olur');
});

test('dizinde olup anahtarı kaybolmuş belge ayıklanır', async () => {
  const store = createMemoryStore();
  const { library } = await openLibrary(store, opts());
  const b = await library.create({ title: 'B' });
  await store.delete(docKey(b));
  const { library: again, report } = await openLibrary(store, opts());
  assert.ok(report.rebuilt);
  assert.ok(!again.has(b));
});

test('allHtml görsel toplama için bütün belgeleri ve sürümleri verir, açık belgenin bellekteki halini kullanır', async () => {
  const store = createMemoryStore();
  const { library } = await openLibrary(store, opts());
  const a = library.active;
  await library.saveDoc(a, { title: '', html: '<p>a-depo</p>' });
  const b = await library.create({ html: '<p>b</p>' });
  await library.saveHistory(b, [{ html: '<p>b-eski</p>' }]);
  const all = await library.allHtml({ [a]: ['<p>a-bellek</p>'] });
  assert.deepEqual(all.sort(), ['<p>a-bellek</p>', '<p>b-eski</p>', '<p>b</p>'].sort());
});

test('kimlikler biçime uyar ve çakışmaz', () => {
  const ids = new Set(Array.from({ length: 500 }, () => newId(clock)));
  assert.equal(ids.size, 500);
  for (const id of ids) assert.match(id, /^[a-z0-9]{6,32}$/);
});
