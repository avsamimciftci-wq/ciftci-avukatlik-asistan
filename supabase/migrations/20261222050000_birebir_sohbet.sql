-- Birebir yazışma: alici_id boşsa ekip grubu, doluysa yalnız gönderen ile alıcının gördüğü özel mesaj
alter table sohbet add column if not exists alici_id bigint references kisiler(id);
create index if not exists sohbet_alici_idx on sohbet (alici_id, id desc) where alici_id is not null;
create index if not exists sohbet_ozel_cift_idx on sohbet (kisi_id, alici_id, id desc) where alici_id is not null;
-- Her kişinin her özel yazışmada okuduğu son mesaj ve "yazıyor…" anı
create table if not exists ozel_okuma (
  kisi_id bigint not null references kisiler(id) on delete cascade,
  karsi_id bigint not null references kisiler(id) on delete cascade,
  son_id bigint not null default 0,
  yaziyor_at timestamptz,
  primary key (kisi_id, karsi_id)
);
alter table ozel_okuma enable row level security;
