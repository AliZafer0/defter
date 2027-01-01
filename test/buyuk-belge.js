// Performans sınamaları için tohumlu büyük belge üreteci. Editörün ürettiği biçimde HTML verir: başlıklar (h1–h3),
// biçimli paragraflar, bağlantılar, listeler, alıntılar, tablolar ve kod blokları. Aynı tohum aynı belgeyi verir.
// Hem node testleri (test/performans.test.js) hem tarayıcıdaki ölçüm betiği kullanır.

const SOZCUKLER = (
  'defter kalem kağıt yazı satır sayfa bölüm başlık paragraf cümle sözcük harf anlam düşünce fikir konu ' +
  'sabah akşam gece gündüz yıl ay hafta gün saat dakika zaman mevsim bahar yaz güz kış deniz dağ orman ' +
  'şehir köy sokak ev pencere kapı bahçe ağaç çiçek yaprak toprak su ateş hava rüzgâr bulut yağmur kar ' +
  've ile ama fakat çünkü ancak hem de ya da gibi kadar için göre sonra önce şimdi hep yine artık belki ' +
  'bir iki üç birkaç her bütün çok az daha en pek oldukça biraz yalnız ayrıca özellikle sanki nasıl ' +
  'okumak yazmak görmek bilmek anlamak düşünmek söylemek gelmek gitmek bakmak çalışmak öğrenmek sevmek ' +
  'güzel uzun kısa büyük küçük yeni eski açık kapalı sessiz derin yüksek sıcak soğuk ince kalın hızlı ' +
  'çocuk insan kadın adam öğretmen usta çırak yolcu komşu arkadaş aile kardeş dede nine baba anne ' +
  'İstanbul Ankara İzmir Karadeniz Anadolu Ege Akdeniz Dicle Fırat Erciyes Uludağ Kapadokya ' +
  'ışık gölge renk ses koku tat dokunuş hatıra rüya umut sabır emek iş ekmek çay kahve sofra'
).split(' ');

/** mulberry32 */
function uretec(tohum) {
  let a = tohum >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {number} hedef üretilecek en az sözcük sayısı (metin sözcükleri; kod blokları sayılmaz)
 * @param {number} [tohum]
 * @returns {{html: string, sozcuk: number, baslik: number, kod: number, tablo: number}}
 */
export function buyukBelge(hedef, tohum = 42) {
  const rnd = uretec(tohum);
  const sec = (d) => d[Math.floor(rnd() * d.length)];
  const parca = [];
  let sozcuk = 0;
  let baslik = 0;
  let kod = 0;
  let tablo = 0;
  const cumle = (n) => {
    const s = Array.from({ length: n }, () => sec(SOZCUKLER));
    sozcuk += n;
    s[0] = s[0][0].toLocaleUpperCase('tr') + s[0].slice(1);
    return `${s.join(' ')}.`;
  };
  // Satır içi biçim: bazı sözcük öbekleri kalın, eğik ya da bağlantı
  const bicimli = (metin) => {
    const s = metin.split(' ');
    const r = rnd();
    if (s.length > 6 && r < 0.25) {
      const i = Math.floor(rnd() * (s.length - 3));
      const etiket = sec(['strong', 'em', 'u', 's']);
      s.splice(i, 2, `<${etiket}>${s[i]} ${s[i + 1]}</${etiket}>`);
    } else if (s.length > 6 && r < 0.32) {
      const i = Math.floor(rnd() * (s.length - 2));
      s.splice(i, 1, `<a href="https://ornek.com/${i}">${s[i]}</a>`);
    }
    return s.join(' ');
  };
  const paragraf = () => {
    const cumleler = 2 + Math.floor(rnd() * 5);
    return `<p>${Array.from({ length: cumleler }, () => bicimli(cumle(6 + Math.floor(rnd() * 14)))).join(' ')}</p>`;
  };

  let bolumNo = 0;
  while (sozcuk < hedef) {
    bolumNo++;
    parca.push(`<h1>${bolumNo}. ${cumle(3).slice(0, -1)}</h1>`);
    baslik++;
    for (let alt = 0; alt < 3 && sozcuk < hedef; alt++) {
      parca.push(`<h2>${cumle(4).slice(0, -1)}</h2>`);
      baslik++;
      for (let p = 0; p < 6 && sozcuk < hedef; p++) {
        const r = rnd();
        if (r < 0.08) {
          parca.push(`<ul>${Array.from({ length: 3 + Math.floor(rnd() * 4) }, () => `<li>${cumle(5 + Math.floor(rnd() * 6))}</li>`).join('')}</ul>`);
        } else if (r < 0.12) {
          parca.push(`<blockquote><p>${cumle(12)}</p></blockquote>`);
        } else if (r < 0.15) {
          parca.push(`<h3>${cumle(3).slice(0, -1)}</h3>`);
          baslik++;
        } else {
          parca.push(paragraf());
        }
      }
      if (rnd() < 0.18) {
        kod++;
        const satirlar = Array.from({ length: 4 + Math.floor(rnd() * 8) }, (_, i) =>
          `const d${i} = [${i}, ${i * 2}].map((x) =&gt; x * 2); // not ${i}`).join('\n');
        parca.push(`<pre><code data-lang="js">${satirlar}</code></pre>`);
      }
      if (rnd() < 0.08) {
        tablo++;
        const satir = () => `<tr>${Array.from({ length: 3 }, () => `<td>${cumle(2).slice(0, -1)}</td>`).join('')}</tr>`;
        parca.push(`<table><thead><tr><th>Ad</th><th>Yer</th><th>Not</th></tr></thead><tbody>${Array.from({ length: 5 }, satir).join('')}</tbody></table>`);
      }
    }
  }
  return { html: parca.join(''), sozcuk, baslik, kod, tablo };
}
