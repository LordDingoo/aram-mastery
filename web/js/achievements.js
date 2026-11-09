// Achievements: samlet procent øverst, derefter kort pr. kategori med ikon, fremgang og
// datoen de blev låst op. Kamp-baserede achievements kan åbnes på den kamp der låste dem op.

let ach = null, achKey = "";

async function renderAchievements(fresh) {
  const key = JSON.stringify(S.achievementCount);
  if (fresh || key !== achKey) {
    achKey = key;
    if (fresh && !ach) view.innerHTML = `<div class="empty"><div class="spinner"></div></div>`;
    try { ach = (await getJSON("/api/achievements")).achievements; } catch { achKey = ""; return; }
    if (current !== "achievements") return;
    drawAchievements();
  }
}

function drawAchievements() {
  if (!ach.length) { view.innerHTML = `<div class="empty">Achievements beregnes, når appen har forbindelse til klienten.</div>`; return; }
  const got = ach.filter(a => a.unlocked).length, p = Math.round(100 * got / ach.length);
  const cats = [...new Set(ach.map(a => a.category))];
  const fmtGoal = n => n >= 1000 ? fmt(n) : n;
  view.innerHTML = `
    <section class="glass summary ach-summary">
      <div class="summary-head"><span class="big">${got}</span><span class="of">/ ${ach.length} achievements låst op</span><span class="pct">${p}%</span></div>
      <div class="progress gold"><div class="fill" id="ach-fill"></div></div>
      <div class="facts"><span>Låses op automatisk ud fra dine gemte ARAM-kampe og dit mastery.</span></div>
    </section>
    ${cats.map(cat => `
      <div class="section-title">${cat}</div>
      <div class="achs">${ach.filter(a => a.category === cat).map((a, i) => {
        const frac = Math.min(a.progress / a.goal, 1);
        return `<div class="glass achv ${a.unlocked ? "on" : "off"}" style="--i:${i}" ${a.gameId ? `data-match="${a.gameId}" data-tip="Klik for kampen, der låste det op"` : ""}>
          <span class="ach-icon">${achIcon(a.icon)}</span>
          <div class="ach-body">
            <b>${esc(a.name)}</b><p>${esc(a.description)}</p>
            ${a.unlocked
              ? `<span class="ach-date">Låst op ${shortDate(a.unlocked)}</span>`
              : `<div class="ach-prog"><i style="width:${(frac * 100).toFixed(1)}%"></i></div><span class="ach-num">${fmtGoal(a.progress)} / ${fmtGoal(a.goal)}</span>`}
          </div>
        </div>`;
      }).join("")}</div>`).join("")}`;
  requestAnimationFrame(() => { $("#ach-fill").style.width = `${Math.max(p, got ? 1.5 : 0)}%`; });
}
