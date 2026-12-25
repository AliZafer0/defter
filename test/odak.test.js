import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tercihOku, daktiloKaydir, blokSirasi, solukKurali, ODAK_VARSAYILAN, DAKTILO_ORANI } from '../src/odak.js';

test('tercihler: bozuk kayıt varsayılana döner, eksik alan tamamlanır', () => {
  assert.deepEqual(tercihOku(null), ODAK_VARSAYILAN);
  assert.deepEqual(tercihOku('bozuk{'), ODAK_VARSAYILAN);
  assert.deepEqual(tercihOku('[true]'), ODAK_VARSAYILAN);
  assert.deepEqual(tercihOku('{"soluk":false}'), { soluk: false, daktilo: true });
  assert.deepEqual(tercihOku('{"soluk":"evet","daktilo":false}'), { soluk: true, daktilo: false });
});

test('daktilo kaydırma: ölü bölgede durur, dışında imleci hedef çizgiye getirir', () => {
  const ekran = 1000;
  assert.equal(daktiloKaydir(ekran * DAKTILO_ORANI, ekran), 0);
  assert.equal(daktiloKaydir(ekran * DAKTILO_ORANI + 60, ekran), 0, 'küçük sapma kaydırmaz');
  assert.equal(daktiloKaydir(900, ekran), 480);
  assert.equal(daktiloKaydir(100, ekran), -320);
  assert.equal(daktiloKaydir(NaN, ekran), 0);
  assert.equal(daktiloKaydir(500, 0), 0);
});

test('blok sırası: iç içe düğümden üst düzey bloğa çıkar', () => {
  // Küçük sahte ağaç: editor > [p0, ul1 > li > metin, p2]
  const editor = { ad: 'editor' };
  const p0 = { ad: 'p0', parentNode: editor };
  const ul = { ad: 'ul', parentNode: editor };
  const li = { ad: 'li', parentNode: ul };
  const metin = { ad: '#text', parentNode: li };
  const p2 = { ad: 'p2', parentNode: editor };
  const cocuklar = [p0, ul, p2];
  assert.equal(blokSirasi(metin, editor, undefined, cocuklar), 1);
  assert.equal(blokSirasi(p2, editor, undefined, cocuklar), 2);
  assert.equal(blokSirasi(p0, editor, undefined, cocuklar), 0);
  assert.equal(blokSirasi({ parentNode: null }, editor, undefined, cocuklar), -1, 'editörün dışı');
  assert.equal(blokSirasi(null, editor, undefined, cocuklar), -1);
});

test('soluk kuralı', () => {
  assert.equal(solukKurali(0), 'body.odak.odak-soluk #sayfa > :not(:nth-child(1)) { opacity: var(--odak-soluk, 0.3); }');
  assert.equal(solukKurali(4, '#x'), 'body.odak.odak-soluk #x > :not(:nth-child(5)) { opacity: var(--odak-soluk, 0.3); }');
  assert.equal(solukKurali(-1), '');
  assert.equal(solukKurali(1.5), '');
});
