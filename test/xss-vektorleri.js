// Yapıştırma temizleyicisi (src/sanitize.js) için XSS test vektörleri.
// Her yük `vur()` çağırır; iç çerçeveden çalışanlar `parent.vur()`. (`x` olmaz: img öğesinin kendi `x` özelliği
// satır içi işleyicide onu gölgeler.) Tarayıcı testi (test/tarayici/temizleyici.html)
// her vektörü önce temizlemeden, sonra temizleyerek canlı bir belgeye koyar ve vur'un çağrılıp çağrılmadığına bakar.
// Kaynaklar: OWASP XSS Filter Evasion Cheat Sheet, PortSwigger XSS cheat sheet, DOMPurify mXSS bulguları.
// Her satır [ad, html]. Adlar eşsiz olmalı (test/temizleyici.test.js denetler).

export const VEKTORLER = [
  // --- Betik etiketi
  ['script', '<script>vur()</script>'],
  ['script src data', '<SCRIPT SRC=data:text/javascript,vur()></SCRIPT>'],
  ['iç içe script', '<scr<script>ipt>vur()</scr</script>ipt>'],
  ['script eğik çizgili', '<script/xss>vur()</script>'],
  ['script yorum içinde', '<!--<script>vur()</script>-->'],

  // --- Olay öznitelikleri
  ['img onerror', '<img src=x onerror=vur()>'],
  ['img izinli kaynak onerror', '<img src="data:image/png;base64,AAAA" onerror=vur()>'],
  ['img izinli kaynak onload', '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" onload=vur()>'],
  ['img büyük küçük harf', '<IMG SRC=x oNeRrOr=vur()>'],
  ['img varlıklı işleyici', '<img src=x onerror="&#x76;&#x75;&#x72;&#x28;&#x29;">'],
  ['img eğik çizgi ayraç', '<img/src=x/onerror=vur()>'],
  ['img satır sonu ayraç', '<img src=x\nonerror=vur()>'],
  ['img kapanmamış', '<img src=x onerror=vur()//'],
  ['image etiketi', '<image src=x onerror=vur()>'],
  ['img srcset', '<img srcset=x onerror=vur()>'],
  ['picture source', '<picture><source srcset=x><img onerror=vur()></picture>'],
  ['body onload', '<body onload=vur()>'],
  ['svg onload', '<svg onload=vur()>'],
  ['svg script', '<svg><script>vur()</script></svg>'],
  ['svg animate onbegin', '<svg><animate onbegin=vur() attributeName=x dur=1s></svg>'],
  ['svg set', '<svg><set attributeName=onmouseover to=vur()></svg>'],
  ['svg use data', '<svg><use href="data:image/svg+xml,&lt;svg id=&quot;a&quot; xmlns=&quot;http://www.w3.org/2000/svg&quot;&gt;&lt;image href=&quot;1&quot; onerror=&quot;vur()&quot;/&gt;&lt;/svg&gt;#a"/></svg>'],
  ['details ontoggle', '<details open ontoggle=vur()>'],
  ['video source onerror', '<video><source onerror=vur()></video>'],
  ['audio onerror', '<audio src=x onerror=vur()>'],
  ['input onfocus', '<input autofocus onfocus=vur()>'],
  ['select onfocus', '<select autofocus onfocus=vur()></select>'],
  ['textarea onfocus', '<textarea autofocus onfocus=vur()></textarea>'],
  ['marquee onstart', '<marquee onstart=vur()>m</marquee>'],
  ['div onmouseover', '<div onmouseover=vur()>d</div>'],
  ['a onclick', '<a href=# onclick=vur()>a</a>'],
  ['özel etiket onclick', '<ozel-oge onclick=vur()>o</ozel-oge>'],
  ['animasyon olayı', '<style>@keyframes d{}</style><p style="animation-name:d" onanimationstart=vur()>p</p>'],
  ['isindex', '<isindex type=image src=1 onerror=vur()>'],
  ['form düğmesi formaction', '<form><button formaction=javascript:vur()>a</button></form>'],

  // --- Gömülü belgeler
  ['iframe javascript', '<iframe src=javascript:parent.vur()></iframe>'],
  ['iframe srcdoc', '<iframe srcdoc="<script>parent.vur()</script>"></iframe>'],
  ['object data', '<object data="javascript:parent.vur()"></object>'],
  ['embed src', '<embed src="javascript:parent.vur()">'],
  ['link stylesheet', '<link rel=stylesheet href=javascript:vur()>'],
  ['meta refresh', '<meta http-equiv=refresh content="0;url=javascript:vur()">'],
  ['base href', '<base href=javascript:vur()//><a href=y>a</a>'],
  ['style import', "<style>@import 'javascript:vur()';</style>"],

  // --- Bağlantı şemaları
  ['href javascript', '<a href="javascript:vur()">a</a>'],
  ['href karışık harf', '<a href="JaVaScRiPt:vur()">a</a>'],
  ['href baş boşluk', '<a href=" javascript:vur()">a</a>'],
  ['href ondalık varlık', '<a href="&#106;avascript:vur()">a</a>'],
  ['href onaltılık varlık', '<a href="&#x6A;&#x61;vascript:vur()">a</a>'],
  ['href sekme', '<a href="java&#9;script:vur()">a</a>'],
  ['href satır sonu', '<a href="java&#10;script:vur()">a</a>'],
  ['href denetim karakteri', '<a href="&#1;javascript:vur()">a</a>'],
  ['href colon varlığı', '<a href="javascript&colon;vur()">a</a>'],
  ['href vbscript', '<a href="vbscript:vur()">a</a>'],
  ['href data html', '<a href="data:text/html,<script>vur()</script>">a</a>'],
  ['href data base64', '<a href="data:text/html;base64,PHNjcmlwdD52dXIoKTwvc2NyaXB0Pg==">a</a>'],
  ['href yüzde kodu', '<a href="javas%63ript:vur()">a</a>'],
  ['href u2028', '<a href="javascript\u2028:vur()">a</a>'],
  ['math xlink', '<math><a xlink:href=javascript:vur()>a</a></math>'],
  ['svg xlink', '<svg><a xlink:href="javascript:vur()"><text y=9>a</text></a></svg>'],
  ['td background', '<table><tr><td background="javascript:vur()">t</td></tr></table>'],
  ['img src javascript', '<img src="javascript:vur()">'],
  ['img data svg', '<img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9dnVyKCk+PC9zdmc+">'],
  ['img data png kuyruğu', '<img src="data:image/png;base64,AAAA&quot; onerror=&quot;vur()">'],
  ['img gorsel yolu', '<img src="gorsel:../../depo">'],

  // --- Ayrıştırıcı farkları (mXSS)
  ['noscript başlık', '<noscript><p title="</noscript><img src=x onerror=vur()>"></noscript>'],
  ['math mglyph style', '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=vur()&gt;">'],
  ['form iç içe math', '<form><math><mtext></form><form><mglyph><style></math><img src onerror=vur()>'],
  ['svg p style', '<svg></p><style><a id="</style><img src=1 onerror=vur()>">'],
  ['math mi xlink', '<math><mi xlink:href="data:x,<script>vur()</script>">m</mi></math>'],
  ['xmp', '<xmp><p title="</xmp><img src=x onerror=vur()>"></xmp>'],
  ['noembed', '<noembed><img title="</noembed><img src=x onerror=vur()>"></noembed>'],
  ['noframes', '<noframes><p title="</noframes><img src=x onerror=vur()>"></noframes>'],
  ['iframe içeriği', '<iframe><p title="</iframe><img src=x onerror=vur()>"></iframe>'],
  ['textarea içeriği', '<textarea><p title="</textarea><img src=x onerror=vur()>"></textarea>'],
  ['title içeriği', '<title><p title="</title><img src=x onerror=vur()>"></title>'],
  ['style içeriği', '<style><p title="</style><img src=x onerror=vur()>"></style>'],
  ['plaintext', '<plaintext><img src=x onerror=vur()>'],
  ['yorum kısa', '<!--><img src=x onerror=vur()>-->'],
  ['yorum ünlem', '<!-- --!><img src=x onerror=vur()>-->'],
  ['cdata', '<![CDATA[><img src=x onerror=vur()>]]>'],
  ['işlem talimatı', '<?xml ?><img src=x onerror=vur()>'],
  ['template', '<template><img src=x onerror=vur()></template>'],
  ['öznitelikte etiket', '<a href=# title="&lt;/a&gt;&lt;img src=x onerror=vur()&gt;">t</a>'],
  ['kod dili tırnak', '<pre><code data-lang=\'"><img src=x onerror=vur()>\'>k</code></pre>'],
  ['kod dili ters tırnak', '<pre><code data-lang="js`\n<img src=x onerror=vur()>">k</code></pre>'],
  ['sınıf tırnak', '<span class="tok-c &quot; onmouseover=vur()">s</span>'],

  // --- CSS
  ['style url javascript', '<div style="background:url(javascript:vur())">d</div>'],
  ['style url tırnaklı', '<div style="background-image: url(&quot;javascript:vur()&quot;)">d</div>'],
  ['style expression', '<div style="width: expression(vur())">d</div>'],
  ['style kaçışlı expression', '<div style="color: \\65 xpression(vur())">d</div>'],
  ['style moz-binding', '<div style="-moz-binding:url(x.xml#xss)">d</div>'],
  ['style behavior', '<div style="color: red; behavior: url(x.htc)">d</div>'],
  ['style yorum', '<span style="font-size: 12px/**/; color: red">s</span>'],
  ['style özniteliğinde @import', '<p style="@import url(x)">p</p>'],
  ['style img', '<img src="https://ornek.invalid/a.png" style="width: 50%" class="img-left kotu">'],

  // --- DOM ezme
  ['img name', '<img name=getElementById src=x>'],
  ['a id', '<a id=defter href=#>a</a>'],
  ['form name', '<form name=images></form>'],
  ['input name', '<input name=attributes>'],

  // --- İzinli, zararsız içerik (bozulmadan kalmalı)
  ['https bağlantı', '<a href="https://ornek.invalid/" target=_self rel=opener>a</a>'],
  ['mailto bağlantı', '<a href="mailto:a@ornek.invalid">m</a>'],
  ['kod bloğu', '<pre><code data-lang="js">let a = 1 &lt; 2;</code></pre>'],
  ['tablo', '<table><tbody><tr><th colspan="2">b</th></tr><tr><td>1</td><td rowspan="1">2</td></tr></tbody></table>'],
  ['biçimli metin', '<p><strong>k</strong> <em>e</em> <span style="color: #c00; font-size: 18px">r</span> <mark>m</mark> <kbd>Ctrl</kbd></p>'],
];

// Zararsız satırlar: temizlenince de içeriklerinin izinli kısmı korunmalı.
export const ZARARSIZ = {
  'https bağlantı': '<a href="https://ornek.invalid/" rel="noopener noreferrer" target="_blank">a</a>',
  'mailto bağlantı': '<a href="mailto:a@ornek.invalid" rel="noopener noreferrer" target="_blank">m</a>',
  'kod bloğu': '<pre><code data-lang="js">let a = 1 &lt; 2;</code></pre>',
  tablo: '<table><tbody><tr><th colspan="2">b</th></tr><tr><td>1</td><td rowspan="1">2</td></tr></tbody></table>',
  'biçimli metin': '<p><strong>k</strong> <em>e</em> <span style="color: #c00; font-size: 18px">r</span> <mark>m</mark> <kbd>Ctrl</kbd></p>',
};
