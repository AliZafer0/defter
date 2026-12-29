import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { eylemAl, acilacaklar, pwaKur } from '../src/pwa.js';

const kok = new URL('../', import.meta.url);
const manifesto = JSON.parse(readFileSync(new URL('manifest.webmanifest', kok), 'utf8'));
const html = readFileSync(new URL('index.html', kok), 'utf8');

/** PNG'nin genişlik ve yüksekliği (IHDR). */
function pngBoyutu(yol) {
  const b = readFileSync(new URL(yol, kok));
  assert.equal(b.subarray(1, 4).toString(), 'PNG', yol);
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
}
function jpgBoyutu(yol) {
  const b = readFileSync(new URL(yol, kok));
  for (let i = 2; i < b.length; ) {
    const m = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xc2) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`;
    i += 2 + len;
  }
  throw new Error('SOF yok: ' + yol);
}

test('manifesto: kurulabilirlik için gereken alanlar', () => {
  for (const k of ['id', 'name', 'short_name', 'start_url', 'scope', 'display', 'icons', 'theme_color', 'background_color', 'lang']) {
    assert.ok(manifesto[k], k);
  }
  assert.equal(manifesto.display, 'standalone');
  assert.ok(manifesto.short_name.length <= 12, 'kısa ad ana ekranda kesilmesin');
  // start_url ve kısayollar kapsamın içinde
  const taban = new URL('https://ornek.test/defter/manifest.webmanifest');
  const kapsam = new URL(manifesto.scope, taban).href;
  assert.ok(new URL(manifesto.start_url, taban).href.startsWith(kapsam));
  for (const k of manifesto.shortcuts) assert.ok(new URL(k.url, taban).href.startsWith(kapsam), k.url);
  for (const f of manifesto.file_handlers) assert.ok(new URL(f.action, taban).href.startsWith(kapsam));
});

test('manifesto: simgeler var ve bildirilen boyutta', () => {
  const amaclar = new Set();
  for (const i of manifesto.icons) {
    assert.ok(existsSync(new URL(i.src, kok)), i.src);
    amaclar.add(`${i.purpose}:${i.sizes}`);
    if (i.type === 'image/png') assert.equal(pngBoyutu(i.src), i.sizes, i.src);
    if (i.type === 'image/svg+xml') assert.match(readFileSync(new URL(i.src, kok), 'utf8'), /^<svg[^>]*viewBox="0 0 512 512"/);
  }
  for (const gerekli of ['any:192x192', 'any:512x512', 'maskable:512x512']) assert.ok(amaclar.has(gerekli), gerekli);
  for (const k of manifesto.shortcuts) for (const i of k.icons) assert.equal(pngBoyutu(i.src), i.sizes);
  for (const e of manifesto.screenshots) assert.equal(jpgBoyutu(e.src), e.sizes, e.src);
  assert.deepEqual(manifesto.screenshots.map((e) => e.form_factor).sort(), ['narrow', 'wide']);
});

test('maskable simgenin içeriği güvenli alanda (merkezdeki %80 daire)', () => {
  const svg = readFileSync(new URL('assets/ikon/ikon-maskable.svg', kok), 'utf8');
  const s = Number(/scale\(([\d.]+)\)/.exec(svg)[1]);
  // defterin kutusu (92,36)–(420,500), (256,268) çevresinde ölçeklenip (256,252)'ye taşınır
  const kose = [[92, 36], [420, 36], [92, 500], [420, 500]].map(([x, y]) => [256 + (x - 256) * s, 252 + (y - 268) * s]);
  for (const [x, y] of kose) assert.ok(Math.hypot(x - 256, y - 256) <= 0.4 * 512, `${x},${y}`);
  assert.match(svg, /<rect width="512" height="512" fill="#[0-9a-f]{6}"\/>/, 'tam dolu zemin');
});

test('index.html manifestoya, simgelere ve tema rengine bağlı', () => {
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(html, /<link rel="apple-touch-icon" href="assets\/ikon\/apple-touch-icon\.png">/);
  assert.equal(pngBoyutu('assets/ikon/apple-touch-icon.png'), '180x180');
  assert.equal((html.match(/<meta name="theme-color"/g) || []).length, 2);
  assert.ok(html.includes(`content="${manifesto.theme_color}"`), 'açık temadaki renk manifestoyla aynı');
  assert.match(html, /<button type="button" id="kur-dugme" hidden/);
  assert.ok(!/data:image\/svg/.test(html), 'simge artık dosyadan; CSP img-src data: gerektirmez');
});

test('eylemAl yalnız bilinen eylemi döner', () => {
  assert.equal(eylemAl('?eylem=yeni'), 'yeni');
  assert.equal(eylemAl('?a=1&eylem=yeni'), 'yeni');
  assert.equal(eylemAl('?eylem=sil'), null);
  assert.equal(eylemAl(''), null);
  assert.equal(eylemAl('?eylem=yeni%3Cscript'), null);
});

test('acilacaklar: yalnız dosyalar, en çok 10', () => {
  const d = (kind) => ({ kind });
  assert.equal(acilacaklar(undefined).length, 0);
  assert.equal(acilacaklar([d('file'), d('directory'), null]).length, 1);
  assert.equal(acilacaklar(Array.from({ length: 25 }, () => d('file'))).length, 10);
});

/** Küçük sahte pencere: olay dinleyicileri, adres, geçmiş, launchQueue. */
function sahtePencere(search = '') {
  const dinleyici = {};
  const w = {
    location: { search, pathname: '/defter/', hash: '#x' },
    history: { replaceState: (_a, _b, url) => { w.yeniAdres = url; } },
    addEventListener: (ad, f) => { (dinleyici[ad] ??= []).push(f); },
    yay: async (ad, e) => { for (const f of dinleyici[ad] ?? []) await f(e); },
    launchQueue: { setConsumer: (f) => { w.tuketici = f; } },
  };
  return w;
}
function sahteDugme() {
  const d = { hidden: true, dinleyici: [] };
  d.addEventListener = (_ad, f) => d.dinleyici.push(f);
  d.tikla = () => Promise.all(d.dinleyici.map((f) => f()));
  return d;
}

test('pwaKur: kısayol yeni belge açar ve adresi temizler', () => {
  const w = sahtePencere('?eylem=yeni');
  let yeni = 0;
  pwaKur({ ac: async () => {}, yeni: async () => { yeni++; }, say: () => {}, dugme: null }, w);
  assert.equal(yeni, 1);
  assert.equal(w.yeniAdres, '/defter/#x');
  const w2 = sahtePencere('');
  pwaKur({ ac: async () => {}, yeni: async () => { yeni++; }, say: () => {}, dugme: null }, w2);
  assert.equal(yeni, 1);
});

test('pwaKur: ilişkilendirilmiş dosyalar sırayla açılır, hata duyurulur', async () => {
  const w = sahtePencere();
  const acilan = [];
  const mesaj = [];
  pwaKur({ ac: async (f) => { if (f.name === 'bozuk.md') throw new Error('x'); acilan.push(f.name); }, yeni: async () => {}, say: (m) => mesaj.push(m), dugme: null }, w);
  const h = (name) => ({ kind: 'file', getFile: async () => ({ name }) });
  await w.tuketici({ files: [h('a.md'), h('bozuk.md'), h('b.txt')] });
  assert.deepEqual(acilan, ['a.md', 'b.txt']);
  assert.deepEqual(mesaj, ['Dosya açılamadı.']);
});

test('pwaKur: kurulum düğmesi öneri gelince görünür, kullanılınca gizlenir', async () => {
  const w = sahtePencere();
  const d = sahteDugme();
  const mesaj = [];
  pwaKur({ ac: async () => {}, yeni: async () => {}, say: (m) => mesaj.push(m), dugme: d }, w);
  assert.equal(d.hidden, true);
  let engellendi = false;
  let soruldu = 0;
  await w.yay('beforeinstallprompt', { preventDefault: () => { engellendi = true; }, prompt: async () => { soruldu++; }, userChoice: Promise.resolve({ outcome: 'dismissed' }) });
  assert.equal(engellendi, true);
  assert.equal(d.hidden, false);
  await d.tikla();
  assert.equal(soruldu, 1);
  assert.equal(d.hidden, true);
  assert.match(mesaj.at(-1), /iptal/);
  await d.tikla();
  assert.equal(soruldu, 1, 'öneri bir kez kullanılır');
  await w.yay('appinstalled');
  assert.equal(mesaj.at(-1), 'Defter uygulama olarak kuruldu.');
});
