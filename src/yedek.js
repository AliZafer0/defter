// Bütün belgelerin tek dosyada yedeği: belgeler, sürüm geçmişleri ve görseller.
//
// Dosya UTF-8 JSON'dur ve tek başına yeter (görseller içine gömülür):
//   {
//     "bicim": "defter-yedek", "surum": 1, "olusturma": "2026-12-24T09:30:00.000Z",
//     "etkin": "<açık belgenin kimliği>",
//     "belgeler": [{ "id", "title", "html", "created", "updated", "history": [...] }],
//     "gorseller": { "<sha256>": "data:image/png;base64,…" },
//     "eksik": ["<sha256>"],            // belgede anılan ama depoda bulunamayan görseller
//     "ozet": { "belge": 3, "surum": 41, "gorsel": 5 }
//   }
// Belge ve sürüm alanları depodakiyle aynı biçimdedir (documents.js, history.js); HTML'deki görseller
// "gorsel:<sha256>" olarak kalır, karşılığı "gorseller" tablosundadır. Aynı görsel kaç belgede geçerse
// geçsin bir kez yazılır.
//
// Saf JavaScript; Node'da sınanır.

import { blobToDataUrl, dataUrlToBlob, mapSources, referencedIds, REF } from './images.js';
import { cleanTitle } from './documents.js';
import { SURUM_KIMLIGI } from './history.js';

export const BICIM = 'defter-yedek';
export const SURUM = 1;

/**
 * @param {object} library documents.js kitaplığı
 * @param {{ blob: (id: string) => Promise<Blob | null> }} images images.js görsel deposu
 * @param {{ now?: () => number, current?: { id: string, title: string, html: string } }} [opts]
 *   current: editördeki belgenin o anki hali (depodaki kayıt geride kalmış olabilir)
 * @returns {Promise<object>} yedek nesnesi
 */
export async function createBackup(library, images, opts = {}) {
  const now = opts.now ?? Date.now;
  const current = opts.current ?? null;
  const belgeler = [];
  const ids = new Set();
  let surum = 0;
  for (const meta of library.docs) {
    const { doc, history } = await library.load(meta.id);
    const live = current && current.id === meta.id ? current : null;
    const html = live ? live.html : typeof doc?.html === 'string' ? doc.html : '';
    const title = live ? live.title : (doc?.title ?? meta.title ?? '');
    for (const id of referencedIds(html)) ids.add(id);
    for (const s of history) if (typeof s?.html === 'string') for (const id of referencedIds(s.html)) ids.add(id);
    surum += history.length;
    belgeler.push({ id: meta.id, title, html, created: meta.created, updated: meta.updated, history });
  }
  const gorseller = {};
  const eksik = [];
  for (const id of [...ids].sort()) {
    const blob = await images.blob(id);
    if (blob) gorseller[id] = await blobToDataUrl(blob);
    else eksik.push(id);
  }
  return {
    bicim: BICIM,
    surum: SURUM,
    olusturma: new Date(now()).toISOString(),
    etkin: library.active,
    belgeler,
    gorseller,
    eksik,
    ozet: { belge: belgeler.length, surum, gorsel: Object.keys(gorseller).length },
  };
}

/** Dosya içeriği. Belgeler arası satır sonu, dosya bir metin düzenleyicide de göz atılabilsin diye. */
export function backupText(backup) {
  const { belgeler, gorseller, ...head } = backup;
  const lines = [];
  lines.push('{');
  for (const [k, v] of Object.entries(head)) lines.push(`${JSON.stringify(k)}:${JSON.stringify(v)},`);
  lines.push('"belgeler":[');
  belgeler.forEach((d, i) => lines.push(JSON.stringify(d) + (i < belgeler.length - 1 ? ',' : '')));
  lines.push('],');
  lines.push('"gorseller":{');
  const g = Object.entries(gorseller);
  g.forEach(([k, v], i) => lines.push(`${JSON.stringify(k)}:${JSON.stringify(v)}${i < g.length - 1 ? ',' : ''}`));
  lines.push('}');
  lines.push('}');
  return lines.join('\n') + '\n';
}

/** "defter-yedek-2026-12-24.json" (yerel tarih). */
export function backupName(at = Date.now()) {
  const d = new Date(at);
  const p = (n) => String(n).padStart(2, '0');
  return `defter-yedek-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
}

/** Bayt sayısını okunur yazar (bildirim için). */
export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB`;
}

// ---------- Geri yükleme ----------

const ID = /^[a-z0-9]{6,32}$/;
const SHA = /^[0-9a-f]{64}$/;
const MAX_HTML = 20 * 1024 * 1024;
/**
 * Yedekteki sürüm kimliği: biçime uyuyor ve belgede tekse olduğu gibi kalır (eski yedekler değişmeden döner),
 * yoksa zamandan yeni kimlik üretilir. Kimlik arayüzde öznitelik değeri olarak kullanıldığından biçim dışı
 * (tırnak, açılı ayraç, boşluk…) hiçbir değer içeri alınmaz.
 */
function surumKimligi(s, j, kimlikler) {
  let id = typeof s.id === 'string' && SURUM_KIMLIGI.test(s.id) && !kimlikler.has(s.id) ? s.id : `${s.at.toString(36)}-y${j}`;
  while (kimlikler.has(id)) id += 'y';
  kimlikler.add(id);
  return id;
}
const sayi = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/**
 * Yedek dosyasını okur ve biçimini denetler. Yedek başka bir yerden geldiyse güvenilmez sayılır:
 * HTML geri yüklemede ayrıca süzülür, görseller içerikten yeniden kimlik alır.
 * @returns {{ backup: object | null, error: string | null, warnings: string[] }}
 */
export function readBackup(text) {
  const fail = (error) => ({ backup: null, error, warnings: [] });
  let v;
  try {
    v = JSON.parse(text);
  } catch {
    return fail('Dosya okunamadı: geçerli bir JSON değil.');
  }
  if (!v || typeof v !== 'object' || v.bicim !== BICIM) return fail('Bu bir Defter yedeği değil.');
  if (typeof v.surum !== 'number' || v.surum > SURUM) return fail('Bu yedek Defter\'in daha yeni bir sürümüyle alınmış; önce sayfayı yenile.');
  if (!Array.isArray(v.belgeler)) return fail('Yedekte belge listesi yok.');
  const warnings = [];
  const belgeler = [];
  const ids = new Set();
  v.belgeler.forEach((d, i) => {
    const ok = d && typeof d === 'object' && ID.test(d.id) && typeof d.html === 'string' && d.html.length <= MAX_HTML && !ids.has(d.id);
    if (!ok) return warnings.push(`${i + 1}. belge bozuk, atlandı.`);
    ids.add(d.id);
    const kimlikler = new Set();
    const history = (Array.isArray(d.history) ? d.history : []).filter(
      (s) => s && typeof s === 'object' && typeof s.html === 'string' && s.html.length <= MAX_HTML && sayi(s.at),
    );
    if (Array.isArray(d.history) && history.length !== d.history.length) warnings.push(`“${cleanTitle(String(d.title ?? '')) || 'Adsız belge'}” belgesinin bozuk sürümleri atlandı.`);
    const created = sayi(d.created) ? d.created : sayi(d.updated) ? d.updated : 0;
    belgeler.push({
      id: d.id,
      title: cleanTitle(typeof d.title === 'string' ? d.title : ''),
      html: d.html,
      created,
      updated: sayi(d.updated) ? d.updated : created,
      history: history.map((s, j) => ({
        id: surumKimligi(s, j, kimlikler),
        at: s.at,
        title: cleanTitle(typeof s.title === 'string' ? s.title : ''),
        html: s.html,
        auto: s.auto === true,
        label: typeof s.label === 'string' ? s.label.slice(0, 80) : '',
      })),
    });
  });
  const gorseller = {};
  if (v.gorseller && typeof v.gorseller === 'object') {
    for (const [k, url] of Object.entries(v.gorseller)) {
      if (SHA.test(k) && typeof url === 'string') gorseller[k] = url;
      else warnings.push('Tanınmayan bir görsel atlandı.');
    }
  }
  if (!belgeler.length) return { backup: null, error: 'Yedekte geri yüklenecek belge yok.', warnings };
  const surum = belgeler.reduce((n, d) => n + d.history.length, 0);
  return {
    backup: {
      olusturma: typeof v.olusturma === 'string' ? v.olusturma : null,
      etkin: ids.has(v.etkin) ? v.etkin : null,
      belgeler,
      gorseller,
      ozet: { belge: belgeler.length, surum, gorsel: Object.keys(gorseller).length },
    },
    error: null,
    warnings,
  };
}

/**
 * Yedekteki belgelerden hangileri burada da var? (Aynı kimlik.) Aynı içerikteyse `same`, farklıysa `differs`.
 * @returns {Promise<{ same: string[], differs: string[], fresh: string[] }>}
 */
export async function compareBackup(backup, library) {
  const out = { same: [], differs: [], fresh: [] };
  for (const d of backup.belgeler) {
    if (!library.has(d.id)) out.fresh.push(d.id);
    else {
      const { doc } = await library.load(d.id);
      (doc && doc.html === d.html && (doc.title ?? '') === d.title ? out.same : out.differs).push(d.id);
    }
  }
  return out;
}

/**
 * Yedeği geri yükler.
 *  mode "ekle":     buradaki belgeler kalır. Yedekteki yeni belgeler eklenir; burada da olan ama içeriği farklı
 *                   belge "(yedekten)" ekli adla yeni bir belge olur; aynısı atlanır.
 *  mode "degistir": yedekteki belgeler kimlikleriyle yazılır (varsa üzerine), yedekte olmayan belgeler silinir.
 * Görseller içerikten yeniden kimlik alır; kimlik değişirse HTML'deki anışlar düzeltilir. Bozuk ya da desteklenmeyen
 * görsel yüklenmez, belgede eksik görünür.
 * @param {{ mode: 'ekle'|'degistir', sanitize?: (html: string) => string }} opts
 * @returns {Promise<{ added: number, replaced: number, copied: number, skipped: number, removed: number, images: number, badImages: number, failed: string[], active: string | null }>}
 */
export async function restoreBackup(backup, library, images, opts) {
  const clean = opts.sanitize ?? ((h) => h);
  const report = { added: 0, replaced: 0, copied: 0, skipped: 0, removed: 0, images: 0, badImages: 0, failed: [], active: null };

  // 1. görseller
  const remap = new Map();
  for (const [key, url] of Object.entries(backup.gorseller)) {
    const blob = dataUrlToBlob(url);
    if (!blob) {
      report.badImages++;
      continue;
    }
    const res = await images.put(blob);
    if (!res.ok) {
      report.badImages++;
      continue;
    }
    report.images++;
    if (res.id !== key) remap.set(key, res.id);
  }
  const fix = (html) =>
    clean(
      remap.size
        ? mapSources(html, (src) => {
            const m = REF.exec(src);
            return m && remap.has(m[1]) ? `gorsel:${remap.get(m[1])}` : null;
          })
        : html,
    );

  // 2. belgeler
  const cmp = await compareBackup(backup, library);
  const same = new Set(cmp.same);
  const differs = new Set(cmp.differs);
  const kept = new Set();
  for (const d of backup.belgeler) {
    const doc = { ...d, html: fix(d.html) };
    const history = d.history.map((s) => ({ ...s, html: fix(s.html) }));
    let id = d.id;
    if (opts.mode === 'ekle') {
      if (same.has(d.id)) {
        report.skipped++;
        kept.add(d.id);
        continue;
      }
      if (differs.has(d.id)) {
        id = library.freeId();
        doc.title = cleanTitle(`${d.title || 'Adsız belge'} (yedekten)`);
      }
    }
    const res = await library.put({ ...doc, id }, history);
    if (!res.ok) {
      report.failed.push(d.title || 'Adsız belge');
      continue;
    }
    kept.add(id);
    if (opts.mode === 'degistir' && (same.has(d.id) || differs.has(d.id))) report.replaced++;
    else if (id !== d.id) report.copied++;
    else report.added++;
  }

  // 3. değiştir: yedekte olmayanlar silinir (yalnız yedek yazılabildiyse)
  if (opts.mode === 'degistir' && !report.failed.length) {
    for (const meta of library.docs) {
      if (kept.has(meta.id)) continue;
      await library.remove(meta.id);
      report.removed++;
    }
  }

  report.active = opts.mode === 'degistir' && backup.etkin && library.has(backup.etkin) ? backup.etkin : null;
  return report;
}
