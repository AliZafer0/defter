// HTML temizleyici: yapıştırılan, içe aktarılan ya da depodan okunan HTML yalnız izinli etiket,
// öznitelik ve stillerle editöre girer. Betik, olay öznitelikleri ve tehlikeli bağlantılar atılır.

const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'MATH', 'LINK', 'META', 'BASE', 'FORM', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'HEAD', 'TITLE']);

const ALLOWED = {
  P: [], BR: [], HR: [], DIV: [], SPAN: ['class'],
  H1: [], H2: [], H3: [], H4: [],
  STRONG: [], B: [], EM: [], I: [], U: [], S: [], STRIKE: [], SUB: [], SUP: [], MARK: [], KBD: [],
  UL: [], OL: [], LI: [], BLOCKQUOTE: [],
  PRE: [], CODE: ['data-lang'],
  A: ['href', 'title'],
  IMG: ['src', 'alt', 'class'],
  TABLE: [], THEAD: [], TBODY: [], TR: [], TH: ['colspan', 'rowspan'], TD: ['colspan', 'rowspan'],
  FONT: [],
};

const STYLES = new Set(['color', 'background-color', 'font-size', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'text-align', 'width']);
const CLASSES = /^(tok-[ckns]|img-(left|center|right))$/;
const SAFE_URL = /^(https?:|mailto:|#)/i;
// Kod bloğunun dili Markdown'a çit bilgisi olarak yazılır: ters tırnak ya da satır sonu çiti kırar.
const LANG = /^[\w+#.-]{1,32}$/;
// gorsel:<sha256> depodaki görsel (images.js), blob: editörde gösterilen hali (yalnız aynı köken açabilir).
const SAFE_IMG = /^(data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$|https?:|gorsel:[0-9a-f]{64}$|blob:)/i;

function cleanStyle(value) {
  const out = [];
  for (const decl of String(value).split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim().toLowerCase();
    const val = decl.slice(i + 1).trim();
    if (STYLES.has(prop) && /^[#\w\s.,%()-]+$/.test(val) && !/url\(|expression/i.test(val)) out.push(`${prop}: ${val}`);
  }
  return out.join('; ');
}

function cleanNode(node) {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === Node.TEXT_NODE) continue;
    if (child.nodeType !== Node.ELEMENT_NODE) {
      child.remove(); // yorumlar vb.
      continue;
    }
    const tag = child.tagName.toUpperCase();
    if (DROP.has(tag)) {
      child.remove();
      continue;
    }
    cleanNode(child);
    const allowed = ALLOWED[tag];
    if (!allowed) {
      child.replaceWith(...child.childNodes); // bilinmeyen etiketi aç, içeriğini koru
      continue;
    }
    for (const attr of [...child.attributes]) {
      const name = attr.name.toLowerCase();
      let keep = allowed.includes(name);
      if (name === 'style') {
        const style = cleanStyle(attr.value);
        if (style) child.setAttribute('style', style);
        else child.removeAttribute('style');
        continue;
      }
      if (keep && name === 'href') keep = SAFE_URL.test(attr.value.trim());
      if (keep && name === 'src') keep = SAFE_IMG.test(attr.value.trim());
      if (keep && name === 'data-lang') keep = LANG.test(attr.value);
      if (keep && name === 'class') {
        const cls = attr.value.split(/\s+/).filter((c) => CLASSES.test(c)).join(' ');
        if (cls) child.setAttribute('class', cls);
        else child.removeAttribute('class');
        continue;
      }
      if (!keep) child.removeAttribute(attr.name);
    }
    if (tag === 'A') {
      child.setAttribute('rel', 'noopener noreferrer');
      child.setAttribute('target', '_blank');
    }
    if (tag === 'IMG' && !child.getAttribute('src')) child.remove();
  }
}

/** Temizlenmiş HTML metni döndürür. */
export function sanitize(html) {
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html');
  cleanNode(doc.body);
  return doc.body.innerHTML;
}
