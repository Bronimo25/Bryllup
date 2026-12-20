const assert = require("node:assert");
const { total, advarsler, kr } = require("./calc.js");

// Holckenhavn: 1995/pers + 60.000 leje, 55 gæster
assert.strictEqual(total({ pris_pr_person: 1995, leje: 60000 }, 55), 169725);
// Kragerup: 1995 + bar 355, 60 gæster
assert.strictEqual(total({ pris_pr_person: 1995, tillaeg_pr_person: 355 }, 60), 141000);
// Minimum gæster: betaler for 55 selv ved 50
assert.strictEqual(total({ pris_pr_person: 1000, min_gaester: 55 }, 50), 55000);
// Manglende pris
assert.strictEqual(total({ pris_pr_person: null, tillaeg_pr_person: 940 }, 55), null);
assert.strictEqual(total({ pris_pr_person: "" }, 55), null);
// Strenge fra formularer
assert.strictEqual(total({ pris_pr_person: "2000", faste_tillaeg: "5000" }, 50), 105000);
// Advarsler
assert.deepStrictEqual(advarsler({ pris_pr_person: 1, min_gaester: 55 }, 50), ["Min. 55 gæster, der betales for 55"]);
assert.deepStrictEqual(advarsler({ pris_pr_person: 1, max_gaester: 50 }, 60), ["Maks. 50 gæster"]);
assert.strictEqual(kr(null), "–");
const { fremskriv, karakter } = require("./calc.js");
assert.strictEqual(Math.round(fremskriv(100000, 2026, 2030, 3)), 112551);
assert.strictEqual(fremskriv(100000, 2030, 2030, 3), 100000);
assert.strictEqual(fremskriv(100000, null, 2030, 3), 100000);
assert.strictEqual(fremskriv(null, 2026, 2030, 3), null);
assert.strictEqual(karakter({ a: 4, b: 5, c: null }), 4.5);
assert.strictEqual(karakter({}), null);
console.log("Alle tests bestået");
