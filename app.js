(function () {
  const cfg = window.BRYLLUP_CONFIG;
  const STATUSER = ["Idé", "Undersøgt", "Kontaktet", "Besøgt", "Tilbud modtaget", "Favorit", "Fravalgt", "Booket"];
  const FELTER = ["navn", "omraade", "status", "vurdering", "pris_pr_person", "tillaeg_pr_person", "leje",
    "faste_tillaeg", "min_gaester", "max_gaester", "vaerelser", "vaerelsespris", "fredag", "soendag",
    "kontakt", "telefon", "email", "hjemmeside", "prislink", "noter"];
  const TAL = ["vurdering", "pris_pr_person", "tillaeg_pr_person", "leje", "faste_tillaeg", "min_gaester", "max_gaester", "vaerelser"];
  const BOOL = ["fredag", "soendag"];

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => /^https?:\/\//i.test(u || "") ? u : "";

  // ---------- Datalag ----------
  const sb = cfg.supabaseUrl && cfg.supabaseKey && window.supabase
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey) : null;

  const localStore = {
    key: "bryllup.lokationer",
    async list() {
      let d = JSON.parse(localStorage.getItem(this.key) || "null");
      if (!d) {
        d = window.SEED_LOKATIONER.map((l) => ({ ...l, id: crypto.randomUUID() }));
        localStorage.setItem(this.key, JSON.stringify(d));
      }
      return d;
    },
    async save(lok) {
      const d = await this.list();
      if (!lok.id) { lok.id = crypto.randomUUID(); d.push(lok); }
      else d.splice(d.findIndex((x) => x.id === lok.id), 1, lok);
      localStorage.setItem(this.key, JSON.stringify(d));
    },
    async remove(id) {
      const d = (await this.list()).filter((x) => x.id !== id);
      localStorage.setItem(this.key, JSON.stringify(d));
    }
  };

  const remoteStore = sb && {
    async list() {
      const { data, error } = await sb.from("bryllup_lokationer").select("*").order("navn");
      if (error) throw error;
      return data;
    },
    async save(lok) {
      const row = {};
      FELTER.forEach((f) => (row[f] = lok[f]));
      if (lok.id) row.updated_at = new Date().toISOString();
      const q = lok.id ? sb.from("bryllup_lokationer").update(row).eq("id", lok.id) : sb.from("bryllup_lokationer").insert(row);
      const { error } = await q;
      if (error) throw error;
    },
    async remove(id) {
      const { error } = await sb.from("bryllup_lokationer").delete().eq("id", id);
      if (error) throw error;
    }
  };

  const store = remoteStore || localStore;

  // ---------- Tilstand ----------
  let lokationer = [];
  let gaester = Number(localStorage.getItem("bryllup.gaester")) || Math.round((cfg.gaesterMin + cfg.gaesterMax) / 2);
  let fravalgtISammenligning = new Set(JSON.parse(localStorage.getItem("bryllup.skjult") || "[]"));

  function setSync(t, err) {
    const el = $("#sync");
    el.textContent = t;
    el.classList.toggle("err", !!err);
  }

  async function reload() {
    try {
      setSync(sb ? "Henter…" : "Kun på denne enhed");
      lokationer = await store.list();
      if (sb) setSync("Delt");
      render();
    } catch (e) {
      setSync("Fejl: " + e.message, true);
    }
  }

  // ---------- Visning ----------
  function budgetKlasse(t) {
    if (t === null) return "ukendt";
    if (t > cfg.budget) return "over";
    if (t > cfg.budget * 0.85) return "taet";
    return "under";
  }

  function jaNej(v) { return v === true ? "Ja" : v === false ? "Nej" : "?"; }

  function sorteret() {
    const s = $("#sort").value, f = $("#filter-status").value;
    return lokationer
      .filter((l) => !f || l.status === f)
      .slice()
      .sort((a, b) => {
        if (s === "navn") return a.navn.localeCompare(b.navn, "da");
        if (s === "vurdering") return (b.vurdering || 0) - (a.vurdering || 0);
        if (s === "vaerelser") return (b.vaerelser || 0) - (a.vaerelser || 0);
        const ta = Calc.total(a, gaester), tb = Calc.total(b, gaester);
        return (ta ?? Infinity) - (tb ?? Infinity);
      });
  }

  function render() {
    $("#guest-val").textContent = gaester;
    $("#guests").value = gaester;
    document.querySelectorAll(".guest-echo").forEach((e) => (e.textContent = gaester));
    $("#budget-val").textContent = Calc.kr(cfg.budget);

    const list = $("#list");
    const rows = sorteret();
    list.innerHTML = rows.length ? "" : '<p class="hint">Ingen lokationer endnu. Tryk + for at tilføje.</p>';
    for (const l of rows) {
      const t = Calc.total(l, gaester);
      const k = budgetKlasse(t);
      const pct = t === null ? 0 : Math.min(100, (t / cfg.budget) * 100);
      const adv = Calc.advarsler(l, gaester);
      const el = document.createElement("article");
      el.className = "card lok " + (l.status === "Fravalgt" ? "dim" : "");
      el.innerHTML = `
        <div class="lok-head">
          <div>
            <h3>${esc(l.navn)}</h3>
            <div class="sub">${esc(l.omraade)} · <span class="pill">${esc(l.status || "Idé")}</span> ${"★".repeat(l.vurdering || 0)}</div>
          </div>
          <label class="pick" title="Vis i sammenligning"><input type="checkbox" ${fravalgtISammenligning.has(l.id) ? "" : "checked"}></label>
        </div>
        <div class="total ${k}">${Calc.kr(t)} <small>ved ${gaester} gæster</small></div>
        <div class="bar"><span class="${k}" style="width:${pct}%"></span></div>
        <div class="facts">
          <span>${l.pris_pr_person != null ? Calc.kr(Calc.num(l.pris_pr_person)) + "/pers" : "Pris mangler"}</span>
          ${l.tillaeg_pr_person ? `<span>+${Calc.kr(Calc.num(l.tillaeg_pr_person))}/pers</span>` : ""}
          ${l.leje ? `<span>Leje ${Calc.kr(Calc.num(l.leje))}</span>` : ""}
          ${l.faste_tillaeg ? `<span>Tillæg ${Calc.kr(Calc.num(l.faste_tillaeg))}</span>` : ""}
          <span>Værelser ${l.vaerelser ?? "?"}</span>
          <span>Fre ${jaNej(l.fredag)} · Søn ${jaNej(l.soendag)}</span>
        </div>
        ${adv.length ? `<div class="warn">${adv.map(esc).join(" · ")}</div>` : ""}
        ${l.noter ? `<p class="noter">${esc(l.noter)}</p>` : ""}
        <div class="links">
          ${safeUrl(l.hjemmeside) ? `<a href="${esc(l.hjemmeside)}" target="_blank" rel="noopener">Hjemmeside</a>` : ""}
          ${safeUrl(l.prislink) ? `<a href="${esc(l.prislink)}" target="_blank" rel="noopener">Priser</a>` : ""}
          ${l.telefon ? `<a href="tel:${esc(l.telefon)}">Ring</a>` : ""}
          ${l.email ? `<a href="mailto:${esc(l.email)}">Mail</a>` : ""}
          <button class="link edit">Redigér</button>
        </div>`;
      el.querySelector(".edit").onclick = () => openEditor(l);
      el.querySelector(".pick input").onchange = (e) => togglePick(l.id, e.target.checked);
      list.appendChild(el);
    }
    renderTable(rows);
    renderCompare();
  }

  function renderTable(rows) {
    $("#count").textContent = `(${rows.length})`;
    const n = (v) => (v === null || v === undefined || v === "" ? "–" : Calc.kr(Calc.num(v)));
    const head = `<thead><tr>
      <th title="Vis i sammenligning">☑</th><th>Navn</th><th>Status</th><th>★</th>
      <th class="r">Pris/pers</th><th class="r">Tillæg<br>/pers</th><th class="r">Leje</th><th class="r">Faste<br>tillæg</th>
      <th class="r">Total ved ${gaester}</th><th>Af budget</th><th class="r">Værelser</th><th>Værelses-<br>pris</th>
      <th>Fre</th><th>Søn</th><th>Links</th></tr></thead>`;
    const body = rows.map((l) => {
      const t = Calc.total(l, gaester), k = budgetKlasse(t);
      const pct = t === null ? 0 : Math.min(100, (t / cfg.budget) * 100);
      const adv = Calc.advarsler(l, gaester);
      return `<tr data-id="${esc(l.id)}" class="${l.status === "Fravalgt" ? "dim" : ""}" title="${esc(l.noter)}">
        <td><input type="checkbox" class="pick" ${fravalgtISammenligning.has(l.id) ? "" : "checked"}></td>
        <td class="name">${esc(l.navn)}${adv.length ? ` <span class="warn-dot" title="${esc(adv.join(" · "))}">!</span>` : ""}<div class="sub">${esc(l.omraade)}</div></td>
        <td><span class="pill">${esc(l.status || "Idé")}</span></td>
        <td>${"★".repeat(l.vurdering || 0)}</td>
        <td class="r">${n(l.pris_pr_person)}</td>
        <td class="r">${n(l.tillaeg_pr_person)}</td>
        <td class="r">${n(l.leje)}</td>
        <td class="r">${n(l.faste_tillaeg)}</td>
        <td class="r"><b class="${k}">${Calc.kr(t)}</b></td>
        <td><div class="bar mini"><span class="${k}" style="width:${pct}%"></span></div>${t === null ? "" : `<small class="muted">${Math.round((t / cfg.budget) * 100)}%</small>`}</td>
        <td class="r">${l.vaerelser ?? "?"}</td>
        <td>${esc(l.vaerelsespris) || "?"}</td>
        <td>${jaNej(l.fredag)}</td><td>${jaNej(l.soendag)}</td>
        <td class="links">
          ${safeUrl(l.hjemmeside) ? `<a href="${esc(l.hjemmeside)}" target="_blank" rel="noopener">Web</a>` : ""}
          ${safeUrl(l.prislink) ? `<a href="${esc(l.prislink)}" target="_blank" rel="noopener">Priser</a>` : ""}
          ${l.email ? `<a href="mailto:${esc(l.email)}">Mail</a>` : ""}
        </td></tr>`;
    }).join("");
    const tbl = $("#loktable");
    tbl.innerHTML = head + `<tbody>${body}</tbody>`;
    tbl.querySelectorAll("tbody tr").forEach((tr) => {
      const l = lokationer.find((x) => String(x.id) === tr.dataset.id);
      tr.onclick = (e) => { if (!e.target.closest("a, input")) openEditor(l); };
      tr.querySelector(".pick").onchange = (e) => togglePick(l.id, e.target.checked);
    });
  }

  function togglePick(id, on) {
    if (on) fravalgtISammenligning.delete(id); else fravalgtISammenligning.add(id);
    localStorage.setItem("bryllup.skjult", JSON.stringify([...fravalgtISammenligning]));
    render();
  }

  function renderCompare() {
    const rows = sorteret().filter((l) => !fravalgtISammenligning.has(l.id));
    const linjer = [
      ["Område", (l) => esc(l.omraade)],
      ["Status", (l) => esc(l.status)],
      ["Total ved " + gaester, (l) => { const t = Calc.total(l, gaester); return `<b class="${budgetKlasse(t)}">${Calc.kr(t)}</b>`; }],
      ["Total ved " + cfg.gaesterMin, (l) => Calc.kr(Calc.total(l, cfg.gaesterMin))],
      ["Total ved " + cfg.gaesterMax, (l) => Calc.kr(Calc.total(l, cfg.gaesterMax))],
      ["Tilbage af budget", (l) => { const t = Calc.total(l, gaester); return t === null ? "–" : Calc.kr(cfg.budget - t); }],
      ["Pris/pers", (l) => Calc.kr(Calc.num(l.pris_pr_person))],
      ["Tillæg/pers", (l) => Calc.kr(Calc.num(l.tillaeg_pr_person) || 0)],
      ["Leje", (l) => Calc.kr(Calc.num(l.leje) || 0)],
      ["Faste tillæg", (l) => Calc.kr(Calc.num(l.faste_tillaeg) || 0)],
      ["Min./maks. gæster", (l) => `${l.min_gaester ?? "–"} / ${l.max_gaester ?? "–"}`],
      ["Værelser", (l) => l.vaerelser ?? "?"],
      ["Værelsespris", (l) => esc(l.vaerelsespris) || "?"],
      ["Fredag", (l) => jaNej(l.fredag)],
      ["Søndag", (l) => jaNej(l.soendag)],
      ["Vurdering", (l) => "★".repeat(l.vurdering || 0) || "–"]
    ];
    $("#compare").innerHTML = rows.length
      ? `<thead><tr><th></th>${rows.map((l) => `<th>${esc(l.navn)}</th>`).join("")}</tr></thead>
         <tbody>${linjer.map(([h, f]) => `<tr><th>${h}</th>${rows.map((l) => `<td>${f(l)}</td>`).join("")}</tr>`).join("")}</tbody>`
      : "<tr><td>Ingen steder valgt.</td></tr>";
  }

  // ---------- Redigering ----------
  let redigerer = null;
  const dlg = $("#editor"), form = $("#edit-form");

  function openEditor(l) {
    redigerer = l || null;
    $("#edit-title").textContent = l ? "Redigér lokation" : "Ny lokation";
    $("#delete").hidden = !l;
    for (const f of FELTER) {
      const v = l ? l[f] : (f === "status" ? "Idé" : "");
      form.elements[f].value = v === null || v === undefined ? "" : String(v);
    }
    dlg.showModal();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const lok = redigerer ? { ...redigerer } : {};
    for (const f of FELTER) {
      const v = form.elements[f].value.trim();
      if (TAL.includes(f)) lok[f] = v === "" ? null : Number(v);
      else if (BOOL.includes(f)) lok[f] = v === "" ? null : v === "true";
      else lok[f] = v;
    }
    try {
      await store.save(lok);
      dlg.close();
      await reload();
    } catch (err) { alert("Kunne ikke gemme: " + err.message); }
  });

  $("#cancel").onclick = () => dlg.close();
  $("#delete").onclick = async () => {
    if (!redigerer || !confirm(`Slet ${redigerer.navn}?`)) return;
    try { await store.remove(redigerer.id); dlg.close(); await reload(); }
    catch (err) { alert("Kunne ikke slette: " + err.message); }
  };
  $("#add").onclick = () => openEditor(null);

  // ---------- Kontroller ----------
  const statusSel = form.elements.status, filterSel = $("#filter-status");
  STATUSER.forEach((s) => { statusSel.add(new Option(s, s)); filterSel.add(new Option(s, s)); });

  $("#guests").oninput = (e) => {
    gaester = Number(e.target.value);
    localStorage.setItem("bryllup.gaester", gaester);
    render();
  };
  $("#sort").onchange = render;
  $("#filter-status").onchange = render;

  document.querySelectorAll(".tabs button").forEach((b) => (b.onclick = () => {
    document.querySelectorAll(".tabs button").forEach((x) => x.classList.toggle("active", x === b));
    showView(b.dataset.view);
    if (b.dataset.title) $("#snart-title").textContent = b.dataset.title;
  }));

  function showView(v) {
    document.querySelectorAll(".view").forEach((s) => (s.hidden = s.id !== "view-" + v));
  }

  document.addEventListener("visibilitychange", () => { if (!document.hidden && !dlg.open) reload(); });

  // ---------- Login ----------
  async function start() {
    if (!sb) return reload();
    const { data } = await sb.auth.getSession();
    if (!data.session) {
      showView("login");
      document.querySelector(".tabs").hidden = true;
      return;
    }
    reload();
  }

  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value, password: f.password.value });
    if (error) { $("#login-error").textContent = "Login fejlede: " + error.message; return; }
    document.querySelector(".tabs").hidden = false;
    showView("lokationer");
    reload();
  });

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  start();
})();
