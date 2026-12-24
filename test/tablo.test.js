import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bosTablo, sekmeliOku, veridenTablo, markdownTablo, metindenTablo, SINIR } from '../src/tablo.js';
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
