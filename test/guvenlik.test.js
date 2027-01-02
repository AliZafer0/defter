// Güvenlik regresyonları: yedekten gelen sürüm kimliği (XSS), bul-değiştir düzenli ifadesi (ReDoS), meta CSP.
// Gerçek tarayıcıda aynı senaryo: test/tarayici/guvenlik.html (test/tarayici/calistir.mjs ile başsız Chromium).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readBackup } from '../src/yedek.js';
import { SURUM_KIMLIGI, addSnapshot } from '../src/history.js';
import { buildPattern, ifadeRiski, matchesIn, IFADE_SINIRI } from '../src/find.js';

const yedek = (history) =>
  JSON.stringify({ bicim: 'defter-yedek', surum: 1, belgeler: [{ id: 'abc123', title: 't', html: '<p>x</p>', history }] });

const KOTU_KIMLIKLER = [
  '" autofocus onfocus="vur()" x="',
  '"><img src=x onerror=vur()>',
  "' onmouseover='vur()",
  'a b',
  '<script>vur()</script>',
  '',
  'x'.repeat(41),
  'ş-ğ',
];

test('yedekteki biçim dışı sürüm kimlikleri içeri alınmaz, yenisi verilir', () => {
  const { backup, error } = readBackup(yedek(KOTU_KIMLIKLER.map((id, i) => ({ id, at: 1000 + i, html: '<p>x</p>' }))));
  assert.equal(error, null);
  const ids = backup.belgeler[0].history.map((s) => s.id);
  assert.equal(ids.length, KOTU_KIMLIKLER.length, 'sürümler atılmaz, yalnız kimlik değişir');
  for (const id of ids) {
    assert.match(id, SURUM_KIMLIGI);
    assert.ok(!/["'<>\s]/.test(id), id);
  }
  assert.equal(new Set(ids).size, ids.length, 'kimlikler tek');
});

test('sayı, nesne ya da eksik kimlik de yeniden üretilir', () => {
  const { backup } = readBackup(yedek([{ id: 42, at: 5, html: 'a' }, { id: { toString: 1 }, at: 6, html: 'b' }, { at: 7, html: 'c' }]));
  for (const s of backup.belgeler[0].history) assert.match(s.id, SURUM_KIMLIGI);
});

test('eski geçerli yedeklerin kimlikleri olduğu gibi korunur', () => {
  let h = addSnapshot([], { title: 'a', html: '<p>1</p>', at: 1_700_000_000_000 });
  h = addSnapshot(h, { title: 'a', html: '<p>2</p>', at: 1_700_000_100_000 });
  const eski = [...h, { id: 'lq1x2y3z-y', at: 1_700_000_200_000, html: '<p>3</p>' }, { id: 'eski_Kimlik-01', at: 9, html: 'z' }];
  const { backup, warnings } = readBackup(yedek(eski));
  assert.deepEqual(warnings, []);
  assert.deepEqual(backup.belgeler[0].history.map((s) => s.id), eski.map((s) => s.id));
  for (const s of h) assert.match(s.id, SURUM_KIMLIGI, 'addSnapshot kimlikleri biçime uyar');
});

test('aynı belgede yinelenen kimlik ikincisinde değişir', () => {
  const { backup } = readBackup(yedek([{ id: 'aaa-1', at: 1, html: 'a' }, { id: 'aaa-1', at: 2, html: 'b' }]));
  const ids = backup.belgeler[0].history.map((s) => s.id);
  assert.equal(ids[0], 'aaa-1');
  assert.notEqual(ids[1], 'aaa-1');
});

test('sürüm listesi HTML dizgesiyle kurulmaz (kimlik DOM özelliğine yazılır)', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const govde = src.slice(src.indexOf('function renderHistory()'), src.indexOf("$('#surumler').addEventListener"));
  assert.ok(govde.includes('replaceChildren'));
  assert.ok(!/data-surum="\$\{/.test(govde), 'data-surum şablon dizgesinde');
  assert.ok(!/data-sil="\$\{/.test(govde), 'data-sil şablon dizgesinde');
});

// ---------- ReDoS ----------

const YAVAS = ['(a+)+$', '(a|aa)*$', '(a|a)*b', '(\\w+\\s?)*$', '(.*a){12}', '(x+x+)+y', '([a-z]+)*!', '.*.*.*.*x', '(?:a?)+b', '(a*)*b', '((ab)*)+c', '(a+){2,}b', `${'a'.repeat(IFADE_SINIRI + 1)}`];
const SERBEST = ['kalem', 'ab+c', '(ab)+', '\\d{2,4}-\\d+', '(?:foo|bar)', 'colou?r', '[a-zçğıöşü]+', '^#+\\s', '(?<yil>\\d{4})-(?<ay>\\d\\d)', '\\p{Lu}\\p{Ll}+', 'a.*b', 'x{1,5}y*'];

test('yavaş (geri izleme patlaması yapan) ifadeler çalıştırılmadan reddedilir', () => {
  for (const s of YAVAS) {
    assert.ok(ifadeRiski(s), `reddedilmeli: ${s}`);
    assert.equal(buildPattern(s, { regex: true }), null, s);
    assert.equal(buildPattern(s, { regex: true, wholeWord: true, caseSensitive: true }), null, s);
  }
});

test('olağan ifadeler kabul edilir', () => {
  for (const s of SERBEST) {
    assert.equal(ifadeRiski(s), null, s);
    assert.ok(buildPattern(s, { regex: true }), s);
  }
});

test('düz metin araması ifade denetimine takılmaz (kaçışlanır)', () => {
  assert.ok(buildPattern('(a+)+$', { regex: false }));
  assert.equal(matchesIn('x (a+)+$ y', buildPattern('(a+)+$')).length, 1);
});

test('kabul edilen doğrusal ifadeler kötü niyetli uzun metinde hızlı biter', () => {
  const metinler = ['a'.repeat(50_000) + '!', 'ab'.repeat(25_000), ' '.repeat(50_000) + 'x', '1-'.repeat(25_000)];
  for (const s of ['kalem', 'ab+c', '(ab)+', 'colou?r', '(?:foo|bar)', '^#+\\s', '\\p{Lu}\\p{Ll}+']) {
    const p = buildPattern(s, { regex: true });
    for (const m of metinler) {
      const t0 = performance.now();
      matchesIn(m, p);
      const sure = performance.now() - t0;
      assert.ok(sure < 500, `${s} ${m.length} karakterde ${sure.toFixed(0)} ms`);
    }
  }
});

test('statik denetimin geçirdiği polinom kalıplar için süre sınırlı işçi var', () => {
  // "a.*b" 50 bin "a"da karesel (Node'da ~13 sn). Statik olarak reddedilmez (çok yaygın bir kalıp);
  // tarayıcıda önce src/ifade-isci.js içinde IFADE_SURESI kadar denenir, aşılırsa işçi sonlandırılır.
  assert.equal(ifadeRiski('a.*b'), null);
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /const IFADE_SURESI = \d+;/);
  assert.match(main, /new Worker\(new URL\(`\.\/ifade-isci\.js/);
  assert.match(main, /if \(p && ifadeDenendi\(\)\) for/);
  assert.match(main, /if \(!ifadeDenendi\(\)\) return say\(/, 'tümünü değiştir de işçi onayı bekler');
  const isci = readFileSync(new URL('../src/ifade-isci.js', import.meta.url), 'utf8');
  assert.match(isci, /import \{ buildPattern, matchesIn \} from '\.\/find\.js';/, 'işçi aynı eşleştiriciyi kullanır');
});

test('reddedilen kalıplar gerçekten yavaştır (denetimin boşa olmadığını gösterir)', () => {
  // 26 karakterde (a+)+$ bile yüz milisaniyeleri bulur; uzunluk arttıkça ikiye katlanır.
  const t0 = performance.now();
  /(a+)+$/.test('a'.repeat(24) + '!');
  assert.ok(performance.now() - t0 > 5);
});

// ---------- CSP ----------

test('index.html meta CSP içerir: betik yalnız kendi kaynağından, satır içi betik ve eval yok', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const m = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html);
  assert.ok(m, 'meta CSP yok');
  const csp = Object.fromEntries(m[1].split(';').map((p) => p.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  assert.deepEqual(csp['script-src'], ["'self'"]);
  assert.deepEqual(csp['object-src'], ["'none'"]);
  assert.deepEqual(csp['base-uri'], ["'none'"]);
  assert.ok(!('frame-ancestors' in csp), 'meta içinde yok sayılır, sunucu üstbilgisine ait');
  assert.ok(html.indexOf('http-equiv="Content-Security-Policy"') < html.indexOf('<script'), 'CSP betikten önce');
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), 'satır içi betik yok');
  assert.ok(!/\son[a-z]+=/.test(html), 'olay özniteliği yok');
});
