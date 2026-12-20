// Fanerne Gæster, Budget, Tjekliste og Leverandører. Bygger på et fælles tabel-/formular-modul.
(function () {
  const B = window.Bryllup;
  const { esc, safeUrl, cfg } = B;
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
  const personer = (g) => (Number(g.voksne) || 0) + (Number(g.boern) || 0);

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
            ${lok ? `<small class="muted">Rangeret #1: ${esc(lok.navn)} koster ${Calc.kr(lok.total)} ved ${lok.gaester} gæster.</small>` : ""}</div>`;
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
      sorter: (a, b) => (a.sortering ?? 9999) - (b.sortering ?? 9999),
      opsummering(rows) {
        const f = rows.filter((r) => r.faerdig).length;
        const pct = rows.length ? Math.round((f / rows.length) * 100) : 0;
        return `<div class="stat"><b>${f} / ${rows.length}</b><span>opgaver færdige</span></div>
          <div class="stat wide"><div class="bar"><span class="under" style="width:${pct}%"></span></div><small class="muted">${pct}% klaret</small></div>`;
      },
      nyStandard: (rows) => ({ sortering: Math.max(0, ...rows.map((r) => r.sortering || 0)) + 1 })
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

  async function hent(navn) {
    const m = MODULER[navn];
    try { data[navn] = await db.list(m.table); render(navn); }
    catch (e) { $(`#view-${navn} .m-body`).innerHTML = `<p class="error">Kunne ikke hente: ${esc(e.message)}</p>`; }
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
          <button class="primary m-add">+ ${m.ny}</button>
        </div>
        <div class="stats m-sum"></div>
        <div class="table-wrap"><table class="grid m-table"></table></div>`;
      $(".m-q", sek).oninput = (e) => { st.q = e.target.value.toLowerCase(); render(navn); };
      sek.querySelectorAll("select[data-f]").forEach((s) => (s.onchange = () => { st.f[s.dataset.f] = s.value; render(navn); }));
      $(".m-add", sek).onclick = () => aabn(navn, null);
      $(".m-sum", sek).onclick = (e) => { const a = e.target.closest("[data-act]"); if (a) m.handling[a.dataset.act](a); };
    }
    const alle = data[navn] || [];
    const rows = alle.filter((r) =>
      (!st.q || Object.values(r).some((v) => typeof v === "string" && v.toLowerCase().includes(st.q))) &&
      Object.entries(st.f).every(([k, v]) => !v || String(r[k] ?? false) === v)
    ).sort(m.sorter);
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
      body = orden.map((g) => `<tr class="grp"><th colspan="${m.kolonner.length}">${esc(g)} <span class="muted">${grp[g].filter((r) => r.faerdig).length}/${grp[g].length}</span></th></tr>` + grp[g].map(tr).join("")).join("");
    } else body = rows.map(tr).join("");
    const tbl = $(".m-table", sek);
    tbl.innerHTML = thead + `<tbody>${body || `<tr><td colspan="${m.kolonner.length}" class="hint">Intet endnu. Tryk "+ ${m.ny}".</td></tr>`}</tbody>` + (m.fod ? `<tfoot>${m.fod(rows)}</tfoot>` : "");
    tbl.querySelectorAll("tbody tr[data-id]").forEach((el) => {
      const r = alle.find((x) => String(x.id) === el.dataset.id);
      el.onclick = (e) => { if (!e.target.closest("a, input, button")) aabn(navn, r); };
      el.querySelectorAll("input[type=checkbox]").forEach((cb) => (cb.onchange = async () => {
        r[cb.dataset.k] = cb.checked;
        render(navn);
        try { await db.save(m.table, r, m.felter.map((f) => f.k)); } catch (err) { alert("Kunne ikke gemme: " + err.message); hent(navn); }
      }));
    });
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
    try { await db.save(m.table, row, felter); dlg.close(); hent(navn); }
    catch (err) { alert("Kunne ikke gemme: " + err.message); }
  });
  $("#m-cancel").onclick = () => dlg.close();
  $("#m-delete").onclick = async () => {
    const { navn, r } = aktiv, m = MODULER[navn];
    if (!confirm("Slet denne række?")) return;
    try { await db.remove(m.table, r.id); dlg.close(); hent(navn); }
    catch (err) { alert("Kunne ikke slette: " + err.message); }
  };

  // ---------- Kobling til appen ----------
  B.onView = (v) => { if (MODULER[v]) hent(v); };
  B.moduler = Object.keys(MODULER);
})();
