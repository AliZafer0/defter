// Odak (yazma) modu için saf işlevler: DOM'u okumaz, değiştirmez.

/** Varsayılan tercihler: paragraf vurgusu ve daktilo kaydırma açık. */
export const ODAK_VARSAYILAN = Object.freeze({ soluk: true, daktilo: true });

/** İmleç satırının ekranda durmasını istediğimiz yer (yukarıdan oran). */
export const DAKTILO_ORANI = 0.42;
/** Bu kadar (ekran yüksekliği oranı) sapmaya kadar kaydırma yapılmaz: her harfte titremesin. */
export const OLU_BOLGE = 0.07;

/** Saklanan tercihleri okur; bozuk ya da eksikse varsayılanla tamamlar. */
export function tercihOku(json) {
  let v = {};
  try {
    v = JSON.parse(json ?? '{}');
  } catch {
    v = {};
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) v = {};
  return {
    soluk: typeof v.soluk === 'boolean' ? v.soluk : ODAK_VARSAYILAN.soluk,
    daktilo: typeof v.daktilo === 'boolean' ? v.daktilo : ODAK_VARSAYILAN.daktilo,
  };
}

/**
 * Daktilo kaydırması: imleç satırının üstü `imlecUst` (görünür alana göre piksel), ekran yüksekliği `ekran`.
 * Kaydırılacak miktarı (piksel, artı aşağı) döner; ölü bölgedeyse 0.
 */
export function daktiloKaydir(imlecUst, ekran, oran = DAKTILO_ORANI, olu = OLU_BOLGE) {
  if (!Number.isFinite(imlecUst) || !(ekran > 0)) return 0;
  const fark = imlecUst - ekran * oran;
  return Math.abs(fark) <= ekran * olu ? 0 : Math.round(fark);
}

/**
 * İmlecin bulunduğu üst düzey bloğun sırası (editörün doğrudan çocukları arasında, 0'dan).
 * `ust(n)` bir düğümün ebeveynini, `cocuklar` editörün çocuk listesini verir; böylece DOM'suz test edilebilir.
 */
export function blokSirasi(dugum, editor, ust = (n) => n.parentNode, cocuklar = editor.children) {
  let n = dugum;
  while (n && ust(n) !== editor) {
    if (n === editor) return -1;
    n = ust(n);
  }
  if (!n) return -1;
  return Array.prototype.indexOf.call(cocuklar, n);
}

/**
 * Soluklaştırma kuralı: etkin bloğun dışındaki bütün üst düzey bloklar soluk.
 * Belgeye sınıf ya da öznitelik eklenmez (yanlışlıkla kaydedilmesin); yalnız bir stil kuralı yazılır.
 */
export function solukKurali(sira, secici = '#sayfa') {
  if (!Number.isInteger(sira) || sira < 0) return '';
  return `body.odak.odak-soluk ${secici} > :not(:nth-child(${sira + 1})) { opacity: var(--odak-soluk, 0.3); }`;
}
