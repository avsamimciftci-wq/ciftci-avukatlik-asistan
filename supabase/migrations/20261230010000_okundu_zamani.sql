-- Mesajın ne zaman okunduğu (Mesaj bilgisi; Kurucu Avukat, 2026-12-30)
-- Kişinin okuduğu son mesaj her ilerlediğinde saatiyle bir satır yazılır.
-- Bir mesajın okunma saati = son_id >= mesaj no olan ilk satırın saati. karsi_id boşsa ekip grubu.
-- at boş: bu özellikten önce okunmuş, saati bilinmiyor (yanlış saat gösterilmesin)
create table if not exists okuma_gunlugu (
  id bigserial primary key,
  kisi_id bigint not null references kisiler(id) on delete cascade,
  karsi_id bigint references kisiler(id) on delete cascade,
  son_id bigint not null,
  at timestamptz default now()
);
insert into okuma_gunlugu (kisi_id, karsi_id, son_id, at)
select * from (
  select kisi_id, karsi_id, son_id, null::timestamptz from ozel_okuma where son_id > 0
  union all select kisi_id, null::bigint, son_id, null::timestamptz from sohbet_okuma where son_id > 0
) x where not exists (select 1 from okuma_gunlugu);
alter table okuma_gunlugu enable row level security;
create index if not exists okuma_gunlugu_idx on okuma_gunlugu (kisi_id, karsi_id, son_id);

create or replace function ozel_okuma_gunluk() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.son_id > 0 and (tg_op = 'INSERT' or new.son_id > old.son_id) then
    insert into okuma_gunlugu (kisi_id, karsi_id, son_id) values (new.kisi_id, new.karsi_id, new.son_id);
  end if;
  return new;
end $$;
create or replace function sohbet_okuma_gunluk() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.son_id > 0 and (tg_op = 'INSERT' or new.son_id > old.son_id) then
    insert into okuma_gunlugu (kisi_id, karsi_id, son_id) values (new.kisi_id, null, new.son_id);
  end if;
  return new;
end $$;
revoke execute on function ozel_okuma_gunluk() from public, anon, authenticated;
revoke execute on function sohbet_okuma_gunluk() from public, anon, authenticated;
create or replace trigger ozel_okuma_gunluk after insert or update of son_id on ozel_okuma for each row execute function ozel_okuma_gunluk();
create or replace trigger sohbet_okuma_gunluk after insert or update of son_id on sohbet_okuma for each row execute function sohbet_okuma_gunluk();
