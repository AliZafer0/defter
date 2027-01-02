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
- **Belgeler:** soldaki listede bütün belgeler, en son değişen üstte. Başlıkta ara (Türkçe harf farkı gözetmez), tıklayıp geç; açık belge geçmeden önce kaydedilir. **Yeni** ve dosyadan **Aç** yeni bir belge açar, öncekiler listede kalır. Liste `Ctrl+\` ile açılıp kapanır, telefonda soldan çekmece olarak açılır. Her satırın `⋯` menüsünde **Yeniden adlandır** (`F2`), **Çoğalt** ve **Sil** (`Del`) var. Ad satırın içinde değişir: `Enter` kaydeder, `Esc` vazgeçer. Kopya aynı içerikle, "(kopya)" ekli adla açılır; sürüm geçmişi kopyalanmaz. Silmeden önce belgenin adı ve kaç sürümü olduğu sorulur.
- **Tablolar:** ▦ düğmesi bir ızgara açar; üstüne gelip ya da oklarla boyut seçilir, büyükleri için pencere var (100 satır, 20 sütuna kadar). Başlık satırı isteğe bağlı. Tablo başlığın, listenin, alıntının, kod bloğunun ya da başka bir tablonun içine girmez; içinde bulunduğun bloğun ardına, paragrafın ortasındaysan paragrafı bölerek eklenir. `Tab` ve `Shift+Tab` hücreler arasında gezer, son hücrede `Tab` tablodan çıkar. Excel'den kopyalanan hücreler, sekmeyle ayrılmış satırlar ve Markdown tablo metni yapıştırınca tablo olur.
- **Tablo düzenleme:** İmleç bir hücredeyken tablonun üstünde bir çubuk çıkar. Çubukla satır ve sütun eklenir (üste, alta, sola, sağa), silinir ve taşınır, sütun sola, ortaya ya da sağa hizalanır, ilk satır başlık yapılır ya da başlıktan çıkarılır, tablo silinir. Kısayollar: `Ctrl+Enter` alta satır, `Ctrl+Shift+Enter` sağa sütun ekler. `Alt+F10` çubuğa geçirir; çubukta oklarla gezilir, `Esc` hücreye döndürür. Başlık satırının üstüne satır eklenmez ve gövde satırı başlığa taşınmaz. Birleştirilmiş hücreli (yapıştırılmış) tablolarda bu işlemler kapalıdır.
- **Ana hat:** Sağdaki panel belgenin başlıklarını ağaç olarak, numaralarıyla listeler (`Ctrl+Shift+O` ya da üst çubuktaki düğme; telefonda sağdan çekmece). Başlığa tıklayınca oraya gidilir. Okurken ya da yazarken bulunduğun bölüm işaretlenir. Alt başlıklar katlanır. Panelde oklarla gezilir: `←` ve `→` katlar, açar, `Enter` başlığa götürür. Bir bölüm, başlığı ve altındaki her şeyle birlikte **Yukarı** ve **Aşağı** düğmeleriyle ya da `Alt+Shift+↑`/`↓` ile taşınır. Bölüm kardeşiyle yer değiştirir ama üst başlığının dışına çıkmaz. Taşıma tek `Ctrl+Z` ile geri alınır.
- **Sayım ve yazma hedefi:** Alt çubuk sözcük sayısını ve okuma süresini gösterir; metin seçiliyken seçili kısmı da sayar. Üstüne tıklayınca (`Ctrl+Shift+L`) karakter, boşluksuz karakter, cümle, paragraf, sesli okuma süresi ve bu oturumda yazılan sözcükler görünür. Belgeye sözcük hedefi koyabilirsin: alt çubukta ilerleme çizgisi çıkar, hedefe ulaşınca kayıt mesajında söylenir. Hedef belge başınadır ve yalnız bu tarayıcıda saklanır.
- **Odak modu:** `Ctrl+Shift+F` ya da üst çubuktaki düğme. Araç çubuğu, belgeler ve ana hat gizlenir, kâğıt ortalanır; biçimlendirme kısayolları çalışmaya devam eder. Yazdığın paragraf öne çıkar, ötekiler soluklaşır (**Paragraf vurgusu**). **Daktilo kaydırma** imleç satırını ekranın üçte birinin biraz altında tutar, sayfanın sonu bile ortaya gelir. Fareyle üste yaklaşınca küçük bir çubuk çıkar: iki seçenek, **Tam ekran** ve **Odaktan çık**. `Esc` çıkar. Seçenekler bu tarayıcıda hatırlanır.
- **Klavye kısayolları:** `Ctrl+/` her yerde, `?` yazı alanı dışında bütün kısayolları gruplara ayrılmış bir pencerede gösterir. Pencerede arama var: `kalın`, `tablo enter` ya da doğrudan `ctrl+s` yazılabilir. Mac'te tuşlar `⌘ ⇧ ⌥` ile gösterilir. İlk `Esc` aramayı temizler, ikincisi pencereyi kapatır.
- **Şablonlar:** mektup, toplantı notu, günlük, makale, teknik not, yapılacaklar.
- **Kod vurgulama:** yorum, metin, sayı ve anahtar sözcükler renklenir (JS, PHP, Python, SQL, C ailesi). Blokta `Tab` iki boşluk, `Ctrl+Enter` bloktan çıkış.
- **Bul ve değiştir:** biçime bölünmüş sözcükleri de bulur ("ka**lem**"), büyük/küçük harfte Türkçe kurallar (I/ı, İ/i), Türkçe harflerle tam sözcük, düzenli ifade ve `$1` grupları; eşleşmeler sayfada boyanır.
- **Birden çok sekme:** Defter iki sekmede açıksa yalnız biri yazar, öteki salt okunur izler ve yazılanları canlı görür. "Burada düzenle" ile yazma o sekmeye geçer; yazan sekme kapanınca öteki kendiliğinden devralır. Böylece bir sekme ötekinin yazdıklarını silemez.
- **Otomatik kayıt ve sürüm geçmişi:** her değişiklik bir saniye içinde kaydedilir. Beş dakikada bir kendiliğinden, `Ctrl+S` ile istediğin an sürüm alınır; son 30 sürüm önizlenip geri yüklenebilir.
- **Görseller:** düğmeyle, sürükle-bırakla ya da yapıştırarak; büyük görseller 1600 piksele küçültülür, tıklayınca hizalama ve genişlik seçenekleri çıkar. Görseller belgeden ayrı saklanır: sürüm geçmişi şişmez, aynı görsel bir kez yer kaplar.
- **Dosya:** HTML, Markdown ya da düz metin olarak indir; HTML, Markdown ya da metin dosyası aç; yazdır ya da PDF'e kaydet.
- **Yazdırma ve PDF:** **Yazdır** düğmesi önce küçük bir pencere açar: kâğıt (A4, A5, Letter), yön, kenar boşluğu, üstte belge başlığı, altta "sayfa / toplam" numarası, bağlantı adreslerini metnin yanına yazma ve her 1. düzey başlığı yeni sayfadan başlatma. Seçimler hatırlanır; `Ctrl+P` de bunları kullanır. Koyu temada da çıktı beyaz kâğıda siyah mürekkeptir; kod blokları açık zeminli, tablo başlığı her sayfada tekrar eder. PDF dosyasının önerilen adı belge başlığından gelir.
- **Yedek:** **Tümünü yedekle** bütün belgeleri, sürüm geçmişlerini ve görselleri tek bir JSON dosyasına indirir. Tarayıcı verisini silmeden ya da cihaz değiştirmeden önce al. **Yedekten yükle** (ya da **Aç** ile seçilen yedek) iki yolla geri yükler: **Ekle** buradaki belgelere dokunmaz, burada da olup içeriği farklı belgeyi "(yedekten)" adıyla ayrıca ekler, aynısını atlar. **Değiştir** buradaki belgeleri yedektekilerle değiştirir, yedekte olmayanları siler; önce o anki hâlin yedeğini indirmeyi önerir. Yedekteki HTML yeniden süzülür, görseller içerikten yeniden kimlik alır, bozuk kayıtlar atlanıp sayılır.
- **Koyu tema:** sistem ayarına uyar.

## Atölye

- **Komutlar:** Biçimlendirme tarayıcının düzenleme komutlarıyla (`document.execCommand`) yapılır. Bu API eski sayılsa da bütün güncel tarayıcılarda çalışır ve geri al yığınını korumanın bağımlılıksız tek yoludur.
- **Tablo ekleme:** [`src/tablo.js`](src/tablo.js) saf işlevlerdir. `bosTablo` boş tabloyu, `sekmeliOku` Excel'in sekmeli metnini (tırnaklı hücreler, hücre içi satır sonu, `""` kaçışı) ve `markdownTablo` yalnız bir GFM tablosundan oluşan metni editör HTML'ine çevirir; ikincisi Markdown okuyucusunu kullandığı için hücre içi biçim ve hizalama korunur. Eklerken tarayıcının bloklar arasındaki imleci en yakın metne kaydırması (boş başlığın ya da sonraki liste maddesinin içine) bir sorun. Bu yüzden önce bloğun ardına gerçek bir boş paragraf konur, tablo onun yerine yazma komutuyla girer ve `Ctrl+Z` ile tek adımda geri alınır. Satır ve sütun işlemleri de aynı yolu izler: tablo `{ baslik, satirlar: [[{ ic, hiza }]] }` modeline okunur, model saf bir işlevle değişir (`satirEkle`, `sutunTasi`, `hizala`…), yeni tablo `modeldenHtml` ile yazılır ve seçilen eski tablonun yerine tek bir `insertHTML` ile konur. Tarayıcı bunu tek düzenleme sayar; DOM'u elle değiştirmek geri al kaydını bozardı. Tablonun ardına çıkış için boş paragraf eklenir; ardında zaten paragraf olacaksa eklenmez. Bu karar eklemeden önce verilir, çünkü sonradan DOM'dan silmek tarayıcının geri al kaydını bozuyor. Markdown'a yazarken boş hücredeki yer tutucu `<br>` atılır.
- **Ana hat:** [`src/anahat.js`](src/anahat.js) DOM'a dokunmayan saf işlevlerdir. `anaHat` başlık listesini derinlik, numara ve üst bilgisiyle ağaca çevirir; atlanan düzeyleri sıkıştırır (h1'in altındaki h3 bir kademe içeri girer). `etkinBaslik` okuma çizgisini geçen son başlığı ikili aramayla bulur. `bolum` başlıktan aynı ya da üst düzeydeki sonraki başlığa kadar olan blokları, `bolumTasi` kardeş bölümle yer değiştirecek iki aralığı verir. Yalnız editörün doğrudan çocuğu olan h1–h4'ler sayılır. Panel ancak başlıkların düzeyi ya da metni değişince yeniden çizilir. Taşıma başta yalnız iki bölümü kapsayan aralığı `insertHTML` ile değiştiriyordu, ama tarayıcı sınırdaki paragrafla sonraki başlığı tek blokta birleştirdi. Şimdi bütün içerik seçilip yeni sırayla, süzgeçten geçerek tek bir `insertHTML` ile yazılıyor; geri al yine tek adım ve kaydırma konumu korunuyor. Başlığa gidince yanan vurgu editörün dışında bir katmandır, belgeye iz bırakmaz.
- **Sayım:** [`src/sayim.js`](src/sayim.js) saf işlevlerdir. Sözcük, harf ya da rakamla başlayıp biten dizidir; arasında kesme, tire, nokta, alt çizgi olabilir (`Ali'nin`, `e-posta`, `3.14` tek sözcük; `—`, `…`, `•` sözcük değil). Önceden boşluklara göre bölünüyordu, tek başına duran tire de sözcük sayılıyordu; sürüm geçmişindeki sayı da aynı kurala geçti. Cümle sonu, ardından boşluk ya da satır sonu gelen `.`, `!`, `?`, `…`'tur, bu yüzden ondalık nokta cümleyi bitirmez. Ayraç içindeki ünlem (`Sonra (öyle!) bitti`) cümleyi böler; bilinen sınır. Okuma dakikada 200, sesli okuma 130 sözcük. Sayım her tuşta değil, bir sonraki karede bir kez yapılır. Hedefler `localStorage`'da `defter:hedef` altında belge kimliğine göre tutulur; bozuk kayıt yok sayılır, silinen belgelerin hedefleri sonraki yazışta atılır.
- **Kısayollar:** [`src/kisayollar.js`](src/kisayollar.js) bütün kısayolların tek kaynağıdır; pencere buradan çizilir. Her kısayol bir bağlamla (tabloda, kod bloğunda, listede…) tutulur, böylece aynı tuş farklı yerlerde farklı iş yapabilir. Test, aynı bağlamda bir tuş birleşimi iki işe atanmışsa düşer. Aramada `ctrl+s` gibi birleşim yazımı birebir eşleşir (`ctrl+shift+f`'i bulmaz); öteki sözcükler Türkçe büyük/küçük harfe duyarsız aranır. `?` tuşu yazı alanında yazı olarak kalır.
- **Odak:** [`src/odak.js`](src/odak.js) saf işlevlerdir: tercihleri okur, daktilo kaydırma miktarını (ölü bölgeyle, her harfte titremesin) ve imlecin üst düzey bloğunu hesaplar. Soluklaştırma belgeye sınıf ya da öznitelik eklemez; `#odak-kural` stiline tek bir `:not(:nth-child(n))` kuralı yazılır, kural yalnız blok değişince yenilenir. Böylece kaydedilen belgede iz kalmaz. Liste ve tablo tek blok sayılır. `Ctrl+Shift+F`'nin `Ctrl+F`'ye (Bul) düşmemesi için Bul kısayolu Shift'siz basışa sınırlandı.
- **Erişilebilirlik:** Defter yalnız klavyeyle ve ekran okuyucuyla kullanılabilir.
  - **Araç çubukları** ([`src/arac-cubugu.js`](src/arac-cubugu.js)) WAI-ARIA'nın araç çubuğu düzenini izler: her çubuk sekme sırasında tek duraktır, içinde ←/→, Home ve End ile gezilir ("dolaşan tabindex"); çubuğa dönünce son kalınan araç odaklanır. Açılır listede ↑/↓ seçimi değiştirir, ←/→ yine çubukta gezer. <kbd>Alt</kbd>+<kbd>F10</kbd> metinden çubuğa geçer: tablodaysan tablo çubuğuna, görsel seçiliyse görsel çubuğuna, yoksa biçimlendirme çubuğuna. <kbd>Esc</kbd> metne döner ve seçimi geri yükler. Bir araç uygulanınca odak metne döner, yazmaya kalınan yerden devam edilir.
  - **Durumlar:** kalın, italik, liste ve hiza düğmeleri `aria-pressed` ile o anki seçimin durumunu söyler; görsel çubuğunda hiza ve genişlik de öyle. Simgeli düğmelerin görünen simgesi ekran okuyucudan gizli, adı `aria-label`'da.
  - **Duyurular:** alt çubuktaki durum metni görünür ama doğrudan okunmaz; duyurular ayrı, gizli bir canlı bölgeden (`#duyuru`) gider. Otomatik kayıt ("Kaydedildi · 14:05") yalnız görünür, yoksa ekran okuyucu her birkaç saniyede bir onu okurdu. Hata, uyarı ve işlem sonuçları duyurulur; aynı mesaj art arda gelse de okunur.
  - **Görseller:** imleç görselin yanındayken <kbd>Shift</kbd>+ok görseli seçer ve görsel çubuğu açılır. **Açıklama** düğmesi alternatif metni düzenler (öntanımlısı dosya adı); boş bırakılan görsel süs sayılır.
  - **Sayfa:** ilk <kbd>Tab</kbd>'da görünen **Metne geç** bağlantısı, görünmez bir `h1`, adlandırılmış bölgeler (üst çubuk, araç çubuğu, belgeler, ana hat, alt çubuk), metin alanında `role="textbox"` ve kısayol ipucu (`aria-describedby`). Renkler aydınlık ve koyu temada WCAG AA karşıtlığını (4.5:1) sağlar.
  - **Denetim:** [axe-core](https://github.com/dequelabs/axe-core) 4.14 ile açılış, kenar çubuğu, görsel ve tablo seçiliyken, bul, ana hat, kısayollar ve açıklama penceresi; aydınlık ve koyu tema: ihlal yok (yalnız kullanıcının yazdığı boş tablo başlığı sayılmadı). Klavye senaryosu Chromium'da 38 adımda denendi.
- **Uygulama olarak kurulum:** [`manifest.webmanifest`](manifest.webmanifest) Defter'i masaüstüne ve ana ekrana kurulabilir yapar: tek pencerede (`standalone`), Türkçe adla, açık temada üst çubuğun rengiyle (`theme_color`; koyu tema için sayfadaki ikinci `theme-color`). Kurulumu tarayıcı önerirse üst çubukta **Uygulama olarak kur** düğmesi belirir ([`src/pwa.js`](src/pwa.js)); kurulunca ya da öneri kullanılınca gizlenir.
  - **Simgeler** ([`assets/ikon/`](assets/ikon/)): SVG asıllardan Chromium'da çizilmiş PNG'ler. `any` simge saydam zeminlidir (192, 512, sekme için 32). `maskable` simgede defter, Android'in daire, damla ya da kare biçimli kırpmasında kesilmesin diye merkezdeki %80'lik dairenin içinde kalır; test köşeleri hesaplayıp denetler. Tek renkli simge Android'in temalı simgeleri için, `apple-touch-icon` iOS ana ekranı için (iOS saydamlığı siyaha çevirdiği için dolu zeminli).
  - **Kısayol ve dosya açma:** Simgeye uzun basınca ya da sağ tıklayınca **Yeni belge** kısayolu çıkar (`./?eylem=yeni`); eylem adresten silinir, yenileyince ikinci belge açılmaz. Kurulu Defter, masaüstü Chromium'da `.md`, `.html` ve `.txt` dosyalarının "Birlikte aç" listesine girer (`file_handlers`, `launchQueue`); dosya **Aç** düğmesindeki yoldan geçer, yani yeni belge olur ve temizleyiciden geçer. Tek seferde en çok 10 dosya.
  - **Kurulum penceresi:** iki ekran görüntüsü (geniş 1280×800, dar 390×844) Chromium'un zengin kurulum penceresinde gösterilir.
  - **Denetim:** Chromium'un manifesto ayrıştırıcısı (`Page.getAppManifest`) hata, kurulabilirlik denetimi (`Page.getInstallabilityErrors`) engel bildirmiyor.
- **Bağlantısız açılma:** [`sw.js`](sw.js) bir service worker'dır. İlk açılışta uygulamanın kabuğunu (sayfa, bütün modüller, stil, manifesto, simgeler) sürüm adlı bir önbelleğe alır; sonraki açılışlarda ağ yoksa Defter önbellekten açılır. Belgeler zaten tarayıcıda durduğu için bağlantısız tam çalışır; bağlantı kopunca ve gelince alt çubukta duyurulur.
  - **Sayfa önce ağdan** istenir: bağlantı varken her zaman son sürüm gelir. Ağ yoksa, 4 saniyede yanıt gelmezse ya da sunucu hata verirse önbellekteki kabuk açılır. Önbellekteki sayfa yalnız aynı sürümün modülleriyle birlikte yenilenir, yani eski sayfa ile yeni modül hiç karışmaz.
  - **Modüller ve stil önbellekten** verilir. Yayında adresleri sürüm eki taşır (`?v=…`) ve service worker'ın adresi de aynı eki alır (`sw.js?v=…`). Yeni yayın yeni bir service worker demektir: yeni önbelleği kurar, etkinleşince eski Defter önbelleklerini siler. Başka uygulamaların önbelleklerine dokunmaz.
  - **Yeni sürüm bildirimi:** Yeni service worker kurulunca hemen devreye girmez; açık sekmeler eski sürümle çalışırken bekler. Sağ altta "Defter'in yeni sürümü hazır" kutusu çıkar. **Yenile** önce belgeyi kaydeder, sonra bekleyen service worker'a beklemeyi bitirmesini söyler ve sayfayı yeniden yükler; **Sonra** kutuyu kapatır, yeni sürüm bir sonraki açılışta gelir. Tarayıcı deposu kapalıysa (yazılanlar yalnız bellekte) kutu önce yedek almayı söyler. Sayfa zaten yeni sürümle açıldıysa kutu çıkmaz, geçiş sessizce yapılır. Başka bir sekme yeni sürümü devreye alırsa eski sekme de bildirir. Günlerce açık kalan sekme, görünür olduğunda en çok yarım saatte bir yayındaki `index.html`'e bakar. Sürüm değiştiyse yeni service worker'ı kaydeder ve kurulunca kutuyu gösterir.
  - **Yalnız kendi kapsamı:** Yalnız Defter'in dizinine giden GET isteklerine karışır. Belgedeki dış görseller (`https:`) olduğu gibi ağa gider ve önbelleğe alınmaz; yazılanlar hiçbir yere gönderilmez.
  - **Yalnız HTTPS'te** kaydedilir. Yerel geliştirmede (`http://localhost`) kaydedilmez ki düzenlenen dosyalar önbellekten eski hâliyle gelmesin. Gizli pencere ya da kapalı depolama yüzünden kayıt başarısız olursa Defter yine çalışır, yalnız ağ olmadan açılmaz.
  - **Testler** ([`test/sw.test.js`](test/sw.test.js)) service worker'ı sahte bir ortamda çalıştırır: kurulum listesi (yeni modül listeye eklenmezse test düşer), eski önbelleklerin silinmesi, bağlantı yokken, yanıt gecikince ve sunucu hatasında kabuk, dış ve kapsam dışı isteklere karışmama; yeni sürümde bekleme, bildirim, sessiz geçiş, başka sekmenin devreye alması, aralıklı denetim ve Yenile sırası (önce kayıt).
- **Temizleyici:** Dışarıdan giren her HTML (yapıştırma, dosya açma, depodan okuma, sürüm önizlemesi) [`src/sanitize.js`](src/sanitize.js) içindeki izin listesinden geçer. Betikler, olay öznitelikleri, `javascript:` bağlantıları, iframe ve gömülü nesneler atılır; stillerden yalnız renk, boyut ve hizalama gibi zararsız özellikler kalır. Temizleyici 104 XSS vektörüyle gerçek tarayıcıda sınanır ([`test/xss-vektorleri.js`](test/xss-vektorleri.js), [`test/tarayici/temizleyici.html`](test/tarayici/temizleyici.html)): olay öznitelikleri, bağlantı şemalarının kodlanmış biçimleri, SVG/MathML, gömülü belgeler, CSS ve ayrıştırıcı farklarına dayanan (mXSS) vektörler. Temizlenmeden 29'u canlı belgede çalışır, temizlendikten sonra `innerHTML` ile de yapıştırma yolu (`insertHTML`) ile de hiçbiri çalışmaz. Çıktı bağımsız bir izin listesine göre denetlenir; ikinci kez temizlenince ve yeniden ayrıştırılınca değişmez.
- **Bul-değiştir:** Arama HTML'de değil metin düğümlerinde yapılır; etiketlere ve özniteliklere hiç dokunulmaz. Bir paragrafın (başlığın, liste maddesinin, tablo hücresinin) metin düğümleri tek bir "koşu" metninde birleştirilir, eşleşme orada aranır ve düğümlere geri bölünür (`src/find.js`: `textRuns`, `runMatches`). Böylece `ka<b>lem</b>` içinde "kalem" bulunur. Blok sınırı, satır sonu ve görsel koşuyu keser; eşleşme onları aşmaz. Tek değiştirme tarayıcının yazma komutuyla yapılır (<kbd>Ctrl</kbd>+<kbd>Z</kbd> ile geri alınır). Tümünü değiştirmede yeni metin eşleşmenin ilk parçasının biçimini alır, öteki parçalardaki bölüm silinir, içi boşalan biçim etiketleri kaldırılır (`applyEdits`). Büyük/küçük harfe duyarsız aramada metin ve aranan, uzunluğu koruyan Türkçe katlamayla karşılaştırılır (`foldTr`); düzenli ifade grupları katlanmış metinde bulunup özgün metinden okunur. Eşleşmeler CSS Custom Highlight API ile boyanır.
- **Güvenli geri dönüş:** Riskli işlemlerden (tümünü değiştir, sürüme dönme) önce kendiliğinden sürüm alınır; yeni belge ve dosya açma açık belgeye dokunmaz, ayrı bir belge açar.
- **Depo:** Belge ve sürümler [`src/storage.js`](src/storage.js) üzerinden saklanır. Bu katman tarayıcıdaki en iyi depoyu seçer: önce IndexedDB (yüzlerce MB, değerler JSON'a çevrilmeden saklanır), açılamazsa `localStorage`, o da kapalıysa bellek. Bellekte kalınca Defter, yazılanların sayfa kapanınca silineceğini söyler. Editör hangi deponun çalıştığını bilmez, üçü de aynı sözleşmeyi uygular. Önceki sürümün `localStorage`'daki verisi ilk açılışta IndexedDB'ye taşınır: her değer yazıldıktan sonra geri okunup karşılaştırılır, eski kopya yedek olarak silinmez.
- **Belgeler:** Her belge ve sürüm geçmişi kendi anahtarında durur (`defter:belge:<kimlik>`, `defter:surumler:<kimlik>`); hangi belgelerin olduğunu ve hangisinin açık olduğunu küçük bir dizin tutar (`defter:belgeler`, [`src/documents.js`](src/documents.js)). Tek belgeli eski düzen ilk açılışta taşınır: yazılan her değer geri okunup karşılaştırılır, eski anahtarlar yedek olarak kalır, iki sekme aynı anda açılsa da taşıma bir kez yapılır (Web Locks). Dizin bozulur ya da kaybolursa belge anahtarlarından yeniden kurulur. Görsel toplama bütün belgelere ve sürümlerine bakar. Kenar çubuğu ([`src/sidebar.js`](src/sidebar.js)) dizini listeler; değişmeyen belge yazılmaz, yalnız açıp geçmek sıralamayı bozmaz. Yazar sekme belge değiştirince izleyici sekmeler de o belgeye geçer.
- **Görseller:** Belge ve sürümler görseli içerik özetiyle anar (`<img src="gorsel:<sha256>">`); görselin kendisi `defter:gorsel:<sha256>` anahtarında, IndexedDB'de Blob olarak durur ([`src/images.js`](src/images.js); `localStorage`'da data: metni). Editörde görseller `blob:` adresiyle gösterilir, kayıtta yeniden özete çevrilir. Aynı içerik aynı anahtara düştüğü için görsel kaç sürümde geçerse geçsin bir kez saklanır. Hiçbir belge ya da sürümde anılmayan görseller yazar sekmede kayıttan birkaç saniye sonra silinir; geri al ile dönen görsel bir sonraki kayıtta yeniden yazılır. İndirilen HTML'de görseller data: adresi olarak gömülüdür, dosya tek başına açılır.
- **Sekmeler:** Yazma hakkı bir kilide bağlıdır ([`src/tabs.js`](src/tabs.js), Web Locks API). Kilidi tutan sekme yazar, ötekiler sıraya girer ve belgeyi salt okunur gösterir. Yazar kapanınca tarayıcı kilidi bırakır ve sıradaki sekme yazar olur. Yazar her kayıttan sonra BroadcastChannel ile haber verir, izleyiciler belgeyi depodan yeniden okur. Devralmada izleyici bir istek gönderir. Yazar önce yazmayı keser ve kaydeder, sonra "bıraktım" der; isteyen sekme kilidi `steal` ile alır. Yazar yanıt vermezse (donmuş sekme) bir buçuk saniye sonra kilit yine alınır. Devralan gelmezse yazarlık eski sekmeye geri döner. Web Locks olmayan eski tarayıcılarda iki sekme de yazar kalır, ama başka sekmedeki kayıt çakışma olarak bildirilir.
- **Markdown:** [`src/markdown.js`](src/markdown.js) editörün temizlenmiş HTML'ini CommonMark'a çevirir; tablolar ve üstü çizili GFM biçiminde yazılır. Düzenleme komutlarının ürettiği stilli `span`'lar da kalın, eğik ve üstü çizili sayılır. Metindeki `*`, `[`, `<`, satır başındaki `#`, `-`, `1.` gibi işaretler kaçırılır, sözcük içindeki `_` olduğu gibi kalır. Kod bloğunun çiti içerikteki en uzun ters tırnak dizisinden uzun seçilir. Satır kırılması ters bölüyle (`\`) yazılır. Altı çizili, işaretli ve alt/üst simge satır içi HTML olarak korunur; birleşik hücreli tablo HTML tablosu olarak yazılır. Renk, yazı boyutu, hizalama gibi karşılığı olmayan biçimler atılır ve indirme bildiriminde sayılır. Görseller veri adresi olarak gömülür. Dönüştürücü DOM'un yalnız küçük bir kısmını kullanır; Node testleri onu hafif bir ağaçla çalıştırır.
- **Markdown içe aktarma:** [`src/markdown-oku.js`](src/markdown-oku.js) bağımlılıksız bir CommonMark ayrıştırıcısıdır. İki geçişte çalışır: önce bloklar (başlık, setext, paragraf, alıntı, sıkı/gevşek ve iç içe listeler, çitli ve girintili kod, ayraç, HTML blokları, GFM tabloları) ayrılır ve `[ad]: adres` tanımları toplanır; sonra satır içi öğeler, tanımların tamamı bilinerek çözülür. Vurgu CommonMark'ın ayraç yığını algoritmasıyla işlenir: `foo**bar**baz` kalın olur, `snake_case_word` olmaz, `5 * 3` çarpma kalır. Bağlantı içinde bağlantı açılmaz; kaynak, kısayol ve otomatik bağlantılar, çıplak `https://`/`www.` adresleri (sondaki noktalama ve kapanmayan parantez hariç) tanınır. Görev kutuları ☐/☑ işaretine, 5. ve 6. düzey başlıklar 4. düzeye döner; göreli görsel yolları tarayıcıda açılamadığı için yerine adı yazılır ve açılış bildiriminde sayılır. YAML ön bilgisindeki `title:` ya da baştaki 1. düzey başlık belgenin adı olur. Çıktı editöre girmeden `sanitize()`'dan geçer: `<script>` ve `javascript:` bağlantıları atılır. Defter'in kendi Markdown çıktısı aynı yapıya geri okunur.
- **Kod renklendirici:** Tek bir düzenli ifadeyle yorumları, metinleri, sayıları ve sözcükleri ayırır, çıktıyı kaçışlı HTML olarak üretir ([`src/highlight.js`](src/highlight.js)).
- **Büyük belgeler:** Defter 100 bin sözcüklük (yaklaşık 670 KB HTML, 540 başlık, 70 kod bloğu, 25 tablo) bir belgeyle sınandı. [`test/buyuk-belge.js`](test/buyuk-belge.js) bu belgeyi tohumdan üretir. Aşağıdaki değerler 2 çekirdekli, yüklü bir sunucuda başsız Chromium 153 ile ölçüldü; masaüstünde daha kısadır.

  | İşlem | Önce | Sonra |
  |---|---|---|
  | Tuş → ekrana çizim, ortanca / en kötü | 110 / 219 ms | 57 / 93 ms |
  | Yazarken 50 ms'yi aşan görev (40 tuşta) | 43 | 0 |
  | "deniz" araması (1795 sonuç) | 327 ms | 101 ms |
  | Açılış (depodan okuma, temizleme, çizim) | 0,7–1,3 s | aynı |
  | Kayıt ve sürüm (duraklamadan sonra) | uzun görev yok | aynı |

  İki darboğaz giderildi:
  - **Sayım.** Her tuşta belgenin bütün metni yeniden sayılıyordu (55 ms). `sayici()` satır önbellekli bir sayıcıdır: yalnız değişen satırları sayar, sonucu `say()` ile birebir aynıdır. Sayım yine de uzun sürüyorsa her karede değil, yazarken en çok 300 ms'de bir yapılır.
  - **Arama.** Türkçe büyük/küçük harf katlaması karakter karakter yapılıyordu (247 ms). `foldTr` artık metni bir kerede katlar; uzunluk değişirse ya da bağlama duyarlı Σ varsa eski yola düşer. 500 rastgele dizgede iki yolun aynı sonucu verdiği sınanır.

  [`test/performans.test.js`](test/performans.test.js) saf işlevleri (sayım, arama, Markdown dışa ve içe aktarma, ana hat, kod renklendirme, sürüm geçmişi) 25 bin ve 100 bin sözcükte çalıştırır. Süre dört katı civarında artmalıdır; on katı aşarsa test düşer. Karesel bir algoritma bu artışı on altı kata çıkarır. Önbellekli sayımın tek satırlık değişiklikte ilk sayımdan çok kısa sürdüğü de denetlenir.
- **Sınırlar:**
  - IndexedDB'nin kotası geniştir, ama tarayıcı yer daralınca site verisini silebilir. Defter bunu önlemek için kalıcı depo izni ister (`navigator.storage.persist`). Yine de önemli belgeleri **İndir** ile yedekle. IndexedDB açılamayan tarayıcılarda depo `localStorage`'a, yani yaklaşık 5 MB'a düşer.

## Yapı

```text
defter/
├─ index.html          sayfa, araç çubuğu ve pencereler (<dialog>)
├─ manifest.webmanifest  uygulama olarak kurulum: ad, renkler, simgeler, kısayol, dosya ilişkilendirmesi
├─ sw.js               service worker: kabuğu önbelleğe alır, Defter'i bağlantısız açar
├─ assets/defter.css   görünüm, koyu tema, yazdırma
├─ assets/ikon/        simgeler (SVG asıllar ve PNG'ler), assets/ekran/ kurulum ekran görüntüleri
├─ src/
│  ├─ main.js          editör: komutlar, kayıt, görseller, pencereler, bul-değiştir
│  ├─ sanitize.js      HTML izin listesi
│  ├─ highlight.js     kod renklendirici (saf işlev)
│  ├─ find.js          arama kalıbı ve metin düğümleri
│  ├─ tablo.js         boş tablo, sekmeli ve Markdown metinden tablo, hücre sırası, satır/sütun modeli
│  ├─ history.js       sürüm geçmişi (saf işlevler)
│  ├─ documents.js     çoklu belge: dizin, belge ve sürüm anahtarları, eski tek belgeden taşıma
│  ├─ sidebar.js       belge listesi kenar çubuğu: Türkçe arama, sıralama, çekmece, adlandır/çoğalt/sil menüsü
│  ├─ arac-cubugu.js   araç çubuğu klavye düzeni: dolaşan tabindex, ←/→, Home/End, Esc
│  ├─ pwa.js           kurulum düğmesi, "Yeni belge" kısayolu, dosya ilişkilendirmesi (launchQueue), service worker kaydı
│  ├─ images.js        görsel deposu: içerik özetiyle saklama, blob:/gorsel:/data: çevirisi, toplama
│  ├─ markdown.js      HTML → Markdown (CommonMark + GFM tablo ve üstü çizili)
│  ├─ markdown-oku.js  Markdown → HTML (CommonMark ayrıştırıcı, GFM uzantıları)
│  ├─ yedek.js         tek dosyada yedek ve geri yükleme: belgeler, sürümler, görseller (JSON)
│  ├─ storage.js       depo katmanı: IndexedDB, localStorage, bellek; eski veriyi taşıma
│  ├─ yazdir.js        yazdırma ayarları: izin listesiyle @page kuralı, gövde sınıfları, PDF adı (saf işlevler)
│  ├─ tabs.js          sekmeler arası tek yazar: Web Locks kilidi, BroadcastChannel haberleri, devralma
│  └─ templates.js     şablonlar
├─ docs/sorunlar.md    bilinen sorunlar ve test eksikleri
├─ docs/GUVENLIK.md    CSP, yedek dosyası denetimi, düzenli ifade (ReDoS) koruması
├─ test/               node:test birim testleri, buyuk-belge.js (performans belgesi üreteci), xss-vektorleri.js; tarayici/ gerçek tarayıcıda IndexedDB ve temizleyici testleri
│  └─ gidis-donus.test.js  Markdown gidiş-dönüş: örnek derlem, 400 rastgele belgede sabit nokta, 500 kaçırma denemesi
└─ CHANGELOG.md        sürüm geçmişi
```

Derleme yok. ES modülleri `file://` üzerinden yüklenmediği için herhangi bir statik sunucu yeterli:

```bash
git clone https://github.com/AliZafer0/defter.git
cd defter
npm start          # python3 -m http.server 8080 → http://localhost:8080
npm test           # node --test (Node 20+)
GD_AYRINTI=hata.jsonl npm test  # gidiş-dönüş hatalarının ayrıntısı dosyaya
CHROME_BIN=/usr/bin/chromium npm run test:tarayici  # başsız Chromium: XSS, ReDoS, klavye, service worker, telefon görünümü
# IndexedDB testleri tarayıcıda: http://localhost:8080/test/tarayici/depo.html
# Temizleyici XSS testleri:     http://localhost:8080/test/tarayici/temizleyici.html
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
