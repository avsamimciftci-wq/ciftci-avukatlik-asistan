// İcra Profesörü yedeğindeki yeni zabıt/tensip/karar/rapor belgelerinden süre çıkarır (yalnızca bu makinede).
//   node sure_cikar.js <yedek.backup> <sureler.json> [--ilk-gun=YYYY-AA-GG]
// Daha önce okunan belgeler sureler.json'da işaretlidir, yeniden okunmaz. Belge metni saklanmaz (PDF yalnızca okunurken geçici dosyadır);
// sureler.json'da yalnızca belge kimliği, dava kimliği, belge türü, tarihler ve süre başlığı durur.
"use strict";
const { spawn, spawnSync } = require("child_process"), fs = require("fs"), rl = require("readline"), zlib = require("zlib");
const { sonGun, sureleriBul } = require("./sure_kurallari.js");
const PG = "C:/Program Files/PostgreSQL/9.5/bin/pg_restore.exe";
const PDF = ["C:/Program Files/Git/ucrt64/bin/pdftotext.exe", "C:/Program Files/Git/mingw64/bin/pdftotext.exe"].find((x) => fs.existsSync(x));
const [yedek, cikti] = process.argv.slice(2);
const ilk = (process.argv.find((x) => x.startsWith("--ilk-gun=")) || "").split("=")[1] || new Date(Date.now() - 100 * 864e5).toISOString().slice(0, 10);
const kucuk = (s) => s.trim().toLocaleLowerCase("tr-TR");
const TUR = [["zapt", /^(duruşma|ön inceleme) zaptı$/], ["tensip", /tensip zaptı$/], ["arakarar", /^ara karar(lar)?( evrakı)?$/],
  ["karar", /^(gerekçeli karar|ek karar)( evrakı)?$|^karar ilamı$/], ["rapor", /^bilirkişi raporu$/]];

function satirlar(tablolar, f) { // küçük tablolar: satır satır
  return new Promise((ok, no) => {
    const p = spawn(PG, ["-a", ...tablolar.flatMap((t) => ["-t", t]), yedek]); let tab = null, sut, hata = "";
    p.stderr.on("data", (d) => (hata += d)); let kod, bitti = false; const son = () => { if (bitti && kod !== undefined) kod ? no(new Error("pg_restore: " + hata.slice(0, 200))) : ok(); };
    p.on("close", (k) => { kod = k; son(); });
    rl.createInterface({ input: p.stdout, crlfDelay: Infinity }).on("line", (l) => {
      if (!tab) { if (l.startsWith("COPY ")) { tab = l.split(" ")[1].slice(7); sut = l.match(/\((.*)\) FROM/)[1].split(", "); } return; }
      if (l === "\\.") { tab = null; return; }
      const o = {}; l.split("\t").forEach((v, i) => (o[sut[i]] = v === "\\N" ? "" : v)); f(tab, o);
    }).on("close", () => { bitti = true; son(); });
  });
}
function zipIcerik(b) {
  const i = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); if (i < 0) return "";
  let p = b.readUInt32LE(i + 16), n = b.readUInt16LE(i + 10);
  while (n--) {
    const m = b.readUInt16LE(p + 10), cs = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), of = b.readUInt32LE(p + 42);
    if (/content\.xml$/i.test(b.toString("utf8", p + 46, p + 46 + nl))) {
      const s = of + 30 + b.readUInt16LE(of + 26) + b.readUInt16LE(of + 28), d = b.subarray(s, s + cs); return (m ? zlib.inflateRawSync(d) : d).toString("utf8");
    }
    p += 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return "";
}
function pdfMetni(d) { // pdftotext dosya ister: sonuç klasöründe geçici dosya, hemen silinir
  const g = cikti + ".gecici.pdf";
  try { fs.writeFileSync(g, d); return (spawnSync(PDF, ["-enc", "UTF-8", g, "-"], { maxBuffer: 64e6, timeout: 30000, windowsHide: true }).stdout || "").toString("utf8"); }
  finally { fs.rmSync(g, { force: true }); }
}
function metin(d) {
  let x = "";
  if (d[0] === 0x50 && d[1] === 0x4b) x = zipIcerik(d);
  else if (d.toString("latin1", 0, 4) === "%PDF") { if (PDF) x = pdfMetni(d); }
  else x = d.toString("utf8");
  const c = x.match(/<!\[CDATA\[([\s\S]*?)\]\]>/); x = (c ? c[1] : x.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  return x.length >= 100 ? x : "";
}
function belgeleriOku(istenen, f) { // büyük tablo: bayt akışı, yalnızca istenenler çözülür
  return new Promise((ok, no) => {
    const p = spawn(PG, ["-a", "-t", "evraklaruyapdosya", yedek]); let par = [], sut = null, kaldi = istenen.size; p.stderr.resume();
    const isle = (b) => {
      if (!sut) { if (b.length < 2000) { const m = b.toString("utf8").match(/^COPY \S+ \((.*)\) FROM/); if (m) sut = m[1].split(", "); } return; }
      const a = b.indexOf(9); if (a < 0) return; const k = b.toString("latin1", a).split("\t"), id = k[sut.indexOf("evrak_id_kisa")];
      if (!istenen.has(id)) return; istenen.delete(id); kaldi--;
      let x = ""; try { x = metin(Buffer.from(b.toString("latin1", 0, a).replace(/\\[rnt]/g, ""), "base64")); } catch {} f(id, x);
    };
    p.stdout.on("data", (c) => {
      let i = 0, j; while ((j = c.indexOf(10, i)) >= 0) { par.push(c.subarray(i, j)); isle(par.length === 1 ? par[0] : Buffer.concat(par)); par = []; i = j + 1; }
      if (i < c.length) par.push(c.subarray(i)); if (!kaldi) p.kill(); // hepsi bulundu, gerisini okuma
    });
    p.on("close", (k) => (k && kaldi ? no(new Error("pg_restore kodu " + k)) : ok()));
  });
}
(async () => {
  const durum = fs.existsSync(cikti) ? JSON.parse(fs.readFileSync(cikti, "utf8")) : { belgeler: {} };
  const E = {}, B = {}, arsiv = new Set(), durusma = {};
  await satirlar(["evraklaruyap", "davalarevraklaruyap", "davalar", "durusmalar"], (t, o) => {
    if (t === "evraklaruyap") { if (o.evrakinonaylandigitarih >= ilk && o.silindi !== "t") E[o.idevraklaruyap] = o; }
    else if (t === "davalarevraklaruyap") B[o.idevraklaruyap] = o.iddavalar;
    else if (t === "davalar") { if (o.arsiv === "t" || o.arsiv2 === "t") arsiv.add(o.iddavalar); }
    else (durusma[o.iddavalar] ??= []).push(o.tarih);
  });
  const is = new Map();
  for (const id in E) {
    const e = E[id], dava = B[id], tur = (TUR.find(([, r]) => r.test(kucuk(e.turu))) || [])[0];
    if (!tur || !dava || arsiv.has(dava) || (durum.belgeler[id] && !durum.belgeler[id].dosyaYok)) continue;
    const onay = e.evrakinonaylandigitarih.slice(0, 10);
    // Zabıtta süre duruşma günü başlar: onaydan önceki 15 gün içindeki son duruşma, yoksa onay günü
    const enErken = new Date(Date.parse(onay) - 15 * 864e5).toISOString().slice(0, 10);
    const dg = tur === "zapt" ? (durusma[dava] || []).filter((x) => x <= onay && x >= enErken).sort().at(-1) : null;
    is.set(id, { tur, dava, belge: e.turu.trim(), tarih: dg || onay, kisa: e.evrak_id_kisa });
  }
  // Dosyası Meşe'ye inmemiş belgeler tek başına uzun taramayı başlatmaz; yeni belge gelince yeniden aranır
  if (![...is].some(([id, x]) => x.tur !== "rapor" && !durum.belgeler[id])) for (const id of [...is.keys()]) if (durum.belgeler[id]) is.delete(id);
  const oku = new Map(); for (const [id, x] of is) if (x.tur !== "rapor" && x.kisa) oku.set(x.kisa, id);
  const metinler = new Map(); const okunan = new Set();
  const bitir = (id, x, m) => {
    const S = []; const koy = (s) => { const g = sonGun(x.tarih, s.miktar, s.birim); S.push({ konu: s.konu, sure: `${s.miktar} ${s.birim}`, kesin: !!s.kesin, taraf: s.taraf || "", baslangic: s.baslangic, son: g.tarih, adliTatil: g.adliTatil, takvimEksik: g.takvimEksik }); };
    const IKI = { miktar: 2, birim: "hafta", baslangic: "teblig" };
    if (x.tur === "rapor") koy({ konu: "Bilirkişi raporuna itiraz / beyan süresi", ...IKI });
    else if (x.tur === "karar") { const k = m ? sureleriBul(m, "karar").filter((s) => /^(İstinaf|Temyiz|İtiraz)/.test(s.konu)) : []; const g = [...new Map(k.map((s) => [s.konu, s])).values()]; if (g.length) g.forEach(koy); else koy({ konu: "Kanun yolu süresi (" + (m ? "kararda süre bulunamadı" : "karar okunamadı") + ")", ...IKI }); }
    else if (m) sureleriBul(m, x.tur).forEach(koy);
    durum.belgeler[id] = { dava: x.dava, belge: x.belge, tarih: x.tarih, okundu: x.tur === "rapor" || !!m, sureler: S };
  };
  for (const [id, x] of is) if (x.tur === "rapor") bitir(id, x, "");
  if (oku.size) await belgeleriOku(new Set(oku.keys()), (k, m) => { const id = oku.get(k); okunan.add(id); bitir(id, is.get(id), m); });
  for (const [id, x] of is) if (x.tur !== "rapor" && !okunan.has(id)) { bitir(id, x, ""); durum.belgeler[id].dosyaYok = true; }
  // 400 günden eski işaretleri at
  const eski = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10); for (const id in durum.belgeler) if (durum.belgeler[id].tarih < eski) delete durum.belgeler[id];
  fs.writeFileSync(cikti + ".yeni", JSON.stringify(durum)); fs.renameSync(cikti + ".yeni", cikti);
  const y = [...is.keys()].map((i) => durum.belgeler[i]).filter(Boolean);
  console.log(`Yeni belge ${is.size} · okunan ${y.filter((b) => b.okundu).length} · okunamayan/inmemiş ${is.size - y.filter((b) => b.okundu).length} · süre ${y.reduce((t, b) => t + b.sureler.length, 0)}${PDF ? "" : " · UYARI: pdftotext yok, PDF okunmadı"}`);
})().catch((h) => { console.error("HATA: " + h.message); process.exit(1); });
