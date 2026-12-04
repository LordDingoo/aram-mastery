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
    view.innerHTML = `${cid ? ingameHero(cid) : ""}${tugHTML()}<div id="ig-body"></div>`;
    gridKey = "";
    tugMount();
  }
  tugUpdate(L, me);
  // Uret og dine tal: kun tekst, ingen ny tegning
  if ($("#ig-clock-t")) {
    $("#ig-clock-t").textContent = L ? clock(L.time) : "–:––";
    $("#ig-mode").textContent = L && L.mode === "KIWI" ? "ARAM: Mayhem" : "ARAM";
    $("#ig-me").innerHTML = me ? `
      <div><small>KDA</small><b>${me.k} / ${me.d} / ${me.a}</b></div>
      <div><small>Level</small><b>${me.level}</b></div>
      <div data-tip="${CS_TIP}"><small>CS</small><b>${csText(me.cs)}</b></div>
      <div><small>Guld</small><b>${fmt(L.gold)}</b></div>` : "";
    $("#ig-me").hidden = !me;
  }
  const key = JSON.stringify([L && { ...L, time: 0, gold: 0 }, S.build, liveCtx.records != null, S.paused]);
  if (key === gridKey) return;
  gridKey = key;
  const body = $("#ig-body");
  if (!L && S.paused) {
    body.innerHTML = `<section class="glass empty-card"><h3>Pause under kampen</h3><p>Appen henter ingen live-tal, mens kampen kører, så den ikke bruger kræfter. Kampen dukker op, når den er slut. Kan slås fra under Indstillinger.</p></section>
      ${huntBuildHTML(null)}`;
    return;
  }
  if (!L) {
    // Loading screen: spillet svarer endnu ikke på live-API'et
    body.innerHTML = `<section class="glass empty-card"><h3>Loading screen</h3><p>Live-tallene dukker op, så snart kampen er i gang.</p></section>
      ${huntBuildHTML(null)}`;
    return;
  }
  const order = L.players.filter(p => me && p.team === me.team), chaos = L.players.filter(p => !me || p.team !== me.team);
  body.innerHTML = `
    ${huntBuildHTML(me)}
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

// Rekord-jagt og dit random build deler ét kort: buildet til venstre, rekorderne til højre.
function huntRows(me) {
  if (!me) return [];
  const rows = [];
  const r = liveCtx.records, ra = liveCtx.recordsAll, name = champName(myLiveChamp());
  const bar = (label, now, best, sub) => {
    const pctv = best ? Math.min(now / best, 1) : 0, beat = best != null && now > best;
    return `<div class="hunt${beat ? " beat" : ""}" data-tip="${sub}"><div class="hunt-top"><span>${label}</span>
      <b>${beat ? "Ny rekord! " : ""}${now}${best != null ? ` / ${best}` : ""}</b></div>
      <div class="hunt-bar"><i style="width:${(beat ? 1 : pctv) * 100}%"></i></div></div>`;
  };
  if (r && r.mostKills) rows.push(bar("Kills", me.k, r.mostKills.value, `Din rekord med ${esc(name)}`));
  else if (ra && ra.mostKills) rows.push(bar("Kills", me.k, ra.mostKills.value, "Din rekord i ARAM"));
  if (r && r.mostAssists) rows.push(bar("Assists", me.a, r.mostAssists.value, `Din rekord med ${esc(name)}`));
  // Achievements der kan nås i denne kamp (målt i én kamp)
  const live = { kill_frenzy: me.k, assist_frenzy: me.a };
  for (const a of (liveCtx.ach || [])) {
    if (!(a.id in live) || a.next == null) continue;
    rows.push(bar(`${a.name} · ${TIER_NAMES[a.level] || ""}`, live[a.id], a.next, esc(a.description)));
  }
  return rows.slice(0, 4);
}

function huntBuildHTML(me) {
  const b = S.build, rows = huntRows(me);
  if (!b && !rows.length) return "";
  let build = "";
  if (b) {
    const owned = new Set(me ? me.items : []);
    const got = b.items.filter(([iid]) => owned.has(+iid)).length;
    build = `<div class="hb-build">
      <div class="hb-head"><h3>Random build</h3><span class="muted small">${me ? `${got} / ${b.items.length} købt` : esc(b.mode === "champ" ? "passer til championen" : "total tilfældig")}</span></div>
      <div class="ig-items">${b.items.map(([iid, name, gold]) => `
        <div class="ig-item${owned.has(+iid) ? " got" : ""}" data-tip="${esc(name)} · ${fmt(gold)} guld${owned.has(+iid) ? " · købt" : ""}">
          <img src="${item(iid)}" alt="">${owned.has(+iid) ? "<i>✓</i>" : ""}</div>`).join("")}</div>
    </div>`;
  }
  const hunt = rows.length ? `<div class="hb-hunt"><div class="hb-head"><h3>Rekord-jagt</h3></div><div class="hunts">${rows.join("")}</div></div>` : "";
  return `<section class="glass hunt-build${build && hunt ? "" : " single"}">${build}${hunt}</section>`;
}

// Riots live-data sender kun minion-tallet i spring af 10 under kampen (0, 10, 20 ...),
// så "30+" betyder 30-39. Efter kampen er tallet præcist.
const CS_TIP = "Riot sender kun minion-tallet i spring af 10 under kampen. Det præcise tal kommer efter kampen.";
const csText = n => (n > 0 ? `${n}+` : `${n}`);

// Scoreboard: holdene side om side, to linjer pr. spiller (champion + KDA, items + CS).
// Spillerens navn står i tooltip.
function teamBoard(title, players, mine) {
  const k = players.reduce((s, p) => s + p.k, 0);
  return `<section class="glass sb-team ${mine ? "mine" : "enemy"}">
    <div class="team-head"><b>${title}</b><span class="muted">${k} kills</span></div>
    ${players.map(p => `<div class="sb-row${p.me ? " me" : ""}${p.dead ? " dead" : ""}" data-tip="${esc(p.name)}">
      <div class="sb-icon"><img src="${icon(p.champ)}" alt=""><em>${p.level}</em>${p.dead ? `<span>${p.respawn}</span>` : ""}</div>
      <div class="sb-body">
        <div class="sb-line"><span class="sb-name">${p.place ? `<i class="lp${p.place <= 3 ? ` p${p.place}` : ""}${p.carry ? " carry" : ""}">${p.place}</i>` : ""}<b>${esc(champName(p.champ))}</b></span><span class="pl-kda">${p.k}/${p.d}/${p.a}</span></div>
        <div class="sb-line">${itemsHTML(p.items.slice(0, 6))}<span class="sb-cs">${csText(p.cs)}</span></div>
      </div>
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
    if (e.type === "TurretKilled" || e.type === "InhibKilled") {
      const ours = e.team === ((myLivePlayer() || {}).team || "ORDER");
      return `<b class="mk ${ours ? "kf-ours" : "kf-theirs"}">${e.type === "TurretKilled" ? "Tårn faldet" : "Inhibitor faldet"}</b><span class="kf-arrow">${ours ? "dit hold" : "modstanderne"}</span>`;
    }
    return `<img src="${icon(e.killer)}" alt=""><span class="kf-arrow">dræbte</span><img src="${icon(e.victim)}" alt="">`;
  };
  // De 6 nyeste i to kolonner, nyeste øverst
  const recent = [...events].sort((a, b) => b.time - a.time).slice(0, 6);
  return `<section class="glass feed"><div class="feed-grid">
    ${recent.map(e => `<div class="kf"><span class="kf-t">${clock(e.time)}</span>${line(e)}</div>`).join("")}</div></section>`;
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
  const seg = $("#pg-seg");
  if (seg) seg.addEventListener("click", e => {
    const b = e.target.closest("button[data-m]");
    if (!b) return;
    pgMetric = b.dataset.m;
    seg.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
    $("#pg-teams").innerHTML = pgTeamsHTML(pgData);
    pgGrowBars();
  });
  pgAnimate(pgData);
}

// ---- karakter for kampen: dine tal mod dit snit
//
// Hver ting er et forhold til snittet (1 = som altid). Dødsfald vendes om (færre er bedre).
// Den samlede score bliver til en karakter fra D til S+.
const PG_GRADES = [[1.5, "S+"], [1.35, "S"], [1.2, "A+"], [1.1, "A"], [1.0, "A-"], [.92, "B+"], [.85, "B"], [.75, "B-"], [.65, "C"], [0, "D"]];

function pgGrade(m, ref) {
  const kda = kdaOf(m), refKda = ref.kda || 1;
  const rows = [
    { key: "KDA", val: `${m.k} / ${m.d} / ${m.a}`, ratio: kda / refKda, cap: 2.5, w: .35 },
    { key: "Skade", val: fmt(m.dmg), ratio: m.dmg / (ref.avgDmg || 1), cap: 2, w: .3 },
    { key: "Guld", val: fmt(m.gold || 0), ratio: (m.gold || 0) / (ref.avgGold || m.gold || 1), cap: 2, w: .15 },
    { key: "Dødsfald", val: m.d, ratio: ((ref.avgD || 0) + 1) / (m.d + 1), cap: 2, w: .2, fewer: true },
  ];
  const score = rows.reduce((a, r) => a + Math.min(r.ratio, r.cap) * r.w, 0);
  const letter = PG_GRADES.find(([min]) => score >= min)[1];
  const sorted = [...rows].sort((a, b) => b.ratio - a.ratio);
  return { rows, score, letter, best: sorted[0], worst: sorted[sorted.length - 1] };
}

function pgPct(r) {
  // Til visning: hvor meget bedre/dårligere end snittet (dødsfald: færre end snittet = grøn)
  const p = Math.round((r.ratio - 1) * 100);
  return `${p >= 0 ? "+" : "−"}${Math.abs(p)} %`;
}

function pgGradeHTML(m, d, name) {
  const ref = d.average || d.averageAll;
  if (!ref) return "";
  const g = pgGrade(m, ref);
  const scope = d.average ? `dit snit i ${ref.games} ${ref.games === 1 ? "kamp" : "kampe"} med ${esc(name)}` : `dit snit i alle dine ${ref.games} ARAM-kampe`;
  const line = (r, good) => `<span class="${good ? "good" : "bad"}">${good ? "▲ Stærkest" : "▼ Svagest"}: <b>${r.key}</b> ${pgPct(r)}</span>`;
  return `<section class="glass pg-grade">
    <div class="pg-emblem" id="pg-emblem" data-fill="${Math.min(1, g.score / 1.6).toFixed(3)}"
      data-tip="Appens egen karakter: dine tal i denne kamp mod ${scope}. Riots karakter står ved mastery-pointene.">
      <svg viewBox="0 0 100 100"><defs><linearGradient id="pg-gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6eedc"/><stop offset=".55" stop-color="#c8aa6e"/><stop offset="1" stop-color="#8a6a32"/></linearGradient></defs>
        <circle class="bg" cx="50" cy="50" r="44"/><circle class="ring" cx="50" cy="50" r="44" transform="rotate(-90 50 50)"/></svg>
      <b>${g.letter}</b><small>mod snit</small>
    </div>
    <div class="pg-grade-body">
      <div class="pg-verdicts">${g.best.ratio > 1.02 ? line(g.best, true) : ""}${g.worst.ratio < .98 ? line(g.worst, false) : ""}
        ${g.best.ratio <= 1.02 && g.worst.ratio >= .98 ? `<span>Lige på dit snit hele vejen rundt</span>` : ""}</div>
      <div class="pg-rows">${g.rows.map(r => `<div class="pg-sr" data-tip="${r.fewer ? "Færre dødsfald end dit snit giver grøn" : "Stregen er dit snit"}">
        <span>${r.key}</span><b>${r.val}</b>
        <div class="pg-track"><i class="${r.ratio >= 1 ? "up" : "down"}" data-w="${(Math.min(r.ratio / 2, 1) * 100).toFixed(1)}"></i><em></em></div>
        <span class="d ${r.ratio >= 1 ? "up" : "down"}">${pgPct(r)}</span></div>`).join("")}</div>
    </div>
  </section>`;
}

// ---- mastery: baren tæller op fra før kampen til efter (og blinker ved level up)
const levelCost = l => (l <= 0 ? 0 : ({ 1: 600, 2: 1200, 3: 2400, 4: 2400 })[l] || (l < 10 ? 3000 : 11000));

function pgMasteryHTML(mu, cid) {
  if (!mu) return `<section class="glass pg-mastery off"><div class="pgm-body"><small>Mastery</small><span class="muted">Mastery-point for kampen er utilgængelige (appen var ikke åben, da kampen sluttede).</span></div></section>`;
  const c = champ(cid) || {};
  const next = mu.until > 0 && mu.gained > 0 ? Math.ceil(mu.until / mu.gained) : null;
  const marks = c.marks || (mu.until <= 0 && mu.level >= 4 ? 1 : 0);
  return `<section class="glass pg-mastery" id="pg-mastery">
    <div class="pgm-flash"></div><div class="pgm-tag">Level up!</div>
    <img src="img/mastery/mastery-${Math.max(1, Math.min(10, mu.levelBefore || mu.level))}.png" alt="" id="pgm-crest">
    <div class="pgm-body">
      <small>Mastery</small>
      <div class="pgm-top"><b id="pgm-pts">+${fmt(mu.gained)} point</b>${mu.grade ? `<span class="grade" data-tip="Riots karakter for kampen">${esc(mu.grade)}</span>` : ""}</div>
      <div class="pgm-bar"><i class="before" id="pgm-before"></i><i class="gain" id="pgm-gain"></i></div>
      <div class="pgm-line"><span id="pgm-lvl">Level ${mu.level}</span><span id="pgm-left">${mu.until > 0 ? `${fmt(mu.until)} point til level ${mu.level + 1}` : ""}</span></div>
      ${next || marks ? `<div class="pgm-next">${next ? `<span class="pill" data-tip="Regnet ud fra de point, du fik i denne kamp">Ca. <b>${next} ${next === 1 ? "kamp" : "kampe"}</b> mere til level ${mu.level + 1}</span>` : ""}${marks ? `<span class="pill mark">Kræver også et S- eller bedre</span>` : ""}</div>` : ""}
    </div>
  </section>`;
}

function pgAnimate(d) {
  // Karakteren: ringen fyldes, rækkerne vokser og bogstavet popper frem
  const em = $("#pg-emblem");
  if (em) requestAnimationFrame(() => requestAnimationFrame(() => {
    em.style.setProperty("--fill", em.dataset.fill);
    em.classList.add("on");
    document.querySelectorAll(".pg-track i").forEach((i, n) => setTimeout(() => { i.style.width = `${i.dataset.w}%`; }, 120 * n));
  }));
  pgGrowBars();
  const mu = d && d.mastery, card = $("#pg-mastery");
  if (!mu || !card) return;
  const after = mu.level, before = mu.levelBefore || mu.level, up = after > before;
  const sinceAfter = Math.max(0, levelCost(after) - Math.max(mu.until, 0));
  const sinceBefore = up ? Math.max(0, levelCost(before) - (mu.gained - sinceAfter)) : Math.max(0, sinceAfter - mu.gained);
  const gain = $("#pgm-gain"), bef = $("#pgm-before"), pts = $("#pgm-pts"), lvl = $("#pgm-lvl"), left = $("#pgm-left");
  const pctOf = (since, l) => `${Math.min(100, since / Math.max(levelCost(l), 1) * 100)}%`;
  bef.style.width = gain.style.width = pctOf(sinceBefore, before);
  lvl.textContent = `Level ${before}`;
  const t0 = performance.now() + 450, ms = 1700;
  let flashed = false;
  const step = now => {
    if (!card.isConnected) return;
    const k = Math.max(0, Math.min(1, (now - t0) / ms)), e = 1 - Math.pow(1 - k, 3), g = mu.gained * e;
    pts.textContent = `+${fmt(g)} point`;
    let since = sinceBefore + g, level = before;
    if (up && since >= levelCost(before)) {
      since = since - levelCost(before); level = after;
      if (!flashed) {
        flashed = true; card.classList.add("lvlup"); bef.style.width = "0%";
        $("#pgm-crest").src = `img/mastery/mastery-${Math.max(1, Math.min(10, after))}.png`;
      }
    }
    gain.style.width = pctOf(since, level);
    lvl.textContent = `Level ${level}`;
    const rest = levelCost(level) - since;
    if (left && rest > 0) left.textContent = `${fmt(rest)} point til level ${level + 1}`;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---- hvem bar kampen: alle 10 spillere, holdene side om side
let pgMetric = "dmg";
const PG_METRICS = { dmg: "Skade", taken: "Taget", heal: "Heal", gold: "Guld" };
const CROWN = `<svg class="crown" viewBox="0 0 24 20" aria-hidden="true"><path d="M2 6.5 7 11l5-8 5 8 5-4.5-2 10H4z"/><rect x="4" y="17.2" width="16" height="2.3" rx="1"/><circle cx="2" cy="5.8" r="1.6"/><circle cx="12" cy="2.2" r="1.6"/><circle cx="22" cy="5.8" r="1.6"/></svg>`;

function pgTeamsHTML(d) {
  const ps = (d.full && d.full.players) || [];
  const me = ps.find(p => p.me) || ps[0];
  const key = pgMetric, max = Math.max(1, ...ps.map(p => p[key] || 0));
  const team = (mine) => {
    const list = ps.filter(p => (p.team === me.team) === mine).sort((a, b) => (b[key] || 0) - (a[key] || 0));
    const sum = Math.max(1, list.reduce((a, p) => a + (p[key] || 0), 0));
    const won = list[0] && list[0].win;
    return `<div class="pg-team ${mine ? "mine" : "enemy"}">
      <div class="pg-team-head"><b>${mine ? "Dit hold" : "Modstandere"}</b><span>${won ? "Sejr" : "Tab"}</span></div>
      ${list.map(p => `<div class="pg-pr${p.me ? " me" : ""}" data-champ="${p.champ}" data-tip="${esc(p.name)}">
        <img src="${icon(p.champ)}" alt="">
        <div class="pg-pr-body">
          <div class="pg-pr-line"><b>${esc(champName(p.champ))}${(p[key] || 0) === max ? CROWN : ""}</b><span class="kda">${p.k}/${p.d}/${p.a}</span></div>
          <div class="pg-pr-line"><div class="pg-pr-bar"><i data-w="${((p[key] || 0) / max * 100).toFixed(1)}"></i></div><span class="num">${fmt(p[key] || 0)} <small>${Math.round((p[key] || 0) / sum * 100)}%</small></span></div>
        </div></div>`).join("")}
    </div>`;
  };
  return team(true) + team(false);
}

function pgGrowBars() {
  requestAnimationFrame(() => requestAnimationFrame(() =>
    document.querySelectorAll(".pg-pr-bar i").forEach(i => { i.style.width = `${i.dataset.w}%`; })));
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
    const recs = (d.records || []).map(r => `<span class="chip pg-rec">★ Ny rekord: ${esc(r.label)} ${r.scope === "samlet" ? "i ARAM" : `med ${esc(name)}`}
      <b>${r.key === "kda" ? dec(r.value, 2) : fmt(r.value)}</b><small>før ${r.key === "kda" ? dec(r.old, 2) : fmt(r.old)}</small></span>`).join("");
    const achs = (pg.achievements || []).map(a => `<span class="chip pg-ach t${a.level}" data-tip="${esc(a.tier)}">${achIcon(a.icon)}<b>${esc(a.name)}</b><small>Level ${a.level}</small></span>`).join("");
    const teams = d.full && d.full.players && d.full.players.length ? `<section class="glass pg-teams-card">
        <div class="tc-head"><h3>Hvem bar kampen</h3><div class="seg pg-seg" id="pg-seg">${Object.entries(PG_METRICS).map(([k, l]) =>
          `<button data-m="${k}" class="${k === pgMetric ? "on" : ""}">${l}</button>`).join("")}</div></div>
        <div class="pg-teams" id="pg-teams">${pgTeamsHTML(d)}</div></section>` : "";
    body = `
      ${pgGradeHTML(m, d, name)}
      ${pgMasteryHTML(d.mastery, cid)}
      ${recs || achs ? `<div class="chips pg-chips">${recs}${achs}</div>` : ""}
      ${teams}
      <div class="pg-actions" data-tip="Siden lukker selv, når næste champ select starter">
        <button class="ghost-btn" data-champ="${cid}">Se ${esc(name)}</button><button class="ghost-btn" data-match="${m.id}">Se hele kampen</button><button class="ghost-btn primary" id="pg-close">Til dashboard</button></div>`;
  }
  return `<div class="hero match-hero pg-hero"><div class="art" style="background-image:url('${splash(cid, skin)}')"></div>
    ${m ? `<div class="pg-items">${itemsHTML(m.items || [])}<small>lvl ${m.lvl || "–"} · ${fmt(m.gold || 0)} guld</small></div>` : ""}
    <div class="hero-info"><img src="${icon(cid)}" alt="" data-champ="${cid}">
      <div><h2 class="${m ? (m.win ? "res-win" : "res-loss") : ""}">${m ? (m.win ? "Sejr" : "Tab") : "Kampen er slut"}</h2>
        <div class="sub">${esc(name)}${m ? ` · ${esc((d.modes || {})[m.mode] || m.mode)} · ${dur(m.dur)}` : ""}</div></div></div></div>
    ${body}`;
}
