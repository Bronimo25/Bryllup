// Prisberegning. Virker både i browseren og i Node (til test).
(function (root) {
  function num(v) {
    return v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v);
  }

  // Totalpris for et givet antal gæster. Returnerer null, hvis prisen pr. person mangler.
  function total(lok, gaester) {
    const pp = num(lok.pris_pr_person);
    if (pp === null) return null;
    const antal = Math.max(gaester, num(lok.min_gaester) || 0);
    return (pp + (num(lok.tillaeg_pr_person) || 0)) * antal
      + (num(lok.leje) || 0) + (num(lok.faste_tillaeg) || 0);
  }

  function advarsler(lok, gaester) {
    const a = [];
    const min = num(lok.min_gaester), max = num(lok.max_gaester);
    if (min && gaester < min) a.push("Min. " + min + " gæster, der betales for " + min);
    if (max && gaester > max) a.push("Maks. " + max + " gæster");
    if (num(lok.pris_pr_person) === null) a.push("Pris pr. person mangler");
    return a;
  }

  // Fremskriver en pris fra prisåret til bryllupsåret med en fast årlig stigning i procent.
  function fremskriv(belob, prisaar, maalaar, pct) {
    if (belob === null) return null;
    const aar = Math.max(0, (num(maalaar) || 0) - (num(prisaar) || num(maalaar) || 0));
    return belob * Math.pow(1 + (num(pct) || 0) / 100, aar);
  }

  // Gennemsnit af de udfyldte karakterer (1-5), eller null.
  function karakter(k) {
    const v = Object.values(k || {}).map(num).filter((x) => x !== null && x > 0);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  }

  function kr(v) {
    return v === null ? "–" : Math.round(v).toLocaleString("da-DK") + " kr";
  }

  const api = { total, advarsler, kr, num, fremskriv, karakter };
  if (typeof module !== "undefined") module.exports = api;
  else root.Calc = api;
})(this);
