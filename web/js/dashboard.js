// Dashboard: hurtigt overblik. Det vigtigste står øverst; rekorder og ARAM-statistik
// er foldet sammen, så siden ikke bliver et statistik-dashboard.

let dash = null, dashKey = "", dashReq = 0;

async function renderDashboard(fresh) {
  const key = `${S.matchesRev}:${S.matesRev}:${S.target}`;
  if (fresh || key !== dashKey) {
    dashKey = key;
    if (fresh && !dash) view.innerHTML = `<div class="empty"><div class="spinner"></div></div>`;
    const req = ++dashReq;
    let data;
    try { data = await getJSON("/api/dashboard"); }
    catch { if (req === dashReq) { dashKey = ""; retrySoon(); } return; }
    if (req !== dashReq) return;             // et nyere svar er på vej - brug ikke det gamle
    dash = data;
    if (current !== "dashboard") return;
    drawDashboard(fresh);
  } else if (fresh && dash) drawDashboard(true);
}

function drawDashboard(fresh) {
  const d = dash, s = d.summary;
  if (!s.games) {
    view.innerHTML = masteryBlock(d) + `<section class="glass empty-card">
      <h3>Ingen ARAM-kampe gemt endnu</h3>
      <p>Spil en ARAM-kamp med appen åben, så dukker dit overblik op her. Klienten giver kun de seneste ca. 20 kampe,
      så appen gemmer selv hver kamp fra nu af.</p></section>`;
    return;
  }
  const st = d.streak.current;
  const streakText = st.type ? `${st.length} ${st.type === "win" ? (st.length === 1 ? "sejr" : "sejre") : "tab"} i træk` : "–";
  const mp = d.mostPlayed, bp = d.bestPerforming;
  view.innerHTML = `
    <section class="glass hero-stats">
      <div class="hs"><small>Kampe</small><b id="hs-games">${fmt(s.games)}</b></div>
      <div class="hs"><small>Winrate</small><b class="${s.winrate >= .5 ? "good" : "bad"}">${pct(s.winrate)}</b></div>
      <div class="hs"><small>Sejre · tab</small><b>${s.wins}<span class="muted"> · </span>${s.losses}</b></div>
      <div class="hs"><small>Streak</small><b class="streak ${st.type === "win" ? "good" : "bad"}">${streakText}</b></div>
    </section>
    <div class="two-col">
      ${champCard("Mest spillet", mp, mp && `${mp.games} kampe · ${pct(mp.winrate)} winrate`)}
      ${bp ? champCard("Bedst præsterende", bp, `${pct(bp.winrate)} winrate · KDA ${dec(bp.kda, 2)}`)
           : `<div class="glass mini-champ off"><small>Bedst præsterende</small><p class="muted">Utilgængelig, indtil du har spillet mindst 3 kampe med samme champion.</p></div>`}
    </div>
    ${masteryBlock(d)}
    ${matesHTML(d)}
    <div class="section-title">Seneste kampe</div>
    ${d.recent.map((m, i) => matchRowHTML(m, i, null)).join("")}
    <details class="glass fold" ${load("folds", {}).records ? "open" : ""} data-fold="records">
      <summary>Personlige rekorder</summary>
      ${recordsHTML(d.records, true)}
    </details>
    <details class="glass fold" ${load("folds", {}).aram ? "open" : ""} data-fold="aram">
      <summary>ARAM-statistik</summary>
      ${aramStatsHTML(d)}
    </details>`;
  view.classList.toggle("calm", !fresh);
  bindMatesMore();
  $$("details[data-fold]").forEach(el => el.addEventListener("toggle", () => {
    const f = load("folds", {}); f[el.dataset.fold] = el.open; save("folds", f);
  }));
  if (fresh) countUp($("#hs-games"), s.games, 900);
  requestAnimationFrame(() => { const f = $("#dash-fill"); if (f) f.style.width = f.dataset.w; });
}

function champCard(label, c, sub) {
  if (!c) return `<div class="glass mini-champ off"><small>${label}</small><p class="muted">Utilgængelig</p></div>`;
  return `<div class="glass mini-champ" data-champ="${c.champ}" style="--art:url('${splash(c.champ, favSkin(c.champ))}')">
    <small>${label}</small>
    <div class="mc-body"><img src="${icon(c.champ)}" alt=""><div><b>${esc(champName(c.champ))}</b><span>${sub}</span></div></div>
  </div>`;
}

// "Spillet med": folk man har haft på holdet i mindst 3 gemte kampe (se stats.teammates).
let matesAll = false;
const MATES_SHOWN = 5;

function matesHTML(d) {
  const list = d.mates || [];
  const pending = d.matesPending || 0;
  const note = pending ? `<p class="muted small mates-note">Henter holdkammerater fra ${pending} ${pending === 1 ? "kamp" : "kampe"}...</p>` : "";
  if (!list.length) {
    return `<div class="section-title">Spillet med</div>
      <section class="glass mates"><p class="muted mates-empty">${pending ? "" : "Ingen endnu. Folk, du har spillet mindst 3 kampe med på samme hold, og som har været med i dine seneste 25 kampe, dukker op her."}</p>${note}</section>`;
  }
  const shown = matesAll ? list : list.slice(0, MATES_SHOWN);
  const hue = s => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
  // Bedste makker (højeste winrate, mindst 50 %) lyser guld i stedet for grønt.
  const best = list.reduce((b, p) => (p.winrate >= .5 && (!b || p.winrate > b.winrate) ? p : b), null);
  const rows = shown.map((p, i) => {
    const wr = Math.round(p.winrate * 100);
    const glow = p === best ? "m-best" : p.winrate >= .5 ? "m-up" : "m-down";
    const tip = p.topChamp
      ? `Spiller oftest ${champName(p.topChamp)} med dig (${p.topChampGames} ${p.topChampGames === 1 ? "kamp" : "kampe"}) · Sidst spillet sammen ${shortDate(p.last)}`
      : `Sidst spillet sammen ${shortDate(p.last)}`;
    const av = p.topChamp
      ? `<img class="mate-av" src="${icon(p.topChamp)}" alt="">`
      : `<span class="mate-av">${esc((p.name || "?").trim().charAt(0).toUpperCase())}</span>`;
    return `<div class="mate ${glow}${p.topChamp ? " has-art" : ""}" style="--i:${i};--h:${hue(p.name + p.tag)}${p.topChamp ? `;--art:url('${splash(p.topChamp)}')` : ""}" data-tip="${esc(tip)}">
      ${av}
      <div class="mate-name"><b>${esc(p.name)}</b><span>#${esc(p.tag)}</span></div>
      <div class="mate-rec"><b>${p.games} kampe sammen</b><span><i class="good">${p.wins} ${p.wins === 1 ? "sejr" : "sejre"}</i> · <i class="bad">${p.losses} tab</i></span></div>
      <div class="mate-wr ${p.winrate >= .5 ? "good" : "bad"}"><div class="wr-bar"><i style="width:${wr}%"></i></div><b>${wr}%</b></div>
    </div>`;
  }).join("");
  const more = list.length > MATES_SHOWN
    ? `<button class="mates-more" id="mates-more">${matesAll ? "Vis færre" : `Vis alle ${list.length}`}</button>` : "";
  return `<div class="section-title">Spillet med</div>
    ${duosHTML(list)}
    <section class="glass mates" id="mates">${rows}${more}${note}</section>`;
}

// Bedste og værste duo: højeste og laveste winrate blandt folk med mindst 3 kampe sammen.
// Ved lige winrate vinder den med flest kampe (mest sikre tal).
function duosHTML(list) {
  if (!list.length) return "";
  const best = list.reduce((b, p) => (p.winrate > b.winrate || (p.winrate === b.winrate && p.games > b.games) ? p : b));
  const worst = list.reduce((w, p) => (p.winrate < w.winrate || (p.winrate === w.winrate && p.games > w.games) ? p : w));
  const card = (p, kind, label) => {
    const art = p.topChamp ? `--art:url('${splash(p.topChamp)}')` : "";
    const av = p.topChamp ? `<img src="${icon(p.topChamp)}" alt="">`
      : `<span class="duo-letter">${esc((p.name || "?").trim().charAt(0).toUpperCase())}</span>`;
    const tip = p.topChamp ? ` data-tip="${esc(`Spiller oftest ${champName(p.topChamp)} med dig (${p.topChampGames} ${p.topChampGames === 1 ? "kamp" : "kampe"})`)}"` : "";
    return `<div class="glass duo duo-${kind}" style="${art}"${tip}>
      <small>${label}</small>
      <div class="duo-body">${av}<div class="duo-who"><b>${esc(p.name)}</b><span>#${esc(p.tag)}</span></div>
        <div class="duo-wr">${Math.round(p.winrate * 100)}%</div></div>
      <div class="duo-sub"><b>${p.games} kampe sammen</b> · <i class="good">${p.wins} ${p.wins === 1 ? "sejr" : "sejre"}</i> · <i class="bad">${p.losses} tab</i></div>
    </div>`;
  };
  return `<div class="duos${best === worst ? " one" : ""}">${card(best, "best", "Bedste duo")}${best === worst ? "" : card(worst, "worst", "Værste duo")}</div>`;
}

// "Vis alle"/"Vis færre" tegner kun listen om - ikke hele dashboardet.
function bindMatesMore() {
  const more = $("#mates-more");
  if (!more) return;
  more.addEventListener("click", () => {
    matesAll = !matesAll;
    const box = document.createElement("div");
    box.innerHTML = matesHTML(dash);
    $("#mates").replaceWith(box.querySelector(".mates"));
    $$("#mates .mate").forEach((el, i) => { if (i < MATES_SHOWN) el.style.animation = "none"; });
    bindMatesMore();
  });
}

function masteryBlock(d) {
  const m = d.mastery, p = m.total ? Math.round(100 * m.done / m.total) : 0;
  return `<section class="glass mastery-mini" data-goto="champions" title="Åbn champions">
    <div class="mm-head"><span><b class="big-sm">${m.done}</b> / ${m.total} champions på mastery ${m.target}</span><span class="pct-sm">${p}%</span></div>
    <div class="progress"><div class="fill" id="dash-fill" data-w="${Math.max(p, m.done ? 1.5 : 0)}%"></div></div>
    <div class="facts"><span>Mangler <b>${m.total - m.done}</b></span></div>
  </section>`;
}

function recordsHTML(r, withChamp) {
  if (!r || !r.bestKda) return `<p class="muted">Ingen kampe endnu.</p>`;
  const cell = (label, value, m) => `<div class="rec" ${m ? `data-match="${m.id}" data-tip="${esc(champName(m.champ))} · ${m.k}/${m.d}/${m.a} · ${shortDate(m.time)}"` : ""}>
    ${withChamp && m ? `<img src="${icon(m.champ)}" alt="">` : ""}<div><small>${label}</small><b>${value}</b></div></div>`;
  return `<div class="recs">
    ${cell("Flest kills", r.mostKills.value, r.mostKills)}
    ${cell("Mest skade", fmt(r.mostDamage.value), r.mostDamage)}
    ${cell("Bedste KDA", dec(r.bestKda.value, 2), r.bestKda)}
    ${r.mostAssists && !withChamp ? cell("Flest assists", r.mostAssists.value, r.mostAssists) : ""}
    ${cell("Længste win streak", r.longestWinStreak, null)}
    ${r.longestRun != null ? cell("Flest i træk med den", r.longestRun, null) : ""}
  </div>`;
}

function aramStatsHTML(d) {
  const r = d.rerolls;
  const since = d.firstGame ? `Statistikken bygger på ${fmt(d.summary.games)} gemte kampe siden ${shortDate(d.firstGame)} med ${d.champions} forskellige champions.` : "";
  if (!r) return `<p class="muted">${since}</p><p class="muted">Reroll- og bænk-statistik er utilgængelig endnu. Klienten gemmer ikke rerolls,
    så appen registrerer dem selv under champ select fra nu af.</p>`;
  const list = arr => arr.length ? arr.map(x => `<span class="chip" data-champ="${x.champ}"><img src="${icon(x.champ)}" alt="">${esc(champName(x.champ))} <b>${x.count}</b></span>`).join("") : `<span class="muted">Ingen endnu</span>`;
  return `<p class="muted">${since}</p>
    <div class="recs">
      <div class="rec"><div><small>Champ selects registreret</small><b>${r.champSelects}</b></div></div>
      <div class="rec"><div><small>Rerolls brugt</small><b>${r.withRerolls ? r.used : "–"}</b></div></div>
      <div class="rec"><div><small>Rerolls pr. kamp</small><b>${r.avg == null ? "–" : dec(r.avg, 1)}</b></div></div>
      <div class="rec"><div><small>Valgt fra bænken</small><b>${r.fromBenchCount}</b></div></div>
    </div>
    ${r.withRerolls ? "" : `<p class="muted small">Ingen af de registrerede champ selects tillod rerolls (fx ARAM: Mayhem), så gennemsnittet er utilgængeligt.</p>`}
    <div class="chip-label">Oftest rerollet væk</div><div class="chips">${list(r.topRerolledAway)}</div>
    <div class="chip-label">Oftest taget fra bænken</div><div class="chips">${list(r.topFromBench)}</div>`;
}

view.addEventListener("click", e => { const g = e.target.closest("[data-goto]"); if (g) setTab(g.dataset.goto); });
