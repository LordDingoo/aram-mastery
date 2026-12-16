// Kampe: alle gemte kampe (filtre + samlet linje for det, man har filtreret til), grupperet
// pr. dag - og kampvisningen med begge hold og "hvem bar kampen".

const hui = load("hist", { result: "all", mode: "all", q: "" });
let histShown = 40, histRows = [];

PAGES.history = {
  title: () => T("Kampe", "Matches"),
  render: dataPage("history", {
    key: () => JSON.stringify([S.matchesRev, S.detailsRev, LANG]),
    wait: () => { histShown = 40; if (!DB.matches) paint(waitHTML()); },
    load: loadMatches,
    draw: (rows, first) => drawHistory(rows, first),
  }),
};

function drawHistory(rows, first) {
  histRows = rows;
  if (!rows.length) {
    paint(`<section class="card rv empty"><h3>${isRift() ? T("Ingen Rift-kampe gemt endnu", "No Rift games saved yet") : T("Ingen ARAM-kampe gemt endnu", "No ARAM games saved yet")}</h3>
      <p>${isRift() ? T("Appen gemmer hver normal, ranked, Swiftplay og Clash, du spiller, mens den er åben. Kampe mod bots, custom-kampe og remakes tæller ikke med.",
        "The app saves every normal, ranked, Swiftplay and Clash game you play while it is open. Bot games, customs and remakes do not count.")
        : T("Appen gemmer hver ARAM-kamp, du spiller, mens den er åben, og henter dine seneste ca. 20 kampe fra klienten, når den starter.",
        "The app saves every ARAM game you play while it is open, and fetches your latest 20 or so games from the client when it starts.")}</p></section>`, first);
    return;
  }
  const modes = [...new Set(rows.map(m => m.mode))];
  paint(`
    <div class="controls rv">
      <label class="field grow">${svg("search")}<input id="hq" placeholder="${T("Søg champion", "Search champion")}" value="${esc(hui.q)}" spellcheck="false"></label>
      ${seg("hres", [[T("Alle", "All"), "all"], [T("Sejre", "Wins"), "win"], [T("Tab", "Losses"), "loss"], ["MVP / SVP", "award"]], hui.result)}
      ${modes.length > 1 ? seg("hmode", [[T("Alle tilstande", "All modes"), "all"], ...modes.map(m => [modeName(m), m])], hui.mode) : ""}
    </div>
    <section class="card rv hist-sum" id="hsum"></section>
    <div id="hlist" class="stack mrl"></div>`, first);
  $("#hq").addEventListener("input", e => { hui.q = e.target.value; save("hist", hui); histShown = 40; drawHistoryList(true); });
  bindSeg("hres", v => { hui.result = v; save("hist", hui); histShown = 40; drawHistoryList(true); });
  bindSeg("hmode", v => { hui.mode = v; save("hist", hui); histShown = 40; drawHistoryList(true); });
  drawHistoryList(first);
}

function dayLabel(ms) {
  const d = new Date(ms), now = new Date();
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  if (days === 0) return T("I dag", "Today");
  if (days === 1) return T("I går", "Yesterday");
  return `${DAYS()[(d.getDay() + 6) % 7]} ${d.getDate()}. ${MONTHS()[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? " " + d.getFullYear() : ""}`;
}

function drawHistoryList(animate) {
  const q = hui.q.trim().toLowerCase();
  const modes = new Set(histRows.map(m => m.mode));
  const mode = modes.has(hui.mode) ? hui.mode : "all";
  const rows = histRows.filter(m => (hui.result === "all" || (hui.result === "award" ? !!m.award : (hui.result === "win") === m.win)) && (mode === "all" || m.mode === mode)
    && (!q || champName(m.champ).toLowerCase().includes(q)));
  const n = rows.length, wins = rows.filter(m => m.win).length;
  const sum = k => rows.reduce((a, m) => a + (m[k] || 0), 0);
  $("#hsum").innerHTML = n ? `
    <div class="hs"><span class="kicker">${T("Kampe", "Games")}</span><b class="num">${fmt(n)}</b></div>
    <div class="hs"><span class="kicker">${T("Sejre · tab", "Wins · losses")}</span><b class="num"><span class="good">${wins}</span><i>·</i><span class="bad">${n - wins}</span></b></div>
    <div class="hs"><span class="kicker">Winrate</span><b class="num ${wins / n >= .5 ? "good" : "bad"}">${pct(wins / n)}</b></div>
    <div class="hs"><span class="kicker">KDA</span><b class="num gold">${dec((sum("k") + sum("a")) / Math.max(sum("d"), 1), 2)}</b></div>
    <div class="hs"><span class="kicker">${T("Gns. skade", "Avg. damage")}</span><b class="num">${fmt(sum("dmg") / n)}</b></div>
    ${rows.some(m => m.score != null) ? `<div class="hs"><span class="kicker">MVP · SVP</span><b class="num"><span class="mvpc">${rows.filter(m => m.award === "mvp").length}</span><i>·</i><span class="svpc">${rows.filter(m => m.award === "svp").length}</span></b></div>` : ""}
    <div class="hs wide"><div class="wl-bar"><i style="width:${(wins / n * 100).toFixed(1)}%"></i></div></div>`
    : `<p class="muted">${T("Ingen kampe matcher", "No games match")}</p>`;
  // Grupper pr. dag
  let html = "", lastDay = "";
  const shown = rows.slice(0, histShown);
  const dayStats = {};
  rows.forEach(m => { const k = new Date(m.time).toDateString(); const s = dayStats[k] || (dayStats[k] = [0, 0]); s[0]++; s[1] += m.win ? 1 : 0; });
  shown.forEach((m, i) => {
    const k = new Date(m.time).toDateString();
    if (k !== lastDay) {
      lastDay = k;
      const [g, w] = dayStats[k];
      html += `<div class="sec rv day">${dayLabel(m.time)}<small><span class="good">${w}</span> – <span class="bad">${g - w}</span></small></div>`;
    }
    html += matchRow(m, i, { date: false });
  });
  if (rows.length > histShown) html += `<button class="btn more" id="more">${T(`Vis flere (${rows.length - histShown} tilbage)`, `Show more (${rows.length - histShown} left)`)}</button>`;
  $("#hlist").innerHTML = html;
  hydrate($("#hlist"), animate);
  const more = $("#more");
  if (more) more.addEventListener("click", () => { histShown += 40; drawHistoryList(false); });
}

// ---------------------------------------------------------------- holdene (kampvisning + efter kampen)

let teamMetric = "dmg";
// Det valgte tal, hvis kampen har det (fx findes minions og vision kun på Rift) - ellers skade
const metricOf = players => { const p = players[0] || {}; return teamMetric in METRICS(!!p.pos) && p[teamMetric] != null ? teamMetric : "dmg"; };
const METRICS = rift => (rift ? { score: "Score", dmg: T("Skade", "Damage"), gold: T("Guld", "Gold"), cs: "Minions", vision: "Vision" }
  : { score: "Score", dmg: T("Skade", "Damage"), taken: T("Taget", "Taken"), heal: "Heal", gold: T("Guld", "Gold") });
const CROWN = `<svg class="crown" viewBox="0 0 24 20" aria-hidden="true"><path d="M2 6.5 7 11l5-8 5 8 5-4.5-2 10H4z"/><rect x="4" y="17.2" width="16" height="2.3" rx="1"/><circle cx="2" cy="5.8" r="1.6"/><circle cx="12" cy="2.200" r="1.6"/><circle cx="22" cy="5.8" r="1.6"/></svg>`;

// Begge hold side om side, sorteret efter det valgte tal. Kronen går til den, der har mest.
// Den der bar ens eget hold: højeste score på holdet (uden score: mest skade).
function carryOf(players) {
  const me = players.find(p => p.me) || players[0];
  const mine = players.filter(p => p.team === me.team);
  const f = p => (p.score != null ? p.score : p.dmg || 0);
  return mine.reduce((best, p) => (f(p) > f(best) ? p : best), mine[0]);
}

// Linjen i kortets top: hvem bar dit hold, med score og andel af holdets skade
function carryChip(players) {
  if (!players.length) return "";
  const c = carryOf(players), mine = players.filter(p => p.team === c.team);
  const share = c.dmg / Math.max(1, mine.reduce((a, p) => a + p.dmg, 0));
  return `<div class="carry-chip${c.me ? " me" : ""}" data-champ="${c.champ}" data-tip="${esc(c.name || "")}">
    <div class="av"><img src="${icon(c.champ)}" alt=""></div>
    <div><small>${T("Bar dit hold", "Carried your team")}</small><b>${c.me ? T("Dig", "You") + " · " : ""}${esc(champName(c.champ))}</b></div>
    <span>${c.score != null ? `Score <b>${dec(c.score, 0)}</b> · ` : ""}<b>${pct(share)}</b> ${T("af skaden", "of the damage")}</span>
  </div>`;
}

function teamsHTML(players, { items = true } = {}) {
  if (!players.length) return "";
  const me = players.find(p => p.me) || players[0];
  const carry = carryOf(players);
  const key = metricOf(players), max = Math.max(.01, ...players.map(p => p[key] || 0));
  const num = v => (key === "score" ? dec(v, 0) : fmt(v));
  const team = mine => {
    const list = players.filter(p => (p.team === me.team) === mine).sort((a, b) => (b[key] || 0) - (a[key] || 0));
    if (mine) list.sort((a, b) => (b === carry) - (a === carry));      // den der bar holdet står altid øverst
    const sum = Math.max(1, list.reduce((a, p) => a + (p[key] || 0), 0));
    const won = list[0] && list[0].win;
    const k = list.reduce((a, p) => a + p.k, 0), d = list.reduce((a, p) => a + p.d, 0), as = list.reduce((a, p) => a + p.a, 0);
    return `<div class="team ${mine ? "mine" : "enemy"} ${won ? "won" : "lost"}">
      <div class="team-head"><b>${mine ? T("Dit hold", "Your team") : T("Modstandere", "Opponents")}</b><span class="tag ${won ? "win" : "loss"}">${won ? T("Sejr", "Victory") : T("Tab", "Defeat")}</span><span class="muted">${k} / ${d} / ${as}</span></div>
      ${list.map(p => `<div class="pl spot${p.me ? " me" : ""}${p === carry ? " carry" : ""}${p.place ? " placed" : ""}" data-champ="${p.champ}" data-tip="${esc(p.name)}${p.tag ? "#" + esc(p.tag) : ""}\n${fmt(p.dmg)} ${T("skade", "damage")} · ${fmt(p.taken)} ${T("taget", "taken")}\n${fmt(p.heal)} heal · ${fmt(p.gold)} ${T("guld", "gold")}">
        ${placeTag(p)}<div class="pl-av"><div class="av"><img src="${icon(p.champ)}" alt="" loading="lazy"></div>${posIcon(p.pos)}</div>
        <div class="pl-body">
          <div class="pl-line"><b><span class="pl-champ">${esc(champName(p.champ))}</span>${p === carry ? (p.award ? `<span class="award ${p.award}" data-tip="${awardTip(p.award)}">${AWARD_ICON[p.award]}${p.award.toUpperCase()} · CARRY</span>` : `<span class="carry-tag">${CROWN}Carry</span>`)
            : awardTag(p.award)}${!p.award && p !== carry && (p[key] || 0) === max ? CROWN : ""}</b><span class="pl-name">${esc(p.name || "")}</span><span class="pl-kda">${p.k}/${p.d}/${p.a}</span></div>
          <div class="pl-line"><div class="bar ${p === carry ? "" : mine ? "hex" : "loss"}"><i data-w="${((p[key] || 0) / max * 100).toFixed(1)}"></i></div>
            <span class="pl-num">${num(p[key] || 0)}${key === "score" ? "" : ` <small>${Math.round((p[key] || 0) / sum * 100)}%</small>`}</span></div>
        </div>
        ${items ? itemsHTML(p.items, 6) : ""}
      </div>`).join("")}
    </div>`;
  };
  return team(true) + team(false);
}

function teamsCard(players, title, opts) {
  return `<section class="card rv teams-card">
    <div class="card-h"><h3>${title}</h3>${carryChip(players)}${seg("team-seg", Object.entries(METRICS(!!players[0].pos)).map(([k, l]) => [l, k]), metricOf(players))}</div>
    <div class="teams${opts && opts.items === false ? " compact" : ""}" id="teams">${teamsHTML(players, opts)}</div></section>`;
}
function bindTeams(players, opts) {
  bindSeg("team-seg", v => { teamMetric = v; $("#teams").innerHTML = teamsHTML(players, opts); hydrate($("#teams"), true); });
}

// ---------------------------------------------------------------- kampvisning

PAGES.match = {
  title: () => T("Kamp", "Match"),
  render: dataPage("match", {
    key: id => JSON.stringify([id, LANG]),
    wait: () => { window.matchAmbient = null; paint(`<div class="detail-top rv"><button class="back" onclick="goBack()">${svg("back")}${T("Tilbage", "Back")}</button></div>${waitHTML()}`); },
    load: id => getJSON(`/api/match/${id}`).catch(() => ({ match: null, full: null })),
    draw: (md, first, id) => drawMatch(id, md),
  }),
};

function drawMatch(id, md) {
  const m = md.match, full = md.full;
  const me = full && full.players.find(p => p.me);
  const base = m || (me && { ...me, id, time: full.time, dur: full.duration, mode: full.mode });
  const top = `<div class="detail-top rv"><button class="back" id="back">${svg("back")}${T("Tilbage", "Back")}</button></div>`;
  if (!base) {
    paint(`${top}<section class="card rv empty"><h3>${T("Kampen er utilgængelig", "The game is unavailable")}</h3>
      <p>${T("Klienten kunne ikke give detaljer om denne kamp lige nu.", "The client could not give details about this game right now.")}</p></section>`);
    $("#back").addEventListener("click", goBack);
    return;
  }
  const cid = base.champ, skin = m && m.skin;
  window.matchAmbient = art("full", cid, skin);
  setBackdrop("match");
  setHeader(`${champName(cid)} · ${base.win ? T("Sejr", "Victory") : T("Tab", "Defeat")}`, `${modeName(base.mode)} · ${dateText(base.time)}`);
  const durS = base.dur || (full && full.duration) || 0;
  const cs = md.champSelect;
  let csLine = "";
  if (cs) {
    const parts = [];
    if (cs.fromBench && cs.fromBench.length) parts.push(T(`tog ${cs.fromBench.map(champName).join(", ")} fra bænken`, `took ${cs.fromBench.map(champName).join(", ")} from the bench`));
    if (cs.start && cs.start !== cs.final) parts.push(T(`startede med ${champName(cs.start)}`, `started with ${champName(cs.start)}`));
    if (parts.length) csLine = `<p class="hint rv">Champ select: ${esc(parts.join(" · "))}.</p>`;
  }
  const grade = md.average ? pgGrade(base, md.average) : null;
  const myTeam = full && me ? full.players.filter(p => p.team === me.team) : null;
  const kp = myTeam ? (base.k + base.a) / Math.max(1, myTeam.reduce((a, p) => a + p.k, 0)) : null;
  const dmgShare = myTeam ? base.dmg / Math.max(1, myTeam.reduce((a, p) => a + p.dmg, 0)) : null;
  paint(`${top}
    <section class="card flat rv match-hero ${base.win ? "win" : "loss"}">
      <div class="hero-art parallax" data-depth="22" style="background-image:url('${art("full", cid, skin)}')"></div><div class="hero-shade"></div>
      <div class="mh-in">
        <div class="mh-left"><div class="av" data-champ="${cid}"><img src="${icon(cid)}" alt=""></div>
          <div><h1 class="${base.win ? "res-win" : "res-loss"}">${base.win ? T("Sejr", "Victory") : T("Tab", "Defeat")}</h1>
            <div class="mh-sub">${esc(champName(cid))}${m && m.skinName && m.skinName !== champName(cid) ? ` · ${esc(m.skinName)}` : ""}${base.pos ? ` · ${POS_NAME[base.pos]}` : ""} · ${esc(modeName(base.mode))} · ${dateText(base.time)} · ${dur(durS)}</div>
            <div class="chips" style="margin-top:10px">${full && full.me ? `${awardTag(full.me.award, "big")}<span class="chip">Score <b>${dec(full.me.score, 0)}</b> · ${T(`nr. ${full.me.rank} på holdet`, `#${full.me.rank} on the team`)}${full.me.place ? ` · ${T(`nr. ${full.me.place} af ${full.me.players}`, `#${full.me.place} of ${full.me.players}`)}` : ""}</span>` : ""}${multiTag(base)}${kp != null ? `<span class="chip">${T("Med i", "Part of")} <b>${pct(Math.min(kp, 1))}</b> ${T("af holdets kills", "of the team's kills")}</span>` : ""}
              ${dmgShare != null ? `<span class="chip"><b>${pct(dmgShare)}</b> ${T("af holdets skade", "of the team's damage")}</span>` : ""}</div></div></div>
        ${grade ? `<div class="mh-grade" data-tip="${esc(T(`Appens karakter: dine tal i kampen mod dit snit i ${games(md.average.games)} med ${champName(cid)}.`, `The app's grade: your numbers in this game vs. your average in ${games(md.average.games)} with ${champName(cid)}.`))}">${ringHTML(Math.min(1, grade.score / 1.6), 92, 6, "", `<b class="grade-l">${grade.letter}</b>`)}</div>` : ""}
      </div>
    </section>
    <section class="card rv my-line">
      <div class="hs"><span class="kicker">KDA</span><b class="num">${base.k}<i>/</i>${base.d}<i>/</i>${base.a}</b><span class="hint">${dec(kdaOf(base), 2)}</span></div>
      <div class="hs"><span class="kicker">${T("Skade", "Damage")}</span><b class="num">${fmt(base.dmg)}</b><span class="hint">${durS ? `${fmt(base.dmg / (durS / 60))} ${T("pr. minut", "per minute")}` : ""}</span></div>
      <div class="hs"><span class="kicker">${T("Guld", "Gold")}</span><b class="num">${base.gold ? fmt(base.gold) : "–"}</b><span class="hint">level ${base.lvl || "–"}</span></div>
      ${base.cs != null ? `<div class="hs"><span class="kicker">Minions</span><b class="num">${base.cs}</b><span class="hint">${durS ? `${dec(base.cs / (durS / 60), 1)} ${T("pr. minut", "per minute")}` : ""}</span></div>
      <div class="hs"><span class="kicker">Vision</span><b class="num">${base.vision}</b><span class="hint">${durS ? `${dec(base.vision / (durS / 60), 1)} ${T("pr. minut", "per minute")}` : ""}</span></div>` : ""}
      <div class="hs"><span class="kicker">Build</span>${itemsHTML(base.items || [])}</div>
    </section>
    ${csLine}
    ${full ? teamsCard(full.players, T("Hvem bar kampen", "Who carried the game")) : `<section class="card rv"><p class="muted">${
      S.clientOnline ? T("Detaljer om de andre spillere er utilgængelige for denne kamp.", "Details about the other players are unavailable for this game.")
        : T("De andre spilleres tal hentes fra klienten, første gang kampen åbnes. Åbn League, så kommer de.", "The other players' numbers are fetched from the client the first time the game is opened. Open League and they will show up.")}</p></section>`}`);
  $("#back").addEventListener("click", goBack);
  if (full) bindTeams(full.players);
}
