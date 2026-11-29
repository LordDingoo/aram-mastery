// Live-fanen: champ select (holdanalyse, anbefalinger, sammenligning og felterne),
// kamp-skærmen med live-tal og efter-kampen-siden.

// "Mastery Priority" vises i mastery-kortet; de to andre som chips ved siden af Sammenlign.
const BADGE_INFO = {
  "Best Win Rate": "Højeste personlige winrate (mindst 3 kampe)",
  "Most Played": "Den du har spillet flest ARAM-kampe med",
};

function renderLive(fresh) {
  const kind = liveKind();
  if (kind === "ingame") return renderInGame(fresh);
  if (kind === "postgame") return renderPostgame(fresh);
  const key = JSON.stringify([S.sections, S.target, S.champSelect,
    S.sections.flatMap(([, ids]) => ids.map(id => champ(id) && champ(id).level)), ui.compare]);
  if (!fresh && key === gridKey) return;
  const first = gridKey === "";
  gridKey = key;
  const cs = S.champSelect || {};
  const cands = cs.candidates || {};
  const badgesFor = id => (cands[id] || {}).badges || [];
  view.innerHTML = teamHTML(cs.team) + masteryHTML(cands) + recsHTML(cands) +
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

// Den champion, du kan ende med, der er tættest på sit næste mastery-level (færrest point
// tilbage). Level 0 tæller ikke med - én kamp giver level 1.
function masteryHTML(cands) {
  const ids = Object.keys(cands).filter(id => cands[id].eligible && cands[id].level >= 1 && champ(id));
  if (!ids.length) return "";
  ids.sort((a, b) => (cands[a].pointsLeft - cands[b].pointsLeft) || ((cands[b].winrate || 0) - (cands[a].winrate || 0)));
  const row = (id, i) => {
    const c = cands[id], lv = champ(id).level;
    const wr = c.games ? `${pct(c.winrate)} winrate i ${c.games} ${c.games === 1 ? "kamp" : "kampe"}` : "Ikke spillet i ARAM endnu";
    const left = c.pointsLeft > 0 ? `${fmt(c.pointsLeft)} point tilbage` : "Nok point";
    return `<div class="mp-row${i === 0 ? " top" : ""}" data-champ="${id}">
      <img src="${icon(id)}" alt="">
      <div class="mp-body">
        <div class="mp-line"><b>${esc(champName(id))}</b>${i === 0 ? `<span class="mp-tag">Bedste bud</span>` : ""}<span class="mp-lv">Level ${lv} → ${lv + 1}</span></div>
        <div class="mbar"><i style="width:${Math.max(2, Math.round(c.progress * 100))}%"></i></div>
        <div class="mp-line small"><span class="mp-left">${left}</span>${c.marks ? `<span class="mp-mark" data-tip="Næste level kræver også S- eller bedre i en kamp">+ ${c.marks} ${c.marks === 1 ? "mastery-mærke" : "mastery-mærker"}</span>` : ""}<span class="muted">${wr}</span></div>
      </div></div>`;
  };
  return `<section class="glass mastery-card">
    <div class="tc-head"><h3>Tættest på næste mastery-level</h3><span class="muted small" data-tip="Kun champions du kan ende med: dem du har fået, og bænk eller holdkammerater du selv ejer.">ⓘ kan vælges</span></div>
    <div class="mp-list">${ids.slice(0, 3).map(row).join("")}</div>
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

// ---------------------------------------------------------------- i kamp
//
// Live-tal fra Riots Live Client Data API: kamp-ur, din K/D/A, rekord-jagt, scoreboard,
// kill-feed og dit random build (med flueben ved items du har købt).

let liveCtx = { champ: null, records: null, recordsAll: null, ach: null };

function myLivePlayer() { return S.live && S.live.players ? S.live.players.find(p => p.me) : null; }
function myLiveChamp() {
  const me = myLivePlayer();
  return (me && me.champ) || (S.build && S.build.champ_id) || null;
}

async function loadLiveContext(cid) {
  liveCtx = { champ: cid, records: null, recordsAll: null, ach: null };
  try {
    const [c, d, a] = await Promise.all([getJSON(`/api/champ/${cid}`), getJSON("/api/dashboard"), getJSON("/api/achievements")]);
    if (liveCtx.champ !== cid) return;
    liveCtx.records = c.records; liveCtx.recordsAll = d.records; liveCtx.ach = a.achievements;
    gridKey = "";
    if (liveKind() === "ingame") renderInGame(false);
  } catch {}
}

const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// Banneret tegnes kun én gang pr. kamp (ellers starter dets zoom-animation forfra hvert
// sekund). Derefter opdateres kun uret, dine tal og felterne under banneret.
let igFor = null;

function renderInGame(fresh) {
  const L = S.live, me = myLivePlayer(), cid = myLiveChamp();
  if (cid && liveCtx.champ !== cid) loadLiveContext(cid);
  const heroKey = `${cid}:${S.currentSkin || ""}`;
  if (fresh || igFor !== heroKey || !$("#ig-hero")) {
    igFor = heroKey;
    view.innerHTML = `${cid ? ingameHero(cid) : ""}<div id="ig-body"></div>`;
    gridKey = "";
  }
  // Uret og dine tal: kun tekst, ingen ny tegning
  if ($("#ig-clock-t")) {
    $("#ig-clock-t").textContent = L ? clock(L.time) : "–:––";
    $("#ig-mode").textContent = L && L.mode === "KIWI" ? "ARAM: Mayhem" : "ARAM";
    $("#ig-me").innerHTML = me ? `
      <div><small>K / D / A</small><b>${me.k} / ${me.d} / ${me.a}</b></div>
      <div><small>Level</small><b>${me.level}</b></div>
      <div data-tip="${CS_TIP}"><small>CS</small><b>${csText(me.cs)}</b></div>
      <div><small>Guld</small><b>${fmt(L.gold)}</b></div>` : "";
    $("#ig-me").hidden = !me;
  }
  const key = JSON.stringify([L && { ...L, time: 0, gold: 0 }, S.build, liveCtx.records != null]);
  if (key === gridKey) return;
  gridKey = key;
  const body = $("#ig-body");
  if (!L) {
    // Loading screen: spillet svarer endnu ikke på live-API'et
    body.innerHTML = `<section class="glass empty-card"><h3>Loading screen</h3><p>Live-tallene dukker op, så snart kampen er i gang.</p></section>
      ${buildCardHTML(null)}`;
    return;
  }
  const order = L.players.filter(p => me && p.team === me.team), chaos = L.players.filter(p => !me || p.team !== me.team);
  body.innerHTML = `
    ${recordHuntHTML(me)}
    ${buildCardHTML(me)}
    <div class="sb">
      ${teamBoard("Dit hold", order, true)}
      ${teamBoard("Modstandere", chaos, false)}
    </div>
    ${killFeedHTML(L.events)}`;
}

function ingameHero(cid) {
  const c = champ(cid) || { name: champName(cid), level: 0, points: 0, until: 0 };
  return `<div class="hero ig-hero" id="ig-hero"><div class="art" style="background-image:url('${splash(cid, S.currentSkin || favSkin(cid))}')"></div>
    <div class="ig-clock"><span id="ig-clock-t">–:––</span><small id="ig-mode">ARAM</small></div>
    <div class="hero-info"><img src="${icon(cid)}" alt="">
      <div><h2>${esc(c.name)}</h2>
        <div class="sub">Mastery ${c.level}${c.until > 0 ? ` · ${fmt(c.until)} point til level ${c.level + 1}` : ""}${markText(c)}</div></div></div>
    <div class="ig-me" id="ig-me" hidden></div>
  </div>`;
}

function recordHuntHTML(me) {
  if (!me) return "";
  const rows = [];
  const r = liveCtx.records, ra = liveCtx.recordsAll, name = champName(myLiveChamp());
  const bar = (label, now, best, sub) => {
    const pctv = best ? Math.min(now / best, 1) : 0, beat = best != null && now > best;
    return `<div class="hunt${beat ? " beat" : ""}"><div class="hunt-top"><span>${label}</span>
      <b>${beat ? "Ny rekord! " : ""}${now}${best != null ? ` / ${best}` : ""}</b></div>
      <div class="hunt-bar"><i style="width:${(beat ? 1 : pctv) * 100}%"></i></div><small>${sub}</small></div>`;
  };
  if (r && r.mostKills) rows.push(bar("Kills", me.k, r.mostKills.value, `din rekord med ${esc(name)}`));
  else if (ra && ra.mostKills) rows.push(bar("Kills", me.k, ra.mostKills.value, "din rekord i ARAM"));
  if (r && r.mostAssists) rows.push(bar("Assists", me.a, r.mostAssists.value, `din rekord med ${esc(name)}`));
  // Achievements der kan nås i denne kamp (målt i én kamp)
  const live = { kill_frenzy: me.k, assist_frenzy: me.a };
  for (const a of (liveCtx.ach || [])) {
    if (!(a.id in live) || a.next == null) continue;
    rows.push(bar(`${a.name} · ${TIER_NAMES[a.level] || ""}`, live[a.id], a.next, esc(a.description)));
  }
  if (!rows.length) return "";
  return `<section class="glass hunt-card"><div class="tc-head"><h3>Rekord-jagt</h3><span class="muted small">opdateres live</span></div>
    <div class="hunts">${rows.slice(0, 4).join("")}</div></section>`;
}

function buildCardHTML(me) {
  const b = S.build;
  if (!b) return "";
  const owned = new Set(me ? me.items : []);
  const got = b.items.filter(([iid]) => owned.has(+iid)).length;
  return `<section class="glass ig-build">
    <div class="tc-head"><h3>Dit random build</h3><span class="muted small">${me ? `${got} / ${b.items.length} købt` : esc(b.mode === "champ" ? "passer til championen" : "total tilfældig")}</span></div>
    <div class="ig-items">${b.items.map(([iid, name, gold, boots]) => `
      <div class="ig-item${owned.has(+iid) ? " got" : ""}" data-tip="${esc(name)} · ${fmt(gold)} guld${owned.has(+iid) ? " · købt" : ""}">
        <img src="${item(iid)}" alt="">${owned.has(+iid) ? "<i>✓</i>" : ""}</div>`).join("")}</div>
    ${b.sent ? `<p class="muted small">Ligger også i shoppen under item sets som ”ARAM Random Build”.</p>` : ""}
  </section>`;
}

// Riots live-data sender kun minion-tallet i spring af 10 under kampen (0, 10, 20 ...),
// så "30+" betyder 30-39. Efter kampen er tallet præcist.
const CS_TIP = "Riot sender kun minion-tallet i spring af 10 under kampen. Det præcise tal kommer efter kampen.";
const csText = n => (n > 0 ? `${n}+` : `${n}`);

function teamBoard(title, players, mine) {
  const k = players.reduce((s, p) => s + p.k, 0);
  return `<section class="glass sb-team ${mine ? "mine" : "enemy"}">
    <div class="team-head"><b>${title}</b><span class="muted">${k} kills</span></div>
    ${players.map(p => `<div class="sb-row${p.me ? " me" : ""}${p.dead ? " dead" : ""}">
      <div class="sb-icon"><img src="${icon(p.champ)}" alt=""><em>${p.level}</em>${p.dead ? `<span>${p.respawn}</span>` : ""}</div>
      <div class="pl-name"><b>${esc(champName(p.champ))}</b><span>${esc(p.name)}</span></div>
      <div class="pl-kda">${p.k}/${p.d}/${p.a}</div>
      <div class="sb-cs" data-tip="${CS_TIP}">${csText(p.cs)} cs</div>
      ${itemsHTML(p.items.slice(0, 6))}
    </div>`).join("")}
  </section>`;
}

function killFeedHTML(events) {
  if (!events || !events.length) return "";
  const line = e => {
    if (e.type === "Multikill") {
      const word = { 2: "Double kill", 3: "Triple kill", 4: "Quadra kill", 5: "Pentakill" }[e.streak] || "Multikill";
      return `<img src="${icon(e.killer)}" alt=""><b class="mk">${word}!</b>`;
    }
    if (e.type === "Ace") return `<b class="mk">Ace!</b>`;
    if (e.type === "FirstBlood") return `<img src="${icon(e.killer)}" alt=""><b class="mk">First Blood</b>`;
    return `<img src="${icon(e.killer)}" alt=""><span class="kf-arrow">dræbte</span><img src="${icon(e.victim)}" alt="">`;
  };
  return `<section class="glass feed"><div class="tc-head"><h3>Kill-feed</h3></div>
    ${[...events].sort((a, b) => b.time - a.time).map(e => `<div class="kf"><span class="kf-t">${clock(e.time)}</span>${line(e)}</div>`).join("")}</section>`;
}

// ---------------------------------------------------------------- efter kampen

let pgData = null, pgFor = null;

async function renderPostgame(fresh) {
  const pg = S.postgame;
  const key = `${pg.gameId}:${pg.ready}:${(pg.achievements || []).length}`;
  if (!fresh && key === gridKey) return;
  gridKey = key;
  if (!pgData || pgFor !== key) {
    if (fresh || !pgData) view.innerHTML = postgameShell(pg, null);
    try { pgData = await getJSON("/api/postgame"); pgFor = key; } catch { gridKey = ""; retrySoon(); return; }
    if (liveKind() !== "postgame" || current !== "live") return;
  }
  view.innerHTML = postgameShell(pg, pgData);
  const close = $("#pg-close");
  if (close) close.addEventListener("click", () => { save("postgame", { dismissed: pg.gameId }); setTab("dashboard"); });
}

function delta(now, avg, higherBetter = true) {
  if (avg == null || !avg) return "";
  const d = (now - avg) / avg, good = higherBetter ? d >= 0 : d <= 0;
  return `<span class="${good ? "up" : "down"}">${d >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(d * 100))}%</span>`;
}

function postgameShell(pg, d) {
  const m = d && d.match;
  const cid = (m && m.champ) || pg.champ;
  const name = champName(cid);
  const skin = (m && m.skin) || pg.skin || favSkin(cid);
  let body;
  if (!m) {
    body = `<section class="glass empty-card"><div class="spinner" style="margin:0 0 12px"></div>
      <h3>Henter kampen fra klienten</h3><p>League lægger kampen i match history lidt efter, den er slut. Det tager normalt under et minut.</p></section>`;
  } else {
    const avg = d.average, mu = d.mastery;
    const kda = kdaOf(m);
    const muHTML = mu ? `<section class="glass pg-mastery">
        <img src="img/mastery/mastery-${Math.max(1, Math.min(10, mu.level))}.png" alt="">
        <div class="pgm-body">
          <small>Mastery</small>
          <b>+${fmt(mu.gained)} point${mu.grade ? ` <span class="grade">${esc(mu.grade)}</span>` : ""}</b>
          <span>${mu.level > mu.levelBefore ? `Level ${mu.levelBefore} → <strong>${mu.level}</strong>` : `Level ${mu.level}`}${mu.until > 0 ? ` · ${fmt(mu.until)} point til level ${mu.level + 1}` : ""}</span>
        </div></section>`
      : `<section class="glass pg-mastery off"><div class="pgm-body"><small>Mastery</small><span class="muted">Mastery-point for kampen er utilgængelige (appen var ikke åben, da kampen sluttede).</span></div></section>`;
    const recs = (d.records || []).map(r => `<span class="chip pg-rec">★ Ny rekord: ${esc(r.label)} ${r.scope === "samlet" ? "i ARAM" : `med ${esc(name)}`}
      <b>${r.key === "kda" ? dec(r.value, 2) : fmt(r.value)}</b><small>før ${r.key === "kda" ? dec(r.old, 2) : fmt(r.old)}</small></span>`).join("");
    const achs = (pg.achievements || []).map(a => `<span class="chip pg-ach t${a.level}" data-tip="${esc(a.tier)}">${achIcon(a.icon)}<b>${esc(a.name)}</b><small>Level ${a.level}</small></span>`).join("");
    body = `
      <section class="glass my-line pg-line">
        <div class="hs"><small>KDA</small><b>${m.k} / ${m.d} / ${m.a}</b><span class="muted">${kda.toFixed(2)} ${avg ? delta(kda, avg.kda) : ""}</span></div>
        <div class="hs"><small>Skade</small><b>${fmt(m.dmg)}</b><span class="muted">${avg ? delta(m.dmg, avg.avgDmg) : "til champions"}</span></div>
        <div class="hs"><small>Guld</small><b>${fmt(m.gold || 0)}</b><span class="muted">lvl ${m.lvl || "–"}</span></div>
        <div class="hs items-cell"><small>Build</small>${itemsHTML(m.items || [])}</div>
      </section>
      ${avg ? `<p class="muted small">▲▼ sammenlignet med dit snit i ${avg.games} tidligere ${avg.games === 1 ? "kamp" : "kampe"} med ${esc(name)}.</p>` : `<p class="muted small">Din første gemte kamp med ${esc(name)} – næste gang sammenlignes med dit snit.</p>`}
      ${muHTML}
      ${recs || achs ? `<div class="section-title">Denne kamp</div><div class="chips pg-chips">${recs}${achs}</div>` : ""}
      <div class="pg-actions"><button class="ghost-btn" data-match="${m.id}">Se hele kampen</button><button class="ghost-btn" id="pg-close">Luk</button></div>`;
  }
  return `<div class="hero match-hero"><div class="art" style="background-image:url('${splash(cid, skin)}')"></div>
    <div class="hero-info"><img src="${icon(cid)}" alt="" data-champ="${cid}">
      <div><h2 class="${m ? (m.win ? "res-win" : "res-loss") : ""}">${m ? (m.win ? "Sejr" : "Tab") : "Kampen er slut"}</h2>
        <div class="sub">${esc(name)}${m ? ` · ${esc((d.modes || {})[m.mode] || m.mode)} · ${dur(m.dur)}` : ""}</div></div></div></div>
    ${body}`;
}
