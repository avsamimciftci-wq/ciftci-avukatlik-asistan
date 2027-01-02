// "Pazartesi … bana hatırlatır mısın" gibi bir işten hatırlatma zamanını bulur.
// Kurallarla, bu sunucuda çalışır: işin metni dışarıdaki hiçbir yapay zekâ hizmetine gönderilmez (müvekkil bilgisi içerebilir).
const sade = (s: string) => s.replace(/İ/g, "i").replace(/I/g, "ı").toLowerCase().replace(/[çğıöşüâîû]/g, (c) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" } as Record<string, string>)[c]);
const SAYI: Record<string, number> = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10 };
const N = "(\\d{1,3}|bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on)";
const sayi = (x: string) => SAYI[x] ?? Number(x);
const AYLAR = ["ocak", "subat", "mart", "nisan", "mayis", "haziran", "temmuz", "agustos", "eylul", "ekim", "kasim", "aralik"];
const GUNLER: Record<string, number> = { pazartesi: 0, sali: 1, carsamba: 2, persembe: 3, cuma: 4, cumartesi: 5, pazar: 6 };
const TR = 3 * 3600e3, GUN = 864e5; // Türkiye UTC+3; hesaplar "TR saatini UTC gibi" tutan sayılarla yapılır

export const hatirlatIstiyor = (metin: string) =>
  /hatirla(t(?!ti|mis|mayin|mayiniz|ma(?!\s*(kur|yap|gonder))|irim)|talim|yalim)|unut(ma|may|tur)/.test(sade(metin));

// Dönen: hatırlatma anı; istek yoksa, gün yazmıyorsa ya da zaman geçmişse null
export function hatirlatmaZamani(metin: string, simdi = new Date()): Date | null {
  if (!hatirlatIstiyor(metin)) return null;
  let m = " " + sade(metin).replace(/['’`]/g, " ").replace(/\s+/g, " ") + " ";
  const s0 = simdi.getTime() + TR, bugun = Math.floor(s0 / GUN) * GUN;
  const haftaGunu = (new Date(bugun).getUTCDay() + 6) % 7; // pazartesi = 0
  const al = (r: RegExp) => { const x = m.match(r); if (x) m = m.replace(x[0], " "); return x; };
  const son = (t: number) => t > s0 ? new Date(t - TR) : null;

  // "2 saat sonra", "yarım saat sonra", "20 dakika sonra"
  const sure = m.match(new RegExp(`\\b(?:${N}|yarim) (saat|dakika|dk) (sonra|icinde)`));
  if (sure) return son(s0 + (sure[1] ? sayi(sure[1]) : 0.5) * (sure[2] === "saat" ? 3600e3 : 60e3));

  // "1 gün önce(den) hatırlat": bulunan günden geri gidilir
  const once = al(new RegExp(`\\b${N} gun once(den|sinden)?\\b`));

  // Saat
  let dk: number | null = null;
  const st = al(/\bsaat (\d{1,2})(?:[.:](\d{2}))?(?!\d)/) ?? al(/(?<![\d.])(\d{1,2}):(\d{2})(?!\d)/);
  if (st && +st[1] < 24 && +(st[2] ?? 0) < 60) {
    let sa = +st[1];
    if ((sa >= 1 && sa <= 6) || (sa < 12 && /\b(aksam|ogleden sonra)/.test(m))) sa += 12; // büroda "saat 3" öğleden sonradır
    dk = sa * 60 + +(st[2] ?? 0);
  } else if (/\bogleden sonra/.test(m)) dk = 14 * 60;
  else if (/\baksam/.test(m)) dk = 17 * 60;
  else if (/\b(oglen|ogle|ogleyin)\b/.test(m)) dk = 12 * 60;

  // Gün
  const tarih = (y: number, a: number, g: number) => { const t = Date.UTC(y, a, g); return new Date(t).getUTCDate() === g && new Date(t).getUTCMonth() === a ? t : null; };
  const yil = new Date(bugun).getUTCFullYear();
  const yilsiz = (a: number, g: number) => { const t = tarih(yil, a, g); return t !== null && t < bugun ? tarih(yil + 1, a, g) : t; };
  let gun: number | null = null, x: RegExpMatchArray | null;
  if ((x = m.match(/(?<![\d./])(\d{1,2})[./](\d{1,2})[./](20\d{2})(?!\d)/))) gun = tarih(+x[3], +x[2] - 1, +x[1]);
  else if ((x = m.match(new RegExp(`(?<!\\d)(\\d{1,2}) (${AYLAR.join("|")})[a-z]*(?: (20\\d{2}))?`)))) gun = x[3] ? tarih(+x[3], AYLAR.indexOf(x[2]), +x[1]) : yilsiz(AYLAR.indexOf(x[2]), +x[1]);
  else if ((x = m.match(/(?<![\d./])(\d{1,2})\.(\d{1,2})(?![\d/]|\.\d)/))) gun = yilsiz(+x[2] - 1, +x[1]);
  else if ((x = m.match(/\bay(?:in|in) (\d{1,2})(?!\d)/))) {
    const a = new Date(bugun).getUTCMonth(); gun = tarih(yil, a, +x[1]);
    if (gun !== null && gun < bugun) gun = tarih(yil, a + 1 > 11 ? 0 : a + 1, +x[1]) === null ? null : Date.UTC(yil, a + 1, +x[1]);
  } else if ((x = m.match(new RegExp(`\\b${N} (gun|hafta) (sonra|icinde)`)))) gun = bugun + sayi(x[1]) * (x[2] === "gun" ? 1 : 7) * GUN;
  else {
    const hg = m.match(/\b(pazartesi|sali|carsamba|persembe|cumartesi|cuma|pazar)(?:ye|ya|yi|si|leri|den|dan|nin|a|e|i)?\b/);
    const gelecekHafta = /\b(haftaya|(gelecek|onumuzdeki|oburku) hafta)/.test(m);
    if (hg) gun = gelecekHafta ? bugun + (7 - haftaGunu + GUNLER[hg[1]]) * GUN : bugun + (((GUNLER[hg[1]] - haftaGunu + 7) % 7) || 7) * GUN;
    else if (gelecekHafta) gun = bugun + 7 * GUN;
    else if (/\b(obur gun|ertesi gun|yarindan sonra)/.test(m)) gun = bugun + 2 * GUN;
    else if (/\byarin/.test(m)) gun = bugun + GUN;
    else if (/\b(bugun|bu aksam)/.test(m) || dk !== null) gun = bugun;
  }
  if (gun === null) return null;
  if (once) gun -= sayi(once[1]) * GUN;
  if (dk !== null) return son(gun + dk * 60e3);
  // Saat yazmıyorsa sabah 09:00; gün bugünse 16:00, o da geçtiyse bir saat sonra
  if (gun === bugun) return new Date(Math.max(bugun + 16 * 3600e3, s0 + 3600e3) - TR);
  return son(gun + 9 * 3600e3);
}
