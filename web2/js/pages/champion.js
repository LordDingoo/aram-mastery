// Champion-siden: stort banner med championens splash og mastery, og fire faner -
// Oversigt (tal mod dit eget snit, spillestil, rekorder), Udvikling (grafer), Skins
// (galleri med alle skins og hvor meget du har spillet med hvert) og Kampe.

let cd = null;
const RADAR_AXES = () => isRift() ? [["kills", "Kills", "/10 min"], ["dmg", T("Skade", "Damage"), "/min"], ["assists", "Assists", "/10 min"],
  ["vision", "Vision", "/min"], ["cs", "Minions", "/min"], ["survival", T("Overlevelse", "Survival"), ""]] : [["kills", "Kills", "/10 min"], ["dmg", T("Skade", "Damage"), "/min"], ["assists", "Assists", "/10 min"],
  ["heal", "Heal", "/min"], ["taken", "Tank", "/min"], ["survival", T("Overlevelse", "Survival"), ""]];

function radarLabels(r) {
  return RADAR_AXES().map(([k, name, unit]) => ({ name,
    value: !r ? "" : k === "survival" ? `${dec(r.raw.deaths, 1)} ${T("dødsfald", "deaths")}` : `${k === "cs" || k === "vision" ? dec(r.raw[k], 1) : k === "kills" || k === "assists" ? dec(r.raw[k], 1) : fmt(r.raw[k])} ${unit}` }));
}
const radarAxes = r => r && RADAR_AXES().map(([k]) => r.axes[k]);

PAGES.champ = {
  title: id => champName(id),
  render: dataPage("champ", {
    key: id => JSON.stringify([id, S.matchesRev, S.detailsRev, S.target, LANG, champ(id) && [champ(id).level, champ(id).points, champ(id).until]]),
    wait: id => { cd = null; window.heroSkin = undefined; drawChampion(id, null, true); },
    load: id => getJSON(`/api/champ/${id}`),
    draw: (d, first, id) => { cd = d; if (window.heroSkin === undefined) window.heroSkin = d.favorite; drawChampion(id, d, false); setBackdrop("champ", id); },
  }),
};

let heroKey = "";

function drawChampion(id, d, first) {
  const c = champ(id);
  setHeader(c.name, "");
  const skin = window.heroSkin ?? favSkin(id);
  const st = champState(c);
  const key = JSON.stringify([id, c.level, c.points, c.until, c.owned, S.target, LANG]);
  // Banneret tegnes kun om, når noget i det har ændret sig - ellers kun indholdet under det.
  if (first || key !== heroKey || !$("#champ-body")) {
    heroKey = key;
    const roles = rolesOf(id).map(roleName);
    const title = (d && d.title) || STATIC.titles[id] || "";
    const names = S.overview.map(x => champName(x)).sort((a, b) => a.localeCompare(b, locale()));
    const frac = Math.round((c.progress || 0) * 100);
    paint(`
      <div class="detail-top rv">
        <button class="back" id="back">${svg("back")}${T("Tilbage", "Back")}</button>
        <div class="switcher">
          <button class="btn round" id="prev" data-tip="${T("Forrige champion", "Previous champion")}">${svg("left")}</button>
          <label class="field">${svg("search")}<input id="switch" list="champ-names" placeholder="${T("Skift champion", "Switch champion")}" spellcheck="false"></label>
          <datalist id="champ-names">${names.map(n => `<option value="${esc(n)}">`).join("")}</datalist>
          <button class="btn round" id="next" data-tip="${T("Næste champion", "Next champion")}">${svg("right")}</button>
        </div>
      </div>
      <section class="card flat rv champ-hero ${st.cls}">
        <div class="hero-art parallax" id="ch-art" data-depth="26" data-url="${art("full", id, skin)}" style="background-image:url('${art("full", id, skin)}')"></div>
        <div class="hero-shade"></div>
        <div class="ch-in">
          <div class="ch-left">
            <span class="kicker">${esc([title, ...roles].filter(Boolean).join("  ·  "))}</span>
            <h1 class="shine">${esc(c.name)}</h1>
            <div class="chips">
              ${st.done ? `<span class="chip done-chip">✓ ${T("Målet er nået", "Goal reached")}</span>` : !c.owned ? `<span class="chip">${T("Ikke ejet", "Not owned")}</span>`
                : `<span class="chip">${st.sub}</span>`}
              <span class="chip" id="skin-chip" hidden></span>
            </div>
          </div>
          <div class="ch-mastery">
            ${c.level ? `<img class="ch-crest" src="${crestImg(c.level)}" alt="">` : ""}
            <div class="ch-mbody">
              <div class="ch-lvl"><small>Mastery level</small><b>${c.level}</b></div>
              <div class="bar ${st.done ? "win" : st.needsMark ? "hex" : ""}"><i data-w="${frac}"></i></div>
              <div class="ch-pts"><span><b>${fmt(c.points)}</b> ${T("point", "points")}</span>
                <span>${c.until > 0 ? `${fmt(c.until)} ${T("til level", "to level")} ${c.level + 1}` : c.marks ? (c.marks === 1 ? T("Kræver et S-", "Needs an S-") : T(`Kræver ${c.marks}× S-`, `Needs ${c.marks}× S-`)) : ""}</span></div>
            </div>
          </div>
        </div>
      </section>
      <div id="champ-body" class="stack">${waitHTML()}</div>`, first);
    $("#back").addEventListener("click", goBack);
    const order = window.champOrder && window.champOrder.includes(id) ? window.champOrder
      : [...S.overview].sort((a, b) => champName(a).localeCompare(champName(b), locale()));
    const step = k => { const i = order.indexOf(id); go(`champ/${order[(i + k + order.length) % order.length]}`); };
    $("#prev").addEventListener("click", () => step(-1));
    $("#next").addEventListener("click", () => step(1));
    $("#switch").addEventListener("change", e => {
      const want = e.target.value.trim().toLowerCase();
      const hit = S.overview.find(x => champName(x).toLowerCase() === want);
      if (hit) go(`champ/${hit}`);
    });
  }
  if (!d) return;
  setHeroSkin(id, d, skin, false);
  const had = !!$("#champ-tab");
  const tabs = [[T("Oversigt", "Overview"), "overview"], [T("Udvikling", "Trend"), "trend"], [`Skins <small>${d.skins.filter(s => s.owned && !s.base).length}/${Math.max(0, d.skins.length - 1)}</small>`, "skins"],
    [`${T("Kampe", "Games")} <small>${d.matches.length}</small>`, "games"]];
  ui.champTab = ui.champTab || "overview";
  $("#champ-body").innerHTML = `<div class="tabs-row rv">${seg("champ-tabs", tabs, ui.champTab)}</div><div id="champ-tab" class="stack mrl"></div>`;
  bindSeg("champ-tabs", v => { ui.champTab = v; save("ui", ui); drawChampTab(id, true); });
  hydrate($("#champ-body"), !had);
  drawChampTab(id, !had);
}

// Viser et skin i banneret (og i baggrunden) og skriver dets navn
function setHeroSkin(id, d, sid, swap) {
  const s = d.skins.find(x => x.id === sid);
  const chip = $("#skin-chip");
  if (chip) {
    chip.hidden = !s || s.base;
    if (s) chip.innerHTML = `${d.favoriteLearned && sid === d.favorite ? T("Mest brugte skin", "Most used skin") : "Skin"}: <b>${esc(s.name)}</b>`;
  }
  const url = art("full", id, sid), a = $("#ch-art");
  if (!a || a.dataset.url === url) return;
  a.dataset.url = url;
  const pre = new Image();
  pre.onload = () => { if (a.dataset.url !== url) return; a.style.backgroundImage = `url("${url}")`; if (swap) { a.classList.remove("swap"); void a.offsetWidth; a.classList.add("swap"); } };
  pre.src = url;
}

function emptyChamp(c) {
  return `<section class="card rv empty"><h3>${isRift() ? T(`Ingen gemte Rift-kampe med ${c.name}`, `No saved Rift games with ${c.name}`) : T(`Ingen gemte ARAM-kampe med ${c.name}`, `No saved ARAM games with ${c.name}`)}</h3>
    <p>${T(`Spil en kamp med ${c.name}, mens appen er åben, så dukker statistik, grafer og match history op her.`,
      `Play a game with ${c.name} while the app is open, and stats, charts and match history show up here.`)}</p></section>`;
}

function deltaTag(now, base, { pp = false, lower = false } = {}) {
  if (now == null || base == null || !isFinite(now) || !isFinite(base) || !base) return "";
  const diff = pp ? (now - base) * 100 : (now / base - 1) * 100;
  if (Math.abs(diff) < 1) return "";
  const good = lower ? diff < 0 : diff > 0;
  return `<em class="delta ${good ? "good" : "bad"}" data-tip="${T("Mod dit snit på alle champions", "Compared to your average on all champions")}">${diff > 0 ? "▲" : "▼"} ${Math.abs(Math.round(diff))}${pp ? T(" pp", " pts") : "%"}</em>`;
}

function drawChampTab(id, animate) {
  const box = $("#champ-tab"), d = cd, s = d.summary, c = champ(id), o = d.overall || {};
  const tab = ui.champTab;
  if (tab === "skins") { box.innerHTML = skinsHTML(id, d); hydrate(box, animate); bindSkins(id, d); return; }
  if (!d.matches.length) { box.innerHTML = emptyChamp(c); hydrate(box, animate); return; }
  if (tab === "games") {
    box.innerHTML = `<div class="list-head rv">${games(d.matches.length)} · ${T("nyeste først", "newest first")}</div>` + d.matches.map((m, i) => matchRow(m, i)).join("");
    hydrate(box, animate);
    return;
  }
  if (tab === "trend") {
    ui.champChart = ui.champChart || "winrate";
    const recent = d.matches.slice(0, 30).reverse();
    const st = d.streak;
    box.innerHTML = `
      <section class="card rv">
        <div class="card-h"><h3 id="chart-title"></h3>${seg("chart-pick", [["Winrate", "winrate"], ["KDA", "kda"], [T("Skade", "Damage"), "dmg"]], ui.champChart)}</div>
        <div id="chart" class="chart-box"></div>
      </section>
      <section class="card rv">
        <div class="card-h"><h3>${T("Seneste præstationer", "Recent results")}</h3>
          <span class="hint">${T("Nu", "Now")}: ${streakText(st.current)} · ${T("længste sejrsrække", "longest win streak")} ${st.longestWin} · ${T("længste tabsrække", "longest losing streak")} ${st.longestLoss}</span></div>
        <div class="strip">${recent.map(m => `<i class="${m.win ? "w" : "l"}" data-match="${m.id}" data-tip="${m.win ? T("Sejr", "Victory") : T("Tab", "Defeat")} · ${m.k}/${m.d}/${m.a} · ${shortDate(m.time)}">${m.win ? T("S", "W") : T("T", "L")}</i>`).join("")}</div>
        <p class="hint" style="margin-top:9px">${T(`De seneste ${recent.length} kampe, ældste til venstre.`, `The latest ${recent.length} games, oldest on the left.`)}</p>
      </section>`;
    bindSeg("chart-pick", v => { ui.champChart = v; save("ui", ui); drawChampChart(); });
    hydrate(box, animate);
    drawChampChart();
    return;
  }
  // Oversigt
  const r = d.records;
  const tiles = [
    [T("Kampe", "Games"), fmt(s.games), `${s.wins} ${T("sejre", "wins")} · ${s.losses} ${T("tab", "losses")}`, "", ""],
    ["Winrate", pct(s.winrate), "", s.winrate >= .5 ? "good" : "bad", deltaTag(s.winrate, o.winrate, { pp: true })],
    [T("Gns. KDA", "Avg. KDA"), dec(s.kda, 2), `${dec(s.avgK)} / ${dec(s.avgD)} / ${dec(s.avgA)}`, "gold", deltaTag(s.kda, o.kda)],
    [T("Gns. skade", "Avg. damage"), fmt(s.avgDmg), T("til champions", "to champions"), "", deltaTag(s.avgDmg, o.avgDmg)],
    d.awards && d.awards.games
      ? ["MVP / SVP", `<span class="mvpc">${d.awards.mvp}</span><i>/</i><span class="svpc">${d.awards.svp}</span>`, T(`score ${dec(d.awards.avgScore, 1)} · nr. ${dec(d.awards.avgRank, 1)} på holdet i snit`, `score ${dec(d.awards.avgScore, 1)} · #${dec(d.awards.avgRank, 1)} on the team on average`), "", ""]
      : [T("Gns. varighed", "Avg. duration"), dur(s.avgDur), `${longDur(s.totalDur)} ${T("i alt", "in total")}`, "", ""],
    d.rift ? [T("Minions pr. minut", "Minions per minute"), dec(d.rift.csMin, 1), `${dec(d.rift.visionMin, 1)} ${T("vision pr. minut", "vision per minute")}`, "", ""]
      : ["Penta / quadra", `${s.pentas} / ${s.quadras}`, `${s.triples} triple kills`, "", ""],
  ];
  const style = d.style || {};
  const styleRows = [[T("Skade", "Damage"), style.damage], [T("Holdbarhed", "Durability"), style.durability], ["Crowd control", style.crowdControl],
    [T("Mobilitet", "Mobility"), style.mobility], ["Utility", style.utility]].filter(x => x[1] != null);
  box.innerHTML = `
    <div class="grid12">
      <div class="s8 stack">
        <div class="tiles">${tiles.map(([label, value, sub, cls, delta]) => `
          <section class="card rv tile-stat"><span class="kicker">${label}</span><b class="num ${cls}">${value}</b>${delta}${sub ? `<span class="hint">${sub}</span>` : ""}</section>`).join("")}</div>
        <div class="sec rv">${T("Personlige rekorder", "Personal records")}</div>
        ${recordsHTML(r, false)}
      </div>
      <div class="s4 stack">
        <section class="card rv radar-card">
          <div class="card-h"><h3>${T("Spillestil", "Playstyle")}</h3><span class="hint legend"><i class="lg gold"></i>${esc(c.name)} <i class="lg hex"></i>${T("dit snit", "your average")}</span></div>
          ${radarSVG([{ axes: radarAxes(d.radarAll), cls: "hex" }, { axes: radarAxes(d.radar), cls: "gold" }], radarLabels(d.radar), 300)}
        </section>
        ${styleRows.length ? `<section class="card rv">
          <div class="card-h"><h3>${T("Riots profil", "Riot's profile")}</h3><span class="tag ${style.damageType === "kMagic" ? "violet" : style.damageType === "kPhysical" ? "gold" : "hex"}">${{ kMagic: "AP", kPhysical: "AD", kMixed: "AD/AP" }[style.damageType] || ""}</span></div>
          ${styleRows.map(([label, v]) => `<div class="style-row"><span>${label}</span><div class="style-pips">${[1, 2, 3].map(n => `<i class="${n <= v ? "on" : ""}"></i>`).join("")}</div></div>`).join("")}
        </section>` : ""}
      </div>
    </div>`;
  hydrate(box, animate);
}

function drawChampChart() {
  const d = cd, pts = d.series;
  const titles = { winrate: T("Winrate over tid", "Win rate over time"), kda: T("KDA pr. kamp", "KDA per game"), dmg: T("Skade til champions pr. kamp", "Damage to champions per game") };
  $("#chart-title").textContent = titles[ui.champChart];
  const el = $("#chart");
  if (pts.length < 2) {
    el.innerHTML = `<p class="muted center" style="padding:50px 0">${T("Spil mindst 2 kampe med championen for at se udviklingen.", "Play at least 2 games with the champion to see the trend.")}</p>`;
    return;
  }
  const label = p => `${p.win ? T("Sejr", "Victory") : T("Tab", "Defeat")} · ${shortDate(p.time)} · ${T("klik for kampen", "click for the game")}`;
  if (ui.champChart === "winrate") {
    chart(el, pts.map((p, i) => ({ y: p.winrate, label: `${T("Efter", "After")} ${games(i + 1)} · ${label(p)}`, axis: shortDate(p.time), id: p.id, win: p.win })),
      { yMin: 0, yMax: 1, yFormat: v => `${Math.round(v * 100)}%`, ref: .5, height: 260 });
  } else if (ui.champChart === "kda") {
    chart(el, pts.map(p => ({ y: p.kda, label: label(p), axis: shortDate(p.time), id: p.id, win: p.win })), { yFormat: v => dec(v, 1), height: 260, color: "hex" });
  } else {
    chart(el, pts.map(p => ({ y: p.dmg, label: label(p), axis: shortDate(p.time), id: p.id, win: p.win })), { kind: "bars", height: 260 });
  }
}

// ---- skins

const RARITY = { kEpic: "Epic", kLegendary: "Legendary", kMythic: "Mythic", kUltimate: "Ultimate", kTranscendent: "Transcendent", kExalted: "Exalted" };

function skinsHTML(id, d) {
  const list = [...d.skins].sort((a, b) => (b.games - a.games) || (b.owned - a.owned) || (a.id - b.id));
  const owned = d.skins.filter(s => s.owned && !s.base).length;
  return `<div class="list-head rv">${T(`Du ejer ${owned} af ${d.skins.length - 1} skins. Klik på et skin for at se det i banneret.`,
      `You own ${owned} of ${d.skins.length - 1} skins. Click a skin to see it in the banner.`)}</div>
    <div class="skins">${list.map((s, i) => `
      <div class="skin tilt rv${s.owned ? "" : " locked"}${s.id === (window.heroSkin || id * 1000) ? " sel" : ""}" data-skin="${s.id}" data-tilt="7" style="--i:${Math.min(i, 14)}">
        <img src="${splash(id, s.id)}" alt="" loading="lazy"><div class="cc-glare"></div>
        <div class="skin-top">${RARITY[s.rarity] ? `<span class="tag ${s.rarity === "kEpic" ? "hex" : "gold"}">${RARITY[s.rarity]}</span>` : "<span></span>"}
          ${s.owned ? "" : `<span class="tag">${T("Ikke ejet", "Not owned")}</span>`}</div>
        <div class="skin-bot"><b>${esc(s.base ? T("Standard", "Default") : s.name)}</b>
          <span>${s.games ? `${games(s.games)} · <i class="${s.wins / s.games >= .5 ? "good" : "bad"}">${pct(s.wins / s.games)}</i>` : s.owned ? T("Ikke spillet endnu", "Not played yet") : ""}</span></div>
      </div>`).join("")}</div>`;
}

function bindSkins(id, d) {
  $$("#champ-tab .skin").forEach(el => el.addEventListener("click", () => {
    const sid = +el.dataset.skin;
    window.heroSkin = sid;
    $$("#champ-tab .skin").forEach(x => x.classList.toggle("sel", x === el));
    setHeroSkin(id, d, sid, true);
    setBackdrop("champ", id);
    view.scrollTo({ top: 0, behavior: "smooth" });
  }));
}

// Rekorder som små kort, der åbner kampen (bruges også på Indsigt)
function recordsHTML(r, withChamp) {
  if (!r || !r.bestKda) return `<p class="muted rv">${T("Ingen kampe endnu.", "No games yet.")}</p>`;
  const cell = (label, value, m) => `<section class="card rv rec${m ? " click" : ""}" ${m ? `data-match="${m.id}" data-tip="${esc(champName(m.champ))} · ${m.k}/${m.d}/${m.a} · ${shortDate(m.time)}"` : ""}>
    ${withChamp && m ? `<div class="av"><img src="${icon(m.champ)}" alt=""></div>` : ""}<div><span class="kicker">${label}</span><b class="num">${value}</b></div></section>`;
  return `<div class="recs">
    ${cell(T("Flest kills", "Most kills"), r.mostKills.value, r.mostKills)}
    ${cell(T("Mest skade", "Most damage"), fmt(r.mostDamage.value), r.mostDamage)}
    ${cell(T("Bedste KDA", "Best KDA"), dec(r.bestKda.value, 2), r.bestKda)}
    ${r.mostAssists ? cell(T("Flest assists", "Most assists"), r.mostAssists.value, r.mostAssists) : ""}
    ${cell(T("Længste sejrsrække", "Longest win streak"), r.longestWinStreak, null)}
    ${r.longestRun != null ? cell(T("Flest i træk med den", "Most in a row with it"), r.longestRun, null) : ""}
  </div>`;
}

addEventListener("resize", () => { if (current.startsWith("champ:") && cd && ui.champTab === "trend" && $("#chart")) drawChampChart(); });
