# İcra Profesörü → Büro Asistanı takvim aktarımı (devir notu)

Bu not, işi **sekreterin bilgisayarında** (İcra Profesörü sunucusunun çalıştığı, sürekli açık makine) açılacak yeni Claude oturumu için yazıldı.

## Amaç
İcra Profesörü'ne (Meşe Bilgisayar) girilen **duruşma, keşif, kesin süreli iş** ve benzeri tarihli kayıtları her gün kendiliğinden
Büro Asistanı'nın `takvim` tablosuna aktarmak. Hatırlatmaları uygulama zaten yapıyor (07:30 özet, 16:30 yarının listesi, kesin süre 3 gün önce).

## Bilinenler (2026-12-04)
- İcra Profesörü istemci–sunucu çalışıyor: istemciler bu makinedeki **"IcraSunucu"** hizmetine `net.tcp` (WCF, port 4071) ile bağlanıyor.
- Program her gün veritabanı yedeği alıyor. **Yedeğin yeri ve biçimi henüz bilinmiyor** — ilk iş bu.
- Kurulum klasörü: `C:\Program Files\Mese\IcraProfesoru\` (sunucu tarafı burada ya da yakınında olmalı).
- Kurucu Avukatın bilgisayarından bu makineye SMB erişimi kapalı; bu yüzden iş bu makinede yapılacak.

## Kurallar
- **Yalnızca oku.** İcra Profesörü'nün canlı veritabanına ve yedeklerine asla yazma; yedeği geçici bir kopyadan oku.
- **Asgari veri:** yalnızca takvim alanları büro dışına çıkar: tür, tarih, saat, mahkeme/icra dairesi, esas/dosya no, müvekkil adı, yapılacak iş, sorumlu avukat. Başka dava/icra verisi (karşı taraf, T.C. no, adres, tutar vb.) Supabase'e gönderilmez.
- Sırlar (aktarım anahtarı) yalnızca bu makinede, depoya girmeyen bir dosyada durur.

## Yapılacaklar
1. Yedek klasörünü ve dosya biçimini bul (SQL Server .bak / Firebird .fbk / Access / sıkıştırılmış arşiv?). Gerekirse yedeği geçici, salt okunur bir yere açıp tabloları incele; duruşma/keşif/süre tablolarını ve alanlarını çıkar.
2. Sunucuya `takvim_aktar` eylemi ekle (`supabase/functions/api/index.ts`):
   - `AKTARIM_ANAHTARI` sunucu sırrıyla korunur (cron anahtarı gibi).
   - `takvim` tablosuna `kaynak` (ör. `icraprof`) ve `kaynak_id` (İcra Profesörü'ndeki kayıt kimliği) sütunları eklenir; `(kaynak, kaynak_id)` benzersiz → upsert, aynı kayıt iki kez yazılmaz.
   - İcra Profesörü'nde silinen/ertelenen kayıtlar güncellenir; büroda elle girilmiş sonuç notlarının üzerine yazılmaz.
   - Sorumlu avukat adı `kisiler` tablosundaki adla eşleştirilir; eşleşmezse boş kalır.
3. Bu makinede çalışacak küçük aktarım programı (Python ya da Node): son yedeği oku → bugünden itibaren ~6 ay + son 30 günün kayıtlarını gönder.
4. Windows Görev Zamanlayıcı: her gün, programın yedek aldığı saatten sonra (ve isteğe bağlı gün içinde birkaç kez) çalıştır; çıktıyı bir günlük dosyasına yaz.
5. Uygulamada İcra Profesörü'nden gelen kayıtlara küçük bir etiket ("İcra Prof.") göster; yayın için `web/sw.js` SURUM artır, `gh-pages`'e gönder.
6. Gerçek veriyle dene, sonucu ekran görüntüsüyle Kurucu Avukata göster.

## Durum (2026-12-04, sekreter makinesi ANAPC'de kuruldu)
- Veritabanı: PostgreSQL 9.5 `dbicra`. Postgres şifresi Meşe'den alınamadığı için canlı DB değil, **günlük yedek** okunur
  (`D:\MeseYedek\MeseIcra_Yedek_*.backup`, pg_restore akışı; diske veri yazılmaz). Duruşmalar `durusmalar` + `davalar`
  (mahkemesi, dosyano) + `davalarmuvekkiller/muvekkiller` (ad soyad) + `davalarkullanicilar/kullanicilar` (sorumlu).
- `aktarim/`: `icraprof_aktar.ps1` (aktarım, `-Kuru` ile göndermeden dener), `yedek_temizle.ps1` (yeni yedek sağlamsa
  öncekileri siler), `2_kurulum.ps1` (yönetici olarak: ProgramData'ya kopyalar, ayar.json + görev "IcraProf Yedek ve Takvim",
  02:00 ve 06:30).
- Sunucu: `takvim_aktar` eylemi ve `kaynak/kaynak_id` göçü canlıda. `AKTARIM_ANAHTARI` sırrı kurulumdan sonra ayarlanır.

## Sıradaki iş (Pazartesi, sekreter makinesinde) — Kurucu Avukatın isteği 2026-12-04
1. **Önce anahtarı düzelt:** Kurucu Avukatın bilgisayarındaki oturum `AKTARIM_ANAHTARI` sırrını yanlışlıkla değiştirdi.
   Yönetici PowerShell'de `aktarim\2_kurulum.ps1 -SirriYenile` çalıştır (makinedeki ayar.json'daki anahtarı yeniden tanımlar ve aktarır).
   Bu çalıştırma ayar.json'u yeniden yazar; artık `ajanda_hepsi = $true` (ajandadaki her kayıt gelir).
2. **"Yakın Tarihli İşler" yedekten beslenmeli:** uygulamada elle ekleme yok; keşif, kesin süre ve duruşma dışı bütün süreli işler
   İcra Profesörü yedeğinden gelmeli. 2026-12-04 itibarıyla gelen 236 kaydın hepsi `durusma` türünde (ajandadan keşif/kesin süre gelmedi).
   Yedekte (`D:\MeseYedek\*.backup`) süreli işlerin tutulduğu başka tablolar var mı incele (ör. süre/hatırlatma/görev/yapılacak iş,
   icra dosyası süreleri, durusmalar.aciklama içindeki "kesin süre" ifadeleri). Bulunanları `icraprof_aktar.ps1`'e ekle:
   tür `kesif` / `kesin_sure` / `diger`, tarih = son gün, konu = yapılacak iş; yalnızca takvim alanları gönderilir.
3. `-Kuru` ile dene, tür dağılımını Kurucu Avukata göster, sonra gerçek aktarımı yap.

### 2026-12-05 güncellemesi (OMEN'den, yedek yapısı `aktarim\yedek_sema.ps1` ile ANAPC'de çıkarıldı)
- **Hata bulundu ve düzeltildi:** `icraprof_aktar.ps1`'de duruşma döngüsündeki `$d` değişkeni (PowerShell büyük/küçük harf
  ayırmaz) yedek verisini tutan `$D`'nin üzerine yazıyordu; ajanda bu yüzden hiç okunmuyordu. 236 kaydın hepsinin
  `durusma` olmasının nedeni buydu.
- **Madde 2 yapıldı:** betik artık şunları da gönderir (kaynak_id öneki): `n` hatırlatmalı notlar, `g` yapılmamış görevler
  (duyurular), `t` icra takibi düşme tarihi, `h` haciz düşme tarihi, `b` tebligat kesinleşme (tebliğ + kesinleşme günü,
  itirazsızsa), `y` ödenmemiş taahhüt günleri. Arşivdeki icra dosyaları atlanır; ajandada zaten olan not/görev tekrar
  gönderilmez; tutar, borçlu, T.C. no gönderilmez. `-Kuru` çıktısında "Kaynak dağılımı" da var.
- Sahte yedekle sınandı; gerçek yedekle henüz denenmedi. ANAPC'de: `git pull` → `ProgramData`'ya kopyalamak için
  `2_kurulum.ps1` (yönetici; anahtar varsa korunur) → `icraprof_aktar.ps1 -Kuru` → dağılımı Kurucu Avukata göster → gerçek aktarım.
- **ANAPC'de kuruldu ve gerçek yedekle denendi (2026-12-05 14:35):**
  - Gerçek yedekte ikinci hata: `\N` (boş alan) `$null` okunuyordu, `$takip[$null]` gibi aramalar "array index evaluated
    to null" ile çöküyordu (ör. davaya bağlı notta `idtakipler` boş). `Coz` artık boş metin döndürüyor.
  - Kuru deneme (5.11.2026–6.6.2027): 277 kayıt. Kaynak: duruşma 208, hatırlatmalı not 36, takip düşme 33; ajanda,
    görev, haciz düşme, tebligat kesinleşme, taahhüt 0. Sorumlu: Hilal Tuğ Altınel 100, boş 78, Samim Çiftçi 48,
    Stajyer 27, Mehmet Tahir Çiftçi 23, Sevda Çiftçi 1.
  - Gerçek aktarım: 277 gönderildi · eklenen 69, güncellenen 208, iptal 0, atlanan 0.
  - Sabahki 401'lerin nedeni: makinedeki anahtar Supabase sırrıyla eşleşmiyordu; `2_kurulum.ps1 -SirriYenile` ile düzeldi.
  - Not: `2_kurulum.ps1` çıktısı `*>` ile yönlendirilince `npx`'in stderr uyarısı betiği sır adımından sonra durduruyor
    (sır tanımlanıyor, ilk aktarım yapılmıyor). Betiği yönlendirmeden, yönetici penceresinde çalıştırın.
  - Ajanda kaynağının neden 0 kayıt verdiği (hepsi duruşma/not/göreve bağlı mı) gerçek veriyle ayrıca denetlenmedi.

## Açık soru (2026-12-06, Kurucu Avukat)
Kurucu Avukat 7 Aralık 2026 Pazartesi günü bir duruşma olduğunu söylüyor, ama takvimde o gün hiç `durusma` yok
(06:30 aktarımında 7 Aralık'ta yalnızca `n:3191` "BİLİRKİŞİ RAPORU GELDİ Mİ?" notu var). Son yedekte 7 Aralık tarihli
duruşma var mı bak: `durusmalar` dışında (icra dosyası duruşmaları, saatsiz duruşma, ajanda/not içinde "duruşma" geçen
kayıtlar) bir yerde olabilir. Bulursan aktarıma ekle, `-Kuru` ile dene, sonucu Kurucu Avukata göster.
Ayrıca: 8 Aralık duruşmaları iki kez var (biri `iptal`, biri `bekliyor`); kaynak_id biçimi değişmiş olabilir, eski kopyaları
temizlemeyi düşün (iptal olanlar ekranda soluk görünüyor, hatırlatmaya girmiyor).

## Yeni istek (2026-12-07, Kurucu Avukat): tutanak / ara karar / tensip zaptındaki süreler
Duruşma tutanakları, ara kararlar ve tensip zaptlarındaki süreli işler (delil bildirme, tanık listesi, eksik harç ikmali,
gider avansı, beyan/cevap süresi vb.) okunacak, son gün hesaplanacak ve süre dolmadan 2 gün önce herkese bildirim gidecek
(2 gün önce bildirim sunucuda hazır: sabah özeti "Süre dolmasına 2 gün kaldı" yazar; yeni kayıtlar `kesin_sure` türünde gelmeli).
1. **Önce keşif (salt okunur):** yedekte belge metni var mı? `yedek_sema.ps1` ile evrak/belge/UYAP evrakı tablolarına bak
   (bytea ya da metin sütunları, dosya yolu tutan sütunlar), `durusmalar.aciklama` gibi serbest metinlerde ara karar özeti
   yazılıyor mu? İcra Profesörü UYAP evraklarını diskte ayrı bir klasörde tutuyor olabilir (`C:\Program Files\Mese`, `D:\` altında
   .udf/.pdf ara). Bulguları buraya yaz ve Kurucu Avukata göster; belge içeriği bu notlara yazılmaz.
2. Okuma Claude API ile yapılacaksa Kurucu Avukat API anahtarı oluşturacak (anahtarı oturum girmez; kullanıcı kendisi
   `ANTHROPIC_API_KEY` olarak tanımlar). Yalnızca yeni/değişen belgeler okunur (belge kimliğiyle bir kez); çıkarılan her iş
   kaynak_id `s:<belge>#<sıra>` ile `kesin_sure` olarak gönderilir, konuya dayanak cümle yazılır.
3. Son gün: tefhim/duruşmada verilen süreler duruşma tarihinden; tebliğden işleyenler tebliğ tarihinden (yoksa konuya
   "tebliğ tarihine göre kontrol edin" yazılır). HMK 92-93 (tatil/hafta sonu → sonraki iş günü) ve adli tatil (20 Tem–31 Ağu → 7 Eyl).

## ACİL (2026-12-23, OMEN'den devir): Meşe'de duran duruşmalar aktarımda "silindi" sayılıyor
**Belirti:** Gölbaşı(Ankara) 2. Sulh Hukuk 2024/72 duruşması (24.12.2026 09:35) Meşe ekranında görünüyor, ama Büro Asistanı'nda
`durum='iptal'`, `sonuc="İcra Profesörü'nde silindi."` idi. Kimse iptal etmedi; aktarım yaptı.
**Bulgular (Supabase `takvim`):**
- 4.12 14:28 ilk aktarım 235 kayıt (duruşma kimlikleri d:6834–d:7332). 5.12 13:48–14:35 (kurulum denemeleri) aynı duruşmaların
  çoğu **yeni iddurusmalar** ile geldi (d:7394+); eski 145 duruşma + 1 not (n:3164) "silindi" sayıldı. Sonra hiç iptal olmadı.
- 145'in 116'sının aynı gün/saatte yeni kimlikli eşi var (sorun yok). **29'unun eşi yok**; bugünden sonrakiler (esas | mahkeme):
  2024/1174 Muğla Asl. Tic. · 2024/72 Gölbaşı 2. Sulh · 2026/320 Ank. 41. İş · 2026/545 Eskişehir 3. Asl. · 2025/69 Ank. 12. Asl. ·
  2025/253 Ank. Batı 7. İş · 2024/674 Ank. 23. Sulh · 2026/551 Ank. Batı 7. Asl. · 2022/224 Gölbaşı Sulh · 2025/354 Ank. Batı 4. Sulh ·
  2025/473 Ank. 25. Asl. · 2026/13 Bodrum Satış Memurluğu (4 tarih) · 2026/4 Ank. 29. Asl. · 2026/195 Ank. Batı 3. İş ·
  2025/1717 Ank. BAM 39. HD · 2024/681 Ank. 22. Sulh · 2025/565 Ank. 3. Asl. (Samsun 6. Sulh 2026/853, Gölbaşı 1. Sulh 2025/906,
  Ank. 6. Sulh 2026/328'in yeni tarihi takvimde var — gerçekten ertelenmiş olabilir.)
- Bunlar bugünkü yedekte `durusmalar` tablosunda yok (ne eski ne yeni kimlikle; 23.12 06:30 aktarımında gelmedi). Meşe onları
  başka bir yerden gösteriyor olmalı (UYAP duruşma tablosu? başka dava kaydı? ajanda?).
- Elle geri açılanlar (kaynak='buro', kaynak_id=null, gece aktarımı dokunmaz): id 4 (2024/72), id 128 (2026/320).
**Yapılacak:**
1. `aktarim\teshis_eksik_durusmalar.ps1`'i çalıştır (salt okunur; Masaüstü `teshis.txt`). Bu dosyaların yedekte hangi tabloda
   durduğunu bul. Gerekirse `yedek_sema.ps1` ile tablo yapısına da bak.
2. `icraprof_aktar.ps1`'i o kaynağı da okuyacak şekilde düzelt; `-Kuru` ile dene; eksik duruşmaların geldiğini doğrula; gerçek aktarım.
3. Elle açılan id 4 ve 128'in aktarımla gelen eşi oluşunca bu iki elle kaydı sil (çift görünmesin). Eşi gelmeyen eski "silindi"
   kayıtları temizlemeyi Kurucu Avukata sor.
4. Önlem: aktarım ±30 gün içindeki bir duruşmayı "silindi" sayacaksa iptal etmeden önce Kurucu Avukata bildirim gönder
   (ya da toplu silmede, ör. 10'dan fazlaysa, hiç iptal etme). Kurucu Avukatla konuş, sonra uygula.
Kurucu Avukat: "iptal" kelimesini kullanma; "aktarımda bulunamadı" de. Yanıtlar Türkçe.

### Sonuç (2026-12-23 17:21, ANAPC'de bakıldı)
- **Neden:** kayıtlar başka tabloda değil. 23.12 00:16 yedeğinde 2024/72, 2026/320 ve 2026/545'in duruşması `durusmalar`da hiç yok;
  15:56 yedeğinde yeni kimlikle var (d:7527, d:7526, d:7525). İki yedek arasında 7 duruşma eklenmiş, eksilen/değişen yok.
  Aktarım doğru tabloyu okuyor, betik değiştirilmedi. 6834–7332 arası kimliklerin 157'si artık yedekte yok; neyin kaldırdığı
  bilinmiyor (`loglar` tablosu duruşma silmeyi yazmıyor).
- **Gerçek aktarım 17:21:** 268 gönderildi · eklenen 7, güncellenen 261, bulunamayan 0. Gündüz yapıldığı için yarına düşen yeni
  kayıtların bildirimi herkese gitti (sunucu 07–21 arası böyle davranıyor).
- id 4 ve 128 (elle açılanlar), aktarımla gelen eşleri (id 475 ve 474) oluşunca Kurucu Avukatın onayıyla silindi.
- **Yarından sonrası için 17 duruşmanın Meşe'de karşılığı yok** (takvim id'leri): 84, 139, 63, 209, 119, 210, 103, 215,
  216, 199, 132, 183, 134, 217, 218, 188, 163. Kurucu Avukatın onayıyla geri açıldı (`kaynak='buro'`, `kaynak_id=null`, not:
  "UYAP'tan kontrol edin"); gece aktarımı bunlara dokunmaz. Meşe'ye yeniden girilirse çift görünür: elle açılanı silmeyi sor.
  2026/853 ve 2025/906'nın yeni tarihi takvimde var.
- Madde 4 (toplu/yakın tarihli kayıp için önlem) yapılmadı; Kurucu Avukatla konuşulacak.
- **7 Aralık:** son yedekte o tarihli duruşma ve ajanda kaydı yok, yalnızca n:3191 notu var.
- **Tutanak süreleri, keşif:** belgeler yedekte: `evraklaruyap` (tür, onay tarihi) + `evraklaruyapdosya.dosya` (içerik) +
  `davalarevraklaruyap` (dava bağı). 1.10.2026'dan beri davalara bağlı: Duruşma Zaptı 7, Tensip Zaptı 5, Ara Karar Evrakı 4,
  Talimat Tensip Zaptı 3, Ön İnceleme Zaptı 1. Duruşma sayısına göre az; zabıtların çoğu Meşe'ye inmiyor olabilir.
  `durusmalar.arakarar` kısa (ort. 7 karakter), süre bilgisi yok. İçerik okunmadı.

### Yedek saati (2026-12-23, Kurucu Avukatın isteği): 3 günde bir yedek, akşam 19.00
- Meşe'de saat ayarı yok; `Sun\Diger\PostgreSqlBackup.txt`'te yalnızca `KacGundeBir` / `KacKayittaBir` var. Dosya saatlerine göre
  sunucu ~20 dakikada bir bakıyor. `aktarim\yedek_saati.ps1` (görev "IcraProf Yedek Saati", 23.12'den başlayarak 3 günde bir 19:00) son yedek tarihini geri alıp
  yedeği başlatır; geri dönüş: `yedek_saati.ps1 -GeriAl`. Günlük: ProgramData `yedek_saati.txt`.
- Temizlik + aktarım artık 21:00 ve 06:30. Meşe'nin değiştirilen dosyayı gördüğü ilk akşam (23.12) doğrulanacak.

## Altyapı
- Uygulama: https://avsamimciftci-wq.github.io/ciftci-avukatlik-asistan/
- Supabase projesi: `ciftci-avukatlik` (Frankfurt). Supabase CLI komutlarında `--remote` gerekir; bu makinede `npx supabase login` ile bir kez giriş yapılmalı.
- Yayın: `git commit-tree HEAD:web -p origin/gh-pages -m "<sürüm>"` → `git push origin <sha>:refs/heads/gh-pages`.

## Belgelerden süre çıkarma (24.12.2026, kuruldu)
- `sure_cikar.js` her aktarımda yalnız yeni zabıt, tensip, ara karar, karar ve bilirkişi raporlarını bu makinede okur; `sure_kurallari.js` son günü hesaplar. Sonuç `C:\ProgramData\IcraProfAktarim\sureler.json`; belge metni saklanmaz ve gönderilmez.
- Takvime `s:<belge no><sıra>` kimliğiyle, `kesin_sure` türünde gider. 23.12.2026 öncesinde dolmuş süreler gönderilmez. Tebliğle başlayanlarda tarih en erken son gündür; tebliğ tarihine göre kontrol gerekir.
- Süre taraması aksarsa duruşma aktarımı sürer, günlüğe UYARI yazılır.

## Yedek saati düzeltmesi (24.12.2026)
- `yedek_saati.ps1` işe yaramadı: Meşe sunucusu ayar dosyasını çalışırken okumuyor, yedek bitince hafızasındaki değerleri (1/1) geri yazıyor. Yedek 00.16 civarında başlıyor. Sıklık Meşe ekranından ayarlanacak (3 günde bir); eski "IcraProf Yedek Saati" görevi sonra kaldırılacak. Yukarıdaki 19.00 anlatımı geçersizdir.
