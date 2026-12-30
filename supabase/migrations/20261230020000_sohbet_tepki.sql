-- Mesaja emojiyle tepki (WhatsApp gibi; kişi başına mesajda bir tepki; Kurucu Avukat, 2026-12-30)
create table if not exists sohbet_tepki (
  mesaj_id bigint not null references sohbet(id) on delete cascade,
  kisi_id bigint not null references kisiler(id) on delete cascade,
  emoji text not null,
  at timestamptz not null default now(),
  primary key (mesaj_id, kisi_id)
);
alter table sohbet_tepki enable row level security;
