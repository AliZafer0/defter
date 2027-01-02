// Bul-değiştir düzenli ifadesinin ön denemesi (ReDoS koruması).
//
// Kullanıcının ifadesi ana iş parçacığında çalışmadan önce burada, belgenin aynı metinleri üzerinde çalıştırılır.
// Ana iş parçacığı bu işçiyi süre sınırıyla bekler; süre aşılırsa işçiyi sonlandırır (terminate), ifade reddedilir
// ve sayfa donmaz. Statik denetimin (find.js ifadeRiski) yakalayamadığı polinom yavaşlıkları ("a.*b" ile çok uzun
// paragraf) bu yolla durdurulur.
import { buildPattern, matchesIn } from './find.js';

self.onmessage = (e) => {
  const { kimlik, sorgu, secenek, metinler } = e.data;
  const p = buildPattern(sorgu, secenek);
  let n = 0;
  if (p) for (const t of metinler) n += matchesIn(t, p).length;
  self.postMessage({ kimlik, n });
};
