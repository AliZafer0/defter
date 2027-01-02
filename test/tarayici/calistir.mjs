// Defter: gerçek tarayıcı testleri (başsız Chromium, CDP). Bağımlılık yok.
//   npm run test:tarayici      (CHROME_BIN, isteğe bağlı AXE_JS ve EKRAN_DIZINI)
//
// Uygulama, yayındaki CSP üstbilgisiyle aynı politika altında yerel bir sunucudan açılır; böylece CSP ihlali de
// hata sayılır. Her senaryoda konsol hatası, yakalanmamış istisna ve başarısız istek olmamalı.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tarayiciAc, calistirici, esit, dogru } from './cdp.mjs';

const KOK = fileURLToPath(new URL('../../', import.meta.url));
const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };
const EKRAN = process.env.EKRAN_DIZINI;
if (EKRAN) mkdirSync(EKRAN, { recursive: true });

const sunucu = createServer(async (req, res) => {
  const yol = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  const dosya = join(KOK, yol.endsWith('/') ? yol + 'index.html' : yol);
  try {
    if (!dosya.startsWith(KOK) || !(await stat(dosya)).isFile()) throw 0;
    // test sayfaları satır içi betik kullanır; CSP yalnız uygulamaya uygulanır
    const baslik = { 'content-type': TUR[extname(dosya)] || 'application/octet-stream', 'cache-control': 'no-store' };
    if (!yol.startsWith('/test/')) baslik['content-security-policy'] = CSP;
    res.writeHead(200, baslik);
    res.end(await readFile(dosya));
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('yok');
  }
});
await new Promise((r) => sunucu.listen(0, '127.0.0.1', r));
const ADRES = `http://127.0.0.1:${sunucu.address().port}`;
const gecici = mkdtempSync(join(tmpdir(), 'defter-t-'));

const tarayici = await tarayiciAc();
const t = calistirici({ sonra: () => tarayici.acikSayfalariKapat() });

async function uygulama(secenek = {}) {
  const s = await tarayici.sayfa(secenek);
  await s.c('Storage.clearDataForOrigin', { origin: ADRES, storageTypes: 'all' });
  await s.git(`${ADRES}/index.html`);
  await s.bekleKosul(`document.querySelector('#sayfa')?.isContentEditable && document.querySelector('#sayfa').textContent.length > 0`);
  return s;
}
const temiz = (s, ad) => esit(s.hatalar, [], `${ad}: konsol/ağ hatası`);
// Yeni Chrome sürümleri, sanitize() içindeki DOMParser belgesine sayfanın CSP'sini miras verir ve
// o (betiksiz, tarayıcı bağlamı olmayan) belgede ayrıştırılan olay özniteliklerini "engellendi" diye günlüğe yazar.
// Yalnız bu kaynaktan gelen satır içi işleyici raporu ayıklanır; işleyicinin CSP olmadan da çalışmadığı
// aşağıdaki "DOMParser ayrıştırması CSP olmadan da yük çalıştırmaz" testiyle ayrıca kanıtlanır.
const CSP_AYRISTIRMA = /^security: Executing inline event handler violates .* \S+\/src\/sanitize\.js$/s;
const temizCsp = (s, ad) => esit(s.hatalar.filter((h) => !CSP_AYRISTIRMA.test(h)), [], `${ad}: konsol/ağ hatası`);

for (const [ad, secenek] of [
  ['masaüstü 1440×900', { genislik: 1440, yukseklik: 900 }],
  ['telefon 390×844', { genislik: 390, yukseklik: 844, mobil: true, olcek: 3 }],
]) {
  await t.dene(`açılış ${ad}: hata yok, yatay taşma yok, axe ciddi ihlal yok`, async () => {
    const s = await uygulama(secenek);
    esit(await s.tasma(), 0, 'yatay taşma');
    const ax = await s.axe();
    if (ax) esit(ax, [], 'axe');
    if (EKRAN) await s.ekran(join(EKRAN, `defter-${secenek.mobil ? 'telefon' : 'masaustu'}.png`));
    temiz(s, ad);
    await s.kapat();
  });
}

for (const [ad, sayfa] of [
  ['temizleyici: 104 XSS vektörü (innerHTML ve insertHTML yolu)', 'temizleyici.html'],
  ['depo: IndexedDB sözleşmesi', 'depo.html'],
]) {
  await t.dene(ad, async () => {
    const s = await tarayici.sayfa();
    await s.git(`${ADRES}/test/tarayici/${sayfa}`);
    await s.bekleKosul(`document.querySelector('#ozet').dataset.durum !== 'calisiyor'`, { sure: 60000, aralik: 250 });
    const sonuc = await s.js(`({ durum: document.querySelector('#ozet').dataset.durum, metin: document.querySelector('#ozet').textContent, hata: [...document.querySelectorAll('li.hata')].map((l) => l.textContent.slice(0, 160)) })`);
    esit(sonuc.hata, [], sonuc.metin);
    esit(sonuc.durum, 'tamam', sonuc.metin);
    await s.kapat();
  });
}

await t.dene('DOMParser ayrıştırması CSP olmadan da yük çalıştırmaz (sanitize girdisi)', async () => {
  const s = await tarayici.sayfa();
  // /test/ altı CSP'sizdir: tarayıcının kendisi engellemediğinde de ayrıştırma belgesinde işleyici çalışmamalı
  await s.git(`${ADRES}/test/tarayici/temizleyici.html`);
  const sonuc = await s.js(`(async () => {
    window.vuruldu = 0; window.vur = () => window.vuruldu++;
    const { sanitize } = await import('/src/sanitize.js');
    const yukler = ['<img src=x onerror=vur()>', '<svg onload=vur()>', '<svg><animate onbegin=vur() attributeName=x dur=1s>',
      '<video><source onerror=vur()>', '<details open ontoggle=vur()>', '<body onload=vur()>', '<iframe srcdoc="<img src=x onerror=parent.vur()>">',
      '<object data=x onerror=vur()>', '<input autofocus onfocus=vur()>', '<style onload=vur()></style>', '<marquee onstart=vur()>'];
    const cikti = yukler.map((y) => sanitize(y));
    await new Promise((r) => setTimeout(r, 1500));
    return { vuruldu: window.vuruldu, olay: cikti.filter((c) => /\\son\\w+=/i.test(c)) };
  })()`);
  esit(sonuc.vuruldu, 0, 'ayrıştırma belgesinde yük çalıştı');
  esit(sonuc.olay, [], 'temizlenmiş çıktıda olay özniteliği kaldı');
  await s.kapat();
});

await t.dene('kötü niyetli yedek: sürüm kimliği ve başlıktaki yük çalışmaz, liste bozulmaz', async () => {
  const s = await uygulama();
  await s.js(`window.vuruldu = 0; window.vur = () => window.vuruldu++; 1`);
  const yukler = ['" autofocus onfocus="vur()" x="', '"><img src=x onerror=vur()>', "' onmouseover='vur()", '<svg onload=vur()>'];
  const yedek = {
    bicim: 'defter-yedek', surum: 1, etkin: 'abc123',
    belgeler: [{
      id: 'abc123', title: '<img src=x onerror=vur()>', html: '<p>Yedek</p>', created: 1, updated: 2,
      history: [
        ...yukler.map((id, i) => ({ id, at: 1_700_000_000_000 + i * 1000, title: `<img src=x onerror=vur()>${i}`, html: `<p>s${i}<img src=x onerror=vur()></p>`, label: '<b onclick=vur()>etiket</b>' })),
        { id: 'lq1x2y3z-ab12', at: 1_700_000_100_000, title: 'eski geçerli', html: '<p>eski</p>' },
      ],
    }],
    gorseller: {},
  };
  const dosya = join(gecici, 'kotu-yedek.json');
  writeFileSync(dosya, JSON.stringify(yedek));
  await s.dosyaSec('#yedek-dosya', [dosya]);
  await s.bekleKosul(`document.querySelector('#geri-yukle').open`);
  await s.js(`document.querySelector('input[name="geri-kip"][value="degistir"]').click(); document.querySelector('#geri-once').checked = false; 1`);
  await s.tikla('#geri-yukle-dugme');
  await s.bekleKosul(`/Yedek yüklendi/.test(document.body.innerText)`, { sure: 15000 });
  await s.tikla('[data-action="gecmis"]');
  await s.bekleKosul(`document.querySelectorAll('#surumler [data-surum]').length === 5`);
  // her düğmeye odaklan, üstüne gel, tıkla: olay özniteliği varsa çalışırdı
  const n = await s.js(`document.querySelectorAll('#surumler [data-surum]').length`);
  for (let i = 0; i < n; i++) {
    await s.js(`document.querySelectorAll('#surumler [data-surum]')[${i}].focus(); 1`);
    await s.tikla(`#surumler li:nth-child(${i + 1}) [data-surum]`);
  }
  await new Promise((r) => setTimeout(r, 500));
  const durum = await s.js(`({
    vuruldu: window.vuruldu,
    ozn: [...document.querySelectorAll('#surumler button')].map((b) => b.getAttributeNames().sort().join(',')),
    kimlik: [...document.querySelectorAll('#surumler [data-surum]')].map((b) => b.dataset.surum),
    gomulu: document.querySelectorAll('#surumler img, #surumler svg, #surumler b[onclick]').length,
    onizleme: document.querySelector('#onizleme').querySelectorAll('[onerror]').length,
  })`);
  esit(durum.vuruldu, 0, 'yük çalıştı');
  esit(durum.gomulu, 0, 'listede HTML öğesi oluştu');
  esit(durum.onizleme, 0, 'önizlemede olay özniteliği');
  for (const o of durum.ozn) dogru(['aria-pressed,data-surum,type', 'aria-label,class,data-sil,title,type'].includes(o), `beklenmeyen öznitelikler: ${o}`);
  for (const k of durum.kimlik) dogru(/^[A-Za-z0-9_-]{1,40}$/.test(k), `biçim dışı kimlik: ${k}`);
  dogru(durum.kimlik.includes('lq1x2y3z-ab12'), 'eski geçerli kimlik korunmadı');
  if (EKRAN) await s.ekran(join(EKRAN, 'defter-kotu-yedek-gecmis.png'));
  // img src=x önizlemede süzülür ama tarayıcı kırık görsel isteği yapmamalı; yine de 404 olursa hatayı ayır
  temizCsp(s, 'kötü yedek');
  await s.kapat();
});

await t.dene('ReDoS: iç içe yineleyici anında reddedilir, polinom ifade işçide süre aşımıyla durur, sayfa donmaz', async () => {
  const s = await uygulama();
  await s.js(`(() => { const ed = document.querySelector('#sayfa'); ed.focus(); const p = document.createElement('p'); p.textContent = 'a'.repeat(60000); ed.replaceChildren(p); ed.dispatchEvent(new InputEvent('input', { bubbles: true })); return 1; })()`);
  await s.tikla('[data-action="bul"]');
  await s.bekleKosul(`document.querySelector('#bul').open`);
  await s.js(`document.querySelector('#bul-ifade').click(); 1`);
  const ara = (q) => s.js(`(() => { const i = document.querySelector('#bul-metin'); i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`, 5000);

  const t0 = Date.now();
  await ara('(a+)+$');
  dogru(Date.now() - t0 < 1000, 'statik ret gecikti');
  esit(await s.js(`document.querySelector('#bul-sayi').textContent`), '!');
  dogru(/iç içe/.test(await s.js(`document.querySelector('#bul-sayi').title`)), 'neden gösterilmedi');

  await ara('a.*b');
  // işçi denerken sayfa yanıt vermeli: her değerlendirme 300 ms içinde dönmeli
  const son = Date.now() + 2500;
  let enUzun = 0;
  while (Date.now() < son) {
    const a = Date.now();
    await s.js('1', 5000);
    enUzun = Math.max(enUzun, Date.now() - a);
    await new Promise((r) => setTimeout(r, 100));
  }
  dogru(enUzun < 300, `sayfa ${enUzun} ms yanıt vermedi`);
  await s.bekleKosul(`document.querySelector('#bul-sayi').textContent === '!' && /yavaş/.test(document.querySelector('#bul-sayi').title)`, { sure: 4000 });

  await ara('a{3}');
  await s.bekleKosul(`/\\/20000$/.test(document.querySelector('#bul-sayi').textContent)`, { sure: 5000 });
  if (EKRAN) await s.ekran(join(EKRAN, 'defter-redos.png'));
  temiz(s, 'redos');
  await s.kapat();
});

await t.dene('klavye: Ctrl+F bul penceresini açar, odak arama kutusunda, Esc kapatır; odak görünür', async () => {
  const s = await uygulama();
  await s.js(`document.querySelector('#sayfa').focus(); 1`);
  await s.tus('f', { mod: 2 });
  await s.bekleKosul(`document.querySelector('#bul').open && document.activeElement?.id === 'bul-metin'`);
  await s.tus('Escape');
  await s.bekleKosul(`!document.querySelector('#bul').open`);
  // Tab ile ilk denetime gel, odak halkası görünür olmalı
  await s.js(`document.activeElement.blur(); 1`);
  await s.tus('Tab');
  const odak = await s.js(`(() => { const e = document.activeElement; const st = getComputedStyle(e); return { ad: e.tagName, gorunur: e.matches(':focus-visible') && (st.outlineStyle !== 'none' || st.boxShadow !== 'none') }; })()`);
  dogru(odak.ad !== 'BODY', 'Tab odak taşımadı');
  dogru(odak.gorunur, `odak görünmüyor (${odak.ad})`);
  temiz(s, 'klavye');
  await s.kapat();
});

await t.dene('service worker: bütün kabuk dosyaları (ifade işçisi dahil) önbelleğe kurulur, güncelleme ayrı önbellek', async () => {
  const s = await uygulama();
  const kur = (v) => s.js(`navigator.serviceWorker.register('sw.js${v}').then((r) => new Promise((ok, no) => { const w = r.installing || r.waiting || r.active; if (w.state === 'activated' || w.state === 'installed') return ok(1); w.addEventListener('statechange', () => (w.state === 'installed' || w.state === 'activated') ? ok(1) : w.state === 'redundant' ? no(new Error('kurulum başarısız (eksik dosya?)')) : 0); }))`, 30000);
  await kur('');
  const adlar = await s.js(`caches.keys()`);
  dogru(adlar.includes('defter-gelistirme'), `önbellek yok: ${adlar}`);
  const dosyalar = await s.js(`caches.open('defter-gelistirme').then((c) => c.keys()).then((k) => k.map((r) => new URL(r.url).pathname))`);
  for (const d of ['/index.html', '/src/main.js', '/src/find.js', '/src/ifade-isci.js']) dogru(dosyalar.includes(d), `önbellekte yok: ${d}`);
  await s.js(`navigator.serviceWorker.getRegistrations().then((rs) => Promise.all(rs.map((r) => r.unregister())))`);
  temiz(s, 'sw');
  await s.kapat();
});

await tarayici.kapat();
sunucu.close();
rmSync(gecici, { recursive: true, force: true });
const { basarisiz } = t.ozet();
process.exit(basarisiz ? 1 : 0);
