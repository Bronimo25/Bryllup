-- Anvendt på budgetoverblik-projektet 2026-12-20 (migration bryllup_lokationer).
create table if not exists public.bryllup_lokationer (
  id uuid primary key default gen_random_uuid(),
  navn text not null, omraade text default '', status text default 'Idé', vurdering int,
  pris_pr_person numeric, tillaeg_pr_person numeric, leje numeric, faste_tillaeg numeric,
  min_gaester int, max_gaester int, vaerelser int, vaerelsespris text default '',
  fredag boolean, soendag boolean,
  kontakt text default '', telefon text default '', email text default '',
  hjemmeside text default '', prislink text default '', noter text default '',
  created_at timestamptz default now(), updated_at timestamptz default now()
);
alter table public.bryllup_lokationer enable row level security;
create policy "allowed users all bryllup_lokationer" on public.bryllup_lokationer
  for all to authenticated using (is_allowed_user()) with check (is_allowed_user());
