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

  function kr(v) {
    return v === null ? "–" : Math.round(v).toLocaleString("da-DK") + " kr";
  }

  const api = { total, advarsler, kr, num };
  if (typeof module !== "undefined") module.exports = api;
  else root.Calc = api;
})(this);
