# İcra Profesörü → Büro Asistanı takvim aktarımı (devir notu)

Bu not, işi **sekreterin bilgisayarında** (İcra Profesörü sunucusunun çalıştığı, sürekli açık makine) açılacak yeni Claude oturumu için yazıldı.

## Amaç
İcra Profesörü'ne (Meşe Bilgisayar) girilen **duruşma, keşif, kesin süreli iş** ve benzeri tarihli kayıtları her gün kendiliğinden
Büro Asistanı'nın `takvim` tablosuna aktarmak. Hatırlatmaları uygulama zaten yapıyor (07:30 özet, 18:00 yarının listesi, kesin süre 3 gün önce).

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

## Altyapı
- Uygulama: https://avsamimciftci-wq.github.io/ciftci-avukatlik-asistan/
- Supabase projesi: `ciftci-avukatlik` (Frankfurt). Supabase CLI komutlarında `--remote` gerekir; bu makinede `npx supabase login` ile bir kez giriş yapılmalı.
- Yayın: `git commit-tree HEAD:web -p origin/gh-pages -m "<sürüm>"` → `git push origin <sha>:refs/heads/gh-pages`.
