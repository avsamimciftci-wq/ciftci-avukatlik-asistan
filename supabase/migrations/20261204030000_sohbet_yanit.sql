-- Ekip sohbeti (WhatsApp gibi): bir mesaja yanıt verme ve kendi mesajını düzenleme
alter table sohbet add column if not exists yanit_id bigint references sohbet(id) on delete set null;
alter table sohbet add column if not exists duzenlendi_at timestamptz;
