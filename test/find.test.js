import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPattern, matchesIn } from '../src/find.js';

test('özel karakterler düz metin olarak aranır', () => {
  const p = buildPattern('a.b(');
  assert.deepEqual(matchesIn('a.b( axb(', p), [{ start: 0, end: 4 }]);
});

test('büyük/küçük harf ve Türkçe karakter', () => {
  assert.equal(matchesIn('Çay çay ÇAY', buildPattern('çay')).length, 3);
  assert.equal(matchesIn('Çay çay ÇAY', buildPattern('çay', { caseSensitive: true })).length, 1);
});

test('tam sözcük Türkçe harfleri sözcük sayar', () => {
  assert.deepEqual(matchesIn('kalem kalemlik ıkalem', buildPattern('kalem', { wholeWord: true })), [{ start: 0, end: 5 }]);
});

test('geçersiz ve boş kalıp null döner', () => {
  assert.equal(buildPattern(''), null);
  assert.equal(buildPattern('(', { regex: true }), null);
  assert.equal(buildPattern('a*', { regex: true }), null);
});
