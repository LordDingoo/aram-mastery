// Fælles byggeklodser: champion-kort, kamp-rækker, items, achievement-ikoner og -notifikationer,
// champion-tooltip og søgepaletten (Ctrl+K).

const TIERS = () => (LANG === "en" ? ["Bronze", "Silver", "Gold", "Platinum", "Diamond", "Master"]
  : ["Bronze", "Sølv", "Guld", "Platin", "Diamant", "Mester"]);
const ROLES = () => [["all", T("Alle", "All")], ["assassin", T("Snigmorder", "Assassin")], ["fighter", T("Kriger", "Fighter")],
  ["mage", T("Magiker", "Mage")], ["marksman", T("Skytte", "Marksman")], ["support", "Support"], ["tank", "Tank"]];
const roleName = r => (ROLES().find(([k]) => k === r) || [r, r])[1];

// ---------------------------------------------------------------- champion-kort

// "kræver 1 mastery-mærke" - point alene er ikke nok til de fleste levels fra level 4
function markText(c, long = false) {
  if (!c || !c.marks) return "";
  const n = c.marks === 1 ? T("1 mastery-mærke", "1 mastery mark") : T(`${c.marks} mastery-mærker`, `${c.marks} mastery marks`);
  return long ? T(`Kræver også ${n} (S- eller bedre i en kamp) for level ${c.level + 1}`, `Also needs ${n} (S- or better in a game) for level ${c.level + 1}`)
    : T(` · kræver ${n}`, ` · needs ${n}`);
}

function champState(c) {
  const done = c.level >= S.target;
  // Nok point, men Riot kræver også et mastery-mærke (S- eller bedre i en kamp) for næste level
  const needsMark = c.owned && !done && c.marks > 0 && c.until <= 0;
  const cls = (done ? "done" : c.owned ? "todo" : "unowned") + (needsMark ? " needs-mark" : "");
  const left = S.target - c.level;
  const sub = !c.owned ? T("Ikke ejet", "Not owned") : done ? T("Klaret", "Done")
    : needsMark ? (c.marks === 1 ? T("Kræver S-", "Needs S-") : T(`Kræver ${c.marks}× S-`, `Needs ${c.marks}× S-`))
    : T(`Mangler ${left} level`, `${left} ${left === 1 ? "level" : "levels"} to go`);
  return { done, needsMark, cls, sub };
}

function champCard(id, i = 0, { badges = [], stat = null } = {}) {
  const c = champ(id);
  if (!c) return "";
  const st = champState(c);
  const frac = Math.round((c.progress || 0) * 100);
  return `<div class="cc tilt ${st.cls}${badges.length ? " recd" : ""}" data-champ="${id}" data-wave="${id}" data-ctip="${id}"
      ${badges.length ? `data-badges="${esc(badges.join(", "))}"` : ""} style="--i:${Math.min(i, 30)}">
    <div class="cc-in">
      <img class="cc-art" src="${art("load", id, favSkin(id))}" alt="" loading="lazy" onerror="this.src='${icon(id)}';this.classList.add('fallback')">
      <div class="cc-shade"></div><div class="cc-glare"></div>
      <div class="cc-top">${c.level ? `<img class="cc-crest" src="${crestImg(c.level)}" alt="">` : "<span></span>"}
        <div class="cc-lvl"><small>LVL</small><b>${c.level}</b></div></div>
      ${badges.length ? `<span class="cc-star">★</span>` : ""}
      <div class="cc-bot">
        ${stat ? `<div class="cc-stat">${stat}</div>` : ""}
        <div class="cc-name">${esc(c.name)}</div>
        <div class="cc-sub">${st.done ? `<svg viewBox="0 0 24 24"><path d="M5 12.5l4.500 4.500L19 7.500"/></svg>` : ""}${st.sub}</div>
        <div class="bar ${st.done ? "win" : st.needsMark ? "hex" : "todo"}"><i style="width:${st.done && !frac ? 100 : frac}%"></i></div>
      </div>
    </div>
  </div>`;
}

function champTip(id, badges) {
  const c = champ(id);
  if (!c) return "";
  const t = DB.dash && DB.dash.table && DB.dash.table[id];
  let rows = `${T("Mastery level", "Mastery level")} <b>${c.level}</b> · ${fmt(c.points)} ${T("point", "points")}`;
  if (c.owned && c.until > 0) rows += `<br>${fmt(c.until)} ${T("point til level", "points to level")} ${c.level + 1}`;
  if (c.owned && c.marks) rows += `<br><span class="gold">${markText(c, true)}</span>`;
  if (!c.owned) rows += `<br>${T("Ikke ejet", "Not owned")}`;
  if (t) rows += `<br><span class="tt-k">${games(t.games)} · ${pct(t.winrate)} winrate · KDA ${dec(t.kda, 2)}</span>`;
  const roles = rolesOf(id).map(roleName).join(" · ");
  const rec = badges ? `<br><span class="gold">★ ${esc(badges)}</span>` : "";
  return `<b>${esc(c.name)}</b>${roles ? ` <span class="tt-k">· ${esc(roles)}</span>` : ""}<br>${rows}${rec}`;
}

// ---------------------------------------------------------------- items og kamp-rækker

function itemsHTML(items, n = 7) {
  const list = (items || []).slice(0, n);
  return `<div class="items">${list.map(id => id ? `<img src="${itemImg(id)}" alt="" loading="lazy" onerror="this.outerHTML='<i></i>'">` : "<i></i>").join("")}</div>`;
}

// Placering blandt alle spillere i kampen: "1." / "1st"
const ordinal = n => (LANG === "en" ? `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}` : `${n}.`);
// Scorens fordeling på de fem kategorier (insights.score_breakdown), til tooltips
const SCORE_CATS = () => ({ combat: T("Kamp", "Combat"), teamplay: T("Holdspil", "Teamplay"), survival: T("Overlevelse", "Survival"),
  frontline: T("Frontlinje", "Frontline"), objectives: T("Tårne", "Objectives"), macro: T("Farm og vision", "Farm and vision") });
const SCORE_STATS = () => ({ dmg: T("skade", "damage"), dpg: T("skade pr. guld", "damage per gold"), k: "kills", kda: "KDA",
  kp: T("deltagelse i kills", "kill participation"), cc: "crowd control", heal: "heal", d: T("dødsfald", "deaths"),
  mit: T("skade afbødet", "damage mitigated"), turret: T("tårnskade", "turret damage"),
  obj: T("skade på objectives", "objective damage"), cs: "minions", vision: "vision" });
const SCORE_CLASSES = () => ({ mage: "Mage", marksman: "Marksman", assassin: "Assassin", fighter: "Fighter", tank: "Tank", support: "Support" });
function scoreTip(p) {
  const head = T(`Nr. ${p.place} af alle i kampen · score **${dec(p.score, 0)}**`, `#${p.place} of everyone in the game · score **${dec(p.score, 0)}**`);
  const b = p.bd;
  if (!b) return head;
  const pts = v => (v > 0 ? "+" : v < 0 ? "−" : "") + dec(Math.abs(v), 0);
  const cats = SCORE_CATS(), stats = SCORE_STATS(), cls = SCORE_CLASSES()[b.cls];
  const order = Object.keys(cats).filter(c => c in b.cats).sort((x, y) => (b.cats[y] || 0) - (b.cats[x] || 0));
  const lines = [head, p.pos ? T(`50 er det forventede for en ${POS_NAME[p.pos].toLowerCase()}-spiller`, `50 is expected for a ${POS_NAME[p.pos].toLowerCase()} player`) : T(`50 er det forventede${cls ? ` for en ${cls}` : ""} med den champion`, `50 is expected${cls ? ` for a ${cls}` : ""} on that champion`),
    order.map(c => `${cats[c]} ${pts(b.cats[c] || 0)}`).join(" · ")];
  if (b.best && b.best.length) lines.push(`${T("Bedst", "Best")}: ${b.best.map(s => stats[s]).join(", ")}`);
  if (b.worst && b.worst.length) lines.push(`${T("Svagest", "Worst")}: ${b.worst.map(s => stats[s]).join(", ")}`);
  return lines.join("\n");
}
const placeTag = p => (p.place ? `<span class="pl-place${p.place <= 3 ? ` p${p.place}` : ""}" data-tip="${esc(scoreTip(p))}">${ordinal(p.place)}</span>` : "");

// MVP (bedste på det vindende hold, guld) og SVP (bedste på det tabende hold, blå)
const AWARD_ICON = {
  mvp: '<svg viewBox="0 0 24 20"><path d="M2 6.5 7 11l5-8 5 8 5-4.5-2 10H4z"/></svg>',
  svp: '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.500L12 17.400 6.100 20.500l1.200-6.500L2.500 9.400l6.600-.9z"/></svg>',
};
const awardTip = a => (a === "mvp" ? T("MVP: bedste spiller på det vindende hold", "MVP: best player on the winning team")
  : T("SVP: bedste spiller på det tabende hold", "SVP: best player on the losing team"));
const awardTag = (a, cls = "") => (a ? `<span class="award ${a} ${cls}" data-tip="${awardTip(a)}">${AWARD_ICON[a]}${a.toUpperCase()}</span>` : "");

function multiTag(m) {
  if (m.penta) return `<span class="tag gold">Penta</span>`;
  if (m.quadra) return `<span class="tag violet">Quadra</span>`;
  if (m.triple) return `<span class="tag hex">Triple</span>`;
  return "";
}

function matchRow(m, i = 0, { date = true } = {}) {
  const ratio = kdaOf(m);
  const tags = multiTag(m) + (m.d === 0 && m.win ? `<span class="tag win">${T("Uden at dø", "Deathless")}</span>` : "")
    + (m.mode === "KIWI" ? `<span class="tag">Mayhem</span>` : m.pos ? `<span class="tag">${modeName(m.mode)}</span>` : "");
  return `<div class="mr spot ${m.win ? "win" : "loss"}${m.cs != null ? " has-cs" : ""} rv" style="--i:${Math.min(i, 14)}" data-match="${m.id}"
      data-tip="${esc(champName(m.champ))}${m.skinName ? " · " + esc(m.skinName) : ""}">
    <div class="mr-art" style="background-image:url('${splash(m.champ, m.skin)}')"></div>
    <div class="mr-who"><div class="av"><img src="${icon(m.champ)}" alt="" loading="lazy"></div>
      <div><div class="mr-res">${m.win ? T("Sejr", "Victory") : T("Tab", "Defeat")}${awardTag(m.award)}</div>
      <div class="mr-meta">${esc(champName(m.champ))}${m.pos ? ` · ${POS_NAME[m.pos]}` : ""}</div><div class="mr-meta faint">${date ? dateText(m.time) : timeText(m.time)}${m.dur ? ` · ${Math.round(m.dur / 60)} min` : ""}</div></div></div>
    <div class="mr-kda"><b>${m.k}<i>/</i>${m.d}<i>/</i>${m.a}</b><span class="${ratio >= 4 ? "gold" : ""}">KDA ${dec(ratio, 2)}</span>${m.score != null ? `<span class="mr-score" data-tip="${T(`Score ${dec(m.score, 0)} · nr. ${m.rank} på holdet${m.place ? ` · nr. ${m.place} af ${m.players}` : ""}`, `Score ${dec(m.score, 0)} · #${m.rank} on the team${m.place ? ` · #${m.place} of ${m.players}` : ""}`)}">${dec(m.score, 0)}</span>` : ""}</div>
    <div class="mr-tags">${tags}</div>
    ${itemsHTML(m.items)}
    ${m.cs != null ? `<div class="mr-dmg mr-cs"><b>${fmt(m.cs)}</b><span>cs</span></div>` : ""}
    <div class="mr-dmg"><b>${fmt(m.dmg)}</b><span>${T("skade", "damage")}</span></div>
  </div>`;
}

// ---------------------------------------------------------------- achievement-ikoner

const ACH_ICONS = {
  blade: '<path d="M19 3l-9.5 9.5M19 3h-4M19 3v4"/><path d="M8 11l5 5M6.5 14.5l3 3M4 20l3.5-3.5"/>',
  penta: '<path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.6-5.3 3.6-8.3 1.6 1.5 2.1 3 2.1 4.4 1-1 1.6-2.5 1.5-4.4 3 2.2 5.8 5.2 5.8 8.6 0 3.4-2.6 5.9-6.5 5.9z"/><path d="M12 21c-1.6 0-2.7-1.1-2.7-2.6 0-1.6 1.4-2.6 2.7-4.2 1.3 1.6 2.7 2.6 2.7 4.2 0 1.5-1.1 2.6-2.7 2.6z"/>',
  phoenix: '<path d="M12 20v-6"/><path d="M12 14c-2-4-6-5-9-4 2 1 3 3 3 5 2-1 4-1 6-1z"/><path d="M12 14c2-4 6-5 9-4-2 1-3 3-3 5-2-1-4-1-6-1z"/><circle cx="12" cy="7" r="2.2"/><path d="M12 4.8l1-2"/>',
  burst: '<path d="M12 2l1.8 5.2L19 5l-2.2 5.2L22 12l-5.2 1.8L19 19l-5.2-2.2L12 22l-1.8-5.2L5 19l2.2-5.2L2 12l5.2-1.8L5 5l5.2 2.2z"/>',
  cards: '<rect x="3" y="6" width="11" height="15" rx="2"/><path d="M8 3.5h9a2 2 0 0 1 2 2V18"/>',
  gem: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M9 3l3 18 3-18"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path d="M5 19h14"/>',
  bridge: '<path d="M2 17h20M4 17v-4M20 17v-4M2 13h20"/><path d="M6 13a6 6 0 0 1 12 0"/>',
  bridge2: '<path d="M2 17h20M2 13h20M3 17v-4M12 17v-4M21 17v-4"/><path d="M3.5 13a4 4 0 0 1 8 0M12.5 13a4 4 0 0 1 8 0"/>',
  bridge3: '<path d="M2 17h20M2 13h20M2 17v-4M8.7 17v-4M15.3 17v-4M22 17v-4"/><path d="M2.5 13a3 3 0 0 1 6 0M9.2 13a3 3 0 0 1 6 0M15.8 13a3 3 0 0 1 6 0"/><path d="M12 8V4"/>',
  laurel: '<path d="M8 20c-3-3-4.5-7-3.5-12M16 20c3-3 4.5-7 3.5-12"/><path d="M5 11c1.5.2 2.6 1 3 2.3M4.6 7.5c1.5 0 2.7.7 3.2 2M19 11c-1.5.2-2.6 1-3 2.3M19.4 7.5c-1.5 0-2.7.7-3.2 2"/><path d="M12 6.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2L8.8 8.8l2.2-.3z"/>',
  laurel2: '<path d="M8 20c-3-3-4.5-7-3.5-12M16 20c3-3 4.5-7 3.5-12"/><path d="M5 11c1.5.2 2.6 1 3 2.3M19 11c-1.5.2-2.6 1-3 2.3"/><path d="M9.5 6l.8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.5.8.3-1.7L7.1 7.8l1.7-.2zM14.5 6l.8 1.6 1.7.2-1.2 1.2.3 1.7-1.6-.8-1.5.8.3-1.7-1.2-1.2 1.7-.2z"/>',
  stars: '<path d="M12 3l1.6 3.3 3.6.5-2.6 2.5.6 3.6L12 11.2 8.8 12.9l.6-3.6L6.8 6.8l3.6-.5zM6 13l1 2 2.2.3-1.6 1.6.4 2.1L6 18l-2 1 .4-2.1L2.8 15.3 5 15zM18 13l1 2 2.2.3-1.6 1.6.4 2.1L18 18l-2 1 .4-2.1-1.6-1.6L17 15z"/>',
};
function achIcon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ACH_ICONS[name] || ACH_ICONS.stars}</svg>`;
}
const medal = (a, size = "") => `<span class="medal ${size} ${a.level ? `t${Math.min(a.level, 6)}` : "lv0"}">${achIcon(a.icon)}${a.level ? `<em>${a.level}</em>` : ""}</span>`;

// ---------------------------------------------------------------- achievement-notifikationer
//
// Vises øverst i midten og bliver, til man kører musen hen over - achievements låses typisk
// op lige efter en kamp, mens man kigger på klienten. Ulæste tælles også i menuen.

function showToasts() {
  const seen = new Set(load("seenToasts", { ids: [] }).ids);
  const box = $("#toasts");
  let fresh = false;
  for (const t of (S.toasts || [])) {
    const key = `${t.id}:${t.ts}`;
    if (seen.has(key)) continue;
    seen.add(key); fresh = true;
    const el = document.createElement("div");
    el.className = `toast t${Math.min(t.level || 1, 6)}`;
    el.innerHTML = `${medal(t)}<div><small>${T("Achievement låst op", "Achievement unlocked")}</small><b></b><span class="tier"></span></div>`;
    $("b", el).textContent = T(t.name, t.nameEn || t.name);
    $(".tier", el).textContent = t.level ? `Level ${t.level} · ${TIERS()[Math.min(t.level, 6) - 1]}` : "";
    const close = () => {
      if (el.classList.contains("out")) return;
      el.classList.add("out"); setTimeout(() => { el.remove(); layoutToasts(); }, 400);
    };
    // Lille pause først, så den ikke forsvinder med det samme, hvis musen tilfældigvis står der.
    const born = performance.now();
    el.addEventListener("mouseenter", () => { if (performance.now() - born > 700) close(); else setTimeout(close, 700); });
    box.appendChild(el);
  }
  if (fresh) { save("seenToasts", { ids: [...seen].slice(-80) }); SFX.chime(); }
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
    more.textContent = T(`+${all.length - 3} mere – se alle`, `+${all.length - 3} more – see all`);
  } else if (more) more.remove();
}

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
  if (b) { b.textContent = n; b.hidden = !n; }
}

// ---------------------------------------------------------------- søgepaletten (Ctrl+K)

const pal = { open: false, sel: 0, rows: [] };
function openPalette() {
  if (!S || !S.connected) return;
  pal.open = true; pal.sel = 0;
  const box = $("#palette");
  box.hidden = false;
  box.innerHTML = `<div class="pal"><div class="pal-in">${svg("search")}<input id="pal-q" placeholder="${T("Søg efter en champion eller en side…", "Search for a champion or a page…")}" autocomplete="off" spellcheck="false"></div>
    <div class="pal-list" id="pal-list"></div>
    <div class="pal-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> ${T("vælg", "select")}</span><span><kbd>Enter</kbd> ${T("åbn", "open")}</span><span><kbd>Esc</kbd> ${T("luk", "close")}</span></div></div>`;
  const q = $("#pal-q");
  q.addEventListener("input", () => { pal.sel = 0; drawPalette(); });
  q.focus();
  drawPalette();
}
function closePalette() { pal.open = false; $("#palette").hidden = true; $("#palette").innerHTML = ""; }
function drawPalette() {
  const q = $("#pal-q").value.trim().toLowerCase();
  const pages = NAV().filter(([, label]) => !q || label.toLowerCase().includes(q)).map(([k, label]) => ({ type: "page", key: k, label }));
  let champs = S.overview.filter(id => champ(id) && (!q || champ(id).name.toLowerCase().includes(q)));
  // Bedste træf først: navne der starter med søgningen, derefter højeste mastery
  champs.sort((a, b) => (champ(b).name.toLowerCase().startsWith(q) - champ(a).name.toLowerCase().startsWith(q)) || (champ(b).points - champ(a).points));
  pal.rows = [...(q ? [] : pages), ...champs.slice(0, q ? 9 : 6).map(id => ({ type: "champ", id })), ...(q ? pages : [])];
  pal.sel = clamp(pal.sel, 0, Math.max(0, pal.rows.length - 1));
  $("#pal-list").innerHTML = pal.rows.map((r, i) => r.type === "page"
    ? `<div class="pal-row${i === pal.sel ? " sel" : ""}" data-i="${i}"><span class="pal-ic">${svg(r.key)}</span><b>${esc(r.label)}</b><span>${T("Side", "Page")}</span></div>`
    : `<div class="pal-row${i === pal.sel ? " sel" : ""}" data-i="${i}"><div class="av"><img src="${icon(r.id)}" alt=""></div><b>${esc(champName(r.id))}</b>
        <span>Level ${champ(r.id).level}${champ(r.id).level >= S.target ? " ✓" : ""}</span></div>`).join("")
    || `<div class="empty" style="padding:26px">${T("Ingen træf", "No matches")}</div>`;
  const sel = $(".pal-row.sel"); if (sel) sel.scrollIntoView({ block: "nearest" });
}
function pickPalette(i) {
  const r = pal.rows[i]; if (!r) return;
  closePalette();
  if (r.type === "page") setTab(r.key); else openChamp(r.id);
}
$("#palette").addEventListener("click", e => {
  const row = e.target.closest(".pal-row");
  if (row) pickPalette(+row.dataset.i); else if (!e.target.closest(".pal")) closePalette();
});
$("#palette-btn").addEventListener("click", openPalette);
document.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); pal.open ? closePalette() : openPalette(); return; }
  if (!pal.open) return;
  if (e.key === "Escape") { e.stopPropagation(); closePalette(); }
  else if (e.key === "ArrowDown") { e.preventDefault(); pal.sel = Math.min(pal.sel + 1, pal.rows.length - 1); drawPalette(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); pal.sel = Math.max(pal.sel - 1, 0); drawPalette(); }
  else if (e.key === "Enter") pickPalette(pal.sel);
}, true);
