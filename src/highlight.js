// Bağımlılıksız, küçük bir kod renklendirici. C ailesi dillerin (JS, PHP, Java, C#, Go…),
// Python'un ve SQL'in ortak öğelerini tanır: yorumlar, metinler, sayılar, anahtar sözcükler.
// Girdi düz metindir; çıktı kaçışlı HTML'dir (yalnız <span class="tok-…"> eklenir).

const KEYWORDS = new Set(`
  abstract and as async await break case catch class const continue def default defer del delete do elif else
  enum export extends false final finally fn for foreach from func function global go if implements import in
  instanceof interface is lambda let match namespace new nil none not null or package pass private protected
  public raise return self static struct super switch this throw true try type typeof use var void while with yield
  select insert update delete where join left right inner outer on group by order having limit values into create
  table drop alter index primary key foreign references distinct union all null true false
`.trim().split(/\s+/));

const TOKEN = new RegExp([
  String.raw`(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|#[^\n]*|--[^\n]*)`, // 1 yorum
  String.raw`("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|\x60(?:[^\x60\\]|\\.)*\x60?)`, // 2 metin
  String.raw`(\b(?:0x[\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?)\b)`, // 3 sayı
  String.raw`([A-Za-z_$][\w$]*)`, // 4 sözcük
].join('|'), 'g');

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function highlight(code) {
  let out = '';
  let last = 0;
  for (const m of code.matchAll(TOKEN)) {
    out += escapeHtml(code.slice(last, m.index));
    const [text, comment, string, number, word] = m;
    let cls = null;
    if (comment !== undefined) cls = 'c';
    else if (string !== undefined) cls = 's';
    else if (number !== undefined) cls = 'n';
    else if (word !== undefined && KEYWORDS.has(word.toLowerCase())) cls = 'k';
    out += cls ? `<span class="tok-${cls}">${escapeHtml(text)}</span>` : escapeHtml(text);
    last = m.index + text.length;
  }
  return out + escapeHtml(code.slice(last));
}
