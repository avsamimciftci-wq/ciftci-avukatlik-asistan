-- Görevlere fotoğraf: kamera ya da galeriden en çok 6 fotoğraf (belgeler deposundaki yollar)
alter table gorevler add column if not exists resimler text[] not null default '{}';
