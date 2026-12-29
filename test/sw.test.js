import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { swUygun, swKaydet, baglantiIzle, SW_ADRESI } from '../src/pwa.js';

const kok = new URL('../', import.meta.url);
const kaynak = readFileSync(new URL('sw.js', kok), 'utf8');

/** sw.js'deki bir dizi sabitinin öğeleri. */
function dizi(ad) {
  const m = new RegExp(`const ${ad} = \\[([\\s\\S]*?)\\];`).exec(kaynak);
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}

test('önbellek listesi: bütün modüller var, listedeki her dosya depoda', () => {
  const moduller = readdirSync(new URL('src/', kok)).filter((d) => d.endsWith('.js')).map((d) => 'src/' + d).sort();
  const surumlu = dizi('SURUMLU');
  assert.deepEqual(surumlu.filter((d) => d.startsWith('src/')).sort(), moduller, 'yeni modül sw.js listesine eklenmeli');
  for (const d of [...surumlu, ...dizi('SABIT')]) assert.ok(existsSync(new URL(d, kok)), d);
  // index.html'in bağlandığı simgeler ve stil kabukta
  const html = readFileSync(new URL('index.html', kok), 'utf8');
  for (const [, href] of html.matchAll(/<link rel="(?:icon|apple-touch-icon|stylesheet|manifest)" href="([^"]+)"/g)) {
    assert.ok([...surumlu, ...dizi('SABIT')].includes(href), href);
  }
});

/** sw.js'yi sahte bir service worker ortamında çalıştırır. */
function ortam(adres = 'https://ornek.test/defter/sw.js?v=abc123def0', { ag } = {}) {
  const dinleyici = {};
  const onbellekler = new Map();
  const alinan = [];
  const ac = (ad) => {
    if (!onbellekler.has(ad)) onbellekler.set(ad, new Map());
    const m = onbellekler.get(ad);
    const anahtar = (r) => (typeof r === 'string' ? r : r.url);
    return {
      addAll: async (istekler) => { for (const r of istekler) { alinan.push(r); m.set(r.url, { govde: 'önbellek:' + r.url, ok: true }); } },
      match: async (r) => m.get(anahtar(r)),
      put: async (r, y) => { m.set(anahtar(r), y); },
    };
  };
  const caches = {
    open: async (ad) => ac(ad),
    keys: async () => [...onbellekler.keys()],
    delete: async (ad) => onbellekler.delete(ad),
    match: async (u, { cacheName }) => onbellekler.get(cacheName)?.get(u),
  };
  const ctx = {
    self: { location: { href: adres }, addEventListener: (ad, f) => { dinleyici[ad] = f; }, clients: { claim: async () => { ctx.talep = true; } } },
    caches,
    URL,
    Request: class { constructor(url, o) { this.url = url; this.cache = o?.cache; } },
    fetch: ag ?? (async (r) => ({ ok: true, status: 200, type: 'basic', govde: 'ağ:' + r.url, clone() { return this; } })),
    setTimeout: (f) => { f(); return 0; }, // ağ beklemesi hemen dolar
    Promise,
    Error,
  };
  vm.runInNewContext(kaynak, ctx);
  const olay = async (ad, ek = {}) => {
    let bekle = null;
    let yanit;
    const e = { ...ek, waitUntil: (p) => { bekle = p; }, respondWith: (p) => { yanit = p; } };
    dinleyici[ad](e);
    await bekle;
    return yanit === undefined ? undefined : await yanit;
  };
  return { olay, onbellekler, alinan, ctx };
}

const istek = (url, o = {}) => ({ url, method: 'GET', mode: 'cors', ...o });

test('kurulum: kabuk sürüm adlı önbelleğe, modüller sürüm ekiyle, HTTP önbelleği atlanarak', async () => {
  const o = ortam();
  await o.olay('install');
  assert.deepEqual([...o.onbellekler.keys()], ['defter-abc123def0']);
  const adresler = o.alinan.map((r) => r.url);
  assert.ok(adresler.includes('https://ornek.test/defter/index.html'));
  assert.ok(adresler.includes('https://ornek.test/defter/src/main.js?v=abc123def0'));
  assert.ok(adresler.includes('https://ornek.test/defter/assets/defter.css?v=abc123def0'));
  assert.ok(adresler.includes('https://ornek.test/defter/manifest.webmanifest'));
  assert.ok(o.alinan.every((r) => r.cache === 'reload'));
  assert.ok(adresler.every((a) => a.startsWith('https://ornek.test/defter/')));
});

test('geliştirmede (ek yok) sürüm adı ve eksiz adresler', async () => {
  const o = ortam('https://ornek.test/defter/sw.js');
  await o.olay('install');
  assert.deepEqual([...o.onbellekler.keys()], ['defter-gelistirme']);
  assert.ok(o.alinan.some((r) => r.url === 'https://ornek.test/defter/src/main.js'));
});

test('etkinleşince eski Defter önbellekleri silinir, başkalarına dokunulmaz', async () => {
  const o = ortam();
  for (const ad of ['defter-eski1', 'defter-abc123def0', 'baska-uygulama']) await o.ctx.caches.open(ad);
  await o.olay('activate');
  assert.deepEqual([...o.onbellekler.keys()].sort(), ['baska-uygulama', 'defter-abc123def0']);
  assert.equal(o.ctx.talep, true);
});

test('sayfa: bağlantı varken ağdan, yokken önbellekteki kabuk', async () => {
  const cevrimici = ortam();
  await cevrimici.olay('install');
  const y1 = await cevrimici.olay('fetch', { request: istek('https://ornek.test/defter/?eylem=yeni', { mode: 'navigate' }) });
  assert.equal(y1.govde, 'ağ:https://ornek.test/defter/?eylem=yeni');

  const kopuk = ortam(undefined, { ag: async () => { throw new TypeError('Failed to fetch'); } });
  await kopuk.olay('install');
  const y2 = await kopuk.olay('fetch', { request: istek('https://ornek.test/defter/?eylem=yeni', { mode: 'navigate' }) });
  assert.equal(y2.govde, 'önbellek:https://ornek.test/defter/index.html');

  const yavas = ortam(undefined, { ag: () => new Promise(() => {}) });
  await yavas.olay('install');
  const y3 = await yavas.olay('fetch', { request: istek('https://ornek.test/defter/', { mode: 'navigate' }) });
  assert.equal(y3.govde, 'önbellek:https://ornek.test/defter/index.html', 'yanıt gecikirse kabuk');

  const hatali = ortam(undefined, { ag: async () => ({ ok: false, status: 503 }) });
  await hatali.olay('install');
  const y4 = await hatali.olay('fetch', { request: istek('https://ornek.test/defter/', { mode: 'navigate' }) });
  assert.equal(y4.govde, 'önbellek:https://ornek.test/defter/index.html', 'sunucu hatasında kabuk');
});

test('modüller önce önbellekten; olmayan ağdan alınıp saklanır', async () => {
  let cagri = 0;
  const o = ortam(undefined, { ag: async (r) => { cagri++; return { ok: true, status: 200, type: 'basic', govde: 'ağ:' + r.url, clone() { return this; } }; } });
  await o.olay('install');
  const y = await o.olay('fetch', { request: istek('https://ornek.test/defter/src/main.js?v=abc123def0') });
  assert.equal(y.govde, 'önbellek:https://ornek.test/defter/src/main.js?v=abc123def0');
  assert.equal(cagri, 0);
  const ekran = 'https://ornek.test/defter/assets/ekran/genis.jpg';
  assert.equal((await o.olay('fetch', { request: istek(ekran) })).govde, 'ağ:' + ekran);
  assert.equal((await o.olay('fetch', { request: istek(ekran) })).govde, 'ağ:' + ekran);
  assert.equal(cagri, 1, 'ikinci istek önbellekten');
});

test('dış adreslere, başka yollara ve GET dışı isteklere karışılmaz', async () => {
  const o = ortam();
  await o.olay('install');
  for (const r of [
    istek('https://baska.test/resim.png'),
    istek('https://ornek.test/baska-uygulama/src/main.js'),
    istek('https://ornek.test/defter/src/main.js', { method: 'POST' }),
    istek('https://ornek.test/defter-sahte/', { mode: 'navigate' }),
  ]) {
    assert.equal(await o.olay('fetch', { request: r }), undefined, r.url);
  }
});

// ------------------------------------------------------------ kayıt (pwa.js)

function pencere({ protokol = 'https:', denetleyici = null, kaydet } = {}) {
  const dinleyici = {};
  return {
    location: { protocol: protokol },
    navigator: { serviceWorker: { controller: denetleyici, register: kaydet ?? (async (u, o) => ({ u, o, installing: null })) } },
    addEventListener: (ad, f) => { (dinleyici[ad] ??= []).push(f); },
    yay: (ad) => (dinleyici[ad] ?? []).forEach((f) => f()),
  };
}

test('swUygun: yalnız HTTPS ve destek varsa', () => {
  assert.equal(swUygun(pencere()), true);
  assert.equal(swUygun(pencere({ protokol: 'http:' })), false);
  assert.equal(swUygun({ location: { protocol: 'https:' }, navigator: {} }), false);
  assert.equal(swUygun({ location: { protocol: 'https:' } }), false);
});

test('swKaydet: kapsam, önbelleksiz güncelleme ve ilk kurulum duyurusu', async () => {
  const durum = { dinleyici: null, state: 'installing', addEventListener: (_a, f) => { durum.dinleyici = f; } };
  let alinan;
  const mesaj = [];
  const w = pencere({ kaydet: async (u, o) => { alinan = { u, o }; return { installing: durum }; } });
  await swKaydet((m) => mesaj.push(m), w);
  assert.deepEqual(alinan, { u: SW_ADRESI, o: { scope: './', updateViaCache: 'none' } });
  durum.state = 'activated';
  durum.dinleyici();
  assert.deepEqual(mesaj, ['Defter artık bağlantı olmadan da açılır.']);

  const mesaj2 = [];
  await swKaydet((m) => mesaj2.push(m), pencere({ denetleyici: {}, kaydet: async () => ({ installing: durum }) }));
  assert.deepEqual(mesaj2, [], 'güncellemede duyuru yok');

  assert.equal(await swKaydet(() => {}, pencere({ kaydet: async () => { throw new Error('SecurityError'); } })), null);
  assert.equal(await swKaydet(() => {}, pencere({ protokol: 'http:' })), null);
});

test('baglantiIzle: kopunca ve gelince duyurur', () => {
  const w = pencere();
  const mesaj = [];
  baglantiIzle((m) => mesaj.push(m), w);
  w.yay('offline');
  w.yay('online');
  assert.match(mesaj[0], /Bağlantı yok/);
  assert.equal(mesaj[1], 'Bağlantı geri geldi.');
});
