import { test } from 'node:test';
import assert from 'node:assert/strict';
import { say, sozcukSay, sure, sureMetni, hedefTemizle, hedefDurumu, ozet, hedefleriOku, hedefYaz, OKUMA_HIZI, KONUSMA_HIZI, EN_BUYUK_HEDEF } from '../src/sayim.js';

test('sözcükler: Türkçe ekler, tire, sayılar tek; işaretler sözcük değil', () => {
  assert.equal(sozcukSay("Ali'nin e-postası 3.14 değerinde — ve… • dosya_adı"), 6);
  assert.equal(sozcukSay('İstanbul’da ağaç, çiçek; şöyle: ÖĞÜŞ!'), 5);
  assert.equal(sozcukSay('— ... • ✓ ---'), 0);
  assert.equal(sozcukSay('naïve café, 東京 x2'), 4);
  assert.equal(sozcukSay(''), 0);
  assert.equal(sozcukSay('  \n\t '), 0);
  // birleşik işaretler (ayrık nokta ile yazılmış harf) sözcüğü bölmez
  assert.equal(sozcukSay('Bu i\u0307yi bir test'), 4);
});

test('say: karakter, cümle, paragraf', () => {
  const s = say('Merhaba dünya. Nasılsın?\nİyiyim! Sen\n\n— \nSon satır');
  assert.equal(s.sozcuk, 7);
  assert.equal(s.paragraf, 3, 'boş satır ve yalnız işaretli satır paragraf değil');
  assert.equal(s.cumle, 5, 'noktasız son cümle de sayılır');
  assert.equal(s.karakter, 'Merhaba dünya. Nasılsın?İyiyim! Sen— Son satır'.length);
  assert.equal(s.bosluksuz, 'Merhabadünya.Nasılsın?İyiyim!Sen—Sonsatır'.length);
  assert.deepEqual(say(''), { sozcuk: 0, karakter: 0, bosluksuz: 0, cumle: 0, paragraf: 0 });
  assert.deepEqual(say(null), { sozcuk: 0, karakter: 0, bosluksuz: 0, cumle: 0, paragraf: 0 });
  assert.equal(say('🙂🙂').karakter, 2, 'emoji tek karakter');
  assert.equal(say('3.14 sayısı. "Dedi ki." Sonra bitti').cumle, 3, 'ondalık nokta cümle bitirmez, tırnaklı son sayılır');
  assert.equal(say('a\r\nb\rc').paragraf, 3);
});

test('süre ve biçimi', () => {
  assert.equal(OKUMA_HIZI, 200);
  assert.equal(KONUSMA_HIZI, 130);
  assert.equal(sure(0), 0);
  assert.equal(sure(1), 1);
  assert.equal(sure(200), 1);
  assert.equal(sure(201), 2);
  assert.equal(sure(260, KONUSMA_HIZI), 2);
  assert.equal(sure(NaN), 0);
  assert.equal(sureMetni(0), '0 dk');
  assert.equal(sureMetni(45), '45 dk');
  assert.equal(sureMetni(60), '1 sa');
  assert.equal(sureMetni(65), '1 sa 5 dk');
});

test('hedef temizleme ve durum', () => {
  assert.equal(hedefTemizle('1.500'), 1500);
  assert.equal(hedefTemizle(' 2 000 '), 2000);
  assert.equal(hedefTemizle('12.7'), 127, 'nokta binlik ayracı sayılır');
  assert.equal(hedefTemizle('-5'), 0);
  assert.equal(hedefTemizle('abc'), 0);
  assert.equal(hedefTemizle(''), 0);
  assert.equal(hedefTemizle(undefined), 0);
  assert.equal(hedefTemizle('1e12'), EN_BUYUK_HEDEF);
  assert.equal(hedefDurumu(10, 0), null);
  assert.deepEqual(hedefDurumu(250, 1000), { oran: 0.25, yuzde: 25, kalan: 750, tamam: false });
  assert.deepEqual(hedefDurumu(1200, 1000), { oran: 1, yuzde: 100, kalan: 0, tamam: true });
  assert.equal(hedefDurumu(999, 1000).yuzde, 99, 'tamamlanmadan %100 görünmez');
});

test('özet metni', () => {
  assert.equal(ozet({ sozcuk: 0 }), '0 sözcük');
  assert.equal(ozet({ sozcuk: 1234 }), '1.234 sözcük · 7 dk okuma');
  assert.equal(ozet({ sozcuk: 1234 }, 2000), '1.234 sözcük · 7 dk okuma · hedef %61');
  assert.equal(ozet({ sozcuk: 2500 }, 2000), '2.500 sözcük · 13 dk okuma · hedef 2.000 ✓');
  assert.equal(ozet({ sozcuk: 300 }, 0, 12), 'Seçili 12 / 300 sözcük · 2 dk okuma');
});

test('hedef kaydı: bozuk girdi yok sayılır, silinen belgeler temizlenir', () => {
  assert.deepEqual(hedefleriOku(null), {});
  assert.deepEqual(hedefleriOku('bozuk{'), {});
  assert.deepEqual(hedefleriOku('[1,2]'), {});
  assert.deepEqual(hedefleriOku('{"a":500,"b":"x","c":-1,"d":"1.000"}'), { a: 500, d: 1000 });
  assert.deepEqual(hedefleriOku(JSON.stringify({ ['x'.repeat(101)]: 5 })), {});
  let h = hedefYaz({}, 'a', 500);
  assert.deepEqual(h, { a: 500 });
  h = hedefYaz(h, 'b', '1.200');
  assert.deepEqual(h, { a: 500, b: 1200 });
  assert.deepEqual(hedefYaz(h, 'a', 0), { b: 1200 });
  assert.deepEqual(hedefYaz(h, 'c', 10, new Set(['c', 'b'])), { b: 1200, c: 10 });
  assert.deepEqual(h, { a: 500, b: 1200 }, 'girdi değişmez');
  // __proto__ anahtarı nesneyi bozmaz
  const p = hedefleriOku('{"__proto__":{"x":1},"a":3}');
  assert.deepEqual(Object.keys(p), ['a']);
  assert.equal({}.x, undefined);
});

test('sayici: önbellekli sayım her düzenlemede say() ile aynı', async () => {
  const { say: tam, sayici } = await import('../src/sayim.js');
  const sayac = sayici();
  let t = 11;
  const r = () => (t = (t * 1103515245 + 12345) >>> 0) / 2 ** 32;
  const parcalar = ['Ali\'nin', 'e-posta', '3.14', 'kalem', '—', '...', 'İstanbul.', 'Ne?', 'evet!', '😀', ' ', '\t', '\r\n', '\n', '\n\n', '"alıntı."', 'ş'];
  let metin = '';
  for (let n = 0; n < 400; n++) {
    // rastgele düzenleme: ekle, sil ya da satır kopyala
    const k = r();
    if (k < 0.6 || !metin) {
      const yer = Math.floor(r() * (metin.length + 1));
      metin = metin.slice(0, yer) + parcalar[Math.floor(r() * parcalar.length)] + metin.slice(yer);
    } else if (k < 0.85) {
      const a = Math.floor(r() * metin.length);
      metin = metin.slice(0, a) + metin.slice(a + 1 + Math.floor(r() * 5));
    } else {
      metin += `\n${metin.split('\n')[0]}`; // aynı satır iki kez: önbellek aynı satırı iki kez saymalı
    }
    assert.deepEqual(sayac(metin), tam(metin), JSON.stringify(metin.slice(0, 80)));
  }
  assert.deepEqual(sayac(''), tam(''));
});
