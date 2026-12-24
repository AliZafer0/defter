// Testler için küçük HTML ağacı: markdown.js'in kullandığı kadar DOM (nodeType, nodeName, childNodes,
// getAttribute, textContent). Yalnız editörün ürettiği düzgün HTML için; tarayıcı ayrıştırıcısının yerini tutmaz.

const VOID = new Set(['br', 'hr', 'img']);
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: '\u00a0' };
const decode = (s) => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e) => ENT[e]);

class Text {
  constructor(t) { this.nodeType = 3; this.nodeName = '#text'; this.childNodes = []; this.data = t; }
  get textContent() { return this.data; }
}
class El {
  constructor(name, attrs) { this.nodeType = 1; this.nodeName = name.toUpperCase(); this.attrs = attrs; this.childNodes = []; }
  getAttribute(a) { return this.attrs[a] ?? null; }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
}

export function parse(html) {
  const root = new El('body', {});
  const stack = [root];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/g;
  let m;
  while ((m = re.exec(html))) {
    const top = stack.at(-1);
    if (m[4] !== undefined) { top.childNodes.push(new Text(decode(m[4]))); continue; }
    const name = m[2].toLowerCase();
    if (m[1]) {
      const i = stack.map((e) => e.nodeName).lastIndexOf(name.toUpperCase());
      if (i > 0) stack.length = i;
      continue;
    }
    const attrs = {};
    for (const a of m[3].matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) attrs[a[1].toLowerCase()] = decode(a[2] ?? '');
    const el = new El(name, attrs);
    top.childNodes.push(el);
    if (!VOID.has(name)) stack.push(el);
  }
  return root;
}
