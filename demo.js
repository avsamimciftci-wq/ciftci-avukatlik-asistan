"use strict";
// Deneme sürümü: sunucu yerine tarayıcı içinde çalışan sahte API (örnek veriler, kaydedilmez).
(() => {
  const g = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const zaman = (gun, saat) => new Date(`${g(gun)}T${saat}:00`).toISOString();
  const kisiler = [
    { id: 1, ad: "Av. Samim ÇİFTÇİ", unvan: "Kurucu Avukat", rol: "kurucu", kod: "ca-kur1-demo-0001", telefon: "", aktif: true },
    { id: 2, ad: "Av. Sevda ÇİFTÇİ", unvan: "Kurucu Ortak Avukat", rol: "avukat", kod: "ca-avk2-demo-0002", telefon: "", aktif: true },
    { id: 3, ad: "Av. Mehmet Tahir ÇİFTÇİ", unvan: "Avukat", rol: "avukat", kod: "ca-avk3-demo-0003", telefon: "", aktif: true },
    { id: 4, ad: "Av. Zeynep ARSLAN", unvan: "Avukat", rol: "avukat", kod: "ca-avk4-demo-0004", telefon: "", aktif: true },
    { id: 5, ad: "Av. Burak ŞAHİN", unvan: "Avukat", rol: "avukat", kod: "ca-avk5-demo-0005", telefon: "", aktif: true },
    { id: 6, ad: "Stj. Av. Deniz YILDIZ", unvan: "Stajyer Avukat", rol: "stajyer", kod: "ca-stj6-demo-0006", telefon: "", aktif: true },
    { id: 7, ad: "Stj. Av. Can ÖZTÜRK", unvan: "Stajyer Avukat", rol: "stajyer", kod: "ca-stj7-demo-0007", telefon: "", aktif: true },
    { id: 8, ad: "Sezai AKKAYA", unvan: "Kâtip", rol: "sekreter", kod: "ca-sek8-demo-0008", telefon: "", aktif: true },
    { id: 9, ad: "Fatma ÇELİK", unvan: "Sekreter", rol: "sekreter", kod: "ca-sek9-demo-0009", telefon: "", aktif: true },
    { id: 10, ad: "Hasan AYDIN", unvan: "Mali Müşavir", rol: "muhasebe", kod: "ca-muh0-demo-0010", telefon: "", aktif: true },
  ];
  const ROL_ILK = { kurucu: 1, avukat: 2, stajyer: 6, sekreter: 8, muhasebe: 10 };
  let sira = 100;
  const T = (tur, gun, saat, mahkeme, esas_no, muvekkil, konu, sorumlu_id, durum = "bekliyor", sonuc = "") =>
    ({ id: ++sira, tur, tarih: g(gun), saat, mahkeme, esas_no, muvekkil, konu, sorumlu_id, notlar: "", durum, sonuc, sonraki_id: null, ekleyen_id: 8, created_at: zaman(-10, "09:00") });
  const takvim = [
    T("durusma", -3, "10:40", "Ankara 3. İş Mahkemesi", "2025/812 E.", "Kara Lojistik A.Ş.", "Tanık dinlenecek", 3, "tamamlandi", "Davacı tanıkları dinlendi, bilirkişi incelemesine karar verildi."),
    T("durusma", -1, "14:00", "Ankara 7. Asliye Ticaret", "2026/114 E.", "Yılmaz İnşaat Ltd.", "Ön inceleme", 4),
    T("durusma", 0, "09:30", "Ankara 5. Asliye Hukuk", "2026/245 E.", "Mehmet TEKİN", "Bilirkişi raporuna itiraz", 2),
    T("durusma", 0, "11:15", "Ankara 2. Aile Mahkemesi", "2025/1290 E.", "Selin AKAR", "Boşanma · tanık dinlenecek", 1),
    T("kesin_sure", 0, null, "Ankara BAM 23. HD", "2026/77 E.", "Ege Gıda A.Ş.", "İstinaf cevap dilekçesi son gün", 5),
    T("kesif", 1, "10:00", "Gölbaşı 1. Asliye Hukuk", "2026/31 E.", "Ali VURAL", "Tapu iptal · mahallinde keşif", 6),
    T("durusma", 1, "13:30", "Ankara 12. İcra Hukuk", "2026/402 E.", "Kara Lojistik A.Ş.", "İtirazın kaldırılması", 3),
    T("toplanti", 2, "16:00", "", "", "Yılmaz İnşaat Ltd.", "Müvekkil toplantısı · sözleşme revizyonu", 1),
    T("kesin_sure", 3, null, "Yargıtay 3. HD", "2025/5521 E.", "Mehmet TEKİN", "Temyiz dilekçesi son gün", 2),
    T("durusma", 5, "10:00", "Ankara 4. Tüketici Mahkemesi", "2026/88 E.", "Ayten GÜL", "Ayıplı araç · ön inceleme", 7),
    T("durusma", 8, "09:00", "Ankara 3. İş Mahkemesi", "2026/301 E.", "Hakan POLAT", "İşe iade", 5),
    T("kesif", 12, "11:00", "Polatlı 2. Asliye Hukuk", "2025/644 E.", "Ali VURAL", "Ortaklığın giderilmesi", 4),
    { ...T("durusma", 6, "10:20", "Ankara 9. İcra Hukuk", "2026/518 E.", "Kara Lojistik A.Ş.", "Şikâyet · duruşma", null), kaynak: "icraprof", kaynak_id: "d:1", ekleyen_id: null },
    T("kesif", 0, "10:00", "Ankara 11. Asliye Hukuk", "2026/73 E.", "Ayten GÜL", "Mahallinde keşif", 4),
    T("toplanti", 0, "10:30", "Ankara Arabuluculuk Bürosu", "2026/915", "Hakan POLAT", "Arabuluculuk", 5),
  ];
  const gorevler = [
    { id: 1, baslik: "2026/245 E. bilirkişi raporuna itiraz dilekçesini hazırla", aciklama: "Rapor UYAP'ta, 2 haftalık süre 10. günde.", veren_id: 1, atanan_id: 2, son_tarih: g(2), oncelik: "acil", durum: "acik", yapildi_not: "", yapildi_at: null, created_at: zaman(-2, "10:12") },
    { id: 2, baslik: "Gölbaşı keşfi için keşif avansını yatır", aciklama: "Keşif ücreti + bilirkişi avansı.", veren_id: 1, atanan_id: 6, son_tarih: g(0), oncelik: "acil", durum: "acik", yapildi_not: "", yapildi_at: null, created_at: zaman(-1, "16:40") },
    { id: 3, baslik: "Kara Lojistik vekaletnamesinin aslını müvekkilden al", aciklama: "", veren_id: 3, atanan_id: 8, son_tarih: g(-1), oncelik: "normal", durum: "acik", yapildi_not: "", yapildi_at: null, created_at: zaman(-4, "11:00") },
    { id: 4, baslik: "Adliyeden 2025/812 E. tensip zaptı fotokopisi", aciklama: "", veren_id: 3, atanan_id: 7, son_tarih: g(1), oncelik: "normal", durum: "acik", yapildi_not: "", yapildi_at: null, created_at: zaman(-1, "09:20") },
    { id: 5, baslik: "Ege Gıda istinaf cevabını UYAP'tan gönder", aciklama: "Taslak Sevda Hanımda.", veren_id: 1, atanan_id: 5, son_tarih: g(0), oncelik: "acil", durum: "acik", yapildi_not: "", yapildi_at: null, created_at: zaman(-3, "14:05") },
    { id: 6, baslik: "Aralık ayı vekalet ücreti faturalarını kes", aciklama: "", veren_id: 1, atanan_id: 10, son_tarih: g(4), oncelik: "normal", durum: "acik", yapildi_not: "", yapildi_at: null, created_at: zaman(-1, "12:00") },
    { id: 7, baslik: "Selin AKAR dosyası tanık listesini ver", aciklama: "", veren_id: 1, atanan_id: 4, son_tarih: g(-2), oncelik: "normal", durum: "yapildi", yapildi_not: "UYAP'tan sunuldu.", yapildi_at: zaman(-2, "15:30"), created_at: zaman(-5, "10:00") },
    { id: 8, baslik: "Yılmaz İnşaat toplantısı için sözleşme taslağını yazdır", aciklama: "", veren_id: 1, atanan_id: 9, son_tarih: g(2), oncelik: "normal", durum: "acik", yapildi_not: "", yapildi_at: null, created_at: zaman(0, "08:50") },
  ];
  const duyurular = [
    { id: 1, baslik: "Cuma 17:00 haftalık büro toplantısı", metin: "Bu hafta gündem: yaklaşan kesin süreler ve yeni gelen dosyaların dağıtımı. Herkesin kendi dosya listesini güncellemesini rica ederim.", yol: null, dosya_adi: null, yazan_id: 1, created_at: zaman(0, "08:30") },
    { id: 2, baslik: "UYAP e-imza kartları yenilendi", metin: "Yeni kartlar sekreterlikte, imza karşılığı teslim alınız.", yol: null, dosya_adi: null, yazan_id: 8, created_at: zaman(-3, "11:10") },
  ];
  const gorulme = new Set(["2:1", "2:2", "2:3", "2:8"]);
  const sohbet = [
    { id: 1, kisi_id: 1, metin: "Günaydın, bugün iki duruşmamız var; Sevda Hanım 9:30, ben 11:15'te Aile Mahkemesindeyim.", tur: "metin", yol: null, dosya_adi: null, created_at: zaman(0, "08:05") },
    { id: 2, kisi_id: 6, metin: "Gölbaşı keşif avansını öğleden önce yatırıyorum, makbuzu masraf olarak gireceğim.", tur: "metin", yol: null, dosya_adi: null, created_at: zaman(0, "08:12") },
    { id: 3, kisi_id: 2, metin: "Teşekkürler. Bilirkişi raporu itirazı taslağı hazır, öğlen kontrol ederim.", tur: "metin", yol: null, dosya_adi: null, created_at: zaman(0, "08:20") },
    { id: 4, kisi_id: 8, metin: "Yılmaz İnşaat'tan Kerem Bey aradı, toplantıyı perşembe 16:00 olarak teyit etti.", tur: "metin", yol: null, dosya_adi: null, created_at: zaman(0, "09:02") },
    { id: 5, kisi_id: 6, metin: "", tur: "resim", yol: "logo.png", dosya_adi: "makbuz.jpg", created_at: zaman(0, "11:40") },
    { id: 6, kisi_id: 6, metin: "Keşif avansı yatırıldı 👆", tur: "metin", yol: null, dosya_adi: null, created_at: zaman(0, "11:41"), yanit_id: 2 },
    { id: 7, kisi_id: 1, metin: "Eline sağlık Deniz.", tur: "metin", yol: null, dosya_adi: null, created_at: zaman(0, "11:52"), yanit_id: 6 },
    { id: 8, kisi_id: 2, metin: "", tur: "dosya", yol: "#", dosya_adi: "Bilirkişi raporuna itiraz.pdf", created_at: zaman(0, "13:05") },
    { id: 9, kisi_id: 2, metin: "Taslak ekte, bakabilir misiniz?", tur: "metin", yol: null, dosya_adi: null, created_at: zaman(0, "13:05") },
    { id: 10, kisi_id: 1, metin: "Yılbaşı yemeği hangi gün olsun?", tur: "anket", veri: { secenekler: ["29 Aralık Salı", "30 Aralık Çarşamba", "2 Ocak Cuma"], coklu: false }, created_at: zaman(0, "13:20") },
    { id: 11, kisi_id: 8, metin: "Yılmaz İnşaat toplantısı", tur: "etkinlik", veri: { tarih: g(2), saat: "16:00", yer: "Büro toplantı odası", aciklama: "Sözleşme taslağı görüşülecek." }, created_at: zaman(0, "13:30") },
    { id: 12, kisi_id: 6, metin: "", tur: "konum", veri: { enlem: 39.92077, boylam: 32.85411, hassasiyet: 12 }, created_at: zaman(0, "13:45") },
    { id: 13, kisi_id: 8, metin: "Kerem Yılmaz", tur: "kisi", veri: { ad: "Kerem Yılmaz", tel: "0532 555 12 34" }, created_at: zaman(0, "13:50") },
    // Birebir (özel) yazışmalar: yalnız gönderen ve alıcı görür
    { id: 14, kisi_id: 2, alici_id: 1, metin: "Samim Bey, yarınki duruşma dosyasını masanıza bıraktım.", tur: "metin", created_at: zaman(0, "14:10") },
    { id: 15, kisi_id: 1, alici_id: 2, metin: "Teşekkürler Sevda Hanım, akşam bakarım.", tur: "metin", created_at: zaman(0, "14:12") },
    { id: 16, kisi_id: 2, alici_id: 1, metin: "Müvekkil de saat 17:00'de arayacak.", tur: "metin", created_at: zaman(0, "14:20") },
    { id: 17, kisi_id: 6, alici_id: 1, metin: "Avans makbuzunu size ayrıca gönderdim.", tur: "metin", created_at: zaman(0, "15:02") },
    { id: 18, kisi_id: 1, alici_id: 2, metin: "Dosyayı adliyeye giderken yanınıza alır mısınız?", tur: "metin", created_at: zaman(0, "14:25") },
  ];
  const ozelOkuma = new Map([["1:2", 15], ["2:1", 15], ["1:6", 0]]); // "okuyan:karşı" → son okunan özel mesaj
  let oylar = [[10, 2, 0], [10, 6, 0], [10, 8, 1], [11, 2, 0], [11, 3, 0], [11, 5, 1]]; // [mesaj, kişi, seçenek]
  const masraflar = [
    { id: 1, tur: "avans", tarih: g(-20), muvekkil: "Ali VURAL", esas_no: "2026/31 E.", aciklama: "Havale", tutar: 15000, yol: null, giren_id: 8, islendi: true, islendi_at: zaman(-19, "10:00") },
    { id: 2, tur: "masraf", tarih: g(-18), muvekkil: "Ali VURAL", esas_no: "2026/31 E.", aciklama: "Başvurma ve peşin harç", tutar: 4820.4, yol: null, giren_id: 6, islendi: true, islendi_at: zaman(-17, "10:00") },
    { id: 3, tur: "masraf", tarih: g(0), muvekkil: "Ali VURAL", esas_no: "2026/31 E.", aciklama: "Keşif avansı + bilirkişi ücreti", tutar: 12500, yol: null, giren_id: 6, islendi: false, islendi_at: null },
    { id: 4, tur: "avans", tarih: g(-30), muvekkil: "Kara Lojistik A.Ş.", esas_no: "", aciklama: "Genel masraf avansı", tutar: 25000, yol: null, giren_id: 10, islendi: true, islendi_at: zaman(-29, "10:00") },
    { id: 5, tur: "masraf", tarih: g(-6), muvekkil: "Kara Lojistik A.Ş.", esas_no: "2026/402 E.", aciklama: "İcra tebligat ve posta", tutar: 1240, yol: null, giren_id: 7, islendi: false, islendi_at: null },
    { id: 6, tur: "masraf", tarih: g(-4), muvekkil: "Mehmet TEKİN", esas_no: "2026/245 E.", aciklama: "Bilirkişi ek ücreti", tutar: 3500, yol: null, giren_id: 2, islendi: false, islendi_at: null },
    { id: 7, tur: "masraf", tarih: g(-2), muvekkil: "Ege Gıda A.Ş.", esas_no: "2026/77 E.", aciklama: "İstinaf harcı", tutar: 2170.3, yol: null, giren_id: 5, islendi: false, islendi_at: null },
  ];
  const bildirimler = { 18: { giden: 1, ulasti_at: zaman(0, "14:25"), durt_at: null } };
  const okuma = new Map([[1, 7], [2, 9], [3, 9], [4, 7], [5, 9], [6, 7], [7, 9], [8, 9], [9, 7], [10, 7]]);
  let tepkiler = [[3, 1, "👍"], [3, 6, "👍"], [3, 8, "❤️"], [7, 6, "🙏"], [16, 1, "👍"]]; // [mesaj, kişi, emoji]
  const tepkiListe = () => tepkiler.map(([mesaj_id, kisi_id, emoji]) => ({ mesaj_id, kisi_id, emoji }));
  const gorulmeler = (ben) => ben.rol === "kurucu" ? { 2: { at: new Date().toISOString(), cevrimici: true }, 6: { at: zaman(0, "08:12"), cevrimici: false }, 8: { at: zaman(-1, "18:40"), cevrimici: false } } : null;
  const ozelSil = {};
  let yeniId = 1000;
  const yildizlar = new Set([3]);
  const ad = (id) => kisiler.find((k) => k.id === id);
  const H = (m) => { throw new Error(m); };

  window.DEMO_DOSYA = (dosya) => URL.createObjectURL(dosya);
  window.DEMO_API = async (v) => {
    await new Promise((r) => setTimeout(r, 120));
    if (v.eylem === "giris") {
      const m = /^demo-(\w+)$/.exec(String(v.kod || "").trim().toLowerCase());
      const kisi = m ? ad(ROL_ILK[m[1]]) : kisiler.find((k) => k.kod === String(v.kod).trim().toLowerCase());
      if (!kisi) H("Kod hatalı. Deneme sürümünde aşağıdaki görev düğmelerinden birini seçin.");
      return { anahtar: "demo-" + kisi.id, kisi };
    }
    const ben = ad(Number(String(v.anahtar || "").replace("demo-", "")));
    if (!ben) return { hata: "Oturum yok." };
    const bugun = g(0);
    const kanalda = (m, ile) => (m.kisi_id === ben.id && m.alici_id === ile) || (m.kisi_id === ile && m.alici_id === ben.id);
    const grupSon = sohbet.filter((m) => !m.alici_id).at(-1)?.id ?? 0;
    const ozelYeni = sohbet.filter((m) => m.alici_id === ben.id && m.id > (ozelOkuma.get(ben.id + ":" + m.kisi_id) ?? 0));
    switch (v.eylem) {
      case "ben": {
        const acik = gorevler.filter((t) => t.durum === "acik");
        return { kisi: ben, vapid: "", kisiler: kisiler.filter((k) => k.aktif).map(({ id, ad, unvan, rol }) => ({ id, ad, unvan, rol })),
          sayilar: { gorev: acik.length, geciken: acik.filter((t) => t.son_tarih && t.son_tarih < bugun).length,
            bugun: takvim.filter((t) => t.tarih === bugun && t.durum === "bekliyor").length,
            duyuru: duyurular.filter((d) => !gorulme.has(d.id + ":" + ben.id)).length, sohbet: ((okuma.get(ben.id) ?? 0) < grupSon ? 1 : 0) + ozelYeni.length, ozel_yeni: ozelYeni.length, sohbet_son: Math.max(0, grupSon, ...sohbet.filter((m) => m.alici_id === ben.id).map((m) => m.id)),
            gorev_son: acik.filter((t) => t.veren_id !== ben.id).reduce((m, t) => Math.max(m, t.id), 0),
            yakin: takvim.filter((t) => t.tur !== "durusma" && t.durum === "bekliyor" && t.tarih >= bugun && t.tarih <= g(1)).length,
            gorev_bugun: acik.filter((t) => t.son_tarih === bugun).length,
            yakin_bugun: takvim.filter((t) => !["durusma", "kesif"].includes(t.tur) && t.durum === "bekliyor" && t.tarih === bugun).length } };
      }
      case "cikis": case "abone_ol": case "deneme_bildirim": return { tamam: true, gonderilen: 0 };
      case "takvim_liste": return { kayitlar: takvim.filter((t) => t.tarih >= v.bas && t.tarih <= v.bit && (!v.benim || t.sorumlu_id === ben.id || (!t.sorumlu_id && t.kaynak === "icraprof"))).sort((a, b) => (a.tarih + (a.saat || "")).localeCompare(b.tarih + (b.saat || ""))) };
      case "takvim_ara": { const s = String(v.metin || "").toLocaleLowerCase("tr"); return { kayitlar: s.length < 2 ? [] : takvim.filter((t) => [t.muvekkil, t.esas_no, t.mahkeme, t.konu].join(" ").toLocaleLowerCase("tr").includes(s)) }; }
      case "takvim_kaydet": {
        if (!v.tarih) H("Tarihi seçin.");
        if (v.tur === "durusma" && !v.saat) H("Duruşma saatini yazın.");
        const veri = { tur: v.tur, tarih: v.tarih, saat: v.saat || null, mahkeme: v.mahkeme, esas_no: v.esas_no, muvekkil: v.muvekkil, konu: v.konu, notlar: v.notlar, sorumlu_id: v.sorumlu_id ? +v.sorumlu_id : null };
        if (v.id) Object.assign(takvim.find((t) => t.id === v.id), veri);
        else takvim.push({ id: ++sira, ...veri, durum: "bekliyor", sonuc: "", sonraki_id: null, ekleyen_id: ben.id, created_at: new Date().toISOString() });
        return { tamam: true };
      }
      case "takvim_sonuc": {
        const t = takvim.find((x) => x.id === v.id);
        if (v.durum === "ertelendi" && !t.sonraki_id) {
          if (!v.yeni_tarih) H("Ertelenen duruşmanın yeni tarihini seçin.");
          const y = { ...t, id: ++sira, tarih: v.yeni_tarih, saat: v.yeni_saat || t.saat, durum: "bekliyor", sonuc: "", sonraki_id: null, notlar: v.sonuc ? `Önceki celse: ${v.sonuc}` : "" };
          takvim.push(y); t.sonraki_id = y.id;
        }
        Object.assign(t, { durum: v.durum, sonuc: v.sonuc || "" });
        return { tamam: true };
      }
      case "takvim_sil": takvim.splice(takvim.findIndex((t) => t.id === v.id), 1); return { tamam: true };
      case "gorev_liste": {
        let l = gorevler.filter((t) => v.kapsam === "hepsi" ? true : v.kapsam === "verdigim" ? t.veren_id === ben.id : !t.atanan_id || t.atanan_id === ben.id);
        l = l.filter((t) => v.yapilanlar ? t.durum === "yapildi" : t.durum === "acik");
        return { gorevler: l.sort((a, b) => (a.son_tarih || "9").localeCompare(b.son_tarih || "9")) };
      }
      case "gorev_ekle":
        if (!v.baslik && !(v.resimler || []).length && !(v.ekler || []).length) H("İşi kısaca yazın.");
        if (!v.atanan_id) H("Kime verileceğini seçin.");
        gorevler.push({ id: ++yeniId, baslik: v.baslik || "📷 Fotoğraflı iş", aciklama: v.aciklama || "", veren_id: ben.id, atanan_id: v.atanan_id === "herkes" ? null : +v.atanan_id, hatirlat_at: /hatırlat/i.test(v.baslik + v.aciklama) ? g(2) + "T06:00:00Z" : v.son_tarih > g(0) ? v.son_tarih + "T06:00:00Z" : null, son_tarih: v.son_tarih || null, oncelik: v.oncelik === "acil" ? "acil" : "normal", resimler: v.resimler || [], ekler: v.ekler || [], durum: "acik", yapildi_not: "", yapildi_at: null, created_at: new Date().toISOString() });
        return { id: yeniId, hatirlat_at: gorevler.at(-1).hatirlat_at };
      case "gorev_yapildi": { const t = gorevler.find((x) => x.id === v.id); Object.assign(t, v.geri ? { durum: "acik", yapildi_at: null } : { durum: "yapildi", yapildi_not: v.not || "", yapildi_at: new Date().toISOString() }); return { tamam: true }; }
      case "gorev_sil": gorevler.splice(gorevler.findIndex((t) => t.id === v.id), 1); return { tamam: true };
      case "duyuru_liste": return { duyurular: [...duyurular].reverse().sort((a, b) => b.created_at.localeCompare(a.created_at)).map((d) => ({ ...d, gordum: gorulme.has(d.id + ":" + ben.id) })) };
      case "duyuru_ekle": if (!v.baslik) H("Başlık yazın."); { const id = ++yeniId; duyurular.push({ id, baslik: v.baslik, metin: v.metin, yol: v.yol || null, dosya_adi: v.dosya_adi || null, yazan_id: ben.id, created_at: new Date().toISOString() }); gorulme.add(id + ":" + ben.id); } return { tamam: true };
      case "duyuru_gor": gorulme.add(v.id + ":" + ben.id); return { tamam: true };
      case "duyuru_gorenler": return { gorenler: [...gorulme].filter((x) => x.startsWith(v.id + ":")).map((x) => ({ kisi_id: +x.split(":")[1], at: zaman(0, "09:00") })) };
      case "duyuru_sil": duyurular.splice(duyurular.findIndex((d) => d.id === v.id), 1); return { tamam: true };
      case "sohbet_ozet": {
        const grup = { son: null, okunmamis: 0 }, ozel = new Map();
        for (const m of [...sohbet].reverse()) {
          if (!m.alici_id) { grup.son ??= m; if (m.kisi_id !== ben.id && m.id > (okuma.get(ben.id) ?? 0)) grup.okunmamis++; continue; }
          if (m.kisi_id !== ben.id && m.alici_id !== ben.id) continue;
          const karsi = m.kisi_id === ben.id ? m.alici_id : m.kisi_id;
          const o = ozel.get(karsi) ?? { kisi_id: karsi, son: m, okunmamis: 0, okundu: (ozelOkuma.get(karsi + ":" + ben.id) ?? 0) >= m.id }; ozel.set(karsi, o);
          if (m.alici_id === ben.id && m.id > (ozelOkuma.get(ben.id + ":" + karsi) ?? 0)) o.okunmamis++;
        }
        return { grup, ozel: [...ozel.values()], gorulme: gorulmeler(ben) };
      }
      case "sohbet_bilgi": { const m = sohbet.find((x) => x.id === v.id), sonra = (dk) => new Date(Date.parse(m.created_at) + dk * 60000).toISOString(), k = {};
        for (const p of kisiler) if (p.id !== ben.id && (!m.alici_id || p.id === m.alici_id)) { const okundu = ((m.alici_id ? ozelOkuma.get(p.id + ":" + ben.id) : okuma.get(p.id)) ?? 0) >= m.id; k[p.id] = { okundu, okundu_at: okundu ? sonra(p.id * 3) : null, iletildi_at: okundu || p.id % 2 === 0 ? sonra(0) : null }; }
        return { gonderildi_at: m.created_at, kisiler: k }; }
      case "sohbet_liste": if (v.ile) return { ozel_sil: ozelSil[v.ile] || 0, ozel_sil_bas: "2020-01-01T00:00:00Z", gorulme: gorulmeler(ben)?.[v.ile] ?? null, tepkiler: tepkiListe(), bildirimler: { ...bildirimler }, bos: !sohbet.some((m) => kanalda(m, v.ile)), mesajlar: sohbet.filter((m) => kanalda(m, v.ile) && (!v.once_id || m.id < v.once_id)).slice(-60).map((m) => ({ ...m })), okuma: [[ben.id, v.ile], [v.ile, ben.id]].map(([a, b]) => ({ kisi_id: a, son_id: ozelOkuma.get(a + ":" + b) ?? 0, yaziyor_at: null })), alintilar: [], yildizlar: [...yildizlar], oylar: [] };
        return { tepkiler: tepkiListe(), bos: !sohbet.some((m) => !m.alici_id), mesajlar: sohbet.filter((m) => !m.alici_id && (!v.once_id || m.id < v.once_id)).slice(-60).map((m) => ({ ...m })), okuma: [...okuma].map(([kisi_id, son_id]) => ({ kisi_id, son_id, yaziyor_at: kisi_id === 6 ? new Date().toISOString() : null })), alintilar: [], yildizlar: [...yildizlar], oylar: oylar.map(([mesaj_id, kisi_id, secenek]) => ({ mesaj_id, kisi_id, secenek })) };
      case "sohbet_gonder": sohbet.push({ id: ++yeniId, kisi_id: ben.id, alici_id: v.ile || null, metin: v.tur === "kisi" ? v.veri.ad : v.metin || "", tur: v.tur || "metin", yol: v.yol || null, dosya_adi: v.dosya_adi || null, veri: v.veri || null, yanit_id: v.yanit_id || null, created_at: new Date().toISOString() }); if (v.ile) ozelOkuma.set(ben.id + ":" + v.ile, yeniId); else okuma.set(ben.id, yeniId); return { id: yeniId };
      case "ozel_okundu_sil": window.DEMO_SILME = [v.ile, v.son_id, ozelSil[v.ile] || 0]; return { silinen: 0 };
      case "ozel_sil_ayar": if (ben.rol !== "kurucu") H("Yetkiniz yok."); if (!v.ile) return { dakika: 0, kisiler: Object.entries(ozelSil).filter(([, d]) => d).map(([k, d]) => ({ kisi_id: +k, dakika: d })) }; if (v.dakika !== undefined) ozelSil[v.ile] = v.dakika; return { dakika: ozelSil[v.ile] || 0 };
      case "sohbet_tepki": tepkiler = tepkiler.filter((t) => !(t[0] === v.id && t[1] === ben.id)); if (v.emoji) tepkiler.push([v.id, ben.id, v.emoji]); return { tamam: true };
      case "sohbet_oy": {
        const m = sohbet.find((x) => x.id === v.id), var_ = oylar.some((o) => o[0] === v.id && o[1] === ben.id && o[2] === v.secenek);
        if (var_) oylar = oylar.filter((o) => !(o[0] === v.id && o[1] === ben.id && o[2] === v.secenek));
        else { if (m.tur === "etkinlik" || !m.veri.coklu) oylar = oylar.filter((o) => !(o[0] === v.id && o[1] === ben.id)); oylar.push([v.id, ben.id, v.secenek]); }
        return { oylar: oylar.filter((o) => o[0] === v.id).map(([mesaj_id, kisi_id, secenek]) => ({ mesaj_id, kisi_id, secenek })) };
      }
      case "sohbet_duzenle": Object.assign(sohbet.find((m) => m.id === v.id), { metin: v.metin, duzenlendi_at: new Date().toISOString() }); return { tamam: true };
      case "sohbet_okundu": if (v.ile) ozelOkuma.set(ben.id + ":" + v.ile, v.son_id); else okuma.set(ben.id, v.son_id); if (v.ile && v.sakla && ozelSil[v.ile] === 2) { const s = sohbet.filter((m) => m.kisi_id === v.ile && m.alici_id === ben.id && m.id <= v.son_id).map((m) => m.id); for (const id of s) sohbet.splice(sohbet.findIndex((m) => m.id === id), 1); return { tamam: true, silinen: s }; } return { tamam: true, silinen: [] };
      case "sohbet_geri_al": { const i = sohbet.findIndex((m) => m.id === v.id && m.kisi_id === ben.id && m.alici_id); if (i < 0) H("Mesaj okunduğu ya da süresi geçtiği için geri alınamadı."); sohbet.splice(i, 1); return { tamam: true }; }
      case "sohbet_sil": if (ben.rol === "kurucu") { sohbet.splice(sohbet.findIndex((m) => m.id === v.id), 1); return { tamam: true, tamamen: true }; }
        Object.assign(sohbet.find((m) => m.id === v.id), { metin: "", tur: "metin", yol: null, veri: null }); return { tamam: true };
      case "sohbet_toplu_sil": { if (ben.rol !== "kurucu") H("Yetkiniz yok."); const once = sohbet.length; for (const id of v.idler) { const i = sohbet.findIndex((m) => m.id === id); if (i >= 0) sohbet.splice(i, 1); } return { silinen: once - sohbet.length }; }
      case "sohbet_temizle": { const once = sohbet.length; for (let i = sohbet.length - 1; i >= 0; i--) if (v.ile ? kanalda(sohbet[i], v.ile) : !sohbet[i].alici_id) sohbet.splice(i, 1); return { tamam: true, silinen: once - sohbet.length }; }
      case "masraf_liste": {
        const hepsi = ["kurucu", "avukat", "muhasebe"].includes(ben.rol);
        const s = String(v.muvekkil || "").toLocaleLowerCase("tr");
        return { kayitlar: masraflar.filter((m) => (hepsi || m.giren_id === ben.id) && (!s || m.muvekkil.toLocaleLowerCase("tr").includes(s)) && (!v.islenmemis || !m.islendi)).sort((a, b) => b.tarih.localeCompare(a.tarih)), hepsi };
      }
      case "masraf_ekle": {
        const tutar = Number(String(v.tutar).replace(/\./g, "").replace(",", "."));
        if (!(tutar > 0)) H("Tutarı yazın.");
        if (!v.muvekkil) H("Müvekkili yazın.");
        masraflar.push({ id: ++yeniId, tur: v.tur, tarih: v.tarih, muvekkil: v.muvekkil, esas_no: v.esas_no || "", aciklama: v.aciklama || "", tutar, yol: v.yol || null, giren_id: ben.id, islendi: false, islendi_at: null });
        return { tamam: true };
      }
      case "masraf_isle": Object.assign(masraflar.find((m) => m.id === v.id), { islendi: v.islendi, islendi_at: v.islendi ? new Date().toISOString() : null }); return { tamam: true };
      case "masraf_sil": masraflar.splice(masraflar.findIndex((m) => m.id === v.id), 1); return { tamam: true };
      case "ekip_liste": return { kisiler, cihazlar: [
        { cihaz: "a", kisi_id: 1, aciklama: "iPhone", son_gorulme: zaman(0, "09:10") }, { cihaz: "b", kisi_id: 1, aciklama: "Windows", son_gorulme: zaman(-1, "18:00") },
        { cihaz: "c", kisi_id: 2, aciklama: "Android", son_gorulme: zaman(0, "08:20") }, { cihaz: "d", kisi_id: 6, aciklama: "iPhone", son_gorulme: zaman(0, "08:12") },
        { cihaz: "e", kisi_id: 8, aciklama: "Android", son_gorulme: zaman(0, "09:02") }], bildirimli: ["a", "c", "e"] };
      case "kisi_kaydet": {
        if (v.id) { Object.assign(ad(v.id), { ad: v.ad, unvan: v.unvan, rol: v.rol, telefon: v.telefon }); return { id: v.id }; }
        const kod = "ca-" + Math.random().toString(36).slice(2, 6) + "-yeni-demo";
        kisiler.push({ id: ++yeniId, ad: v.ad, unvan: v.unvan, rol: v.rol, telefon: v.telefon, kod, aktif: true });
        return { id: yeniId, kod };
      }
      case "kisi_kod_yenile": ad(v.id).kod = "ca-" + Math.random().toString(36).slice(2, 6) + "-yeni-kod0"; return { tamam: true };
      case "kisi_aktif": ad(v.id).aktif = v.aktif; return { tamam: true };
      case "cihaz_cikar": return { tamam: true };
      case "sohbet_yaziyor": return { tamam: true };
      case "sohbet_yildiz": if (v.yildiz) yildizlar.add(v.id); else yildizlar.delete(v.id); return { tamam: true };
      case "sohbet_yildizlilar": return { mesajlar: sohbet.filter((m) => yildizlar.has(m.id) && (v.ile ? kanalda(m, v.ile) : !m.alici_id)).reverse(), idler: [...yildizlar] };
      case "sohbet_ara": { const s = String(v.metin || "").toLocaleLowerCase("tr"); return { mesajlar: s.length < 2 ? [] : sohbet.filter((m) => (v.ile ? kanalda(m, v.ile) : !m.alici_id) && (m.metin + " " + (m.dosya_adi || "")).toLocaleLowerCase("tr").includes(s)).reverse() }; }
      case "kisi_foto": ad(v.id).foto = v.foto; return { tamam: true };
      // Deneme değerleri (gerçek bilgiler yalnızca sunucuda)
      case "wa_grup": if (v.adres) window.DEMO_WA = v.adres; return { adres: window.DEMO_WA || null };
      case "buro_gizli": return { vekalet: { avukatlar: [{ ad: "Av. Örnek AVUKAT", tc: "11111111110", sicil: "00000" }], adres: "Örnek Mh. Örnek Cad. No:1 Çankaya/Ankara" }, iban: { iban: "TR00 0000 0000 0000 0000 0000 00" } };
      case "rehber": return { kisiler: kisiler.filter((k) => k.aktif).map((k, i) => ({ ...k, telefon: k.telefon || (i % 4 === 3 ? "" : `0532 ${String(100 + i * 37).padStart(3, "0")} ${10 + i} ${20 + i}`), foto_adres: k.foto || null })) };
      case "profil_guncelle": if (v.foto !== undefined) ben.foto = v.foto; if (v.telefon !== undefined) ben.telefon = v.telefon; return { tamam: true };
      case "tutanak_oku":
        await new Promise((r) => setTimeout(r, 900));
        return { yol: v.yol, belge_turu: "Duruşma Tutanağı (örnek)", mahkeme: "Ankara 5. Asliye Hukuk Mahkemesi", esas_no: "2026/245 E.", belge_tarihi: g(0),
          taraflar: "Davacı: Mehmet TEKİN · Davalı: Yılmaz İnşaat Ltd. Şti.", uyari: "",
          isler: [
            { tur: "kesin_sure", is: "Bilirkişi ücreti için 6.000 TL gider avansının yatırılması", kime: "davacı vekili", sure_sayi: 2, sure_birim: "hafta", baslangic: "belge_tarihi", tarih: "", saat: "", dayanak: "Davacı vekiline bilirkişi ücreti için 6.000 TL gider avansını yatırması için 2 haftalık kesin süre verilmesine," },
            { tur: "kesin_sure", is: "Tanık listesinin sunulması", kime: "taraflar", sure_sayi: 1, sure_birim: "hafta", baslangic: "teblig", tarih: "", saat: "", dayanak: "Taraflara tanık listelerini ibraz etmeleri için ara kararın tebliğinden itibaren 1 haftalık kesin süre verilmesine," },
            { tur: "kesif", is: "Mahallinde keşif", kime: "", sure_sayi: 0, sure_birim: "yok", baslangic: "belirli_tarih", tarih: g(21), saat: "10:00", dayanak: "Mahallinde keşif yapılmasına, keşfin saat 10.00'da icrasına," },
            { tur: "durusma", is: "Sonraki duruşma", kime: "", sure_sayi: 0, sure_birim: "yok", baslangic: "belirli_tarih", tarih: g(56), saat: "09:30", dayanak: "Duruşmanın saat 09.30'a ertelenmesine karar verildi." },
          ] };
      case "takvim_toplu_ekle":
        for (const x of v.isler) takvim.push({ id: ++sira, tur: x.tur, tarih: x.tarih, saat: x.saat || null, mahkeme: v.mahkeme, esas_no: v.esas_no, muvekkil: v.muvekkil,
          konu: x.konu, sorumlu_id: null, notlar: x.notlar, durum: "bekliyor", sonuc: "", sonraki_id: null, ekleyen_id: ben.id, kaynak: "tutanak", kaynak_id: v.yol + "#" + x.sira, created_at: new Date().toISOString() });
        return { eklenen: v.isler.length };
    }
    return { hata: "Deneme sürümünde bu işlem yok." };
  };
})();
