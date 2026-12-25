import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bosTablo, sekmeliOku, veridenTablo, markdownTablo, metindenTablo, SINIR,
  duzle, sutunHizasi, satirEkle, sutunEkle, satirSil, sutunSil, satirTasi, sutunTasi, hizala, baslikDegistir, modeldenHtml,
} from '../src/tablo.js';
import { toMarkdown } from '../src/markdown.js';
import { fromMarkdown } from '../src/markdown-oku.js';
import { parse } from './kucuk-dom.js';

test('boş tablo: başlıklı, başlıksız, sınırlar', () => {
  assert.equal(bosTablo(2, 3, true), '<table><thead><tr><th><br></th><th><br></th><th><br></th></tr></thead><tbody><tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></tbody></table><p><br></p>');
  assert.equal(bosTablo(1, 1, false), '<table><tbody><tr><td><br></td></tr></tbody></table><p><br></p>');
  const dev = bosTablo(1e6, 1e6, false);
  assert.equal((dev.match(/<tr>/g) || []).length, SINIR.satir);
  assert.equal((dev.match(/<td>/g) || []).length, SINIR.satir * SINIR.sutun);
  assert.equal(bosTablo(0, -3, false), bosTablo(1, 1, false), 'geçersiz sayı 1 olur');
});

test('boş tablo Markdown\'a başlıklı GFM tablosu olarak çıkar ve geri okunur', () => {
  const md = toMarkdown(parse(bosTablo(2, 2, true))).text;
  assert.match(md, /^\| +\| +\|\n\| -+ \| -+ \|/);
  assert.match(fromMarkdown(md).html, /^<table>/);
});

test('sekmeli metin: Excel kopyası, tırnaklı hücreler', () => {
  assert.deepEqual(sekmeliOku('Ad\tYaş\nAli\t30\nAyşe\t28\n'), [['Ad', 'Yaş'], ['Ali', '30'], ['Ayşe', '28']]);
  assert.deepEqual(sekmeliOku('a\tb\r\nc\td'), [['a', 'b'], ['c', 'd']], 'Windows satır sonu');
  // Excel hücre içi satır sonunu ve tırnağı tırnaklı yazar
  assert.deepEqual(sekmeliOku('"iki\nsatır"\t"x ""y"" z"\nson\t'), [['iki\nsatır', 'x "y" z'], ['son', '']]);
  // kapanmayan ya da hücre ortasında biten tırnak düz karakterdir
  assert.deepEqual(sekmeliOku('"açık\tb\nc\td'), [['"açık', 'b'], ['c', 'd']]);
  assert.deepEqual(sekmeliOku('"a" b\tc\nd\te'), [['"a" b', 'c'], ['d', 'e']]);
});

test('sekmeli metin değil: tek satır, tek sütun, düzensiz satırlar, sınır', () => {
  assert.equal(sekmeliOku('a\tb\tc'), null, 'tek satır');
  assert.equal(sekmeliOku('a\nb\nc'), null, 'sekme yok');
  assert.equal(sekmeliOku('a\tb\nc'), null, 'ikinci satır kısa');
  assert.equal(sekmeliOku('  kod\tsatırı\n\tgirintili\tüç'), null, 'düzensiz');
  assert.equal(sekmeliOku(Array.from({ length: SINIR.satir + 1 }, () => 'a\tb').join('\n')), null, 'çok satır');
});

test('sekmeli veriden tablo: kaçırma ve hücre içi satır sonu', () => {
  assert.equal(
    veridenTablo([['<b>', 'a\nb'], [' x ', '']]),
    '<table><tbody><tr><td>&lt;b&gt;</td><td>a<br>b</td></tr><tr><td>x</td><td><br></td></tr></tbody></table><p><br></p>',
  );
});

test('Markdown tablo metni: hizalama ve hücre içi biçim', () => {
  const html = markdownTablo('| Ad | Puan |\n| :-- | --: |\n| **Ali** | `9` |\n');
  assert.match(html, /^<table>/);
  assert.match(html, /<th[^>]*>Ad<\/th>/);
  assert.match(html, /<strong>Ali<\/strong>/);
  assert.match(html, /<code>9<\/code>/);
  assert.match(html, /text-align: ?right/);
  assert.ok(html.endsWith('</table><p><br></p>'));
});

test('Markdown tablo değil: önünde ya da ardında başka blok, ayraçsız boru', () => {
  assert.equal(markdownTablo('Giriş\n\n| a | b |\n| - | - |\n| 1 | 2 |'), null);
  assert.equal(markdownTablo('| a | b |\n| - | - |\n\nSonra paragraf'), null);
  assert.equal(markdownTablo('a | b\nc | d'), null);
  assert.equal(markdownTablo('düz metin'), null);
});

test('metinden tablo: önce Markdown, sonra sekmeli, yoksa null', () => {
  assert.match(metindenTablo('| a | b |\n|---|---|\n| 1 | 2 |'), /<thead>/);
  assert.match(metindenTablo('1\t2\n3\t4'), /^<table><tbody>/);
  assert.equal(metindenTablo('merhaba\ndünya'), null);
});

// ---------- satır ve sütun düzenleme ----------

const h = (ic, hiza = '') => ({ ic, hiza });
/** 3 satır (başlık + 2), 3 sütun; ikinci sütun ortalı. */
const ornek = () => ({
  baslik: true,
  satirlar: [
    [h('Ad'), h('Adet', 'center'), h('Not')],
    [h('elma'), h('3', 'center'), h('<b>taze</b>')],
    [h('armut'), h('5', 'center'), h('<br>')],
  ],
});
const metin = (m) => m.satirlar.map((s) => s.map((x) => x.ic.replace(/<[^>]+>/g, '') || '·').join(' ')).join(' / ');

test('düzle: eksik hücreler boş, sütunun hizasıyla', () => {
  const m = duzle({ baslik: false, satirlar: [[h('a'), h('b', 'right')], [h('c')]] });
  assert.equal(m.satirlar[1].length, 2);
  assert.deepEqual(m.satirlar[1][1], { ic: '<br>', hiza: 'right' });
  assert.equal(sutunHizasi(ornek(), 1), 'center');
});

test('satır ekleme: yeni satır sütun hizalarını alır, başlığın üstüne eklenmez', () => {
  const m = ornek();
  const alt = satirEkle(m, 1, true);
  assert.equal(metin(alt.model), 'Ad Adet Not / elma 3 taze / · · · / armut 5 ·');
  assert.deepEqual(alt.hedef, [2, 0]);
  assert.equal(alt.model.satirlar[2][1].hiza, 'center');
  const ust = satirEkle(m, 0, false);
  assert.deepEqual(ust.hedef, [1, 0], 'başlığın üstü yerine altına');
  assert.equal(ust.model.satirlar[0][0].ic, 'Ad');
  assert.equal(metin(m), 'Ad Adet Not / elma 3 taze / armut 5 ·', 'girdi değişmez');
  const basliksiz = satirEkle({ ...ornek(), baslik: false }, 0, false);
  assert.deepEqual(basliksiz.hedef, [0, 0]);
});

test('sütun ekleme ve sınır', () => {
  const s = sutunEkle(ornek(), 0, true, 2);
  assert.equal(metin(s.model), 'Ad · Adet Not / elma · 3 taze / armut · 5 ·');
  assert.deepEqual(s.hedef, [2, 1], 'aynı satırda yeni sütun');
  assert.equal(sutunEkle(ornek(), 2, false).model.satirlar[0][2].ic, '<br>');
  const genis = { baslik: false, satirlar: [Array.from({ length: SINIR.sutun }, () => h('x'))] };
  assert.equal(sutunEkle(genis, 0), null);
  const uzun = { baslik: false, satirlar: Array.from({ length: SINIR.satir }, () => [h('x')]) };
  assert.equal(satirEkle(uzun, 0), null);
  assert.ok(satirEkle({ baslik: true, satirlar: Array.from({ length: SINIR.satir }, () => [h('x')]) }, 0), 'başlık sınıra sayılmaz');
});

test('silme: başlık satırı silinince tablo başlıksız kalır, son satır ya da sütun tabloyu siler', () => {
  const s = satirSil(ornek(), 0);
  assert.equal(s.model.baslik, false);
  assert.equal(metin(s.model), 'elma 3 taze / armut 5 ·');
  assert.deepEqual(satirSil(ornek(), 2).hedef, [1, 0], 'son satır silinince imleç bir üstte');
  assert.deepEqual(sutunSil(ornek(), 2).hedef, [0, 1]);
  assert.equal(metin(sutunSil(ornek(), 1).model), 'Ad Not / elma taze / armut ·');
  assert.deepEqual(satirSil({ baslik: false, satirlar: [[h('a')]] }, 0), { model: null, hedef: null });
  assert.equal(sutunSil({ baslik: false, satirlar: [[h('a')], [h('b')]] }, 0).model, null);
});

test('taşıma: başlık yerinde kalır, kenarda taşınmaz', () => {
  assert.equal(metin(satirTasi(ornek(), 2, -1).model), 'Ad Adet Not / armut 5 · / elma 3 taze');
  assert.equal(satirTasi(ornek(), 1, -1), null, 'gövde satırı başlığa çıkmaz');
  assert.equal(satirTasi(ornek(), 0, 1), null, 'başlık aşağı inmez');
  assert.equal(satirTasi(ornek(), 2, 1), null);
  assert.ok(satirTasi({ ...ornek(), baslik: false }, 1, -1));
  const s = sutunTasi(ornek(), 1, 1);
  assert.equal(metin(s.model), 'Ad Not Adet / elma taze 3 / armut · 5');
  assert.equal(s.model.satirlar[1][2].hiza, 'center', 'hiza sütunla gider');
  assert.deepEqual(s.hedef, [0, 2]);
  assert.equal(sutunTasi(ornek(), 0, -1), null);
});

test('HTML: bilinmeyen hiza değeri style özniteliğine yazılmaz', () => {
  const kotu = { baslik: false, satirlar: [[h('a', 'left" onmouseover="alert(1)')]] };
  assert.equal(modeldenHtml(kotu), '<table><tbody><tr><td>a</td></tr></tbody></table>');
});

test('hizalama ve başlık satırı', () => {
  const m = hizala(ornek(), 0, 'right').model;
  assert.deepEqual(m.satirlar.map((s) => s[0].hiza), ['right', 'right', 'right']);
  assert.equal(baslikDegistir(ornek()).model.baslik, false);
});

test('HTML: başlık thead/th, hiza style, içerik korunur; Markdown gidiş-dönüş', () => {
  const html = modeldenHtml(sutunTasi(ornek(), 1, 1).model);
  assert.equal(html, '<table><thead><tr><th>Ad</th><th>Not</th><th style="text-align: center">Adet</th></tr></thead>'
    + '<tbody><tr><td>elma</td><td><b>taze</b></td><td style="text-align: center">3</td></tr>'
    + '<tr><td>armut</td><td><br></td><td style="text-align: center">5</td></tr></tbody></table>');
  assert.equal(toMarkdown(parse(html)).text,
    '| Ad | Not | Adet |\n| --- | --- | :---: |\n| elma | **taze** | 3 |\n| armut |  | 5 |\n');
  assert.equal(modeldenHtml({ baslik: false, satirlar: [[h('')]] }), '<table><tbody><tr><td><br></td></tr></tbody></table>');
  assert.equal(modeldenHtml({ baslik: true, satirlar: [[h('a')]] }), '<table><thead><tr><th>a</th></tr></thead></table>');
});
