// Match History (alle gemte kampe med filtre) og kampvisningen med alle 10 spillere.
// matchRowHTML bruges også af dashboardet og champion-siden.

let hist = null, histRev = -1, histShown = 30;
const hui = load("hist", { result: "all", q: "" });

function matchRowHTML(m, i, modes) {
  const modeNames = modes || { ARAM: "ARAM", KIWI: "ARAM: Mayhem" };
  const ratio = kdaOf(m).toFixed(2);
  return `<div class="match ${m.win ? "win" : "loss"}" style="--i:${Math.min(i, 20)}" data-match="${m.id}"
      data-tip="${esc(champName(m.champ))}${m.skinName ? " · " + esc(m.skinName) : ""} · klik for kampdetaljer">
    <div class="art" style="background-image:url('${splash(m.champ, m.skin)}')"></div><div class="strip"></div>
    <div class="who"><img src="${icon(m.champ)}" alt=""><div><div class="res">${m.win ? "SEJR" : "TAB"}</div>
      <div class="meta">${esc(modeNames[m.mode] || m.mode || "")}</div><div class="meta">${dateText(m.time)}</div></div></div>
    <div><div class="kda">${m.k} / ${m.d} / ${m.a}</div><div class="meta">KDA ${ratio}${m.lvl ? ` · lvl ${m.lvl}` : ""}</div></div>
    ${itemsHTML(m.items || [])}
    <div class="dmg"><b>${fmt(m.dmg)}</b> <small>skade</small><div class="meta">${m.dur ? dur(m.dur) : ""}</div></div>
  </div>`;
}

// ---------------------------------------------------------------- Match History

async function renderHistory(fresh) {
  if (fresh || S.matchesRev !== histRev) {
    if (fresh) { histShown = 30; if (!hist) view.innerHTML = `<div class="empty"><div class="spinner"></div></div>`; }
    histRev = S.matchesRev;
    try { hist = await getJSON("/api/matches"); } catch { histRev = -1; retrySoon(); return; }
    if (current !== "history") return;
    drawHistory();
  }
}

function drawHistory() {
  if (!hist.matches.length) {
    view.innerHTML = `<section class="glass empty-card"><h3>Ingen ARAM-kampe gemt endnu</h3>
      <p>Appen gemmer hver ARAM-kamp, du spiller, mens den er åben, og henter dine seneste ca. 20 kampe fra klienten, når den starter.</p></section>`;
    return;
  }
  view.innerHTML = `
    <div class="controls">
      <label class="search"><span class="muted">⌕</span><input id="hq" placeholder="Søg champion" value="${esc(hui.q)}"></label>
      ${seg("hres", [["Alle", "all"], ["Sejre", "win"], ["Tab", "loss"]], hui.result)}
    </div>
    <div class="list-head muted" id="hcount"></div>
    <div id="hlist"></div>`;
  $("#hq").addEventListener("input", e => { hui.q = e.target.value; save("hist", hui); histShown = 30; drawHistoryList(); });
  bindSeg("hres", v => { hui.result = v; save("hist", hui); histShown = 30; drawHistoryList(); });
  drawHistoryList();
}

function drawHistoryList() {
  const q = hui.q.trim().toLowerCase();
  const rows = hist.matches.filter(m =>
    (hui.result === "all" || (hui.result === "win") === m.win) && (!q || champName(m.champ).toLowerCase().includes(q)));
  const wins = rows.filter(m => m.win).length;
  $("#hcount").textContent = rows.length
    ? `${rows.length} kampe · ${wins} sejre · ${rows.length - wins} tab · ${pct(wins / rows.length)} winrate`
    : "Ingen kampe matcher";
  $("#hlist").innerHTML = rows.slice(0, histShown).map((m, i) => matchRowHTML(m, i, hist.modes)).join("") +
    (rows.length > histShown ? `<button class="more" id="more">Vis flere (${rows.length - histShown} tilbage)</button>` : "");
  const more = $("#more");
  if (more) more.addEventListener("click", () => { histShown += 30; drawHistoryList(); });
}

// ---------------------------------------------------------------- kampvisning

let md = null;

async function renderMatch(id, fresh) {
  if (!fresh) return;
  md = null; window.matchAmbient = null;
  view.innerHTML = `<button class="back" id="back">← Tilbage</button><div class="empty"><div class="spinner"></div></div>`;
  $("#back").addEventListener("click", closeOverlay);
  try { md = await getJSON(`/api/match/${id}`); } catch { md = { match: null, full: null }; }
  if (current !== `match:${id}`) return;
  drawMatch(id);
}

function drawMatch(id) {
  const m = md.match, full = md.full;
  const me = full && full.players.find(p => p.me);
  const base = m || (me && { ...me, id, time: full.time, dur: full.duration, mode: full.mode });
  if (!base) {
    view.innerHTML = `<button class="back" id="back">← Tilbage</button>
      <section class="glass empty-card"><h3>Kampen er utilgængelig</h3><p>Klienten kunne ikke give detaljer om denne kamp lige nu.</p></section>`;
    $("#back").addEventListener("click", closeOverlay);
    return;
  }
  const champId = base.champ, skin = m && m.skin;
  window.matchAmbient = splash(champId, skin);
  setAmbient("match");
  const modes = md.modes || {};
  const durS = base.dur || (full && full.duration) || 0;
  const cs = md.champSelect;
  let csLine = "";
  if (cs) {
    const parts = [];
    if (cs.allowReroll) parts.push(`${cs.rerolls} reroll${cs.rerolls === 1 ? "" : "s"}`);
    if (cs.rerolledAway && cs.rerolledAway.length) parts.push(`rerollede ${cs.rerolledAway.map(champName).join(", ")} væk`);
    if (cs.fromBench && cs.fromBench.length) parts.push(`tog ${cs.fromBench.map(champName).join(", ")} fra bænken`);
    if (cs.start && cs.start !== cs.final) parts.push(`startede med ${champName(cs.start)}`);
    if (parts.length) csLine = `<p class="muted small">Champ select: ${esc(parts.join(" · "))}.</p>`;
  }
  let teams = `<section class="glass empty-card"><p class="muted">Detaljer om de andre spillere er utilgængelige for denne kamp.</p></section>`;
  if (full) {
    const myTeam = me ? me.team : 100;
    const maxDmg = Math.max(...full.players.map(p => p.dmg), 1);
    const team = t => {
      const ps = full.players.filter(p => p.team === t);
      const win = ps.length && ps[0].win;
      const k = ps.reduce((a, p) => a + p.k, 0), d = ps.reduce((a, p) => a + p.d, 0), a = ps.reduce((x, p) => x + p.a, 0);
      return `<section class="glass team ${win ? "win" : "loss"}">
        <div class="team-head"><b>${t === myTeam ? "Dit hold" : "Modstandere"}</b><span class="${win ? "good" : "bad"}">${win ? "Sejr" : "Tab"}</span>
          <span class="muted">${k} / ${d} / ${a}</span></div>
        ${ps.map(p => `<div class="pl${p.me ? " me" : ""}">
          <img class="pl-icon" src="${icon(p.champ)}" alt="" data-champ="${p.champ}" data-tip="${esc(champName(p.champ))}">
          <div class="pl-name"><b>${esc(champName(p.champ))}</b><span>${esc(p.name)}${p.tag ? `<i>#${esc(p.tag)}</i>` : ""}</span></div>
          <div class="pl-kda">${p.k}/${p.d}/${p.a}</div>
          <div class="pl-dmg" data-tip="${fmt(p.dmg)} skade til champions\ntaget ${fmt(p.taken)} · heal ${fmt(p.heal)} · guld ${fmt(p.gold)}">
            <span>${fmt(p.dmg)}</span><i style="width:${(100 * p.dmg / maxDmg).toFixed(1)}%"></i></div>
          ${itemsHTML(p.items)}
        </div>`).join("")}
      </section>`;
    };
    teams = team(myTeam) + team(myTeam === 100 ? 200 : 100);
  }
  view.innerHTML = `
    <button class="back" id="back">← Tilbage</button>
    <div class="hero match-hero"><div class="art" style="background-image:url('${splash(champId, skin)}')"></div>
      ${m && m.skinName ? `<div class="skin-badge">${esc(m.skinName)}</div>` : ""}
      <div class="hero-info"><img src="${icon(champId)}" alt="" data-champ="${champId}">
        <div><h2 class="${base.win ? "res-win" : "res-loss"}">${base.win ? "Sejr" : "Tab"}</h2>
          <div class="sub">${esc(champName(champId))} · ${esc(modes[base.mode] || base.mode || "")} · ${dateText(base.time)} · ${dur(durS)}</div></div></div>
    </div>
    <section class="glass my-line">
      <div class="hs"><small>KDA</small><b>${base.k} / ${base.d} / ${base.a}</b><span class="muted">${kdaOf(base).toFixed(2)}</span></div>
      <div class="hs"><small>Skade</small><b>${fmt(base.dmg)}</b><span class="muted">til champions</span></div>
      <div class="hs"><small>Guld</small><b>${base.gold ? fmt(base.gold) : "–"}</b><span class="muted">lvl ${base.lvl || "–"}</span></div>
      <div class="hs items-cell"><small>Build</small>${itemsHTML(base.items || [])}</div>
    </section>
    ${csLine}
    ${teams}`;
  $("#back").addEventListener("click", closeOverlay);
}
