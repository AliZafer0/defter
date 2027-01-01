import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yazdirAyarlari, sayfaKurali, govdeSiniflari, pdfAdi, YAZDIR_VARSAYILAN, KAGIT, KENAR, YON } from '../src/yazdir.js';

test('yazdirAyarlari: boş, bozuk ve yanlış türde girdi varsayılana döner', () => {
  for (const g of [null, undefined, '', '{', 'null', '[]', '"A4"', '42', [], 7]) {
    assert.deepEqual(yazdirAyarlari(g), { ...YAZDIR_VARSAYILAN }, String(g));
  }
});

test('yazdirAyarlari: geçerli değerler korunur, bilinmeyen anahtar atılır', () => {
  const a = yazdirAyarlari(JSON.stringify({ kagit: 'Letter', yon: 'yatay', kenar: 'genis', baslik: false, sayfaNo: false, adresler: true, bolumSayfa: true, fazla: 'x' }));
  assert.deepEqual(a, { kagit: 'Letter', yon: 'yatay', kenar: 'genis', baslik: false, sayfaNo: false, adresler: true, bolumSayfa: true });
});

test('yazdirAyarlari: izin listesi dışı değerler ve prototip adları kabul edilmez', () => {
  const a = yazdirAyarlari({ kagit: 'toString', yon: '__proto__', kenar: 'constructor', baslik: 'evet', sayfaNo: 1, adresler: 'true' });
  assert.deepEqual(a, { ...YAZDIR_VARSAYILAN });
  assert.equal(yazdirAyarlari({ kagit: 'a4' }).kagit, 'A4'); // büyük/küçük harf duyarlı: bilinmeyen = varsayılan
  assert.equal(yazdirAyarlari(JSON.parse('{"__proto__": {"kagit": "A5"}}')).kagit, 'A4');
});

test('sayfaKurali: seçilen kâğıt, yön ve kenar CSS\'e doğru yazılır', () => {
  const css = sayfaKurali({ kagit: 'A5', yon: 'yatay', kenar: 'dar', sayfaNo: false });
  assert.match(css, /^@page \{\n {2}size: A5 landscape;\n {2}margin: 12mm;\n\}\n$/);
  assert.doesNotMatch(css, /counter/);
  const css2 = sayfaKurali({});
  assert.match(css2, /size: A4 portrait;/);
  assert.match(css2, /margin: 20mm;/);
  assert.match(css2, /@bottom-center \{[^}]*counter\(page\) " \/ " counter\(pages\)/);
});

test('sayfaKurali: oynanmış tercihler CSS enjeksiyonu yapamaz', () => {
  const kotu = [
    'A4; } body { display: none } @page {',
    'A4</style><script>alert(1)</script>',
    '12mm; background: url(https://kotu.example/iz)',
    '\\ } *{',
  ];
  for (const k of kotu) {
    const css = sayfaKurali({ kagit: k, yon: k, kenar: k, sayfaNo: k });
    assert.equal(css, sayfaKurali({}), k);
  }
  // Üretilebilecek her CSS yalnız sabit parçalardan oluşur.
  const izinli = new Set([...Object.values(KAGIT), ...Object.values(YON), ...Object.values(KENAR)]);
  for (const kagit of Object.keys(KAGIT)) for (const yon of Object.keys(YON)) for (const kenar of Object.keys(KENAR)) {
    for (const sayfaNo of [true, false]) {
      const css = sayfaKurali({ kagit, yon, kenar, sayfaNo });
      const [, boyut, y] = css.match(/size: (\S+) (\S+);/);
      assert.ok(izinli.has(boyut) && izinli.has(y));
      assert.ok(izinli.has(css.match(/margin: (\S+);/)[1]));
      assert.doesNotMatch(css, /[<>]|url\(|expression|@import|\\/);
      assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length);
    }
  }
});

test('govdeSiniflari: yalnız sabit sınıf adları', () => {
  assert.deepEqual(govdeSiniflari({}), []);
  assert.deepEqual(govdeSiniflari({ adresler: true, bolumSayfa: true }), ['yazdir-adresler', 'yazdir-bolum-sayfa']);
  assert.deepEqual(govdeSiniflari({ adresler: 'x" onload="' }), []);
});

test('pdfAdi: dosya adı için temizlenir', () => {
  assert.equal(pdfAdi('Toplantı notları'), 'Toplantı notları');
  assert.equal(pdfAdi(''), 'Adsız belge');
  assert.equal(pdfAdi(null), 'Adsız belge');
  assert.equal(pdfAdi('   '), 'Adsız belge');
  assert.equal(pdfAdi('a/b\\c:d*e?f"g<h>i|j'), 'a b c d e f g h i j');
  assert.equal(pdfAdi('satır\nsonu\tve\u0000boş'), 'satırsonuveboş');
  assert.equal(pdfAdi('fatura\u202Efdp.exe'), 'faturafdp.exe'); // yön değiştirme karakteri atılır
  assert.equal(pdfAdi('...gizli'), 'gizli');
  assert.equal(pdfAdi('ş'.repeat(300)).length, 100);
  assert.equal([...pdfAdi('😀'.repeat(150))].length, 100); // vekil çiftler bölünmez
});
