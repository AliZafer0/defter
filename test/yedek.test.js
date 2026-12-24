import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStore } from '../src/storage.js';
import { openLibrary } from '../src/documents.js';
import { createImageStore, dataUrlToBlob, IMAGE_PREFIX } from '../src/images.js';
import { addSnapshot } from '../src/history.js';
import { createBackup, backupText, backupName, formatSize, readBackup, compareBackup, restoreBackup, BICIM, SURUM } from '../src/yedek.js';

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

// ---------- geri yükleme ----------

async function yedekli() {
  const a = await setup();
  const png = await a.images.put(dataUrlToBlob(PNG));
  const gezi = await a.library.create({ title: 'Gezi', html: `<p>Kapadokya</p><img src="gorsel:${png.id}">` });
  await a.library.saveHistory(gezi, addSnapshot([], { title: 'Gezi', html: '<p>ilk</p>', at: 5 }));
  const metin = backupText(await createBackup(a.library, a.images));
  return { ...a, metin, gezi, png };
}

test('readBackup: biçim, sürüm ve bozuk kayıtlar', async () => {
  const { metin } = await yedekli();
  const r = readBackup(metin);
  assert.equal(r.error, null);
  assert.deepEqual(r.backup.ozet, { belge: 2, surum: 1, gorsel: 1 });
  assert.equal(readBackup('{').error, 'Dosya okunamadı: geçerli bir JSON değil.');
  assert.equal(readBackup('{"bicim":"baska"}').error, 'Bu bir Defter yedeği değil.');
  assert.match(readBackup(JSON.stringify({ bicim: BICIM, surum: SURUM + 1, belgeler: [] })).error, /daha yeni/);
  const bozuk = JSON.parse(metin);
  bozuk.belgeler.push({ id: '../x', html: 1 }, { ...bozuk.belgeler[0] });
  bozuk.belgeler[0].history = [{ html: '<p>a</p>', at: 1 }, { html: 5 }];
  bozuk.belgeler[0].title = 'Çok\nsatırlı';
  bozuk.gorseller['../kotu'] = 'x';
  const r2 = readBackup(JSON.stringify(bozuk));
  assert.equal(r2.backup.belgeler.length, 2, 'bozuk ve yinelenen kimlik atlanır');
  assert.equal(r2.backup.belgeler[0].history.length, 1);
  assert.equal(r2.backup.belgeler[0].title, 'Çok satırlı');
  assert.equal(r2.warnings.length, 4);
});

test('ekle: yeni belgeler eklenir, aynısı atlanır, farklısı "(yedekten)" kopyası olur', async () => {
  const kaynak = await yedekli();
  const { backup } = readBackup(kaynak.metin);
  // hedef: kaynağın deposundan bağımsız yeni bir defter, aynı kimlikli bir belge farklı içerikle
  const hedef = await setup();
  await hedef.library.put({ id: kaynak.gezi, title: 'Gezi', html: '<p>değişmiş</p>', created: 1, updated: 2 });
  const cmp = await compareBackup(backup, hedef.library);
  assert.deepEqual(cmp.differs, [kaynak.gezi]);
  const r = await restoreBackup(backup, hedef.library, hedef.images, { mode: 'ekle', sanitize: (h) => h.replace(/<script.*?<\/script>/g, '') });
  assert.deepEqual([r.added, r.copied, r.skipped, r.removed, r.images, r.badImages], [1, 1, 0, 0, 1, 0]);
  const adlar = hedef.library.docs.map((d) => d.title).sort();
  assert.deepEqual(adlar, ['Gezi', 'Gezi (yedekten)', 'Hoş geldin', 'Hoş geldin']);
  const kopya = hedef.library.docs.find((d) => d.title === 'Gezi (yedekten)');
  const { doc, history } = await hedef.library.load(kopya.id);
  assert.match(doc.html, /gorsel:[0-9a-f]{64}/);
  assert.equal(history.length, 1);
  assert.ok(await hedef.images.blob(kaynak.png.id), 'görsel hedef depoda');
  // ikinci kez: hepsi aynı, hiçbir şey eklenmez
  const r2 = await restoreBackup(backup, hedef.library, hedef.images, { mode: 'ekle' });
  assert.equal(r2.skipped, 1);
});

test('değiştir: yedekteki belgeler kimlikleriyle yazılır, ötekiler silinir; HTML süzülür', async () => {
  const kaynak = await yedekli();
  const y = JSON.parse(kaynak.metin);
  y.belgeler[0].html += '<script>alert(1)</script>';
  const { backup } = readBackup(JSON.stringify(y));
  const hedef = await setup();
  const fazla = await hedef.library.create({ title: 'Silinecek', html: '<p>x</p>' });
  const r = await restoreBackup(backup, hedef.library, hedef.images, { mode: 'degistir', sanitize: (h) => h.replace(/<script.*?<\/script>/g, '') });
  assert.equal(r.removed, 2, 'hedefin hoş geldin belgesi ve fazla belge');
  assert.ok(!hedef.library.has(fazla));
  assert.deepEqual(hedef.library.docs.map((d) => d.id).sort(), backup.belgeler.map((d) => d.id).sort());
  for (const d of hedef.library.docs) assert.doesNotMatch((await hedef.library.load(d.id)).doc.html, /script/);
  const gezi = hedef.library.docs.find((d) => d.id === kaynak.gezi);
  assert.equal(gezi.created, backup.belgeler.find((d) => d.id === kaynak.gezi).created, 'tarihler korunur');
});

test('görsel kimliği içerikten yeniden alınır; tutmayan anış düzeltilir, bozuk görsel sayılır', async () => {
  const kaynak = await yedekli();
  const y = JSON.parse(kaynak.metin);
  const sahte = 'a'.repeat(64);
  y.gorseller = { [sahte]: PNG, ['b'.repeat(64)]: 'data:text/html;base64,PGI+' };
  y.belgeler.forEach((d) => (d.html = d.html.replace(kaynak.png.id, sahte)));
  const { backup } = readBackup(JSON.stringify(y));
  const hedef = await setup();
  const r = await restoreBackup(backup, hedef.library, hedef.images, { mode: 'ekle' });
  assert.deepEqual([r.images, r.badImages], [1, 1]);
  const gezi = hedef.library.docs.find((d) => d.title === 'Gezi');
  const html = (await hedef.library.load(gezi.id)).doc.html;
  assert.ok(html.includes(`gorsel:${kaynak.png.id}`) && !html.includes(sahte));
});
