// Champion-siden: banner, og tre faner - Oversigt (tal + rekorder), Udvikling (én graf
// ad gangen + sejr/tab-række) og Kampe. Man kan skifte champion uden at gå tilbage.

let cd = null, cdFor = null, cdRev = -1;
const CHAMP_TABS = [["Oversigt", "overview"], ["Udvikling", "trend"], ["Kampe", "games"]];
const CHARTS = [["Winrate", "winrate"], ["KDA", "kda"], ["Skade", "dmg"]];

async function renderChampion(id, fresh) {
  if (fresh || cdFor !== id || S.matchesRev !== cdRev) {
    if (fresh) { cd = null; window.champDetailFav = undefined; drawChampion(id); }
    cdFor = id; cdRev = S.matchesRev;
    try { cd = await getJSON(`/api/champ/${id}`); } catch { cdRev = -1; retrySoon(); return; }
    if (current !== `champ:${id}`) return;
    window.champDetailFav = cd.favorite;
    drawChampion(id);
    setAmbient("champ", id);
  }
}

function drawChampion(id) {
  const c = champ(id), d = cd;
  const fav = d ? d.favorite : favSkin(id);
  let sub = `Mastery level ${c.level} · ${fmt(c.points)} point`;
  if (c.owned && c.until > 0) sub += ` · ${fmt(c.until)} til level ${c.level + 1}`;
  if (c.owned) sub += markText(c);
  if (!c.owned) sub += " · ikke ejet";
  const names = S.overview.map(x => champName(x)).sort((a, b) => a.localeCompare(b, "da"));
  view.innerHTML = `
    <div class="detail-top">
      <button class="back" id="back">← Tilbage</button>
      <div class="switcher">
        <button class="arrow" id="prev" title="Forrige champion" aria-label="Forrige champion">‹</button>
        <label class="search small"><span class="muted">⌕</span><input id="switch" list="champ-names" placeholder="Skift champion"></label>
        <datalist id="champ-names">${names.map(n => `<option value="${esc(n)}">`).join("")}</datalist>
        <button class="arrow" id="next" title="Næste champion" aria-label="Næste champion">›</button>
      </div>
    </div>
    <div class="hero"><div class="art" style="background-image:url('${splash(id, fav)}')"></div>
      ${d && d.favoriteName && d.favoriteName !== c.name
        ? `<div class="skin-badge">${d.favoriteLearned ? "Mest brugte skin" : "Dit nyeste skin"}: ${esc(d.favoriteName)}</div>` : ""}
      <div class="hero-info"><img src="${icon(id)}" alt="">
        <div><h2>${esc(c.name)}</h2><div class="sub">${sub}</div></div></div>
    </div>
    <div id="champ-body">${d ? "" : `<div class="empty"><div class="spinner"></div></div>`}</div>`;
  $("#back").addEventListener("click", closeOverlay);
  const order = window.champOrder && window.champOrder.includes(id) ? window.champOrder
    : [...S.overview].sort((a, b) => champName(a).localeCompare(champName(b), "da"));
  const step = k => { const i = order.indexOf(id); openChamp(order[(i + k + order.length) % order.length]); };
  $("#prev").addEventListener("click", () => step(-1));
  $("#next").addEventListener("click", () => step(1));
  $("#switch").addEventListener("change", e => {
    const want = e.target.value.trim().toLowerCase();
    const hit = S.overview.find(x => champName(x).toLowerCase() === want);
    if (hit) openChamp(hit);
  });
  if (!d) return;
  if (!d.matches.length) {
    $("#champ-body").innerHTML = `<section class="glass empty-card"><h3>Ingen gemte ARAM-kampe med ${esc(c.name)}</h3>
      <p>Spil en kamp med ${esc(c.name)} mens appen er åben, så dukker statistik, grafer og match history op her.</p></section>`;
    return;
  }
  ui.champTab = ui.champTab || "overview";
  $("#champ-body").innerHTML = `${seg("champ-tabs", CHAMP_TABS, ui.champTab)}<div id="champ-tab"></div>`;
  bindSeg("champ-tabs", v => { ui.champTab = v; save("ui", ui); drawChampTab(); });
  drawChampTab();
}

function drawChampTab() {
  const box = $("#champ-tab"), d = cd, s = d.summary;
  if (ui.champTab === "games") {
    box.innerHTML = `<div class="list-head muted">${d.matches.length} kampe · nyeste først</div>` +
      d.matches.map((m, i) => matchRowHTML(m, i, d.modes)).join("");
    return;
  }
  if (ui.champTab === "trend") {
    ui.champChart = ui.champChart || "winrate";
    const recent = d.matches.slice(0, 20).reverse();
    const st = d.streak;
    box.innerHTML = `
      <section class="glass chart-card">
        <div class="chart-head"><h3 id="chart-title"></h3>${seg("chart-pick", CHARTS, ui.champChart)}</div>
        <div id="chart"></div>
      </section>
      <section class="glass chart-card">
        <div class="chart-head"><h3>Seneste præstationer</h3>
          <span class="muted small">Nu: ${st.current.type ? `${st.current.length} ${st.current.type === "win" ? (st.current.length === 1 ? "sejr" : "sejre") : "tab"} i træk` : "–"}
          · længste sejrsrække ${st.longestWin} · længste tabsrække ${st.longestLoss}</span></div>
        ${streakStrip(recent)}
        <div class="muted small" style="margin-top:6px">De seneste ${recent.length} kampe, ældste til venstre. S = sejr, T = tab.</div>
      </section>`;
    bindSeg("chart-pick", v => { ui.champChart = v; save("ui", ui); drawChart(); });
    drawChart();
    return;
  }
  // Oversigt
  const r = d.records;
  const stats = [
    ["Kampe", s.games, `${s.wins} sejre · ${s.losses} tab`, ""],
    ["Winrate", pct(s.winrate), "", s.winrate >= .5 ? "good" : "bad"],
    ["Gns. KDA", dec(s.kda, 2), `${dec(s.avgK)} / ${dec(s.avgD)} / ${dec(s.avgA)}`, "gold"],
    ["Gns. skade", fmt(s.avgDmg), "til champions", ""],
    ["Gns. varighed", dur(s.avgDur), `${longDur(s.totalDur)} i alt`, ""],
    ["Penta / quadra", `${s.pentas} / ${s.quadras}`, `${s.triples} triple kills`, ""],
  ];
  let reroll = "";
  if (d.tracked) reroll = `<p class="muted small">Rerollet væk ${d.rerolledAway} ${d.rerolledAway === 1 ? "gang" : "gange"} i ${d.tracked} registrerede champ selects.</p>`;
  box.innerHTML = `<div class="stats three">${stats.map(([label, value, sub, cls], i) => `
      <div class="glass stat" style="--i:${i}"><small>${label}</small><b class="${cls}">${value}</b>${sub ? `<span>${sub}</span>` : ""}</div>`).join("")}</div>
    <div class="section-title">Personlige rekorder</div>
    ${recordsHTML(r, false)}
    ${reroll}`;
}

function drawChart() {
  const d = cd, pts = d.series;
  const titles = { winrate: "Winrate over tid", kda: "KDA pr. kamp", dmg: "Skade til champions pr. kamp" };
  $("#chart-title").textContent = titles[ui.champChart];
  const el = $("#chart");
  if (pts.length < 2) {
    el.innerHTML = `<p class="muted chart-empty">Spil mindst 2 kampe med championen for at se udviklingen.</p>`;
    return;
  }
  const label = p => `${p.win ? "Sejr" : "Tab"} · ${shortDate(p.time)} · klik for kampen`;
  const axis = p => shortDate(p.time);
  if (ui.champChart === "winrate") {
    chartSVG(el, pts.map((p, i) => ({ x: i, y: p.winrate, label: `Efter ${i + 1} kampe · ${label(p)}`, axis: axis(p), id: p.id })),
      { yMax: 1, yFormat: v => `${Math.round(v * 100)}%`, ref: .5, refLabel: "50%", title: "Winrate over tid" });
  } else if (ui.champChart === "kda") {
    chartSVG(el, pts.map((p, i) => ({ x: i, y: p.kda, label: label(p), axis: axis(p), id: p.id })),
      { yFormat: v => v.toFixed(1), title: "KDA pr. kamp" });
  } else {
    chartSVG(el, pts.map((p, i) => ({ x: i, y: p.dmg, label: label(p), axis: axis(p), id: p.id })),
      { kind: "bars", title: "Skade pr. kamp" });
  }
}

addEventListener("resize", () => { if (current.startsWith("champ:") && cd && ui.champTab === "trend") drawChart(); });
