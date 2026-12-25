// Tablo ekleme: boş tablo, yapıştırılan metinden tablo (sekmeli ya da Markdown), hücreler arası gezinme.
// DOM'a dokunan tek işlev hucreSirasi'dır; geri kalanı metin alır, metin döndürür.

import { fromMarkdown } from './markdown-oku.js';
import { escapeHtml } from './highlight.js';

/** Izgara seçicinin boyutu; daha büyüğü pencereden. */
export const IZGARA = { satir: 8, sutun: 10 };
export const SINIR = { satir: 100, sutun: 20 };

const hucre = (tag, ic = '<br>') => `<${tag}>${ic === '' ? '<br>' : ic}</${tag}>`;

/** Boş tablo. baslik: ilk satır <th>'lerden oluşan <thead>. Ardına imlecin çıkabileceği boş paragraf eklenir. */
export function bosTablo(satir, sutun, baslik = true) {
  const s = Math.min(SINIR.satir, Math.max(1, Math.floor(satir) || 1));
  const k = Math.min(SINIR.sutun, Math.max(1, Math.floor(sutun) || 1));
  const tr = (tag) => `<tr>${hucre(tag).repeat(k)}</tr>`;
  return `<table>${baslik ? `<thead>${tr('th')}</thead>` : ''}<tbody>${tr('td').repeat(s)}</tbody></table><p><br></p>`;
}

/**
 * Sekmeyle ayrılmış satırlar (Excel, Numbers, LibreOffice, uçbirim): en az iki satır, her satırda aynı sayıda
 * (en az iki) hücre. Excel'in tırnaklı hücreleri ("satır\nsonu", "a""b") çözülür. Uymazsa null.
 * @returns {string[][] | null}
 */
export function sekmeliOku(metin) {
  const s = String(metin).replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (!s.includes('\t') || !s.includes('\n')) return null;
  const satirlar = [];
  let satir = [];
  let cur = '';
  let i = 0;
  let hucreBasi = true;
  while (i < s.length) {
    const ch = s[i];
    if (hucreBasi && ch === '"') {
      // tırnaklı hücre: kapanış tırnağından sonra sekme, satır sonu ya da metin sonu gelmeli
      let j = i + 1;
      let ic = '';
      let kapandi = false;
      while (j < s.length) {
        if (s[j] === '"' && s[j + 1] === '"') {
          ic += '"';
          j += 2;
        } else if (s[j] === '"') {
          j++;
          kapandi = true;
          break;
        } else ic += s[j++];
      }
      if (!kapandi || (j < s.length && s[j] !== '\t' && s[j] !== '\n')) {
        // tırnak kapanmıyor ya da hücrenin sonunda değil: düz metin say
        cur += ch;
        i++;
        hucreBasi = false;
        continue;
      }
      cur = ic;
      i = j;
      hucreBasi = false;
      continue;
    }
    if (ch === '\t') {
      satir.push(cur);
      cur = '';
      hucreBasi = true;
    } else if (ch === '\n') {
      satir.push(cur);
      satirlar.push(satir);
      satir = [];
      cur = '';
      hucreBasi = true;
    } else {
      cur += ch;
      hucreBasi = false;
    }
    i++;
  }
  satir.push(cur);
  satirlar.push(satir);
  const k = satirlar[0].length;
  if (satirlar.length < 2 || k < 2 || k > SINIR.sutun || satirlar.length > SINIR.satir) return null;
  return satirlar.every((r) => r.length === k) ? satirlar : null;
}

/** Hücre metinleri → başlıksız tablo HTML'i (metin kaçırılır, hücre içi satır sonu <br> olur). */
export function veridenTablo(satirlar) {
  const ic = (t) => escapeHtml(t.trim()).replace(/\n/g, '<br>');
  return `<table><tbody>${satirlar.map((r) => `<tr>${r.map((t) => hucre('td', ic(t))).join('')}</tr>`).join('')}</tbody></table><p><br></p>`;
}

/**
 * Markdown (GFM) tablo metni: tek başına bir tablodan oluşuyorsa editör HTML'i, değilse null.
 * Hücre içi Markdown (kalın, kod, bağlantı) Markdown okuyucusunca çevrilir.
 */
export function markdownTablo(metin) {
  const s = String(metin).trim();
  if (!s.includes('|') || !/\n\s*\|?\s*:?-+:?\s*\|/.test(s)) return null;
  const { html } = fromMarkdown(s);
  const t = html.trim();
  // yalnız tek bir tablo: içinde ikinci bir <table> ya da tablo dışı blok olmamalı
  if (!/^<table[\s>]/.test(t) || !t.endsWith('</table>') || t.indexOf('<table', 1) !== -1) return null;
  return `${t}<p><br></p>`;
}

/** Yapıştırılan düz metin tabloya dönüşüyorsa HTML'i, değilse null. */
export function metindenTablo(metin) {
  const md = markdownTablo(metin);
  if (md) return md;
  const v = sekmeliOku(metin);
  return v ? veridenTablo(v) : null;
}

/**
 * Tab / Shift+Tab hedefi: tablodaki hücreler okuma sırasıyla (thead, tbody, tfoot), içinde bulunulan
 * hücreden bir sonraki ya da önceki. Tablonun sonunda ya da başında null.
 */
export function hucreSirasi(td, geri = false) {
  const tablo = td.closest('table');
  const hepsi = [...tablo.querySelectorAll('th, td')].filter((h) => h.closest('table') === tablo);
  const i = hepsi.indexOf(td);
  return hepsi[geri ? i - 1 : i + 1] || null;
}

// ---------- Tablo düzenleme: satır ve sütun ----------
//
// Tablo bir modele okunur, model saf işlevlerle değişir, sonra HTML'e geri yazılır. Editör yeni tabloyu
// eskisinin yerine tek bir düzenleme komutuyla koyar; böylece her işlem tek Ctrl+Z ile geri alınır.
//
// Model: { baslik: boolean, satirlar: Hucre[][] }; Hucre = { ic: string (HTML), hiza: '' | 'left' | 'center' | 'right' | 'justify' }.
// baslik doğruysa satirlar[0] başlık satırıdır (<thead> içinde <th>'ler).

const bos = (hiza = '') => ({ ic: '<br>', hiza });

/** Satır uzunluklarını eşitler (eksik hücreler boş, sütunun hizasıyla). */
export function duzle(m) {
  const k = Math.max(1, ...m.satirlar.map((s) => s.length));
  const hiza = Array.from({ length: k }, (_, j) => m.satirlar.find((s) => s[j])?.[j].hiza ?? '');
  return { baslik: m.baslik, satirlar: m.satirlar.map((s) => Array.from({ length: k }, (_, j) => s[j] ?? bos(hiza[j]))) };
}

/** Sütunun hizası: ilk gövde hücresinden (yoksa başlıktan), Markdown dışa aktarımıyla aynı kural. */
export function sutunHizasi(m, j) {
  const ilk = m.satirlar[m.baslik && m.satirlar.length > 1 ? 1 : 0];
  return ilk?.[j]?.hiza ?? '';
}

const kopya = (m) => ({ baslik: m.baslik, satirlar: m.satirlar.map((s) => s.map((h) => ({ ...h }))) });
const sinirla = (n, a, b) => Math.min(b, Math.max(a, n));

/**
 * Her işlem { model, hedef: [satır, sütun] } döner; hedef imlecin gideceği hücredir.
 * model null ise tablo silinmelidir (son satır ya da son sütun silindi). İşlem yapılamıyorsa null döner.
 */
export function satirEkle(m, i, sonra = true) {
  if (m.satirlar.length >= SINIR.satir + (m.baslik ? 1 : 0)) return null;
  const y = kopya(m);
  // başlığın üstüne satır eklenmez: yeni satır başlığın hemen altına, ilk gövde satırı olur
  let yer = sonra ? i + 1 : i;
  if (y.baslik && yer === 0) yer = 1;
  y.satirlar.splice(yer, 0, y.satirlar[0].map((_, j) => bos(sutunHizasi(m, j))));
  return { model: y, hedef: [yer, 0] };
}

/** i: imlecin bulunduğu satır (yeni sütunda aynı satıra gidilir). */
export function sutunEkle(m, j, sonra = true, i = 0) {
  if (m.satirlar[0].length >= SINIR.sutun) return null;
  const y = kopya(m);
  const yer = sonra ? j + 1 : j;
  for (const s of y.satirlar) s.splice(yer, 0, bos());
  return { model: y, hedef: [i, yer] };
}

export function satirSil(m, i) {
  if (m.satirlar.length <= 1) return { model: null, hedef: null };
  const y = kopya(m);
  y.satirlar.splice(i, 1);
  if (i === 0) y.baslik = false; // başlık satırı silindi: kalan satırlar gövde
  return { model: y, hedef: [sinirla(i, 0, y.satirlar.length - 1), 0] };
}

export function sutunSil(m, j, i = 0) {
  if (m.satirlar[0].length <= 1) return { model: null, hedef: null };
  const y = kopya(m);
  for (const s of y.satirlar) s.splice(j, 1);
  return { model: y, hedef: [i, sinirla(j, 0, y.satirlar[0].length - 1)] };
}

/** Satırı yukarı (−1) ya da aşağı (+1) taşır. Başlık satırı yerinde kalır, gövde satırı başlığa çıkmaz. */
export function satirTasi(m, i, yon) {
  const h = i + yon;
  if (h < 0 || h >= m.satirlar.length || (m.baslik && (i === 0 || h === 0))) return null;
  const y = kopya(m);
  [y.satirlar[i], y.satirlar[h]] = [y.satirlar[h], y.satirlar[i]];
  return { model: y, hedef: [h, 0] };
}

export function sutunTasi(m, j, yon, i = 0) {
  const h = j + yon;
  if (h < 0 || h >= m.satirlar[0].length) return null;
  const y = kopya(m);
  for (const s of y.satirlar) [s[j], s[h]] = [s[h], s[j]];
  return { model: y, hedef: [i, h] };
}

/** Sütundaki bütün hücreleri hizalar ('' = varsayılan, soldan). */
export function hizala(m, j, hiza, i = 0) {
  const y = kopya(m);
  for (const s of y.satirlar) s[j].hiza = hiza;
  return { model: y, hedef: [i, j] };
}

/** İlk satırı başlık yapar ya da başlıktan çıkarır. Tek satırlık tablo başlıksız kalamaz değil: kalabilir. */
export function baslikDegistir(m) {
  const y = kopya(m);
  y.baslik = !y.baslik;
  return { model: y, hedef: [0, 0] };
}

/** Modelden tablo HTML'i (editörün ürettiği biçimde). */
export function modeldenHtml(m) {
  // hiza yalnız bilinen değerlerden biri olabilir (style özniteliğine kaçırılmadan yazılır)
  const hiza = (h) => (['left', 'center', 'right', 'justify'].includes(h.hiza) ? h.hiza : '');
  const hucreHtml = (tag, h) => `<${tag}${hiza(h) ? ` style="text-align: ${hiza(h)}"` : ''}>${h.ic || '<br>'}</${tag}>`;
  const tr = (s, tag) => `<tr>${s.map((h) => hucreHtml(tag, h)).join('')}</tr>`;
  const [ilk, ...kalan] = m.satirlar;
  const govde = m.baslik ? kalan : m.satirlar;
  return `<table>${m.baslik ? `<thead>${tr(ilk, 'th')}</thead>` : ''}${govde.length ? `<tbody>${govde.map((s) => tr(s, 'td')).join('')}</tbody>` : ''}</table>`;
}
