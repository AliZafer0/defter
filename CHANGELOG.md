# Değişiklik günlüğü

Bu dosya [Keep a Changelog](https://keepachangelog.com/tr-TR/1.1.0/) düzenini, sürüm numaraları [Anlamsal Sürümleme](https://semver.org/lang/tr/)'yi izler.

## [Yayımlanmadı]

### Güvenlik

- Tablo düzenleme: yeniden yazılan tablo HTML'i `sanitize()`'dan geçer; hiza değeri yalnız `left`, `center`, `right`, `justify` olabilir.

### Eklendi

- Bağlantısız açılma: `sw.js` service worker'ı uygulama kabuğunu sürüm adlı önbelleğe alır. Sayfa önce ağdan istenir, bağlantı yoksa (ya da 4 saniyede yanıt gelmez, sunucu hata verirse) önbellekteki kabuk açılır; modüller ve stil önbellekten gelir. Sürüm, service worker adresinin `?v=` ekinden okunur; yayın betiği eki yazar, yeni yayın eski önbellekleri siler. Yalnız Defter'in kapsamındaki GET isteklerine karışılır, dış görseller önbelleğe alınmaz. Kayıt yalnız HTTPS'te (`pwa.js`: `swKaydet`, `swUygun`); bağlantı kopunca ve gelince duyurulur (`baglantiIzle`). 10 test.
- Uygulama olarak kurulum: `manifest.webmanifest` (Türkçe ad, `standalone`, açık ve koyu tema rengi, `productivity`), `assets/ikon/` altında SVG asıllar ve PNG simgeler (`any` 32/192/512, `maskable` 192/512, tek renkli, `apple-touch-icon`), "Yeni belge" kısayolu (`?eylem=yeni`), `.md`/`.html`/`.txt` için dosya ilişkilendirmesi (`launchQueue`, en çok 10 dosya, **Aç** ile aynı yol), kurulum penceresi için geniş ve dar ekran görüntüleri. Tarayıcı öneriyorsa üst çubukta **Uygulama olarak kur** düğmesi (`src/pwa.js`). Sekme simgesi `data:` adresinden dosyaya taşındı. Testler: manifesto alanları ve kapsam, simge ve ekran görüntüsü boyutları (PNG/JPEG başlığından), maskable güvenli alan, kısayol, dosya açma ve kurulum düğmesi (`test/pwa.test.js`, 9 test).
- Erişilebilirlik denetimi. Araç çubukları WAI-ARIA düzeninde (`src/arac-cubugu.js`): sekme sırasında tek durak, ←/→/Home/End ile gezinme, son kalınan araca dönüş; <kbd>Alt</kbd>+<kbd>F10</kbd> metinden çubuğa (tablo ve görsel çubuğu dahil), <kbd>Esc</kbd> seçimi koruyarak metne. Duyurular ayrı gizli canlı bölgeden; otomatik kayıt artık ekran okuyucuya okunmuyor. Görsel klavyeyle (<kbd>Shift</kbd>+ok) seçilir; görsel çubuğunda adlı düğmeler, hiza/genişlik durumu ve **Açıklama** (alternatif metin) penceresi. **Metne geç** bağlantısı, görünmez `h1`, araç çubuğu ve odak çubuğu adlı bölgelerde, metin alanı `div` (`article`'da `textbox` rolü geçersizdi) ve kısayol ipucu. Liste düğmeleri SVG simgeli. Karşıtlık: vurgu `#a04a18`, soluk `#716150`, kod yorumu `#a39a8d` (en az 4.5:1). Kısayol penceresinde "Araç çubukları" grubu. axe-core ile aydınlık ve koyu temada ihlal yok.
- Klavye kısayolları penceresi (`Ctrl+/`, yazı alanı dışında `?`): 7 grupta 35 kısayol, arama (iş, bağlam, tuş adı; `ctrl+s` birebir), Mac'te `⌘ ⇧ ⌥`. Kısayollar tek kaynaktan (`src/kisayollar.js`) çizilir; aynı bağlamda çakışan tuşu test yakalar (5 test). Yardım penceresindeki elle yazılmış tablo kaldırıldı, yerine bu pencereye bağlantı kondu.
- Odak modu (`Ctrl+Shift+F`, üst çubukta düğme): araçlar gizlenir, yazılan paragraf öne çıkar, daktilo kaydırma imleç satırını ekranın üçte biri dolayında tutar; tam ekran, `Esc` ile çıkış, seçenekler hatırlanır (`src/odak.js`, 4 test). Soluklaştırma belgeye iz bırakmaz.
- Sayım ve yazma hedefi: alt çubukta sözcük, okuma süresi ve seçili sözcükler; ayrıntı penceresinde karakter, boşluksuz karakter, cümle, paragraf, sesli okuma süresi ve bu oturumdaki değişim (`Ctrl+Shift+L`). Belge başına sözcük hedefi, alt çubukta ilerleme çizgisi ve hedefe ulaşınca bildirim (`src/sayim.js`, 6 test).
- Belge ana hattı: sağ panelde başlıklardan numaralı ağaç (`Ctrl+Shift+O`; telefonda çekmece). Tıklayınca başlığa gider; okunan ya da yazılan bölüm işaretlenir; alt başlıklar katlanır. Panel ağaç (tree) rolüyle oklarla gezilir: `←`/`→` katlar, açar; `Enter` başlığa götürür. Bölüm alt başlıklarıyla birlikte **Yukarı**/**Aşağı** ya da `Alt+Shift+↑`/`↓` ile kardeşiyle yer değiştirir, üst başlığın dışına çıkmaz, tek `Ctrl+Z` ile geri alınır (`src/anahat.js`: `anaHat`, `gorunur`, `etkinBaslik`, `blokBasligi`, `bolum`, `bolumTasi`). Açık/kapalı tercihi hatırlanır; yazdırırken gizlenir.
- Tablo düzenleme: imleç hücredeyken tablonun üstünde çubuk çıkar. Üste/alta satır, sola/sağa sütun ekleme; satır ve sütun silme; satırı yukarı/aşağı, sütunu sola/sağa taşıma; sütun hizalama (sol, orta, sağ); başlık satırını açıp kapatma; tabloyu silme. `Ctrl+Enter` alta satır, `Ctrl+Shift+Enter` sağa sütun, `Alt+F10` çubuğa geçiş (oklar, `Esc`). Her işlem tek `Ctrl+Z` ile geri alınır (tablo modele okunur, saf işlevle değişir, tek `insertHTML` ile yerine konur: `duzle`, `satirEkle`, `sutunEkle`, `satirSil`, `sutunSil`, `satirTasi`, `sutunTasi`, `hizala`, `baslikDegistir`, `modeldenHtml`). Yeni satır sütunların hizasını alır; başlığın üstüne satır eklenmez; birleşik hücreli tabloda işlemler kapalıdır.
- Tablo ekleme: ▦ düğmesi ızgara seçici açar (fare ya da oklar, `Enter`; başlık satırı; **Başka boyut…** ile 100×20'ye kadar). Tablo başlık, liste, alıntı, kod bloğu ve tablo içine girmez, bloğun ardına eklenir; paragraf ortasında paragrafı böler. İmleç ilk hücreye geçer, `Ctrl+Z` tek adımda geri alır. Tabloda `Tab`/`Shift+Tab` hücreler arasında gezer, son hücrede `Tab` tablodan çıkar. Sekmeyle ayrılmış metin (Excel, tırnaklı hücreler dahil) ve Markdown tablo metni yapıştırınca tablo olur (`src/tablo.js`).
- Biçime bölünmüş metinde bul-değiştir: paragraf içindeki metin düğümleri birleştirilerek aranır (`textRuns`, `runMatches`); `ka<b>lem</b>` içinde "kalem" bulunur, blok sınırı, `<br>` ve görsel aşılmaz. Tümünü değiştirme yeni metni ilk parçanın biçimine yazar, boşalan biçim etiketlerini kaldırır (`applyEdits`). Düzenli ifade kipinde `$1`, `$<ad>`, `$&`, `$$` (`expandReplacement`). Büyük/küçük harfe duyarsız aramada Türkçe katlama (`foldTr`): "istanbul" "İstanbul"u bulur.
- Yedekten geri yükleme: **Yedekten yükle** ya da **Aç** ile seçilen `.json` yedek (`readBackup`, `compareBackup`, `restoreBackup`). Pencere yedeğin tarihini, içeriğini ve buradakilerle çakışanları söyler. **Ekle**: buradaki belgeler kalır, yeni belgeler eklenir, içeriği farklı olanlar "(yedekten)" adıyla ayrıca eklenir, aynıları atlanır. **Değiştir**: yedekteki belgeler kimlik ve tarihleriyle yazılır, yedekte olmayanlar silinir; öncesinde o anki hâlin yedeği indirilir (seçilebilir). Yedek güvenilmez sayılır: biçim ve alanlar denetlenir, bozuk belge ve sürümler atlanıp bildirilir, HTML süzülür, görseller içerikten yeniden kimlik alır ve anışlar düzeltilir. Her yazım geri okunup doğrulanır (`Library.put`). Salt okunur sekmede kapalıdır.
- Bütün belgeleri tek dosyada yedekleme: Belgeler listesinin altındaki **Tümünü yedekle** (`src/yedek.js`). Her belge, sürüm geçmişi ve anılan görseller (`data:` olarak, her biri bir kez) tek bir `defter-yedek-YYYY-AA-GG.json` dosyasına iner. Editördeki kaydedilmemiş hal de yedeğe girer; salt okunur sekmede de çalışır. Depoda bulunamayan görseller `eksik` listesine yazılır ve bildirimde söylenir. Dosyada her belge bir satırdır; metin düzenleyicide göz atılabilir.
- Markdown gidiş-dönüş testleri (`test/gidis-donus.test.js`). Örnek derlemdeki her belge HTML → Markdown → HTML yolundan aynı çıkar. Tohumlu üreteçle kurulan 400 rastgele belgede ikinci dışa aktarma ilkiyle birebir aynıdır (sabit nokta) ve düz metin korunur. 500 "işaret yağmuru" denemesinde metindeki Markdown işaretleri kaçırılıp aynen geri okunur. Başarısız tohumlar `GD_AYRINTI` dosyasına yazılır.
- Markdown içe aktarma: **Aç** `.md` dosyalarını okur (`src/markdown-oku.js`). CommonMark blokları ve satır içi kuralları (ayraç yığınıyla vurgu, kaynak bağlantıları, kod parçaları, kaçırma, HTML varlıkları), GFM tabloları (hizalamayla), üstü çizili, çıplak bağlantılar ve görev kutuları. Ön bilgideki `title:` ya da baştaki 1. düzey başlık belge adı olur. Dönüştürülen ya da atılan öğeler açılış bildiriminde sayılır.
- Markdown olarak indirme (`.md` düğmesi, `src/markdown.js`). Başlıklar, paragraflar, kalın/eğik/üstü çizili (stilli `span` dahil), iç içe listeler, alıntı, dili korunan kod blokları, satır içi kod, bağlantı, görsel (gömülü), yatay çizgi ve GFM tabloları. Metindeki Markdown işaretleri kaçırılır. Altı çizili, işaretli, alt/üst simge ve birleşik hücreli tablolar HTML olarak kalır. Karşılığı olmayan biçimler (renk, yazı boyutu, hizalama, görsel hizası) atılır ve bildirimde sayılır.
- Belge işlemleri: kenar çubuğunda her belgenin `⋯` menüsü (klavyeyle oklar, `Esc`). **Yeniden adlandır** satırın içinde (`F2`; `Enter` kaydeder, `Esc` vazgeçer); açık belgede başlık kutusu da değişir. **Çoğalt** içeriği kopyalayıp "(kopya)", "(kopya 2)"… adlı yeni belgeyi açar; sürüm geçmişi kopyalanmaz, görseller paylaşılır. **Sil** (`Del`) belgenin adını ve sürüm sayısını gösteren bir onay ister; açık belge silinirse en son değişen öteki açılır, yalnız o belgede kullanılan görseller toplanır. Salt okunur sekmede menü kapalıdır. Başlıklar tek satıra indirilir ve 200 karakterle sınırlanır (`cleanTitle`).
- Depo katmanı `src/storage.js`. IndexedDB, `localStorage` ve bellek sürücüleri aynı sözleşmeyi uygular. Sırayla en iyisi seçilir; IndexedDB'de değerler JSON'a çevrilmeden (yapısal kopya) saklanır.
- Önceki sürümün `localStorage` verisi ilk açılışta IndexedDB'ye taşınır. Her değer yazıldıktan sonra geri okunup karşılaştırılır. Hedefte değeri olan anahtar ezilmez, eski kopya yedek olarak kalır, göç bir kez yapılır.
- Kalıcı depo izni isteği (`navigator.storage.persist`).
- Sekmeler arası tek yazar (`src/tabs.js`). Defter birden çok sekmede açıksa Web Locks kilidini tutan sekme yazar, ötekiler belgeyi salt okunur gösterir. Yazarın her kaydı BroadcastChannel ile duyurulur, izleyiciler belgeyi canlı yeniler. İzleyici sekmede "Burada düzenle" seçilirse yazar önce yazmayı keser ve kaydeder, sonra kilit devralana geçer; yazar yanıt vermezse kilit süre dolunca alınır. Yazar sekme kapanınca sıradaki sekme kendiliğinden yazar olur. Web Locks olmayan tarayıcıda başka sekmedeki kayıt çakışma olarak bildirilir ("Onu yükle" / "Benimkini koru").
- Çoklu belge veri modeli (`src/documents.js`). Her belge ve sürüm geçmişi kendi anahtarında, belge listesi ve açık belge bir dizinde. Tek belgeli eski düzen ilk açılışta doğrulanarak taşınır, eski anahtarlar yedek kalır; taşıma iki sekmede aynı anda başlasa da kilit altında bir kez yapılır. Bozuk ya da kayıp dizin belge anahtarlarından yeniden kurulur. Görsel toplama bütün belgeleri hesaba katar.
- Görseller belgeden ayrı saklanır (`src/images.js`). Belge ve sürümler görseli `gorsel:<sha256>` ile anar; görselin kendisi IndexedDB'de Blob olarak bir kez durur. Aynı görsel kaç sürümde geçerse geçsin tekrar saklanmaz. Hiçbir belge ya da sürümde anılmayan görseller kayıttan birkaç saniye sonra silinir. HTML indirmede görseller dosyanın içine gömülür.
- Eski kayıtlardaki gömülü (base64) görseller ilk açılışta depoya alınır; belge ve sürümler küçülür. Yapıştırılan ya da HTML dosyasından açılan gömülü görseller de aynı yolla saklanır.
- Belge listesi kenar çubuğu (`src/sidebar.js`): belgeler en son değişen üstte, başlıkta Türkçe harf farkı gözetmeyen arama, ok tuşlarıyla gezinme, `Ctrl+\` ile aç/kapat (tercih hatırlanır), telefonda soldan çekmece. Belgeler arası geçişte açık belge önce kaydedilir; izleyici sekmeler yazarın açtığı belgeye geçer.
- Depo sözleşme testleri (`test/storage-contract.js`): Node'da bellek ve `localStorage` için, tarayıcıda IndexedDB için (`test/tarayici/depo.html`) aynı denetimler çalışır.

### Düzeltildi

- Markdown çıktısında boş tablo hücreleri `<br>` olarak yazılıyordu (editörün yer tutucusu).
- Gidiş-dönüşte bulunanlar: 1. düzey başlıkla başlayan belgenin adı artık ön bilgiye (`title:`) yazılıp okunuyor; ön bilgi yalnız `---` satırının hemen ardından anahtar gelirse tanınıyor; belge başındaki yatay çizgi `***` yazılıyor; satır başındaki `>` hep kaçırılıyor; `<kbd>` içi kaçırılıyor; sert satır kırılması (`\`) vurgu işaretlerinin dışında kalıyor ve önündeki boşluk korunuyor; sondaki çift ters bölü atılmıyor; başlık sonundaki `#` kapanış işareti sanılmıyor; iç içe aynı biçim (`<s>` içinde `<s>`) tek sarmalayıcıya iniyor; boş ilk maddeli liste bitişik listeyle birleşmiyor; bütün hücreleri boş başlık satırı `<thead>` üretmiyor; yalnız yorumdan oluşan HTML blokları atılıyor; metindeki `"` gereksiz yere kaçırılmıyor.
- Kenar çubuğundaki belge işlem menüsü sayfa açılınca görünür kalıyordu (`display: grid` gizleme özniteliğini eziyordu).
- İki sekme birbirinin yazdıklarını eziyordu (sorun listesindeki yüksek önemli madde).
- Değişmeyen belge yine de yazılıyor ve "son değişiklik" saati ilerliyordu; artık içerik ve başlık aynıysa kayıt atlanır.
- Görsel araç çubuğu, görsel seçili değilken de sayfanın altında görünüyordu.
- Görseller her sürümde base64 olarak yeniden saklanıyor, depo birkaç görselle doluyordu.

### Değişti

- Sözcük sayımı boşluğa göre değil harf ve rakama göre yapılır: tek başına duran `—`, `…`, `•` artık sözcük sayılmaz. Sürüm geçmişindeki sayı da aynı kurala uyar. Sayım her tuşta değil karede bir yapılır.
- **Yeni** ve dosyadan **Aç** artık açık belgenin yerine yazmaz, yeni bir belge açar; açık belge zaten boşsa ikinci boş belge açılmaz.
- Karşılama metni yalnız ilk açılışta gösterilir.
- Depo dolunca atılan sürümlerin sayısı artık durum satırında bildiriliyor. Kota dışındaki yazma hatalarında sürüm atılmıyor.
- Hiçbir depo kullanılamıyorsa (bellek) kullanıcı, yazdıklarının saklanmayacağı konusunda uyarılıyor.

## [0.1.0] - 2026-12-07

İlk sürüm. Daha önceki TextEditor örneğinin baştan yazılmış hali.

### Eklendi

- Zengin metin editörü: başlıklar, alıntı, kalın/italik/altı ve üstü çizili, yazı boyutu, yazı ve vurgu rengi, listeler, hizalama, yatay çizgi; bütün işlemlerde geri al ve yinele.
- Şablonlar: mektup, toplantı notu, günlük, makale, teknik not, yapılacaklar.
- Kod blokları ve vurgulama (JS, PHP, Python, SQL, C ailesi); blokta `Tab` ve `Ctrl+Enter`.
- Bul ve değiştir: büyük/küçük harf, Türkçe harflerle tam sözcük, düzenli ifade; eşleşmeler CSS Custom Highlight API ile boyanır.
- Otomatik kayıt (bir saniye içinde) ve sürüm geçmişi: beş dakikada bir ya da `Ctrl+S` ile, son 30 sürüm önizlenip geri yüklenebilir.
- Görseller: düğme, sürükle-bırak ya da yapıştırma; 1600 piksele küçültme, hizalama ve genişlik seçenekleri.
- Dosya: HTML ya da düz metin indirme ve açma, yazdırma (PDF'e kaydetme).
- Yapıştırılan, açılan ve depodan okunan her içerik için izin listeli HTML temizleyici.
- Koyu tema (sistem ayarına uyar).
- `node:test` birim testleri (bul, vurgulama, geçmiş) ve GitHub Actions.

[Yayımlanmadı]: https://github.com/AliZafer0/defter/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/AliZafer0/defter/releases/tag/v0.1.0
