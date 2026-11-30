// Bul-değiştir: aranan metinden güvenli bir düzenli ifade kurar ve metin düğümlerinde eşleşmeleri bulur.
// HTML'e değil metin düğümlerine dokunulur; böylece etiketler ve öznitelikler hiç değişmez.

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Arama kalıbı. `regex` seçilmezse aranan metin olduğu gibi aranır. Geçersiz ifadede null döner. */
export function buildPattern(query, { caseSensitive = false, wholeWord = false, regex = false } = {}) {
  if (!query) return null;
  let source = regex ? query : escapeRegExp(query);
  if (wholeWord) source = `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`;
  try {
    const re = new RegExp(source, `gu${caseSensitive ? '' : 'i'}`);
    return re.test('') ? null : re; // boş metinle eşleşen kalıp sonsuz döngü yapar
  } catch {
    return null;
  }
}

/** Bir metindeki eşleşmeler: [{ start, end }]. */
export function matchesIn(text, pattern) {
  const out = [];
  if (!pattern) return out;
  pattern.lastIndex = 0;
  for (const m of text.matchAll(pattern)) out.push({ start: m.index, end: m.index + m[0].length });
  return out;
}

/** Kökün altındaki metin düğümleri (yalnız tarayıcıda). */
export function textNodes(root) {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
  return nodes;
}
