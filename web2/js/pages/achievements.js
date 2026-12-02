// Achievements med levels (Bronze, Sølv, Guld, Platin, Diamant, Mester). Øverst din rang
// og samlede fremgang, så de achievements der er tættest på næste level, og derefter kort
// pr. kategori. Klik åbner kampen, der gav det seneste level (når det kom fra en kamp).

let achNew = new Set();
const aui = load("ach", { show: "all" });

PAGES.achievements = {
  title: () => "Achievements",
  render: dataPage("achievements", {
    key: () => JSON.stringify([S.achievementCount, S.target, LANG]),
    wait: () => { achNew = new Set(unreadToasts().map(t => t.ach || t.id.replace(/-\d+$/, ""))); ackToasts(); if (!DB.ach) paint(waitHTML()); },
    load: loadAch,
    draw: (ach, first) => drawAchievements(ach, first),
  }),
};

function achValue(a, v) {
  if (v == null) return "–";
  if (a.lower) return `${Math.floor(v)}:${p2(Math.round((v % 1) * 60))}`;   // minutter
  if (a.id === "hours") return Number.isInteger(v) ? fmt(v) : dec(v, 1);
  if (a.id === "big_kda") return dec(v, 1);
  if (a.id === "marathon") return `${Math.floor(v)} min`;
  return v >= 1e6 ? short(v) : fmt(v);
}

function achProgress(a) {
  if (a.next == null) return 1;
  const prev = a.level ? a.tiers[a.level - 1] : (a.lower ? a.tiers[0] * 1.5 : 0);
  if (a.lower) return a.value == null ? 0 : clamp((prev - a.value) / (prev - a.next));
  return clamp((a.value - prev) / (a.next - prev));
}

function drawAchievements(ach, first) {
  if (!ach.length) { paint(`<div class="empty">${T("Achievements beregnes, når appen har set din konto.", "Achievements are calculated once the app has seen your account.")}</div>`, first); return; }
  const got = ach.reduce((s, a) => s + a.level, 0), all = ach.reduce((s, a) => s + a.maxLevel, 0);
  const started = ach.filter(a => a.level).length, maxed = ach.filter(a => a.level === a.maxLevel).length;
  const p = 100 * got / all, rank = S.rank;
  const visible = ach.filter(a => aui.show === "all" || (aui.show === "on" ? a.level : !a.level));
  const cats = [...new Set(ach.map(a => a.category))];
  const catName = c => { const a = ach.find(x => x.category === c); return T(c, a.categoryEn || c); };
  const near = nearAchievements(ach, 4);
  const tierCount = TIERS().map((_, i) => ach.filter(a => a.level === i + 1).length);
  paint(`
    <section class="card rv ach-hero">
      <div class="ah-rank">${ringHTML(rank ? rank.progress : 0, 132, 7, "", `<i class="rank-gem big r${rank ? rank.index : 0}"></i>`)}</div>
      <div class="ah-main">
        <span class="kicker">${T("Din rang", "Your rank")}</span>
        <h1 class="shine">${rank ? esc(T(rank.name, rank.nameEn)) : ""}</h1>
        <p class="muted">${rank && rank.next ? T(`${rank.need} levels til ${rank.next}`, `${rank.need} levels to ${rank.nextEn}`) : T("Højeste rang nået", "Highest rank reached")}</p>
        <div class="mc-head"><span class="mc-big" data-count="${got}">${got}</span><span class="mc-of">/ ${all} levels</span><span class="mc-pct">${Math.round(p)}%</span></div>
        <div class="progress gold"><div class="fill" data-w="${Math.max(p, got ? 1.5 : 0).toFixed(1)}"></div></div>
        <div class="facts"><span><b>${started}</b> ${T(`af ${ach.length} achievements startet`, `of ${ach.length} achievements started`)}</span><span><b>${maxed}</b> ${T("på højeste level", "at the highest level")}</span></div>
      </div>
      <div class="ah-tiers">${TIERS().map((name, i) => `<div class="ah-tier t${i + 1}"><i></i><b>${tierCount[i]}</b><span>${name}</span></div>`).join("")}</div>
    </section>
    ${near.length ? `<div class="sec rv">${T("Lige om hjørnet", "Around the corner")}</div>
      <div class="achs">${near.map(({ a }) => achCard(a)).join("")}</div>` : ""}
    <div class="controls rv">${seg("ach-show", [[T("Alle", "All"), "all"], [T("Startet", "Started"), "on"], [T("Ikke startet", "Not started"), "off"]], aui.show)}
      <span class="hint">${T("Levels låses op automatisk ud fra dine gemte kampe og dit mastery", "Levels unlock automatically from your saved games and your mastery")}</span></div>
    ${cats.map(cat => {
      const list = visible.filter(a => a.category === cat);
      if (!list.length) return "";
      const done = list.reduce((s, a) => s + a.level, 0), max = list.reduce((s, a) => s + a.maxLevel, 0);
      return `<div class="sec rv">${esc(catName(cat))}<small>${done} / ${max}</small></div><div class="achs">${list.map(a => achCard(a)).join("")}</div>`;
    }).join("") || `<div class="empty">${T("Ingen achievements her.", "No achievements here.")}</div>`}`, first);
  bindSeg("ach-show", v => { aui.show = v; save("ach", aui); drawAchievements(ach, false); });
}

function achCard(a) {
  const tiers = TIERS();
  const tier = a.level ? tiers[a.level - 1] : null;
  const maxed = a.level === a.maxLevel;
  const lastDate = a.level ? a.dates[String(a.level)] : null;
  const pips = a.tiers.map((t, k) => {
    const done = k < a.level;
    const label = a.lower ? T(`under ${t} min`, `under ${t} min`) : achValue(a, t);
    const date = a.dates[String(k + 1)];
    return `<i class="pip t${k + 1}${done ? " on" : ""}" data-tip="Level ${k + 1} · ${tiers[k]}: ${esc(label)}${done && date ? `\n${T("Låst op", "Unlocked")} ${shortDate(date)}` : ""}"></i>`;
  }).join("");
  const liveNote = a.live ? `<span class="ach-live" data-tip="${T(`Følger dit nuværende mastery-mål (level ${S.target}). Hæver du målet, kan levelet gå ned igen.`, `Follows your current mastery goal (level ${S.target}). If you raise the goal, the level can go down again.`)}">${T(`Følger dit mål: level ${S.target}`, `Follows your goal: level ${S.target}`)}</span>` : "";
  const nextLine = maxed
    ? `<span class="ach-date">${a.live ? T("Højeste level", "Highest level") : `${T("Højeste level nået", "Highest level reached")} ${lastDate ? shortDate(lastDate) : ""}`}</span>`
    : `<div class="bar"><i class="tcol t${a.level + 1}" data-w="${(achProgress(a) * 100).toFixed(1)}"></i></div>
       <span class="ach-num"><b>${achValue(a, a.value)}</b> / ${a.lower ? `${T("under", "under")} ${a.next}:00` : achValue(a, a.next)}
       ${a.level < a.maxLevel ? `<span class="muted"> · ${T("næste", "next")}: ${tiers[a.level]}</span>` : ""}</span>`;
  return `<section class="card rv achv lv${a.level}${a.level ? ` t${Math.min(a.level, 6)}` : ""}${maxed ? " maxed" : ""}${achNew.has(a.id) ? " is-new" : ""}${a.gameId ? " click" : ""}" ${a.gameId ? `data-match="${a.gameId}"` : ""}>
    ${medal(a)}
    <div class="ach-body">
      <div class="ach-top"><b>${esc(T(a.name, a.nameEn))}</b>${tier ? `<span class="tag tier-tag">${tier}</span>` : ""}${achNew.has(a.id) ? `<span class="tag gold">${T("Ny", "New")}</span>` : ""}</div>
      <p>${esc(T(a.description, a.descriptionEn))}</p>
      ${nextLine}
      ${liveNote}
      <div class="pips-row">${pips}</div>
    </div>
  </section>`;
}
