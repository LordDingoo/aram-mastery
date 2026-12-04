// ARAM Mastery - kernen: tilstand, navigation, champion-oversigt, bølgen, tooltip og
// notifikationer. De enkelte sider ligger i js/ (dashboard, champion, history,
// achievements, live, settings) og bruger hjælperne herfra.
//
// Siden henter tilstand fra den lokale server hvert sekund og tegner kun det om, der
// faktisk har ændret sig, så hover og animationer ikke afbrydes.

const TOKEN = new URLSearchParams(location.search).get("t") || "";
const HOVER_DELAY = 650;          // ms musen skal hvile på en champion før bølgen kommer
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const view = $("#view");

let S = null;                     // seneste tilstand fra serveren
let lastJson = "";
let current = "";                 // hvilken visning der er tegnet
let gridKey = "";                 // hvad gitteret sidst blev tegnet med
let tab = "dashboard";            // valgt fane i menuen
let overlay = null;               // {type: "champ"|"match", id} - en detaljeside oven på fanen
let liveWas = false;
const ui = load("ui", { q: "", filter: "todo", sort: "high" });

// ---------------------------------------------------------------- hjælpere

function load(key, fallback) {
  try { return Object.assign(fallback, JSON.parse(localStorage.getItem(key) || "{}")); }
  catch { return fallback; }
}
function save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
const fmt = n => Math.round(n).toLocaleString("da-DK");
const dec = (n, d = 1) => n == null ? "–" : Number(n).toFixed(d);
const pct = n => n == null ? "–" : `${Math.round(n * 100)}%`;
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const icon = id => `/img/icon/${id}`;
const splash = (id, skin) => `/img/splash/${id}/${skin || 0}`;
const item = id => `/img/item/${id}`;
const champ = id => S && S.champs[String(id)];
const champName = id => (champ(id) || {}).name || `#${id}`;
const favSkin = id => (S && S.favorites || {})[id];
const dateText = ms => {
  const d = new Date(ms), p = n => String(n).padStart(2, "0");
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const shortDate = ms => { const d = new Date(ms), p = n => String(n).padStart(2, "0"); return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}`; };
const dur = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const longDur = s => { const m = Math.round(s / 60), h = Math.floor(m / 60); return h ? `${h} t ${m % 60} min` : `${m} min`; };
const kdaOf = m => (m.k + m.a) / Math.max(m.d, 1);

// En side, hvis data ikke kunne hentes (fx mens klienten stadig starter), prøver igen om
// lidt i stedet for at vente på, at tilstanden ændrer sig - ellers kan den stå tom længe.
let retryTimer = null;
function retrySoon() {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(render, 1500);
}

async function getJSON(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

async function post(data) {
  try {
    const r = await fetch("/api/settings", { method: "POST", headers: { "X-Token": TOKEN }, body: JSON.stringify(data) });
    if (r.ok) { S = await r.json(); lastJson = ""; render(); }
  } catch {}
}

function countUp(el, to, ms = 1100, format = fmt) {
  const t0 = performance.now();
  const step = now => {
    const t = Math.min((now - t0) / ms, 1), e = 1 - Math.pow(1 - t, 3);
    el.textContent = format(to * e);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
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
function selSeg(id, v) { $$("#" + id + " button").forEach(b => b.classList.toggle("sel", b.dataset.v === v)); }

function itemsHTML(items) {
  return `<div class="row-items">${items.map(id => id ? `<img src="${item(id)}" alt="" loading="lazy">` : "<i></i>").join("")}</div>`;
}

// ---------------------------------------------------------------- opdatering
//
// Backenden tjekker GitHub ved opstart. Er der en nyere version, vises en bjælke under
// toppen. "Opdater" henter installeren, appen lukker, og den nye version starter selv.

let updateKey = "";
function updateBar() {
  const u = S.update, bar = $("#update-bar");
  bar.hidden = !u;
  if (!u) return;
  const key = `${u.state}|${u.version}|${u.error}`;
  if (key !== updateKey) {
    updateKey = key;
    const busy = u.state === "downloading" || u.state === "installing";
    const text = {
      available: `ARAM Mastery ${u.version} er klar`,
      downloading: `Henter ARAM Mastery ${u.version}...`,
      installing: "Installerer - appen lukker og starter igen om lidt",
      error: u.error,
    }[u.state] || "";
    bar.className = `update-bar ${u.state}`;
    bar.innerHTML = `<span class="update-text">${esc(text)}</span>
      ${busy ? "" : `<button id="update-go">${u.state === "error" ? "Prøv igen" : "Opdater"}</button>`}
      <i class="update-fill"></i>`;
    const go = $("#update-go");
    if (go) go.addEventListener("click", startUpdate);
  }
  $(".update-fill", bar).style.width = `${u.state === "installing" ? 100 : u.state === "downloading" ? u.progress * 100 : 0}%`;
}
async function startUpdate() {
  $("#update-go").disabled = true;
  try {
    const r = await fetch("/api/update", { method: "POST", headers: { "X-Token": TOKEN } });
    if (r.ok) { S.update = (await r.json()).update; updateBar(); }
  } catch {}
}

// ---------------------------------------------------------------- polling

async function poll() {
  try {
    const text = await (await fetch("/api/state", { cache: "no-store" })).text();
    if (text !== lastJson) { lastJson = text; S = JSON.parse(text); render(); }
  } catch {}
  setTimeout(poll, S && S.paused ? 5000 : 1000);   // pause under kampen: spørg sjældent
}

// ---------------------------------------------------------------- navigation

// Live-fanen: champ select -> i kamp -> efter kampen
const IN_GAME = ["GameStart", "InProgress", "Reconnect"];
function liveKind() {
  if (!S || !S.connected) return null;
  if (S.sections && S.sections.length) return "select";
  if (IN_GAME.includes(S.phase) || S.build) return "ingame";
  if (S.postgame && load("postgame", {}).dismissed !== S.postgame.gameId) return "postgame";
  return null;
}
function isLive() { return !!liveKind(); }

function setTab(t) {
  tab = t; overlay = null;
  render();
}
function openChamp(id) { hideTooltip(); overlay = { type: "champ", id }; render(); }
function openMatch(id) { hideTooltip(); overlay = { type: "match", id, from: overlay }; render(); }
function closeOverlay() {
  overlay = overlay && overlay.from ? overlay.from : null;
  render();
}

$("#nav").addEventListener("click", e => {
  const b = e.target.closest("button[data-tab]");
  if (b) setTab(b.dataset.tab);
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && overlay) closeOverlay(); });

function updateNav() {
  const kind = liveKind();
  const liveBtn = $(".live-tab");
  liveBtn.hidden = !kind;
  liveBtn.classList.toggle("post", kind === "postgame");
  $("#live-label").textContent = { select: "Champ select", ingame: "I kamp", postgame: "Efter kampen" }[kind] || "";
  // Ny fase (champ select, kamp, efter kampen): skift automatisk til live-fanen. Slut: tilbage.
  if (kind && kind !== liveWas) { tab = "live"; overlay = null; }
  if (!kind && liveWas && tab === "live") tab = "dashboard";
  liveWas = kind;
  $$("#nav button").forEach(b => b.classList.toggle("sel", b.dataset.tab === tab && !overlay));
  const [got, all] = (S && S.achievementCount) || [0, 0];
  $("#ach-count").textContent = all ? `${got}/${all}` : "";
}

// Beskeden om deling: vises én gang (første gang efter opdateringen). Delingen starter
// først, når den har været vist.
function shareNotice() {
  const sh = S.share;
  if (!sh || sh.notice || !sh.enabled || S.demo || !S.connected || $("#share-note")) return;
  const el = document.createElement("div");
  el.id = "share-note";
  el.style.cssText = "position:fixed;left:12px;right:12px;bottom:12px;z-index:90;padding:14px 16px;border-radius:14px;background:#111a30;border:1px solid rgba(220,187,114,.45);box-shadow:0 20px 60px rgba(0,0,0,.7);font-size:12.5px;line-height:1.5";
  el.innerHTML = `<b style="display:block;color:#fbeecb;font-size:14px;margin-bottom:6px">Din profil deles nu med andre, der bruger ARAM Mastery</b>
    <span>Dine egne tal (mastery, achievements og gemte ARAM-kampe) sendes til appens server, så dine venner kan se dem på Venner-siden i den nye brugerflade. Det kan slås fra under Settings → Deling.</span>
    <div style="text-align:right;margin-top:10px"><button class="ghost-btn">Luk</button></div>`;
  document.body.appendChild(el);
  $("button", el).addEventListener("click", () => el.remove());
  post({ share_notice: true });
}

// ---------------------------------------------------------------- tegning

function render() {
  if (!S) return;
  if (S.settings && S.settings.language) setLanguage(S.settings.language);
  document.body.classList.toggle("connected", !!S.connected);
  document.body.classList.toggle("game-calm", IN_GAME.includes(S.phase));   // rolig, mens kampen kører
  $("#status").textContent = S.status || "";
  if (S.target) $("#target").textContent = S.target;
  if (S.version) document.title = `ARAM Mastery ${S.version}`;
  updateNav();
  updateBar();
  showToasts();
  checkCelebrations();
  shareNotice();

  let next;
  if (!S.connected) next = "waiting";
  else if (overlay && overlay.type === "champ" && champ(overlay.id)) next = `champ:${overlay.id}`;
  else if (overlay && overlay.type === "match") next = `match:${overlay.id}`;
  else next = tab === "live" && !isLive() ? "dashboard" : tab;

  const fresh = next !== current;
  if (fresh) { current = next; gridKey = ""; hideWave(true); view.scrollTop = 0; view.classList.remove("calm"); }
  const [kind, arg] = next.split(":");
  const renderers = {
    waiting: renderWaiting, champions: renderChampions, live: renderLive, dashboard: renderDashboard,
    achievements: renderAchievements, history: renderHistory, settings: renderSettings,
    champ: f => renderChampion(+arg, f), match: f => renderMatch(+arg, f),
  };
  renderers[kind](fresh);
  if (fresh) { view.classList.remove("view-enter"); void view.offsetWidth; view.classList.add("view-enter"); }
  setAmbient(kind, arg);
}

function setAmbient(kind, arg) {
  const amb = $("#ambient"), img = $(".ambient-img", amb);
  let url = null, sharp = false;
  if (kind === "live" && liveKind() === "ingame" && myLiveChamp()) { url = splash(myLiveChamp(), S.currentSkin || favSkin(myLiveChamp())); sharp = true; }
  else if (kind === "live" && liveKind() === "postgame" && S.postgame.champ) url = splash(S.postgame.champ, S.postgame.skin || favSkin(S.postgame.champ));
  else if (kind === "champ") url = splash(+arg, window.champDetailFav ?? favSkin(+arg));
  else if (kind === "match" && window.matchAmbient) url = window.matchAmbient;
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

// ---------------------------------------------------------------- champions (mastery-oversigten)

function renderChampions(fresh) {
  if (fresh) {
    view.innerHTML = `
      ${masteryCard()}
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
  }
  updateMasteryCard(fresh);
  drawGrid(fresh);
}

function masteryCard() {
  return `<section class="glass summary">
    <div class="summary-head"><span class="big" id="done">0</span>
      <span class="of" id="of"></span><span class="pct" id="pct"></span></div>
    <div class="progress"><div class="fill" id="fill"></div></div>
    <div class="facts" id="facts"></div>
  </section>`;
}

function updateMasteryCard(fresh) {
  const ids = S.overview.filter(id => champ(id));
  const total = ids.length || 1;
  const levels = ids.map(id => champ(id).level);
  const done = levels.filter(l => l >= S.target).length;
  const p = Math.round(100 * done / total);
  const doneEl = $("#done");
  if (!doneEl) return;
  if (fresh) countUp(doneEl, done); else doneEl.textContent = done;
  $("#of").textContent = `/ ${ids.length}  champions på mastery ${S.target}`;
  $("#pct").textContent = `${p}%`;
  requestAnimationFrame(() => { $("#fill").style.width = `${Math.max(p, done ? 1.5 : 0)}%`; });
  const points = ids.reduce((a, id) => a + champ(id).points, 0);
  const notOwned = ids.filter(id => !champ(id).owned).length;
  const avg = levels.reduce((a, b) => a + b, 0) / total;
  $("#facts").innerHTML = `<span>Mangler <b>${ids.length - done}</b></span><span>Gns. level <b>${avg.toFixed(1)}</b></span>
    <span><b>${fmt(points)}</b> point i alt</span>${notOwned ? `<span><b>${notOwned}</b> ikke ejet</span>` : ""}`;
}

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
  window.champOrder = ids;   // til "næste/forrige champion" på champion-siden
  const key = JSON.stringify([ids, ids.map(id => [champ(id).level, champ(id).points, champ(id).owned, champ(id).progress]), S.target]);
  if (key === gridKey) return;
  const first = gridKey === "";
  gridKey = key;
  $("#grid").innerHTML = ids.length
    ? ids.map((id, i) => tileHTML(id, i, animate || first)).join("")
    : `<div class="empty" style="grid-column:1/-1">Ingen champions matcher</div>`;
}

function tileHTML(id, i, animate, badges = []) {
  const c = champ(id);
  const done = c.level >= S.target;
  // Nok point, men Riot kræver også et mastery-mærke (S- eller bedre i en kamp) for næste level
  const needsMark = c.owned && !done && c.marks > 0 && c.until <= 0;
  const cls = (done ? "done" : c.owned ? "todo" : "unowned") + (needsMark ? " needs-mark" : "");
  const sub = !c.owned ? "Ikke ejet" : done ? "Klaret ✓"
    : needsMark ? (c.marks === 1 ? "Kræver S-" : `Kræver ${c.marks}× S-`) : `Mangler ${S.target - c.level} level`;
  const frac = (c.progress || 0) * 100;    // fremgang mod næste mastery-level
  return `<div class="tile ${cls}${animate ? " anim" : ""}${badges.length ? " recommended" : ""}" data-id="${id}"
      ${badges.length ? `data-badges="${esc(badges.join(", "))}"` : ""} style="--i:${Math.min(i, 40)}">
    <div class="icon"><img src="${icon(id)}" alt="" loading="lazy"></div>
    <div class="lvl"><small>LVL</small><b>${c.level}</b></div>
    <div class="name">${esc(c.name)}</div><div class="sub">${sub}</div>
    <div class="bar"><i style="width:${frac}%"></i></div>
    ${badges.length ? `<span class="rec-star" aria-hidden="true">★</span>` : ""}
  </div>`;
}

// ---------------------------------------------------------------- bølgen

const wave = { timer: null, champ: null, hideTimer: null };

function showWave(id, el, force = false) {
  const url = splash(id, favSkin(id));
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
    setTimeout(() => $$(".wave-layer", box).filter(l => l !== layer).forEach(l => l.remove()), 750);
    document.body.classList.add("wave-on");
    wave.champ = id;
  };
  pre.src = url;
}

function hideWave(now = false) {
  clearTimeout(wave.timer);
  wave.champ = null;
  document.body.classList.remove("wave-on");
  const layers = $$(".wave-layer");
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

// "kræver 1 mastery-mærke" - point alene er ikke nok til de fleste levels fra level 4
function markText(c, long = false) {
  if (!c || !c.marks) return "";
  const n = c.marks === 1 ? "1 mastery-mærke" : `${c.marks} mastery-mærker`;
  return long ? `Kræver også ${n} (S- eller bedre i en kamp) for level ${c.level + 1}` : ` · kræver ${n}`;
}

function champTip(id, badges) {
  const c = champ(id);
  let rows = `Mastery level ${c.level} · ${fmt(c.points)} point`;
  if (c.owned && c.until > 0) rows += `<br>${fmt(c.until)} point til level ${c.level + 1}`;
  if (c.owned && c.marks) rows += `<br><span style="color:var(--gold-hi)">${markText(c, true)}</span>`;
  if (!c.owned) rows += "<br>Ikke ejet";
  const rec = badges ? `<div class="tt-row" style="margin-top:4px;color:var(--gold-hi)">★ ${esc(badges)}</div>` : "";
  return `<b>${esc(c.name)}</b><div class="tt-row">${rows}</div>${rec}<div class="tt-row" style="margin-top:4px;color:var(--gold)">Klik for statistik og match history</div>`;
}

view.addEventListener("mouseover", e => {
  const tile = e.target.closest(".tile");
  const tipEl = e.target.closest("[data-tip]");
  if (tile && !tile.contains(e.relatedTarget)) {
    const id = +tile.dataset.id;
    showTooltip(champTip(id, tile.dataset.badges), e);
    clearTimeout(wave.timer);
    if (wave.champ !== id) {
      new Image().src = splash(id, favSkin(id));   // begynd at hente nu
      wave.timer = setTimeout(() => showWave(id, tile), HOVER_DELAY);
    }
  } else if (tipEl && !tipEl.contains(e.relatedTarget)) {
    showTooltip(esc(tipEl.dataset.tip).replace(/\n/g, "<br>"), e);
  }
});
view.addEventListener("mouseout", e => {
  const tile = e.target.closest(".tile"), tipEl = e.target.closest("[data-tip]");
  if ((tile && !tile.contains(e.relatedTarget)) || (tipEl && !tipEl.contains(e.relatedTarget))) {
    hideTooltip();
    clearTimeout(wave.timer);
  }
  const grid = e.target.closest(".grid");
  if (grid && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(".grid"))) hideWave();
});
view.addEventListener("mousemove", e => { if (tip.classList.contains("show")) moveTooltip(e); });
view.addEventListener("click", e => {
  const tile = e.target.closest(".tile");
  if (tile) return openChamp(+tile.dataset.id);
  const m = e.target.closest("[data-match]");
  if (m) return openMatch(+m.dataset.match);
  const c = e.target.closest("[data-champ]");
  if (c) return openChamp(+c.dataset.champ);
});

// ---------------------------------------------------------------- achievement-notifikationer

// Vises øverst i midten og bliver, til man lukker den - achievements låses typisk op
// lige efter en kamp, mens man kigger på klienten. Ulæste tælles også på fanen.
function showToasts() {
  const seen = new Set(load("seenToasts", { ids: [] }).ids);
  const box = $("#toasts");
  for (const t of (S.toasts || [])) {
    const key = `${t.id}:${t.ts}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const el = document.createElement("div");
    el.className = `toast${t.level ? ` t${t.level}` : ""}`;
    el.innerHTML = `<span class="toast-icon">${achIcon(t.icon)}${t.level ? `<em>${t.level}</em>` : ""}</span>
      <div class="toast-text"><small>Achievement låst op</small><b></b><span class="toast-tier"></span></div>`;
    $("b", el).textContent = t.name;
    $(".toast-tier", el).textContent = t.level ? `Level ${t.level} · ${t.tier}` : "";
    const close = () => {
      if (el.classList.contains("out")) return;
      el.classList.add("out"); setTimeout(() => { el.remove(); layoutToasts(); }, 400);
    };
    // Kør musen hen over for at fjerne den. Lille pause først, så den ikke forsvinder
    // med det samme, hvis musen tilfældigvis står der, hvor den dukker op.
    const born = performance.now();
    el.addEventListener("mouseenter", () => { if (performance.now() - born > 700) close(); else setTimeout(close, 700); });
    box.appendChild(el);
  }
  save("seenToasts", { ids: [...seen].slice(-80) });
  layoutToasts();
  updateAchBadge();
}

// Mange på én gang: vis højst 3, resten samles i "+N mere"
function layoutToasts() {
  const box = $("#toasts");
  const all = $$(".toast", box);
  all.forEach((x, i) => x.classList.toggle("hidden", i >= 3));
  let more = $(".toast-more", box);
  if (all.length > 3) {
    if (!more) {
      more = document.createElement("button"); more.className = "toast-more"; box.appendChild(more);
      more.addEventListener("click", () => setTab("achievements"));
    }
    more.textContent = `+${all.length - 3} mere – se alle`;
  } else if (more) more.remove();
}

// Ulæste achievement-levels: notifikationer der ikke er "set" på Achievements-siden
function unreadToasts() {
  const ack = new Set(load("ackToasts", { ids: [] }).ids);
  return (S.toasts || []).filter(t => !ack.has(`${t.id}:${t.ts}`));
}
function ackToasts() {
  save("ackToasts", { ids: (S.toasts || []).map(t => `${t.id}:${t.ts}`).slice(-80) });
  $$("#toasts .toast, #toasts .toast-more").forEach(x => x.remove());
  updateAchBadge();
}
function updateAchBadge() {
  const n = S ? unreadToasts().length : 0;
  const b = $("#ach-badge");
  b.textContent = n; b.hidden = !n;
}

// ---------------------------------------------------------------- top-knapper

$("#target-down").addEventListener("click", () => S && post({ target_level: S.target - 1 }));
$("#target-up").addEventListener("click", () => S && post({ target_level: S.target + 1 }));
$(".target").addEventListener("wheel", e => { e.preventDefault(); S && post({ target_level: S.target + (e.deltaY < 0 ? 1 : -1) }); });

// Til test: window.testWave(index) starter bølgen fra felt nr. index.
window.testWave = i => { const t = $$(".tile")[i]; showWave(+t.dataset.id, t, true); };

poll();
