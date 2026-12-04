# Çiftçi Avukatlık Asistanı

Büro içi telefon uygulaması (10 kişi). Sporkent Asistan'ın altyapısıyla, ondan tamamen ayrı çalışır.

**Modüller:** Duruşma ve süre takvimi · Görev dağıtımı · Duyurular · Ekip sohbeti · Masraf ve avans · Ekip ve kodlar

**Roller:** Kurucu Avukat · Avukat · Stajyer Avukat · Sekreter · Muhasebe

| | Takvim | İş verme | Duyuru yazma | Masraf görme | Muhasebeye işleme | Ekip/kodlar |
|---|---|---|---|---|---|---|
| Kurucu Avukat | ✓ | ✓ | ✓ | hepsi | ✓ | ✓ |
| Avukat | ✓ | ✓ | ✓ | hepsi | | |
| Stajyer | ✓ | yalnız kendine | | kendi girdikleri | | |
| Sekreter | ✓ | ✓ | ✓ | kendi girdikleri (+avans girer) | | |
| Muhasebe | | yalnız kendine | | hepsi | ✓ | |

## Deneme
`web/` klasörünü bir yerel sunucuyla açın; `config.js` boşken uygulama deneme sürümüyle açılır (örnek veriler).
Doğrudan bir görevle açmak için: `?demo&rol=kurucu` (avukat, stajyer, sekreter, muhasebe).

## Canlı adresler
- Uygulama: https://avsamimciftci-wq.github.io/ciftci-avukatlik-asistan/
- Supabase: ciftci-avukatlik (zikrefifmuryndeooodd, Frankfurt)
- Yayın: `git commit-tree HEAD:web -p origin/gh-pages` → `git push origin <sha>:refs/heads/gh-pages`; Supabase komutlarında `--remote` şart.

## Canlıya alma (bir kez — yapıldı 2026-12-04)
1. supabase.com'da yeni proje açın (bölge: Frankfurt). Proje adresini ve anon anahtarını `web/config.js`'e yazın.
2. `npx supabase link --project-ref <PROJE>` → `npx supabase db push`.
3. Sunucu sırları: `KURUCU_KODU` (ilk giriş için), `CRON_ANAHTARI`, `VAPID_PUBLIC`, `VAPID_PRIVATE`, `SITE_ADRESI`.
   VAPID anahtarı: `npx web-push generate-vapid-keys`.
4. `npx supabase functions deploy api --no-verify-jwt`.
5. `supabase/zamanlayici.sql` dosyasını değerleri doldurarak SQL Editor'de çalıştırın.
6. `web/` klasörünü GitHub Pages'te yayımlayın (yeni, ayrı depo).
7. Uygulamayı açın, `KURUCU_KODU` ile girin → Ekip ve Kodlar'dan adınızı düzeltin, diğer 9 kişiyi ekleyip kodlarını WhatsApp ile gönderin.
   İlk girişten sonra `KURUCU_KODU` bir daha işe yaramaz (Kurucu Avukat hesabı oluştuğu için).

Her yayında `web/sw.js` içindeki `SURUM` artırılır.
