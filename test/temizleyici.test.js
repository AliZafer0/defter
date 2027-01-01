import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VEKTORLER, ZARARSIZ } from './xss-vektorleri.js';
import { toMarkdown } from '../src/markdown.js';
import { parse } from './kucuk-dom.js';

// Temizleyicinin kendisi DOMParser ister; vektörler gerçek tarayıcıda test/tarayici/temizleyici.html ile koşar.
// Burada vektör listesinin sağlığı ve Markdown dışa aktarımının kod dili sıkılaştırması denetlenir.

test('XSS vektör listesi: eşsiz adlar, her tehlikeli satırda yük, yeterli kapsam', () => {
  const adlar = VEKTORLER.map(([ad]) => ad);
  assert.equal(new Set(adlar).size, adlar.length, 'yinelenen vektör adı');
  assert.ok(VEKTORLER.length >= 100, `en az 100 vektör: ${VEKTORLER.length}`);
  for (const ad of Object.keys(ZARARSIZ)) assert.ok(adlar.includes(ad), `zararsız satır listede yok: ${ad}`);
  const tehlikeli = VEKTORLER.filter(([ad]) => !Object.hasOwn(ZARARSIZ, ad));
  for (const [ad, html] of tehlikeli) {
    assert.ok(/vur\(\)|&#x76;&#x75;&#x72;|javascript|vbscript|data:|expression|binding|behavior|@import|url\(|name=|id=|gorsel:|class=|\/\*/i.test(html) || /[A-Za-z0-9+/]{16,}={0,2}/.test(html), `yük yok: ${ad}`);
  }
  // Kategoriler: her biri birden çok vektörle temsil edilmeli
  const say = (re) => tehlikeli.filter(([, h]) => re.test(h)).length;
  assert.ok(say(/<svg|<math/i) >= 8, 'SVG/MathML ad alanı');
  assert.ok(say(/href=/i) >= 15, 'bağlantı şemaları');
  assert.ok(say(/style=/i) >= 8, 'CSS');
  assert.ok(say(/<(noscript|xmp|noembed|noframes|textarea|title|plaintext|template)|<!--|CDATA/i) >= 10, 'ayrıştırıcı farkları');
});

test('tarayıcı test sayfası vektörleri ve temizleyiciyi yükler, bağımsız izin listesi taşır', () => {
  const sayfa = readFileSync(new URL('./tarayici/temizleyici.html', import.meta.url), 'utf8');
  assert.match(sayfa, /import \{ sanitize \} from '..\/..\/src\/sanitize.js'/);
  assert.match(sayfa, /import \{ VEKTORLER, ZARARSIZ \} from '..\/xss-vektorleri.js'/);
  assert.match(sayfa, /const IZINLI = \{/);
  assert.match(sayfa, /execCommand/, 'yapıştırma yolu da denenmeli');
  assert.match(sayfa, /ikinci temizlikte değişiyor/, 'mXSS kararlılığı denetlenmeli');
});

test('Markdown dışa aktarımı: kod dili çiti kıramaz', () => {
  const md = (html) => toMarkdown(parse(html)).text;
  assert.equal(md('<pre><code data-lang="js">a</code></pre>'), '```js\na\n```\n');
  // ters tırnak ve satır sonu atılır; kod metni çitin içinde kalır
  assert.equal(md('<pre><code data-lang="js`\n&lt;img&gt;">a</code></pre>'), '```jsimg\na\n```\n');
  assert.equal(md('<pre><code data-lang="c++ &quot;x&quot;">a</code></pre>'), '```c++x\na\n```\n');
  assert.equal(md(`<pre><code data-lang="${'a'.repeat(50)}">a</code></pre>`), '```' + 'a'.repeat(32) + '\na\n```\n');
  assert.equal(md('<pre><code data-lang="kod">a</code></pre>'), '```\na\n```\n');
});

test('temizleyici kod dilini ve olay özniteliklerini izin listesiyle süzer (kaynak)', () => {
  const kaynak = readFileSync(new URL('../src/sanitize.js', import.meta.url), 'utf8');
  assert.match(kaynak, /const LANG = \/\^\[\\w\+#\.-\]\{1,32\}\$\/;/);
  assert.match(kaynak, /name === 'data-lang'\) keep = LANG\.test/);
  for (const etiket of ['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'MATH', 'BASE', 'FORM']) {
    assert.match(kaynak, new RegExp(`'${etiket}'`), `${etiket} atılmalı`);
  }
});
