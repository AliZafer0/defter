// Markdown → HTML (CommonMark çekirdeği + GFM tabloları, üstü çizili, çıplak bağlantılar, görev kutuları).
// DOM kullanmaz; çıktı editöre girmeden önce sanitize() ile temizlenir. Satır içi HTML (<u>, <mark>, birleşik
// hücreli <table>…) olduğu gibi geçer: Defter'in kendi Markdown çıktısı bunları kullanır.
//
// İki geçiş: önce bloklar ayrılır ve bağlantı tanımları ([ad]: adres) toplanır, sonra satır içi öğeler
// tanımların tamamı bilinerek çözülür (tanım kullanımdan sonra da gelebilir).

const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const esc = (s) => escText(s).replace(/"/g, '&quot;'); // öznitelik değeri için
const PUNCT = /[!-/:-@[-`{-~\p{P}\p{S}]/u;
const ESCAPABLE = /[!-/:-@[-`{-~]/;

/** Sekmeleri 4'lük duraklara göre boşluğa açar (girinti hesabı için). */
function untab(line) {
  if (!line.includes('\t')) return line;
  let out = '';
  for (const ch of line) out += ch === '\t' ? ' '.repeat(4 - (out.length % 4)) : ch;
  return out;
}

const indentOf = (l) => l.match(/^ */)[0].length;
const blank = (l) => /^[ \t]*$/.test(l);

const ATX = /^ {0,3}(#{1,6})(?=[ \t]|$)(.*)$/;
const FENCE = /^( {0,3})(`{3,}|~{3,})(.*)$/;
const HR = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const BULLET = /^( {0,3})([-+*])(?=[ \t]|$)/;
const ORDERED = /^( {0,3})(\d{1,9})([.)])(?=[ \t]|$)/;
const QUOTE = /^ {0,3}>/;
const BLOCK_TAGS = 'address|article|aside|blockquote|details|dialog|div|dl|dd|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|tbody|td|tfoot|th|thead|tr|ul';
const HTML_BLOCK = new RegExp(`^ {0,3}(?:<!--|<\\/?(?:${BLOCK_TAGS})(?=[\\s/>]|$))`, 'i');
const HTML_ANY = /^ {0,3}<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s+[a-zA-Z_:][\w.:-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>\s*$/;
const DEF = /^ {0,3}\[((?:[^\]\\]|\\.){1,999})\]:[ \t]*(?:<([^<>\n]*)>|(\S+))(?:[ \t]+("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\((?:[^()\\]|\\.)*\)))?[ \t]*$/;
const DELIM_ROW = /^ {0,3}\|?(?:[ \t]*:?-+:?[ \t]*\|)+(?:[ \t]*:?-+:?[ \t]*)?\|?[ \t]*$|^ {0,3}\|[ \t]*:?-+:?[ \t]*\|?[ \t]*$/;

const normLabel = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();
const unescape = (s) => s.replace(/\\([!-/:-@[-`{-~])/g, '$1');

function listMarker(line) {
  let m = BULLET.exec(line);
  if (m) return { ordered: false, ch: m[2], start: 1, width: m[1].length + 1, rest: line.slice(m[0].length) };
  m = ORDERED.exec(line);
  if (m) return { ordered: true, ch: m[3], start: Number(m[2]), width: m[1].length + m[2].length + 1, rest: line.slice(m[0].length) };
  return null;
}

/** Paragrafı kesebilen bir blok mu? (tembel devam satırlarını ayırmak için) */
function interrupts(line) {
  if (ATX.test(line) || FENCE.test(line) || HR.test(line) || QUOTE.test(line) || HTML_BLOCK.test(line)) return true;
  const m = listMarker(line);
  return Boolean(m && !blank(m.rest) && (!m.ordered || m.start === 1));
}

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') { cur += '|'; i++; } else if (s[i] === '|') { cells.push(cur.trim()); cur = ''; } else cur += s[i];
  }
  cells.push(cur.trim());
  return cells;
}

// ---------- Bloklar ----------

/**
 * @returns {Array<object>} blok ağacı: {t:'p'|'h'|'code'|'hr'|'quote'|'list'|'html'|'table', …}
 */
function parseBlocks(lines, ctx) {
  const out = [];
  let para = null;
  const flush = () => {
    if (para) out.push({ t: 'p', text: para.join('\n') });
    para = null;
  };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (blank(line)) { flush(); i++; continue; }
    const ind = indentOf(line);

    // girintili kod (paragrafın devamı değilse)
    if (ind >= 4 && !para) {
      const code = [];
      while (i < lines.length && (blank(lines[i]) || indentOf(lines[i]) >= 4)) code.push(lines[i++].slice(4));
      while (code.length && blank(code.at(-1))) code.pop();
      out.push({ t: 'code', lang: '', text: code.join('\n') });
      continue;
    }

    if (para && /^ {0,3}=+[ \t]*$/.test(line)) { out.push({ t: 'h', level: 1, text: para.join('\n') }); para = null; i++; continue; }
    if (para && /^ {0,3}-+[ \t]*$/.test(line)) { out.push({ t: 'h', level: 2, text: para.join('\n') }); para = null; i++; continue; }

    let m = FENCE.exec(line);
    if (m && !(m[2][0] === '`' && m[3].includes('`'))) {
      flush();
      const [, pad, open] = m;
      const lang = unescape(m[3].trim().split(/\s+/)[0] || '');
      const body = [];
      i++;
      while (i < lines.length) {
        const c = new RegExp(`^ {0,3}${open[0] === '`' ? '`' : '~'}{${open.length},}[ \\t]*$`).test(lines[i]);
        if (c) { i++; break; }
        body.push(lines[i].replace(new RegExp(`^ {0,${pad.length}}`), ''));
        i++;
      }
      out.push({ t: 'code', lang, text: body.join('\n') });
      continue;
    }

    m = ATX.exec(line);
    if (m) {
      flush();
      const text = m[2].replace(/^[ \t]+/, '').replace(/(?:^|[ \t]+)#+[ \t]*$/, '').trim();
      out.push({ t: 'h', level: m[1].length, text });
      i++;
      continue;
    }

    if (HR.test(line)) { flush(); out.push({ t: 'hr' }); i++; continue; }

    if (QUOTE.test(line)) {
      flush();
      const inner = [];
      let lastText = false;
      while (i < lines.length) {
        const l = lines[i];
        if (QUOTE.test(l)) {
          const s = l.replace(/^ {0,3}> ?/, '');
          inner.push(s);
          lastText = !blank(s) && !FENCE.test(s);
          i++;
        } else if (lastText && !blank(l) && !interrupts(l)) {
          inner.push(l); // tembel devam
          i++;
        } else break;
      }
      out.push({ t: 'quote', children: parseBlocks(inner, ctx) });
      continue;
    }

    const lm = listMarker(line);
    if (lm && !(para && (blank(lm.rest) || (lm.ordered && lm.start !== 1)))) {
      flush();
      const list = { t: 'list', ordered: lm.ordered, start: lm.start, loose: false, items: [] };
      let gapBefore = false;
      while (i < lines.length) {
        const mk = listMarker(lines[i]);
        if (!mk || mk.ordered !== lm.ordered || mk.ch !== lm.ch || HR.test(lines[i])) break;
        if (gapBefore && list.items.length) list.loose = true;
        const spaces = mk.rest.match(/^ */)[0].length;
        const restBlank = blank(mk.rest);
        const w = mk.width + (restBlank || spaces > 4 ? 1 : spaces);
        const first = restBlank ? '' : untab(lines[i]).slice(w);
        const body = [first];
        i++;
        let lastText = !restBlank;
        let sawGap = false;
        let innerGap = false;
        while (i < lines.length) {
          const l = lines[i];
          if (blank(l)) {
            if (restBlank && body.length === 1 && body[0] === '') break; // boş öğeden sonra boş satır: öğe biter
            body.push('');
            sawGap = true;
            lastText = false;
            i++;
            continue;
          }
          if (indentOf(l) >= w) {
            if (sawGap) innerGap = true;
            body.push(l.slice(w));
            lastText = true;
            sawGap = false;
            i++;
          } else if (lastText && !sawGap && !interrupts(l) && !listMarker(l)) {
            body.push(l.trim());
            i++;
          } else break;
        }
        while (body.length > 1 && blank(body.at(-1))) body.pop();
        const children = parseBlocks(body, ctx);
        if (innerGap && children.length > 1) list.loose = true;
        list.items.push(children);
        gapBefore = sawGap;
      }
      out.push(list);
      continue;
    }

    if (HTML_BLOCK.test(line) || (!para && HTML_ANY.test(line))) {
      flush();
      const raw = [];
      if (/^ {0,3}<!--/.test(line)) {
        while (i < lines.length) { raw.push(lines[i]); if (lines[i++].includes('-->')) break; }
      } else {
        while (i < lines.length && !blank(lines[i])) raw.push(lines[i++]);
      }
      const html = raw.join('\n');
      // yalnız yorumdan oluşan blok içerik değildir (Defter art arda listeleri <!-- --> ile ayırır)
      if (!/^\s*(?:<!--[\s\S]*?-->\s*)+$/.test(html)) out.push({ t: 'html', html });
      continue;
    }

    if (lines[i + 1] !== undefined && line.includes('|') && DELIM_ROW.test(lines[i + 1])) {
      const head = splitRow(line);
      const delim = splitRow(lines[i + 1]);
      if (head.length === delim.length) {
        flush();
        const align = delim.map((d) => (d.startsWith(':') && d.endsWith(':') ? 'center' : d.endsWith(':') ? 'right' : d.startsWith(':') ? 'left' : ''));
        const rows = [];
        i += 2;
        while (i < lines.length && !blank(lines[i]) && !interrupts(lines[i])) {
          const cells = splitRow(lines[i++]);
          rows.push(head.map((_, k) => cells[k] ?? ''));
        }
        // başlık satırının bütün hücreleri boşsa tablo başlıksızdır (GFM başlıksız tablo yazamaz; Defter böyle yazar)
        out.push({ t: 'table', head: head.every((c) => c === '') ? null : head, align, rows });
        continue;
      }
    }

    if (!para) {
      // bağlantı tanımı (paragraf başında, art arda birden çok olabilir)
      const d = DEF.exec(line);
      if (d) {
        const label = normLabel(d[1]);
        if (label && !ctx.refs.has(label)) {
          ctx.refs.set(label, { href: unescape(d[2] ?? d[3]), title: d[4] ? unescape(d[4].slice(1, -1)) : '' });
        }
        i++;
        continue;
      }
      para = [line.replace(/^[ \t]+/, '')];
    } else {
      para.push(line.replace(/^[ \t]+/, ''));
    }
    i++;
  }
  flush();
  return out;
}

// ---------- Satır içi ----------

function flanking(src, start, end) {
  const before = start > 0 ? src[start - 1] : ' ';
  const after = end < src.length ? src[end] : ' ';
  const ws = (c) => /\s/.test(c);
  const pu = (c) => PUNCT.test(c);
  const left = !ws(after) && (!pu(after) || ws(before) || pu(before));
  const right = !ws(before) && (!pu(before) || ws(after) || pu(after));
  return { left, right, before, after };
}

function linkDestination(src, p) {
  // ( boşluk hedef [boşluk başlık] boşluk )
  let i = p + 1;
  const skip = () => { while (i < src.length && /[ \t\n]/.test(src[i])) i++; };
  skip();
  let href = '';
  if (src[i] === '<') {
    const e = src.indexOf('>', i);
    if (e < 0 || /[\n<]/.test(src.slice(i + 1, e))) return null;
    href = src.slice(i + 1, e);
    i = e + 1;
  } else {
    let depth = 0;
    const s = i;
    while (i < src.length && !/[\s\x00-\x1f]/.test(src[i])) {
      if (src[i] === '\\' && ESCAPABLE.test(src[i + 1] || '')) { i += 2; continue; }
      if (src[i] === '(') depth++;
      if (src[i] === ')') { if (!depth) break; depth--; }
      i++;
    }
    if (depth) return null;
    href = src.slice(s, i);
  }
  const beforeTitle = i;
  skip();
  let title = '';
  const q = src[i];
  if ((q === '"' || q === "'" || q === '(') && i > beforeTitle) {
    const close = q === '(' ? ')' : q;
    let j = i + 1;
    while (j < src.length && src[j] !== close) j += src[j] === '\\' ? 2 : 1;
    if (j >= src.length) return null;
    title = src.slice(i + 1, j);
    i = j + 1;
    skip();
  }
  if (src[i] !== ')') return null;
  return { href: unescape(href), title: unescape(title), end: i + 1 };
}

function tokenize(src, ctx) {
  const nodes = [];
  const brackets = [];
  let text = '';
  const push = (n) => {
    if (text) { nodes.push({ t: 'text', s: text }); text = ''; }
    if (n) nodes.push(n);
  };
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') {
      if (src[i + 1] === '\n') { push({ t: 'br' }); i += 2; while (src[i] === ' ') i++; continue; } // ters bölüden önceki boşluk metne aittir
      if (ESCAPABLE.test(src[i + 1] || '')) { text += src[i + 1]; i += 2; continue; }
      text += c; i++; continue;
    }
    if (c === '`') {
      const run = src.slice(i).match(/^`+/)[0];
      let j = i + run.length;
      let found = -1;
      while (j < src.length) {
        const k = src.indexOf('`', j);
        if (k < 0) break;
        const r = src.slice(k).match(/^`+/)[0];
        if (r.length === run.length) { found = k; break; }
        j = k + r.length;
      }
      if (found < 0) { text += run; i += run.length; continue; }
      let code = src.slice(i + run.length, found).replace(/\n/g, ' ');
      if (code.startsWith(' ') && code.endsWith(' ') && code.trim()) code = code.slice(1, -1);
      push({ t: 'code', s: code });
      i = found + run.length;
      continue;
    }
    if (c === '*' || c === '_' || c === '~') {
      const run = src.slice(i).match(c === '*' ? /^\*+/ : c === '_' ? /^_+/ : /^~+/)[0];
      const f = flanking(src, i, i + run.length);
      let open = f.left, close = f.right;
      if (c === '_') {
        open = f.left && (!f.right || PUNCT.test(f.before));
        close = f.right && (!f.left || PUNCT.test(f.after));
      }
      if (c === '~' && run.length > 2) { text += run; i += run.length; continue; }
      push({ t: 'delim', ch: c, n: run.length, orig: run.length, open, close });
      i += run.length;
      continue;
    }
    if (c === '!' && src[i + 1] === '[') {
      push({ t: 'text', s: '![' });
      brackets.push({ node: nodes.length - 1, image: true, active: true, pos: i + 2 });
      i += 2;
      continue;
    }
    if (c === '[') {
      push({ t: 'text', s: '[' });
      brackets.push({ node: nodes.length - 1, image: false, active: true, pos: i + 1 });
      i++;
      continue;
    }
    if (c === ']') {
      const b = brackets.pop();
      if (!b) { text += ']'; i++; continue; }
      if (!b.active) { text += ']'; i++; continue; }
      const label = src.slice(b.pos, i);
      let target = null;
      let end = i + 1;
      if (src[i + 1] === '(') {
        const d = linkDestination(src, i + 1);
        if (d) { target = d; end = d.end; }
      }
      if (!target) {
        const full = /^\[((?:[^\]\\]|\\.){0,999})\]/.exec(src.slice(i + 1));
        const key = full && full[1].trim() ? full[1] : label;
        const ref = ctx.refs.get(normLabel(key));
        if (ref) {
          target = ref;
          end = full ? i + 1 + full[0].length : i + 1;
        }
      }
      if (!target) { text += ']'; i++; continue; }
      push();
      const children = nodes.splice(b.node + 1);
      nodes.pop(); // açan köşeli parantez
      emphasis(children, 0);
      nodes.push({ t: b.image ? 'img' : 'a', href: target.href, title: target.title, children });
      if (!b.image) for (const o of brackets) if (!o.image) o.active = false; // bağlantı içinde bağlantı olmaz
      i = end;
      continue;
    }
    if (c === '<') {
      const rest = src.slice(i);
      let m = /^<([a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s<>]*)>/.exec(rest);
      if (m) { push({ t: 'a', href: m[1], title: '', children: [{ t: 'text', s: m[1] }] }); i += m[0].length; continue; }
      m = /^<([a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)>/.exec(rest);
      if (m) { push({ t: 'a', href: `mailto:${m[1]}`, title: '', children: [{ t: 'text', s: m[1] }] }); i += m[0].length; continue; }
      m = /^(?:<!--[\s\S]*?-->|<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s+[a-zA-Z_:][\w.:-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>)/.exec(rest);
      if (m) { push({ t: 'html', s: m[0] }); i += m[0].length; continue; }
    }
    if (c === '&') {
      const m = /^&(?:#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{1,31});/.exec(src.slice(i));
      if (m) { push({ t: 'html', s: m[0] }); i += m[0].length; continue; }
    }
    if (c === '\n') {
      const hard = / {2,}$/.test(text);
      text = text.replace(/ +$/, '');
      push(hard ? { t: 'br' } : { t: 'text', s: '\n' });
      i++;
      while (src[i] === ' ') i++;
      continue;
    }
    if ((c === 'h' || c === 'w') && !/[\p{L}\p{N}]/u.test(src[i - 1] || '') && !brackets.some((b) => b.active && !b.image)) {
      const m = /^(?:https?:\/\/|www\.)[^\s<]*/.exec(src.slice(i));
      let url = m ? m[0] : '';
      // sondaki noktalama bağlantıya dahil değil; kapanmayan parantez de: (bkz. https://ornek.org)
      for (let prev = ''; prev !== url;) {
        prev = url;
        url = url.replace(/[?!.,:;*_~'"\]]+$/, '');
        if (url.endsWith(')') && (url.match(/\)/g) || []).length > (url.match(/\(/g) || []).length) url = url.slice(0, -1);
      }
      if (/^(?:https?:\/\/|www\.)[^\s]/.test(url)) {
        push({ t: 'a', href: url.startsWith('www.') ? `https://${url}` : url, title: '', children: [{ t: 'text', s: url }] });
        i += url.length;
        continue;
      }
    }
    text += c;
    i++;
  }
  push();
  emphasis(nodes, 0);
  return nodes;
}

/** CommonMark "process emphasis": kapatıcıları soldan sağa, açıcıyı geriye doğru arar. */
function emphasis(nodes, bottom) {
  for (let ci = bottom; ci < nodes.length; ci++) {
    const closer = nodes[ci];
    if (closer.t !== 'delim' || !closer.close) continue;
    let oi = -1;
    for (let k = ci - 1; k >= bottom; k--) {
      const o = nodes[k];
      if (o.t !== 'delim' || o.ch !== closer.ch || !o.open) continue;
      if (closer.ch === '~') { if (o.n === closer.n) { oi = k; break; } continue; }
      if ((o.close || closer.open) && (o.orig + closer.orig) % 3 === 0 && !(o.orig % 3 === 0 && closer.orig % 3 === 0)) continue;
      oi = k;
      break;
    }
    if (oi < 0) continue;
    const opener = nodes[oi];
    const use = closer.ch === '~' ? closer.n : opener.n >= 2 && closer.n >= 2 ? 2 : 1;
    const children = nodes.slice(oi + 1, ci);
    const kind = closer.ch === '~' ? 's' : use === 2 ? 'strong' : 'em';
    opener.n -= use;
    closer.n -= use;
    const wrapped = { t: kind, children };
    const replace = [];
    if (opener.n) replace.push(opener);
    replace.push(wrapped);
    if (closer.n) replace.push(closer);
    nodes.splice(oi, ci - oi + 1, ...replace);
    // Döngü bir artıracak: kapatıcı arta kaldıysa (sarılanın hemen sağında) yeniden denenir, yoksa sonraki düğüm.
    ci = oi + replace.indexOf(wrapped);
  }
}

function plain(nodes) {
  return nodes.map((n) => (n.t === 'text' ? n.s : n.t === 'code' ? n.s : n.t === 'delim' ? n.ch.repeat(n.n) : n.children ? plain(n.children) : '')).join('');
}

function renderInline(nodes, ctx) {
  let out = '';
  for (const n of nodes) {
    switch (n.t) {
      case 'text': out += escText(n.s); break;
      case 'delim': out += escText(n.ch.repeat(n.n)); break;
      case 'html': out += n.s; break;
      case 'code': out += `<code>${escText(n.s)}</code>`; break;
      case 'br': out += '<br>'; break;
      case 'em': case 'strong': case 's': out += `<${n.t}>${renderInline(n.children, ctx)}</${n.t}>`; break;
      case 'a': {
        const title = n.title ? ` title="${esc(n.title)}"` : '';
        out += `<a href="${esc(n.href.replace(/ /g, '%20'))}"${title}>${renderInline(n.children, ctx)}</a>`;
        break;
      }
      case 'img': {
        const alt = plain(n.children);
        if (/^(https?:|data:image\/)/i.test(n.href)) {
          out += `<img src="${esc(n.href.replace(/ /g, '%20'))}" alt="${esc(alt)}"${n.title ? ` title="${esc(n.title)}"` : ''}>`;
        } else {
          ctx.note('göreli görsel yolu (yerine adı yazıldı)');
          out += escText(`[${alt || n.href}]`);
        }
        break;
      }
      default: break;
    }
  }
  return out;
}

const inline = (s, ctx) => renderInline(tokenize(s.replace(/[ \t]+$/, ''), ctx), ctx);

// ---------- Yazım ----------

function render(blocks, ctx, tight = false) {
  return blocks.map((b) => {
    switch (b.t) {
      case 'p': return tight ? inline(b.text, ctx) : `<p>${inline(b.text, ctx)}</p>`;
      case 'h': {
        if (b.level > 4) ctx.note('5. ve 6. düzey başlık (4. düzey oldu)');
        const l = Math.min(4, b.level);
        return `<h${l}>${inline(b.text, ctx)}</h${l}>`;
      }
      case 'code': return `<pre><code data-lang="${esc(b.lang || 'kod')}">${escText(b.text)}</code></pre>`;
      case 'hr': return '<hr>';
      case 'quote': return `<blockquote>${render(b.children, ctx) || '<p><br></p>'}</blockquote>`;
      case 'html': return b.html;
      case 'list': {
        const tagName = b.ordered ? 'ol' : 'ul';
        const start = b.ordered && b.start !== 1 ? ` start="${b.start}"` : '';
        if (start) ctx.note('listenin başlangıç numarası');
        const items = b.items.map((kids) => {
          const first = kids[0];
          if (first?.t === 'p') {
            const m = /^\[([ xX])\][ \t]+/.exec(first.text);
            if (m) {
              ctx.note('görev kutusu (☐/☑ işaretine döndü)');
              kids = [{ ...first, text: `${m[1] === ' ' ? '☐' : '☑'} ${first.text.slice(m[0].length)}` }, ...kids.slice(1)];
            }
          }
          return `<li>${render(kids, ctx, !b.loose)}</li>`;
        });
        return `<${tagName}${start}>${items.join('')}</${tagName}>`;
      }
      case 'table': {
        const cell = (tagName, s, k) => `<${tagName}${b.align[k] ? ` style="text-align: ${b.align[k]}"` : ''}>${inline(s, ctx)}</${tagName}>`;
        const head = b.head ? `<thead><tr>${b.head.map((s, k) => cell('th', s, k)).join('')}</tr></thead>` : '';
        const body = b.rows.length ? `<tbody>${b.rows.map((r) => `<tr>${r.map((s, k) => cell('td', s, k)).join('')}</tr>`).join('')}</tbody>` : '';
        return `<table>${head}${body}</table>`;
      }
      default: return '';
    }
  }).join('');
}

/**
 * Markdown metnini editör HTML'ine çevirir.
 * Başta YAML ön bilgisi (`---` … `---`) varsa `title:` alanı; yoksa belge 1. düzey başlıkla başlıyorsa o
 * başlık belge adı olur ve gövdeden çıkar (Defter'in Markdown çıktısı adı böyle yazar).
 * @returns {{html: string, title: string, notes: Map<string, number>}}
 */
export function fromMarkdown(source) {
  const notes = new Map();
  const ctx = { refs: new Map(), note: (k) => notes.set(k, (notes.get(k) || 0) + 1) };
  let text = String(source).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\u0000/g, '\uFFFD');
  let title = '';
  // Ön bilgi: ilk satır "---", hemen ardından "anahtar: değer" ve kapanışa kadar YAML'a benzeyen satırlar.
  // Belgenin başındaki yatay çizgi ("---" ve boş satır) ön bilgi sanılmaz.
  const fm = /^---\n([A-Za-z_][\w-]*:(?:[ \t].*)?\n(?:(?:[A-Za-z_][\w-]*:(?:[ \t].*)?|[ \t]+\S.*|-[ \t].*|#.*|[ \t]*)\n)*?)(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(text);
  if (fm) {
    const t = /^title:[ \t]*(.+)$/m.exec(fm[1]);
    if (t) {
      const v = t[1].trim();
      if (/^".*"$/.test(v)) {
        try { title = JSON.parse(v); } catch { title = v.slice(1, -1); }
      } else title = v.replace(/^'(.*)'$/, (_, x) => x.replace(/''/g, "'"));
    }
    text = text.slice(fm[0].length);
  }
  const lines = text.replace(/\n$/, '').split('\n').map(untab);
  let blocks = parseBlocks(lines, ctx);
  if (!title && blocks[0]?.t === 'h' && blocks[0].level === 1) {
    title = plain(tokenize(blocks[0].text, ctx)).trim();
    blocks = blocks.slice(1);
  }
  return { html: render(blocks, ctx), title, notes };
}
