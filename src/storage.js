// Depo katmanı: editörün kalıcı veriye eriştiği tek yer.
//
// Üç sürücü aynı sözleşmeyi uygular; editör hangisinin çalıştığını bilmek zorunda değildir:
//   indexeddb    asıl depo; kota yüzlerce MB, değerler JSON'a çevrilmeden (yapısal kopya) saklanır
//   localstorage IndexedDB açılamazsa (eski tarayıcı, bazı gizli pencereler); ~5 MB
//   memory       ikisi de yoksa; sayfa kapanınca silinir, editör kullanıcıyı uyarır
//
// Sözleşme (hepsi Promise döner, hiçbiri reddedilmez):
//   get(key, fallback)  değer ya da fallback
//   set(key, value)     { ok: true } ya da { ok: false, reason: 'quota' | 'error' }
//   delete(key)         true / false
//   keys()              anahtar listesi
//
// Saf JavaScript; tarayıcı nesneleri parametre olarak verilebildiği için Node'da da sınanabilir.

export const DB_NAME = 'defter';
export const DB_VERSION = 1;
export const STORE = 'kv';
/** Göç kaydının anahtarı (yalnız IndexedDB'de). */
export const MIGRATION_KEY = 'defter:goc';
/** localStorage sürümünün kullandığı anahtarlar; ilk açılışta IndexedDB'ye taşınır. */
export const LEGACY_KEYS = ['defter:belge', 'defter:surumler'];

const isQuota = (err) =>
  !!err && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22 || err.code === 1014);

// ---------- Bellek ----------
export function createMemoryStore() {
  const map = new Map();
  // structuredClone: dışarıdaki nesne sonradan değişirse depodaki kopya etkilenmesin (öteki sürücüler gibi).
  const clone = (v) => (v === undefined ? undefined : structuredClone(v));
  return {
    kind: 'memory',
    async get(key, fallback) {
      return map.has(key) ? clone(map.get(key)) : fallback;
    },
    async set(key, value) {
      try {
        map.set(key, clone(value));
        return { ok: true };
      } catch {
        return { ok: false, reason: 'error' };
      }
    },
    async delete(key) {
      return map.delete(key);
    },
    async keys() {
      return [...map.keys()];
    },
  };
}

// ---------- localStorage ----------
export function createLocalStore(ls) {
  return {
    kind: 'localstorage',
    async get(key, fallback) {
      try {
        const raw = ls.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    async set(key, value) {
      try {
        ls.setItem(key, JSON.stringify(value));
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: isQuota(err) ? 'quota' : 'error' };
      }
    },
    async delete(key) {
      try {
        ls.removeItem(key);
        return true;
      } catch {
        return false;
      }
    },
    async keys() {
      try {
        return Array.from({ length: ls.length }, (_, i) => ls.key(i)).filter((k) => k !== null);
      } catch {
        return [];
      }
    },
  };
}

// ---------- IndexedDB ----------
const request = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

/** Veritabanını açar (gerekirse oluşturur). Açılamazsa reddedilir. */
export function openDatabase(idb, name = DB_NAME) {
  return new Promise((resolve, reject) => {
    let req;
    try {
      req = idb.open(name, DB_VERSION);
    } catch (err) {
      reject(err);
      return;
    }
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB başka bir sekmede eski sürümle açık'));
  });
}

export function createIndexedDbStore(db) {
  // Başka bir sekme veritabanını yükseltmek isterse bağlantıyı bırak; bu sekme yeniden yüklenince yeni sürümü açar.
  db.onversionchange = () => db.close();

  /** Tek işlemlik yardımcı: işlem tamamlanınca (commit) çözülür, yalnız isteğin sonucu döner. */
  const run = (mode, fn) =>
    new Promise((resolve, reject) => {
      let tx;
      try {
        tx = db.transaction(STORE, mode);
      } catch (err) {
        reject(err);
        return;
      }
      let result;
      const req = fn(tx.objectStore(STORE));
      req.onsuccess = () => (result = req.result);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || req.error);
      tx.onabort = () => reject(tx.error || req.error || new Error('işlem iptal edildi'));
    });

  return {
    kind: 'indexeddb',
    async get(key, fallback) {
      try {
        const v = await run('readonly', (s) => s.get(key));
        return v === undefined ? fallback : v;
      } catch {
        return fallback;
      }
    },
    async set(key, value) {
      try {
        // Yazma ancak işlem tamamlanınca başarılı sayılır; kota hatası çoğu tarayıcıda işlem sonunda gelir.
        await run('readwrite', (s) => s.put(value, key));
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: isQuota(err) ? 'quota' : 'error' };
      }
    },
    async delete(key) {
      try {
        await run('readwrite', (s) => s.delete(key));
        return true;
      } catch {
        return false;
      }
    },
    async keys() {
      try {
        return (await run('readonly', (s) => s.getAllKeys())).map(String);
      } catch {
        return [];
      }
    },
    close() {
      db.close();
    },
  };
}

// ---------- Göç ----------
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * localStorage'daki eski verileri hedef depoya kayıpsız taşır.
 * - Hedefte zaten değeri olan anahtara dokunulmaz (daha önce taşınmış ya da yeni sürümde yazılmış).
 * - Her değer yazıldıktan sonra geri okunup karşılaştırılır; uyuşmazsa göç tamamlanmış sayılmaz.
 * - localStorage'daki kopya SİLİNMEZ; yedek olarak kalır. Göç kaydı hedefe yazılır, bir daha denenmez.
 *
 * @returns {Promise<{ moved: string[], skipped: string[], failed: string[], done: boolean }>}
 */
export async function migrateFromLocal(target, ls, keys = LEGACY_KEYS) {
  const report = { moved: [], skipped: [], failed: [], done: false };
  if (await target.get(MIGRATION_KEY, null)) {
    report.done = true;
    return report;
  }
  const legacy = createLocalStore(ls);
  for (const key of keys) {
    const value = await legacy.get(key, undefined);
    if (value === undefined) continue;
    if ((await target.get(key, undefined)) !== undefined) {
      report.skipped.push(key);
      continue;
    }
    const res = await target.set(key, value);
    if (res.ok && same(await target.get(key, undefined), value)) report.moved.push(key);
    else report.failed.push(key);
  }
  if (report.failed.length === 0) {
    const mark = await target.set(MIGRATION_KEY, { at: Date.now(), moved: report.moved, skipped: report.skipped });
    report.done = mark.ok;
  }
  return report;
}

// ---------- Seçim ----------
/**
 * Kullanılabilecek en iyi depoyu açar.
 * Sıra: IndexedDB → localStorage → bellek. IndexedDB açılınca eski localStorage verisi taşınır.
 *
 * @param {{ indexedDB?: IDBFactory, localStorage?: Storage, name?: string }} [env]
 * @returns {Promise<{ store: object, migration: object | null, error: Error | null }>}
 */
export async function openStore(env = {}) {
  const idb = 'indexedDB' in env ? env.indexedDB : globalThis.indexedDB;
  const ls = 'localStorage' in env ? env.localStorage : safeLocalStorage();
  let error = null;

  if (idb) {
    try {
      const store = createIndexedDbStore(await openDatabase(idb, env.name));
      // Deneme yazısı: bazı tarayıcılar gizli pencerede açılışa izin verip yazmayı reddeder.
      const probe = await store.set('defter:deneme', 1);
      if (probe.ok) {
        await store.delete('defter:deneme');
        const migration = ls ? await migrateFromLocal(store, ls) : null;
        return { store, migration, error: null };
      }
      store.close();
      error = new Error('IndexedDB yazmaya kapalı');
    } catch (err) {
      error = err;
    }
  }
  if (ls && (await probeLocal(ls))) return { store: createLocalStore(ls), migration: null, error };
  return { store: createMemoryStore(), migration: null, error };
}

function safeLocalStorage() {
  try {
    return globalThis.localStorage ?? null; // bazı tarayıcılarda erişim bile hata fırlatır
  } catch {
    return null;
  }
}

async function probeLocal(ls) {
  try {
    ls.setItem('defter:deneme', '1');
    ls.removeItem('defter:deneme');
    return true;
  } catch {
    return false;
  }
}
