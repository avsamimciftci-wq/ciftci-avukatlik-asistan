-- Ekip sohbeti: WhatsApp gibi yıldızlı mesajlar (her kişinin kendi listesi)
create table if not exists sohbet_yildiz (
  kisi_id bigint not null references kisiler(id) on delete cascade,
  mesaj_id bigint not null references sohbet(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (kisi_id, mesaj_id)
);
alter table sohbet_yildiz enable row level security;
