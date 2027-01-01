// Klavye kısayolları: tek kaynak. Pencere buradan çizilir, test çakışmaları buradan denetler.
// Tuş dizisi: ['Mod', 'Shift', 'F']. Mod = Windows/Linux'ta Ctrl, Mac'te ⌘.
// "baglam": kısayolun geçerli olduğu yer (aynı tuş farklı bağlamda başka iş yapabilir).

import { foldTr } from './find.js';

export const GRUPLAR = [
  {
    ad: 'Yazı',
    ogeler: [
      { tus: [['Mod', 'B'], ['Mod', 'I'], ['Mod', 'U']], is: 'Kalın, italik, altı çizili' },
      { tus: [['Mod', 'K']], is: 'Bağlantı ekle ya da düzenle' },
      { tus: [['Mod', 'Z']], is: 'Geri al' },
      { tus: [['Mod', 'Y'], ['Mod', 'Shift', 'Z']], is: 'Yinele' },
      { tus: [['Mod', 'S']], is: 'Şimdi kaydet ve sürüm al' },
      { tus: [['Mod', 'P']], is: 'Yazdır ya da PDF\'e kaydet (Yazdır penceresindeki son seçimlerle)' },
    ],
  },
  {
    ad: 'Bul',
    ogeler: [
      { tus: [['Mod', 'F']], is: 'Bul' },
      { tus: [['Mod', 'H']], is: 'Bul ve değiştir (değiştir alanına geçer)' },
      { tus: [['Enter'], ['Shift', 'Enter']], is: 'Sonraki, önceki eşleşme', baglam: 'arama kutusunda' },
      { tus: [['Esc']], is: 'Bul penceresini kapat', baglam: 'bul penceresinde' },
    ],
  },
  {
    ad: 'Görünüm',
    ogeler: [
      { tus: [['Mod', '\\']], is: 'Belgeler listesini aç, kapat' },
      { tus: [['Mod', 'Shift', 'O']], is: 'Ana hattı aç, kapat' },
      { tus: [['Mod', 'Shift', 'F']], is: 'Odak modu: araçlar gizlenir, yazdığın paragraf öne çıkar' },
      { tus: [['Esc']], is: 'Odak modundan çık', baglam: 'odak modunda' },
      { tus: [['Mod', 'Shift', 'L']], is: 'Sayım ve yazma hedefi' },
      { tus: [['Mod', '/'], ['?']], is: 'Bu pencere (? yalnız yazı alanı dışında)' },
    ],
  },
  {
    ad: 'Araç çubukları',
    ogeler: [
      { tus: [['Alt', 'F10']], is: 'Metinden araç çubuğuna geç (tabloda tablo, görsel seçiliyken görsel çubuğu)' },
      { tus: [['←'], ['→']], is: 'Çubukta önceki, sonraki araç', baglam: 'araç çubuğunda' },
      { tus: [['Home'], ['End']], is: 'İlk, son araç', baglam: 'araç çubuğunda' },
      { tus: [['Esc']], is: 'Metne dön (seçim korunur)', baglam: 'araç çubuğunda' },
      { tus: [['Tab']], is: 'Çubuktan çık; çubuğa dönünce son kalınan araç', baglam: 'araç çubuğunda' },
    ],
  },
  {
    ad: 'Belgeler listesi',
    ogeler: [
      { tus: [['↑'], ['↓']], is: 'Belgeler arasında gez', baglam: 'listede' },
      { tus: [['F2']], is: 'Belgeyi yeniden adlandır', baglam: 'listede' },
      { tus: [['Delete']], is: 'Belgeyi sil (onay sorar)', baglam: 'listede' },
      { tus: [['↓']], is: 'Aramadan listeye geç', baglam: 'liste aramasında' },
      { tus: [['Enter']], is: 'İlk sonucu aç', baglam: 'liste aramasında' },
      { tus: [['Esc']], is: 'Aramayı temizle', baglam: 'liste aramasında' },
    ],
  },
  {
    ad: 'Ana hat',
    ogeler: [
      { tus: [['↑'], ['↓']], is: 'Başlıklar arasında gez', baglam: 'ana hatta' },
      { tus: [['←'], ['→']], is: 'Alt başlıkları katla, aç', baglam: 'ana hatta' },
      { tus: [['Home'], ['End']], is: 'İlk, son başlık', baglam: 'ana hatta' },
      { tus: [['Enter']], is: 'Başlığa git', baglam: 'ana hatta' },
      { tus: [['Alt', 'Shift', '↑'], ['Alt', 'Shift', '↓']], is: 'Bölümü alt başlıklarıyla birlikte taşı', baglam: 'ana hatta' },
    ],
  },
  {
    ad: 'Tablo',
    ogeler: [
      { tus: [['Tab'], ['Shift', 'Tab']], is: 'Sonraki, önceki hücre; son hücrede tablodan çıkar', baglam: 'tabloda' },
      { tus: [['Mod', 'Enter']], is: 'Alta satır ekle', baglam: 'tabloda' },
      { tus: [['Mod', 'Shift', 'Enter']], is: 'Sağa sütun ekle', baglam: 'tabloda' },
      { tus: [['Alt', 'F10']], is: 'Tablo araç çubuğuna geç (oklarla gez, Esc ile hücreye dön)', baglam: 'tabloda' },
      { tus: [['↑'], ['↓'], ['←'], ['→']], is: 'Boyut seç; Enter ekler', baglam: 'tablo ızgarasında' },
    ],
  },
  {
    ad: 'Kod bloğu ve görsel',
    ogeler: [
      { tus: [['Tab']], is: 'İki boşluk', baglam: 'kod bloğunda' },
      { tus: [['Enter']], is: 'Bloğun içinde yeni satır', baglam: 'kod bloğunda' },
      { tus: [['Mod', 'Enter']], is: 'Bloktan çık', baglam: 'kod bloğunda' },
      { tus: [['Shift', '←'], ['Shift', '→']], is: 'Yanındaki görseli seç', baglam: 'görselin yanında' },
      { tus: [['Delete'], ['Backspace']], is: 'Seçili görseli sil', baglam: 'görsel seçiliyken' },
    ],
  },
];

const MAC_ADI = { Mod: '⌘', Shift: '⇧', Alt: '⌥', Enter: '↩', Backspace: '⌫', Delete: '⌦', Esc: 'esc' };
const PC_ADI = { Mod: 'Ctrl', Esc: 'Esc' };

/** Tek tuşun ekranda görünen adı. */
export function tusAdi(t, mac) {
  return (mac ? MAC_ADI : PC_ADI)[t] ?? t;
}

/** Bir tuş birleşiminin düz metni: "Ctrl+Shift+F" ya da Mac'te "⌘⇧F". */
export function birlesimMetni(dizi, mac) {
  return dizi.map((t) => tusAdi(t, mac)).join(mac ? '' : '+');
}

export const macMi = (platform = globalThis.navigator?.userAgentData?.platform || globalThis.navigator?.platform || '') =>
  /mac|iphone|ipad|ipod/i.test(platform);

const BIRLESIM = /.\+.|[⌘⇧⌥↩⌫⌦]/u;

/** Arama: iş metninde, bağlamda, grup adında ya da tuş adlarında (Ctrl, ⌘, "ctrl+s") geçenler. Türkçe büyük/küçük harfe duyarsız. */
export function kisayolAra(sorgu, mac, gruplar = GRUPLAR) {
  const q = foldTr(String(sorgu || '').trim()).replace(/\s+/g, ' ');
  if (!q) return gruplar;
  const parcalar = q.split(' ');
  const sonuc = [];
  for (const g of gruplar) {
    const ogeler = g.ogeler.filter((o) => {
      const birlesimler = new Set(o.tus.flatMap((d) => [birlesimMetni(d, mac), birlesimMetni(d, false), d.join('+')].map(foldTr)));
      const metin = foldTr(`${g.ad} ${o.is} ${o.baglam || ''} ${[...birlesimler].join(' ')}`);
      // "ctrl+s", "⌘⇧l" gibi birleşim yazımı birebir eşleşmeli: "ctrl+s" "ctrl+shift+f"i bulmasın
      return parcalar.every((p) => (BIRLESIM.test(p) ? birlesimler.has(p) : metin.includes(p)));
    });
    if (ogeler.length) sonuc.push({ ...g, ogeler });
  }
  return sonuc;
}

/** Aynı bağlamda aynı tuş birleşimi iki işe atanmışsa çakışmaları döner. */
export function cakismalar(gruplar = GRUPLAR) {
  const gorulen = new Map();
  const out = [];
  for (const g of gruplar) {
    for (const o of g.ogeler) {
      for (const d of o.tus) {
        const anahtar = `${o.baglam || 'genel'}|${[...d].sort().join('+')}`;
        const once = gorulen.get(anahtar);
        if (once && once !== o) out.push([once.is, o.is, anahtar]);
        else gorulen.set(anahtar, o);
      }
    }
  }
  return out;
}

/** Klavye olayı bu pencereyi açmalı mı? Ctrl/⌘+/ her yerde; "?" yalnız yazı alanı dışında. */
export function yardimTusuMu(e, yaziAlaninda) {
  if (e.altKey) return false;
  if ((e.ctrlKey || e.metaKey) && e.key === '/') return true;
  return e.key === '?' && !e.ctrlKey && !e.metaKey && !yaziAlaninda;
}
