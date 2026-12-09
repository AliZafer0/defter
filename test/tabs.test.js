import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coordinateTabs, LOCK_NAME } from '../src/tabs.js';

/** Web Locks API'nin bu testlere yeten kadarı: tek kilit, sıra, ifAvailable, steal, signal. */
class FakeLocks {
  holder = null;
  queue = [];
  request(name, options, cb) {
    return new Promise((resolve, reject) => {
      const entry = { name, cb, resolve, reject };
      if (options.steal) {
        const old = this.holder;
        this.holder = null;
        old?.reject(new DOMException('kilit çalındı', 'AbortError'));
        return this.grant(entry);
      }
      if (options.ifAvailable && this.holder) {
        return Promise.resolve(cb(null)).then(resolve, reject);
      }
      if (options.signal) {
        if (options.signal.aborted) return reject(new DOMException('iptal', 'AbortError'));
        options.signal.addEventListener('abort', () => {
          const i = this.queue.indexOf(entry);
          if (i >= 0) {
            this.queue.splice(i, 1);
            reject(new DOMException('iptal', 'AbortError'));
          }
        });
      }
      if (this.holder) this.queue.push(entry);
      else this.grant(entry);
    });
  }
  grant(entry) {
    this.holder = entry;
    Promise.resolve()
      .then(() => entry.cb({ name: entry.name }))
      .then((v) => {
        if (this.holder !== entry) return; // çalındı; söz zaten reddedildi
        this.holder = null;
        entry.resolve(v);
        const next = this.queue.shift();
        if (next) this.grant(next);
      });
  }
}

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

function tab(locks, extra = {}) {
  const log = [];
  const t = coordinateTabs({ locks, onRole: (r, why) => log.push(`${r}:${why}`), handOverTimeout: 80, ...extra });
  t.log = log;
  return t;
}

test('ilk sekme yazar, ikincisi izleyici', async () => {
  const locks = new FakeLocks();
  const a = tab(locks), b = tab(locks);
  assert.equal(await a.start(), 'yazar');
  assert.equal(await b.start(), 'izleyici');
  assert.equal(locks.holder.name, LOCK_NAME);
  a.close(); b.close();
});

test('yazar kapanınca sıradaki izleyici kendiliğinden yazar olur', async () => {
  const locks = new FakeLocks();
  const a = tab(locks), b = tab(locks), c = tab(locks);
  await a.start(); await b.start(); await c.start();
  a.close();
  await tick();
  assert.equal(b.role, 'yazar');
  assert.equal(c.role, 'izleyici');
  b.close();
  await tick();
  assert.equal(c.role, 'yazar');
  c.close();
});

test('devral: yazar önce yazmayı keser ve kaydeder, sonra kilit devralana geçer', async () => {
  const locks = new FakeLocks();
  const order = [];
  const a = tab(locks, { beforeHandOver: async () => { order.push(`kaydet:${a.role}`); await tick(5); } });
  const b = tab(locks, { onRole: (r) => order.push(`b:${r}`) });
  await a.start(); await b.start();
  order.length = 0;
  assert.equal(await b.takeOver(), 'yazar');
  assert.deepEqual(order, ['kaydet:izleyici', 'b:yazar']);
  await tick();
  assert.equal(a.role, 'izleyici');
  assert.deepEqual(a.log, ['yazar:ilk', 'izleyici:devretti']);
  // a yeniden sırada: b kapanınca yazarlık a'ya döner
  b.close();
  await tick();
  assert.equal(a.role, 'yazar');
  a.close();
});

test('yazar yanıt vermese de devralma süre dolunca gerçekleşir', async () => {
  const locks = new FakeLocks();
  const a = coordinateTabs({ locks, Channel: null });   // kanalı yok: devral isteğini duymaz
  const b = tab(locks);
  await a.start(); await b.start();
  const t0 = Date.now();
  assert.equal(await b.takeOver(), 'yazar');
  assert.ok(Date.now() - t0 >= 70);
  await tick();
  assert.equal(a.role, 'izleyici');
  a.close(); b.close();
});

test('devralan gelmezse yazarlık geri döner', async () => {
  const locks = new FakeLocks();
  const a = tab(locks);
  await a.start();
  const ch = new BroadcastChannel('defter:sekmeler');
  ch.postMessage({ tur: 'devral', id: 'hayalet', ask: 'x' });
  await tick(30);
  assert.equal(a.role, 'izleyici');
  await tick(200);
  assert.equal(a.role, 'yazar');
  assert.equal(a.log.at(-1), 'yazar:devir-olmadi');
  ch.close(); a.close();
});

test('kayıt haberi öteki sekmelere gider, gönderene gelmez', async () => {
  const locks = new FakeLocks();
  const got = [];
  const a = tab(locks, { onRemoteSave: (m, role) => got.push(['a', role]) });
  const b = tab(locks, { onRemoteSave: (m, role) => got.push(['b', role, m.at]) });
  await a.start(); await b.start();
  a.announceSave(1234);
  await tick();
  assert.deepEqual(got, [['b', 'izleyici', 1234]]);
  a.close(); b.close();
});

test('Web Locks yoksa her sekme yazar; öteki sekmenin kaydı çakışma olarak bildirilir', async () => {
  const got = [];
  const a = coordinateTabs({ locks: null });
  const b = coordinateTabs({ locks: null, onRemoteSave: (m, role) => got.push(role) });
  assert.equal(await a.start(), 'yazar');
  assert.equal(await b.start(), 'yazar');
  a.announceSave();
  await tick();
  assert.deepEqual(got, ['yazar']);
  a.close(); b.close();
});
