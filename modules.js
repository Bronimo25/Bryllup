// Fanerne Gæster, Budget, Tjekliste og Leverandører. Bygger på et fælles tabel-/formular-modul.
(function () {
  const B = window.Bryllup;
  const { esc, safeUrl, cfg, toast } = B;
  const kr = (v) => (v === null || v === undefined || v === "" ? "–" : Calc.kr(Number(v)));
  const sum = (rows, f) => rows.reduce((a, r) => a + (Number(f(r)) || 0), 0);
  const $ = (s, el = document) => el.querySelector(s);

  // ---------- Datalag ----------
  const db = {
    async list(t) {
      if (B.sb) {
        const { data, error } = await B.sb.from(t).select("*");
        if (error) throw error;
        return data;
      }
      let d = JSON.parse(localStorage.getItem("bryllup." + t) || "null");
      if (!d) {
        d = (window.SEED_MODULER[t] || []).map((r) => ({ ...r, id: crypto.randomUUID() }));
        localStorage.setItem("bryllup." + t, JSON.stringify(d));
      }
      return d;
    },
    async save(t, row, felter) {
      if (B.sb) {
        const r = {};
        felter.forEach((f) => (r[f] = row[f] === undefined ? null : row[f]));
        if (row.id) r.updated_at = new Date().toISOString();
        const { error } = row.id ? await B.sb.from(t).update(r).eq("id", row.id) : await B.sb.from(t).insert(r);
        if (error) throw error;
        return;
      }
      const d = await this.list(t);
      if (!row.id) { row.id = crypto.randomUUID(); d.push(row); }
      else d.splice(d.findIndex((x) => x.id === row.id), 1, row);
      localStorage.setItem("bryllup." + t, JSON.stringify(d));
    },
    async remove(t, id) {
      if (B.sb) {
        const { error } = await B.sb.from(t).delete().eq("id", id);
        if (error) throw error;
        return;
      }
      localStorage.setItem("bryllup." + t, JSON.stringify((await this.list(t)).filter((x) => x.id !== id)));
    }
  };

  // ---------- Modul-definitioner ----------
  const GAEST_STATUS = ["Ikke inviteret", "Inviteret", "Kommer", "Måske", "Kommer ikke"];
  const LEV_STATUS = ["Idé", "Kontaktet", "Tilbud modtaget", "Booket", "Fravalgt"];
  const LEV_KAT = ["Fotograf", "Video", "Musik/DJ", "Band", "Blomster", "Kage", "Påklædning", "Frisør/makeup", "Vielse", "Transport", "Toastmaster", "Andet"];
  const TIDSRAMMER = ["18-24 mdr før", "12-18 mdr før", "9-12 mdr før", "6-9 mdr før", "4-6 mdr før", "2-3 mdr før", "1 md før", "1 uge før", "Dagen", "Efter brylluppet"];
  const DAGE = ["Fredag", "Lørdag", "Søndag"];
  // Tider efter midnat (før kl. 6) hører til slutningen af dagen.
  const tidNoegle = (t) => (!t ? "9" : t < "06" ? "2" + t : "1" + t);
  const NAETTER = ["Fre", "Lør", "Fre+Lør"];
  const VAER_STATUS = ["Ikke booket", "Reserveret", "Booket", "Betalt"];
  const personer = (g) => (Number(g.voksne) || 0) + (Number(g.boern) || 0);

  // Budgetposten for lokation/mad/drikke (bruges til at sammenligne med den rangerede lokation).
  const lokPost = (rows) => (rows || []).find((r) => /lokation/i.test(r.post || ""));
  // Fordeling af budgettet på kategorier som små søjler.
  function kategorier(rows) {
    const k = {};
    rows.forEach((r) => { const n = r.kategori || "Andet"; k[n] = (k[n] || 0) + (Number(r.faktisk ?? r.budget) || 0); });
    const liste = Object.entries(k).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const max = liste.length ? liste[0][1] : 1;
    if (!liste.length) return "";
    return `<div class="card kat-fordeling"><h3>Fordeling på kategorier</h3>${liste.map(([n, v]) =>
      `<div class="kat-row"><span>${esc(n)}</span><div class="bar"><span class="under" style="width:${(v / max) * 100}%"></span></div><b>${kr(v)}</b><small class="muted">${Math.round((v / cfg.budget) * 100)}%</small></div>`).join("")}</div>`;
  }

  const MODULER = {
    gaester: {
      table: "bryllup_gaester", titel: "Gæsteliste", ny: "Tilføj gæst",
      felter: [
        { k: "navn", l: "Navn (person eller husstand)", req: true },
        { k: "gruppe", l: "Gruppe", ph: "fx Familie, Venner, Kolleger" },
        { k: "side", l: "Side", t: "select", o: ["Fælles", "Rune", "Partner"] },
        { k: "status", l: "Status", t: "select", o: GAEST_STATUS },
        { k: "voksne", l: "Voksne", t: "number", def: 1 },
        { k: "boern", l: "Børn", t: "number", def: 0 },
        { k: "fredag", l: "Fredag", t: "bool" },
        { k: "loerdag", l: "Lørdag", t: "bool", def: true },
        { k: "soendag", l: "Søndag", t: "bool" },
        { k: "overnatning", l: "Overnatter", t: "bool" },
        { k: "allergier", l: "Allergier/kost" },
        { k: "email", l: "E-mail", t: "email" },
        { k: "telefon", l: "Telefon", t: "tel" },
        { k: "adresse", l: "Adresse" },
        { k: "noter", l: "Noter", t: "textarea" }
      ],
      kolonner: [
        ["navn", "Navn", (r) => `<b>${esc(r.navn)}</b>`],
        ["gruppe", "Gruppe"], ["side", "Side"],
        ["status", "Status", (r) => `<span class="pill st-${slug(r.status)}">${esc(r.status)}</span>`],
        ["personer", "Pers.", (r) => personer(r), "r"],
        ["fredag", "Fre", null, "bool"], ["loerdag", "Lør", null, "bool"], ["soendag", "Søn", null, "bool"],
        ["overnatning", "Overnat", null, "bool"],
        ["allergier", "Allergier"], ["noter", "Noter", (r) => `<span class="clip">${esc(r.noter)}</span>`]
      ],
      filtre: [["status", "Status", GAEST_STATUS], ["side", "Side", ["Fælles", "Rune", "Partner"]]],
      sorter: (a, b) => a.navn.localeCompare(b.navn, "da"),
      opsummering(rows) {
        const st = (s) => sum(rows.filter((r) => r.status === s), personer);
        const aktive = rows.filter((r) => !["Kommer ikke", "Ikke inviteret"].includes(r.status));
        const dag = (k) => sum(aktive.filter((r) => r[k]), personer);
        const total = sum(rows.filter((r) => r.status !== "Kommer ikke"), personer);
        return `
          <div class="stat"><b>${total}</b><span>på listen</span></div>
          <div class="stat"><b class="under">${st("Kommer")}</b><span>kommer</span></div>
          <div class="stat"><b>${st("Inviteret") + st("Måske")}</b><span>afventer svar</span></div>
          <div class="stat"><b>${st("Kommer ikke")}</b><span>kommer ikke</span></div>
          <div class="stat"><b>${dag("fredag")} / ${dag("loerdag")} / ${dag("soendag")}</b><span>fre / lør / søn</span></div>
          <div class="stat"><b>${dag("overnatning")}</b><span>overnatter</span></div>
          <div class="stat wide"><span>Mål: ${cfg.gaesterMin}-${cfg.gaesterMax} gæster</span>
            <button class="link" data-act="brug" data-n="${total}">Brug ${total} som gæsteantal i lokationspriserne</button></div>`;
      },
      handling: { brug: (el) => B.setGaester(Number(el.dataset.n)) }
    },

    budget: {
      table: "bryllup_budget", titel: "Budget", ny: "Tilføj post",
      felter: [
        { k: "post", l: "Post", req: true },
        { k: "kategori", l: "Kategori", liste: true },
        { k: "budget", l: "Budget (kr)", t: "number" },
        { k: "faktisk", l: "Faktisk pris (kr)", t: "number" },
        { k: "betalt", l: "Betalt (kr)", t: "number" },
        { k: "forfald", l: "Forfaldsdato", t: "date" },
        { k: "leverandoer", l: "Leverandør" },
        { k: "noter", l: "Noter", t: "textarea" }
      ],
      kolonner: [
        ["kategori", "Kategori"],
        ["post", "Post", (r) => `<b>${esc(r.post)}</b>`],
        ["budget", "Budget", (r) => kr(r.budget), "r"],
        ["faktisk", "Faktisk", (r) => kr(r.faktisk), "r"],
        ["forskel", "Afvigelse", (r) => {
          if (r.faktisk == null || r.budget == null) return "–";
          const d = r.faktisk - r.budget;
          return `<span class="${d > 0 ? "over" : "under"}">${d > 0 ? "+" : ""}${kr(d)}</span>`;
        }, "r"],
        ["betalt", "Betalt", (r) => kr(r.betalt), "r"],
        ["mangler", "Mangler at betale", (r) => kr(Math.max(0, (r.faktisk ?? r.budget ?? 0) - (r.betalt || 0))), "r"],
        ["forfald", "Forfald", (r) => dato(r.forfald)],
        ["leverandoer", "Leverandør"], ["noter", "Noter", (r) => `<span class="clip">${esc(r.noter)}</span>`]
      ],
      filtre: [],
      sorter: (a, b) => (a.kategori || "").localeCompare(b.kategori || "", "da") || a.post.localeCompare(b.post, "da"),
      fod(rows) {
        return `<tr class="foot"><td></td><td>I alt</td><td class="r">${kr(sum(rows, (r) => r.budget))}</td>
          <td class="r">${kr(sum(rows, (r) => r.faktisk))}</td><td></td><td class="r">${kr(sum(rows, (r) => r.betalt))}</td>
          <td class="r">${kr(sum(rows, (r) => Math.max(0, (r.faktisk ?? r.budget ?? 0) - (r.betalt || 0))))}</td><td colspan="3"></td></tr>`;
      },
      opsummering(rows) {
        const planlagt = sum(rows, (r) => r.budget);
        const forventet = sum(rows, (r) => r.faktisk ?? r.budget);
        const betalt = sum(rows, (r) => r.betalt);
        const rest = cfg.budget - forventet;
        const pct = Math.min(100, (forventet / cfg.budget) * 100);
        const k = forventet > cfg.budget ? "over" : forventet > cfg.budget * 0.9 ? "taet" : "under";
        const lok = B.valgtLokation();
        return `
          <div class="stat"><b>${kr(cfg.budget)}</b><span>budgetloft</span></div>
          <div class="stat"><b>${kr(planlagt)}</b><span>fordelt i budgettet</span></div>
          <div class="stat"><b class="${k}">${kr(forventet)}</b><span>forventet (faktisk, ellers budget)</span></div>
          <div class="stat"><b class="${rest < 0 ? "over" : "under"}">${kr(Math.abs(rest))}</b><span>${rest < 0 ? "over loftet" : "tilbage"}</span></div>
          <div class="stat"><b>${kr(betalt)}</b><span>betalt</span></div>
          <div class="stat wide"><div class="bar"><span class="${k}" style="width:${pct}%"></span></div>
            ${lok ? `<small class="muted">Rangeret #1: ${esc(lok.navn)} koster ${Calc.kr(lok.total)} ved ${lok.gaester} gæster.</small>` : ""}
            ${lokPost(rows) && lok && lok.total !== null && Math.abs((lokPost(rows).faktisk ?? lokPost(rows).budget ?? 0) - lok.total) > 500
              ? `<small class="${lok.total > (lokPost(rows).faktisk ?? lokPost(rows).budget ?? 0) ? "over" : "muted"}">Posten "${esc(lokPost(rows).post)}" står til ${kr(lokPost(rows).faktisk ?? lokPost(rows).budget)}, men #1 koster ${Calc.kr(lok.total)}.
                <button class="link" data-act="lok" data-id="${esc(lokPost(rows).id)}" data-v="${Math.round(lok.total)}">Sæt posten til ${Calc.kr(lok.total)}</button></small>` : ""}</div>
          ${kategorier(rows)}`;
      },
      handling: {
        async lok(el) {
          const r = (data.budget || []).find((x) => String(x.id) === el.dataset.id);
          if (!r || !confirm(`Sæt budgettet for "${r.post}" til ${Calc.kr(Number(el.dataset.v))}?`)) return;
          r.budget = Number(el.dataset.v);
          try { await db.save("bryllup_budget", r, ["budget"]); toast("Budgetposten er opdateret"); hent("budget"); }
          catch (err) { toast("Kunne ikke gemme: " + err.message, true); }
        }
      }
    },

    tjekliste: {
      table: "bryllup_tjekliste", titel: "Tjekliste", ny: "Tilføj opgave",
      felter: [
        { k: "titel", l: "Opgave", req: true },
        { k: "tidsramme", l: "Hvornår", t: "select", o: TIDSRAMMER },
        { k: "kategori", l: "Kategori", liste: true },
        { k: "frist", l: "Frist", t: "date" },
        { k: "ansvarlig", l: "Ansvarlig", t: "select", o: ["Begge", "Rune", "Partner"] },
        { k: "prioritet", l: "Prioritet", t: "select", o: ["Høj", "Medium", "Lav"], def: "Medium" },
        { k: "faerdig", l: "Færdig", t: "bool" },
        { k: "noter", l: "Noter", t: "textarea" }
      ],
      kolonner: [
        ["faerdig", "✓", null, "bool"],
        ["titel", "Opgave", (r) => `<span class="${r.faerdig ? "done" : ""}">${esc(r.titel)}</span>`],
        ["kategori", "Kategori"], ["ansvarlig", "Ansvarlig"],
        ["frist", "Frist", (r) => dato(r.frist)],
        ["noter", "Noter", (r) => `<span class="clip">${esc(r.noter)}</span>`]
      ],
      filtre: [["ansvarlig", "Ansvarlig", ["Begge", "Rune", "Partner"]], ["faerdig", "Vis", [["false", "Mangler"], ["true", "Færdige"]]]],
      gruppe: (r) => r.tidsramme || "Uden tidsramme",
      gruppeOrden: TIDSRAMMER,
      gruppeInfo: (rs) => `${rs.filter((r) => r.faerdig).length}/${rs.length}`,
      sorter: (a, b) => (a.sortering ?? 9999) - (b.sortering ?? 9999),
      opsummering(rows) {
        const f = rows.filter((r) => r.faerdig).length;
        const pct = rows.length ? Math.round((f / rows.length) * 100) : 0;
        return `<div class="stat"><b>${f} / ${rows.length}</b><span>opgaver færdige</span></div>
          <div class="stat wide"><div class="bar"><span class="under" style="width:${pct}%"></span></div><small class="muted">${pct}% klaret</small></div>`;
      },
      nyStandard: (rows) => ({ sortering: Math.max(0, ...rows.map((r) => r.sortering || 0)) + 1 })
    },

    program: {
      table: "bryllup_program", titel: "Tidsplan for dagene", ny: "Tilføj programpunkt",
      felter: [
        { k: "punkt", l: "Programpunkt", req: true },
        { k: "dag", l: "Dag", t: "select", o: DAGE },
        { k: "tid", l: "Start", t: "time" },
        { k: "slut", l: "Slut", t: "time" },
        { k: "sted", l: "Sted" },
        { k: "ansvarlig", l: "Ansvarlig" },
        { k: "vis_gaester", l: "Vis på gæstesiden", t: "bool", def: true },
        { k: "noter", l: "Noter", t: "textarea" }
      ],
      kolonner: [
        ["tid", "Tid", (r) => `<b>${esc(r.tid)}${r.slut ? "–" + esc(r.slut) : ""}</b>`],
        ["punkt", "Programpunkt", (r) => `<b>${esc(r.punkt)}</b>`],
        ["sted", "Sted"], ["ansvarlig", "Ansvarlig"],
        ["vis_gaester", "På gæsteside", null, "bool"],
        ["noter", "Noter", (r) => `<span class="clip">${esc(r.noter)}</span>`]
      ],
      filtre: [["dag", "Dag", DAGE]],
      gruppe: (r) => r.dag || "Lørdag",
      gruppeOrden: DAGE,
      gruppeInfo: (rs) => `${rs.length} punkter`,
      sorter: (a, b) => tidNoegle(a.tid).localeCompare(tidNoegle(b.tid)),
      opsummering(rows) {
        return DAGE.map((d) => { const r = rows.filter((x) => x.dag === d).sort((a, b) => tidNoegle(a.tid).localeCompare(tidNoegle(b.tid)));
          return `<div class="stat"><b>${r.length ? esc(r[0].tid) + "–" + esc(r[r.length - 1].slut || r[r.length - 1].tid) : "–"}</b><span>${d}: ${r.length} punkter</span></div>`; }).join("");
      }
    },

    overnatning: {
      table: "bryllup_gaester", titel: "Overnatning for gæster", ny: null,
      tom: "Ingen gæster overnatter endnu. Sæt flueben i \"Overnat\" på gæstelisten.",
      vis: (r) => r.overnatning && r.status !== "Kommer ikke",
      felter: [
        { k: "naetter", l: "Nætter", t: "select", o: NAETTER },
        { k: "vaerelse", l: "Værelse (nr. eller navn)", ph: "fx 12 eller Tårnværelset" },
        { k: "vaerelse_status", l: "Booking", t: "select", o: VAER_STATUS },
        { k: "overnatning", l: "Overnatter", t: "bool" }
      ],
      kolonner: [
        ["navn", "Gæst", (r) => `<b>${esc(r.navn)}</b>`],
        ["personer", "Pers.", (r) => personer(r), "r"],
        ["status", "Svar", (r) => `<span class="pill st-${slug(r.status)}">${esc(r.status)}</span>`],
        ["naetter", "Nætter", (r) => esc(r.naetter) || "<span class='muted'>Ikke valgt</span>"],
        ["vaerelse", "Værelse"],
        ["vaerelse_status", "Booking", (r) => `<span class="pill st-${slug(r.vaerelse_status)}">${esc(r.vaerelse_status || "Ikke booket")}</span>`],
        ["allergier", "Allergier"]
      ],
      filtre: [["naetter", "Nætter", NAETTER], ["vaerelse_status", "Booking", VAER_STATUS]],
      sorter: (a, b) => (a.vaerelse || "zzz").localeCompare(b.vaerelse || "zzz", "da", { numeric: true }) || a.navn.localeCompare(b.navn, "da"),
      opsummering(rows) {
        const nat = (n) => sum(rows.filter((r) => (r.naetter || "").includes(n)), personer);
        const vaer = new Set(rows.map((r) => r.vaerelse).filter(Boolean));
        const lok = B.lokationer.slice().sort((a, b) => (a.rangering ?? 99) - (b.rangering ?? 99))[0];
        return `<div class="stat"><b>${sum(rows, personer)}</b><span>personer overnatter</span></div>
          <div class="stat"><b>${nat("Fre")}</b><span>fredag nat</span></div>
          <div class="stat"><b>${nat("Lør")}</b><span>lørdag nat</span></div>
          <div class="stat"><b>${vaer.size}${lok && lok.vaerelser ? " / " + lok.vaerelser : ""}</b><span>værelser fordelt${lok && lok.vaerelser ? " (" + esc(lok.navn) + ")" : ""}</span></div>
          <div class="stat"><b class="under">${rows.filter((r) => r.vaerelse_status === "Booket").length}</b><span>booket</span></div>
          ${lok && lok.vaerelsespris ? `<div class="stat wide"><span>Værelsespris hos ${esc(lok.navn)}: ${esc(lok.vaerelsespris)}. Gæsterne betaler selv.</span></div>` : ""}`;
      }
    },

    leverandoerer: {
      table: "bryllup_leverandoerer", titel: "Leverandører", ny: "Tilføj leverandør",
      felter: [
        { k: "navn", l: "Navn", req: true },
        { k: "kategori", l: "Kategori", t: "select", o: LEV_KAT },
        { k: "status", l: "Status", t: "select", o: LEV_STATUS },
        { k: "pris", l: "Pris (kr)", t: "number" },
        { k: "vurdering", l: "Vurdering (0-5)", t: "number" },
        { k: "kontakt", l: "Kontaktperson" },
        { k: "telefon", l: "Telefon", t: "tel" },
        { k: "email", l: "E-mail", t: "email" },
        { k: "hjemmeside", l: "Hjemmeside", t: "url" },
        { k: "noter", l: "Noter", t: "textarea" }
      ],
      kolonner: [
        ["kategori", "Kategori"],
        ["navn", "Navn", (r) => `<b>${esc(r.navn)}</b>`],
        ["status", "Status", (r) => `<span class="pill st-${slug(r.status)}">${esc(r.status)}</span>`],
        ["pris", "Pris", (r) => kr(r.pris), "r"],
        ["vurdering", "★", (r) => "★".repeat(r.vurdering || 0)],
        ["kontakt", "Kontakt", (r) => [esc(r.kontakt), r.telefon ? `<a href="tel:${esc(r.telefon)}">${esc(r.telefon)}</a>` : "", r.email ? `<a href="mailto:${esc(r.email)}">Mail</a>` : ""].filter(Boolean).join(" · ")],
        ["hjemmeside", "Web", (r) => (safeUrl(r.hjemmeside) ? `<a href="${esc(r.hjemmeside)}" target="_blank" rel="noopener">Åbn</a>` : "")],
        ["noter", "Noter", (r) => `<span class="clip">${esc(r.noter)}</span>`]
      ],
      filtre: [["kategori", "Kategori", LEV_KAT], ["status", "Status", LEV_STATUS]],
      sorter: (a, b) => (a.kategori || "").localeCompare(b.kategori || "", "da") || (b.vurdering || 0) - (a.vurdering || 0),
      opsummering(rows) {
        const booket = rows.filter((r) => r.status === "Booket");
        const kat = new Set(rows.map((r) => r.kategori).filter(Boolean));
        return `<div class="stat"><b>${rows.length}</b><span>leverandører</span></div>
          <div class="stat"><b>${kat.size}</b><span>kategorier</span></div>
          <div class="stat"><b class="under">${booket.length}</b><span>booket</span></div>
          <div class="stat"><b>${kr(sum(booket, (r) => r.pris))}</b><span>pris for bookede</span></div>`;
      }
    }
  };

  function slug(s) { return String(s || "").toLowerCase().replace(/[^a-zæøå]+/g, "-"); }
  function dato(d) { return d ? new Date(d + "T12:00").toLocaleDateString("da-DK", { day: "numeric", month: "short", year: "numeric" }) : ""; }

  // ---------- Generisk visning ----------
  const data = {};
  const tilstand = {};

  let hent = async function (navn) {
    const m = MODULER[navn];
    try { data[navn] = await db.list(m.table); render(navn); }
    catch (e) { $(`#view-${navn}`).innerHTML = `<p class="error">Kunne ikke hente: ${esc(e.message)}</p>`; }
  }

  function render(navn) {
    const m = MODULER[navn], sek = $("#view-" + navn), st = (tilstand[navn] ||= { q: "", f: {} });
    if (!sek.dataset.init) {
      sek.dataset.init = 1;
      sek.innerHTML = `
        <div class="toolbar">
          <h2>${m.titel} <span class="muted m-count"></span></h2><span class="spacer"></span>
          <label>Søg <input class="m-q" type="search"></label>
          ${m.filtre.map(([k, l, o]) => `<label>${l}<select data-f="${k}"><option value="">Alle</option>
            ${o.map((x) => (Array.isArray(x) ? `<option value="${x[0]}">${x[1]}</option>` : `<option>${esc(x)}</option>`)).join("")}</select></label>`).join("")}
          <button class="m-csv" title="Hent listen som regneark (CSV)">Eksportér</button>
          ${m.ny ? `<button class="primary m-add">+ ${m.ny}</button>` : ""}
        </div>
        <div class="stats m-sum"></div>
        <div class="table-wrap"><table class="grid m-table"></table></div>`;
      $(".m-q", sek).oninput = (e) => { st.q = e.target.value.toLowerCase(); render(navn); };
      sek.querySelectorAll("select[data-f]").forEach((s) => (s.onchange = () => { st.f[s.dataset.f] = s.value; render(navn); }));
      if (m.ny) $(".m-add", sek).onclick = () => aabn(navn, null);
      $(".m-csv", sek).onclick = () => csv(m.titel, m.felter, st.rows || []);
      $(".m-sum", sek).onclick = (e) => { const a = e.target.closest("[data-act]"); if (a) m.handling[a.dataset.act](a); };
    }
    const alle = (data[navn] || []).filter(m.vis || (() => true));
    const rows = alle.filter((r) =>
      (!st.q || Object.values(r).some((v) => typeof v === "string" && v.toLowerCase().includes(st.q))) &&
      Object.entries(st.f).every(([k, v]) => !v || String(r[k] ?? false) === v)
    ).sort(m.sorter);
    st.rows = rows;
    $(".m-count", sek).textContent = `(${rows.length})`;
    $(".m-sum", sek).innerHTML = m.opsummering(alle);

    const thead = `<thead><tr>${m.kolonner.map(([k, l, , c]) => `<th class="${c === "r" ? "r" : ""}">${l}</th>`).join("")}</tr></thead>`;
    const tr = (r) => `<tr data-id="${esc(r.id)}">${m.kolonner.map(([k, , f, c]) =>
      c === "bool" ? `<td><input type="checkbox" data-k="${k}" ${r[k] ? "checked" : ""}></td>`
        : `<td class="${c === "r" ? "r" : ""}">${f ? f(r) : esc(r[k])}</td>`).join("")}</tr>`;
    let body = "";
    if (m.gruppe) {
      const grp = {};
      rows.forEach((r) => (grp[m.gruppe(r)] ||= []).push(r));
      const orden = Object.keys(grp).sort((a, b) => idx(m.gruppeOrden, a) - idx(m.gruppeOrden, b));
      body = orden.map((g) => `<tr class="grp"><th colspan="${m.kolonner.length}">${esc(g)} <span class="muted">${m.gruppeInfo ? m.gruppeInfo(grp[g]) : ""}</span></th></tr>` + grp[g].map(tr).join("")).join("");
    } else body = rows.map(tr).join("");
    const tbl = $(".m-table", sek);
    tbl.innerHTML = thead + `<tbody>${body || `<tr><td colspan="${m.kolonner.length}" class="hint">${m.tom || `Intet endnu. Tryk "+ ${m.ny}".`}</td></tr>`}</tbody>` + (m.fod ? `<tfoot>${m.fod(rows)}</tfoot>` : "");
    tbl.querySelectorAll("tbody tr[data-id]").forEach((el) => {
      const r = alle.find((x) => String(x.id) === el.dataset.id);
      el.onclick = (e) => { if (!e.target.closest("a, input, button")) aabn(navn, r); };
      el.querySelectorAll("input[type=checkbox]").forEach((cb) => (cb.onchange = async () => {
        r[cb.dataset.k] = cb.checked;
        render(navn);
        try { await db.save(m.table, r, m.felter.map((f) => f.k)); } catch (err) { toast("Kunne ikke gemme: " + err.message, true); hent(navn); }
      }));
    });
  }
  // Henter de viste rækker som CSV (semikolon og BOM, så Excel åbner æ, ø og å rigtigt).
  function csv(titel, felter, rows) {
    const celle = (v) => { v = v === null || v === undefined ? "" : typeof v === "boolean" ? (v ? "Ja" : "Nej") : String(v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const tekst = [felter.map((f) => celle(f.l)).join(";"), ...rows.map((r) => felter.map((f) => celle(r[f.k])).join(";"))].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + tekst], { type: "text/csv;charset=utf-8" }));
    a.download = "bryllup-" + titel.toLowerCase().replace(/[^a-zæøå0-9]+/g, "-") + ".csv";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 1000);
    toast(rows.length + " rækker hentet");
  }
  const idx = (arr, v) => { const i = (arr || []).indexOf(v); return i < 0 ? 999 : i; };

  // ---------- Generisk formular ----------
  const dlg = $("#mdlg"), form = $("#mform");
  let aktiv = null;

  function aabn(navn, r) {
    const m = MODULER[navn];
    aktiv = { navn, r };
    const kat = [...new Set((data[navn] || []).map((x) => x.kategori).filter(Boolean))];
    $("#m-felter").innerHTML = `<h2>${r ? "Redigér" : m.ny}</h2>` + m.felter.map((f) => {
      const v = r ? r[f.k] : f.def;
      const val = v === null || v === undefined ? "" : esc(v);
      if (f.t === "bool") return `<label class="chk"><input type="checkbox" name="${f.k}" ${v ? "checked" : ""}> ${f.l}</label>`;
      if (f.t === "select") return `<label>${f.l}<select name="${f.k}">${f.o.map((o) => `<option ${o === v ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
      if (f.t === "textarea") return `<label class="full">${f.l}<textarea name="${f.k}" rows="3">${val}</textarea></label>`;
      const type = f.t === "number" ? "number" : f.t || "text";
      return `<label>${f.l}<input name="${f.k}" type="${type}" value="${val}" ${f.req ? "required" : ""} ${f.ph ? `placeholder="${esc(f.ph)}"` : ""}
        ${type === "number" ? 'inputmode="numeric"' : ""} ${f.liste ? `list="dl-${f.k}"` : ""}>
        ${f.liste ? `<datalist id="dl-${f.k}">${kat.map((k) => `<option value="${esc(k)}">`).join("")}</datalist>` : ""}</label>`;
    }).join("");
    $("#m-delete").hidden = !r;
    dlg.showModal();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { navn, r } = aktiv, m = MODULER[navn];
    const row = r ? { ...r } : { ...(m.nyStandard ? m.nyStandard(data[navn] || []) : {}) };
    for (const f of m.felter) {
      const el = form.elements[f.k];
      if (f.t === "bool") row[f.k] = el.checked;
      else if (f.t === "number") row[f.k] = el.value === "" ? null : Number(el.value);
      else if (f.t === "date") row[f.k] = el.value || null;
      else row[f.k] = el.value.trim();
    }
    const felter = [...m.felter.map((f) => f.k), ...(m.nyStandard ? Object.keys(m.nyStandard([])) : [])];
    try { await db.save(m.table, row, felter); dlg.close(); toast("Gemt"); hent(navn); }
    catch (err) { toast("Kunne ikke gemme: " + err.message, true); }
  });
  $("#m-cancel").onclick = () => dlg.close();
  $("#m-delete").onclick = async () => {
    const { navn, r } = aktiv, m = MODULER[navn];
    if (!confirm("Slet denne række?")) return;
    try { await db.remove(m.table, r.id); dlg.close(); toast("Slettet"); hent(navn); }
    catch (err) { toast("Kunne ikke slette: " + err.message, true); }
  };

  // ---------- Bordplan (tegning af salen med flytbare borde) ----------
  const BORD_FORMER = ["Rund", "Rektangulært", "Langbord", "Brudebord", "Dansegulv", "Scene", "Buffet", "Bar"];
  const IKKE_BORD = ["Dansegulv", "Scene", "Buffet", "Bar"];
  const BORD_STD = { // bredde, højde i meter, pladser
    "Rund": [1.8, 1.8, 8], "Rektangulært": [1.8, 0.9, 6], "Langbord": [4, 1, 12], "Brudebord": [3.5, 0.9, 6],
    "Dansegulv": [4, 4, 0], "Scene": [3, 2, 0], "Buffet": [3, 0.8, 0], "Bar": [2, 0.7, 0]
  };
  const BORD_FARVER = ["#f4dfe3", "#f8e8c8", "#dfeadf", "#dde6f3", "#e9dff3", "#ffffff"];
  const BORD_GEM = ["navn", "pladser", "form", "sortering", "x", "y", "bredde", "hoejde", "rotation", "farve"];
  MODULER.borde = { table: "bryllup_borde", ny: "Tilføj bord", felter: [{ k: "navn", l: "Bordnavn", req: true }] };
  const bp = { valgt: null, rum: { bredde: 14, laengde: 9 }, zoom: Number(localStorage.getItem("bryllup.bpzoom2")) || 1, auto: !localStorage.getItem("bryllup.bpzoom2") };
  const SKALA = 44; // pixel pr. meter ved zoom 1
  const rund1 = (v) => Math.round(v * 10) / 10;

  async function bordplan() {
    const sek = $("#view-bordplan");
    try {
      [data.gaester, data.borde] = await Promise.all([db.list("bryllup_gaester"), db.list("bryllup_borde")]);
      const r = await B.info.get("bordplan");
      if (r && r.bredde && r.laengde) bp.rum = { bredde: Number(r.bredde), laengde: Number(r.laengde) };
    } catch (e) { sek.innerHTML = `<p class="error">Kunne ikke hente: ${esc(e.message)}</p>`; return; }
    // Borde uden position (fra den gamle liste) får en plads i salen
    let x = 1, y = 1, rk = 0;
    const ny = [];
    for (const b of data.borde) {
      if (b.x != null && b.y != null && b.bredde) continue;
      const [w, h, p] = BORD_STD[b.form] || BORD_STD.Rund;
      b.bredde = b.bredde || w; b.hoejde = b.hoejde || h; b.rotation = b.rotation || 0;
      if (x + b.bredde > bp.rum.bredde - 0.5) { x = 1; y += rk + 1.2; rk = 0; }
      b.x = x; b.y = y; x += b.bredde + 1.2; rk = Math.max(rk, b.hoejde);
      ny.push(b);
    }
    for (const b of ny) { try { await db.save("bryllup_borde", b, BORD_GEM); } catch (e) { /* kolonner mangler */ } }
    tegnBordplan();
  }

  const erBord = (b) => !IKKE_BORD.includes(b.form);
  // Stolepladser i meter, relativt til bordets midte (før rotation)
  function stole(b) {
    const n = erBord(b) ? Math.max(0, Number(b.pladser) || 0) : 0, w = Number(b.bredde), h = Number(b.hoejde), s = [];
    if (b.form === "Rund") {
      const r = Math.max(w, h) / 2 + 0.22;
      for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI - Math.PI / 2; s.push([Math.cos(a) * r, Math.sin(a) * r]); }
    } else {
      const bund = b.form === "Brudebord" ? n : Math.floor(n / 2), top = b.form === "Brudebord" ? 0 : n - bund;
      const rk = (k, y) => { for (let i = 0; i < k; i++) s.push([-w / 2 + (w * (i + 0.5)) / k, y]); };
      rk(top, -h / 2 - 0.22); rk(bund, h / 2 + 0.22);
    }
    return s;
  }

  function tegnBordplan() {
    const sek = $("#view-bordplan");
    const S = SKALA * bp.zoom;
    const gaester = (data.gaester || []).filter((g) => !["Kommer ikke", "Ikke inviteret"].includes(g.status)).sort((a, b) => a.navn.localeCompare(b.navn, "da"));
    const borde = (data.borde || []).slice().sort((a, b) => (a.sortering ?? 99) - (b.sortering ?? 99));
    const bordeKunBord = borde.filter(erBord);
    const bordIds = new Set(bordeKunBord.map((b) => String(b.id)));
    const ved = (id) => gaester.filter((g) => String(g.bord) === String(id));
    const uplac = gaester.filter((g) => !bordIds.has(String(g.bord)));
    const placeret = sum(gaester.filter((g) => bordIds.has(String(g.bord))), personer);
    const pladser = sum(bordeKunBord, (b) => b.pladser);
    const valgt = borde.find((b) => String(b.id) === String(bp.valgt)) || null;
    const valg = (g) => `<select class="bp-sel" data-g="${esc(g.id)}"><option value="">Uden bord</option>${bordeKunBord.map((b) => `<option value="${esc(b.id)}" ${String(g.bord) === String(b.id) ? "selected" : ""}>${esc(b.navn)}</option>`).join("")}</select>`;
    const chip = (g) => `<div class="chip" draggable="true" data-g="${esc(g.id)}" title="${esc(g.allergier ? "Allergier: " + g.allergier : "")}">
      <span><b>${esc(g.navn)}</b> <small class="muted">${personer(g)} pers.${g.allergier ? " · ⚠" : ""}</small></span>${valg(g)}</div>`;
    const obj = (b) => {
      const p = erBord(b) ? sum(ved(b.id), personer) : 0, fuld = p > (Number(b.pladser) || 0);
      const st = stole(b);
      return `<div class="bp-obj ${b.form === "Rund" ? "rund" : ""} ${erBord(b) ? "bp-drop" : "ikke"} ${fuld ? "fuld" : ""} ${String(b.id) === String(bp.valgt) ? "valgt" : ""}"
        data-b="${esc(b.id)}" data-bord="${erBord(b) ? esc(b.id) : ""}"
        style="left:${b.x * S}px;top:${b.y * S}px;width:${b.bredde * S}px;height:${b.hoejde * S}px;transform:rotate(${b.rotation || 0}deg);background:${esc(b.farve || "#f4dfe3")}">
        ${st.map(([sx, sy], i) => `<i class="stol ${i < p ? "optaget" : ""} ${fuld ? "fuld" : ""}" style="left:${(b.bredde / 2 + sx) * S}px;top:${(b.hoejde / 2 + sy) * S}px"></i>`).join("")}
        <span class="bp-lbl"><b>${esc(b.navn)}</b>${erBord(b) ? `<small class="${fuld ? "over" : ""}">${p}/${b.pladser}</small>` : ""}</span>
      </div>`;
    };
    const num = (k, l, v, st = 0.1, min = 0.3) => `<label>${l}<input type="number" data-f="${k}" value="${v ?? ""}" step="${st}" min="${min}"></label>`;
    const insp = !valgt ? `<h3>Vælg et bord</h3><p class="hint">Klik på et bord i salen for at ændre størrelse, form, pladser og farve. Træk bordet for at flytte det.</p>` : `
      <h3>${esc(valgt.navn)}</h3>
      <label>Navn<input data-f="navn" value="${esc(valgt.navn)}"></label>
      <label>Form<select data-f="form">${BORD_FORMER.map((f) => `<option ${f === valgt.form ? "selected" : ""}>${f}</option>`).join("")}</select></label>
      ${erBord(valgt) ? num("pladser", "Pladser", valgt.pladser, 1, 0) : ""}
      <div class="bp-2">${num("bredde", valgt.form === "Rund" ? "Diameter (m)" : "Længde (m)", valgt.bredde)}${valgt.form === "Rund" ? "" : num("hoejde", "Bredde (m)", valgt.hoejde)}</div>
      <label>Drejning (°)<input type="number" data-f="rotation" value="${Math.round(valgt.rotation || 0)}" step="15"></label>
      <div class="bp-rot"><button data-rot="-15">⟲ 15°</button><button data-rot="15">⟳ 15°</button><button data-rot="90">90°</button></div>
      <div class="bp-farver">${BORD_FARVER.map((c) => `<button class="farve ${c === (valgt.farve || BORD_FARVER[0]) ? "on" : ""}" data-farve="${c}" style="background:${c}" title="Farve"></button>`).join("")}</div>
      ${erBord(valgt) ? `<h4>Gæster (${sum(ved(valgt.id), personer)}/${valgt.pladser})</h4>${ved(valgt.id).map(chip).join("") || '<p class="hint">Træk gæster herhen.</p>'}` : ""}
      <div class="bp-akt"><button class="bp-dup">Kopiér</button><button class="bp-slet danger">Slet</button></div>`;
    sek.innerHTML = `
      <div class="toolbar"><h2>Bordplan</h2><span class="spacer"></span>
        <label class="bp-zoom">Zoom <input type="range" id="bp-zoom" min="0.3" max="3" step="0.05" value="${bp.zoom}"></label>
        <button class="bp-fit">Tilpas til skærm</button><button class="bp-full">${$("#view-bordplan").classList.contains("bp-fuld") ? "Luk fuld skærm" : "Fuld skærm"}</button>
        <button class="bp-rum">Salens størrelse: ${bp.rum.bredde} × ${bp.rum.laengde} m</button></div>
      <div class="bp-paletter"><span class="muted">Tilføj:</span> ${BORD_FORMER.map((f) => `<button class="bp-add" data-form="${f}">+ ${f}</button>`).join("")}</div>
      <div class="stats">
        <div class="stat"><b>${placeret} / ${sum(gaester, personer)}</b><span>personer placeret</span></div>
        <div class="stat"><b>${bordeKunBord.length}</b><span>borde</span></div>
        <div class="stat"><b class="${pladser < sum(gaester, personer) ? "over" : "under"}">${pladser}</b><span>pladser i alt</span></div>
        <div class="stat wide"><span class="muted">Træk borde rundt i salen. Træk gæster fra listen ind på et bord. Gæster med "Kommer ikke" vises ikke.</span></div>
      </div>
      <div class="bp bp3">
        <div class="bp-col card bp-drop" data-bord="">
          <h3>Uden bord <span class="muted">(${sum(uplac, personer)})</span></h3>
          ${uplac.map(chip).join("") || '<p class="hint">Alle er placeret.</p>'}
        </div>
        <div class="bp-sal-wrap"><div class="bp-sal" style="width:${bp.rum.bredde * S}px;height:${bp.rum.laengde * S}px;background-size:${S}px ${S}px">
          ${borde.map(obj).join("") || '<p class="hint" style="padding:20px">Ingen borde endnu. Brug knapperne ovenfor.</p>'}</div></div>
        <div class="bp-insp card">${insp}</div>
      </div>`;
    if (bp.auto) { // tilpas salen til det tilgængelige areal
      const w = $(".bp-sal-wrap", sek), fit = Math.min((w.clientWidth - 24) / (bp.rum.bredde * SKALA), (w.clientHeight - 24) / (bp.rum.laengde * SKALA));
      const z = Math.round(Math.min(3, Math.max(0.3, fit)) * 20) / 20;
      if (Math.abs(z - bp.zoom) > 0.04) { bp.zoom = z; return tegnBordplan(); }
    }
    bindBordplan(S);
  }

  function bindBordplan(S) {
    const sek = $("#view-bordplan");
    const find = (id) => data.borde.find((x) => String(x.id) === String(id));
    const gem = async (b) => { try { await db.save("bryllup_borde", b, BORD_GEM); } catch (err) { alert("Kunne ikke gemme: " + err.message); bordplan(); } };
    const flyt = async (gid, bord) => {
      const g = data.gaester.find((x) => String(x.id) === String(gid));
      if (!g || String(g.bord || "") === String(bord)) return;
      g.bord = bord;
      tegnBordplan();
      try { await db.save("bryllup_gaester", g, ["bord"]); } catch (err) { alert("Kunne ikke gemme: " + err.message); bordplan(); }
    };
    sek.querySelectorAll(".bp-sel").forEach((s) => (s.onchange = () => flyt(s.dataset.g, s.value)));
    sek.querySelectorAll(".chip").forEach((c) => (c.ondragstart = (e) => e.dataTransfer.setData("text/plain", c.dataset.g)));
    sek.querySelectorAll(".bp-drop").forEach((d) => {
      d.ondragover = (e) => { e.preventDefault(); d.classList.add("over-drop"); };
      d.ondragleave = () => d.classList.remove("over-drop");
      d.ondrop = (e) => { e.preventDefault(); d.classList.remove("over-drop"); flyt(e.dataTransfer.getData("text/plain"), d.dataset.bord); };
    });
    // Zoom og salens størrelse
    $("#bp-zoom", sek).oninput = (e) => { bp.zoom = Number(e.target.value); bp.auto = false; localStorage.setItem("bryllup.bpzoom2", bp.zoom); tegnBordplan(); };
    $(".bp-fit", sek).onclick = () => { bp.auto = true; localStorage.removeItem("bryllup.bpzoom2"); bp.zoom = 0; tegnBordplan(); };
    $(".bp-full", sek).onclick = () => { sek.classList.toggle("bp-fuld"); tegnBordplan(); };
    if (!window.__bpEsc) { window.__bpEsc = true; document.addEventListener("keydown", (e) => { const s = $("#view-bordplan"); if (e.key === "Escape" && s.classList.contains("bp-fuld")) { s.classList.remove("bp-fuld"); tegnBordplan(); } }); }
    $(".bp-rum", sek).onclick = async () => {
      const b = parseFloat(prompt("Salens bredde i meter:", bp.rum.bredde)), l = parseFloat(prompt("Salens længde i meter:", bp.rum.laengde));
      if (!(b >= 4 && l >= 4)) return;
      bp.rum = { bredde: b, laengde: l };
      bp.auto = !localStorage.getItem("bryllup.bpzoom2");
      tegnBordplan();
      try { await B.info.set("bordplan", bp.rum); } catch (err) { alert("Kunne ikke gemme: " + err.message); }
    };
    // Tilføj bord/element
    sek.querySelectorAll(".bp-add").forEach((k) => (k.onclick = async () => {
      const f = k.dataset.form, [w, h, p] = BORD_STD[f];
      const antal = data.borde.filter((b) => b.form === f).length + 1;
      const b = { navn: (erBord({ form: f }) ? "Bord " : f + " ") + (erBord({ form: f }) ? data.borde.filter(erBord).length + 1 : antal), form: f, pladser: p, bredde: w, hoejde: h, rotation: 0,
        x: rund1(Math.max(0.5, (bp.rum.bredde - w) / 2 + (data.borde.length % 6) * 0.7)), y: rund1(Math.max(0.5, (bp.rum.laengde - h) / 2 + (data.borde.length % 6) * 0.7)), farve: BORD_FARVER[0],
        sortering: Math.max(0, ...data.borde.map((r) => r.sortering || 0)) + 1 };
      try { await db.save("bryllup_borde", b, BORD_GEM); await bordplanHentBorde(); bp.valgt = (data.borde.find((r) => r.navn === b.navn && r.x === b.x && r.y === b.y) || {}).id; tegnBordplan(); }
      catch (err) { alert("Kunne ikke gemme: " + err.message); }
    }));
    // Træk borde rundt (mus og touch)
    sek.querySelectorAll(".bp-obj").forEach((el) => {
      el.onpointerdown = (e) => {
        if (e.button > 0) return;
        const b = find(el.dataset.b); if (!b) return;
        const valgtFoer = String(bp.valgt) === String(b.id);
        bp.valgt = b.id;
        sek.querySelectorAll(".bp-obj.valgt").forEach((x) => x.classList.remove("valgt"));
        el.classList.add("valgt");
        const sx = e.clientX, sy = e.clientY, x0 = Number(b.x), y0 = Number(b.y);
        let flyttet = false;
        el.setPointerCapture(e.pointerId);
        el.onpointermove = (m) => {
          const dx = m.clientX - sx, dy = m.clientY - sy;
          if (!flyttet && Math.hypot(dx, dy) < 4) return;
          flyttet = true;
          b.x = Math.min(Math.max(0, rund1(x0 + dx / S)), Math.max(0, bp.rum.bredde - b.bredde));
          b.y = Math.min(Math.max(0, rund1(y0 + dy / S)), Math.max(0, bp.rum.laengde - b.hoejde));
          el.style.left = b.x * S + "px"; el.style.top = b.y * S + "px";
        };
        el.onpointerup = el.onpointercancel = () => {
          el.onpointermove = el.onpointerup = el.onpointercancel = null;
          if (flyttet) gem(b); else if (!valgtFoer) tegnBordplan();
          else tegnBordplan();
        };
      };
    });
    $(".bp-sal", sek).onpointerdown = (e) => { if (e.target.classList.contains("bp-sal") && bp.valgt) { bp.valgt = null; tegnBordplan(); } };
    // Indstillinger for valgt bord
    const v = find(bp.valgt);
    if (!v) return;
    const ret = (fn) => { fn(); tegnBordplan(); gem(v); };
    sek.querySelectorAll(".bp-insp [data-f]").forEach((i) => (i.onchange = () => ret(() => {
      const k = i.dataset.f;
      if (["navn", "form"].includes(k)) v[k] = i.value.trim() || v[k];
      else v[k] = Math.max(k === "pladser" || k === "rotation" ? -360 : 0.3, Number(i.value) || 0);
      if (k === "form") { const [w, h, p] = BORD_STD[v.form]; v.bredde = w; v.hoejde = h; if (!erBord(v)) v.pladser = 0; else if (!v.pladser) v.pladser = p; }
      if (v.form === "Rund") v.hoejde = v.bredde;
      v.x = Math.min(v.x, Math.max(0, bp.rum.bredde - v.bredde)); v.y = Math.min(v.y, Math.max(0, bp.rum.laengde - v.hoejde));
    })));
    sek.querySelectorAll("[data-rot]").forEach((k) => (k.onclick = () => ret(() => { v.rotation = (((Number(v.rotation) || 0) + Number(k.dataset.rot)) % 360 + 360) % 360; })));
    sek.querySelectorAll("[data-farve]").forEach((k) => (k.onclick = () => ret(() => { v.farve = k.dataset.farve; })));
    $(".bp-dup", sek).onclick = async () => {
      const kopi = { ...v, id: undefined, navn: v.navn + " (kopi)", x: Math.min(v.x + 0.6, Math.max(0, bp.rum.bredde - v.bredde)), y: Math.min(v.y + 0.6, Math.max(0, bp.rum.laengde - v.hoejde)), sortering: Math.max(0, ...data.borde.map((r) => r.sortering || 0)) + 1 };
      try { await db.save("bryllup_borde", kopi, BORD_GEM); await bordplanHentBorde(); tegnBordplan(); } catch (err) { alert("Kunne ikke gemme: " + err.message); }
    };
    $(".bp-slet", sek).onclick = async () => {
      if (!confirm(`Slet "${v.navn}"? Gæsterne ved bordet bliver uden bord.`)) return;
      try {
        for (const g of data.gaester.filter((g) => String(g.bord) === String(v.id))) { g.bord = null; await db.save("bryllup_gaester", g, ["bord"]); }
        await db.remove("bryllup_borde", v.id); bp.valgt = null; await bordplanHentBorde(); tegnBordplan();
      } catch (err) { alert("Kunne ikke slette: " + err.message); }
    };
  }
  async function bordplanHentBorde() { data.borde = await db.list("bryllup_borde"); }

  // ---------- Gæsteside (redigering) ----------
  const GS_FELTER = [
    ["titel", "Overskrift"], ["navne", "Jeres navne", "fx Rune & ..."], ["dato", "Dato", "fx Lørdag 15. juni 2030"],
    ["sted", "Sted"], ["adresse", "Adresse"], ["svarfrist", "Svarfrist"], ["dresscode", "Dresscode"],
    ["velkomst", "Velkomsttekst", "", true], ["overnatning", "Overnatning (info til gæster)", "", true],
    ["oenskeliste", "Ønskeliste (link eller tekst)"], ["kontakt", "Kontakt (toastmaster, telefon m.m.)", "", true]
  ];
  async function gaesteside() {
    const sek = $("#view-gaesteside");
    let v;
    try { v = (await B.info.get("gaesteside")) || {}; } catch (e) { sek.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
    const url = new URL("gaest.html", location.href).href;
    sek.innerHTML = `
      <div class="toolbar"><h2>Gæsteside</h2><span class="spacer"></span>
        <a class="btn" href="gaest.html" target="_blank" rel="noopener">Åbn gæstesiden</a></div>
      <div class="stats"><div class="stat wide"><span>Adresse til gæsterne: <b>${esc(url)}</b>. Siden kræver ikke login og viser teksten herunder og de programpunkter, der er markeret "På gæsteside" i Tidsplan.</span></div></div>
      <form class="card gs-form">
        <label class="chk full"><input type="checkbox" name="synlig" ${v.synlig ? "checked" : ""}> Gæstesiden er offentliggjort</label>
        ${GS_FELTER.map(([k, l, ph, lang]) => lang
          ? `<label class="full">${l}<textarea name="${k}" rows="3" placeholder="${esc(ph || "")}">${esc(v[k] || "")}</textarea></label>`
          : `<label>${l}<input name="${k}" value="${esc(v[k] || "")}" placeholder="${esc(ph || "")}"></label>`).join("")}
        <div class="actions full"><span class="spacer"></span><small class="muted gs-status"></small><button class="primary" type="submit">Gem gæsteside</button></div>
      </form>`;
    $(".gs-form", sek).onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target.elements, ny = { synlig: f.synlig.checked };
      GS_FELTER.forEach(([k]) => (ny[k] = f[k].value.trim()));
      try { await B.info.set("gaesteside", ny); $(".gs-status", sek).textContent = "Gemt"; toast("Gæsteside gemt"); }
      catch (err) { toast("Kunne ikke gemme: " + err.message, true); }
    };
  }

  // ---------- Fælles dato-hjælpere ----------
  const DAG_MS = 86400000;
  const idag = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d; };
  const bryllupsdag = () => (B.indst.bryllupsdato ? new Date(B.indst.bryllupsdato + "T12:00") : null);
  const dageTil = (d) => (d ? Math.round((d - idag()) / DAG_MS) : null);
  const RAMME_MDR = { "18-24 mdr før": -18, "12-18 mdr før": -12, "9-12 mdr før": -9, "6-9 mdr før": -6, "4-6 mdr før": -4, "2-3 mdr før": -2, "1 md før": -1 };
  // Frist: den indtastede, ellers beregnet ud fra tidsrammen og bryllupsdatoen.
  function frist(r) {
    if (r.frist) return { d: new Date(r.frist + "T12:00"), auto: false };
    const b = bryllupsdag();
    if (!b) return null;
    const d = new Date(b);
    if (r.tidsramme in RAMME_MDR) d.setMonth(d.getMonth() + RAMME_MDR[r.tidsramme]);
    else if (r.tidsramme === "1 uge før") d.setDate(d.getDate() - 7);
    else if (r.tidsramme === "Efter brylluppet") d.setDate(d.getDate() + 30);
    else if (r.tidsramme !== "Dagen") return null;
    return { d, auto: true };
  }
  const dageTxt = (n) => (n === null ? "" : n < 0 ? `${-n} dage over` : n === 0 ? "i dag" : `${n} dage`);
  const IKON = { "Planlægning": "📝", "Lokation": "🏰", "Gæster": "✉️", "Påklædning": "👗", "Fest": "🥂", "Ringe": "💍",
    "Vielse": "💒", "Transport": "🚗", "Overnatning": "🛏️", "Leverandører": "📸" };
  const prioKl = (p) => (p === "Høj" ? "hoej" : p === "Lav" ? "lav" : "");

  // ---------- Tjekliste (kort-visning) ----------
  const tjFilter = { vis: "alle", ansvarlig: "" };
  async function tjekliste() {
    try { data.tjekliste = await db.list("bryllup_tjekliste"); } catch (e) { $("#view-tjekliste").innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
    tegnTjek();
  }
  function tegnTjek() {
    const sek = $("#view-tjekliste"), alle = (data.tjekliste || []).slice().sort(MODULER.tjekliste.sorter);
    const f = alle.filter((r) => r.faerdig).length, pct = alle.length ? Math.round((f / alle.length) * 100) : 0;
    const dt = dageTil(bryllupsdag());
    const kommende = alle.filter((r) => !r.faerdig).map((r) => ({ r, fr: frist(r) })).filter((x) => x.fr)
      .sort((a, b) => a.fr.d - b.fr.d).slice(0, 4);
    const rows = alle.filter((r) => (tjFilter.vis === "alle" || (tjFilter.vis === "mangler" ? !r.faerdig : tjFilter.vis === "hoej" ? r.prioritet === "Høj" && !r.faerdig : r.faerdig))
      && (!tjFilter.ansvarlig || r.ansvarlig === tjFilter.ansvarlig));
    const grp = {};
    rows.forEach((r) => (grp[r.tidsramme || "Uden tidsramme"] ||= []).push(r));
    const faser = Object.keys(grp).sort((a, b) => idx(TIDSRAMMER, a) - idx(TIDSRAMMER, b));
    const helFase = (g) => alle.filter((r) => (r.tidsramme || "Uden tidsramme") === g);
    sek.innerHTML = `
      <div class="toolbar"><h2>Tjekliste</h2><span class="spacer"></span>
        <div class="tj-filter">${[["alle", "Alle"], ["mangler", "Mangler"], ["hoej", "Høj prioritet"], ["faerdige", "Færdige"]].map(([k, l]) => `<button data-vis="${k}" class="${tjFilter.vis === k ? "on" : ""}">${l}</button>`).join("")}</div>
        <select class="tj-ans"><option value="">Alle ansvarlige</option>${["Begge", "Rune", "Partner"].map((x) => `<option ${tjFilter.ansvarlig === x ? "selected" : ""}>${x}</option>`).join("")}</select>
        <button class="primary tj-add">+ Tilføj opgave</button></div>
      <div class="tj-top">
        <div class="card tj-prog"><div class="ring" style="--p:${pct}"><span>${pct}%</span></div>
          <div><h3>${alle.length - f} opgaver mangler</h3><p>${f} af ${alle.length} klaret${dt !== null ? ` · ${dt} dage tilbage` : ""}</p>
          ${dt === null ? '<p><small>Sæt bryllupsdatoen i sidebaren for at få frister og nedtælling.</small></p>' : ""}</div></div>
        <div class="card tj-dl"><h3>Kommende deadlines</h3>
          ${kommende.map(({ r, fr }) => { const n = dageTil(fr.d);
            return `<div class="dl-row" data-id="${esc(r.id)}"><div>${esc(r.titel)}<small>${esc(r.tidsramme || "")}${fr.auto ? " · beregnet" : ""}</small></div><b class="${n < 0 ? "over" : ""}">${dageTxt(n)}</b></div>`; }).join("")
            || '<p class="hint">Ingen frister endnu.</p>'}
        </div>
      </div>
      ${faser.map((g) => `<section class="card tj-fase"><header><h3>${esc(g)}</h3><small>${helFase(g).filter((r) => r.faerdig).length} af ${helFase(g).length} færdige</small></header>
        ${grp[g].map((r) => { const fr = frist(r), n = fr ? dageTil(fr.d) : null;
          return `<div class="tj-item ${r.faerdig ? "done" : ""}" data-id="${esc(r.id)}">
            <input type="checkbox" class="rund" ${r.faerdig ? "checked" : ""} aria-label="Færdig">
            <span class="tj-ico">${IKON[r.kategori] || "✨"}</span>
            <div class="tj-txt"><span>${esc(r.titel)}</span><small>${[esc(r.kategori), r.ansvarlig !== "Begge" ? esc(r.ansvarlig) : "", fr && !r.faerdig ? `frist ${fr.d.toLocaleDateString("da-DK", { day: "numeric", month: "short", year: "numeric" })} (${dageTxt(n)})` : ""].filter(Boolean).join(" · ")}</small></div>
            <span class="prio ${prioKl(r.prioritet)}">${esc(r.prioritet || "Medium")}</span></div>`; }).join("")}
      </section>`).join("") || '<p class="hint">Ingen opgaver matcher filteret.</p>'}`;
    sek.querySelectorAll("[data-vis]").forEach((b) => (b.onclick = () => { tjFilter.vis = b.dataset.vis; tegnTjek(); }));
    $(".tj-ans", sek).onchange = (e) => { tjFilter.ansvarlig = e.target.value; tegnTjek(); };
    $(".tj-add", sek).onclick = () => aabn("tjekliste", null);
    const find = (id) => data.tjekliste.find((x) => String(x.id) === id);
    sek.querySelectorAll(".dl-row").forEach((el) => (el.onclick = () => aabn("tjekliste", find(el.dataset.id))));
    sek.querySelectorAll(".tj-item").forEach((el) => {
      const r = find(el.dataset.id);
      el.onclick = (e) => { if (!e.target.closest("input")) aabn("tjekliste", r); };
      $("input", el).onchange = async (e) => {
        r.faerdig = e.target.checked; tegnTjek();
        try { await db.save("bryllup_tjekliste", r, ["faerdig"]); } catch (err) { toast("Kunne ikke gemme: " + err.message, true); tjekliste(); }
      };
    });
  }

  // ---------- Overblik ----------
  async function overblik() {
    const sek = $("#view-overblik");
    let g, bu, tj, ol, rs, gs;
    try {
      [g, bu, tj, ol, rs, gs] = await Promise.all(["bryllup_gaester", "bryllup_budget", "bryllup_tjekliste", "bryllup_oenskeliste", "bryllup_reservationer"].map((t) => db.list(t)).concat(B.info.get("gaesteside")));
    } catch (e) { sek.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
    data.tjekliste = tj;
    const b = bryllupsdag(), dt = dageTil(b);
    const f = tj.filter((r) => r.faerdig).length, pct = tj.length ? Math.round((f / tj.length) * 100) : 0;
    const kommende = tj.filter((r) => !r.faerdig).map((r) => ({ r, fr: frist(r) })).filter((x) => x.fr).sort((a, c) => a.fr.d - c.fr.d).slice(0, 3);
    const forventet = sum(bu, (r) => r.faktisk ?? r.budget);
    const kommer = sum(g.filter((r) => r.status === "Kommer"), personer), liste = sum(g.filter((r) => r.status !== "Kommer ikke"), personer);
    const lok = B.valgtLokation();
    const resv = sum(rs, (r) => r.antal), oensk = sum(ol, (r) => r.antal || 1);
    sek.innerHTML = `
      <div class="card ob-hero">
        <div><h2>${esc((gs && gs.navne) || "Vores bryllup")}</h2>
          <p>${b ? b.toLocaleDateString("da-DK", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "Datoen er ikke sat endnu. Sæt den i sidebaren."}${lok ? ` · ${esc(lok.navn)} er rangeret #1` : ""}</p></div>
        ${dt !== null ? `<div class="ob-count"><b>${dt}</b><span class="muted">dage tilbage</span></div>` : ""}
      </div>
      <div class="ob-grid">
        <div class="card ob-card" data-go="tjekliste"><h3>Tjekliste <small>${f}/${tj.length}</small></h3>
          <div style="display:flex;gap:16px;align-items:center"><div class="ring" style="--p:${pct};width:84px;height:84px"><span style="font-size:1.3rem">${pct}%</span></div>
          <div>${kommende.map(({ r, fr }) => `<p>${esc(r.titel)} · <b>${dageTxt(dageTil(fr.d))}</b></p>`).join("") || "<p>Ingen kommende frister</p>"}</div></div></div>
        <div class="card ob-card" data-go="budget"><h3>Budget <small>loft ${kr(cfg.budget)}</small></h3>
          <div class="ob-big ${forventet > cfg.budget ? "over" : ""}">${kr(forventet)}</div><p>forventet i alt · ${kr(cfg.budget - forventet)} ${forventet > cfg.budget ? "over" : "tilbage"}</p>
          <div class="bar"><span class="${forventet > cfg.budget ? "over" : "under"}" style="width:${Math.min(100, (forventet / cfg.budget) * 100)}%"></span></div></div>
        <div class="card ob-card" data-go="gaester"><h3>Gæster <small>mål ${cfg.gaesterMin}-${cfg.gaesterMax}</small></h3>
          <div class="ob-big">${kommer} <span class="muted" style="font-size:1rem">kommer</span></div><p>${liste} på listen i alt</p></div>
        <div class="card ob-card" data-go="lokationer"><h3>Lokation <small>#1</small></h3>
          ${lok ? `<div class="ob-big" style="font-size:1.5rem">${esc(lok.navn)}</div><p>${Calc.kr(lok.total)} i ${B.indst.bryllupsaar}-priser ved ${lok.gaester} gæster</p>` : "<p>Ingen lokationer endnu</p>"}</div>
        <div class="card ob-card" data-go="oenskeliste"><h3>Ønskeliste <small>${ol.length} ønsker</small></h3>
          <div class="ob-big">${resv} / ${oensk}</div><p>reserveret af gæsterne</p></div>
      </div>
      <div class="ob-grid ob-grid2">
        ${(() => {
          const sv = (s) => sum(g.filter((r) => r.status === s), personer);
          const dele = [["Kommer", sv("Kommer"), "under"], ["Afventer", sv("Inviteret") + sv("Måske"), "taet"], ["Kommer ikke", sv("Kommer ikke"), "over"], ["Ikke inviteret", sv("Ikke inviteret"), "ukendt"]];
          const tot = dele.reduce((a, d) => a + d[1], 0);
          return `<div class="card ob-card" data-go="gaester"><h3>Svar fra gæster <small>${tot} personer</small></h3>
            ${tot ? `<div class="stack">${dele.map(([n, v, k]) => `<span class="${k}" style="flex:${v}" title="${n}: ${v}"></span>`).join("")}</div>
            <div class="legend">${dele.map(([n, v, k]) => `<span><i class="${k}"></i>${n} <b>${v}</b></span>`).join("")}</div>` : "<p>Ingen gæster på listen endnu</p>"}</div>`;
        })()}
        ${(() => {
          const kat = {};
          bu.forEach((r) => { const n = r.kategori || "Andet"; kat[n] = (kat[n] || 0) + (Number(r.faktisk ?? r.budget) || 0); });
          const top = Object.entries(kat).filter(([, v]) => v > 0).sort((a, c) => c[1] - a[1]).slice(0, 5);
          const mx = top.length ? top[0][1] : 1;
          const lp = lokPost(bu), lpv = lp ? Number(lp.faktisk ?? lp.budget) || 0 : 0;
          const advar = lok && lok.total !== null && lp && lok.total > lpv + 500
            ? `<p class="${forventet - lpv + lok.total > cfg.budget ? "over" : "taet"}">Med ${esc(lok.navn)} (${Calc.kr(lok.total)}) lander I på ${kr(forventet - lpv + lok.total)} i alt, mod loftet på ${kr(cfg.budget)}.</p>` : "";
          return `<div class="card ob-card" data-go="budget"><h3>Hvor går pengene hen <small>største poster</small></h3>
            ${top.map(([n, v]) => `<div class="kat-row"><span>${esc(n)}</span><div class="bar"><span class="under" style="width:${(v / mx) * 100}%"></span></div><b>${kr(v)}</b></div>`).join("") || "<p>Ingen budgetposter endnu</p>"}${advar}</div>`;
        })()}
        ${(() => {
          const mangler = [];
          if (!b) mangler.push(["Sæt bryllupsdatoen i sidebaren", null]);
          if (!g.length) mangler.push(["Tilføj de første gæster", "gaester"]);
          if (!lok) mangler.push(["Tilføj en lokation", "lokationer"]);
          if (!bu.some((r) => r.betalt)) mangler.push(["Ingen betalinger registreret i budgettet endnu", "budget"]);
          if (!(gs && gs.synlig)) mangler.push(["Gæstesiden er ikke offentliggjort", "gaesteside"]);
          const hoej = tj.filter((r) => !r.faerdig && r.prioritet === "Høj").slice(0, 3);
          hoej.forEach((r) => mangler.push([r.titel, "tjekliste"]));
          return `<div class="card ob-card"><h3>Næste skridt</h3>${mangler.map(([t, go]) => `<p class="skridt" ${go ? `data-go="${go}"` : ""}>${esc(t)}</p>`).join("") || "<p>Alt er på plads lige nu 🎉</p>"}</div>`;
        })()}
      </div>`;
    sek.querySelectorAll("[data-go]").forEach((c) => (c.onclick = (e) => { e.stopPropagation(); document.querySelector(`.tabs button[data-view=${c.dataset.go}]`).click(); }));
  }

  // ---------- Ønskeliste ----------
  MODULER.oenskeliste = { table: "bryllup_oenskeliste", ny: "Tilføj ønske",
    felter: [
      { k: "titel", l: "Ønske", req: true }, { k: "pris", l: "Ca. pris (kr)", t: "number" },
      { k: "antal", l: "Antal", t: "number", def: 1 }, { k: "link", l: "Link til produkt", t: "url" },
      { k: "billede", l: "Billedlink", t: "url", ph: "https://… (højreklik på billedet → kopiér adresse)" },
      { k: "beskrivelse", l: "Beskrivelse", t: "textarea" }],
    nyStandard: (rows) => ({ sortering: Math.max(0, ...rows.map((r) => r.sortering || 0)) + 1 }) };
  let visNavne = false;
  async function oenskeliste() {
    const sek = $("#view-oenskeliste");
    try { [data.oenskeliste, data.reservationer] = await Promise.all([db.list("bryllup_oenskeliste"), db.list("bryllup_reservationer")]); }
    catch (e) { sek.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
    const ol = data.oenskeliste.slice().sort((a, b) => (a.sortering ?? 99) - (b.sortering ?? 99)), rs = data.reservationer;
    const res = (o) => rs.filter((r) => String(r.oenske_id) === String(o.id));
    const url = new URL("gaest.html#oenskeliste", location.href).href;
    sek.innerHTML = `
      <div class="toolbar"><h2>Ønskeliste</h2><span class="spacer"></span>
        <button class="ol-vis">${visNavne ? "Skjul hvem der har reserveret" : "Vis hvem der har reserveret"}</button>
        <button class="primary ol-add">+ Tilføj ønske</button></div>
      <div class="stats">
        <div class="stat"><b>${ol.length}</b><span>ønsker</span></div>
        <div class="stat"><b>${sum(rs, (r) => r.antal)} / ${sum(ol, (r) => r.antal || 1)}</b><span>reserveret</span></div>
        <div class="stat wide"><span>Gæsterne reserverer på gæstesiden (${esc(url)}), så ingen køber det samme. I ser kun antal reserveret, så gaverne forbliver en overraskelse.</span></div>
      </div>
      <div class="ol-grid">${ol.map((o) => { const r = res(o), n = sum(r, (x) => x.antal), a = o.antal || 1;
        return `<div class="card ol-kort" data-id="${esc(o.id)}">
          <div class="ol-img" ${safeUrl(o.billede) ? `style="background-image:url('${esc(o.billede)}')"` : ""}>${safeUrl(o.billede) ? "" : "🎁"}</div>
          <div class="ol-body"><h3>${esc(o.titel)}</h3>
            <p>${o.pris ? "ca. " + kr(o.pris) : ""}${a > 1 ? ` · ${a} stk.` : ""}</p>
            ${safeUrl(o.link) ? `<p><a href="${esc(o.link)}" target="_blank" rel="noopener">Se produkt</a></p>` : ""}
            <div class="ol-status"><span class="pill ${n >= a ? "st-booket" : ""}">${n >= a ? "Reserveret" : n ? `${n} af ${a} reserveret` : "Ledig"}</span></div>
            ${visNavne && r.length ? `<p>${r.map((x) => esc(x.navn) + (x.antal > 1 ? ` (${x.antal})` : "")).join(", ")}</p>` : ""}
          </div></div>`; }).join("") || '<p class="hint">Ingen ønsker endnu. Tryk "+ Tilføj ønske".</p>'}</div>`;
    $(".ol-add", sek).onclick = () => aabn("oenskeliste", null);
    $(".ol-vis", sek).onclick = () => { if (visNavne || confirm("Vil I se, hvem der har reserveret hvad? Det afslører overraskelsen.")) { visNavne = !visNavne; oenskeliste(); } };
    sek.querySelectorAll(".ol-kort").forEach((el) => (el.onclick = (e) => { if (!e.target.closest("a")) aabn("oenskeliste", ol.find((x) => String(x.id) === el.dataset.id)); }));
  }

  // ---------- Idéer (brainstorm med stemmer) ----------
  const IDE_KAT = ["Retning", "Indslag i stedet for taler", "Afslutning kl. 23", "Andet"];
  const STEMMER = [["Elsker", "❤️"], ["Måske", "🤔"], ["Nej", "✖️"]];
  const PERSONER = [["rune", "Rune"], ["laerke", "Lærke"]];
  MODULER.ideer = { table: "bryllup_ideer", ny: "Tilføj idé",
    felter: [
      { k: "titel", l: "Idé", req: true },
      { k: "kategori", l: "Type", t: "select", o: IDE_KAT },
      { k: "forslag_af", l: "Foreslået af", t: "select", o: ["Rune", "Lærke", "Claude"] },
      { k: "beskrivelse", l: "Beskrivelse", t: "textarea" },
      { k: "noter", l: "Jeres tanker om idéen", t: "textarea" }],
    nyStandard: (rows) => ({ sortering: Math.max(0, ...rows.map((r) => r.sortering || 0)) + 1 }) };
  const ideFilter = { kat: "" };
  const FORDEL = [
    ["Lærkes drøm", "Lærke i en flot hvid kjole, og børnene med som brudepige og brudedreng, en del af det hele."],
    ["Slut kl. 23", "Ingen abefest til langt ud på natten. Ingen vil være dårlige dagen efter."],
    ["Sjovt frem for store taler", "Sjove indslag og små overraskelser i stedet for lange taler."],
    ["1 overnatning", "I er enige om, at én overnatning stadig er en god idé."],
    ["Intimt (Runes ønske)", "Rune behøver ikke have alle 50-60 gæster med og vil gerne have det mere intimt. Lærkes holdning er ikke aftalt endnu."],
    ["Anderledes og unikt", "Gerne udlandet, men Danmark er også fint, bare ikke det traditionelle."]
  ];
  const SPOERGSMAAL = [
    "Hvilket øjeblik vil I helst huske om 20 år?",
    "Hvad ville I være lettede over at slippe for?",
    "Er udlandet vigtigere, end at alle 50-60 kan komme med?"
  ];
  async function ideer() {
    const sek = $("#view-ideer");
    try { data.ideer = await db.list("bryllup_ideer"); }
    catch (e) { sek.innerHTML = `<p class="error">${esc(e.message)}</p><p class="hint">Hvis tabellen mangler, skal filen supabase/bryllup_ideer.sql køres i Supabase.</p>`; return; }
    const alle = data.ideer.slice().sort((a, b) => (a.sortering ?? 99) - (b.sortering ?? 99));
    const rows = alle.filter((r) => !ideFilter.kat || r.kategori === ideFilter.kat);
    const begge = (r) => r.stemme_rune === "Elsker" && r.stemme_laerke === "Elsker";
    const kats = [...new Set([...IDE_KAT, ...alle.map((r) => r.kategori)])].filter((k) => rows.some((r) => r.kategori === k));
    const stemmeRaekke = (r, [k, navn]) => `<div class="ide-stemme"><span>${navn}</span>${STEMMER.map(([v, ik]) =>
      `<button class="${r["stemme_" + k] === v ? "on " + v.toLowerCase().replace("å", "aa") : ""}" data-id="${esc(r.id)}" data-p="${k}" data-v="${v}" title="${v}" aria-pressed="${r["stemme_" + k] === v}">${ik} ${v}</button>`).join("")}</div>`;
    sek.innerHTML = `
      <div class="toolbar"><h2>Idéer</h2><span class="spacer"></span>
        <div class="tj-filter">${[["", "Alle"], ...IDE_KAT.map((k) => [k, k])].map(([k, l]) => `<button data-kat="${esc(k)}" class="${ideFilter.kat === k ? "on" : ""}">${esc(l)}</button>`).join("")}</div>
        <button class="primary ide-add">+ Tilføj idé</button></div>
      <div class="ide-top">
        <div class="card"><h3>Det vigtigste for jer</h3>
          ${FORDEL.map(([t, b]) => `<p class="ide-fordel"><b>${esc(t)}.</b> ${esc(b)}</p>`).join("")}</div>
        <div class="card"><h3>Tre ting at tale om</h3>
          <ol class="ide-spm">${SPOERGSMAAL.map((q) => `<li>${esc(q)}</li>`).join("")}</ol>
          <p class="hint">Tryk på en idé for at ændre den eller skrive jeres tanker. Stem hver for sig herunder, så ser I, hvor I er enige.</p></div>
      </div>
      ${kats.map((k) => `<h3 class="ide-kat">${esc(k)}</h3><div class="ide-grid">${rows.filter((r) => r.kategori === k).map((r) =>
        `<div class="card ide-kort ${begge(r) ? "begge" : ""}" data-id="${esc(r.id)}">
          <div class="ide-hoved"><h4>${esc(r.titel)}</h4>${begge(r) ? '<span class="pill st-booket">Begge elsker den</span>' : ""}</div>
          ${r.beskrivelse ? `<p>${esc(r.beskrivelse)}</p>` : ""}
          ${r.noter ? `<p class="ide-noter">${esc(r.noter)}</p>` : ""}
          <small class="muted">Foreslået af ${esc(r.forslag_af || "")}</small>
          ${PERSONER.map((p) => stemmeRaekke(r, p)).join("")}
        </div>`).join("")}</div>`).join("") || '<p class="hint">Ingen idéer endnu. Tryk "+ Tilføj idé".</p>'}`;
    sek.querySelectorAll("[data-kat]").forEach((b) => (b.onclick = () => { ideFilter.kat = b.dataset.kat; ideer(); }));
    $(".ide-add", sek).onclick = () => aabn("ideer", null);
    sek.querySelectorAll(".ide-kort").forEach((el) => (el.onclick = (e) => { if (!e.target.closest("button")) aabn("ideer", data.ideer.find((x) => String(x.id) === el.dataset.id)); }));
    sek.querySelectorAll(".ide-stemme button").forEach((b) => (b.onclick = async () => {
      const r = data.ideer.find((x) => String(x.id) === b.dataset.id), f = "stemme_" + b.dataset.p;
      r[f] = r[f] === b.dataset.v ? null : b.dataset.v;
      try { await db.save("bryllup_ideer", r, [f]); ideer(); }
      catch (err) { toast("Kunne ikke gemme: " + err.message, true); ideer(); }
    }));
  }

  const EGNE = { ideer, bordplan, gaesteside, tjekliste, overblik, oenskeliste };
  const gammelHent = hent;
  hent = async (navn) => (navn === "borde" ? bordplan() : EGNE[navn] ? EGNE[navn]() : gammelHent(navn));

  // ---------- Kobling til appen ----------
  B.onView = (v) => { if (EGNE[v]) EGNE[v](); else if (MODULER[v] && MODULER[v].titel) hent(v); };
  B.moduler = Object.keys(MODULER);
  // Hvis data allerede er hentet, før dette script blev indlæst, tegnes den aktive fane nu.
  if (B.klar && !document.querySelector("#view-" + B.visning).hidden) B.onView(B.visning);
})();
