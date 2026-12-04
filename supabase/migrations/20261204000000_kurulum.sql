-- ÇİFTÇİ AVUKATLIK ASİSTANI: veritabanı kurulumu
-- Bütün tablolarda RLS açık ve hiçbir izin (policy) yok: tarayıcı hiçbir tabloyu doğrudan okuyamaz.
-- Okuma ve yazma yalnızca "api" sunucu fonksiyonundan (service role) yapılır.

-- ---------- Kişiler ve giriş ----------
-- Büroda çalışan her kişi; giriş kodu kişiseldir, Kurucu Avukat verir.
create table if not exists kisiler (
  id bigint generated always as identity primary key,
  ad text not null,
  unvan text not null default '',
  rol text not null check (rol in ('kurucu', 'avukat', 'stajyer', 'sekreter', 'muhasebe')),
  kod text not null unique,
  telefon text,
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);

-- Kişinin uygulamayı kurduğu telefon / bilgisayar. Anahtar giriş anında sunucuda üretilir.
create table if not exists cihazlar (
  cihaz text primary key,
  anahtar text not null,
  kisi_id bigint not null references kisiler(id) on delete cascade,
  aciklama text,
  son_gorulme timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists cihazlar_kisi on cihazlar(kisi_id);

-- Hatalı kod denemeleri: telefon başına 5, internet adresi başına 10 → 30 dk kilit
create table if not exists giris_denemeleri (
  anahtar text primary key,
  hata int not null default 0,
  guncel timestamptz not null default now(),
  kilit_bitis timestamptz
);

-- Bildirim abonelikleri (telefon başına bir tane)
create table if not exists abonelikler (
  endpoint text primary key,
  cihaz text not null references cihazlar(cihaz) on delete cascade,
  kisi_id bigint not null references kisiler(id) on delete cascade,
  abonelik jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists abonelikler_kisi on abonelikler(kisi_id);

create table if not exists ayarlar (
  ad text primary key,
  deger text
);

-- ---------- Takvim: duruşma, keşif, kesin süre ----------
create table if not exists takvim (
  id bigint generated always as identity primary key,
  tur text not null check (tur in ('durusma', 'kesif', 'kesin_sure', 'toplanti', 'diger')),
  tarih date not null,
  saat text,                       -- "10:30" (kesin sürede boş olabilir)
  mahkeme text not null default '',
  esas_no text not null default '',
  muvekkil text not null default '',
  konu text not null default '',
  sorumlu_id bigint references kisiler(id) on delete set null,
  notlar text not null default '',
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'tamamlandi', 'ertelendi', 'iptal')),
  sonuc text not null default '',  -- duruşma sonrası ara karar / yapılan iş
  sonraki_id bigint references takvim(id) on delete set null, -- ertelenince açılan yeni kayıt
  ekleyen_id bigint references kisiler(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists takvim_tarih on takvim(tarih);

-- ---------- Görevler ----------
create table if not exists gorevler (
  id bigint generated always as identity primary key,
  baslik text not null,
  aciklama text not null default '',
  veren_id bigint references kisiler(id) on delete set null,
  atanan_id bigint references kisiler(id) on delete set null,
  son_tarih date,
  oncelik text not null default 'normal' check (oncelik in ('acil', 'normal')),
  durum text not null default 'acik' check (durum in ('acik', 'yapildi')),
  yapildi_not text not null default '',
  yapildi_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists gorevler_atanan on gorevler(atanan_id, durum);

-- ---------- Duyurular ----------
create table if not exists duyurular (
  id bigint generated always as identity primary key,
  baslik text not null,
  metin text not null default '',
  yol text,                -- ekli dosya (depolama yolu)
  dosya_adi text,
  yazan_id bigint references kisiler(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists duyuru_gorulme (
  duyuru_id bigint not null references duyurular(id) on delete cascade,
  kisi_id bigint not null references kisiler(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (duyuru_id, kisi_id)
);

-- ---------- Ekip sohbeti ----------
create table if not exists sohbet (
  id bigint generated always as identity primary key,
  kisi_id bigint references kisiler(id) on delete set null,
  metin text not null default '',
  tur text not null default 'metin' check (tur in ('metin', 'resim', 'dosya', 'ses')),
  yol text,
  dosya_adi text,
  created_at timestamptz not null default now()
);
create index if not exists sohbet_zaman on sohbet(created_at desc);
create table if not exists sohbet_okuma (
  kisi_id bigint primary key references kisiler(id) on delete cascade,
  son_id bigint not null default 0
);

-- ---------- Masraf ve avans ----------
create table if not exists masraflar (
  id bigint generated always as identity primary key,
  tur text not null check (tur in ('masraf', 'avans')),   -- masraf: büronun ödediği; avans: müvekkilden alınan
  tarih date not null default current_date,
  muvekkil text not null,
  esas_no text not null default '',
  aciklama text not null default '',
  tutar numeric(12, 2) not null check (tutar > 0),
  yol text,                                               -- makbuz fotoğrafı
  giren_id bigint references kisiler(id) on delete set null,
  islendi boolean not null default false,                 -- muhasebe kaydına geçti
  islendi_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists masraflar_muvekkil on masraflar(muvekkil);

-- ---------- RLS: hepsi kapalı ----------
alter table kisiler enable row level security;
alter table cihazlar enable row level security;
alter table giris_denemeleri enable row level security;
alter table abonelikler enable row level security;
alter table ayarlar enable row level security;
alter table takvim enable row level security;
alter table gorevler enable row level security;
alter table duyurular enable row level security;
alter table duyuru_gorulme enable row level security;
alter table sohbet enable row level security;
alter table sohbet_okuma enable row level security;
alter table masraflar enable row level security;

-- ---------- Dosya deposu (gizli) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('belgeler', 'belgeler', false, 26214400)
on conflict (id) do nothing;
