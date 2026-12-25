import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRUPLAR, birlesimMetni, tusAdi, kisayolAra, cakismalar, yardimTusuMu, macMi } from '../src/kisayollar.js';

test('listede aynı bağlamda iki işe atanmış tuş yok', () => {
  assert.deepEqual(cakismalar(), []);
  const bozuk = [{ ad: 'x', ogeler: [{ tus: [['Mod', 'S']], is: 'kaydet' }, { tus: [['Shift', 'Mod', 'S'], ['Mod', 'S']], is: 'başka' }] }];
  assert.equal(cakismalar(bozuk).length, 1, 'tuş sırası farklı olsa da aynı birleşim yakalanır');
  const baglamli = [{ ad: 'x', ogeler: [{ tus: [['Enter']], is: 'a', baglam: 'tabloda' }, { tus: [['Enter']], is: 'b', baglam: 'kod bloğunda' }] }];
  assert.deepEqual(cakismalar(baglamli), [], 'farklı bağlamda aynı tuş serbest');
});

test('her öğenin tuşu, işi var; tuş adları boş değil', () => {
  for (const g of GRUPLAR) {
    assert.ok(g.ad && g.ogeler.length);
    for (const o of g.ogeler) {
      assert.ok(o.is.length >= 3, o.is);
      assert.ok(o.tus.length && o.tus.every((d) => d.length && d.every((t) => typeof t === 'string' && t)), o.is);
    }
  }
});

test('platforma göre yazım', () => {
  assert.equal(birlesimMetni(['Mod', 'Shift', 'F'], false), 'Ctrl+Shift+F');
  assert.equal(birlesimMetni(['Mod', 'Shift', 'F'], true), '⌘⇧F');
  assert.equal(birlesimMetni(['Alt', 'F10'], true), '⌥F10');
  assert.equal(tusAdi('Esc', false), 'Esc');
  assert.equal(tusAdi('Enter', true), '↩');
  assert.equal(macMi('MacIntel'), true);
  assert.equal(macMi('iPhone'), true);
  assert.equal(macMi('Win32'), false);
  assert.equal(macMi('Linux x86_64'), false);
});

test('arama: işe, bağlama, gruba ve tuş adına göre; Türkçe harfe duyarsız', () => {
  const isler = (q, mac = false) => kisayolAra(q, mac).flatMap((g) => g.ogeler.map((o) => o.is));
  assert.equal(kisayolAra('', false), GRUPLAR);
  assert.ok(isler('KALIN').some((s) => s.startsWith('Kalın')));
  assert.ok(isler('İTALİK').some((s) => s.includes('italik')));
  assert.deepEqual(isler('ctrl+s'), ['Şimdi kaydet ve sürüm al']);
  assert.ok(isler('ctrl+shift+f').includes('Odak modu: araçlar gizlenir, yazdığın paragraf öne çıkar'));
  assert.deepEqual(isler('⌘⇧L', true), ['Sayım ve yazma hedefi']);
  assert.deepEqual(isler('mod+k'), ['Bağlantı ekle ya da düzenle'], 'ham "Mod" adı da bulunur');
  const tabloEnter = isler('tablo enter');
  assert.ok(tabloEnter.includes('Alta satır ekle') && tabloEnter.includes('Sağa sütun ekle'));
  assert.ok(!tabloEnter.includes('Bloktan çık'), 'bütün sözcükler eşleşmeli');
  assert.deepEqual(kisayolAra('xyzzy', false), []);
  // gruplar korunur, boş grup dönmez
  for (const g of kisayolAra('esc', false)) assert.ok(g.ogeler.length && g.ad);
});

test('pencere tuşu: Ctrl+/ her yerde, ? yalnız yazı alanı dışında', () => {
  const ev = (o) => ({ key: '', ctrlKey: false, metaKey: false, altKey: false, ...o });
  assert.equal(yardimTusuMu(ev({ key: '?' }), false), true);
  assert.equal(yardimTusuMu(ev({ key: '?' }), true), false, 'yazarken ? yazılır');
  assert.equal(yardimTusuMu(ev({ key: '/', ctrlKey: true }), true), true);
  assert.equal(yardimTusuMu(ev({ key: '/', metaKey: true }), true), true);
  assert.equal(yardimTusuMu(ev({ key: '/', ctrlKey: true, altKey: true }), false), false, 'AltGr birleşimleri karışmasın');
  assert.equal(yardimTusuMu(ev({ key: '/' }), false), false);
  assert.equal(yardimTusuMu(ev({ key: '.', ctrlKey: true }), false), false, 'Türkçe klavyede fiziksel / tuşu noktadır');
});
