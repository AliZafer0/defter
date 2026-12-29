import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sonrakiSira } from '../src/arac-cubugu.js';

test('yatay çubuk: ←/→ sarar, Home/End uçlara gider', () => {
  assert.equal(sonrakiSira(0, 5, 'ArrowRight'), 1);
  assert.equal(sonrakiSira(4, 5, 'ArrowRight'), 0);
  assert.equal(sonrakiSira(0, 5, 'ArrowLeft'), 4);
  assert.equal(sonrakiSira(2, 5, 'Home'), 0);
  assert.equal(sonrakiSira(2, 5, 'End'), 4);
});

test('gezinme tuşu olmayan tuşlar ve boş çubuk', () => {
  for (const k of ['a', 'Enter', ' ', 'Tab', 'Escape', 'PageDown']) assert.equal(sonrakiSira(1, 5, k), null, k);
  assert.equal(sonrakiSira(-1, 0, 'ArrowRight'), null);
  assert.equal(sonrakiSira(0, 1, 'ArrowRight'), 0);
});

test('odak çubukta değilse (-1) ilk ya da son öğeye gidilir', () => {
  assert.equal(sonrakiSira(-1, 3, 'ArrowRight'), 0);
  assert.equal(sonrakiSira(-1, 3, 'ArrowLeft'), 2);
});

test('yatay çubukta ↑/↓ yalnız açılır listeye bırakılır, dikey çubukta gezinir', () => {
  assert.equal(sonrakiSira(1, 5, 'ArrowDown'), null);
  assert.equal(sonrakiSira(1, 5, 'ArrowDown', { secimKutusu: true }), null);
  assert.equal(sonrakiSira(1, 5, 'ArrowRight', { secimKutusu: true }), 2, 'açılır listedeyken →');
  assert.equal(sonrakiSira(1, 5, 'ArrowDown', { dikey: true }), 2);
  assert.equal(sonrakiSira(1, 5, 'ArrowUp', { dikey: true }), 0);
  assert.equal(sonrakiSira(1, 5, 'ArrowRight', { dikey: true }), null);
});

test('sağdan sola yazımda yönler ters', () => {
  assert.equal(sonrakiSira(1, 5, 'ArrowLeft', { rtl: true }), 2);
  assert.equal(sonrakiSira(1, 5, 'ArrowRight', { rtl: true }), 0);
});
