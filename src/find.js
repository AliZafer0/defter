// Bul-değiştir: aranan metinden güvenli bir düzenli ifade kurar ve eşleşmeleri bulur.
// HTML'e değil metin düğümlerine dokunulur; böylece etiketler ve öznitelikler hiç değişmez.
//
// Biçim sınırları aramayı bölmez: "ka<b>lem</b>" içinde "kalem" bulunur. Bir paragrafın (ya da başlık, liste
// maddesi, tablo hücresi…) metin düğümleri "koşu" denen tek bir metne birleştirilir, eşleşme bu metinde aranır
// ve düğümlere geri bölünür. Blok sınırı, satır sonu (<br>) ve görsel koşuyu keser: eşleşme onları aşmaz.

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Türkçe büyük/küçük harf katlaması, uzunluğu koruyarak: I → ı, İ → i, öteki harfler küçük harfe.
 * Uzunluğu değişecek karakter (birkaç özel durum) olduğu gibi kalır; böylece konumlar özgün metinle aynıdır.
 */
export function foldTr(s) {
  // Hızlı yol: metni bir kerede katla. Türkçe yerelde küçültme karakter başına uzunluğu korur; uzunluk yine de
  // değiştiyse (ör. "I" + birleşen nokta) ya da bağlama duyarlı kural varsa (sözcük sonundaki Σ → ς) karakter
  // karakter yola düşülür. Sonuç ikisinde de aynıdır; 100 bin sözcükte arama 250 ms'den birkaç milisaniyeye iner.
  const l = s.toLocaleLowerCase('tr');
  if (l.length === s.length && !s.includes('Σ')) return l;
  return foldTrYavas(s);
}

/** Karakter karakter katlama (başvuru). Uzunluğu değişecek karakter olduğu gibi kalır. */
export function foldTrYavas(s) {
  let out = '';
  for (const c of s) {
    const l = c.toLocaleLowerCase('tr');
    out += l.length === c.length ? l : c;
  }
  return out;
}

// ---------- Düzenli ifade güvenliği (ReDoS) ----------
//
// Kullanıcının yazdığı ifade editörün ana iş parçacığında çalışır; "(a+)+$" gibi iç içe yineleyiciler geri izlemeyi
// üstel büyütür ve sekmeyi dondurur. Arama başlamadan ifade taranır, bu kalıplar çalıştırılmadan reddedilir:
//  - sınırsız yineleyicinin (*, +, {n,}) uygulandığı grup içinde yineleyici ya da seçenek (|) varsa: (a+)+, (a|aa)*
//  - aynı kapsamda dört ya da daha çok sınırsız yineleyici art arda: .*.*.*.*x (polinom patlama)
//  - çok uzun ifade (IFADE_SINIRI karakter)
// Sınırlı yineleyici (?, {0,3}) ve karakter sınıfı ([ab]+) serbesttir; çoğu gerçek arama etkilenmez.

export const IFADE_SINIRI = 300;

/**
 * İfadenin çalıştırılması güvenli mi? Güvensizse nedenini döndürür, güvenliyse null.
 * @param {string} source
 * @returns {string | null}
 */
export function ifadeRiski(source) {
  if (source.length > IFADE_SINIRI) return `İfade çok uzun (en çok ${IFADE_SINIRI} karakter).`;
  // her grup: içinde yineleyici var mı, seçenek var mı, sınırsız yineleyici sayısı
  const yigin = [{ yineleyici: false, secenek: false, sinirsiz: 0 }];
  let sonAtom = null; // son okunan atom: { grup?: {...} }
  let i = 0;
  const ust = () => yigin[yigin.length - 1];
  while (i < source.length) {
    const c = source[i];
    if (c === '\\') {
      i += source[i + 1] === 'p' || source[i + 1] === 'P' ? source.indexOf('}', i) + 1 || source.length : 2;
      sonAtom = {};
      continue;
    }
    if (c === '[') {
      i++;
      if (source[i] === '^') i++;
      if (source[i] === ']') i++;
      while (i < source.length && source[i] !== ']') i += source[i] === '\\' ? 2 : 1;
      i++;
      sonAtom = {};
      continue;
    }
    if (c === '(') {
      yigin.push({ yineleyici: false, secenek: false, sinirsiz: 0 });
      i++;
      if (source[i] === '?') {
        // (?: (?= (?! (?<= (?<! (?<ad>
        i++;
        if (source[i] === '<' && source[i + 1] !== '=' && source[i + 1] !== '!') i = source.indexOf('>', i) + 1 || source.length;
        else i++;
      }
      sonAtom = null;
      continue;
    }
    if (c === ')') {
      const g = yigin.length > 1 ? yigin.pop() : ust();
      ust().yineleyici ||= g.yineleyici;
      ust().secenek ||= g.secenek;
      sonAtom = { grup: g };
      i++;
      continue;
    }
    if (c === '|') {
      ust().secenek = true;
      ust().sinirsiz = 0;
      sonAtom = null;
      i++;
      continue;
    }
    let sinirsiz = null;
    let uzunluk = 1;
    if (c === '*' || c === '+') sinirsiz = true;
    else if (c === '?') sinirsiz = false;
    else if (c === '{') {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(source.slice(i));
      if (m) {
        sinirsiz = m[2] !== undefined && (m[3] === '' || Number(m[3]) > 100);
        uzunluk = m[0].length;
      }
    }
    if (sinirsiz === null) {
      sonAtom = {};
      i++;
      continue;
    }
    const niceleyici = source.slice(i, i + uzunluk);
    i += uzunluk;
    if (source[i] === '?') i++; // tembel
    const g = sonAtom?.grup;
    // {12} gibi sayılı yineleme de içi yineleyicili grubu katlar: (.*a){12} polinom derecesini 12 yapar
    const birdenFazla = sinirsiz || (c === '{' && !/^\{[01](,[01]?)?\}$/.test(niceleyici));
    if (birdenFazla && g && (g.yineleyici || (sinirsiz && g.secenek))) {
      return 'İfade iç içe yineleyici içeriyor ( (a+)+ ya da (a|b)* gibi); çok yavaş çalışabileceği için aranmadı.';
    }
    ust().yineleyici = true;
    if (sinirsiz && ++ust().sinirsiz >= 4) return 'İfadede art arda çok fazla sınırsız yineleyici var; çok yavaş çalışabileceği için aranmadı.';
    sonAtom = null;
  }
  return null;
}

/**
 * Arama kalıbı. `regex` seçilmezse aranan metin olduğu gibi aranır. Geçersiz ifadede null döner.
 * Büyük/küçük harfe duyarsız aramada metin de kalıp da Türkçe kurallarla katlanır (kalıbın `katla` özelliği):
 * "istanbul" "İstanbul"u, "ırmak" "IRMAK"ı bulur.
 */
export function buildPattern(query, { caseSensitive = false, wholeWord = false, regex = false } = {}) {
  if (!query) return null;
  let source = regex ? query : escapeRegExp(caseSensitive ? query : foldTr(query));
  if (regex && ifadeRiski(source)) return null;
  if (wholeWord) source = `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`;
  try {
    // düzenli ifadenin kendisi katlanamaz (\W, \S gibi kaçışlar bozulur); onun yerine i bayrağı
    // d: grupların konumu (katlanmış metinde bulunup özgün metinden okunur)
    const re = new RegExp(source, `gud${!caseSensitive && regex ? 'i' : ''}`);
    if (re.test('')) return null; // boş metinle eşleşen kalıp sonsuz döngü yapar
    re.katla = !caseSensitive;
    return re;
  } catch {
    return null;
  }
}

/** Bir metindeki eşleşmeler: [{ start, end, groups }]. groups: düzenli ifade grupları (değiştirmede $1 için). */
export function matchesIn(text, pattern) {
  const out = [];
  if (!pattern) return out;
  pattern.lastIndex = 0;
  const hedef = pattern.katla ? foldTr(text) : text;
  for (const m of hedef.matchAll(pattern)) {
    const start = m.index, end = m.index + m[0].length;
    // gruplar katlanmış metinden değil özgün metinden alınır (uzunluk aynı olduğundan konumlar tutar)
    const oku = (ix) => (ix ? text.slice(ix[0], ix[1]) : undefined);
    const groups = m.indices.slice(1).map(oku);
    const named = m.indices.groups ? Object.fromEntries(Object.entries(m.indices.groups).map(([k, ix]) => [k, oku(ix)])) : undefined;
    out.push({ start, end, text: text.slice(start, end), groups, named });
  }
  return out;
}

/**
 * Değiştirme metni. Düzenli ifade kipinde $& (eşleşme), $1–$99 (gruplar), $<ad> (adlı grup) ve $$ açılır;
 * düz kipte metin olduğu gibi kullanılır.
 */
export function expandReplacement(replacement, match, regex) {
  if (!regex) return replacement;
  return replacement.replace(/\$(\$|&|\d{1,2}|<[^>]*>)/g, (all, k) => {
    if (k === '$') return '$';
    if (k === '&') return match.text;
    if (k[0] === '<') return match.named?.[k.slice(1, -1)] ?? '';
    const n = Number(k);
    if (n >= 1 && n <= match.groups.length) return match.groups[n - 1] ?? '';
    return all;
  });
}

// ---------- Koşular: biçim sınırlarını aşan arama ----------

const BLOK = new Set([
  'P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'UL', 'OL', 'BLOCKQUOTE', 'PRE', 'TABLE', 'THEAD', 'TBODY',
  'TFOOT', 'TR', 'TD', 'TH', 'FIGURE', 'FIGCAPTION', 'HR', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'DL', 'DT', 'DD',
]);
const KESER = new Set(['BR', 'IMG', 'HR']);

/**
 * Kökün altındaki koşular: her biri art arda gelen metin düğümleri dizisi. Blok öğesi, <br> ve görsel koşuyu keser.
 * Tarayıcı DOM'unda da test DOM'unda da çalışır (yalnız nodeType, nodeName, childNodes kullanılır).
 */
export function textRuns(root) {
  const runs = [];
  let cur = [];
  const kapat = () => {
    if (cur.length) runs.push(cur);
    cur = [];
  };
  const gez = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) {
        if (c.data) cur.push(c);
      } else if (c.nodeType === 1) {
        const ad = c.nodeName.toUpperCase();
        const blok = BLOK.has(ad);
        if (blok || KESER.has(ad)) kapat();
        if (!KESER.has(ad)) gez(c);
        if (blok) kapat();
      }
    }
  };
  gez(root);
  kapat();
  return runs;
}

/** Parçaların (metin düğümü içerikleri) birleşimi ve her parçanın başladığı yer. */
export function joinParts(parts) {
  let text = '';
  const starts = [];
  for (const p of parts) {
    starts.push(text.length);
    text += p;
  }
  return { text, starts };
}

/**
 * Birleşik metindeki [start, end) aralığının parçalara düşen bölümleri: [{ i, start, end }] (parça içi konumlar).
 * Bir parçanın tam sonunda başlayan aralık bir sonraki parçadan başlar; boş bölüm üretilmez.
 */
export function splitRange(parts, starts, start, end) {
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const a = starts[i], b = a + parts[i].length;
    const s = Math.max(start, a), e = Math.min(end, b);
    if (e > s) out.push({ i, start: s - a, end: e - a });
  }
  return out;
}

/**
 * Bir koşunun parçalarına değiştirmeleri uygular ve yeni parça metinlerini döner.
 * Her eşleşmenin yeni metni, eşleşmenin düştüğü ilk parçaya (dolayısıyla onun biçimine) yazılır; eşleşmenin
 * öteki parçalardaki bölümü silinir. Eşleşmeler örtüşmemeli ve sıralı olmalı (matchAll çıktısı böyledir).
 * @param {string[]} parts
 * @param {{start:number,end:number,yeni:string}[]} edits
 */
export function applyEdits(parts, edits) {
  const { starts } = joinParts(parts);
  const yeni = parts.slice();
  // sondan başa: öndeki değişiklik arkadakilerin konumunu kaydırmasın
  for (let k = edits.length - 1; k >= 0; k--) {
    const { start, end, yeni: metin } = edits[k];
    const dilimler = splitRange(parts, starts, start, end);
    if (!dilimler.length) continue;
    for (let d = dilimler.length - 1; d >= 0; d--) {
      const { i, start: s, end: e } = dilimler[d];
      yeni[i] = yeni[i].slice(0, s) + (d === 0 ? metin : '') + yeni[i].slice(e);
    }
  }
  return yeni;
}

/** Bir koşudaki eşleşmeler, düğümlere bölünmüş olarak: [{ parts: [{ node, start, end }], match }]. */
export function runMatches(run, pattern) {
  const parts = run.map((n) => n.data);
  const { text, starts } = joinParts(parts);
  return matchesIn(text, pattern).map((m) => ({
    match: m,
    parts: splitRange(parts, starts, m.start, m.end).map(({ i, start, end }) => ({ node: run[i], start, end })),
  }));
}

/** Eski ad: kökün altındaki metin düğümleri (yalnız tarayıcıda). */
export function textNodes(root) {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
  return nodes;
}
