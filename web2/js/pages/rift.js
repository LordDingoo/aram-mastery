// Det, der kun findes på Summoner's Rift: roller, rang, champ select med begge hold og bans,
// og drager/baron under kampen.

const POS = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"];
const POS_NAME = { TOP: "Top", JUNGLE: "Jungle", MIDDLE: "Mid", BOTTOM: "Bot", UTILITY: "Support" };
const POS_ICON = {       // banens lanes: den, rollen handler om, er fyldt ud
  TOP: '<path class="on" d="M4 4h14l-4 4H8v6l-4 4z"/><path d="M20 8v12H8l3-3h6v-6z"/>',
  JUNGLE: '<path class="on" d="M5 3c4 4 6 8 7 18-2-2-5-4-6-7 1 .5 2 1 3 2C8 11 7 7 5 3zM19 3c-3 4-5 7-5.500 11-.2 3 .5 4 0 6 2-1 5-3.500 5-6.500-1 .5-1.500 1-2 1.500 0-4 1-8 2.500-12z"/>',
  MIDDLE: '<path class="on" d="M4 20v-4L16 4h4v4L8 20z"/><path d="M4 4h8L9 7H7v2l-3 3zM20 20h-8l3-3h2v-2l3-3z"/>',
  BOTTOM: '<path class="on" d="M20 20H6l4-4h6v-6l4-4z"/><path d="M4 16V4h12l-3 3H7v6z"/>',
  UTILITY: '<path class="on" d="M12 3l2.500 3-1 2 2.500 2h6c-1 3-3 4-5.500 4L14 20l-2 1.500L10 20l-2.500-6C5 14 3 13 2 10h6l2.500-2-1-2z"/>',
};
const posIcon = p => (POS_ICON[p] ? `<svg viewBox="0 0 24 24" class="pos" aria-hidden="true">${POS_ICON[p]}</svg>` : "");

// ---------------------------------------------------------------- overblik og indsigt

const TIER_NAME = { IRON: ["Jern", "Iron"], BRONZE: ["Bronze", "Bronze"], SILVER: ["Sølv", "Silver"], GOLD: ["Guld", "Gold"], PLATINUM: ["Platin", "Platinum"],
  EMERALD: ["Emerald", "Emerald"], DIAMOND: ["Diamant", "Diamond"], MASTER: ["Master", "Master"], GRANDMASTER: ["Grandmaster", "Grandmaster"], CHALLENGER: ["Challenger", "Challenger"] };
const tierName = r => `${T(...(TIER_NAME[r.tier] || [r.tier, r.tier]))} ${r.division}`.trim();

function rankedCardHTML(ranked, cls = "s4", title = T("Din rang", "Your rank")) {
  const row = (key, label) => {
    const r = (ranked || {})[key];
    if (!r) return `<div class="rk-row none"><span class="rk-gem"></span><div><small>${label}</small><b>${T("Ingen rang endnu", "Unranked")}</b></div></div>`;
    const top = ["MASTER", "GRANDMASTER", "CHALLENGER"].includes(r.tier);
    return `<div class="rk-row ${r.tier.toLowerCase()}"><span class="rk-gem"></span><div><small>${label}</small><b>${esc(tierName(r))}</b>
      <div class="bar"><i data-w="${top ? 100 : clamp(r.lp, 0, 100)}"></i></div></div>
      <span class="rk-lp"><b>${r.lp}</b> LP<small>${plural(r.wins, "sejr", "sejre", "win", "wins")}</small></span></div>`;
  };
  return `<section class="card ${cls} rv ranked-card"><div class="card-h"><h3>${title}</h3></div>${row("SOLO", "Solo/Duo")}${row("FLEX", "Flex")}</section>`;
}

// De fem roller side om side: den, du spiller mest, er fremhævet
function rolesCardHTML(rift, cls = "s8", title = T("Dine roller", "Your roles"), mine = true) {
  if (!rift) return "";
  const played = p => (rift.roles[p] || {}).games || 0;
  const most = POS.reduce((b, p) => (played(p) > played(b) ? p : b), "TOP");
  return `<section class="card ${cls} rv roles-card"><div class="card-h"><h3>${title}</h3>
      <span class="hint"><b>${dec(rift.csMin, 1)}</b> minions/min · <b>${dec(rift.visionMin, 1)}</b> vision/min</span></div>
    <div class="roles">${POS.map(p => {
      const r = rift.roles[p];
      if (!r) return `<div class="role off">${posIcon(p)}<b>${POS_NAME[p]}</b><span>${T("ikke spillet", "not played")}</span></div>`;
      const c = r.champs[0];
      const tipText = `**${POS_NAME[p]}** · ${games(r.games)}\nKDA ${dec(r.kda, 2)} · ${dec(r.csMin, 1)} minions/min · ${dec(r.visionMin, 1)} vision/min\n${T("Mest", "Mostly")} ${champName(c.champ)} (${games(c.games)})`;
      return `<div class="role${p === most ? " main" : ""}" data-champ="${c.champ}" style="--art:url('${splash(c.champ, mine ? favSkin(c.champ) : 0)}')" data-tip="${esc(tipText)}">
        <i class="role-art"></i>${posIcon(p)}<b>${POS_NAME[p]}</b><em class="${r.winrate >= .5 ? "good" : "bad"}">${pct(r.winrate)}</em><span>${games(r.games)}</span></div>`;
    }).join("")}</div></section>`;
}

// Indsigt: tabel over rollerne og de to Rift-rekorder
function riftInsightsHTML(rift) {
  if (!rift) return "";
  const rows = POS.filter(p => rift.roles[p]).map(p => [p, rift.roles[p]]).sort((a, b) => b[1].games - a[1].games);
  const enough = rows.filter(([, r]) => r.games >= 3);
  const cell = (r, key, text) => `<td class="${enough.length > 1 && r.games >= 3 && r[key] === Math.max(...enough.map(([, x]) => x[key])) ? "top" : ""}">${text}</td>`;
  const rec = (label, r, v) => `<section class="card s6 rv rec click" data-match="${r.id}" data-tip="${esc(champName(r.champ))} · ${r.k}/${r.d}/${r.a} · ${shortDate(r.time)}">
    <div class="av"><img src="${icon(r.champ)}" alt=""></div><div><span class="kicker">${label}</span><b class="num">${v}</b></div></section>`;
  return `<div class="sec rv">${T("Rolle for rolle", "Role by role")}<small>${T("bedste tal fremhævet fra 3 kampe", "best numbers highlighted from 3 games")}</small></div>
    <section class="card rv compare role-table"><table>
      <thead><tr><th>${T("Rolle", "Role")}</th><th>${T("Kampe", "Games")}</th><th>Winrate</th><th>KDA</th><th>Minions/min</th><th>Vision/min</th><th>${T("Skade/min", "Damage/min")}</th><th>${T("Mest spillet", "Most played")}</th></tr></thead>
      <tbody>${rows.map(([p, r]) => `<tr><td class="who">${posIcon(p)}${POS_NAME[p]}</td><td>${r.games}</td>${cell(r, "winrate", pct(r.winrate))}${cell(r, "kda", dec(r.kda, 2))}
        ${cell(r, "csMin", dec(r.csMin, 1))}${cell(r, "visionMin", dec(r.visionMin, 2))}${cell(r, "dmgMin", fmt(r.dmgMin))}
        <td><div class="role-champs">${r.champs.map(c => `<div class="av" data-champ="${c.champ}" data-ctip="${c.champ}"><img src="${icon(c.champ)}" alt=""></div>`).join("")}</div></td></tr>`).join("")}</tbody></table></section>
    <div class="grid12 rift-recs">${rec(T("Flest minions pr. minut", "Most minions per minute"), rift.bestCs, dec(rift.bestCs.value, 1))}${rec(T("Bedste vision score", "Best vision score"), rift.bestVision, fmt(rift.bestVision.value))}</div>`;
}

// ---------------------------------------------------------------- champ select

function draftRow(p, side) {
  const bits = [p.me ? T("Dig", "You") : "", p.pos ? POS_NAME[p.pos] : "", p.champ && p.hover ? T("overvejer", "considering") : ""].filter(Boolean);
  return `<div class="dr-row ${side}${p.me ? " me" : ""}${p.hover ? " hover" : ""}${p.champ ? "" : " none"}" ${p.champ ? `data-champ="${p.champ}" data-ctip="${p.champ}"` : ""}>
    ${p.champ ? `<i class="dr-art" style="background-image:url('${splash(p.champ, p.me ? favSkin(p.champ) : 0)}')"></i>` : ""}
    ${p.pos ? `<span class="dr-pos">${posIcon(p.pos)}</span>` : ""}
    ${p.champ ? `<div class="av"><img src="${icon(p.champ)}" alt=""></div>` : `<div class="av empty-av"></div>`}
    <div class="dr-who"><b>${p.champ ? esc(champName(p.champ)) : T("Vælger…", "Picking…")}</b><span>${bits.join(" · ")}</span></div></div>`;
}

function draftTeam(list, t, bans, side, title) {
  const banRow = Array.from({ length: Math.max(5, bans.length) }, (_, i) => bans[i]
    ? `<div class="av ban" data-ctip="${bans[i]}"><img src="${icon(bans[i])}" alt=""></div>` : `<div class="av ban none"></div>`).join("");
  const split = t ? `<div class="split" data-tip="${T("Fordeling af holdets skade", "The team's damage split")}"><i class="ad" style="width:${t.ad * 100}%"><span>AD ${Math.round(t.ad * 100)}%</span></i><i class="ap" style="width:${t.ap * 100}%"><span>AP ${Math.round(t.ap * 100)}%</span></i></div>` : "";
  return `<section class="card rv dr-team ${side}"><div class="dr-head"><b>${title}</b><div class="dr-bans" data-tip="Bans">${banRow}</div></div>
    <div class="dr-rows">${list.map(p => draftRow(p, side)).join("") || `<p class="muted">${T("Modstanderne er skjult i denne tilstand.", "The opponents are hidden in this mode.")}</p>`}</div>${split}</section>`;
}

function draftPick(c, i) {
  return `<div class="mp-row spot${i === 0 ? " top" : ""}" data-champ="${c.champ}">
    <div class="mp-art" style="background-image:url('${splash(c.champ, favSkin(c.champ))}')"></div>
    <div class="av"><img src="${icon(c.champ)}" alt=""></div>
    <div class="mp-body">
      <div class="mp-line"><b>${esc(champName(c.champ))}</b>${i === 0 ? `<span class="tag gold">${T("Bedste bud", "Best bet")}</span>` : ""}<span class="mp-lv">Level ${c.level}</span></div>
      <div class="bar"><i data-w="${Math.max(2, Math.round(c.progress * 100))}"></i></div>
      <div class="mp-line small">${c.games ? `<span><b class="${c.winrate >= .5 ? "good" : "bad"}">${pct(c.winrate)}</b> · ${games(c.games)} · KDA ${dec(c.kda, 1)}</span>` : `<span>${T("Ikke spillet i rollen endnu", "Not played in the role yet")}</span>`}
        <span class="mp-left">${c.pointsLeft ? T(`${fmt(c.pointsLeft)} til level ${c.level + 1}`, `${fmt(c.pointsLeft)} to level ${c.level + 1}`) : ""}</span></div></div></div>`;
}

function renderDraft(fresh) {
  const D = S.draft;
  const key = JSON.stringify([D, LANG, D.picks.map(p => favSkin(p.champ))]);
  if (!fresh && key === liveKey) return;
  const first = fresh || !$("#draft");
  liveKey = key;
  const pos = D.pos ? POS_NAME[D.pos].toLowerCase() : "";
  const title = !D.pos ? T("Dine bedste bud", "Your best picks") : D.pos === "UTILITY" ? T("Dine bedste bud som support", "Your best support picks")
    : T(`Dine bedste bud i ${pos}`, `Your best picks in ${pos}`);
  const note = D.roleGames ? T(`Dine egne tal fra ${games(D.roleGames)} i rollen tæller mest, derefter mastery. Bannede og valgte champions er sorteret fra.`, `Your own numbers from ${games(D.roleGames)} in the role count most, then mastery. Banned and picked champions are left out.`)
    : T("Ingen gemte kampe i rollen endnu, så buddene bygger på din mastery og de champions, Riot anbefaler i rollen.", "No saved games in the role yet, so the picks are built on your mastery and the champions Riot recommends in the role.");
  const t = D.teamInfo;
  const html = `<div id="draft" class="draft">
    <div class="stack">
      <section class="card rv dr-picks"><div class="card-h"><h3>${title}</h3><span class="hint" data-tip="${esc(note)}"><span class="info">i</span></span></div>
        <div class="mp-list">${D.picks.map(draftPick).join("") || `<p class="muted">${T("Ingen bud endnu.", "No picks yet.")}</p>`}</div></section>
      ${t && t.count >= 2 ? `<section class="card rv dr-advice"><p class="advice ${t.flags.length ? "warn" : "ok"}">${esc(adviceText(t))}</p></section>` : ""}
    </div>
    ${draftTeam(D.team, t, D.bans, "ours", T("Dit hold", "Your team"))}${draftTeam(D.enemy, D.enemyInfo, D.enemyBans, "theirs", T("Modstandere", "Opponents"))}</div>`;
  if (first) paint(html, true); else morph($(".page", view), html);
}

// ---------------------------------------------------------------- i kamp: drager, baron m.m.

const DRAKE = { Fire: ["Ilddrage", "Infernal"], Water: ["Havdrage", "Ocean"], Earth: ["Bjergdrage", "Mountain"], Air: ["Skydrage", "Cloud"],
  Hextech: ["Hextech", "Hextech"], Chemtech: ["Chemtech", "Chemtech"], Elder: ["Elder", "Elder"] };
const OBJ_NAME = () => ({ dragon: T("Drage", "Dragon"), baron: "Baron", herald: "Rift Herald", grubs: "Voidgrubs", atakhan: "Atakhan" });
const OBJ_EVENT = { DragonKill: "dragon", BaronKill: "baron", HeraldKill: "herald", HordeKill: "grubs", AtakhanKill: "atakhan" };
const drakeName = d => (DRAKE[d] ? T(...DRAKE[d]) : "");

// Spillets egne billeder (web2/img/objectives): en drage efter typen, resten efter navnet
const objIcon = (kind, drake) => `img/objectives/${kind === "dragon" ? (DRAKE[drake] ? drake.toLowerCase() : "dragon") : kind}.png`;

// Fire pladser pr. hold: den fjerde drage giver dragon soul. Elder kommer efter dem.
function objectivesHTML(L, myTeam) {
  if (!L.objectives) return "";
  const names = OBJ_NAME();
  const side = (o, cls) => {
    const all = o.dragons || [], small = all.filter(d => d !== "Elder"), elder = all.filter(d => d === "Elder").length;
    const slots = Array.from({ length: Math.max(4, small.length) }, (_, i) => small[i] === undefined ? `<i class="ob-slot"></i>`
      : `<i class="ob-ic" data-tip="${esc(drakeName(small[i]) || names.dragon)}"><img src="${objIcon("dragon", small[i])}" alt=""></i>`).join("");
    const big = (kind, n, label) => (n ? `<i class="ob-ic big ${kind}" data-tip="${label}${n > 1 ? ` × ${n}` : ""}"><img src="${objIcon(kind)}" alt="">${n > 1 ? `<b>${n}</b>` : ""}</i>` : "");
    const soul = small.length >= 4;
    return `<div class="ob-side ${cls}"><div class="ob-drakes${soul ? " soul" : ""}" ${soul ? "" : `data-tip="${T(`${4 - small.length} drager til dragon soul`, `${4 - small.length} dragons to dragon soul`)}"`}>${slots}</div>
      ${soul ? `<span class="ob-soul">Soul</span>` : ""}${big("elder", elder, "Elder")}${["baron", "atakhan", "herald", "grubs"].map(k => big(k, o[k] || 0, names[k])).join("")}</div>`;
  };
  return `<section class="card rv objectives">${side(L.objectives[myTeam] || {}, "ours")}<h3>Objectives</h3>${side(L.objectives[myTeam === "ORDER" ? "CHAOS" : "ORDER"] || {}, "theirs")}</section>`;
}
