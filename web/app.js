// ARAM Mastery - brugerfladen. Henter tilstand fra den lokale server hvert sekund
// og tegner kun det om, der faktisk har ændret sig (så hover og animationer ikke afbrydes).

const TOKEN = new URLSearchParams(location.search).get("t") || "";
const HOVER_DELAY = 650;          // ms musen skal hvile på en champion før bølgen kommer
const $ = (sel, root = document) => root.querySelector(sel);
const view = $("#view");

let S = null;                     // seneste tilstand fra serveren
let lastJson = "";
let current = "";                 // hvilken visning der er tegnet
let gridKey = "";                 // hvad gitteret sidst blev tegnet med
let detailChamp = null, detailData = null, detailRev = -1;
const ui = load("ui", { q: "", filter: "todo", sort: "high" });

// ---------------------------------------------------------------- hjælpere

function load(key, fallback) {
  try { return Object.assign(fallback, JSON.parse(localStorage.getItem(key) || "{}")); }
  catch { return fallback; }
}
function save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
const fmt = n => Math.round(n).toLocaleString("da-DK");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const icon = id => `/img/icon/${id}`;
const splash = (id, skin) => `/img/splash/${id}/${skin || 0}`;
const item = id => `/img/item/${id}`;
const champ = id => S.champs[String(id)];
const dateText = ms => {
  const d = new Date(ms), p = n => String(n).padStart(2, "0");
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const dur = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const longDur = s => { const m = Math.round(s / 60), h = Math.floor(m / 60); return h ? `${h} t ${m % 60} min` : `${m} min`; };

async function post(data) {
  try {
    const r = await fetch("/api/settings", { method: "POST", headers: { "X-Token": TOKEN }, body: JSON.stringify(data) });
    if (r.ok) { S = await r.json(); lastJson = ""; render(); }
  } catch {}
}

function countUp(el, to, ms = 1100) {
  const t0 = performance.now();
  const step = now => {
    const t = Math.min((now - t0) / ms, 1), e = 1 - Math.pow(1 - t, 3);
    el.textContent = fmt(to * e);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------- polling

async function poll() {
  try {
    const text = await (await fetch("/api/state", { cache: "no-store" })).text();
    if (text !== lastJson) { lastJson = text; S = JSON.parse(text); render(); }
  } catch {}
  setTimeout(poll, 1000);
}

// ---------------------------------------------------------------- top + valg af visning

function render() {
  if (!S) return;
  document.body.classList.toggle("connected", !!S.connected);
  $("#status").textContent = S.status || "";
  if (S.target) $("#target").textContent = S.target;
  if (S.settings) $("#ontop").checked = !!S.settings.onTop;
  if (S.version) document.title = `ARAM Mastery ${S.version}`;

  let next = "waiting";
  if (S.connected) {
    if (detailChamp && champ(detailChamp)) next = "detail";
    else if (S.build) next = "ingame";
    else if (S.sections && S.sections.length) next = "select";
    else next = "overview";
  }
  const fresh = next !== current;
  if (fresh) { current = next; gridKey = ""; hideWave(true); view.scrollTop = 0; }
  ({ waiting: renderWaiting, overview: renderOverview, select: renderSelect,
     ingame: renderIngame, detail: renderDetail })[next](fresh);
  if (fresh) { view.classList.remove("view-enter"); void view.offsetWidth; view.classList.add("view-enter"); }
  setAmbient(next);
}

function setAmbient(which) {
  const amb = $("#ambient"), img = $(".ambient-img", amb);
  let url = null, sharp = false;
  if (which === "ingame" && S.build && S.build.champ_id) { url = splash(S.build.champ_id, S.build.skin); sharp = true; }
  else if (which === "detail") url = splash(detailChamp, detailData ? detailData.favorite : (S.favorites || {})[detailChamp]);
  else if (S.ambient) url = splash(S.ambient.champ, S.ambient.skin);
  amb.classList.toggle("sharp", sharp);
  if (!url) { amb.classList.remove("on"); return; }
  if (img.dataset.url !== url) {
    img.dataset.url = url;
    const pre = new Image();
    pre.onload = () => { img.style.backgroundImage = `url("${url}")`; amb.classList.add("on"); };
    pre.src = url;
  }
}

function renderWaiting() {
  view.innerHTML = `<div class="waiting"><div><div class="spinner"></div>${esc(S.status || "Venter på League-klienten...")}</div></div>`;
}

// ---------------------------------------------------------------- oversigt

function renderOverview(fresh) {
  if (fresh) {
    view.innerHTML = `
      <section class="glass summary">
        <div class="summary-head"><span class="big" id="done">0</span>
          <span class="of" id="of"></span><span class="pct" id="pct"></span></div>
        <div class="progress"><div class="fill" id="fill"></div></div>
        <div class="facts" id="facts"></div>
      </section>
      ${buildPanel()}
      <div class="controls">
        <label class="search"><span class="muted">⌕</span><input id="q" placeholder="Søg champion" value="${esc(ui.q)}"></label>
        ${seg("filter", [["Alle", "all"], ["Mangler", "todo"], ["Klaret", "done"]], ui.filter)}
      </div>
      <div class="sortrow"><span>Sortér efter</span>
        ${seg("sort", [["Højeste level", "high"], ["Laveste level", "low"], ["Navn", "name"]], ui.sort)}</div>
      <div class="grid" id="grid"></div>`;
    $("#q").addEventListener("input", e => { ui.q = e.target.value; save("ui", ui); drawGrid(); });
    bindSeg("filter", v => { ui.filter = v; save("ui", ui); drawGrid(); });
    bindSeg("sort", v => { ui.sort = v; save("ui", ui); drawGrid(); });
    bindBuildPanel();
  }
  updateSummary(fresh);
  updateBuildPanel();
  drawGrid(fresh);
}

function updateSummary(fresh) {
  const ids = S.overview.filter(id => champ(id));
  const total = ids.length || 1;
  const levels = ids.map(id => champ(id).level);
  const done = levels.filter(l => l >= S.target).length;
  const pct = Math.round(100 * done / total);
  const doneEl = $("#done");
  if (fresh) countUp(doneEl, done); else doneEl.textContent = done;
  $("#of").textContent = `/ ${ids.length}  champions på mastery ${S.target}`;
  $("#pct").textContent = `${pct}%`;
  requestAnimationFrame(() => { $("#fill").style.width = `${Math.max(pct, done ? 1.5 : 0)}%`; });
  const points = ids.reduce((a, id) => a + champ(id).points, 0);
  const notOwned = ids.filter(id => !champ(id).owned).length;
  const avg = levels.reduce((a, b) => a + b, 0) / total;
  $("#facts").innerHTML = `<span>Mangler <b>${ids.length - done}</b></span><span>Gns. level <b>${avg.toFixed(1)}</b></span>
    <span><b>${fmt(points)}</b> point i alt</span>${notOwned ? `<span><b>${notOwned}</b> ikke ejet</span>` : ""}`;
}

function buildPanel() {
  return `<section class="glass build-panel" id="build-panel">
    <div class="build-head"><h3>🎲 Random build</h3>
      <label class="switch" title="Slå random build til/fra"><input type="checkbox" id="build-on"><i></i></label></div>
    <p>Laver et tilfældigt build i champ select, viser det i loading screen og sender det til shoppen i spillet.</p>
    <div class="build-row"><span class="muted">Items</span>
      ${seg("build-mode", [["Passer til champion", "champ"], ["Total tilfældig", "random"]], S.settings.buildMode)}</div>
  </section>`;
}
function bindBuildPanel() {
  $("#build-on").addEventListener("change", e => post({ build_enabled: e.target.checked }));
  bindSeg("build-mode", v => post({ build_mode: v }));
}
function updateBuildPanel() {
  const on = !!S.settings.buildEnabled;
  $("#build-panel").classList.toggle("on", on);
  $("#build-on").checked = on;
  selSeg("build-mode", S.settings.buildMode);
}

function seg(id, options, selected) {
  return `<div class="seg" id="${id}">${options.map(([t, v]) =>
    `<button data-v="${v}" class="${v === selected ? "sel" : ""}">${t}</button>`).join("")}</div>`;
}
function bindSeg(id, fn) {
  $("#" + id).addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    selSeg(id, b.dataset.v); fn(b.dataset.v);
  });
}
function selSeg(id, v) { $("#" + id).querySelectorAll("button").forEach(b => b.classList.toggle("sel", b.dataset.v === v)); }

function drawGrid(animate = false) {
  const q = ui.q.trim().toLowerCase();
  let ids = S.overview.filter(id => {
    const c = champ(id); if (!c) return false;
    const done = c.level >= S.target;
    if (q && !c.name.toLowerCase().includes(q)) return false;
    return !((ui.filter === "todo" && done) || (ui.filter === "done" && !done));
  });
  if (ui.sort === "name") ids.sort((a, b) => champ(a).name.localeCompare(champ(b).name, "da"));
  else {
    const dir = ui.sort === "high" ? -1 : 1;
    ids.sort((a, b) => dir * ((champ(a).level - champ(b).level) || (champ(a).points - champ(b).points)));
  }
  const key = JSON.stringify([ids, ids.map(id => [champ(id).level, champ(id).points, champ(id).owned]), S.target]);
  if (key === gridKey) return;
  const first = gridKey === "";
  gridKey = key;
  $("#grid").innerHTML = ids.length
    ? ids.map((id, i) => tileHTML(id, i, animate || first)).join("")
    : `<div class="empty" style="grid-column:1/-1">Ingen champions matcher</div>`;
}

function tileHTML(id, i, animate) {
  const c = champ(id);
  const done = c.level >= S.target;
  const cls = done ? "done" : c.owned ? "todo" : "unowned";
  const sub = !c.owned ? "Ikke ejet" : done ? "Klaret ✓" : `Mangler ${S.target - c.level} level`;
  const frac = Math.min(c.level / S.target, 1) * 100;
  return `<div class="tile ${cls}${animate ? " anim" : ""}" data-id="${id}" style="--i:${Math.min(i, 40)}">
    <div class="icon"><img src="${icon(id)}" alt="" loading="lazy"></div>
    <div class="lvl"><small>LVL</small><b>${c.level}</b></div>
    <div class="name">${esc(c.name)}</div><div class="sub">${sub}</div>
    <div class="bar"><i style="width:${frac}%"></i></div>
  </div>`;
}

// ---------------------------------------------------------------- champ select

function renderSelect() {
  const key = JSON.stringify([S.sections, S.target, S.sections.flatMap(([, ids]) => ids.map(id => champ(id) && champ(id).level))]);
  if (key === gridKey) return;
  const first = gridKey === "";
  gridKey = key;
  view.innerHTML = S.sections.filter(([, ids]) => ids.length).map(([title, ids]) => {
    const ordered = [...ids].sort((a, b) =>
      ((champ(a).level >= S.target) - (champ(b).level >= S.target)) || (champ(a).level - champ(b).level));
    return `<div class="section-title">${esc(title)}</div>
      <div class="grid">${ordered.map((id, i) => tileHTML(id, i, first)).join("")}</div>`;
  }).join("");
}

// ---------------------------------------------------------------- i kamp: random build

function renderIngame(fresh) {
  const b = S.build;
  const key = JSON.stringify(b);
  if (!fresh && key === gridKey) return;
  gridKey = key;
  const mode = b.mode === "champ" ? `Passer til ${esc(b.champ || "din champion")}` : "Total tilfældig";
  const note = b.sent ? `Buildet ligger også i shoppen under item sets: <b>”ARAM Random Build”</b>`
    : b.champ ? "Kunne ikke sendes til shoppen - køb items ud fra listen her"
    : "Lavet efter spillet startede, så det er ikke i shoppen";
  view.innerHTML = `
    <div class="build-title">Random build${b.champ ? " · " + esc(b.champ) : ""}</div>
    <div class="build-sub">${mode}</div>
    <div class="items">${b.items.map(([iid, name, gold, boots], i) => `
      <div class="glass item${boots ? " boots" : ""}" style="--i:${i}">
        <img src="${item(iid)}" alt=""><div><b>${esc(name)}</b>
        <span>${fmt(gold)} gold${boots ? " · Boots" : ""}</span></div></div>`).join("")}</div>
    <div class="note">${note}</div>`;
}

// ---------------------------------------------------------------- champion-side

async function openChamp(id) {
  hideTooltip();
  detailChamp = id; detailData = null; detailRev = -1;
  render();
  await loadDetail();
}
async function loadDetail() {
  const id = detailChamp, rev = S.matchesRev;
  try {
    const data = await (await fetch(`/api/champ/${id}`, { cache: "no-store" })).json();
    if (detailChamp !== id) return;
    detailData = data; detailRev = rev;
    renderDetail(true);
    setAmbient("detail");
  } catch {}
}
function closeChamp() { detailChamp = null; detailData = null; render(); }

function renderDetail(fresh) {
  if (!fresh && S.matchesRev !== detailRev && detailData) { loadDetail(); return; }
  if (!fresh) return;
  const c = champ(detailChamp);
  const d = detailData;
  const fav = d ? d.favorite : (S.favorites || {})[detailChamp];
  let sub = `Mastery level ${c.level} · ${fmt(c.points)} point`;
  if (c.owned && c.until > 0) sub += ` · ${fmt(c.until)} til level ${c.level + 1}`;
  if (!c.owned) sub += " · ikke ejet";
  let html = `
    <button class="back" id="back">← Tilbage</button>
    <div class="hero"><div class="art" style="background-image:url('${splash(detailChamp, fav)}')"></div>
      ${d && d.favoriteName && d.favoriteName !== c.name
        ? `<div class="skin-badge">${d.favoriteLearned ? "Mest brugte skin" : "Dit nyeste skin"}: ${esc(d.favoriteName)}</div>` : ""}
      <div class="hero-info"><img src="${icon(detailChamp)}" alt="">
        <div><h2>${esc(c.name)}</h2><div class="sub">${sub}</div></div></div>
    </div>`;
  if (!d) html += `<div class="empty"><div class="spinner"></div></div>`;
  else if (!d.matches.length) html += `<div class="glass" style="padding:18px;color:var(--muted)">
      Ingen gemte ARAM-kampe med ${esc(c.name)} endnu.<br><br>Klienten giver kun dine seneste ca. 20 kampe,
      så appen gemmer selv hver kamp fra nu af - bare den bliver åbnet ind imellem.</div>`;
  else html += statsHTML(d.matches) + `<div class="section-title">Match history · ${d.matches.length} kampe</div>` +
      d.matches.map((m, i) => matchHTML(m, i, d.modes)).join("") +
      `<div class="note">Klienten giver kun de seneste ca. 20 kampe - appen gemmer resten selv, hver gang den er åben.</div>`;
  view.innerHTML = html;
  $("#back").addEventListener("click", closeChamp);
}

function statsHTML(games) {
  const n = games.length, sum = k => games.reduce((a, m) => a + m[k], 0);
  const wins = games.filter(m => m.win).length, rate = Math.round(100 * wins / n);
  const kda = m => (m.k + m.a) / Math.max(m.d, 1);
  const best = games.reduce((a, m) => (kda(m) > kda(a) || (kda(m) === kda(a) && m.k > a.k)) ? m : a);
  const most = games.reduce((a, m) => m.dmg > a.dmg ? m : a);
  const [k, d, a] = [sum("k"), sum("d"), sum("a")], secs = sum("dur");
  const stats = [
    ["Kampe", n, `${wins} sejre · ${n - wins} tab`, ""],
    ["Sejrsrate", `${rate}%`, "", rate >= 50 ? "good" : "bad"],
    ["KDA", ((k + a) / Math.max(d, 1)).toFixed(2), `${(k / n).toFixed(1)} / ${(d / n).toFixed(1)} / ${(a / n).toFixed(1)}`, "gold"],
    ["Gns. skade", fmt(sum("dmg") / n), "til champions", ""],
    ["Bedste kamp", `${best.k}/${best.d}/${best.a}`, dateText(best.time), ""],
    ["Mest skade", fmt(most.dmg), dateText(most.time), ""],
    ["Penta / quadra", `${sum("penta")} / ${sum("quadra")}`, `${sum("triple")} triple kills`, ""],
    ["Tid spillet", longDur(secs), `gns. ${dur(secs / n)}`, ""],
  ];
  return `<div class="stats">${stats.map(([label, value, s, cls], i) => `
    <div class="glass stat" style="--i:${i}"><small>${label}</small><b class="${cls}">${value}</b>${s ? `<span>${s}</span>` : ""}</div>`).join("")}</div>`;
}

function matchHTML(m, i, modes) {
  const items = m.items.map(id => id ? `<img src="${item(id)}" alt="" loading="lazy">` : "<i></i>").join("");
  const ratio = ((m.k + m.a) / Math.max(m.d, 1)).toFixed(2);
  const tip = `Skade ${fmt(m.dmg)} · taget ${fmt(m.taken)} · heal ${fmt(m.heal)} · guld ${fmt(m.gold)}${m.skinName ? " · " + m.skinName : ""}`;
  return `<div class="match ${m.win ? "win" : "loss"}" style="--i:${Math.min(i, 20)}" data-tip="${esc(tip)}">
    <div class="art" style="background-image:url('${splash(m.champ, m.skin)}')"></div><div class="strip"></div>
    <div><div class="res">${m.win ? "SEJR" : "TAB"}</div><div class="meta">${esc(modes[m.mode] || m.mode)}</div><div class="meta">${dateText(m.time)}</div></div>
    <div><div class="kda">${m.k} / ${m.d} / ${m.a}</div><div class="meta">KDA ${ratio} · lvl ${m.lvl}</div></div>
    <div class="row-items">${items}</div>
    <div class="dmg"><b>${fmt(m.dmg)}</b> <small>skade</small><div class="meta">${dur(m.dur)}</div></div>
  </div>`;
}

// ---------------------------------------------------------------- bølgen

const wave = { timer: null, champ: null, hideTimer: null };

function showWave(id, el, force = false) {
  const url = splash(id, (S.favorites || {})[id]);
  const pre = new Image();
  pre.onload = () => {
    if (!el.isConnected || !(force || el.matches(":hover"))) return;
    clearTimeout(wave.hideTimer);
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const reach = Math.max(...[[0, 0], [innerWidth, 0], [0, innerHeight], [innerWidth, innerHeight]]
      .map(([x, y]) => Math.hypot(cx - x, cy - y)));
    const box = $("#wave");
    const layer = document.createElement("div");
    layer.className = "wave-layer";
    layer.style.backgroundImage = `url("${url}")`;
    layer.style.clipPath = `circle(0px at ${cx}px ${cy}px)`;
    box.appendChild(layer);
    const ring = document.createElement("div");
    ring.className = "wave-ring";
    ring.style.left = `${cx}px`; ring.style.top = `${cy}px`;
    ring.style.setProperty("--s", reach / 20);
    box.appendChild(ring);
    setTimeout(() => ring.remove(), 1100);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      layer.style.clipPath = `circle(${reach}px at ${cx}px ${cy}px)`;
    }));
    // Når den nye bølge har dækket alt, kan de gamle lag fjernes.
    setTimeout(() => [...box.querySelectorAll(".wave-layer")].filter(l => l !== layer).forEach(l => l.remove()), 750);
    document.body.classList.add("wave-on");
    wave.champ = id;
  };
  pre.src = url;
}

function hideWave(now = false) {
  clearTimeout(wave.timer);
  wave.champ = null;
  document.body.classList.remove("wave-on");
  const layers = [...document.querySelectorAll(".wave-layer")];
  layers.forEach(l => { l.style.opacity = "0"; });
  if (now) layers.forEach(l => l.remove());
  else wave.hideTimer = setTimeout(() => layers.forEach(l => l.remove()), 460);
}

// ---------------------------------------------------------------- tooltip + hover

const tip = $("#tooltip");
function showTooltip(html, e) { tip.innerHTML = html; tip.classList.add("show"); moveTooltip(e); }
function moveTooltip(e) {
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = e.clientX + 16, y = e.clientY + 18;
  if (x + w > innerWidth - 8) x = e.clientX - w - 12;
  if (y + h > innerHeight - 8) y = e.clientY - h - 12;
  tip.style.left = `${x}px`; tip.style.top = `${y}px`;
}
function hideTooltip() { tip.classList.remove("show"); }

function champTip(id) {
  const c = champ(id);
  let rows = `Mastery level ${c.level} · ${fmt(c.points)} point`;
  if (c.owned && c.until > 0) rows += `<br>${fmt(c.until)} point til level ${c.level + 1}`;
  if (!c.owned) rows += "<br>Ikke ejet";
  return `<b>${esc(c.name)}</b><div class="tt-row">${rows}</div><div class="tt-row" style="margin-top:4px;color:var(--gold)">Klik for statistik og match history</div>`;
}

view.addEventListener("mouseover", e => {
  const tile = e.target.closest(".tile");
  const match = e.target.closest(".match");
  if (tile && !tile.contains(e.relatedTarget)) {
    const id = +tile.dataset.id;
    showTooltip(champTip(id), e);
    clearTimeout(wave.timer);
    if (wave.champ !== id) {
      new Image().src = splash(id, (S.favorites || {})[id]);   // begynd at hente nu
      wave.timer = setTimeout(() => showWave(id, tile), HOVER_DELAY);
    }
  } else if (match && !match.contains(e.relatedTarget)) {
    showTooltip(esc(match.dataset.tip), e);
  }
});
view.addEventListener("mouseout", e => {
  const tile = e.target.closest(".tile"), match = e.target.closest(".match");
  if ((tile && !tile.contains(e.relatedTarget)) || (match && !match.contains(e.relatedTarget))) {
    hideTooltip();
    clearTimeout(wave.timer);
  }
  // Ud af gitteret helt: bølgen trækker sig tilbage.
  const grid = e.target.closest(".grid");
  if (grid && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(".grid"))) hideWave();
});
view.addEventListener("mousemove", e => { if (tip.classList.contains("show")) moveTooltip(e); });
view.addEventListener("click", e => {
  const tile = e.target.closest(".tile");
  if (tile) openChamp(+tile.dataset.id);
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && detailChamp) closeChamp(); });

// ---------------------------------------------------------------- top-knapper

$("#target-down").addEventListener("click", () => S && post({ target_level: S.target - 1 }));
$("#target-up").addEventListener("click", () => S && post({ target_level: S.target + 1 }));
$(".target").addEventListener("wheel", e => { e.preventDefault(); S && post({ target_level: S.target + (e.deltaY < 0 ? 1 : -1) }); });
$("#ontop").addEventListener("change", e => post({ ontop: e.target.checked }));

// Til test: window.testWave(index) starter bølgen fra felt nr. index.
window.testWave = i => { const t = document.querySelectorAll('.tile')[i]; showWave(+t.dataset.id, t, true); };

poll();
