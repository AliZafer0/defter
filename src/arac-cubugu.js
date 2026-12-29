// Araç çubuğu klavye düzeni (WAI-ARIA APG "Toolbar"): çubuk sekme sırasında tek duraktır; içinde
// ←/→ (dikey çubukta ↑/↓), Home ve End ile gezilir. Odak alabilen tek öğe tabindex="0", ötekiler "-1"
// ("dolaşan tabindex"); çubuğa yeniden gelindiğinde en son kalınan öğeye dönülür. Açılır listede
// (select) ↑/↓ seçimi değiştirir, ←/→ yine çubukta gezer. Kapalı, gizli ya da görünmeyen öğeler atlanır.

/** Çubukta odaklanabilecek öğeler (sıra belge sırasıdır). */
export const ODAKLANIR = 'button, select, input:not([type="hidden"]), a[href], [role="button"], [role="checkbox"]';

/**
 * Basılan tuşa göre gidilecek sıra. Gezinme tuşu değilse null.
 * @param {number} i      şu anki sıra (bulunamadıysa -1)
 * @param {number} n      öğe sayısı
 * @param {string} key    KeyboardEvent.key
 * @param {{dikey?: boolean, secimKutusu?: boolean, rtl?: boolean}} [o]
 * @returns {number|null}
 */
export function sonrakiSira(i, n, key, { dikey = false, secimKutusu = false, rtl = false } = {}) {
  if (n === 0) return null;
  const ileri = dikey ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight';
  const geri = dikey ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft';
  // Açılır liste kendi ↑/↓ tuşlarını kullanır; yatay çubukta bunlara karışılmaz.
  if (secimKutusu && (key === 'ArrowUp' || key === 'ArrowDown') && !dikey) return null;
  if (key === ileri) return i < 0 ? 0 : (i + 1) % n;
  if (key === geri) return i < 0 ? n - 1 : (i - 1 + n) % n;
  if (key === 'Home') return 0;
  if (key === 'End') return n - 1;
  return null;
}

/** Öğe şu an kullanılabilir mi (kapalı ya da gizli değil). */
export function kullanilir(el) {
  if (el.disabled || el.closest('[hidden], [inert]')) return false;
  if (typeof el.checkVisibility === 'function') return el.checkVisibility();
  return el.getClientRects?.().length !== 0;
}

/**
 * Bir araç çubuğunu kurar.
 * @param {HTMLElement} cubuk  role="toolbar" taşıyan öğe
 * @param {{onEscape?: () => void}} [o]
 * @returns {{oge: () => HTMLElement[], odakla: (hangi?: 'ilk'|'son'|'kalinan') => void, yenile: () => void}}
 */
export function aracCubugu(cubuk, { onEscape } = {}) {
  let kalinan = null;
  const oge = () => [...cubuk.querySelectorAll(ODAKLANIR)].filter(kullanilir);

  /** tabindex'leri düzelt: yalnız `secili` (ya da en son kalınan, yoksa ilk) 0 olur. */
  function yenile(secili = null) {
    const liste = oge();
    const hedef = secili && liste.includes(secili) ? secili : kalinan && liste.includes(kalinan) ? kalinan : liste[0];
    for (const el of cubuk.querySelectorAll(ODAKLANIR)) el.tabIndex = el === hedef ? 0 : -1;
    return hedef;
  }

  cubuk.addEventListener('focusin', (e) => {
    const el = e.target.closest(ODAKLANIR);
    if (!el || !cubuk.contains(el)) return;
    kalinan = el;
    yenile(el);
  });

  cubuk.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && onEscape) {
      e.preventDefault();
      onEscape();
      return;
    }
    const liste = oge();
    const etkin = document.activeElement;
    // Yazı girilen alanda (renk dışında) ←/→ imleci oynatır, çubukta gezmez.
    if (etkin?.matches?.('input:not([type="color"]):not([type="checkbox"]):not([type="radio"])')) return;
    const sira = sonrakiSira(liste.indexOf(etkin), liste.length, e.key, {
      dikey: cubuk.getAttribute('aria-orientation') === 'vertical',
      secimKutusu: etkin?.tagName === 'SELECT',
      rtl: getComputedStyle(cubuk).direction === 'rtl',
    });
    if (sira === null) return;
    e.preventDefault();
    liste[sira].focus();
  });

  yenile();
  return {
    oge,
    yenile: () => void yenile(),
    odakla(hangi = 'kalinan') {
      const liste = oge();
      const el = hangi === 'ilk' ? liste[0] : hangi === 'son' ? liste.at(-1) : yenile();
      el?.focus();
    },
  };
}
