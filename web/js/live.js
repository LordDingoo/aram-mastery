// Live-fanen: champ select (holdanalyse, anbefalinger, sammenligning og felterne) og
// random build i kampen.

const BADGE_INFO = {
  "Best Overall": "Bedst samlet ud fra din winrate, KDA, erfaring og mastery",
  "Best Win Rate": "Højeste personlige winrate (mindst 3 kampe)",
  "Most Played": "Den du har spillet flest ARAM-kampe med",
  "Mastery Priority": "Tættest på dit mastery-mål",
};

function renderLive(fresh) {
  if (S.build) return renderIngame(fresh);
  const key = JSON.stringify([S.sections, S.target, S.champSelect,
    S.sections.flatMap(([, ids]) => ids.map(id => champ(id) && champ(id).level)), ui.compare]);
  if (!fresh && key === gridKey) return;
  const first = gridKey === "";
  gridKey = key;
  const cs = S.champSelect || {};
  const cands = cs.candidates || {};
  const badgesFor = id => (cands[id] || {}).badges || [];
  view.innerHTML = teamHTML(cs.team) + recsHTML(cands) +
    (ui.compare ? compareHTML(cands) : "") +
    S.sections.filter(([, ids]) => ids.length).map(([title, ids]) => {
      const ordered = [...ids].sort((a, b) =>
        ((champ(a).level >= S.target) - (champ(b).level >= S.target)) || (champ(a).level - champ(b).level));
      return `<div class="section-title">${esc(title)}</div>
        <div class="grid">${ordered.map((id, i) => tileHTML(id, i, first, badgesFor(id))).join("")}</div>`;
    }).join("");
  const btn = $("#compare-btn");
  if (btn) btn.addEventListener("click", () => { ui.compare = !ui.compare; save("ui", ui); gridKey = ""; renderLive(false); });
}

function level3(v) { return v >= .67 ? "Høj" : v >= .4 ? "Middel" : "Lav"; }

function teamHTML(t) {
  if (!t) return "";
  const meter = (label, v, extra = "") => `<div class="meter"><span>${label}</span>
    <div class="mbar"><i style="width:${Math.round(v * 100)}%"></i></div><b>${extra || level3(v)}</b></div>`;
  return `<section class="glass team-card">
    <div class="tc-head"><h3>Holdet</h3><span class="muted small" data-tip="Bygger på klientens egne champion-data (roller, AD/AP og spillestil). Det er en tommelfingerregel, ikke en sandhed.">ⓘ vejledende</span></div>
    <p class="advice">${esc(t.advice)}</p>
    <div class="split" data-tip="Fordeling af holdets skade: AD ${Math.round(t.ad * 100)}% · AP ${Math.round(t.ap * 100)}%">
      <i class="ad" style="width:${t.ad * 100}%"><span>AD ${Math.round(t.ad * 100)}%</span></i>
      <i class="ap" style="width:${t.ap * 100}%"><span>AP ${Math.round(t.ap * 100)}%</span></i>
    </div>
    <div class="meters">
      ${meter("Frontline", t.tank, `${t.frontline} ${t.frontline === 1 ? "tank" : "tanks"}`)}
      ${meter("Engage", t.engage)}
      ${meter("Utility", t.utility)}
    </div>
  </section>`;
}

function recsHTML(cands) {
  const chips = [];
  for (const badge of Object.keys(BADGE_INFO)) {
    const id = Object.keys(cands).find(c => cands[c].badges.includes(badge));
    if (id && champ(id)) chips.push(`<span class="chip badge-chip" data-champ="${id}" data-tip="${esc(BADGE_INFO[badge])}">
      <img src="${icon(id)}" alt=""><small>${badge}</small><b>${esc(champName(id))}</b></span>`);
  }
  if (!chips.length && !Object.keys(cands).length) return "";
  return `<div class="recs-row">
    <div class="chips">${chips.join("") || `<span class="muted small">Ingen anbefalinger endnu - spil nogle kampe, så bruger appen dine egne tal.</span>`}</div>
    <button class="ghost-btn${ui.compare ? " on" : ""}" id="compare-btn">${ui.compare ? "Skjul sammenligning" : "Sammenlign"}</button>
  </div>`;
}

function compareHTML(cands) {
  const ids = Object.keys(cands).filter(id => champ(id));
  if (!ids.length) return "";
  ids.sort((a, b) => (cands[b].games - cands[a].games) || (champ(b).level - champ(a).level));
  const best = key => Math.max(...ids.map(id => cands[id][key] ?? -1));
  const bw = best("winrate"), bk = best("kda"), bg = best("games"), bd = best("avgDmg"), bl = Math.max(...ids.map(id => champ(id).level));
  const cell = (v, isBest, text) => `<td class="${isBest && v != null && v > 0 ? "top" : ""}">${text}</td>`;
  return `<section class="glass compare"><table>
    <thead><tr><th>Champion</th><th>Winrate</th><th>KDA</th><th>Kampe</th><th>Gns. skade</th><th>Mastery</th></tr></thead>
    <tbody>${ids.map(id => { const c = cands[id]; return `<tr data-champ="${id}">
      <td class="who"><img src="${icon(id)}" alt="">${esc(champName(id))}</td>
      ${cell(c.winrate, c.winrate === bw && c.games >= 3, c.games ? pct(c.winrate) : "–")}
      ${cell(c.kda, c.kda === bk, c.games ? dec(c.kda, 2) : "–")}
      ${cell(c.games, c.games === bg, c.games)}
      ${cell(c.avgDmg, c.avgDmg === bd, c.games ? fmt(c.avgDmg) : "–")}
      ${cell(champ(id).level, champ(id).level === bl, `${champ(id).level}${c.toTarget ? ` <small>(−${c.toTarget})</small>` : " ✓"}`)}
    </tr>`; }).join("")}</tbody></table>
    <p class="muted small">Dine egne tal fra gemte ARAM-kampe. Winrate fremhæves først fra 3 kampe. Klik på en række for at åbne championen.</p>
  </section>`;
}

function renderIngame(fresh) {
  const b = S.build;
  const key = JSON.stringify(b);
  if (!fresh && key === gridKey) return;
  gridKey = key;
  const mode = b.mode === "champ" ? `Passer til ${esc(b.champ || "din champion")}` : "Total tilfældig";
  const note = b.sent ? `Buildet ligger også i shoppen under item sets: <b>”ARAM Random Build”</b>`
    : b.champ ? "Kunne ikke sendes til shoppen - køb items ud fra listen her"
    : "Lavet efter spillet startede, så det er ikke i shoppen";
  view.innerHTML = `
    <div class="build-title">Random build${b.champ ? " · " + esc(b.champ) : ""}</div>
    <div class="build-sub">${mode}</div>
    <div class="items">${b.items.map(([iid, name, gold, boots], i) => `
      <div class="glass item${boots ? " boots" : ""}" style="--i:${i}">
        <img src="${item(iid)}" alt=""><div><b>${esc(name)}</b>
        <span>${fmt(gold)} gold${boots ? " · Boots" : ""}</span></div></div>`).join("")}</div>
    <div class="note">${note}</div>`;
}
