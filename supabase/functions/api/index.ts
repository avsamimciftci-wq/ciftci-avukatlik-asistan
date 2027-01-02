// ÇİFTÇİ AVUKATLIK ASİSTANI: tek API ucu.
// Her kişi Kurucu Avukatın verdiği kişisel kodla bir kez girer; telefon o andan sonra
// sunucunun ürettiği gizli anahtarla çalışır. Tarayıcıya hiçbir tablo açık değildir.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";
import { hatirlatIstiyor, hatirlatmaZamani } from "./hatirlat.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC") ?? "";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE") ?? "";
const SITE = Deno.env.get("SITE_ADRESI") ?? "https://example.com/";
const BUCKET = "belgeler";

if (VAPID_PUBLIC && VAPID_PRIVATE) webpush.setVapidDetails(SITE, VAPID_PUBLIC, VAPID_PRIVATE);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const yanit = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

class Hata extends Error {
  constructor(msg: string, public status = 400) { super(msg); }
}

// ---------- Roller ve yetkiler ----------
type Rol = "kurucu" | "avukat" | "stajyer" | "sekreter" | "muhasebe";
const ROLLER: Rol[] = ["kurucu", "avukat", "stajyer", "sekreter", "muhasebe"];
// Kurucu Avukatın isteği (2026-12-04): duruşma, keşif, süre ve işlerde kişi ayrımı yok; büroda herkes hepsini görür ve hepsinin bildirimini alır.
const TAKVIM: Rol[] = ["kurucu", "avukat", "stajyer", "sekreter", "muhasebe"]; // duruşma takvimini görür ve girer
const GOREV_VEREN: Rol[] = ["kurucu", "avukat", "sekreter"];                // başkasına iş verebilir
const DUYURU_YAZAN: Rol[] = ["kurucu", "avukat", "sekreter"];
const MASRAF_HEPSI: Rol[] = ["kurucu", "avukat", "muhasebe"];               // bütün masraf/avans kayıtlarını görür
const MASRAF_ISLEYEN: Rol[] = ["kurucu", "muhasebe"];                       // "muhasebeye işlendi" işaretler

type Kisi = { id: number; ad: string; unvan: string; rol: Rol; telefon: string | null };

// ---------- Yardımcılar ----------
const temiz = (x: unknown, n = 500) => String(x ?? "").replace(/\u0000/g, "").trim().slice(0, n);
const gunMu = (x: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(x ?? "")) ? String(x) : null;
const saatMi = (x: unknown) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(x ?? "")) ? String(x) : null;
const idMi = (x: unknown) => { const n = Number(x); if (!Number.isInteger(n) || n <= 0) throw new Hata("Geçersiz kayıt."); return n; };
const yetki = (k: Kisi, roller: Rol[]) => { if (!roller.includes(k.rol)) throw new Hata("Bu işlem için yetkiniz yok.", 403); };
// Türkiye saatiyle bugün (+gün)
const trGun = (ek = 0) => new Date(Date.now() + 3 * 3600e3 + ek * 864e5).toISOString().slice(0, 10);
const trTarih = (g: string) => { const [y, a, d] = g.split("-"); return `${d}.${a}.${y}`; };
const TUR_AD: Record<string, string> = { durusma: "Duruşma", kesif: "Keşif", kesin_sure: "Kesin süre", toplanti: "Toplantı", diger: "Diğer" };
// Yalnızca sunucunun verdiği yükleme yolları kabul edilir
const yolMu = (x: unknown) => { const y = temiz(x, 200); return /^u\/\d{4}-\d{2}\/[a-z0-9-]{8,60}\.[a-z0-9]{1,8}$/.test(y) ? y : null; };
const dosyaAdi = (x: unknown) => temiz(x, 120).replace(/[\\/]/g, " ") || null;

function esitMi(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const kodTemiz = (x: unknown) => temiz(x, 60).toLowerCase().replace(/\s+/g, "");
// Tahmin edilemez kod: karışmayan 31 harf/rakamdan 12 karakter, 4'erli gruplar
function gucluKod(onek = "ca") {
  const A = "abcdefghjkmnpqrstuvwxyz23456789", r = crypto.getRandomValues(new Uint32Array(12));
  const k = Array.from(r, (x) => A[x % A.length]).join("");
  return `${onek}-${k.slice(0, 4)}-${k.slice(4, 8)}-${k.slice(8)}`;
}
function rastgele(n = 32) {
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- Hatalı deneme sınırı ----------
const DENEME = { c: { sinir: 5, dk: 30 }, ip: { sinir: 10, dk: 30 }, genel: { sinir: 100, dk: 60 } } as const;
const denemeAnahtarlari = (cihaz: string, ip: string) => [["c", "c:" + cihaz], ["ip", "ip:" + ip], ["genel", "genel"]] as const;
async function denemeKontrol(cihaz: string, ip: string) {
  const { data } = await db.from("giris_denemeleri").select("kilit_bitis").in("anahtar", denemeAnahtarlari(cihaz, ip).map((x) => x[1]));
  const kilit = (data ?? []).map((x: any) => x.kilit_bitis ? Date.parse(x.kilit_bitis) : 0).reduce((a, b) => Math.max(a, b), 0);
  if (kilit > Date.now()) throw new Hata(`Çok fazla hatalı deneme yapıldı. ${Math.ceil((kilit - Date.now()) / 60000)} dakika sonra tekrar deneyin.`, 429);
}
async function denemeHata(cihaz: string, ip: string) {
  const simdi = Date.now();
  for (const [tur, anahtar] of denemeAnahtarlari(cihaz, ip)) {
    const { data: x } = await db.from("giris_denemeleri").select("hata, guncel").eq("anahtar", anahtar).maybeSingle();
    const onceki = x && simdi - Date.parse(x.guncel) < 3600_000 ? x.hata : 0;
    const hata = onceki + 1, kilitle = hata >= DENEME[tur].sinir;
    await db.from("giris_denemeleri").upsert({ anahtar, hata: kilitle ? 0 : hata, guncel: new Date(simdi).toISOString(),
      kilit_bitis: kilitle ? new Date(simdi + DENEME[tur].dk * 60000).toISOString() : null });
  }
}

// ---------- Bildirim ----------
type Hedef = "hepsi" | Rol[] | number[]; // number[] = kişi id'leri
async function bildir(hedef: Hedef, baslik: string, govde: string, ek: { sayfa?: string; haric?: number; mesaj_id?: number; durt?: boolean } = {}) {
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) return 0;
  let q = db.from("abonelikler").select("endpoint, abonelik, kisi_id, kisiler!inner(rol, aktif)").eq("kisiler.aktif", true);
  if (Array.isArray(hedef) && hedef.length && typeof hedef[0] === "number") q = q.in("kisi_id", hedef as number[]);
  else if (Array.isArray(hedef)) { if (!hedef.length) return 0; q = q.in("kisiler.rol", hedef as string[]); }
  if (ek.haric) q = q.neq("kisi_id", ek.haric);
  const { data } = await q;
  let basarili = 0;
  const kayit: any[] = [];
  await Promise.all((data ?? []).map(async (a: any) => {
    const sunucu = (() => { try { return new URL(a.endpoint).host; } catch { return "?"; } })();
    // Özel mesajlarda telefon, bildirimi gösterince bu numarayla "ulaştı" der (sw.js)
    const no = ek.mesaj_id ? crypto.randomUUID() : null;
    const ortak = { kisi_id: a.kisi_id, sunucu, baslik, no, mesaj_id: ek.mesaj_id ?? null, durtme: !!ek.durt };
    const mesaj = JSON.stringify({ baslik, govde, sayfa: ek.sayfa, ...(ek.durt ? { durt: true } : {}), ...(no ? { no, adres: `${Deno.env.get("SUPABASE_URL")}/functions/v1/api` } : {}) });
    try { await webpush.sendNotification(a.abonelik, mesaj, { TTL: 86400, urgency: "high" }); basarili++; kayit.push({ ...ortak, durum: 201, hata: null }); }
    catch (e: any) {
      kayit.push({ ...ortak, durum: e?.statusCode ?? 0, hata: String(e?.body ?? e?.message ?? e).slice(0, 300) });
      if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("abonelikler").delete().eq("endpoint", a.endpoint);
    }
  }));
  if (!kayit.length) kayit.push({ kisi_id: null, sunucu: "-", durum: -1, hata: "Gönderilecek abonelik bulunamadı", baslik, mesaj_id: ek.mesaj_id ?? null, durtme: !!ek.durt });
  await db.from("bildirim_kayit").insert(kayit).then(() => {}, () => {});
  return basarili;
}

// ---------- Oturum ----------
async function oturum(cihaz: unknown, anahtar: unknown): Promise<Kisi> {
  const c = temiz(cihaz, 80), a = temiz(anahtar, 100);
  if (!c || !a) throw new Hata("Oturum yok.", 401);
  const { data } = await db.from("cihazlar").select("anahtar, kisiler!inner(id, ad, unvan, rol, telefon, aktif)").eq("cihaz", c).maybeSingle();
  const k = (data as any)?.kisiler;
  if (!data || !esitMi(a, (data as any).anahtar) || !k?.aktif) throw new Hata("Oturumunuz kapandı. Lütfen kodunuzla yeniden girin.", 401);
  db.from("cihazlar").update({ son_gorulme: new Date().toISOString() }).eq("cihaz", c).then(() => {});
  return { id: k.id, ad: k.ad, unvan: k.unvan, rol: k.rol, telefon: k.telefon };
}

async function giris(g: any, ip: string) {
  const cihaz = temiz(g.cihaz, 80), kod = kodTemiz(g.kod);
  if (cihaz.length < 16) throw new Hata("Geçersiz cihaz.");
  if (!kod) throw new Hata("Kodunuzu yazın.");
  await denemeKontrol(cihaz, ip);
  let { data: kisi } = await db.from("kisiler").select("id, ad, unvan, rol, kod, telefon, aktif").eq("kod", kod).maybeSingle();
  if (kisi && !kisi.aktif) kisi = null;
  // İlk kurulum: hiç Kurucu Avukat yoksa sunucu sırrındaki KURUCU_KODU ile ilk hesap açılır
  if (!kisi) {
    const ilk = kodTemiz(Deno.env.get("KURUCU_KODU"));
    const { count } = await db.from("kisiler").select("id", { count: "exact", head: true }).eq("rol", "kurucu");
    if (ilk && !count && esitMi(kod, ilk)) {
      const { data: yeni, error } = await db.from("kisiler").insert({ ad: "Avukat", unvan: "Avukat", rol: "kurucu", kod: gucluKod() })
        .select("id, ad, unvan, rol, kod, telefon, aktif").single();
      if (error) throw error;
      kisi = yeni;
    }
  }
  if (!kisi) { await denemeHata(cihaz, ip); throw new Hata("Kod hatalı. Kodunuzu büro yöneticisinden alabilirsiniz.", 401); }
  await db.from("giris_denemeleri").delete().eq("anahtar", "c:" + cihaz);
  const anahtar = rastgele();
  await db.from("cihazlar").upsert({ cihaz, anahtar, kisi_id: kisi.id, aciklama: temiz(g.aciklama, 120) || null, son_gorulme: new Date().toISOString() });
  return { anahtar, kisi: { id: kisi.id, ad: kisi.ad, unvan: kisi.unvan, rol: kisi.rol } };
}

// ---------- Dosya ----------
async function yuklemeAdresi(g: any) {
  const uzanti = (temiz(g.ad, 120).split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin";
  const yol = `u/${trGun().slice(0, 7)}/${crypto.randomUUID()}.${uzanti}`;
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(yol);
  if (error) throw error;
  return { yol, adres: data.signedUrl };
}
async function dosyaAdresi(yol: string | null) {
  if (!yol) return null;
  const { data } = await db.storage.from(BUCKET).createSignedUrl(yol, 3600);
  return data?.signedUrl ?? null;
}
// Bir dosya özel yazışmanın ekiyse yalnız o yazışmanın iki tarafı kullanabilir (açma ya da başka yere ekleme)
async function ekErisimi(yol: string | null, ben: Kisi) {
  if (!yol) return;
  const { data } = await db.from("sohbet").select("kisi_id, alici_id").eq("yol", yol).not("alici_id", "is", null).limit(5);
  if ((data ?? []).length && !(data ?? []).some((m: any) => !m.alici_id || m.kisi_id === ben.id || m.alici_id === ben.id)) throw new Hata("Dosya bulunamadı.", 404);
}
async function dosyaSil(...yollar: (string | null | undefined)[]) {
  const y = yollar.filter(Boolean) as string[];
  if (y.length) await db.storage.from(BUCKET).remove(y);
}

// ---------- Kişi listesi (seçim kutuları için) ----------
async function kisiAdlari() {
  const { data } = await db.from("kisiler").select("id, ad, unvan, rol").eq("aktif", true).order("id");
  return data ?? [];
}

// ---------- Takvim ----------
function takvimVeri(g: any) {
  const tur = String(g.tur);
  if (!TUR_AD[tur]) throw new Hata("Kayıt türünü seçin.");
  const tarih = gunMu(g.tarih);
  if (!tarih) throw new Hata("Tarihi seçin.");
  const saat = g.saat ? saatMi(g.saat) : null;
  if (g.saat && !saat) throw new Hata("Saati 10:30 biçiminde yazın.");
  if (tur === "durusma" && !saat) throw new Hata("Duruşma saatini yazın.");
  const v = {
    tur, tarih, saat, mahkeme: temiz(g.mahkeme, 160), esas_no: temiz(g.esas_no, 60), muvekkil: temiz(g.muvekkil, 160),
    konu: temiz(g.konu, 300), notlar: temiz(g.notlar, 2000), sorumlu_id: g.sorumlu_id ? idMi(g.sorumlu_id) : null,
  };
  if (!v.konu && !v.esas_no && !v.muvekkil) throw new Hata("Müvekkil, esas no ya da konu yazın.");
  return v;
}
function takvimSatir(t: any) {
  return `${TUR_AD[t.tur]}${t.saat ? " " + t.saat : ""} · ${[t.mahkeme, t.esas_no].filter(Boolean).join(" ")}${t.muvekkil ? " · " + t.muvekkil : ""}`;
}

// ---------- İcra Profesörü aktarımı ----------
// Program; bas–bit aralığındaki BÜTÜN kayıtları gönderir. Aralıkta olup listede olmayan aktarılmış kayıt,
// İcra Profesörü'nde silinmiş sayılır ve (hâlâ bekliyorsa) iptal edilir. Büronun girdiği durum, sonuç ve
// notlar korunur; yalnızca İcra Profesörü'nden gelen alanlar güncellenir.
const KAYNAK = "icraprof";
const SILINDI = "İcra Profesörü'nde silindi.";
const adAnahtar = (x: unknown) => String(x ?? "").toLocaleLowerCase("tr-TR").replace(/\bav\.?\s*/g, "").replace(/[^a-zçğıöşü]/g, "");

async function takvimAktar(g: any) {
  const bas = gunMu(g.bas), bit = gunMu(g.bit);
  if (!bas || !bit || bas > bit) throw new Hata("Geçersiz aralık.");
  if (!Array.isArray(g.kayitlar) || g.kayitlar.length > 20000) throw new Hata("Geçersiz kayıt listesi.");

  // Sorumlu avukat adı → kisiler.id
  const { data: kisiler } = await db.from("kisiler").select("id, ad").eq("aktif", true);
  const kisiMap = new Map<string, number>();
  for (const k of kisiler ?? []) kisiMap.set(adAnahtar(k.ad), k.id);

  // Gelenleri temizle (asgari alanlar; fazlası yok sayılır)
  const gelen = new Map<string, any>();
  let atlanan = 0;
  for (const x of g.kayitlar) {
    const kid = temiz(x?.kaynak_id, 40);
    const tarih = gunMu(x?.tarih);
    const tur = TUR_AD[String(x?.tur)] ? String(x.tur) : "diger";
    if (!/^[a-z]:\d{1,12}$/.test(kid) || !tarih) { atlanan++; continue; }
    const sorumluAd = adAnahtar(x?.sorumlu);
    gelen.set(kid, {
      tur, tarih, saat: x?.saat ? saatMi(String(x.saat).slice(0, 5)) : null,
      mahkeme: temiz(x?.mahkeme, 160), esas_no: temiz(x?.esas_no, 60), muvekkil: temiz(x?.muvekkil, 160),
      konu: temiz(x?.konu, 300), sorumlu_id: sorumluAd ? kisiMap.get(sorumluAd) ?? null : null,
    });
  }

  // Mevcut aktarılmış kayıtlar: gelenlerin kimlikleriyle + aralıktakiler (silinenleri bulmak için)
  const mevcut = new Map<string, any>();
  const alan = "id, kaynak_id, tarih, durum, sonuc, sorumlu_id";
  const ids = [...gelen.keys()];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db.from("takvim").select(alan).eq("kaynak", KAYNAK).in("kaynak_id", ids.slice(i, i + 200));
    if (error) throw error;
    for (const r of data ?? []) mevcut.set(r.kaynak_id, r);
  }
  const aralikta: any[] = [];
  for (let s = 0; ; s += 1000) {
    const { data, error } = await db.from("takvim").select(alan).eq("kaynak", KAYNAK).gte("tarih", bas).lte("tarih", bit).order("id").range(s, s + 999);
    if (error) throw error;
    aralikta.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }

  const simdi = new Date().toISOString();
  let eklenen = 0, guncellenen = 0, iptal = 0;
  const yeniler: any[] = [];
  for (const [kid, v] of gelen) {
    const e = mevcut.get(kid);
    if (!e) { yeniler.push({ ...v, kaynak: KAYNAK, kaynak_id: kid, kaynak_guncel: simdi }); continue; }
    const { sorumlu_id, ...ana } = v;
    const d: any = { ...ana, kaynak_guncel: simdi };
    if (!e.sorumlu_id && sorumlu_id) d.sorumlu_id = sorumlu_id;          // büronun verdiği sorumluyu değiştirme
    if (e.durum === "iptal" && e.sonuc === SILINDI) { d.durum = "bekliyor"; d.sonuc = ""; } // geri geldi
    const { error } = await db.from("takvim").update(d).eq("id", e.id);
    if (error) throw error;
    guncellenen++;
  }
  for (let i = 0; i < yeniler.length; i += 500) {
    const { error } = await db.from("takvim").insert(yeniler.slice(i, i + 500));
    if (error) throw error;
    eklenen += Math.min(500, yeniler.length - i);
  }
  // Gündüz (07–21) yapılan aktarımda bugüne/yarına düşen yeni kayıtlar anında herkese bildirilir; gece gelenler sabah özetinde
  const saatTR = Number(new Date().toLocaleString("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", hour12: false }));
  const yakinYeni = yeniler.filter((x) => x.tarih >= trGun() && x.tarih <= trGun(1));
  if (saatTR >= 7 && saatTR < 21 && yakinYeni.length && yakinYeni.length <= 30)
    await bildir("hepsi", `🆕 ${yakinYeni.length} yeni kayıt · bugün/yarın`, satirlar(yakinYeni.map((x) => `${trTarih(x.tarih)} ` + takvimSatir(x))),
      { sayfa: yakinYeni.every((x) => ["durusma", "kesif"].includes(x.tur)) ? "takvim" : "isler" });
  // Aralıkta olup artık gelmeyen, hâlâ bekleyen kayıtlar: İcra Profesörü'nde silinmiş
  const silinen = aralikta.filter((r) => !gelen.has(r.kaynak_id) && r.durum === "bekliyor").map((r) => r.id);
  for (let i = 0; i < silinen.length; i += 200) {
    const parca = silinen.slice(i, i + 200);
    const { data, error } = await db.from("takvim").update({ durum: "iptal", sonuc: SILINDI }).in("id", parca).eq("sonuc", "").select("id");
    if (error) throw error;
    iptal += (data ?? []).length;
  }
  return { eklenen, guncellenen, iptal, atlanan };
}

// ---------- Ana işlem ----------
async function isle(g: any, ip: string): Promise<unknown> {
  const eylem = String(g.eylem ?? "");

  // Oturumsuz işlemler
  if (eylem === "giris") return giris(g, ip);
  if (eylem === "sabah_ozet" || eylem === "aksam_hatirlat" || eylem === "gorev_hatirlat") {
    const cron = Deno.env.get("CRON_ANAHTARI");
    if (!cron || !esitMi(temiz(g.cron, 200), cron)) throw new Hata("Yetkisiz.", 401);
    return eylem === "sabah_ozet" ? sabahOzet() : eylem === "gorev_hatirlat" ? gorevHatirlat() : aksamHatirlat();
  }
  if (eylem === "ozel_sil") {
    // Zamanlı iş (dakikada bir): okunup süresi dolan özel mesajlar ekleriyle birlikte kalıcı silinir
    const cron = Deno.env.get("CRON_ANAHTARI");
    if (!cron || !esitMi(temiz(g.cron, 200), cron)) throw new Hata("Yetkisiz.", 401);
    const { data, error } = await db.rpc("ozel_silinecekler");
    if (error) throw error;
    if (!data?.length) return { silinen: 0 };
    const { error: e2 } = await db.from("sohbet").delete().in("id", data.map((m: any) => m.id));
    if (e2) throw e2;
    await dosyaSil(...data.map((m: any) => m.yol));
    return { silinen: data.length };
  }
  if (eylem === "grup_eski_sil") {
    // Bakım için: cron sırrıyla elle çalıştırma; "dene" ile yalnız sayar, silmez
    const cron = Deno.env.get("CRON_ANAHTARI");
    if (!cron || !esitMi(temiz(g.cron, 200), cron)) throw new Hata("Yetkisiz.", 401);
    return grupEskiSil(g.dene ? Math.max(0, Number(g.gun) || 0) : GRUP_SAKLA_GUN, !!g.dene);
  }
  if (eylem === "bildirim_dene") {
    // Yalnız bakım için: cron sırrıyla, verilen kişilere deneme bildirimi
    const cron = Deno.env.get("CRON_ANAHTARI");
    if (!cron || !esitMi(temiz(g.cron, 200), cron)) throw new Hata("Yetkisiz.", 401);
    const kisiler = (Array.isArray(g.kisiler) ? g.kisiler : []).map(Number).filter((x: number) => x > 0);
    const n = await bildir(kisiler.length ? kisiler : "hepsi", "🔔 Deneme bildirimi", "Bildirimler çalışıyor.", { sayfa: "ana" });
    const { data } = await db.from("bildirim_kayit").select("*").order("id", { ascending: false }).limit(20);
    return { basarili: n, kayit: data };
  }
  if (eylem === "bildirim_ulasti") {
    // Telefon bildirimi gösterdi. Oturum yok: rastgele numarayı yalnız o telefon bilir; hiçbir bilgi dönmez.
    const no = String(g.no ?? "");
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(no)) return { tamam: true };
    // Gönderim kaydı bütün telefonlara gönderim bitince yazılır; telefon daha hızlı davranırsa kısa süre beklenir
    for (let i = 0; i < 3; i++) {
      const { data } = await db.from("bildirim_kayit").update({ ulasti_at: new Date().toISOString() }).eq("no", no).is("ulasti_at", null).select("id");
      if (data?.length) break;
      await new Promise((r) => setTimeout(r, 1500));
    }
    return { tamam: true };
  }
  if (eylem === "takvim_aktar") {
    // İcra Profesörü sunucusundaki aktarım programı çağırır; ayrı sırla korunur
    const sir = Deno.env.get("AKTARIM_ANAHTARI");
    if (!sir || sir.length < 24 || !esitMi(temiz(g.aktarim, 200), sir)) throw new Hata("Yetkisiz.", 401);
    return takvimAktar(g);
  }

  const ben = await oturum(g.cihaz, g.anahtar);

  switch (eylem) {
    case "ben": {
      const [kisiler, ozet] = await Promise.all([kisiAdlari(), sayilar(ben)]);
      return { kisi: ben, vapid: VAPID_PUBLIC, kisiler, ...ozet };
    }
    case "cikis":
      await db.from("cihazlar").delete().eq("cihaz", temiz(g.cihaz, 80));
      return { tamam: true };
    case "abone_ol": {
      const a = g.abonelik;
      if (!a?.endpoint || !/^https:\/\//.test(a.endpoint)) throw new Hata("Geçersiz abonelik.");
      await db.from("abonelikler").delete().eq("cihaz", temiz(g.cihaz, 80)).neq("endpoint", a.endpoint);
      await db.from("abonelikler").upsert({ endpoint: a.endpoint, cihaz: temiz(g.cihaz, 80), kisi_id: ben.id, abonelik: a });
      return { tamam: true };
    }
    case "deneme_bildirim":
      return { gonderilen: await bildir([ben.id], "Deneme bildirimi", "Bildirimler bu telefonda çalışıyor.") };
    case "yukleme_adresi": return yuklemeAdresi(g);
    case "dosya_adresi": {
      const yol = yolMu(g.yol);
      if (!yol) throw new Hata("Dosya bulunamadı.");
      // Özel yazışmanın eki yalnız o yazışmanın iki tarafına açılır (adresi bir şekilde öğrenen üçüncü kişiye açılmaz)
      await ekErisimi(yol, ben);
      return { adres: await dosyaAdresi(yol) };
    }

    // ----- Takvim -----
    case "takvim_liste": {
      yetki(ben, TAKVIM);
      const bas = gunMu(g.bas) ?? trGun(-7), bit = gunMu(g.bit) ?? trGun(60);
      let q = db.from("takvim").select("*").gte("tarih", bas).lte("tarih", bit).order("tarih").order("saat", { nullsFirst: true });
      if (g.benim) q = q.or(`sorumlu_id.eq.${ben.id},and(sorumlu_id.is.null,kaynak.eq.${KAYNAK})`);
      const { data } = await q;
      return { kayitlar: data ?? [] };
    }
    case "takvim_ara": {
      yetki(ben, TAKVIM);
      const s = temiz(g.metin, 60).replace(/[%,()]/g, " ");
      if (s.length < 2) return { kayitlar: [] };
      const { data } = await db.from("takvim").select("*")
        .or(`muvekkil.ilike.%${s}%,esas_no.ilike.%${s}%,mahkeme.ilike.%${s}%,konu.ilike.%${s}%`)
        .order("tarih", { ascending: false }).limit(50);
      return { kayitlar: data ?? [] };
    }
    case "takvim_kaydet": {
      yetki(ben, TAKVIM);
      const v = takvimVeri(g);
      if (g.id) {
        const id = idMi(g.id);
        const { data: eski } = await db.from("takvim").select("sorumlu_id").eq("id", id).maybeSingle();
        if (!eski) throw new Hata("Kayıt bulunamadı.", 404);
        await db.from("takvim").update(v).eq("id", id);
        return { id };
      }
      const { data, error } = await db.from("takvim").insert({ ...v, ekleyen_id: ben.id }).select("id").single();
      if (error) throw error;
      // Yeni kayıt bütün büroya bildirilir (girenin kendisi hariç)
      await bildir("hepsi", `📅 Yeni ${TUR_AD[v.tur].toLowerCase()}: ${trTarih(v.tarih)}`, takvimSatir(v), { sayfa: "takvim", haric: ben.id });
      return { id: data.id };
    }
    case "takvim_sonuc": {
      // Duruşma sonrası: tamamlandı / ertelendi (yeni tarih açılır) / iptal
      yetki(ben, TAKVIM);
      const id = idMi(g.id), durum = String(g.durum);
      if (!["tamamlandi", "ertelendi", "iptal", "bekliyor"].includes(durum)) throw new Hata("Durumu seçin.");
      const { data: t } = await db.from("takvim").select("*").eq("id", id).maybeSingle();
      if (!t) throw new Hata("Kayıt bulunamadı.", 404);
      let sonraki_id = t.sonraki_id;
      if (durum === "ertelendi" && !sonraki_id) {
        const yeniTarih = gunMu(g.yeni_tarih);
        if (!yeniTarih) throw new Hata("Ertelenen duruşmanın yeni tarihini seçin.");
        const yeniSaat = saatMi(g.yeni_saat) ?? t.saat;
        const { data: y, error } = await db.from("takvim").insert({
          tur: t.tur, tarih: yeniTarih, saat: yeniSaat, mahkeme: t.mahkeme, esas_no: t.esas_no, muvekkil: t.muvekkil,
          konu: t.konu, sorumlu_id: t.sorumlu_id, notlar: temiz(g.sonuc, 2000) ? `Önceki celse (${trTarih(t.tarih)}): ${temiz(g.sonuc, 2000)}` : "",
          ekleyen_id: ben.id,
        }).select("id").single();
        if (error) throw error;
        sonraki_id = y.id;
      }
      await db.from("takvim").update({ durum, sonuc: temiz(g.sonuc, 2000), sonraki_id }).eq("id", id);
      return { tamam: true, sonraki_id };
    }
    case "takvim_sil": {
      yetki(ben, TAKVIM);
      const id = idMi(g.id);
      const { data: t } = await db.from("takvim").select("ekleyen_id").eq("id", id).maybeSingle();
      if (!t) throw new Hata("Kayıt bulunamadı.", 404);
      if (ben.rol !== "kurucu" && t.ekleyen_id !== ben.id) throw new Hata("Yalnızca kaydı giren ya da büro yöneticisi silebilir.", 403);
      await db.from("takvim").update({ sonraki_id: null }).eq("sonraki_id", id);
      await db.from("takvim").delete().eq("id", id);
      return { tamam: true };
    }

    // ----- Görevler -----
    case "gorev_liste": {
      const kapsam = String(g.kapsam ?? "hepsi");
      let q = db.from("gorevler").select("*");
      if (kapsam === "verdigim") q = q.eq("veren_id", ben.id);
      else if (kapsam === "bana") q = q.or(`atanan_id.eq.${ben.id},atanan_id.is.null`); // atananı olmayan iş herkesindir. "hepsi": bütün büronun işleri, herkese açık
      if (g.yapilanlar) q = q.eq("durum", "yapildi").order("yapildi_at", { ascending: false }).limit(50);
      else q = q.eq("durum", "acik").order("son_tarih", { nullsFirst: false }).order("id");
      const { data } = await q;
      return { gorevler: data ?? [] };
    }
    case "gorev_ekle": {
      const atanan = g.atanan_id === "herkes" ? null : idMi(g.atanan_id); // null = herkes
      if (atanan !== ben.id) yetki(ben, GOREV_VEREN); // herkes kendine not alabilir
      const baslik = temiz(g.baslik, 200);
      const resimler = (Array.isArray(g.resimler) ? g.resimler : []).map(yolMu).filter(Boolean).slice(0, 6) as string[];
      for (const y of resimler) await ekErisimi(y, ben);
      // WhatsApp gibi ekler: belge, kişi, konum (en çok 10)
      const ekler = (Array.isArray(g.ekler) ? g.ekler : []).slice(0, 10).map((x: any) => {
        if (x?.tur === "dosya") { const yol = yolMu(x.yol); return yol ? { tur: "dosya", yol, ad: dosyaAdi(x.ad) ?? "Belge" } : null; }
        if (x?.tur === "kisi") { const ad = temiz(x.ad, 120), tel = temiz(x.tel, 40).replace(/[^\d+ ()-]/g, ""); return ad && tel ? { tur: "kisi", ad, tel } : null; }
        if (x?.tur === "konum") { const e = Number(x.enlem), b = Number(x.boylam);
          return Math.abs(e) <= 90 && Math.abs(b) <= 180 && (e || b) ? { tur: "konum", enlem: +e.toFixed(6), boylam: +b.toFixed(6), hassasiyet: Math.round(Number(x.hassasiyet) || 0) || null } : null; }
        return null;
      }).filter(Boolean);
      if (!baslik && !resimler.length && !ekler.length) throw new Hata("İşi kısaca yazın.");
      for (const e of ekler as any[]) if (e.tur === "dosya") await ekErisimi(e.yol, ben);
      const ilkEk: any = ekler[0];
      const varsayilan = resimler.length ? "📷 Fotoğraflı iş" : ilkEk?.tur === "dosya" ? "📄 " + ilkEk.ad : ilkEk?.tur === "kisi" ? "👤 " + ilkEk.ad : ilkEk ? "📍 Konum" : "";
      const v = { baslik: baslik || varsayilan, aciklama: temiz(g.aciklama, 2000), veren_id: ben.id, atanan_id: atanan,
        son_tarih: gunMu(g.son_tarih), oncelik: g.oncelik === "acil" ? "acil" : "normal", resimler, ekler,
        // Yazıdaki gün önceliklidir; yoksa seçilen son günün sabahı 09:00
        hatirlat_at: (hatirlatmaZamani(`${baslik}\n${temiz(g.aciklama, 2000)}`)?.toISOString()
          ?? ((gunMu(g.son_tarih) ?? "") > trGun() ? `${gunMu(g.son_tarih)}T06:00:00.000Z` : null)) as string | null };
      const { data, error } = await db.from("gorevler").insert(v).select("id").single();
      if (error) throw error;
      const kime = atanan === null ? "Herkes" : (await kisiAdlari()).find((k: any) => k.id === atanan)?.ad ?? "";
      await bildir("hepsi", `${v.oncelik === "acil" ? "🔴 ACİL iş" : "📌 Yeni iş"} · ${ben.ad}${atanan !== ben.id && kime ? " → " + kime : ""}`,
        v.baslik + (resimler.length ? ` · 📷 ${resimler.length} fotoğraf` : "") + (ekler.length ? ` · 📎 ${ekler.length} ek` : "") + (v.son_tarih ? ` (son gün ${trTarih(v.son_tarih)})` : ""), { sayfa: "gorevler", haric: ben.id });
      return { id: data.id, hatirlat_at: v.hatirlat_at, gun_yok: !v.hatirlat_at && hatirlatIstiyor(`${baslik}\n${v.aciklama}`) };
    }
    case "gorev_yapildi": {
      const id = idMi(g.id);
      const { data: t } = await db.from("gorevler").select("*").eq("id", id).maybeSingle();
      if (!t) throw new Hata("İş bulunamadı.", 404);
      if (t.atanan_id && t.atanan_id !== ben.id && t.veren_id !== ben.id && ben.rol !== "kurucu") throw new Hata("Bu iş size ait değil.", 403);
      const geri = !!g.geri;
      await db.from("gorevler").update(geri ? { durum: "acik", yapildi_at: null } :
        { durum: "yapildi", yapildi_not: temiz(g.not, 1000), yapildi_at: new Date().toISOString() }).eq("id", id);
      if (!geri)
        await bildir("hepsi", `✅ Yapıldı · ${ben.ad}`, t.baslik + (temiz(g.not, 200) ? ` — ${temiz(g.not, 200)}` : ""), { sayfa: "gorevler", haric: ben.id });
      return { tamam: true };
    }
    case "gorev_sil": {
      const id = idMi(g.id);
      const { data: t } = await db.from("gorevler").select("veren_id, resimler, ekler").eq("id", id).maybeSingle();
      if (!t) throw new Hata("İş bulunamadı.", 404);
      if (t.veren_id !== ben.id && ben.rol !== "kurucu") throw new Hata("İşi yalnızca veren silebilir.", 403);
      await db.from("gorevler").delete().eq("id", id);
      await dosyaSil(...(t.resimler ?? []), ...((t.ekler ?? []) as any[]).filter((x) => x?.tur === "dosya").map((x) => x.yol));
      return { tamam: true };
    }

    // ----- Duyurular -----
    case "duyuru_liste": {
      const { data } = await db.from("duyurular").select("*").order("created_at", { ascending: false }).limit(50);
      const { data: gor } = await db.from("duyuru_gorulme").select("duyuru_id").eq("kisi_id", ben.id);
      const gordum = new Set((gor ?? []).map((x: any) => x.duyuru_id));
      return { duyurular: (data ?? []).map((d: any) => ({ ...d, gordum: gordum.has(d.id) })) };
    }
    case "duyuru_ekle": {
      yetki(ben, DUYURU_YAZAN);
      const baslik = temiz(g.baslik, 160), metin = temiz(g.metin, 5000);
      if (!baslik) throw new Hata("Duyurunun başlığını yazın.");
      const yol = g.yol ? yolMu(g.yol) : null;
      await ekErisimi(yol, ben);
      const { data, error } = await db.from("duyurular").insert({ baslik, metin, yol, dosya_adi: yol ? dosyaAdi(g.dosya_adi) : null, yazan_id: ben.id }).select("id").single();
      if (error) throw error;
      await db.from("duyuru_gorulme").insert({ duyuru_id: data.id, kisi_id: ben.id });
      await bildir("hepsi", `📢 Duyuru · ${baslik}`, metin.slice(0, 140), { sayfa: "duyurular", haric: ben.id });
      return { id: data.id };
    }
    case "duyuru_gor": {
      await db.from("duyuru_gorulme").upsert({ duyuru_id: idMi(g.id), kisi_id: ben.id }, { ignoreDuplicates: true });
      return { tamam: true };
    }
    case "duyuru_gorenler": {
      const { data } = await db.from("duyuru_gorulme").select("kisi_id, at").eq("duyuru_id", idMi(g.id));
      return { gorenler: data ?? [] };
    }
    case "duyuru_sil": {
      const id = idMi(g.id);
      const { data: d } = await db.from("duyurular").select("yazan_id, yol").eq("id", id).maybeSingle();
      if (!d) throw new Hata("Duyuru bulunamadı.", 404);
      if (d.yazan_id !== ben.id && ben.rol !== "kurucu") throw new Hata("Duyuruyu yalnızca yazan silebilir.", 403);
      await db.from("duyurular").delete().eq("id", id);
      await dosyaSil(d.yol);
      return { tamam: true };
    }

    // ----- Ekip sohbeti -----
    case "sohbet_ozet": {
      // Sohbetler listesi (WhatsApp gibi): ekip grubu ve her kişiyle özel yazışmanın son mesajı, okunmamış sayısı
      const [{ data: son }, { data: gr }, { data: oo }, { data: ko }, gorulme] = await Promise.all([
        db.from("sohbet").select("id, kisi_id, alici_id, metin, tur, dosya_adi, created_at")
          .or(`alici_id.is.null,kisi_id.eq.${ben.id},alici_id.eq.${ben.id}`).order("id", { ascending: false }).limit(1000),
        db.from("sohbet_okuma").select("son_id").eq("kisi_id", ben.id).maybeSingle(),
        db.from("ozel_okuma").select("karsi_id, son_id").eq("kisi_id", ben.id),
        db.from("ozel_okuma").select("kisi_id, son_id").eq("karsi_id", ben.id),
        sonGorulme(ben),
      ]);
      const karsiOkudu = new Map((ko ?? []).map((x: any) => [x.kisi_id, x.son_id]));
      const okunan = new Map((oo ?? []).map((x: any) => [x.karsi_id, x.son_id]));
      const grup: any = { son: null, okunmamis: 0 };
      const ozel = new Map<number, any>();
      for (const m of son ?? []) {
        if (!m.alici_id) { grup.son ??= m; if (m.kisi_id !== ben.id && m.id > (gr?.son_id ?? 0)) grup.okunmamis++; continue; }
        const karsi = m.kisi_id === ben.id ? m.alici_id : m.kisi_id;
        const o = ozel.get(karsi) ?? { kisi_id: karsi, son: m, okunmamis: 0, okundu: (karsiOkudu.get(karsi) ?? 0) >= m.id };
        ozel.set(karsi, o);
        if (m.alici_id === ben.id && m.id > (okunan.get(karsi) ?? 0)) o.okunmamis++;
      }
      return { grup, ozel: [...ozel.values()], gorulme };
    }
    case "sohbet_liste": {
      const ile = await kanalIle(g, ben);
      let q = kanalFiltre(db.from("sohbet").select("*"), ben, ile).order("id", { ascending: false }).limit(60);
      if (g.once_id) q = q.lt("id", idMi(g.once_id));
      if (g.sonra_id) q = q.gt("id", Number(g.sonra_id) || 0);
      const { data } = await q;
      const { data: ok } = ile
        ? await db.from("ozel_okuma").select("kisi_id, son_id, yaziyor_at").or(ciftFiltre(ben, ile, "kisi_id", "karsi_id"))
        : await db.from("sohbet_okuma").select("kisi_id, son_id, yaziyor_at");
      // Yanıt verilen mesajların kısa hâli (liste dışında kalmış olabilirler)
      const yanitIdler = [...new Set((data ?? []).map((m: any) => m.yanit_id).filter(Boolean))];
      const { data: al0 } = yanitIdler.length
        ? await db.from("sohbet").select("id, kisi_id, alici_id, metin, tur, dosya_adi").in("id", yanitIdler)
        : { data: [] as any[] };
      const al = (al0 ?? []).filter((m: any) => gorebilir(m, ben));
      const mesajIdler = (data ?? []).map((m: any) => m.id);
      const { data: yz } = mesajIdler.length
        ? await db.from("sohbet_yildiz").select("mesaj_id").eq("kisi_id", ben.id).in("mesaj_id", mesajIdler)
        : { data: [] as any[] };
      // Anket ve etkinlik mesajlarının oyları
      const oyluIdler = (data ?? []).filter((m: any) => m.tur === "anket" || m.tur === "etkinlik").map((m: any) => m.id);
      const { data: oylar } = oyluIdler.length
        ? await db.from("sohbet_oy").select("mesaj_id, kisi_id, secenek").in("mesaj_id", oyluIdler)
        : { data: [] as any[] };
      // Özel yazışmada karşı tarafın okumadığı mesajlarımın bildirim durumu (gönderildi / telefona ulaştı / dürtüldü)
      const bildirimler: Record<string, any> = {};
      if (ile) {
        const okudugu = (ok ?? []).find((x: any) => x.kisi_id === ile)?.son_id ?? 0;
        const bekleyen = (data ?? []).filter((m: any) => m.kisi_id === ben.id && m.id > okudugu).map((m: any) => m.id);
        const { data: bk } = bekleyen.length
          ? await db.from("bildirim_kayit").select("at, mesaj_id, durum, durtme, ulasti_at").in("mesaj_id", bekleyen).order("id")
          : { data: [] as any[] };
        for (const b of bk ?? []) {
          const d = bildirimler[b.mesaj_id] ??= { giden: 0, ulasti_at: null, durt_at: null };
          if (b.durum === 201) d.giden++;
          if (b.ulasti_at) d.ulasti_at = b.ulasti_at;
          if (b.durtme) d.durt_at = b.at;
        }
      }
      const { data: tepkiler } = mesajIdler.length
        ? await db.from("sohbet_tepki").select("mesaj_id, kisi_id, emoji").in("mesaj_id", mesajIdler).order("at")
        : { data: [] as any[] };
      const gorulme = ile ? (await sonGorulme(ben, ile))?.[ile] ?? null : null;
      const oz = ile ? await ozelSilAyar(ben.id, ile) : { dakika: 0 } as { dakika: number; baslangic?: string };
      return { ozel_sil: oz.dakika, ozel_sil_bas: oz.baslangic ?? null, gorulme, tepkiler: tepkiler ?? [], bildirimler, mesajlar: (data ?? []).reverse(), bos: !data?.length && !g.once_id && !g.sonra_id, okuma: ok ?? [], alintilar: al ?? [], yildizlar: (yz ?? []).map((x: any) => x.mesaj_id), oylar: oylar ?? [] };
    }
    case "sohbet_oy": {
      // Anket: seçeneğe oy ver / geri al (tek seçimli ankette önceki oy kalkar). Etkinlik: 0 katılıyorum, 1 katılamıyorum.
      const id = idMi(g.id), secenek = Math.trunc(Number(g.secenek));
      const { data: m } = await db.from("sohbet").select("tur, veri, metin, kisi_id, alici_id").eq("id", id).maybeSingle();
      if (!m || !["anket", "etkinlik"].includes(m.tur) || !gorebilir(m, ben)) throw new Hata("Anket bulunamadı.", 404);
      const sayi = m.tur === "anket" ? (m.veri?.secenekler?.length ?? 0) : 2;
      if (!(secenek >= 0 && secenek < sayi)) throw new Hata("Geçersiz seçenek.");
      const { data: var_ } = await db.from("sohbet_oy").select("secenek").eq("mesaj_id", id).eq("kisi_id", ben.id).eq("secenek", secenek).maybeSingle();
      if (var_) await db.from("sohbet_oy").delete().eq("mesaj_id", id).eq("kisi_id", ben.id).eq("secenek", secenek);
      else {
        if (m.tur === "etkinlik" || !m.veri?.coklu) await db.from("sohbet_oy").delete().eq("mesaj_id", id).eq("kisi_id", ben.id);
        await db.from("sohbet_oy").insert({ mesaj_id: id, kisi_id: ben.id, secenek });
        if (m.kisi_id && m.kisi_id !== ben.id) {
          const ne = m.tur === "anket" ? `📊 ${ben.ad} oy verdi: ${m.veri.secenekler[secenek]}` : `📅 ${ben.ad}: ${secenek === 0 ? "Katılıyorum" : "Katılamıyorum"}`;
          await bildir([m.kisi_id], ne, m.alici_id ? "Özel mesaj" : String(m.metin).slice(0, 140), { sayfa: m.alici_id ? `sohbet-${ben.id}` : "sohbet-grup" });
        }
      }
      const { data: oylar } = await db.from("sohbet_oy").select("mesaj_id, kisi_id, secenek").eq("mesaj_id", id);
      return { oylar: oylar ?? [] };
    }
    case "sohbet_tepki": {
      // Mesaja emojiyle tepki: kişi başına bir tane; boş emoji tepkiyi geri alır
      const id = idMi(g.id), emoji = String(g.emoji ?? "");
      if (emoji && !TEPKILER.includes(emoji)) throw new Hata("Geçersiz tepki.");
      const { data: m } = await db.from("sohbet").select("kisi_id, alici_id, metin, tur").eq("id", id).maybeSingle();
      if (!m || !gorebilir(m, ben) || (m.tur === "metin" && !m.metin)) throw new Hata("Mesaj bulunamadı.", 404);
      if (!emoji) await db.from("sohbet_tepki").delete().eq("mesaj_id", id).eq("kisi_id", ben.id);
      else {
        const { data: onceki } = await db.from("sohbet_tepki").select("emoji").eq("mesaj_id", id).eq("kisi_id", ben.id).maybeSingle();
        const { error } = await db.from("sohbet_tepki").upsert({ mesaj_id: id, kisi_id: ben.id, emoji, at: new Date().toISOString() });
        if (error) throw error;
        // Yalnız ilk tepkide mesajı yazana haber verilir (emoji değiştirince yeniden bildirim gitmez)
        if (!onceki && m.kisi_id && m.kisi_id !== ben.id) {
          const tek: Record<string, string> = { resim: "📷 Fotoğraf", dosya: "📎 Dosya", ses: "🎤 Sesli mesaj", konum: "📍 Konum" };
          try { await bildir([m.kisi_id], `${emoji} ${ben.ad} mesajınıza tepki verdi`, m.alici_id ? "Özel mesaj" : m.metin ? String(m.metin).slice(0, 140) : tek[m.tur] ?? "Mesaj", { sayfa: m.alici_id ? `sohbet-${ben.id}` : "sohbet-grup" }); }
          catch (e) { console.error("bildirim", e); }
        }
      }
      return { tamam: true };
    }
    case "sohbet_duzenle": {
      // WhatsApp gibi: kendi yazı mesajını 15 dakika içinde düzenleyebilir
      const id = idMi(g.id), metin = temiz(g.metin, 4000);
      if (!metin) throw new Hata("Mesaj boş.");
      const { data: m } = await db.from("sohbet").select("kisi_id, tur, created_at").eq("id", id).maybeSingle();
      if (!m || m.kisi_id !== ben.id || m.tur !== "metin") throw new Hata("Yalnızca kendi yazı mesajınızı düzenleyebilirsiniz.", 403);
      if (Date.now() - Date.parse(m.created_at) > 15 * 60000) throw new Hata("Mesajlar yalnızca gönderildikten sonraki 15 dakika içinde düzenlenebilir.");
      await db.from("sohbet").update({ metin, duzenlendi_at: new Date().toISOString() }).eq("id", id);
      return { tamam: true };
    }
    case "sohbet_gonder": {
      const tur = ["metin", "resim", "dosya", "ses", "konum", "kisi", "anket", "etkinlik"].includes(g.tur) ? g.tur : "metin";
      const dosyali = ["resim", "dosya", "ses"].includes(tur);
      let metin = temiz(g.metin, 4000);
      const yol = dosyali ? yolMu(g.yol) : null;
      await ekErisimi(yol, ben);
      if (tur === "metin" && !metin) throw new Hata("Mesaj boş.");
      if (dosyali && !yol) throw new Hata("Dosya yüklenemedi.");
      // WhatsApp ataç menüsündeki diğer türler: yapılandırılmış veri
      const v = g.veri ?? {};
      let veri: any = null;
      if (tur === "konum") {
        const enlem = Number(v.enlem), boylam = Number(v.boylam);
        if (!(Math.abs(enlem) <= 90 && Math.abs(boylam) <= 180) || (!enlem && !boylam)) throw new Hata("Konum alınamadı.");
        veri = { enlem: +enlem.toFixed(6), boylam: +boylam.toFixed(6), hassasiyet: Math.round(Number(v.hassasiyet) || 0) || null };
      } else if (tur === "kisi") {
        const ad = temiz(v.ad, 120), tel = temiz(v.tel, 40).replace(/[^\d+ ()-]/g, "");
        if (!ad || !tel) throw new Hata("Kişinin adı ve telefonu gerekli.");
        veri = { ad, tel };
        metin = ad;
      } else if (tur === "anket") {
        const secenekler = (Array.isArray(v.secenekler) ? v.secenekler : []).map((s: unknown) => temiz(s, 100)).filter(Boolean).slice(0, 12);
        if (!metin) throw new Hata("Anket sorusunu yazın.");
        if (secenekler.length < 2) throw new Hata("En az iki seçenek yazın.");
        veri = { secenekler, coklu: !!v.coklu };
      } else if (tur === "etkinlik") {
        const tarih = gunMu(v.tarih);
        if (!metin) throw new Hata("Etkinliğin adını yazın.");
        if (!tarih) throw new Hata("Etkinliğin tarihini seçin.");
        veri = { tarih, saat: saatMi(v.saat), yer: temiz(v.yer, 200), aciklama: temiz(v.aciklama, 1000) };
      }
      // Sesli mesajın süresi (saniye): dinlemeden önce görünür
      if (tur === "ses" && Number(v.sure) > 0) veri = { sure: Math.min(36000, Math.round(Number(v.sure))) };
      const ile = await kanalIle(g, ben);
      let yanit_id = g.yanit_id ? idMi(g.yanit_id) : null;
      if (yanit_id) {
        const { data: y } = await db.from("sohbet").select("kisi_id, alici_id").eq("id", yanit_id).maybeSingle();
        if (!y || !kanaldaMi(y, ben, ile)) yanit_id = null;
      }
      const { data, error } = await db.from("sohbet").insert({ kisi_id: ben.id, alici_id: ile, metin, tur, yol, dosya_adi: yol ? dosyaAdi(g.dosya_adi) : null, yanit_id, veri }).select("id").single();
      if (error) throw error;
      if (ile) {
        // Karşıdan gelmiş ama henüz ekranda görülmemiş mesaj varsa okundu sayılmaz (yoksa görülmeden silinebilirdi)
        const { data: ob } = await db.from("ozel_okuma").select("son_id").eq("kisi_id", ben.id).eq("karsi_id", ile).maybeSingle();
        const { count: gorulmemis } = await db.from("sohbet").select("id", { count: "exact", head: true }).eq("kisi_id", ile).eq("alici_id", ben.id).gt("id", ob?.son_id ?? 0);
        await db.from("ozel_okuma").upsert({ kisi_id: ben.id, karsi_id: ile, yaziyor_at: null, ...(gorulmemis ? {} : { son_id: data.id }) });
      }
      else await db.from("sohbet_okuma").upsert({ kisi_id: ben.id, son_id: data.id, yaziyor_at: null });
      // Özet yalnız mesajın kendi türü için hazırlanır (önceden hepsi birden hesaplanıyor, etkinlik dışı türlerde hata veriyordu)
      const ozetler: Record<string, () => string> = {
        metin: () => metin.slice(0, 140), resim: () => "📷 " + (metin.slice(0, 140) || "Fotoğraf"), dosya: () => "📎 " + (dosyaAdi(g.dosya_adi) ?? "Dosya"),
        ses: () => "🎤 Sesli mesaj", konum: () => "📍 Konum", kisi: () => "👤 Kişi: " + metin, anket: () => "📊 Anket: " + metin.slice(0, 120),
        etkinlik: () => `📅 Etkinlik: ${metin.slice(0, 100)} · ${trTarih(veri?.tarih)}${veri?.saat ? " " + veri.saat : ""}`,
      };
      let ozet = "Yeni mesaj";
      try { ozet = ozetler[tur]?.() ?? ozet; } catch { /* özet hazırlanamazsa genel metin */ }
      // Mesaj kaydedildi; bildirim sorunu kullanıcıya hata olarak dönmesin
      // Özel mesaj yalnız alıcıya, grup mesajı herkese bildirilir. Özel mesajın metni bildirimde hiç yazmaz (Kurucu Avukat, 2026-12-30)
      const haberVer = async (bekle: number) => {
        try {
          if (bekle) {
            // Gönderen bu sürede geri aldıysa (ya da mesaj okunup silindiyse) bildirim hiç çıkmaz
            await new Promise((r) => setTimeout(r, bekle));
            const { data: duruyor, error: hata } = await db.from("sohbet").select("id").eq("id", data.id).maybeSingle();
            if (!duruyor && !hata) return;
          }
          // Başlıkta okunmamış mesaj sayısı: Android uygulama simgesinde sayı göstermeyebilir, bildirimde görünsün
          let kac = 1;
          if (ile) {
            const { data: ko } = await db.from("ozel_okuma").select("son_id").eq("kisi_id", ile).eq("karsi_id", ben.id).maybeSingle();
            const { count } = await db.from("sohbet").select("id", { count: "exact", head: true }).eq("kisi_id", ben.id).eq("alici_id", ile).gt("id", ko?.son_id ?? 0);
            kac = count || 1;
          }
          if (ile) await bildir([ile], `${ben.ad} size mesaj yazdı`, kac > 1 ? `${kac} okunmamış mesajınız var` : "", { sayfa: `sohbet-${ben.id}`, mesaj_id: data.id });
          else await bildir("hepsi", `💬 ${ben.ad}`, ozet, { sayfa: "sohbet-grup", haric: ben.id, mesaj_id: data.id });
        } catch (e) { console.error("bildirim", e); }
      };
      // "Geri al" kullanabilenlerin özel mesajı hemen gider, yalnız bildirimi arka planda 6 saniye sonra çıkar
      const arkaPlan = (globalThis as any).EdgeRuntime;
      if (ile && GERI_ALABILEN.includes(ben.rol) && arkaPlan?.waitUntil) arkaPlan.waitUntil(haberVer(6000));
      else await haberVer(0);
      return { id: data.id };
    }
    case "sohbet_bilgi": {
      // WhatsApp "Mesaj bilgisi": kendi mesajım kime ne zaman iletildi, kim ne zaman okudu
      const id = idMi(g.id);
      const { data: m } = await db.from("sohbet").select("kisi_id, alici_id, created_at").eq("id", id).maybeSingle();
      if (!m || m.kisi_id !== ben.id) throw new Hata("Mesaj bulunamadı.", 404);
      let gunluk = db.from("okuma_gunlugu").select("kisi_id, at").gte("son_id", id).order("id").limit(5000);
      gunluk = m.alici_id ? gunluk.eq("kisi_id", m.alici_id).eq("karsi_id", ben.id) : gunluk.is("karsi_id", null);
      const [{ data: ok }, { data: gn }, { data: bk }] = await Promise.all([
        m.alici_id
          ? db.from("ozel_okuma").select("kisi_id, son_id").eq("kisi_id", m.alici_id).eq("karsi_id", ben.id)
          : db.from("sohbet_okuma").select("kisi_id, son_id"),
        gunluk,
        db.from("bildirim_kayit").select("kisi_id, ulasti_at").eq("mesaj_id", id).not("ulasti_at", "is", null).order("ulasti_at"),
      ]);
      const kisiler: Record<string, any> = {};
      const al = (k: number) => kisiler[k] ??= { okundu: false, okundu_at: null, iletildi_at: null };
      for (const x of ok ?? []) if (x.kisi_id !== ben.id && x.son_id >= id) al(x.kisi_id).okundu = true;
      // Kişinin bu mesaja ulaştığı ilk kayıt geçerlidir; saati boşsa (özellikten önce okunmuş) bilinmiyor kalır
      const bakilan = new Set<number>();
      for (const x of gn ?? []) {
        if (bakilan.has(x.kisi_id)) continue;
        bakilan.add(x.kisi_id);
        if (kisiler[x.kisi_id]?.okundu) kisiler[x.kisi_id].okundu_at = x.at;
      }
      for (const x of bk ?? []) if (x.kisi_id && x.kisi_id !== ben.id) al(x.kisi_id).iletildi_at ??= x.ulasti_at;
      return { gonderildi_at: m.created_at, kisiler };
    }
    // ----- WhatsApp gibi: yıldızlı mesajlar ve sohbette arama -----
    case "sohbet_yildiz": {
      const mesaj_id = idMi(g.id);
      const { data: ym } = await db.from("sohbet").select("kisi_id, alici_id").eq("id", mesaj_id).maybeSingle();
      if (!ym || !gorebilir(ym, ben)) throw new Hata("Mesaj bulunamadı.", 404);
      if (g.yildiz) await db.from("sohbet_yildiz").upsert({ kisi_id: ben.id, mesaj_id }, { ignoreDuplicates: true });
      else await db.from("sohbet_yildiz").delete().eq("kisi_id", ben.id).eq("mesaj_id", mesaj_id);
      return { tamam: true };
    }
    case "sohbet_yildizlilar": {
      const { data: y } = await db.from("sohbet_yildiz").select("mesaj_id").eq("kisi_id", ben.id).order("at", { ascending: false }).limit(200);
      const idler = (y ?? []).map((x: any) => x.mesaj_id);
      if (!idler.length) return { mesajlar: [], idler: [] };
      const ile = await kanalIle(g, ben);
      const { data } = await db.from("sohbet").select("*").in("id", idler);
      const bu = (data ?? []).filter((m: any) => kanaldaMi(m, ben, ile));
      return { mesajlar: bu.sort((a: any, b: any) => b.id - a.id), idler: bu.map((m: any) => m.id) };
    }
    case "sohbet_ara": {
      const ile = await kanalIle(g, ben);
      const s = temiz(g.metin, 60).replace(/[%,()]/g, " ").trim();
      if (s.length < 2) return { mesajlar: [] };
      const { data } = await kanalFiltre(db.from("sohbet").select("*"), ben, ile).ilike("metin", `%${s}%`).order("id", { ascending: false }).limit(50);
      const { data: d2 } = await kanalFiltre(db.from("sohbet").select("*"), ben, ile).ilike("dosya_adi", `%${s}%`).order("id", { ascending: false }).limit(50);
      const hepsi = new Map([...(data ?? []), ...(d2 ?? [])].map((m: any) => [m.id, m]));
      return { mesajlar: [...hepsi.values()].sort((a: any, b: any) => b.id - a.id).slice(0, 50) };
    }
    case "sohbet_yaziyor": {
      // WhatsApp gibi "yazıyor…": son yazma anı tutulur, diğerleri 6 sn içinde görür
      const ile = await kanalIle(g, ben);
      if (ile) await db.from("ozel_okuma").upsert({ kisi_id: ben.id, karsi_id: ile, yaziyor_at: new Date().toISOString() });
      else await db.from("sohbet_okuma").upsert({ kisi_id: ben.id, yaziyor_at: new Date().toISOString() });
      return { tamam: true };
    }
    case "sohbet_okundu": {
      const ile = await kanalIle(g, ben);
      const son = Number(g.son_id) || 0;
      if (ile) {
        const { data: x } = await db.from("ozel_okuma").select("son_id").eq("kisi_id", ben.id).eq("karsi_id", ile).maybeSingle();
        if (!x || son > x.son_id) await db.from("ozel_okuma").upsert({ kisi_id: ben.id, karsi_id: ile, son_id: son });
        // "Hemen sonra" seçiliyse mesaj okunduğu anda silinir. Yeni sürüm (sakla) okuyanın ekranında tuttuğu için hemen;
        // eski sürüm kalmış telefonda yazışmadan çıkınca (ozel_okundu_sil) ya da zamanlı işle silinir.
        return { tamam: true, silinen: g.sakla ? await okunanSil(ben, ile, son) : [] };
      }
      const { data: x } = await db.from("sohbet_okuma").select("son_id").eq("kisi_id", ben.id).maybeSingle();
      if (!x || son > x.son_id) await db.from("sohbet_okuma").upsert({ kisi_id: ben.id, son_id: son });
      return { tamam: true };
    }
    case "sohbet_geri_al": {
      // Yeni gönderilmiş kendi özel mesajı: karşı taraftan da iz bırakmadan kalkar (Kurucu Avukat ve sekreter)
      yetki(ben, GERI_ALABILEN);
      const { data: m, error } = await db.from("sohbet").delete().eq("id", idMi(g.id)).eq("kisi_id", ben.id).not("alici_id", "is", null)
        .gte("created_at", new Date(Date.now() - 20000).toISOString()).select("yol").maybeSingle();
      if (error) throw error;
      if (!m) throw new Hata("Mesaj okunduğu ya da süresi geçtiği için geri alınamadı.");
      await dosyaSil(m.yol);
      return { tamam: true };
    }
    case "sohbet_sil": {
      const id = idMi(g.id);
      const { data: m } = await db.from("sohbet").select("kisi_id, alici_id, yol").eq("id", id).maybeSingle();
      if (!m || !gorebilir(m, ben)) throw new Hata("Mesaj bulunamadı.", 404);
      if (m.kisi_id !== ben.id && ben.rol !== "kurucu") throw new Hata("Yalnızca kendi mesajınızı silebilirsiniz.", 403);
      if (ben.rol === "kurucu") {
        // Kurucu Avukat: mesaj iz bırakmadan silinir (herkesten, eki dahil); yıldız ve oylar bağlı olduğu için kendiliğinden gider
        await db.from("sohbet").delete().eq("id", id);
        await dosyaSil(m.yol);
        return { tamam: true, tamamen: true };
      }
      await db.from("sohbet").update({ metin: "", tur: "metin", yol: null, dosya_adi: null, veri: null }).eq("id", id);
      await db.from("sohbet_oy").delete().eq("mesaj_id", id);
      await db.from("sohbet_tepki").delete().eq("mesaj_id", id);
      await dosyaSil(m.yol);
      return { tamam: true };
    }
    case "sohbet_toplu_sil": {
      // Yalnız Kurucu Avukat: seçilen mesajlar ekleriyle birlikte herkesten iz bırakmadan silinir (göremediği özel yazışmalara dokunamaz)
      if (ben.rol !== "kurucu") throw new Hata("Bu işlem yalnız büro yöneticisine açıktır.", 403);
      const idler = [...new Set((Array.isArray(g.idler) ? g.idler : []).map(Number).filter((x: number) => Number.isInteger(x) && x > 0))].slice(0, 200);
      if (!idler.length) throw new Hata("Mesaj seçilmedi.");
      const { data } = await db.from("sohbet").select("id, kisi_id, alici_id, yol").in("id", idler);
      const sil = (data ?? []).filter((m: any) => gorebilir(m, ben));
      if (!sil.length) return { silinen: 0 };
      const { error } = await db.from("sohbet").delete().in("id", sil.map((m: any) => m.id));
      if (error) throw error;
      await dosyaSil(...sil.map((m: any) => m.yol));
      return { silinen: sil.length };
    }
    case "ozel_okundu_sil": {
      // "Hemen sonra" seçiliyken okuyan kişi yazışmadan çıktı: yalnız ona yazılmış ve ekranında okuduğu mesajlar silinir
      const ile = await kanalIle(g, ben);
      return { silinen: ile ? (await okunanSil(ben, ile, Number(g.son_id) || 0)).length : 0 };
    }
    case "ozel_sil_ayar": {
      // Özel mesajların okunduktan sonra silinmesi, kişi kişi: yalnız Kurucu Avukat, yalnız kendi yazışmaları için görür ve değiştirir
      yetki(ben, ["kurucu"]);
      const yazismalar = await ozelSilHepsi();
      const ile = await kanalIle(g, ben);
      if (!ile) {
        if (g.dakika !== undefined) throw new Hata("Süre artık her yazışma için ayrı seçiliyor. Uygulamayı kapatıp yeniden açın.");
        const kisiler = Object.entries(yazismalar).map(([c, a]) => ({ no: c.split("-").map(Number), dakika: a.dakika }))
          .filter((x) => x.no.includes(ben.id) && x.dakika > 0).map((x) => ({ kisi_id: x.no.find((n) => n !== ben.id), dakika: x.dakika }));
        return { dakika: 0, kisiler };
      }
      const simdi = yazismalar[ozelCift(ben.id, ile)] ?? { dakika: 0 };
      if (g.dakika === undefined) return { dakika: simdi.dakika };
      const dakika = Number(g.dakika);
      if (!OZEL_SIL_SURE.includes(dakika)) throw new Hata("Geçersiz süre.");
      // Kapalıyken açılırsa bugünden önceki mesajlara dokunulmaz; açıkken süre değişirse başlangıç aynı kalır
      const baslangic = simdi.dakika > 0 && simdi.baslangic ? simdi.baslangic : new Date().toISOString();
      const { error } = await db.from("ayarlar").upsert({ ad: "ozel_sil", deger: JSON.stringify({ yazismalar: { ...yazismalar, [ozelCift(ben.id, ile)]: { dakika, baslangic } } }) });
      if (error) throw error;
      return { dakika };
    }
    case "sohbet_temizle": {
      // Yalnız Kurucu Avukat: ekip grubundaki bütün mesajları ya da kendi özel yazışmasının tamamını herkesten kalıcı siler.
      // Başkalarının kendi aralarındaki özel yazışmalarına dokunamaz (göremediği gibi).
      if (ben.rol !== "kurucu") throw new Hata("Bu işlem yalnız büro yöneticisine açıktır.", 403);
      const ile = await kanalIle(g, ben);
      let silinen = 0;
      // Parça parça: ekli dosyalar depodan da silinir
      for (;;) {
        const { data } = await kanalFiltre(db.from("sohbet").select("id, yol"), ben, ile).order("id").limit(500);
        if (!data?.length) break;
        await dosyaSil(...data.map((m: any) => m.yol));
        const { error } = await db.from("sohbet").delete().in("id", data.map((m: any) => m.id));
        if (error) throw error;
        silinen += data.length;
      }
      return { tamam: true, silinen };
    }

    // ----- Masraf ve avans -----
    case "masraf_liste": {
      let q = db.from("masraflar").select("*").order("tarih", { ascending: false }).order("id", { ascending: false }).limit(500);
      if (!MASRAF_HEPSI.includes(ben.rol)) q = q.eq("giren_id", ben.id);
      const m = temiz(g.muvekkil, 160);
      if (m) q = q.ilike("muvekkil", `%${m.replace(/[%,()]/g, " ")}%`);
      if (g.islenmemis) q = q.eq("islendi", false);
      const { data } = await q;
      return { kayitlar: data ?? [], hepsi: MASRAF_HEPSI.includes(ben.rol) };
    }
    case "masraf_ekle": {
      const tur = g.tur === "avans" ? "avans" : "masraf";
      if (tur === "avans") yetki(ben, ["kurucu", "avukat", "sekreter", "muhasebe"]);
      const tutar = Math.round(Number(String(g.tutar).replace(",", ".")) * 100) / 100;
      if (!(tutar > 0 && tutar < 1e9)) throw new Hata("Tutarı yazın.");
      const muvekkil = temiz(g.muvekkil, 160);
      if (!muvekkil) throw new Hata("Müvekkili yazın.");
      const v = { tur, tarih: gunMu(g.tarih) ?? trGun(), muvekkil, esas_no: temiz(g.esas_no, 60), aciklama: temiz(g.aciklama, 500),
        tutar, yol: g.yol ? yolMu(g.yol) : null, giren_id: ben.id };
      await ekErisimi(v.yol, ben);
      const { data, error } = await db.from("masraflar").insert(v).select("id").single();
      if (error) throw error;
      return { id: data.id };
    }
    case "masraf_isle": {
      yetki(ben, MASRAF_ISLEYEN);
      const islendi = !!g.islendi;
      await db.from("masraflar").update({ islendi, islendi_at: islendi ? new Date().toISOString() : null }).eq("id", idMi(g.id));
      return { tamam: true };
    }
    case "masraf_sil": {
      const id = idMi(g.id);
      const { data: m } = await db.from("masraflar").select("giren_id, islendi, yol").eq("id", id).maybeSingle();
      if (!m) throw new Hata("Kayıt bulunamadı.", 404);
      if (ben.rol !== "kurucu" && (m.giren_id !== ben.id || m.islendi)) throw new Hata("Muhasebeye işlenmiş kaydı yalnızca büro yöneticisi silebilir.", 403);
      await db.from("masraflar").delete().eq("id", id);
      await dosyaSil(m.yol);
      return { tamam: true };
    }

    // ----- Ekip (Kurucu Avukat) -----
    case "ekip_liste": {
      yetki(ben, ["kurucu"]);
      const { data: k } = await db.from("kisiler").select("id, ad, unvan, rol, kod, telefon, eposta, aktif").order("aktif", { ascending: false }).order("id");
      const { data: c } = await db.from("cihazlar").select("cihaz, kisi_id, aciklama, son_gorulme");
      const { data: a } = await db.from("abonelikler").select("cihaz, kisi_id");
      return { kisiler: k ?? [], cihazlar: c ?? [], bildirimli: [...new Set((a ?? []).map((x: any) => x.cihaz))] };
    }
    // ----- Personel rehberi (Büro Bilgileri): ad, unvan, telefon, fotoğraf -----
    // ----- Büro Bilgileri: vekâletname bilgileri ve IBAN -----
    // Kimlik numaraları herkese açık kodda değil, yalnızca veritabanında (ayarlar) tutulur; yalnızca giriş yapmış ekip görür.
    case "buro_gizli": {
      const { data } = await db.from("ayarlar").select("ad, deger").in("ad", ["vekalet_bilgileri", "iban_bilgileri"]);
      const al = (ad: string) => { try { return JSON.parse((data ?? []).find((x: any) => x.ad === ad)?.deger ?? "null"); } catch { return null; } };
      return { vekalet: al("vekalet_bilgileri"), iban: al("iban_bilgileri") };
    }
    case "ekip_logo": {
      // Ekip Sohbeti logosu: ekibin fotoğraflarından yapılmış çizgi film resmi. Yüzler tanındığı için açık sitede değil, yalnız oturum açana verilir
      const { data } = await db.from("ayarlar").select("deger").eq("ad", "ekip_logo").maybeSingle();
      const l = data?.deger ? JSON.parse(data.deger) : null;
      return l && l.surum === g.surum ? { surum: l.surum } : { surum: l?.surum ?? null, svg: l?.svg ?? null, kisiler: l?.kisiler ?? null };
    }
    case "wa_grup": {
      // Büronun WhatsApp grubu (davet bağlantısı): gizli sayılır, yalnız oturum açana verilir; yalnız Kurucu Avukat değiştirir
      if (g.adres !== undefined) {
        yetki(ben, ["kurucu"]);
        const m = /^https:\/\/chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9_-]{10,60})(?:\?\S*)?$/.exec(temiz(g.adres, 200));
        if (!m) throw new Hata("Bu bir WhatsApp grup bağlantısı değil. https://chat.whatsapp.com/ ile başlamalı.");
        const adres = `https://chat.whatsapp.com/${m[1]}`;
        const { error } = await db.from("ayarlar").upsert({ ad: "wa_grup", deger: JSON.stringify({ adres }) });
        if (error) throw error;
        return { adres };
      }
      const { data } = await db.from("ayarlar").select("deger").eq("ad", "wa_grup").maybeSingle();
      return { adres: data?.deger ? JSON.parse(data.deger).adres : null };
    }
    case "rehber": {
      const { data } = await db.from("kisiler").select("id, ad, unvan, rol, telefon, eposta, foto").eq("aktif", true).order("id");
      const kisiler = data ?? [];
      const yollar = kisiler.map((k: any) => k.foto).filter(Boolean);
      const adres = new Map<string, string>();
      if (yollar.length) {
        const { data: u } = await db.storage.from(BUCKET).createSignedUrls(yollar, 3600);
        for (const x of u ?? []) if (x.path && x.signedUrl) adres.set(x.path, x.signedUrl);
      }
      return { kisiler: kisiler.map((k: any) => ({ ...k, foto_adres: k.foto ? adres.get(k.foto) ?? null : null })) };
    }
    case "profil_guncelle": {
      // Herkes kendi fotoğrafını ve telefonunu değiştirebilir
      const v: Record<string, unknown> = {};
      if (g.foto !== undefined) v.foto = g.foto ? yolMu(g.foto) : null;
      if (g.telefon !== undefined) v.telefon = temiz(g.telefon, 30) || null;
      if (!Object.keys(v).length) throw new Hata("Değişiklik yok.");
      const { data: eski } = await db.from("kisiler").select("foto").eq("id", ben.id).maybeSingle();
      await db.from("kisiler").update(v).eq("id", ben.id);
      if (v.foto !== undefined && eski?.foto && eski.foto !== v.foto) await dosyaSil(eski.foto);
      return { tamam: true };
    }
    case "kisi_kaydet": {
      yetki(ben, ["kurucu"]);
      const ad = temiz(g.ad, 100), rol = String(g.rol) as Rol;
      if (!ad) throw new Hata("Adı yazın.");
      if (!ROLLER.includes(rol)) throw new Hata("Görevini seçin.");
      const eposta = temiz(g.eposta, 120).toLowerCase();
      if (eposta && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(eposta)) throw new Hata("E-posta adresi geçersiz.");
      const v: Record<string, unknown> = { ad, unvan: temiz(g.unvan, 80), rol, telefon: temiz(g.telefon, 30) || null, eposta: eposta || null };
      if (g.foto !== undefined) v.foto = g.foto ? yolMu(g.foto) : null;
      if (g.id) {
        const id = idMi(g.id);
        if (id === ben.id && rol !== "kurucu") throw new Hata("Kendi yönetici yetkinizi kaldıramazsınız.");
        await db.from("kisiler").update(v).eq("id", id);
        return { id };
      }
      const { data, error } = await db.from("kisiler").insert({ ...v, kod: gucluKod() }).select("id, kod").single();
      if (error) throw error;
      return data;
    }
    case "kisi_foto": {
      // Kurucu Avukat, Ayarlar'dan ekibin fotoğraflarını değiştirir
      yetki(ben, ["kurucu"]);
      const id = idMi(g.id), foto = g.foto ? yolMu(g.foto) : null;
      if (g.foto && !foto) throw new Hata("Fotoğraf yüklenemedi.");
      const { data: eski } = await db.from("kisiler").select("foto").eq("id", id).maybeSingle();
      await db.from("kisiler").update({ foto }).eq("id", id);
      if (eski?.foto && eski.foto !== foto) await dosyaSil(eski.foto);
      return { tamam: true };
    }
    case "kisi_kod_yenile": {
      // Yeni kod verilir ve kişinin bütün telefonlarındaki oturum kapanır
      yetki(ben, ["kurucu"]);
      const id = idMi(g.id), kod = gucluKod();
      await db.from("kisiler").update({ kod }).eq("id", id);
      if (id !== ben.id) await db.from("cihazlar").delete().eq("kisi_id", id);
      return { kod };
    }
    case "kisi_aktif": {
      yetki(ben, ["kurucu"]);
      const id = idMi(g.id), aktif = !!g.aktif;
      if (id === ben.id) throw new Hata("Kendinizi çıkaramazsınız.");
      await db.from("kisiler").update({ aktif }).eq("id", id);
      if (!aktif) await db.from("cihazlar").delete().eq("kisi_id", id);
      return { tamam: true };
    }
    case "cihaz_cikar": {
      yetki(ben, ["kurucu"]);
      await db.from("cihazlar").delete().eq("cihaz", temiz(g.hedef, 80));
      return { tamam: true };
    }
  }
  throw new Hata("Bilinmeyen işlem.", 404);
}

// ---------- Birebir yazışma (Kurucu Avukat, 2026-12-22) ----------
// g.ile verilirse o kişiyle özel yazışma, verilmezse ekip grubu. Özel mesajları yalnız yazışan iki kişi görür.
// Bana yazılmış ve okuduğum özel mesajları ekleriyle birlikte kalıcı siler; silinenlerin numaralarını döner
async function okunanSil(ben: Kisi, ile: number, son: number): Promise<number[]> {
  const ayar = await ozelSilAyar(ben.id, ile);
  if (!son || ayar.dakika !== OZEL_SIL_HEMEN || !ayar.baslangic) return [];
  const { data, error } = await db.from("sohbet").delete().eq("kisi_id", ile).eq("alici_id", ben.id).lte("id", son).gte("created_at", ayar.baslangic).select("id, yol");
  if (error) throw error;
  await dosyaSil(...(data ?? []).map((m: any) => m.yol));
  return (data ?? []).map((m: any) => m.id);
}
const GERI_ALABILEN: Rol[] = ["kurucu", "sekreter"];
const OZEL_SIL_HEMEN = 2; // okuyan yazışmadan çıkınca silinir; çıkmazsa zamanlı iş 2 dakika dolunca siler
const OZEL_SIL_SURE = [0, OZEL_SIL_HEMEN, 1, 60]; // dakika; 0 = kapalı (Kurucu Avukat, 2027-01-02: 1 dakika eklendi, 1 gün ve 1 hafta kaldırıldı)
// Ayar yazışma bazındadır: {"yazismalar": {"1-5": {dakika, baslangic}}}. Listede olmayan yazışmadan mesaj silinmez (2026-12-30)
type OzelSil = { dakika: number; baslangic?: string };
const ozelCift = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;
async function ozelSilHepsi(): Promise<Record<string, OzelSil>> {
  const { data, error } = await db.from("ayarlar").select("deger").eq("ad", "ozel_sil").maybeSingle();
  if (error) throw error;
  try { return JSON.parse(data?.deger ?? "{}").yazismalar ?? {}; } catch { return {}; }
}
async function ozelSilAyar(a: number, b: number): Promise<OzelSil> {
  const x = (await ozelSilHepsi())[ozelCift(a, b)];
  return { dakika: Number(x?.dakika) || 0, baslangic: x?.baslangic };
}
const TEPKILER = ["👍", "❤️", "😂", "😮", "😢", "🙏", "👏", "✅", "👌", "💪", "🎉", "😊", "🤔", "🌹", "❌", "⚖️"];
// Son görülme / çevrimiçi: YALNIZ Kurucu Avukat görür (Kurucu Avukat, 2026-12-30); diğerlerine hiç gönderilmez
async function sonGorulme(ben: Kisi, kisi?: number): Promise<Record<string, any> | null> {
  if (ben.rol !== "kurucu") return null;
  let q = db.from("cihazlar").select("kisi_id, son_gorulme").neq("kisi_id", ben.id);
  if (kisi) q = q.eq("kisi_id", kisi);
  const { data } = await q;
  const s: Record<string, any> = {};
  for (const x of data ?? []) {
    if (!x.son_gorulme || Date.parse(s[x.kisi_id]?.at ?? 0) >= Date.parse(x.son_gorulme)) continue;
    s[x.kisi_id] = { at: x.son_gorulme, cevrimici: Date.now() - Date.parse(x.son_gorulme) < 20000 }; // ana ekran 15 sn arayla sorar; daha kısası noktayı yanıp söndürür
  }
  return s;
}
async function kanalIle(g: any, ben: Kisi): Promise<number | null> {
  if (g.ile === undefined || g.ile === null || g.ile === "") return null;
  const id = idMi(g.ile);
  if (id === ben.id) throw new Hata("Kendinize mesaj yazamazsınız.");
  const { data } = await db.from("kisiler").select("id").eq("id", id).eq("aktif", true).maybeSingle();
  if (!data) throw new Hata("Kişi bulunamadı.", 404);
  return id;
}
const ciftFiltre = (ben: Kisi, ile: number, a = "kisi_id", b = "alici_id") =>
  `and(${a}.eq.${ben.id},${b}.eq.${ile}),and(${a}.eq.${ile},${b}.eq.${ben.id})`;
const kanalFiltre = (q: any, ben: Kisi, ile: number | null) => ile ? q.or(ciftFiltre(ben, ile)) : q.is("alici_id", null);
const kanaldaMi = (m: any, ben: Kisi, ile: number | null) =>
  ile ? (m.kisi_id === ben.id && m.alici_id === ile) || (m.kisi_id === ile && m.alici_id === ben.id) : !m.alici_id;
const gorebilir = (m: any, ben: Kisi) => !m.alici_id || m.kisi_id === ben.id || m.alici_id === ben.id;

// Ana ekrandaki sayılar
async function sayilar(ben: Kisi) {
  const bugun = trGun();
  const [g, d, s, o, y] = await Promise.all([
    db.from("gorevler").select("id, son_tarih, veren_id").eq("durum", "acik"), // bütün büronun açık işleri
    TAKVIM.includes(ben.rol) ? db.from("takvim").select("id").eq("tarih", bugun).eq("durum", "bekliyor") : Promise.resolve({ data: [] }),
    db.from("sohbet").select("id").is("alici_id", null).order("id", { ascending: false }).limit(1),
    db.from("sohbet_okuma").select("son_id").eq("kisi_id", ben.id).maybeSingle(),
    // Yakın tarihli işler: duruşma dışındaki bekleyen kayıtlar, bugünden 7 gün sonrasına kadar
    db.from("takvim").select("id, tarih").not("tur", "in", "(durusma,kesif)").eq("durum", "bekliyor").gte("tarih", bugun).lte("tarih", trGun(1)), // en yakın 2 gün; duruşma ve keşif hariç
  ]);
  const { data: duy } = await db.from("duyurular").select("id").gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString());
  const { data: gor } = await db.from("duyuru_gorulme").select("duyuru_id").eq("kisi_id", ben.id);
  const gordum = new Set((gor ?? []).map((x: any) => x.duyuru_id));
  const sonMesaj = (s.data as any)?.[0]?.id ?? 0, okunan = (o.data as any)?.son_id ?? 0;
  // Birebir yazışma: bana gelen ve okumadığım özel mesajlar
  const [{ data: oz }, { data: oo }] = await Promise.all([
    db.from("sohbet").select("id, kisi_id").eq("alici_id", ben.id).order("id", { ascending: false }).limit(300),
    db.from("ozel_okuma").select("karsi_id, son_id").eq("kisi_id", ben.id),
  ]);
  const ozelOkunan = new Map((oo ?? []).map((x: any) => [x.karsi_id, x.son_id]));
  const ozelYeni = (oz ?? []).filter((m: any) => m.id > (ozelOkunan.get(m.kisi_id) ?? 0)).length;
  const ozelSon = (oz as any)?.[0]?.id ?? 0;
  return {
    sayilar: {
      gorev: (g.data ?? []).length,
      // Başkasının verdiği en yeni açık görev: uygulama "yeni görev" diye tuşu yakıp söndürür
      gorev_son: (g.data ?? []).filter((x: any) => x.veren_id !== ben.id).reduce((m: number, x: any) => Math.max(m, x.id), 0),
      geciken: (g.data ?? []).filter((x: any) => x.son_tarih && x.son_tarih < bugun).length,
      bugun: (d.data ?? []).length,
      duyuru: (duy ?? []).filter((x: any) => !gordum.has(x.id)).length,
      sohbet: (sonMesaj > okunan ? 1 : 0) + ozelYeni,
      ozel_yeni: ozelYeni,
      sohbet_son: Math.max(sonMesaj, ozelSon), // uygulama yeni mesaj geldiğini anlayıp ses çalsın diye
      yakin: (y.data ?? []).length,
      // Son günü bugün olanlar: ana ekranda Görevler ve Yaklaşan İşler kırmızı yanıp söner (Kurucu Avukat, 2026-12-23)
      gorev_bugun: (g.data ?? []).filter((x: any) => x.son_tarih === bugun).length,
      yakin_bugun: (y.data ?? []).filter((x: any) => x.tarih === bugun).length,
    },
  };
}

// ---------- Zamanlanmış bildirimler ----------
// Kişi ayrımı yok: her kayıt herkesi ilgilendirir (Kurucu Avukatın isteği, 2026-12-04)
const bana = (_x: any, k: any) => TAKVIM.includes(k.rol);
// Bildirim gövdesi uzarsa ilk satırlar + "… N kayıt daha"
const satirlar = (l: string[], n = 8) => l.length > n ? [...l.slice(0, n), `… ${l.length - n} kayıt daha`].join("\n") : l.join("\n");
// Sabah 09:00 (Kurucu Avukat, 2026-12-23; önce 07:30'du): herkese bugünkü duruşma ve işler; yarın son günü olan keşif, kesin süre ve diğer işler (en yakın 2 gün); geciken görevler
const gunFarki = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
// Ekip Sohbeti'nde 30 günden eski mesajlar ekleriyle birlikte kalıcı silinir (Kurucu Avukat, 2026-12-30); yıldızlananlar kalır
const GRUP_SAKLA_GUN = 30;
async function grupEskiSil(gun = GRUP_SAKLA_GUN, dene = false) {
  const { data: y, error: e1 } = await db.from("sohbet_yildiz").select("mesaj_id");
  if (e1) throw e1;
  const yildizli = new Set((y ?? []).map((x: any) => x.mesaj_id));
  const sinir = new Date(Date.now() - gun * 864e5).toISOString();
  const { data, error } = await db.from("sohbet").select("id, yol").is("alici_id", null).lt("created_at", sinir).order("id").limit(1000);
  if (error) throw error;
  const sil = (data ?? []).filter((m: any) => !yildizli.has(m.id));
  if (dene) return { silinecek: sil.length };
  for (let i = 0; i < sil.length; i += 200) {
    const parca = sil.slice(i, i + 200);
    const { error: e2 } = await db.from("sohbet").delete().in("id", parca.map((m: any) => m.id));
    if (e2) throw e2;
    await dosyaSil(...parca.map((m: any) => m.yol));
  }
  return { silinen: sil.length };
}
async function sabahOzet() {
  await grupEskiSil().catch((e) => console.error("grup_eski_sil", e));
  const bugun = trGun();
  const { data: t } = await db.from("takvim").select("*").eq("durum", "bekliyor").gte("tarih", bugun).lte("tarih", trGun(2)).order("tarih").order("saat");
  const { data: gec } = await db.from("gorevler").select("atanan_id, baslik, son_tarih").eq("durum", "acik").lte("son_tarih", bugun);
  // Son 24 saatte İcra Profesörü'nden gelen yeni kayıtlar (gece aktarımı bildirimsiz yapılır, burada duyurulur)
  const { data: yeni } = await db.from("takvim").select("*").eq("kaynak", KAYNAK).eq("durum", "bekliyor").gte("tarih", bugun)
    .gte("created_at", new Date(Date.now() - 864e5).toISOString()).order("tarih").order("saat").limit(50);
  const kisiler = await kisiAdlari();
  let gonderilen = 0;
  await Promise.all((kisiler as any[]).map(async (k) => {
    const satir: string[] = [];
    const takvimGoren = TAKVIM.includes(k.rol);
    const benimkiler = (t ?? []).filter((x: any) => bana(x, k));
    if (takvimGoren) {
      for (const x of benimkiler.filter((x: any) => x.tarih === bugun)) satir.push("Bugün " + takvimSatir(x));
      // Süreli işler: süre dolmadan 2 gün önce, 1 gün önce (bugünküler yukarıda "Bugün" olarak) — Kurucu Avukatın isteği 2026-12-07
      for (const x of benimkiler.filter((x: any) => !["durusma", "kesif"].includes(x.tur) && [1, 2].includes(gunFarki(bugun, x.tarih))))
        satir.push(`⏰ ${gunFarki(bugun, x.tarih) === 2 ? "Süre dolmasına 2 gün kaldı" : "Yarın son gün"} (${trTarih(x.tarih)}) · ${TUR_AD[x.tur]}: ${x.konu || x.esas_no}`);
    }
    if (takvimGoren && (yeni ?? []).length) satir.push(`🆕 İcra Profesörü'nden ${(yeni ?? []).length} yeni kayıt: ` + (yeni ?? []).slice(0, 3).map((x: any) => `${trTarih(x.tarih)} ${TUR_AD[x.tur]}`).join(", "));
    if ((gec ?? []).length) satir.push(`📌 Büroda ${(gec ?? []).length} işin son günü geldi/geçti`);
    if (satir.length) gonderilen += await bildir([k.id], "☀️ Günaydın · Bugünün özeti", satirlar(satir), { sayfa: "ana" });
  }));
  return { gonderilen };
}
// Dakikada bir: "pazartesi hatırlat" gibi yazılmış işlerin zamanı gelince herkese bildirim. Önce işaretlenir, iki kez gitmez.
async function gorevHatirlat() {
  const simdi = new Date().toISOString();
  const { data, error } = await db.from("gorevler").update({ hatirlatildi_at: simdi })
    .lte("hatirlat_at", simdi).is("hatirlatildi_at", null).eq("durum", "acik").select("baslik, aciklama, veren_id");
  if (error) throw error;
  const kisiler = (data ?? []).length ? await kisiAdlari() : [];
  let gonderilen = 0;
  for (const t of data ?? []) {
    const kim = (kisiler as any[]).find((k) => k.id === t.veren_id)?.ad;
    gonderilen += await bildir("hepsi", `⏰ Hatırlatma${kim ? " · " + kim : ""}`, (t.aciklama || t.baslik).slice(0, 300), { sayfa: "gorevler" });
  }
  return { gonderilen };
}
// Akşam 16:30: yarınki duruşma, keşif ve kesin süreler herkese
async function aksamHatirlat() {
  const yarin = trGun(1);
  const { data: t } = await db.from("takvim").select("*").eq("tarih", yarin).eq("durum", "bekliyor").in("tur", ["durusma", "kesif", "kesin_sure", "toplanti", "diger"]).order("saat");
  if (!t?.length) return { gonderilen: 0 };
  const kisiler = await kisiAdlari();
  let gonderilen = 0;
  await Promise.all((kisiler as any[]).map(async (k) => {
    const liste = t.filter((x: any) => bana(x, k));
    if (liste.length) gonderilen += await bildir([k.id], `📅 Yarın ${liste.length} kayıt var`, satirlar(liste.map(takvimSatir)), { sayfa: "takvim" });
  }));
  return { gonderilen };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return yanit({ hata: "Yalnızca POST." }, 405);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "?";
  try {
    const g = await req.json().catch(() => ({}));
    return yanit(await isle(g, ip));
  } catch (e) {
    if (e instanceof Hata) return yanit({ hata: e.message }, e.status);
    console.error(e);
    return yanit({ hata: "Sunucuda bir hata oldu. Biraz sonra tekrar deneyin." }, 500);
  }
});
