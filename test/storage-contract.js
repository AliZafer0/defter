// Depo sözleşmesi: her sürücü bu denetimlerden geçmeli. Node testleri (bellek, localStorage) ve
// tarayıcı test sayfası (IndexedDB) aynı denetimleri kullanır.

/**
 * @param {() => Promise<object>} make her çağrıda boş bir depo
 * @param {{ equal: Function, deepEqual: Function, ok: Function }} assert
 * @returns {Array<[string, () => Promise<void>]>}
 */
export function contract(make, assert) {
  return [
    ['olmayan anahtar fallback döner', async () => {
      const s = await make();
      assert.equal(await s.get('yok', 'varsayılan'), 'varsayılan');
      assert.equal(await s.get('yok', null), null);
    }],
    ['yazılan değer aynen okunur', async () => {
      const s = await make();
      const doc = { title: 'Başlık · ğüşiöç', html: '<p>x</p>', at: 1733600000000, tags: ['a', 'b'], n: null };
      assert.deepEqual(await s.set('defter:belge', doc), { ok: true });
      assert.deepEqual(await s.get('defter:belge', null), doc);
    }],
    ['dışarıdaki nesne değişse de depodaki değişmez', async () => {
      const s = await make();
      const list = [{ id: 1 }];
      await s.set('l', list);
      list.push({ id: 2 });
      list[0].id = 9;
      assert.deepEqual(await s.get('l', []), [{ id: 1 }]);
    }],
    ['üzerine yazma ve silme', async () => {
      const s = await make();
      await s.set('k', 1);
      await s.set('k', 2);
      assert.equal(await s.get('k', 0), 2);
      assert.equal(await s.delete('k'), true);
      assert.equal(await s.get('k', 'silindi'), 'silindi');
    }],
    ['anahtar listesi', async () => {
      const s = await make();
      await s.set('a', 1);
      await s.set('b', 2);
      assert.deepEqual((await s.keys()).sort(), ['a', 'b']);
    }],
    ['art arda yazmalar sırayla uygulanır', async () => {
      const s = await make();
      await Promise.all(Array.from({ length: 20 }, (_, i) => s.set('sira', i)));
      assert.equal(await s.get('sira', -1), 19);
    }],
    ['büyük değer (2 MB)', async () => {
      const s = await make();
      const big = 'x'.repeat(2 * 1024 * 1024);
      const res = await s.set('buyuk', { html: big });
      if (s.kind === 'localstorage') return; // tarayıcıdaki ~5 MB sınıra takılabilir; sözleşme yalnız reddetmemesini ister
      assert.deepEqual(res, { ok: true });
      assert.equal((await s.get('buyuk', null)).html.length, big.length);
    }],
  ];
}
