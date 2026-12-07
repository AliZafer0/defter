<div align="center">

<img src="docs/kapak.jpg" alt="Defter: krem kâğıt üzerinde başlık, liste ve renklendirilmiş bir kod bloğu" width="100%">

# Defter

**Tarayıcıda çalışan, bağımlılıksız zengin metin editörü.**<br>
Şablonlar, kod vurgulama, bul-değiştir, otomatik kayıt ve sürüm geçmişi.

[![Canlı](https://img.shields.io/badge/canl%C4%B1-demo-d6a756?style=flat-square)](https://defter.execore.cloud)
[![CI](https://img.shields.io/github/actions/workflow/status/AliZafer0/defter/ci.yml?branch=main&style=flat-square&label=testler)](https://github.com/AliZafer0/defter/actions/workflows/ci.yml)
[![Bağımlılık](https://img.shields.io/badge/ba%C4%9F%C4%B1ml%C4%B1l%C4%B1k-0-9b2a22?style=flat-square)](#yapı)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-263b5e?style=flat-square)](LICENSE)

</div>

---

Kurulum gerektirmeyen sade bir yazı defteri: tek bir HTML sayfası ve birkaç ES modülü. Kütüphane, derleme adımı ya da sunucu tarafı yok. Yazdıkların kendiliğinden kaydedilir ve yalnız kendi tarayıcında kalır; hiçbir şey bir sunucuya gönderilmez.

🌐 [Canlı demo](https://defter.execore.cloud) · 🐙 [@AliZafer0](https://github.com/AliZafer0) · 🧶 [Tezgâh](https://github.com/AliZafer0/tezgah)

## Sahne

- **Biçimlendirme:** başlıklar, alıntı, kalın/italik/altı ve üstü çizili, yazı boyutu, yazı ve vurgu rengi, listeler, hizalama, yatay çizgi. Geri al ve yinele bütün işlemlerde çalışır.
- **Şablonlar:** mektup, toplantı notu, günlük, makale, teknik not, yapılacaklar.
- **Kod vurgulama:** yorum, metin, sayı ve anahtar sözcükler renklenir (JS, PHP, Python, SQL, C ailesi). Blokta `Tab` iki boşluk, `Ctrl+Enter` bloktan çıkış.
- **Bul ve değiştir:** büyük/küçük harf, Türkçe harflerle tam sözcük, düzenli ifade; eşleşmeler sayfada boyanır.
- **Otomatik kayıt ve sürüm geçmişi:** her değişiklik bir saniye içinde kaydedilir. Beş dakikada bir kendiliğinden, `Ctrl+S` ile istediğin an sürüm alınır; son 30 sürüm önizlenip geri yüklenebilir.
- **Görseller:** düğmeyle, sürükle-bırakla ya da yapıştırarak; büyük görseller 1600 piksele küçültülür, tıklayınca hizalama ve genişlik seçenekleri çıkar.
- **Dosya:** HTML ya da düz metin olarak indir, HTML/metin dosyası aç, yazdır ya da PDF'e kaydet.
- **Koyu tema:** sistem ayarına uyar.

## Atölye

- **Komutlar:** Biçimlendirme tarayıcının düzenleme komutlarıyla (`document.execCommand`) yapılır. Bu API eski sayılsa da bütün güncel tarayıcılarda çalışır ve geri al yığınını korumanın bağımlılıksız tek yoludur.
- **Temizleyici:** Dışarıdan giren her HTML (yapıştırma, dosya açma, depodan okuma, sürüm önizlemesi) [`src/sanitize.js`](src/sanitize.js) içindeki izin listesinden geçer. Betikler, olay öznitelikleri, `javascript:` bağlantıları, iframe ve gömülü nesneler atılır; stillerden yalnız renk, boyut ve hizalama gibi zararsız özellikler kalır.
- **Bul-değiştir:** Arama HTML'de değil metin düğümlerinde yapılır; etiketlere ve özniteliklere hiç dokunulmaz. Eşleşmeler CSS Custom Highlight API ile boyanır.
- **Güvenli geri dönüş:** Riskli işlemlerden (tümünü değiştir, dosya açma, yeni belge, sürüme dönme) önce kendiliğinden sürüm alınır.
- **Kod renklendirici:** Tek bir düzenli ifadeyle yorumları, metinleri, sayıları ve sözcükleri ayırır, çıktıyı kaçışlı HTML olarak üretir ([`src/highlight.js`](src/highlight.js)).
- **Sınırlar:**
  - Birden fazla biçim parçasına bölünmüş metin (yarısı kalın bir sözcük gibi) tek eşleşme sayılmaz.
  - `localStorage` çoğu tarayıcıda yaklaşık 5 MB'tır. Depo dolarsa Defter uyarır; önemli belgeleri **İndir** ile yedekle.

## Yapı

```text
defter/
├─ index.html          sayfa, araç çubuğu ve pencereler (<dialog>)
├─ assets/defter.css   görünüm, koyu tema, yazdırma
├─ src/
│  ├─ main.js          editör: komutlar, kayıt, görseller, pencereler, bul-değiştir
│  ├─ sanitize.js      HTML izin listesi
│  ├─ highlight.js     kod renklendirici (saf işlev)
│  ├─ find.js          arama kalıbı ve metin düğümleri
│  ├─ history.js       sürüm geçmişi (saf işlevler)
│  └─ templates.js     şablonlar
├─ docs/sorunlar.md    bilinen sorunlar ve test eksikleri
├─ test/               node:test birim testleri
└─ CHANGELOG.md        sürüm geçmişi
```

Derleme yok. ES modülleri `file://` üzerinden yüklenmediği için herhangi bir statik sunucu yeterli:

```bash
git clone https://github.com/AliZafer0/defter.git
cd defter
npm start          # python3 -m http.server 8080 → http://localhost:8080
npm test           # node --test (Node 20+)
```

## Emek

- Kod **[MIT](LICENSE)** lisanslıdır; dilediğin gibi kullan, değiştir, paylaş.
- Hata, öneri ya da yeni bir fikir için [Issues](https://github.com/AliZafer0/defter/issues) açık.
- Üçüncü taraf kod yok; simgeler satır içi SVG, yazı tipleri sistemden.

<div align="center">
<br>
<sub>satır satır yazıldı</sub>
</div>

<!--
   ┌───────────────────────────┐
   │  S  ·  A  ·  Y  ·  E      │
   │  Sahne Atölye Yapı Emek   │
   └───────────────────────────┘
-->
