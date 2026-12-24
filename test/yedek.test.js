import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStore } from '../src/storage.js';
import { openLibrary } from '../src/documents.js';
import { createImageStore, dataUrlToBlob, IMAGE_PREFIX } from '../src/images.js';
import { addSnapshot } from '../src/history.js';
import { createBackup, backupText, backupName, formatSize, BICIM, SURUM } from '../src/yedek.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

async function setup() {
  const store = createMemoryStore();
  let t = 1_700_000_000_000;
  const now = () => (t += 1000);
  const { library } = await openLibrary(store, { now, welcome: { title: 'Hoş geldin', html: '<p>Merhaba</p>' } });
  const images = createImageStore(store, { createURL: () => 'blob:x' });
  return { store, library, images, now };
}

test('bütün belgeler, sürümleri ve anılan görseller tek yedekte; görsel bir kez', async () => {
  const { store, library, images, now } = await setup();
  const png = await images.put(dataUrlToBlob(PNG));
  const gif = await images.put(dataUrlToBlob(GIF));
  const ilk = library.active;
  const ikinci = await library.create({ title: 'Gezi notları', html: `<p>Kapadokya</p><img src="gorsel:${png.id}"><img src="gorsel:${png.id}">` });
  // Sürümde kalan eski görsel de yedeğe girer; hiç anılmayan görsel girmez.
  let h = addSnapshot([], { title: 'Gezi notları', html: `<img src="gorsel:${gif.id}">`, at: now() });
  h = addSnapshot(h, { title: 'Gezi', html: '<p>ilk</p>', at: now() });
  await library.saveHistory(ikinci, h);
  const yalniz = await images.put(dataUrlToBlob('data:image/gif;base64,R0lGODlhAgACAAAAACw='));
  void yalniz;
  // Depoda olmayan görsel "eksik"e yazılır.
  const kayip = 'f'.repeat(64);
  await library.saveDoc(ilk, { title: 'Hoş geldin', html: `<p>Merhaba</p><img src="gorsel:${kayip}">` });

  const y = await createBackup(library, images, { now: () => Date.UTC(2026, 11, 24, 9, 30) });
  assert.equal(y.bicim, BICIM);
  assert.equal(y.surum, SURUM);
  assert.equal(y.olusturma, '2026-12-24T09:30:00.000Z');
  assert.equal(y.etkin, ilk);
  assert.deepEqual(y.belgeler.map((d) => d.title).sort(), ['Gezi notları', 'Hoş geldin']);
  const gezi = y.belgeler.find((d) => d.id === ikinci);
  assert.equal(gezi.history.length, 2);
  assert.match(gezi.html, /gorsel:[0-9a-f]{64}/);
  assert.deepEqual(Object.keys(y.gorseller).sort(), [png.id, gif.id].sort());
  assert.equal(y.gorseller[png.id], PNG);
  assert.equal(y.gorseller[gif.id], GIF);
  assert.deepEqual(y.eksik, [kayip]);
  assert.deepEqual(y.ozet, { belge: 2, surum: 2, gorsel: 2 });
  assert.ok((await store.keys()).some((k) => k.startsWith(IMAGE_PREFIX)));
});

test('editördeki kaydedilmemiş hal yedeğe girer, depo değişmez', async () => {
  const { library, images } = await setup();
  const id = library.active;
  const y = await createBackup(library, images, { current: { id, title: 'Yeni ad', html: '<p>henüz kaydedilmedi</p>' } });
  assert.equal(y.belgeler[0].title, 'Yeni ad');
  assert.equal(y.belgeler[0].html, '<p>henüz kaydedilmedi</p>');
  assert.equal((await library.load(id)).doc.html, '<p>Merhaba</p>');
});

test('dosya metni geçerli JSON, nesneyle aynı; belge başına bir satır', async () => {
  const { library, images } = await setup();
  await library.create({ title: 'Satır\nsonu "tırnak" </script>', html: '<p>a\nb</p>' });
  const png = await images.put(dataUrlToBlob(PNG));
  await library.create({ title: 'Görselli', html: `<img src="gorsel:${png.id}">` });
  const y = await createBackup(library, images);
  const metin = backupText(y);
  assert.deepEqual(JSON.parse(metin), y);
  const satirlar = metin.split('\n');
  assert.equal(satirlar.filter((l) => l.startsWith('{"id":')).length, 3);
  assert.ok(metin.endsWith('}\n'));
  // Görselsiz yedek de geçerli
  const bos = { ...y, gorseller: {} };
  assert.deepEqual(JSON.parse(backupText(bos)), bos);
});

test('dosya adı yerel tarihle, boyut okunur', () => {
  assert.equal(backupName(new Date(2026, 11, 4, 23, 59).getTime()), 'defter-yedek-2026-12-04.json');
  assert.equal(formatSize(512), '512 B');
  assert.equal(formatSize(2048), '2 KB');
  assert.equal(formatSize(1.5 * 1048576), '1,5 MB');
});
