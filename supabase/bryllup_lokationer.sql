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

-- Migration bryllup_billeder_rangering (2026-12-20)
alter table public.bryllup_lokationer
  add column if not exists billeder text[] not null default '{}',
  add column if not exists rangering int;
-- Offentlig storage-bucket "bryllup" (læsning via public URL, upload/ret/slet kun for is_allowed_user()).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bryllup', 'bryllup', true, 10485760, array['image/jpeg','image/png','image/webp','image/gif','image/heic'])
on conflict (id) do nothing;
create policy "bryllup upload" on storage.objects for insert to authenticated with check (bucket_id = 'bryllup' and is_allowed_user());
create policy "bryllup update" on storage.objects for update to authenticated using (bucket_id = 'bryllup' and is_allowed_user());
create policy "bryllup delete" on storage.objects for delete to authenticated using (bucket_id = 'bryllup' and is_allowed_user());

-- Migration bryllup_moduler (2026-12-20): bryllup_gaester, bryllup_budget, bryllup_tjekliste, bryllup_leverandoerer
-- med RLS "allowed users all <tabel>" (is_allowed_user()). Budget og tjekliste seedet fra seed-moduler.js.

-- Migration bryllup_udvidelser (2026-12-20)
-- bryllup_lokationer: fordele, ulemper, karakterer jsonb, prisaar
-- bryllup_gaester: bord, naetter, vaerelse, vaerelse_status
-- Nye tabeller: bryllup_borde, bryllup_program, bryllup_info (noegle/vaerdi: 'indstillinger', 'gaesteside')
-- Anon må kun læse bryllup_info hvor noegle = 'gaesteside' og bryllup_program hvor vis_gaester.

-- Migration bryllup_oenskeliste_prioritet + bryllup_reservation_loft (2026-12-20)
-- bryllup_tjekliste.prioritet (Høj/Medium/Lav); bryllup_oenskeliste; bryllup_reservationer.
-- Anon: læse ønsker, læse (oenske_id, antal) fra reservationer, indsætte reservation (navn 1-80 tegn, antal 1-50).
-- Trigger bryllup_tjek_reservation forhindrer flere reservationer end ønskets antal.
