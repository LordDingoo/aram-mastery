// ARAM Mastery (ny brugerflade) - kernen: tilstand, sprog, hjælpere, navigation og skallen (menu, top, status).
//
// Siden henter tilstand fra den lokale server hvert sekund og tegner kun det om, der faktisk
// har ændret sig, så hover og animationer ikke afbrydes. Hver side ligger i js/pages/ og
// melder sig til i PAGES med en titel og en render(fresh, arg).

const TOKEN = new URLSearchParams(location.search).get("t") || "";
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const view = $("#view");

let S = null;                     // seneste tilstand fra serveren
let STATIC = { roles: {}, titles: {} };
let LANG = "en";
let lastJson = "";
let current = "";                 // hvilken visning der er tegnet
const PAGES = {};                 // navn -> { title(), render(fresh, arg) }
const route = { tab: "dashboard", over: null, depth: 0 };
const TABS = ["live", "dashboard", "champions", "insights", "friends", "achievements", "history", "settings"];
const IN_GAME = ["GameStart", "InProgress", "Reconnect"];

// ---------------------------------------------------------------- hjælpere

const T = (da, en) => (LANG === "en" ? en : da);
const plural = (n, da1, daN, en1, enN) => `${n} ${n === 1 ? T(da1, en1) : T(daN, enN)}`;
const games = n => plural(n, "kamp", "kampe", "game", "games");

function load(key, fallback) {
  try { return Object.assign(fallback, JSON.parse(localStorage.getItem("fm." + key) || "{}")); }
  catch { return fallback; }
}
function save(key, value) { try { localStorage.setItem("fm." + key, JSON.stringify(value)); } catch {} }
const ui = load("ui", { q: "", filter: "todo", sort: "high", role: "all", fx: "", sound: false });

const locale = () => (LANG === "en" ? "en-US" : "da-DK");
const fmt = n => Math.round(n || 0).toLocaleString(locale());
const dec = (n, d = 1) => (n == null ? "–" : Number(n).toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }));
const pct = n => (n == null ? "–" : `${Math.round(n * 100)}%`);
const short = n => (n >= 1e6 ? `${dec(n / 1e6, 1)}${T(" mio.", "M")}` : n >= 1e4 ? `${dec(n / 1e3, 1)}k` : fmt(n));
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

const icon = id => `/img/icon/${id}`;
const art = (kind, id, skin) => `/img/${kind}/${id}/${skin || 0}`;
const splash = (id, skin) => art("splash", id, skin);
const itemImg = id => `/img/item/${id}`;
const crestImg = lv => `img/mastery/mastery-${clamp(lv, 1, 10)}.png`;
const champ = id => S && S.champs[String(id)];
const champName = id => (champ(id) || {}).name || `#${id}`;
const favSkin = id => ((S && S.favorites) || {})[id];
const rolesOf = id => STATIC.roles[id] || [];

const p2 = n => String(n).padStart(2, "0");
// Klokkeslæt: 24 timer på dansk, am/pm på engelsk
const clockTime = d => (LANG === "en" ? `${d.getHours() % 12 || 12}:${p2(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}` : `${p2(d.getHours())}:${p2(d.getMinutes())}`);
const dateText = ms => { const d = new Date(ms); return `${p2(d.getDate())}-${p2(d.getMonth() + 1)}-${d.getFullYear()} ${clockTime(d)}`; };
const shortDate = ms => { const d = new Date(ms); return `${p2(d.getDate())}-${p2(d.getMonth() + 1)}-${d.getFullYear()}`; };
const timeText = ms => clockTime(new Date(ms));
const dur = s => `${Math.floor(s / 60)}:${p2(Math.round(s % 60))}`;
const longDur = s => { const m = Math.round(s / 60), h = Math.floor(m / 60); return h ? `${h} ${T("t", "h")} ${m % 60} min` : `${m} min`; };
const kdaOf = m => (m.k + m.a) / Math.max(m.d, 1);
const modeName = m => ({ ARAM: "ARAM", KIWI: "ARAM: Mayhem", SOLO: "Solo/Duo", FLEX: "Flex", NORMAL: "Normal", SWIFT: "Swiftplay", CLASH: "Clash" }[m] || m || "");
function ago(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 2) return T("lige nu", "just now");
  if (m < 60) return T(`${m} min siden`, `${m} min ago`);
  const h = Math.round(m / 60);
  if (h < 24) return T(`${h} t siden`, `${h} h ago`);
  const d = Math.round(h / 24);
  return d < 30 ? T(`${d} ${d === 1 ? "dag" : "dage"} siden`, `${d} ${d === 1 ? "day" : "days"} ago`) : shortDate(ms);
}
const DAYS = () => (LANG === "en" ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["Man", "Tir", "Ons", "Tor", "Fre", "Lør", "Søn"]);
const MONTHS = () => (LANG === "en" ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  : ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"]);

const SVG = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>',
  dashboard: '<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z"/>',
  champions: '<path d="M12 3l7 3v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6z"/><path d="M12 8l1.2 2.5 2.8.4-2 2 .5 2.8L12 14.4l-2.5 1.3.5-2.8-2-2 2.8-.4z"/>',
  insights: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/><circle cx="16" cy="8" r="2"/>',
  achievements: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3.5 3.5 0 0 0 3.6 4M16 6h3.500a3.5 3.5 0 0 1-3.6 4M12 13v4M8 20h8M9.500 17h5"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  live: '<path d="M5 12a7 7 0 0 1 14 0M8.500 12a3.500 3.500 0 0 1 7 0"/><circle cx="12" cy="12" r="1"/>',
  friends: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.300 2.700-5.500 6-5.500s6 2.200 6 5.500"/><circle cx="17.500" cy="9" r="2.400"/><path d="M16.500 14.600c2.700.2 4.500 2 4.500 4.900"/>',
};
const svg = (name, cls = "") => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${SVG[name] || ""}</svg>`;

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

// En side, hvis data ikke kunne hentes (fx mens klienten stadig starter), prøver igen om lidt.
let retryTimer = null;
function retrySoon() { clearTimeout(retryTimer); retryTimer = setTimeout(render, 1500); }

// Fælles data til dashboard, champions og indsigt - hentes kun igen, når kampene har ændret sig.
const DB = { dash: null, key: "", req: 0, matches: null, matchesRev: -1 };
async function loadDash() {
  const key = dashKey();
  if (DB.dash && DB.key === key) return DB.dash;
  const req = ++DB.req;
  const data = await getJSON("/api/dashboard");
  if (req === DB.req) { DB.dash = data; DB.key = key; }
  return DB.dash || data;
}
const dashKey = () => `${S.mode}:${S.matchesRev}:${S.matesRev}:${S.detailsRev}:${S.target}:${S.overview.length}`;
const dashFresh = () => DB.dash && DB.key === dashKey();
async function loadMatches() {
  const rev = `${S.mode}:${S.matchesRev}:${S.detailsRev}`;
  if (DB.matches && DB.matchesRev === rev) return DB.matches;
  DB.matches = (await getJSON("/api/matches")).matches; DB.matchesRev = rev;
  return DB.matches;
}

function seg(id, options, selected) {
  return `<div class="seg" id="${id}">${options.map(([t, v]) =>
    `<button data-v="${v}" class="${v === selected ? "sel" : ""}">${t}</button>`).join("")}</div>`;
}
function bindSeg(id, fn) {
  const el = $("#" + id);
  if (el) el.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    selSeg(id, b.dataset.v); fn(b.dataset.v);
  });
}
function selSeg(id, v) { $$("#" + id + " button").forEach(b => b.classList.toggle("sel", b.dataset.v === v)); }

// Tegner en side: html ind i visningen, indgangs-animation første gang, og tal/bjælker i gang.
function paint(html, fresh = true) {
  view.innerHTML = `<div class="page">${html}</div>`;
  view.classList.toggle("enter", fresh); view.classList.toggle("calm", !fresh);
  hydrate(view, fresh);
}

// Opdaterer et stykke af siden uden at tegne det forfra: kun det, der er anderledes, ændres.
// Bruges på de sider, der får nye tal hele tiden (champ select og kampen), så kort og billeder
// bliver stående, og intet blinker. Lyttere skal sættes som el.onclick (elementerne genbruges).
function morph(root, html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  hydrate(tpl.content, false);
  morphChildren(root, tpl.content);
}
// Samme champion (eller samme id/hændelse) er det samme element, også hvis den har skiftet plads
const morphKey = n => (n.nodeType === 1 ? n.id || n.dataset.k || n.dataset.wave || n.dataset.champ || "" : "");
function morphChildren(old, fresh) {
  const byKey = new Map();
  for (const n of old.childNodes) { const k = morphKey(n); if (k && !byKey.has(k)) byKey.set(k, n); }
  const wanted = new Set([...fresh.childNodes].map(morphKey).filter(Boolean));
  let at = old.firstChild;
  for (const f of [...fresh.childNodes]) {
    const k = morphKey(f);
    let o = k ? byKey.get(k) : at;
    if (k) byKey.delete(k);
    // Uden nøgle: næste element på pladsen - men ikke et, der skal bruges senere under sin nøgle
    else while (o && morphKey(o)) { if (wanted.has(morphKey(o)) && byKey.has(morphKey(o))) { o = null; break; } o = o.nextSibling; }
    if (!o || o.nodeName !== f.nodeName || o.nodeType !== f.nodeType) { old.insertBefore(document.importNode(f, true), at); continue; }
    if (o === at) at = at.nextSibling; else old.insertBefore(o, at);
    if (o.nodeType !== 1) { if (o.data !== f.data) o.data = f.data; continue; }
    morphAttrs(o, f);
    morphChildren(o, f);
  }
  while (at) { const next = at.nextSibling; at.remove(); at = next; }
}
// Der sammenlignes med det, der sidst blev tegnet, så lyset under musen m.m. (sat af fx.js) får lov at blive
function morphAttrs(o, f) {
  const was = o.drawn || Object.fromEntries([...o.attributes].map(a => [a.name, a.value]));
  const now = Object.fromEntries([...f.attributes].map(a => [a.name, a.value]));
  for (const n in now) if (was[n] !== now[n]) o.setAttribute(n, now[n]);
  for (const n in was) if (!(n in now)) o.removeAttribute(n);
  o.drawn = now;
}

// Sætter liv i et stykke nytegnet html: rækkefølge til indgangen, tal der tæller op,
// bjælker og ringe der fyldes.
function hydrate(root, animate = true) {
  $$(".rv", root).forEach((el, i) => { el.style.setProperty("--i", Math.min(i, 16)); if (!animate) el.classList.add("in"); });
  $$("[data-count]", root).forEach(el => {
    const to = +el.dataset.count, f = COUNT_FMT[el.dataset.fmt || "int"];
    if (animate && FX.on) countUp(el, to, 1100, f); else el.textContent = f(to);
  });
  const fill = () => {
    $$("[data-w]", root).forEach(el => { el.style.width = el.dataset.w + "%"; });
    $$("[data-ring]", root).forEach(el => { el.style.strokeDashoffset = el.dataset.ring; });
  };
  if (animate) requestAnimationFrame(() => requestAnimationFrame(fill)); else fill();
}
const COUNT_FMT = { int: v => fmt(v), pct: v => `${Math.round(v)}%`, dec1: v => dec(v, 1), dec2: v => dec(v, 2), short: v => short(v) };

function countUp(el, to, ms = 1100, format = fmt) {
  const t0 = performance.now();
  const step = now => {
    const t = Math.min((now - t0) / ms, 1), e = 1 - Math.pow(1 - t, 4);
    el.textContent = format(to * e);
    if (t < 1 && el.isConnected) requestAnimationFrame(step); else el.textContent = format(to);
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------- navigation

function parseHash() {
  const [a, b] = location.hash.replace(/^#\/?/, "").split("/");
  if ((a === "champ" || a === "match") && b) route.over = { type: a, id: +b };
  else if (a === "friend" && b) route.over = { type: a, id: b };
  else { route.over = null; if (TABS.includes(a)) route.tab = a; }
}
function go(path) {
  const h = "#/" + path;
  if (location.hash === h) { parseHash(); render(); return; }
  route.depth++;
  location.hash = h;
}
const setTab = t => go(t);
const openChamp = id => { hideTooltip(); go(`champ/${id}`); };
const openMatch = id => { hideTooltip(); go(`match/${id}`); };
function goBack() {
  if (route.depth > 0) { route.depth--; history.back(); }
  else go(route.tab);
}
addEventListener("hashchange", () => { parseHash(); render(); });

// Live-fanen: champ select -> i kamp -> efter kampen
function liveKind() {
  if (!S || !S.connected) return null;
  if (S.draft || (S.sections && S.sections.length)) return "select";
  if (IN_GAME.includes(S.phase) || S.build) return "ingame";
  if (S.postgame && load("postgame", {}).dismissed !== S.postgame.gameId) return "postgame";
  return null;
}
let liveWas = false;

const NAV = () => [
  ["dashboard", T("Overblik", "Overview")], ["champions", "Champions"], ["insights", T("Indsigt", "Insights")], ["friends", T("Venner", "Friends")],
  ["achievements", "Achievements"], ["history", T("Kampe", "Matches")], ["settings", T("Indstillinger", "Settings")],
];
let navLang = "";
function buildNav() {
  navLang = LANG;
  $("#nav").innerHTML = `<i class="nav-ind"></i>
    <button data-tab="live" class="live-tab" hidden><span class="live-dot"></span><span class="lbl" id="live-label"></span></button>` +
    NAV().map(([k, label]) => `<button data-tab="${k}">${svg(k)}<span class="lbl">${label}</span>${
      k === "achievements" ? `<small id="ach-count"></small><span id="ach-badge" class="nav-badge" hidden></span>` : ""}</button>`).join("");
  $("#goal-label").textContent = T("Mål: level", "Goal: level");
  $("#palette-label").textContent = T("Søg", "Search");
}
$("#nav").addEventListener("click", e => { const b = e.target.closest("button[data-tab]"); if (b) setTab(b.dataset.tab); });

// Klik: det nærmeste element med data-match / data-champ / data-go bestemmer, hvor man havner.
document.addEventListener("click", e => {
  const ctl = e.target.closest("button, a, input, select, label, summary");
  if (ctl) { if (ctl.dataset.go) setTab(ctl.dataset.go); return; }
  const hit = e.target.closest("[data-match], [data-champ], [data-friend], [data-go]");
  if (!hit) { if (e.target.closest("#me")) toggleAccounts(); return; }
  if (hit.dataset.match) openMatch(+hit.dataset.match);
  else if (hit.dataset.friend) { hideTooltip(); go(`friend/${hit.dataset.friend}`); }
  else if (hit.dataset.champ) openChamp(+hit.dataset.champ);
  else setTab(hit.dataset.go);
});

// En side med data: hentes (og tegnes) kun igen, når nøglen har ændret sig. Første tegning
// efter et sideskift får indgangs-animationen.
function dataPage(name, { key, load, draw, wait }) {
  let drawn = null, req = 0;
  return async function (fresh, arg) {
    const k = `${S.mode}|${key(arg)}`;
    if (!fresh && k === drawn) return;
    const my = ++req;
    if (fresh) { drawn = null; if (wait) wait(arg); }
    let data;
    try { data = await load(arg); } catch { if (my === req) retrySoon(); return; }
    if (my !== req || current !== (arg == null ? name : `${name}:${arg}`)) return;
    const first = drawn === null;
    drawn = k;
    draw(data, first, arg);
  };
}
const waitHTML = () => `<div class="empty" style="min-height:50vh"><div class="spinner"></div></div>`;

function updateShell() {
  if (navLang !== LANG) buildNav();
  const kind = liveKind();
  const liveBtn = $(".live-tab");
  liveBtn.hidden = !kind;
  liveBtn.classList.toggle("post", kind === "postgame");
  $("#live-label").textContent = { select: "Champ select", ingame: T("I kamp", "In game"), postgame: T("Efter kampen", "Post-game") }[kind] || "";
  // Ny fase (champ select, kamp, efter kampen): skift automatisk til live-fanen. Slut: tilbage.
  if (kind && kind !== liveWas && !(route.tab === "live" && !route.over)) { liveWas = kind; go("live"); return false; }
  if (!kind && liveWas && route.tab === "live" && !route.over) { liveWas = kind; go("dashboard"); return false; }
  liveWas = kind;
  const sel = route.over ? null : (route.tab === "live" && !kind ? "dashboard" : route.tab);
  let selBtn = null;
  $$("#nav button").forEach(b => { const on = b.dataset.tab === sel; b.classList.toggle("sel", on); if (on) selBtn = b; });
  const ind = $(".nav-ind");
  if (selBtn && !selBtn.classList.contains("live-tab")) { ind.style.opacity = 1; ind.style.transform = `translateY(${selBtn.offsetTop}px)`; }
  else ind.style.opacity = 0;
  const [got, all] = S.achievementCount || [0, 0];
  $("#ach-count").textContent = all ? `${got}/${all}` : "";

  // Opdatering: en knap i toppen, når en nyere version er klar. Den henter installeren,
  // appen lukker, og den nye version starter selv.
  const u = S.update, up = $("#update-pill");
  up.hidden = !u;
  if (u) {
    const busy = u.state === "downloading" || u.state === "installing";
    $("#update-text").textContent = {
      available: T(`Opdater til ${u.version}`, `Update to ${u.version}`),
      downloading: T(`Henter ${u.version}… ${Math.round(u.progress * 100)}%`, `Downloading ${u.version}… ${Math.round(u.progress * 100)}%`),
      installing: T("Installerer – appen starter igen om lidt", "Installing – the app restarts in a moment"),
      error: T("Opdatering fejlede – prøv igen", "Update failed – try again"),
    }[u.state] || "";
    up.disabled = busy;
    up.className = `update-pill ${u.state}`;
    up.style.setProperty("--p", `${u.state === "installing" ? 100 : u.state === "downloading" ? u.progress * 100 : 0}%`);
    up.dataset.tip = u.state === "error" ? (u.error || "") : T("Appen lukker og starter selv igen med den nye version", "The app closes and restarts by itself with the new version");
  }

  // Status
  const pill = $("#status-pill");
  pill.className = "status-pill " + (!S.connected ? "" : !S.clientOnline ? "off" : kind ? "live" : "on");
  $("#status").textContent = statusText();
  // Mål
  const tg = $("#target");
  if (tg.textContent !== String(S.target || 10)) { tg.textContent = S.target || 10; tg.classList.remove("bump"); void tg.offsetWidth; tg.classList.add("bump"); }
  // Mig
  const me = S.me, rank = S.rank, key = JSON.stringify([me, rank && rank.name, LANG, S.viewing, activeAccount(), (S.profile || {}).live]);
  const box = $("#me");
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    box.hidden = !S.connected;
    box.innerHTML = meCardHTML();
  }
  drawAccounts();
  updateViewing();
  return true;
}

function statusText() {
  if (!S.connected) return /^Fejl/.test(S.status || "") ? S.status : T("Venter på League-klienten…", "Waiting for the League client…");
  if (S.viewing) return T(`Viser ${acctName(activeAccount())} · gemte data`, `Showing ${acctName(activeAccount())} · saved data`);
  if (!S.clientOnline) return T("League er lukket · gemte data", "League is closed · saved data");
  const demo = S.demo ? " · demo" : "";
  const map = {
    None: T("I klienten", "In the client"), Lobby: T("I lobby", "In lobby"), Matchmaking: T("Søger efter kamp…", "Finding match…"),
    ReadyCheck: T("Kamp fundet!", "Match found!"), ChampSelect: "Champ select", GameStart: T("Kampen starter", "Game starting"),
    InProgress: T("I kamp", "In game"), Reconnect: T("I kamp", "In game"), WaitingForStats: T("Kampen er slut", "Game over"),
    PreEndOfGame: T("Kampen er slut", "Game over"), EndOfGame: T("Kampen er slut", "Game over"),
  };
  const kind = liveKind();
  const text = kind === "select" ? "Champ select" : kind === "ingame" ? T("I kamp", "In game") : map[S.phase] || T("Forbundet", "Connected");
  return text + demo;
}

// ---------------------------------------------------------------- tegning

function setLanguage(l) {
  if (l === LANG) return;
  LANG = l; document.documentElement.lang = l; current = "";
}

function render() {
  if (!S) return;
  if (S.settings && S.settings.language) setLanguage(S.settings.language);
  document.body.classList.toggle("connected", !!S.connected);
  FX.game(IN_GAME.includes(S.phase));
  followMode();
  drawModeSwitch();
  modesGate();
  if (!updateShell()) return;
  showToasts();
  checkCelebrations();
  profileGate();
  shareNotice();

  const o = route.over;
  let next;
  if (!S.connected) next = "waiting";
  else if (o && o.type === "champ" && champ(o.id)) next = `champ:${o.id}`;
  else if (o && o.type === "match") next = `match:${o.id}`;
  else if (o && o.type === "friend") next = `friend:${o.id}`;
  else next = route.tab === "live" && !liveKind() ? "dashboard" : route.tab;

  const fresh = next !== current;
  if (fresh) { current = next; hideWave(true); hideTooltip(); view.scrollTop = 0; }
  const [kind, arg] = next.split(":");
  const page = PAGES[kind] || PAGES.waiting;
  if (fresh) setHeader(page.title ? page.title(arg) : "", "");
  try { page.render(fresh, !arg ? undefined : /^\d+$/.test(arg) ? +arg : arg); }
  catch (e) { console.error(e); if (fresh) paint(`<div class="empty"><h3>${T("Noget gik galt", "Something went wrong")}</h3><p>${esc(e.message)}</p></div>`); }
  setBackdrop(kind, arg);
}

function setHeader(title, sub) {
  const h = $("#page-title");
  if (h.textContent !== title) { h.textContent = title; h.style.animation = "none"; void h.offsetWidth; h.style.animation = "rise .5s var(--ease)"; }
  if (sub != null) $("#page-sub").textContent = sub;
}
const setSub = sub => { $("#page-sub").textContent = sub || ""; };

PAGES.waiting = {
  title: () => "ARAM Mastery",
  render(fresh) {
    if (!fresh) { const s = $("#wait-status"); if (s) s.textContent = statusText(); return; }
    paint(`<div class="empty" style="min-height:60vh"><div class="spinner"></div><h3 id="wait-status">${esc(statusText())}</h3>
      <p>${T("Åbn League of Legends, så finder appen selv klienten. Har du spillet med ARAM Mastery før, dukker dine gemte kampe op om et øjeblik.",
        "Open League of Legends and the app finds the client by itself. If you have played with ARAM Mastery before, your saved games show up in a moment.")}</p></div>`);
  },
};

// ---------------------------------------------------------------- tooltip

const tip = $("#tooltip");
function showTooltip(html, e) { tip.innerHTML = html; tip.classList.add("show"); moveTooltip(e); }
function moveTooltip(e) {
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = e.clientX + 16, y = e.clientY + 18;
  if (x + w > innerWidth - 8) x = e.clientX - w - 12;
  if (y + h > innerHeight - 8) y = e.clientY - h - 12;
  tip.style.left = `${Math.max(6, x)}px`; tip.style.top = `${Math.max(6, y)}px`;
}
function hideTooltip() { tip.classList.remove("show"); }

document.addEventListener("mouseover", e => {
  const el = e.target.closest && e.target.closest("[data-tip], [data-ctip]");
  if (!el || el.contains(e.relatedTarget)) return;
  if (el.dataset.ctip) showTooltip(champTip(+el.dataset.ctip, el.dataset.badges), e);
  else showTooltip(esc(el.dataset.tip).replace(/\n/g, "<br>").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"), e);
});
document.addEventListener("mouseout", e => {
  const el = e.target.closest && e.target.closest("[data-tip], [data-ctip]");
  if (el && !el.contains(e.relatedTarget)) hideTooltip();
});
document.addEventListener("mousemove", e => { if (tip.classList.contains("show")) moveTooltip(e); });

document.addEventListener("keydown", e => {
  if (e.key === "Escape" && route.over && !$("#celebrate") && !$("#welcome") && $("#palette").hidden) goBack();
});

// ---------------------------------------------------------------- top-knapper

$("#update-pill").addEventListener("click", async () => {
  try {
    const r = await fetch("/api/update", { method: "POST", headers: { "X-Token": TOKEN } });
    if (r.ok) { S.update = (await r.json()).update; updateShell(); }
  } catch {}
});
$("#target-down").addEventListener("click", () => S && post({ target_level: S.target - 1 }));
$("#target-up").addEventListener("click", () => S && post({ target_level: S.target + 1 }));
$("#goal").addEventListener("wheel", e => { e.preventDefault(); S && post({ target_level: S.target + (e.deltaY < 0 ? 1 : -1) }); }, { passive: false });
