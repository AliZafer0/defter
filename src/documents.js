// Çoklu belge veri modeli: belgeler, sürümleri ve hangisinin açık olduğu.
//
// Anahtarlar (storage.js deposunda):
//   defter:belgeler          dizin: { surum: 1, etkin: id, belgeler: [{ id, title, created, updated }] }
//   defter:belge:<id>        belge: { id, title, html, at }
//   defter:surumler:<id>     o belgenin sürüm geçmişi (history.js biçiminde dizi)
// Görseller belgeden bağımsızdır (images.js); aynı görsel iki belgede de bir kez saklanır.
//
// Tek belgeli eski düzen (defter:belge, defter:surumler) ilk açılışta yeni düzene taşınır. Yazılan her
// değer geri okunup karşılaştırılır; eski anahtarlar yedek olarak silinmez (storage.js'teki göçle aynı ilke).
// Dizin bozulur ya da kaybolursa belge anahtarlarından yeniden kurulur: belge kaybolmaz.
//
// Saf JavaScript; Node'da sınanır.

export const KEY_INDEX = 'defter:belgeler';
export const LEGACY_DOC = 'defter:belge';
export const LEGACY_HIST = 'defter:surumler';
export const DOC_PREFIX = 'defter:belge:';
export const HIST_PREFIX = 'defter:surumler:';
export const docKey = (id) => DOC_PREFIX + id;
export const histKey = (id) => HIST_PREFIX + id;

const ID = /^[a-z0-9]{6,32}$/;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Kısa, sıralanabilir belge kimliği: zaman (36 tabanında) + rastgele ek. */
export function newId(now = Date.now(), random = Math.random) {
  let tail = '';
  for (let i = 0; i < 6; i++) tail += Math.floor(random() * 36).toString(36);
  return now.toString(36) + tail;
}

function meta(doc, fallbackAt) {
  const at = Number(doc?.at) || fallbackAt;
  return { id: doc.id, title: typeof doc.title === 'string' ? doc.title : '', created: Number(doc.created) || at, updated: at };
}

function validIndex(v) {
  return !!v && typeof v === 'object' && Array.isArray(v.belgeler) && v.belgeler.every((d) => d && ID.test(d.id));
}

/**
 * Kütüphaneyi açar: dizini okur, gerekirse eski tek belgeyi taşır ya da dizini yeniden kurar.
 * Hiç belge yoksa boş bir belge oluşturur. Etkin belge her zaman vardır.
 *
 * @param {object} store storage.js deposu
 * @param {{ now?: () => number, random?: () => number, welcome?: { title: string, html: string } }} [opts]
 */
export async function openLibrary(store, opts = {}) {
  const now = opts.now ?? Date.now;
  const random = opts.random ?? Math.random;
  let index = await store.get(KEY_INDEX, null);
  const report = { migrated: false, rebuilt: false, created: false };

  if (!validIndex(index)) {
    const found = (await store.keys()).filter((k) => k.startsWith(DOC_PREFIX) && ID.test(k.slice(DOC_PREFIX.length)));
    if (found.length) {
      // Dizin yok ya da bozuk ama belgeler duruyor: dizini onlardan kur.
      const docs = [];
      for (const k of found) {
        const d = await store.get(k, null);
        if (d && typeof d === 'object') docs.push(meta({ ...d, id: k.slice(DOC_PREFIX.length) }, now()));
      }
      docs.sort((a, b) => b.updated - a.updated);
      index = { surum: 1, etkin: docs[0]?.id, belgeler: docs };
      report.rebuilt = true;
    } else {
      index = { surum: 1, etkin: null, belgeler: [] };
      const legacy = await store.get(LEGACY_DOC, null);
      if (legacy && typeof legacy === 'object' && typeof legacy.html === 'string') {
        const id = newId(Number(legacy.at) || now(), random);
        const doc = { id, title: legacy.title || '', html: legacy.html, at: Number(legacy.at) || now(), created: Number(legacy.at) || now() };
        const hist = await store.get(LEGACY_HIST, []);
        const okDoc = await writeChecked(store, docKey(id), doc);
        const okHist = !Array.isArray(hist) || hist.length === 0 || (await writeChecked(store, histKey(id), hist));
        if (!okDoc || !okHist) {
          // Taşıma doğrulanamadı: yarım kopyayı bırakma, eski düzenle devam edilemez; hata dön.
          await store.delete(docKey(id));
          await store.delete(histKey(id));
          return { library: null, report, error: new Error('eski belge yeni düzene taşınamadı') };
        }
        index.belgeler.push(meta(doc, now()));
        index.etkin = id;
        index.goc = { at: now(), kaynak: LEGACY_DOC };
        report.migrated = true;
      }
    }
  }
  // Dizinde olup anahtarı olmayan belge (yarım silme) ayıklanır.
  const kept = [];
  for (const d of index.belgeler) if ((await store.get(docKey(d.id), undefined)) !== undefined) kept.push(d);
  if (kept.length !== index.belgeler.length) {
    index.belgeler = kept;
    report.rebuilt = true;
  }
  const lib = new Library(store, index, { now, random });
  if (!lib.docs.length) {
    await lib.create(opts.welcome ?? { title: '', html: '' });
    report.created = true;
  }
  if (!lib.has(index.etkin)) index.etkin = lib.docs[0].id;
  const saved = await lib.saveIndex();
  return { library: lib, report, error: saved.ok ? null : new Error('belge dizini yazılamadı') };
}

/** Başlık: tek satır, baştaki/sondaki boşluksuz, en çok 200 karakter. */
export function cleanTitle(title) {
  return String(title ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
}

/**
 * Kopyanın başlığı: "Mektup" → "Mektup (kopya)"; o da varsa "Mektup (kopya 2)", … Kopyanın kopyası yeni bir
 * "(kopya)" eklemez, numarayı artırır. Adsız belgenin kopyası "Adsız (kopya)" olur.
 */
export function copyTitle(title, existing = []) {
  const base = cleanTitle(title).replace(/\s*\(kopya(?: \d+)?\)$/u, '') || 'Adsız';
  const taken = new Set(existing.map((t) => cleanTitle(t)));
  let n = 1;
  let name = `${base} (kopya)`;
  while (taken.has(name)) name = `${base} (kopya ${++n})`;
  return name.slice(0, 200);
}

async function writeChecked(store, key, value) {
  const res = await store.set(key, value);
  return res.ok && same(await store.get(key, undefined), value);
}

class Library {
  constructor(store, index, { now, random }) {
    this.store = store;
    this.index = index;
    this.now = now;
    this.random = random;
  }

  /** Belgeler, en son değişen önce. */
  get docs() {
    return [...this.index.belgeler].sort((a, b) => b.updated - a.updated);
  }

  get active() {
    return this.index.etkin;
  }

  has(id) {
    return this.index.belgeler.some((d) => d.id === id);
  }

  saveIndex() {
    return this.store.set(KEY_INDEX, this.index);
  }

  /** Başka sekmenin yazdığı dizini yeniden okur. */
  async refresh() {
    const v = await this.store.get(KEY_INDEX, null);
    if (validIndex(v) && v.belgeler.length) this.index = v;
    if (!this.has(this.index.etkin)) this.index.etkin = this.docs[0]?.id ?? null;
    return this.index;
  }

  /** @returns {Promise<{ doc: object | null, history: object[] }>} */
  async load(id) {
    const [doc, history] = await Promise.all([this.store.get(docKey(id), null), this.store.get(histKey(id), [])]);
    return { doc, history: Array.isArray(history) ? history : [] };
  }

  /** Belgeyi yazar, dizindeki başlığı ve tarihi günceller. Sonuç belgenin yazımına göredir. */
  async saveDoc(id, { title, html, at = this.now() }) {
    const entry = this.index.belgeler.find((d) => d.id === id);
    if (!entry) return { ok: false, reason: 'missing' };
    const res = await this.store.set(docKey(id), { id, title, html, at, created: entry.created });
    if (!res.ok) return res;
    if (entry.title !== title || entry.updated !== at) {
      entry.title = title;
      entry.updated = at;
      await this.saveIndex();
    }
    return res;
  }

  saveHistory(id, history) {
    return this.store.set(histKey(id), history);
  }

  /** Bu kitaplıkta kullanılmayan yeni bir kimlik. */
  freeId() {
    let id = newId(this.now(), this.random);
    while (this.has(id)) id = newId(this.now(), this.random);
    return id;
  }

  /**
   * Dışarıdan (yedekten) gelen belgeyi kimliği, tarihleri ve geçmişiyle yazar; varsa üzerine yazar.
   * Belge ve geçmiş geri okunup denetlenir; biri tutmazsa dizin değişmez.
   * @returns {Promise<{ ok: boolean, reason?: string }>}
   */
  async put({ id, title, html, created, updated }, history = []) {
    if (!ID.test(id)) return { ok: false, reason: 'id' };
    const okDoc = await writeChecked(this.store, docKey(id), { id, title, html, at: updated, created });
    const okHist = history.length ? await writeChecked(this.store, histKey(id), history) : (await this.store.delete(histKey(id)), true);
    if (!okDoc || !okHist) return { ok: false, reason: 'write' };
    const entry = this.index.belgeler.find((d) => d.id === id);
    if (entry) Object.assign(entry, { title, created, updated });
    else this.index.belgeler.push({ id, title, created, updated });
    const res = await this.saveIndex();
    return res.ok ? { ok: true } : res;
  }

  /** Yeni belge; etkin yapılmaz. Kimliği döner. */
  async create({ title = '', html = '' } = {}) {
    let id = newId(this.now(), this.random);
    while (this.has(id)) id = newId(this.now(), this.random);
    const at = this.now();
    const res = await this.store.set(docKey(id), { id, title, html, at, created: at });
    if (!res.ok) throw Object.assign(new Error('belge oluşturulamadı'), { reason: res.reason });
    this.index.belgeler.push({ id, title, created: at, updated: at });
    await this.saveIndex();
    return id;
  }

  async setActive(id) {
    if (!this.has(id)) return false;
    this.index.etkin = id;
    return (await this.saveIndex()).ok;
  }

  /** Başlığı değiştirir (belge ve dizin); değişiklik tarihi de güncellenir. */
  async rename(id, title, at = this.now()) {
    const { doc } = await this.load(id);
    if (!doc || !this.has(id)) return { ok: false, reason: 'missing' };
    return this.saveDoc(id, { title: cleanTitle(title), html: doc.html ?? '', at });
  }

  /**
   * Belgenin kopyası: aynı içerik, "(kopya)" ekli başlık; sürüm geçmişi kopyalanmaz. Etkin yapılmaz.
   * Görseller kimlikle bağlıdır, kopya aynı görselleri paylaşır (ayrıca saklanmaz).
   */
  async duplicate(id) {
    const { doc } = await this.load(id);
    if (!doc || !this.has(id)) return null;
    const title = copyTitle(doc.title ?? '', this.index.belgeler.map((d) => d.title));
    return this.create({ title, html: doc.html ?? '' });
  }

  /** Belgeyi ve sürümlerini siler. Etkin belge silinirse en son değişen öteki belge etkin olur (yoksa yenisi açılır). */
  async remove(id) {
    if (!this.has(id)) return false;
    this.index.belgeler = this.index.belgeler.filter((d) => d.id !== id);
    if (this.index.etkin === id) this.index.etkin = this.docs[0]?.id ?? null;
    if (!this.index.belgeler.length) this.index.etkin = await this.create();
    await this.saveIndex();
    await this.store.delete(docKey(id));
    await this.store.delete(histKey(id));
    return true;
  }

  /**
   * Görsel toplama için bütün belge ve sürümlerin HTML'i. `override` bir belgenin bellekteki halini verir
   * (editördeki kaydedilmemiş değişiklikler kaybolmasın).
   * @param {Record<string, string[]>} [override] kimlik → HTML listesi
   */
  async allHtml(override = {}) {
    const out = [];
    for (const d of this.index.belgeler) {
      if (override[d.id]) {
        out.push(...override[d.id]);
        continue;
      }
      const { doc, history } = await this.load(d.id);
      if (typeof doc?.html === 'string') out.push(doc.html);
      for (const s of history) if (typeof s?.html === 'string') out.push(s.html);
    }
    return out;
  }
}
