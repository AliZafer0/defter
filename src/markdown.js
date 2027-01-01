// HTML → Markdown (CommonMark; GFM tabloları ve üstü çizili). Editörün temizlenmiş HTML'ini yazar.
// DOM'un kendisine değil, küçük bir düğüm arayüzüne dayanır: nodeType, nodeName, childNodes, getAttribute,
// textContent. Böylece tarayıcıda gerçek DOM'la, testlerde hafif bir ağaçla aynı kod çalışır.
//
// Markdown'da karşılığı olmayan biçimler (renk, yazı boyutu, hizalama…) atılır ve `lost` içinde sayılır;
// altı çizili, işaretli, alt/üst simge ve birleşik hücreli tablolar satır içi HTML olarak korunur.

const BLOCK = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'HR', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD']);
const TEXT = 3;
const ELEMENT = 1;

const tag = (n) => (n.nodeType === ELEMENT ? n.nodeName.toUpperCase() : '');
const isBlock = (n) => BLOCK.has(tag(n));
const attr = (n, a) => (n.getAttribute ? n.getAttribute(a) : null) ?? '';

/** Satır içi metinde Markdown'ın anlam yüklediği işaretleri kaçırır. Sözcük içindeki `_` dokunulmadan kalır. */
export function escapeText(s) {
  return s
    .replace(/[\\`*[\]<~]/g, '\\$&')
    .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_')
    .replace(/&(?=#?[a-z0-9]+;)/gi, '&amp;');
}

/** Satır başında blok sayılacak işaretler: başlık, alıntı, liste, ayraç, setext çizgisi. */
function escapeLineStart(line) {
  return line
    .replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2')
    .replace(/^>/, '\\>') // alıntı işaretinden sonra boşluk gerekmez: ">metin" de alıntıdır
    .replace(/^([#+-])(?=\s|$)/, '\\$1')
    .replace(/^#{1,6}(?=\s|$)/, (m) => `\\${m}`)
    .replace(/^(=+|-+)\s*$/, '\\$1');
}

function styles(n) {
  const s = attr(n, 'style').toLowerCase();
  return {
    bold: /font-weight\s*:\s*(bold|bolder|[6-9]00)/.test(s),
    italic: /font-style\s*:\s*(italic|oblique)/.test(s),
    strike: /text-decoration[\w-]*\s*:[^;]*line-through/.test(s),
    underline: /text-decoration[\w-]*\s*:[^;]*underline/.test(s),
    color: /(^|;)\s*(background-)?color\s*:/.test(s),
    size: /font-size\s*:/.test(s),
    align: (/text-align\s*:\s*(center|right|justify)/.exec(s) || [])[1] || '',
  };
}

const longestRun = (s, ch) => Math.max(0, ...(s.match(new RegExp(`\\${ch}+`, 'g')) || []).map((r) => r.length));

/** Sarmalayıcıyı içerikteki baş ve son boşlukların içine koyar: "** a **" geçersizdir, " **a** " doğrudur. */
function wrap(content, d) {
  // satır kırılması ("\\\n") da boşluk gibi dışarıda kalır; içeride kalsa ters bölü kapanış işaretini kaçırırdı
  const lead = content.match(/^(?:\\\n|\s)*/)[0];
  const trail = content.slice(lead.length).match(/(?:\\\n|\s)*$/)[0];
  const inner = content.slice(lead.length, content.length - trail.length);
  if (!inner) return content;
  return `${lead}${d}${inner}${d}${trail}`;
}

function codeSpan(text) {
  const t = text.replace(/\n/g, ' ');
  const fence = '`'.repeat(longestRun(t, '`') + 1);
  const pad = /^`|`$/.test(t) || (/^ .* $/.test(t) && t.trim()) ? ' ' : '';
  return `${fence}${pad}${t}${pad}${fence}`;
}

function destination(url) {
  return /[\s()<>]/.test(url) ? `<${url.replace(/[<>]/g, encodeURIComponent)}>` : url;
}

const htmlEsc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Küçük HTML yazıcı (birleşik hücreli tablo gibi Markdown'a sığmayan yapılar için). */
function toHtml(n) {
  if (n.nodeType === TEXT) return htmlEsc(n.textContent);
  if (n.nodeType !== ELEMENT) return '';
  const t = n.nodeName.toLowerCase();
  const keep = ['colspan', 'rowspan', 'href', 'src', 'alt', 'title'].filter((a) => attr(n, a)).map((a) => ` ${a}="${htmlEsc(attr(n, a))}"`).join('');
  if (t === 'br' || t === 'img' || t === 'hr') return `<${t}${keep}>`;
  return `<${t}${keep}>${[...n.childNodes].map(toHtml).join('')}</${t}>`;
}

function inline(n, ctx) {
  if (n.nodeType === TEXT) {
    const s = n.textContent.replace(/\u00a0/g, ' ').replace(/[\t\n\r ]+/g, ' ');
    return escapeText(s);
  }
  if (n.nodeType !== ELEMENT) return '';
  const t = tag(n);
  const kids = () => [...n.childNodes].map((c) => inline(c, ctx)).join('');
  switch (t) {
    case 'BR':
      return ctx.cell ? '<br>' : '\\\n';
    case 'IMG': {
      if (/img-(center|right)/.test(attr(n, 'class'))) ctx.lose('görsel hizası');
      const alt = attr(n, 'alt').replace(/[\[\]\\]/g, '\\$&');
      const src = attr(n, 'src');
      return src ? `![${alt}](${destination(src)})` : '';
    }
    case 'CODE':
      return codeSpan(n.textContent);
    case 'KBD':
      return `<kbd>${escapeText(n.textContent.replace(/\s+/g, ' ')).replace(/>/g, '&gt;')}</kbd>`; // satır içi HTML'in içi yine Markdown'dır
    case 'A': {
      const href = attr(n, 'href');
      const text = kids();
      if (!href) return text;
      if (/^(https?:|mailto:)/i.test(href) && (text === href || text === escapeText(href)) && !/[\s<>]/.test(href)) return `<${href}>`;
      const title = attr(n, 'title');
      return `[${text || escapeText(href)}](${destination(href)}${title ? ` "${title.replace(/["\\]/g, '\\$&')}"` : ''})`;
    }
    case 'U':
      return `<u>${kids()}</u>`;
    case 'MARK':
    case 'SUB':
    case 'SUP':
      return `<${t.toLowerCase()}>${kids()}</${t.toLowerCase()}>`;
    default: {
      const st = styles(n);
      if (st.color) ctx.lose('renk');
      if (st.size) ctx.lose('yazı boyutu');
      // iç içe aynı biçim (<s>a <s>b</s></s>) tek sarmalayıcıya iner; yoksa ~~a ~~b~~~~ yanlış okunur
      const strike = (t === 'S' || t === 'STRIKE' || t === 'DEL' || st.strike) && !ctx.strike;
      const italic = (t === 'EM' || t === 'I' || st.italic) && !ctx.italic;
      const bold = (t === 'STRONG' || t === 'B' || st.bold) && !ctx.bold;
      const sub = strike || italic || bold ? { ...ctx, strike: ctx.strike || strike, italic: ctx.italic || italic, bold: ctx.bold || bold } : ctx;
      let out = [...n.childNodes].map((c) => inline(c, sub)).join('');
      if (strike) out = wrap(out, '~~');
      if (italic) out = wrap(out, '*');
      if (bold) out = wrap(out, '**');
      if (st.underline && t !== 'U') out = `<u>${out}</u>`;
      return out;
    }
  }
}

/** Satır içi parçalardan paragraf: satırları kırp, satır başı işaretlerini kaçır, sondaki kırılmayı at. */
function paragraph(s) {
  const lines = s
    .replace(/\*\*\*\*|~~~~/g, '') // bitişik aynı sarmalayıcılar: **a****b** → **ab**
    .split('\n')
    .map((l) => l.trim());
  while (lines.length && (lines.at(-1) === '' || lines.at(-1) === '\\')) lines.pop();
  // sondaki ters bölü satır kırılmasıysa atılır; çift sayıdaysa kaçırılmış ters bölüdür ("\\\\"), kalır
  if (lines.length && (lines.at(-1).match(/\\+$/)?.[0].length ?? 0) % 2 === 1) lines[lines.length - 1] = lines.at(-1).slice(0, -1);
  return lines.map(escapeLineStart).join('\n').trim();
}

function blocks(parent, ctx) {
  const out = [];
  let run = [];
  const flush = () => {
    const p = paragraph(run.join(''));
    if (p) out.push(p);
    run = [];
  };
  for (const ch of parent.childNodes) {
    if (isBlock(ch)) {
      flush();
      out.push(...block(ch, ctx));
    } else run.push(inline(ch, ctx));
  }
  flush();
  return out;
}

const isList = (b) => /^(?:[-*+]|\d{1,9}[.)])(?: |\n|$)/.test(b); // boş ilk madde "-" de liste
const indent = (s, n) => s.split('\n').map((l, i) => (i && l ? ' '.repeat(n) + l : l)).join('\n');

function list(el, ctx) {
  const ordered = tag(el) === 'OL';
  const items = [];
  let loose = false;
  let i = 0;
  for (const li of el.childNodes) {
    if (tag(li) !== 'LI') {
      if (tag(li) === 'UL' || tag(li) === 'OL') items.at(-1)?.parts.push(...list(li, ctx)); // <ul><li/><ul/></ul> biçimi
      continue;
    }
    const parts = blocks(li, ctx);
    items.push({ marker: ordered ? `${++i}.` : '-', parts });
  }
  const rendered = items.map(({ marker, parts }) => {
    if (!parts.length) return marker;
    let body = parts[0];
    for (let j = 1; j < parts.length; j++) {
      if (!isList(parts[j])) loose = true;
      body += (isList(parts[j]) ? '\n' : '\n\n') + parts[j];
    }
    return `${marker} ${indent(body, marker.length + 1)}`;
  });
  return rendered.length ? [rendered.join(loose ? '\n\n' : '\n')] : [];
}

function table(el, ctx) {
  const rows = [];
  const walk = (n, head) => {
    for (const c of n.childNodes) {
      const t = tag(c);
      if (t === 'TR') rows.push({ head, cells: [...c.childNodes].filter((x) => tag(x) === 'TD' || tag(x) === 'TH') });
      else if (t === 'THEAD' || t === 'TBODY' || t === 'TFOOT') walk(c, t === 'THEAD');
    }
  };
  walk(el, false);
  if (!rows.length) return [];
  const merged = rows.some((r) => r.cells.some((c) => Number(attr(c, 'colspan') || 1) > 1 || Number(attr(c, 'rowspan') || 1) > 1));
  if (merged) {
    ctx.lose('birleşik hücreli tablo (HTML olarak yazıldı)');
    return [toHtml(el)];
  }
  const cols = Math.max(...rows.map((r) => r.cells.length));
  const cellText = (c) => {
    const sub = { ...ctx, cell: true };
    // hücrenin sonundaki tek <br> görünmez: editörün boş hücreye koyduğu yer tutucudur
    const kids = [...c.childNodes];
    if (kids.length && tag(kids.at(-1)) === 'BR') kids.pop();
    return paragraph(kids.map((x) => (isBlock(x) ? blocks(x, sub).join('<br>') : inline(x, sub))).join(''))
      .replace(/\n/g, ' ')
      .replace(/\|/g, '\\|');
  };
  const first = rows[0];
  const hasHead = first.head || first.cells.every((c) => tag(c) === 'TH');
  const head = hasHead ? first.cells : [];
  const body = hasHead ? rows.slice(1) : rows;
  const line = (cells) => `| ${Array.from({ length: cols }, (_, k) => (cells[k] ? cellText(cells[k]) : '')).join(' | ')} |`;
  const align = Array.from({ length: cols }, (_, k) => {
    const a = styles(body[0]?.cells[k] || head[k] || { getAttribute: () => '' }).align;
    return a === 'center' ? ':---:' : a === 'right' ? '---:' : '---';
  });
  return [[line(head), `| ${align.join(' | ')} |`, ...body.map((r) => line(r.cells))].join('\n')];
}

function block(el, ctx) {
  const t = tag(el);
  const al = styles(el).align;
  if (al && t !== 'TD' && t !== 'TH') ctx.lose('hizalama');
  if (/^H[1-6]$/.test(t)) {
    const text = paragraph([...el.childNodes].map((c) => inline(c, ctx)).join('')).replace(/\\?\n/g, ' ');
    // sondaki " #" kapanış işareti sanılmasın
    return text ? [`${'#'.repeat(Number(t[1]))} ${text.replace(/(^|\s)(#+)$/, '$1\\$2')}`] : [];
  }
  switch (t) {
    case 'HR':
      return ['---']; // belge başındaysa toMarkdown "***" yazar (ön bilgiyle karışmasın)
    case 'UL':
    case 'OL':
      return list(el, ctx);
    case 'BLOCKQUOTE': {
      const inner = blocks(el, ctx).join('\n\n');
      return inner ? [inner.split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n')] : [];
    }
    case 'PRE': {
      const code = el.childNodes.length === 1 && tag(el.childNodes[0]) === 'CODE' ? el.childNodes[0] : el;
      const lang = attr(code, 'data-lang').replace(/[^\w+#.-]/g, '').slice(0, 32); // çiti kırabilecek her şey atılır
      const text = el.textContent.replace(/\n$/, '');
      const fence = '`'.repeat(Math.max(3, longestRun(text, '`') + 1));
      return [`${fence}${lang && lang !== 'kod' ? lang : ''}\n${text}\n${fence}`];
    }
    case 'TABLE':
      return table(el, ctx);
    default:
      return blocks(el, ctx);
  }
}

/**
 * Kök düğümün içeriğini Markdown'a çevirir.
 * @param {{childNodes: ArrayLike<any>}} root  belge gövdesi (temizlenmiş HTML)
 * @param {{title?: string}} [o]  belge adı: en üste 1. düzey başlık olarak, belge zaten öyle başlıyorsa ön bilgiye yazılır
 * @returns {{text: string, lost: Map<string, number>}}
 */
export function toMarkdown(root, { title = '' } = {}) {
  const lost = new Map();
  const ctx = { cell: false, lose: (k) => lost.set(k, (lost.get(k) || 0) + 1) };
  const out = blocks(root, ctx);
  // Belge adı baştaki 1. düzey başlık olarak yazılır. Belge zaten 1. düzey başlıkla başlıyorsa, geri okununca
  // o başlık ad sanılmasın diye ad YAML ön bilgisine gider (JSON dizgisi geçerli bir YAML dizgisidir).
  if (out[0] === '---') out[0] = '***';
  const name = title.trim().replace(/\s+/g, ' ');
  let front = '';
  if (name && /^# /.test(out[0] || '')) front = `---\ntitle: ${JSON.stringify(name)}\n---\n\n`;
  else if (name) out.unshift(`# ${escapeText(name)}`);
  // Art arda iki aynı türden liste Markdown'da birleşir; araya boş bir HTML yorumu girer.
  const joined = [];
  for (const b of out) {
    const prev = joined.at(-1);
    if (prev && isList(prev) && isList(b) && /^\d/.test(prev) === /^\d/.test(b)) joined.push('<!-- -->');
    joined.push(b);
  }
  return { text: joined.length ? `${front}${joined.join('\n\n')}\n` : front, lost };
}
