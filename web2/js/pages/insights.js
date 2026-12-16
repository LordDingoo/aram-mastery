// Indsigt: alt det, de gemte kampe kan fortælle. Spillestil (radar + en titel der passer
// til dig), kalender, hvornår du vinder, tilstande, items, multikills, rekorder, rerolls
// og dem du spiller med.

let insWhen = "hours", matesAll = false;

PAGES.insights = {
  title: () => T("Indsigt", "Insights"),
  render: dataPage("insights", {
    key: () => JSON.stringify([S.matchesRev, S.matesRev, S.detailsRev, LANG, S.target]),
    wait: () => { if (!DB.dash) paint(waitHTML()); },
    load: loadDash,
    draw: (d, first) => drawInsights(d, first),
  }),
};

// En titel ud fra de to akser, der fylder mest på radaren
const ARCHETYPES = {
  kills: ["Bødlen", "The Executioner", "Du går efter drabet, og du får det som regel.", "You go for the kill, and you usually get it."],
  dmg: ["Kanonen", "The Cannon", "Skaden vælter ud af dig, kamp efter kamp.", "Damage pours out of you, game after game."],
  assists: ["Dirigenten", "The Conductor", "Du er med i alt, hvad dit hold laver.", "You are part of everything your team does."],
  heal: ["Livlinen", "The Lifeline", "Du holder dig selv og holdet i live længere end de fleste.", "You keep yourself and your team alive longer than most."],
  taken: ["Bolværket", "The Bulwark", "Du står forrest og tager imod, så de andre kan arbejde.", "You stand in front and take it, so the others can work."],
  cs: ["Høsteren", "The Harvester", "Ingen minion slipper forbi dig, og guldet følger med.", "No minion gets past you, and the gold follows."],
  vision: ["Vogteren", "The Watcher", "Du ser dem komme, før de selv ved det.", "You see them coming before they know it themselves."],
  survival: ["Den Uhåndgribelige", "The Untouchable", "Du dør sjældnere end de fleste.", "You die less than most."],
};
const AXIS_WORD = () => ({ kills: "kills", dmg: T("skade", "damage"), assists: "assists", heal: "heal", taken: T("skade taget", "damage taken"), survival: T("overlevelse", "survival"), cs: "minions", vision: "vision" });

function archetype(r) {
  const order = Object.entries(r.axes).sort((a, b) => b[1] - a[1]);
  const [top, second] = [order[0][0], order[1][0]], low = order[order.length - 1][0];
  const a = ARCHETYPES[top], w = AXIS_WORD();
  return { name: T(a[0], a[1]), text: T(a[2], a[3]),
    extra: T(`Stærkest på ${w[top]} og ${w[second]}, svagest på ${w[low]}.`, `Strongest on ${w[top]} and ${w[second]}, weakest on ${w[low]}.`) };
}

function whenHTML(ins) {
  const rows = insWhen === "hours" ? ins.hours : ins.weekdays;
  const max = Math.max(...rows.map(r => r[0]), 1);
  const names = insWhen === "hours" ? rows.map((_, i) => p2(i)) : DAYS();
  const played = rows.map((r, i) => ({ i, g: r[0], wr: r[0] ? r[1] / r[0] : 0 })).filter(x => x.g >= Math.max(3, max * .15));
  const best = played.sort((a, b) => b.wr - a.wr)[0];
  const label = i => (insWhen === "hours" ? `${p2(i)}:00–${p2((i + 1) % 24)}:00` : (LANG === "en" ? ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"]
    : ["mandage", "tirsdage", "onsdage", "torsdage", "fredage", "lørdage", "søndage"])[i]);
  return `<div class="when ${insWhen}">${rows.map(([g, w], i) => {
      const wr = g ? w / g : 0;
      return `<div class="when-col${best && best.i === i ? " best" : ""}" data-tip="**${label(i)}**\n${g ? `${games(g)} · ${w} ${T("sejre", "wins")} · ${pct(wr)} winrate` : T("ingen kampe", "no games")}">
        <span>${g ? pct(wr) : ""}</span><i class="${wr >= .5 ? "w" : "l"}" style="--h:${(g / max * 100).toFixed(1)}%"></i><small>${names[i]}</small></div>`;
    }).join("")}</div>
    ${best ? `<p class="hint when-note">${insWhen === "hours" ? T(`Du vinder mest omkring kl. ${p2(best.i)} – ${pct(best.wr)} winrate i ${games(best.g)}.`, `You win the most around ${p2(best.i)}:00 – ${pct(best.wr)} win rate in ${games(best.g)}.`)
      : T(`Dine bedste dage er ${label(best.i)} – ${pct(best.wr)} winrate i ${games(best.g)}.`, `Your best days are ${label(best.i)} – ${pct(best.wr)} win rate in ${games(best.g)}.`)}</p>` : ""}`;
}

function matesHTML(d) {
  const list = d.mates || [], pending = d.matesPending || 0;
  const note = pending ? `<p class="hint mates-note">${T(`Henter holdkammerater fra ${games(pending)}…`, `Fetching teammates from ${games(pending)}…`)}</p>` : "";
  if (!list.length) {
    return `<section class="card rv"><p class="muted">${pending ? "" : T("Ingen endnu. Folk, du har spillet mindst 3 kampe med på samme hold, og som har været med i dine seneste 25 kampe, dukker op her.",
      "Nobody yet. People you have played at least 3 games with on the same team, and who were in your latest 25 games, show up here.")}</p>${note}</section>`;
  }
  const shown = matesAll ? list : list.slice(0, 6);
  const best = list.reduce((b, p) => (p.winrate >= .5 && (!b || p.winrate > b.winrate) ? p : b), null);
  const rows = shown.map((p, i) => {
    const wr = Math.round(p.winrate * 100);
    const tipText = (p.topChamp ? T(`Spiller oftest ${champName(p.topChamp)} med dig (${games(p.topChampGames)}) · `, `Mostly plays ${champName(p.topChamp)} with you (${games(p.topChampGames)}) · `) : "")
      + T(`Sidst spillet sammen ${shortDate(p.last)}`, `Last played together ${shortDate(p.last)}`);
    return `<div class="mate spot ${p === best ? "m-best" : p.winrate >= .5 ? "m-up" : "m-down"}" style="${p.topChamp ? `--art:url('${splash(p.topChamp)}')` : ""}" data-tip="${esc(tipText)}">
      <div class="mate-art"></div>
      ${p.topChamp ? `<div class="av round"><img src="${icon(p.topChamp)}" alt=""></div>` : `<span class="duo-letter">${esc((p.name || "?").trim().charAt(0).toUpperCase())}</span>`}
      <div class="mate-name"><b>${esc(p.name)}</b><span>#${esc(p.tag)}</span></div>
      <div class="mate-rec"><b>${games(p.games)}</b><span><i class="good">${p.wins}</i> – <i class="bad">${p.losses}</i></span></div>
      <div class="mate-wr ${p.winrate >= .5 ? "good" : "bad"}"><div class="bar ${p.winrate >= .5 ? "win" : "loss"}"><i style="width:${wr}%"></i></div><b>${wr}%</b></div>
    </div>`;
  }).join("");
  const more = list.length > 6 ? `<button class="btn mates-more" id="mates-more">${matesAll ? T("Vis færre", "Show fewer") : T(`Vis alle ${list.length}`, `Show all ${list.length}`)}</button>` : "";
  return `<section class="card rv mates" id="mates">${rows}${more}${note}</section>`;
}

function duosHTML(list) {
  if (!list || !list.length) return "";
  const best = list.reduce((b, p) => (p.winrate > b.winrate || (p.winrate === b.winrate && p.games > b.games) ? p : b));
  const worst = list.reduce((w, p) => (p.winrate < w.winrate || (p.winrate === w.winrate && p.games > w.games) ? p : w));
  return `<div class="duos">${duoCard(best, "best", T("Bedste duo", "Best duo"))}${best === worst ? "" : duoCard(worst, "worst", T("Værste duo", "Worst duo"))}</div>`;
}

function rerollHTML(d) {
  const r = d.rerolls;
  if (!r) return `<section class="card rv"><p class="muted">${T("Bænk-statistik er utilgængelig endnu. Klienten gemmer ikke bænk-valg, så appen registrerer dem selv under champ select fra nu af.",
    "Bench statistics are not available yet. The client does not save bench picks, so the app tracks them itself during champ select from now on.")}</p></section>`;
  const list = arr => arr.length ? arr.map(x => `<span class="chip" data-champ="${x.champ}"><img src="${icon(x.champ)}" alt="">${esc(champName(x.champ))} <b>${x.count}</b></span>`).join("") : `<span class="muted">${T("Ingen endnu", "None yet")}</span>`;
  const cell = (label, v) => `<div class="mini-stat"><span class="kicker">${label}</span><b class="num">${v}</b></div>`;
  return `<section class="card rv">
    <div class="mini-stats">${cell(T("Champ selects registreret", "Champ selects tracked"), r.champSelects)}${cell(T("Valgt fra bænken", "Taken from the bench"), r.fromBenchCount)}</div>
    <div class="chip-label">${T("Oftest taget fra bænken", "Most often taken from the bench")}</div><div class="chips">${list(r.topFromBench)}</div>
  </section>`;
}

// MVP og SVP: hvor tit du er bedst på holdet, din plads på holdet, din andel af holdets
// arbejde og din score kamp for kamp.
function awardsHTML(d) {
  const a = d.awards;
  if (!a || !a.games) {
    return d.detailsPending ? `<div class="sec rv">MVP ${T("og", "and")} SVP</div><section class="card rv"><p class="muted">${T(`Henter alle spilleres tal fra ${games(d.detailsPending)} – så kan appen regne ud, hvem der var bedst.`, `Fetching all players' numbers from ${games(d.detailsPending)} – then the app can work out who was best.`)}</p></section>` : "";
  }
  const maxRank = Math.max(...a.ranks, 1);
  const shares = [[T("Med i holdets kills", "Part of the team's kills"), a.avgKp, null], [T("Andel af holdets skade", "Share of the team's damage"), a.avgDmgShare, .2],
    [T("Andel af holdets guld", "Share of the team's gold"), a.avgGoldShare, .2], [T("Andel af skade taget", "Share of damage taken"), a.avgTakenShare, .2]];
  const note = a.games < a.total ? T(`Bygger på ${a.games} af ${a.total} kampe${d.detailsPending ? " – resten hentes i baggrunden" : ""}.`, `Built on ${a.games} of ${a.total} games${d.detailsPending ? " – the rest are being fetched" : ""}.`) : "";
  return `<div class="sec rv">MVP ${T("og", "and")} SVP<small>${note}</small></div>
    <div class="grid12">
      <section class="card s4 rv aw-card">
        <div class="aw-two">
          <div class="aw-big mvp" data-tip="${awardTip("mvp")}">${AWARD_ICON.mvp}<b class="num" data-count="${a.mvp}">${a.mvp}</b><span>MVP</span>
            <small>${a.mvpRate == null ? "" : T(`i ${pct(a.mvpRate)} af dine sejre`, `in ${pct(a.mvpRate)} of your wins`)}</small></div>
          <div class="aw-big svp" data-tip="${awardTip("svp")}">${AWARD_ICON.svp}<b class="num" data-count="${a.svp}">${a.svp}</b><span>SVP</span>
            <small>${a.svpRate == null ? "" : T(`i ${pct(a.svpRate)} af dine tab`, `in ${pct(a.svpRate)} of your losses`)}</small></div>
        </div>
        <div class="totals one">
          <div><span>${T("Bedst på dit hold", "Best on your team")}</span><b>${pct((a.mvp + a.svp) / a.games)} ${T("af kampene", "of the games")}</b></div>
          <div><span>${T("Flest kampe i træk med en titel", "Most games in a row with a title")}</span><b>${a.streak}</b></div>
          <div class="click-row" data-match="${a.best.id}"><span>${T("Bedste kamp", "Best game")}</span><b>${esc(champName(a.best.champ))} · ${dec(a.best.score, 0)}</b></div>
        </div>
      </section>
      <section class="card s4 rv">
        <div class="card-h"><h3>${T("Din plads på holdet", "Your place on the team")}</h3><span class="hint">${T("snit", "avg.")} <b>${dec(a.avgRank, 1)}</b></span></div>
        <div class="hist rank-hist">${a.ranks.map((n, i) => `<div class="hist-col r${i + 1}" data-tip="${T(`Nr. ${i + 1} på holdet i`, `#${i + 1} on the team in`)} **${games(n)}**">
          <span>${n || ""}</span><i style="--h:${(n / maxRank * 100).toFixed(1)}%"></i><small>${T("Nr.", "#")}${T(" ", "")}${i + 1}</small></div>`).join("")}</div>
        <div class="totals one">
          <div><span>${T("Score i snit", "Average score")}</span><b>${dec(a.avgScore, 1)}</b></div>
          <div><span>${T("I sejre · i tab", "In wins · in losses")}</span><b><span class="good">${a.avgScoreWin == null ? "–" : dec(a.avgScoreWin, 1)}</span> · <span class="bad">${a.avgScoreLoss == null ? "–" : dec(a.avgScoreLoss, 1)}</span></b></div>
        </div>
      </section>
      <section class="card s4 rv">
        <div class="card-h"><h3>${T("Din andel", "Your share")}</h3><span class="hint" data-tip="${T("Stregen er en lige andel: en femtedel af holdets arbejde.", "The line is an even share: a fifth of the team's work.")}"><span class="info">i</span></span></div>
        <div class="shares">${shares.map(([label, v, even]) => `<div class="share"><div class="share-top"><span>${label}</span><b>${pct(v)}</b></div>
          <div class="share-bar"><i data-w="${Math.min(100, (v || 0) * (even ? 250 : 100)).toFixed(1)}"></i>${even ? `<em style="left:${even * 250}%"></em>` : ""}</div></div>`).join("")}</div>
        <div class="totals one">
          <div><span>${T("Mest skade på dit hold", "Most damage on your team")}</span><b>${T(`${a.topDmg} kampe`, `${a.topDmg} games`)} (${pct(a.topDmg / a.games)})</b></div>
          <div><span>${T("Mest skade i hele kampen", "Most damage in the whole game")}</span><b>${T(`${a.topDmgGame} kampe`, `${a.topDmgGame} games`)}</b></div>
        </div>
      </section>
    </div>
    <div class="grid12">
      <section class="card s8 rv">
        <div class="card-h"><h3>${T("Din score kamp for kamp", "Your score game by game")}</h3><span class="hint">${T(`seneste ${a.series.length} kampe · klik for kampen`, `latest ${a.series.length} games · click for the game`)}</span></div>
        <div id="score-chart" class="chart-box"></div>
      </section>
      <section class="card s4 rv">
        <div class="card-h"><h3>${T("Flest titler med", "Most titles with")}</h3></div>
        <div class="aw-champs">${a.champs.map(c => `<div class="aw-champ" data-champ="${c.champ}"><div class="av"><img src="${icon(c.champ)}" alt=""></div><b>${esc(champName(c.champ))}</b>
          ${c.mvp ? `${awardTag("mvp")}<em>${c.mvp}</em>` : ""}${c.svp ? `${awardTag("svp")}<em>${c.svp}</em>` : ""}</div>`).join("") || `<p class="muted">${T("Ingen titler endnu.", "No titles yet.")}</p>`}</div>
      </section>
    </div>`;
}
function drawScoreChart(d) {
  const el = $("#score-chart"), a = d.awards;
  if (!el || !a || !a.games) return;
  chart(el, a.series.map(p => ({ y: p.score, id: p.id, win: p.win, axis: shortDate(p.time),
    label: `${champName(p.champ)} · ${p.win ? T("sejr", "win") : T("tab", "loss")}${p.award ? " · " + p.award.toUpperCase() : ""} · ${shortDate(p.time)}` })),
    { kind: "bars", height: 275, yMin: 0, yFormat: v => dec(v, 0), ref: a.avgScore });
}

function drawInsights(d, first) {
  const ins = d.insights, s = d.summary;
  if (!ins) {
    paint(`<section class="card rv empty"><h3>${T("Ingen kampe at kigge på endnu", "No games to look at yet")}</h3>
      <p>${isRift() ? T("Spil nogle Rift-kampe med appen åben, så fylder siden sig selv.", "Play some Rift games with the app open and this page fills itself.") : T("Spil nogle ARAM-kampe med appen åben, så fylder siden sig selv.", "Play some ARAM games with the app open and this page fills itself.")}</p></section>`, first);
    return;
  }
  setSub(T(`Bygger på ${fmt(s.games)} gemte kampe siden ${shortDate(d.firstGame)} med ${d.champions} forskellige champions`,
    `Built on ${fmt(s.games)} saved games since ${shortDate(d.firstGame)} with ${d.champions} different champions`));
  const arch = archetype(ins.radar), t = ins.totals;
  const activeDays = Object.keys(ins.days).length;
  const modes = Object.entries(ins.modes).sort((a, b) => b[1][0] - a[1][0]);
  const modeColor = { ARAM: "#dcbb72", KIWI: "#b08cff", SOLO: "#dcbb72", FLEX: "#5aa2ff", NORMAL: "#8fe06a", SWIFT: "#b08cff", CLASH: "#ff6477" };
  const maxItem = Math.max(...ins.items.map(i => i.games), 1);
  const multi = [["Double", t.double, ""], ["Triple", t.triple, "hex"], ["Quadra", t.quadra, "violet"], ["Penta", t.penta, "gold"]];
  const totals = [[T("Kills", "Kills"), fmt(t.k)], [T("Assists", "Assists"), fmt(t.a)], [T("Dødsfald", "Deaths"), fmt(t.d)], [T("Skade uddelt", "Damage dealt"), short(t.dmg)],
    [T("Skade taget", "Damage taken"), short(t.taken)], ["Heal", short(t.heal)], [T("Guld tjent", "Gold earned"), short(t.gold)], [isRift() ? T("Tid på Rift", "Time on the Rift") : T("Tid på broen", "Time on the bridge"), longDur(t.dur)]];
  const bd = ins.bestDay, bdDate = new Date(bd.day + "T12:00:00");
  paint(`
    <div class="grid12">
      <section class="card s5 rv radar-card big">
        <div class="card-h"><h3>${T("Din spillestil", "Your playstyle")}</h3><span class="hint legend"><i class="lg gold"></i>${T("alle kampe", "all games")} <i class="lg hex"></i>${T("seneste 20", "latest 20")}</span></div>
        ${radarSVG([{ axes: radarAxes(ins.radarRecent), cls: "hex" }, { axes: radarAxes(ins.radar), cls: "gold" }], radarLabels(ins.radar), 340)}
        <div class="arch"><span class="kicker">${T("Du er", "You are")}</span><b class="shine">${arch.name}</b><p>${arch.text} <span class="muted">${arch.extra}</span></p></div>
      </section>
      <div class="s7 stack">
        <section class="card rv">
          <div class="card-h"><h3>${T("Kalender", "Calendar")}</h3><span class="hint">${T(`${activeDays} dage med ${isRift() ? "Rift" : "ARAM"}`, `${activeDays} days with ${isRift() ? "Rift" : "ARAM"}`)} · ${T("flest på én dag", "most in a day")}: <b>${bd.games}</b> (${bdDate.getDate()}. ${MONTHS()[bdDate.getMonth()]})</span></div>
          ${heatmapHTML(ins.days, 30)}
          <div class="hm-legend"><span>${T("Færre", "Less")}</span><i class="hm-0"></i><i class="hm-1"></i><i class="hm-2"></i><i class="hm-3"></i><i class="hm-4"></i><span>${T("Flere kampe", "More games")}</span></div>
        </section>
        <section class="card rv">
          <div class="card-h"><h3>${T("Hvornår vinder du", "When do you win")}</h3>${seg("when-pick", [[T("Tid på døgnet", "Time of day"), "hours"], [T("Ugedag", "Weekday"), "weekdays"]], insWhen)}</div>
          <div id="when">${whenHTML(ins)}</div>
        </section>
      </div>
    </div>
    ${riftInsightsHTML(d.rift)}
    ${awardsHTML(d)}
    <div class="grid12">
      <section class="card s3 rv">
        <div class="card-h"><h3>${T("Tilstande", "Modes")}</h3></div>
        <div class="modes">${donutSVG(modes.map(([m, [g]]) => ({ value: g, color: modeColor[m] || "#45e3d3", label: `${modeName(m)}: ${games(g)}` })), 132, 15)}
          <div class="modes-list">${modes.map(([m, [g, w]]) => `<div class="mode-row"><i style="background:${modeColor[m] || "#45e3d3"}"></i><div><b>${esc(modeName(m))}</b>
            <span>${games(g)} · <em class="${w / g >= .5 ? "good" : "bad"}">${pct(w / g)}</em> winrate</span></div></div>`).join("")}</div></div>
      </section>
      <section class="card s4 rv">
        <div class="card-h"><h3>Multikills</h3></div>
        <div class="multi">${multi.map(([name, n, cls]) => `<div class="multi-c ${cls}"><b class="num" data-count="${n}">${n}</b><span>${name}</span></div>`).join("")}</div>
        <div class="totals one">
          <div><span>${T("Multikills pr. kamp", "Multikills per game")}</span><b>${dec((t.double + t.triple + t.quadra + t.penta) / s.games, 1)}</b></div>
          <div><span>${T("Et pentakill hver", "A pentakill every")}</span><b>${t.penta ? T(`${Math.round(s.games / t.penta)}. kamp`, `${Math.round(s.games / t.penta)} games`) : "–"}</b></div>
          <div><span>${T("Kills pr. kamp", "Kills per game")}</span><b>${dec(t.k / s.games, 1)}</b></div>
          <div><span>${T("Med i kills pr. kamp", "Kill involvement per game")}</span><b>${dec((t.k + t.a) / s.games, 1)}</b></div>
        </div>
      </section>
      <section class="card s5 rv">
        <div class="card-h"><h3>${T("I alt", "Totals")}</h3></div>
        <div class="totals">${totals.map(([label, v]) => `<div><span>${label}</span><b>${v}</b></div>`).join("")}</div>
      </section>
    </div>
    <div class="grid12">
      <section class="card s6 rv">
        <div class="card-h"><h3>${T("Dine mest købte items", "Your most bought items")}</h3><span class="hint">${T("winrate med itemet", "win rate with the item")}</span></div>
        <div class="item-rows">${ins.items.slice(0, 8).map(it => { const wr = it.wins / it.games; return `<div class="item-row">
          <img src="${itemImg(it.id)}" alt="" loading="lazy"><b>${esc(it.name || `#${it.id}`)}</b>
          <div class="bar"><i data-w="${(it.games / maxItem * 100).toFixed(1)}"></i></div><span>${games(it.games)}</span><em class="${wr >= .5 ? "good" : "bad"}">${pct(wr)}</em></div>`; }).join("")}</div>
      </section>
      <div class="s6 stack">
        <div class="sec rv">${T("Personlige rekorder", "Personal records")}</div>
        ${recordsHTML(d.records, true)}
      </div>
    </div>
    <div class="grid12">
      <div class="${isRift() ? "s12" : "s6"} stack"><div class="sec rv">${T("Spillet med", "Played with")}</div>${duosHTML(d.mates)}<div id="mates-box">${matesHTML(d)}</div></div>
      ${isRift() ? "" : `<div class="s6 stack"><div class="sec rv">${T("Bænken", "The bench")}</div>${rerollHTML(d)}</div>`}
    </div>`, first);
  bindSeg("when-pick", v => { insWhen = v; $("#when").innerHTML = whenHTML(ins); });
  drawScoreChart(d);
  bindMatesMore(d);
}

// "Vis alle"/"Vis færre" tegner kun listen om - ikke hele siden.
function bindMatesMore(d) {
  const more = $("#mates-more");
  if (!more) return;
  more.addEventListener("click", () => {
    matesAll = !matesAll;
    $("#mates-box").innerHTML = matesHTML(d);
    hydrate($("#mates-box"), false);
    bindMatesMore(d);
  });
}
