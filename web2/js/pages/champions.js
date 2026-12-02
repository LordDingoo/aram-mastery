// Champions: samlingen. Øverst mastery-målet med fordelingen af levels, derefter alle
// champions som kort med deres loading screen-billede. Hvil musen på et kort, og championens
// splash skyller ud bag hele siden.

let gridKey = "";

PAGES.champions = {
  title: () => "Champions",
  render(fresh) {
    if (fresh) {
      gridKey = "";
      const sorts = [["high", T("Højeste level", "Highest level")], ["low", T("Laveste level", "Lowest level")], ["close", T("Tættest på næste level", "Closest to next level")],
        ["name", T("Navn", "Name")], ["games", T("Flest kampe", "Most games")], ["winrate", T("Bedste winrate", "Best win rate")]];
      paint(`
        <section class="card rv summary" id="summary"></section>
        <div class="controls rv">
          <label class="field grow">${svg("search")}<input id="q" placeholder="${T("Søg champion", "Search champion")}" value="${esc(ui.q)}" spellcheck="false"></label>
          ${seg("filter", [[T("Alle", "All"), "all"], [T("Mangler", "To do"), "todo"], [T("Klaret", "Done"), "done"]], ui.filter)}
          <select class="select" id="role">${ROLES().map(([k, l]) => `<option value="${k}"${k === ui.role ? " selected" : ""}>${k === "all" ? T("Alle roller", "All roles") : l}</option>`).join("")}</select>
          <select class="select" id="sort">${sorts.map(([k, l]) => `<option value="${k}"${k === ui.sort ? " selected" : ""}>${l}</option>`).join("")}</select>
        </div>
        <div class="list-head rv" id="ccount"></div>
        <div class="cgrid wave-zone" id="cgrid"></div>`);
      $("#q").addEventListener("input", e => { ui.q = e.target.value; save("ui", ui); drawGrid(); });
      bindSeg("filter", v => { ui.filter = v; save("ui", ui); drawGrid(); });
      $("#role").addEventListener("change", e => { ui.role = e.target.value; save("ui", ui); drawGrid(); });
      $("#sort").addEventListener("change", e => { ui.sort = e.target.value; save("ui", ui); drawGrid(); });
      // Tallene pr. champion (kampe, winrate) kommer fra dashboard-data - hentes i baggrunden
      if (!dashFresh()) loadDash().then(() => { if (current === "champions") { gridKey = ""; drawGrid(); } }).catch(() => {});
    }
    drawSummary(fresh);
    drawGrid(fresh);
  },
};

let summaryKey = "";
function drawSummary(fresh) {
  const ids = S.overview.map(champ).filter(Boolean);
  const total = ids.length || 1;
  const done = ids.filter(c => c.level >= S.target).length;
  const key = JSON.stringify([ids.map(c => c.level), S.target, LANG, ids.reduce((a, c) => a + c.points, 0)]);
  if (!fresh && key === summaryKey) return;
  summaryKey = key;
  const p = 100 * done / total;
  const points = ids.reduce((a, c) => a + c.points, 0);
  const notOwned = ids.filter(c => !c.owned).length;
  const avg = ids.reduce((a, c) => a + c.level, 0) / total;
  // Fordelingen: hvor mange champions står på hvert level (alt fra målet og op er samlet)
  const buckets = Array.from({ length: S.target + 1 }, () => 0);
  ids.forEach(c => { buckets[Math.min(c.level, S.target)]++; });
  const show = buckets.length > 16 ? buckets.slice(-16) : buckets, offset = buckets.length - show.length;
  const max = Math.max(...show, 1);
  $("#summary").innerHTML = `
    <div class="sum-main">
      <div class="mc-head"><span class="mc-big shine" data-count="${done}">${done}</span>
        <span class="mc-of">/ ${ids.length} ${T("champions på mastery", "champions at mastery")} ${S.target}</span><span class="mc-pct">${Math.round(p)}%</span></div>
      <div class="progress"><div class="fill" data-w="${Math.max(p, done ? 1.5 : 0).toFixed(1)}"></div></div>
      <div class="facts"><span>${T("Mangler", "Remaining")} <b>${ids.length - done}</b></span><span>${T("Gns. level", "Avg. level")} <b>${dec(avg, 1)}</b></span>
        <span><b>${fmt(points)}</b> ${T("point i alt", "points in total")}</span>${notOwned ? `<span><b>${notOwned}</b> ${T("ikke ejet", "not owned")}</span>` : ""}</div>
    </div>
    <div class="sum-hist" aria-hidden="true">
      <div class="hist">${show.map((n, i) => { const lv = i + offset, last = lv === S.target; return `<div class="hist-col${last ? " done" : ""}" data-tip="${last ? T(`Level ${lv} eller højere`, `Level ${lv} or higher`) : `Level ${lv}`}: **${n}** champions">
        <span>${n || ""}</span><i style="--h:${(n / max * 100).toFixed(1)}%"></i><small>${last ? `${lv}+` : lv}</small></div>`; }).join("")}</div>
      <span class="kicker">${T("Champions pr. level", "Champions per level")}</span>
    </div>`;
  hydrate($("#summary"), fresh);
}

function drawGrid(animate = false) {
  const grid = $("#cgrid");
  if (!grid) return;
  const q = ui.q.trim().toLowerCase();
  const table = (DB.dash && DB.dash.table) || {};
  let ids = S.overview.filter(id => {
    const c = champ(id); if (!c) return false;
    const done = c.level >= S.target;
    if (q && !c.name.toLowerCase().includes(q)) return false;
    if (ui.role !== "all" && !rolesOf(id).includes(ui.role)) return false;
    return !((ui.filter === "todo" && done) || (ui.filter === "done" && !done));
  });
  const g = id => (table[id] || {}).games || 0;
  const by = {
    name: (a, b) => champ(a).name.localeCompare(champ(b).name, locale()),
    high: (a, b) => (champ(b).level - champ(a).level) || (champ(b).points - champ(a).points),
    low: (a, b) => (champ(a).level - champ(b).level) || (champ(a).points - champ(b).points),
    close: (a, b) => (champ(b).owned - champ(a).owned) || ((champ(b).level > 0) - (champ(a).level > 0)) || (champ(b).progress - champ(a).progress),
    games: (a, b) => g(b) - g(a) || by.high(a, b),
    winrate: (a, b) => ((g(b) >= 3) - (g(a) >= 3)) || (((table[b] || {}).winrate || 0) - ((table[a] || {}).winrate || 0)) || g(b) - g(a),
  };
  ids.sort(by[ui.sort] || by.high);
  window.champOrder = ids;   // til "næste/forrige champion" på champion-siden
  const key = JSON.stringify([ids, ids.map(id => [champ(id).level, champ(id).points, champ(id).owned, champ(id).progress, favSkin(id)]), S.target, LANG,
    ui.sort === "games" || ui.sort === "winrate" ? Object.keys(table).length : 0]);
  if (key === gridKey) return;
  const first = gridKey === "";
  gridKey = key;
  const stat = id => {
    const t = table[id];
    if (!t || (ui.sort !== "games" && ui.sort !== "winrate")) return null;
    return `${games(t.games)} · <b class="${t.winrate >= .5 ? "good" : "bad"}">${pct(t.winrate)}</b>`;
  };
  $("#ccount").textContent = T(`${ids.length} champions`, `${ids.length} champions`);
  grid.classList.toggle("anim", animate || first);
  grid.innerHTML = ids.length
    ? ids.map((id, i) => champCard(id, i, { stat: stat(id) })).join("")
    : `<div class="empty" style="grid-column:1/-1">${T("Ingen champions matcher", "No champions match")}</div>`;
}

// Til test: window.testWave(index) starter bølgen fra kort nr. index.
window.testWave = i => { const t = $$(".cc")[i]; showWave(+t.dataset.wave, t, true); };
