// Sekmeler arası tek yazar.
//
// Aynı belge birden çok sekmede açıkken her sekme kendi içeriğini aynı anahtara yazarsa son kaydeden
// ötekinin yazdıklarını siler. Bunu önlemek için yazma hakkı bir kilide bağlanır (Web Locks API):
// kilidi tutan sekme "yazar"dır, ötekiler "izleyici"dir ve belgeyi salt okunur gösterir.
//
// - Yazar her kayıttan sonra BroadcastChannel ile haber verir; izleyiciler belgeyi depodan yeniden okur.
// - Yazar sekme kapanınca tarayıcı kilidi bırakır, sıradaki izleyici kendiliğinden yazar olur.
// - İzleyici "devral" isteyebilir: yazar önce kaydeder, sonra kilidi bırakır; isteyen kilidi alır (steal).
//   Yazar yanıt vermezse (donmuş sekme) süre dolunca kilit yine alınır.
// - Web Locks yoksa her sekme yazar kalır; başka sekmede kayıt olunca bu çakışma olarak bildirilir.

export const LOCK_NAME = 'defter:yazar';
export const CHANNEL_NAME = 'defter:sekmeler';

const randomId = () => Math.random().toString(36).slice(2, 10);

/**
 * @param {object} o
 * @param {LockManager} [o.locks] navigator.locks (testte sahtesi)
 * @param {typeof BroadcastChannel} [o.Channel]
 * @param {(role: 'yazar'|'izleyici', why: string) => void} [o.onRole]
 * @param {(msg: {at: number, id: string}, role: string) => void} [o.onRemoteSave] başka sekme kaydetti
 * @param {() => Promise<unknown>|unknown} [o.beforeHandOver] yazar kilidi bırakmadan önce (kaydet)
 * @param {number} [o.handOverTimeout] devralırken yazarın yanıtını bekleme süresi (ms)
 */
export function coordinateTabs({
  locks = globalThis.navigator?.locks,
  Channel = globalThis.BroadcastChannel,
  id = randomId(),
  onRole,
  onRemoteSave,
  beforeHandOver,
  handOverTimeout = 1500,
} = {}) {
  const channel = Channel ? new Channel(CHANNEL_NAME) : null;
  let role = null;
  let release = null;      // tutulan kilidi bırakır
  let waiter = null;       // sırada bekleyen isteğin iptali
  let closed = false;
  let firstRole;
  const ready = new Promise((r) => (firstRole = r));
  const replies = new Map(); // devral isteği → yanıt bekleyen
  let revert = 0;            // devir olmazsa yazarlığı geri al

  function setRole(next, why) {
    if (role === next) return;
    role = next;
    firstRole(next);
    onRole?.(next, why);
  }

  /**
   * Kilidi iste. Alınırsa sekme yazar olur ve kilit, sekme kapanana ya da başka bir sekme çalana dek tutulur.
   * Çalınırsa (steal) sekme izleyiciye döner ve yeniden sıraya girer.
   */
  function request(options, why) {
    let acquired = false;
    return locks
      .request(LOCK_NAME, options, (lock) => {
        if (!lock || closed) return null; // ifAvailable ve kilit dolu
        acquired = true;
        waiter = null;
        clearTimeout(revert);
        setRole('yazar', why);
        return new Promise((r) => (release = r));
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') throw err;
        if (acquired && !closed) {
          release = null;
          clearTimeout(revert);
          becomeReader('devredildi');
        }
        return 'iptal';
      });
  }

  /** Kilit sırasına gir: yazar kapanınca bu sekme kendiliğinden yazar olur. */
  function queue() {
    if (waiter || closed || release) return;
    const ctrl = new AbortController();
    waiter = ctrl;
    request({ signal: ctrl.signal }, 'sira').then(() => {
      if (waiter === ctrl) waiter = null;
    });
  }

  function becomeReader(why) {
    setRole('izleyici', why);
    queue();
  }

  async function start() {
    if (!locks) {
      setRole('yazar', 'kilit-yok');
      return role;
    }
    const held = request({ ifAvailable: true }, 'ilk');
    // ifAvailable geri çağrısı hemen çalışır; kilit doluysa izleyici olup sıraya gir.
    await Promise.race([ready, held.then(() => null)]);
    if (role === null) becomeReader('baska-sekme');
    return role;
  }

  /** İzleyici sekmede: yazarlığı bu sekmeye al. */
  async function takeOver() {
    if (!locks || role !== 'izleyici') return role;
    const ask = randomId();
    const answered = new Promise((r) => replies.set(ask, r));
    channel?.postMessage({ tur: 'devral', id, ask });
    let timer;
    await Promise.race([answered, new Promise((r) => (timer = setTimeout(r, handOverTimeout)))]);
    clearTimeout(timer);
    replies.delete(ask);
    waiter?.abort();
    waiter = null;
    request({ steal: true }, 'devraldi');
    // Çalınan kilidin sahibine AbortError gider; biz yazar olunca bu söz çözülür.
    await new Promise((r) => {
      const check = () => (role === 'yazar' || closed ? r() : setTimeout(check, 10));
      check();
    });
    return role;
  }

  /** Yazar kaydettikten sonra çağırır: izleyiciler yeniden okusun. */
  function announceSave(at = Date.now()) {
    channel?.postMessage({ tur: 'kaydedildi', id, at });
  }

  if (channel) {
    channel.onmessage = async ({ data }) => {
      if (!data || data.id === id || closed) return;
      if (data.tur === 'kaydedildi') onRemoteSave?.(data, role);
      else if (data.tur === 'devral' && role === 'yazar') {
        // Önce izleyici ol (yazmayı kes), kaydet, sonra "bıraktım" de. Kilit, devralan çalana dek bizde
        // kalır; böylece araya üçüncü bir sekme giremez. Devralan gelmezse yazarlık geri döner.
        setRole('izleyici', 'devretti');
        try {
          await beforeHandOver?.();
        } finally {
          channel.postMessage({ tur: 'birakti', id, ask: data.ask });
          clearTimeout(revert);
          revert = setTimeout(() => release && !closed && setRole('yazar', 'devir-olmadi'), handOverTimeout * 2);
        }
      } else if (data.tur === 'birakti') replies.get(data.ask)?.();
    };
  }

  function close() {
    closed = true;
    clearTimeout(revert);
    waiter?.abort();
    release?.();
    release = null;
    channel?.close();
  }

  return {
    start,
    takeOver,
    announceSave,
    close,
    get role() {
      return role;
    },
    id,
  };
}
