-- Özel mesajlar okunduktan bir süre sonra kendiliğinden silinir (süreyi Kurucu Avukat seçer; 2026-12-30)
-- Ayar: ayarlar.ad = 'ozel_sil', deger = {"dakika": n, "baslangic": "..."}; 0 = kapalı. Yalnız ayar açıldıktan sonra yazılan mesajlar silinir.
create or replace function ozel_silinecekler() returns table (id bigint, yol text)
language sql stable security definer set search_path = public as $$
  select s.id, s.yol
  from sohbet s
  cross join (select (deger::json->>'dakika')::int dk, (deger::json->>'baslangic')::timestamptz bas from ayarlar where ad = 'ozel_sil') a
  where a.dk > 0 and s.alici_id is not null and s.created_at >= a.bas
    and (select o.at from okuma_gunlugu o where o.kisi_id = s.alici_id and o.karsi_id = s.kisi_id and o.son_id >= s.id order by o.id limit 1)
        <= now() - make_interval(mins => a.dk)
  order by s.id limit 500
$$;
revoke execute on function ozel_silinecekler() from public, anon, authenticated;
grant execute on function ozel_silinecekler() to service_role;

-- Her dakika bakılır; silinecek mesaj yoksa sunucu hiç çağrılmaz. Gizli anahtar bu dosyada yok: var olan sabah-ozet işinden alınır.
do $do$
declare k text;
begin
  select rtrim(command, E' \n\r\t;') into k from cron.job where jobname = 'sabah-ozet';
  if k is null or position('"sabah_ozet"' in k) = 0 then raise exception 'sabah-ozet isi bulunamadi'; end if;
  perform cron.schedule('ozel-sil', '* * * * *', replace(k, '"sabah_ozet"', '"ozel_sil"') || ' where exists (select 1 from public.ozel_silinecekler())');
end $do$;
