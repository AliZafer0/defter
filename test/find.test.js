import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyEdits, buildPattern, expandReplacement, foldTr, joinParts, matchesIn, runMatches, splitRange, textRuns } from '../src/find.js';
import { parse } from './kucuk-dom.js';

const konumlar = (text, p) => matchesIn(text, p).map(({ start, end }) => ({ start, end }));

test('özel karakterler düz metin olarak aranır', () => {
  const p = buildPattern('a.b(');
  assert.deepEqual(konumlar('a.b( axb(', p), [{ start: 0, end: 4 }]);
});

test('büyük/küçük harf ve Türkçe karakter', () => {
  assert.equal(matchesIn('Çay çay ÇAY', buildPattern('çay')).length, 3);
  assert.equal(matchesIn('Çay çay ÇAY', buildPattern('çay', { caseSensitive: true })).length, 1);
});

test('Türkçe I/ı ve İ/i katlanır, konumlar kaymaz', () => {
  assert.equal(foldTr('İSTANBUL IRMAK'), 'istanbul ırmak');
  assert.equal(foldTr('İ').length, 1);
  assert.deepEqual(konumlar('Eski İstanbul', buildPattern('istanbul')), [{ start: 5, end: 13 }]);
  assert.equal(matchesIn('IRMAK ırmak', buildPattern('ırmak')).length, 2);
  // Türkçede I'nın küçüğü ı'dır: "irmak" "IRMAK"ı bulmaz
  assert.equal(matchesIn('IRMAK', buildPattern('irmak')).length, 0);
  // eşleşen metin özgün hâliyle döner
  assert.equal(matchesIn('Eski İstanbul', buildPattern('İSTANBUL'))[0].text, 'İstanbul');
});

test('tam sözcük Türkçe harfleri sözcük sayar', () => {
  assert.deepEqual(konumlar('kalem kalemlik ıkalem', buildPattern('kalem', { wholeWord: true })), [{ start: 0, end: 5 }]);
});

test('geçersiz ve boş kalıp null döner', () => {
  assert.equal(buildPattern(''), null);
  assert.equal(buildPattern('(', { regex: true }), null);
  assert.equal(buildPattern('a*', { regex: true }), null);
});

test('düzenli ifade grupları özgün metinden okunur ve değiştirmede açılır', () => {
  const p = buildPattern('(\\p{Lu}\\p{Ll}+) (\\d{4})', { regex: true, caseSensitive: true });
  const [m] = matchesIn('Kuruluş: İzmir 1923', p);
  assert.deepEqual(m.groups, ['İzmir', '1923']);
  assert.equal(expandReplacement('$2 ($1) $$ $& $9', m, true), '1923 (İzmir) $ İzmir 1923 $9');
  assert.equal(expandReplacement('$2 ($1)', m, false), '$2 ($1)', 'düz kipte $ olduğu gibi kalır');
  const adli = matchesIn('2026-12-25', buildPattern('(?<yil>\\d{4})-(?<ay>\\d\\d)', { regex: true }))[0];
  assert.equal(expandReplacement('$<ay>/$<yil>', adli, true), '12/2026');
  // duyarsız düzenli ifade: grup, katlanmış değil özgün harflerle döner
  const k = matchesIn('İSTANBUL', buildPattern('(i)stanbul', { regex: true }));
  assert.equal(k.length, 1, 'metin katlandığı için düzenli ifade de İ\'yi bulur');
  assert.deepEqual(k[0].groups, ['İ']);
});

test('splitRange: aralık parçalara bölünür, parça sonunda başlayan sonrakinden başlar', () => {
  const parts = ['ka', 'lem', ' kutusu'];
  const { text, starts } = joinParts(parts);
  assert.equal(text, 'kalem kutusu');
  assert.deepEqual(splitRange(parts, starts, 0, 5), [{ i: 0, start: 0, end: 2 }, { i: 1, start: 0, end: 3 }]);
  assert.deepEqual(splitRange(parts, starts, 2, 4), [{ i: 1, start: 0, end: 2 }]);
  assert.deepEqual(splitRange(parts, starts, 5, 12), [{ i: 2, start: 0, end: 7 }]);
});

test('applyEdits: yeni metin ilk parçaya yazılır, öteki parçalardaki bölüm silinir', () => {
  // "ka<b>lem</b> ve ka<i>lem</i>lik" → "kalem" yerine "kurşun"
  const parts = ['ka', 'lem', ' ve ka', 'lem', 'lik'];
  const { text } = joinParts(parts);
  const edits = matchesIn(text, buildPattern('kalem')).map((m) => ({ ...m, yeni: 'kurşun' }));
  assert.equal(edits.length, 2);
  const yeni = applyEdits(parts, edits);
  assert.deepEqual(yeni, ['kurşun', '', ' ve kurşun', '', 'lik']);
  assert.equal(yeni.join(''), 'kurşun ve kurşunlik');
  // parçanın ortasından başlayıp üç parçaya yayılan eşleşme
  assert.deepEqual(applyEdits(['abc', 'd', 'efg'], [{ start: 1, end: 6, yeni: 'X' }]), ['aX', '', 'g']);
  // boş değiştirme: silme
  assert.deepEqual(applyEdits(['bir ', 'iki', ' üç'], [{ start: 4, end: 7, yeni: '' }]), ['bir ', '', ' üç']);
});

test('textRuns: biçim sınırları birleşir, blok, <br> ve görsel ayırır', () => {
  const root = parse('<h2>Ba<b>şlık</b></h2><p>ka<b>le</b><i>m</i> ve<br>kalem</p><ul><li>bir</li><li>iki<img src="x">üç</li></ul><p><a href="#">bağ</a>lantı</p>');
  const runs = textRuns(root).map((r) => r.map((n) => n.data));
  assert.deepEqual(runs, [['Ba', 'şlık'], ['ka', 'le', 'm', ' ve'], ['kalem'], ['bir'], ['iki'], ['üç'], ['bağ', 'lantı']]);
});

test('runMatches: biçime bölünmüş sözcük bulunur, paragraf sınırı aşılmaz', () => {
  const root = parse('<p>ka<b>le</b><i>m</i>lik</p><p>ka</p><p>lem</p>');
  const hepsi = textRuns(root).flatMap((r) => runMatches(r, buildPattern('kalem')));
  assert.equal(hepsi.length, 1);
  assert.deepEqual(hepsi[0].parts.map(({ node, start, end }) => [node.data, start, end]), [['ka', 0, 2], ['le', 0, 2], ['m', 0, 1]]);
  const tam = textRuns(root).flatMap((r) => runMatches(r, buildPattern('kalem', { wholeWord: true })));
  assert.equal(tam.length, 0, '"kalemlik" tam sözcük değil');
});

test('foldTr: hızlı yol karakter karakter katlamayla birebir aynı', async () => {
  const { foldTr, foldTrYavas } = await import('../src/find.js');
  const ornek = ['İSTANBUL ırmak IRMAK iğde', 'ΟΔΟΣ Σ σ ς', 'I\u0307', 'i\u0307İ', 'ǅ ǈ Ǳ', '😀 Ä ẞ ß', 'ΑΣ ΣΑ', '\u0130\u0049\u0131\u0069', ''];
  // rastgele karakter yağmuru: ASCII, Türkçe, Yunanca, birleşenler, vekil çiftler
  const havuz = [...'AaIıİiŞşĞğÜüÖöÇç ΣσςΑα\u0307\u0301😀ẞßǅ-.,\n'];
  let t = 7;
  const r = () => (t = (t * 1103515245 + 12345) >>> 0) / 2 ** 32;
  for (let n = 0; n < 500; n++) ornek.push(Array.from({ length: 1 + Math.floor(r() * 30) }, () => havuz[Math.floor(r() * havuz.length)]).join(''));
  for (const s of ornek) {
    assert.equal(foldTr(s), foldTrYavas(s), JSON.stringify(s));
    assert.equal(foldTr(s).length, s.length);
  }
});
