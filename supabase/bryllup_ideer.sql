-- Migration bryllup_ideer (fanen Idéer): brainstorm med stemmer fra Rune og Lærke.
-- Kør i Supabase (projekt budgetoverblik) under SQL Editor. Rører ingen andre tabeller.
create table if not exists public.bryllup_ideer (
  id uuid primary key default gen_random_uuid(),
  kategori text not null default 'Retning',
  titel text not null,
  beskrivelse text default '',
  forslag_af text default 'Rune',
  stemme_rune text check (stemme_rune in ('Elsker','Måske','Nej')),
  stemme_laerke text check (stemme_laerke in ('Elsker','Måske','Nej')),
  noter text default '',
  sortering int default 0,
  created_at timestamptz default now(), updated_at timestamptz default now()
);
alter table public.bryllup_ideer enable row level security;
drop policy if exists "allowed users all bryllup_ideer" on public.bryllup_ideer;
create policy "allowed users all bryllup_ideer" on public.bryllup_ideer
  for all to authenticated using (is_allowed_user()) with check (is_allowed_user());

-- Kan køres flere gange: idéer med samme titel lægges ikke ind to gange.
insert into public.bryllup_ideer (kategori, titel, beskrivelse, forslag_af, sortering)
select * from (values
  ('Retning', 'Minifestival i det fri', 'Telte eller hytter, foodtrucks, lege og bål. Lærke i hvid kjole midt i det hele, og børnene løber rundt som en del af det.', 'Claude', 1),
  ('Retning', 'Langbord i udlandet', 'Vielse sidst på eftermiddagen, ét langt bord under lyskæder og fælles morgenmad dagen efter.', 'Claude', 2),
  ('Retning', 'Brunchbryllup', 'Vielse om formiddagen, fest hele dagen og rolig aften. Børnene er friske til det hele, og alle er hjemme i god tid.', 'Claude', 3),
  ('Retning', 'Bryllup som en rejse', 'Gæsterne følger jer fra sted til sted med vielse, mad og fest hver sin plads, for eksempel med veteranbus eller båd.', 'Claude', 4),
  ('Retning', 'Overraskelsesbryllup', 'Gæsterne tror, de skal til familiefest, og så kommer Lærke ind i kjolen med børnene foran.', 'Claude', 5),
  ('Retning', 'Lille vielse, stor hygge', 'Kun jer og børnene til selve vielsen, måske i udlandet, og fest med alle bagefter.', 'Claude', 6),
  ('Indslag i stedet for taler', 'Quiz om jer', 'Gæsterne gætter på jeres historie. Det er sjovt, kort og samler hele salen.', 'Claude', 7),
  ('Indslag i stedet for taler', 'Gæsternes minutkonkurrencer', 'Små sjove dyster mellem bordene, hvor børnene også kan være med.', 'Claude', 8),
  ('Indslag i stedet for taler', 'Tryllekunstner', 'Underholdning ved bordene mellem retterne, som både børn og voksne holder af.', 'Claude', 9),
  ('Indslag i stedet for taler', 'Fælles sang', 'Én fælles sang, hvor alle synger med, i stedet for lange taler.', 'Claude', 10),
  ('Indslag i stedet for taler', 'Kort film lavet af børnene', 'En lille film med børnenes egne ord om jer, vist under middagen.', 'Claude', 11),
  ('Afslutning kl. 23', 'Sidste fælles dans, stjernekastere og natmad med hjem', 'En tydelig og hyggelig afslutning kl. 23, så ingen er trætte eller dårlige dagen efter.', 'Claude', 12),
  ('Retning', 'Et helt hus for jer selv', 'Lej et sted med 1 overnatning, vielse i haven, og mad og leg sammen til kl. 23. Intimt og uden hast, med børnene helt i centrum.', 'Claude', 13)
) as v(kategori, titel, beskrivelse, forslag_af, sortering)
where not exists (select 1 from public.bryllup_ideer i where i.titel = v.titel);
