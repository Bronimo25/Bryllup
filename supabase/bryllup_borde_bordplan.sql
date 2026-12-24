-- Bordplan med flytbare borde: position, størrelse, drejning og farve (kørt 2026-12-24)
alter table public.bryllup_borde
  add column if not exists x numeric, add column if not exists y numeric,
  add column if not exists bredde numeric, add column if not exists hoejde numeric,
  add column if not exists rotation numeric default 0, add column if not exists farve text;
