// Sayım: sözcük, karakter, cümle, paragraf, okuma süresi ve yazma hedefi.
// Saf işlevler; DOM'a dokunmaz. Metin, editörün innerText'i gibi bloklar arası satır sonlu düz metindir.

/** Dakikada okunan sözcük (sessiz okuma, Türkçe düzyazı için yaygın bir orta değer). */
export const OKUMA_HIZI = 200;
/** Dakikada söylenen sözcük (sesli okuma, sunum). */
export const KONUSMA_HIZI = 130;
/** Hedef üst sınırı: yanlışlıkla girilen dev sayılar ilerleme çubuğunu anlamsızlaştırmasın. */
export const EN_BUYUK_HEDEF = 1_000_000;

// Harf ya da rakamla başlayıp biten dizi; arada kesme, tire, nokta, alt çizgi olabilir:
// "Ali'nin", "e-posta", "3.14", "dosya_adı" tek sözcük; "—", "...", "•" sözcük değildir.
const SOZCUK = /[\p{L}\p{N}\p{M}]+(?:['’.\-_][\p{L}\p{N}\p{M}]+)*/gu;
const CUMLE_SONU = /[.!?…]+["'”’)\]]*(?=\s|$)/u;

/** Metindeki sözcük sayısı. */
export function sozcukSay(metin) {
  let n = 0;
  for (const _ of String(metin).matchAll(SOZCUK)) n++;
  return n;
}

/**
 * Bütün sayımlar.
 * - `karakter`: satır sonları dışında her karakter (boşluklar dahil), kod noktası olarak.
 * - `bosluksuz`: boşluksuz karakter.
 * - `cumle`: içinde sözcük olan cümle parçaları (son cümlenin noktası olmasa da sayılır).
 * - `paragraf`: boş olmayan satırlar (her blok bir satırdır).
 */
export function say(metin) {
  const toplam = { sozcuk: 0, karakter: 0, bosluksuz: 0, cumle: 0, paragraf: 0 };
  for (const satir of satirlaraBol(metin)) ekle(toplam, satirSay(satir));
  return toplam;
}

const satirlaraBol = (metin) => String(metin ?? '').replace(/\r\n?/g, '\n').split('\n');

/**
 * Tek satırın sayımı. Bütün sayımlar satırlara bölünebilir: sözcük ve cümle satır sonunu aşmaz, karakterlerden
 * satır sonu zaten düşülür. Bu yüzden metnin sayımı satırlarının sayımlarının toplamıdır.
 */
function satirSay(satir) {
  const dolu = /[\p{L}\p{N}]/u.test(satir);
  let cumle = 0;
  if (dolu) for (const parca of satir.split(CUMLE_SONU)) if (/[\p{L}\p{N}]/u.test(parca)) cumle++;
  let karakter = 0;
  for (const _ of satir) karakter++; // kod noktası (emoji tek karakter)
  const bosluksuz = karakter - (satir.match(/\s/gu)?.length ?? 0);
  return { sozcuk: dolu ? sozcukSay(satir) : 0, karakter, bosluksuz, cumle, paragraf: dolu ? 1 : 0 };
}

function ekle(toplam, s) {
  toplam.sozcuk += s.sozcuk;
  toplam.karakter += s.karakter;
  toplam.bosluksuz += s.bosluksuz;
  toplam.cumle += s.cumle;
  toplam.paragraf += s.paragraf;
}

/**
 * `say` ile aynı sonucu veren, satır önbellekli sayıcı. Yazarken her tuşta bütün belge yeniden sayılmaz: yalnız
 * önceki çağrıda görülmemiş satırlar sayılır. Önbellek yalnız son çağrıdaki satırları tutar, belge küçülünce boşalır.
 * 100 bin sözcüklük belgede bir tuşun sayımı 55 ms'den birkaç milisaniyeye iner.
 * @returns {(metin: string) => ReturnType<typeof say>}
 */
export function sayici() {
  let onbellek = new Map();
  return (metin) => {
    const yeni = new Map();
    const toplam = { sozcuk: 0, karakter: 0, bosluksuz: 0, cumle: 0, paragraf: 0 };
    for (const satir of satirlaraBol(metin)) {
      let s = yeni.get(satir) ?? onbellek.get(satir);
      if (!s) s = satirSay(satir);
      yeni.set(satir, s);
      ekle(toplam, s);
    }
    onbellek = yeni;
    return toplam;
  };
}

/** Sözcük sayısından süre (dakika, yukarı yuvarlanır; boş metin 0). */
export function sure(sozcuk, hiz = OKUMA_HIZI) {
  if (!(sozcuk > 0)) return 0;
  return Math.max(1, Math.ceil(sozcuk / hiz));
}

/** "1 dk", "45 dk", "1 sa 5 dk", "2 sa". */
export function sureMetni(dakika) {
  if (!(dakika > 0)) return '0 dk';
  const sa = Math.floor(dakika / 60);
  const dk = dakika % 60;
  if (!sa) return `${dk} dk`;
  return dk ? `${sa} sa ${dk} dk` : `${sa} sa`;
}

/** Kullanıcının girdiği hedefi temizler: tam sayı, 0 (kapalı) ile EN_BUYUK_HEDEF arası. */
export function hedefTemizle(deger) {
  const n = Math.floor(Number(String(deger ?? '').replace(/[.\s]/g, '')));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(n, EN_BUYUK_HEDEF);
}

/** Hedefe göre durum. Hedef yoksa null. */
export function hedefDurumu(sozcuk, hedef) {
  if (!(hedef > 0)) return null;
  const oran = Math.min(1, sozcuk / hedef);
  return { oran, yuzde: Math.floor(oran * 100), kalan: Math.max(0, hedef - sozcuk), tamam: sozcuk >= hedef };
}

/** Sayı biçimi (1.234). */
export const sayi = (n) => n.toLocaleString('tr-TR');

/**
 * Alt çubuktaki kısa metin. Seçim varsa onu öne alır.
 * @param {{sozcuk:number}} s bütün belgenin sayımı
 * @param {number} hedef
 * @param {number|null} secili seçili sözcük sayısı (seçim yoksa null)
 */
export function ozet(s, hedef = 0, secili = null) {
  const parcalar = [];
  if (secili != null) parcalar.push(`Seçili ${sayi(secili)} / ${sayi(s.sozcuk)} sözcük`);
  else parcalar.push(`${sayi(s.sozcuk)} sözcük`);
  if (s.sozcuk) parcalar.push(`${sureMetni(sure(s.sozcuk))} okuma`);
  const h = hedefDurumu(s.sozcuk, hedef);
  if (h) parcalar.push(h.tamam ? `hedef ${sayi(hedef)} ✓` : `hedef %${h.yuzde}`);
  return parcalar.join(' · ');
}

/**
 * Hedef kaydı: belge kimliğinden hedefe tek bir JSON nesnesi (localStorage'da `defter:hedef`).
 * Bozuk ya da elle değiştirilmiş kayıt sessizce yok sayılır.
 */
export function hedefleriOku(json) {
  try {
    const v = JSON.parse(json ?? '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const temiz = {};
    for (const [id, h] of Object.entries(v)) {
      const n = hedefTemizle(h);
      if (n && typeof id === 'string' && id.length <= 100) temiz[id] = n;
    }
    return temiz;
  } catch {
    return {};
  }
}

/** Hedef yeni değerle; 0 kaydı siler. Var olmayan belgelerin kayıtları atılır. */
export function hedefYaz(hedefler, id, hedef, varOlanlar = null) {
  const yeni = { ...hedefler };
  const n = hedefTemizle(hedef);
  if (n) yeni[id] = n;
  else delete yeni[id];
  if (varOlanlar) for (const k of Object.keys(yeni)) if (!varOlanlar.has(k)) delete yeni[k];
  return yeni;
}
