import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlight, escapeHtml } from '../src/highlight.js';

test('anahtar sözcük, metin, sayı ve yorum renklenir', () => {
  const out = highlight('const x = "a<b"; // not\nreturn 42;');
  assert.match(out, /<span class="tok-k">const<\/span>/);
  assert.match(out, /<span class="tok-s">&quot;a&lt;b&quot;<\/span>/);
  assert.match(out, /<span class="tok-c">\/\/ not<\/span>/);
  assert.match(out, /<span class="tok-n">42<\/span>/);
});

test('çıktıda kaçışsız HTML kalmaz', () => {
  const out = highlight('<script>alert(1)</script> <img onerror=x>');
  assert.doesNotMatch(out.replace(/<\/?span[^>]*>/g, ''), /[<>]/);
});

test('kapanmamış metin ve yorum çökertmez', () => {
  assert.match(highlight('"yarım'), /tok-s/);
  assert.match(highlight('/* yarım'), /tok-c/);
});

test('escapeHtml', () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
});
