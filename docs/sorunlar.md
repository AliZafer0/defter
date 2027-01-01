# Sorun listesi

v0.1.0 kod incelemesinde bulunanlar (7 Aralık 2026). Her madde düzeltildiğinde işaretlenir ve CHANGELOG'a yazılır. Yeni bir sorun bulursan [Issues](https://github.com/AliZafer0/defter/issues) üzerinden de bildirebilirsin.

Önem: **yüksek** veri kaybı ya da güvenlik · **orta** kenar durumda yanlış davranış · **düşük** temizlik ya da iyileştirme.

## Hatalar ve riskler

- [x] **yüksek · İki sekme birbirini ezer.** _(Düzeltildi: tek yazar. Kilidi tutan sekme yazar, ötekiler salt okunur izler ve kayıtları canlı alır; "Burada düzenle" ile devralınır. Ayrıntı `src/tabs.js`.)_ Aynı tarayıcıda Defter iki sekmede açıksa, her biri kendi içeriğini aynı anahtara yazar; son kaydeden ötekinin yazdıklarını siler. `storage` olayı dinlenmiyor. Çözüm: başka sekmede değişiklik olunca uyarmak ve sekmeler arası kilit (BroadcastChannel).
- [x] **orta · Geçmiş sessizce kısalıyor.** _(Düzeltildi: atılan sürüm sayısı bildiriliyor, yalnız kota hatasında atılıyor.)_ Depo dolunca sürüm geçmişi kaydedilene kadar yarıya indiriliyor; eski sürümler kullanıcıya söylenmeden siliniyor. Çözüm: kaç sürümün atıldığını bildirmek.
- [x] **orta · Görsel araç çubuğu hiç gizlenmiyordu.** _(Düzeltildi.)_ `.gorsel-bar` için verilen `display: flex`, `hidden` özniteliğini eziyordu; görsel seçili değilken de sayfanın altında boş bir çubuk duruyordu.
- [x] **orta · Görseller depoyu hızla doldurur.** _(Düzeltildi: depo IndexedDB'ye geçti; görseller belgeden ayrı, içerik özetiyle bir kez saklanıyor, kullanılmayanlar siliniyor.)_ Görseller belgeye base64 olarak gömülüyor ve her sürümde tekrar saklanıyor; ~5 MB'lık localStorage birkaç görselle doluyor. Çözüm: IndexedDB ve görselleri ayrı saklama (yol haritası Faz 01).
- [ ] **orta · `execCommand` kullanımdan kalkmış bir API.** Bugün bütün tarayıcılar destekliyor ama standart dışı. Uzun vadede kendi komut katmanı (Input Events, Selection API) gerekecek.
- [ ] **düşük · Düzenli ifadede donma.** Bul-değiştir'e yazılan felaket geri izlemeli bir ifade (örneğin `(a+)+$`) sekmeyi dondurabilir. Çözüm: uzun metinde aramayı parçalara bölmek ya da uyarmak.
- [ ] **düşük · Tam sözcük araması eski Safari'de çalışmıyor.** Geriye bakış (lookbehind) Safari 16.4'ten önce desteklenmiyor; kalıp kurulamıyor ve arama sessizce sonuçsuz kalıyor. Çözüm: hata mesajı ya da geriye bakışsız yedek kalıp.
- [ ] **düşük · Tablo hücre öznitelikleri denetlenmiyor.** `colspan` ve `rowspan` değerlerinin sayı olup olmadığına bakılmıyor (zararsız ama gereksiz veri).
- [ ] **düşük · Bağıl bağlantılar atılıyor.** Temizleyici yalnız `http`, `https`, `mailto` ve `#` bağlantılarını tutuyor; `sayfa.html` gibi bağıl bağlantılar açılan dosyalarda kayboluyor. Bilinçli bir seçim; README'de belirtilmeli.

- [ ] **düşük · Eski localStorage kopyası kalıyor.** Göçten sonra `localStorage`'daki eski veri bilinçli olarak silinmiyor. IndexedDB sonradan açılamazsa editör bu eski kopyaya düşer. Göç birkaç sürüm sorunsuz çalıştıktan sonra yedek temizlenmeli.

## Bilinen sınırlar (yol haritasında)

- [x] Biçimlere bölünmüş metinde (örneğin yarısı kalın bir sözcük) bul-değiştir eşleşmiyor (Faz 03). Çözüldü: metin koşuları (`textRuns`, `runMatches`).
- [x] Tek belge; belge listesi yok (Faz 01). Çözüldü: `documents.js`, kenar çubuğu.
- [x] Markdown içe ve dışa aktarma yok (Faz 02). Çözüldü: `markdown.js`, `markdown-oku.js`.
- [ ] **Büyük belgede açılış.** 100 bin sözcüklük belge açılırken tarayıcı bütün belgenin yerleşimini bir kez hesaplar: 0,4–0,8 saniyelik tek bir uzun görev. Yazarken takılma yok (README, "Büyük belgeler"). Bloklara `content-visibility: auto` vermek yazmayı biraz daha hızlandırıyor (tuş → ekran ortancası 57 → 41 ms), ama yazdırmayı, kaydırma çubuğunu ve ana hattın konum hesabını etkileyebileceği için alınmadı.

## Test eksikleri

- [x] `sanitize.js` için test yok. *(Kapandı: `test/tarayici/temizleyici.html` 104 vektörü gerçek tarayıcıda çalıştırır, `test/temizleyici.test.js` listeyi denetler.)* En kritik modül bu; Node'da `DOMParser` olmadığı için tarayıcıda çalışan bir test sayfası ya da başsız tarayıcı testi gerekiyor. Bilinen XSS vektörleri (olay öznitelikleri, `javascript:` bağlantıları, SVG, `srcdoc`, stil içinde `url()`) tek tek denenmeli.
- [ ] `templates.js` için test yok (her şablonun temizleyiciden değişmeden geçtiği denetlenmeli).
