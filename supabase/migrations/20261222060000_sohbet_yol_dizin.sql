-- Dosya erişim kontrolü (özel yazışma eki) hızlı çalışsın
create index if not exists sohbet_yol_idx on sohbet (yol) where yol is not null;
