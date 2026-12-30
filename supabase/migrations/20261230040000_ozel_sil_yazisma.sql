-- Otomatik silme artık yazışma bazında: yalnız seçilen iki kişinin özel mesajları okununca silinir (Kurucu Avukat, 2026-12-30)
-- Ayar: ayarlar.ad = 'ozel_sil', deger = {"yazismalar": {"1-5": {"dakika": n, "baslangic": "..."}}}; anahtar = küçük no - büyük no.
-- Listede olmayan yazışmalardan hiçbir mesaj silinmez.
create or replace function ozel_silinecekler() returns table (id bigint, yol text)
language sql stable security definer set search_path = public as $$
  select s.id, s.yol
  from sohbet s
  join (select y.key cift, (y.value->>'dakika')::int dk, (y.value->>'baslangic')::timestamptz bas
        from ayarlar a cross join lateral json_each(coalesce(a.deger::json->'yazismalar', '{}'::json)) y where a.ad = 'ozel_sil') a
    on a.cift = least(s.kisi_id, s.alici_id) || '-' || greatest(s.kisi_id, s.alici_id)
  where a.dk > 0 and s.alici_id is not null and s.created_at >= a.bas
    and (select o.at from okuma_gunlugu o where o.kisi_id = s.alici_id and o.karsi_id = s.kisi_id and o.son_id >= s.id order by o.id limit 1)
        <= now() - make_interval(mins => a.dk)
  order by s.id limit 500
$$;
revoke execute on function ozel_silinecekler() from public, anon, authenticated;
grant execute on function ozel_silinecekler() to service_role;

-- Ortak ayar yalnız Samim ÇİFTÇİ - Hilal Tuğ yazışmasına (1-5) taşınır, başlangıcı aynı kalır
update ayarlar set deger = json_build_object('yazismalar', json_build_object('1-5',
    json_build_object('dakika', (deger::json->>'dakika')::int, 'baslangic', deger::json->>'baslangic')))::text
where ad = 'ozel_sil' and deger::json->'yazismalar' is null and (deger::json->>'dakika')::int > 0;
