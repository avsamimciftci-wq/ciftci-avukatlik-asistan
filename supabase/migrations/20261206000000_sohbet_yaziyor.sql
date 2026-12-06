-- Ekip sohbeti: WhatsApp'taki gibi "yazıyor…" göstergesi
alter table sohbet_okuma add column if not exists yaziyor_at timestamptz;
