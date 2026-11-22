// Achievements med levels (Bronze, Sølv, Guld, Platin, Diamant, Mester).
// Øverst: samlet fremgang. Derefter kort pr. kategori: ikon med level-farvet ring,
// navn, næste mål, fremgangsbjælke og prikker for hvert level. Klik åbner kampen,
// der gav det seneste level (når det kom fra en kamp).

const TIER_NAMES = ["Bronze", "Sølv", "Guld", "Platin", "Diamant", "Mester"];
let ach = null, achKey = "", achNew = new Set(), achReq = 0;
const aui = load("ach", { show: "all" });

async function renderAchievements(fresh) {
  const key = JSON.stringify(S.achievementCount);
  if (fresh || key !== achKey) {
    achKey = key;
    if (fresh && !ach) view.innerHTML = `<div class="empty"><div class="spinner"></div></div>`;
    const req = ++achReq;
    let data;
    try { data = (await getJSON("/api/achievements")).achievements; }
    catch { if (req === achReq) { achKey = ""; retrySoon(); } return; }
    if (req !== achReq) return;
    ach = data;
    if (current !== "achievements") return;
    if (fresh) { achNew = new Set(unreadToasts().map(t => t.id.replace(/-\d+$/, ""))); ackToasts(); }
    drawAchievements(fresh);
  }
}

function achValue(a, v) {
  if (v == null) return "–";
  if (a.lower) return `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, "0")}`;   // minutter
  if (a.id === "hours") return Number.isInteger(v) ? fmt(v) : v.toFixed(1).replace(".", LANG === "en" ? "." : ",");
  if (a.id === "big_kda") return v.toFixed(1);
  if (a.id === "marathon") return `${Math.floor(v)} min`;
  return fmt(v);
}

function achProgress(a) {
  if (a.next == null) return 1;
  const prev = a.level ? a.tiers[a.level - 1] : (a.lower ? a.tiers[0] * 1.5 : 0);
  if (a.lower) return a.value == null ? 0 : Math.max(0, Math.min(1, (prev - a.value) / (prev - a.next)));
  return Math.max(0, Math.min(1, (a.value - prev) / (a.next - prev)));
}

function drawAchievements(fresh) {
  if (!ach.length) { view.innerHTML = `<div class="empty">Achievements beregnes, når appen har forbindelse til klienten.</div>`; return; }
  const got = ach.reduce((s, a) => s + a.level, 0), all = ach.reduce((s, a) => s + a.maxLevel, 0);
  const started = ach.filter(a => a.level).length, maxed = ach.filter(a => a.level === a.maxLevel).length;
  const p = Math.round(100 * got / all);
  const visible = ach.filter(a => aui.show === "all" || (aui.show === "on" ? a.level : !a.level));
  const cats = [...new Set(ach.map(a => a.category))];
  view.innerHTML = `
    <section class="glass summary ach-summary">
      <div class="summary-head"><span class="big" id="ach-got">${got}</span><span class="of">/ ${all} levels</span><span class="pct">${p}%</span></div>
      <div class="progress gold"><div class="fill" id="ach-fill"></div></div>
      <div class="facts"><span><b>${started}</b> af ${ach.length} achievements startet</span><span><b>${maxed}</b> på højeste level</span>
        <span class="tier-legend">${TIER_NAMES.map((t, i) => `<i class="t${i + 1}" title="Level ${i + 1}: ${t}"></i>`).join("")}</span></div>
    </section>
    <div class="controls">${seg("ach-show", [["Alle", "all"], ["Startet", "on"], ["Ikke startet", "off"]], aui.show)}
      <span class="muted small">Levels låses op automatisk ud fra dine gemte kampe og dit mastery</span></div>
    ${cats.map(cat => {
      const list = visible.filter(a => a.category === cat);
      if (!list.length) return "";
      return `<div class="section-title">${cat}</div><div class="achs">${list.map((a, i) => achCard(a, i)).join("")}</div>`;
    }).join("") || `<div class="empty">Ingen achievements her.</div>`}`;
  bindSeg("ach-show", v => { aui.show = v; save("ach", aui); drawAchievements(false); });
  if (fresh) countUp($("#ach-got"), got, 900);
  requestAnimationFrame(() => { $("#ach-fill").style.width = `${Math.max(p, got ? 1.5 : 0)}%`; });
}

function achCard(a, i) {
  const tier = a.level ? TIER_NAMES[a.level - 1] : null;
  const maxed = a.level === a.maxLevel;
  const lastDate = a.level ? a.dates[String(a.level)] : null;
  const pips = a.tiers.map((t, k) => {
    const done = k < a.level;
    const label = (a.lower ? `under ${t} min` : achValue(a, t));
    const date = a.dates[String(k + 1)];
    return `<i class="pip t${k + 1}${done ? " on" : ""}" data-tip="Level ${k + 1} · ${TIER_NAMES[k]}: ${esc(label)}${done && date ? `\nLåst op ${shortDate(date)}` : ""}"></i>`;
  }).join("");
  const liveNote = a.live ? `<span class="ach-live" data-tip="Følger dit nuværende mastery-mål (level ${S.target}). Hæver du målet, kan levelet gå ned igen.">Følger dit mål: level ${S.target}</span>` : "";
  const nextLine = maxed
    ? `<span class="ach-date">${a.live ? "Højeste level" : `Højeste level nået ${lastDate ? shortDate(lastDate) : ""}`}</span>`
    : `<div class="ach-prog t${a.level + 1}"><i style="width:${(achProgress(a) * 100).toFixed(1)}%"></i></div>
       <span class="ach-num">${achValue(a, a.value)} / ${a.lower ? `under ${a.next}:00` : achValue(a, a.next)}
       ${a.level ? `<span class="muted"> · næste: ${TIER_NAMES[a.level]}</span>` : ""}</span>`;
  return `<div class="glass achv lv${a.level}${maxed ? " maxed" : ""}${achNew.has(a.id) ? " is-new" : ""}" style="--i:${i}" ${a.gameId ? `data-match="${a.gameId}"` : ""}>
    <span class="ach-icon">${achIcon(a.icon)}${a.level ? `<em>${a.level}</em>` : ""}</span>
    <div class="ach-body">
      <div class="ach-top"><b>${esc(a.name)}</b>${tier ? `<span class="tier-tag t${a.level}">${tier}</span>` : ""}${achNew.has(a.id) ? `<span class="new-tag">Ny</span>` : ""}</div>
      <p>${esc(a.description)}</p>
      ${nextLine}
      ${liveNote}
      <div class="pips">${pips}</div>
    </div>
  </div>`;
}
