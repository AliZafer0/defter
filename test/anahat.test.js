import test from 'node:test';
import assert from 'node:assert/strict';
import { anaHat, gorunur, etkinBaslik, blokBasligi, bolum, bolumTasi, baslikMetni, imza } from '../src/anahat.js';

const B = (...l) => l.map(([seviye, metin]) => ({ seviye, metin }));

test('ana hat: derinlik, numara, üst ve çocuk', () => {
  const hat = anaHat(B([1, 'Giriş'], [2, 'Amaç'], [2, 'Kapsam'], [3, 'Dışarıda kalan'], [1, 'Yöntem'], [2, 'Veri']));
  assert.deepEqual(hat.map((h) => [h.derinlik, h.numara, h.ust, h.cocuk]), [
    [0, '1', -1, true],
    [1, '1.1', 0, false],
    [1, '1.2', 0, true],
    [2, '1.2.1', 2, false],
    [0, '2', -1, true],
    [1, '2.1', 4, false],
  ]);
});

test('ana hat: atlanan düzeyler sıkıştırılır, h2 ile başlayan belge', () => {
  const hat = anaHat(B([1, 'A'], [3, 'A alt'], [2, 'B'], [4, 'B alt']));
  assert.deepEqual(hat.map((h) => [h.derinlik, h.numara]), [[0, '1'], [1, '1.1'], [1, '1.2'], [2, '1.2.1']]);
  const h2 = anaHat(B([2, 'x'], [3, 'y'], [2, 'z'], [1, 'Son']));
  assert.deepEqual(h2.map((h) => [h.derinlik, h.numara]), [[0, '1'], [1, '1.1'], [0, '2'], [0, '3']]);
});

test('ana hat: aşağı inince numara yeniden başlar; geçersiz düzey sınırlanır', () => {
  const hat = anaHat(B([2, 'a'], [3, 'b'], [3, 'c'], [2, 'd'], [3, 'e']));
  assert.deepEqual(hat.map((h) => h.numara), ['1', '1.1', '1.2', '2', '2.1']);
  assert.deepEqual(anaHat(B([0, 'x'], [9, 'y'], [NaN, 'z'])).map((h) => h.seviye), [1, 4, 1]);
  assert.deepEqual(anaHat([]), []);
});

test('başlık metni: boşluklar sıkışır, görünmez boşluk atılır', () => {
  assert.equal(baslikMetni('  Bir\u00a0\u00a0iki\n üç\u200b '), 'Bir iki üç');
  assert.equal(baslikMetni(null), '');
  assert.equal(anaHat(B([1, ' \u00a0 ']))[0].metin, '');
});

test('katlama: kapalı başlığın bütün altı gizlenir, kardeşi değil', () => {
  const hat = anaHat(B([1, 'A'], [2, 'A1'], [3, 'A1a'], [2, 'A2'], [1, 'B'], [2, 'B1']));
  assert.deepEqual(gorunur(hat, new Set([1])).map((h) => h.metin), ['A', 'A1', 'A2', 'B', 'B1']);
  assert.deepEqual(gorunur(hat, new Set([0])).map((h) => h.metin), ['A', 'B', 'B1']);
  assert.deepEqual(gorunur(hat, new Set([0, 4])).map((h) => h.metin), ['A', 'B']);
  assert.equal(gorunur(hat, new Set()).length, 6);
});

test('etkin başlık: çizgiyi geçen son başlık', () => {
  const ust = [-300, -20, 140, 900];
  assert.equal(etkinBaslik(ust, 80), 1);
  assert.equal(etkinBaslik(ust, 140), 2, 'tam çizgide olan etkin');
  assert.equal(etkinBaslik(ust, 5000), 3);
  assert.equal(etkinBaslik([200, 400], 80), 0, 'henüz hiçbiri geçmediyse ilk');
  assert.equal(etkinBaslik([], 0), -1);
});

test('imlecin bloğuna göre başlık', () => {
  assert.equal(blokBasligi([2, 5, 9], 0), -1, 'ilk başlıktan önceki giriş');
  assert.equal(blokBasligi([2, 5, 9], 2), 0);
  assert.equal(blokBasligi([2, 5, 9], 8), 1);
  assert.equal(blokBasligi([2, 5, 9], 40), 2);
});

// bloklar: 0 = başlık olmayan blok
const BL = [0, 1, 0, 2, 0, 3, 0, 2, 0, 1, 2, 0];
//          0  1  2  3  4  5  6  7  8  9 10 11

test('bölüm: alt başlıklar dahil, aynı ya da üst düzeye kadar', () => {
  assert.deepEqual(bolum(BL, 1), [1, 9]);
  assert.deepEqual(bolum(BL, 3), [3, 7]);
  assert.deepEqual(bolum(BL, 5), [5, 7]);
  assert.deepEqual(bolum(BL, 7), [7, 9]);
  assert.deepEqual(bolum(BL, 10), [10, 12], 'belge sonuna kadar');
  assert.equal(bolum(BL, 0), null, 'başlık olmayan blok');
});

test('bölüm taşıma: kardeşle yer değiştirir, üst bölümden çıkmaz', () => {
  assert.deepEqual(bolumTasi(BL, 3, 1), { ilk: [3, 7], ikinci: [7, 9], yeniBas: 5 });
  assert.deepEqual(bolumTasi(BL, 7, -1), { ilk: [3, 7], ikinci: [7, 9], yeniBas: 3 });
  assert.deepEqual(bolumTasi(BL, 1, 1), { ilk: [1, 9], ikinci: [9, 12], yeniBas: 4 });
  assert.deepEqual(bolumTasi(BL, 9, -1), { ilk: [1, 9], ikinci: [9, 12], yeniBas: 1 });
  assert.equal(bolumTasi(BL, 7, 1), null, 'h1 bölümünün son h2si aşağı inmez');
  assert.equal(bolumTasi(BL, 10, -1), null, 'üstteki h1 sınırı');
  assert.equal(bolumTasi(BL, 1, -1), null, 'ilk bölüm; giriş paragrafı bölüm değil');
  assert.equal(bolumTasi(BL, 5, 1), null, 'tek h3');
  assert.equal(bolumTasi(BL, 0, 1), null);
});

test('bölüm taşıma iki kez yapılınca belge yerine döner', () => {
  const uygula = (bl, t) => [...bl.slice(0, t.ilk[0]), ...bl.slice(t.ikinci[0], t.ikinci[1]), ...bl.slice(t.ilk[0], t.ilk[1]), ...bl.slice(t.ikinci[1])];
  const ad = BL.map((s, k) => `${s}:${k}`);
  const t1 = bolumTasi(BL, 3, 1);
  const bl1 = uygula(BL, t1);
  const ad1 = uygula(ad, t1);
  assert.equal(ad1[t1.yeniBas], '2:3', 'yeniBas taşınan başlığı gösterir');
  const t2 = bolumTasi(bl1, t1.yeniBas, -1);
  assert.deepEqual(uygula(ad1, t2), ad);
});

test('imza değişikliği yalnız başlıklar değişince', () => {
  const a = imza(B([1, 'A'], [2, 'B']));
  assert.equal(a, imza(B([1, ' A '], [2, 'B'])));
  assert.notEqual(a, imza(B([1, 'A'], [3, 'B'])));
  assert.notEqual(a, imza(B([1, 'A'], [2, 'C'])));
});
