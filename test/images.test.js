import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStore, createLocalStore } from '../src/storage.js';
import { createImageStore, referencedIds, dataUrlToBlob, blobToDataUrl, mapSources, IMAGE_PREFIX } from '../src/images.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

function setup(store = createMemoryStore()) {
  let n = 0;
  const made = [];
  const images = createImageStore(store, { createURL: (b) => (made.push(b), `blob:test/${++n}`), fetchURL: async () => dataUrlToBlob(GIF) });
  return { store, images, made };
}

class FakeLs {
  map = new Map();
  get length() { return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { return this.map.get(k) ?? null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

const img = (src) => {
  const el = { attrs: { src }, getAttribute: (n) => el.attrs[n] ?? null, setAttribute: (n, v) => (el.attrs[n] = v) };
  return el;
};

test('data: ↔ Blob gidiş dönüş', async () => {
  const blob = dataUrlToBlob(PNG);
  assert.equal(blob.type, 'image/png');
  assert.equal(await blobToDataUrl(blob), PNG);
  assert.equal(dataUrlToBlob('data:text/html;base64,PGI+'), null);
});

test('aynı görsel bir kez saklanır, kimlik içerikten gelir', async () => {
  const { store, images } = setup();
  const a = await images.put(dataUrlToBlob(PNG));
  const b = await images.put(dataUrlToBlob(PNG));
  assert.equal(a.id, b.id);
  assert.match(a.id, /^[0-9a-f]{64}$/);
  assert.equal(a.url, b.url);
  assert.deepEqual(await store.keys(), [IMAGE_PREFIX + a.id]);
});

test('editör → depo → editör → dışa aktarma', async () => {
  const { store, images } = setup();
  const { id, url } = await images.put(dataUrlToBlob(PNG));
  const editorHtml = `<p>a</p><p><img src="${url}" alt="x" class="img-center"></p><img src="https://ornek.com/a.png">`;
  const stored = images.toStored(editorHtml);
  assert.equal(stored, `<p>a</p><p><img src="gorsel:${id}" alt="x" class="img-center"></p><img src="https://ornek.com/a.png">`);
  assert.deepEqual([...referencedIds(stored)], [id]);

  // Yeni oturum: aynı depo, boş önbellek
  const fresh = setup(store).images;
  const shown = await fresh.toDisplay(stored);
  assert.match(shown, /src="blob:test\/1"/);
  assert.equal(fresh.toStored(shown), stored);
  const exported = await fresh.toExport(shown);
  assert.ok(exported.includes(`src="${PNG}"`));
  assert.ok(!exported.includes('gorsel:'));
});

test('depoda olmayan görsel gorsel: olarak kalır', async () => {
  const { images } = setup();
  const html = `<img src="gorsel:${'a'.repeat(64)}">`;
  assert.equal(await images.toDisplay(html), html);
});

test('adopt: data:, yabancı blob: ve gorsel: kaynakları depoya alınır', async () => {
  const { images } = setup();
  const known = await images.put(dataUrlToBlob(PNG));
  const list = [img(PNG), img('blob:baska/9'), img(known.url), img('https://ornek.com/x.png')];
  const res = await images.adopt(list);
  assert.equal(res.changed, 2);
  assert.equal(list[0].attrs.src, known.url, 'aynı içerik aynı adres');
  assert.match(list[1].attrs.src, /^blob:test\//);
  assert.equal(list[3].attrs.src, 'https://ornek.com/x.png');
});

test('extract: eski sürümdeki gömülü görseller gorsel: olur', async () => {
  const { store, images } = setup();
  const { html, ok } = await images.extract(`<img src="${PNG}"><img src="${PNG}"><img src="${GIF}">`);
  assert.ok(ok);
  assert.ok(!html.includes('data:'));
  assert.equal(referencedIds(html).size, 2);
  assert.equal((await store.keys()).length, 2);
});

test('collect: hiçbir yerde anılmayan görseller silinir, ensure geri yazar', async () => {
  const { store, images } = setup();
  const a = await images.put(dataUrlToBlob(PNG));
  const b = await images.put(dataUrlToBlob(GIF));
  await store.set('defter:belge', { html: 'başka anahtar' });
  const removed = await images.collect([`<img src="gorsel:${a.id}">`, '<p>yok</p>']);
  assert.equal(removed, 1);
  assert.deepEqual((await store.keys()).sort(), ['defter:belge', IMAGE_PREFIX + a.id].sort());
  // Geri al ile b editöre döndü: kayıtta yeniden yazılır.
  await images.ensure(images.toStored(`<img src="${b.url}">`));
  assert.ok((await store.keys()).includes(IMAGE_PREFIX + b.id));
});

test('localStorage deposunda görsel data: metni olarak saklanır', async () => {
  const store = createLocalStore(new FakeLs());
  const { images } = setup(store);
  const { id } = await images.put(dataUrlToBlob(PNG));
  assert.equal(await store.get(IMAGE_PREFIX + id, null), PNG);
  const fresh = setup(store).images;
  assert.ok((await fresh.toExport(`<img src="gorsel:${id}">`)).includes(PNG));
});

test('mapSources yalnız img src değerine dokunur', () => {
  const html = '<a href="x">x</a><img alt="y" src="a"><img src="b" class="c">';
  assert.equal(mapSources(html, (s) => s.toUpperCase()), '<a href="x">x</a><img alt="y" src="A"><img src="B" class="c">');
});
