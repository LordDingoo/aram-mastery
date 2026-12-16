// ARAM eller Summoner's Rift: forskærmen, hvor man vælger, skifteren øverst i menuen, og det
// der sker, når siden skifter (farver, navn og frisk data). Backenden følger selv den kø, man
// står i (Backend.follow_kind), så forskærmen vises kun, når man ikke er i gang med noget.

const MODES = () => ({
  aram: { name: "ARAM Mastery", big: "ARAM", map: "Howling Abyss",
    text: T("Broen, bænken og Mayhem. Mastery på alle champions, én kamp ad gangen.", "The bridge, the bench and Mayhem. Mastery on every champion, one game at a time.") },
  sr: { name: "Rift Mastery", big: "RIFT", map: "Summoner's Rift",
    text: T("Roller, minions, vision og rang. Dine bedste bud, når du skal vælge champion.", "Roles, minions, vision and rank. Your best picks when it is time to choose a champion.") },
});
const isRift = () => !!S && S.mode === "sr";

let sideShown = null;       // den side, der er tegnet
let modesAsked = false;     // forskærmen har haft sin chance ved opstart

async function setMode(mode) {
  if (S && S.mode !== mode) await post({ mode });
}

// Kaldes ved hver tegning: har backenden (eller man selv) skiftet side, ryddes alt det gamle.
function followMode() {
  if (S.mode === sideShown) return;
  const first = sideShown === null;
  sideShown = S.mode;
  Object.assign(DB, { dash: null, key: "", matches: null, matchesRev: -1, ach: null, achKey: null });
  frData = null;
  current = ""; navLang = ""; liveKey = ""; window.champOrder = null;
  liveCtx = { champ: null, records: null, recordsAll: null, ach: null };
  document.body.classList.toggle("rift", isRift());
  const m = MODES()[S.mode] || MODES().aram;
  $(".brand-text h1 span").textContent = m.big;
  $(".boot-in h1 span").textContent = m.big;
  if (!first && FX.on) { view.classList.remove("side-in"); void view.offsetWidth; view.classList.add("side-in"); }
}

// ---------------------------------------------------------------- skifteren i menuen

let switchKey = "";
function drawModeSwitch() {
  const key = JSON.stringify([S.mode, S.playing, LANG]);
  if (key === switchKey) return;
  switchKey = key;
  const tipOf = k => `**${MODES()[k].map}**${S.playing === k ? `\n${T("Du er i gang med det lige nu", "You are playing it right now")}` : ""}`;
  $("#mode-switch").innerHTML = `<i class="ms-ind" style="transform:translateX(${isRift() ? 100 : 0}%)"></i>${["aram", "sr"].map(k => `
    <button data-mode="${k}" class="${S.mode === k ? "sel" : ""}" aria-pressed="${S.mode === k}" data-tip="${esc(tipOf(k))}">
      <img src="/img/mode/${k}-icon" alt="" onerror="this.remove()">${k === "sr" ? "Rift" : "ARAM"}${S.playing === k ? "<u></u>" : ""}</button>`).join("")}`;
}
$("#mode-switch").addEventListener("click", e => { const b = e.target.closest("[data-mode]"); if (b) setMode(b.dataset.mode); });

// ---------------------------------------------------------------- forskærmen

function modesGate() {
  if ($("#modes")) {                              // man er gået i lobby imens: luk og følg med
    if (S.playing && S.settings.modeAuto) pickMode(S.playing); else drawModes();
    return;
  }
  if (modesAsked || !S.settings) return;
  modesAsked = true;
  if ((S.settings.modeAsk && !S.playing && !liveKind() && !DEV.has("nomodes")) || DEV.has("modes")) openModes();
}

function openModes() {
  if ($("#modes")) return;
  closeAccounts();
  const el = document.createElement("div");
  el.id = "modes";
  el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
  el.innerHTML = `
    <div class="md-head"><h1 class="shine">${T("Hvad spiller du?", "What are you playing?")}</h1></div>
    <div class="md-panels">${Object.entries(MODES()).map(([k, m], i) => `
      <button class="md-panel ${k}" data-mode="${k}" style="--n:${i}">
        <span class="md-in">
          <span class="md-art" style="background-image:url('/img/mode/${k}')"></span><span class="md-fog"></span>
          <span class="md-body">
            <span class="md-emblem"><img src="/img/mode/${k}-icon" alt="" onerror="this.remove()"></span>
            <span class="kicker">${m.map}</span><b class="md-name">${m.name}</b>
            <span class="md-text">${m.text}</span><span class="md-stats" data-stats="${k}"></span>
            <span class="btn primary md-go">${T("Åbn", "Open")} ${svg("right")}</span>
          </span>
        </span>
      </button>`).join("")}</div>
    <div class="md-foot"><span>${T("Går du i lobby eller champ select, vælger appen selv den rigtige.", "When you enter a lobby or champ select, the app picks the right one by itself.")}</span>
      <label class="md-ask"><span class="switch"><input type="checkbox" id="md-ask"><i></i></span>${T("Spørg, hver gang appen åbnes", "Ask every time the app opens")}</label></div>`;
  document.body.appendChild(el);
  $("#md-ask").checked = !!S.settings.modeAsk;
  $("#md-ask").addEventListener("change", e => post({ mode_ask: e.target.checked }));
  el.addEventListener("click", e => { const b = e.target.closest(".md-panel"); if (b) pickMode(b.dataset.mode); });
  document.addEventListener("keydown", modesKey, true);
  drawModes();
}

// Tallene på kortene: gemte kampe, winrate og hvornår man sidst spillede
function drawModes() {
  for (const k of ["aram", "sr"]) {
    const box = $(`[data-stats="${k}"]`), g = (S.modeGames || {})[k] || { games: 0 };
    const html = g.games ? `<i><b>${fmt(g.games)}</b> ${T("gemte kampe", "saved games")}</i><i><b>${pct(g.wins / g.games)}</b> winrate</i><i>${T("Sidst", "Last")} <b>${ago(g.last)}</b></i>`
      : `<i>${T("Ingen kampe gemt endnu", "No games saved yet")}</i>`;
    if (box && box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html; }
  }
}

function modesKey(e) {
  const el = $("#modes");
  if (!el || $("#welcome") || el.classList.contains("out")) return;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); $(`.md-panel.${e.key === "ArrowLeft" ? "aram" : "sr"}`, el).focus(); }
  else if (e.key === "Escape") { e.stopPropagation(); closeModes(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); e.stopPropagation(); }
}

async function pickMode(mode) {
  const el = $("#modes");
  if (!el || el.classList.contains("out")) return;
  closeModes(mode);
  await setMode(mode);
}

// Det valgte kort vokser ud over hele skærmen, mens siden bagved toner frem
function closeModes(mode) {
  const el = $("#modes");
  if (!el) return;
  document.removeEventListener("keydown", modesKey, true);
  if (mode) $(`.md-panel.${mode}`, el).classList.add("won");
  el.classList.add("out");
  setTimeout(() => el.remove(), FX.on ? 620 : 0);
}
