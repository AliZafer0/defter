// Büyük belge sınaması: 100 bin sözcüklük belgede saf işlevler doğrusal mı, doğru mu?
// Kesin süre sınırı yerine ölçeklenme oranı denetlenir: 25 bin → 100 bin sözcükte süre dört katı civarında
// artmalı; ikinci dereceden (karesel) bir algoritma on altı katına çıkar. Yük altındaki bir makinede de
// kırılmasın diye her ölçüm üç denemenin en iyisidir ve sınır cömerttir (10 kat). Ayrıca her işlev için
// çok geniş bir mutlak sınır var: bir felaketi (dakikalar süren bir döngü) yakalamak için.
//
// Tarayıcıdaki ölçümler (açılış, tuştan ekrana gecikme, kayıt, arama) README'de "Büyük belgeler" altında.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buyukBelge } from './buyuk-belge.js';
import { parse } from './kucuk-dom.js';
import { say, sayici } from '../src/sayim.js';
import { buildPattern, foldTr, matchesIn } from '../src/find.js';
import { toMarkdown } from '../src/markdown.js';
import { fromMarkdown } from '../src/markdown-oku.js';
import { anaHat, imza } from '../src/anahat.js';
import { highlight } from '../src/highlight.js';
import { addSnapshot } from '../src/history.js';

const KUCUK = 25_000;
const BUYUK = 100_000;
const ORAN = 10; // doğrusal ~4, karesel ~16
const MUTLAK_MS = 20_000;

const belgeler = new Map();
function belge(n) {
  if (!belgeler.has(n)) {
    const b = buyukBelge(n);
    // innerText benzeri düz metin: her blok bir satır
    const metin = b.html
      .replace(/<\/(p|h[1-6]|li|blockquote|pre|tr|td|th)>/g, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
    const basliklar = [...b.html.matchAll(/<h([1-6])>(.*?)<\/h\1>/g)].map((m) => ({ seviye: +m[1], metin: m[2] }));
    const kodlar = [...b.html.matchAll(/<code[^>]*>([\s\S]*?)<\/code>/g)].map((m) => m[1].replace(/&gt;/g, '>'));
    belgeler.set(n, { ...b, metin, basliklar, kodlar });
  }
  return belgeler.get(n);
}

/** Üç denemenin en kısası (ms). */
function olc(f) {
  let en = Infinity;
  let sonuc;
  for (let i = 0; i < 3; i++) {
    const a = performance.now();
    sonuc = f();
    en = Math.min(en, performance.now() - a);
  }
  return { ms: en, sonuc };
}

function dogrusal(ad, calistir) {
  const k = olc(() => calistir(belge(KUCUK)));
  const b = olc(() => calistir(belge(BUYUK)));
  const oran = b.ms / Math.max(k.ms, 0.5);
  assert.ok(b.ms < MUTLAK_MS, `${ad}: ${Math.round(b.ms)} ms`);
  assert.ok(oran < ORAN, `${ad}: 25 bin → 100 bin sözcükte ${oran.toFixed(1)} kat (${k.ms.toFixed(1)} → ${b.ms.toFixed(1)} ms); karesel olabilir`);
  return b.sonuc;
}

test('üreteç: 100 bin sözcük, başlıklar, kod ve tablolar; tohumla aynı belge', () => {
  const b = belge(BUYUK);
  assert.ok(b.sozcuk >= BUYUK && b.sozcuk < BUYUK + 200);
  assert.ok(b.baslik > 300 && b.kod > 20 && b.tablo > 5);
  assert.equal(buyukBelge(1000).html, buyukBelge(1000).html);
  assert.notEqual(buyukBelge(1000, 1).html, buyukBelge(1000, 2).html);
});

test('sayım doğrusal ve büyük belgede doğru', () => {
  const s = dogrusal('say', (b) => say(b.metin));
  // Üreteç yalnız metin sözcüklerini sayar; sayımda başlık numaraları ve tablo başlıkları da sözcüktür.
  assert.ok(s.sozcuk >= BUYUK && s.sozcuk < BUYUK * 1.1, String(s.sozcuk));
  assert.ok(s.paragraf > 2000);
});

test('önbellekli sayım: bir satır değişince yeniden sayım ilk sayımdan çok kısa', () => {
  const { metin } = belge(BUYUK);
  const sayac = sayici();
  const ilk = olc(() => sayici()(metin)).ms;
  sayac(metin);
  const orta = metin.indexOf('\n', metin.length >> 1);
  const degisik = `${metin.slice(0, orta)} yeni sözcük${metin.slice(orta)}`;
  const sonra = olc(() => sayac(degisik)).ms;
  assert.deepEqual(sayac(degisik), say(degisik));
  assert.ok(sonra < ilk / 2, `ilk ${ilk.toFixed(1)} ms, düzenleme sonrası ${sonra.toFixed(1)} ms`);
});

test('arama: katlama ve eşleşme doğrusal', () => {
  const p = buildPattern('deniz', {});
  const isabet = dogrusal('bul', (b) => matchesIn(b.metin, p).length);
  assert.ok(isabet > 100);
  dogrusal('foldTr', (b) => foldTr(b.metin).length);
  // sözcük sınırıyla ve düzenli ifadeyle de
  dogrusal('bul (sözcük)', (b) => matchesIn(b.metin, buildPattern('su', { wholeWord: true })).length);
  dogrusal('bul (ifade)', (b) => matchesIn(b.metin, buildPattern('d[ae]n\\w+', { regex: true })).length);
});

test('Markdown: dışa ve içe aktarma doğrusal, gidiş-dönüş metni korur', () => {
  const md = dogrusal('toMarkdown', (b) => toMarkdown(parse(b.html)).text);
  assert.ok(md.length > 500_000);
  const geri = dogrusal('fromMarkdown', (b) => fromMarkdown(toMarkdown(parse(b.html)).text).html);
  assert.equal(say(geri.replace(/<[^>]+>/g, ' ')).sozcuk > BUYUK * 0.95, true);
});

test('ana hat, kod renklendirme ve sürüm geçmişi doğrusal', () => {
  const hat = dogrusal('anaHat', (b) => anaHat(b.basliklar));
  assert.equal(hat.length > 0, true);
  dogrusal('imza', (b) => imza(b.basliklar).length);
  dogrusal('highlight', (b) => b.kodlar.reduce((t, k) => t + highlight(k).length, 0));
  // 30 sürümlük geçmişe büyük belge eklemek: liste kopyalanır ama içerik kopyalanmaz
  dogrusal('addSnapshot', (b) => {
    let gecmis = [];
    for (let i = 0; i < 40; i++) gecmis = addSnapshot(gecmis, { title: 't', html: `${b.html}${i}`, at: i * 10 * 60_000 });
    return gecmis.length;
  });
});
