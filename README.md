# Bryllup

Mobilvenlig webapp til bryllupsplanlægning, hostet på bryllup.bronimo.dk via GitHub Pages.

- **Lokationer:** alle steder med pris pr. person, tillæg, leje, kapacitet, værelser, fredag/søndag, kontakt, links og noter. Totalpris beregnes for det valgte antal gæster og sammenlignes med budgetloftet.
- **Sammenlign:** side om side-tabel over de valgte steder.
- Gæsteliste, budget og tjekliste kommer senere.

Data ligger i Supabase-projektet *budgetoverblik* i tabellen `bryllup_lokationer` (se `supabase/`). Login er det samme som i budgetoverblik. Står `config.js` tom, gemmes data kun lokalt i browseren.

Test af prisberegning: `node calc.test.js`
