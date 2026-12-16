// Live-fanen: champ select (holdanalyse, tættest på næste mastery-level, anbefalinger,
// sammenligning og kortene) og kamp-skærmen med live-tal. Efter kampen ligger i postgame.js.

let liveKey = "";

PAGES.live = {
  title: () => ({ select: "Champ select", ingame: T("I kamp", "In game"), postgame: T("Efter kampen", "Post-game") }[liveKind()] || "Live"),
  render(fresh) {
    const kind = liveKind();
    setHeader(PAGES.live.title(), "");
    if (kind === "ingame") return renderInGame(fresh);
    if (kind === "postgame") return renderPostgame(fresh);
    return S.draft ? renderDraft(fresh) : renderSelect(fresh);
  },
};

// ---------------------------------------------------------------- champ select

const SECTION_NAMES = () => ({ "Vælg mellem": T("Vælg mellem", "Choose between"), "Din champion": T("Din champion", "Your champion"),
  "Bænken": T("Bænken", "The bench"), "Holdkammerater (kan byttes)": T("Holdkammerater (kan byttes)", "Teammates (can be swapped)") });
const BADGES = () => ({
  "Mastery Priority": [T("Tættest på næste level", "Closest to next level"), T("Færrest point til næste mastery-level", "Fewest points to the next mastery level")],
  "Best Win Rate": [T("Bedste winrate", "Best win rate"), T("Højeste personlige winrate (mindst 3 kampe)", "Highest personal win rate (at least 3 games)")],
  "Most Played": [T("Mest spillet", "Most played"), T("Den du har spillet flest ARAM-kampe med", "The one you have played the most ARAM games with")],
});

function renderSelect(fresh) {
  const key = JSON.stringify([S.sections, S.target, S.champSelect, LANG, ui.compare,
    S.sections.flatMap(([, ids]) => ids.map(id => champ(id) && [champ(id).level, favSkin(id)]))]);
  if (!fresh && key === liveKey) return;
  const first = fresh || !$("#cs-root");
  liveKey = key;
  const cs = S.champSelect || {}, cands = cs.candidates || {};
  const names = BADGES();
  const badgesFor = id => ((cands[id] || {}).badges || []).map(b => names[b][0]);
  const built = /random build/.test(S.status || "");
  // To kolonner: analysen til venstre, kortene til højre. Kortenes højde regnes ud, så
  // hele champ select kan ses uden at rulle (fitSelect). "Sammenlign" bytter kortene ud med tabellen.
  const cards = S.sections.filter(([, ids]) => ids.length).map(([title, ids]) => {
    const ordered = [...ids].sort((a, b) => ((champ(a).level >= S.target) - (champ(b).level >= S.target)) || (champ(a).level - champ(b).level));
    return `<div class="sec rv">${esc(SECTION_NAMES()[title] || title)}<small>${ids.length}</small></div>
      <div class="cgrid sm wave-zone${first ? " anim" : ""}">${ordered.map((id, i) => champCard(id, i, { badges: badgesFor(id) })).join("")}</div>`;
  }).join("");
  const html = `<div id="cs-root" class="cs-layout">
    <div class="cs-side stack">${teamHTML(cs.team, cs.mine)}${priorityHTML(cands)}${recsHTML(cands, built)}</div>
    <div class="cs-main stack">${ui.compare ? compareHTML(cands) : cards}</div></div>`;
  if (first) paint(html, true); else morph($(".page", view), html);
  const btn = $("#compare-btn");
  if (btn) btn.onclick = () => { ui.compare = !ui.compare; save("ui", ui); liveKey = ""; renderSelect(false); };
  fitSelect();
}

// Sætter kortenes højde, så alle rækker (valg, bænk, holdkammerater) lige præcis fylder
// vinduets højde. I det smalle layout (én kolonne) bruges den normale kortform i stedet.
const CS_COLS = 6;
function fitSelect() {
  const main = $(".cs-main");
  if (!main) return;
  const grids = $$(".cgrid", main);
  if (!grids.length || innerWidth <= 1040) { main.style.removeProperty("--ch"); return; }
  let rows = 0, gaps = 0, gridsHeight = 0;
  grids.forEach(g => { const r = Math.ceil(g.children.length / CS_COLS); rows += r; gaps += (r - 1) * 10; gridsHeight += g.offsetHeight; });
  const fixed = main.offsetHeight - gridsHeight;            // overskrifter og luft imellem
  const avail = view.clientHeight - 32;                     // visningens egen luft foroven og forneden
  main.style.setProperty("--ch", `${clamp(Math.floor((avail - fixed - gaps) / rows), 84, 210)}px`);
}
addEventListener("resize", fitSelect);

const level3 = v => (v >= .67 ? T("Høj", "High") : v >= .4 ? T("Middel", "Medium") : T("Lav", "Low"));

function adviceText(t) {
  const words = {
    frontline: T("mangler frontline", "lacks a frontline"),
    allAd: T("har næsten kun AD-skade (fjenden kan nøjes med armor)", "has almost only AD damage (the enemy can just build armor)"),
    allAp: T("har næsten kun AP-skade (fjenden kan nøjes med magic resist)", "has almost only AP damage (the enemy can just build magic resist)"),
    engage: T("har lidt engage og crowd control", "has little engage and crowd control"),
    utility: T("har lidt utility og heal/skjold", "has little utility and healing/shields"),
  };
  const list = (t.flags || []).map(f => words[f]).filter(Boolean);
  let text = !list.length ? T("Jeres hold ser balanceret ud.", "Your team looks balanced.")
    : T("Jeres hold ", "Your team ") + (list.length > 1 ? list.slice(0, -1).join(", ") + T(" og ", " and ") + list[list.length - 1] : list[0]) + ".";
  if (t.count < 5) text += T(` (Bygger på ${t.count} af 5 champions.)`, ` (Based on ${t.count} of 5 champions.)`);
  return text;
}

function teamHTML(t, mine) {
  if (!t) return "";
  const mates = (S.sections.find(([title]) => title.startsWith("Holdkammerater")) || [0, []])[1];
  const avs = [mine, ...mates.filter(id => id !== mine)].filter(id => id && champ(id));
  const meter = (label, v, extra = "") => `<div class="meter"><div class="meter-top"><span>${label}</span><b>${extra || level3(v)}</b></div>
    <div class="bar ${v < .4 ? "todo" : ""}"><i data-w="${Math.round(v * 100)}"></i></div></div>`;
  return `<section class="card s5 rv team-card">
    <div class="card-h"><h3>${T("Holdet", "The team")}</h3><span class="hint" data-tip="${T("Bygger på klientens egne champion-data (roller, AD/AP og spillestil). Det er en tommelfingerregel, ikke en sandhed.", "Built on the client's own champion data (roles, AD/AP and playstyle). It is a rule of thumb, not the truth.")}"><span class="info">i</span> ${T("vejledende", "indicative")}</span></div>
    <p class="advice ${(t.flags || []).length ? "warn" : "ok"}">${esc(adviceText(t))}</p>
    <div class="split" data-tip="${T("Fordeling af holdets skade", "The team's damage split")}: AD ${Math.round(t.ad * 100)}% · AP ${Math.round(t.ap * 100)}%">
      <i class="ad" style="width:${t.ad * 100}%"><span>AD ${Math.round(t.ad * 100)}%</span></i>
      <i class="ap" style="width:${t.ap * 100}%"><span>AP ${Math.round(t.ap * 100)}%</span></i>
    </div>
    <div class="meters">
      ${meter("Frontline", t.tank, `${t.frontline} ${t.frontline === 1 ? "tank" : "tanks"}`)}
      ${meter("Engage", t.engage)}
      ${meter("Utility", t.utility)}
      ${meter(T("Skade", "Damage"), t.damage ?? .5)}
    </div>
    <div class="team-avs">${avs.map((id, i) => `<div class="av${i === 0 && id === mine ? " me" : ""}" data-champ="${id}" data-ctip="${id}"><img src="${icon(id)}" alt=""></div>`).join("")}</div>
  </section>`;
}

// Den champion, du kan ende med, der er tættest på sit næste mastery-level (færrest point
// tilbage). Level 0 tæller ikke med - én kamp giver level 1.
function priorityHTML(cands) {
  const ids = Object.keys(cands).filter(id => cands[id].eligible && cands[id].level >= 1 && champ(id));
  if (!ids.length) return "";
  ids.sort((a, b) => (cands[a].pointsLeft - cands[b].pointsLeft) || ((cands[b].winrate || 0) - (cands[a].winrate || 0)));
  const row = (id, i) => {
    const c = cands[id], lv = champ(id).level;
    const wr = c.games ? T(`${pct(c.winrate)} winrate i ${games(c.games)}`, `${pct(c.winrate)} win rate in ${games(c.games)}`) : T("Ikke spillet i ARAM endnu", "Not played in ARAM yet");
    const left = c.pointsLeft > 0 ? `${fmt(c.pointsLeft)} ${T("point tilbage", "points left")}` : T("Nok point", "Enough points");
    return `<div class="mp-row spot${i === 0 ? " top" : ""}" data-champ="${id}">
      <div class="mp-art" style="background-image:url('${splash(id, favSkin(id))}')"></div>
      <div class="av"><img src="${icon(id)}" alt=""></div>
      <div class="mp-body">
        <div class="mp-line"><b>${esc(champName(id))}</b>${i === 0 ? `<span class="tag gold">${T("Bedste bud", "Best bet")}</span>` : ""}<span class="mp-lv">Level ${lv} → ${lv + 1}</span></div>
        <div class="bar"><i data-w="${Math.max(2, Math.round(c.progress * 100))}"></i></div>
        <div class="mp-line small"><span class="gold">${left}</span>${c.marks ? `<span class="hexc" data-tip="${T("Næste level kræver også S- eller bedre i en kamp", "The next level also needs S- or better in a game")}">+ ${c.marks === 1 ? T("1 mastery-mærke", "1 mastery mark") : T(`${c.marks} mastery-mærker`, `${c.marks} mastery marks`)}</span>` : ""}<span class="muted">${wr}</span></div>
      </div></div>`;
  };
  return `<section class="card s7 rv mastery-prio">
    <div class="card-h"><h3>${T("Tættest på næste mastery-level", "Closest to the next mastery level")}</h3><span class="hint" data-tip="${T("Kun champions du kan ende med: dem du har fået, og bænk eller holdkammerater du selv ejer.", "Only champions you can end up with: the ones you were given, and bench or teammates you own yourself.")}"><span class="info">i</span> ${T("kan vælges", "selectable")}</span></div>
    <div class="mp-list">${ids.slice(0, 3).map(row).join("")}</div>
  </section>`;
}

function recsHTML(cands, built) {
  const chips = [], names = BADGES();
  for (const badge of ["Best Win Rate", "Most Played"]) {
    const id = Object.keys(cands).find(c => cands[c].badges.includes(badge));
    if (id && champ(id)) chips.push(`<span class="chip" data-champ="${id}" data-tip="${esc(names[badge][1])}">
      <img src="${icon(id)}" alt=""><span class="muted">${names[badge][0]}</span><b>${esc(champName(id))}</b></span>`);
  }
  if (built) chips.push(`<span class="chip">🎲 ${/sendt/.test(S.status) ? T("Random build sendt til shoppen", "Random build sent to the shop") : T("Random build klar", "Random build ready")}</span>`);
  if (!chips.length && !Object.keys(cands).length) return "";
  return `<div class="recs-row rv">
    <div class="chips">${chips.join("") || `<span class="hint">${T("Ingen anbefalinger endnu – spil nogle kampe, så bruger appen dine egne tal.", "No recommendations yet – play some games and the app uses your own numbers.")}</span>`}</div>
    <button class="btn${ui.compare ? " on" : ""}" id="compare-btn">${ui.compare ? T("Skjul sammenligning", "Hide comparison") : T("Sammenlign", "Compare")}</button>
  </div>`;
}

function compareHTML(cands) {
  const ids = Object.keys(cands).filter(id => champ(id));
  if (!ids.length) return "";
  ids.sort((a, b) => (cands[b].games - cands[a].games) || (champ(b).level - champ(a).level));
  const best = key => Math.max(...ids.map(id => cands[id][key] ?? -1));
  const bw = best("winrate"), bk = best("kda"), bg = best("games"), bd = best("avgDmg"), bl = Math.max(...ids.map(id => champ(id).level));
  const cell = (v, isBest, text) => `<td class="${isBest && v != null && v > 0 ? "top" : ""}">${text}</td>`;
  return `<section class="card rv compare"><table>
    <thead><tr><th>Champion</th><th>Winrate</th><th>KDA</th><th>${T("Kampe", "Games")}</th><th>${T("Gns. skade", "Avg. damage")}</th><th>Mastery</th></tr></thead>
    <tbody>${ids.map(id => { const c = cands[id]; return `<tr data-champ="${id}">
      <td class="who"><div class="av"><img src="${icon(id)}" alt=""></div>${esc(champName(id))}</td>
      ${cell(c.winrate, c.winrate === bw && c.games >= 3, c.games ? pct(c.winrate) : "–")}
      ${cell(c.kda, c.kda === bk, c.games ? dec(c.kda, 2) : "–")}
      ${cell(c.games, c.games === bg, c.games)}
      ${cell(c.avgDmg, c.avgDmg === bd, c.games ? fmt(c.avgDmg) : "–")}
      ${cell(champ(id).level, champ(id).level === bl, `${champ(id).level}${c.toTarget ? ` <small>(−${c.toTarget})</small>` : " ✓"}`)}
    </tr>`; }).join("")}</tbody></table>
    <p class="hint">${T("Dine egne tal fra gemte ARAM-kampe. Winrate fremhæves først fra 3 kampe. Klik på en række for at åbne championen.", "Your own numbers from saved ARAM games. Win rate is only highlighted from 3 games. Click a row to open the champion.")}</p>
  </section>`;
}

// ---------------------------------------------------------------- i kamp
//
// Live-tal fra Riots Live Client Data API: kamp-ur, din K/D/A, tovtrækker-baren,
// rekord-jagt, scoreboard, kill-feed og dit random build (med flueben ved købte items).

let liveCtx = { champ: null, records: null, recordsAll: null, ach: null };

function myLivePlayer() { return S && S.live && S.live.players ? S.live.players.find(p => p.me) : null; }
function myLiveChamp() {
  const me = myLivePlayer();
  return (me && me.champ) || (S.build && S.build.champ_id) || null;
}

async function loadLiveContext(cid) {
  liveCtx = { champ: cid, records: null, recordsAll: null, ach: null };
  try {
    const [c, d, a] = await Promise.all([getJSON(`/api/champ/${cid}`), loadDash(), loadAch()]);
    if (liveCtx.champ !== cid) return;
    liveCtx.records = c.records; liveCtx.recordsAll = d.records; liveCtx.ach = a; liveCtx.summary = c.summary;
    liveKey = "";
    if (liveKind() === "ingame" && current === "live") renderInGame(false);
  } catch {}
}

const clock = s => `${Math.floor(s / 60)}:${p2(Math.floor(s % 60))}`;

// Kamp-uret: spillets tid kommer kun med hver opdatering (ca. hvert 1,5 sekund), så uret
// tæller selv videre imellem dem. Det rettes kun ind, hvis det er kommet mere end 2 sekunder
// fra spillets tid, og det står stille, hvis spillets tid ikke flytter sig (pause, kampen slut).
const igClock = { base: 0, at: 0, last: null, changed: 0, on: false };
function syncClock(L) {
  const now = performance.now();
  if (!L) { igClock.on = false; const el = $("#ig-clock-t"); if (el) setClockText(el, "–:––"); return; }
  if (L.time !== igClock.last) { igClock.last = L.time; igClock.changed = now; }
  const shown = igClock.base + (now - igClock.at) / 1000;
  if (!igClock.on || Math.abs(shown - L.time) > 2) { igClock.base = L.time; igClock.at = now; }
  igClock.on = true;
  tickClock();
}
function tickClock() {
  const el = $("#ig-clock-t");
  if (!el || !igClock.on) return;
  const now = performance.now();
  const frozen = now - igClock.changed > 4000;
  const t = frozen ? igClock.last : igClock.base + (now - igClock.at) / 1000;
  if (frozen) { igClock.base = igClock.last; igClock.at = now; }
  setClockText(el, clock(Math.max(0, t)));
}
// Hvert tegn i sin egen faste plads, så uret ikke ændrer bredde, når cifrene skifter
function setClockText(el, text) {
  if (el.dataset.t === text) return;
  el.dataset.t = text;
  el.classList.toggle("long", text.length > 5);      // over 100 minutter: mindre cifre, så banneret ikke knækker
  el.innerHTML = [...text].map(ch => `<i${ch === ":" ? ' class="c"' : ""}>${ch}</i>`).join("");
}
setInterval(tickClock, 200);

// Kill-feedet tegnes om ved hver opdatering - kun de hændelser, der er nye siden sidst,
// glider ind. Resten bliver stående stille.
let kfSeen = null;

// Banneret tegnes kun én gang pr. kamp (ellers starter dets animation forfra hvert sekund).
// Derefter opdateres kun uret, dine tal og felterne under banneret.
let igFor = null;

function renderInGame(fresh) {
  const L = S.live, me = myLivePlayer(), cid = myLiveChamp();
  if (cid && liveCtx.champ !== cid) loadLiveContext(cid);
  const heroKey = `${cid}:${S.currentSkin || ""}:${LANG}`;
  if (fresh || igFor !== heroKey || !$("#ig-hero")) {
    igFor = heroKey;
    paint(`${cid ? ingameHero(cid) : ""}${tugHTML()}<div id="ig-body" class="stack"></div>`, true);
    liveKey = "";
    kfSeen = null;
    tugMount();
  }
  tugUpdate(L, me);
  // Uret og dine tal: kun tekst, ingen ny tegning
  if ($("#ig-clock-t")) {
    syncClock(L);
    $("#ig-mode").textContent = (L ? L.kind === "sr" : isRift()) ? "Summoner's Rift" : L && L.mode === "KIWI" ? "ARAM: Mayhem" : "ARAM";
    morph($("#ig-me"), me ? `
      <div><small>KDA</small><b>${me.k}<i>/</i>${me.d}<i>/</i>${me.a}</b></div>
      <div><small>Level</small><b>${me.level}</b></div>
      <div data-tip="${CS_TIP()}"><small>CS</small><b>${csText(me.cs)}</b></div>
      <div><small>${T("Guld", "Gold")}</small><b>${fmt(L.gold)}</b></div>` : "");
    $("#ig-me").hidden = !me;
  }
  const key = JSON.stringify([L && { ...L, time: 0, gold: 0 }, S.build, liveCtx.records != null, LANG, S.paused]);
  if (key === liveKey) return;
  liveKey = key;
  const body = $("#ig-body"), first = !body.childElementCount;
  const draw = html => { if (first) { body.innerHTML = html; hydrate(body, true); } else morph(body, html); };
  if (!L && S.paused) {
    // Pause under kampen: appen spørger slet ikke spillet, og der er intet, der bevæger sig
    draw(`<section class="card empty"><h3>${T("Pause under kampen", "Paused during the game")}</h3><p>${T("Appen henter ingen live-tal, mens kampen kører, så den ikke bruger kræfter. Kampen dukker op her, når den er slut. Kan slås fra under Indstillinger.", "The app fetches no live numbers while the game is running, so it uses no power. The game shows up here when it is over. Can be turned off in Settings.")}</p></section>
      ${huntBuildHTML(null)}`);
    return;
  }
  if (!L) {
    // Loading screen: spillet svarer endnu ikke på live-API'et
    draw(`<section class="card rv empty"><div class="spinner"></div><h3>Loading screen</h3><p>${T("Live-tallene dukker op, så snart kampen er i gang.", "The live numbers show up as soon as the game is running.")}</p></section>
      ${huntBuildHTML(null)}`);
    return;
  }
  const mine = L.players.filter(p => me && p.team === me.team), theirs = L.players.filter(p => !me || p.team !== me.team);
  draw(`${objectivesHTML(L, me ? me.team : "ORDER")}<div class="grid12 ig-grid">
      <div class="s4 stack">${huntBuildHTML(me)}${S.build ? "" : liveMasteryHTML()}</div>
      <div class="s8 stack"><div class="sb">${teamBoard(T("Dit hold", "Your team"), mine, true)}${teamBoard(T("Modstandere", "Opponents"), theirs, false)}</div>${killFeedHTML(L.events)}</div>
    </div>`);
}

function ingameHero(cid) {
  const c = champ(cid) || { name: champName(cid), level: 0, points: 0, until: 0 };
  return `<section class="card flat rv ig-hero" id="ig-hero">
    <div class="hero-art parallax" data-depth="20" style="background-image:url('${art("full", cid, S.currentSkin || favSkin(cid))}')"></div><div class="hero-shade"></div>
    <div class="ig-in">
      <div class="ig-who"><div class="av"><img src="${icon(cid)}" alt=""></div>
        <div><h1 class="shine">${esc(c.name)}</h1>
          <div class="ig-sub">Mastery ${c.level}${c.until > 0 ? ` · ${fmt(c.until)} ${T("point til level", "points to level")} ${c.level + 1}` : ""}${markText(c)}</div></div></div>
      <div class="ig-me" id="ig-me" hidden></div>
      <div class="ig-clock"><span id="ig-clock-t">–:––</span><small id="ig-mode">ARAM</small></div>
    </div>
  </section>`;
}

// Championens mastery lige nu (vises, når der ikke er et random build, der skal have pladsen)
function liveMasteryHTML() {
  const cid = myLiveChamp(), c = champ(cid);
  if (!c) return "";
  const s = liveCtx.summary, st = champState(c);
  return `<section class="card rv ig-mastery click" data-champ="${cid}">
    ${c.level ? `<img src="${crestImg(c.level)}" alt="">` : ""}
    <div class="igm-body">
      <div class="igm-line"><b>Mastery ${c.level}${st.done ? " ✓" : ` → ${c.level + 1}`}</b><span>${c.until > 0 ? `${fmt(c.until)} ${T("point tilbage", "points left")}` : c.marks ? T("Kræver S-", "Needs S-") : ""}</span></div>
      <div class="bar ${st.done ? "win" : st.needsMark ? "hex" : ""}"><i data-w="${Math.max(2, Math.round((c.progress || 0) * 100))}"></i></div>
      <div class="igm-line"><span>${s && s.games ? `${games(s.games)} · ${pct(s.winrate)} winrate · KDA ${dec(s.kda, 2)}` : T("Første gemte kamp med championen", "First saved game with the champion")}</span>
        <span>${st.done ? "" : T(`${S.target - c.level} til målet`, `${S.target - c.level} to goal`)}</span></div>
    </div>
  </section>`;
}

// Rekord-jagt og dit random build deler ét kort.
function huntRows(me) {
  if (!me) return [];
  const rows = [];
  const r = liveCtx.records, ra = liveCtx.recordsAll, name = champName(myLiveChamp());
  const bar = (label, now, best, sub) => {
    const pctv = best ? Math.min(now / best, 1) : 0, beat = best != null && now > best;
    return `<div class="hunt${beat ? " beat" : ""}" data-tip="${esc(sub)}"><div class="hunt-top"><span>${label}</span>
      <b>${beat ? T("Ny rekord! ", "New record! ") : ""}${now}${best != null ? ` / ${best}` : ""}</b></div>
      <div class="bar ${beat ? "win" : ""}"><i style="width:${(beat ? 1 : pctv) * 100}%"></i></div></div>`;
  };
  const withChamp = T(`Din rekord med ${name}`, `Your record with ${name}`);
  if (r && r.mostKills) rows.push(bar("Kills", me.k, r.mostKills.value, withChamp));
  else if (ra && ra.mostKills) rows.push(bar("Kills", me.k, ra.mostKills.value, isRift() ? T("Din rekord på Rift", "Your record on the Rift") : T("Din rekord i ARAM", "Your record in ARAM")));
  if (r && r.mostAssists) rows.push(bar("Assists", me.a, r.mostAssists.value, withChamp));
  // Achievements der kan nås i denne kamp (målt i én kamp)
  const live = { kill_frenzy: me.k, assist_frenzy: me.a };
  for (const a of (liveCtx.ach || [])) {
    if (!(a.id in live) || a.next == null) continue;
    rows.push(bar(`${esc(T(a.name, a.nameEn))} · ${TIERS()[a.level] || ""}`, live[a.id], a.next, T(a.description, a.descriptionEn)));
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
      <div class="card-h"><h3>Random build</h3><span class="hint">${me ? T(`${got} / ${b.items.length} købt`, `${got} / ${b.items.length} bought`) : b.mode === "champ" ? T("passer til championen", "fits the champion") : T("total tilfældig", "totally random")}</span></div>
      <div class="ig-items">${b.items.map(([iid, name, gold]) => `
        <div class="ig-item${owned.has(+iid) ? " got" : ""}" data-tip="**${esc(name)}** · ${fmt(gold)} ${T("guld", "gold")}${owned.has(+iid) ? T(" · købt", " · bought") : ""}">
          <img src="${itemImg(iid)}" alt="">${owned.has(+iid) ? "<i>✓</i>" : ""}</div>`).join("")}</div>
    </div>`;
  }
  const hunt = rows.length ? `<div class="hb-hunt"><div class="card-h"><h3>${T("Rekord-jagt", "Record hunt")}</h3></div><div class="hunts">${rows.join("")}</div></div>` : "";
  return `<section class="card rv hunt-build">${build}${hunt}</section>`;
}

// Riots live-data sender kun minion-tallet i spring af 10 under kampen (0, 10, 20 ...),
// så "30+" betyder 30-39. Efter kampen er tallet præcist.
const CS_TIP = () => T("Riot sender kun minion-tallet i spring af 10 under kampen. Det præcise tal kommer efter kampen.", "Riot only sends the minion count in steps of 10 during the game. The exact number comes after the game.");
const csText = n => (n > 0 ? `${n}+` : `${n}`);

// Placeringen lige nu (1-10) og hvem der bærer hvert hold. Et skøn: se insights.live_ranked.
const LIVE_PLACE_TIP = () => T("Placering lige nu blandt alle 10. Samme score som MVP og SVP, men under kampen sender Riot kun kills, dødsfald og assists. Skade, heal, crowd control, frontlinje og tårne tæller først med bagefter, så den endelige placering kan ændre sig.",
  "Place right now among all 10. The same score as MVP and SVP, but during the game Riot only sends kills, deaths and assists. Damage, healing, crowd control, frontline and turrets only count afterwards, so the final place can change.");

function teamBoard(title, players, mine) {
  const k = players.reduce((s, p) => s + p.k, 0);
  const ranked = players.some(p => p.place);
  return `<section class="card rv sb-team ${mine ? "mine" : "enemy"}${ranked ? " ranked" : ""}">
    <div class="team-head"><b>${title}</b><span class="muted">${k} kills</span></div>
    ${players.map(p => `<div class="sb-row spot${p.me ? " me" : ""}${p.dead ? " dead" : ""}${p.carry ? " carry" : ""}" data-tip="${esc(p.name)}">
      ${ranked ? `<span class="pl-place p${p.place}" data-tip="${esc(LIVE_PLACE_TIP())}">${p.place || "–"}</span>` : ""}
      <div class="sb-icon"><div class="av"><img src="${icon(p.champ)}" alt=""></div><em>${p.level}</em>${p.dead ? `<span>${p.respawn}</span>` : ""}</div>
      <div class="sb-body">
        <div class="sb-line"><span class="sb-name">${posIcon(p.pos)}<b>${esc(champName(p.champ))}</b>${p.carry ? `<span class="carry-tag">Carry</span>` : ""}</span><span class="pl-kda">${p.k}/${p.d}/${p.a}</span></div>
        <div class="sb-line">${itemsHTML(p.items, 6)}<span class="sb-cs">${csText(p.cs)} cs</span></div>
      </div>
    </div>`).join("")}
  </section>`;
}

function killFeedHTML(events) {
  if (!events || !events.length) return "";
  const myTeam = (myLivePlayer() || {}).team || "ORDER";
  const line = e => {
    if (e.type === "Multikill") {
      const word = { 2: "Double kill", 3: "Triple kill", 4: "Quadra kill", 5: "Pentakill" }[e.streak] || "Multikill";
      return `<img src="${icon(e.killer)}" alt=""><b class="mk">${word}!</b>`;
    }
    if (e.type === "Ace") return `<b class="mk">Ace!</b>`;
    if (e.type === "FirstBlood") return `<img src="${icon(e.killer)}" alt=""><b class="mk">First Blood</b>`;
    if (e.type === "TurretKilled" || e.type === "InhibKilled") {
      const ours = e.team === myTeam;
      return `<b class="mk ${ours ? "kf-ours" : "kf-theirs"}">${e.type === "TurretKilled" ? T("Tårn faldet", "Tower down") : T("Inhibitor faldet", "Inhibitor down")}</b><span class="kf-arrow">${ours ? T("dit hold", "your team") : T("modstanderne", "the opponents")}</span>`;
    }
    if (OBJ_EVENT[e.type]) return `<img src="${icon(e.killer)}" alt=""><img class="kf-obj" src="${objIcon(OBJ_EVENT[e.type], e.dragon)}" alt=""><b class="mk">${(e.dragon && drakeName(e.dragon)) || OBJ_NAME()[OBJ_EVENT[e.type]]}</b>`;      // farven i kanten viser holdet
    return `<img src="${icon(e.killer)}" alt=""><span class="kf-arrow">${T("dræbte", "killed")}</span><img src="${icon(e.victim)}" alt="">`;
  };
  const recent = [...events].sort((a, b) => b.time - a.time).slice(0, 6);
  const first = kfSeen === null;
  if (first) kfSeen = new Set();
  const fresh = new Set(events.map(tugKey).filter(k => !kfSeen.has(k)));
  events.forEach(e => kfSeen.add(tugKey(e)));
  return `<section class="card rv feed">
    ${recent.map(e => `<div data-k="${esc(tugKey(e))}" class="kf ${e.team === myTeam ? "ours" : "theirs"}${!first && fresh.has(tugKey(e)) ? " new" : ""}"><span class="kf-t">${clock(e.time)}</span>${line(e)}</div>`).join("")}</section>`;
}
