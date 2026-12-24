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
