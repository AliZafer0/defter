/**
 * Uygulama olarak kurulum (PWA): manifestodaki kısayolu ve dosya ilişkilendirmesini karşılar, tarayıcı kurulum
 * önerirse "Uygulama olarak kur" düğmesini gösterir. Bağlantısız çalışma (service worker) ayrı bir adımdır.
 */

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
 */
export function pwaKur({ ac, yeni, say, dugme }, w = window) {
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
}
