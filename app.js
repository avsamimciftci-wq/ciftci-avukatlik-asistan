"use strict";
// ÇİFTÇİ AVUKATLIK ASİSTANI — telefon uygulaması (tek dosya, çerçevesiz)

const AYAR = window.AYAR || {};
const ARAMA = new URLSearchParams(location.search);
// Supabase adresi girilmemişse ya da ?demo varsa deneme sürümü çalışır (veriler yalnızca bu tarayıcıda)
const DEMO = ARAMA.has("demo") || !AYAR.supabaseUrl;
const BURO = "Çiftçi Avukatlık Bürosu";
// Büro bilgileri: www.samimciftci.av.tr (İletişim, Faaliyet Alanları sayfaları, Aralık 2026)
const BURO_BILGI = {
  adres: "Remzi Oğuz Arık Mh. Atatürk Bulvarı No:199/1 (Sefaretler Apartmanı) Çankaya/ANKARA",
  harita: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("Çiftçi Avukatlık Bürosu, Atatürk Bulvarı 199/1, Çankaya, Ankara"),
  telefonlar: ["0312 466 93 96"],
  eposta: "ciftciavk@gmail.com",
  site: "https://www.samimciftci.av.tr",
  baro: "Ankara Barosu",
};
// Personel e-postaları: personel listesinde ilgili kişinin altında görünür (ada göre eşlenir)
const PERSONEL_EPOSTA = [[/\bsamim\b/i, "avsamimciftci@gmail.com"], [/\bsevda\b/i, "sevdaalacam@hotmail.com"]];
const kisiEposta = (ad) => (PERSONEL_EPOSTA.find(([re]) => re.test(ad)) || [])[1] || "";

const ROL_AD = { kurucu: "Avukat", avukat: "Avukat", stajyer: "Stajyer Avukat", sekreter: "Sekreter", muhasebe: "Muhasebe" };
const TUR_AD = { durusma: "Duruşma", kesif: "Keşif", kesin_sure: "Kesin süre", toplanti: "Toplantı", diger: "Diğer" };
// Kişi ayrımı yok: takvimi ve işleri büroda herkes görür (Kurucu Avukatın isteği, 2026-12-04)
const TAKVIM_ROL = ["kurucu", "avukat", "stajyer", "sekreter", "muhasebe"];
// Duruşma Takvimi yalnızca duruşma ve keşif gösterir; kesin süre, not ve diğer işler Yakın Tarihli İşler'dedir (2026-12-06)
const DURUSMA_TUR = ["durusma", "kesif"];
const durusmaMi = (x) => DURUSMA_TUR.includes(x.tur);
// Arabuluculuk sunucuda "toplanti" türündedir, konusundan tanınır; takvimde kendi adı ve rengiyle görünür
const gorTur = (x) => x.tur === "toplanti" && /arabuluculuk/i.test(x.konu || "") ? "arabuluculuk" : x.tur;
const turAd = (x) => gorTur(x) === "arabuluculuk" ? "Arabuluculuk" : TUR_AD[x.tur];
const takvimdeMi = (x) => durusmaMi(x) || gorTur(x) === "arabuluculuk";
const turSinif = (x) => ["kesif", "arabuluculuk"].includes(gorTur(x)) ? " " + gorTur(x) : "";
// Her günde önce duruşmalar, altında arabuluculuklar, en altta keşifler; günlerin sırası değişmez (Kurucu Avukat, 2026-12-24)
function kesifSona(liste) {
  const gunler = new Map();
  for (const x of liste) { if (!gunler.has(x.tarih)) gunler.set(x.tarih, []); gunler.get(x.tarih).push(x); }
  const sira = (x) => ({ arabuluculuk: 1, kesif: 2 })[gorTur(x)] || 0;
  return [...gunler.values()].flatMap((g) => g.sort((a, b) => sira(a) - sira(b)));
}
const GOREV_VEREN = ["kurucu", "avukat", "sekreter"];
const DUYURU_YAZAN = ["kurucu", "avukat", "sekreter"];
const MASRAF_HEPSI = ["kurucu", "avukat", "muhasebe"];
const MASRAF_ISLEYEN = ["kurucu", "muhasebe"];
const AVANS_GIREN = ["kurucu", "avukat", "sekreter", "muhasebe"];

const S = { kisi: null, kisiler: [], sayilar: {}, vapid: "" };
const $ = (s, k = document) => k.querySelector(s);
const $$ = (s, k = document) => [...k.querySelectorAll(s)];
const h = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const benMi = (...roller) => S.kisi && roller.includes(S.kisi.rol);
const kisiAd = (id) => S.kisiler.find((k) => k.id === id)?.ad ?? (id ? "Eski çalışan" : "—");
const paraKisa = (n) => Math.round(Number(n)).toLocaleString("tr-TR") + " ₺";
const para = (n) =>Number(n).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ₺";

// ---------- Depolama (gizli pencerede hata verebilir) ----------
const depo = {
  al(k) { try { return localStorage.getItem(k); } catch { return null; } },
  yaz(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};
function cihazNo() {
  let c = depo.al("ca_cihaz");
  if (!c) { c = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(""); depo.yaz("ca_cihaz", c); }
  return c;
}

// ---------- Tarih ----------
const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const GUNLER = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const yerelGun = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const gunEkle = (g, n) => { const d = new Date(g + "T12:00:00"); d.setDate(d.getDate() + n); return yerelGun(d); };
const bugun = () => yerelGun();
const trTarih = (g) => g ? g.split("-").reverse().join(".") : "";
function gunAdi(g) {
  const b = bugun();
  if (g === b) return "Bugün";
  if (g === gunEkle(b, 1)) return "Yarın";
  if (g === gunEkle(b, -1)) return "Dün";
  const d = new Date(g + "T12:00:00");
  return `${GUNLER[d.getDay()]}, ${d.getDate()} ${AYLAR[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? " " + d.getFullYear() : ""}`;
}
function zamanYaz(iso) {
  const d = new Date(iso), g = yerelGun(d), s = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return g === bugun() ? s : `${gunAdi(g)} ${s}`;
}
// Resmî tatil, hafta sonu ve adli tatil uyarısı (kesin süre hesabında dikkat)
const SABIT_TATIL = { "01-01": "Yılbaşı", "04-23": "23 Nisan", "05-01": "1 Mayıs", "05-19": "19 Mayıs", "07-15": "15 Temmuz", "08-30": "30 Ağustos", "10-29": "Cumhuriyet Bayramı" };
const DINI_TATIL = {
  "2026-03-20": "Ramazan Bayramı", "2026-03-21": "Ramazan Bayramı", "2026-03-22": "Ramazan Bayramı",
  "2026-05-27": "Kurban Bayramı", "2026-05-28": "Kurban Bayramı", "2026-05-29": "Kurban Bayramı", "2026-05-30": "Kurban Bayramı",
  "2027-03-09": "Ramazan Bayramı", "2027-03-10": "Ramazan Bayramı", "2027-03-11": "Ramazan Bayramı",
  "2027-05-16": "Kurban Bayramı", "2027-05-17": "Kurban Bayramı", "2027-05-18": "Kurban Bayramı", "2027-05-19": "Kurban Bayramı",
};
function tatilNotu(g) {
  if (!g) return "";
  const n = [], d = new Date(g + "T12:00:00"), ag = g.slice(5);
  if (d.getDay() === 0 || d.getDay() === 6) n.push("hafta sonu");
  if (SABIT_TATIL[ag]) n.push("resmî tatil (" + SABIT_TATIL[ag] + ")");
  if (DINI_TATIL[g]) n.push("resmî tatil (" + DINI_TATIL[g] + ")");
  if (ag >= "07-20" && ag <= "08-31") n.push("adli tatil");
  return n.join(", ");
}

// ---------- Sunucu ----------
async function api(eylem, veri = {}) {
  const govde = { eylem, cihaz: cihazNo(), anahtar: depo.al("ca_anahtar"), ...veri };
  let yanit;
  if (DEMO) yanit = await window.DEMO_API(govde);
  else {
    let r;
    try {
      r = await fetch(AYAR.supabaseUrl + "/functions/v1/api", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: AYAR.anonAnahtar, Authorization: "Bearer " + AYAR.anonAnahtar },
        body: JSON.stringify(govde),
        keepalive: eylem === "sohbet_gonder", // mesaj giderken uygulama kapatılsa da istek tamamlanır
      });
    } catch { throw new Error("İnternet bağlantısı yok. Bağlantınızı kontrol edip tekrar deneyin."); }
    yanit = await r.json().catch(() => ({ hata: "Sunucuya ulaşılamadı." }));
    if (r.status === 401 && eylem !== "giris") { depo.yaz("ca_anahtar", null); S.kisi = null; girisEkrani(yanit.hata); throw new Error(""); }
  }
  if (yanit.hata) throw new Error(yanit.hata);
  return yanit;
}
async function yukle(dosya) {
  if (dosya.size > 25 * 1024 * 1024) throw new Error("Dosya 25 MB'tan büyük olamaz.");
  if (DEMO) return { yol: window.DEMO_DOSYA(dosya) };
  const { yol, adres } = await api("yukleme_adresi", { ad: dosya.name || "ses.webm" });
  const r = await fetch(adres, { method: "PUT", headers: { "Content-Type": dosya.type || "application/octet-stream", "x-upsert": "false" }, body: dosya });
  if (!r.ok) throw new Error("Dosya yüklenemedi. Tekrar deneyin.");
  return { yol };
}
const adresOnbellek = new Map();
async function dosyaAdresi(yol) {
  if (!yol) return null;
  const o = adresOnbellek.get(yol);
  if (DEMO) return o?.adres ?? yol;
  if (o && o.son > Date.now()) return o.adres;
  const { adres } = await api("dosya_adresi", { yol });
  adresOnbellek.set(yol, { adres, son: Date.now() + 50 * 60000 });
  return adres;
}
// PDF her yerde (sohbet, görev, duyuru, makbuz) uygulamanın içinde açılır (Kurucu Avukat, 2026-12-30); diğer belgeler telefonun programında
async function dosyaAc(yol, ad = "Belge") {
  if (/\.pdf$/i.test(yol)) return pdfGoster(yol, ad, true);
  return disaridaAc(yol);
}
async function disaridaAc(yol) {
  const pencere = window.open("", "_blank");
  try { const a = await dosyaAdresi(yol); if (pencere) pencere.location = a; else location.href = a; }
  catch (e) { pencere?.close(); hata(e); }
}
// Telefona kaydet (Kurucu Avukat, 2026-12-23): iPhone'da paylaşım menüsü açılır ("Resmi Kaydet" → Fotoğraflar, "Dosyalar'a Kaydet");
// Android'de dosya doğrudan indirilir (fotoğraflar Galeri › Download klasöründe, belgeler İndirilenler'de görünür)
const iosMu = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const dosyaBlob = async (adres) => { const eldeki = [...adresOnbellek.values()].find((o) => o.blob && o.adres === adres); if (eldeki) return eldeki.blob; const r = await fetch(adres); if (!r.ok) throw new Error("Dosya indirilemedi. Tekrar deneyin."); return r.blob(); };
// Fotoğraf adı: Buro-foto-20261223-091530.jpg (aynı adla üst üste kaydedilmez)
const fotoAdi = (yol) => { const u = (String(yol || "").match(/\.(\w{2,5})$/) || [, "jpg"])[1].toLowerCase(); return `Buro-foto-${new Date().toISOString().replace(/\D/g, "").slice(0, 14).replace(/^(\d{8})/, "$1-")}.${u}`; };
async function telefonaKaydet(kaynak, ad) {
  try {
    toast("Hazırlanıyor…");
    const blob = await kaynak;
    const dosya = new File([blob], ad, { type: blob.type || "application/octet-stream" });
    if (iosMu() && navigator.canShare?.({ files: [dosya] })) {
      try { await navigator.share({ files: [dosya] }); $(".toast")?.remove(); return; }
      catch (e) {
        if (e?.name === "AbortError") { $(".toast")?.remove(); return; }
        if (e?.name !== "NotAllowedError") throw e;
        // İndirme uzun sürdüyse iPhone yeni bir dokunuş ister
        $(".toast")?.remove();
        const p = pencere(`<h2>📥 Dosya hazır</h2><p class="alt">${h(ad)}</p><button class="dugme tam" id="kaydet-son">Telefona kaydet</button><button class="dugme ikincil tam" data-kapat>Vazgeç</button>`);
        $("#kaydet-son", p).onclick = async () => { p.remove(); try { await navigator.share({ files: [dosya] }); } catch (er) { if (er?.name !== "AbortError") hata(er); } };
        return;
      }
    }
    indir(blob, ad);
    toast(/^image\//.test(blob.type) ? "📥 Kaydedildi · Galeri › Download" : "📥 İndirildi · İndirilenler klasörü");
  } catch (e) { hata(e); }
}
const resimDosyasiMi = (ad, tip = "") => /^image\//.test(tip) || /\.(jpe?g|png|gif|webp|heic|heif|bmp)$/i.test(String(ad || ""));
const yoldanKaydet =(yol, ad) => telefonaKaydet(dosyaAdresi(yol).then(dosyaBlob), ad);

// ---------- Küçük arayüz yardımcıları ----------
function toast(m, hataMi = false) {
  if (!m) return;
  $(".toast")?.remove();
  const t = document.createElement("div");
  t.className = "toast" + (hataMi ? " hata" : "");
  t.textContent = m;
  document.body.append(t);
  setTimeout(() => t.remove(), hataMi ? Math.max(4500, m.length * 70) : 2500);
}
const hata = (e) => toast(e?.message || String(e), true);

function pencere(icerik, kapaninca) {
  const p = document.createElement("div");
  p.className = "perde";
  p.innerHTML = `<div class="pencere" role="dialog"><div class="tutamak"></div>${icerik}</div>`;
  const kapat = () => { p.remove(); kapaninca?.(); };
  p.addEventListener("click", (e) => { if (e.target === p || e.target.closest("[data-kapat]")) kapat(); });
  document.body.append(p);
  p.kapat = kapat;
  return p;
}
function onayla(soru, evet = "Evet", tehlike = true) {
  return new Promise((coz) => {
    const p = pencere(`<h2>${h(soru)}</h2><div class="dugmeler"><button class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme ${tehlike ? "tehlike" : ""}" id="evet">${h(evet)}</button></div>`, () => coz(false));
    $("#evet", p).onclick = () => { p.remove(); coz(true); };
  });
}
function formVeri(form) {
  const v = {};
  for (const [k, d] of new FormData(form).entries()) v[k] = typeof d === "string" ? d.trim() : d;
  return v;
}
async function mesgul(dugme, is) {
  const eski = dugme.innerHTML;
  dugme.disabled = true; dugme.textContent = "Bekleyin…";
  try { return await is(); } finally { dugme.disabled = false; dugme.innerHTML = eski; }
}
const kisiSecenekleri = (secili, filtre = () => true) =>
  S.kisiler.filter(filtre).map((k) => `<option value="${k.id}" ${k.id === secili ? "selected" : ""}>${h(k.ad)}${k.id === S.kisi.id ? " (ben)" : ""} · ${h(ROL_AD[k.rol])}</option>`).join("");
const bos = (ik, yazi) => `<div class="bos"><span class="ik">${ik}</span>${h(yazi)}</div>`;

// ---------- Sayfa iskeleti ----------
function sayfa(baslik, govde, { geri = true, sag = "" } = {}) {
  $("#uygulama").innerHTML = `
    ${DEMO ? `<div class="demo-serit">DENEME SÜRÜMÜ · veriler yalnızca bu tarayıcıda tutulur</div>` : ""}
    <header class="ust">
      ${geri ? `<button class="geri" aria-label="Geri" onclick="git('${typeof geri === "string" ? geri : ""}')"><span class="geri-ok">‹</span><span>Geri</span></button>` : ""}
      <h1>${baslik}</h1>${sag}
    </header>
    <main id="icerik">${govde}</main>`;
  window.scrollTo(0, 0);
}
let sohbetZamanlayici = null;
function git(hedef) {
  if (location.hash.slice(1) === hedef) yonlendir(); else location.hash = hedef;
}
window.git = git;
// ---------- Uygulama her girişte ana ekranla açılır ----------
// Bildirime dokunarak gelinmişse adresin sonunda "-b" vardır (sw.js koyar): o zaman bildirimin ekranı açılır
let bildirimdenAn = 0, disariAn = 0, paylasimda = false;
const yazilanlar = new Set(); // elle doldurulan form alanları
const adresYaz = (ekran) => history.replaceState(null, "", location.pathname + location.search + (ekran ? "#" + ekran : ""));
function bildirimIsareti() {
  if (!location.hash.endsWith("-b")) return false;
  bildirimdenAn = Date.now();
  adresYaz(location.hash.slice(1, -2));
  return true;
}
// Uygulamanın içinden açılan kamera, dosya seçme, arama, WhatsApp, harita vb.: dönünce aynı ekranda kalınır
const disariCikiyor = () => { disariAn = Date.now(); };
document.addEventListener("click", (e) => { if (e.target.closest?.('input[type=file], a[target=_blank], a[href^="tel:"], a[href^="mailto:"], a[href^="https://wa.me/"]')) disariCikiyor(); }, true);
{ const ac = window.open; window.open = (...a) => { disariCikiyor(); return ac.apply(window, a); }; }
if (navigator.share) {
  const paylas = navigator.share.bind(navigator);
  navigator.share = async (v) => { paylasimda = true; try { return await paylas(v); } finally { paylasimda = false; disariCikiyor(); } };
}
document.addEventListener("input", (e) => { if (e.target.id !== "mesaj" && e.target.closest?.("form, .perde, .sb-foto-on")) yazilanlar.add(e.target); }, true);
function yarimIsVar() {
  for (const a of yazilanlar) if (!a.isConnected) yazilanlar.delete(a);
  return !!kayit || !!SB.duzen || !!$(".sb-foto-on") || !!paylasilan || [...yazilanlar].some((a) => a.value);
}
let gizlenmeAyri = false; // arka plana, uygulamanın içinden bir şey açıldığı için mi geçildi?
function arkaPlanaGecti() { gizlenmeAyri = paylasimda || Date.now() - disariAn < 5000; }
// Arka plandan dönüş: telefonda ana ekrana geçer. Geçtiyse true. Bilgisayarda pencere değiştirmek ekranı değiştirmez
function donusteAnaEkran() {
  const ayri = gizlenmeAyri; gizlenmeAyri = false;
  if (ayri || !S.kisi || !matchMedia("(pointer:coarse)").matches) return false;
  if (location.hash.endsWith("-b") || Date.now() - bildirimdenAn < 3000 || yarimIsVar()) return false;
  if (["", "ana"].includes(location.hash.slice(1))) return false;
  adresYaz(""); yonlendir();
  return true;
}
function yonlendir() {
  bildirimIsareti();
  clearInterval(sohbetZamanlayici); sohbetZamanlayici = null;
  document.body.classList.remove("sohbet-acik", "sohbet-ozel", "ana-acik", "tek-ekran", "ek-acik", "buro-acik", "sb-yaziliyor");
  sesIptal(); sesDurdur(); // ekrandan çıkınca ses kaydı gönderilmeden bırakılır, çalan ses durur
  // "Hemen sonra" seçiliyse: özel yazışmadan çıkınca bu telefonda okunan mesajlar silinir (yalnız okundu işareti konmuş olanlar)
  if (SB.ile && SB.ozelSil === 2 && S.kisi && SB.okuma?.get(S.kisi.id)) api("ozel_okundu_sil", { ile: SB.ile, son_id: SB.okuma.get(S.kisi.id) }).catch(() => {});
  SB.ozelSil = 0; secimBitir(); saklananBirak();
  SB.ile = null; SB.ekranNo = (SB.ekranNo || 0) + 1; window.onscroll = null; window.onresize = null;
  const m = $("#icerik"); if (m) m.style.height = "";
  $$(".perde, .sb-foto-on, .sb-tam-ekran, .pdf-ekran").forEach((p) => p.remove());
  if (!S.kisi) return;
  if (S.kapi) return bildirimKapisi();
  ekipLogoAl();
  const [ekran, alt] = location.hash.slice(1).split("-");
  const EKRANLAR = { takvim: takvimEkrani, gorevler: gorevlerEkrani, duyurular: duyurularEkrani, sohbet: sohbetEkrani, masraf: masrafEkrani, ekip: ekipEkrani, ayarlar: ayarlarEkrani, buro: buroEkrani, personel: personelEkrani, isler: islerEkrani, paylas: paylasEkrani };
  if (ekran !== "paylas") paylasilan = null;
  (EKRANLAR[ekran] ?? anaEkran)(alt);
}
window.addEventListener("hashchange", yonlendir);

// ---------- Telefonun Paylaş menüsünden gelenler (Kurucu Avukat, 2026-12-30) ----------
// Galeri, Dosyalar vb. › Paylaş › Çiftçi Avukatlık: dosyayı sw.js alıp saklar, burada kime gideceği seçilir. Yalnız Android (iPhone desteklemez).
let paylasilan = null;
// Saklananı alır ve telefondaki kopyayı hemen siler
async function paylasimiAl() {
  const c = await caches.open("paylasim"), l = await (await c.match("paylasilan/liste"))?.json();
  if (!l) return null;
  const dosyalar = [];
  for (let i = 0; i < l.dosyalar.length; i++) {
    const r = await c.match(`paylasilan/${i}`);
    if (r) dosyalar.push(new File([await r.blob()], l.dosyalar[i].ad || "belge", { type: l.dosyalar[i].tip }));
  }
  await caches.delete("paylasim");
  if (Date.now() - l.an > 3600e3) return null; // yarım kalmış eski paylaşım gösterilmez
  const metin = [l.metin || (dosyalar.length ? "" : l.baslik), l.metin.includes(l.adres) ? "" : l.adres].filter(Boolean).join("\n");
  return dosyalar.length || metin ? { dosyalar, metin, kime: null } : null;
}
const paylasimVarMi = () => "caches" in window ? caches.has("paylasim").catch(() => false) : Promise.resolve(false);
async function paylasEkrani() {
  const no = SB.ekranNo;
  paylasilan = (await paylasimiAl().catch(() => null)) || paylasilan;
  const P = paylasilan;
  if (!P) { adresYaz(""); return yonlendir(); }
  await rehberAl().catch(() => null);
  if (SB.ekranNo !== no) return;
  const kisiler = (rehberOnbellek?.kisiler ?? S.kisiler).filter((k) => k.id !== S.kisi.id);
  const boyut = (b) => b >= 1048576 ? (b / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
  const resimMi = (d) => d.type.startsWith("image/");
  sayfa("Kime Gönderilsin?", `
    <div class="py-ekler" id="py-ekler"></div>
    <textarea class="py-yazi" id="py-yazi" rows="2" maxlength="4000" placeholder="Mesaj ekleyin (isteğe bağlı)"></textarea>
    <div class="py-kisiler">
      <button class="py-kisi" data-kime="grup"><img class="ekip-logo" src="${ekipLogoAdres}" alt=""><b>${BURO}</b><span class="py-tik">✓</span></button>
      ${kisiler.map((k) => `<button class="py-kisi" data-kime="${k.id}">${cizimAvatar(k, 46)}<b>${h(k.ad)}<small>Özel mesaj</small></b><span class="py-tik">✓</span></button>`).join("")}
    </div>
    <div class="py-alt"><button class="dugme yesil" id="py-gonder" disabled>Kime gideceğini seçin</button></div>`);
  const ekleriCiz = () => {
    const adresler = [];
    $("#py-ekler").innerHTML = P.dosyalar.map((d) => resimMi(d) ? `<img src="${adresler[adresler.push(URL.createObjectURL(d)) - 1]}" alt="Gönderilecek fotoğraf">`
      : `<span class="py-belge">📄 <b>${h(d.name)}<small>${boyut(d.size)}</small></b></span>`).join("");
    $$("#py-ekler img").forEach((r) => r.onload = r.onerror = () => URL.revokeObjectURL(r.src));
  };
  ekleriCiz();
  const yazi = $("#py-yazi"), tus = $("#py-gonder");
  yazi.value = P.metin; yazi.oninput = () => { P.metin = yazi.value; };
  const secimCiz = () => {
    $$(".py-kisi").forEach((b) => b.classList.toggle("secili", b.dataset.kime === P.kime));
    tus.disabled = !P.kime;
    tus.textContent = !P.kime ? "Kime gideceğini seçin" : P.kime === "grup" ? `Gönder: ${BURO} (bütün ekip)` : `Gönder: ${kisiAd(+P.kime)}`;
  };
  $$(".py-kisi").forEach((b) => b.onclick = () => { if (P.gidiyor) return; P.kime = b.dataset.kime; secimCiz(); });
  secimCiz();
  tus.onclick = async () => {
    if (P.gidiyor || !P.kime) return;
    const buyuk = P.dosyalar.find((d) => !resimMi(d) && d.size > 25 * 1024 * 1024);
    if (buyuk) return toast(`${buyuk.name} 25 MB'tan büyük, gönderilemez.`, true);
    if (!P.dosyalar.length && !P.metin.trim()) return toast("Mesaj boş.", true);
    const ile = P.kime === "grup" ? null : +P.kime, toplam = P.dosyalar.length;
    P.gidiyor = true; tus.disabled = true; yazi.disabled = true;
    try {
      // Fotoğrafta yazı açıklama olur; belgede ayrı mesaj olarak ardından gider
      while (P.dosyalar.length) {
        const d = P.dosyalar[0], resim = resimMi(d);
        tus.textContent = toplam > 1 ? `Gönderiliyor… ${toplam - P.dosyalar.length + 1} / ${toplam}` : "Gönderiliyor…";
        const yol = resim ? await fotoYukleBuyuk(d) : (await yukle(d)).yol;
        const aciklama = resim ? P.metin.trim().slice(0, 1000) : "";
        await mesajYolla({ tur: resim ? "resim" : "dosya", yol, dosya_adi: d.name, metin: aciklama, ile });
        P.dosyalar.shift();
        if (aciklama) P.metin = P.metin.trim().slice(1000);
      }
      if (P.metin.trim()) await mesajYolla({ metin: P.metin.trim(), ile });
      if (paylasilan !== P) return; // gönderilirken başka ekrana geçildi
      paylasilan = null; toast("Gönderildi.");
      adresYaz(ile ? `sohbet-${ile}` : "sohbet-grup"); yonlendir();
    } catch (e) { // gidenler listeden çıktı; kalanlar için yeniden basılabilir
      P.gidiyor = false; hata(e);
      if (paylasilan === P && tus.isConnected) { yazi.disabled = false; yazi.value = P.metin; ekleriCiz(); secimCiz(); }
    }
  };
}

// ---------- Giriş ----------
function girisEkrani(mesaj) {
  try { Object.keys(localStorage).filter((k) => k.startsWith("ca_taslak_") || k === "ca_ekip_logo").forEach((k) => localStorage.removeItem(k)); } catch {} ekipLogoSoruldu = false; ekipLogoKoy(null); // oturum kapanınca yarım mesajlar telefonda kalmaz
  $("#uygulama").innerHTML = `
    <div class="giris">
      <img class="logo" src="logo.png" alt="${BURO}">
      <div class="alt-baslik">BÜRO ASİSTANI</div>
      <form class="kutu-giris" id="giris-form">
        <p>Büro yöneticisinin size verdiği kişisel giriş kodunu yazın. Bu telefonda bir kez girmeniz yeterlidir.</p>
        <label class="alan"><span>Giriş kodu</span>
          <input name="kod" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ca-xxxx-xxxx-xxxx" required></label>
        <button class="dugme tam">Giriş</button>
        ${DEMO ? `<div class="bilgi" style="margin:14px 0 0">Deneme sürümü: bir görev seçerek girin.<div class="dugmeler">${Object.entries(ROL_AD).map(([r, a]) => `<button type="button" class="dugme ikincil" data-demo="${r}">${r === "kurucu" ? "Avukat (yönetici)" : a}</button>`).join("")}</div></div>` : ""}
      </form>
    </div>`;
  if (mesaj) toast(mesaj, true);
  const f = $("#giris-form");
  f.onsubmit = async (e) => {
    e.preventDefault();
    await mesgul($("button", f), async () => {
      try {
        const r = await api("giris", { kod: f.kod.value, aciklama: navigator.userAgent.slice(0, 120) });
        depo.yaz("ca_anahtar", r.anahtar);
        await baslat();
      } catch (e) { hata(e); }
    });
  };
  $$("[data-demo]").forEach((b) => b.onclick = async () => { f.kod.value = "demo-" + b.dataset.demo; f.requestSubmit(); });
}

async function baslat() {
  if (!depo.al("ca_anahtar")) return girisEkrani();
  try {
    const r = await api("ben");
    Object.assign(S, { kisi: r.kisi, kisiler: r.kisiler, sayilar: r.sayilar, vapid: r.vapid });
  } catch (e) { if (S.kisi === null && !depo.al("ca_anahtar")) return; return hataEkrani(e); }
  // Bildirimleri açık olmayan uygulamayı kullanamaz (Kurucu Avukatın kararı, 2026-12-04)
  S.kapi = !(await bildirimHazir());
  yonlendir();
}

// ---------- Bildirim zorunluluğu ----------
async function bildirimHazir() {
  if (DEMO) return true;
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) return false;
  if (Notification.permission !== "granted") return false;
  try {
    const kayit = await Promise.race([navigator.serviceWorker.ready, new Promise((_, r) => setTimeout(r, 8000))]);
    if (!(await kayit.pushManager.getSubscription())) await aboneOl();
    else aboneOl().catch(() => {}); // sunucudaki kaydı tazele
    return true;
  } catch { return false; }
}
function bildirimKapisi() {
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const destekYok = !("Notification" in window) || !("PushManager" in window);
  const engelli = !destekYok && Notification.permission === "denied";
  const yol = destekYok
    ? (iphone
      ? `<b>iPhone'da önce uygulamayı ana ekrana ekleyin:</b><br>1. Bu sayfayı <b>Safari</b>'de açın.<br>2. Alttaki Paylaş düğmesine (□↑) dokunun.<br>3. <b>Ana Ekrana Ekle</b>'yi seçin.<br>4. Ana ekrandaki <b>Çiftçi Avukatlık</b> simgesinden açıp kodunuzla girin.`
      : `Bu tarayıcı bildirim desteklemiyor. Uygulamayı <b>Chrome</b> (Android/bilgisayar) ya da iPhone'da ana ekrana eklenmiş haliyle açın.`)
    : engelli
      ? `<b>Bildirim izni bu telefonda engellenmiş.</b><br>${iphone
        ? "iPhone: Ayarlar › Bildirimler › <b>Çiftçi Avukatlık</b> › Bildirimlere İzin Ver."
        : "Android: adres çubuğundaki kilit/ayar simgesi › İzinler › <b>Bildirimler › İzin ver</b> (ya da Ayarlar › Uygulamalar › Chrome › Bildirimler)."}<br>Sonra aşağıdaki <b>Tekrar kontrol et</b>'e dokunun.`
      : `Aşağıdaki düğmeye dokunun ve çıkan soruda <b>İzin ver</b>'i seçin.`;
  sayfa(`<img class="ust-logo ana-logo" src="logo.png" alt="${BURO}">`, `
    <div class="kart" style="cursor:default;text-align:center;padding:24px 16px">
      <div style="font-size:48px">🔔</div>
      <h2 style="margin:8px 0">Bildirimleri açmanız gerekiyor</h2>
      <p style="margin:0 0 14px">Duruşma, keşif ve kesin süre hatırlatmaları ile ekip mesajları bildirimle gelir. <b>Bildirimleri açık olmayan bu uygulamayı kullanamaz.</b></p>
      <div class="bilgi" style="text-align:left">${yol}</div>
      ${destekYok ? "" : `<button class="dugme tam" id="ac">${engelli ? "Tekrar kontrol et" : "🔔 Bildirimleri aç"}</button>`}
    </div>
    <button class="dugme ikincil tam" id="cik" style="margin-top:14px">Bu telefonda oturumu kapat</button>`, { geri: false });
  $("#ac") && ($("#ac").onclick = async () => {
    if (Notification.permission === "default") await bildirimAc();
    S.kapi = !(await bildirimHazir());
    if (S.kapi) toast("Bildirimler hâlâ kapalı.", true); else { toast("Bildirimler açıldı. Hoş geldiniz!"); yonlendir(); }
  });
  $("#cik").onclick = async () => { try { await api("cikis"); } catch {} depo.yaz("ca_anahtar", null); S.kisi = null; girisEkrani(); };
}
function hataEkrani(e) {
  sayfa(BURO, `${bos("📡", e.message)}<button class="dugme tam" onclick="baslat()">Tekrar dene</button>`, { geri: false });
}
window.baslat = baslat;

// Takvim kaydının sorumlusu; İcra Profesörü'nden sorumlusuz gelen kayıt herkese aittir
const herkesin = (x) => !x.sorumlu_id && x.kaynak === "icraprof";
const sorumluAd = (x) => x.sorumlu_id ? kisiAd(x.sorumlu_id) : herkesin(x) ? "Herkes" : "";
const sorumluEtk = (x) => sorumluAd(x) ? `<span class="etiket kisi-etk">${h(sorumluAd(x))}</span>` : "";

// ---------- Ana ekran ikonları (çizgi, 24x24) ----------
// Pastel tema (2026-12-22): hepsi aynı çizgi kalınlığında, sade ve tutarlı simgeler
const svg = (ic) => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ic}</svg>`;
// 32x32 çizimler: (x, y) baş merkezi, r baş yarıçapı; gövde başın altından resmin altına iner
const svg32 = (ic) => `<svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ic}</svg>`;
// Erkek: takım elbise, beyaz gömlek yakası ve kravat (dolu siluet)
const CALISAN_ERKEK = (x, y, r) => {
  const o = y + r + 1.5, g = 7; // omuz yüksekliği, yarım omuz genişliği
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>
    <path d="M${x - g} 32V${o + 3.2}a3.2 3.2 0 0 1 3.2-3.2h${2 * g - 6.4}a3.2 3.2 0 0 1 3.2 3.2V32z" fill="currentColor" stroke="#fff" stroke-width="1.1"/>
    <path d="M${x - 2.5} ${o}L${x} ${o + 6.2}L${x + 2.5} ${o}z" fill="#fff" stroke="none"/>
    <path d="M${x} ${o + .7}l-1 1.2 1 4.6 1-4.6z" fill="currentColor" stroke="none"/>`;
};
// Kadın: omuza inen saç, bluz yakası (dolu siluet)
const CALISAN_KADIN = (x, y, r) => {
  const o = y + r + 1.5, g = 6.4, a = y + r * 1.95, c = y + r * 0.85;
  // Gövde, bluz yakası; sonra omuzlara dökülen saç (beyaz kenarla ayrılır) ve yüz
  return `<path d="M${x - g} 32V${o + 3.2}a3.2 3.2 0 0 1 3.2-3.2h${2 * g - 6.4}a3.2 3.2 0 0 1 3.2 3.2V32z" fill="currentColor" stroke="none"/>
    <path d="M${x - 2.4} ${o}q2.4 4.2 4.8 0z" fill="#fff" stroke="none"/>
    <path d="M${x - r * 1.5} ${a}C${x - r * 1.75} ${y - r * .3} ${x - r * 1.35} ${y - r * 1.4} ${x} ${y - r * 1.4}S${x + r * 1.75} ${y - r * .3} ${x + r * 1.5} ${a}
      L${x + r * .7} ${a}C${x + r * .75} ${c + r * .5} ${x + r * .6} ${c} ${x} ${c}S${x - r * .75} ${c + r * .5} ${x - r * .7} ${a}z" fill="currentColor" stroke="#fff" stroke-width="1"/>
    <circle cx="${x}" cy="${y + .15}" r="${r * .9}" fill="currentColor" stroke="none"/>`;
};
// Üyelerin fotoğraflarından yapılan asıl logo yalnız oturum açana sunucudan gelir ve telefonda saklanır; gelene kadar elle çizilmiş olan görünür
let ekipLogoAdres = "icons/ekip-logo.svg", ekipLogoSoruldu = false, cizimler = {};
// Kişi resimleri de ekip resmi gibi göz kırpar: kişi no → gecikme (sn), sonra her göz için orta x, orta y, yarı en, yarı boy, ten rengi (300×300 çizime göre; çizim değişirse yenilenir)
const GOZLER = {
  1: [0, [126.5, 110.5, 13, 6, "#f4b48b"], [171.5, 110.5, 13, 6, "#f4b58b"]],
  2: [2.1, [127, 97.5, 14, 7.5, "#f9b891"], [174, 97.5, 15, 7.5, "#f9b891"]],
  3: [3.2, [123.5, 108, 12.5, 6, "#f7be97"], [171.5, 108, 12.5, 6, "#f7be97"]],
  4: [.9, [133.5, 101, 17, 8.5, "#f8c69c"], [186.5, 101, 15, 8.5, "#f8c69c"]],
  5: [1.5, [117, 106, 14, 8, "#f9c99f"], [167, 100.5, 17, 8.5, "#f9c99f"]],
};
function gozKirpan(no, veri) {
  const [bekle, ...gozler] = GOZLER[no] || [0];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><style>.k{opacity:0;animation:k 5.2s ${bekle}s infinite}@keyframes k{0%,95.5%,100%{opacity:0}96.5%,98.5%{opacity:1}}@media(prefers-reduced-motion:reduce){.k{animation:none}}</style><image width="300" height="300" href="data:image/webp;base64,${veri}"/><g class="k">${
    gozler.map(([x, y, en, boy, ten]) => `<ellipse cx="${x}" cy="${y}" rx="${en}" ry="${boy}" fill="${ten}"/><path d="M${x - en + 1} ${y + 1}Q${x} ${y + boy + 2} ${x + en - 1} ${y + 1}" fill="none" stroke="#2a1717" stroke-width="2.4" stroke-linecap="round"/>`).join("")}</g></svg>`;
}
function ekipLogoKoy(svg, kisiler) {
  ekipLogoAdres = svg ? URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })) : "icons/ekip-logo.svg";
  $$(".ekip-logo").forEach((r) => { r.src = ekipLogoAdres; });
  // Yazışmalardaki kişi resimleri: aynı çizimden herkesin kendi yüzü (kişi no → katman, orta x, orta y, yarıçap)
  Object.values(cizimler).forEach((a) => URL.revokeObjectURL(a)); cizimler = {};
  const katman = String(svg || "").match(/<g class="sal"[\s\S]*?<image [^>]*>/g) || [];
  if (katman.length === 3) for (const [no, [kat, x, y, r]] of Object.entries({ 1: [2, 117, 52, 38], 2: [2, 188, 61, 38], 3: [0, 241, 68, 27], 4: [1, 67, 82, 29], 5: [0, 288, 82, 26] }))
    cizimler[no] = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="${x - r} ${y - r} ${2 * r} ${2 * r}"><rect x="0" y="0" width="400" height="200" fill="#f3e6cc"/>${katman[kat].slice(katman[kat].indexOf("<image "))}</svg>`], { type: "image/svg+xml" }));
  // Herkesin omuz ve göğsüyle ayrı çizilmiş resmi varsa o kullanılır (Kurucu Avukat, 2027-01-02)
  for (const [no, veri] of Object.entries(kisiler || {})) if (/^[A-Za-z0-9+/=]+$/.test(veri)) {
    if (cizimler[no]) URL.revokeObjectURL(cizimler[no]);
    cizimler[no] = URL.createObjectURL(new Blob([gozKirpan(no, veri)], { type: "image/svg+xml" }));
  }
  sohbetListeYenile().catch(() => {});
}
const cizimAvatar = (k, boy) => avatar(cizimler[k.id] ? { ...k, foto_adres: cizimler[k.id] } : k, boy);
async function ekipLogoAl() {
  if (ekipLogoSoruldu) return;
  ekipLogoSoruldu = true;
  let eski = null;
  try { eski = JSON.parse(depo.al("ca_ekip_logo")); } catch {}
  if (eski?.svg) ekipLogoKoy(eski.svg, eski.kisiler);
  try {
    const y = await api("ekip_logo", { surum: eski?.surum });
    if (!S.kisi || y.surum === eski?.surum) return;
    depo.yaz("ca_ekip_logo", y.svg ? JSON.stringify(y) : null);
    ekipLogoKoy(y.svg, y.kisiler);
  } catch { ekipLogoSoruldu = false; }
}
const KALABALIK ='<span class="kalabalik"><i>👩‍💼</i><i>👨‍💼</i><i>🧑‍💼</i><i>👩‍💼</i><i>👨‍💼</i></span>';
const IKON = {
  // Duruşma: adalet terazisi
  takvim: svg('<path d="M12 3v18M7.5 21h9M4 7h3.5c1.8 0 3.2-.8 4.5-1.8 1.3 1 2.7 1.8 4.5 1.8H20"/><path d="m2.5 15 3-7.5 3 7.5a3.4 3.4 0 0 1-6 0z"/><path d="m15.5 15 3-7.5 3 7.5a3.4 3.4 0 0 1-6 0z"/>'),
  // Görevler: onaylı liste
  gorevler: svg('<rect x="4.5" y="3.5" width="15" height="18" rx="2.5"/><path d="M9 3.5V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v.5"/><path d="m8.5 10.5 1.5 1.5 2.8-2.8M8.5 16h7"/>'),
  // Yaklaşan işler: takvim ve saat
  isler: svg('<path d="M20 9.5V6.5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h5"/><path d="M15.5 2.5v4M7.5 2.5v4M3 9.5h17"/><circle cx="17" cy="17" r="4.5"/><path d="M17 15v2.2l1.4.9"/>'),
  // Ekip Sohbeti: büro ekibinin çizgi film resmi; ekip değişince resim de yenilenmeli (Kurucu Avukat, 2026-12-30)
  get sohbet() { return `<img class="ekip-logo" src="${ekipLogoAdres}" alt="">`; },
  ekip: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 14.2a5 5 0 0 1 5 4.8"/>'),
  // Ekip rehberi: beyaz yaka kadın ve erkek çalışan
  personel: `<span class="kalabalik-sar" aria-hidden="true">${KALABALIK}<em>📞</em></span>`,
  // Büro: adliye cephesi
  buro: svg('<path d="M3 21h18M5 18h14M6 18v-7M10 18v-7M14 18v-7M18 18v-7M3.5 8.5 12 3.5l8.5 5z"/>'),
  // Ayarlar: ayar çubukları
  ayarlar: svg('<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>'),
};

// Selamlama: "Av. Samim ÇİFTÇİ" → "Av. Samim", "Stj. Av. Deniz YILDIZ" → "Deniz", "Sezai AKKAYA" → "Sezai"
function hitap(ad) {
  const p = String(ad).trim().split(/\s+/);
  if (/^stj\.?$/i.test(p[0])) return p.find((s, i) => i > 0 && !/^(av|stj)\.?$/i.test(s)) || p[0];
  return /^av\.?$/i.test(p[0]) && p[1] ? `${p[0]} ${p[1]}` : p[0];
}

// ---------- Ana ekran ----------
let sonAna = null; // son çizilen ana ekran: { kisi, gun, baslik, govde }
function anaCiz({ baslik, govde }) {
  sayfa(baslik, govde, { geri: false });
  // Ana ekran tek ekrana sığar (Android ve iPhone): kalan yüksekliği kutular paylaşır
  document.body.classList.add("ana-acik");
  const ekranaSigdir = () => { const m = $("#icerik"), u = $(".ust"); if (m && u && document.body.classList.contains("ana-acik")) m.style.height = `calc(100dvh - ${Math.round(u.getBoundingClientRect().bottom + window.scrollY)}px)`; };
  ekranaSigdir(); window.onresize = ekranaSigdir;
}
async function anaEkran() {
  // Başka ekrandan dönünce yeni bilgiler beklenmeden son hali hemen çizilir; yoksa önceki ekran bir süre görünür kalır
  if (sonAna?.kisi === S.kisi.id && sonAna.gun === bugun() && !document.body.classList.contains("ana-acik")) anaCiz(sonAna);
  // En üstte her zaman duruşmalar: bugün varsa bugünküler, yoksa sıradaki duruşma günü
  const [r, yakinDurusmalar] = await Promise.all([
    api("ben").catch(() => null),
    benMi(...TAKVIM_ROL) ? api("takvim_liste", { bas: bugun(), bit: gunEkle(bugun(), 45) }).then((x) => x.kayitlar.filter((y) => y.durum === "bekliyor" && takvimdeMi(y))).catch(() => null) : [],
  ]);
  const takvimGelmedi = !yakinDurusmalar; // bağlantı yoksa "duruşma yok" denmez
  const ilkGun = yakinDurusmalar?.[0]?.tarih;
  const bugunkuler = ilkGun ? kesifSona(yakinDurusmalar.filter((x) => x.tarih === ilkGun)) : [];
  const kesifSay = bugunkuler.filter((x) => x.tur === "kesif").length, arabSay = bugunkuler.filter((x) => gorTur(x) === "arabuluculuk").length, durusmaSay = bugunkuler.length - kesifSay - arabSay;
  if (r) { Object.assign(S, { kisiler: r.kisiler, sayilar: r.sayilar }); sohbetSesKontrol(r.sayilar); }
  // Okunmamış özel mesaj varsa kimden geldiği: en üstte yanıp sönen şerit, dokununca doğrudan o yazışma açılır (Kurucu Avukat, 2026-12-30)
  const ozelden = r?.sayilar.ozel_yeni ? await api("sohbet_ozet").then((x) => x.ozel.filter((o) => o.okunmamis > 0)).catch(() => []) : [];
  if (location.hash.slice(1).split("-")[0] !== "" && location.hash !== "#ana") return; // bu arada başka ekrana geçildi
  const s = S.sayilar || {}, k = S.kisi, yeniGorev = yeniGorevVar();
  // Bugün olan iş varsa (günün başından; 09:00 özetinden sonra yeniden) ilgili kutu o ekran açılana kadar kırmızı yanıp söner:
  // Takvim bugünkü duruşmalar, Yaklaşan İşler ve Görevler son günü bugün olan işler için; yarınkiler için yanmaz (Kurucu Avukat, 2026-12-23)
  // Bugün duruşma varsa Duruşma Takvimi kutusu değil, en üstteki "Bugünkü duruşmalar" kartı kırmızı yanıp söner (Kurucu Avukat, 2026-12-23)
  const durusmaYan = benMi(...TAKVIM_ROL) && sabahtanGorulmedi("takvim") && ilkGun === bugun();
  const islerYan = benMi(...TAKVIM_ROL) && sabahtanGorulmedi("isler") && (s.yakin_bugun || 0) > 0;
  const gorevYan = yeniGorev || (sabahtanGorulmedi("gorevler") && (s.gorev_bugun || 0) > 0);
  // Uygulama simgesindeki sayı: okunmamış mesaj + açık görev + bugün/yarın iş (iPhone ve bilgisayar; Android'de telefon yalnız nokta gösterebilir)
  try { const n = (s.sohbet || 0) + (s.gorev || 0) + (benMi(...TAKVIM_ROL) ? s.yakin || 0 : 0); n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.(); } catch {}
  // Her kutunun kendi rengi (r-*) ve çizgi ikonu var; renkler style.css'te
  const kutu = (hedef, ik, ad, alt, rozet = 0, altinMi = false, sinif = "") =>
    `<button class="kutu r-${hedef} ${sinif}" onclick="git('${hedef}')">${rozet ? `<span class="rozet ${altinMi ? "altin" : ""}">${rozet}</span>` : ""}<span class="ik">${IKON[hedef] || ik}</span><span class="metin"><b>${ad}</b><small>${alt}</small></span></button>`;
  const neler = durusmaSay ? "duruşmalar" : !arabSay ? "keşifler" : !kesifSay ? "arabuluculuklar" : "işler";
  // Ayrı Duruşma Takvimi kutusu yok: bütün takvim bu karta dokununca açılır; bugün duruşma yoksa yazar, altında sıradaki gün durur (Kurucu Avukat, 2026-12-30)
  const sayiYazi = durusmaSay ? [durusmaSay, arabSay && `${arabSay} arabuluculuk`, kesifSay && `${kesifSay} keşif`].filter(Boolean).join(" + ") : bugunkuler.length;
  const bugunVar = ilkGun === bugun();
  const kartBaslik = takvimGelmedi ? "Duruşmalar yüklenemedi · dokunup takvime bakın"
    : bugunVar ? (durusmaSay ? `Bugünkü duruşmalar · ${sayiYazi}` : `Bugün duruşma yok · ${[arabSay && `${arabSay} arabuluculuk`, kesifSay && `${kesifSay} keşif`].filter(Boolean).join(" + ")} var`)
    : "Bugün duruşma yok";
  const bugunKarti = `<div class="bugun-kart ${ilkGun === bugun() ? "bugun-var" : ""}${durusmaYan ? " yanip-son" : ""}" onclick="git('takvim')">
    <h3><span>${kartBaslik}</span><span class="tum-takvim">Takvim ›</span></h3>
    ${ilkGun && !bugunVar ? `<div class="bk-sirada">Sıradaki ${neler} · ${h(gunAdi(ilkGun))} · ${sayiYazi}</div>` : ""}
    <div class="bk-liste">${bugunkuler.map((x) =>
      `<div class="satir${turSinif(x)}"><b>${h(x.saat || "—")}</b> ${turSinif(x) ? `<span class="bk-tur">${turAd(x).toLocaleUpperCase("tr-TR")}</span> ` : ""}${h([x.mahkeme, x.esas_no].filter(Boolean).join(" · "))}${x.muvekkil ? ` <span class="bk-muv">· ${h(x.muvekkil)}</span>` : ""}</div>`).join("")}</div></div>`;
  const sonKutu = !benMi("kurucu"); // kurucu dışında Ayarlar yok: son satırı Büro Bilgileri doldurur
  const serit = ozelden.slice(0, 1).map((o) => `<a class="mesaj-serit yanar" href="#sohbet-${o.kisi_id}">${OZEL_LOGO}<span><b>${h(kisiAd(o.kisi_id))}</b>${ozelden.length > 1 ? `<small>+ ${ozelden.length - 1} kişi daha</small>` : ""}</span><em>Oku ›</em></a>`).join("");
  const baslik = `<img class="ust-logo ana-logo" src="logo.png" alt="${BURO}">`;
  const govde = (serit) => `
    <div class="selam"><span>${new Date().getDate()} ${AYLAR[new Date().getMonth()]} ${new Date().getFullYear()} – <em>${GUNLER[new Date().getDay()]}</em></span></div>
    ${serit}
    ${benMi(...TAKVIM_ROL) ? bugunKarti : ""}
    <div class="kutular">
      ${/* Yaklaşan İşler ile Görevler duruşma kartının hemen altında (Kurucu Avukat, 2026-12-30) */
        benMi(...TAKVIM_ROL) ? kutu("isler", "", "Yaklaşan İşler", islerYan ? `${s.yakin_bugun} İşin son günü bugün` : s.yakin ? `Bugün ve yarın · ${s.yakin}` : "Bugün ve yarın", s.yakin, true, islerYan ? "yanip-son" : "") : ""}
      ${kutu("gorevler", "", "Görevler", yeniGorev ? "Yeni görev var" : gorevYan ? `${s.gorev_bugun} görevin son günü bugün` : s.geciken ? `${s.geciken} görev gecikmede` : s.gorev ? `${s.gorev} açık görev` : "Açık görev yok", s.gorev, false, (benMi(...TAKVIM_ROL) ? "" : "genis ") + (gorevYan ? "yanip-son" : ""))}
      ${/* Ekip Rehberi ayrı kutu değil: sohbetin en üstünde ekip satırları durur */
        kutu("sohbet", "", "Ekip Sohbeti", s.ozel_yeni ? `${s.ozel_yeni} özel mesaj` + (s.sohbet > s.ozel_yeni ? " · grupta yeni mesaj" : "") : s.sohbet ? "Okunmamış mesaj" : "", s.sohbet || 0, false, "genis" + (s.sohbet ? " yanip-son" : ""))}
      ${kutu("buro", "", "Büro Bilgileri", "Adres, vekâlet, IBAN", 0, false, sonKutu ? "genis" : "")}
      ${benMi("kurucu") ? kutu("ayarlar", "", "Yönetim", "Kullanıcılar ve ayarlar") : ""}
    </div>`;
  anaCiz({ baslik, govde: govde(serit) });
  sonAna = { kisi: k.id, gun: bugun(), baslik, govde: govde("") }; // özel mesaj şeridi saklanmaz: okunmuş olabilir
  // Ana ekran açıkken 15 sn'de bir yeni mesaj / iş var mı bakılır (bildirim kapalı telefonlar için de)
  clearInterval(sohbetZamanlayici);
  sohbetZamanlayici = setInterval(async () => {
    if (document.hidden) return;
    try {
      const y = await api("ben");
      const o = S.sayilar || {};
      if (y.sayilar.sohbet_son !== o.sohbet_son || y.sayilar.sohbet !== o.sohbet || y.sayilar.gorev !== o.gorev || y.sayilar.duyuru !== o.duyuru || y.sayilar.bugun !== o.bugun) anaEkran();
    } catch {}
  }, 15000);
}

// ---------- Yeni sohbet mesajında ses ----------
// Bildirimler açıksa sesi telefonun kendisi çalar; kapalıysa uygulama açıkken burada kısa bir uyarı sesi çalınır.
let sesBaglam = null;
const sesAc = () => { try { sesBaglam ??= new (window.AudioContext || window.webkitAudioContext)(); sesBaglam.resume(); } catch {} };
document.addEventListener("pointerdown", sesAc, { passive: true });
function uyariSesi() {
  if (!sesBaglam) return;
  const t0 = sesBaglam.currentTime;
  [[880, 0], [1175, 0.18]].forEach(([hz, gecikme]) => {
    const o = sesBaglam.createOscillator(), g = sesBaglam.createGain();
    o.type = "sine"; o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t0 + gecikme);
    g.gain.exponentialRampToValueAtTime(0.35, t0 + gecikme + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + gecikme + 0.16);
    o.connect(g).connect(sesBaglam.destination);
    o.start(t0 + gecikme); o.stop(t0 + gecikme + 0.18);
  });
  navigator.vibrate?.([200, 100, 200]);
}
function sohbetSesKontrol(sayilar) {
  const once = S.sohbetSon;
  S.sohbetSon = sayilar?.sohbet_son ?? 0;
  const bildirimAcik = "Notification" in window && Notification.permission === "granted" && !DEMO;
  if (once !== undefined && S.sohbetSon > once && sayilar.sohbet && !bildirimAcik) uyariSesi();
  // Yeni görev: uygulama açıkken her durumda sesli uyarı (Görevler tuşu da kırmızı yanıp söner)
  const gOnce = S.gorevSon;
  S.gorevSon = sayilar?.gorev_son ?? 0;
  if (gOnce !== undefined && S.gorevSon > gOnce && yeniGorevVar()) uyariSesi();
}
// Görülen en yeni görev bu telefonda saklanır; ilk açılışta mevcut görevler "yeni" sayılmaz
const GOREV_GORULEN = "ca_gorev_gorulen";
function yeniGorevVar() {
  const son = S.sayilar?.gorev_son ?? 0, gorulen = localStorage.getItem(GOREV_GORULEN);
  if (gorulen === null) { localStorage.setItem(GOREV_GORULEN, String(son)); return false; }
  return son > Number(gorulen);
}
// Bu ekran bugün henüz açılmadıysa true; 09:00 sabah özetinden önce açıldıysa özetten sonra yeniden true (Kurucu Avukat, 2026-12-23)
function sabahtanGorulmedi(ekran) {
  const n = new Date(), sinir = new Date(n);
  sinir.setHours(n.getHours() >= 9 ? 9 : 0, 0, 0, 0);
  return Number(localStorage.getItem("ca_gordu_" + ekran) || 0) < sinir.getTime();
}
const hatirlatmaGoruldu = (ekran) => localStorage.setItem("ca_gordu_" + ekran, String(Date.now()));
function gorevGoruldu() { if (S.sayilar?.gorev_son) localStorage.setItem(GOREV_GORULEN, String(S.sayilar.gorev_son)); }

// ---------- Takvim ----------
let takvimSekme = "yaklasan", takvimKayitlar = [];
async function takvimEkrani() {
  if (!benMi(...TAKVIM_ROL)) return git("");
  hatirlatmaGoruldu("takvim");
  const sekmeler = [["yaklasan", "Yaklaşan"], ["gecmis", "Geçmiş"], ["ara", "🔍 Ara"]];
  if (!sekmeler.some(([k]) => k === takvimSekme)) takvimSekme = "yaklasan";
  sayfa("Duruşma Takvimi", `
    <div class="sekmeler">${sekmeler.map(([k, a]) => `<button class="sekme ${k === takvimSekme ? "secili" : ""}" data-s="${k}">${a}</button>`).join("")}</div>
    ${takvimSekme === "ara" ? `<input class="ara" id="ara" type="search" placeholder="Müvekkil, esas no ya da mahkeme ara" autofocus>` : ""}
    <div id="liste">${bos("⏳", "Yükleniyor…")}</div>`);
  $$("[data-s]").forEach((b) => b.onclick = () => { takvimSekme = b.dataset.s; takvimEkrani(); });
  try {
    if (takvimSekme === "ara") {
      $("#liste").innerHTML = bos("🔍", "En az iki harf yazın.");
      let z;
      $("#ara").oninput = (e) => { clearTimeout(z); z = setTimeout(async () => {
        try { takvimKayitlar = (await api("takvim_ara", { metin: e.target.value })).kayitlar.filter(takvimdeMi); takvimKayitlar = kesifSona(takvimKayitlar); takvimCiz(true); } catch (er) { hata(er); }
      }, 350); };
      return;
    }
    const b = bugun();
    const ver = takvimSekme === "gecmis" ? { bas: gunEkle(b, -90), bit: gunEkle(b, -1) } : { bas: b, bit: gunEkle(b, 180), benim: takvimSekme === "benim" };
    let { kayitlar } = await api("takvim_liste", ver);
    // Yaklaşan: uygulamaya elle girilip sonucu girilmemiş eski kayıtlar başta görünsün.
    // İcra Profesörü kayıtlarının sonucu orada tutulur; geçmiştekiler yalnızca "Geçmiş" sekmesinde durur.
    if (takvimSekme !== "gecmis") {
      const eski = (await api("takvim_liste", { bas: gunEkle(b, -30), bit: gunEkle(b, -1), benim: takvimSekme === "benim" })).kayitlar.filter((x) => x.durum === "bekliyor" && x.kaynak !== "icraprof");
      kayitlar = [...eski, ...kayitlar];
    }
    // İcra Profesörü'nden kaldırılmış (iptal) eski kopyalar takvimi kalabalıklaştırmasın
    kayitlar = kayitlar.filter((x) => takvimdeMi(x) && !(x.durum === "iptal" && x.kaynak === "icraprof"));
    takvimKayitlar = kesifSona(takvimSekme === "gecmis" ? kayitlar.reverse() : kayitlar);
    takvimCiz();
  } catch (e) { hata(e); }
}
function takvimKart(x) {
  const gecmisAcik = x.durum === "bekliyor" && x.tarih < bugun() && x.kaynak !== "icraprof";
  const durum = gecmisAcik ? `<span class="etiket e-gecikti">Sonuç girilmedi</span>`
    : x.durum === "tamamlandi" ? `<span class="etiket e-tamam">Tamamlandı</span>`
    : x.durum === "ertelendi" ? `<span class="etiket e-soluk">Ertelendi</span>`
    : x.durum === "iptal" ? `<span class="etiket e-soluk">İptal</span>` : "";
  // Bugünün kaydı dikkat çeker; geçmiş ve ileri tarihliler, ertelenen ve iptal olanlar soluk görünür
  const bugunMu = x.tarih === bugun() && !["ertelendi", "iptal"].includes(x.durum);
  return `<button class="kart ${bugunMu ? "bugun-vurgu" : "soluk"}${turSinif(x)}" data-id="${x.id}">
    <div class="ust-satir">${bugunMu ? `<span class="etiket e-bugun">BUGÜN</span>` : ""}${x.saat ? `<span class="saat">${h(x.saat)}</span>` : ""}<span class="etiket t-${gorTur(x)}">${turAd(x)}</span>${durum}${x.kaynak === "icraprof" ? `<span class="etiket e-icraprof">İcra Prof.</span>` : ""}${sorumluEtk(x)}</div>
    <div class="baslik">${h([x.mahkeme, x.esas_no].filter(Boolean).join(" · ") || x.konu)}</div>
    <div class="alt">${h([x.muvekkil, x.mahkeme || x.esas_no ? x.konu : ""].filter(Boolean).join(" · "))}</div>
  </button>`;
}
function takvimCiz(araMi = false) {
  const l = $("#liste");
  if (!l) return;
  if (!takvimKayitlar.length) { l.innerHTML = bos("📅", araMi ? "Kayıt bulunamadı." : "Bu aralıkta kayıt yok."); return; }
  let son = "", html = "";
  for (const x of takvimKayitlar) {
    if (x.tarih !== son) {
      son = x.tarih;
      const not = tatilNotu(x.tarih);
      // Gün satırı renkli: bugün kırmızı, yarın altın, sonraki günler lacivert, geçmiş gri
      const gs = x.tarih === bugun() ? "bugun" : x.tarih === gunEkle(bugun(), 1) ? "yarin" : x.tarih < bugun() ? "gecmis" : "ileri";
      // Bugün / Yarın bandında haftanın günü de yazar: "BUGÜN SALI 22.12.2026"
      const ga = gunAdi(x.tarih), haftaGunu = ga === "Bugün" || ga === "Yarın" ? ` ${GUNLER[new Date(x.tarih + "T12:00:00").getDay()]}` : "";
      html += `<div class="gun-baslik gs-${gs}">${ga}${haftaGunu} <span style="font-weight:500">${trTarih(x.tarih)}</span>${not ? `<span class="not">· ${h(not)}</span>` : ""}</div>`;
    }
    html += takvimKart(x);
  }
  l.innerHTML = html;
  $$("[data-id]", l).forEach((b) => b.onclick = () => takvimDetay(takvimKayitlar.find((x) => x.id === +b.dataset.id)));
}
function takvimDetay(x) {
  const satir = (a, d) => d ? `<dt>${a}</dt><dd>${h(d)}</dd>` : "";
  const sonraki = x.sonraki_id ? takvimKayitlar.find((y) => y.id === x.sonraki_id) : null;
  const p = pencere(`<div class="detay">
    <h2><span class="etiket t-${gorTur(x)}">${turAd(x)}</span> ${gunAdi(x.tarih)} ${x.saat ? h(x.saat) : ""}</h2>
    <dl>${satir("Tarih", trTarih(x.tarih) + (tatilNotu(x.tarih) ? " (" + tatilNotu(x.tarih) + ")" : ""))}${satir("Saat", x.saat)}${satir("Mahkeme", x.mahkeme)}${satir("Esas no", x.esas_no)}
      ${satir("Müvekkil", x.muvekkil)}${satir("Konu", x.konu)}${satir("Sorumlu", sorumluAd(x))}${satir("Not", x.notlar)}
      ${satir("Durum", { bekliyor: "Bekliyor", tamamlandi: "Tamamlandı", ertelendi: "Ertelendi", iptal: "İptal" }[x.durum])}${satir("Sonuç", x.sonuc)}
      ${sonraki ? satir("Yeni tarih", trTarih(sonraki.tarih) + " " + (sonraki.saat || "")) : ""}${satir("Giren", x.ekleyen_id ? kisiAd(x.ekleyen_id) : "")}${satir("Kaynak", x.kaynak === "icraprof" ? "İcra Profesörü (tarih, saat ve dosya bilgisi oradan güncellenir)" : "")}</dl>
    <div class="dugmeler">
      <button class="dugme yesil" id="sonuc">${x.durum === "bekliyor" ? (x.tur === "durusma" ? "Sonuç gir" : "✓ Yapıldı") : "Sonucu değiştir"}</button>
      <button class="dugme ikincil" id="duzenle">Düzenle</button>
      ${benMi("kurucu") || x.ekleyen_id === S.kisi.id ? `<button class="dugme tehlike" id="sil">Sil</button>` : ""}
    </div></div>`);
  $("#sonuc", p).onclick = () => { p.remove(); takvimSonuc(x); };
  $("#duzenle", p).onclick = () => { p.remove(); takvimForm(x); };
  $("#sil", p) && ($("#sil", p).onclick = async () => {
    p.remove();
    if (!(await onayla("Bu kayıt silinsin mi?", "Sil"))) return;
    try { await api("takvim_sil", { id: x.id }); toast("Silindi."); yonlendir(); } catch (e) { hata(e); }
  });
}
function takvimSonuc(x) {
  const p = pencere(`<form id="f"><h2>Sonuç · ${h(x.esas_no || x.muvekkil || TUR_AD[x.tur])}</h2>
    <div class="alan"><span>Ne oldu?</span><div class="secenekler">
      ${[["tamamlandi", "✅ Tamamlandı"], ["ertelendi", "↪ Ertelendi"], ["iptal", "✖ İptal / düştü"]].map(([k, a]) =>
        `<label><input type="radio" name="durum" value="${k}" ${x.durum === k || (x.durum === "bekliyor" && k === "tamamlandi") ? "checked" : ""}><span>${a}</span></label>`).join("")}</div></div>
    <label class="alan"><span>Ara karar / yapılan iş</span><textarea name="sonuc" placeholder="Örn. Bilirkişi raporuna itiraz için 2 hafta süre verildi.">${h(x.sonuc)}</textarea></label>
    <div id="yeni" ${x.durum === "ertelendi" ? "" : "hidden"}>
      ${x.sonraki_id ? `<div class="bilgi">Yeni duruşma kaydı zaten açıldı.</div>` : `<div class="iki">
        <label class="alan"><span>Yeni tarih</span><input type="date" name="yeni_tarih" min="${bugun()}"></label>
        <label class="alan"><span>Saat</span><input type="time" name="yeni_saat" value="${h(x.saat || "")}"></label></div>
      <div class="bilgi">Yeni tarihe aynı bilgilerle bir kayıt açılır, sorumlusuna bildirim gider.</div>`}
    </div>
    <div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme">Kaydet</button></div></form>`);
  const f = $("#f", p);
  f.onchange = () => { $("#yeni", p).hidden = f.durum.value !== "ertelendi"; };
  f.onsubmit = async (e) => {
    e.preventDefault();
    await mesgul($("button:not([data-kapat])", f), async () => {
      try { await api("takvim_sonuc", { id: x.id, ...formVeri(f) }); p.remove(); toast("Kaydedildi."); yonlendir(); } catch (er) { hata(er); }
    });
  };
}
function takvimForm(x = {}) {
  const yeni = !x.id;
  const mahkemeler = [...new Set(takvimKayitlar.map((y) => y.mahkeme).filter(Boolean))];
  const p = pencere(`<form id="f"><h2>${yeni ? "Yeni kayıt" : "Kaydı düzenle"}</h2>
    <div class="alan"><span>Tür</span><div class="secenekler">${Object.entries(TUR_AD).map(([k, a]) =>
      `<label><input type="radio" name="tur" value="${k}" ${(x.tur || "durusma") === k ? "checked" : ""}><span>${a}</span></label>`).join("")}</div></div>
    <div class="iki">
      <label class="alan"><span>Tarih</span><input type="date" name="tarih" value="${h(x.tarih || "")}" required></label>
      <label class="alan"><span>Saat</span><input type="time" name="saat" value="${h(x.saat || "")}"></label>
    </div>
    <div class="uyari" id="tatil" hidden></div>
    <label class="alan"><span>Mahkeme / daire</span><input name="mahkeme" list="mahkemeler" value="${h(x.mahkeme || "")}" placeholder="Örn. Ankara 5. Asliye Hukuk"><datalist id="mahkemeler">${mahkemeler.map((m) => `<option value="${h(m)}">`).join("")}</datalist></label>
    <div class="iki">
      <label class="alan"><span>Esas no</span><input name="esas_no" value="${h(x.esas_no || "")}" placeholder="2026/123 E."></label>
      <label class="alan"><span>Müvekkil</span><input name="muvekkil" value="${h(x.muvekkil || "")}"></label>
    </div>
    <label class="alan"><span>Konu</span><input name="konu" value="${h(x.konu || "")}" placeholder="Örn. Tanık dinlenecek / cevap dilekçesi son gün"></label>
    <label class="alan"><span>Sorumlu</span><select name="sorumlu_id"><option value="">— Seçilmedi —</option>${kisiSecenekleri(x.sorumlu_id ?? (yeni ? S.kisi.id : null), (k) => TAKVIM_ROL.includes(k.rol))}</select></label>
    <label class="alan"><span>Not</span><textarea name="notlar">${h(x.notlar || "")}</textarea></label>
    <div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme">Kaydet</button></div></form>`);
  const f = $("#f", p);
  const tatilKontrol = () => { const n = tatilNotu(f.tarih.value); $("#tatil", p).hidden = !n; $("#tatil", p).textContent = n ? `⚠️ Seçilen gün ${n}.` + (f.tur.value === "kesin_sure" ? " Süre hesabını kontrol edin." : "") : ""; };
  f.tarih.oninput = tatilKontrol; f.onchange = tatilKontrol; tatilKontrol();
  f.onsubmit = async (e) => {
    e.preventDefault();
    await mesgul($("button:not([data-kapat])", f), async () => {
      try { await api("takvim_kaydet", { id: x.id, ...formVeri(f) }); p.remove(); toast("Kaydedildi."); yonlendir(); } catch (er) { hata(er); }
    });
  };
}
window.takvimForm = takvimForm;

// ---------- Yakın Tarihli İşler (keşif, kesin süre ve duruşma dışı işler) ----------
async function islerEkrani() {
  if (!benMi(...TAKVIM_ROL)) return git("");
  hatirlatmaGoruldu("isler");
  sayfa("Yaklaşan İşler", `
    <div id="liste">${bos("⏳", "Yükleniyor…")}</div>`);
  try {
    const b = bugun(), yarin = gunEkle(b, 1);
    // Yalnızca en yakın 2 gün (bugün ve yarın); diğer günler gösterilmez
    const { kayitlar } = await api("takvim_liste", { bas: b, bit: yarin });
    const isler = kayitlar.filter((x) => !durusmaMi(x) && x.durum === "bekliyor");
    takvimKayitlar = isler;
    if (!isler.length) { $("#liste").innerHTML = bos("✅", "Bugün ve yarın son günü olan iş yok."); return; }
    takvimCiz();
    $$("#liste [data-id]").forEach((k) => {
      const x = isler.find((y) => y.id === +k.dataset.id);
      const etk = document.createElement("span");
      etk.className = "etiket " + (x.tarih === b ? "e-acil" : "e-yakin");
      etk.textContent = x.tarih === b ? "Son gün bugün" : "Son gün yarın";
      k.querySelector(".ust-satir").prepend(etk);
      if (x.tarih === b) k.classList.add("son-gun-bugun");
      if (x.tarih === yarin) { k.classList.remove("soluk"); k.classList.add("yakin-vurgu"); }
    });
  } catch (e) { hata(e); }
}


// ---------- Görevler ----------
const atananAd = (t) => t.atanan_id ? kisiAd(t.atanan_id) : "Herkes"; // kişi seçilmemiş iş herkesindir
// Sunucunun yazıdan bulduğu hatırlatma anı: "4 Ocak Pazartesi 09:00"
const hatirlatYazi = (z) => { const d = new Date(z), s = (o) => d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", ...o });
  return `${s({ day: "numeric", month: "long", weekday: "long" })} ${s({ hour: "2-digit", minute: "2-digit" })}`; };
async function gorevlerEkrani(alt) {
  const sekme = alt || "hepsi";
  gorevGoruldu(); hatirlatmaGoruldu("gorevler");
  const sekmeler = [["hepsi", "Tüm büro"], ["bana", "Bana verilen"], ["verdigim", "Verdiğim"], ["yapilan", "Yapılanlar"]];
  sayfa("Görevler", `
    <div class="sekmeler">${sekmeler.map(([k, a]) => `<button class="sekme ${k === sekme ? "secili" : ""}" onclick="git('gorevler${k === "hepsi" ? "" : "-" + k}')">${a}</button>`).join("")}</div>
    <div id="liste">${bos("⏳", "Yükleniyor…")}</div>
    <button class="dugme yuzen" onclick="gorevForm()">${benMi(...GOREV_VEREN) ? "+ İş Ver" : "+ Not Al"}</button>`);
  try {
    const { gorevler } = await api("gorev_liste", sekme === "yapilan" ? { kapsam: "hepsi", yapilanlar: true } : { kapsam: sekme });
    if (!gorevler.length) { $("#liste").innerHTML = bos(sekme === "yapilan" ? "🗂️" : "🎉", sekme === "bana" ? "Açık işiniz yok." : sekme === "hepsi" ? "Büroda açık iş yok." : "Kayıt yok."); return; }
    const b = bugun();
    $("#liste").innerHTML = gorevler.map((t) => {
      const gecti = t.durum === "acik" && t.son_tarih && t.son_tarih < b;
      const kim = sekme === "bana" ? (t.veren_id && t.veren_id !== S.kisi.id ? "Veren: " + kisiAd(t.veren_id) : "Kendi notunuz")
        : sekme === "verdigim" ? "Kime: " + atananAd(t) : `${kisiAd(t.veren_id)} → ${atananAd(t)}`;
      const sure = (t.son_tarih ? ` · Son gün: ${gunAdi(t.son_tarih)}` : "") + (t.durum === "acik" && t.hatirlat_at && !t.hatirlatildi_at ? ` · ⏰ ${hatirlatYazi(t.hatirlat_at)}` : "");
      const bugunSon = t.durum === "acik" && t.son_tarih === b; // son günü bugün: kart kırmızı yanıp söner
      // Resimler listede de küçük olarak doğrudan görünür; belgeler yalnız 📎 sayısıyla (Kurucu Avukat, 2026-12-23)
      const resimler = gorevResimleri(t), belgeSay = (t.ekler || []).length - (resimler.length - (t.resimler || []).length);
      return `<div class="kart gorev${bugunSon ? " son-gun-bugun" : ""}" data-id="${t.id}">
        <button class="isaret ${t.durum === "yapildi" ? "dolu" : ""}" data-isaret="${t.id}" aria-label="Yapıldı">${t.durum === "yapildi" ? "✓" : ""}</button>
        <div class="govde"><div class="ust-satir">${t.oncelik === "acil" ? `<span class="etiket e-acil">ACİL</span>` : ""}${gecti ? `<span class="etiket e-gecikti">Gecikti</span>` : ""}${bugunSon ? `<span class="etiket e-acil">Son gün bugün</span>` : ""}<span class="baslik">${h(t.baslik)}</span>${belgeSay > 0 ? `<span class="gr-sayi">📎 ${belgeSay}</span>` : ""}</div>
        <div class="alt"><span class="gorev-kim">${h(kim)}</span>${h(sure)}${t.durum === "yapildi" && t.yapildi_at ? " · Yapıldı " + h(zamanYaz(t.yapildi_at)) : ""}</div>
        ${resimler.length ? `<div class="gorev-liste-resim">${resimler.slice(0, 4).map((y) => `<img data-lr="${h(y)}" alt="Fotoğraf">`).join("")}${resimler.length > 4 ? `<span>+${resimler.length - 4}</span>` : ""}</div>` : ""}</div></div>`;
    }).join("");
    for (const img of $$("[data-lr]")) dosyaAdresi(img.dataset.lr).then((a) => { img.src = a; }).catch(() => img.remove());
    $$("[data-id]").forEach((k) => k.onclick = (e) => {
      const t = gorevler.find((x) => x.id === +k.dataset.id);
      if (e.target.closest("[data-isaret]")) return gorevIsaretle(t, sekme);
      gorevDetay(t, sekme);
    });
  } catch (e) { hata(e); }
}
async function gorevIsaretle(t, sekme) {
  if (t.durum === "yapildi") {
    try { await api("gorev_yapildi", { id: t.id, geri: true }); toast("Geri alındı."); gorevlerEkrani(sekme); } catch (e) { hata(e); }
    return;
  }
  const p = pencere(`<form id="f"><h2>✅ ${h(t.baslik)}</h2>
    <label class="alan"><span>Kısa not (isteğe bağlı)</span><textarea name="not" placeholder="Örn. Dilekçe UYAP'tan gönderildi."></textarea></label>
    <div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme yesil">Yapıldı</button></div></form>`);
  $("#f", p).onsubmit = async (e) => {
    e.preventDefault();
    try { await api("gorev_yapildi", { id: t.id, not: e.target.not.value }); p.remove(); toast("Yapıldı olarak işaretlendi."); gorevlerEkrani(sekme); } catch (er) { hata(er); }
  };
}
const resimEkMi = (x) => x?.tur === "dosya" && resimDosyasiMi(x.ad || x.yol);
const gorevResimleri = (t) => [...(t.resimler || []), ...(t.ekler || []).filter(resimEkMi).map((x) => x.yol)];
function gorevDetay(t, sekme) {
  const satir = (a, d) => d ? `<dt>${a}</dt><dd>${h(d)}</dd>` : "";
  // Belge olarak eklenmiş resimler de fotoğraflarla birlikte doğrudan görünür; PDF vb. belgeler satır olarak kalır
  const tumResimler = gorevResimleri(t);
  const p = pencere(`<div class="detay"><h2>${t.oncelik === "acil" ? `<span class="etiket e-acil">ACİL</span> ` : ""}${h(t.baslik)}</h2>
    <dl>${satir("Açıklama", t.aciklama)}${satir("Veren", kisiAd(t.veren_id))}${satir("Kime", atananAd(t))}${satir("Son gün", t.son_tarih ? trTarih(t.son_tarih) : "")}${satir("Hatırlatma", t.hatirlat_at ? `⏰ ${hatirlatYazi(t.hatirlat_at)}${t.hatirlatildi_at ? " (hatırlatıldı)" : ""}` : "")}
    ${satir("Verildi", zamanYaz(t.created_at))}${t.durum === "yapildi" ? satir("Yapıldı", zamanYaz(t.yapildi_at)) + satir("Not", t.yapildi_not) : ""}</dl>
    ${tumResimler.length ? `<div class="gorev-resimler buyuk">${tumResimler.map((y) => `<div class="gr-kutu"><img data-gr="${h(y)}" alt="Fotoğraf"></div>`).join("")}</div>` : ""}
    ${(t.ekler || []).map((x, i) => resimEkMi(x) ? "" : x.tur === "dosya"
      ? `<div class="gorev-ek-satir tiklanir" data-gdosya="${i}"><span class="gorev-ek-ik">📄</span><span class="gorev-ek-ad">${h(x.ad || "Belge")}</span><span class="gorev-ek-git">Aç</span><button type="button" class="gorev-ek-git ek-kaydet" data-gindir="${i}">📥 Kaydet</button></div>`
      : x.tur === "kisi"
      ? `<div class="gorev-ek-satir"><span class="gorev-ek-ik">👤</span><span class="gorev-ek-ad">${h(x.ad)}<small>${h(x.tel)}</small></span>
          <a class="gorev-ek-git" href="tel:${h(String(x.tel).replace(/[^\d+]/g, ""))}">Ara</a><a class="gorev-ek-git" href="https://wa.me/${telWa(x.tel)}" target="_blank" rel="noopener">WhatsApp</a></div>`
      : `<a class="sb-konum gorev-konum" href="https://www.google.com/maps/search/?api=1&query=${x.enlem},${x.boylam}" target="_blank" rel="noopener">${haritaHtml(x.enlem, x.boylam)}
          <span class="sb-konum-alt"><b>📍 Konum</b><small>Haritada açmak için dokunun</small></span></a>`).join("")}
    <div class="dugmeler">
      ${t.durum === "acik" ? `<button class="dugme yesil" id="yap">Yapıldı</button>` : `<button class="dugme ikincil" id="yap">Geri al</button>`}
      ${t.veren_id === S.kisi.id || benMi("kurucu") ? `<button class="dugme tehlike" id="sil">Sil</button>` : ""}
    </div></div>`);
  for (const img of $$("[data-gr]", p)) dosyaAdresi(img.dataset.gr).then((a) => { img.src = a; img.onclick = () => resimGoster(a, fotoAdi(img.dataset.gr)); }).catch(() => {});
  $$("[data-gindir]", p).forEach((b) => b.onclick = (e) => { e.stopPropagation(); const x = t.ekler[+b.dataset.gindir]; yoldanKaydet(x.yol, x.ad || "belge"); });
  $$("[data-gdosya]", p).forEach((b) => b.onclick = () => { const x = t.ekler[+b.dataset.gdosya]; dosyaAc(x.yol, x.ad || "Belge"); });
  $("#yap", p).onclick = () => { p.remove(); gorevIsaretle(t, sekme); };
  $("#sil", p) && ($("#sil", p).onclick = async () => {
    p.remove();
    if (!(await onayla("Bu iş silinsin mi?", "Sil"))) return;
    try { await api("gorev_sil", { id: t.id }); toast("Silindi."); gorevlerEkrani(sekme); } catch (e) { hata(e); }
  });
}
function gorevForm() {
  const veren = benMi(...GOREV_VEREN), b = bugun();
  const p = pencere(`<form id="f"><h2>${veren ? "İş Ver" : "Kendime Not"}</h2>
    ${veren ? `<label class="alan"><span>Kime</span><select name="atanan_id" required><option value="herkes" selected>Herkes</option>${kisiSecenekleri(null)}</select></label>` : `<input type="hidden" name="atanan_id" value="${S.kisi.id}">`}
    <!-- Ekler ve gün: WhatsApp gibi ataş simgesi, yalnız Acil ve küçük takvim (Kurucu Avukat, 2027-01-02) -->
    <label class="alan gorev-is"><span>İş</span><textarea name="is" rows="4" placeholder="Örn. 2026/45 E. dosyasından tensip zaptını al. Pazartesi hatırlat."></textarea>
      <button type="button" class="gorev-atas" id="atas" aria-label="Ekle" aria-expanded="false"><svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m21.4 11-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.9-2.8l8.5-8.5"/></svg></button></label>
    <div class="alan gorev-ekler">
      <div class="gorev-ek-izgara" id="ek-menu" hidden>${GOREV_EK.map(([k, ad, renk, ik]) => `<button type="button" class="sb-ek-tus" data-gek="${k}"><span class="sb-ek-ik" style="color:${renk}">${ik}</span><span>${ad}</span></button>`).join("")}</div>
      <div class="gorev-resimler" id="onizle"></div>
      <div id="ek-liste"></div>
      <input type="file" id="kamera-dosya" accept="image/*" capture="environment" hidden>
      <input type="file" id="galeri-dosya" accept="image/*" multiple hidden>
      <input type="file" id="belge-dosya" multiple hidden></div>
    <div class="alan"><input type="hidden" name="son_tarih" value="">
      <div class="secenekler gorev-gun"><label><input type="checkbox" name="oncelik" value="acil"><span>🔴 Acil</span></label>
        <label class="gun-sec"><span id="gun-yazi">📅 Gün seç</span><input type="date" id="gun-sec" min="${b}" aria-label="Takvimden gün seç"></label></div>
      <p class="alt gun-not" id="gun-not" hidden><span></span> <button type="button" id="gun-duzelt">Düzelt</button></p></div>
    <div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme" id="gonder">${veren ? "Gönder" : "Kaydet"}</button></div></form>`);
  const f = $("#f", p);
  const ekMenu = (ac) => { $("#ek-menu", f).hidden = !ac; $("#atas", f).setAttribute("aria-expanded", ac); };
  $("#atas", f).onclick = (e) => { e.preventDefault(); ekMenu($("#ek-menu", f).hidden); };
  // Takvimden gün: herhangi bir gün seçilebilir; seçilen gün sabah 09:00'da sunucu herkese hatırlatır (Kurucu Avukat, 2027-01-02)
  const takvim = $("#gun-sec", f);
  const gunKoy = (g) => {
    f.son_tarih.value = takvim.value = g;
    takvim.parentElement.classList.toggle("secili", !!g);
    $("#gun-yazi", f).textContent = "📅 " + (g ? gunAdi(g) : "Gün seç");
    $("#gun-not", f).hidden = !g;
    $("#gun-not span", f).textContent = g > b ? "⏰ Sabah 09:00'da hatırlatılacak." : "Son gün bugün.";
  };
  // Düzelt: takvim yeniden açılır; gün değiştirilir ya da takvimin kendi Temizle/Sıfırla tuşuyla silinir
  $("#gun-duzelt", f).onclick = () => { try { takvim.showPicker(); } catch { takvim.focus(); takvim.click(); } };
  takvim.onclick = () => { try { takvim.showPicker?.(); } catch { /* telefon takvimi kendisi açar */ } };
  takvim.onchange = () => { if (takvim.value && takvim.value < b) { toast("Geçmiş bir gün seçilemez."); takvim.value = ""; } gunKoy(takvim.value); };
  // Fotoğraflar: kamera ya da galeri, en çok 6; gönderirken yüklenir
  const secilen = [];
  const onizle = () => {
    $("#onizle", f).innerHTML = secilen.map((d, i) => `<div class="gr-kutu"><img src="${d.url}" alt=""><button type="button" data-cikar="${i}" aria-label="Kaldır">×</button></div>`).join("");
    $$("[data-cikar]", f).forEach((b) => b.onclick = () => { URL.revokeObjectURL(secilen[+b.dataset.cikar].url); secilen.splice(+b.dataset.cikar, 1); onizle(); });
  };
  const ekle = (e) => {
    for (const d of e.target.files) {
      if (!d.type.startsWith("image/")) continue;
      if (secilen.length >= 6) { toast("En çok 6 fotoğraf eklenebilir."); break; }
      secilen.push({ dosya: d, url: URL.createObjectURL(d) });
    }
    e.target.value = ""; onizle();
  };
  // Belge, kişi ve konum ekleri (WhatsApp ataç menüsü gibi)
  const ekler = [];
  const ekCiz = () => {
    $("#ek-liste", f).innerHTML = ekler.map((x, i) => `<div class="gorev-ek-satir"><span class="gorev-ek-ik">${x.tur === "dosya" ? "📄" : x.tur === "kisi" ? "👤" : "📍"}</span>
      <span class="gorev-ek-ad">${h(x.tur === "dosya" ? x.dosya.name : x.tur === "kisi" ? `${x.ad} · ${x.tel}` : `Konum${x.hassasiyet ? ` (±${Math.round(x.hassasiyet)} m)` : ""}`)}</span>
      <button type="button" data-ek-cikar="${i}" aria-label="Kaldır">×</button></div>`).join("");
    $$("[data-ek-cikar]", f).forEach((b) => b.onclick = () => { ekler.splice(+b.dataset.ekCikar, 1); ekCiz(); });
  };
  const ekSiniri = () => { if (ekler.length >= 10) { toast("En çok 10 ek eklenebilir."); return false; } return true; };
  $("#belge-dosya", f).onchange = (e) => {
    for (const d of e.target.files) {
      if (!ekSiniri()) break;
      if (d.size > 20 * 1024 * 1024) { toast(`${d.name} 20 MB'tan büyük.`, true); continue; }
      // Belge diye seçilen resim fotoğraflara gider: görevde doğrudan görünür (Kurucu Avukat, 2026-12-23)
      if (resimDosyasiMi(d.name, d.type) && secilen.length < 6) { secilen.push({ dosya: d, url: URL.createObjectURL(d) }); continue; }
      ekler.push({ tur: "dosya", dosya: d });
    }
    e.target.value = ""; ekCiz(); onizle();
  };
  $$("[data-gek]", f).forEach((b) => b.onclick = () => (ekMenu(false), {
    galeri: () => $("#galeri-dosya", f).click(),
    kamera: () => $("#kamera-dosya", f).click(),
    belge: () => belgeSec($("#belge-dosya", f)),
    kisi: () => ekSiniri() && kisiGonder(async (ad, tel) => { ekler.push({ tur: "kisi", ad, tel }); ekCiz(); }, "👤 Kişi ekle", "Ekle"),
    konum: () => ekSiniri() && konumGonder(async (k) => { ekler.push({ tur: "konum", ...k }); ekCiz(); }, "Mevcut konumu ekle"),
  })[b.dataset.gek]());
  $("#kamera-dosya", f).onchange = ekle; $("#galeri-dosya", f).onchange = ekle;
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (!String(f.is.value).trim() && !secilen.length && !ekler.length) { toast("İşi yazın ya da bir şey ekleyin."); f.is.focus(); return; }
    const v = formVeri(f);
    // Acil ve gün seçilmediyse son gün bugündür ("Bugün" tuşu yerine Acil — Kurucu Avukat, 2026-12-23)
    if (v.oncelik === "acil" && !v.son_tarih) v.son_tarih = b;
    // Tek kutu: ilk satır işin başlığı olur (listede görünen), metnin tamamı da açıklamada kalır
    const metin = String(v.is || "").trim(); delete v.is;
    const ilk = metin.split("\n")[0].trim();
    v.baslik = ilk.length > 120 ? ilk.slice(0, 117).trimEnd() + "…" : ilk;
    v.aciklama = metin === v.baslik ? "" : metin;
    await mesgul($("#gonder", f), async () => {
      try {
        v.resimler = [];
        for (const s of secilen) v.resimler.push(await fotoYukleBuyuk(s.dosya));
        v.ekler = [];
        for (const x of ekler) {
          if (x.tur === "dosya") { const { yol } = await yukle(x.dosya); v.ekler.push({ tur: "dosya", yol, ad: x.dosya.name }); }
          else if (x.tur === "kisi") v.ekler.push({ tur: "kisi", ad: x.ad, tel: x.tel });
          else v.ekler.push({ tur: "konum", enlem: x.enlem, boylam: x.boylam, hassasiyet: x.hassasiyet });
        }
        const s = await api("gorev_ekle", v); p.remove();
        toast((+v.atanan_id === S.kisi.id ? "Kaydedildi." : "İş gönderildi, bildirim gitti.")
          + (s?.hatirlat_at ? ` ⏰ ${hatirlatYazi(s.hatirlat_at)} hatırlatılacak.` : s?.gun_yok ? " Hatırlatma kurulmadı: hangi gün olduğunu da yazın (örn. pazartesi)." : "")); gorevlerEkrani(+v.atanan_id === S.kisi.id ? "" : "verdigim"); } catch (er) { hata(er); }
    });
  };
}
window.gorevForm = gorevForm;

// ---------- Duyurular ----------
async function duyurularEkrani() {
  sayfa("Duyurular", `<div id="liste">${bos("⏳", "Yükleniyor…")}</div>
    ${benMi(...DUYURU_YAZAN) ? `<button class="dugme yuzen" onclick="duyuruForm()">+ Duyuru</button>` : ""}`);
  try {
    const { duyurular } = await api("duyuru_liste");
    if (!duyurular.length) { $("#liste").innerHTML = bos("📢", "Henüz duyuru yok."); return; }
    $("#liste").innerHTML = duyurular.map((d) => `<div class="kart" data-id="${d.id}" style="cursor:default">
      <div class="ust-satir">${d.gordum ? "" : `<span class="etiket e-acil">Yeni</span>`}<span class="baslik">${h(d.baslik)}</span></div>
      <div class="alt">${h(kisiAd(d.yazan_id))} · ${h(zamanYaz(d.created_at))}</div>
      ${d.metin ? `<p style="white-space:pre-wrap;margin:8px 0 0">${h(d.metin)}</p>` : ""}
      ${d.yol ? `<p style="margin:8px 0 0"><a href="#" data-dosya="${h(d.yol)}">📎 ${h(d.dosya_adi || "Ek dosya")}</a> <button type="button" class="ek-kaydet-kucuk" data-kaydet-yol="${h(d.yol)}" data-kaydet-ad="${h(d.dosya_adi || "ek-dosya")}">📥 Kaydet</button></p>` : ""}
      ${d.yazan_id === S.kisi.id || benMi("kurucu") ? `<div class="dugmeler"><button class="dugme ikincil" data-gorenler="${d.id}">👁 Kimler gördü</button><button class="dugme tehlike" data-sil="${d.id}">Sil</button></div>` : ""}
    </div>`).join("");
    for (const d of duyurular.filter((d) => !d.gordum)) api("duyuru_gor", { id: d.id }).catch(() => {});
    $$("[data-dosya]").forEach((a) => a.onclick = (e) => { e.preventDefault(); dosyaAc(a.dataset.dosya, a.textContent.replace("📎", "").trim()); });
    $$("[data-kaydet-yol]").forEach((b) => b.onclick = () => yoldanKaydet(b.dataset.kaydetYol, b.dataset.kaydetAd));
    $$("[data-gorenler]").forEach((b) => b.onclick = async () => {
      try {
        const { gorenler } = await api("duyuru_gorenler", { id: +b.dataset.gorenler });
        const goren = new Set(gorenler.map((g) => g.kisi_id));
        pencere(`<h2>Kimler gördü</h2>${S.kisiler.map((k) => `<div class="kart" style="cursor:default">${goren.has(k.id) ? "✅" : "⏳"} ${h(k.ad)} <span class="alt">· ${goren.has(k.id) ? h(zamanYaz(gorenler.find((g) => g.kisi_id === k.id).at)) : "henüz görmedi"}</span></div>`).join("")}
          <button class="dugme tam ikincil" data-kapat>Kapat</button>`);
      } catch (e) { hata(e); }
    });
    $$("[data-sil]").forEach((b) => b.onclick = async () => {
      if (!(await onayla("Duyuru silinsin mi?", "Sil"))) return;
      try { await api("duyuru_sil", { id: +b.dataset.sil }); duyurularEkrani(); } catch (e) { hata(e); }
    });
  } catch (e) { hata(e); }
}
function duyuruForm() {
  const p = pencere(`<form id="f"><h2>Yeni duyuru</h2>
    <label class="alan"><span>Başlık</span><input name="baslik" required placeholder="Örn. Cuma günü büro toplantısı"></label>
    <label class="alan"><span>Metin</span><textarea name="metin"></textarea></label>
    <label class="alan"><span>Ek dosya (isteğe bağlı)</span><input type="file" name="dosya"></label>
    <div class="bilgi">Duyuru bütün ekibe bildirim olarak gider.</div>
    <div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme">Yayımla</button></div></form>`);
  const f = $("#f", p);
  f.onsubmit = async (e) => {
    e.preventDefault();
    await mesgul($("button:not([data-kapat])", f), async () => {
      try {
        const dosya = f.dosya.files[0];
        const ek = dosya ? { ...(await yukle(dosya)), dosya_adi: dosya.name } : {};
        await api("duyuru_ekle", { baslik: f.baslik.value, metin: f.metin.value, ...ek });
        p.remove(); toast("Duyuru yayımlandı."); duyurularEkrani();
      } catch (er) { hata(er); }
    });
  };
}
window.duyuruForm = duyuruForm;

// ---------- Ekip sohbeti (WhatsApp düzeninde, büro renklerinde) ----------
// Balonlar, okundu tikleri (✓ gönderildi · ✓✓ gri: bazıları okudu · ✓✓ altın: herkes okudu), yanıtlama (kaydır ya da basılı tut),
// düzenleme (15 dk), silme, mesaj bilgisi, okunmamış ayracı, aşağı in düğmesi, fotoğraf/belge/kamera, sesli mesaj, tam ekran fotoğraf.
const SB = { ile: null, mesajlar: [], okuma: new Map(), alintilar: new Map(), yildizlar: new Set(), yanit: null, duzen: null, geriAl: null, ayrac: null, imza: "", dahaVar: false, bekleyen: [], saklanan: new Map(), ekDeneme: new Map(), secim: null };
// Birebir yazışma: SB.ile doluysa bütün sohbet işlemleri o kişiyle özel yazışmada yapılır
const sapi = (eylem, veri = {}) => api(eylem, SB.ile ? { ...veri, ile: SB.ile } : veri);
const KISI_RENK = ["#b5651d", "#2f5d9a", "#18806e", "#6a4c9c", "#a8322a", "#3f6f1f", "#9c4f7a", "#2b7a8c", "#8a6a2e", "#55606e"];
const kisiRengi = (id) => KISI_RENK[(Number(id) || 0) % KISI_RENK.length];
const saatYaz = (iso) => new Date(iso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
const sureYaz = (sn) => `${Math.floor(sn / 60)}:${String(Math.floor(sn % 60)).padStart(2, "0")}`;
const silindiMi = (x) => x.tur === "metin" && !x.metin;
const mesajOzet = (x) => !x ? "" : silindiMi(x) ? "🚫 Bu mesaj silindi" : x.tur === "resim" ? "📷 " + (x.metin || "Fotoğraf") : x.tur === "ses" ? "🎤 Sesli mesaj" + (x.veri?.sure ? ` (${sureYaz(x.veri.sure)})` : "") : x.tur === "dosya" ? "📄 " + (x.dosya_adi || "Belge")
  : x.tur === "konum" ? "📍 Konum" : x.tur === "kisi" ? "👤 " + x.metin : x.tur === "anket" ? "📊 " + x.metin : x.tur === "etkinlik" ? "📅 " + x.metin : x.metin;
// WhatsApp ataç menüsü: [anahtar, ad, renk, simge]
const EK_SVG = (yol) => `<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor">${yol}</svg>`;
const EK_MENU = [
  ["galeri", "Galeri", "#007bfc", EK_SVG('<path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zM8.5 8a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM5 18l3.5-4.5 2.5 3 3.5-4.5L19 18z"/>')],
  ["kamera", "Kamera", "#ff2e74", EK_SVG('<path d="M9 3 7.2 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-2.2a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z"/>')],
  ["konum", "Konum", "#1daa61", EK_SVG('<path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/>')],
  ["kisi", "Kişi", "#009de2", EK_SVG('<circle cx="12" cy="8" r="4.2"/><path d="M3.5 21a8.5 8.5 0 0 1 17 0z"/>')],
  ["belge", "Belge", "#7f66ff", EK_SVG('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm-1 7V3.5L18.5 9zM8 13h8v1.6H8zm0 3.4h5.5V18H8z"/>')],
  ["anket", "Anket", "#ffb938", EK_SVG('<rect x="3" y="4.5" width="14" height="3.4" rx="1.7"/><rect x="3" y="10.3" width="18" height="3.4" rx="1.7"/><rect x="3" y="16.1" width="10" height="3.4" rx="1.7"/>')],
  ["etkinlik", "Etkinlik", "#ff2e74", EK_SVG('<path d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2zM5 9v11h14V9zm2 2h4v4H7z"/>')],
];
// Görev formundaki ekleme menüsü: sohbetteki ataç menüsünün iş vermeye uygun olanları
const GOREV_EK = EK_MENU.filter(([k]) => ["galeri", "kamera", "belge", "kisi", "konum"].includes(k));
const SB_IKON = {
  ek: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/></svg>',
  kamera: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  mikrofon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4M8 22h8"/></svg>',
  gonder: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M3.4 20.4 21.5 12 3.4 3.6 3.4 10l12.6 2-12.6 2z"/></svg>',
  dur: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  ara: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.5-4.5"/></svg>',
  belge: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
};

// Ekip rehberi (fotoğraflı) 30 dk bu telefonda tutulur: yazışma listesi ve başlıklarda fotoğraf görünsün
let rehberOnbellek = null;
async function rehberAl(yenile = false) {
  if (!yenile && rehberOnbellek && Date.now() - rehberOnbellek.at < 30 * 60000) return rehberOnbellek.kisiler;
  const { kisiler } = await api("rehber");
  rehberOnbellek = { at: Date.now(), kisiler };
  return kisiler;
}
const rehberKisi = (id) => rehberOnbellek?.kisiler.find((k) => k.id === id) ?? S.kisiler.find((k) => k.id === id);
// Çiftçi logolu özel mesaj tuşunun simgesi (uygulama simgesi)
const OZEL_LOGO = '<img class="ozel-logo" src="icons/ozel-logo.png" alt="">';
// Grup sohbetinin üstünde: size özel yazılmış okunmamış mesaj varsa kim yazdıysa onun şeridi (dokununca özel yazışma açılır)
let ozelZamanlayici = null;
async function ozelUyariGuncelle() {
  const k = $("#sb-ozel-uyari");
  if (!k) { clearInterval(ozelZamanlayici); ozelZamanlayici = null; return; }
  const { ozel } = await api("sohbet_ozet");
  if (!k.isConnected) return;
  const yeni = ozel.filter((o) => o.okunmamis > 0 && S.kisiler.some((x) => x.id === o.kisi_id));
  const html = yeni.map((o) => `<a class="sb-ozel-serit yanar" href="#sohbet-${o.kisi_id}">${OZEL_LOGO}<span><b>${h(kisiAd(o.kisi_id))}</b>${o.okunmamis > 1 ? ` (${o.okunmamis})` : ""}</span><em>Aç ›</em></a>`).join("");
  if (k.dataset.imza !== html) { k.innerHTML = html; k.dataset.imza = html; k.hidden = !html; }
}
// Sohbet listesi, WhatsApp'taki gibi: en üstte büro grubu, altında kişiler (sabit sırayla).
// Satıra dokununca yazışma, resme dokununca kişi bilgisi (WhatsApp · Ara) açılır (Kurucu Avukat, 2027-01-02)
// Büronun WhatsApp grubu: davet bağlantısı açık kodda değil, sunucuda durur; bir kez Kurucu Avukat yapıştırır
let waGrup = "";
const waGrupAl = async () => { waGrup = (await api("wa_grup")).adres || ""; };
function waGrupAc(e) {
  if (waGrup) { // Android'de bireysel WhatsApp'ta açılır; iPhone'da bağlantı WhatsApp'a kendisi geçer
    if (!/Android/i.test(navigator.userAgent)) return;
    e.preventDefault();
    location.href = `intent://${waGrup.replace("https://", "")}#Intent;scheme=https;package=com.whatsapp;S.browser_fallback_url=${encodeURIComponent(waGrup)};end`;
    return;
  }
  e.preventDefault();
  if (!benMi("kurucu")) return toast("WhatsApp grubu henüz eklenmedi. Bağlantıyı büro yöneticisi ekler.", true);
  const p = pencere(`<h2>WhatsApp Grubu</h2>
    <p class="alt" style="margin:0 0 12px">Bir kez yapmanız yeterli, sonra bu tuş herkeste grubu açar.<br><br>WhatsApp'ta büro grubunu açın › üstteki grup adına dokunun › <b>Bağlantıyla davet et</b> › <b>Bağlantıyı kopyala</b>. Sonra buraya yapıştırın.</p>
    <label class="alan">Grup bağlantısı<input id="wa-grup-adres" type="url" inputmode="url" autocomplete="off" placeholder="https://chat.whatsapp.com/…"></label>
    <div class="dugmeler" style="margin-top:12px"><button class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme" id="wa-grup-kaydet">Kaydet</button></div>`);
  $("#wa-grup-kaydet", p).onclick = async () => {
    try { waGrup = (await api("wa_grup", { adres: $("#wa-grup-adres", p).value.trim() })).adres; p.remove(); toast("Grup eklendi. Tuşa basınca açılır."); await sohbetListeYenile(); } catch (x) { hata(x); }
  };
}
async function sohbetListesi() {
  sayfa("Sohbetler", `<div class="sl" id="sb-liste">${bos("⏳", "Yükleniyor…")}</div>`);
  sohbetListeYenile().catch(hata);
  waGrupAl().then(sohbetListeYenile).catch(() => {});
  sohbetZamanlayici = setInterval(() => { if (!document.hidden) sohbetListeYenile().catch(() => {}); }, 5000);
}
async function sohbetListeYenile() {
  const k = $("#sb-liste");
  if (!k) return;
  const [{ grup, ozel, gorulme }] = await Promise.all([api("sohbet_ozet"), rehberAl().catch(() => null)]);
  if (!k.isConnected) return;
  // Mesajların metni listede gösterilmez; okunmamış varsa sayısı yazar. Satır sonundaki telefon doğrudan arar (Kurucu Avukat, 2027-01-02)
  const satir = ({ hedef, resim, ad, yazi, okunmamis = 0, ile, tel = "", cls = "" }) => `<div class="sl-satir ${cls}"><a class="sl-ac" href="#${hedef}"><span class="sl-resim" ${ile ? `data-kisi="${ile}"` : ""}>${resim}</span>
      <span class="sl-orta"><b>${h(ad)}</b>${yazi ? `<small>${h(yazi)}</small>` : ""}</span>${okunmamis ? `<i class="sl-rozet" aria-label="${okunmamis} okunmamış mesaj">${okunmamis > 99 ? "99+" : okunmamis}</i>` : ""}</a>${ile ? (tel ? `<a class="sl-tel sl-wa" href="https://wa.me/${tel}" target="_blank" rel="noopener" aria-label="WhatsApp · ${h(ad)}">${ILETISIM_IKON.wa}</a>` : "")
      : `<a class="sl-tel sl-wa" id="wa-grup" href="${h(waGrup || "#")}" target="_blank" rel="noopener" aria-label="WhatsApp grubu">${ILETISIM_IKON.wa}</a>`}${tel ? `<a class="sl-tel" href="tel:+${tel}" aria-label="Ara · ${h(ad)}">${ILETISIM_IKON.tel}</a>` : ""}</div>`;
  // Sıra sabittir, mesaj yazılınca değişmez: kurucular, avukatlar, stajyer, sekreter. Kişinin kendisi listede yoktur (Kurucu Avukat, 2027-01-02)
  const SIRA = ["kurucu", "avukat", "stajyer", "sekreter", "muhasebe"];
  const kisiler = (rehberOnbellek?.kisiler ?? S.kisiler).filter((p) => p.id !== S.kisi.id)
    .map((p) => ({ p, o: ozel.find((x) => x.kisi_id === p.id) }))
    .sort((a, b) => SIRA.indexOf(a.p.rol) - SIRA.indexOf(b.p.rol) || a.p.id - b.p.id);
  const html = satir({ hedef: "sohbet-grup", cls: "sl-grup", resim: `<span class="sb-grup-avatar">${IKON.sohbet}</span>`, ad: BURO, okunmamis: grup.okunmamis, tel: telUluslararasi(BURO_BILGI.telefonlar[0]) }) // telefon ofisi arar
    + kisiler.map(({ p, o }) => satir({ hedef: `sohbet-${p.id}`, ile: p.id, ad: p.ad, yazi: p.unvan || ROL_AD[p.rol], okunmamis: o?.okunmamis, tel: telUluslararasi(p.telefon),
      resim: cizimAvatar(p, 50) + (gorulme?.[p.id]?.cevrimici ? `<i class="ek-nokta" title="çevrimiçi"></i>` : "") })).join("");
  // Fotoğraf adresleri her istekte yenilendiği için imzaya katılmaz
  const imza = Object.values(cizimler).join() + html.replace(/src="[^"]*"/g, "");
  if (k.dataset.imza === imza) return;
  k.dataset.imza = imza; k.innerHTML = html;
  k.classList.add("sl-az"); // büyük resimli, sık satırlı düzen (Kurucu Avukat, 2027-01-02)
  $("#wa-grup", k).onclick = waGrupAc;
  $$("[data-kisi]", k).forEach((r) => r.onclick = (e) => { e.preventDefault(); e.stopPropagation(); kisiBilgisi(+r.dataset.kisi); });
}
// Özel mesajda "Geri al" (yalnız Kurucu Avukat ve sekreter): mesaj beklemeden gider. Yanlış gittiyse 5 saniye içinde mesaja
// dokununca altında "Geri al" çıkar; karşı taraftan da iz bırakmadan kalkar (Kurucu Avukat, 2027-01-02).
const GERI_AL_MS = 5000, gidenler = new Map(); // mesaj no → gittiği an
async function mesajYolla(v) {
  const r = await api("sohbet_gonder", v);
  if (v.ile && benMi("kurucu", "sekreter")) gidenler.set(r.id, Date.now());
  return r;
}
let geriAlSaat = null;
function geriAlGoster(no) {
  clearTimeout(geriAlSaat);
  SB.geriAl = no; sohbetCiz(true);
  $(".sb-geri-al")?.scrollIntoView({ block: "nearest" });
  geriAlSaat = setTimeout(() => { SB.geriAl = null; sohbetCiz(true); }, 4000);
}
// Dokunulan balon yeni gönderilmiş özel mesajsa (ya da hâlâ gidiyorsa) "Geri al" gösterilir; fotoğraf ve belge o an açılmaz
function geriAlDokun(e) {
  if (SB.secim || !SB.ile || e.target.closest(".sb-geri-al")) return;
  const no = e.target.closest(".sb-balon")?.dataset.mid;
  if (!no || !(SB.bekleyen.some((x) => x.id === no && x.gidis) || Date.now() - (gidenler.get(+no) ?? 0) < GERI_AL_MS)) return;
  e.preventDefault(); e.stopPropagation();
  geriAlGoster(no);
}
async function geriAl(no) {
  clearTimeout(geriAlSaat); SB.geriAl = null;
  const ekranNo = SB.ekranNo, x = [...SB.bekleyen, ...SB.mesajlar].find((m) => String(m.id) === no);
  if (!x) return;
  sohbetCiz(true);
  try {
    const id = x.gidis ? await x.gidis : x.id;
    await api("sohbet_geri_al", { id });
    gidenler.delete(id);
    toast("Mesaj geri alındı.");
    if (SB.ekranNo !== ekranNo) return;
    SB.mesajlar = SB.mesajlar.filter((m) => m.id !== id);
    const m = $("#mesaj"); // yazı kutuya döner, doğru kişiye kopyalanabilir
    if (x.tur === "metin" && m && !m.value.trim() && !SB.duzen) { m.value = x.metin; m.oninput(); }
    sohbetCiz(true); await sohbetYenile();
  } catch (e) { hata(e); }
}
// Yalnız Kurucu Avukat: grubun ya da kendi özel yazışmasının tamamını herkesten kalıcı siler (ekli dosyalar dahil).
// Geri alınamaz olduğu için iki kez sorulur.
async function sohbetiTemizle(karsi) {
  const ne = karsi ? `${karsi.ad} ile özel yazışmanızın tamamı` : `${BURO} grubundaki bütün mesajlar`;
  if (!(await onayla(`${ne} sizden, yazanlardan ve programdan kalıcı olarak silinecek. Fotoğraf, belge ve sesli mesajlar da silinir.`, "Devam et"))) return;
  if (!(await onayla("Bu işlem geri alınamaz. Silinsin mi?", "Evet, tamamen sil"))) return;
  try {
    const { silinen } = await sapi("sohbet_temizle");
    SB.mesajlar = []; SB.bekleyen = []; SB.imza = ""; SB.dahaVar = false; saklananBirak();
    await sohbetYenile();
    toast(`${silinen} mesaj tamamen silindi.`);
  } catch (e) { hata(e); }
}
// Özel mesajların okunduktan sonra kendiliğinden silinmesi: süreyi yalnız Kurucu Avukat seçer (2026-12-30). Silmeyi sunucu yapar.
const OZEL_SIL = [[0, "Kapalı"], [2, "Hemen sonra"], [1, "1 dakika sonra"], [60, "1 saat sonra"]];
const ozelSilYaz = (dk) => (OZEL_SIL.find(([d]) => d === dk) || OZEL_SIL[0])[1].toLocaleLowerCase("tr");
// Her yazışmanın süresi ayrıdır; yalnız kendi yazışmaları için seçer, başkalarının yazışmalarından mesaj silinmez
async function ozelSilPenceresi(ile, bitince = () => {}) {
  let simdi;
  try { simdi = (await api("ozel_sil_ayar", { ile })).dakika; } catch (e) { return hata(e); }
  const p = pencere(`<h2>⏱ Özel mesajların silinmesi</h2>
    <div class="ozel-sil-secim">${OZEL_SIL.map(([d, ad]) => `<label><input type="radio" name="ozelsil" value="${d}" ${d === simdi ? "checked" : ""}><span>${ad}</span></label>`).join("")}</div>
    <div class="dugmeler" style="margin-top:16px"><button class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme" id="ozel-sil-kaydet">Kaydet</button></div>`);
  $("#ozel-sil-kaydet", p).onclick = async () => {
    const dakika = Number($("input[name=ozelsil]:checked", p)?.value ?? simdi);
    if (dakika === simdi) return p.remove();
    // Süre kısalırsa daha önce okunmuş olanlar da hemen silinebilir: ayrıca sorulur
    const sira = (d) => OZEL_SIL.findIndex(([x]) => x === d); // kısadan uzuna
    if (dakika && simdi && sira(dakika) < sira(simdi) && !(await onayla("Süreyi kısaltınca, yeni süresi dolmuş okunmuş mesajlar birkaç dakika içinde silinir. Devam edilsin mi?", "Evet, kısalt"))) return;
    try { await api("ozel_sil_ayar", { ile, dakika }); p.remove(); toast(dakika ? `${kisiAd(ile)}: mesajlar okunduktan ${ozelSilYaz(dakika)} silinecek.` : `${kisiAd(ile)}: otomatik silme kapatıldı.`); bitince(); } catch (e) { hata(e); }
  };
}
// Birebir yazışmada başlığa dokununca: kişinin resmi, telefonu, e-postası, WhatsApp ve Ara
async function kisiBilgisi(id) {
  try {
    const x = (await rehberAl()).find((k) => k.id === id);
    if (!x) return;
    pencere(`<div class="uyeler-tek iki-satir"><div class="uyeler-ust"><button class="geri uyeler-geri" data-kapat aria-label="Geri"><span class="geri-ok">‹</span><span>Geri</span></button><h2>Kişi bilgisi</h2></div>
      <div class="ekip-liste">${ekipSatirlari([x], { mesaj: false })}</div></div>`);
  } catch (e) { hata(e); }
}
// Yarım kalan mesaj (taslak): yazışmadan çıkınca silinmez, geri dönünce kutuda durur; yalnız bu telefonda tutulur
const taslakAnahtar = (ile) => `ca_taslak_${S.kisi.id}_${ile || "grup"}`;
const taslakAl = (ile) => depo.al(taslakAnahtar(ile)) || "";
// Son görülme / çevrimiçi: sunucu yalnız Kurucu Avukata gönderir, diğerlerinde bu bilgi hiç yoktur
const gorulmeYaz = (g) => { if (!g) return ""; if (g.cevrimici) return "çevrimiçi"; const gun = yerelGun(new Date(g.at)), ad = gunAdi(gun); return `son görülme ${ad === "Bugün" ? "bugün" : ad === "Dün" ? "dün" : trTarih(gun)} ${saatYaz(g.at)}`; };
// #sohbet → sohbet listesi · #sohbet-grup → ekip grubu (herkes görür) · #sohbet-<kişi no> → o kişiyle birebir (özel) yazışma
async function sohbetEkrani(alt) {
  if (!alt) return sohbetListesi();
  const ile = alt === "grup" ? null : Number(alt);
  if (ile) { const no = SB.ekranNo; await rehberAl().catch(() => null); if (SB.ekranNo !== no) return; }
  const karsi = ile ? rehberKisi(ile) : null;
  if (ile && (!karsi || ile === S.kisi.id || !S.kisiler.some((k) => k.id === ile))) return git("sohbet");
  SB.ile = ile; SB.ekranNo = (SB.ekranNo || 0) + 1; // her yazışma açılışı yeni numara: eski istek cevapları tanınıp atılır
  // Yazışma değişince telefondaki önceki mesajlar bırakılır: grubun mesajları özel yazışmada (ya da tersi) görünmesin
  Object.assign(SB, { mesajlar: [], okuma: new Map(), alintilar: new Map(), yildizlar: new Set(), yanit: null, duzen: null, geriAl: null, ayrac: null, imza: "", dahaVar: false, bekleyen: [] });
  // WhatsApp grup başlığı gibi: grup simgesi, "Ekip Sohbeti", altında üyeler ya da "… yazıyor…"
  // Birebir yazışmada: kişinin resmi ve adı, altında unvanı ya da "yazıyor…"
  const grupAvatar = karsi ? `<span class="sb-kisi-avatar" id="sb-kisi-avatar">${cizimAvatar(karsi, 40)}</span>` : `<span class="sb-grup-avatar">${IKON.sohbet}</span>`;
  SB.uyeler = karsi ? (karsi.unvan || ROL_AD[karsi.rol]) : S.kisiler.map((k) => hitap(k.ad).replace(/^Av\.\s*/, "")).join(", ");
  sayfa(`<span class="sb-baslik" id="sb-baslik">${grupAvatar}<span><b>${karsi ? h(karsi.ad.replace(/^(Stj\.\s*)?Av\.\s*/, "")) : BURO}</b><small id="sb-alt">${h(SB.uyeler)}</small></span></span>`,
    `<div class="sb-duvar" id="sohbet"><div class="sohbet-yukleniyor">${bos("⏳", "Yükleniyor…")}</div></div>
    <button class="sb-asagi" id="sb-asagi" hidden aria-label="En alta in">⌄<span class="rozet" id="sb-yeni" hidden></span></button>
    <div class="sb-yazma"><div class="sb-ic">
      <div class="sb-yanit-on" id="sb-yanit-on" hidden></div>
      <div class="sb-kayit" id="sb-kayit" hidden></div>
      <div class="sb-satir" id="sb-satir">
        <div class="sb-kutu">
          <textarea id="mesaj" rows="1" placeholder="Mesaj"></textarea>
          <button class="sb-simge" id="ek" aria-label="Belge veya fotoğraf ekle">${SB_IKON.ek}</button>
          <button class="sb-simge" id="kamera" aria-label="Fotoğraf çek">${SB_IKON.kamera}</button>
        </div>
        <button class="sb-ana-tus" id="sb-tus" aria-label="Sesli mesaj">${SB_IKON.mikrofon}</button>
      </div>
      <div class="sb-ek-panel" id="sb-ek-panel" hidden><span class="sb-ek-tutamak"></span><div class="sb-ek-izgara">
        ${EK_MENU.map(([k, ad, renk, ik]) => `<button class="sb-ek-tus" data-ek="${k}"><span class="sb-ek-ik" style="color:${renk}">${ik}</span><span>${ad}</span></button>`).join("")}
      </div></div>
      <input type="file" id="dosya" hidden><input type="file" id="galeri-dosya" accept="image/*" multiple hidden><input type="file" id="kamera-dosya" accept="image/*" capture="environment" hidden>
    </div></div>${karsi ? "" : `<div class="sb-ozel-uyari" id="sb-ozel-uyari" hidden></div>`}`, { geri: "sohbet", sag: `<button class="sb-ust-tus" id="sb-menu" aria-label="Menü">⋮</button>` });
  document.body.classList.add("sohbet-acik");
  if (karsi) document.body.classList.add("sohbet-ozel");
  else {
    // Grupta yazışırken özel mesaj gelirse başlığın altında şerit çıkar
    const u = $("#sb-ozel-uyari"), ust = $(".ust");
    const yerlestir = () => {
      if (!u?.isConnected || !ust) return;
      u.style.top = Math.round(ust.getBoundingClientRect().bottom) + "px";
      document.body.style.setProperty("--sb-ust", ust.offsetHeight + "px");
    };
    yerlestir(); window.onresize = yerlestir;
    clearInterval(ozelZamanlayici);
    ozelUyariGuncelle().catch(() => {});
    ozelZamanlayici = setInterval(() => { if (!document.hidden) ozelUyariGuncelle().catch(() => {}); }, 8000);
  }
  const bilgi = karsi ? () => kisiBilgisi(karsi.id) : sohbetUyeleri;
  $("#sb-baslik").onclick = bilgi;
  $("#sb-menu").onclick = () => {
    const p = pencere(`<div class="sb-menu">
      <button data-m="yildiz">⭐ Yıldızlı mesajlar</button>
      <button data-m="grup">${karsi ? "👤 Kişi bilgisi" : "👥 Grup bilgisi"}</button>
      <button data-m="yazi">🔠 Yazı boyutu</button>
      ${benMi("kurucu") ? `<button data-m="sec">☑️ Mesaj seç ve sil</button>` : ""}
      ${karsi && benMi("kurucu") ? `<button data-m="ozelsil">⏱ Okununca silinme süresi</button>` : ""}
      ${benMi("kurucu") ? `<button data-m="temizle" class="tehlike-yazi">🗑️ ${karsi ? "Bu yazışmanın tamamını sil" : "Gruptaki tüm mesajları sil"}</button>` : ""}</div>`);
    $$("[data-m]", p).forEach((d) => d.onclick = () => { p.remove(); ({ yildiz: yildizliMesajlar, grup: bilgi, yazi: yaziBoyuPenceresi, sec: () => secimBaslat(), ozelsil: () => ozelSilPenceresi(karsi.id, () => sohbetYenile()), temizle: () => sohbetiTemizle(karsi) })[d.dataset.m](); });
  };
  const m = $("#mesaj"), tus = $("#sb-tus");
  const tusGuncelle = () => { const dolu = !!m.value.trim() || !!SB.duzen; tus.innerHTML = dolu ? SB_IKON.gonder : SB_IKON.mikrofon; tus.setAttribute("aria-label", dolu ? "Gönder" : "Sesli mesaj"); };
  let sonYazma = 0;
  m.oninput = () => {
    m.style.height = "auto"; m.style.height = Math.min(m.scrollHeight, 140) + "px"; tusGuncelle();
    if (!SB.duzen) depo.yaz(taslakAnahtar(ile), m.value.trim() ? m.value : null);
    // "yazıyor…": en çok 3 sn'de bir sunucuya haber verilir
    if (m.value.trim() && Date.now() - sonYazma > 3000) { sonYazma = Date.now(); sapi("sohbet_yaziyor").catch(() => {}); }
  };
  m.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(pointer:fine)").matches) { e.preventDefault(); tus.click(); } if (e.key === "Escape") yanitBirak(); };
  tus.onclick = async () => {
    if (!m.value.trim() && !SB.duzen) return sesKaydi();
    const metin = m.value.trim();
    if (!metin) return;
    m.value = ""; m.oninput();
    if (SB.duzen) {
      const id = SB.duzen; yanitBirak();
      try { await sapi("sohbet_duzenle", { id, metin }); await sohbetYenile(); } catch (e) { m.value = metin; m.oninput(); hata(e); }
      return;
    }
    const yanit_id = SB.yanit?.id; yanitBirak();
    // Hemen ekranda göster (saat simgesiyle), sunucu onaylayınca tik gelir
    const gecici = { id: "g" + Date.now(), kisi_id: S.kisi.id, metin, tur: "metin", created_at: new Date().toISOString(), yanit_id, bekliyor: true };
    const ekranNo = SB.ekranNo, giden = mesajYolla({ metin, yanit_id, ile });
    if (ile && benMi("kurucu", "sekreter")) { gecici.gidis = giden.then((r) => r.id); gecici.gidis.catch(() => {}); }
    SB.bekleyen.push(gecici); sohbetCiz(true);
    // Gitmeyen mesaj kutuya döner; ekran değiştiyse taslak olarak durur
    const kutuyaKoy = () => { if (m.isConnected) { if (!m.value.trim()) { m.value = metin; m.oninput(); } } else if (!taslakAl(ile)) depo.yaz(taslakAnahtar(ile), metin); };
    // ile burada sabittir: beklerken başka yazışmaya geçilse de mesaj yazıldığı kişiye gider
    try { const { id } = await giden; if (SB.geriAl === gecici.id) SB.geriAl = String(id); } catch (e) { kutuyaKoy(); hata(e); }
    SB.bekleyen = SB.bekleyen.filter((x) => x !== gecici);
    if (SB.ekranNo === ekranNo) { sohbetCiz(true); await sohbetYenile(false, true); }
  };
  // Ataç: WhatsApp'taki gibi alttan açılan menü (Galeri, Kamera, Konum, Kişi, Belge, Anket, Etkinlik)
  const panel = $("#sb-ek-panel");
  const panelKapat = () => { if (panel.hidden) return; panel.hidden = true; $("#ek").classList.remove("acik"); document.body.classList.remove("ek-acik"); };
  $("#ek").onclick = (e) => {
    e.stopPropagation();
    if (!panel.hidden) return panelKapat();
    const altta = enAltta();
    panel.hidden = false; $("#ek").classList.add("acik"); document.body.classList.add("ek-acik"); m.blur();
    if (altta) altaIn(true);
  };
  $("#sohbet").addEventListener("pointerdown", panelKapat);
  $("#sohbet").addEventListener("click", geriAlDokun, true);
  m.addEventListener("focus", panelKapat);
  if (matchMedia("(pointer:coarse)").matches) {
    m.addEventListener("focus", () => document.body.classList.add("sb-yaziliyor"));
    m.addEventListener("blur", () => document.body.classList.remove("sb-yaziliyor"));
  }
  $$("[data-ek]", panel).forEach((b) => b.onclick = () => {
    panelKapat();
    ({ galeri: () => $("#galeri-dosya").click(), kamera: () => $("#kamera-dosya").click(), belge: () => belgeSec($("#dosya")),
      konum: konumGonder, kisi: kisiGonder, anket: anketForm, etkinlik: etkinlikForm })[b.dataset.ek]();
  });
  $("#kamera").onclick = () => $("#kamera-dosya").click();
  const dosyaGonder = async (e) => {
    const dosyalar = [...e.target.files]; e.target.value = "";
    if (!dosyalar.length) return;
    if (dosyalar.every((d) => d.type.startsWith("image/"))) return fotoOnizle(dosyalar);
    let yanit_id = SB.yanit?.id;
    yanitBirak();
    toast(dosyalar.length > 1 ? `${dosyalar.length} dosya gönderiliyor…` : "Gönderiliyor…");
    try {
      for (const d of dosyalar) {
        const { yol } = d.type.startsWith("image/") ? { yol: await fotoYukleBuyuk(d) } : await yukle(d);
        await mesajYolla({ tur: d.type.startsWith("image/") ? "resim" : "dosya", yol, dosya_adi: d.name, yanit_id, ile }); // yüklenirken ekran değişse de seçilen yazışmaya gider
        yanit_id = null;
      }
      await sohbetYenile(false, true);
    } catch (er) { hata(er); }
  };
  $("#dosya").onchange = dosyaGonder; $("#galeri-dosya").onchange = dosyaGonder; $("#kamera-dosya").onchange = dosyaGonder;
  $("#sb-asagi").onclick = () => { altaIn(true); };
  window.onscroll = () => { const alt = enAltta(); $("#sb-asagi") && ($("#sb-asagi").hidden = alt); if (alt) { $("#sb-yeni") && ($("#sb-yeni").hidden = true); okunduIsaretle(); } };
  Object.assign(SB, { mesajlar: [], okuma: new Map(), alintilar: new Map(), yildizlar: new Set(), oylar: new Map(), tepkiler: new Map(), yanit: null, duzen: null, geriAl: null, ayrac: null, imza: "", bekleyen: [] });
  const taslak = taslakAl(ile), acilisNo = SB.ekranNo;
  if (taslak) { sonYazma = Date.now(); m.value = taslak; m.oninput(); }
  await sohbetYenile(true);
  if (SB.ekranNo !== acilisNo) return; // yüklenirken başka ekrana geçildi
  clearInterval(sohbetZamanlayici);
  sohbetZamanlayici = setInterval(() => { if (!document.hidden) sohbetYenile(); }, 3000);
}
const enAltta = () => window.innerHeight + window.scrollY >= document.body.scrollHeight - 120;
const altaIn = (yumusak = false) => window.scrollTo({ top: document.body.scrollHeight, behavior: yumusak ? "smooth" : "auto" });
async function okunduIsaretle() {
  const son = SB.mesajlar.at(-1)?.id, ile = SB.ile, ekranNo = SB.ekranNo;
  if (!son || (SB.okuma.get(S.kisi.id) ?? 0) >= son || document.hidden) return;
  if (!ile || SB.ozelSil !== 2) { SB.okuma.set(S.kisi.id, son); sapi("sohbet_okundu", { son_id: son }).catch(() => {}); return; }
  // Okununca hemen silinme açık: sunucu mesajı okundu anında herkesten siler. Okuyan bitirebilsin diye mesaj, yazışmadan
  // çıkana kadar yalnız bu ekranda (bellekte) kalır; fotoğraf, ses ve belge silinmeden önce belleğe alınır.
  if (SB.isaretleniyor === ekranNo) return;
  SB.isaretleniyor = ekranNo;
  try {
    const gelen = SB.mesajlar.filter((x) => x.kisi_id === ile && !SB.saklanan.has(x.id) && Date.parse(x.created_at) >= Date.parse(SB.ozelSilBas || 0));
    const ekli = gelen.filter((x) => x.yol);
    await Promise.all(ekli.map((x) => ekiSakla(x.yol)));
    if (SB.ekranNo !== ekranNo) return; // ek inmeden çıkıldı: okunmamış kalır, silinmez
    for (const x of gelen) SB.saklanan.set(x.id, x);
    const { silinen = [] } = await api("sohbet_okundu", { ile, son_id: son, sakla: true });
    if (SB.ekranNo !== ekranNo) return;
    SB.okuma.set(S.kisi.id, son);
    for (const x of gelen) if (!silinen.includes(x.id)) SB.saklanan.delete(x.id);
    if (ekli.length) sohbetCiz(true);
  } catch { /* bağlantı yoksa 3 saniye sonraki yenilemede yeniden denenir */ }
  finally { if (SB.isaretleniyor === ekranNo) SB.isaretleniyor = null; }
}
// Silinecek ek telefonda belleğe alınır (en çok 3 deneme; dosya hiç açılamıyorsa mesaj yine de okunmuş sayılır)
async function ekiSakla(yol) {
  const deneme = SB.ekDeneme.get(yol) || 0;
  if (adresOnbellek.get(yol)?.sakli || deneme >= 3) return;
  SB.ekDeneme.set(yol, deneme + 1);
  const blob = await dosyaBlob(await dosyaAdresi(yol));
  adresOnbellek.set(yol, { adres: URL.createObjectURL(blob), son: Infinity, sakli: true, blob });
}
function saklananBirak() {
  SB.saklanan = new Map(); SB.ekDeneme = new Map();
  for (const [yol, o] of adresOnbellek) if (o.sakli) { URL.revokeObjectURL(o.adres); adresOnbellek.delete(yol); }
}
// ---------- Toplu silme (yalnız Kurucu Avukat): mesajlar seçilir, tek tuşla herkesten silinir ----------
function secimBaslat(id) {
  secimBitir();
  SB.secim = new Set(id ? [id] : []);
  SB.secimDur = new AbortController();
  document.body.classList.add("sb-secim");
  const ust = document.createElement("div"), alt = document.createElement("div");
  ust.className = "sb-secim-ust"; alt.className = "sb-secim-alt";
  ust.innerHTML = `<button id="secim-kapat">✕ Vazgeç</button><b id="secim-say"></b><button id="secim-tumu"></button>`;
  alt.innerHTML = `<button id="secim-sil"></button>`;
  document.body.append(ust, alt);
  const ayar = { capture: true, signal: SB.secimDur.signal }, k = $("#sohbet");
  k.addEventListener("click", (e) => {
    if (e.target.closest("#sb-eski")) return;
    e.preventDefault(); e.stopPropagation();
    const no = +e.target.closest(".sb-balon")?.dataset.mid;
    if (!no) return;
    if (!SB.secim.delete(no)) SB.secim.add(no);
    secimCiz();
  }, ayar);
  k.addEventListener("pointerdown", (e) => e.stopPropagation(), ayar);
  k.addEventListener("contextmenu", (e) => { e.preventDefault(); e.stopPropagation(); }, ayar);
  $("#secim-kapat").onclick = secimBitir;
  $("#secim-tumu").onclick = () => { SB.secim = new Set(SB.secim.size === SB.mesajlar.length ? [] : SB.mesajlar.map((x) => x.id)); secimCiz(); };
  $("#secim-sil").onclick = secimSil;
  secimCiz();
}
function secimBitir() {
  SB.secimDur?.abort(); SB.secimDur = null; SB.secim = null;
  document.body.classList.remove("sb-secim");
  $$(".sb-secim-ust, .sb-secim-alt").forEach((e) => e.remove());
  $$(".sb-balon.secili").forEach((b) => b.classList.remove("secili"));
}
function secimCiz() {
  if (!SB.secim) return;
  const var_ = new Set(SB.mesajlar.map((x) => x.id));
  for (const id of SB.secim) if (!var_.has(id)) SB.secim.delete(id);
  $$(".sb-balon").forEach((b) => b.classList.toggle("secili", SB.secim.has(+b.dataset.mid)));
  const n = SB.secim.size;
  $("#secim-say").textContent = n ? `${n} seçildi` : "Mesaj seçin";
  $("#secim-tumu").textContent = n && n === SB.mesajlar.length ? "Hiçbiri" : "Tümü";
  $("#secim-sil").textContent = n ? `🗑️ ${n} mesajı herkesten sil` : "Silinecek mesajlara dokunun";
  $("#secim-sil").disabled = !n;
}
async function secimSil() {
  const idler = [...SB.secim], ekranNo = SB.ekranNo;
  if (!idler.length || !(await onayla(`Seçilen ${idler.length} mesaj sizden, yazanlardan ve programdan iz bırakmadan silinsin mi? Geri alınamaz.`, "Tamamen sil"))) return;
  const tus = $("#secim-sil"); if (tus) { tus.disabled = true; tus.textContent = "Siliniyor…"; }
  try {
    for (let i = 0; i < idler.length; i += 200) await api("sohbet_toplu_sil", { idler: idler.slice(i, i + 200) });
    toast(`${idler.length} mesaj tamamen silindi.`);
    if (SB.ekranNo !== ekranNo) return;
    const giden = new Set(idler);
    for (const id of idler) SB.saklanan.delete(id);
    SB.mesajlar = SB.mesajlar.filter((m) => !giden.has(m.id)); SB.imza = "";
    secimBitir(); sohbetCiz(true); await sohbetYenile();
  } catch (e) { secimCiz(); hata(e); }
}
// Mesaj bu ekranın yazışmasına mı ait? Özel ekranda yalnız iki kişinin özel mesajları, grupta yalnız grup mesajları.
// (Yazışma değişirken yolda kalan eski cevap ekrana karışmasın diye ikinci güvenlik; Kurucu Avukat, 2026-12-23)
const kanalda = (m) => SB.ile
  ? !!m.alici_id && ((m.kisi_id === S.kisi.id && m.alici_id === SB.ile) || (m.kisi_id === SB.ile && m.alici_id === S.kisi.id))
  : !m.alici_id;
async function sohbetYenile(ilk = false, kendim = false) {
  try {
    const kanal = SB.ile, ekranNo = SB.ekranNo;
    const r = await sapi("sohbet_liste", {});
    // Cevap gelene kadar başka yazışmaya geçildiyse (grup ↔ özel) bu cevap atılır
    if (!$("#sohbet") || SB.ile !== kanal || SB.ekranNo !== ekranNo) return;
    r.mesajlar = r.mesajlar.filter(kanalda);
    const once = SB.mesajlar.at(-1)?.id ?? 0;
    // Son 60 mesaj sunucudan gelir (düzenleme/silme de böylece görünür); daha eski yüklenmişler korunur
    const enEski = r.mesajlar[0]?.id ?? Infinity;
    // Kurucu Avukat yazışmayı tamamen sildiyse telefondaki eski mesajlar da ekrandan kalkar
    // 60'tan az geldiyse yazışmanın tamamı budur: otomatik silinenler de ekrandan kalkar
    SB.ozelSil = r.ozel_sil || 0;
    SB.mesajlar = r.bos ? [] : r.mesajlar.length < 60 ? r.mesajlar : [...SB.mesajlar.filter((x) => x.id < enEski && kanalda(x)), ...r.mesajlar];
    SB.ozelSilBas = r.ozel_sil_bas;
    // Okununca silinmiş ama henüz bu ekranda okunmakta olan mesajlar yerinde durur
    if (SB.saklanan.size) { const var_ = new Set(SB.mesajlar.map((x) => x.id)); SB.mesajlar = [...SB.mesajlar, ...[...SB.saklanan.values()].filter((x) => !var_.has(x.id))].sort((a, b) => a.id - b.id); }
    if (r.bos) SB.dahaVar = false;
    if (ilk) SB.dahaVar = r.mesajlar.length >= 60;
    const benimSon = ilk ? (r.okuma.find((o) => o.kisi_id === S.kisi.id)?.son_id ?? 0) : null;
    SB.okuma = new Map(r.okuma.map((o) => [o.kisi_id, o.son_id]));
    SB.bildirimler = r.bildirimler || {};
    // Başlıkta "… yazıyor…" (son 6 sn içinde yazan, kendim hariç)
    const yazanlar = r.okuma.filter((o) => o.kisi_id !== S.kisi.id && o.yaziyor_at && Date.now() - Date.parse(o.yaziyor_at) < 6500).map((o) => hitap(kisiAd(o.kisi_id)).replace(/^Av\.\s*/, ""));
    const alt = $("#sb-alt");
    if (alt) { alt.textContent = yazanlar.length ? `${yazanlar.join(", ")} yazıyor…` : gorulmeYaz(r.gorulme) || SB.uyeler; alt.classList.toggle("yaziyor", !!yazanlar.length); }
    for (const a of r.alintilar || []) SB.alintilar.set(a.id, a);
    oyGuncelle(r.mesajlar, r.oylar);
    tepkiGuncelle(r.mesajlar, r.tepkiler);
    yildizGuncelle(r.mesajlar, r.yildizlar);
    if (ilk) SB.ayrac = SB.mesajlar.find((x) => x.id > benimSon && x.kisi_id !== S.kisi.id)?.id ?? null;
    const altta = enAltta();
    if (!sohbetCiz()) return;
    const yeni = SB.mesajlar.filter((x) => x.id > once && x.kisi_id !== S.kisi.id).length;
    if (ilk) {
      const a = SB.ayrac && $(`[data-mid="${SB.ayrac}"]`);
      if (a) a.previousElementSibling?.scrollIntoView({ block: "start" }); else altaIn();
    } else if (altta || kendim) altaIn(true);
    else if (yeni) { const r2 = $("#sb-yeni"); r2.hidden = false; r2.textContent = String((+r2.textContent || 0) + yeni); }
    if (enAltta()) okunduIsaretle();
  } catch (e) { if (ilk) hata(e); }
}
// Özel yazışmada karşı tarafın henüz okumadığı kendi mesajım mı? 
const okunmadiMi = (x) => !!SB.ile && x.kisi_id === S.kisi.id && !x.bekliyor && !silindiMi(x) && (SB.okuma.get(SB.ile) ?? 0) < x.id;
// En son okunmamış mesajım için bildirim hiç gidemediyse altında uyarı (Dürt kaldırıldı: Kurucu Avukat, 2026-12-30)
function gitmediHtml() {
  const x = SB.mesajlar.filter(okunmadiMi).at(-1), b = x && SB.bildirimler?.[x.id];
  if (!b || b.giden || b.ulasti_at || Date.now() - new Date(x.created_at) < 2 * 60000) return { html: "" };
  return { id: x.id, html: `<div class="sb-gitmedi">⚠️ Telefonunda bildirimler kapalı, bildirim gitmedi</div>` };
}
const metinHtml = (t) => h(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\n/g, "<br>");
// Değişiklik yoksa yeniden çizmez (kaydırma ve ses oynatma bozulmasın)
function sohbetCiz(zorla = false) {
  const k = $("#sohbet");
  if (!k) return false;
  const gitmedi = gitmediHtml();
  const imza = JSON.stringify([gitmedi.html, SB.ozelSil, SB.bildirimler, [...(SB.tepkiler || [])], SB.mesajlar.map((x) => [x.id, x.metin, x.tur, x.duzenlendi_at]), [...SB.okuma], SB.bekleyen.length, [...SB.yildizlar], [...(SB.oylar || [])]]);
  if (!zorla && imza === SB.imza) return false;
  SB.imza = imza;
  const liste = [...SB.mesajlar, ...SB.bekleyen];
  const kilit = SB.ile ? "" : `<div class="sb-bilgi">🔒 Bu sohbet yalnızca büro çalışanlarına açıktır.</div>`; // özelde yazmaz (Kurucu Avukat, 2027-01-02)
  if (!liste.length) { k.innerHTML = `${kilit}${bos("💬", "İlk mesajı siz yazın.")}`; return true; }
  const digerleri = SB.ile ? S.kisiler.filter((p) => p.id === SB.ile) : S.kisiler.filter((p) => p.id !== S.kisi.id);
  let gun = "", onceki = null, html = SB.dahaVar ? `<button class="sb-eski" id="sb-eski">Önceki mesajları yükle</button>` : kilit;
  for (const x of liste) {
    const g = yerelGun(new Date(x.created_at));
    if (g !== gun) { gun = g; onceki = null; html += `<div class="sohbet-gun">${gunAdi(g) === "Bugün" || gunAdi(g) === "Dün" ? gunAdi(g) : trTarih(g)}</div>`; }
    if (x.id === SB.ayrac) html += `<div class="sb-ayrac">Okunmamış mesajlar</div>`;
    const benim = x.kisi_id === S.kisi.id, sil = silindiMi(x);
    const grupBasi = !onceki || onceki.kisi_id !== x.kisi_id || (new Date(x.created_at) - new Date(onceki.created_at)) > 10 * 60000;
    onceki = x;
    let ic;
    if (sil) ic = `<span class="sb-silindi">🚫 Bu mesaj silindi</span>`;
    else if (x.tur === "resim") ic = `<img class="sb-resim" data-resim="${h(x.yol)}" alt="Fotoğraf">${x.metin ? `<span class="sb-metin sb-foto-yazi">${metinHtml(x.metin)}</span>` : ""}`;
    else if (x.tur === "ses") ic = sesHtml(x.yol, x.veri?.sure);
    else if (x.tur === "dosya") ic = `<a href="#" class="sb-belge" data-dosya="${h(x.yol)}"><span class="sb-belge-ik">${SB_IKON.belge}</span><span><b>${h(x.dosya_adi || "Belge")}</b><small>${h((x.dosya_adi || "").split(".").pop().toUpperCase() || "Belge")} · açmak için dokunun</small></span></a>${SB.ile ? "" : `<button type="button" class="sb-kaydet-kucuk" data-sb-kaydet="${x.id}">📥 Telefona kaydet</button>`}`; // özel mesajlar telefona kaydedilemez (Kurucu Avukat, 2026-12-30)
    else if (["konum", "kisi", "anket", "etkinlik"].includes(x.tur) && x.veri) ic = ozelMesajHtml(x);
    else ic = `<span class="sb-metin">${metinHtml(x.metin)}</span>`;
    const al = x.yanit_id && !sil ? (SB.mesajlar.find((y) => y.id === x.yanit_id) || SB.alintilar.get(x.yanit_id)) : null;
    const alinti = al ? `<div class="sb-alinti" data-git="${al.id}" style="--kr:${kisiRengi(al.kisi_id)}"><b>${al.kisi_id === S.kisi.id ? "Siz" : h(kisiAd(al.kisi_id))}</b><span>${h(mesajOzet(al)).slice(0, 120)}</span></div>` : "";
    // Okundu: diğer herkesin okuduğu son mesaj bu mesaja eşit ya da sonraysa
    let tik = "";
    if (benim && !sil) {
      if (x.bekliyor) tik = `<span class="sb-tik">🕓</span>`;
      else { const okuyan = digerleri.filter((p) => (SB.okuma.get(p.id) ?? 0) >= x.id).length;
        tik = `<span class="sb-tik ${okuyan && okuyan === digerleri.length ? "okundu" : ""}">${okuyan || (SB.ile && SB.bildirimler?.[x.id]?.ulasti_at) ? "✓✓" : "✓"}</span>`; } // özelde gri ✓✓: telefonuna iletildi, renkli ✓✓: okudu
    }
    const tepki = sil ? "" : tepkiHtml(x.id);
    html += `<div class="sb-balon ${benim ? "benim" : ""} ${grupBasi ? "kuyruk" : ""} ${x.tur === "resim" && !sil ? "resimli" : ""} ${x.veri && x.tur !== "ses" && !sil ? "ozel sb-" + x.tur : ""} ${tepki ? "tepkili" : ""}" data-mid="${x.id}">
      ${!benim && grupBasi && !SB.ile ? `<div class="sb-kim" style="color:${kisiRengi(x.kisi_id)}">${h(kisiAd(x.kisi_id))}</div>` : ""}${alinti}${ic}
      <span class="sb-zaman">${SB.yildizlar.has(x.id) ? "⭐ " : ""}${x.duzenlendi_at && !sil ? "düzenlendi · " : ""}${saatYaz(x.created_at)}${tik}</span>${tepki}<span class="sb-sec-daire">✓</span></div>`;
    if (String(x.id) === SB.geriAl) html += `<button type="button" class="sb-geri-al" data-geri="${x.id}">↩ Geri al</button>`;
    if (x.id === gitmedi.id) html += gitmedi.html;
  }
  k.innerHTML = html;
  for (const img of $$("[data-resim]", k)) dosyaAdresi(img.dataset.resim).then((a) => { img.src = a; img.onclick = (e) => { e.stopPropagation(); resimGoster(a, fotoAdi(img.dataset.resim), !SB.ile); }; }).catch(() => {});
  sesBagla(k);
  $$("[data-tepki]", k).forEach((b) => b.onclick = (e) => { e.stopPropagation(); tepkileriGoster(+b.dataset.tepki); });
  $$("[data-dosya]", k).forEach((a) => a.onclick = (e) => { e.preventDefault(); (SB.ile ? ozelDosyaAc : dosyaAc)(a.dataset.dosya, $("b", a)?.textContent); });
  $$("[data-sb-kaydet]", k).forEach((b) => b.onclick = (e) => { e.stopPropagation(); const x = SB.mesajlar.find((m) => String(m.id) === b.dataset.sbKaydet); if (x) mesajKaydet(x); });
  ozelMesajBagla(k);
  $$("[data-geri]", k).forEach((b) => b.onclick = () => geriAl(b.dataset.geri));
  $$("[data-git]", k).forEach((a) => a.onclick = (e) => { e.stopPropagation(); const hedef = $(`[data-mid="${a.dataset.git}"]`, k); if (hedef) { hedef.scrollIntoView({ block: "center", behavior: "smooth" }); hedef.classList.add("parla"); setTimeout(() => hedef.classList.remove("parla"), 1600); } });
  $("#sb-eski") && ($("#sb-eski").onclick = async () => {
    try { const ekranNo = SB.ekranNo; let { mesajlar, yildizlar, oylar, tepkiler } = await sapi("sohbet_liste", { once_id: SB.mesajlar[0].id }); if (SB.ekranNo !== ekranNo) return; mesajlar = mesajlar.filter(kanalda); yildizGuncelle(mesajlar, yildizlar); oyGuncelle(mesajlar, oylar); tepkiGuncelle(mesajlar, tepkiler); SB.dahaVar = mesajlar.length >= 60; const y = document.body.scrollHeight;
      SB.mesajlar = [...mesajlar, ...SB.mesajlar]; sohbetCiz(true); window.scrollTo(0, document.body.scrollHeight - y); } catch (e) { hata(e); }
  });
  $$(".sb-balon:not([data-mid^='g'])", k).forEach(balonEtkilesim);
  secimCiz();
  return true;
}
// Basılı tut / sağ tık: menü · sağa kaydır: yanıtla (WhatsApp gibi)
function balonEtkilesim(b) {
  const x = SB.mesajlar.find((y) => String(y.id) === b.dataset.mid);
  if (!x || silindiMi(x)) return;
  let z, bx = 0, by = 0, kay = false;
  b.onpointerdown = (e) => { bx = e.clientX; by = e.clientY; kay = false; z = setTimeout(() => { navigator.vibrate?.(30); mesajMenusu(x); }, 550); };
  b.onpointermove = (e) => {
    const dx = e.clientX - bx, dy = Math.abs(e.clientY - by);
    if (dy > 12 || Math.abs(dx) > 8) clearTimeout(z);
    if (dx > 8 && dy < 30 && e.pointerType !== "mouse") { kay = true; b.style.transform = `translateX(${Math.min(dx, 70)}px)`; }
  };
  const bitir = (e) => { clearTimeout(z); if (kay) { const dx = e.clientX - bx; b.style.transform = ""; if (dx > 55) { navigator.vibrate?.(20); yanitla(x); } } };
  b.onpointerup = bitir; b.onpointercancel = () => { clearTimeout(z); b.style.transform = ""; };
  b.oncontextmenu = (e) => { e.preventDefault(); clearTimeout(z); mesajMenusu(x); };
}
function mesajMenusu(x) {
  // Okununca herkesten silinmiş, yalnız bu ekranda duran mesaj: yıldız, tepki, silme gibi işlemler artık geçersiz
  if (SB.saklanan.has(x.id)) {
    const p = pencere(`<p class="alt" style="margin:0 0 12px">⏱ Bu mesaj okunduğu için herkesten silindi. Yazışmadan çıkınca bu ekrandan da kalkar.</p>
      <div class="sb-menu">${x.tur === "metin" ? `<button data-is="kopya">📋 Kopyala</button>` : ""}<button data-kapat>Kapat</button></div>`);
    $$("[data-is]", p).forEach((d) => d.onclick = async () => {
      p.remove();
      try { await navigator.clipboard.writeText(x.metin); toast("Kopyalandı."); } catch { toast("Kopyalanamadı.", true); }
    });
    return;
  }
  const benim = x.kisi_id === S.kisi.id;
  const duzenlenir = benim && x.tur === "metin" && Date.now() - new Date(x.created_at) < 15 * 60000;
  const tepkim = SB.tepkiler?.get(x.id)?.find((t) => t[0] === S.kisi.id)?.[1];
  const tepkiTus = (e) => `<button data-emoji="${e}" class="${e === tepkim ? "secili" : ""}" aria-label="Tepki ${e}">${e}</button>`;
  const p = pencere(`<div class="sb-tepki-sec">${TEPKILER.slice(0, 6).map(tepkiTus).join("")}<button id="tepki-daha" aria-label="Diğer tepkiler">＋</button></div>
    <div class="sb-tepki-sec" id="tepki-kalan" hidden>${TEPKILER.slice(6).map(tepkiTus).join("")}</div>
    <div class="sb-menu-onizleme">${h(mesajOzet(x)).slice(0, 160)}</div>
    <div class="sb-menu">
      <button data-is="yanit">↩️ Yanıtla</button>
      <button data-is="yildiz">${SB.yildizlar.has(x.id) ? "☆ Yıldızı kaldır" : "⭐ Yıldızla"}</button>
      ${SB.ile && x.yol ? "" : `<button data-is="ilet">↪️ İlet</button>`}
      ${x.yol && !SB.ile ?`<button data-is="kaydet">📥 Telefona kaydet</button>` : ""}
      ${x.tur === "metin" ? `<button data-is="kopya">📋 Kopyala</button>` : ""}
      ${duzenlenir ? `<button data-is="duzen">✏️ Düzenle</button>` : ""}
      ${benim ? `<button data-is="bilgi">ℹ️ Bilgi</button>` : ""}
      ${benMi("kurucu") ? `<button data-is="sec">☑️ Birden fazla seç</button>` : ""}
      ${benMi("kurucu") ? `<button data-is="sil" class="tehlike-yazi">🗑️ Tamamen sil (herkesten)</button>` : benim ? `<button data-is="sil" class="tehlike-yazi">🗑️ Herkesten sil</button>` : ""}
    </div>`);
  $("#tepki-daha", p).onclick = (e) => { $("#tepki-kalan", p).hidden = false; e.currentTarget.remove(); };
  $$("[data-emoji]", p).forEach((b) => b.onclick = () => { p.remove(); tepkiVer(x, b.dataset.emoji); });
  $$("[data-is]", p).forEach((d) => d.onclick = async () => {
    p.remove();
    const is = d.dataset.is;
    if (is === "yanit") yanitla(x);
    else if (is === "kopya") { try { await navigator.clipboard.writeText(x.metin); toast("Kopyalandı."); } catch { toast("Kopyalanamadı.", true); } }
    else if (is === "duzen") { SB.duzen = x.id; SB.yanit = null; yanitCubugu(`✏️ Mesajı düzenle`, x.metin); const m = $("#mesaj"); m.value = x.metin; m.oninput(); m.focus(); }
    else if (is === "bilgi") mesajBilgisi(x);
    else if (is === "yildiz") yildizla(x);
    else if (is === "ilet") mesajIlet(x);
    else if (is === "kaydet") mesajKaydet(x);
    else if (is === "sec") secimBaslat(x.id);
    else if (is === "sil") {
      const kurucu = benMi("kurucu");
      if (!(await onayla(kurucu ? "Bu mesaj sizden, yazan kişiden ve programdan iz bırakmadan silinsin mi? Geri alınamaz." : "Bu mesaj herkesten silinsin mi?", kurucu ? "Tamamen sil" : "Herkesten sil"))) return;
      try {
        await sapi("sohbet_sil", { id: x.id });
        if (kurucu) { SB.mesajlar = SB.mesajlar.filter((m) => m.id !== x.id); SB.imza = ""; }
        await sohbetYenile();
      } catch (e) { hata(e); }
    }
  });
}
function yanitla(x) { SB.yanit = x; SB.duzen = null; yanitCubugu(x.kisi_id === S.kisi.id ? "Siz" : kisiAd(x.kisi_id), mesajOzet(x), kisiRengi(x.kisi_id)); $("#mesaj")?.focus(); }
function yanitCubugu(baslik, metin, renk = "var(--altin)") {
  const c = $("#sb-yanit-on");
  if (!c) return;
  c.hidden = false; c.style.setProperty("--kr", renk);
  c.innerHTML = `<div><b>${h(baslik)}</b><span>${h(metin).slice(0, 140)}</span></div><button aria-label="Vazgeç" id="sb-yanit-kapat">✕</button>`;
  $("#sb-yanit-kapat").onclick = () => { if (SB.duzen) { const m = $("#mesaj"); m.value = ""; m.oninput(); } yanitBirak(); };
}
function yanitBirak() {
  const duzenleniyordu = !!SB.duzen, m = $("#mesaj"), c = $("#sb-yanit-on");
  SB.yanit = null; SB.duzen = null;
  if (c) { c.hidden = true; c.innerHTML = ""; }
  if (duzenleniyordu && m) m.value = taslakAl(SB.ile); // düzenlemeden önce yazılmakta olan mesaj geri gelir
  m?.oninput?.();
}
// ---------- Mesaja emojiyle tepki (WhatsApp gibi): mesajı basılı tutunca üstte çıkar ----------
const TEPKILER = ["👍", "❤️", "😂", "😮", "😢", "🙏", "👏", "✅", "👌", "💪", "🎉", "😊", "🤔", "🌹", "❌", "⚖️"]; // sunucudaki listeyle aynı
function tepkiGuncelle(mesajlar = [], tepkiler = []) {
  SB.tepkiler ??= new Map();
  for (const m of mesajlar) SB.tepkiler.delete(m.id);
  for (const t of tepkiler) SB.tepkiler.set(t.mesaj_id, [...(SB.tepkiler.get(t.mesaj_id) || []), [t.kisi_id, t.emoji]]);
}
function tepkiHtml(id) {
  const t = SB.tepkiler?.get(id);
  return t?.length ? `<button type="button" class="sb-tepki" data-tepki="${id}" aria-label="Tepkiler">${[...new Set(t.map((x) => x[1]))].slice(0, 4).join("")}${t.length > 1 ? ` <b>${t.length}</b>` : ""}</button>` : "";
}
async function tepkiVer(x, emoji) {
  const eski = SB.tepkiler?.get(x.id) || [], geri = eski.some((t) => t[0] === S.kisi.id && t[1] === emoji);
  const digerleri = eski.filter((t) => t[0] !== S.kisi.id), yeni = geri ? digerleri : [...digerleri, [S.kisi.id, emoji]];
  const koy = (l) => { if (l.length) SB.tepkiler.set(x.id, l); else SB.tepkiler.delete(x.id); sohbetCiz(true); };
  koy(yeni);
  try { await sapi("sohbet_tepki", { id: x.id, emoji: geri ? "" : emoji }); } catch (e) { koy(eski); hata(e); }
}
function tepkileriGoster(id) {
  const x = SB.mesajlar.find((m) => m.id === id), t = SB.tepkiler?.get(id) || [];
  if (!x || !t.length) return;
  const p = pencere(`<h2>Tepkiler</h2>${t.map(([kisi, e]) => `<div class="sb-bilgi-satir"><b>${kisi === S.kisi.id ? "Siz" : h(kisiAd(kisi))}</b>${kisi === S.kisi.id ? `<button class="dugme ikincil" id="tepki-geri">Kaldır</button>` : ""}<span style="font-size:24px">${e}</span></div>`).join("")}
    <button class="dugme ikincil tam" style="margin-top:14px" data-kapat>Kapat</button>`);
  const g = $("#tepki-geri", p);
  if (g) g.onclick = () => { p.remove(); tepkiVer(x, t.find((y) => y[0] === S.kisi.id)[1]); };
}
// ---------- Sesli mesaj oynatıcı: oynat/duraklat, ileri-geri sarma, 1x / 1,5x / 2x ----------
// Ses, ekrandaki balondan bağımsız çalar: yeni mesaj gelip ekran yenilense de kesilmez
const SES = { yol: null, a: null, hiz: Number(depo.al("ca_ses_hiz")) || 1 };
const OYNAT = '<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>', DURAKLAT = '<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';
const hizYaz = () => String(SES.hiz).replace(".", ",") + "x";
const sesHtml = (yol, sure) => `<span class="sb-oynat" data-ses="${h(yol)}" data-sure="${Number(sure) || ""}"><button type="button" class="sb-oy-tus" aria-label="Oynat">${OYNAT}</button><span class="sb-oy-orta"><input type="range" min="0" max="1000" value="0" aria-label="Sesin neresi"><small></small></span><button type="button" class="sb-oy-hiz" aria-label="Oynatma hızı">${hizYaz()}</button></span>`;
function sesDurdur() { SES.a?.pause(); SES.a = null; SES.yol = null; }
const sesSure = (k) => Number(k.dataset.sure) || (k.dataset.ses === SES.yol && Number.isFinite(SES.a?.duration) ? SES.a.duration : 0);
function sesCiz() {
  for (const k of $$("[data-ses]")) {
    const a = k.dataset.ses === SES.yol ? SES.a : null, sure = sesSure(k), an = a?.currentTime || 0, caliyor = !!a && !a.paused;
    const tus = $(".sb-oy-tus", k), durum = caliyor ? "1" : "0";
    if (tus.dataset.durum !== durum) { tus.dataset.durum = durum; tus.innerHTML = caliyor ? DURAKLAT : OYNAT; tus.setAttribute("aria-label", caliyor ? "Duraklat" : "Oynat"); }
    $("input", k).value = sure ? Math.min(1000, (an / sure) * 1000) : 0;
    $("small", k).textContent = a && (caliyor || an) ? sureYaz(an) + (sure ? " / " + sureYaz(sure) : "") : sure ? sureYaz(sure) : "Sesli mesaj";
    $(".sb-oy-hiz", k).textContent = hizYaz();
  }
}
async function sesOynat(k) {
  const yol = k.dataset.ses;
  try {
    if (SES.yol === yol && SES.a) { if (SES.a.paused) await SES.a.play(); else SES.a.pause(); return; }
    sesDurdur();
    const a = new Audio(); SES.a = a; SES.yol = yol;
    const adres = yol.startsWith("blob:") ? yol : await dosyaAdresi(yol);
    if (SES.a !== a) return;
    for (const o of ["timeupdate", "play", "pause", "durationchange", "seeked"]) a.addEventListener(o, sesCiz);
    a.addEventListener("ended", () => { a.currentTime = 0; sesCiz(); });
    a.src = adres; a.defaultPlaybackRate = a.playbackRate = SES.hiz;
    await a.play();
  } catch (e) { if (e?.name !== "AbortError") { sesDurdur(); sesCiz(); toast("Ses açılamadı. Tekrar deneyin.", true); } }
}
function sesBagla(kok) {
  for (const k of $$("[data-ses]", kok)) {
    if (!k.dataset.ses.startsWith("blob:")) dosyaAdresi(k.dataset.ses).catch(() => {}); // adres önceden hazır: dokununca hemen çalar
    $(".sb-oy-tus", k).onclick = (e) => { e.stopPropagation(); sesOynat(k); };
    $(".sb-oy-hiz", k).onclick = (e) => { e.stopPropagation(); SES.hiz = SES.hiz === 1 ? 1.5 : SES.hiz === 1.5 ? 2 : 1; depo.yaz("ca_ses_hiz", SES.hiz); if (SES.a) SES.a.defaultPlaybackRate = SES.a.playbackRate = SES.hiz; sesCiz(); };
    const cubuk = $("input", k);
    cubuk.oninput = () => { const sure = sesSure(k); if (k.dataset.ses === SES.yol && SES.a && sure) SES.a.currentTime = (cubuk.value / 1000) * sure; else cubuk.value = 0; };
    // Çubuğu sürüklemek balonu "yanıtla" diye kaydırmasın
    for (const o of ["pointerdown", "pointermove", "pointerup"]) cubuk.addEventListener(o, (e) => e.stopPropagation());
  }
  sesCiz();
}
// ---------- Fotoğraf göndermeden önce önizleme ve açıklama (WhatsApp gibi) ----------
function fotoOnizle(dosyalar) {
  const ile = SB.ile, ekranNo = SB.ekranNo;
  let yanit_id = SB.yanit?.id, secili = 0, gidiyor = false;
  const liste = dosyalar.map((d) => ({ d, adres: URL.createObjectURL(d), yazi: "" }));
  const p = document.createElement("div");
  p.className = "sb-foto-on";
  p.innerHTML = `<div class="fo-ust"><button id="fo-kapat" aria-label="Vazgeç">✕</button><span id="fo-sayi"></span><button id="fo-sil" aria-label="Bu fotoğrafı çıkar">🗑️</button></div>
    <div class="fo-resim"><img id="fo-img" alt="Gönderilecek fotoğraf"></div><div class="fo-kucuk" id="fo-kucuk"></div>
    <div class="fo-alt"><textarea id="fo-yazi" rows="1" maxlength="1000" placeholder="Açıklama ekleyin"></textarea><button class="sb-ana-tus" id="fo-gonder" aria-label="Gönder">${SB_IKON.gonder}</button></div>`;
  const kapat = () => { liste.forEach((x) => URL.revokeObjectURL(x.adres)); p.remove(); };
  const yazi = $("#fo-yazi", p);
  const boy = () => { yazi.style.height = "auto"; yazi.style.height = Math.min(yazi.scrollHeight, 110) + "px"; };
  const ciz = () => {
    secili = Math.min(secili, liste.length - 1);
    $("#fo-img", p).src = liste[secili].adres; yazi.value = liste[secili].yazi; boy();
    $("#fo-sayi", p).textContent = liste.length > 1 ? `${secili + 1} / ${liste.length}` : "";
    $("#fo-sil", p).hidden = liste.length < 2;
    $("#fo-kucuk", p).innerHTML = liste.length > 1 ? liste.map((x, i) => `<button data-i="${i}" class="${i === secili ? "secili" : ""}" aria-label="${i + 1}. fotoğraf"><img src="${x.adres}" alt=""></button>`).join("") : "";
    $$("[data-i]", p).forEach((b) => b.onclick = () => { secili = +b.dataset.i; ciz(); });
  };
  yazi.oninput = () => { liste[secili].yazi = yazi.value; boy(); };
  yazi.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(pointer:fine)").matches) { e.preventDefault(); $("#fo-gonder", p).click(); } };
  $("#fo-kapat", p).onclick = () => { if (!gidiyor) kapat(); };
  $("#fo-sil", p).onclick = () => { if (gidiyor) return; URL.revokeObjectURL(liste.splice(secili, 1)[0].adres); ciz(); };
  $("#fo-gonder", p).onclick = async () => {
    if (gidiyor) return;
    gidiyor = true; p.classList.add("gidiyor");
    const toplam = liste.length;
    try {
      while (liste.length) {
        $("#fo-sayi", p).textContent = toplam > 1 ? `Gönderiliyor… ${toplam - liste.length + 1} / ${toplam}` : "Gönderiliyor…";
        const x = liste[0], yol = await fotoYukleBuyuk(x.d);
        await mesajYolla({ tur: "resim", yol, dosya_adi: x.d.name, metin: x.yazi.trim(), yanit_id, ile });
        yanit_id = null; URL.revokeObjectURL(x.adres); liste.shift();
      }
      kapat();
      if (SB.ekranNo === ekranNo) { yanitBirak(); await sohbetYenile(false, true); }
    } catch (e) { gidiyor = false; p.classList.remove("gidiyor"); if (p.isConnected) ciz(); hata(e); } // gidemeyenler ekranda kalır, tekrar denenir
  };
  document.body.append(p);
  ciz();
}

// ---------- Ataç menüsünün özel mesajları: Konum, Kişi, Anket, Etkinlik (WhatsApp gibi) ----------
const telWa = (t) => { let d = String(t || "").replace(/\D/g, ""); if (d.startsWith("0")) d = "90" + d.slice(1); else if (d.length === 10 && d.startsWith("5")) d = "90" + d; return d; };
const basHarf = (ad) => String(ad || "?").replace(/^(Av\.|Stj\.)\s*/g, "").split(/\s+/).slice(0, 2).map((s) => s[0] || "").join("").toLocaleUpperCase("tr");
function oyGuncelle(mesajlar = [], oylar = []) {
  if (!SB.oylar) SB.oylar = new Map();
  for (const m of mesajlar) if (m.tur === "anket" || m.tur === "etkinlik") SB.oylar.set(m.id, []);
  for (const o of oylar) SB.oylar.get(o.mesaj_id)?.push([o.kisi_id, o.secenek]);
}
// OpenStreetMap'ten 3x3 parça: konum ortada, üstünde iğne
function haritaHtml(enlem, boylam, z = 16) {
  const n = 2 ** z * 256, r = (enlem * Math.PI) / 180;
  const px = ((boylam + 180) / 360) * n, py = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const tx = Math.floor(px / 256), ty = Math.floor(py / 256);
  let p = "";
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++)
    p += `<img src="https://tile.openstreetmap.org/${z}/${tx + dx}/${ty + dy}.png" alt="" loading="lazy" style="left:calc(50% + ${Math.round((tx + dx) * 256 - px)}px);top:calc(50% + ${Math.round((ty + dy) * 256 - py)}px)">`;
  return `<span class="sb-harita">${p}<span class="sb-igne">${EK_MENU[2][3]}</span><small>© OpenStreetMap</small></span>`;
}
function ozelMesajHtml(x) {
  const v = x.veri;
  if (x.tur === "konum") {
    const adres = `https://www.google.com/maps/search/?api=1&query=${v.enlem},${v.boylam}`;
    return `<a class="sb-konum" href="${adres}" target="_blank" rel="noopener">${haritaHtml(v.enlem, v.boylam)}
      <span class="sb-konum-alt"><b>📍 Konum</b><small>${v.hassasiyet ? `±${v.hassasiyet} m · ` : ""}Haritada açmak için dokunun</small></span></a>`;
  }
  if (x.tur === "kisi") {
    const n = telWa(v.tel);
    return `<span class="sb-kisi"><span class="sb-kisi-ust"><span class="sb-kisi-av">${h(basHarf(v.ad))}</span><span><b>${h(v.ad)}</b><small>${h(v.tel)}</small></span></span>
      <span class="sb-kisi-tuslar"><a href="tel:${h(v.tel.replace(/[^\d+]/g, ""))}">Ara</a><a href="https://wa.me/${n}" target="_blank" rel="noopener">Mesaj</a><a href="#" data-vcf="${x.id}">Kaydet</a></span></span>`;
  }
  const oylar = SB.oylar?.get(x.id) || [];
  if (x.tur === "anket") {
    const say = v.secenekler.map((_, i) => oylar.filter((o) => o[1] === i).length);
    const enCok = Math.max(1, ...say), kisiSay = new Set(oylar.map((o) => o[0])).size;
    return `<span class="sb-anket"><span class="sb-anket-soru">${h(x.metin)}</span>
      <small class="sb-anket-ipucu">${v.coklu ? "☑ Bir veya daha fazla seçenek seçin" : "◉ Bir seçenek seçin"}</small>
      ${v.secenekler.map((s, i) => { const benim = oylar.some((o) => o[0] === S.kisi.id && o[1] === i);
        return `<button class="sb-secenek ${benim ? "secili" : ""} ${v.coklu ? "coklu" : ""}" data-oy="${x.id}" data-sec="${i}">
          <span class="sb-isaret"></span><span class="sb-sec-ad">${h(s)}</span><span class="sb-sec-say">${say[i] || ""}</span>
          <span class="sb-cubuk"><i style="width:${(say[i] / enCok) * 100}%"></i></span></button>`; }).join("")}
      <button class="sb-oylari-gor" data-oylar="${x.id}">${kisiSay ? `Oyları görüntüle · ${kisiSay} kişi` : "Henüz oy yok"}</button></span>`;
  }
  // etkinlik
  const katilan = oylar.filter((o) => o[1] === 0).length, gelmeyen = oylar.filter((o) => o[1] === 1).length;
  const benim = oylar.find((o) => o[0] === S.kisi.id)?.[1];
  const d = new Date(v.tarih + "T12:00:00");
  return `<span class="sb-etkinlik"><span class="sb-etk-ust"><span class="sb-etk-takvim"><small>${AYLAR[d.getMonth()].slice(0, 3).toLocaleUpperCase("tr")}</small><b>${d.getDate()}</b></span>
      <span><b>${h(x.metin)}</b><small>${h(gunAdi(v.tarih))}${v.saat ? " · " + h(v.saat) : ""}</small>${v.yer ? `<small>📍 ${h(v.yer)}</small>` : ""}</span></span>
    ${v.aciklama ? `<span class="sb-etk-aciklama">${h(v.aciklama)}</span>` : ""}
    <span class="sb-etk-say" data-oylar="${x.id}">${katilan} katılıyor${gelmeyen ? ` · ${gelmeyen} katılamıyor` : ""}</span>
    <span class="sb-etk-tuslar"><button class="${benim === 0 ? "secili" : ""}" data-oy="${x.id}" data-sec="0">✓ Katılıyorum</button><button class="${benim === 1 ? "secili" : ""}" data-oy="${x.id}" data-sec="1">✕ Katılamıyorum</button></span>
    <a href="#" class="sb-etk-takvime" data-ics="${x.id}">📅 Telefon takvimine ekle</a></span>`;
}
function ozelMesajBagla(k) {
  const bul = (id) => SB.mesajlar.find((m) => m.id === +id);
  $$("[data-oy]", k).forEach((b) => b.onclick = async (e) => {
    e.stopPropagation();
    const id = +b.dataset.oy, sec = +b.dataset.sec;
    navigator.vibrate?.(15);
    try { const { oylar } = await sapi("sohbet_oy", { id, secenek: sec }); SB.oylar.set(id, oylar.map((o) => [o.kisi_id, o.secenek])); sohbetCiz(true); } catch (er) { hata(er); }
  });
  $$("[data-oylar]", k).forEach((b) => b.onclick = (e) => { e.stopPropagation(); oylariGoster(bul(b.dataset.oylar)); });
  $$("[data-vcf]", k).forEach((a) => a.onclick = (e) => {
    e.preventDefault(); kisiyiRehbereKaydet(bul(a.dataset.vcf).veri);
  });
  $$("[data-ics]", k).forEach((a) => a.onclick = (e) => {
    e.preventDefault(); const x = bul(a.dataset.ics), v = x.veri, g = v.tarih.replace(/-/g, "");
    const zaman = v.saat ? `DTSTART:${g}T${v.saat.replace(":", "")}00\r\nDURATION:PT1H` : `DTSTART;VALUE=DATE:${g}`;
    const kac = (s) => String(s || "").replace(/[\\,;]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
    indir(new Blob([`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Buro Asistani//TR\r\nBEGIN:VEVENT\r\nUID:etkinlik-${x.id}@buro\r\nDTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}\r\n${zaman}\r\nSUMMARY:${kac(x.metin)}\r\nLOCATION:${kac(v.yer)}\r\nDESCRIPTION:${kac(v.aciklama)}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`], { type: "text/calendar" }), "etkinlik.ics");
  });
}
function indir(blob, ad) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = ad; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
function oylariGoster(x) {
  if (!x) return;
  const oylar = SB.oylar?.get(x.id) || [];
  const gruplar = x.tur === "anket" ? x.veri.secenekler : ["Katılıyorum", "Katılamıyorum"];
  pencere(`<h2>${x.tur === "anket" ? "📊 Oylar" : "📅 Yanıtlar"}</h2><div class="sb-menu-onizleme">${h(x.metin)}</div>
    ${gruplar.map((s, i) => { const kim = oylar.filter((o) => o[1] === i).map((o) => o[0]);
      return `<div class="gun-baslik">${h(s)} · ${kim.length}</div>${kim.map((id) => `<div class="kart" style="cursor:default">${id === S.kisi.id ? "Siz" : h(kisiAd(id))}</div>`).join("") || `<div class="alt">Kimse yok.</div>`}`; }).join("")}
    <button class="dugme ikincil tam" data-kapat>Kapat</button>`);
}
async function ozelGonder(tur, metin, veri) {
  const yanit_id = SB.yanit?.id, ile = SB.ile, ekranNo = SB.ekranNo;
  if (SB.ekranNo === ekranNo) yanitBirak();
  await mesajYolla({ tur, metin, veri, yanit_id, ile });
  if (SB.ekranNo === ekranNo) await sohbetYenile(false, true);
}
// Belge: Android'de dosya kutusu araya kamera/video seçenekleri koyar. Dosya seçici doğrudan açılır, seçilenler
// kutuya konup aynı yoldan işlenir (Kurucu Avukat, 2027-01-02). iPhone ve bilgisayarda kutunun kendisi açılır.
async function belgeSec(kutu) {
  if (!/Android/i.test(navigator.userAgent)) return kutu.click();
  // Seçici yoksa: tek tür verilince kamera sorulmaz (PDF, Word, Excel, UDF, zip)
  const yedek = () => { kutu.accept = "application/*"; kutu.click(); };
  if (!window.showOpenFilePicker) return yedek();
  try {
    disariCikiyor();
    const secilenler = await window.showOpenFilePicker({ multiple: kutu.multiple });
    const dt = new DataTransfer();
    for (const s of secilenler) dt.items.add(await s.getFile());
    if (!kutu.isConnected || !dt.files.length) return;
    kutu.files = dt.files;
    kutu.dispatchEvent(new Event("change"));
  } catch (er) {
    if (er?.name === "AbortError") return; // vazgeçildi
    if (navigator.userActivation?.isActive) yedek(); else toast("Dosya açılamadı. Bir daha deneyin.", true);
  }
}
// Konum ve kişi seçimi hem sohbette hem görev formunda kullanılır: secince(veri) çağrılır
function konumGonder(secince = (konum) => ozelGonder("konum", "", konum), dugmeYazi = "Mevcut konumu gönder") {
  if (!navigator.geolocation) return toast("Bu telefon konum vermiyor.", true);
  const p = pencere(`<h2>📍 Konum ${dugmeYazi.includes("ekle") ? "ekle" : "gönder"}</h2><div id="konum-on" class="sb-konum-on">${bos("⏳", "Konumunuz alınıyor…")}</div>
    <div class="dugmeler"><button class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme yesil" id="konum-gonder" disabled>${dugmeYazi}</button></div>`);
  let konum = null;
  navigator.geolocation.getCurrentPosition((ps) => {
    konum = { enlem: ps.coords.latitude, boylam: ps.coords.longitude, hassasiyet: ps.coords.accuracy };
    $("#konum-on", p).innerHTML = haritaHtml(konum.enlem, konum.boylam) + `<div class="alt" style="margin-top:6px">Doğruluk: yaklaşık ${Math.round(konum.hassasiyet)} m</div>`;
    $("#konum-gonder", p).disabled = false;
  }, (e) => {
    $("#konum-on", p).innerHTML = bos("⚠️", e.code === 1 ? "Konum izni verilmedi. Telefonun ayarlarından bu uygulamaya (Chrome'a) konum izni verin." : "Konum alınamadı. Telefonun konumu (GPS) açık mı?");
  }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
  $("#konum-gonder", p).onclick = async (e) => { await mesgul(e.target, async () => { try { await secince(konum); p.remove(); } catch (er) { hata(er); } }); };
}
async function kisiGonder(secince = (ad, tel) => ozelGonder("kisi", ad, { ad, tel }), baslik = "👤 Kişi gönder", dugmeYazi = "Gönder") {
  // WhatsApp gibi: doğrudan telefonun rehberi açılır (Kurucu Avukat, 2027-01-02)
  if (navigator.contacts?.select) {
    try {
      disariCikiyor();
      const [c] = await navigator.contacts.select(["name", "tel"], { multiple: false });
      if (!c) return; // vazgeçildi
      const teller = [...new Map((c.tel || []).filter((t) => t?.trim()).map((t) => [t.replace(/\D/g, "").slice(-10), t.trim()])).values()];
      const ad = (c.name?.[0] || teller[0] || "").trim();
      if (!teller.length) return toast("Bu kişinin telefon numarası yok.", true);
      if (teller.length === 1) return await secince(ad, teller[0]);
      // Kişinin birden çok numarası varsa hangisi olduğu sorulur
      const p = pencere(`<h2>👤 ${h(ad)}</h2><div class="alt" style="margin-bottom:8px">Hangi numara?</div>
        ${teller.map((t, i) => `<button class="sb-sonuc" data-no="${i}"><span class="sb-sonuc-ust"><b>${h(t)}</b></span></button>`).join("")}
        <button class="dugme ikincil tam" data-kapat>Vazgeç</button>`);
      $$("[data-no]", p).forEach((b) => b.onclick = async () => { p.remove(); try { await secince(ad, teller[+b.dataset.no]); } catch (er) { hata(er); } });
    } catch (er) { if (er?.name !== "AbortError") hata(er); }
    return;
  }
  // iPhone, web uygulamalarına rehberi açmıyor: orada yalnız ad ve numara yazılır
  const p = pencere(`<form id="f"><h2>${baslik}</h2>
    <div class="alt" style="margin-bottom:10px">Bu telefon uygulamaya rehberi açmıyor. Ad ve numarayı yazın.</div>
    <label class="alan"><span>Ad soyad</span><input name="ad" required maxlength="120" autocomplete="name"></label>
    <label class="alan"><span>Telefon</span><input name="tel" type="tel" required maxlength="40" autocomplete="tel" placeholder="05xx xxx xx xx"></label>
    <div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme yesil">${dugmeYazi}</button></div></form>`);
  $("#f", p).onsubmit = async (e) => { e.preventDefault(); const f = e.target; try { await secince(f.ad.value.trim(), f.tel.value.trim()); p.remove(); } catch (er) { hata(er); } };
}
function anketForm() {
  const p = pencere(`<form id="f"><h2>📊 Anket oluştur</h2>
    <label class="alan"><span>Soru</span><input name="soru" required maxlength="300" placeholder="Soru sorun"></label>
    <div class="alan"><span>Seçenekler</span><div id="secenekler"></div></div>
    <div class="secenekler" style="margin-bottom:14px"><label><input type="checkbox" name="coklu"><span>Birden fazla yanıta izin ver</span></label></div>
    <div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme yesil" id="gonder">Gönder</button></div></form>`);
  const k = $("#secenekler", p);
  // WhatsApp gibi: son kutuya yazınca yenisi açılır (en çok 12)
  const kutuEkle = () => {
    const i = document.createElement("input"); i.maxLength = 100; i.placeholder = "+ Seçenek ekle"; i.className = "sb-anket-girdi";
    i.oninput = () => { const t = $$("input", k); if (i === t.at(-1) && i.value.trim() && t.length < 12) kutuEkle(); };
    k.append(i);
  };
  kutuEkle(); kutuEkle();
  $("#f", p).onsubmit = async (e) => {
    e.preventDefault();
    const secenekler = $$("input", k).map((i) => i.value.trim()).filter(Boolean);
    if (secenekler.length < 2) return toast("En az iki seçenek yazın.", true);
    await mesgul($("#gonder", p), async () => { try { await ozelGonder("anket", e.target.soru.value.trim(), { secenekler, coklu: e.target.coklu.checked }); p.remove(); } catch (er) { hata(er); } });
  };
}
function etkinlikForm() {
  const b = bugun();
  const p = pencere(`<form id="f"><h2>📅 Etkinlik oluştur</h2>
    <label class="alan"><span>Etkinlik adı</span><input name="ad" required maxlength="200" placeholder="Örn. Büro toplantısı"></label>
    <label class="alan"><span>Açıklama (isteğe bağlı)</span><textarea name="aciklama" rows="2" maxlength="1000"></textarea></label>
    <div style="display:flex;gap:10px"><label class="alan" style="flex:1"><span>Tarih</span><input type="date" name="tarih" required min="${b}" value="${b}"></label>
    <label class="alan" style="flex:1"><span>Saat</span><input type="time" name="saat"></label></div>
    <label class="alan"><span>Yer (isteğe bağlı)</span><input name="yer" maxlength="200" placeholder="Örn. Büro toplantı odası"></label>
    <div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme yesil" id="gonder">Gönder</button></div></form>`);
  $("#f", p).onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    await mesgul($("#gonder", p), async () => { try { await ozelGonder("etkinlik", f.ad.value.trim(), { tarih: f.tarih.value, saat: f.saat.value, yer: f.yer.value.trim(), aciklama: f.aciklama.value.trim() }); p.remove(); } catch (er) { hata(er); } });
  };
}
// ---------- Yıldızlı mesajlar, İlet, Sohbette ara (WhatsApp gibi) ----------
function yildizGuncelle(mesajlar = [], yildizlar = []) {
  const y = new Set(yildizlar);
  for (const m of mesajlar) { if (y.has(m.id)) SB.yildizlar.add(m.id); else SB.yildizlar.delete(m.id); }
}
async function yildizla(x) {
  const yildiz = !SB.yildizlar.has(x.id);
  if (yildiz) SB.yildizlar.add(x.id); else SB.yildizlar.delete(x.id);
  sohbetCiz(true);
  try { await sapi("sohbet_yildiz", { id: x.id, yildiz }); toast(yildiz ? "⭐ Yıldızlandı" : "Yıldız kaldırıldı"); }
  catch (e) { if (yildiz) SB.yildizlar.delete(x.id); else SB.yildizlar.add(x.id); sohbetCiz(true); hata(e); }
}
// İlet: telefonun paylaşım menüsü (WhatsApp, e-posta, Mesajlar…); dosya ve fotoğraflar dosya olarak gider
async function mesajIlet(x) {
  const kim = kisiAd(x.kisi_id);
  try {
    if (!x.yol) {
      const v = x.veri || {};
      const metin = x.tur === "konum" ? `📍 Konum: https://www.google.com/maps/search/?api=1&query=${v.enlem},${v.boylam}`
        : x.tur === "kisi" ? `👤 ${v.ad}: ${v.tel}`
        : x.tur === "anket" ? `📊 ${x.metin}\n` + v.secenekler.map((s) => "• " + s).join("\n")
        : x.tur === "etkinlik" ? `📅 ${x.metin}\n${trTarih(v.tarih)}${v.saat ? " " + v.saat : ""}${v.yer ? "\n📍 " + v.yer : ""}${v.aciklama ? "\n" + v.aciklama : ""}` : x.metin;
      if (navigator.share) return await navigator.share({ text: metin });
      await navigator.clipboard.writeText(metin); return toast("Paylaşma desteklenmiyor; mesaj kopyalandı.");
    }
    toast("Hazırlanıyor…");
    const adres = await dosyaAdresi(x.yol);
    const blob = await (await fetch(adres)).blob();
    const ad = x.dosya_adi || (x.tur === "resim" ? "fotograf.jpg" : x.tur === "ses" ? "sesli-mesaj.webm" : "belge");
    const dosya = new File([blob], ad, { type: blob.type });
    if (navigator.canShare?.({ files: [dosya] })) return await navigator.share({ files: [dosya], text: `${kim} · ${BURO}` });
    // Paylaşma yoksa dosyayı indir
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = ad; a.click();
  } catch (e) { if (e?.name !== "AbortError") hata(e); }
}
// Sohbetteki fotoğraf, belge ya da sesli mesajı telefona kaydeder
function mesajKaydet(x) {
  const ad = x.tur === "resim" ? fotoAdi(x.yol) : x.tur === "ses" ? `sesli-mesaj-${x.id}.${(x.yol.match(/\.(\w{2,5})$/) || [, "webm"])[1]}` : (x.dosya_adi || "belge");
  yoldanKaydet(x.yol, ad);
}
// Bir mesaja git: yüklü değilse eski mesajları yükleyerek bulur, ortalar ve parlatır
async function mesajaGit(id) {
  for (let i = 0; i < 40 && !SB.mesajlar.some((m) => m.id === id) && SB.mesajlar.length; i++) {
    const ekranNo = SB.ekranNo;
    let { mesajlar, yildizlar, oylar, tepkiler } = await sapi("sohbet_liste", { once_id: SB.mesajlar[0].id });
    if (SB.ekranNo !== ekranNo) return;
    if (!mesajlar.length) break;
    mesajlar = mesajlar.filter(kanalda);
    yildizGuncelle(mesajlar, yildizlar); oyGuncelle(mesajlar, oylar); tepkiGuncelle(mesajlar, tepkiler); SB.dahaVar = mesajlar.length >= 60;
    SB.mesajlar = [...mesajlar, ...SB.mesajlar];
  }
  sohbetCiz(true);
  const b = $(`[data-mid="${id}"]`);
  if (!b) return toast("Mesaj bulunamadı.", true);
  b.scrollIntoView({ block: "center", behavior: "smooth" }); b.classList.add("parla"); setTimeout(() => b.classList.remove("parla"), 1600);
}
const sonucSatiri = (x) => `<button class="sb-sonuc" data-git-id="${x.id}">
  <span class="sb-sonuc-ust"><b style="color:${kisiRengi(x.kisi_id)}">${x.kisi_id === S.kisi.id ? "Siz" : h(kisiAd(x.kisi_id))}</b><small>${h(gunAdi(yerelGun(new Date(x.created_at))))} ${saatYaz(x.created_at)}</small></span>
  <span class="sb-sonuc-metin">${h(mesajOzet(x)).slice(0, 160)}</span></button>`;
function sonucBagla(p) { $$("[data-git-id]", p).forEach((b) => b.onclick = () => { p.remove(); mesajaGit(+b.dataset.gitId); }); }
async function yildizliMesajlar() {
  try {
    const { mesajlar } = await sapi("sohbet_yildizlilar");
    const p = pencere(`<h2>⭐ Yıldızlı mesajlar</h2>${mesajlar.length ? mesajlar.map(sonucSatiri).join("") : `<div class="bos"><span class="ik">⭐</span>Yıldızlı mesaj yok. Bir mesajı basılı tutup "Yıldızla" deyin.</div>`}
      <button class="dugme ikincil tam" data-kapat>Kapat</button>`);
    sonucBagla(p);
  } catch (e) { hata(e); }
}
// WhatsApp "Mesaj bilgisi": okundu / iletildi / gönderildi, tarih ve saatiyle. Özel yazışmada tek kişi, grupta kişi kişi.
async function mesajBilgisi(x) {
  const digerleri = SB.ile ? S.kisiler.filter((p) => p.id === SB.ile) : S.kisiler.filter((p) => p.id !== S.kisi.id);
  let b;
  try { b = await sapi("sohbet_bilgi", { id: x.id }); } catch (e) { return hata(e); }
  const gunSaat = (iso) => { const g = yerelGun(new Date(iso)), ad = gunAdi(g); return `${ad === "Bugün" || ad === "Dün" ? ad : trTarih(g)} ${saatYaz(iso)}`; };
  const d = (p) => b.kisiler[p.id] || {};
  const TIK = { okundu: `<span class="sb-tik okundu">✓✓</span>`, iletildi: `<span class="sb-tik">✓✓</span>`, gonderildi: `<span class="sb-tik">✓</span>` };
  const satir = (tik, ad, zaman) => `<div class="sb-bilgi-satir"><span class="sb-bilgi-tik">${tik}</span><b>${ad}</b><span>${zaman}</span></div>`;
  const okuZaman = (o) => o.okundu_at ? gunSaat(o.okundu_at) : "saati kayıtlı değil";
  // Okuyan kişiye mesaj en geç okuduğu anda iletilmiştir
  const ileZaman = (o) => [o.iletildi_at, o.okundu_at].filter(Boolean).sort((p, q) => Date.parse(p) - Date.parse(q))[0];
  let ic;
  if (SB.ile) {
    const o = d({ id: SB.ile }), ile = ileZaman(o);
    ic = satir(TIK.okundu, "Okundu", o.okundu ? okuZaman(o) : "—") + satir(TIK.iletildi, "İletildi", ile ? gunSaat(ile) : o.okundu ? "saati kayıtlı değil" : "—") + satir(TIK.gonderildi, "Gönderildi", gunSaat(b.gonderildi_at));
  } else {
    const okuyan = digerleri.filter((p) => d(p).okundu), iletilen = digerleri.filter((p) => !d(p).okundu && d(p).iletildi_at), kalan = digerleri.filter((p) => !d(p).okundu && !d(p).iletildi_at);
    const bolum = (tik, ad, kim, zaman) => kim.length ? `<div class="gun-baslik">${ad} (${kim.length})</div>${kim.map((p) => satir(tik, h(p.ad), zaman(d(p)))).join("")}` : "";
    ic = bolum(TIK.okundu, "Okuyanlar", okuyan, okuZaman) + bolum(TIK.iletildi, "İletildi, henüz okumadı", iletilen, (o) => gunSaat(o.iletildi_at)) + bolum(TIK.gonderildi, "Henüz okumayanlar", kalan, () => "—")
      + `<div class="gun-baslik">Gönderildi</div>` + satir(TIK.gonderildi, "Siz", gunSaat(b.gonderildi_at));
  }
  pencere(`<h2>Mesaj bilgisi</h2><div class="sb-menu-onizleme">${h(mesajOzet(x)).slice(0, 200)}</div>${ic}
    <button class="dugme ikincil tam" style="margin-top:14px" data-kapat>Kapat</button>`);
}
// Sohbet başlığına dokununca: personel listesi (fotoğraf, telefon, WhatsApp / Ara / SMS)
// Sohbetteki kişi kartı › Kaydet: dosya indirmeden telefonun "yeni kişi" ekranı ad ve numara dolu açılır
// Android: rehber uygulamasının kişi ekleme ekranı (intent). iPhone: kişi kartı açılır, "Yeni Kişi Oluştur" ile kaydedilir.
function kisiyiRehbereKaydet(v) {
  const ad = String(v?.ad || "").trim(), tel = String(v?.tel || "").replace(/[^\d+]/g, "");
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) {
    location.href = `intent:#Intent;action=android.intent.action.INSERT;type=vnd.android.cursor.dir/contact;S.name=${encodeURIComponent(ad)};S.phone=${encodeURIComponent(tel)};i.phone_type=2;end`;
    return;
  }
  const vcf = `BEGIN:VCARD\r\nVERSION:3.0\r\nN:${ad.replace(/[;,]/g, " ")};;;;\r\nFN:${ad}\r\nTEL;TYPE=CELL:${tel}\r\nEND:VCARD\r\n`;
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    location.href = URL.createObjectURL(new Blob([vcf], { type: "text/vcard" }));
    return;
  }
  indir(new Blob([vcf], { type: "text/vcard" }), ad.replace(/[^\p{L}\d ]/gu, "") + ".vcf");
}
async function sohbetUyeleri() {
  try {
    const { kisiler } = await api("rehber");
    // Bütün personel kaydırmadan tek ekrana sığar (Android, iPhone, küçük telefonlar): sığmazsa satırlar küçülür
    // En üstte turuncu Geri tuşu (alttaki Kapat kaldırıldı — Kurucu Avukat, 2026-12-22)
    const p = pencere(`<div class="uyeler-tek ${kisiler.length <= 6 ? "iki-satir" : ""}"><div class="uyeler-ust"><button class="geri uyeler-geri" data-kapat aria-label="Geri"><span class="geri-ok">‹</span><span>Geri</span></button><h2>Çiftçi Avukatlık Ekibi <small>· ${kisiler.length} kişi</small></h2></div>
      <div class="ekip-liste">${ekipSatirlari(kisiler)}</div></div>`);
    const kutu = $(".uyeler-tek", p), pen = kutu?.parentElement;
    if (!kutu || !pen) return;
    pen.classList.add("uyeler-pencere");
    // Size özel okunmamış mesaj varsa o kişinin logolu tuşunda sayı görünür
    api("sohbet_ozet").then(({ ozel }) => ozel.forEach((o) => {
      const t = o.okunmamis > 0 && $(`[data-ozel="${o.kisi_id}"]`, p);
      if (t) { t.classList.add("yanar"); t.insertAdjacentHTML("beforeend", `<span class="ozel-rozet">${o.okunmamis}</span>`); }
    })).catch(() => {});
    let olcek = 1;
    const sigdir = () => {
      if (!kutu.isConnected) return window.removeEventListener("resize", sigdir);
      // Az kişi varsa büyür (en çok 1.8 kat, tuşlara rahat basılır), çok kişi varsa küçülür: her durumda tam ekran
      const liste = $(".ekip-liste", kutu);
      const tasar = () => pen.scrollHeight > pen.clientHeight + 1 || liste.scrollHeight > liste.clientHeight + 1 ||
        [...liste.children].some((s) => s.scrollHeight > s.clientHeight + 1);
      olcek = 1; kutu.style.setProperty("--o", 1);
      while (!tasar() && olcek < 1.8) { olcek += 0.05; kutu.style.setProperty("--o", olcek.toFixed(2)); }
      while (tasar() && olcek > 0.6) { olcek -= 0.03; kutu.style.setProperty("--o", olcek.toFixed(2)); }
    };
    requestAnimationFrame(sigdir);
    window.addEventListener("resize", sigdir);
  } catch (e) { hata(e); }
}
// Tam ekran açılan ek, telefonun geri tuşuyla da kapanır (yazışmadan çıkılmaz: çıkılsaydı okunmuş mesaj ekrandan silinirdi)
function geriyleKapat(p, bitince = () => {}) {
  let kapaniyor = false;
  history.pushState({ katman: 1 }, "");
  window.addEventListener("popstate", () => { p.remove(); bitince(); }, { once: true });
  return () => { if (!kapaniyor) { kapaniyor = true; history.back(); } };
}
// Özel yazışmadaki PDF: uygulamanın içinde sayfa sayfa çizilir, telefona inmez ve kaydedilemez (Kurucu Avukat, 2026-12-30)
let pdfKutuphane;
// disari: özel yazışma dışındaki PDF burada açılamazsa (parolalı vb.) telefonun kendi programıyla açma tuşu çıkar
async function pdfGoster(yol, ad, disari = false) {
  const p = document.createElement("div");
  p.className = "pdf-ekran";
  p.innerHTML = `<div class="pdf-ust"><button class="pdf-kapat">‹ Geri</button><b>${h(ad)}</b><button data-z="-1" aria-label="Küçült" disabled>−</button><button data-z="1" aria-label="Büyüt" disabled>+</button></div>
    <div class="pdf-govde"><div class="pdf-durum">Belge açılıyor…</div></div>`;
  p.oncontextmenu = (e) => e.preventDefault();
  document.body.append(p);
  const govde = $(".pdf-govde", p);
  let gorev, gozcu;
  $(".pdf-kapat", p).onclick = geriyleKapat(p, () => { gozcu?.disconnect(); gorev?.destroy(); });
  try {
    const veri = await (await dosyaBlob(await dosyaAdresi(yol))).arrayBuffer();
    pdfKutuphane ??= import("./pdfjs/pdf.min.mjs").catch((e) => { pdfKutuphane = null; throw e; });
    const k = await pdfKutuphane;
    if (!p.isConnected) return;
    k.GlobalWorkerOptions.workerSrc = "pdfjs/pdf.worker.min.mjs";
    gorev = k.getDocument({ data: veri, standardFontDataUrl: new URL("pdfjs/standard_fonts/", location.href.split("#")[0]).href, isEvalSupported: false });
    const belge = await gorev.promise, BOY = [1, 1.5, 2, 3];
    const oranlar = [];
    for (let i = 1; i <= belge.numPages; i++) { const v = (await belge.getPage(i)).getViewport({ scale: 1 }); oranlar.push([v.width, v.height]); }
    if (!p.isConnected) return;
    let kat = 0;
    // Yalnız ekrana yakın sayfalar çizilir, uzaklaşan sayfanın belleği boşaltılır (uzun belge telefonu yormasın)
    const ciz = async (d) => {
      if (d.is) return;
      const c = document.createElement("canvas"), sayfa = await belge.getPage(+d.dataset.s);
      if (!d.isConnected || !d.yakin || d.is) return;
      const [en, boy] = oranlar[d.dataset.s - 1];
      const olcek = Math.min(d.clientWidth * Math.min(3, Math.max(2, devicePixelRatio || 1)) / en, Math.sqrt(8e6 / (en * boy)));
      const v = sayfa.getViewport({ scale: olcek });
      c.width = Math.floor(v.width); c.height = Math.floor(v.height);
      const is = d.is = sayfa.render({ canvasContext: c.getContext("2d"), viewport: v });
      try { await is.promise; if (d.is === is) d.replaceChildren(c); } catch { if (d.is === is) d.is = null; }
    };
    const bosalt = (d) => { d.is?.cancel(); d.is = null; const c = $("canvas", d); if (c) { c.width = c.height = 0; c.remove(); } };
    const diz = () => {
      const yer = govde.scrollHeight > govde.clientHeight ? (govde.scrollTop + govde.clientHeight / 2) / govde.scrollHeight : 0;
      gozcu?.disconnect(); $$(".pdf-sayfa", govde).forEach(bosalt);
      const en = Math.min(govde.clientWidth - 16, 900) * BOY[kat];
      govde.innerHTML = oranlar.map(([a, b], i) => `<div class="pdf-sayfa" data-s="${i + 1}" style="width:${en}px;height:${en * b / a}px"></div>`).join("");
      if (yer) govde.scrollTop = yer * govde.scrollHeight - govde.clientHeight / 2;
      govde.scrollLeft = (govde.scrollWidth - govde.clientWidth) / 2;
      gozcu = new IntersectionObserver((l) => l.forEach((x) => { x.target.yakin = x.isIntersecting; x.isIntersecting ? ciz(x.target) : bosalt(x.target); }), { root: govde, rootMargin: "60% 0px" });
      $$(".pdf-sayfa", govde).forEach((d) => gozcu.observe(d));
      $$("[data-z]", p).forEach((b) => b.disabled = !BOY[kat + +b.dataset.z]);
    };
    $$("[data-z]", p).forEach((b) => b.onclick = () => { kat += +b.dataset.z; diz(); });
    diz();
  } catch (e) {
    if (!p.isConnected) return;
    govde.innerHTML = `<div class="pdf-durum">${e?.name === "PasswordException" ? "Bu PDF parolalı olduğu için uygulamada açılamıyor." : e?.name === "InvalidPDFException" ? "Bu PDF bozuk, açılamıyor." : "Belge açılamadı. İnternetinizi kontrol edip yeniden deneyin."}${disari ? `<br><br><button class="dugme" id="pdf-disari">Telefonun programıyla aç</button>` : ""}</div>`;
    if (disari) $("#pdf-disari", p).onclick = () => disaridaAc(yol);
  }
}
// Özel yazışmadaki resim, video ve PDF uygulamanın içinde, kaydetme tuşu olmadan açılır; Word gibi belgeleri yalnız telefonun kendi programı açabilir
async function ozelDosyaAc(yol, ad = "Belge") {
  if (/\.pdf$/i.test(yol)) return pdfGoster(yol, ad);
  if (resimDosyasiMi(yol)) { try { resimGoster(await dosyaAdresi(yol), undefined, false); } catch (e) { hata(e); } return; }
  if (!/\.(mp4|mov|m4v|webm|3gp)$/i.test(yol)) return dosyaAc(yol);
  try {
    const adres = await dosyaAdresi(yol), p = document.createElement("div");
    p.className = "sb-tam-ekran";
    p.innerHTML = `<button aria-label="Kapat">✕</button><video src="${h(adres)}" controls autoplay playsinline controlslist="nodownload noremoteplayback" disablepictureinpicture style="max-width:100%;max-height:100%"></video>`;
    p.oncontextmenu = (e) => e.preventDefault();
    document.body.append(p);
    const kapat = geriyleKapat(p);
    p.onclick = (e) => { if (e.target.tagName !== "VIDEO") kapat(); };
  } catch (e) { hata(e); }
}
function resimGoster(adres, ad = "fotograf.jpg", kaydet = true) {
  const p = document.createElement("div");
  p.className = "sb-tam-ekran";
  p.innerHTML = `<button aria-label="Kapat">✕</button><img src="${h(adres)}" alt="Fotoğraf">${kaydet ? `<button class="sb-kaydet">📥 Telefona kaydet</button>` : ""}`;
  if (!kaydet) { p.oncontextmenu = (e) => e.preventDefault(); document.body.append(p); p.onclick = geriyleKapat(p); return; }
  // Fotoğraf ekran açılırken hazırlanır: iPhone'da tuşa basınca paylaşım menüsü hemen açılır
  const hazir = dosyaBlob(adres); hazir.catch(() => {});
  p.onclick = (e) => {
    if (e.target.classList.contains("sb-kaydet")) { e.stopPropagation(); telefonaKaydet(hazir, ad); return; }
    p.remove();
  };
  document.body.append(p);
}
// Sohbette fotoğraflar daha büyük (1600 px) gönderilir
async function fotoYukleBuyuk(dosya) {
  const resim = await createImageBitmap(dosya).catch(() => null);
  if (!resim) return (await yukle(dosya)).yol;
  const o = Math.min(1, 1600 / Math.max(resim.width, resim.height));
  const c = document.createElement("canvas");
  c.width = Math.round(resim.width * o); c.height = Math.round(resim.height * o);
  c.getContext("2d").drawImage(resim, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
  return (await yukle(new File([blob], (dosya.name || "foto").replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }))).yol;
}
// Sesli mesaj: kayıt başlayınca yazı kutusunun yerine çubuk gelir. 🗑 siler, ■ durdurup dinletir, ➤ gönderir.
let kayit = null;
function sesIptal() {
  const k = kayit;
  if (!k) return;
  kayit = null; clearInterval(k.sayac);
  if (k.rec) { k.rec.onstop = null; if (k.rec.state !== "inactive") k.rec.stop(); }
  k.akis?.getTracks().forEach((t) => t.stop());
  if (k.adres) { if (SES.yol === k.adres) sesDurdur(); URL.revokeObjectURL(k.adres); }
  kayitCubugu();
}
function kayitCubugu() {
  const c = $("#sb-kayit"), s = $("#sb-satir"), k = kayit;
  if (!c || !s) return;
  c.hidden = !k; s.hidden = !!k;
  if (!k) { c.innerHTML = ""; return; }
  c.innerHTML = `<button class="kay-sil" id="kay-sil" aria-label="Kaydı sil">🗑️</button>
    ${k.blob ? sesHtml(k.adres, k.sure) : `<span class="kay-sure"><i></i><b id="kay-sure">0:00</b> <small>Kaydediliyor</small></span><button class="kay-dur" id="kay-dur" aria-label="Durdur ve dinle">${SB_IKON.dur}</button>`}
    <button class="sb-ana-tus" id="kay-gonder" aria-label="Gönder">${SB_IKON.gonder}</button>`;
  $("#kay-sil").onclick = () => { if (!k.gidiyor) { sesIptal(); toast("Kayıt silindi."); } };
  if (k.blob) sesBagla(c); else $("#kay-dur").onclick = () => k.rec?.state === "recording" && k.rec.stop();
  $("#kay-gonder").onclick = () => { if (k.blob) kayitGonder(k); else if (k.rec?.state === "recording") { k.hemen = true; k.rec.stop(); } };
}
async function kayitGonder(k) {
  if (k.gidiyor) return;
  k.gidiyor = true; sesDurdur(); sesCiz();
  const t = $("#kay-gonder"); if (t) { t.disabled = true; t.textContent = "…"; }
  try {
    const { yol } = await yukle(k.dosya);
    await mesajYolla({ tur: "ses", yol, dosya_adi: k.dosya.name, veri: { sure: k.sure }, yanit_id: k.yanit_id, ile: k.ile });
    if (kayit === k) { sesIptal(); yanitBirak(); }
    if (SB.ekranNo === k.ekranNo) await sohbetYenile(false, true);
  } catch (e) { k.gidiyor = false; if (kayit === k) kayitCubugu(); hata(e); } // kayıt kaybolmaz, yeniden gönderilebilir
}
async function sesKaydi() {
  if (kayit) return;
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast("Bu tarayıcı ses kaydını desteklemiyor. Chrome veya Edge ile açın.", true);
  sesDurdur(); sesCiz();
  // Kayıt hangi yazışmada başladıysa oraya gider
  const k = kayit = { ile: SB.ile, ekranNo: SB.ekranNo, yanit_id: SB.yanit?.id };
  try {
    k.akis = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (kayit !== k) return k.akis.getTracks().forEach((t) => t.stop()); // izin beklenirken ekrandan çıkıldı
    const tur = ["audio/webm", "audio/mp4", "audio/ogg"].find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || "";
    const parcalar = [], basla = Date.now();
    k.rec = new MediaRecorder(k.akis, tur ? { mimeType: tur } : undefined);
    k.rec.ondataavailable = (e) => e.data.size && parcalar.push(e.data);
    k.rec.onstop = () => {
      clearInterval(k.sayac);
      k.akis.getTracks().forEach((t) => t.stop());
      const blob = new Blob(parcalar, { type: tur || k.rec.mimeType || "audio/webm" });
      if (blob.size < 1500) { sesIptal(); return toast("Kayıt çok kısa."); }
      const uz = (blob.type.split("/")[1] || "webm").split(";")[0];
      k.sure = Math.max(1, Math.round((Date.now() - basla) / 1000));
      k.dosya = new File([blob], `sesli-mesaj.${uz === "mp4" ? "m4a" : uz}`, { type: blob.type });
      k.blob = blob; k.adres = URL.createObjectURL(blob);
      kayitCubugu();
      if (k.hemen) kayitGonder(k);
    };
    k.rec.start();
    kayitCubugu();
    k.sayac = setInterval(() => { const e = $("#kay-sure"); if (e) e.textContent = sureYaz((Date.now() - basla) / 1000); }, 250);
  } catch (e) {
    if (kayit !== k) return; // ekrandan çıkılmış
    sesIptal();
    const ad = e?.name || "";
    const telefon = matchMedia("(pointer:coarse)").matches;
    toast(
      ad === "NotAllowedError" || ad === "SecurityError"
        ? (telefon ? "Mikrofon izni kapalı. Telefonun Ayarlar › Uygulamalar › Chrome › İzinler › Mikrofon bölümünden ve sitede ⋮ › Site ayarları › Mikrofon'dan 'İzin ver' seçin."
                   : "Mikrofon izni kapalı. Adres çubuğunun solundaki simgeye basıp Mikrofon'u 'İzin ver' yapın, sonra sayfayı yenileyin.")
      : ad === "NotFoundError" || ad === "OverconstrainedError" ? "Bu cihazda mikrofon bulunamadı. Bilgisayarda mikrofon/kulaklık takılı olmalı."
      : ad === "NotReadableError" || ad === "AbortError" ? "Mikrofon başka bir program tarafından kullanılıyor (telefon görüşmesi, Zoom, WhatsApp vb.). Onu kapatıp tekrar deneyin."
      : "Ses kaydı başlatılamadı: " + (e?.message || ad || "bilinmeyen hata"), true);
  }
}

// ---------- Masraf ve avans ----------
let masrafSekme = "kayitlar", masrafAra = "";
async function masrafEkrani(alt) {
  if (alt) masrafSekme = alt;
  const hepsi = benMi(...MASRAF_HEPSI);
  const sekmeler = [["kayitlar", hepsi ? "Bütün kayıtlar" : "Kayıtlarım"], ...(hepsi ? [["ozet", "Müvekkil bakiyeleri"]] : []), ...(benMi(...MASRAF_ISLEYEN) ? [["islenmemis", "İşlenmemiş"]] : [])];
  if (!sekmeler.some(([k]) => k === masrafSekme)) masrafSekme = "kayitlar";
  sayfa("Masraf & Avans", `
    <div class="sekmeler">${sekmeler.map(([k, a]) => `<button class="sekme ${k === masrafSekme ? "secili" : ""}" data-s="${k}">${a}</button>`).join("")}</div>
    <input class="ara" id="ara" type="search" placeholder="Müvekkil ara" value="${h(masrafAra)}">
    <div id="liste">${bos("⏳", "Yükleniyor…")}</div>
    ${hepsi ? `<button class="dugme ikincil tam" id="excel" style="margin-top:8px">⬇ Excel'e aktar (CSV)</button>` : ""}
    <div class="yuzen" style="display:flex;gap:8px;background:none;box-shadow:none;padding:0">
      ${benMi(...AVANS_GIREN) ? `<button class="dugme" style="background:var(--yesil);border-radius:28px;box-shadow:0 6px 18px rgba(16,24,40,.25)" onclick="masrafForm('avans')">+ Avans</button>` : ""}
      <button class="dugme" style="background:var(--altin);border-radius:28px;box-shadow:0 6px 18px rgba(16,24,40,.25)" onclick="masrafForm('masraf')">+ Masraf</button>
    </div>`);
  $$("[data-s]").forEach((b) => b.onclick = () => { masrafSekme = b.dataset.s; masrafEkrani(); });
  let z;
  $("#ara").oninput = (e) => { clearTimeout(z); z = setTimeout(() => { masrafAra = e.target.value.trim(); masrafYukle(); }, 350); };
  masrafYukle();
}
let masrafKayitlar = [];
async function masrafYukle() {
  try {
    const { kayitlar } = await api("masraf_liste", { muvekkil: masrafAra, islenmemis: masrafSekme === "islenmemis" });
    masrafKayitlar = kayitlar;
    const l = $("#liste");
    if (!l) return;
    if ($("#excel")) $("#excel").onclick = () => csvIndir(kayitlar);
    if (!kayitlar.length) { l.innerHTML = bos("🧾", masrafSekme === "islenmemis" ? "İşlenmemiş kayıt yok." : "Kayıt yok."); return; }
    if (masrafSekme === "ozet") {
      const m = new Map();
      for (const x of kayitlar) {
        const o = m.get(x.muvekkil) ?? { avans: 0, masraf: 0 };
        o[x.tur] += Number(x.tutar); m.set(x.muvekkil, o);
      }
      const satirlar = [...m.entries()].map(([ad, o]) => ({ ad, ...o, bakiye: o.avans - o.masraf })).sort((a, b) => a.bakiye - b.bakiye);
      l.innerHTML = `<table class="ozet-tablo"><thead><tr><th>Müvekkil</th><th>Avans</th><th>Masraf</th><th>Bakiye</th></tr></thead><tbody>
        ${satirlar.map((s) => `<tr data-muv="${h(s.ad)}" style="cursor:pointer"><td>${h(s.ad)}</td><td>${paraKisa(s.avans)}</td><td>${paraKisa(s.masraf)}</td><td class="${s.bakiye < 0 ? "eksi" : "arti"}">${paraKisa(s.bakiye)}</td></tr>`).join("")}
        </tbody></table><div class="bilgi">Eksi bakiye: müvekkilden avans istenmesi gereken tutar. Satıra dokununca o müvekkilin kayıtları açılır.</div>`;
      $$("[data-muv]", l).forEach((t) => t.onclick = () => { masrafAra = t.dataset.muv; masrafSekme = "kayitlar"; masrafEkrani(); });
      return;
    }
    l.innerHTML = kayitlar.map((x) => `<button class="kart" data-id="${x.id}">
      <div class="ust-satir"><span class="etiket ${x.tur === "avans" ? "e-tamam" : "t-diger"}">${x.tur === "avans" ? "Avans alındı" : "Masraf"}</span>
        ${x.islendi ? `<span class="etiket e-tamam">✓ İşlendi</span>` : ""}<span style="flex:1"></span><span class="tutar ${x.tur === "avans" ? "avans" : ""}">${x.tur === "avans" ? "+" : "−"}${para(x.tutar)}</span></div>
      <div class="baslik">${h(x.muvekkil)}${x.esas_no ? ` · ${h(x.esas_no)}` : ""}</div>
      <div class="alt">${h(trTarih(x.tarih))}${x.aciklama ? " · " + h(x.aciklama) : ""} · ${h(kisiAd(x.giren_id))}${x.yol ? " · 📎" : ""}</div></button>`).join("");
    $$("[data-id]", l).forEach((b) => b.onclick = () => masrafDetay(kayitlar.find((x) => x.id === +b.dataset.id)));
  } catch (e) { hata(e); }
}
function masrafDetay(x) {
  const satir = (a, d) => d ? `<dt>${a}</dt><dd>${h(d)}</dd>` : "";
  const silebilir = benMi("kurucu") || (x.giren_id === S.kisi.id && !x.islendi);
  const p = pencere(`<div class="detay"><h2>${x.tur === "avans" ? "Avans" : "Masraf"} · ${para(x.tutar)}</h2>
    <dl>${satir("Tarih", trTarih(x.tarih))}${satir("Müvekkil", x.muvekkil)}${satir("Esas no", x.esas_no)}${satir("Açıklama", x.aciklama)}${satir("Giren", kisiAd(x.giren_id))}
    ${satir("Muhasebe", x.islendi ? "İşlendi · " + zamanYaz(x.islendi_at) : "Henüz işlenmedi")}</dl>
    <div class="dugmeler">
      ${x.yol ? `<button class="dugme ikincil" id="makbuz">📎 Makbuzu aç</button><button class="dugme ikincil" id="makbuz-kaydet">📥 Kaydet</button>` : ""}
      ${benMi(...MASRAF_ISLEYEN) ? `<button class="dugme ${x.islendi ? "ikincil" : "yesil"}" id="isle">${x.islendi ? "İşlenmedi yap" : "✓ Muhasebeye işlendi"}</button>` : ""}
      ${silebilir ? `<button class="dugme tehlike" id="sil">Sil</button>` : ""}
    </div></div>`);
  $("#makbuz", p) && ($("#makbuz", p).onclick = () => dosyaAc(x.yol, "Makbuz"));
  $("#makbuz-kaydet", p) && ($("#makbuz-kaydet", p).onclick = () => yoldanKaydet(x.yol, `makbuz-${x.tarih}.${(x.yol.match(/\.(\w{2,5})$/) || [, "jpg"])[1]}`));
  $("#isle", p) && ($("#isle", p).onclick = async () => { try { await api("masraf_isle", { id: x.id, islendi: !x.islendi }); p.remove(); masrafYukle(); } catch (e) { hata(e); } });
  $("#sil", p) && ($("#sil", p).onclick = async () => {
    p.remove();
    if (!(await onayla("Bu kayıt silinsin mi?", "Sil"))) return;
    try { await api("masraf_sil", { id: x.id }); toast("Silindi."); masrafYukle(); } catch (e) { hata(e); }
  });
}
function masrafForm(tur) {
  const muvekkiller = [...new Set(masrafKayitlar.map((x) => x.muvekkil))];
  const p = pencere(`<form id="f"><h2>${tur === "avans" ? "Müvekkilden avans alındı" : "Masraf girişi"}</h2>
    <input type="hidden" name="tur" value="${tur}">
    <div class="iki">
      <label class="alan"><span>Tutar (₺)</span><input name="tutar" inputmode="decimal" required placeholder="0,00"></label>
      <label class="alan"><span>Tarih</span><input type="date" name="tarih" value="${bugun()}" required></label>
    </div>
    <label class="alan"><span>Müvekkil</span><input name="muvekkil" list="muvekkiller" required value="${h(masrafAra)}"><datalist id="muvekkiller">${muvekkiller.map((m) => `<option value="${h(m)}">`).join("")}</datalist></label>
    <label class="alan"><span>Esas / dosya no</span><input name="esas_no"></label>
    <label class="alan"><span>Açıklama</span><input name="aciklama" placeholder="${tur === "avans" ? "Örn. Havale ile" : "Örn. Bilirkişi ücreti, harç, posta"}"></label>
    ${tur === "masraf" ? `<label class="alan"><span>Makbuz fotoğrafı</span><input type="file" name="dosya" accept="image/*,application/pdf" capture="environment"></label>` : ""}
    <div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme">Kaydet</button></div></form>`);
  const f = $("#f", p);
  f.onsubmit = async (e) => {
    e.preventDefault();
    await mesgul($("button:not([data-kapat])", f), async () => {
      try {
        const v = formVeri(f); delete v.dosya;
        const d = f.dosya?.files[0];
        if (d) Object.assign(v, await yukle(d));
        await api("masraf_ekle", v);
        p.remove(); toast("Kaydedildi."); masrafYukle();
      } catch (er) { hata(er); }
    });
  };
}
window.masrafForm = masrafForm;
function csvIndir(kayitlar) {
  const al = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const satirlar = [["Tarih", "Tür", "Müvekkil", "Esas no", "Açıklama", "Tutar", "Giren", "Muhasebe"].map(al).join(";"),
    ...kayitlar.map((x) => [trTarih(x.tarih), x.tur === "avans" ? "Avans" : "Masraf", x.muvekkil, x.esas_no, x.aciklama,
      Number(x.tutar).toFixed(2).replace(".", ","), kisiAd(x.giren_id), x.islendi ? "İşlendi" : ""].map(al).join(";"))];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + satirlar.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  a.download = `masraf-avans-${bugun()}.csv`;
  a.click();
}

// ---------- Ekip (Kurucu Avukat) ----------
async function ekipEkrani() {
  if (!benMi("kurucu")) return git("");
  sayfa("Ekip ve Kodlar", `<div class="bilgi">Her kişinin kendi giriş kodu vardır. Kodu kişiye WhatsApp ile gönderin; o da uygulamayı açıp kodu yazar. Kodu yenilerseniz kişinin telefonlarındaki oturum kapanır.</div>
    <div id="liste">${bos("⏳", "Yükleniyor…")}</div><button class="dugme yuzen" onclick="kisiForm()">+ Kişi ekle</button>`, { geri: "ayarlar" });
  try {
    const { kisiler, cihazlar, bildirimli = [] } = await api("ekip_liste");
    const acik = new Set(bildirimli);
    const kapalilar = kisiler.filter((k) => k.aktif && !cihazlar.some((x) => x.kisi_id === k.id && acik.has(x.cihaz)));
    $("#liste").innerHTML = (kapalilar.length ? `<div class="uyari" style="margin:0 0 14px">🔕 Bildirimi açık olmayan ${kapalilar.length} kişi uygulamayı kullanamıyor: ${kapalilar.map((k) => h(k.ad)).join(", ")}</div>` : `<div class="bilgi">🔔 Herkesin bildirimi açık.</div>`) + kisiler.map((k) => {
      const c = cihazlar.filter((x) => x.kisi_id === k.id);
      const kapali = k.aktif && kapalilar.includes(k);
      return `<div class="kart ${k.aktif ? "" : "soluk"}" style="cursor:default">
        <div class="ust-satir"><span class="baslik">${h(k.ad)}</span><span class="etiket kisi-etk">${h(ROL_AD[k.rol])}</span>${k.aktif ? (kapali ? `<span class="etiket e-acil">🔕 Bildirim kapalı</span>` : `<span class="etiket e-tamam">🔔 Bildirim açık</span>`) : `<span class="etiket e-soluk">Çıkarıldı</span>`}</div>
        <div class="alt">${h(k.unvan || "")}${k.telefon ? " · " + h(k.telefon) : ""}</div>
        ${k.aktif ? `<p style="margin:8px 0 4px">Kod: <span class="kod">${h(k.kod)}</span></p>
        <div class="alt">${c.length ? c.map((x) => `${acik.has(x.cihaz) ? "🔔" : "🔕"} ${h(cihazAdi(x.aciklama))} · son ${h(zamanYaz(x.son_gorulme))} <a href="#" data-cikar="${h(x.cihaz)}">çıkar</a>`).join("<br>") : "Henüz giriş yapmadı"}</div>` : ""}
        <div class="dugmeler">
          ${kapali ? `<button class="dugme" data-uyar="${k.id}">📣 Bildirim uyarısı gönder</button>` : ""}
          ${k.aktif ? `<button class="dugme ikincil" data-paylas="${k.id}">📤 Kodu gönder</button><button class="dugme ikincil" data-duzenle="${k.id}">Düzenle</button>
          ${k.id !== S.kisi.id ? `<button class="dugme ikincil" data-yenile="${k.id}">Kodu yenile</button><button class="dugme tehlike" data-aktif="${k.id}" data-deger="0">Çıkar</button>` : ""}`
          : `<button class="dugme ikincil" data-aktif="${k.id}" data-deger="1">Geri al</button>`}
        </div></div>`;
    }).join("");
    const bul = (id) => kisiler.find((k) => k.id === +id);
    $$("[data-paylas]").forEach((b) => b.onclick = () => kodPaylas(bul(b.dataset.paylas)));
    $$("[data-uyar]").forEach((b) => b.onclick = () => bildirimUyarisi(bul(b.dataset.uyar)));
    $$("[data-duzenle]").forEach((b) => b.onclick = () => kisiForm(bul(b.dataset.duzenle)));
    $$("[data-yenile]").forEach((b) => b.onclick = async () => {
      if (!(await onayla(`${bul(b.dataset.yenile).ad} için yeni kod üretilsin mi? Eski kod ve açık oturumlar kapanır.`, "Yenile"))) return;
      try { await api("kisi_kod_yenile", { id: +b.dataset.yenile }); toast("Yeni kod üretildi."); ekipEkrani(); } catch (e) { hata(e); }
    });
    $$("[data-aktif]").forEach((b) => b.onclick = async () => {
      const cikar = b.dataset.deger === "0";
      if (cikar && !(await onayla(`${bul(b.dataset.aktif).ad} büro uygulamasından çıkarılsın mı? Telefonlarındaki oturum hemen kapanır.`, "Çıkar"))) return;
      try { await api("kisi_aktif", { id: +b.dataset.aktif, aktif: !cikar }); ekipEkrani(); } catch (e) { hata(e); }
    });
    $$("[data-cikar]").forEach((a) => a.onclick = async (e) => {
      e.preventDefault();
      if (!(await onayla("Bu telefonun oturumu kapatılsın mı?", "Kapat"))) return;
      try { await api("cihaz_cikar", { hedef: a.dataset.cikar }); ekipEkrani(); } catch (er) { hata(er); }
    });
  } catch (e) { hata(e); }
}
const cihazAdi = (ua = "") => /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android telefon" : /Windows/.test(ua) ? "Windows bilgisayar" : /Mac/.test(ua) ? "Mac" : "Cihaz";
// Bildirimi kapalı kişiye (push gidemeyeceği için) WhatsApp ile uyarı
function bildirimUyarisi(k) {
  const adres = location.href.split("#")[0].split("?")[0];
  const metin = `Merhaba ${k.ad.split(" ").find((s) => !/^(Av\.|Stj\.)$/.test(s)) || ""},\n${BURO} uygulamasında bildirimleriniz açık değil. Duruşma, keşif ve kesin süre hatırlatmaları bildirimle geldiği için bildirimleri açmadan uygulama kullanılamaz.\n\nUygulamayı açın (${adres}) ve ekrandaki "Bildirimleri aç" düğmesine dokunup İzin ver'i seçin. iPhone'da önce Safari › Paylaş › Ana Ekrana Ekle ile kurup ana ekrandaki simgeden açmanız gerekir.`;
  const p = pencere(`<h2>Bildirim uyarısı · ${h(k.ad)}</h2><div class="bilgi" style="white-space:pre-wrap">${h(metin)}</div>
    <div class="dugmeler"><button class="dugme ikincil" id="kopyala">Kopyala</button><a class="dugme yesil" target="_blank" rel="noopener" href="https://wa.me/${(k.telefon || "").replace(/\D/g, "").replace(/^0/, "90")}?text=${encodeURIComponent(metin)}">WhatsApp</a></div>`);
  $("#kopyala", p).onclick = async () => { try { await navigator.clipboard.writeText(metin); toast("Kopyalandı."); } catch { toast("Kopyalanamadı.", true); } };
}
function kodPaylas(k) {
  const adres = location.href.split("#")[0].split("?")[0];
  const metin = `Merhaba ${k.ad.split(" ")[0]},\n${BURO} büro uygulamasına giriş bilgileriniz:\n\nAdres: ${adres}\nKişisel kodunuz: ${k.kod}\n\nAdresi telefonunuzda açın, "Ana ekrana ekle" deyin ve kodu yazın. Kod size özeldir, kimseyle paylaşmayın.`;
  const p = pencere(`<h2>Kodu gönder · ${h(k.ad)}</h2><div class="bilgi" style="white-space:pre-wrap">${h(metin)}</div>
    <div class="dugmeler"><button class="dugme ikincil" id="kopyala">Kopyala</button><a class="dugme yesil" target="_blank" rel="noopener" href="https://wa.me/${(k.telefon || "").replace(/\D/g, "").replace(/^0/, "90")}?text=${encodeURIComponent(metin)}">WhatsApp</a></div>`);
  $("#kopyala", p).onclick = async () => { try { await navigator.clipboard.writeText(metin); toast("Kopyalandı."); } catch { toast("Kopyalanamadı.", true); } };
}
function kisiForm(k = {}) {
  const p = pencere(`<form id="f"><h2>${k.id ? "Kişiyi düzenle" : "Yeni kişi"}</h2>
    <label class="alan"><span>Ad soyad</span><input name="ad" required value="${h(k.ad || "")}" placeholder="Av. Ayşe YILMAZ"></label>
    <label class="alan"><span>Görevi</span><select name="rol" required>${Object.entries(ROL_AD).map(([r, a]) => `<option value="${r}" ${(k.rol || "avukat") === r ? "selected" : ""}>${r === "kurucu" ? "Avukat (yönetici)" : a}</option>`).join("")}</select></label>
    <label class="alan"><span>Unvan (ekranda görünür)</span><input name="unvan" value="${h(k.unvan || "")}" placeholder="Örn. Kıdemli Avukat"></label>
    <label class="alan"><span>Cep telefonu (WhatsApp, arama, SMS ve kod gönderme için)</span><input name="telefon" type="tel" value="${h(k.telefon || "")}" placeholder="05xx xxx xx xx"></label>
    <label class="alan"><span>E-posta (Ekip Rehberi'nde görünür, dokununca e-posta açılır)</span><input name="eposta" type="email" value="${h(k.eposta || kisiEposta(k.ad || ""))}" placeholder="ad.soyad@ornek.com"></label>
    <label class="alan"><span>Fotoğraf (Ekip Sohbeti › grup adı › personel listesinde görünür)</span><input name="foto_dosya" type="file" accept="image/*"></label>
    <div class="bilgi"><b>Görevlere göre yetkiler</b><br>Herkes duruşma takvimini, yakın tarihli işleri ve bütün görevleri görür, bütün bildirimleri alır. Yönetici ayrıca ekip ve kodları yönetir; yönetici, avukat ve sekreter başkasına iş verebilir.</div>
    <div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme">Kaydet</button></div></form>`);
  const f = $("#f", p);
  f.onsubmit = async (e) => {
    e.preventDefault();
    await mesgul($("button:not([data-kapat])", f), async () => {
      try {
        const v = formVeri(f); delete v.foto_dosya;
        if (f.foto_dosya.files[0]) { const foto = await fotoYukle(f.foto_dosya.files[0]); if (foto) v.foto = foto; }
        const r = await api("kisi_kaydet", { id: k.id, ...v });
        p.remove(); await ekipEkrani();
        if (!k.id) { toast("Kişi eklendi."); kodPaylas({ ...formVeri(f), ad: f.ad.value, telefon: f.telefon.value, kod: r.kod }); }
        if (k.id === S.kisi.id) baslat();
      } catch (er) { hata(er); }
    });
  };
}
window.kisiForm = kisiForm;

// ---------- Büro bilgileri (müvekkile, adliyeye, tebligata verilecek bilgiler) ----------
// WhatsApp'ta "kime göndereyim" listesini açar, metin hazır gelir
const waPaylas = (metin) => "https://wa.me/?text=" + encodeURIComponent(metin);
// Android'de telefonda hem bireysel hem İşletme WhatsApp'ı varsa: her zaman BİREYSEL WhatsApp açılsın (Kurucu Avukat, 2026-12-22).
// Uygulamadaki bütün wa.me tuşlarını yakalar; bireysel WhatsApp yüklü değilse eski adrese (wa.me) düşer.
document.addEventListener("click", (e) => {
  const a = e.target.closest?.('a[href^="https://wa.me/"]');
  if (!a || !/Android/i.test(navigator.userAgent)) return;
  e.preventDefault();
  const u = new URL(a.href), tel = u.pathname.replace(/\D/g, ""), metin = u.searchParams.get("text");
  const q = [tel && "phone=" + tel, metin && "text=" + encodeURIComponent(metin)].filter(Boolean).join("&");
  location.href = `intent://send/?${q}#Intent;scheme=whatsapp;package=com.whatsapp;S.browser_fallback_url=${encodeURIComponent(a.href)};end`;
}, true);
// Yan yana iki tuş: solda kopyala, sağda WhatsApp'tan gönder
const ikiliTus = (kopya, etiket, gonderilecek = kopya) => `<div class="buro-eposta-tuslar">
  <button class="vekalet-kopya" data-kopya="${h(kopya)}">${etiket}</button>
  <a class="vekalet-kopya wa" href="${waPaylas(gonderilecek)}" target="_blank" rel="noopener">${ILETISIM_IKON.wa} WhatsApp</a></div>`;
function buroEkrani() {
  const b = BURO_BILGI;
  // Tek ekrana sığar (Android, iPhone, küçük ekranlı telefonlar): yazı boyu ekrana göre kendiliğinden küçülür
  sayfa("Büro Bilgileri", `<div class="buro buro-tek" id="buro">
    <div class="gun-baslik">Adres</div>
    <div class="kart buro-iletisim" style="cursor:default"><div class="buro-adres">${h(b.adres)}</div>
      ${ikiliTus(b.adres, "📋 Adresi kopyala", `${b.adres}\n📍 ${b.harita}`)}</div>
    <div class="gun-baslik">İletişim</div>
    ${b.telefonlar.slice(0, 1).map((t) => `<div class="kart" style="cursor:default"><div class="buro-eposta-tuslar buro-satir"><b>${h(t)}</b><a class="vekalet-kopya" href="tel:${t.replace(/\s/g, "")}">📞 Ara</a></div></div>`).join("")}
    <div id="buro-gizli"></div></div>`);
  document.body.classList.add("buro-acik");
  const sigdir = () => {
    const kok = $("#buro");
    if (!kok) return;
    const tasiyor = () => document.documentElement.scrollHeight > window.innerHeight + 1;
    let boy = 16;
    kok.style.fontSize = boy + "px";
    while (tasiyor() && boy > 9) { boy -= 0.5; kok.style.fontSize = boy + "px"; }
  };
  window.onresize = sigdir;
  sigdir();
  const kopyaBagla = (kok) => $$("[data-kopya]", kok).forEach((d) => d.onclick = async () => {
    try { await navigator.clipboard.writeText(d.dataset.kopya); toast("Kopyalandı."); } catch { toast("Kopyalanamadı.", true); }
  });
  kopyaBagla(document);
  // Vekâletname bilgileri ve IBAN: herkese açık kodda değil, sunucudan gelir
  api("buro_gizli").then(({ vekalet, iban }) => {
    const k = $("#buro-gizli");
    if (!k) return;
    let html = "";
    if (vekalet?.avukatlar?.length) {
      // Kurucu Avukatın istediği düzen: her avukat 3 satır, aralarında boş satır, en altta adres (kopyalanınca da aynen korunur)
      const tumu = vekalet.avukatlar.map((a) => `${a.ad}\nTC No: ${a.tc}\nBaro Sicil No: ${a.sicil}`).join("\n\n") + `\n\n${vekalet.adres}`;
      html += `<div class="gun-baslik">Vekâletname bilgileri</div>
        <div class="kart vekalet-toplu" style="cursor:default"><span class="vekalet-metin">${h(tumu)}</span>
          ${ikiliTus(tumu, "📋 Tümünü kopyala")}</div>`;
    }
    // Büro e-postası ayrı bölüm: Vekâletname bilgileri ile IBAN arasında (Kurucu Avukat, 2026-12-22)
    html += `<div class="gun-baslik">Büro e-postası</div>
      <div class="kart buro-eposta-kart" style="cursor:default"><div class="buro-eposta-tuslar buro-satir"><b class="eposta">${h(b.eposta)}</b><a class="vekalet-kopya" href="mailto:${b.eposta}">✉️ E-posta yaz</a></div></div>`;
    if (iban?.iban) html += `<div class="gun-baslik">IBAN</div>
      <div class="kart vekalet-toplu" style="cursor:default"><span class="iban">${h(iban.iban)}</span>
        ${iban.sahibi ? `<span class="alt" style="display:block">${h(iban.sahibi)}</span>` : ""}
        ${ikiliTus(iban.iban.replace(/\s/g, ""), "📋 IBAN'ı kopyala", (iban.sahibi ? iban.sahibi + "\n" : "") + "IBAN: " + iban.iban)}</div>`;
    k.innerHTML = html;
    kopyaBagla(k);
    sigdir();
  }).catch(() => {});
}

// ---------- Ekip: personelin iletişim bilgileri (ana ekrandaki Ekip kutusu) ----------
// Kaydırmadan tek ekrana sığar: her kişi bir satır, sağda yuvarlak WhatsApp / Ara / SMS / E-posta düğmeleri
const ILETISIM_IKON = {
  wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.2z"/></svg>',
  tel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
  sms: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  ep: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4.5" width="19" height="15" rx="2"/><path d="m3 6 9 7 9-7"/></svg>',
};
async function personelEkrani() {
  sayfa("Ekip Rehberi", `<div class="ekip-liste" id="ekip-liste">${bos("⏳", "Yükleniyor…")}</div>`);
  document.body.classList.add("tek-ekran");
  const sigdir = () => { const m = $("#icerik"), u = $(".ust"); if (m && u && document.body.classList.contains("tek-ekran")) m.style.height = `calc(100dvh - ${Math.round(u.getBoundingClientRect().bottom + window.scrollY)}px)`; };
  sigdir(); window.onresize = sigdir;
  try {
    const { kisiler } = await api("rehber");
    const k = $("#ekip-liste");
    if (!k) return;
    k.innerHTML = ekipSatirlari(kisiler);
  } catch (e) { hata(e); }
}
// Her kişi tek satır: resim, ad/unvan/telefon/e-posta, sağda WhatsApp ve Ara (Ekip Rehberi ve sohbetteki ekip listesi)
// Mesaj tuşu: uygulama içinde o kişiyle birebir (özel) yazışmayı açar
function ekipSatirlari(kisiler, { mesaj = true } = {}) {
  return kisiler.map((x) => {
      const n = telUluslararasi(x.telefon), eposta = x.eposta || kisiEposta(x.ad);
      const tus = (cls, href, ad, var_ = !!n) => var_
        ? `<a class="ek-tus ${cls}" href="${href}" ${cls === "wa" ? 'target="_blank" rel="noopener"' : ""} aria-label="${ad} · ${h(x.ad)}" title="${ad}">${ILETISIM_IKON[cls]}<span class="ek-tus-ad">${ad}</span></a>`
        : `<span class="ek-tus pasif" title="${ad}: bilgi girilmemiş">${ILETISIM_IKON[cls]}<span class="ek-tus-ad">${ad}</span></span>`;
      return `<div class="ek-satir">
        ${avatar(x, 46)}
        <div class="ek-bilgi"><b>${h(x.ad)}${x.id === S.kisi.id ? " <small>(siz)</small>" : ""}</b><span>${h(x.unvan || ROL_AD[x.rol])}${x.telefon ? " · " + h(telGoster(x.telefon)) : ""}</span>${eposta ? `<a class="ek-eposta" href="mailto:${h(eposta)}">✉️ ${h(eposta)}</a>` : ""}</div>
        <div class="ek-tuslar ${mesaj && x.id !== S.kisi.id ? "uclu" : ""}">${tus("wa", `https://wa.me/${n}`, "WhatsApp")}${mesaj && x.id !== S.kisi.id ? `<a class="ek-tus msj" href="#sohbet-${x.id}" data-ozel="${x.id}" aria-label="Uygulama içinden özel mesaj · ${h(x.ad)}" title="Özel mesaj">${OZEL_LOGO}</a>` : ""}${tus("tel", `tel:+${n}`, "Ara")}</div>
      </div>`;
    }).join("");
}

// ---------- Personel rehberi: fotoğraf, ad soyad, WhatsApp / Ara / SMS ----------
// Türkiye cep numarası uluslararası biçime: 0532 123 45 67 → 905321234567
function telUluslararasi(t) {
  let d = String(t || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "90" + d.slice(1);
  else if (d.length === 10) d = "90" + d;
  return d.length >= 11 ? d : "";
}
// Ekranda tek biçim: 05334706447 / +905445242310 → 0533 470 64 47
function telGoster(t) {
  const n = telUluslararasi(t);
  if (!n.startsWith("90") || n.length !== 12) return String(t || "");
  const y = "0" + n.slice(2);
  return `${y.slice(0, 4)} ${y.slice(4, 7)} ${y.slice(7, 9)} ${y.slice(9)}`;
}
const basHarfler = (ad) => ad.replace(/^(Stj\.?\s*)?(Av\.?\s*)/i, "").split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join("").toLocaleUpperCase("tr");
const avatar = (k, boy = 64) => k.foto_adres
  ? `<img class="avatar" src="${h(k.foto_adres)}" alt="${h(k.ad)}" style="width:${boy}px;height:${boy}px">`
  : `<span class="avatar bos-avatar" style="width:${boy}px;height:${boy}px;font-size:${Math.round(boy * .36)}px">${h(basHarfler(k.ad))}</span>`;
function rehberHtml(kisiler) {
  return kisiler.map((x) => {
      const n = telUluslararasi(x.telefon);
      const tus = (cls, href, ik, ad) => n
        ? `<a class="iletisim-tus ${cls}" href="${href}" ${cls === "wa" ? 'target="_blank" rel="noopener"' : ""} aria-label="${ad} · ${h(x.ad)}">${ik}<span>${ad}</span></a>`
        : `<span class="iletisim-tus pasif" title="Telefon numarası girilmemiş">${ik}<span>${ad}</span></span>`;
      return `<div class="kart kisi-kart" style="cursor:default">
        ${avatar(x, 46)}
        <div class="kisi-bilgi"><div class="baslik">${h(x.ad)}${x.id === S.kisi.id ? " (siz)" : ""}</div><div class="alt">${h(x.unvan || ROL_AD[x.rol])}${x.telefon ? " · " + h(telGoster(x.telefon)) : ""}</div>${(x.eposta || kisiEposta(x.ad)) ? `<a class="kisi-eposta" href="mailto:${h(x.eposta || kisiEposta(x.ad))}">✉️ ${h(x.eposta || kisiEposta(x.ad))}</a>` : ""}
          <div class="iletisim">
            ${tus("wa", `https://wa.me/${n}`, '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.2z"/></svg>', "WhatsApp")}
            ${tus("tel", `tel:+${n}`, '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>', "Ara")}
          </div></div></div>`;
    }).join("") + (benMi("kurucu") ? `<div class="bilgi">Çalışanların fotoğraf ve telefonunu <b>Yönetim › Ekip ve Kodlar › Düzenle</b>'den ekleyebilirsiniz.</div>`
      : "");
}

// Ekip fotoğrafı: önce kırpma ekranı (sürükle, iki parmakla ya da çubukla büyüt), sonra 480x480 JPEG yüklenir.
// Vazgeçilirse null döner.
async function fotoYukle(dosya) {
  const resim = await createImageBitmap(dosya).catch(() => null);
  if (!resim) throw new Error("Fotoğraf açılamadı. JPG ya da PNG seçin.");
  const blob = await fotoKirp(resim);
  if (!blob) return null;
  return (await yukle(new File([blob], "foto.jpg", { type: "image/jpeg" }))).yol;
}
function fotoKirp(resim) {
  return new Promise((bitir) => {
    const p = document.createElement("div");
    p.className = "kirp";
    p.innerHTML = `<div class="kirp-ust">Fotoğrafı sürükleyin, büyütmek için iki parmakla açın</div>
      <div class="kirp-alan"><canvas></canvas><div class="kirp-cerceve"></div></div>
      <div class="kirp-alt"><span>－</span><input type="range" min="1" max="5" step="0.01" value="1" aria-label="Büyüt"><span>＋</span></div>
      <div class="kirp-tuslar"><button type="button" class="dugme ikincil" data-k="vazgec">Vazgeç</button><button type="button" class="dugme" data-k="tamam">Kırp ve kaydet</button></div>`;
    document.body.append(p);
    const alan = $(".kirp-alan", p), c = $("canvas", p), cx = c.getContext("2d"), cubuk = $("input", p);
    const oran = window.devicePixelRatio || 1;
    let K = 0, olcek = 1, enAz = 1, x = 0, y = 0; // K: kare kenarı (css px); x,y: resmin sol üstü
    const kur = () => {
      K = alan.clientWidth; c.width = c.height = K * oran; c.style.width = c.style.height = K + "px";
      enAz = K / Math.min(resim.width, resim.height); olcek = enAz;
      x = (K - resim.width * olcek) / 2; y = (K - resim.height * olcek) / 2; ciz();
    };
    const sinirla = () => {
      const w = resim.width * olcek, hh = resim.height * olcek;
      x = Math.min(0, Math.max(K - w, x)); y = Math.min(0, Math.max(K - hh, y));
    };
    const ciz = () => { sinirla(); cx.setTransform(oran, 0, 0, oran, 0, 0); cx.fillStyle = "#000"; cx.fillRect(0, 0, K, K); cx.drawImage(resim, x, y, resim.width * olcek, resim.height * olcek); };
    const yakinlas = (yeni, ox = K / 2, oy = K / 2) => {
      yeni = Math.max(enAz, Math.min(enAz * 5, yeni));
      x = ox - (ox - x) * (yeni / olcek); y = oy - (oy - y) * (yeni / olcek); olcek = yeni;
      cubuk.value = String(olcek / enAz); ciz();
    };
    // Dokunma: bir parmak sürükler, iki parmak büyütür
    const parmak = new Map(); let onceki = null;
    const konum = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); parmak.set(e.pointerId, konum(e)); onceki = null; };
    c.onpointermove = (e) => {
      if (!parmak.has(e.pointerId)) return;
      const [ax, ay] = parmak.get(e.pointerId), [bx, by] = konum(e);
      parmak.set(e.pointerId, [bx, by]);
      if (parmak.size === 1) { x += bx - ax; y += by - ay; ciz(); }
      else if (parmak.size === 2) {
        const [[p1x, p1y], [p2x, p2y]] = [...parmak.values()];
        const mesafe = Math.hypot(p2x - p1x, p2y - p1y);
        if (onceki) yakinlas(olcek * mesafe / onceki, (p1x + p2x) / 2, (p1y + p2y) / 2);
        onceki = mesafe;
      }
    };
    c.onpointerup = c.onpointercancel = (e) => { parmak.delete(e.pointerId); onceki = null; };
    c.onwheel = (e) => { e.preventDefault(); const [ox, oy] = konum(e); yakinlas(olcek * (e.deltaY < 0 ? 1.1 : 0.9), ox, oy); };
    cubuk.oninput = () => yakinlas(enAz * +cubuk.value);
    const kapat = (sonuc) => { p.remove(); window.removeEventListener("resize", kur); bitir(sonuc); };
    $("[data-k=vazgec]", p).onclick = () => kapat(null);
    $("[data-k=tamam]", p).onclick = () => {
      const o = document.createElement("canvas"); o.width = o.height = 480;
      const k = 480 / K;
      o.getContext("2d").drawImage(resim, x * k, y * k, resim.width * olcek * k, resim.height * olcek * k);
      o.toBlob((b) => kapat(b), "image/jpeg", 0.88);
    };
    window.addEventListener("resize", kur);
    requestAnimationFrame(kur);
  });
}

// ---------- Ayarlar ----------
function ayarlarEkrani() {
  if (!benMi("kurucu")) return git(""); // Ayarlar yalnızca Kurucu Avukatta (2026-12-04)
  const izin = "Notification" in window ? Notification.permission : "yok";
  const tema = depo.al("ca_tema") || "oto";
  sayfa("Yönetim", `
    <div class="kart kisi-kart" style="cursor:default" id="profil">
      <span id="profil-foto">${avatar({ ad: S.kisi.ad }, 72)}</span>
      <div class="kisi-bilgi"><div class="baslik">${h(S.kisi.ad)}</div><div class="alt">${h([...new Set([S.kisi.unvan, ROL_AD[S.kisi.rol]].filter(Boolean))].join(" · "))}</div>
        <div class="dugmeler" style="margin-top:8px"><button class="dugme ikincil" id="foto-sec">📷 Fotoğraf</button><button class="dugme ikincil" id="tel-duz">📱 Telefon</button></div></div>
      <input type="file" id="foto-dosya" accept="image/*" hidden>
    </div>
    ${benMi("kurucu") ? `<button class="kart ekip-git" onclick="git('ekip')"><span class="ik">${IKON.ekip}</span><span><b>Ekip ve Kodlar</b><br><small>Kişiler, giriş kodları, kimin bildirimi açık</small></span><span style="margin-left:auto;font-size:22px;color:var(--soluk)">›</span></button>` : ""}
    <div class="gun-baslik">Ekip fotoğrafları</div>
    <div class="foto-izgara" id="foto-izgara">${bos("⏳", "Yükleniyor…")}</div>
    <input type="file" id="ekip-foto" accept="image/*" hidden>
    <div class="gun-baslik">Bildirimler</div>
    <div class="kart" style="cursor:default">
      ${izin === "granted" ? "✅ Bildirimler açık. Duruşma hatırlatmaları, yeni işler, duyurular ve sohbet mesajları bu telefona gelir."
        : izin === "denied" ? "⛔ Bildirimler bu telefonda engellenmiş. Telefonun Ayarlar › Bildirimler bölümünden bu uygulamaya izin verin."
        : izin === "yok" ? "Bu tarayıcı bildirim desteklemiyor. iPhone'da önce Paylaş › Ana Ekrana Ekle ile uygulamayı kurun, sonra oradan açın."
        : "Bildirimler kapalı. Duruşma hatırlatmalarını kaçırmamak için açın."}
      <div class="dugmeler">${izin !== "granted" && izin !== "yok" ? `<button class="dugme" id="bildirim-ac">🔔 Bildirimleri aç</button>` : ""}
      ${izin === "granted" ? `<button class="dugme ikincil" id="deneme">Deneme bildirimi gönder</button>` : ""}</div>
    </div>
    <div class="gun-baslik">Görünüm</div>
    <div class="secenekler">${[["oto", "Telefona göre"], ["light", "Açık"], ["dark", "Koyu"]].map(([k, a]) => `<label><input type="radio" name="tema" value="${k}" ${tema === k ? "checked" : ""}><span>${a}</span></label>`).join("")}</div>
    <div class="gun-baslik">Telefona kurma</div>
    <div class="kart" style="cursor:default;font-size:15px">
      <b>iPhone:</b> Safari'de bu sayfayı açın › alttaki Paylaş (□↑) › <i>Ana Ekrana Ekle</i>.<br>
      <b>Android:</b> Chrome'da sağ üst ⋮ › <i>Ana ekrana ekle</i> ya da <i>Uygulamayı yükle</i>.<br>
      <b>Bilgisayar:</b> Chrome/Edge adres çubuğundaki ⊕ simgesi › <i>Yükle</i>.
    </div>
    <div class="dugmeler"><button class="dugme tehlike tam" id="cikis">Bu telefonda oturumu kapat</button></div>
    <p class="alt" style="text-align:center;color:var(--soluk);font-size:13px;margin-top:24px">${BURO} Hukuk Bürosu Asistanı · sürüm ${window.SURUM || "1"}</p>`);
  // Profil: kendi fotoğrafı ve telefonu (Ekip Sohbeti'nde grup adına dokununca açılan personel listesinde görünür)
  api("rehber").then(({ kisiler }) => {
    const ben = kisiler.find((x) => x.id === S.kisi.id);
    S.benTelefon = ben?.telefon || "";
    if (ben && $("#profil-foto")) $("#profil-foto").innerHTML = avatar(ben, 72);
  }).catch(() => {});
  $("#foto-sec").onclick = () => $("#foto-dosya").click();
  $("#foto-dosya").onchange = async (e) => {
    const d = e.target.files[0]; e.target.value = "";
    if (!d) return;
    try { const foto = await fotoYukle(d); if (!foto) return; await api("profil_guncelle", { foto }); toast("Fotoğrafınız güncellendi."); ayarlarEkrani(); } catch (er) { hata(er); }
  };
  $("#tel-duz").onclick = () => {
    const p = pencere(`<form id="f"><h2>Cep telefonunuz</h2>
      <label class="alan"><span>Numara (WhatsApp, arama ve SMS için)</span><input name="telefon" type="tel" value="${h(S.benTelefon || "")}" placeholder="05xx xxx xx xx"></label>
      <div class="dugmeler"><button type="button" class="dugme ikincil" data-kapat>Vazgeç</button><button class="dugme">Kaydet</button></div></form>`);
    $("#f", p).onsubmit = async (e) => {
      e.preventDefault();
      try { await api("profil_guncelle", { telefon: e.target.telefon.value }); p.remove(); toast("Telefonunuz kaydedildi."); ayarlarEkrani(); } catch (er) { hata(er); }
    };
  };
  // Ekip fotoğrafları: kişiye dokun → fotoğraf seç → Ekip ve sohbette görünür
  const fotoIzgara = async () => {
    try {
      const { kisiler } = await api("rehber");
      const k = $("#foto-izgara");
      if (!k) return;
      k.innerHTML = kisiler.map((x) => `<button class="foto-kisi" data-foto-kisi="${x.id}">${avatar(x, 72)}<span class="foto-degistir">📷</span><b>${h(hitap(x.ad).replace(/^Av\.\s*/, ""))}</b></button>`).join("");
      $$("[data-foto-kisi]", k).forEach((b) => b.onclick = () => { $("#ekip-foto").dataset.kisi = b.dataset.fotoKisi; $("#ekip-foto").click(); });
    } catch (e) { hata(e); }
  };
  $("#ekip-foto").onchange = async (e) => {
    const d = e.target.files[0], id = +e.target.dataset.kisi; e.target.value = "";
    if (!d || !id) return;
    try { const foto = await fotoYukle(d); if (!foto) return; await api("kisi_foto", { id, foto }); toast("Fotoğraf güncellendi."); fotoIzgara(); } catch (er) { hata(er); }
  };
  fotoIzgara();
  $("#bildirim-ac") && ($("#bildirim-ac").onclick = async () => { await bildirimAc(); ayarlarEkrani(); });
  $("#deneme") && ($("#deneme").onclick = async () => { try { const r = await api("deneme_bildirim"); toast(r.gonderilen ? "Bildirim gönderildi." : "Bildirim gönderilemedi; bildirimleri kapatıp yeniden açın.", !r.gonderilen); } catch (e) { hata(e); } });
  $$("[name=tema]").forEach((r) => r.onchange = () => { depo.yaz("ca_tema", r.value === "oto" ? null : r.value); temaUygula(); });
  $("#cikis").onclick = async () => {
    if (!(await onayla("Bu telefonda oturum kapatılsın mı? Tekrar girmek için kodunuz gerekir.", "Oturumu kapat"))) return;
    try { await api("cikis"); } catch {}
    depo.yaz("ca_anahtar", null); S.kisi = null; location.hash = ""; girisEkrani();
  };
}
// Yazışmaların yazı boyutu: sohbet › ⋮ › Yazı boyutu, yalnız bu telefonda (Kurucu Avukat, 2027-01-02)
const YAZI_BOYU = { normal: ["Normal", 1], buyuk: ["Büyük", 1.15], cok: ["Çok Büyük", 1.32] };
const yaziBoyu = () => YAZI_BOYU[depo.al("ca_yazi")] ? depo.al("ca_yazi") : "buyuk";
const yaziBoyuUygula = () => document.documentElement.style.setProperty("--sb-oran", YAZI_BOYU[yaziBoyu()][1]);
function yaziBoyuPenceresi() {
  const p = pencere(`<h2>🔠 Yazı Boyutu</h2><div class="sb-menu">${Object.entries(YAZI_BOYU).map(([k, [ad, oran]]) =>
    `<button data-yb="${k}" style="font-size:${17.5 * oran}px">${k === yaziBoyu() ? "✅" : "⚪"} ${ad}</button>`).join("")}</div>
    <div class="alt" style="margin-top:10px">Yalnız bu telefondaki yazışmaları etkiler.</div>`);
  $$("[data-yb]", p).forEach((b) => b.onclick = () => { depo.yaz("ca_yazi", b.dataset.yb); yaziBoyuUygula(); p.remove(); });
}
function temaUygula() {
  yaziBoyuUygula();
  const t = depo.al("ca_tema");
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
}

// ---------- Bildirim aboneliği ----------
const anahtarCevir = (b64) => { const p = "=".repeat((4 - (b64.length % 4)) % 4); const r = atob((b64 + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };
async function aboneOl() {
  if (DEMO || !S.vapid || !("serviceWorker" in navigator) || !("PushManager" in window)) return false;
  const kayit = await navigator.serviceWorker.ready;
  let a = await kayit.pushManager.getSubscription();
  if (!a) a = await kayit.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: anahtarCevir(S.vapid) });
  await api("abone_ol", { abonelik: a.toJSON() });
  return true;
}
async function bildirimAc() {
  if (!("Notification" in window)) return toast("Bu tarayıcı bildirim desteklemiyor.", true);
  const izin = await Notification.requestPermission();
  if (izin !== "granted") return toast("Bildirim izni verilmedi.", true);
  try { await aboneOl(); toast("Bildirimler açıldı."); } catch (e) { hata(e); }
}
function bildirimYenile() {
  if ("Notification" in window && Notification.permission === "granted") aboneOl().catch(() => {});
}

// ---------- Açılış ----------
try { localStorage.removeItem("ca_cizgi"); } catch {} // ca-v90'ın telefonda sakladığı fotoğraf çizimleri; artık kullanılmıyor
temaUygula();
let acilisSurumu = null, surumDenetleniyor = false; // sürüm denetimi (aşağıda); ilk çağrıdan önce tanımlı olmalı
if ("serviceWorker" in navigator && location.protocol.startsWith("http") && !DEMO) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.tip !== "bildirim") return;
    const ekran = location.hash.slice(1).split("-")[0];
    if (String(e.data.sayfa || "").startsWith("sohbet") && ekran === "sohbet") { if ($("#sohbet")) sohbetYenile(); ozelUyariGuncelle().catch(() => {}); sohbetListeYenile().catch(() => {}); }
    else if (!ekran || ekran === "ana") anaEkran();
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { navigator.serviceWorker.controller?.postMessage({ tip: "temizle" }); surumDenetle(); } });
  surumDenetle();
}
document.addEventListener("visibilitychange", () => { if (document.hidden) { arkaPlanaGecti(); if (!gizlenmeAyri) donusteAnaEkran(); /* çıkarken ana ekrana geçilir: geri gelince eski ekran görünmez */ } else if (!donusteAnaEkran() && !DEMO) onePlanaGeldi(); });
// Uygulama öne gelince ekran beklemeden yenilenir: yeni mesaj sayısı ve yanıp sönen uyarılar hemen görünür
function onePlanaGeldi() {
  if (!S.kisi) return;
  const ekran = location.hash.slice(1).split("-")[0];
  if (!ekran || ekran === "ana") anaEkran();
  else if (ekran === "sohbet") { if ($("#sohbet")) sohbetYenile(); ozelUyariGuncelle().catch(() => {}); sohbetListeYenile().catch(() => {}); }
}
// ---------- Yeni sürüm denetimi ----------
// Telefonda "kapatıp açmak" çoğu zaman uygulamayı yeniden yüklemez (arka planda kaldığı yerden sürer).
// Uygulama her açılışta ve her ön plana gelişinde yayındaki sürüme bakar; yeni sürüm varsa kendini yeniler.
async function surumDenetle() {
  if (surumDenetleniyor) return;
  surumDenetleniyor = true;
  try {
    const t = await (await fetch("sw.js?t=" + Date.now(), { cache: "no-store" })).text();
    const s = (t.match(/SURUM = "([^"]+)"/) || [])[1];
    if (!s) return;
    if (!acilisSurumu) { acilisSurumu = window.SURUM = s; return; }
    if (s !== acilisSurumu) {
      const kayit = await navigator.serviceWorker?.getRegistration();
      await kayit?.update().catch(() => {});
      if (location.hash.length > 1 && !location.hash.endsWith("-b")) adresYaz(location.hash.slice(1) + "-b"); // güncelleme, açık ekranı değiştirmesin
      location.reload();
    }
  } catch {} finally { surumDenetleniyor = false; }
}
if (DEMO) {
  const s = document.createElement("script");
  s.src = "demo.js";
  s.onload = demoBaslat;
  document.head.append(s);
} else {
  if (!bildirimIsareti() && location.hash.length > 1) adresYaz(""); // önceki açılıştan kalan ekran değil, ana ekran
  paylasimVarMi().then((v) => { if (v) { bildirimdenAn = Date.now(); adresYaz("paylas"); } baslat(); }); // Paylaş menüsünden gelindiyse
}

// Ekran görüntüsü / tanıtım için: ?demo&rol=kurucu doğrudan girer
async function demoBaslat() {
  const rol = ARAMA.get("rol");
  if (rol && ROL_AD[rol]) {
    const r = await window.DEMO_API({ eylem: "giris", kod: "demo-" + rol });
    depo.yaz("ca_anahtar", r.anahtar);
  }
  baslat();
}
