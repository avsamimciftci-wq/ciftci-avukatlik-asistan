-- İcra Profesörü → takvim aktarımı
-- kaynak: kaydın nereden geldiği ('buro' = uygulamada elle girildi, 'icraprof' = İcra Profesörü'nden aktarıldı)
-- kaynak_id: kaynaktaki kayıt kimliği (ör. 'd:1234' duruşma, 'a:567' ajanda). Aynı kayıt iki kez yazılmaz.
alter table takvim add column if not exists kaynak text not null default 'buro';
alter table takvim add column if not exists kaynak_id text;
alter table takvim add column if not exists kaynak_guncel timestamptz;  -- son aktarımda görüldüğü an
create unique index if not exists takvim_kaynak on takvim(kaynak, kaynak_id);
