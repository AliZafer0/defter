import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fold, filterDocs, shortTime, UNTITLED } from '../src/sidebar.js';

const docs = [
  { id: 'a1', title: 'Işık ve gölge', updated: 300 },
  { id: 'b2', title: '', updated: 500 },
  { id: 'c3', title: 'Toplantı notu: Çarşamba', updated: 100 },
  { id: 'd4', title: 'ISIK ölçümü', updated: 200 },
];

test('fold: Türkçe harfler ve büyük harf', () => {
  assert.equal(fold('IŞIK Çağrı'), 'isik cagri');
  assert.equal(fold('İstanbul'), 'istanbul');
  assert.equal(fold('  café  '), 'cafe');
  assert.equal(fold(null), '');
});

test('filterDocs: en son değişen önce', () => {
  assert.deepEqual(filterDocs(docs).map((d) => d.id), ['b2', 'a1', 'd4', 'c3']);
});

test('filterDocs: Türkçe harf farkı gözetmeden, her sözcük geçmeli', () => {
  assert.deepEqual(filterDocs(docs, 'ışık').map((d) => d.id), ['a1', 'd4']);
  assert.deepEqual(filterDocs(docs, 'isik olcum').map((d) => d.id), ['d4']);
  assert.deepEqual(filterDocs(docs, 'çarşamba toplantı').map((d) => d.id), ['c3']);
  assert.deepEqual(filterDocs(docs, 'yok'), []);
});

test('filterDocs: başlıksız belge "Adsız belge" adıyla aranır', () => {
  assert.equal(UNTITLED, 'Adsız belge');
  assert.deepEqual(filterDocs(docs, 'adsız').map((d) => d.id), ['b2']);
});

test('filterDocs: girdiyi değiştirmez', () => {
  const copy = structuredClone(docs);
  filterDocs(docs, 'ışık');
  assert.deepEqual(docs, copy);
});

test('shortTime: bugün saat, dün, bu yıl gün-ay, eski yıl yıl da', () => {
  const now = new Date(2026, 11, 13, 15, 0).getTime();
  assert.match(shortTime(new Date(2026, 11, 13, 9, 5).getTime(), now), /^09[.:]05$/);
  assert.match(shortTime(new Date(2026, 11, 12, 23, 59).getTime(), now), /^dün 23[.:]59$/);
  assert.match(shortTime(new Date(2026, 10, 3, 12).getTime(), now), /^3 Kas$/);
  assert.match(shortTime(new Date(2025, 11, 3, 12).getTime(), now), /^3 Ara 2025$/);
});
