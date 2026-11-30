// Hazır şablonlar. İçerik editöre imlecin olduğu yere eklenir.

export const TEMPLATES = [
  {
    id: 'mektup',
    title: 'Mektup',
    desc: 'Tarih, hitap, gövde ve imza',
    html: `<p style="text-align: right">${new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
<p>Sevgili …,</p>
<p>Mektubunun ilk paragrafı.</p>
<p>Sevgiyle,<br>…</p>`,
  },
  {
    id: 'toplanti',
    title: 'Toplantı notu',
    desc: 'Katılımcılar, gündem, kararlar, yapılacaklar',
    html: `<h2>Toplantı notu</h2>
<p><strong>Tarih:</strong> … · <strong>Katılımcılar:</strong> …</p>
<h3>Gündem</h3>
<ol><li>…</li><li>…</li></ol>
<h3>Kararlar</h3>
<ul><li>…</li></ul>
<h3>Yapılacaklar</h3>
<table><thead><tr><th>İş</th><th>Sorumlu</th><th>Tarih</th></tr></thead><tbody><tr><td>…</td><td>…</td><td>…</td></tr></tbody></table>`,
  },
  {
    id: 'gunluk',
    title: 'Günlük',
    desc: 'Bugün, düşünceler, yarın',
    html: `<h2>${new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
<h3>Bugün</h3><p>…</p>
<h3>Aklımda kalan</h3><blockquote><p>…</p></blockquote>
<h3>Yarın</h3><ul><li>…</li></ul>`,
  },
  {
    id: 'yazi',
    title: 'Makale',
    desc: 'Başlık, giriş, ara başlıklar, sonuç',
    html: `<h1>Başlık</h1>
<p><em>Bir cümlelik özet.</em></p>
<h2>Giriş</h2><p>…</p>
<h2>Ara başlık</h2><p>…</p>
<h2>Sonuç</h2><p>…</p>`,
  },
  {
    id: 'teknik',
    title: 'Teknik not',
    desc: 'Sorun, çözüm ve kod örneği',
    html: `<h2>Sorun</h2><p>…</p>
<h2>Çözüm</h2><p>…</p>
<pre><code data-lang="js">function ornek(girdi) {
  return girdi * 2; // açıklama
}</code></pre>`,
  },
  {
    id: 'liste',
    title: 'Yapılacaklar',
    desc: 'Öncelik sırasıyla iş listesi',
    html: `<h2>Yapılacaklar</h2>
<h3>Önemli</h3><ol><li>…</li></ol>
<h3>Sonra</h3><ul><li>…</li></ul>`,
  },
];
