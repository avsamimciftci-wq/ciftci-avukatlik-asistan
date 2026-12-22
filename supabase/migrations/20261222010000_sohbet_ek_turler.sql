-- Ekip sohbeti (WhatsApp ataç menüsü gibi): konum, kişi, anket ve etkinlik mesajları
alter table sohbet drop constraint if exists sohbet_tur_check;
alter table sohbet add constraint sohbet_tur_check check (tur in ('metin', 'resim', 'dosya', 'ses', 'konum', 'kisi', 'anket', 'etkinlik'));
alter table sohbet add column if not exists veri jsonb;

-- Anket oyları ve etkinlik katılım yanıtları (0: Katılıyorum, 1: Katılamıyorum)
create table if not exists sohbet_oy (
  mesaj_id bigint not null references sohbet(id) on delete cascade,
  kisi_id bigint not null references kisiler(id) on delete cascade,
  secenek int not null,
  at timestamptz not null default now(),
  primary key (mesaj_id, kisi_id, secenek)
);
alter table sohbet_oy enable row level security;
