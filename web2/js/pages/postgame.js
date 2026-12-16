// Efter kampen: appens karakter (dine tal mod dit eget snit), mastery-bjælken der tæller
// op (og blinker ved level up), slåede rekorder, nye achievements og hvem der bar kampen.

let pgData = null, pgFor = null;

async function renderPostgame(fresh) {
  const pg = S.postgame;
  const key = `${pg.gameId}:${pg.ready}:${(pg.achievements || []).length}:${LANG}`;
  if (!fresh && key === liveKey) return;
  liveKey = key;
  if (!pgData || pgFor !== key) {
    if (fresh || !pgData) drawPostgame(pg, null, true);
    try { pgData = await getJSON("/api/postgame"); pgFor = key; } catch { liveKey = ""; retrySoon(); return; }
    if (liveKind() !== "postgame" || current !== "live") return;
  }
  drawPostgame(pg, pgData, true);
}

// ---- karakter for kampen: dine tal mod dit snit
//
// Skade og guld måles pr. minut, så en kort kamp ikke ligner en dårlig kamp.
// Hver ting er et forhold til snittet (1 = som altid). Dødsfald vendes om (færre er bedre).
// Den samlede score bliver til en karakter fra D til S+.
const PG_GRADES = [[1.5, "S+"], [1.35, "S"], [1.2, "A+"], [1.1, "A"], [1.0, "A-"], [.92, "B+"], [.85, "B"], [.75, "B-"], [.65, "C"], [0, "D"]];

// På Rift tæller minions og vision pr. minut også med, vægtet efter rollen: en support bedømmes
// på vision og slet ikke på minions.
const PG_WEIGHTS = { kda: .35, dmg: .3, gold: .15, deaths: .2 };
const PG_RIFT = { kda: .3, dmg: .25, gold: .1, deaths: .15, cs: .14, vision: .06 };
const PG_ROLE = { JUNGLE: { kda: .32, dmg: .22, gold: .1, deaths: .15, cs: .11, vision: .1 }, UTILITY: { kda: .35, dmg: .13, gold: .07, deaths: .17, cs: 0, vision: .28 } };

function pgGrade(m, ref) {
  const kda = kdaOf(m), refKda = ref.kda || 1;
  // Snittet pr. minut er al skade delt med al spilletid (ikke et snit af kampenes egne tal)
  const mins = (m.dur || ref.avgDur || 60) / 60, refMins = (ref.avgDur || m.dur || 60) / 60;
  const dmg = m.dmg / mins, refDmg = (ref.avgDmg || 0) / refMins, gold = (m.gold || 0) / mins, refGold = (ref.avgGold || m.gold || 0) / refMins;
  const rift = m.cs != null && ref.avgCs != null, w = rift ? PG_ROLE[m.pos] || PG_RIFT : PG_WEIGHTS;
  const rows = [
    { key: "KDA", val: `${m.k} / ${m.d} / ${m.a}`, ratio: kda / refKda, cap: 2.5, w: w.kda },
    { key: T("Skade/min", "Damage/min"), val: fmt(dmg), ratio: dmg / (refDmg || 1), cap: 2, w: w.dmg },
    { key: T("Guld/min", "Gold/min"), val: fmt(gold), ratio: gold / (refGold || 1), cap: 2, w: w.gold },
    { key: T("Dødsfald", "Deaths"), val: m.d, ratio: ((ref.avgD || 0) + 1) / (m.d + 1), cap: 2, w: w.deaths, fewer: true },
  ];
  if (rift) {
    const add = (key, v, avg, weight) => { if (weight && avg > 0) rows.push({ key, val: dec(v / mins, 1), ratio: v / mins / (avg / refMins), cap: 2, w: weight }); };
    add("Minions/min", m.cs, ref.avgCs, w.cs);
    add("Vision/min", m.vision || 0, ref.avgVision, w.vision);
  }
  const score = rows.reduce((a, r) => a + Math.min(r.ratio, r.cap) * r.w, 0);
  const letter = PG_GRADES.find(([min]) => score >= min)[1];
  const sorted = [...rows].sort((a, b) => b.ratio - a.ratio);
  return { rows, score, letter, best: sorted[0], worst: sorted[sorted.length - 1] };
}

function pgPct(r) {
  const p = Math.round((r.ratio - 1) * 100);
  return `${p >= 0 ? "+" : "−"}${Math.abs(p)} %`;
}

function pgGradeHTML(m, d, name) {
  const ref = d.average || d.averageAll;
  if (!ref) return "";
  const g = pgGrade(m, ref);
  const scope = d.average ? T(`dit snit i ${games(ref.games)} med ${name}`, `your average in ${games(ref.games)} with ${name}`)
    : T(`dit snit i alle dine ${ref.games} ${isRift() ? "Rift" : "ARAM"}-kampe`, `your average in all your ${ref.games} ${isRift() ? "Rift" : "ARAM"} games`);
  const line = (r, good) => `<span class="${good ? "good" : "bad"}">${good ? "▲" : "▼"}${g.rows.length > 4 ? "" : good ? T(" Stærkest:", " Strongest:") : T(" Svagest:", " Weakest:")} <b>${r.key}</b> ${pgPct(r)}</span>`;
  return `<section class="card s6 rv pg-grade">
    <div class="pg-emblem" data-tip="${esc(T(`Appens egen karakter: dine tal i denne kamp mod ${scope}. Riots karakter står ved mastery-pointene.`, `The app's own grade: your numbers in this game vs. ${scope}. Riot's grade is shown with the mastery points.`))}">
      ${ringHTML(Math.min(1, g.score / 1.6), 106, 6, "", `<b class="grade-l big">${g.letter}</b><small>${T("mod snit", "vs. average")}</small>`)}</div>
    <div class="pg-grade-body">
      <div class="pg-verdicts">${g.best.ratio > 1.02 ? line(g.best, true) : ""}${g.worst.ratio < .98 ? line(g.worst, false) : ""}
        ${g.best.ratio <= 1.02 && g.worst.ratio >= .98 ? `<span>${T("Lige på dit snit hele vejen rundt", "Right on your average all the way round")}</span>` : ""}</div>
      <div class="pg-rows${g.rows.length > 4 ? " many" : ""}">${g.rows.map(r => `<div class="pg-sr" data-tip="${r.fewer ? T("Færre dødsfald end dit snit giver grøn", "Fewer deaths than your average is green") : T("Stregen er dit snit", "The line is your average")}">
        <span>${r.key}</span><b>${r.val}</b>
        <div class="pg-track"><i class="${r.ratio >= 1 ? "up" : "down"}" data-w="${(Math.min(r.ratio / 2, 1) * 100).toFixed(1)}"></i><em></em></div>
        <span class="d ${r.ratio >= 1 ? "good" : "bad"}">${pgPct(r)}</span></div>`).join("")}</div>
    </div>
  </section>`;
}

// ---- mastery: baren tæller op fra før kampen til efter (og blinker ved level up)
const levelCost = l => (l <= 0 ? 0 : ({ 1: 600, 2: 1200, 3: 2400, 4: 2400 })[l] || (l < 10 ? 3000 : 11000));

function pgMasteryHTML(mu, cid) {
  if (!mu) return `<section class="card s6 rv pg-mastery off"><div class="card-h"><h3>Mastery</h3></div><p class="muted">${T("Mastery-point for kampen er utilgængelige (appen var ikke åben, da kampen sluttede).", "Mastery points for the game are unavailable (the app was not open when the game ended).")}</p></section>`;
  const c = champ(cid) || {};
  const next = mu.until > 0 && mu.gained > 0 ? Math.ceil(mu.until / mu.gained) : null;
  const marks = c.marks || (mu.until <= 0 && mu.level >= 4 ? 1 : 0);
  return `<section class="card s6 rv pg-mastery" id="pg-mastery">
    <div class="pgm-flash"></div><div class="pgm-tag">Level up!</div>
    <img src="${crestImg(mu.levelBefore || mu.level)}" alt="" id="pgm-crest">
    <div class="pgm-body">
      <span class="kicker">Mastery</span>
      <div class="pgm-top"><b class="num" id="pgm-pts">+${fmt(mu.gained)} ${T("point", "points")}</b>${mu.grade ? `<span class="grade" data-tip="${T("Riots karakter for kampen", "Riot's grade for the game")}">${esc(mu.grade)}</span>` : ""}</div>
      <div class="pgm-bar"><i class="before" id="pgm-before"></i><i class="gain" id="pgm-gain"></i></div>
      <div class="pgm-line"><span id="pgm-lvl">Level ${mu.level}</span><span id="pgm-left">${mu.until > 0 ? `${fmt(mu.until)} ${T("point til level", "points to level")} ${mu.level + 1}` : ""}</span></div>
      ${next || marks ? `<div class="chips">${next ? `<span class="chip" data-tip="${T("Regnet ud fra de point, du fik i denne kamp", "Calculated from the points you got in this game")}">${T("Ca.", "About")} <b>${T(`${next} ${next === 1 ? "kamp" : "kampe"}`, `${next} ${next === 1 ? "game" : "games"}`)}</b> ${T("mere til level", "more to level")} ${mu.level + 1}</span>` : ""}${marks ? `<span class="chip hexc">${T("Kræver også et S- eller bedre", "Also needs an S- or better")}</span>` : ""}</div>` : ""}
    </div>
  </section>`;
}

function pgAnimate(d) {
  const mu = d && d.mastery, card = $("#pg-mastery");
  if (!mu || !card) return;
  const after = mu.level, before = mu.levelBefore || mu.level, up = after > before;
  const sinceAfter = Math.max(0, levelCost(after) - Math.max(mu.until, 0));
  const sinceBefore = up ? Math.max(0, levelCost(before) - (mu.gained - sinceAfter)) : Math.max(0, sinceAfter - mu.gained);
  const gain = $("#pgm-gain"), bef = $("#pgm-before"), pts = $("#pgm-pts"), lvl = $("#pgm-lvl"), left = $("#pgm-left");
  const pctOf = (since, l) => `${Math.min(100, since / Math.max(levelCost(l), 1) * 100)}%`;
  bef.style.width = gain.style.width = pctOf(sinceBefore, before);
  lvl.textContent = `Level ${before}`;
  const t0 = performance.now() + 650, ms = 1900;
  let flashed = false;
  const step = now => {
    if (!card.isConnected) return;
    const k = clamp((now - t0) / ms), e = 1 - Math.pow(1 - k, 3), g = mu.gained * e;
    pts.textContent = `+${fmt(g)} ${T("point", "points")}`;
    let since = sinceBefore + g, level = before;
    if (up && since >= levelCost(before)) {
      since = since - levelCost(before); level = after;
      if (!flashed) {
        flashed = true; card.classList.add("lvlup"); bef.style.width = "0%";
        $("#pgm-crest").src = crestImg(after);
      }
    }
    gain.style.width = pctOf(since, level);
    lvl.textContent = `Level ${level}`;
    const rest = levelCost(level) - since;
    if (left && rest > 0) left.textContent = `${fmt(rest)} ${T("point til level", "points to level")} ${level + 1}`;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function drawPostgame(pg, d, animate) {
  const m = d && d.match;
  const cid = (m && m.champ) || pg.champ;
  const name = champName(cid);
  const skin = (m && m.skin) || pg.skin || favSkin(cid);
  let body;
  if (!m) {
    body = `<section class="card rv empty"><div class="spinner"></div>
      <h3>${T("Henter kampen fra klienten", "Fetching the game from the client")}</h3><p>${T("League lægger kampen i match history lidt efter, den er slut. Det tager normalt under et minut.", "League puts the game in the match history a little after it ends. It usually takes less than a minute.")}</p></section>`;
  } else {
    const recLabel = { kills: T("flest kills", "most kills"), assists: T("flest assists", "most assists"), dmg: T("mest skade", "most damage"), kda: T("bedste KDA", "best KDA"), cs: T("flest minions", "most minions"), vision: T("bedste vision score", "best vision score") };
    const recs = (d.records || []).map(r => `<span class="chip pg-rec">★ ${T("Ny rekord", "New record")}: ${recLabel[r.key]} ${r.scope === "samlet" ? (isRift() ? T("på Rift", "on the Rift") : T("i ARAM", "in ARAM")) : T(`med ${esc(name)}`, `with ${esc(name)}`)}
      <b>${r.key === "kda" ? dec(r.value, 2) : fmt(r.value)}</b><small class="muted">${T("før", "was")} ${r.key === "kda" ? dec(r.old, 2) : fmt(r.old)}</small></span>`).join("");
    const achs = (pg.achievements || []).map(a => `<span class="chip pg-ach t${Math.min(a.level, 6)}" data-tip="${TIERS()[Math.min(a.level, 6) - 1]}">${medal(a)}<b>${esc(T(a.name, a.nameEn || a.name))}</b><small class="muted">Level ${a.level}</small></span>`).join("");
    const hasTeams = d.full && d.full.players && d.full.players.length;
    body = `
      <div class="grid12">${pgGradeHTML(m, d, name)}${pgMasteryHTML(d.mastery, cid)}</div>
      ${recs || achs ? `<div class="chips pg-chips rv">${recs}${achs}</div>` : ""}
      ${hasTeams ? teamsCard(d.full.players, T("Hvem bar kampen", "Who carried the game"), { items: false }) : ""}
      <div class="pg-actions rv" data-tip="${T("Siden lukker selv, når næste champ select starter", "The page closes by itself when the next champ select starts")}">
        <button class="btn" id="pg-champ">${T("Se", "See")} ${esc(name)}</button><button class="btn" id="pg-match">${T("Se hele kampen", "See the whole game")}</button><button class="btn primary" id="pg-close">${T("Til overblikket", "To the overview")}</button></div>`;
  }
  paint(`<section class="card flat rv match-hero pg-hero ${m ? (m.win ? "win" : "loss") : ""}">
      <div class="hero-art parallax" data-depth="22" style="background-image:url('${art("full", cid, skin)}')"></div><div class="hero-shade"></div>
      <div class="mh-in">
        <div class="mh-left"><div class="av" data-champ="${cid}"><img src="${icon(cid)}" alt=""></div>
          <div><h1 class="${m ? (m.win ? "res-win" : "res-loss") : ""}">${m ? (m.win ? T("Sejr", "Victory") : T("Tab", "Defeat")) : T("Kampen er slut", "The game is over")}</h1>
            <div class="mh-sub">${esc(name)}${m ? ` · ${esc(modeName(m.mode))} · ${dur(m.dur)}` : ""}</div>
            ${d && d.full && d.full.me ? `<div class="chips" style="margin-top:8px">${awardTag(d.full.me.award, "big")}<span class="chip">Score <b>${dec(d.full.me.score, 0)}</b> · ${T(`nr. ${d.full.me.rank} på holdet`, `#${d.full.me.rank} on the team`)}${d.full.me.place ? ` · ${T(`nr. ${d.full.me.place} af ${d.full.me.players}`, `#${d.full.me.place} of ${d.full.me.players}`)}` : ""}</span></div>` : ""}</div></div>
        ${m ? `<div class="pg-line${m.cs != null ? " tight" : ""}"><div class="hs"><span class="kicker">KDA</span><b class="num">${m.k}<i>/</i>${m.d}<i>/</i>${m.a}</b></div>
          <div class="hs"><span class="kicker">${T("Skade", "Damage")}</span><b class="num">${fmt(m.dmg)}</b></div>
          ${m.cs != null ? `<div class="hs"><span class="kicker">Minions</span><b class="num">${m.cs}</b></div>` : ""}
          <div class="hs"><span class="kicker">Build · lvl ${m.lvl || "–"}</span>${itemsHTML(m.items || [])}</div></div>` : ""}
      </div>
    </section>${body}`, animate);
  if (!m) return;
  $("#pg-close").addEventListener("click", () => { save("postgame", { dismissed: pg.gameId }); setTab("dashboard"); });
  $("#pg-champ").addEventListener("click", () => openChamp(cid));
  $("#pg-match").addEventListener("click", () => openMatch(m.id));
  if (d.full && d.full.players && d.full.players.length) bindTeams(d.full.players, { items: false });
  pgAnimate(d);
}
