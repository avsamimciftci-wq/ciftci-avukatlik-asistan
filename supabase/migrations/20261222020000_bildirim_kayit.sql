-- Bildirim gönderim kaydı (hangi telefona gitti / neden gitmedi); 30 günden eskiler silinebilir
create table if not exists bildirim_kayit (
  id bigserial primary key,
  at timestamptz not null default now(),
  kisi_id bigint references kisiler(id) on delete set null,
  sunucu text,
  durum int,
  hata text,
  baslik text
);
alter table bildirim_kayit enable row level security;
