# Bryllup

Mobilvenlig webapp til bryllupsplanlægning, hostet på bryllup.bronimo.dk via GitHub Pages.

- **Lokationer:** alle steder med pris pr. person, tillæg, leje, kapacitet, værelser, fredag/søndag, kontakt, links og noter. Totalpris beregnes for det valgte antal gæster og sammenlignes med budgetloftet.
- **Sammenlign:** side om side-tabel over de valgte steder.
- **Gæster, Overnatning, Bordplan:** gæsteliste pr. husstand, hvem der overnatter hvilke nætter og på hvilket værelse, og placering ved borde (træk eller vælg).
- **Budget, Tjekliste, Tidsplan, Leverandører:** budgetposter mod loftet, opgaver efter tidsramme, program for fredag-søndag og leverandøroversigt.
- **Prisfremskrivning:** totalpriser regnes frem fra hver lokations prisår til bryllupsåret med en fælles årlig prisstigning (sidebaren).
- **Karakterer:** 1-5 på seks kriterier pr. lokation plus fordele og ulemper, vist i sammenligningen.
- **Overblik og tjekliste:** forside med nedtælling og status; tjeklisten har fremdriftsring, frister (beregnet ud fra bryllupsdatoen), faser og prioritet.
- **Ønskeliste:** ønsker med billede, link og antal. Gæster reserverer på gæstesiden uden login; brudeparret ser kun antal.
- **Overblik:** udover nedtælling og status vises gæsternes svar, de største budgetposter, en advarsel hvis lokationen sprænger loftet, og næste skridt.
- **Budget:** fordeling på kategorier og en knap, der sætter lokationsposten til den rangerede lokations pris.
- **Eksport og udskrift:** alle lister kan hentes som CSV (åbner i Excel), og siderne kan udskrives uden menu.
- **Gæsteside:** `gaest.html` er offentlig uden login og viser teksten fra fanen Gæsteside og programpunkter markeret til gæster, når siden er offentliggjort.

Data ligger i Supabase-projektet *budgetoverblik* i tabellen `bryllup_lokationer` (se `supabase/`). Login er det samme som i budgetoverblik. Står `config.js` tom, gemmes data kun lokalt i browseren.

Test af prisberegning: `node calc.test.js`
