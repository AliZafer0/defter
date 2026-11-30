import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addSnapshot, removeSnapshot, stats, AUTO_INTERVAL_MS } from '../src/history.js';

test('aynı içerik iki kez eklenmez', () => {
  let l = addSnapshot([], { title: 'a', html: '<p>x</p>', at: 1 });
  l = addSnapshot(l, { title: 'a', html: '<p>x</p>', at: 2 });
  assert.equal(l.length, 1);
});

test('otomatik görüntüler aralığa uyar, elle alınanlar uymaz', () => {
  let l = addSnapshot([], { title: '', html: '1', at: 0 });
  l = addSnapshot(l, { title: '', html: '2', at: 1000, auto: true });
  assert.equal(l.length, 1);
  l = addSnapshot(l, { title: '', html: '2', at: AUTO_INTERVAL_MS + 1, auto: true });
  assert.equal(l.length, 2);
  l = addSnapshot(l, { title: '', html: '3', at: AUTO_INTERVAL_MS + 2 });
  assert.equal(l.length, 3);
  assert.equal(l[0].html, '3');
});

test('üst sınır ve silme', () => {
  let l = [];
  for (let i = 0; i < 5; i++) l = addSnapshot(l, { title: '', html: String(i), at: i }, 3);
  assert.deepEqual(l.map((s) => s.html), ['4', '3', '2']);
  assert.equal(removeSnapshot(l, l[1].id).length, 2);
});

test('sözcük sayımı', () => {
  assert.deepEqual(stats('  Merhaba   dünya\n'), { words: 2, chars: 12 });
  assert.deepEqual(stats(''), { words: 0, chars: 0 });
});
