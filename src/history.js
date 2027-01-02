// Sürüm geçmişi: belgenin anlık görüntüleri. Saf işlevler; depolama main.js'te.

export const MAX_SNAPSHOTS = 30;
export const AUTO_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Yeni bir anlık görüntü ekler ve yeni listeyi döndürür (en yeni başta).
 * - İçerik son görüntüyle aynıysa eklenmez.
 * - `auto` görüntüler, son görüntüden `AUTO_INTERVAL_MS` geçmeden eklenmez.
 * - En çok `MAX_SNAPSHOTS` görüntü tutulur; taşan en eski görüntüler atılır.
 */
export function addSnapshot(list, { title, html, at = Date.now(), auto = false, label = '' }, max = MAX_SNAPSHOTS) {
  const last = list[0];
  if (last && last.html === html && last.title === title) return list;
  if (auto && last && at - last.at < AUTO_INTERVAL_MS) return list;
  const snap = { id: `${at.toString(36)}-${Math.random().toString(36).slice(2, 6)}`, at, title, html, auto, label };
  return [snap, ...list].slice(0, max);
}

/**
 * Sürüm kimliği biçimi. Kimlik yalnız bu karakterlerden oluşur; dışarıdan gelen (yedek dosyası, eski depo)
 * kimlik buna uymuyorsa yenisi verilir. Arayüz kimliği yine de HTML'e değil DOM özelliğine yazar.
 */
export const SURUM_KIMLIGI = /^[A-Za-z0-9_-]{1,40}$/;

export const removeSnapshot = (list, id) => list.filter((s) => s.id !== id);

/** HTML'den kabaca sözcük ve karakter sayısı (etiketler sayılmaz). */
export function stats(text) {
  const t = text.replace(/\s+/g, ' ').trim();
  return { words: t ? t.split(' ').length : 0, chars: text.replace(/\s/g, '').length };
}

export function formatTime(at, now = Date.now()) {
  const d = new Date(at);
  const hm = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const sameDay = new Date(now).toDateString() === d.toDateString();
  return sameDay ? hm : `${d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} ${hm}`;
}
