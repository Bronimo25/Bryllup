(function () {
  const cfg = window.BRYLLUP_CONFIG;
  const STATUSER = ["Idé", "Undersøgt", "Kontaktet", "Besøgt", "Tilbud modtaget", "Favorit", "Fravalgt", "Booket"];
  const FELTER = ["navn", "omraade", "status", "prisaar", "pris_pr_person", "tillaeg_pr_person", "leje",
    "faste_tillaeg", "min_gaester", "max_gaester", "vaerelser", "vaerelsespris", "fredag", "soendag",
    "kontakt", "telefon", "email", "hjemmeside", "prislink", "noter", "fordele", "ulemper",
    "land", "valuta", "original_pris", "gaeste_transport", "vielsesform"];
  const TAL = ["prisaar", "pris_pr_person", "tillaeg_pr_person", "leje", "faste_tillaeg", "min_gaester", "max_gaester", "vaerelser"];
  const BOOL = ["fredag", "soendag"];

  const $ = (s) => document.querySelector(s);
  // Små beskeder nederst på skærmen i stedet for browserens alert-dialoger.
  function toast(tekst, fejl) {
    let box = document.getElementById("toasts");
    if (!box) { box = document.createElement("div"); box.id = "toasts"; box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite"); document.body.appendChild(box); }
    const t = document.createElement("div");
    t.className = "toast" + (fejl ? " fejl" : "");
    t.textContent = tekst;
    box.appendChild(t);
    setTimeout(() => { t.classList.add("ud"); setTimeout(() => t.remove(), 300); }, fejl ? 6000 : 2600);
  }
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => /^https?:\/\//i.test(u || "") ? u : "";
  const imgUrl = (u) => /^(https?:\/\/|data:image\/)/i.test(u || "") ? u : "";
  const billeder = (l) => (l.billeder || []).filter(imgUrl);

  // ---------- Datalag ----------
  const sb = cfg.supabaseUrl && cfg.supabaseKey && window.supabase
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { experimental: { passkey: true } } }) : null;

  const localStore = {
    key: "bryllup.lokationer",
    async list() {
      let d = JSON.parse(localStorage.getItem(this.key) || "null");
      if (!d) {
        d = window.SEED_LOKATIONER.map((l, i) => ({ billeder: [], ...l, rangering: i + 1, id: crypto.randomUUID() }));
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
    },
    async setRanks(ids) {
      const d = await this.list();
      d.forEach((x) => (x.rangering = ids.indexOf(x.id) + 1 || x.rangering));
      localStorage.setItem(this.key, JSON.stringify(d));
    },
    async upload(file) {
      return (await resize(file, 900)).dataUrl;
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
      [...FELTER, "billeder", "rangering", "fordele", "ulemper", "karakterer"].forEach((f) => (row[f] = lok[f]));
      if (lok.id) row.updated_at = new Date().toISOString();
      const q = lok.id ? sb.from("bryllup_lokationer").update(row).eq("id", lok.id) : sb.from("bryllup_lokationer").insert(row);
      const { error } = await q;
      if (error) throw error;
    },
    async remove(id) {
      const { error } = await sb.from("bryllup_lokationer").delete().eq("id", id);
      if (error) throw error;
    },
    async setRanks(ids) {
      const res = await Promise.all(ids.map((id, i) =>
        sb.from("bryllup_lokationer").update({ rangering: i + 1 }).eq("id", id)));
      const err = res.find((r) => r.error);
      if (err) throw err.error;
    },
    async upload(file) {
      const { blob } = await resize(file, 1600);
      const path = "lokationer/" + crypto.randomUUID() + ".jpg";
      const { error } = await sb.storage.from("bryllup").upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      return sb.storage.from("bryllup").getPublicUrl(path).data.publicUrl;
    }
  };

  // Skalerer et billede ned og konverterer til JPEG før upload.
  function resize(file, max) {
    return new Promise((ok, fail) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        const dataUrl = c.toDataURL("image/jpeg", 0.82);
        c.toBlob((blob) => ok({ blob, dataUrl }), "image/jpeg", 0.82);
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => fail(new Error("Kunne ikke læse billedet"));
      img.src = URL.createObjectURL(file);
    });
  }

  const store = remoteStore || localStore;

  // Nøgle/værdi-data (indstillinger og gæsteside) i bryllup_info
  const info = {
    async get(k) {
      if (sb) {
        const { data, error } = await sb.from("bryllup_info").select("vaerdi").eq("noegle", k).maybeSingle();
        if (error) throw error;
        return data ? data.vaerdi : null;
      }
      return JSON.parse(localStorage.getItem("bryllup.info." + k) || "null");
    },
    async set(k, v) {
      if (sb) {
        const { error } = await sb.from("bryllup_info").upsert({ noegle: k, vaerdi: v, updated_at: new Date().toISOString() });
        if (error) throw error;
        return;
      }
      localStorage.setItem("bryllup.info." + k, JSON.stringify(v));
    }
  };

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
      const [lok, ind] = await Promise.all([store.list(), info.get("indstillinger")]);
      lokationer = lok;
      indst = { ...indst, ...(ind || {}) };
      $("#prisstigning").value = indst.prisstigning;
      $("#bryllupsaar").value = indst.bryllupsaar;
      $("#bryllupsdato").value = indst.bryllupsdato || "";
      if (sb) setSync("Delt");
      render();
      if (!reload.done && window.Bryllup.onView) { reload.done = true; window.Bryllup.onView(aktivVisning); }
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

  // Kriterier til karakterer (1-5) og prisfremskrivning til bryllupsåret.
  const KRITERIER = [["beliggenhed", "Beliggenhed"], ["stemning", "Lokaler og stemning"], ["mad", "Mad og drikke"],
    ["overnatning", "Overnatning"], ["weekend", "Weekendmulighed"], ["vaerdi", "Pris/værdi"]];
  let indst = { bryllupsaar: 2030, prisstigning: 3 };
  const T = (l, g) => Calc.fremskriv(Calc.total(l, g), l.prisaar, indst.bryllupsaar, indst.prisstigning);
  const kar = (l) => Calc.karakter(l.karakterer);
  const karTxt = (l) => { const k = kar(l); return k === null ? "–" : k.toLocaleString("da-DK", { maximumFractionDigits: 1, minimumFractionDigits: 1 }); };
  const punkter = (t) => String(t || "").split("\n").map((x) => x.trim()).filter(Boolean);

  function jaNej(v) { return v === true ? "Ja" : v === false ? "Nej" : "?"; }

  function sorteret() {
    const s = $("#sort").value, f = $("#filter-status").value;
    const q = ($("#loksoeg").value || "").trim().toLowerCase();
    return lokationer
      .filter((l) => !f || l.status === f)
      .filter((l) => !q || [l.navn, l.omraade, l.noter, l.fordele, l.ulemper].some((v) => String(v || "").toLowerCase().includes(q)))
      .slice()
      .sort((a, b) => {
        if (s === "rangering") return (a.rangering ?? 9999) - (b.rangering ?? 9999);
        if (s === "navn") return a.navn.localeCompare(b.navn, "da");
        if (s === "vurdering") return (kar(b) ?? -1) - (kar(a) ?? -1);
        if (s === "vaerelser") return (b.vaerelser || 0) - (a.vaerelser || 0);
        const ta = T(a, gaester), tb = T(b, gaester);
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
      const t = T(l, gaester);
      const k = budgetKlasse(t);
      const pct = t === null ? 0 : Math.min(100, (t / cfg.budget) * 100);
      const adv = Calc.advarsler(l, gaester);
      const el = document.createElement("article");
      el.className = "card lok " + (l.status === "Fravalgt" ? "dim" : "");
      const cover = billeder(l)[0];
      el.innerHTML = `
        ${cover ? `<img class="cover" src="${esc(cover)}" alt="" loading="lazy">` : ""}
        <div class="lok-head">
          <div>
            <h3><span class="rank">#${rangNr(l)}</span> ${esc(l.navn)}</h3>
            <div class="sub">${esc(l.omraade)}${l.land && l.land !== "Danmark" ? ` <span class="pill land">${esc(l.land)}</span>` : ""} · <span class="pill">${esc(l.status || "Idé")}</span> ${kar(l) !== null ? `<span class="karakter">${karTxt(l)}</span>` : ""}</div>
          </div>
          <label class="pick" title="Vis i sammenligning"><input type="checkbox" ${fravalgtISammenligning.has(l.id) ? "" : "checked"}></label>
        </div>
        <div class="total ${k}">${Calc.kr(t)} <small>i ${indst.bryllupsaar}-priser ved ${gaester} gæster</small></div>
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
          <span class="spacer"></span>
          <button class="mv" data-d="-1" title="Rangér højere">▲</button><button class="mv" data-d="1" title="Rangér lavere">▼</button>
        </div>`;
      el.querySelector(".edit").onclick = () => openEditor(l);
      if (cover) el.querySelector(".cover").onclick = () => openLightbox(l);
      el.querySelectorAll(".mv").forEach((b) => (b.onclick = () => flyt(l.id, Number(b.dataset.d))));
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
      <th title="Vis i sammenligning">☑</th><th title="Vores rangering">#</th><th></th><th>Navn</th><th>Status</th><th title="Gennemsnit af karaktererne">Karakter</th>
      <th class="r">Pris/pers</th><th class="r">Tillæg<br>/pers</th><th class="r">Leje</th><th class="r">Faste<br>tillæg</th>
      <th class="r" title="Total i prisåret">Total ${gaester}<br>(prisår)</th><th class="r">Total ${gaester}<br>i ${indst.bryllupsaar}</th><th>Af budget</th><th class="r">Værelser</th><th>Værelses-<br>pris</th>
      <th>Fre</th><th>Søn</th><th>Links</th></tr></thead>`;
    const kanTraekke = $("#sort").value === "rangering" && !$("#filter-status").value && !$("#loksoeg").value;
    const body = rows.map((l) => {
      const t = T(l, gaester), k = budgetKlasse(t);
      const pct = t === null ? 0 : Math.min(100, (t / cfg.budget) * 100);
      const adv = Calc.advarsler(l, gaester);
      return `<tr data-id="${esc(l.id)}" ${kanTraekke ? 'draggable="true"' : ""} class="${l.status === "Fravalgt" ? "dim" : ""}" title="${esc(l.noter)}">
        <td><input type="checkbox" class="pick" ${fravalgtISammenligning.has(l.id) ? "" : "checked"}></td>
        <td class="rankcell">${kanTraekke ? '<span class="handle" title="Træk for at ændre rækkefølge">⠿</span>' : ""}<b>${rangNr(l)}</b>
          <span class="mvs"><button class="mv" data-d="-1" title="Rangér højere">▲</button><button class="mv" data-d="1" title="Rangér lavere">▼</button></span></td>
        <td>${billeder(l)[0] ? `<img class="thumb" src="${esc(billeder(l)[0])}" alt="" loading="lazy">${billeder(l).length > 1 ? `<small class="muted">+${billeder(l).length - 1}</small>` : ""}` : '<span class="thumb empty"></span>'}</td>
        <td class="name">${esc(l.navn)}${adv.length ? ` <span class="warn-dot" title="${esc(adv.join(" · "))}">!</span>` : ""}<div class="sub">${esc(l.omraade)}${l.land && l.land !== "Danmark" ? " · " + esc(l.land) : ""}</div></td>
        <td><span class="pill">${esc(l.status || "Idé")}</span></td>
        <td>${kar(l) !== null ? `<span class="karakter">${karTxt(l)}</span>` : ""}</td>
        <td class="r">${n(l.pris_pr_person)}</td>
        <td class="r">${n(l.tillaeg_pr_person)}</td>
        <td class="r">${n(l.leje)}</td>
        <td class="r">${n(l.faste_tillaeg)}</td>
        <td class="r muted">${Calc.kr(Calc.total(l, gaester))}${l.prisaar ? `<br><small>${l.prisaar}</small>` : ""}</td>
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
      tr.onclick = (e) => {
        if (e.target.closest("a, input, button")) return;
        if (e.target.closest(".thumb:not(.empty)")) return openLightbox(l);
        openEditor(l);
      };
      tr.querySelector(".pick").onchange = (e) => togglePick(l.id, e.target.checked);
      tr.querySelectorAll(".mv").forEach((b) => (b.onclick = () => flyt(l.id, Number(b.dataset.d))));
      if (kanTraekke) {
        tr.ondragstart = (e) => { traekId = l.id; tr.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; };
        tr.ondragend = () => tr.classList.remove("dragging");
        tr.ondragover = (e) => { e.preventDefault(); tr.classList.add("drop"); };
        tr.ondragleave = () => tr.classList.remove("drop");
        tr.ondrop = (e) => { e.preventDefault(); tr.classList.remove("drop"); if (traekId && traekId !== l.id) placer(traekId, l.id); };
      }
    });
  }

  // ---------- Rangering ----------
  let traekId = null;
  function rangOrden() {
    return lokationer.slice().sort((a, b) => (a.rangering ?? 9999) - (b.rangering ?? 9999) || a.navn.localeCompare(b.navn, "da"));
  }
  function rangNr(l) { return rangOrden().findIndex((x) => x.id === l.id) + 1; }

  async function gemRang(orden) {
    orden.forEach((x, i) => (x.rangering = i + 1));
    render();
    try { await store.setRanks(orden.map((x) => x.id)); }
    catch (err) { toast("Kunne ikke gemme rangering: " + err.message, true); reload(); }
  }
  function flyt(id, d) {
    const o = rangOrden(), i = o.findIndex((x) => x.id === id), j = i + d;
    if (j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    gemRang(o);
  }
  function placer(fraId, tilId) {
    const o = rangOrden(), fra = o.findIndex((x) => x.id === fraId);
    const [x] = o.splice(fra, 1);
    o.splice(o.findIndex((y) => y.id === tilId) + (fra <= o.findIndex((y) => y.id === tilId) ? 1 : 0), 0, x);
    gemRang(o);
  }

  // ---------- Billeder ----------
  const lb = () => $("#lightbox");
  function openLightbox(l) {
    const b = billeder(l);
    if (!b.length) return;
    let i = 0;
    const vis = () => {
      $("#lb-img").src = b[i];
      $("#lb-title").textContent = `${l.navn} · ${i + 1}/${b.length}`;
      $("#lb-strip").innerHTML = b.map((u, k) => `<img src="${esc(u)}" class="${k === i ? "on" : ""}" data-k="${k}">`).join("");
      $("#lb-strip").querySelectorAll("img").forEach((im) => (im.onclick = () => { i = Number(im.dataset.k); vis(); }));
    };
    $("#lb-prev").onclick = () => { i = (i - 1 + b.length) % b.length; vis(); };
    $("#lb-next").onclick = () => { i = (i + 1) % b.length; vis(); };
    lb().onkeydown = (e) => { if (e.key === "ArrowLeft") $("#lb-prev").click(); if (e.key === "ArrowRight") $("#lb-next").click(); };
    vis();
    lb().showModal();
  }

  let redBilleder = [];
  function renderGalleri() {
    $("#galleri").innerHTML = redBilleder.length
      ? redBilleder.map((u, i) => `<figure><img src="${esc(u)}" alt="">
          ${i === 0 ? '<span class="tag">Forside</span>' : `<button type="button" class="g-first" data-i="${i}" title="Gør til forsidebillede">★</button>`}
          <button type="button" class="g-del" data-i="${i}" title="Fjern">×</button></figure>`).join("")
      : '<p class="hint">Ingen billeder endnu.</p>';
    $("#galleri").querySelectorAll(".g-del").forEach((b) => (b.onclick = () => { redBilleder.splice(Number(b.dataset.i), 1); renderGalleri(); }));
    $("#galleri").querySelectorAll(".g-first").forEach((b) => (b.onclick = () => { const [x] = redBilleder.splice(Number(b.dataset.i), 1); redBilleder.unshift(x); renderGalleri(); }));
  }
  $("#img-file").onchange = async (e) => {
    const files = [...e.target.files];
    $("#img-status").textContent = `Uploader ${files.length}…`;
    for (const f of files) {
      try { redBilleder.push(await store.upload(f)); renderGalleri(); }
      catch (err) { toast("Upload fejlede: " + err.message, true); }
    }
    $("#img-status").textContent = "";
    e.target.value = "";
  };
  $("#img-add").onclick = () => {
    const u = $("#img-url").value.trim();
    if (!safeUrl(u)) return toast("Indsæt et link der starter med https://", true);
    redBilleder.push(u); $("#img-url").value = ""; renderGalleri();
  };

  function togglePick(id, on) {
    if (on) fravalgtISammenligning.delete(id); else fravalgtISammenligning.add(id);
    localStorage.setItem("bryllup.skjult", JSON.stringify([...fravalgtISammenligning]));
    render();
  }

  function renderCompare() {
    const rows = sorteret().filter((l) => !fravalgtISammenligning.has(l.id));
    const linjer = [
      ["Område", (l) => esc(l.omraade)],
      ["Land", (l) => esc(l.land || "Danmark")],
      ["Oprindelig pris", (l) => esc(l.original_pris) || (l.valuta && l.valuta !== "DKK" ? "?" : "kr")],
      ["Rejse for gæster", (l) => esc(l.gaeste_transport) || "?"],
      ["Vielsesform", (l) => esc(l.vielsesform) || "?"],
      ["Status", (l) => esc(l.status)],
      ["Prisår", (l) => l.prisaar || "?"],
      [`Total ved ${gaester} (prisår)`, (l) => Calc.kr(Calc.total(l, gaester))],
      [`Total ved ${gaester} i ${indst.bryllupsaar}`, (l) => { const t = T(l, gaester); return `<b class="${budgetKlasse(t)}">${Calc.kr(t)}</b>`; }],
      [`Total ved ${cfg.gaesterMin} i ${indst.bryllupsaar}`, (l) => Calc.kr(T(l, cfg.gaesterMin))],
      [`Total ved ${cfg.gaesterMax} i ${indst.bryllupsaar}`, (l) => Calc.kr(T(l, cfg.gaesterMax))],
      ["Tilbage af budget", (l) => { const t = T(l, gaester); return t === null ? "–" : Calc.kr(cfg.budget - t); }],
      ["Pris/pers", (l) => Calc.kr(Calc.num(l.pris_pr_person))],
      ["Tillæg/pers", (l) => Calc.kr(Calc.num(l.tillaeg_pr_person) || 0)],
      ["Leje", (l) => Calc.kr(Calc.num(l.leje) || 0)],
      ["Faste tillæg", (l) => Calc.kr(Calc.num(l.faste_tillaeg) || 0)],
      ["Min./maks. gæster", (l) => `${l.min_gaester ?? "–"} / ${l.max_gaester ?? "–"}`],
      ["Værelser", (l) => l.vaerelser ?? "?"],
      ["Værelsespris", (l) => esc(l.vaerelsespris) || "?"],
      ["Fredag", (l) => jaNej(l.fredag)],
      ["Søndag", (l) => jaNej(l.soendag)],
      ["Samlet karakter", (l) => (kar(l) === null ? "–" : `<b class="karakter">${karTxt(l)}</b>`)],
      ...KRITERIER.map(([k, n]) => [n, (l) => (l.karakterer || {})[k] || "–"]),
      ["Fordele", (l) => `<ul class="pc plus">${punkter(l.fordele).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`],
      ["Ulemper", (l) => `<ul class="pc minus">${punkter(l.ulemper).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`]
    ];
    $("#compare").innerHTML = rows.length
      ? `<thead><tr><th></th>${rows.map((l) => `<th>${billeder(l)[0] ? `<img class="cmp-img" src="${esc(billeder(l)[0])}" alt="">` : ""}#${rangNr(l)} ${esc(l.navn)}</th>`).join("")}</tr></thead>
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
    redBilleder = l ? billeder(l).slice() : [];
    KRITERIER.forEach(([k]) => (form.elements["kar_" + k].value = String((l && l.karakterer || {})[k] || "")));
    renderGalleri();
    for (const f of FELTER) {
      const v = l ? l[f] : (f === "status" ? "Idé" : f === "land" ? "Danmark" : f === "valuta" ? "DKK" : "");
      form.elements[f].value = v === null || v === undefined ? "" : String(v);
    }
    dlg.showModal();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const lok = redigerer ? { ...redigerer } : { rangering: lokationer.length + 1 };
    lok.billeder = redBilleder.slice();
    lok.karakterer = {};
    KRITERIER.forEach(([k]) => { const v = form.elements["kar_" + k].value; if (v) lok.karakterer[k] = Number(v); });
    for (const f of FELTER) {
      const v = form.elements[f].value.trim();
      if (TAL.includes(f)) lok[f] = v === "" ? null : Number(v);
      else if (BOOL.includes(f)) lok[f] = v === "" ? null : v === "true";
      else lok[f] = v;
    }
    try {
      await store.save(lok);
      dlg.close();
      toast("Lokation gemt");
      await reload();
    } catch (err) { toast("Kunne ikke gemme: " + err.message, true); }
  });

  $("#cancel").onclick = () => dlg.close();
  $("#lb-close").onclick = () => lb().close();
  $("#delete").onclick = async () => {
    if (!redigerer || !confirm(`Slet ${redigerer.navn}?`)) return;
    try { await store.remove(redigerer.id); dlg.close(); toast("Lokation slettet"); await reload(); }
    catch (err) { toast("Kunne ikke slette: " + err.message, true); }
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
  ["#prisstigning", "#bryllupsaar", "#bryllupsdato"].forEach((id) => ($(id).onchange = async () => {
    const dato = $("#bryllupsdato").value;
    if (id === "#bryllupsdato" && dato) $("#bryllupsaar").value = dato.slice(0, 4);
    indst = { ...indst, bryllupsdato: dato, prisstigning: Number($("#prisstigning").value) || 0, bryllupsaar: Number($("#bryllupsaar").value) || 2030 };
    if (window.Bryllup.onView) window.Bryllup.onView(aktivVisning);
    render();
    try { await info.set("indstillinger", indst); } catch (err) { toast("Kunne ikke gemme: " + err.message, true); }
  }));
  $("#filter-status").onchange = render;
  $("#loksoeg").oninput = render;

  // Fanen huskes i adressen (#budget), så opdatering og tilbage-knap virker.
  const FANER = [...document.querySelectorAll(".tabs button")].map((b) => b.dataset.view);
  function vaelgFane(v, fraHash) {
    document.querySelectorAll(".tabs button").forEach((x) => {
      x.classList.toggle("active", x.dataset.view === v);
      if (x.dataset.view === v) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current");
    });
    showView(v);
    if (!fraHash && location.hash !== "#" + v) history.pushState(null, "", "#" + v);
    window.scrollTo(0, 0);
  }
  document.querySelectorAll(".tabs button").forEach((b) => (b.onclick = () => vaelgFane(b.dataset.view)));
  window.addEventListener("popstate", () => {
    const v = location.hash.slice(1);
    if (document.body.classList.contains("ude")) return;
    vaelgFane(FANER.includes(v) ? v : "overblik", true);
  });

  let aktivVisning = "overblik";
  const TITLER = { overblik: "Overblik", lokationer: "Lokationer", sammenlign: "Sammenlign", gaester: "Gæster", overnatning: "Overnatning",
    bordplan: "Bordplan", budget: "Budget", tjekliste: "Tjekliste", program: "Tidsplan", leverandoerer: "Leverandører", oenskeliste: "Ønskeliste", gaesteside: "Gæsteside" };
  function showView(v) {
    aktivVisning = v;
    document.title = (TITLER[v] ? TITLER[v] + " · " : "") + "Bryllup";
    document.querySelectorAll(".view").forEach((s) => (s.hidden = s.id !== "view-" + v));
    if (window.Bryllup.onView) window.Bryllup.onView(v);
  }

  document.addEventListener("visibilitychange", () => { if (!document.hidden && !dlg.open) reload(); });

  // ---------- Login ----------
  // Uden login vises kun login-siden: ingen menu, sidebar eller data.
  function visLogin() {
    document.body.classList.remove("laster");
    document.body.classList.add("ude");
    showView("login");
  }
  async function start() {
    if (!sb) { document.body.classList.remove("laster"); const v = location.hash.slice(1); if (FANER.includes(v)) vaelgFane(v, true); return reload(); }
    const { data } = await sb.auth.getSession();
    if (!data.session) return visLogin();
    document.body.classList.remove("laster", "ude");
    $("#logud").hidden = false;
    const v = location.hash.slice(1);
    if (FANER.includes(v)) vaelgFane(v, true);
    reload();
  }
  if (sb) {
    $("#logud").onclick = async () => { await sb.auth.signOut({ scope: "local" }); location.reload(); };
    sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") visLogin(); });
  }

  // Face ID (passkeys) via den fælles passkey.js fra familiens andre apps (RP ID bronimo.dk).
  function efterLogin(medAdgangskode) {
    document.body.classList.remove("laster", "ude");
    $("#logud").hidden = false;
    vaelgFane(FANER.includes(location.hash.slice(1)) ? location.hash.slice(1) : "overblik", true);
    reload();
    if (medAdgangskode && window.BronimoPasskey) BronimoPasskey.offer(sb);
  }
  if (sb && window.BronimoPasskey) {
    BronimoPasskey.attachLogin(sb, {
      after: $("#login-btn"),
      msg: (t) => ($("#login-error").textContent = t),
      onSession: () => efterLogin(false)
    });
  }

  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value, password: f.password.value });
    if (error) { $("#login-error").textContent = error.message === "Invalid login credentials" ? "Forkert e-mail eller adgangskode." : "Login fejlede: " + error.message; return; }
    efterLogin(true);
  });

  // Fælles hjælpere til de øvrige faner (modules.js)
  window.Bryllup = {
    sb, esc, safeUrl, cfg, info, toast,
    get lokationer() { return lokationer; },
    get indst() { return indst; },
    get klar() { return !!reload.done || lokationer.length > 0; },
    get visning() { return aktivVisning; },
    setGaester(n) {
      if (!n) return;
      gaester = n;
      localStorage.setItem("bryllup.gaester", gaester);
      render();
    },
    valgtLokation() {
      const l = rangOrden()[0];
      return l ? { navn: l.navn, total: T(l, gaester), gaester } : null;
    }
  };

  // Billeder, der ikke kan hentes (fx et link der er flyttet), skjules i stedet for at vises som brudte.
  document.addEventListener("error", (e) => { if (e.target && e.target.tagName === "IMG") e.target.classList.add("brudt"); }, true);

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  start();
})();
