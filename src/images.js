// Görsel deposu: görseller belgenin HTML'inden ayrı, kendi anahtarlarında saklanır.
//
// Belge ve sürümler görseli içerik özetiyle anar: <img src="gorsel:<sha256>">. Görselin kendisi
// `defter:gorsel:<sha256>` anahtarında durur (IndexedDB'de Blob olarak; localStorage'da data: adresi).
// Böylece:
//   - aynı görsel kaç sürümde geçerse geçsin bir kez saklanır,
//   - sürüm geçmişi büyük base64 metinler taşımaz,
//   - belgede kullanılmayan görseller toplanıp silinebilir (collect).
//
// Editörde görseller `blob:` adresiyle gösterilir. Üç biçim arasında çeviri:
//   depoda    gorsel:<id>
//   editörde  blob:… (bu sayfada oluşturulmuş nesne adresi)
//   dışa      data:image/…;base64,… (indirilen HTML kendi başına açılabilsin)
//
// Saf JavaScript; Blob, crypto ve URL işlevleri parametre olarak verilebildiği için Node'da sınanır.

export const IMAGE_PREFIX = 'defter:gorsel:';
export const REF = /^gorsel:([0-9a-f]{64})$/;

const SRC = /(<img\b[^>]*?\ssrc=")([^"]*)(")/gi;
const DATA_URL = /^data:(image\/(?:png|jpeg|gif|webp));base64,([a-z0-9+/=\s]+)$/i;

/** HTML'deki her <img src> değerini fn ile değiştirir (fn eşzamanlı). */
export function mapSources(html, fn) {
  return String(html).replace(SRC, (all, a, src, b) => {
    const next = fn(src);
    return next == null ? all : a + next + b;
  });
}

/** HTML'de anılan görsel kimlikleri. */
export function referencedIds(html) {
  const ids = new Set();
  mapSources(html, (src) => {
    const m = REF.exec(src);
    if (m) ids.add(m[1]);
    return null;
  });
  return ids;
}

export function dataUrlToBlob(url) {
  const m = DATA_URL.exec(url);
  if (!m) return null;
  const bin = atob(m[2].replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1].toLowerCase() });
}

export async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(bin)}`;
}

/** İçeriğin SHA-256 özeti (64 onaltılık). crypto.subtle yoksa (güvensiz bağlam) rastgele kimlik. */
export async function contentId(blob, cryptoApi = globalThis.crypto) {
  let bytes;
  if (cryptoApi?.subtle) {
    bytes = new Uint8Array(await cryptoApi.subtle.digest('SHA-256', await blob.arrayBuffer()));
  } else {
    bytes = cryptoApi.getRandomValues(new Uint8Array(32));
  }
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * @param {object} store storage.js deposu
 * @param {{ createURL?: (b: Blob) => string, fetchURL?: (url: string) => Promise<Blob>, crypto?: Crypto }} [env]
 */
export function createImageStore(store, env = {}) {
  const createURL = env.createURL ?? ((b) => URL.createObjectURL(b));
  const fetchURL = env.fetchURL ?? (async (url) => (await fetch(url)).blob());
  const cryptoApi = env.crypto ?? globalThis.crypto;
  // localStorage yalnız metin saklar; Blob orada data: adresine çevrilir.
  const asText = store.kind === 'localstorage';

  const blobs = new Map(); // id → Blob (bu sayfada bilinen)
  const urls = new Map(); // id → blob: adresi
  const ids = new Map(); // blob: adresi → id
  const persisted = new Set(); // depoda olduğu bilinenler

  async function write(id, blob) {
    const res = await store.set(IMAGE_PREFIX + id, asText ? await blobToDataUrl(blob) : blob);
    if (res.ok) persisted.add(id);
    return res;
  }

  async function read(id) {
    if (blobs.has(id)) return blobs.get(id);
    const v = await store.get(IMAGE_PREFIX + id, null);
    const blob = typeof v === 'string' ? dataUrlToBlob(v) : v instanceof Blob ? v : null;
    if (blob) {
      blobs.set(id, blob);
      persisted.add(id);
    }
    return blob;
  }

  function urlFor(id, blob) {
    let url = urls.get(id);
    if (!url) {
      url = createURL(blob);
      urls.set(id, url);
      ids.set(url, id);
    }
    return url;
  }

  return {
    /** Kimliği bilinen görselin Blob'u (bellekte ya da depoda); bulunamazsa null. */
    blob: (id) => read(id),

    /** Görseli saklar; kimliğini ve editörde kullanılacak adresi döner. Yazılamazsa reason ile döner. */
    async put(blob) {
      const id = await contentId(blob, cryptoApi);
      blobs.set(id, blob);
      let res = { ok: true };
      if (!persisted.has(id)) {
        const existing = await store.get(IMAGE_PREFIX + id, undefined);
        if (existing === undefined) res = await write(id, blob);
        else persisted.add(id);
      }
      return { id, url: urlFor(id, blob), ok: res.ok, reason: res.reason };
    },

    /** Editördeki HTML → depodaki HTML (eşzamanlı; bilinen blob: adresleri gorsel:<id> olur). */
    toStored(html) {
      return mapSources(html, (src) => (ids.has(src) ? `gorsel:${ids.get(src)}` : null));
    },

    /** Depodaki HTML → editörde gösterilecek HTML. Depoda bulunamayan görsel gorsel:<id> olarak kalır. */
    async toDisplay(html) {
      const found = new Map();
      for (const id of referencedIds(html)) {
        const blob = await read(id);
        if (blob) found.set(id, urlFor(id, blob));
      }
      return mapSources(html, (src) => {
        const m = REF.exec(src);
        return m && found.has(m[1]) ? found.get(m[1]) : null;
      });
    },

    /** Dışa aktarma: gorsel: ve bilinen blob: adresleri data: adresine çevrilir. */
    async toExport(html) {
      const data = new Map();
      const want = new Set(referencedIds(html));
      mapSources(html, (src) => (ids.has(src) && want.add(ids.get(src)), null));
      for (const id of want) {
        const blob = await read(id);
        if (blob) data.set(id, await blobToDataUrl(blob));
      }
      return mapSources(html, (src) => {
        const id = ids.get(src) ?? REF.exec(src)?.[1];
        return id && data.has(id) ? data.get(id) : null;
      });
    },

    /**
     * Editördeki data: ve yabancı blob: görselleri depoya alıp bilinen blob: adresine çevirir
     * (yapıştırma, dosya açma, eski kayıtlar). Değişen <img> sayısını döner.
     *
     * @param {Iterable<{ getAttribute(n: string): string | null, setAttribute(n: string, v: string): void }>} imgs
     */
    async adopt(imgs) {
      let changed = 0;
      let failed = null;
      for (const img of imgs) {
        const src = img.getAttribute('src') || '';
        if (ids.has(src)) continue;
        let blob = null;
        const ref = REF.exec(src);
        if (ref) blob = await read(ref[1]);
        else if (src.startsWith('data:')) blob = dataUrlToBlob(src);
        else if (src.startsWith('blob:')) blob = await fetchURL(src).catch(() => null);
        if (!blob) continue;
        const res = await this.put(blob);
        if (!res.ok) failed = res.reason;
        img.setAttribute('src', res.url);
        changed++;
      }
      return { changed, failed };
    },

    /** HTML'de anılıp bu oturumda silinmiş ya da hiç yazılamamış görselleri yeniden yazar. */
    async ensure(html) {
      for (const id of referencedIds(html)) {
        if (!persisted.has(id) && blobs.has(id)) await write(id, blobs.get(id));
      }
    },

    /** Eski kayıt: HTML içindeki data: görselleri depoya alıp gorsel:<id> ile değiştirir. */
    async extract(html) {
      const found = new Map();
      mapSources(html, (src) => (DATA_URL.test(src) && found.set(src, null), null));
      if (!found.size) return { html, ok: true };
      let ok = true;
      for (const src of found.keys()) {
        const res = await this.put(dataUrlToBlob(src));
        if (!res.ok) ok = false;
        else found.set(src, `gorsel:${res.id}`);
      }
      return { html: mapSources(html, (src) => found.get(src) ?? null), ok };
    },

    /**
     * Hiçbir HTML'de anılmayan görselleri siler.
     * @param {string[]} htmls depodaki biçimde belge ve sürümler
     * @returns {Promise<number>} silinen görsel sayısı
     */
    async collect(htmls) {
      const keep = new Set();
      for (const h of htmls) for (const id of referencedIds(h)) keep.add(id);
      let removed = 0;
      for (const key of await store.keys()) {
        if (!key.startsWith(IMAGE_PREFIX)) continue;
        const id = key.slice(IMAGE_PREFIX.length);
        if (keep.has(id)) continue;
        if (await store.delete(key)) {
          persisted.delete(id);
          removed++;
        }
      }
      return removed;
    },
  };
}
