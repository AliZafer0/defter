// Belge listesi kenar çubuğu: süzme ve görünüm metinleri saf işlevlerdir (Node'da sınanır), çizim DOM'a.
//
// Liste en son değişen belgeden başlar. Arama başlıkta, büyük/küçük harf ve Türkçe harf farkı
// gözetmeden yapılır ("ışık" ile "ISIK" eşleşir). Başlıksız belge "Adsız belge" görünür.

export const UNTITLED = 'Adsız belge';

/** Türkçe harfleri sadeleştirip küçültür: arama için. */
export function fold(s) {
  return String(s ?? '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşüâîû]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' })[c])
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
}

/**
 * Belgeleri süzer ve sıralar (en son değişen önce).
 * @param {{ id: string, title: string, updated: number }[]} docs
 * @param {string} [query]
 */
export function filterDocs(docs, query = '') {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return [...docs]
    .filter((d) => {
      const t = fold(d.title || UNTITLED);
      return words.every((w) => t.includes(w));
    })
    .sort((a, b) => b.updated - a.updated);
}

/** Liste için kısa zaman: bugün "14:05", dün "dün 14:05", bu yıl "3 Ara", önceki yıllar "3 Ara 2025". */
export function shortTime(at, now = Date.now()) {
  const d = new Date(at);
  const n = new Date(now);
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const hm = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const diff = Math.round((day(n) - day(d)) / 86_400_000);
  if (diff === 0) return hm;
  if (diff === 1) return `dün ${hm}`;
  const opts = { day: 'numeric', month: 'short', ...(d.getFullYear() !== n.getFullYear() ? { year: 'numeric' } : {}) };
  return d.toLocaleDateString('tr-TR', opts);
}

/**
 * Kenar çubuğunu bağlar.
 * @param {object} o
 * @param {HTMLElement} o.root          <aside>
 * @param {() => {id: string, title: string, updated: number}[]} o.docs  dizindeki belgeler
 * @param {() => string} o.active       açık belgenin kimliği
 * @param {(id: string) => void} o.onOpen
 * @param {() => void} o.onCreate
 * @param {Storage|null} [o.prefs]      açık/kapalı tercihi (localStorage)
 */
export function createSidebar({ root, docs, active, onOpen, onCreate, prefs = globalThis.localStorage ?? null }) {
  const list = root.querySelector('#belge-listesi');
  const search = root.querySelector('#belge-ara');
  const count = root.querySelector('#belge-sayisi');
  const empty = root.querySelector('#belge-yok');
  const toggle = document.querySelector('#kenar-dugme');
  const narrow = matchMedia('(max-width: 720px)');
  const PREF = 'defter:kenar';

  function render() {
    const all = docs();
    const shown = filterDocs(all, search.value);
    const current = active();
    count.textContent = all.length.toLocaleString('tr-TR');
    const items = shown.map((d) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'belge';
      b.dataset.id = d.id;
      if (d.id === current) b.setAttribute('aria-current', 'true');
      const t = document.createElement('span');
      t.className = 'belge-ad';
      t.textContent = d.title || UNTITLED;
      if (!d.title) t.classList.add('adsiz');
      const time = document.createElement('time');
      time.dateTime = new Date(d.updated).toISOString();
      time.textContent = shortTime(d.updated);
      b.append(t, time);
      li.append(b);
      return li;
    });
    list.replaceChildren(...items);
    empty.hidden = shown.length > 0;
    empty.textContent = search.value.trim() ? `“${search.value.trim()}” başlıklı belge yok.` : '';
  }

  function setOpen(open, remember = true) {
    document.body.classList.toggle('kenar-acik', open);
    toggle?.setAttribute('aria-expanded', String(open));
    if (remember && !narrow.matches) prefs?.setItem(PREF, open ? '1' : '0');
    if (open && narrow.matches) root.querySelector('[aria-current="true"]')?.focus();
  }
  const isOpen = () => document.body.classList.contains('kenar-acik');

  list.addEventListener('click', (e) => {
    const b = e.target.closest('.belge');
    if (!b || b.disabled) return;
    if (b.dataset.id !== active()) onOpen(b.dataset.id);
    if (narrow.matches) setOpen(false);
  });
  // Ok tuşlarıyla listede gezinme
  list.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const buttons = [...list.querySelectorAll('.belge')];
    const i = buttons.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    buttons[Math.max(0, Math.min(buttons.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus();
  });
  search.addEventListener('input', render);
  search.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      list.querySelector('.belge')?.focus();
    } else if (e.key === 'Enter') {
      list.querySelector('.belge')?.click();
    } else if (e.key === 'Escape' && search.value) {
      e.stopPropagation();
      search.value = '';
      render();
    }
  });
  root.querySelector('#belge-yeni').addEventListener('click', () => {
    search.value = '';
    onCreate();
    if (narrow.matches) setOpen(false);
  });
  toggle?.addEventListener('click', () => setOpen(!isOpen()));
  document.querySelector('#kenar-perde')?.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === '\\') {
      e.preventDefault();
      setOpen(!isOpen());
      if (isOpen()) search.focus();
    } else if (e.key === 'Escape' && isOpen() && narrow.matches) {
      setOpen(false);
      toggle?.focus();
    }
  });
  narrow.addEventListener('change', () => setOpen(!narrow.matches && prefs?.getItem(PREF) !== '0', false));

  setOpen(!narrow.matches && prefs?.getItem(PREF) !== '0', false);
  render();
  return { render, setOpen };
}
