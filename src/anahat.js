// Belge ana hattı: başlıklardan ağaç, etkin başlık ve bölüm taşıma. DOM'a dokunmaz;
// main.js editörün üst düzey bloklarını { seviye, metin } listesine çevirip buraya verir.

/** Ana hatta giren başlık düzeyleri (temizleyici h1–h4'e izin verir). */
export const SEVIYELER = 4;

/** Başlık metni: boşluklar tek boşluğa iner; boşsa ''. */
export function baslikMetni(s) {
  return String(s ?? '').replace(/[\s\u00a0\u200b]+/g, ' ').trim();
}

/**
 * Başlık listesinden ana hat. Atlanan düzeyler sıkıştırılır: h1'in hemen altındaki h3 bir kademe içeri girer,
 * iki değil. Belge h2 ile başlarsa o h2'ler en dıştadır.
 *
 * @param {{seviye: number, metin: string}[]} basliklar belge sırasıyla
 * @returns {{i: number, seviye: number, derinlik: number, numara: string, metin: string, ust: number, cocuk: boolean}[]}
 */
export function anaHat(basliklar) {
  const hat = [];
  const yigin = []; // açık atalar: hat dizinleri
  const sayac = [];
  basliklar.forEach((b, i) => {
    const seviye = Math.min(SEVIYELER, Math.max(1, Math.trunc(b.seviye) || 1));
    while (yigin.length && hat[yigin.at(-1)].seviye >= seviye) yigin.pop();
    const derinlik = yigin.length;
    const ust = yigin.length ? yigin.at(-1) : -1;
    sayac.length = derinlik + 1;
    sayac[derinlik] = (sayac[derinlik] || 0) + 1;
    if (ust >= 0) hat[ust].cocuk = true;
    hat.push({ i, seviye, derinlik, numara: sayac.join('.'), metin: baslikMetni(b.metin), ust, cocuk: false });
    yigin.push(hat.length - 1);
  });
  return hat;
}

/**
 * Kapalı (katlanmış) başlıkların altını gizler.
 * @param {ReturnType<typeof anaHat>} hat
 * @param {Set<number>} kapali katlanmış başlıkların hat dizinleri
 */
export function gorunur(hat, kapali) {
  const gizli = new Array(hat.length).fill(false);
  for (let k = 0; k < hat.length; k++) {
    const u = hat[k].ust;
    gizli[k] = u >= 0 && (gizli[u] || kapali.has(u));
  }
  return hat.filter((_, k) => !gizli[k]);
}

/**
 * Etkin başlık: üst kenarı okuma çizgisini geçmiş son başlık. Çizgiyi henüz hiçbiri geçmediyse ilk başlık
 * (belgenin başındaki giriş paragrafı da ilk bölüme sayılır); başlık yoksa -1.
 *
 * @param {number[]} ustler başlıkların ekrandaki üst kenarları, belge sırasıyla (artan)
 * @param {number} cizgi okuma çizgisi
 */
export function etkinBaslik(ustler, cizgi) {
  if (!ustler.length) return -1;
  let lo = 0;
  let hi = ustler.length - 1;
  let bulunan = 0;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (ustler[m] <= cizgi) {
      bulunan = m;
      lo = m + 1;
    } else hi = m - 1;
  }
  return bulunan;
}

/**
 * İmlecin bulunduğu bloğa göre etkin başlık: blok dizinine kadar olan son başlık.
 * @param {number[]} baslikBloklari başlıkların blok dizinleri (artan)
 * @param {number} blok imlecin bulunduğu üst düzey bloğun dizini
 */
export function blokBasligi(baslikBloklari, blok) {
  let son = -1;
  for (let k = 0; k < baslikBloklari.length && baslikBloklari[k] <= blok; k++) son = k;
  return son;
}

/**
 * Bir başlığın bölümü: başlık bloğundan, düzeyi aynı ya da daha üst olan sonraki başlığa kadar
 * (alt başlıklar bölüme dahil). [bas, son) blok dizinleri.
 *
 * @param {(number|0)[]} bloklar her üst düzey blok için başlık düzeyi, başlık değilse 0
 * @param {number} bas başlık bloğunun dizini
 */
export function bolum(bloklar, bas) {
  const seviye = bloklar[bas];
  if (!seviye) return null;
  let son = bas + 1;
  while (son < bloklar.length && !(bloklar[son] && bloklar[son] <= seviye)) son++;
  return [bas, son];
}

/**
 * Bölümü aynı düzeydeki önceki ya da sonraki kardeş bölümle yer değiştirir. Üst bölümün dışına çıkmaz:
 * h2 bölümü, ait olduğu h1'in son h2'siyse aşağı inmez.
 *
 * @param {(number|0)[]} bloklar her üst düzey blok için başlık düzeyi, başlık değilse 0
 * @param {number} bas taşınacak başlığın blok dizini
 * @param {-1|1} yon -1 yukarı, 1 aşağı
 * @returns {{ilk: [number, number], ikinci: [number, number], yeniBas: number} | null}
 *   yer değiştirecek iki komşu aralık (belge sırasıyla) ve taşınan başlığın yeni blok dizini
 */
export function bolumTasi(bloklar, bas, yon) {
  const bu = bolum(bloklar, bas);
  if (!bu) return null;
  const seviye = bloklar[bas];
  if (yon > 0) {
    const sonraki = bu[1];
    if (sonraki >= bloklar.length || bloklar[sonraki] !== seviye) return null; // üst düzey başlık ya da belge sonu
    const o = bolum(bloklar, sonraki);
    return { ilk: bu, ikinci: o, yeniBas: bas + (o[1] - o[0]) };
  }
  // yukarı: önceki kardeşin başlığı, aradaki daha üst bir başlığa takılmadan geriye doğru aranır
  for (let k = bas - 1; k >= 0; k--) {
    if (!bloklar[k]) continue;
    if (bloklar[k] < seviye) return null;
    if (bloklar[k] === seviye) {
      const o = bolum(bloklar, k);
      return { ilk: o, ikinci: bu, yeniBas: k };
    }
  }
  return null;
}

/**
 * Ana hattın değişip değişmediğini anlamak için kısa imza (düzey + metin).
 * @param {{seviye: number, metin: string}[]} basliklar
 */
export function imza(basliklar) {
  return basliklar.map((b) => `${b.seviye}\u0001${baslikMetni(b.metin)}`).join('\u0002');
}
