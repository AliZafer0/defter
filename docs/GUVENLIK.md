# Güvenlik notları

Defter tarayıcıda çalışır, sunucu tarafı yoktur. Belgeler kullanıcının kendi tarayıcısında (IndexedDB) durur.
Dışarıdan gelen her şey güvenilmez sayılır: yapıştırılan HTML, açılan dosya, yedek dosyası, depodan okunan kayıt.

## İçerik Güvenliği Politikası (CSP)

`index.html` içinde meta CSP vardır. Sunucu üstbilgi göndermese de (düz statik barındırma, GitHub Pages) şu sınırlar geçerlidir:

```
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:;
font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'
```

Satır içi betik ve olay özniteliği (`onerror=`, `onfocus=`…) çalışmaz. `frame-ancestors` meta ile verilemez; çerçeveye
alınmayı önlemek için sunucuda aynı politikayı `frame-ancestors 'none'` ekiyle üstbilgi olarak gönder:

```apache
Header always set Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
```

İki politika birlikte gelirse tarayıcı ikisini de uygular (kesişim).

## Yedek dosyası

`src/yedek.js` `readBackup()` dosyayı güvenilmez sayar:

- Belge kimliği `^[a-z0-9]{6,32}$`, görsel anahtarı SHA-256 olmalı; uymayan kayıt atlanır.
- Sürüm kimliği `^[A-Za-z0-9_-]{1,40}$` (`history.js` `SURUM_KIMLIGI`) olmalı ve belgede tek olmalı. Uymayan kimlik
  atılmaz, zamandan yenisi verilir; sürüm kaybolmaz. Defter'in ürettiği kimlikler zaten bu biçimdedir, eski yedekler
  değişmeden döner.
- HTML geri yüklemede temizleyiciden (`sanitize.js`) geçer, görseller içerikten yeniden kimlik alır.

Sürüm listesi HTML dizgesiyle kurulmaz; kimlik ve başlık DOM özelliklerine (`dataset`, `textContent`) yazılır. Böylece
depoda daha önceden kalmış biçim dışı bir kimlik de arayüzde öznitelik dışına taşamaz.

## Bul-değiştir ve düzenli ifadeler (ReDoS)

Düzenli ifade kipinde kullanıcının yazdığı ifade çalışır. İki katmanlı koruma vardır:

1. **Statik denetim** (`find.js` `ifadeRiski`): şu ifadeler hiç çalıştırılmaz, arama kutusunda `!` ve nedeni görünür.
   - sınırsız (`*`, `+`, `{n,}`) ya da birden çok kez (`{2}`, `{2,5}`) yinelenen grubun içinde yineleyici varsa: `(a+)+`, `(.*a){12}`
   - sınırsız yinelenen grubun içinde seçenek (`|`) varsa: `(a|aa)*`. Seçenekleri karakter sınıfıyla yaz: `[ab]+`
   - aynı kapsamda dört ya da daha çok sınırsız yineleyici: `.*.*.*.*x`
   - 300 karakterden uzun ifade
2. **Süre sınırlı deneme** (`src/ifade-isci.js`): statik denetimi geçen ifade önce bir Web Worker'da, belgenin aynı
   metinleri üzerinde çalıştırılır. 1,5 saniyede bitmezse işçi sonlandırılır, ifade o belgede aranmaz ve sayfa donmaz.
   Bu, statik olarak yakalanamayan polinom yavaşlıkları (çok uzun paragrafta `a.*b`) durdurur. Sonuç sorgu,
   seçenekler ve metin için saklanır; metin değişince yeniden denenir. **Tümünü değiştir** de bu onayı bekler.

Düz metin araması (düzenli ifade kapalı) kaçışlanmış metin aradığı için bu denetimlere girmez.

## Testler

- `test/guvenlik.test.js`: kötü niyetli sürüm kimlikleri, eski yedek uyumu, ReDoS kalıpları, meta CSP.
- `test/tarayici/calistir.mjs` (`npm run test:tarayici`): başsız Chromium'da, yayındaki CSP üstbilgisiyle:
  kötü niyetli yedeği arayüzden geri yükler, geçmiş listesindeki her düğmeye odaklanıp tıklar, yük çalışmamalı;
  60 bin karakterlik paragrafta `(a+)+$` ve `a.*b` arar, sayfa 300 ms'den uzun donmamalı; temizleyicinin 104 XSS
  vektörü; IndexedDB sözleşmesi; klavye; service worker kabuğu; masaüstü ve telefon görünümünde taşma ve axe-core.
