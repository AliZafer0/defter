import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMarkdown, escapeText } from '../src/markdown.js';
import { parse } from './kucuk-dom.js';

const md = (html, o) => toMarkdown(parse(html), o).text;

test('başlık, paragraf ve satır içi biçimler', () => {
  assert.equal(
    md('<h1>Defter</h1><p>Bir <strong>kalın</strong>, bir <em>eğik</em>, bir <s>üstü çizili</s> ve <u>altı çizili</u>.</p><h3>Alt</h3>'),
    '# Defter\n\nBir **kalın**, bir *eğik*, bir ~~üstü çizili~~ ve <u>altı çizili</u>.\n\n### Alt\n',
  );
});

test('düzenleme komutlarının ürettiği stilli span da biçim sayılır', () => {
  assert.equal(md('<p><span style="font-weight: bold;">k</span> <span style="font-style: italic;">e</span> <span style="text-decoration: line-through;">s</span></p>'), '**k** *e* ~~s~~\n');
});

test('sarmalayıcı boşlukların içinde kalır, bitişik kalınlar birleşir', () => {
  assert.equal(md('<p>a<b> b </b>c</p>'), 'a **b** c\n');
  assert.equal(md('<p><b>ka</b><b>lın</b></p>'), '**kalın**\n');
  assert.equal(md('<p><b> </b>x</p>'), 'x\n');
});

test('iç içe listeler sıkı yazılır, numaralar ve girinti doğru', () => {
  const html = '<ol><li>bir<ul><li>a</li><li>b</li></ul></li><li>iki</li></ol>';
  assert.equal(md(html), '1. bir\n   - a\n   - b\n2. iki\n');
});

test('liste öğesinde birden çok paragraf gevşek liste yapar', () => {
  assert.equal(md('<ul><li><p>bir</p><p>devam</p></li><li><p>iki</p></li></ul>'), '- bir\n\n  devam\n\n- iki\n');
});

test('execCommand biçimi: liste doğrudan listenin içinde', () => {
  assert.equal(md('<ul><li>a</li><ul><li>b</li></ul><li>c</li></ul>'), '- a\n  - b\n- c\n');
});

test('art arda iki madde listesi birleşmesin', () => {
  assert.equal(md('<ul><li>a</li></ul><ul><li>b</li></ul>'), '- a\n\n<!-- -->\n\n- b\n');
});

test('kod bloğu: dil, ters tırnak içeren içerik için uzun çit, vurgulama izleri atılır', () => {
  assert.equal(md('<pre><code data-lang="js"><span class="tok-k">const</span> a = 1;</code></pre>'), '```js\nconst a = 1;\n```\n');
  assert.equal(md('<pre><code data-lang="kod">a ``` b</code></pre>'), '````\na ``` b\n````\n');
});

test('satır içi kod ve klavye', () => {
  assert.equal(md('<p><code>a*b</code> ve <code>`x`</code> <kbd>Ctrl</kbd></p>'), '`a*b` ve `` `x` `` <kbd>Ctrl</kbd>\n');
});

test('bağlantı ve görsel', () => {
  assert.equal(md('<p><a href="https://ornek.org">https://ornek.org</a></p>'), '<https://ornek.org>\n');
  assert.equal(md('<p><a href="https://ornek.org/a(b)" title="Ana &quot;sayfa&quot;">site</a></p>'), '[site](<https://ornek.org/a(b)> "Ana \\"sayfa\\"")\n');
  assert.equal(md('<p><img src="data:image/png;base64,AAAA" alt="çay [bardak]"></p>'), '![çay \\[bardak\\]](data:image/png;base64,AAAA)\n');
});

test('metindeki işaretler kaçırılır, sözcük içi alt çizgi kalır', () => {
  assert.equal(md('<p>1. değil</p><p># değil</p><p>- değil</p><p>---</p>'), '1\\. değil\n\n\\# değil\n\n\\- değil\n\n\\---\n');
  assert.equal(md('<p>*yıldız* ve a_b_c ve _x_ &lt;script&gt;</p>'), '\\*yıldız\\* ve a_b_c ve \\_x\\_ \\<script>\n');
  assert.equal(escapeText('&copy; ~~'), '&amp;copy; \\~\\~');
});

test('satır kırılması ters bölüyle, sondaki kırılma atılır', () => {
  assert.equal(md('<p>bir<br>iki<br></p>'), 'bir\\\niki\n');
  assert.equal(md('<p>bir<br>- iki</p>'), 'bir\\\n\\- iki\n');
});

test('alıntı içinde paragraflar', () => {
  assert.equal(md('<blockquote><p>bir</p><p>iki</p></blockquote>'), '> bir\n>\n> iki\n');
});

test('tablo: başlık, hizalama, hücrede dikey çizgi ve kırılma', () => {
  const html = '<table><thead><tr><th>Ad</th><th>Not</th></tr></thead><tbody><tr><td>a|b</td><td style="text-align: center">x<br>y</td></tr><tr><td>c</td></tr></tbody></table>';
  assert.equal(md(html), '| Ad | Not |\n| --- | :---: |\n| a\\|b | x<br>y |\n| c |  |\n');
});

test('başlıksız tablo boş başlık satırı alır; birleşik hücreli tablo HTML kalır', () => {
  assert.equal(md('<table><tr><td>1</td><td>2</td></tr></table>'), '|  |  |\n| --- | --- |\n| 1 | 2 |\n');
  const r = toMarkdown(parse('<table><tr><td colspan="2">ikili</td></tr></table>'));
  assert.equal(r.text, '<table><tr><td colspan="2">ikili</td></tr></table>\n');
  assert.equal(r.lost.get('birleşik hücreli tablo (HTML olarak yazıldı)'), 1);
});

test('karşılığı olmayan biçimler atılır ve sayılır', () => {
  const r = toMarkdown(parse('<p style="text-align: center">orta</p><p><span style="color: red; font-size: 20px">kırmızı</span> <span style="background-color: yellow">sarı</span></p>'));
  assert.equal(r.text, 'orta\n\nkırmızı sarı\n');
  assert.deepEqual(Object.fromEntries(r.lost), { hizalama: 1, renk: 2, 'yazı boyutu': 1 });
});

test('başlık en üste yazılır; belge zaten 1. düzey başlıkla başlıyorsa yazılmaz', () => {
  assert.equal(md('<p>metin</p>', { title: 'Not #1' }), '# Not #1\n\nmetin\n');
  assert.equal(md('<h1>Var</h1>', { title: 'Başka "ad"' }), '---\ntitle: "Başka \\"ad\\""\n---\n\n# Var\n', 'belge 1. düzey başlıkla başlıyorsa ad ön bilgiye');
  assert.equal(md('<p><br></p>'), '');
});

test('ayraç ve boş bloklar', () => {
  assert.equal(md('<p>a</p><hr><p></p><h2></h2><p>b</p>'), 'a\n\n---\n\nb\n');
});

test('iç içe aynı biçim tek sarmalayıcıya iner, başlık sonundaki # kaçırılır', () => {
  assert.equal(md('<p>a <s>b <s>c</s></s> d</p>'), 'a ~~b c~~ d\n');
  assert.equal(md('<h4>a #</h4>'), '#### a \\#\n');
});

test('boş ilk maddeli liste de sonraki listeyle birleşmez', () => {
  assert.equal(md('<ul><li></li></ul><ul><li>b</li></ul>'), '-\n\n<!-- -->\n\n- b\n');
});
