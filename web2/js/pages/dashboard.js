// Overblik: helten øverst (dig, din rang og de fire vigtigste tal), mastery-målet med
// "næste i køen", formkurven, dine champions, seneste session og seneste kampe.

async function loadAch() {
  const key = JSON.stringify([S.achievementCount, S.target]);
  if (DB.ach && DB.achKey === key) return DB.ach;
  const data = await getJSON("/api/achievements");
  DB.ach = data.achievements; DB.achKey = key;
  return DB.ach;
}

PAGES.dashboard = {
  title: () => T("Overblik", "Overview"),
  render: dataPage("dashboard", {
    key: () => JSON.stringify([S.matchesRev, S.matesRev, S.detailsRev, S.target, S.achievementCount, LANG, S.me, S.overview.length, S.clientOnline,
      S.overview.reduce((a, id) => a + champ(id).points, 0)]),
    wait: () => { if (!DB.dash) paint(waitHTML()); },
    load: async () => ({ d: await loadDash(), ach: await loadAch().catch(() => []) }),
    draw: ({ d, ach }, first) => drawDashboard(d, ach, first),
  }),
};

function streakText(st) {
  if (!st.type) return "–";
  return st.type === "win" ? plural(st.length, "sejr i træk", "sejre i træk", "win in a row", "wins in a row")
    : plural(st.length, "tab i træk", "tab i træk", "loss in a row", "losses in a row");
}

// De champions, der er tættest på målet: færrest levels, derefter færrest point til næste level.
function nextUp(n = 4) {
  return S.overview.map(champ).filter(c => c && c.owned && c.level < S.target && c.level > 0)
    .sort((a, b) => (S.target - a.level) - (S.target - b.level) || (b.progress - a.progress)).slice(0, n);
}

function masteryCardHTML(m, cls = "s7") {
  const ids = S.overview.map(champ).filter(Boolean);
  const p = m.total ? 100 * m.done / m.total : 0;
  const avg = ids.reduce((a, c) => a + c.level, 0) / (ids.length || 1);
  const points = ids.reduce((a, c) => a + c.points, 0);
  const close = ids.filter(c => c.owned && c.level === S.target - 1).length;
  const up = nextUp();
  return `<section class="card ${cls} rv click mastery-card" data-go="champions">
    <div class="card-h"><h3>${T("Mastery-målet", "The mastery goal")}</h3><span class="hint">${T("Åbn champions", "Open champions")} →</span></div>
    <div class="mc-head"><span class="mc-big shine" data-count="${m.done}">${m.done}</span>
      <span class="mc-of">/ ${m.total} ${T("champions på mastery", "champions at mastery")} ${m.target}</span><span class="mc-pct" data-count="${p}" data-fmt="pct">0%</span></div>
    <div class="progress"><div class="fill" data-w="${Math.max(p, m.done ? 1.5 : 0).toFixed(1)}"></div></div>
    <div class="facts"><span>${T("Mangler", "Remaining")} <b>${m.total - m.done}</b></span><span>${T("Gns. level", "Avg. level")} <b>${dec(avg, 1)}</b></span>
      <span><b>${short(points)}</b> ${T("point i alt", "points in total")}</span>${close ? `<span><b>${close}</b> ${T("mangler kun ét level", "only one level away")}</span>` : ""}</div>
    ${up.length ? `<div class="nu"><span class="kicker">${T("Næste i køen", "Next in line")}</span><div class="nu-list">${up.map(c => `
      <div class="nu-row" data-champ="${c.id}" data-ctip="${c.id}">
        <div class="av"><img src="${icon(c.id)}" alt=""></div>
        <div class="nu-body"><div class="nu-line"><b>${esc(c.name)}</b><span>${c.level} → ${c.level + 1}</span></div>
          <div class="bar ${c.until <= 0 && c.marks ? "hex" : ""}"><i data-w="${Math.max(3, Math.round(c.progress * 100))}"></i></div>
          <div class="nu-line small"><span>${c.until > 0 ? `${fmt(c.until)} ${T("point tilbage", "points left")}` : c.marks ? T("Kræver S-", "Needs S-") : ""}</span>
            <span>${T(`${S.target - c.level} level til målet`, `${S.target - c.level} to goal`)}</span></div></div>
      </div>`).join("")}</div></div>` : ""}
  </section>`;
}

function champFeature(label, c, sub, cls = "s4") {
  if (!c) return `<section class="card ${cls} rv feat off"><span class="kicker">${label}</span><p class="muted">${sub || T("Utilgængelig", "Unavailable")}</p></section>`;
  return `<section class="card flat ${cls} rv click feat tilt" data-tilt="5" data-champ="${c.champ}">
    <div class="feat-art" style="background-image:url('${splash(c.champ, favSkin(c.champ))}')"></div>
    <div class="feat-in"><span class="kicker">${label}</span>
      <div class="feat-body"><div class="av"><img src="${icon(c.champ)}" alt=""></div>
        <div><b>${esc(champName(c.champ))}</b><span>${sub}</span></div></div></div>
  </section>`;
}

function sessionCard(ins, cls = "s4") {
  const s = ins.session;
  const live = Date.now() - s.end < 90 * 60000;
  return `<section class="card ${cls} rv feat session">
    <div class="card-h"><h3>${live ? T("Dagens session", "Today's session") : T("Seneste session", "Latest session")}</h3><span class="hint">${ago(s.end)}</span></div>
    <div class="ses-top"><b class="num">${s.wins}<i>–</i>${s.games - s.wins}</b>
      <span>${games(s.games)} · KDA ${dec((s.k + s.a) / Math.max(s.d, 1), 2)}</span></div>
    <div class="ses-strip">${s.champs.map((c, i) => `<div class="ses-c ${s.results[i] ? "w" : "l"}" data-ctip="${c}" data-champ="${c}"><img src="${icon(c)}" alt=""></div>`).join("")}</div>
  </section>`;
}

function formCard(ins, cls = "s5") {
  const tr = ins.trend, delta = tr.recent != null && tr.previous != null ? Math.round((tr.recent - tr.previous) * 100) : null;
  return `<section class="card ${cls} rv form-card">
    <div class="card-h"><h3>${T("Form", "Form")}</h3>
      ${delta != null ? `<span class="hint ${delta >= 0 ? "good" : "bad"}" data-tip="${T("Winrate i dine seneste 30 kampe mod de 30 før", "Win rate in your latest 30 games vs. the 30 before")}">${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta)} ${T("procentpoint", "points")}</span>`
        : `<span class="hint">${T("Winrate, glidende over 20 kampe", "Win rate, rolling 20 games")}</span>`}</div>
    <div id="form-chart" class="chart-box"></div>
    <div class="pips">${ins.last20.map(m => `<i class="${m.win ? "w" : "l"}" data-match="${m.id}" data-tip="${esc(champName(m.champ))} · KDA ${dec(m.kda, 2)}"></i>`).join("")}</div>
  </section>`;
}
function drawFormChart(ins) {
  const el = $("#form-chart");
  if (!el || ins.form.length < 2) { if (el) el.innerHTML = `<p class="muted center" style="padding:40px 0">${T("Spil et par kampe mere for at se din form.", "Play a few more games to see your form.")}</p>`; return; }
  chart(el, ins.form.map(p => ({ y: p.wr, id: p.id, win: p.win, axis: shortDate(p.time),
    label: `${champName(p.champ)} · ${p.win ? T("sejr", "win") : T("tab", "loss")} · ${shortDate(p.time)}` })),
    { yMin: 0, yMax: 1, yFormat: v => `${Math.round(v * 100)}%`, ref: .5, height: 190 });
}

function nearAchievements(ach, n = 3) {
  return ach.filter(a => a.next != null && !a.live).map(a => ({ a, p: achProgress(a) })).filter(x => x.p > 0 && x.p < 1)
    .sort((x, y) => y.p - x.p).slice(0, n);
}

function drawDashboard(d, ach, first) {
  const s = d.summary, me = S.me, rank = S.rank;
  setSub(S.clientOnline ? "" : T("League er lukket – her er alt, appen har gemt", "League is closed – here is everything the app has saved"));
  if (!s.games) {
    paint(`${dashHero(d, me, rank, null)}<div class="grid12">${masteryCardHTML(d.mastery, isRift() ? "s8" : "s12")}${isRift() ? rankedCardHTML(d.ranked) : ""}</div>
      <section class="card rv empty"><h3>${isRift() ? T("Ingen Rift-kampe gemt endnu", "No Rift games saved yet") : T("Ingen ARAM-kampe gemt endnu", "No ARAM games saved yet")}</h3>
      <p>${isRift() ? T("Spil en normal, ranked eller Swiftplay med appen åben, så dukker dit overblik op her: roller, minions, vision og MVP. Klienten giver kun de seneste ca. 20 kampe på tværs af alle tilstande, så appen gemmer selv hver kamp fra nu af.",
        "Play a normal, ranked or Swiftplay game with the app open and your overview shows up here: roles, minions, vision and MVP. The client only gives the latest 20 or so games across all modes, so the app saves every game itself from now on.")
        : T("Spil en ARAM-kamp med appen åben, så dukker dit overblik op her. Klienten giver kun de seneste ca. 20 kampe, så appen gemmer selv hver kamp fra nu af.",
        "Play an ARAM game with the app open and your overview shows up here. The client only gives the latest 20 or so games, so the app saves every game itself from now on.")}</p></section>`, first);
    return;
  }
  const ins = d.insights, mp = d.mostPlayed, bp = d.bestPerforming;
  const near = nearAchievements(ach);
  const best = (d.mates || []).reduce((b, p) => (!b || p.winrate > b.winrate || (p.winrate === b.winrate && p.games > b.games) ? p : b), null);
  paint(`
    ${dashHero(d, me, rank, ins)}
    ${isRift() ? `<div class="grid12">${rolesCardHTML(d.rift)}${rankedCardHTML(d.ranked)}</div>` : ""}
    <div class="grid12">${masteryCardHTML(d.mastery)}${formCard(ins)}</div>
    <div class="grid12">
      ${champFeature(T("Mest spillet", "Most played"), mp, mp && `${games(mp.games)} · ${pct(mp.winrate)} winrate`)}
      ${champFeature(T("Bedst præsterende", "Best performing"), bp, bp ? `${pct(bp.winrate)} winrate · KDA ${dec(bp.kda, 2)}`
        : T("Kræver mindst 3 kampe med samme champion.", "Needs at least 3 games with the same champion."))}
      ${sessionCard(ins)}
    </div>
    <div class="grid12">
      <div class="s7 stack mrl"><div class="sec rv">${T("Seneste kampe", "Latest games")}<small data-go="history" style="cursor:pointer">${T("Se alle", "See all")} →</small></div>
        ${d.recent.map((m, i) => matchRow(m, i)).join("")}</div>
      <div class="s5 stack">
        <div class="sec rv">${T("Lige om hjørnet", "Around the corner")}</div>
        ${near.length ? `<section class="card rv near click" data-go="achievements">${near.map(({ a, p }) => `
          <div class="near-row">${medal(a)}
            <div class="near-body"><div class="near-line"><b>${esc(T(a.name, a.nameEn))}</b><span class="tag t${a.level + 1}" style="color:var(--tc)">${TIERS()[a.level]}</span></div>
              <div class="bar"><i data-w="${(p * 100).toFixed(1)}"></i></div>
              <div class="near-line small"><span>${esc(T(a.description, a.descriptionEn))}</span><span>${achValue(a, a.value)} / ${achValue(a, a.next)}</span></div></div>
          </div>`).join("")}</section>` : `<section class="card rv"><p class="muted">${T("Ingen achievements på vej lige nu.", "No achievements in progress right now.")}</p></section>`}
        ${best ? duoCard(best, "best", T("Bedste duo", "Best duo")) : ""}
        <section class="card rv click insight-teaser" data-go="insights">
          <div><h3>${T("Din spillestil", "Your playstyle")}</h3><p class="muted">${T("Radar, kalender, tidspunkter og items", "Radar, calendar, time of day and items")}</p></div>
          <span class="btn round">${svg("right")}</span>
        </section>
      </div>
    </div>`, first);
  drawFormChart(ins);
}

function dashHero(d, me, rank, ins) {
  const s = d.summary, st = d.streak && d.streak.current;
  const heroChamp = (d.mostPlayed && d.mostPlayed.champ) || (S.ambient && S.ambient.champ);
  const name = me ? me.name : isRift() ? "Summoner" : T("Beskytter af broen", "Guardian of the bridge");
  const rp = rank ? rank.progress : 0;
  const avatar = ringHTML(rp, 104, 5, "", me && me.icon ? `<img class="dh-pic" src="/img/profile/${me.icon}" alt="">` : `<img class="dh-pic logo" src="img/logo.png" alt="">`);
  const hours = s.totalDur ? Math.round(s.totalDur / 3600) : 0;
  const kpis = s.games ? `<div class="dh-kpis">
      <div class="kpi"><small>${T("Kampe", "Games")}</small><b data-count="${s.games}">0</b><span>${fmt(hours)} ${isRift() ? T("timer på Rift", "hours on the Rift") : T("timer på broen", "hours on the bridge")}</span></div>
      <div class="kpi ring-kpi">${ringHTML(s.winrate, 86, 7, s.winrate >= .5 ? "win" : "loss", `<b data-count="${s.winrate * 100}" data-fmt="pct">0%</b>`)}
        <div><small>Winrate</small><span>${s.wins} ${T("sejre", "wins")} · ${s.losses} ${T("tab", "losses")}</span></div></div>
      <div class="kpi"><small>KDA</small><b data-count="${s.kda}" data-fmt="dec2">0</b><span>${dec(s.avgK)} / ${dec(s.avgD)} / ${dec(s.avgA)}</span></div>
      <div class="kpi"><small>Streak</small><b class="${st.type === "win" ? "good" : st.type ? "bad" : ""}">${st.length || "–"}<i>${st.type === "win" ? "W" : st.type ? "L" : ""}</i></b>
        <span>${T("længste sejrsrække", "longest win streak")} ${d.streak.longestWin}</span></div>
    </div>` : "";
  return `<section class="card flat rv dash-hero">
    ${heroChamp ? `<div class="hero-art parallax" data-depth="22" style="background-image:url('${art("full", heroChamp, favSkin(heroChamp))}')"></div>` : ""}
    <div class="hero-shade"></div>
    <div class="dh-in">
      <div class="dh-who">
        <div class="dh-av" data-go="achievements" ${rank ? `data-tip="${esc(T(`Rang: **${rank.name}**${rank.next ? `\n${rank.need} achievement-levels til ${rank.next}` : ""}`, `Rank: **${rank.nameEn}**${rank.nextEn ? `\n${rank.need} achievement levels to ${rank.nextEn}` : ""}`))}"` : ""}>${avatar}${me && me.level ? `<em>${me.level}</em>` : ""}</div>
        <div class="dh-text">
          <span class="kicker">${greeting()}</span>
          <h1 class="shine">${esc(name)}</h1>
          <div class="chips">
            ${rank ? `<span class="chip rank-chip" data-go="achievements"><i class="rank-gem r${rank.index}"></i>${esc(T(rank.name, rank.nameEn))}</span>` : ""}
            ${st && st.type === "win" && st.length >= 2 ? `<span class="chip hot">🔥 ${streakText(st)}</span>` : ""}
            ${ins && ins.today.games ? `<span class="chip">${T("I dag", "Today")}: <b>${ins.today.wins}–${ins.today.games - ins.today.wins}</b></span>` : ""}
            ${d.awards && d.awards.games ? `<span class="chip" data-go="insights">${awardTag("mvp")}<b>${d.awards.mvp}</b>${awardTag("svp")}<b>${d.awards.svp}</b></span>` : ""}
            ${d.firstGame ? `<span class="chip">${T("Gemt siden", "Saved since")} ${shortDate(d.firstGame)}</span>` : ""}
          </div>
        </div>
      </div>
      ${kpis}
    </div>
  </section>`;
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? isRift() ? T("Én kamp mere?", "One more game?") : T("Godnat-ARAM?", "Late night ARAM?") : h < 10 ? T("Godmorgen", "Good morning") : h < 18 ? T("Velkommen tilbage", "Welcome back") : T("Godaften", "Good evening");
}

// Kort for en makker (bedste/værste duo) - bruges også på Indsigt
function duoCard(p, kind, label) {
  const artUrl = p.topChamp ? `--art:url('${splash(p.topChamp)}')` : "";
  const av = p.topChamp ? `<div class="av round"><img src="${icon(p.topChamp)}" alt=""></div>`
    : `<span class="duo-letter">${esc((p.name || "?").trim().charAt(0).toUpperCase())}</span>`;
  const tipText = p.topChamp ? T(`Spiller oftest ${champName(p.topChamp)} med dig (${games(p.topChampGames)})`, `Mostly plays ${champName(p.topChamp)} with you (${games(p.topChampGames)})`) : "";
  return `<section class="card flat rv duo duo-${kind}" style="${artUrl}" ${tipText ? `data-tip="${esc(tipText)}"` : ""}>
    <div class="duo-art"></div>
    <div class="duo-in"><span class="kicker">${label}</span>
      <div class="duo-body">${av}<div class="duo-who"><b>${esc(p.name)}</b><span>#${esc(p.tag)}</span></div>
        <div class="duo-wr">${Math.round(p.winrate * 100)}%</div></div>
      <div class="duo-sub"><b>${T(`${p.games} kampe sammen`, `${p.games} games together`)}</b> · <span class="good">${p.wins} ${T(p.wins === 1 ? "sejr" : "sejre", p.wins === 1 ? "win" : "wins")}</span> · <span class="bad">${p.losses} ${T("tab", p.losses === 1 ? "loss" : "losses")}</span></div>
    </div>
  </section>`;
}

addEventListener("resize", () => { if (current === "dashboard" && DB.dash && DB.dash.insights && $("#form-chart")) drawFormChart(DB.dash.insights); });
