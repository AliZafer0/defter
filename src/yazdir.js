// Yazdırma ve PDF çıktısı için saf işlevler: DOM'u okumaz, değiştirmez.
//
// Kullanıcının seçtiği kâğıt, kenar ve seçenekler localStorage'da saklanır ve yazdırmadan hemen önce
// bir <style> öğesine @page kuralı olarak yazılır. Saklanan değer değiştirilmiş olabileceği için CSS'e
// giden her parça sabit bir izin listesinden seçilir; kullanıcı metni (başlık) CSS'e hiç girmez.

/** Kâğıt boyutları: seçenek → CSS `size` değeri. */
export const KAGIT = Object.freeze({ A4: 'A4', A5: 'A5', Letter: 'letter' });
/** Kenar boşlukları: seçenek → CSS uzunluğu. */
export const KENAR = Object.freeze({ dar: '12mm', normal: '20mm', genis: '28mm' });
/** Sayfa yönü: seçenek → CSS `size` yön sözcüğü. */
export const YON = Object.freeze({ dikey: 'portrait', yatay: 'landscape' });

/** Varsayılan tercihler. */
export const YAZDIR_VARSAYILAN = Object.freeze({
  kagit: 'A4',
  yon: 'dikey',
  kenar: 'normal',
  baslik: true, // belge adı ilk sayfanın üstünde
  sayfaNo: true, // sayfa altında "3 / 12"
  adresler: false, // bağlantıların adresi metnin yanında
  bolumSayfa: false, // her 1. düzey başlık yeni sayfada
});

const SECIMLI = { kagit: KAGIT, yon: YON, kenar: KENAR };
const ACIK_KAPALI = ['baslik', 'sayfaNo', 'adresler', 'bolumSayfa'];

const sahip = (nesne, anahtar) => Object.prototype.hasOwnProperty.call(nesne, anahtar);

/**
 * Tercihleri düzeltir: bilinmeyen anahtarlar atılır, izin listesinde olmayan değerler varsayılana döner.
 * Girdi JSON metni ya da nesne olabilir; bozuksa varsayılanlar döner.
 */
export function yazdirAyarlari(girdi) {
  let v = girdi;
  if (typeof girdi === 'string' || girdi == null) {
    try {
      v = JSON.parse(girdi ?? '{}');
    } catch {
      v = {};
    }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) v = {};
  const sonuc = {};
  for (const [anahtar, liste] of Object.entries(SECIMLI)) {
    const deger = v[anahtar];
    sonuc[anahtar] = typeof deger === 'string' && sahip(liste, deger) ? deger : YAZDIR_VARSAYILAN[anahtar];
  }
  for (const anahtar of ACIK_KAPALI) {
    sonuc[anahtar] = typeof v[anahtar] === 'boolean' ? v[anahtar] : YAZDIR_VARSAYILAN[anahtar];
  }
  return sonuc;
}

/**
 * Yazdırmaya özgü @page kuralı. Yalnız izin listesindeki değerlerden kurulur.
 * Sayfa numarası @page kenar kutusuyla yazılır (Chromium 131+); desteklemeyen tarayıcı yok sayar.
 */
export function sayfaKurali(ayar) {
  const a = yazdirAyarlari(ayar);
  const satirlar = [`  size: ${KAGIT[a.kagit]} ${YON[a.yon]};`, `  margin: ${KENAR[a.kenar]};`];
  if (a.sayfaNo) {
    satirlar.push(
      '  @bottom-center {',
      '    content: counter(page) " / " counter(pages);',
      '    font: 9pt system-ui, sans-serif;',
      '    color: #555;',
      '  }',
    );
  }
  return `@page {\n${satirlar.join('\n')}\n}\n`;
}

/** Yazdırma sırasında <body>'ye eklenecek sınıflar (yalnız sabit adlar). */
export function govdeSiniflari(ayar) {
  const a = yazdirAyarlari(ayar);
  const siniflar = [];
  if (a.adresler) siniflar.push('yazdir-adresler');
  if (a.bolumSayfa) siniflar.push('yazdir-bolum-sayfa');
  return siniflar;
}

const DENETIM = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const DOSYA_YASAK = /[\\/:*?"<>|]/g;

/**
 * PDF'e kaydederken tarayıcının önereceği dosya adı (document.title'dan alınır).
 * Denetim ve yön karakterleri, dosya sisteminde sorun çıkaran işaretler atılır; boşsa "Adsız belge".
 */
export function pdfAdi(baslik, enFazla = 100) {
  const temiz = String(baslik ?? '')
    .replace(DENETIM, '')
    .replace(DOSYA_YASAK, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  const kisa = [...temiz].slice(0, enFazla).join('').trim();
  return kisa || 'Adsız belge';
}
