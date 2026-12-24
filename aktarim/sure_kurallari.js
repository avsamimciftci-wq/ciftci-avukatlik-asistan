// Duruşma zaptı, tensip, ara karar vb. metninden verilen süreleri bulur ve son günü hesaplar.
// Yalnızca bu makinede çalışır; metin hiçbir yere gönderilmez ve yazılmaz.
// Sonuçlar TASLAKTIR: her kayıt "kontrol edin" notuyla gösterilmeli, son günü bir avukat doğrulamalıdır.
"use strict";

// Resmî tatiller (tam gün). Yarım günler (arife, 28 Ekim) tatil sayılmaz: hesap en erken güne göre kalsın.
const SABIT = ["01-01", "04-23", "05-01", "05-19", "07-15", "08-30", "10-29"];
const DINI = new Set([
  "2026-03-20", "2026-03-21", "2026-03-22", "2026-05-27", "2026-05-28", "2026-05-29", "2026-05-30",
  "2027-03-09", "2027-03-10", "2027-03-11", "2027-05-16", "2027-05-17", "2027-05-18", "2027-05-19",
]);
const DINI_SON_YIL = 2027; // sonraki yıllar eklenmezse uyarı verilir

const gun = (t) => new Date(t + "T00:00:00Z");
const yaz = (d) => d.toISOString().slice(0, 10);
const ekle = (d, n) => new Date(d.getTime() + n * 864e5);
const tatilMi = (d) => { const t = yaz(d); return [0, 6].includes(d.getUTCDay()) || SABIT.includes(t.slice(5)) || DINI.has(t); };

// HMK 92-93: başladığı gün sayılmaz; hafta/ay, karşılık gelen günde biter; son gün tatilse ilk iş gününe uzar.
// Adli tatil uzaması (HMK 104) işe göre değiştiği için UYGULANMAZ; yalnızca işaretlenir.
function sonGun(baslangic, miktar, birim) {
  const b = gun(baslangic); let d;
  if (birim === "ay") {
    const y = b.getUTCFullYear(), a = b.getUTCMonth() + miktar;
    d = new Date(Date.UTC(y, a, Math.min(b.getUTCDate(), new Date(Date.UTC(y, a + 1, 0)).getUTCDate())));
  } else d = ekle(b, miktar * (birim === "hafta" ? 7 : 1));
  const t = yaz(d).slice(5), adliTatil = t >= "07-20" && t <= "08-31";
  while (tatilMi(d)) d = ekle(d, 1);
  return { tarih: yaz(d), adliTatil, takvimEksik: d.getUTCFullYear() > DINI_SON_YIL };
}

const SAYI = { bir: 1, iki: 2, "üç": 3, "dört": 4, "beş": 5, "altı": 6, yedi: 7, sekiz: 8, on: 10, "onbeş": 15, "on beş": 15, yirmi: 20, otuz: 30 };
const SURE = /(?<![\wçğıöşü./])(\d{1,2}|on beş|onbeş|bir|iki|üç|dört|beş|altı|yedi|sekiz|on|yirmi|otuz)\s*(?:\(\s*[\wçğıöşü ]+\s*\)\s*)?(gün|hafta|ay)(?:lık|lik|luk|lük)?\s+(?:(?:kesin|ek|uygun|son)\s+)*(süre|mehil|içinde|içerisinde|zarfında|verilmesine|cevap)/g;

const SINIR = /(?<![0-9])\. |;|[\s,.](?=\d{1,2}\s?[-)]\s?[a-zçğıöşü])/;

// Sıra önemli: özgül olan önce
const KONULAR = [
  ["İstinaf süresi", /istinaf/], ["Temyiz süresi", /temyiz/],
  ["Bilirkişi raporuna itiraz / beyan süresi", /rapor[a-zçğıöşü]*[^.;]{0,80}(itiraz|beyan)|(itiraz|beyan)[^.;]{0,60}rapor/],
  ["Bilirkişi / keşif ücreti yatırma süresi", /(bilirkişi|keşif)[^.;]{0,60}(ücret|masraf|avans|gider)/],
  ["Tanık bildirme süresi", /tanık/],
  ["Gider / delil avansı yatırma süresi", /(gider|delil)\s+avans|avans/], ["Harç tamamlama süresi", /harc|harç/],
  ["Islah süresi", /ıslah/], ["Delil bildirme süresi", /delil/],
  ["Cevap dilekçesi süresi", /cevap/], ["İtiraz süresi", /itiraz/], ["Beyanda bulunma süresi", /beyan/],
];

// tur: 'zapt' | 'tensip' | 'arakarar' | 'karar'
function sureleriBul(metin, tur) {
  const m = metin.toLocaleLowerCase("tr-TR").replace(/\s+/g, " "), cikan = [], gorulen = new Set();
  for (const q of m.matchAll(SURE)) {
    const miktar = SAYI[q[1]] ?? Number(q[1]), birim = q[2];
    if (!miktar || miktar > 90) continue;
    // Cümle sınırı: nokta+boşluk, noktalı virgül ya da ara karar numarası ("5- ", "6) ")
    const once = m.slice(Math.max(0, q.index - 260), q.index).split(SINIR).pop();
    const sonra = m.slice(q.index + q[0].length, q.index + q[0].length + 260).split(SINIR)[0];
    const cumle = once + q[0] + sonra;
    if (/^\s*önce/.test(sonra) || /duruşma\s*(gün|tarih)[a-zçğıöşü]*(nden|ndan)\s*$/.test(once)) continue; // geriye doğru süre
    if (/cevaba cevap|ikinci cevap/.test(cumle)) continue; // başlangıcı karşı dilekçenin tebliği; buradan hesaplanamaz
    const yakin = once.slice(-140) + q[0] + sonra.slice(0, 140);
    const konu = (KONULAR.find(([, r]) => r.test(yakin)) || KONULAR.find(([, r]) => r.test(cumle)) || ["Verilen süre"])[0];
    const baslangic = /tebliğ|tebellüğ/.test(cumle) ? "teblig"
      : /bugünden|bu günden|duruşma[a-zçğıöşü]* itibaren|tefhim/.test(cumle) || tur === "zapt" ? "tefhim" : "teblig";
    const kesin = /kesin\s+(süre|mehil)/.test(cumle);
    // Rapora itiraz süresi rapor gelince başlar: zabıttan değil, Bilirkişi Raporu belgesinden üretilir
    if (konu.startsWith("Bilirkişi raporuna") && baslangic === "teblig") continue;
    const taraf = /taraflar|her iki taraf/.test(cumle) ? "taraflar" : /davacı|davacılar/.test(cumle) && /davalı/.test(cumle) ? "taraflar"
      : /davacı/.test(cumle) ? "davacı" : /davalı/.test(cumle) ? "davalı" : "";
    const anahtar = [konu, miktar, birim, taraf].join("|");
    if (gorulen.has(anahtar)) continue; gorulen.add(anahtar);
    cikan.push({ konu, miktar, birim, baslangic, kesin, taraf });
  }
  return cikan;
}
module.exports = { sonGun, sureleriBul, tatilMi };
