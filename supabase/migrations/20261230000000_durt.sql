-- Özel mesajda "Dürt" ve bildirimin telefona ulaştı bilgisi (Kurucu Avukat, 2026-12-30)
-- no: bildirimin tek kullanımlık numarası; telefon bildirimi gösterince bu numarayla haber verir
alter table bildirim_kayit add column if not exists no uuid;
alter table bildirim_kayit add column if not exists mesaj_id bigint references sohbet(id) on delete set null;
alter table bildirim_kayit add column if not exists durtme boolean not null default false;
alter table bildirim_kayit add column if not exists ulasti_at timestamptz;
create unique index if not exists bildirim_kayit_no on bildirim_kayit (no) where no is not null;
create index if not exists bildirim_kayit_mesaj on bildirim_kayit (mesaj_id) where mesaj_id is not null;
