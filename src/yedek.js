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

import { blobToDataUrl, referencedIds } from './images.js';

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
