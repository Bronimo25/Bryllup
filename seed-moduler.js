// Startdata til budget og tjekliste. Budgetfordelingen er et forslag inden for 200.000 kr.
(function (root) {
  const budget = [
    ["Fest", "Lokation, mad og drikke", 130000],
    ["Foto og video", "Fotograf", 15000],
    ["Underholdning", "Musik/DJ", 12000],
    ["Påklædning", "Brudekjole og jakkesæt", 12000],
    ["Blomster og pynt", "Blomster, borddækning og pynt", 8000],
    ["Ringe", "Vielsesringe", 8000],
    ["Fest", "Bryllupskage", 4000],
    ["Papir", "Save the date og invitationer", 2000],
    ["Transport", "Transport og bryllupsbil", 3000],
    ["Diverse", "Buffer til uforudsete udgifter", 6000]
  ].map(([kategori, post, b]) => ({ kategori, post, budget: b, faktisk: null, betalt: null, forfald: null, leverandoer: "", noter: "Forslag" }));

  const HOEJ = ["Book lokation og datoen", "Fastlæg budget og gæsteantal", "Book fotograf", "Aftal vielse (kirke eller borgerlig) og hvem der vier", "Ansøg om prøvelsesattest", "Send invitationer"];
  const LAV = ["Send tak-kort", "Planlæg transport", "Bestil bryllupskage"];
  const tjek = [
    ["18-24 mdr før", "Planlægning", "Fastlæg budget og gæsteantal"],
    ["18-24 mdr før", "Lokation", "Besøg og vælg lokation"],
    ["18-24 mdr før", "Lokation", "Book lokation og datoen"],
    ["18-24 mdr før", "Planlægning", "Første udkast til gæsteliste"],
    ["12-18 mdr før", "Leverandører", "Book fotograf"],
    ["12-18 mdr før", "Leverandører", "Book musik/DJ"],
    ["12-18 mdr før", "Vielse", "Aftal vielse (kirke eller borgerlig) og hvem der vier"],
    ["12-18 mdr før", "Gæster", "Send save the date"],
    ["9-12 mdr før", "Påklædning", "Find brudekjole"],
    ["9-12 mdr før", "Overnatning", "Reservér værelser til gæsterne"],
    ["9-12 mdr før", "Leverandører", "Book blomster og pynt"],
    ["6-9 mdr før", "Påklædning", "Find jakkesæt"],
    ["6-9 mdr før", "Fest", "Smagning og menuvalg"],
    ["6-9 mdr før", "Fest", "Bestil bryllupskage"],
    ["6-9 mdr før", "Ringe", "Køb vielsesringe"],
    ["4-6 mdr før", "Gæster", "Send invitationer"],
    ["4-6 mdr før", "Vielse", "Ansøg om prøvelsesattest"],
    ["4-6 mdr før", "Transport", "Planlæg transport"],
    ["2-3 mdr før", "Gæster", "Følg op på svar fra gæster"],
    ["2-3 mdr før", "Fest", "Program, toastmaster og taler"],
    ["1 md før", "Fest", "Bordplan"],
    ["1 md før", "Leverandører", "Bekræft alle leverandører og tider"],
    ["1 uge før", "Planlægning", "Endelig drejebog til lokation og hjælpere"],
    ["Efter brylluppet", "Gæster", "Send tak-kort"]
  ].map(([tidsramme, kategori, titel], i) => ({ tidsramme, kategori, titel, frist: null, ansvarlig: "Begge", faerdig: false, noter: "", sortering: i + 1,
    prioritet: HOEJ.includes(titel) ? "Høj" : LAV.includes(titel) ? "Lav" : "Medium" }));

  const program = [
    ["Fredag", "17:00", "Ankomst og indtjekning", true], ["Fredag", "19:00", "Fredagsmiddag/grill", true],
    ["Lørdag", "13:00", "Vielse", true], ["Lørdag", "14:00", "Velkomstdrink og kransekage", true],
    ["Lørdag", "15:00", "Fotos af brudeparret", false], ["Lørdag", "18:00", "Middag med taler", true],
    ["Lørdag", "22:00", "Brudevals", true], ["Lørdag", "22:30", "Fest og dans", true],
    ["Lørdag", "00:00", "Natmad", true], ["Søndag", "10:00", "Brunch", true]
  ].map(([dag, tid, punkt, vis_gaester]) => ({ dag, tid, slut: "", punkt, sted: "", ansvarlig: "", noter: "", vis_gaester }));

  const ideer = [
   {
    "kategori": "Retning",
    "titel": "Minifestival i det fri",
    "beskrivelse": "Telte eller hytter, foodtrucks, lege og bål. Lærke i hvid kjole midt i det hele, og børnene løber rundt som en del af det.",
    "forslag_af": "Claude",
    "sortering": 1
   },
   {
    "kategori": "Retning",
    "titel": "Langbord i udlandet",
    "beskrivelse": "Vielse sidst på eftermiddagen, ét langt bord under lyskæder og fælles morgenmad dagen efter.",
    "forslag_af": "Claude",
    "sortering": 2
   },
   {
    "kategori": "Retning",
    "titel": "Brunchbryllup",
    "beskrivelse": "Vielse om formiddagen, fest hele dagen og rolig aften. Børnene er friske til det hele, og alle er hjemme i god tid.",
    "forslag_af": "Claude",
    "sortering": 3
   },
   {
    "kategori": "Retning",
    "titel": "Bryllup som en rejse",
    "beskrivelse": "Gæsterne følger jer fra sted til sted med vielse, mad og fest hver sin plads, for eksempel med veteranbus eller båd.",
    "forslag_af": "Claude",
    "sortering": 4
   },
   {
    "kategori": "Retning",
    "titel": "Overraskelsesbryllup",
    "beskrivelse": "Gæsterne tror, de skal til familiefest, og så kommer Lærke ind i kjolen med børnene foran.",
    "forslag_af": "Claude",
    "sortering": 5
   },
   {
    "kategori": "Retning",
    "titel": "Lille vielse, stor hygge",
    "beskrivelse": "Kun jer og børnene til selve vielsen, måske i udlandet, og fest med alle bagefter.",
    "forslag_af": "Claude",
    "sortering": 6
   },
   {
    "kategori": "Indslag i stedet for taler",
    "titel": "Quiz om jer",
    "beskrivelse": "Gæsterne gætter på jeres historie. Det er sjovt, kort og samler hele salen.",
    "forslag_af": "Claude",
    "sortering": 7
   },
   {
    "kategori": "Indslag i stedet for taler",
    "titel": "Gæsternes minutkonkurrencer",
    "beskrivelse": "Små sjove dyster mellem bordene, hvor børnene også kan være med.",
    "forslag_af": "Claude",
    "sortering": 8
   },
   {
    "kategori": "Indslag i stedet for taler",
    "titel": "Tryllekunstner",
    "beskrivelse": "Underholdning ved bordene mellem retterne, som både børn og voksne holder af.",
    "forslag_af": "Claude",
    "sortering": 9
   },
   {
    "kategori": "Indslag i stedet for taler",
    "titel": "Fælles sang",
    "beskrivelse": "Én fælles sang, hvor alle synger med, i stedet for lange taler.",
    "forslag_af": "Claude",
    "sortering": 10
   },
   {
    "kategori": "Indslag i stedet for taler",
    "titel": "Kort film lavet af børnene",
    "beskrivelse": "En lille film med børnenes egne ord om jer, vist under middagen.",
    "forslag_af": "Claude",
    "sortering": 11
   },
   {
    "kategori": "Afslutning kl. 23",
    "titel": "Sidste fælles dans, stjernekastere og natmad med hjem",
    "beskrivelse": "En tydelig og hyggelig afslutning kl. 23, så ingen er trætte eller dårlige dagen efter.",
    "forslag_af": "Claude",
    "sortering": 12
   },
   {
    "kategori": "Retning",
    "titel": "Et helt hus for jer selv",
    "beskrivelse": "Lej et sted med 1 overnatning, vielse i haven, og mad og leg sammen til kl. 23. Intimt og uden hast, med børnene helt i centrum.",
    "forslag_af": "Claude",
    "sortering": 13
   }
].map((r) => ({ ...r, stemme_rune: null, stemme_laerke: null, noter: "" }));

  const api = { bryllup_ideer: ideer, bryllup_budget: budget, bryllup_tjekliste: tjek, bryllup_gaester: [], bryllup_leverandoerer: [], bryllup_program: program, bryllup_borde: [] };
  if (typeof module !== "undefined") module.exports = api;
  else root.SEED_MODULER = api;
})(this);
