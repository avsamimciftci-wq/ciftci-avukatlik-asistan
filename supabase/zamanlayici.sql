-- Zamanlanmış bildirimler: kurulumdan SONRA Supabase SQL Editor'de bir kez çalıştırılır.
-- <PROJE> ve <CRON_ANAHTARI> yerlerine gerçek değerler yazılır (CRON_ANAHTARI sunucu sırrıyla aynı olmalı).
-- Saatler UTC'dir: Türkiye = UTC+3.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Her gün 07:30 (TR): bugünün duruşmaları, 3 gün içindeki kesin süreler, geciken işler
select cron.schedule('sabah-ozet', '30 4 * * *', $$
  select net.http_post(
    url := 'https://<PROJE>.supabase.co/functions/v1/api',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{"eylem": "sabah_ozet", "cron": "<CRON_ANAHTARI>"}'::jsonb)
$$);

-- Her gün 16:30 (TR): yarınki duruşma, keşif ve kesin süreler
select cron.schedule('aksam-hatirlat', '30 13 * * *', $$
  select net.http_post(
    url := 'https://<PROJE>.supabase.co/functions/v1/api',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{"eylem": "aksam_hatirlat", "cron": "<CRON_ANAHTARI>"}'::jsonb)
$$);
