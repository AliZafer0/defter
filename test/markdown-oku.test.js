import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromMarkdown } from '../src/markdown-oku.js';
import { toMarkdown } from '../src/markdown.js';
import { parse } from './kucuk-dom.js';

const h = (s) => fromMarkdown(s).html;

test('vurgu: CommonMark sınır kuralları', () => {
  assert.equal(h('*a* **b** ***c*** _d_ __e__ ~~f~~'), '<p><em>a</em> <strong>b</strong> <em><strong>c</strong></em> <em>d</em> <strong>e</strong> <s>f</s></p>');
  assert.equal(h('**a *b* c**'), '<p><strong>a <em>b</em> c</strong></p>');
  assert.equal(h('***a** b*'), '<p><em><strong>a</strong> b</em></p>');
  assert.equal(h('foo**bar**baz ve a*b*c'), '<p>foo<strong>bar</strong>baz ve a<em>b</em>c</p>');
  assert.equal(h('**foo*'), '<p>*<em>foo</em></p>');
  assert.equal(h('snake_case_word ve a__b__'), '<p>snake_case_word ve a__b__</p>', 'sözcük içindeki _ vurgu açmaz');
  assert.equal(h('5 * 3 * 2'), '<p>5 * 3 * 2</p>', 'boşluklu yıldız çarpmadır');
  assert.equal(h('x ~~~a~~~ ~b~'), '<p>x ~~~a~~~ <s>b</s></p>');
});

test('kod parçası: ters tırnak uzunluğu, boşluk kırpma, içinde vurgu yok', () => {
  assert.equal(h('`` a`b `` ve `*x*` ve `a  b`'), '<p><code>a`b</code> ve <code>*x*</code> ve <code>a  b</code></p>');
  assert.equal(h('`kapanmayan'), '<p>`kapanmayan</p>');
  assert.equal(h('`<b>&amp;`'), '<p><code>&lt;b&gt;&amp;amp;</code></p>');
});

test('kaçırma ve HTML varlıkları', () => {
  assert.equal(h('\\*değil\\* \\# \\[x\\] \\_y\\_ a\\b'), '<p>*değil* # [x] _y_ a\\b</p>');
  assert.equal(h('&copy; &amp; &#35; &x; 1 < 2 > 0'), '<p>&copy; &amp; &#35; &amp;x; 1 &lt; 2 &gt; 0</p>');
});

test('bağlantı ve görsel: satır içi, kaynak, kısayol, otomatik', () => {
  assert.equal(h('[a](https://x.org "T") ve [b](<https://x.org/a b>)'), '<p><a href="https://x.org" title="T">a</a> ve <a href="https://x.org/a%20b">b</a></p>');
  assert.equal(h('[ref] [b][Ref] [ref][]\n\n[REF]: https://r.org "Başlık"'), '<p><a href="https://r.org" title="Başlık">ref</a> <a href="https://r.org" title="Başlık">b</a> <a href="https://r.org" title="Başlık">ref</a></p>');
  assert.equal(h('[tanımsız] ve [x](yarım'), '<p>[tanımsız] ve [x](yarım</p>');
  assert.equal(h('<https://a.b/c> <ali@ornek.org>'), '<p><a href="https://a.b/c">https://a.b/c</a> <a href="mailto:ali@ornek.org">ali@ornek.org</a></p>');
  assert.equal(h('www.ornek.org. (bkz. https://ornek.org/a_(b))'), '<p><a href="https://www.ornek.org">www.ornek.org</a>. (bkz. <a href="https://ornek.org/a_(b)">https://ornek.org/a_(b)</a>)</p>');
  assert.equal(h('[a [b](u) c](v)'), '<p>[a <a href="u">b</a> c](v)</p>', 'bağlantı içinde bağlantı olmaz');
  assert.equal(h('![a *b*](https://i.org/x.png "t")'), '<p><img src="https://i.org/x.png" alt="a b" title="t"></p>');
  assert.equal(h('[![g](https://i.org/g.png)](https://o.org)'), '<p><a href="https://o.org"><img src="https://i.org/g.png" alt="g"></a></p>');
});

test('göreli görsel yolu açılamaz: adı yazılır ve bildirilir', () => {
  const r = fromMarkdown('![Harita](resimler/harita.png) ![](a.png)');
  assert.equal(r.html, '<p>[Harita] [a.png]</p>');
  assert.equal(r.notes.get('göreli görsel yolu (yerine adı yazıldı)'), 2);
});

test('satır kırılmaları: iki boşluk ve ters bölü sert, yalın satır yumuşak', () => {
  assert.equal(h('bir  \niki\\\nüç\ndört'), '<p>bir<br>iki<br>üç\ndört</p>');
});

test('başlıklar: ATX, kapanış işaretleri, setext; 5 ve 6 düzey 4 olur', () => {
  const r = fromMarkdown('Giriş\n\n## İki ##\n### Üç #\n##### Beş\n#Bitişik\n\nSetext\n===\nAlt\n---');
  assert.equal(r.html, '<p>Giriş</p><h2>İki</h2><h3>Üç</h3><h4>Beş</h4><p>#Bitişik</p><h1>Setext</h1><h2>Alt</h2>');
  assert.equal(r.notes.get('5. ve 6. düzey başlık (4. düzey oldu)'), 1);
});

test('belge adı: ön bilgi ya da baştaki 1. düzey başlık', () => {
  assert.deepEqual([fromMarkdown('# Defter\n\nGövde').title, fromMarkdown('# Defter\n\nGövde').html], ['Defter', '<p>Gövde</p>']);
  assert.deepEqual([fromMarkdown('---\ntitle: "Ön bilgi"\ntags: [a]\n---\n# İlk\n').title, fromMarkdown('---\ntitle: X\n---\n# İlk\n').html], ['Ön bilgi', '<h1>İlk</h1>']);
  assert.equal(fromMarkdown('Önce metin\n\n# Sonra başlık').title, '');
  assert.equal(fromMarkdown('# *Eğik* ad').title, 'Eğik ad');
});

test('listeler: sıkı, gevşek, iç içe, numara, ayrı işaretler', () => {
  assert.equal(h('- a\n- b\n  - c\n  - d\n- e'), '<ul><li>a</li><li>b<ul><li>c</li><li>d</li></ul></li><li>e</li></ul>');
  assert.equal(h('1. a\n2. b\n\n3. c'), '<ol><li><p>a</p></li><li><p>b</p></li><li><p>c</p></li></ol>');
  assert.equal(h('- a\n\n  devam\n- b'), '<ul><li><p>a</p><p>devam</p></li><li><p>b</p></li></ul>');
  assert.equal(h('- a\n+ b'), '<ul><li>a</li></ul><ul><li>b</li></ul>', 'işaret değişince yeni liste');
  assert.equal(h('- a\ntembel devam'), '<ul><li>a\ntembel devam</li></ul>');
  assert.equal(h('Paragraf\n2. sayı'), '<p>Paragraf\n2. sayı</p>', '1 dışındaki numara paragrafı kesmez');
  assert.equal(h('-     girintili kod'), '<ul><li><pre><code data-lang="kod">girintili kod</code></pre></li></ul>');
  const r = fromMarkdown('3) x\n4) y');
  assert.equal(r.html, '<ol start="3"><li>x</li><li>y</li></ol>');
  assert.equal(r.notes.get('listenin başlangıç numarası'), 1);
});

test('görev listesi kutuları işarete döner', () => {
  const r = fromMarkdown('- [ ] yap\n- [x] bitti\n- [y] değil');
  assert.equal(r.html, '<ul><li>☐ yap</li><li>☑ bitti</li><li>[y] değil</li></ul>');
  assert.equal(r.notes.get('görev kutusu (☐/☑ işaretine döndü)'), 2);
});

test('alıntı: iç içe ve tembel devam', () => {
  assert.equal(h('> alıntı\ndevam\n> > iç\n\ndış'), '<blockquote><p>alıntı\ndevam</p><blockquote><p>iç</p></blockquote></blockquote><p>dış</p>');
  assert.equal(h('> - a\n> - b'), '<blockquote><ul><li>a</li><li>b</li></ul></blockquote>');
});

test('kod blokları: çitli (dil, kaçırma, uzun çit), girintili, ayraç', () => {
  assert.equal(h('```js\nlet a = 1 < 2;\n```'), '<pre><code data-lang="js">let a = 1 &lt; 2;</code></pre>');
  assert.equal(h('````\n```\niç çit\n```\n````'), '<pre><code data-lang="kod">```\niç çit\n```</code></pre>');
  assert.equal(h('~~~ python extra\nx\n'), '<pre><code data-lang="python">x</code></pre>', 'kapanmayan çit belge sonunda biter');
  assert.equal(h('    girintili\n\n    kod\n\nmetin'), '<pre><code data-lang="kod">girintili\n\nkod</code></pre><p>metin</p>');
  assert.equal(h('* * *\n- - -\n___'), '<hr><hr><hr>');
});

test('GFM tablosu: hizalama, kaçırılmış dikey çizgi, eksik hücre, satır içi', () => {
  assert.equal(
    h('| A | **B** |\n|:--|--:|\n| 1 | 2 \\| 3 |\n| x |'),
    '<table><thead><tr><th style="text-align: left">A</th><th style="text-align: right"><strong>B</strong></th></tr></thead><tbody><tr><td style="text-align: left">1</td><td style="text-align: right">2 | 3</td></tr><tr><td style="text-align: left">x</td><td style="text-align: right"></td></tr></tbody></table>',
  );
  assert.equal(h('a | b\n--- | ---\nc | d\n\nsonra'), '<table><thead><tr><th>a</th><th>b</th></tr></thead><tbody><tr><td>c</td><td>d</td></tr></tbody></table><p>sonra</p>');
  assert.equal(h('Tablo değil | yalnız çizgi'), '<p>Tablo değil | yalnız çizgi</p>');
  assert.equal(h('| a | b |\n|---|\n'), '<p>| a | b |\n|---|</p>', 'sütun sayısı tutmazsa tablo değil');
});

test('HTML blokları ve satır içi HTML geçer (temizlik editörde)', () => {
  assert.equal(h('<table><tr><td colspan="2">x</td></tr></table>\n\n<u>altı</u> <mark>m</mark> <kbd>Ctrl</kbd>'), '<table><tr><td colspan="2">x</td></tr></table><p><u>altı</u> <mark>m</mark> <kbd>Ctrl</kbd></p>');
  assert.equal(h('- a\n\n<!-- -->\n\n- b'), '<ul><li>a</li></ul><ul><li>b</li></ul>', 'yalnız yorumdan oluşan blok atılır');
});

test('satır sonları, BOM ve boş girdi', () => {
  assert.equal(h('\uFEFFbir\r\niki\r\rüç'), '<p>bir\niki</p><p>üç</p>');
  assert.equal(h(''), '');
  assert.equal(h('\n\n  \n'), '');
});

test('Defter çıktısı geri okununca aynı yapı çıkar', () => {
  const html = '<h2>Başlık</h2><p>Bir <strong>kalın</strong>, <em>eğik</em>, <s>çizik</s>, <u>altı</u>, <code>kod</code> ve <a href="https://x.org">bağ</a>.</p>'
    + '<ol><li>bir<ul><li>a</li><li>b</li></ul></li><li>iki</li></ol><blockquote><p>alıntı</p></blockquote><pre><code data-lang="js">let x = 1;</code></pre><hr>'
    + '<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>';
  const { text } = toMarkdown(parse(html), { title: 'Belge adı' });
  const back = fromMarkdown(text);
  assert.equal(back.title, 'Belge adı');
  assert.equal(back.html, html);
});
