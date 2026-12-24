// Markdown gidiş-dönüş: editör HTML'i → Markdown → HTML.
//
// 1. Derlem: editörün ürettiği biçimdeki belgeler birebir aynı HTML'e döner.
// 2. Sabit nokta: tohumlu rastgele belgelerde MD₁ → HTML → MD₂ aynıdır ve düz metin kaybolmaz.
// 3. Kaçırma: Markdown işaretleriyle dolu metin, biçime dönüşmeden düz metin olarak geri gelir.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMarkdown } from '../src/markdown.js';
import { fromMarkdown } from '../src/markdown-oku.js';
import { parse } from './kucuk-dom.js';

const toMd = (html, title = '') => toMarkdown(parse(html), { title }).text;
const back = (html, title = '') => {
  const r = fromMarkdown(toMd(html, title));
  return { html: r.html, title: r.title };
};
// blok sonları ve <br> boşluk sayılır (yoksa "<p>a</p><p>b</p>" ile "ab" aynı görünür)
const plain = (html) => parse(html.replace(/<br>|<\/?(?:p|li|ul|ol|h\d|td|th|tr|pre|blockquote|table)>/g, ' $&')).textContent.replace(/\s+/g, ' ').trim();

// ---------- 1. derlem ----------

const DERLEM = {
  'başlıklar ve paragraflar': '<h2>Alt başlık</h2><p>Bir paragraf.</p><h3>Üçüncü</h3><h4>Dördüncü</h4><p>Son.</p>',
  'satır içi biçimler': '<p>Bir <strong>kalın</strong>, <em>eğik</em>, <s>çizik</s>, <u>altı</u>, <mark>işaretli</mark>, H<sub>2</sub>O, x<sup>2</sup> ve <code>kod</code>.</p>',
  'iç içe biçimler': '<p><strong>kalın <em>ve eğik</em> kalın</strong> <em><strong>ikisi</strong></em></p>',
  'bağlantı ve görsel': '<p><a href="https://ornek.org/yol?a=1&amp;b=2" title="Başlık">bağlantı</a> ve <img src="https://ornek.org/r.png" alt="resim"> ve <a href="mailto:ali@ornek.org">ali@ornek.org</a></p>',
  'satır kırılması': '<p>bir<br>iki<br>üç</p>',
  'sıkı iç içe listeler': '<ol><li>bir<ul><li>a</li><li>b<ol><li>derin</li></ol></li></ul></li><li>iki</li></ol>',
  'gevşek liste': '<ul><li><p>bir</p><p>devam</p></li><li><p>iki</p></li></ul>',
  'art arda listeler': '<ul><li>a</li></ul><ul><li>b</li></ul><ol><li>c</li></ol>',
  'alıntı': '<blockquote><p>alıntı <strong>kalın</strong></p><blockquote><p>iç</p></blockquote></blockquote><p>dış</p>',
  'kod blokları': '<pre><code data-lang="js">const a = 1 &lt; 2;\nif (a) { return `x`; }</code></pre><pre><code data-lang="kod">```\niç çit\n```</code></pre>',
  'ayraç': '<p>üst</p><hr><p>alt</p>',
  'tablo': '<table><thead><tr><th>Ad</th><th style="text-align: center">Not</th><th style="text-align: right">Sayı</th></tr></thead><tbody><tr><td>a | b</td><td style="text-align: center"><strong>x</strong></td><td style="text-align: right">1</td></tr></tbody></table>',
  'başlıksız tablo': '<table><tbody><tr><td>1</td><td>2</td></tr><tr><td>3</td><td>4</td></tr></tbody></table>',
  'birleşik hücreli tablo': '<table><tbody><tr><td colspan="2">ikili</td></tr><tr><td>a</td><td>b</td></tr></tbody></table>',
  'kbd': '<p><kbd>Ctrl</kbd> + <kbd>S</kbd></p>',
  'işaretli düz metin': '<p>*yıldız* _alt_ [köşeli](değil) &lt;etiket&gt; `ters` ~~çizgi~~ # diyez 1. sayı \\ ters bölü &amp; ve | dikey</p>',
  'satır başı işaretleri': '<p># başlık değil</p><p>- liste değil</p><p>1. sıra değil</p><p>&gt; alıntı değil</p><p>+ artı</p><p>---</p><p>===</p>',
  'sözcük içi alt çizgi': '<p>snake_case_adı ve 2*3*4</p>',
};

for (const [ad, html] of Object.entries(DERLEM)) {
  test(`derlem: ${ad}`, () => {
    assert.equal(back(html).html, html, toMd(html));
  });
}

test('belge adı: başlıkla başlamayan ve başlıkla başlayan belgede kaybolmaz', () => {
  assert.deepEqual(back('<p>metin</p>', 'Belgem #1'), { html: '<p>metin</p>', title: 'Belgem #1' });
  assert.deepEqual(back('<h1>Giriş</h1><p>metin</p>', 'Belgem'), { html: '<h1>Giriş</h1><p>metin</p>', title: 'Belgem' });
  assert.deepEqual(back('<h1>Aynı</h1>', 'Aynı'), { html: '<h1>Aynı</h1>', title: 'Aynı' });
  assert.deepEqual(back('<p>a</p>', 'Tırnaklı "ad" \\ ters'), { html: '<p>a</p>', title: 'Tırnaklı "ad" \\ ters' });
  assert.deepEqual(back('<h1>H</h1>', 'Tırnaklı "ad"'), { html: '<h1>H</h1>', title: 'Tırnaklı "ad"' });
});

test('karşılığı olmayan biçimler atılır ama metin kalır', () => {
  const html = '<p style="text-align: center">orta</p><p><span style="color: red">kırmızı</span> <span style="font-weight: bold">kalın</span></p>';
  const r = back(html);
  assert.equal(r.html, '<p>orta</p><p>kırmızı <strong>kalın</strong></p>');
});

// ---------- 2. sabit nokta (tohumlu rastgele belgeler) ----------

function rastgele(tohum) {
  let a = tohum >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KELIME = ['defter', 'kalem', 'çiçek', 'ığdır', 'Şule', 'öğün', 'Ü', 'a', 'x1', '2024', 'snake_case', 'a*b', '5*3', 'yol/adı', 'e-posta', 'v1.2', 'yüzde%', 've'];
const ISARET = ['*', '_', '`', '[', ']', '<', '>', '#', '-', '+', '.', '!', '(', ')', '|', '\\', '~', '&', ';', '=', ':', '"', "'", '1.', '**', '__', '~~', '[x]', '<b>', '&amp;', '&copy;', '\\*', '``'];

function uretici(r) {
  const sec = (a) => a[Math.floor(r() * a.length)];
  const kac = (n) => 1 + Math.floor(r() * n);
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const soz = () => (r() < 0.25 ? sec(ISARET) : sec(KELIME));
  const metin = () => esc(Array.from({ length: kac(4) }, soz).join(' '));
  const sarmal = ['strong', 'em', 's', 'u', 'mark', 'sub', 'sup'];
  function satirIci(derinlik = 0) {
    const parca = [];
    for (let i = 0, n = kac(4); i < n; i++) {
      const z = r();
      if (i) parca.push(' ');
      if (z < 0.45 || derinlik > 1) parca.push(metin());
      else if (z < 0.7) {
        const t = sec(sarmal);
        parca.push(`<${t}>${metin()}${r() < 0.3 ? ` ${satirIci(derinlik + 1)}` : ''}</${t}>`);
      } else if (z < 0.8) parca.push(`<code>${esc(Array.from({ length: kac(3) }, soz).join(' '))}</code>`);
      else if (z < 0.9) parca.push(`<a href="https://ornek.org/${sec(['a', 'b_c', 'd(e)', 'f?g=1&h=2'])}">${metin()}</a>`);
      else if (z < 0.95) parca.push(`<kbd>${metin()}</kbd>`);
      else parca.push('<br>');
    }
    return parca.join('');
  }
  function liste(derinlik = 0) {
    const t = r() < 0.5 ? 'ul' : 'ol';
    const ogeler = Array.from({ length: kac(3) }, () => `<li>${satirIci()}${derinlik < 2 && r() < 0.3 ? liste(derinlik + 1) : ''}</li>`);
    return `<${t}>${ogeler.join('')}</${t}>`;
  }
  function blok() {
    const z = r();
    if (z < 0.4) return `<p>${satirIci()}</p>`;
    if (z < 0.5) return `<h${2 + Math.floor(r() * 3)}>${satirIci(2)}</h${2 + Math.floor(r() * 3)}>`.replace(/<h(\d)>(.*)<\/h\d>/, '<h$1>$2</h$1>');
    if (z < 0.65) return liste();
    if (z < 0.72) return `<blockquote><p>${satirIci()}</p></blockquote>`;
    if (z < 0.8) return `<pre><code data-lang="${sec(['js', 'php', 'kod', 'python'])}">${esc(Array.from({ length: kac(3) }, () => Array.from({ length: kac(5) }, soz).join(' ')).join('\n'))}</code></pre>`;
    if (z < 0.85) return '<hr>';
    const cols = kac(3);
    const satir = (h) => `<tr>${Array.from({ length: cols }, () => `<${h}>${satirIci(2)}</${h}>`).join('')}</tr>`;
    return `<table><thead>${satir('th')}</thead><tbody>${Array.from({ length: kac(3) }, () => satir('td')).join('')}</tbody></table>`;
  }
  return () => Array.from({ length: kac(6) }, blok).join('');
}

test('sabit nokta: 400 rastgele belgede MD₁ → HTML → MD₂ aynı, düz metin korunur', async () => {
  const hatalar = [];
  for (let tohum = 1; tohum <= 400; tohum++) {
    const html = uretici(rastgele(tohum))();
    const md1 = toMd(html);
    const html2 = fromMarkdown(md1).html;
    const md2 = toMd(html2);
    if (md1 !== md2) hatalar.push({ tohum, tur: 'sabit nokta', html, md1, md2 });
    else if (plain(html) !== plain(html2)) hatalar.push({ tohum, tur: 'metin', html, html2, a: plain(html), b: plain(html2) });
    if (hatalar.length >= 3) break;
  }
  if (hatalar.length && process.env.GD_AYRINTI) (await import('node:fs')).appendFileSync(process.env.GD_AYRINTI, `${JSON.stringify(hatalar)}\n`);
  assert.deepEqual(hatalar, []);
});

// ---------- 3. kaçırma ----------

test('işaret yağmuru: rastgele işaretli metin düz metin olarak döner', async () => {
  const r = rastgele(2026);
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const hatalar = [];
  for (let i = 0; i < 500; i++) {
    const n = 1 + Math.floor(r() * 8);
    const s = Array.from({ length: n }, () => (r() < 0.6 ? ISARET : KELIME)[Math.floor(r() * (r() < 0.6 ? ISARET.length : KELIME.length))]).join(r() < 0.5 ? ' ' : '');
    const html = `<p>${esc(s)}</p>`;
    const out = back(html).html;
    const beklenen = `<p>${esc(s.replace(/\s+/g, ' ').trim())}</p>`;
    if (s.trim() && out !== beklenen) hatalar.push({ s, md: toMd(html), out });
    if (hatalar.length >= 5) break;
  }
  if (hatalar.length && process.env.GD_AYRINTI) (await import('node:fs')).appendFileSync(process.env.GD_AYRINTI, `${JSON.stringify(hatalar)}\n`);
  assert.deepEqual(hatalar, []);
});
