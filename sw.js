/*
 * Defter service worker: bağlantısız açılma.
 *
 * Kurulurken uygulamanın kabuğu (sayfa, modüller, stil, simgeler) sürüm adlı bir önbelleğe alınır. Sayfa önce
 * ağdan istenir; ağ yoksa ya da 4 saniyede yanıt gelmezse önbellekteki kabuk açılır. Modüller ve stil önbellekten
 * verilir: adresleri yayında sürüm eki taşır (?v=…), yeni sürüm yeni adres demektir. Belgeler zaten tarayıcıda
 * (IndexedDB) durduğu için kabuk açılınca Defter bağlantısız tam çalışır.
 *
 * Yeni sürüm kurulunca hemen devreye girmez, açık sekmeler eski sürümle çalışırken bekler. Sayfa kullanıcıya
 * "Yenile" önerir ve kabul edilince { tur: 'bekleme-bitir' } mesajı gönderir.
 *
 * Sürüm, kayıt adresinin ?v= ekinden okunur (pwa.js kaydeder, yayın betiği eki yazar). Ek yoksa (geliştirme)
 * "gelistirme" adı kullanılır. Yalnız bu kökene ve kapsama giden GET isteklerine karışılır; dış adresler
 * (belgedeki https görselleri) olduğu gibi ağa gider ve önbelleğe alınmaz.
 */
'use strict';

const ON_EK = 'defter-';
const SURUM = new URL(self.location.href).searchParams.get('v') || 'gelistirme';
const KABUK = ON_EK + SURUM;
const KAPSAM = new URL('./', self.location.href);
const AG_BEKLEME = 4000;

/** Sürüm ekiyle istenen dosyalar (yayın betiği bunlara ?v= ekler). */
const SURUMLU = [
  'assets/defter.css',
  'src/anahat.js', 'src/arac-cubugu.js', 'src/documents.js', 'src/find.js', 'src/highlight.js', 'src/history.js',
  'src/ifade-isci.js', 'src/images.js', 'src/kisayollar.js', 'src/main.js', 'src/markdown-oku.js', 'src/markdown.js', 'src/odak.js',
  'src/pwa.js', 'src/sanitize.js', 'src/sayim.js', 'src/sidebar.js', 'src/storage.js', 'src/tablo.js',
  'src/tabs.js', 'src/templates.js', 'src/yazdir.js', 'src/yedek.js',
];

/** Eksiz istenen dosyalar. */
const SABIT = [
  'index.html', 'manifest.webmanifest',
  'assets/ikon/ikon.svg', 'assets/ikon/ikon-32.png', 'assets/ikon/ikon-192.png', 'assets/ikon/apple-touch-icon.png',
  'assets/ikon/yeni-belge-96.png',
];

const ek = SURUM === 'gelistirme' ? '' : '?v=' + SURUM;
const DOSYALAR = [...SABIT, ...SURUMLU.map((d) => d + ek)].map((d) => new URL(d, KAPSAM).href);
const SAYFA = new URL('index.html', KAPSAM).href;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(KABUK).then((c) =>
      // cache: 'reload': tarayıcının HTTP önbelleğini atla, sunucudan taze al
      c.addAll(DOSYALAR.map((u) => new Request(u, { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((adlar) => Promise.all(adlar.filter((a) => a.startsWith(ON_EK) && a !== KABUK).map((a) => caches.delete(a))))
      .then(() => self.clients.claim()),
  );
});

// Yeni sürüm bekliyorsa sayfa "Yenile" deyince beklemeyi bitirir (pwa.js gönderir). Başka mesaj yok sayılır.
self.addEventListener('message', (e) => {
  if (e.data && e.data.tur === 'bekleme-bitir') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const istek = e.request;
  if (istek.method !== 'GET') return;
  const adres = new URL(istek.url);
  if (adres.origin !== KAPSAM.origin || !adres.pathname.startsWith(KAPSAM.pathname)) return;
  if (istek.mode === 'navigate') {
    e.respondWith(sayfa(istek));
    return;
  }
  const yol = adres.pathname.slice(KAPSAM.pathname.length);
  if (yol.startsWith('src/') || yol.startsWith('assets/') || yol === 'manifest.webmanifest') {
    e.respondWith(onbellekOnce(istek));
  }
});

/** Sayfa: önce ağ (en çok AG_BEKLEME ms), olmazsa önbellekteki kabuk. */
async function sayfa(istek) {
  const ag = fetch(istek);
  try {
    const yanit = await Promise.race([ag, new Promise((_, red) => setTimeout(() => red(new Error('zaman aşımı')), AG_BEKLEME))]);
    if (yanit.ok || yanit.status < 500) return yanit;
    throw new Error('sunucu hatası');
  } catch {
    const kabuk = await caches.match(SAYFA, { cacheName: KABUK });
    if (kabuk) return kabuk;
    return ag; // önbellek de yoksa ağın sonucu (hata dahil)
  }
}

/** Modül, stil, simge: önce önbellek; yoksa ağdan alıp (başarılıysa) önbelleğe yaz. */
async function onbellekOnce(istek) {
  const c = await caches.open(KABUK);
  const var_ = await c.match(istek);
  if (var_) return var_;
  const yanit = await fetch(istek);
  if (yanit.ok && yanit.type === 'basic') c.put(istek, yanit.clone());
  return yanit;
}
