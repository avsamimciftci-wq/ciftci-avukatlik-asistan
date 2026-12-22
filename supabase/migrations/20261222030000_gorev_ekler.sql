-- Görevlere WhatsApp gibi ekler: belge, kişi, konum
alter table gorevler add column if not exists ekler jsonb not null default '[]'::jsonb;
