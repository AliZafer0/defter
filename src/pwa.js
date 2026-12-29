/**
 * Uygulama olarak kurulum (PWA): manifestodaki kısayolu ve dosya ilişkilendirmesini karşılar, tarayıcı kurulum
 * önerirse "Uygulama olarak kur" düğmesini gösterir, bağlantısız açılma için service worker'ı (sw.js) kaydeder.
 */

/** Service worker adresi. Yayın betiği buna sürüm eki yazar (./sw.js?v=…): yeni sürüm yeni adres demektir. */
export const SW_ADRESI = './sw.js';

/**
 * Service worker kaydedilebilir mi? Yalnız HTTPS'te: yerel geliştirmede (http://localhost) önbellek eski
 * dosyaları vermesin diye kaydedilmez.
 */
export function swUygun(w = window) {
  return !!w.navigator && 'serviceWorker' in w.navigator && w.location.protocol === 'https:';
}

/**
 * Service worker'ı kaydeder. İlk kurulum bitince bir kez "bağlantısız da açılır" duyurusu yapar.
 * @returns {Promise<ServiceWorkerRegistration|null>}
 */
export async function swKaydet(say, w = window) {
  if (!swUygun(w)) return null;
  const ilk = !w.navigator.serviceWorker.controller;
  try {
    const kayit = await w.navigator.serviceWorker.register(SW_ADRESI, { scope: './', updateViaCache: 'none' });
    const kurulan = kayit.installing;
    if (ilk && kurulan) {
      kurulan.addEventListener('statechange', () => {
        if (kurulan.state === 'activated') say('Defter artık bağlantı olmadan da açılır.');
      });
    }
    return kayit;
  } catch {
    // Gizli pencere, kapalı depolama ya da eski tarayıcı: Defter yine çalışır, yalnız bağlantısız açılmaz.
    return null;
  }
}

/** Bir service worker ya da kayıt adresinden sürüm (?v=…); yoksa (geliştirme) null. */
export function surumAl(adres, taban = 'https://defter.invalid/') {
  if (!adres) return null;
  const v = new URL(adres, taban).searchParams.get('v');
  return v && /^[0-9a-f]{10}$/.test(v) ? v : null;
}

/** Bu sayfanın sürümü: yayın betiği SW_ADRESI'ne yazar. */
export const SAYFA_SURUMU = surumAl(SW_ADRESI);

/** Sunucudaki index.html'den yayındaki sürüm (main.js?v=…). */
export function yayinSurumu(html) {
  const m = /src\/main\.js\?v=([0-9a-f]{10})"/.exec(html ?? '');
  return m ? m[1] : null;
}

/** Uzun açık kalan sekme yayını en çok bu aralıkla denetler (görünürken). */
export const DENETIM_ARALIGI = 30 * 60 * 1000;

/**
 * Yeni sürüm bildirimi. Yeni service worker kurulup beklemeye geçince `goster()` çağrılır; kullanıcı "Yenile"
 * deyince `yenile()` belgeyi kaydeder, beklemeyi bitirir ve sayfayı yeniden yükler.
 *
 * - Sayfa zaten yeni sürümle açıldıysa (ağdan yeni index.html geldi) bildirim yok: bekleme sessizce biter.
 * - Başka bir sekme yeni sürümü devreye aldıysa bu sekme eski kodla çalışıyordur: yine bildirilir.
 * - Uzun açık kalan sekme görünür olunca (en çok DENETIM_ARALIGI'nda bir) yayındaki index.html'e bakar;
 *   sürüm değiştiyse yeni service worker'ı kaydeder, kurulunca bildirim çıkar.
 *
 * @param {ServiceWorkerRegistration} kayit
 * @param {object} o
 * @param {(surum: string|null) => void} o.goster   bildirimi göster
 * @param {() => Promise<unknown>} o.kaydet          bekleyen değişiklikleri yaz
 * @param {string|null} [o.sayfa]                    bu sayfanın sürümü
 */
export function guncellemeIzle(kayit, { goster, kaydet, sayfa = SAYFA_SURUMU }, w = window) {
  const sw = w.navigator.serviceWorker;
  let istendi = false;
  let gosterildi = false;
  let sonDenetim = Date.now();

  const bildir = (v) => {
    if (gosterildi) return;
    gosterildi = true;
    goster(v);
  };

  const bekleyeni = () => {
    const b = kayit.waiting;
    if (!b || !sw.controller) return; // ilk kurulum: bildirilecek bir şey yok
    const v = surumAl(b.scriptURL);
    if (v && v === sayfa) b.postMessage({ tur: 'bekleme-bitir' });
    else bildir(v);
  };

  kayit.addEventListener('updatefound', () => {
    const y = kayit.installing;
    y?.addEventListener('statechange', () => {
      if (y.state === 'installed') bekleyeni();
    });
  });
  bekleyeni();

  sw.addEventListener('controllerchange', () => {
    if (istendi) {
      w.location.reload();
      return;
    }
    const v = surumAl(sw.controller?.scriptURL);
    if (sayfa && v && v !== sayfa) bildir(v);
  });

  const denetle = async () => {
    if (!sayfa || w.document.visibilityState !== 'visible' || w.navigator.onLine === false) return;
    if (Date.now() - sonDenetim < DENETIM_ARALIGI) return;
    sonDenetim = Date.now();
    try {
      const y = await w.fetch('./index.html', { cache: 'no-store', credentials: 'same-origin' });
      const v = y.ok ? yayinSurumu(await y.text()) : null;
      const bilinen = [kayit.installing, kayit.waiting, kayit.active].map((x) => surumAl(x?.scriptURL));
      if (v && v !== sayfa && !bilinen.includes(v)) await sw.register('./sw.js?v=' + v, { scope: './', updateViaCache: 'none' });
    } catch {
      // bağlantı yok ya da kayıt olmadı: bir sonraki denetimde yine bakılır
    }
  };
  w.document.addEventListener('visibilitychange', denetle);
  w.setInterval(denetle, DENETIM_ARALIGI);

  return {
    denetle,
    /** Kaydet, beklemeyi bitir, yeniden yükle. Bekleyen yoksa (başka sekme devreye aldı) yalnız yeniden yükle. */
    async yenile() {
      try {
        await kaydet();
      } catch {
        // kayıt hatası durum satırında duyuruldu; yenilemek yazılanı silmez (belge zaten depoda)
      }
      const b = kayit.waiting;
      if (!b) {
        w.location.reload();
        return;
      }
      istendi = true;
      b.postMessage({ tur: 'bekleme-bitir' });
      // controllerchange gelmezse (eski tarayıcı) yine de yenile
      w.setTimeout(() => w.location.reload(), 3000);
    },
  };
}

/**
 * Bildirim kutusunu bağlar: #surum-bildirimi (başta gizli), içinde "Yenile" ve "Sonra" düğmeleri.
 * Depo kapalıysa (yazılanlar yalnız bellekte) uyarı eklenir.
 */
export function bildirimKur(kutu, { yenile, depoKapali = () => false }) {
  if (!kutu) return () => {};
  const metin = kutu.querySelector('.surum-metin');
  const yenileDugme = kutu.querySelector('.surum-yenile');
  kutu.querySelector('.surum-sonra')?.addEventListener('click', () => {
    kutu.hidden = true;
  });
  yenileDugme?.addEventListener('click', () => {
    yenileDugme.disabled = true;
    yenileDugme.textContent = 'Yenileniyor…';
    yenile();
  });
  return () => {
    if (metin) {
      metin.textContent = depoKapali()
        ? 'Defter\'in yeni sürümü hazır. Tarayıcı deposu kapalı: yenilemeden önce İndir ile yedek al.'
        : 'Defter\'in yeni sürümü hazır. Yenileyince açılır; yazdıkların kaydedilir.';
    }
    kutu.hidden = false;
  };
}

/** Bağlantı kopunca ve gelince durum satırına yazar. */
export function baglantiIzle(say, w = window) {
  w.addEventListener('offline', () => say('Bağlantı yok. Defter çalışmaya devam ediyor; yazdıkların bu cihazda kaydediliyor.'));
  w.addEventListener('online', () => say('Bağlantı geri geldi.'));
}

/** Adres çubuğundaki eylem: manifestodaki "Yeni belge" kısayolu `?eylem=yeni` ile açar. */
export function eylemAl(search) {
  const e = new URLSearchParams(search).get('eylem');
  return e === 'yeni' ? e : null;
}

/** Dosya ilişkilendirmesiyle gelen dosyalardan açılabilecek olanlar (en çok 10). */
export function acilacaklar(dosyalar) {
  return [...(dosyalar ?? [])].filter((d) => d && d.kind === 'file').slice(0, 10);
}

/**
 * @param {object} o
 * @param {(file: File) => Promise<unknown>} o.ac   dosyayı yeni belge olarak açar
 * @param {() => Promise<unknown>} o.yeni           yeni belge
 * @param {(m: string) => void} o.say               durum satırı / ekran okuyucu duyurusu
 * @param {HTMLButtonElement|null} o.dugme          "Uygulama olarak kur" düğmesi (başta gizli)
 * @param {{kutu: HTMLElement|null, kaydet: () => Promise<unknown>, depoKapali?: () => boolean}} [o.surum]
 *        yeni sürüm bildirimi (guncellemeIzle)
 */
export function pwaKur({ ac, yeni, say, dugme, surum }, w = window) {
  if (eylemAl(w.location.search) === 'yeni') {
    // Adresten eylemi sil: yenileyince ikinci bir belge açılmasın.
    w.history.replaceState(null, '', w.location.pathname + w.location.hash);
    yeni();
  }

  if ('launchQueue' in w) {
    w.launchQueue.setConsumer(async (params) => {
      for (const h of acilacaklar(params.files)) {
        try {
          await ac(await h.getFile());
        } catch {
          say('Dosya açılamadı.');
        }
      }
    });
  }

  let oneri = null;
  w.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    oneri = e;
    if (dugme) dugme.hidden = false;
  });
  dugme?.addEventListener('click', async () => {
    if (!oneri) return;
    const o = oneri;
    oneri = null;
    dugme.hidden = true;
    await o.prompt();
    const { outcome } = await o.userChoice;
    if (outcome !== 'accepted') say('Kurulum iptal edildi. Tarayıcı menüsünden de kurabilirsin.');
  });
  w.addEventListener('appinstalled', () => {
    oneri = null;
    if (dugme) dugme.hidden = true;
    say('Defter uygulama olarak kuruldu.');
  });

  baglantiIzle(say, w);
  return swKaydet(say, w).then((kayit) => {
    if (kayit && surum) {
      let izleyici = null;
      const goster = bildirimKur(surum.kutu, { yenile: () => izleyici?.yenile(), depoKapali: surum.depoKapali });
      izleyici = guncellemeIzle(kayit, { goster, kaydet: surum.kaydet }, w);
    }
    return kayit;
  });
}
