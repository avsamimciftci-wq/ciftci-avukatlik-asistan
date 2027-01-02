-- İşte "pazartesi hatırlat" gibi yazılınca o an herkese bildirim gider (Kurucu Avukat, 2027-01-02)
alter table gorevler add column if not exists hatirlat_at timestamptz;
alter table gorevler add column if not exists hatirlatildi_at timestamptz;
create index if not exists gorevler_hatirlat on gorevler(hatirlat_at) where hatirlat_at is not null and hatirlatildi_at is null;

-- Her dakika bakılır; zamanı gelen yoksa sunucu hiç çağrılmaz. Gizli anahtar bu dosyada yok: var olan sabah-ozet işinden alınır.
do $do$
declare k text;
begin
  select rtrim(command, E' \n\r\t;') into k from cron.job where jobname = 'sabah-ozet';
  if k is null or position('"sabah_ozet"' in k) = 0 then raise exception 'sabah-ozet isi bulunamadi'; end if;
  perform cron.schedule('gorev-hatirlat', '* * * * *', replace(k, '"sabah_ozet"', '"gorev_hatirlat"')
    || ' where exists (select 1 from public.gorevler where hatirlat_at <= now() and hatirlatildi_at is null and durum = ''acik'')');
end $do$;
