// Defter: bağımlılıksız zengin metin editörü.
// Biçimlendirme tarayıcının düzenleme komutlarıyla (execCommand) yapılır; böylece geri al/yinele
// yığını korunur. Dışarıdan gelen her HTML sanitize.js'ten geçer. Belge ve sürümler storage.js üzerinden
// IndexedDB'de (yoksa localStorage'da) saklanır.

import { sanitize } from './sanitize.js';
import { highlight, escapeHtml } from './highlight.js';
import { applyEdits, buildPattern, expandReplacement, ifadeRiski, runMatches, textRuns } from './find.js';
import { addSnapshot, removeSnapshot, formatTime } from './history.js';
import { TEMPLATES } from './templates.js';
import { openStore, createMemoryStore } from './storage.js';
import { openLibrary, cleanTitle } from './documents.js';
import { coordinateTabs } from './tabs.js';
import { createImageStore } from './images.js';
import { createBackup, backupText, backupName, formatSize, readBackup, compareBackup, restoreBackup } from './yedek.js';
import { createSidebar } from './sidebar.js';
import { toMarkdown } from './markdown.js';
import { fromMarkdown } from './markdown-oku.js';
import {
  IZGARA, SINIR, bosTablo, metindenTablo, hucreSirasi,
  duzle, sutunHizasi, satirEkle, sutunEkle, satirSil, sutunSil, satirTasi, sutunTasi, hizala, baslikDegistir, modeldenHtml,
} from './tablo.js';
import { anaHat, gorunur, etkinBaslik, blokBasligi, bolumTasi, baslikMetni, imza } from './anahat.js';
import { tercihOku, daktiloKaydir, blokSirasi, solukKurali } from './odak.js';
import { kisayolAra, birlesimMetni, tusAdi, macMi, yardimTusuMu } from './kisayollar.js';
import { aracCubugu } from './arac-cubugu.js';
import { say as sayim, sayici, sozcukSay, sure, sureMetni, hedefDurumu, ozet, hedefleriOku, hedefYaz, sayi, KONUSMA_HIZI } from './sayim.js';
import { pwaKur } from './pwa.js';
import { yazdirAyarlari, sayfaKurali, govdeSiniflari, pdfAdi } from './yazdir.js';

const $ = (s, root = document) => root.querySelector(s);
const editor = $('#sayfa');
const titleInput = $('#baslik');
const statusEl = $('#durum');
const duyuruEl = $('#duyuru');
const countEl = $('#sayac-metin');

const MAX_IMAGE = 1600;

const WELCOME = `<h1>Defter</h1>
<p>Tarayıcıda çalışan, sade bir yazı defteri. Yazdıkların <strong>kendiliğinden kaydedilir</strong> ve yalnız bu tarayıcıda kalır.</p>
<ul>
  <li>Üstteki araç çubuğuyla biçimlendir; <b>Şablonlar</b>'dan hazır bir düzenle başla.</li>
  <li>Görselleri sürükleyip bırak ya da yapıştır.</li>
  <li><kbd>Ctrl</kbd>+<kbd>F</kbd> ile bul ve değiştir, <kbd>Ctrl</kbd>+<kbd>S</kbd> ile sürüm kaydet.</li>
</ul>
<pre><code data-lang="js">// Kod blokları kendiliğinden renklenir
const selam = (ad) =&gt; \`Merhaba, \${ad}!\`;</code></pre>
<p>Bu metni silip yazmaya başlayabilirsin.</p>`;

// ---------- Depolama ----------
const { store, migration, error: storeError } = await openStore();
if (storeError) console.warn('Defter: IndexedDB kullanılamadı, yedek depo:', store.kind, storeError);
if (migration?.moved.length) console.info('Defter: localStorage verisi IndexedDB\'ye taşındı:', migration.moved);
// Tarayıcıdan, yer daralınca bu sitenin verisini silmemesini iste (izin verilmezse bir şey değişmez).
if (store.kind === 'indexeddb') navigator.storage?.persist?.().catch(() => {});

/**
 * Alt çubuktaki durum metni. Ekran okuyucuya ayrı, gizli bir canlı bölgeden duyurulur; otomatik kayıt gibi
 * sık ve önemsiz mesajlar `sessiz` verilir, yalnız görünür (yoksa her birkaç saniyede bir okunurdu).
 */
function say(text, sessiz = false) {
  statusEl.textContent = text;
  if (!sessiz) duyur(text);
}
/** Ekran okuyucuya kısa bir duyuru. Aynı metin art arda gelse de okunsun diye sonuna görünmez boşluk eklenir. */
function duyur(text) {
  duyuruEl.textContent = duyuruEl.textContent === text ? `${text}\u00a0` : text;
}

// Belgeler (documents.js): her belge ve geçmişi kendi anahtarında. Eski tek belge ilk açılışta taşınır;
// aynı anda açılan iki sekme ikişer kez taşımasın diye bu adım kilit altında yapılır.
const openDocs = (s) => (navigator.locks ? navigator.locks.request('defter:kutuphane', () => openLibrary(s)) : openLibrary(s));
let { library, report: libReport, error: libError } = await openDocs(store).catch((error) => ({ library: null, error }));
if (libReport?.migrated) console.info('Defter: tek belge çoklu belge düzenine taşındı (eski anahtarlar yedek olarak duruyor).');
if (!library) {
  // Taşıma doğrulanamadı ya da depo yazmıyor: eski veriye dokunmadan bellekte boş bir belgeyle aç.
  console.error('Defter: belgeler açılamadı', libError);
  ({ library } = await openLibrary(createMemoryStore()));
}
let docId = library.active;
let history = (await library.load(docId)).history;

// Görseller belgeden ayrı saklanır (images.js): depodaki HTML gorsel:<id>, editördeki blob: adresi taşır.
const images = createImageStore(store);
/** Editörün depoya yazılacak hali. */
const storedHTML = () => images.toStored(editor.innerHTML);
/** Depodaki ya da dışarıdan gelen HTML'i editöre koyar; görselleri depodan açar, gömülü olanları depoya alır. */
async function setEditor(html) {
  editor.innerHTML = await images.toDisplay(sanitize(html));
  return adoptImages();
}
/** Editördeki data: ve yabancı blob: görselleri depoya alır. Değişiklik olduysa true. */
async function adoptImages() {
  const res = await images.adopt(editor.querySelectorAll('img'));
  if (res.failed === 'quota') say('Görsel saklanamadı: tarayıcı deposu dolu. İndir ile yedek al.');
  return res.changed > 0;
}

// Kullanılmayan görselleri toplama: yalnız yazar sekme, kayıtlardan bir süre sonra.
let collectTimer = 0;
function scheduleCollect() {
  if (role !== 'yazar') return;
  clearTimeout(collectTimer);
  collectTimer = setTimeout(() => {
    if (role !== 'yazar') return;
    // Bütün belgelerin ve sürümlerinin anmadığı görseller silinir; açık belgenin bellekteki hali esas alınır.
    library
      .allHtml({ [docId]: [storedHTML(), ...history.map((s) => s.html)] })
      .then((htmls) => images.collect(htmls))
      .then((n) => n && console.info(`Defter: kullanılmayan ${n} görsel silindi.`));
  }, 5000);
}

// ---------- Sekmeler ----------
// Aynı belge birden çok sekmede açıksa yalnız biri yazar; ötekiler salt okunur izler (tabs.js).
let role = 'yazar';
let tabs = null;
let sidebar = null;
/** Son yazılan (ya da depodan okunan) hal; aynıysa kaydetme atlanır. */
let lastSaved = { id: null, title: null, html: null };
const markLoaded = () => (lastSaved = { id: docId, title: titleInput.value, html: storedHTML() });
const READER_TEXT = 'Bu belge başka bir sekmede açık. Burada yalnız okuyabilirsin; orada yazılanlar buraya da gelir.';
/** İzleyici sekmede düzenleme denemesini durdurur. */
function readOnly() {
  if (role === 'yazar') return false;
  say('Salt okunur: düzenlemek için "Burada düzenle".');
  return true;
}

/**
 * Geçmişi yazar. Depo dolarsa en eski sürümleri atarak yeniden dener ve kaç sürümün atıldığını döner;
 * başka bir hatada sürüm atılmaz.
 */
async function persistHistory() {
  if (role !== 'yazar') return 0;
  const before = history.length;
  for (;;) {
    const res = await library.saveHistory(docId, history);
    if (res.ok || res.reason !== 'quota' || history.length <= 1) break;
    history = history.slice(0, Math.ceil(history.length / 2));
  }
  scheduleCollect();
  return before - history.length;
}

/** Anlık görüntü alır; gerçekten yeni bir sürüm eklendiyse true. */
function snapshot(label = '', auto = false) {
  if (role !== 'yazar') return false;
  const before = history[0]?.id;
  history = addSnapshot(history, { title: titleInput.value, html: storedHTML(), auto, label });
  const added = history[0]?.id !== before;
  if (added) {
    persistHistory().then((dropped) => {
      if (dropped) say(`Depo dolu: en eski ${dropped} sürüm silindi. İndir ile yedek almayı unutma.`);
    });
  }
  return added;
}

let saveTimer = 0;
function changed() {
  if (readOnly()) return;
  say('Kaydediliyor…', true);
  updateCount();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 600);
}

/**
 * Belgeyi hemen yazar. Yazma işlemi çağrı anında başlar (sayfa kapanırken de tamamlanması için);
 * sonuç geldiğinde durum satırı güncellenir.
 */
function saveNow(force = false) {
  clearTimeout(saveTimer);
  if (role !== 'yazar' && force !== true) return Promise.resolve(false);
  const at = Date.now();
  const html = storedHTML();
  // Geri al ile dönen görsel toplanmış olabilir: bellekteki kopyası yeniden yazılır.
  const title = titleInput.value;
  const id = docId;
  // Değişmeyen belge yazılmaz: yalnız açıp geçmek listedeki "son değişiklik" sırasını bozmasın.
  if (lastSaved.id === id && lastSaved.title === title && lastSaved.html === html) {
    if (statusEl.textContent === 'Kaydediliyor…') say('Kaydedildi', true);
    return Promise.resolve(true);
  }
  const pending = images.ensure(html).then(() => library.saveDoc(id, { title, html, at }));
  snapshot('', true); // geçmiş bellekte hemen güncellenir (geçmiş penceresi beklemeden görsün), ayrı yazılır
  return pending.then((res) => {
    if (!res.ok) {
      say(res.reason === 'quota'
        ? 'Kaydedilemedi: tarayıcı deposu dolu. Büyük görselleri silip İndir ile yedek al.'
        : 'Kaydedilemedi: tarayıcı deposuna yazılamadı. İndir ile yedek al.');
      return false;
    }
    lastSaved = { id, title, html };
    tabs?.announceSave(at);
    sidebar?.render();
    scheduleCollect();
    // Depo kapalıysa uyarı duyurulur; olağan kayıt yalnız görünür (her birkaç saniyede bir okunmasın).
    if (role === 'yazar') {
      if (store.kind === 'memory') say('Tarayıcı deposu kapalı: yazdıkların sayfa kapanınca silinir. İndir ile yedek al.');
      else {
        say(`Kaydedildi · ${formatTime(at)}${hedefMesaji ? ` · ${hedefMesaji}` : ''}`, true);
        if (hedefMesaji) duyur(hedefMesaji);
      }
    }
    hedefMesaji = '';
    return true;
  });
}

// ---------- Sayım ve yazma hedefi ----------
const HEDEF_ANAHTARI = 'defter:hedef';
const sayimPencere = $('#sayim');
const hedefGirdi = $('#hedef-girdi');
const hedefCubuk = $('#sayac .hedef-cubuk');
let sonSayim = sayim('');
let sayimKare = 0;
let hedefMesaji = '';
let hedefeUlasti = null;          // { id, tamam }: hedef geçişini yalnız yazarken bir kez duyur
const oturumBasi = new Map();     // belge → bu sayfa açıldığında kaç sözcüktü

function hedefler() {
  try { return hedefleriOku(localStorage.getItem(HEDEF_ANAHTARI)); } catch { return {}; }
}
const hedef = () => hedefler()[docId] || 0;
function hedefKaydet(deger) {
  const yeni = hedefYaz(hedefler(), docId, deger, new Set(library.docs.map((d) => d.id)));
  try { localStorage.setItem(HEDEF_ANAHTARI, JSON.stringify(yeni)); } catch { /* özel kip: bu oturumda da tutulmaz */ }
  hedefeUlasti = null;
  sayimGoster();
}

/** Editördeki seçimin sözcük sayısı; seçim yoksa ya da editörde değilse null. */
function seciliSozcuk() {
  const sel = getSelection();
  if (!sel.rangeCount || sel.isCollapsed || !inEditor(sel.anchorNode) || !inEditor(sel.focusNode)) return null;
  return sozcukSay(sel.toString());
}

function sayimGoster() {
  const h = hedef();
  const secili = seciliSozcuk();
  countEl.textContent = ozet(sonSayim, h, secili);
  const d = hedefDurumu(sonSayim.sozcuk, h);
  hedefCubuk.hidden = !d;
  if (d) {
    hedefCubuk.firstElementChild.style.width = `${d.oran * 100}%`;
    hedefCubuk.classList.toggle('tamam', d.tamam);
    // "Kaydediliyor…" ardından gelen kayıt mesajı bunu ezmesin: mesaj kayıtla birlikte söylenir.
    if (hedefeUlasti?.id === docId && d.tamam && !hedefeUlasti.tamam) hedefMesaji = `Hedefe ulaştın: ${sayi(sonSayim.sozcuk)} sözcük.`;
    hedefeUlasti = { id: docId, tamam: d.tamam };
  }
  if (sayimPencere.open) sayimPenceresiDoldur(secili);
}

function sayimPenceresiDoldur(secili = seciliSozcuk()) {
  const s = sonSayim;
  const bas = oturumBasi.get(docId) ?? s.sozcuk;
  const fark = s.sozcuk - bas;
  const satirlar = [
    ['Sözcük', sayi(s.sozcuk)],
    ['Karakter', sayi(s.karakter)],
    ['Boşluksuz karakter', sayi(s.bosluksuz)],
    ['Cümle', sayi(s.cumle)],
    ['Paragraf', sayi(s.paragraf)],
    ['Okuma süresi', sureMetni(sure(s.sozcuk))],
    ['Sesli okuma', sureMetni(sure(s.sozcuk, KONUSMA_HIZI))],
    ['Bu oturumda', `${fark > 0 ? '+' : fark < 0 ? '−' : ''}${sayi(Math.abs(fark))} sözcük`],
  ];
  const dl = $('#sayim-tablo');
  dl.replaceChildren(...satirlar.flatMap(([ad, deger]) => {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = ad;
    dd.textContent = deger;
    return [dt, dd];
  }));
  const seciliEl = $('#sayim-secili');
  seciliEl.hidden = secili == null;
  if (secili != null) seciliEl.textContent = `Seçili kısım: ${sayi(secili)} sözcük.`;
  const d = hedefDurumu(s.sozcuk, hedef());
  const ilerleme = $('#hedef-ilerleme');
  ilerleme.hidden = !d;
  if (d) {
    ilerleme.value = d.oran;
    ilerleme.textContent = `%${d.yuzde}`;
    ilerleme.setAttribute('aria-valuetext', d.tamam ? 'Hedefe ulaşıldı' : `%${d.yuzde}, ${sayi(d.kalan)} sözcük kaldı`);
  }
}

function sayimPenceresiAc() {
  const h = hedef();
  hedefGirdi.value = h ? sayi(h) : '';
  sayimPenceresiDoldur();
  sayimPencere.showModal();
}

/** Satır önbellekli sayıcı: yazarken yalnız değişen satırlar yeniden sayılır (sayim.js). */
const belgeSayimi = sayici();
let sayimSuresi = 0;
/**
 * Sayımı bir sonraki karede yapar. Sayım uzun sürüyorsa (çok büyük belge: innerText ve satır bölme birkaç
 * milisaniye) her karede değil, yazarken en çok 300 ms'de bir yapılır; böylece tuş ile ekran arası kısalır.
 */
function updateCount() {
  if (sayimKare) return;
  const say = () => {
    sayimKare = 0;
    const bas = performance.now();
    sonSayim = belgeSayimi(editor.innerText || '');
    sayimSuresi = performance.now() - bas;
    if (!oturumBasi.has(docId)) oturumBasi.set(docId, sonSayim.sozcuk);
    sayimGoster();
  };
  sayimKare = sayimSuresi > 8 ? setTimeout(say, 300) : requestAnimationFrame(say);
  anaHatPlanla();
}

$('#sayac').addEventListener('click', sayimPenceresiAc);
hedefGirdi.addEventListener('input', () => hedefKaydet(hedefGirdi.value));
hedefGirdi.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); sayimPencere.close(); }
});
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'l') {
    e.preventDefault();
    if (sayimPencere.open) sayimPencere.close();
    else if (!document.querySelector('dialog[open]')) sayimPenceresiAc();
  }
});

// ---------- Seçim ----------
let savedRange = null;
const inEditor = (node) => node && editor.contains(node.nodeType === 1 ? node : node.parentNode);

document.addEventListener('selectionchange', () => {
  const sel = getSelection();
  if (sel.rangeCount && inEditor(sel.anchorNode)) {
    savedRange = sel.getRangeAt(0).cloneRange();
    reflectState();
  }
  seciliPlanla();
});
let seciliZaman = 0;
let seciliVardi = false;
/** Seçim değişince alt çubuk seçili sözcükleri gösterir; sürüklerken her olayda değil, kısa aralıkla. */
function seciliPlanla() {
  clearTimeout(seciliZaman);
  seciliZaman = setTimeout(() => {
    const var_ = seciliSozcuk() != null;
    if (var_ || seciliVardi) sayimGoster();
    seciliVardi = var_;
  }, 120);
}

/** Editöre odaklanıp son seçimi geri yükler (pencerelerden komut verirken). */
function restoreSelection() {
  editor.focus({ preventScroll: true });
  const sel = getSelection();
  if (savedRange && inEditor(savedRange.startContainer)) {
    sel.removeAllRanges();
    sel.addRange(savedRange);
  } else if (!inEditor(sel.anchorNode)) {
    const r = document.createRange();
    r.selectNodeContents(editor);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }
}

function exec(cmd, value = null) {
  restoreSelection();
  document.execCommand(cmd, false, value);
  changed();
}

const insertHTML = (html) => exec('insertHTML', html);

function closestIn(node, selector) {
  const el = node?.nodeType === 1 ? node : node?.parentElement;
  const found = el?.closest(selector);
  return found && editor.contains(found) ? found : null;
}

// ---------- Araç çubuğu ----------
document.execCommand('styleWithCSS', false, true);
document.execCommand('defaultParagraphSeparator', false, 'p');

for (const btn of document.querySelectorAll('[data-cmd]')) {
  btn.addEventListener('mousedown', (e) => e.preventDefault()); // seçim kaybolmasın
  btn.addEventListener('click', () => exec(btn.dataset.cmd));
}

const blockSelect = $('#blok');
blockSelect.addEventListener('change', () => exec('formatBlock', blockSelect.value));

const sizeSelect = $('#boyut');
sizeSelect.addEventListener('change', () => {
  const size = sizeSelect.value;
  sizeSelect.value = '';
  restoreSelection();
  const sel = getSelection();
  if (!size || !sel.rangeCount || sel.isCollapsed) return say('Boyut için önce metin seç.');
  const holder = document.createElement('div');
  holder.appendChild(sel.getRangeAt(0).cloneContents());
  insertHTML(`<span style="font-size: ${size}">${sanitize(holder.innerHTML)}</span>`);
});

$('#yazi-rengi').addEventListener('input', (e) => exec('foreColor', e.target.value));
$('#vurgu-rengi').addEventListener('input', (e) => exec('hiliteColor', e.target.value));

const STATE_CMDS = ['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList', 'justifyLeft', 'justifyCenter', 'justifyRight'];
function reflectState() {
  for (const cmd of STATE_CMDS) {
    const btn = $(`[data-cmd="${cmd}"]`);
    let on = false;
    try {
      on = document.queryCommandState(cmd);
    } catch {}
    btn?.setAttribute('aria-pressed', String(on));
  }
  const block = closestIn(getSelection().anchorNode, 'h1,h2,h3,blockquote,p');
  const tag = block?.tagName.toLowerCase();
  blockSelect.value = ['h1', 'h2', 'h3', 'blockquote'].includes(tag) ? tag : 'p';
}

// ---------- Kod blokları ----------
function codeFromSelection() {
  restoreSelection();
  const sel = getSelection();
  const text = sel.rangeCount && !sel.isCollapsed ? sel.toString() : '';
  insertHTML(`<pre><code data-lang="kod">${highlight(text || '// kod')}</code></pre><p><br></p>`);
}

/** İmlecin içinde olmadığı kod bloklarını yeniden renklendirir. */
function refreshCode(all = false) {
  const active = all ? null : closestIn(getSelection().anchorNode, 'pre');
  for (const code of editor.querySelectorAll('pre code')) {
    if (active && active.contains(code)) continue;
    const html = highlight(code.textContent);
    if (code.innerHTML !== html) code.innerHTML = html;
  }
}

editor.addEventListener('keydown', (e) => {
  const pre = closestIn(getSelection().anchorNode, 'pre');
  if (!pre) return;
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    // bloktan çık: ardındaki paragrafa geç (yoksa oluştur)
    e.preventDefault();
    let next = pre.nextElementSibling;
    if (!next) {
      next = document.createElement('p');
      next.innerHTML = '<br>';
      pre.after(next);
    }
    const r = document.createRange();
    r.setStart(next, 0);
    r.collapse(true);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
    refreshCode(true);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    document.execCommand('insertText', false, '\n');
  } else if (e.key === 'Tab') {
    e.preventDefault();
    document.execCommand('insertText', false, '  ');
  }
});

// ---------- Görseller ----------
/** Görseli en çok 1600 piksele küçültüp Blob olarak döndürür. */
async function imageBlob(file) {
  if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) throw new Error('desteklenmeyen biçim');
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size < 300_000) return new Blob([file], { type: file.type });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('çizilemedi'))), type, 0.85));
}

async function insertImages(files) {
  if (readOnly()) return;
  const picked = [...files].filter((f) => f.type.startsWith('image/'));
  if (!picked.length) return;
  say('Görsel ekleniyor…');
  let html = '';
  for (const file of picked) {
    try {
      const res = await images.put(await imageBlob(file));
      if (!res.ok) say(res.reason === 'quota' ? 'Görsel saklanamadı: tarayıcı deposu dolu.' : `${file.name} saklanamadı.`);
      html += `<p><img src="${res.url}" alt="${escapeHtml(file.name.replace(/\.[^.]+$/, ''))}" class="img-center"></p>`;
    } catch (err) {
      console.warn('Defter: görsel eklenemedi', file.name, err);
      say(`${file.name} eklenemedi.`);
    }
  }
  if (html) insertHTML(html);
}

$('#gorsel-dosya').addEventListener('change', (e) => {
  insertImages(e.target.files);
  e.target.value = '';
});

editor.addEventListener('dragover', (e) => {
  if ([...e.dataTransfer.types].includes('Files')) {
    e.preventDefault();
    editor.classList.add('birak');
  }
});
editor.addEventListener('dragleave', () => editor.classList.remove('birak'));
editor.addEventListener('drop', (e) => {
  editor.classList.remove('birak');
  if (!e.dataTransfer.files.length) return;
  e.preventDefault();
  const pos = document.caretRangeFromPoint?.(e.clientX, e.clientY);
  if (pos) savedRange = pos;
  insertImages(e.dataTransfer.files);
});

// Görsel seçimi: tıklanan görselin üstünde küçük bir araç çubuğu
const imgBar = $('#gorsel-bar');
let selectedImg = null;
let gorselKlavyeyle = false;
function selectImage(img, klavyeyle = false) {
  selectedImg?.classList.remove('secili');
  selectedImg = img;
  gorselKlavyeyle = !!img && klavyeyle;
  if (!img) return void (imgBar.hidden = true);
  img.classList.add('secili');
  const hiza = ['left', 'center', 'right'].find((h) => img.classList.contains(`img-${h}`)) ?? '';
  for (const b of imgBar.querySelectorAll('[data-img="left"], [data-img="center"], [data-img="right"]')) b.setAttribute('aria-pressed', String(b.dataset.img === hiza));
  for (const b of imgBar.querySelectorAll('[data-w]')) b.setAttribute('aria-pressed', String(b.dataset.w === (img.style.width || '')));
  const paper = $('#kagit').getBoundingClientRect();
  const r = img.getBoundingClientRect();
  imgBar.hidden = false;
  imgBar.style.top = `${r.top - paper.top + 8}px`;
  imgBar.style.left = `${Math.max(8, r.left - paper.left + 8)}px`;
}
editor.addEventListener('click', (e) => selectImage(e.target.tagName === 'IMG' ? e.target : null));

/** Seçim tam olarak tek bir görseli kapsıyorsa o görsel (klavyeyle Shift+ok ile seçilir). */
function secimdekiGorsel() {
  const sel = getSelection();
  if (!sel.rangeCount || document.activeElement !== editor) return null;
  const r = sel.getRangeAt(0);
  if (r.startContainer !== r.endContainer || r.endOffset - r.startOffset !== 1 || r.startContainer.nodeType !== 1) return null;
  const n = r.startContainer.childNodes[r.startOffset];
  return n?.tagName === 'IMG' && editor.contains(n) ? n : null;
}
document.addEventListener('selectionchange', () => {
  const img = secimdekiGorsel();
  if (img && img !== selectedImg) {
    selectImage(img, true);
    duyur(`Görsel seçildi${img.alt ? `: ${img.alt}` : ''}. Görsel araçları için Alt+F10.`);
  } else if (!img && gorselKlavyeyle && document.activeElement === editor) {
    selectImage(null);
  }
});
/** Görseli seçime alır (çubuktan Esc ile dönünce). */
function gorseliSec(img) {
  const r = document.createRange();
  r.selectNode(img);
  editor.focus({ preventScroll: true });
  const sel = getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
}
/** İmleci düğümün önüne koyar (görsel silinmeden önce). */
function imleciKoy(node) {
  const r = document.createRange();
  r.setStartBefore(node);
  r.collapse(true);
  editor.focus({ preventScroll: true });
  const sel = getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
  savedRange = r.cloneRange();
}
$('#gorsel-aciklama-metin').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault(); // "dialog" yöntemli formda Enter ilk düğmeye (Vazgeç) basardı
    $('#gorsel-aciklama').close('kaydet');
  }
});
function gorselAciklama(img) {
  const girdi = $('#gorsel-aciklama-metin');
  girdi.value = img.getAttribute('alt') ?? '';
  openDialog('gorsel-aciklama', (v) => {
    if (v !== 'kaydet' || !img.isConnected) return;
    img.setAttribute('alt', girdi.value.trim().replace(/\s+/g, ' '));
    changed();
    say(girdi.value.trim() ? 'Görsel açıklaması kaydedildi.' : 'Görsel süs olarak işaretlendi (açıklama boş).');
  });
}
imgBar.addEventListener('mousedown', (e) => e.preventDefault());
imgBar.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn || !selectedImg) return;
  if (btn.dataset.img === 'sil') {
    const sonraki = selectedImg;
    selectImage(null);
    imleciKoy(sonraki);
    sonraki.remove();
    duyur('Görsel silindi.');
  } else if (btn.dataset.img === 'aciklama') {
    return gorselAciklama(selectedImg);
  } else if (btn.dataset.img) {
    selectedImg.classList.remove('img-left', 'img-center', 'img-right');
    selectedImg.classList.add(`img-${btn.dataset.img}`);
    selectImage(selectedImg);
  } else if ('w' in btn.dataset) {
    selectedImg.style.width = btn.dataset.w;
    if (!btn.dataset.w) selectedImg.removeAttribute('style');
    selectImage(selectedImg);
  }
  changed();
});
document.addEventListener('keydown', (e) => {
  if (selectedImg && (e.key === 'Delete' || e.key === 'Backspace') && !e.target.closest('input, textarea')) {
    e.preventDefault();
    selectedImg.remove();
    selectImage(null);
    changed();
  }
});

// ---------- Yapıştırma ----------
editor.addEventListener('paste', (e) => {
  const data = e.clipboardData;
  if (!data) return;
  e.preventDefault();
  if (data.files.length) return void insertImages(data.files);
  const html = data.getData('text/html');
  const text = data.getData('text/plain');
  const node = getSelection().anchorNode;
  // Sekmeli satırlar (Excel, uçbirim) ve Markdown tablo metni tablo olur; tabloyu kendisi taşıyan HTML olduğu gibi gelir.
  if (!closestIn(node, 'pre, td, th') && !/<table[\s>]/i.test(html)) {
    const tablo = metindenTablo(text);
    if (tablo && tabloEkle(tablo)) return say('Tablo olarak yapıştırıldı. Düz metin istiyorsan Ctrl+Z ile geri al.');
  }
  if (closestIn(node, 'pre') || !html) document.execCommand('insertText', false, text);
  else document.execCommand('insertHTML', false, sanitize(html));
  changed();
  // Yapıştırılan gömülü görseller depoya alınır, editörde blob: adresiyle kalır.
  adoptImages().then((moved) => moved && changed());
});

editor.addEventListener('input', () => {
  changed();
  clearTimeout(codeTimer);
  codeTimer = setTimeout(() => refreshCode(), 800);
});
let codeTimer = 0;
editor.addEventListener('blur', () => refreshCode(true));
titleInput.addEventListener('input', () => {
  document.title = titleInput.value ? `${titleInput.value} · Defter` : 'Defter';
  changed();
});

// ---------- Yazdırma ----------
// Seçimler (kâğıt, kenar, sayfa numarası…) saklanır ve her yazdırmadan önce uygulanır: Yazdır düğmesi de
// tarayıcının Ctrl+P'si de aynı yoldan geçer. @page kuralı oluşturulmuş bir stil sayfasına yazılır; CSS'e
// giden her değer src/yazdir.js'te izin listesinden seçilir, belge adı yalnız textContent ile girer.
const YAZDIR_TERCIH = 'defter:yazdir';
const yazdirStili = (() => {
  if ('adoptedStyleSheets' in Document.prototype && 'replaceSync' in CSSStyleSheet.prototype) {
    const sayfa = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sayfa];
    return (css) => sayfa.replaceSync(css);
  }
  const stil = document.head.appendChild(document.createElement('style'));
  return (css) => { stil.textContent = css; };
})();
function yazdirTercihi() {
  try { return yazdirAyarlari(localStorage.getItem(YAZDIR_TERCIH)); } catch { return yazdirAyarlari(null); }
}
function yazdirTercihiKaydet(a) {
  try { localStorage.setItem(YAZDIR_TERCIH, JSON.stringify(a)); } catch { /* özel kip: bu oturumda varsayılanlar */ }
}
const YAZDIR_SINIFLARI = ['yazdir-adresler', 'yazdir-bolum-sayfa'];
addEventListener('beforeprint', () => {
  const a = yazdirTercihi();
  refreshCode(true);
  yazdirStili(sayfaKurali(a));
  document.body.classList.remove(...YAZDIR_SINIFLARI);
  document.body.classList.add(...govdeSiniflari(a));
  const ad = titleInput.value.trim();
  $('#yazdir-baslik').textContent = a.baslik ? ad : '';
  document.title = pdfAdi(ad); // "PDF olarak kaydet" dosya adını buradan önerir
});
addEventListener('afterprint', () => {
  document.body.classList.remove(...YAZDIR_SINIFLARI);
  $('#yazdir-baslik').textContent = '';
  document.title = titleInput.value ? `${titleInput.value} · Defter` : 'Defter';
});

// ---------- Pencereler ----------
function openDialog(id, onClose) {
  const dialog = $(`#${id}`);
  dialog.showModal();
  dialog.addEventListener('close', () => onClose?.(dialog.returnValue), { once: true });
  return dialog;
}

const SAFE_LINK = /^(https?:\/\/|mailto:)/i;
function linkDialog() {
  const sel = getSelection();
  const selected = sel.rangeCount && inEditor(sel.anchorNode) ? sel.toString() : '';
  const existing = closestIn(sel.anchorNode, 'a');
  $('#baglanti-url').value = existing?.getAttribute('href') || '';
  $('#baglanti-metin').value = selected;
  $('#baglanti-hata').hidden = true;
  openDialog('baglanti', (v) => {
    if (v !== 'ekle') return;
    let url = $('#baglanti-url').value.trim();
    if (url && !/^[a-z]+:/i.test(url)) url = (url.includes('@') ? 'mailto:' : 'https://') + url;
    if (!SAFE_LINK.test(url)) return say('Bağlantı eklenmedi: yalnız http, https ve mailto.');
    const text = $('#baglanti-metin').value.trim();
    restoreSelection();
    if (getSelection().isCollapsed || (text && text !== selected)) {
      insertHTML(`<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(text || url)}</a>`);
    } else {
      exec('createLink', url);
      const a = closestIn(getSelection().anchorNode, 'a');
      a?.setAttribute('target', '_blank');
      a?.setAttribute('rel', 'noopener noreferrer');
    }
  });
}

function tableDialog() {
  $('#tablo-ust').checked = $('#tablo-secici-ust').checked;
  openDialog('tablo', (v) => {
    if (v !== 'ekle') return;
    const rows = Math.min(SINIR.satir, Math.max(1, Number($('#tablo-satir').value) || 1));
    const cols = Math.min(SINIR.sutun, Math.max(1, Number($('#tablo-sutun').value) || 1));
    tabloEkle(bosTablo(rows, cols, $('#tablo-ust').checked));
  });
}

/**
 * Tabloyu imlecin yerine ekler. Tablo başlığın, liste maddesinin, alıntının, kod bloğunun ya da başka bir
 * tablonun içine girmez (geçersiz iç içe yapı olur): içinde bulunulan en dış bloğun ardına konur.
 * Seçili metin silinmez, tablo seçimin sonuna gelir. İmleç ilk hücreye geçer. Ctrl+Z geri alır.
 */
function tabloEkle(html) {
  if (readOnly()) return false;
  restoreSelection();
  const sel = getSelection();
  const engel = closestIn(sel.anchorNode, 'table, pre, h1, h2, h3, h4, h5, h6, li, blockquote');
  const r = document.createRange();
  let yer = null;
  // Tablonun ardındaki boş paragraf imlecin tablodan çıkabileceği yer içindir; ardında zaten paragraf
  // olacaksa eklenmez. (Eklendikten sonra silmek tarayıcının geri al kaydını bozar.)
  let ardindaParagraf = false;
  if (engel) {
    // İki blok arasına konan imleci tarayıcı en yakın metne (sonraki liste maddesine, ya da boş başlığın
    // içine) kaydırır. Bu yüzden önce bloğun ardına gerçek bir boş paragraf konur, tablo onun yerine girer.
    let kok = engel;
    while (kok.parentNode !== editor) kok = kok.parentNode;
    ardindaParagraf = kok.nextElementSibling?.tagName === 'P';
    yer = document.createElement('p');
    yer.innerHTML = '<br>';
    kok.after(yer);
    r.setStart(yer, 0);
  } else {
    r.setStart(sel.focusNode, sel.focusOffset);
    if (!sel.isCollapsed) {
      const g = sel.getRangeAt(0);
      r.setStart(g.endContainer, g.endOffset);
    }
    // paragrafın ortasındaysak bölünen ikinci yarı tablonun ardında kalır
    const blok = closestIn(r.startContainer, 'p, div');
    if (blok && blok !== editor) {
      const kalan = document.createRange();
      kalan.setStart(r.startContainer, r.startOffset);
      kalan.setEnd(blok, blok.childNodes.length);
      ardindaParagraf = kalan.toString().length > 0 || blok.nextElementSibling?.tagName === 'P';
    }
  }
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
  const govde = ardindaParagraf ? html.replace(/<p><br><\/p>$/, '') : html;
  document.execCommand('insertHTML', false, govde.replace('<table>', '<table data-yeni="">'));
  const t = editor.querySelector('table[data-yeni]');
  if (yer?.isConnected && !yer.textContent && yer.nextElementSibling === t) yer.remove();
  if (t) {
    t.removeAttribute('data-yeni');
    hucreyeGit(t.querySelector('th, td'));
  }
  changed();
  return true;
}

/** İmleci hücreye koyar; hücrede metin varsa içeriği seçer (yazınca yerine geçsin). */
function hucreyeGit(h) {
  if (!h) return;
  const r = document.createRange();
  if (h.textContent.trim()) r.selectNodeContents(h);
  else {
    r.setStart(h, 0);
    r.collapse(true);
  }
  getSelection().removeAllRanges();
  getSelection().addRange(r);
  (h.scrollIntoViewIfNeeded || h.scrollIntoView).call(h, false);
}

// Izgara seçici: araç çubuğundaki ▦ düğmesinin altında, üstüne gelince ya da oklarla boyut seçilir.
const secici = $('#tablo-secici');
const izgara = $('#tablo-izgara');
const seciciUst = $('#tablo-secici-ust');
const tabloDugme = $('#tablo-dugme');
izgara.innerHTML = Array.from({ length: IZGARA.satir * IZGARA.sutun }, (_, i) =>
  `<span data-s="${Math.floor(i / IZGARA.sutun) + 1}" data-k="${(i % IZGARA.sutun) + 1}"></span>`).join('');
izgara.style.setProperty('--sutun', IZGARA.sutun);
const boyut = { s: 3, k: 3 };
function boyutGoster() {
  for (const c of izgara.children) c.classList.toggle('secili', c.dataset.s <= boyut.s && c.dataset.k <= boyut.k);
  const metin = `${seciciUst.checked ? 'Başlık + ' : ''}${boyut.s} satır × ${boyut.k} sütun`;
  $('#tablo-boyut').textContent = metin;
  izgara.setAttribute('aria-valuetext', metin);
}
function seciciAc() {
  if (readOnly()) return;
  if (!secici.hidden) return seciciKapat();
  const b = tabloDugme.getBoundingClientRect();
  secici.hidden = false;
  const w = secici.offsetWidth;
  secici.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, b.left + scrollX))}px`;
  secici.style.top = `${b.bottom + scrollY + 6}px`;
  boyut.s = 3;
  boyut.k = 3;
  boyutGoster();
  tabloDugme.setAttribute('aria-expanded', 'true');
  izgara.focus();
}
function seciciKapat(editoreDon = true) {
  if (secici.hidden) return;
  secici.hidden = true;
  tabloDugme.setAttribute('aria-expanded', 'false');
  if (editoreDon) restoreSelection();
}
function seciciEkle() {
  seciciKapat(false);
  tabloEkle(bosTablo(boyut.s, boyut.k, seciciUst.checked));
}
izgara.addEventListener('pointermove', (e) => {
  const c = e.target.closest('[data-s]');
  if (!c || (+c.dataset.s === boyut.s && +c.dataset.k === boyut.k)) return;
  boyut.s = +c.dataset.s;
  boyut.k = +c.dataset.k;
  boyutGoster();
});
izgara.addEventListener('click', (e) => e.target.closest('[data-s]') && seciciEkle());
izgara.addEventListener('keydown', (e) => {
  const d = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[e.key];
  if (d) {
    e.preventDefault();
    boyut.s = Math.min(IZGARA.satir, Math.max(1, boyut.s + d[0]));
    boyut.k = Math.min(IZGARA.sutun, Math.max(1, boyut.k + d[1]));
    boyutGoster();
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    seciciEkle();
  }
});
seciciUst.addEventListener('change', boyutGoster);
secici.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    seciciKapat();
  }
});
$('#tablo-diger').addEventListener('click', () => {
  seciciKapat(false);
  $('#tablo-satir').value = boyut.s;
  $('#tablo-sutun').value = boyut.k;
  tableDialog();
});
document.addEventListener('pointerdown', (e) => {
  if (!secici.hidden && !secici.contains(e.target) && !tabloDugme.contains(e.target)) seciciKapat(false);
});

// Tabloda Tab / Shift+Tab hücreler arasında gezer; son hücrede Tab tablodan çıkar.
editor.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
  const node = getSelection().anchorNode;
  const h = closestIn(node, 'td, th');
  if (!h || closestIn(node, 'pre')) return;
  e.preventDefault();
  const hedef = hucreSirasi(h, e.shiftKey);
  if (hedef) return hucreyeGit(hedef);
  if (e.shiftKey) return;
  const t = h.closest('table');
  let sonraki = t.nextElementSibling;
  if (!sonraki || sonraki.matches('table, pre, ul, ol')) {
    sonraki = document.createElement('p');
    sonraki.innerHTML = '<br>';
    t.after(sonraki);
    changed();
  }
  const r = document.createRange();
  r.setStart(sonraki, 0);
  r.collapse(true);
  getSelection().removeAllRanges();
  getSelection().addRange(r);
});

// ---------- Tablo düzenleme: satır ve sütun ----------
// İmleç bir hücredeyken tablonun üstünde bir araç çubuğu çıkar. Her işlem tabloyu modele okur, modeli
// değiştirir ve yeni tabloyu eskisinin yerine tek bir insertHTML ile koyar: tek Ctrl+Z geri alır.
const tabloBar = $('#tablo-bar');
let aktifHucre = null;
// Çubukta ok tuşlarıyla gezinme (arac-cubugu.js); Escape hücreye döner.
const tabloCubuk = aracCubugu(tabloBar, {
  onEscape() {
    const h = aktifHucre;
    editor.focus({ preventScroll: true });
    if (h?.isConnected) hucreyeGit(h);
  },
});

/** Tablonun modeli; birleştirilmiş hücre (colspan/rowspan) varsa null: satır/sütun işlemleri güvenli değil. */
function tabloModeli(t) {
  const satirlar = [];
  for (const tr of t.rows) {
    const s = [];
    for (const c of tr.cells) {
      if (c.colSpan > 1 || c.rowSpan > 1) return null;
      s.push({ ic: c.innerHTML, hiza: c.style.textAlign || '' });
    }
    satirlar.push(s);
  }
  if (!satirlar.length) return null;
  const ilk = t.rows[0];
  const baslik = ilk.parentElement.tagName === 'THEAD' && [...ilk.cells].every((c) => c.tagName === 'TH');
  return duzle({ baslik, satirlar });
}

function hucreKonumu(h) {
  const t = h.closest('table');
  return { t, i: [...t.rows].indexOf(h.parentElement), j: h.cellIndex };
}

const TABLO_ISLEM = {
  'satir-ust': (m, i) => satirEkle(m, i, false),
  'satir-alt': (m, i) => satirEkle(m, i, true),
  'sutun-sol': (m, i, j) => sutunEkle(m, j, false, i),
  'sutun-sag': (m, i, j) => sutunEkle(m, j, true, i),
  'satir-sil': (m, i) => satirSil(m, i),
  'sutun-sil': (m, i, j) => sutunSil(m, j, i),
  'satir-yukari': (m, i) => satirTasi(m, i, -1),
  'satir-asagi': (m, i) => satirTasi(m, i, 1),
  'sutun-sola': (m, i, j) => sutunTasi(m, j, -1, i),
  'sutun-saga': (m, i, j) => sutunTasi(m, j, 1, i),
  'hiza-sol': (m, i, j) => hizala(m, j, '', i),
  'hiza-orta': (m, i, j) => hizala(m, j, 'center', i),
  'hiza-sag': (m, i, j) => hizala(m, j, 'right', i),
  baslik: (m) => baslikDegistir(m),
};
const TABLO_DUYURU = {
  'satir-ust': 'Üste satır eklendi.', 'satir-alt': 'Alta satır eklendi.', 'sutun-sol': 'Sola sütun eklendi.', 'sutun-sag': 'Sağa sütun eklendi.',
  'satir-sil': 'Satır silindi.', 'sutun-sil': 'Sütun silindi.', 'satir-yukari': 'Satır yukarı taşındı.', 'satir-asagi': 'Satır aşağı taşındı.',
  'sutun-sola': 'Sütun sola taşındı.', 'sutun-saga': 'Sütun sağa taşındı.', 'hiza-sol': 'Sütun sola hizalandı.', 'hiza-orta': 'Sütun ortalandı.',
  'hiza-sag': 'Sütun sağa hizalandı.', baslik: 'Başlık satırı değişti.', 'tablo-sil': 'Tablo silindi.',
};

function tabloIslem(ad) {
  if (readOnly() || !aktifHucre?.isConnected) return;
  const { t, i, j } = hucreKonumu(aktifHucre);
  editor.focus({ preventScroll: true });
  const sel = getSelection();
  const r = document.createRange();
  r.selectNode(t);
  let sonuc;
  if (ad === 'tablo-sil') sonuc = { model: null };
  else {
    const m = tabloModeli(t);
    if (!m) return say('Birleştirilmiş hücreli tabloda satır ve sütun düzenlenemez.');
    sonuc = TABLO_ISLEM[ad](m, i, j);
    if (!sonuc) return say('Bu işlem burada yapılamaz.');
  }
  sel.removeAllRanges();
  sel.addRange(r);
  if (!sonuc.model) {
    document.execCommand('delete');
    aktifHucre = null;
  } else {
    // hücre içerikleri DOM'dan okunup yeniden yazılır: yeniden ayrıştırmada başka yapıya dönüşebilecek (mXSS) ya da
    // başka yoldan girmiş içerik kalmasın diye yapıştırmadaki süzgeçten geçer
    const temiz = sanitize(modeldenHtml(sonuc.model));
    document.execCommand('insertHTML', false, temiz.replace('<table>', '<table data-yeni="">'));
    const y = editor.querySelector('table[data-yeni]');
    if (y) {
      y.removeAttribute('data-yeni');
      const [hi, hj] = sonuc.hedef;
      hucreyeGit(y.rows[hi]?.cells[hj] || y.querySelector('th, td'));
    }
  }
  changed();
  say(TABLO_DUYURU[ad]);
  tabloBarGuncelle();
}

function tabloBarGuncelle() {
  const node = getSelection().anchorNode;
  const h = !readOnly() && editor.contains(node) && !closestIn(node, 'pre') ? closestIn(node, 'td, th') : null;
  if (!h) {
    if (tabloBar.contains(document.activeElement)) return; // çubukta gezinirken açık kalsın
    aktifHucre = null;
    tabloBar.hidden = true;
    return;
  }
  aktifHucre = h;
  const { t, i, j } = hucreKonumu(h);
  const m = tabloModeli(t);
  const butun = !!m;
  const n = m ? m.satirlar.length : 0;
  const k = m ? m.satirlar[0].length : 0;
  const yapilamaz = {
    'satir-ust': !butun, 'satir-alt': !butun, 'sutun-sol': !butun || k >= SINIR.sutun, 'sutun-sag': !butun || k >= SINIR.sutun,
    'satir-sil': !butun, 'sutun-sil': !butun,
    'satir-yukari': !butun || i === 0 || (m.baslik && i <= 1), 'satir-asagi': !butun || i >= n - 1 || (m.baslik && i === 0),
    'sutun-sola': !butun || j === 0, 'sutun-saga': !butun || j >= k - 1,
    'hiza-sol': !butun, 'hiza-orta': !butun, 'hiza-sag': !butun, baslik: !butun,
  };
  const hiza = m ? sutunHizasi(m, j) : '';
  for (const b of tabloBar.querySelectorAll('button[data-tablo]')) {
    const ad = b.dataset.tablo;
    b.disabled = !!yapilamaz[ad];
    if (ad.startsWith('hiza-')) b.setAttribute('aria-pressed', String({ 'hiza-sol': '', 'hiza-orta': 'center', 'hiza-sag': 'right' }[ad] === (hiza === 'left' ? '' : hiza)));
    if (ad === 'baslik') b.setAttribute('aria-pressed', String(!!m?.baslik));
  }
  tabloCubuk.yenile();
  tabloBar.title = butun ? '' : 'Birleştirilmiş hücreli tabloda satır ve sütun düzenlenemez';
  const paper = $('#kagit').getBoundingClientRect();
  const tr = t.getBoundingClientRect();
  tabloBar.hidden = false;
  const yuk = tabloBar.offsetHeight;
  const ust = tr.top - paper.top - yuk - 6;
  tabloBar.style.top = `${ust < 0 ? tr.bottom - paper.top + 6 : ust}px`;
  tabloBar.style.left = `${Math.max(8, Math.min(tr.left - paper.left, paper.width - tabloBar.offsetWidth - 8))}px`;
}
document.addEventListener('selectionchange', tabloBarGuncelle);
tabloBar.addEventListener('mousedown', (e) => e.preventDefault());
tabloBar.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tablo]');
  if (b && !b.disabled) tabloIslem(b.dataset.tablo);
});
// Hücredeyken: Ctrl+Enter alta satır, Ctrl+Shift+Enter sağa sütun, Alt+F10 tablo çubuğu.
editor.addEventListener('keydown', (e) => {
  const node = getSelection().anchorNode;
  if (!closestIn(node, 'td, th') || closestIn(node, 'pre')) return;
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.altKey) {
    e.preventDefault();
    tabloBarGuncelle();
    tabloIslem(e.shiftKey ? 'sutun-sag' : 'satir-alt');
  } else if (e.key === 'F10' && e.altKey) {
    e.preventDefault();
    tabloBarGuncelle();
    tabloCubuk.odakla('ilk');
  }
});

const templateGrid = $('#sablon-izgara');
templateGrid.innerHTML = TEMPLATES.map(
  (t) => `<button type="button" class="sablon" data-sablon="${t.id}"><b>${escapeHtml(t.title)}</b><span>${escapeHtml(t.desc)}</span></button>`,
).join('');
templateGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-sablon]');
  if (!btn) return;
  $('#sablonlar').close();
  if (readOnly()) return;
  insertHTML(TEMPLATES.find((t) => t.id === btn.dataset.sablon).html);
  refreshCode(true);
});

// Sürüm geçmişi
let previewId = null;
function renderHistory() {
  const list = $('#surumler');
  if (!history.length) {
    list.innerHTML = '<li class="not">Henüz sürüm yok.</li>';
    return;
  }
  // Sürüm kimliği ve başlık dışarıdan (yedek dosyası) gelmiş olabilir: HTML dizgesi kurulmaz, DOM özelliğine yazılır.
  list.replaceChildren(
    ...history.map((s) => {
      const words = sozcukSay(new DOMParser().parseFromString(s.html, 'text/html').body.textContent || '');
      const li = document.createElement('li');
      const sec = document.createElement('button');
      sec.type = 'button';
      sec.dataset.surum = String(s.id);
      sec.setAttribute('aria-pressed', String(s.id === previewId));
      const zaman = document.createElement('b');
      zaman.textContent = formatTime(s.at);
      const bilgi = document.createElement('span');
      bilgi.textContent = `${s.title || 'Adsız belge'} · ${words} sözcük${s.label ? ` · ${s.label}` : s.auto ? '' : ' · elle'}`;
      sec.append(zaman, bilgi);
      const sil = document.createElement('button');
      sil.type = 'button';
      sil.className = 'sil';
      sil.dataset.sil = String(s.id);
      sil.title = 'Bu sürümü sil';
      sil.setAttribute('aria-label', 'Sürümü sil');
      sil.textContent = '✕';
      li.append(sec, sil);
      return li;
    }),
  );
}
$('#surumler').addEventListener('click', (e) => {
  const del = e.target.closest('[data-sil]');
  if (del) {
    history = removeSnapshot(history, del.dataset.sil);
    persistHistory();
    if (previewId === del.dataset.sil) previewId = null;
    $('#surum-yukle').disabled = !previewId;
    return renderHistory();
  }
  const btn = e.target.closest('[data-surum]');
  if (!btn) return;
  previewId = btn.dataset.surum;
  const snap = history.find((s) => s.id === previewId);
  images.toDisplay(sanitize(snap.html)).then((html) => {
    if (previewId === snap.id) $('#onizleme').innerHTML = html;
  });
  $('#surum-yukle').disabled = false;
  renderHistory();
});
$('#surum-kaydet').addEventListener('click', () => {
  say(snapshot('elle') ? 'Sürüm kaydedildi.' : 'Değişiklik yok; sürüm zaten kayıtlı.');
  renderHistory();
});
$('#surum-yukle').addEventListener('click', async () => {
  const snap = history.find((s) => s.id === previewId);
  if (!snap || readOnly()) return;
  snapshot('geri dönmeden önce');
  await setEditor(snap.html);
  titleInput.value = snap.title || '';
  $('#gecmis').close();
  refreshCode(true);
  changed();
  say(`${formatTime(snap.at)} sürümüne dönüldü. Önceki hali geçmişte duruyor.`);
});

// ---------- Ana hat ----------
// Editörün üst düzey h1–h4 blokları ağaç olarak listelenir. Tıklayınca başlığa gidilir; okurken etkin başlık
// işaretlenir; bölüm (başlık + altındaki her şey) kardeşiyle yer değiştirebilir, tek Ctrl+Z ile geri alınır.
const anaHatPanel = $('#anahat');
const anaHatListe = $('#anahat-liste');
const anaHatDugme = $('#anahat-dugme');
const anaHatDar = matchMedia('(max-width: 720px)');
const ANAHAT_TERCIH = 'defter:anahat';
const azHareket = matchMedia('(prefers-reduced-motion: reduce)');
const BASLIK = /^H[1-4]$/;
let anaHatBasliklar = [];   // editördeki başlık öğeleri, belge sırasıyla
let anaHatAgaci = [];       // anaHat() sonucu
let anaHatImza = null;
let anaHatKapali = new Set(); // katlanmış başlıklar (başlık öğesi)
let anaHatEtkin = -1;
let anaHatSecili = -1;      // taşıma düğmelerinin etkilediği başlık (hat dizini)
let anaHatZaman = 0;

const anaHatAcik = () => document.body.classList.contains('anahat-acik');
function anaHatAc(acik, hatirla = true) {
  document.body.classList.toggle('anahat-acik', acik);
  anaHatDugme.setAttribute('aria-expanded', String(acik));
  $('#anahat-perde').hidden = !acik;
  if (hatirla && !anaHatDar.matches) {
    try { localStorage.setItem(ANAHAT_TERCIH, acik ? '1' : '0'); } catch { /* özel kip */ }
  }
  if (acik) anaHatGuncelle(true);
}
function anaHatTercihi() {
  try { return localStorage.getItem(ANAHAT_TERCIH) === '1'; } catch { return false; }
}

/** Değişiklikten sonra (yazarken) ana hattı biraz bekleyip yeniler. */
function anaHatPlanla() {
  clearTimeout(anaHatZaman);
  anaHatZaman = setTimeout(() => anaHatGuncelle(), 150);
}

function anaHatGuncelle(zorla = false) {
  anaHatBasliklar = [...editor.children].filter((el) => BASLIK.test(el.tagName));
  const liste = anaHatBasliklar.map((el) => ({ seviye: +el.tagName[1], metin: el.textContent }));
  const yeni = imza(liste);
  if (!zorla && yeni === anaHatImza && anaHatAgaci.length === anaHatBasliklar.length) {
    anaHatEtkinBul();
    return;
  }
  anaHatImza = yeni;
  anaHatAgaci = anaHat(liste);
  // silinen başlıkların katlama kaydı atılır
  anaHatKapali = new Set([...anaHatKapali].filter((el) => el.isConnected && anaHatBasliklar.includes(el)));
  $('#anahat-sayi').textContent = anaHatAgaci.length ? String(anaHatAgaci.length) : '';
  $('#anahat-bos').hidden = anaHatAgaci.length > 0;
  if (anaHatAcik()) anaHatCiz();
  anaHatEtkinBul();
}

function anaHatCiz() {
  const odakta = anaHatListe.contains(document.activeElement) ? +document.activeElement.dataset.k : null;
  const kapali = new Set([...anaHatKapali].map((el) => anaHatBasliklar.indexOf(el)));
  const ogeler = gorunur(anaHatAgaci, kapali).map((h) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'treeitem');
    li.setAttribute('aria-level', String(h.derinlik + 1));
    li.dataset.k = String(h.i);
    li.tabIndex = -1;
    li.style.setProperty('--d', String(h.derinlik));
    if (h.cocuk) li.setAttribute('aria-expanded', String(!kapali.has(h.i)));
    const ok = document.createElement('span');
    ok.className = 'ok';
    ok.setAttribute('aria-hidden', 'true');
    ok.textContent = h.cocuk ? '▸' : '';
    const no = document.createElement('span');
    no.className = 'no';
    no.textContent = h.numara;
    no.setAttribute('aria-hidden', 'true');
    const ad = document.createElement('span');
    ad.className = h.metin ? 'ad' : 'ad bos';
    ad.textContent = h.metin || '(boş başlık)';
    li.title = h.metin;
    li.append(ok, no, ad);
    return li;
  });
  anaHatListe.replaceChildren(...ogeler);
  anaHatIsaretle();
  const hedef = (odakta != null && anaHatListe.querySelector(`[data-k="${odakta}"]`)) || null;
  if (hedef) {
    hedef.tabIndex = 0;
    hedef.focus({ preventScroll: true });
  } else (anaHatListe.querySelector('[aria-current]') || anaHatListe.firstElementChild)?.setAttribute('tabindex', '0');
}

/** Etkin başlık: imleç editördeyse onun bölümü, değilse ekranın üstündeki okuma çizgisini geçen son başlık. */
function anaHatEtkinBul() {
  let k = -1;
  const sel = getSelection();
  if (document.activeElement === editor && sel.rangeCount && inEditor(sel.anchorNode)) {
    let blok = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
    while (blok && blok.parentElement !== editor) blok = blok.parentElement;
    const bloklar = [...editor.children];
    const i = bloklar.indexOf(blok);
    if (i >= 0) k = blokBasligi(anaHatBasliklar.map((el) => bloklar.indexOf(el)), i);
  } else if (anaHatBasliklar.length) {
    k = etkinBaslik(anaHatBasliklar.map((el) => el.getBoundingClientRect().top), 45 + 80);
  }
  if (k === anaHatEtkin && anaHatSecili >= 0) return;
  anaHatEtkin = k;
  anaHatSecili = k;
  if (anaHatAcik()) anaHatIsaretle();
}

function anaHatIsaretle() {
  // görünmeyen (katlanmış) bir başlık etkinse en yakın görünen atası işaretlenir
  let k = anaHatEtkin;
  while (k >= 0 && !anaHatListe.querySelector(`[data-k="${k}"]`)) k = anaHatAgaci[k].ust;
  for (const li of anaHatListe.children) {
    if (+li.dataset.k === k) li.setAttribute('aria-current', 'location');
    else li.removeAttribute('aria-current');
  }
  const cur = anaHatListe.querySelector('[aria-current]');
  if (cur && !anaHatListe.contains(document.activeElement)) cur.scrollIntoView({ block: 'nearest' });
  const bloklar = anaHatBloklari();
  for (const b of anaHatPanel.querySelectorAll('[data-tasi]')) {
    const el = anaHatBasliklar[anaHatSecili];
    b.disabled = role !== 'yazar' || !el || !bolumTasi(bloklar, [...editor.children].indexOf(el), +b.dataset.tasi);
  }
}

const anaHatBloklari = () => [...editor.children].map((el) => (BASLIK.test(el.tagName) ? +el.tagName[1] : 0));

/** Başlığa gider: kaydırır, imleci başlığın sonuna koyar, kısa bir vurgu yakar. */
function anaHatGit(k, odak = true) {
  const el = anaHatBasliklar[k];
  if (!el?.isConnected) return;
  el.scrollIntoView({ block: 'start', behavior: azHareket.matches ? 'auto' : 'smooth' });
  if (odak) {
    editor.focus({ preventScroll: true });
    const r = document.createRange();
    r.selectNodeContents(el);
    r.collapse(false);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
  }
  // vurgu editörün dışında, kâğıdın üstünde bir katmandır: belgeye iz bırakmaz
  const kagit = $('#kagit');
  const isik = $('#anahat-isik') || kagit.appendChild(Object.assign(document.createElement('div'), { id: 'anahat-isik', className: 'anahat-isik' }));
  const kr = kagit.getBoundingClientRect();
  const er = el.getBoundingClientRect();
  Object.assign(isik.style, { top: `${er.top - kr.top - 4}px`, left: `${er.left - kr.left - 8}px`, width: `${er.width + 16}px`, height: `${er.height + 8}px` });
  isik.setAttribute('aria-hidden', 'true');
  isik.classList.remove('yan');
  void isik.offsetWidth; // animasyon yeniden başlasın
  isik.classList.add('yan');
  anaHatEtkin = anaHatSecili = k;
  anaHatIsaretle();
}

/** Bölümü kardeşiyle yer değiştirir; tek geri al adımı. */
function anaHatTasi(k, yon) {
  if (readOnly()) return false;
  const el = anaHatBasliklar[k];
  if (!el?.isConnected) return false;
  const bloklar = [...editor.children];
  const t = bolumTasi(anaHatBloklari(), bloklar.indexOf(el), yon);
  if (!t) {
    say(yon < 0 ? 'Bu bölüm en üstte: üst başlığının dışına çıkmaz.' : 'Bu bölüm en altta: üst başlığının dışına çıkmaz.');
    return false;
  }
  const html = ([a, b]) => bloklar.slice(a, b).map((x) => x.outerHTML).join('');
  // bloklar DOM'dan okunup yeniden yazılır; tablo işlemlerindeki gibi önce süzgeçten geçer
  const isaretle = (s) => s.replace(/^<h([1-4])/, '<h$1 data-anahat-yeni=""');
  const ilk = sanitize(html(t.ilk));
  const ikinci = sanitize(html(t.ikinci));
  const yeni = sanitize(html([0, t.ilk[0]])) + (yon > 0 ? ikinci + isaretle(ilk) : isaretle(ikinci) + ilk) + sanitize(html([t.ikinci[1], bloklar.length]));
  // Birden çok bloğu kapsayan aralıkta insertHTML sınırdaki blokları birleştirir (paragraf + başlık).
  // Bütün içerik seçilip yeni sıra tek parça yazılınca sınır kalmaz; geri al yine tek adımdır.
  const kaydirma = document.scrollingElement.scrollTop;
  editor.focus({ preventScroll: true });
  const r = document.createRange();
  r.selectNodeContents(editor);
  const sel = getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
  document.execCommand('insertHTML', false, yeni);
  document.scrollingElement.scrollTop = kaydirma;
  const tasinan = editor.querySelector('[data-anahat-yeni]');
  tasinan?.removeAttribute('data-anahat-yeni');
  refreshCode(true);
  changed();
  anaHatGuncelle(true);
  const yeniK = anaHatBasliklar.indexOf(tasinan);
  if (yeniK >= 0) {
    if (anaHatKapali.has(el)) { anaHatKapali.delete(el); anaHatKapali.add(tasinan); }
    anaHatSecili = anaHatEtkin = yeniK;
    tasinan.scrollIntoView({ block: 'nearest', behavior: azHareket.matches ? 'auto' : 'smooth' });
    anaHatCiz();
  }
  say(`“${baslikMetni(tasinan?.textContent) || 'Boş başlık'}” bölümü ${yon < 0 ? 'yukarı' : 'aşağı'} taşındı. Ctrl+Z ile geri alınır.`);
  return yeniK;
}

function anaHatKatla(k, kapat) {
  const el = anaHatBasliklar[k];
  if (!el || !anaHatAgaci[k]?.cocuk) return;
  if (kapat) anaHatKapali.add(el);
  else anaHatKapali.delete(el);
  anaHatCiz();
}

anaHatDugme.addEventListener('click', () => anaHatAc(!anaHatAcik()));
$('#anahat-kapat').addEventListener('click', () => {
  anaHatAc(false);
  anaHatDugme.focus();
});
$('#anahat-perde').addEventListener('click', () => anaHatAc(false));
anaHatListe.addEventListener('click', (e) => {
  const li = e.target.closest('[role="treeitem"]');
  if (!li) return;
  const k = +li.dataset.k;
  if (e.target.closest('.ok') && anaHatAgaci[k].cocuk) {
    anaHatKatla(k, li.getAttribute('aria-expanded') === 'true');
    return;
  }
  anaHatGit(k);
  if (anaHatDar.matches) anaHatAc(false);
});
anaHatListe.addEventListener('keydown', (e) => {
  const li = e.target.closest('[role="treeitem"]');
  if (!li) return;
  const ogeler = [...anaHatListe.children];
  const i = ogeler.indexOf(li);
  const k = +li.dataset.k;
  const git = (hedef) => {
    if (!hedef) return;
    li.tabIndex = -1;
    hedef.tabIndex = 0;
    hedef.focus();
    anaHatSecili = +hedef.dataset.k;
    anaHatIsaretle();
  };
  if (e.altKey && e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault();
    const yeniK = anaHatTasi(k, e.key === 'ArrowUp' ? -1 : 1);
    if (yeniK !== false && yeniK >= 0) git(anaHatListe.querySelector(`[data-k="${yeniK}"]`));
    return;
  }
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const acik = li.getAttribute('aria-expanded');
  switch (e.key) {
    case 'ArrowDown': git(ogeler[i + 1]); break;
    case 'ArrowUp': git(ogeler[i - 1]); break;
    case 'Home': git(ogeler[0]); break;
    case 'End': git(ogeler.at(-1)); break;
    case 'ArrowRight':
      if (acik === 'false') anaHatKatla(k, false);
      else if (acik === 'true') git(ogeler[i + 1]);
      break;
    case 'ArrowLeft':
      if (acik === 'true') anaHatKatla(k, true);
      else git(anaHatListe.querySelector(`[data-k="${anaHatAgaci[k].ust}"]`));
      break;
    case 'Enter':
    case ' ':
      anaHatGit(k);
      if (anaHatDar.matches) anaHatAc(false);
      break;
    case 'Escape':
      if (anaHatDar.matches) anaHatAc(false);
      editor.focus();
      break;
    default:
      return;
  }
  e.preventDefault();
});
anaHatListe.addEventListener('focusin', (e) => {
  const li = e.target.closest('[role="treeitem"]');
  if (li) {
    anaHatSecili = +li.dataset.k;
    anaHatIsaretle();
  }
});
for (const b of anaHatPanel.querySelectorAll('[data-tasi]')) {
  b.addEventListener('mousedown', (e) => e.preventDefault());
  b.addEventListener('click', () => {
    if (anaHatSecili >= 0) anaHatTasi(anaHatSecili, +b.dataset.tasi);
  });
}
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'o') {
    e.preventDefault();
    anaHatAc(!anaHatAcik());
    if (anaHatAcik()) (anaHatListe.querySelector('[tabindex="0"]') || anaHatListe.firstElementChild)?.focus();
    else if (anaHatPanel.contains(document.activeElement)) editor.focus();
  } else if (e.key === 'Escape' && anaHatAcik() && anaHatDar.matches && !anaHatListe.contains(e.target)) {
    anaHatAc(false);
    anaHatDugme.focus();
  }
});
let anaHatKare = 0;
const anaHatKaydir = () => {
  if (anaHatKare || !anaHatAcik()) return;
  anaHatKare = requestAnimationFrame(() => {
    anaHatKare = 0;
    if (document.activeElement !== editor) anaHatEtkinBul();
  });
};
addEventListener('scroll', anaHatKaydir, { passive: true });
document.addEventListener('selectionchange', () => {
  if (anaHatAcik() && document.activeElement === editor) anaHatEtkinBul();
});
anaHatDar.addEventListener('change', () => anaHatAc(!anaHatDar.matches && anaHatTercihi(), false));

// ---------- Bul ve değiştir ----------
const find = { hits: [], cur: -1 };
const findDialog = $('#bul');
const hasHighlights = typeof CSS !== 'undefined' && 'highlights' in CSS;

function findPattern() {
  return buildPattern($('#bul-metin').value, {
    caseSensitive: $('#bul-harf').checked,
    wholeWord: $('#bul-sozcuk').checked,
    regex: $('#bul-ifade').checked,
  });
}
// Bir eşleşme birkaç metin düğümüne yayılabilir ("ka<b>lem</b>"): aralık ilk parçadan son parçaya uzanır.
const hitRange = (h) => {
  const r = document.createRange();
  const a = h.parts[0], b = h.parts.at(-1);
  r.setStart(a.node, a.start);
  r.setEnd(b.node, b.end);
  return r;
};
const hitAlive = (h) => h.parts.every((p) => p.node.isConnected && p.end <= p.node.data.length);
// ReDoS koruması, ikinci katman: düzenli ifade ana iş parçacığında çalışmadan önce aynı metinlerde süre sınırlı bir
// işçide (src/ifade-isci.js) denenir. Süre aşılırsa işçi sonlandırılır ve ifade bu belgede aranmaz; sekme donmaz.
// Sonuç sorgu, seçenekler ve belge metni için saklanır; metin değişince yeniden denenir.
const IFADE_SURESI = 1500;
const deneme = { anahtar: null, durum: null, isci: null, zaman: 0, kimlik: 0 };
function ifadeDenendi() {
  if (!$('#bul-ifade').checked) return true;
  const sorgu = $('#bul-metin').value;
  const secenek = { caseSensitive: $('#bul-harf').checked, wholeWord: $('#bul-sozcuk').checked, regex: true };
  const metinler = textRuns(editor).map((run) => run.map((n) => n.data).join(''));
  const anahtar = `${JSON.stringify([sorgu, secenek])}\u0000${metinler.join('\u0001')}`;
  if (deneme.anahtar === anahtar) return deneme.durum === 'tamam';
  deneme.isci?.terminate();
  clearTimeout(deneme.zaman);
  deneme.anahtar = anahtar;
  deneme.durum = 'bekliyor';
  const kimlik = ++deneme.kimlik;
  const bitir = (durum) => {
    if (deneme.kimlik !== kimlik) return;
    clearTimeout(deneme.zaman);
    deneme.isci?.terminate();
    deneme.isci = null;
    deneme.durum = durum;
    if (durum === 'tamam') computeHits(true);
    else {
      paintHits();
      if (durum === 'yavas') say('Bu ifade bu belgede çok yavaş çalışıyor; sayfa donmasın diye aranmadı.');
    }
  };
  let isci;
  try {
    // yayında modül adresleri sürüm eki taşır (?v=…); işçi de aynı sürümle istenir, service worker önbellekten verir
    isci = new Worker(new URL(`./ifade-isci.js${new URL(import.meta.url).search}`, import.meta.url), { type: 'module' });
  } catch {
    deneme.durum = 'hata';
    return false;
  }
  deneme.isci = isci;
  deneme.zaman = setTimeout(() => bitir('yavas'), IFADE_SURESI);
  isci.onmessage = (e) => e.data?.kimlik === kimlik && bitir('tamam');
  isci.onerror = () => bitir('hata');
  isci.postMessage({ kimlik, sorgu, secenek, metinler });
  return false;
}
function computeHits(keepIndex = false) {
  const p = findPattern();
  find.hits = [];
  if (p && ifadeDenendi()) for (const run of textRuns(editor)) find.hits.push(...runMatches(run, p));
  find.cur = find.hits.length ? (keepIndex ? Math.min(Math.max(find.cur, 0), find.hits.length - 1) : -1) : -1;
  paintHits();
}
function paintHits() {
  const q = $('#bul-metin').value;
  $('#bul-sayi').textContent = !q ? '' : find.hits.length ? `${find.cur + 1 || '–'}/${find.hits.length}` : findPattern() ? '0' : '!';
  // geçersiz ya da yavaş (ReDoS) ifadede nedeni göster
  const ifade = q && $('#bul-ifade').checked;
  const risk = ifade ? ifadeRiski(q) : null;
  const durum = ifade && !risk && findPattern() ? deneme.durum : null;
  if (durum === 'bekliyor') $('#bul-sayi').textContent = '…';
  else if (durum === 'yavas' || durum === 'hata') $('#bul-sayi').textContent = '!';
  $('#bul-sayi').title =
    risk ||
    (durum === 'bekliyor' ? 'İfade deneniyor…' : '') ||
    (durum === 'yavas' ? 'Bu ifade bu belgede çok yavaş çalışıyor; sayfa donmasın diye aranmadı. Daha dar bir ifade dene.' : '') ||
    (durum === 'hata' ? 'İfade denenemedi; aranmadı.' : '') ||
    (q && !find.hits.length && !findPattern() ? 'Geçersiz ifade.' : '');
  if (!hasHighlights) return;
  CSS.highlights.set('bul', new Highlight(...find.hits.map(hitRange)));
  if (find.cur >= 0) CSS.highlights.set('bul-secili', new Highlight(hitRange(find.hits[find.cur])));
  else CSS.highlights.delete('bul-secili');
}
function clearHits() {
  find.hits = [];
  if (hasHighlights) {
    CSS.highlights.delete('bul');
    CSS.highlights.delete('bul-secili');
  }
}
function step(dir) {
  if (!find.hits.length) computeHits();
  if (!find.hits.length) return;
  find.cur = (find.cur + dir + find.hits.length) % find.hits.length;
  const h = find.hits[find.cur];
  h.parts[0].node.parentElement?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  if (!hasHighlights) {
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(hitRange(h));
  }
  paintHits();
}
function replaceOne() {
  if (readOnly()) return;
  if (find.cur < 0) return step(1);
  const h = find.hits[find.cur];
  if (!h || !hitAlive(h)) return computeHits();
  editor.focus({ preventScroll: true });
  const sel = getSelection();
  sel.removeAllRanges();
  sel.addRange(hitRange(h));
  // tarayıcının kendi yazma komutu: Ctrl+Z ile geri alınabilir; yeni metin eşleşmenin başındaki biçimi alır
  const yeni = expandReplacement($('#bul-yeni').value, h.match, $('#bul-ifade').checked);
  if (yeni) document.execCommand('insertText', false, yeni);
  else document.execCommand('delete');
  changed();
  computeHits(true);
  $('#bul-yeni').focus();
  if (find.hits.length) paintHits();
}
function replaceAll() {
  if (readOnly()) return;
  const p = findPattern();
  if (!p) return;
  if (!ifadeDenendi()) return say(deneme.durum === 'bekliyor' ? 'İfade deneniyor; birazdan yeniden dene.' : 'Bu ifade çok yavaş çalıştığı için değiştirme yapılmadı.');
  const replacement = $('#bul-yeni').value;
  const regex = $('#bul-ifade').checked;
  snapshot('tümünü değiştirmeden önce');
  let n = 0;
  for (const run of textRuns(editor)) {
    const hits = runMatches(run, p);
    if (!hits.length) continue;
    n += hits.length;
    const edits = hits.map((h) => ({ start: h.match.start, end: h.match.end, yeni: expandReplacement(replacement, h.match, regex) }));
    const yeni = applyEdits(run.map((node) => node.data), edits);
    run.forEach((node, i) => {
      if (node.data !== yeni[i]) node.data = yeni[i];
    });
  }
  if (n) pruneEmptyInline(editor);
  changed();
  computeHits();
  say(n ? `${n} yer değiştirildi. Önceki hali geçmişte duruyor.` : 'Eşleşme yok.');
}
/** Değiştirmeden sonra içi boşalan biçim öğelerini (<b></b>, <i></i>…) ve boş metin düğümlerini kaldırır. */
function pruneEmptyInline(root) {
  const SATIR_ICI = 'b, strong, i, em, u, s, del, mark, code, span, a, sub, sup';
  for (const t of [...textNodesOf(root)]) if (!t.data) t.remove();
  let degisti = true;
  while (degisti) {
    degisti = false;
    for (const el of root.querySelectorAll(SATIR_ICI)) {
      if (!el.textContent && !el.querySelector('img, br')) {
        el.remove();
        degisti = true;
      }
    }
  }
}
function textNodesOf(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const out = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n);
  return out;
}
function openFind(focusReplace = false) {
  const sel = getSelection();
  if (sel.rangeCount && inEditor(sel.anchorNode) && !sel.isCollapsed && sel.toString().length < 100) {
    $('#bul-metin').value = sel.toString();
  }
  if (!findDialog.open) findDialog.show();
  (focusReplace ? $('#bul-yeni') : $('#bul-metin')).select();
  computeHits();
}
$('#bul-metin').addEventListener('input', () => computeHits());
for (const id of ['#bul-harf', '#bul-sozcuk', '#bul-ifade']) $(id).addEventListener('change', () => computeHits());
$('#bul-metin').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    step(e.shiftKey ? -1 : 1);
  }
});
findDialog.addEventListener('click', (e) => {
  const act = e.target.closest('[data-bul]')?.dataset.bul;
  if (act === 'sonraki') step(1);
  else if (act === 'onceki') step(-1);
  else if (act === 'degistir') replaceOne();
  else if (act === 'tumu') replaceAll();
});
findDialog.addEventListener('close', clearHits);
findDialog.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') findDialog.close();
});

// ---------- Dosya işlemleri ----------
const slug = (s) =>
  (s || 'defter')
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşü]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'defter';

function download(name, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const EXPORT_CSS = `body{max-width:46rem;margin:3rem auto;padding:0 1.25rem;font:17px/1.7 Georgia,'Times New Roman',serif;color:#2b2219;background:#fffdf8}
h1,h2,h3{line-height:1.25}blockquote{margin:1rem 0;padding:.25rem 1rem;border-left:3px solid #c9b79c;color:#5d4c3a}
pre{background:#2b2520;color:#f3e9da;padding:1rem;border-radius:8px;overflow:auto;font:14px/1.55 ui-monospace,Menlo,Consolas,monospace}
.tok-k{color:#f0a868}.tok-s{color:#b5d48a}.tok-c{color:#a39a8d;font-style:italic}.tok-n{color:#e7c06b}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #d8ccb8;padding:.4rem .6rem;text-align:left}th{background:#f3ece0}
img{max-width:100%;height:auto;display:block}.img-left{margin-right:auto}.img-center{margin:0 auto}.img-right{margin-left:auto}
a{color:#a5481a}hr{border:0;border-top:1px solid #d8ccb8;margin:2rem 0}`;

async function exportHTML() {
  refreshCode(true);
  const title = escapeHtml(titleInput.value || 'Adsız belge');
  // Görseller dosyanın içine gömülür; indirilen HTML tek başına açılır.
  const body = await images.toExport(sanitize(editor.innerHTML));
  download(
    `${slug(titleInput.value)}.html`,
    'text/html',
    `<!doctype html>\n<html lang="tr">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="generator" content="Defter">\n<title>${title}</title>\n<style>${EXPORT_CSS}</style>\n</head>\n<body>\n<article>\n${body}\n</article>\n</body>\n</html>\n`,
  );
  say('HTML indirildi.');
}

async function openFile(file) {
  if (readOnly()) return;
  if (/\.json$/i.test(file.name) || file.type === 'application/json') return restoreFromFile(file);
  if (file.size > 5_000_000) return say('Dosya çok büyük (en çok 5 MB).');
  const text = await file.text();
  let html;
  let title = file.name.replace(/\.[^.]+$/, '');
  let notice = '';
  if (/\.html?$/i.test(file.name) || file.type === 'text/html') {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    title = doc.title || title;
    html = sanitize((doc.querySelector('article') || doc.body).innerHTML);
  } else if (/\.(md|markdown|mdown|mkd)$/i.test(file.name) || file.type === 'text/markdown') {
    const md = fromMarkdown(text);
    html = sanitize(md.html);
    title = md.title || title;
    const notes = [...md.notes].map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join(', ');
    if (notes) notice = ` Dönüştürülenler: ${notes}.`;
  } else {
    html = text
      .split(/\n{2,}/)
      .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
      .join('');
  }
  // Dosya yeni bir belge olarak açılır; açık belge olduğu gibi listede kalır.
  if (!(await newDocument())) return;
  await setEditor(html || '<p><br></p>');
  titleInput.value = title;
  refreshCode(true);
  changed();
  say(`${file.name} yeni belge olarak açıldı.${notice}`);
}
/** Yedek dosyasını okur, ne yapılacağını sorar ve geri yükler. */
async function restoreFromFile(file) {
  if (readOnly()) return false;
  if (file.size > 300_000_000) return say('Yedek çok büyük (en çok 300 MB).'), false;
  const { backup, error, warnings } = readBackup(await file.text());
  if (error) return say(error), false;
  if (!(await saveNow())) return false;
  const cmp = await compareBackup(backup, library);
  const { belge, surum, gorsel } = backup.ozet;
  const tarih = backup.olusturma ? new Date(backup.olusturma) : null;
  const ne = `${belge} belge, ${surum} sürüm, ${gorsel} görsel`;
  const ortak = cmp.same.length + cmp.differs.length;
  $('#geri-yukle-ozet').textContent =
    `${file.name}${tarih && !Number.isNaN(+tarih) ? ` · ${tarih.toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}: ${ne}.` +
    (ortak ? ` ${ortak} belge burada da var${cmp.differs.length ? `, ${cmp.differs.length} tanesinin içeriği farklı` : ', içerikleri aynı'}.` : '') +
    (warnings.length ? ` ${warnings.length} bozuk kayıt atlanacak.` : '');
  const dialog = $('#geri-yukle');
  const btn = $('#geri-yukle-dugme');
  const kip = () => dialog.querySelector('input[name="geri-kip"]:checked').value;
  const silinecek = library.docs.filter((d) => !backup.belgeler.some((b) => b.id === d.id)).length;
  const guncelle = () => {
    const degistir = kip() === 'degistir';
    $('#geri-once-kutu').hidden = !degistir;
    $('#geri-uyari').hidden = !degistir;
    $('#geri-uyari').textContent = degistir
      ? `Buradaki ${library.docs.length} belgeden ${silinecek} tanesi yedekte yok; bunlar sürüm geçmişleriyle birlikte silinir.${cmp.differs.length ? ` ${cmp.differs.length} belgenin buradaki hali yedektekiyle değişir.` : ''}`
      : '';
    btn.textContent = degistir ? 'Sil ve geri yükle' : 'Ekle';
    btn.className = degistir ? 'tehlike' : 'ana';
  };
  dialog.querySelector('input[value="ekle"]').checked = true;
  $('#geri-once').checked = true;
  guncelle();
  dialog.addEventListener('change', guncelle);
  dialog.returnValue = '';
  dialog.showModal();
  const answer = await new Promise((r) => dialog.addEventListener('close', () => r(dialog.returnValue), { once: true }));
  dialog.removeEventListener('change', guncelle);
  if (answer !== 'yukle') return false;
  const mode = kip();
  if (mode === 'degistir' && $('#geri-once').checked) await actions.yedekle();
  clearTimeout(saveTimer);
  say('Geri yükleniyor…');
  let r;
  try {
    r = await restoreBackup(backup, library, images, { mode, sanitize });
  } catch (err) {
    console.error(err);
    return say('Geri yüklenemedi: tarayıcı deposuna yazılamadı.'), false;
  }
  if (r.active) await library.setActive(r.active);
  else if (!library.has(docId)) await library.setActive(library.docs[0].id);
  lastSaved = { id: null, title: null, html: null };
  await showActive(false);
  sidebar?.render();
  tabs?.announceSave(Date.now());
  scheduleCollect();
  const parca = [
    r.added && `${r.added} belge eklendi`,
    r.copied && `${r.copied} belge “(yedekten)” adıyla eklendi`,
    r.replaced && `${r.replaced} belge yedektekiyle değişti`,
    r.skipped && `${r.skipped} belge zaten aynıydı`,
    r.removed && `${r.removed} belge silindi`,
    r.images && `${r.images} görsel`,
  ].filter(Boolean);
  const sorun = [r.failed.length && `${r.failed.length} belge yazılamadı (depo dolu olabilir)`, r.badImages && `${r.badImages} görsel bozuktu`].filter(Boolean);
  say(`Yedek yüklendi: ${parca.join(', ') || 'değişiklik yok'}.${sorun.length ? ` Sorun: ${sorun.join(', ')}.` : ''}`);
  return true;
}
$('#yedek-dosya').addEventListener('change', (e) => {
  if (e.target.files[0]) restoreFromFile(e.target.files[0]);
  e.target.value = '';
});

$('#belge-dosya').addEventListener('change', (e) => {
  if (e.target.files[0]) openFile(e.target.files[0]);
  e.target.value = '';
});

// ---------- Komutlar ----------
// ---------- Araç çubukları: klavye ----------
// Her çubuk sekme sırasında tek durak; içinde ←/→, Home, End. Alt+F10 metinden çubuğa geçer, Esc geri döner.
const anaCubuk = aracCubugu($('.arac'), { onEscape: () => restoreSelection() });
const gorselCubuk = aracCubugu(imgBar, {
  onEscape() {
    if (selectedImg?.isConnected) gorseliSec(selectedImg);
    else restoreSelection();
  },
});
aracCubugu($('#odak-cubuk'));
editor.addEventListener('keydown', (e) => {
  if (e.key !== 'F10' || !e.altKey || e.defaultPrevented) return;
  const node = getSelection().anchorNode;
  if (closestIn(node, 'td, th') && !closestIn(node, 'pre')) return; // tablo çubuğu (yukarıda)
  e.preventDefault();
  if (selectedImg && !imgBar.hidden) gorselCubuk.odakla('ilk');
  else if (document.body.classList.contains('odak')) duyur('Odak modunda araç çubuğu gizli. Esc ile odaktan çık.');
  else anaCubuk.odakla();
});

const actions = {
  async yeni() {
    if (readOnly()) return;
    // Açık belge zaten boşsa ikinci boş belge açılmaz.
    if (!titleInput.value.trim() && !editor.textContent.trim() && !editor.querySelector('img')) {
      editor.focus();
      return;
    }
    if (await newDocument()) say('Yeni belge. Öncekiler Belgeler listesinde.');
  },
  ac: () => $('#belge-dosya').click(),
  sablon: () => openDialog('sablonlar'),
  gecmis() {
    saveNow();
    previewId = null;
    $('#onizleme').innerHTML = '<p class="not">Önizlemek için bir sürüm seç.</p>';
    $('#surum-yukle').disabled = true;
    renderHistory();
    openDialog('gecmis');
  },
  html: exportHTML,
  async md() {
    refreshCode(true);
    // Görseller veri adresi olarak gömülür; dosya tek başına taşınır.
    const html = await images.toExport(sanitize(editor.innerHTML));
    const body = new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html').body;
    const { text, lost } = toMarkdown(body, { title: titleInput.value });
    download(`${slug(titleInput.value)}.md`, 'text/markdown', text);
    const atilan = [...lost].map(([k, n]) => (n > 1 ? `${k} (${n})` : k)).join(', ');
    say(atilan ? `Markdown indirildi. Markdown'da karşılığı olmayanlar: ${atilan}.` : 'Markdown indirildi.');
  },
  txt() {
    download(`${slug(titleInput.value)}.txt`, 'text/plain', `${titleInput.value ? `${titleInput.value}\n\n` : ''}${editor.innerText}`);
    say('Metin indirildi.');
  },
  yazdir() {
    const a = yazdirTercihi();
    $('#yazdir-kagit').value = a.kagit;
    $('#yazdir-yon').value = a.yon;
    $('#yazdir-kenar').value = a.kenar;
    $('#yazdir-baslik-goster').checked = a.baslik;
    $('#yazdir-sayfano').checked = a.sayfaNo;
    $('#yazdir-adresler').checked = a.adresler;
    $('#yazdir-bolum').checked = a.bolumSayfa;
    openDialog('yazdir', (v) => {
      if (v !== 'yazdir') return;
      yazdirTercihiKaydet(yazdirAyarlari({
        kagit: $('#yazdir-kagit').value,
        yon: $('#yazdir-yon').value,
        kenar: $('#yazdir-kenar').value,
        baslik: $('#yazdir-baslik-goster').checked,
        sayfaNo: $('#yazdir-sayfano').checked,
        adresler: $('#yazdir-adresler').checked,
        bolumSayfa: $('#yazdir-bolum').checked,
      }));
      // Pencere ekrandan kalksın, sonra yazdırma penceresi açılsın (yoksa çıktıda arka plan perdesi kalabilir).
      requestAnimationFrame(() => setTimeout(() => print(), 0));
    });
  },
  geriyukle() {
    if (!readOnly()) $('#yedek-dosya').click();
  },
  async yedekle() {
    const btn = $('[data-action="yedekle"]');
    if (btn.getAttribute('aria-busy') === 'true') return;
    btn.setAttribute('aria-busy', 'true');
    try {
      refreshCode(true);
      await saveNow(); // izleyici sekmede yazılmaz; editördeki hal yine de yedeğe girer
      const backup = await createBackup(library, images, { current: { id: docId, title: titleInput.value, html: storedHTML() } });
      const text = backupText(backup);
      download(backupName(), 'application/json', text);
      const { belge, surum, gorsel } = backup.ozet;
      const eksik = backup.eksik.length ? ` ${backup.eksik.length} görsel depoda bulunamadı, yedekte yok.` : '';
      say(`Yedek indirildi: ${belge} belge, ${surum} sürüm, ${gorsel} görsel (${formatSize(new Blob([text]).size)}).${eksik}`);
      try { localStorage.setItem(SON_YEDEK, String(Date.now())); } catch { /* özel kip */ }
      yedekDurumGoster();
    } catch (err) {
      console.error(err);
      say('Yedek alınamadı. HTML olarak tek tek indirmeyi dene.');
    } finally {
      btn.removeAttribute('aria-busy');
    }
  },
  yardim: () => openDialog('yardim'),
  kisayollar: () => kisayolAc(),
  baglanti: linkDialog,
  gorsel: () => $('#gorsel-dosya').click(),
  tablo: seciciAc,
  kod: codeFromSelection,
  bul: () => openFind(),
};
for (const btn of document.querySelectorAll('[data-action]')) {
  btn.addEventListener('mousedown', (e) => {
    if (btn.closest('.arac')) e.preventDefault();
  });
  btn.addEventListener('click', () => {
    if (btn.closest('#disa-menu')) disaMenu(false);
    actions[btn.dataset.action]();
  });
}

// "Dışa aktar" açılır menüsü: İndir (HTML), .md, .txt, Yazdır. Esc ya da dışarı tıklama kapatır; oklar düğmeler arasında gezer.
const disaDugme = $('#disa-dugme');
const disaListe = $('#disa-menu');
function disaMenu(acik, odakla = false) {
  disaListe.hidden = !acik;
  disaDugme.setAttribute('aria-expanded', String(acik));
  if (acik && odakla) disaListe.querySelector('button')?.focus();
}
disaDugme.addEventListener('click', () => disaMenu(disaListe.hidden, true));
disaDugme.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); disaMenu(true, true); }
});
disaListe.addEventListener('keydown', (e) => {
  const dugmeler = [...disaListe.querySelectorAll('button')];
  const i = dugmeler.indexOf(document.activeElement);
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); disaMenu(false); disaDugme.focus(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    dugmeler[(i + (e.key === 'ArrowDown' ? 1 : -1) + dugmeler.length) % dugmeler.length].focus();
  }
});
document.addEventListener('pointerdown', (e) => {
  if (!disaListe.hidden && !e.target.closest('.acilir-kap')) disaMenu(false);
});
disaListe.addEventListener('focusout', (e) => {
  if (!disaListe.hidden && e.relatedTarget && !e.relatedTarget.closest('.acilir-kap')) disaMenu(false);
});

// Yedek durumu: son "Tümünü yedekle" zamanı bu tarayıcıda tutulur (belge biçimine dokunmaz).
const SON_YEDEK = 'defter:son-yedek';
function yedekDurumGoster() {
  const el = $('#yedek-durum');
  let son = 0;
  try { son = Number(localStorage.getItem(SON_YEDEK)) || 0; } catch { /* özel kip */ }
  const enSonDegisiklik = Math.max(0, ...library.docs.map((d) => d.updated || 0));
  const gun = son ? Math.floor((Date.now() - son) / 86_400_000) : null;
  const ne = gun === null ? 'hiç alınmadı' : gun === 0 ? 'bugün' : gun === 1 ? 'dün' : `${gun} gün önce`;
  const sonrasi = son && enSonDegisiklik > son;
  el.textContent = `Son yedek: ${ne}${sonrasi ? ' · sonra değişiklik var' : ''}`;
  el.classList.toggle('uyari', !son || (sonrasi && gun >= 7));
  el.title = son ? new Date(son).toLocaleString('tr-TR') : 'Belgeler yalnız bu tarayıcıda duruyor. Tümünü yedekle ile bir kopya indir.';
  el.hidden = false;
}
yedekDurumGoster();
$('#kenar-dugme').addEventListener('click', yedekDurumGoster);

// Kenar paneli ve ana hat, üst şerit ile araç çubuğunun gerçek yüksekliği kadar kısalır; alt düğmeleri alt çubuğun arkasında kalmaz.
const ustYuk = () => document.documentElement.style.setProperty('--ust-yuk', `${$('.ust').offsetHeight + $('.arac-bolge').offsetHeight}px`);
{ const ro = new ResizeObserver(ustYuk); ro.observe($('.ust')); ro.observe($('.arac-bolge')); }
ustYuk();

document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === 's') {
    e.preventDefault();
    const saving = saveNow();
    const added = snapshot('elle');
    saving.then((ok) => ok && say(added ? `Sürüm kaydedildi · ${formatTime(Date.now())}` : 'Kaydedildi; değişiklik yok.'));
  } else if (key === 'f' && !e.shiftKey) { // Ctrl+Shift+F odak modu
    e.preventDefault();
    openFind();
  } else if (key === 'h') {
    e.preventDefault();
    openFind(true);
  } else if (key === 'k' && inEditor(getSelection().anchorNode)) {
    e.preventDefault();
    linkDialog();
  }
});

// ---------- Klavye kısayolları penceresi ----------
const MAC = macMi();
const kisayolPencere = $('#kisayollar');
const kisayolArama = $('#kisayol-ara');
const kisayolListe = $('#kisayol-liste');
if (MAC) for (const k of document.querySelectorAll('kbd[data-mod]')) k.textContent = tusAdi('Mod', true);

function kisayolCiz() {
  const gruplar = kisayolAra(kisayolArama.value, MAC);
  const kbd = (dizi) => dizi.map((t) => `<kbd>${escapeHtml(tusAdi(t, MAC))}</kbd>`).join(MAC ? '' : '+');
  let n = 0;
  kisayolListe.innerHTML = gruplar.map((g) => `<section><h3>${escapeHtml(g.ad)}</h3><dl>${g.ogeler.map((o) => {
    n++;
    const tuslar = o.tus.map(kbd).join('<span class="ya">/</span>');
    const ad = o.tus.map((d) => birlesimMetni(d, MAC)).join(' ya da ');
    return `<div class="kisayol-oge"><dt aria-label="${escapeHtml(ad)}">${tuslar}</dt><dd>${escapeHtml(o.is)}${o.baglam ? ` <span class="baglam">(${escapeHtml(o.baglam)})</span>` : ''}</dd></div>`;
  }).join('')}</dl></section>`).join('') || '<p class="kisayol-bos">Bu aramaya uyan kısayol yok.</p>';
  $('#kisayol-sayi').textContent = kisayolArama.value.trim() ? `${n} kısayol bulundu.` : `${n} kısayol. ${MAC ? '⌘ Command, ⇧ Shift, ⌥ Option.' : ''}`.trim();
}

function kisayolAc() {
  const yardim = $('#yardim');
  if (yardim.open) yardim.close();
  kisayolArama.value = '';
  kisayolCiz();
  kisayolPencere.showModal();
  kisayolArama.focus();
}
kisayolArama.addEventListener('input', kisayolCiz);
kisayolArama.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') e.preventDefault(); // form yöntemi "dialog": Enter pencereyi kapatmasın
});
kisayolPencere.addEventListener('cancel', (e) => {
  // Esc önce aramayı temizler, ikinci Esc kapatır
  if (kisayolArama.value) {
    e.preventDefault();
    kisayolArama.value = '';
    kisayolCiz();
  }
});
document.addEventListener('keydown', (e) => {
  const t = e.target;
  const yaziAlaninda = !!(t.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]') || t.isContentEditable);
  if (!yardimTusuMu(e, yaziAlaninda)) return;
  if (kisayolPencere.open) { e.preventDefault(); kisayolPencere.close(); return; }
  if (document.querySelector('dialog[open]:not(#yardim):not(#bul)')) return; // başka bir pencere açıkken araya girme
  e.preventDefault();
  kisayolAc();
});

addEventListener('beforeunload', () => saveNow());
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && saveNow());

// ---------- Belgeler arası ----------
/** Etkin belgeyi editöre yükler. `keepScroll`: aynı belge yeniden okunuyorsa kaydırma yerinde kalsın. */
async function showActive(keepScroll) {
  const changedDoc = docId !== library.active;
  docId = library.active;
  const { doc: saved, history: hist } = await library.load(docId);
  history = hist;
  const scroller = document.scrollingElement;
  const y = keepScroll && !changedDoc ? scroller.scrollTop : 0;
  if (saved?.html != null) {
    await setEditor(saved.html || '<p><br></p>');
    titleInput.value = saved.title || '';
    document.title = saved.title ? `${saved.title} · Defter` : 'Defter';
  }
  refreshCode(true);
  updateCount();
  markLoaded();
  scroller.scrollTop = y;
  sidebar?.render();
  return saved;
}

/** Başka bir belgeye geçer: açık belge önce kaydedilir. */
async function openDocument(id) {
  if (readOnly() || id === docId || !library.has(id)) return false;
  if (!(await saveNow())) return false;   // kaydedilemeyen belgeden çıkılmaz
  if (!(await library.setActive(id))) {
    say('Belge açılamadı: tarayıcı deposuna yazılamadı.');
    return false;
  }
  await showActive(false);
  tabs?.announceSave(Date.now());   // izleyici sekmeler de bu belgeye geçsin
  const doc = library.docs.find((d) => d.id === id);
  say(`${doc?.title || 'Adsız belge'} açıldı · son değişiklik ${formatTime(doc?.updated ?? Date.now())}`);
  return true;
}

/** Boş bir belge oluşturup açar. */
async function newDocument() {
  if (!(await saveNow())) return false;
  let id;
  try {
    id = await library.create({ title: '', html: '' });
  } catch (e) {
    say(e.reason === 'quota' ? 'Yeni belge açılamadı: tarayıcı deposu dolu.' : 'Yeni belge açılamadı: tarayıcı deposuna yazılamadı.');
    return false;
  }
  await library.setActive(id);
  await showActive(false);
  tabs?.announceSave(Date.now());
  titleInput.focus();
  return true;
}

/** Belgenin adını değiştirir. Açık belgeyse başlık kutusu da değişir ve normal kayıt yolundan yazılır. */
async function renameDocument(id, title) {
  if (readOnly() || !library.has(id)) return false;
  const clean = cleanTitle(title);
  if (id === docId) {
    titleInput.value = clean;
    document.title = clean ? `${clean} · Defter` : 'Defter';
    const ok = await saveNow();
    sidebar?.render();
    if (ok) say(`Adı değişti: ${clean || 'Adsız belge'}`);
    return ok;
  }
  const res = await library.rename(id, clean);
  sidebar?.render();
  if (!res.ok) return say('Ad değiştirilemedi: tarayıcı deposuna yazılamadı.'), false;
  tabs?.announceSave(Date.now());
  say(`Adı değişti: ${clean || 'Adsız belge'}`);
  return true;
}

/** Belgenin kopyasını oluşturup açar (açık belgeyse önce kaydedilir: kopya son hali alsın). */
async function duplicateDocument(id) {
  if (readOnly() || !library.has(id)) return false;
  if (!(await saveNow())) return false;
  let copy;
  try {
    copy = await library.duplicate(id);
  } catch (e) {
    say(e.reason === 'quota' ? 'Kopyalanamadı: tarayıcı deposu dolu.' : 'Kopyalanamadı: tarayıcı deposuna yazılamadı.');
    return false;
  }
  if (!copy) return false;
  await library.setActive(copy);
  await showActive(false);
  tabs?.announceSave(Date.now());
  say(`Kopya açıldı: ${library.docs.find((d) => d.id === copy)?.title}`);
  return true;
}

/** Onay sorup belgeyi ve sürüm geçmişini siler. Açık belge silinirse en son değişen öteki açılır. */
async function deleteDocument(id) {
  if (readOnly() || !library.has(id)) return false;
  const meta = library.docs.find((d) => d.id === id);
  const name = meta.title || 'Adsız belge';
  const { history: hist } = id === docId ? { history } : await library.load(id);
  const dialog = $('#belge-sil');
  $('#belge-sil-metin').textContent = `“${name}” ve ${hist.length ? `${hist.length} sürümlük geçmişi` : 'geçmişi'} bu tarayıcıdan silinir. Bu geri alınamaz; gerekirse önce İndir ile yedek al.`;
  dialog.returnValue = '';
  dialog.showModal();
  const answer = await new Promise((r) => dialog.addEventListener('close', () => r(dialog.returnValue), { once: true }));
  if (answer !== 'sil') return false;
  const wasActive = id === docId;
  if (!wasActive && !(await saveNow())) return false;
  clearTimeout(saveTimer);
  await library.remove(id);
  if (wasActive) {
    lastSaved = { id: null, title: null, html: null };
    await showActive(false);
  }
  sidebar?.render();
  tabs?.announceSave(Date.now());
  scheduleCollect();   // yalnız o belgede kullanılan görseller artık toplanabilir
  say(`“${name}” silindi.`);
  return true;
}

// ---------- Sekmeler arası ----------
/** Belgeyi ve geçmişi depodan yeniden okur (izleyici sekmede ve yazarlık bu sekmeye geçince). */
async function loadFromStore() {
  await library.refresh();
  return showActive(true);
}

const banner = $('#sekme-uyari');
function showBanner(kind) {
  banner.hidden = !kind;
  banner.dataset.tur = kind || '';
  $('#sekme-metin').textContent = kind === 'cakisma'
    ? 'Bu belge başka bir sekmede değişti. Burada kaydedersen oradaki değişiklikler silinir.'
    : READER_TEXT;
  $('#sekme-devral').hidden = kind !== 'izleyici';
  $('#sekme-yukle').hidden = kind !== 'cakisma';
  $('#sekme-koru').hidden = kind !== 'cakisma';
}

const EDIT_CONTROLS = '.arac button, .arac select, .arac input, .gorsel-bar button, [data-action="yeni"], [data-action="ac"], [data-action="sablon"], [data-action="geriyukle"], [data-bul="degistir"], [data-bul="tumu"], #bul-yeni, #surum-yukle, #belge-yeni';
async function applyRole(next, why) {
  role = next;
  const reader = role === 'izleyici';
  document.body.classList.toggle('salt-okunur', reader);
  editor.contentEditable = reader ? 'false' : 'true';
  editor.setAttribute('aria-readonly', String(reader));
  titleInput.readOnly = reader;
  for (const el of document.querySelectorAll(EDIT_CONTROLS)) el.disabled = reader;
  sidebar?.render();   // belge işlemleri menüsü de salt okunurda kapalı
  showBanner(reader ? 'izleyici' : null);
  if (reader) {
    clearTimeout(saveTimer);
    say(why === 'devretti' ? 'Yazma öteki sekmeye geçti. Burada salt okunur.' : 'Salt okunur: belge başka bir sekmede açık.');
    return;
  }
  // Yazarlık bu sekmeye geçti: öteki sekmenin son halini al.
  if (why === 'sira' || why === 'devraldi') {
    await loadFromStore();
    say('Yazma bu sekmeye geçti.');
    if (why === 'devraldi') editor.focus();
  }
}

$('#sekme-devral').addEventListener('click', async () => {
  const btn = $('#sekme-devral');
  btn.disabled = true;
  say('Öteki sekme kaydediyor…', true);
  await tabs.takeOver();
  btn.disabled = false;
});
$('#sekme-yukle').addEventListener('click', async () => {
  snapshot('öteki sekmenin halini yüklemeden önce');
  await loadFromStore();
  showBanner(null);
  say('Öteki sekmenin hali yüklendi. Seninki geçmişte duruyor.');
});
$('#sekme-koru').addEventListener('click', () => {
  showBanner(null);
  saveNow();
});

// Bellek deposunda her sekmenin verisi ayrıdır; eşgüdüm yalnız ortak depoda anlamlı.
tabs = coordinateTabs(store.kind === 'memory' ? { locks: null, Channel: null } : {
  onRole: (next, why) => applyRole(next, why),
  onRemoteSave: (msg, current) => {
    if (current === 'izleyici') {
      loadFromStore().then(() => say(`Öteki sekmede kaydedildi · ${formatTime(msg.at)}`, true));
    } else {
      showBanner('cakisma'); // Web Locks olmayan eski tarayıcı: iki sekme de yazar
    }
  },
  beforeHandOver: () => saveNow(true),
});
await tabs.start();
addEventListener('pagehide', () => tabs.close());

// ---------- Odak modu ----------
// Araçlar gizlenir; yazılan paragraf öne çıkar (ötekiler soluk), imleç satırı ekranın üçte biri dolayında kalır.
// Soluklaştırma belgeye sınıf eklemez: yalnız #odak-kural'a bir nth-child kuralı yazılır, belgeye iz kalmaz.
const ODAK_TERCIH = 'defter:odak';
const odakDugme = $('#odak-dugme');
const odakCubuk = $('#odak-cubuk');
const odakKural = $('#odak-kural');
let odakTercih = (() => {
  try { return tercihOku(localStorage.getItem(ODAK_TERCIH)); } catch { return tercihOku(null); }
})();
let odakSira = -1;
let odakCubukZaman = 0;
const odakta = () => document.body.classList.contains('odak');

function odakTercihYaz() {
  try { localStorage.setItem(ODAK_TERCIH, JSON.stringify(odakTercih)); } catch { /* özel kip */ }
}

function odakAc(ac) {
  if (ac === odakta()) return;
  document.body.classList.toggle('odak', ac);
  document.body.classList.toggle('odak-soluk', ac && odakTercih.soluk);
  odakDugme.setAttribute('aria-pressed', String(ac));
  odakCubuk.hidden = !ac;
  $('#odak-soluk').checked = odakTercih.soluk;
  $('#odak-daktilo').checked = odakTercih.daktilo;
  odakSira = -1;
  odakKural.textContent = '';
  if (ac) {
    odakCubukGoster();
    restoreSelection();
    odakIzle();
    odakKaydir(true);
    say('Odak modu: araçlar gizlendi. Biçimlendirme kısayolları çalışır; Esc ile çık.');
  } else {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    say('Odak modundan çıkıldı.');
  }
}

/** İmlecin bloğunu bulup soluklaştırma kuralını günceller (yalnız blok değişince yazar). */
function odakIzle() {
  if (!odakta() || !odakTercih.soluk) return;
  const sel = getSelection();
  const sira = sel.rangeCount && inEditor(sel.focusNode) ? blokSirasi(sel.focusNode, editor) : -1;
  if (sira === odakSira) return;
  odakSira = sira;
  odakKural.textContent = solukKurali(sira);
}

/** Daktilo kaydırması: imleç satırını hedef çizgiye getirir. */
function odakKaydir(hemen = false) {
  if (!odakta() || !odakTercih.daktilo) return;
  const sel = getSelection();
  if (!sel.rangeCount || !inEditor(sel.focusNode)) return;
  const r = sel.getRangeAt(0).cloneRange();
  r.collapse(false);
  let kutu = r.getClientRects()[0];
  if (!kutu) {
    // Boş satırda aralığın kutusu olmaz: bloğun kendisine bak.
    const el = sel.focusNode.nodeType === 1 ? sel.focusNode : sel.focusNode.parentElement;
    kutu = el?.getBoundingClientRect();
  }
  if (!kutu) return;
  const dy = daktiloKaydir(kutu.top, innerHeight);
  if (dy) scrollBy({ top: dy, behavior: hemen || azHareket.matches ? 'auto' : 'smooth' });
}

function odakCubukGoster() {
  odakCubuk.classList.add('gorunur');
  clearTimeout(odakCubukZaman);
  odakCubukZaman = setTimeout(() => {
    if (!odakCubuk.matches(':hover, :focus-within')) odakCubuk.classList.remove('gorunur');
  }, 2500);
}

odakDugme.addEventListener('click', () => odakAc(!odakta()));
$('#odak-cik').addEventListener('click', () => { odakAc(false); odakDugme.focus(); });
$('#odak-soluk').addEventListener('change', (e) => {
  odakTercih = { ...odakTercih, soluk: e.target.checked };
  odakTercihYaz();
  document.body.classList.toggle('odak-soluk', odakta() && odakTercih.soluk);
  odakSira = -1;
  odakKural.textContent = '';
  odakIzle();
});
$('#odak-daktilo').addEventListener('change', (e) => {
  odakTercih = { ...odakTercih, daktilo: e.target.checked };
  odakTercihYaz();
});
$('#odak-tam').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  else document.documentElement.requestFullscreen?.().catch(() => say('Tam ekran açılamadı: tarayıcı izin vermedi.'));
});
document.addEventListener('fullscreenchange', () => $('#odak-tam').setAttribute('aria-pressed', String(!!document.fullscreenElement)));
document.addEventListener('selectionchange', () => odakta() && odakIzle());
editor.addEventListener('input', () => odakta() && requestAnimationFrame(() => odakKaydir()));
editor.addEventListener('keyup', (e) => {
  if (odakta() && /^(Arrow(Up|Down)|Page(Up|Down)|Enter|Backspace|Delete)$/.test(e.key)) odakKaydir();
});
document.addEventListener('mousemove', (e) => {
  if (odakta() && e.clientY < 70) odakCubukGoster();
});
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    odakAc(!odakta());
  } else if (e.key === 'Escape' && odakta() && !e.defaultPrevented && !document.querySelector('dialog[open]') && $('#tablo-secici').hidden) {
    odakAc(false);
  }
});

// ---------- Başlangıç ----------
sidebar = createSidebar({
  root: $('#kenar'),
  docs: () => library.docs,
  active: () => docId,
  onOpen: (id) => openDocument(id),
  onCreate: () => actions.yeni(),
  onRename: (id, title) => renameDocument(id, title),
  onDuplicate: (id) => duplicateDocument(id),
  onDelete: (id) => deleteDocument(id),
  readOnly: () => readOnly(),
});
const { doc: saved } = await library.load(docId);
if (saved?.html) {
  // Eski kayıtta gömülü (data:) görseller varsa depoya alınır; ilk kayıtta belge küçülür.
  const adopted = await setEditor(saved.html);
  titleInput.value = saved.title || '';
  refreshCode(true);
  markLoaded();
  if (adopted) changed();
  document.title = saved.title ? `${saved.title} · Defter` : 'Defter';
  if (role === 'yazar') say(`Son kayıt · ${formatTime(saved.at || Date.now())}`, true);
} else {
  // Karşılama metni yalnız ilk açılışta; sonradan açılan boş belge boş başlar.
  editor.innerHTML = libReport?.created ? WELCOME : '<p><br></p>';
}
if (store.kind === 'memory') say('Tarayıcı deposu kapalı: yazdıkların sayfa kapanınca silinir. İndir ile yedek al.');
else if (library.store !== store) say('Belgeler açılamadı: yazdıkların bu sayfada kalır, kaydedilmez. İndir ile yedek al.');
else if (libError) say('Belge dizini yazılamadı. İndir ile yedek al.');
refreshCode(true);
updateCount();
anaHatAc(!anaHatDar.matches && anaHatTercihi(), false);

// Eski sürümler görselleri gömülü (data:) taşıyorsa bir kez depoya alınır; geçmiş birkaç kat küçülür.
if (role === 'yazar' && history.some((s) => s.html.includes('src="data:image/'))) {
  const moved = [];
  let ok = true;
  for (const s of history) {
    const res = await images.extract(s.html);
    ok &&= res.ok;
    moved.push(res.ok ? { ...s, html: res.html } : s);
  }
  history = moved;
  await persistHistory();
  if (!ok) console.warn('Defter: bazı eski görseller depoya alınamadı, sürümde gömülü kaldı.');
}

// Uygulama olarak kurulum: "Yeni belge" kısayolu, dosya ilişkilendirmesi ve kurulum düğmesi.
pwaKur({
  ac: openFile,
  yeni: () => actions.yeni(),
  say,
  dugme: document.getElementById('kur-dugme'),
  surum: { kutu: document.getElementById('surum-bildirimi'), kaydet: () => saveNow(), depoKapali: () => store.kind === 'memory' },
});
