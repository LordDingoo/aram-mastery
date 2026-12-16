// Venner: et mastery-kapløb mellem dig og dem, du følger, og en profil for hver spiller
// med en direkte sammenligning mod dig selv. Data kommer fra League-klienten (vennelisten,
// mastery og de seneste kampe), så siden kræver ingen nøgle - kun at League er åbent,
// når en spiller skal hentes eller opdateres.

let frMetric = "done", frMetricRift = "ranked", frQ = "", frData = null, frMsg = "";

// Beskeden om deling: vises én gang (første gang efter opdateringen). Delingen starter
// først, når den har været vist.
function shareNotice() {
  const sh = S.share;
  if (!sh || (sh.notice && sh.riftNotice) || !sh.enabled || S.demo || !S.connected || $("#share-note")) return;
  if (!S.profile || !S.profile.mode) return;          // først når velkomsten er overstået
  const el = document.createElement("div");
  el.id = "share-note";
  el.innerHTML = `<div class="share-note" role="status"><div class="share-ic">${svg("friends")}</div>
    <div><b>${sh.notice ? T("Dine Rift-kampe deles nu også", "Your Rift games are now shared too") : T("Din profil deles nu med andre, der bruger ARAM Mastery", "Your profile is now shared with others who use ARAM Mastery")}</b>
      <p>${sh.notice ? T("Appen gemmer nu kampe fra Summoner's Rift, og dine egne tal fra dem sendes til appens server ligesom dine ARAM-kampe, så dine venner kan se dem på Venner-siden. Det kan slås fra under Indstillinger → Deling.",
        "The app now saves Summoner's Rift games, and your own numbers from them are sent to the app's server just like your ARAM games, so your friends can see them on the Friends page. It can be turned off under Settings → Sharing.")
        : T("Dine egne tal (mastery, achievements og gemte ARAM- og Rift-kampe) sendes til appens server, så dine venner kan se dem på den nye Venner-side, og du kan se deres. Det kan slås fra under Indstillinger → Deling.",
        "Your own numbers (mastery, achievements and saved ARAM and Rift games) are sent to the app's server, so your friends can see them on the new Friends page, and you can see theirs. It can be turned off under Settings → Sharing.")}</p></div>
    <button class="btn round" aria-label="${T("Luk", "Close")}">✕</button></div>`;
  document.body.appendChild(el);
  $("button", el).addEventListener("click", () => el.remove());
  post({ share_notice: true });
}

// Kapløbet på Rift handler om rang; de andre tal er de samme som på ARAM-siden
const frM = () => (isRift() ? frMetricRift : frMetric);
const FR_METRICS = () => isRift() ? [["ranked", T("Rang", "Rank")], ["winrate", "Winrate"], ["titles", "MVP + SVP"], ["csMin", "Minions/min"], ["done", `Mastery ${S.target}`]] : [["done", `Mastery ${S.target}`], ["points", T("Point", "Points")], ["levelSum", T("Levels i alt", "Total levels")],
  ["winrate", "Winrate"], ["titles", "MVP + SVP"]];

// Rangen som ét tal, så man kan sammenligne: 400 pr. tier, 100 pr. division, plus LP
const TIER_ORDER = ["IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER"];
const rankPoints = r => { const t = r ? TIER_ORDER.indexOf(r.tier) : -1; return t < 0 ? null : Math.min(t, 7) * 400 + (t >= 7 ? (t - 7) * 1e-3 : ({ IV: 0, III: 100, II: 200, I: 300 })[r.division] || 0) + r.lp; };

function frValue(r, metric = frM()) {
  if (metric === "ranked") return rankPoints(r.ranked);
  if (metric === "csMin") return r.games >= 3 ? r.csMin : null;
  if (metric === "winrate") return r.games >= 3 ? r.winrate : null;
  if (metric === "titles") return r.games ? r.mvp + r.svp : null;
  return r[metric];
}
function frShow(r) {
  const v = frValue(r), k = frM();
  if (v == null) return ["–", k === "ranked" ? T("ingen rang", "unranked") : k === "winrate" || k === "csMin" ? T("for få kampe", "too few games") : T("ingen kampe", "no games")];
  if (k === "ranked") return [tierName(r.ranked), `${r.ranked.lp} LP`];
  if (k === "csMin") return [dec(v, 1), r.role ? POS_NAME[r.role] : games(r.games)];
  if (k === "done") return [fmt(v), `/ ${r.total}`];
  if (k === "points") return [short(v), T("point", "points")];
  if (k === "levelSum") return [fmt(v), T("levels", "levels")];
  if (k === "winrate") return [pct(v), games(r.games)];
  return [fmt(v), `MVP ${r.mvp} · SVP ${r.svp}`];
}

function frAvatar(p, cls = "") {
  const letter = esc((p.name || "?").trim().charAt(0).toUpperCase());
  return `<div class="fr-av ${cls}">${p.icon != null ? `<img src="/img/profile/${p.icon}" alt="" loading="lazy" onerror="this.outerHTML='<span>${letter}</span>'">` : `<span>${letter}</span>`}${p.level ? `<em>${p.level}</em>` : ""}</div>`;
}
const frName = p => `<b>${esc(p.name || T("Ukendt spiller", "Unknown player"))}</b>${p.tag ? `<span>#${esc(p.tag)}</span>` : ""}`;
const frFormDots = form => `<div class="fr-form">${(form || []).map(w => `<i class="${w ? "w" : "l"}"></i>`).join("")}</div>`;

async function frPost(data) {
  try {
    const r = await fetch("/api/friends", { method: "POST", headers: { "X-Token": TOKEN }, body: JSON.stringify(data) });
    return r.ok ? await r.json() : { ok: false, error: "server" };
  } catch { return { ok: false, error: "server" }; }
}
const frError = code => ({
  offline: T("League skal være åbent for at slå en spiller op.", "League must be open to look up a player."),
  format: T("Skriv et Riot ID som Navn#TAG.", "Write a Riot ID as Name#TAG."),
  notfound: T("Fandt ingen spiller med det Riot ID.", "Found no player with that Riot ID."),
  self: T("Det er dig selv – du står allerede på listen.", "That is you – you are already on the list."),
}[code] || T("Noget gik galt. Prøv igen.", "Something went wrong. Try again."));

PAGES.friends = {
  title: () => T("Venner", "Friends"),
  render: dataPage("friends", {
    key: () => JSON.stringify([S.friendsRev, S.matchesRev, S.target, LANG, S.clientOnline]),
    wait: () => { if (frData) drawFriends(frData, true); else paint(waitHTML()); },
    load: () => getJSON("/api/friends"),
    draw: (d, first) => drawFriends(d, first),
  }),
};

function boardHTML(d) {
  const rows = [d.me, ...d.friends];
  const vals = rows.map(r => frValue(r)).filter(v => v != null);
  const max = Math.max(...vals, frM() === "winrate" ? 1 : 0.0001);
  rows.sort((a, b) => (frValue(b) ?? -1) - (frValue(a) ?? -1) || b.points - a.points);
  let place = 0;
  const list = rows.map((r, i) => {
    const v = frValue(r), [big, sub] = frShow(r);
    if (v != null) place++;
    const sameTeam = r.together ? ` · ${T(`${games(r.together.games)} sammen`, `${games(r.together.games)} together`)}` : "";
    return `<div class="fr-row spot rv${r.me ? " me" : ""}" style="--i:${Math.min(i, 14)}" ${r.me ? `data-go="champions"` : `data-friend="${esc(r.puuid)}"`}>
      <span class="pl-place${v != null && place <= 3 ? ` p${place}` : ""}">${v != null ? ordinal(place) : "–"}</span>
      ${frAvatar(r)}
      <div class="fr-who"><div class="fr-name">${frName(r)}${r.me ? `<span class="tag gold">${T("Dig", "You")}</span>` : ""}${r.me ? frVersionTag(r.version, d.latest, true) : r.shared ? frVersionTag(r.version, d.latest, false) : ""}${r.busy ? `<span class="fr-sync" data-tip="${T("Opdaterer…", "Updating…")}"></span>` : ""}</div>
        <div class="fr-sub">${r.role ? `<span class="fr-role" data-tip="${T("Spiller mest", "Mostly plays")} ${POS_NAME[r.role]}">${posIcon(r.role)}</span>` : ""}${r.games ? `${games(r.games)} · ${pct(r.winrate)} winrate` : isRift() ? T("Ingen Rift-kampe set", "No Rift games seen") : T("Ingen ARAM-kampe set", "No ARAM games seen")}${sameTeam}</div></div>
      <div class="fr-top">${r.top.map(c => `<img src="${icon(c)}" alt="" loading="lazy" data-tip="${esc(champName(c))}">`).join("")}</div>
      ${frFormDots(r.form)}
      <div class="fr-bar"><div class="bar ${r.me ? "hex" : ""}"><i data-w="${v == null ? 0 : Math.max(2, v / max * 100).toFixed(1)}"></i></div></div>
      <div class="fr-val${frM() === "ranked" ? " tier" : ""}${v != null && frM() === "ranked" ? ` ${r.ranked.tier.toLowerCase()}` : ""}"><b class="num">${big}</b><span>${sub}</span></div>
      ${r.me ? `<span class="fr-x"></span>` : `<button class="fr-x" data-remove="${esc(r.puuid)}" data-tip="${T("Fjern fra listen", "Remove from the list")}">×</button>`}
    </div>`;
  }).join("");
  const waiting = d.waiting.map(w => `<div class="fr-row waiting rv" data-friend="${esc(w.puuid)}">
      <span class="pl-place">–</span>${frAvatar(w)}
      <div class="fr-who"><div class="fr-name">${frName(w)}</div><div class="fr-sub">${w.busy ? T("Henter fra League-klienten…", "Fetching from the League client…")
        : d.clientOnline ? T("Venter…", "Waiting…") : T("Hentes, næste gang League er åbent", "Fetched the next time League is open")}</div></div>
      <span class="fr-grow"></span>${w.busy ? `<div class="spinner small"></div>` : ""}
      <button class="fr-x" data-remove="${esc(w.puuid)}" data-tip="${T("Fjern fra listen", "Remove from the list")}">×</button></div>`).join("");
  return list + waiting;
}

function suggHTML(d) {
  const q = frQ.trim().toLowerCase().split("#")[0];
  const match = f => !q || f.name.toLowerCase().includes(q);
  const chat = d.suggestions.filter(match), played = d.played.filter(match);
  const chip = (f, extra = "") => `<button class="chip fr-chip${f.online ? " on" : ""}${f.app ? " app" : ""}" data-add="${esc(f.puuid)}" data-tip="${esc(f.name)}#${esc(f.tag)}${extra ? "\n" + extra : ""}${f.app ? "\n" + (isRift() ? T("Har appen: kan dele sine Rift-kampe", "Has the app: can share their Rift games") : T("Har appen: hele historikken", "Has the app: the whole history")) : ""}\n${T("Klik for at følge", "Click to follow")}">
    ${f.icon != null ? `<img src="/img/profile/${f.icon}" alt="" loading="lazy" onerror="this.remove()">` : f.topChamp ? `<img src="${icon(f.topChamp)}" alt="" loading="lazy">` : ""}
    ${esc(f.name)}${f.app ? `<em class="fr-appdot">App</em>` : ""}${f.online ? `<i class="fr-on"></i>` : ""}<span class="fr-plus">+</span></button>`;
  const shown = chat.slice(0, q ? 40 : 18);
  let html = "";
  if (played.length) {
    html += `<div class="chip-label">${T("Folk du spiller med", "People you play with")}</div>
      <div class="chips">${played.map(f => chip(f, T(`${games(f.games)} sammen · ${pct(f.winrate)} winrate`, `${games(f.games)} together · ${pct(f.winrate)} win rate`))).join("")}</div>`;
  }
  if (chat.length) {
    html += `<div class="chip-label">${T("Fra din venneliste", "From your friends list")}<small>${chat.length > shown.length ? T(` · viser ${shown.length} af ${chat.length} – søg for at finde resten`, ` · showing ${shown.length} of ${chat.length} – search to find the rest`) : ""}</small></div>
      <div class="chips">${shown.map(f => chip(f)).join("")}</div>`;
  }
  if (!html) {
    html = `<p class="muted">${q ? T("Ingen på vennelisten matcher. Skriv et helt Riot ID (Navn#TAG) og tryk Enter for at slå en hvilken som helst spiller op.", "Nobody on your friends list matches. Write a full Riot ID (Name#TAG) and press Enter to look up any player.")
      : d.clientOnline ? T("Alle på din venneliste er allerede med.", "Everyone on your friends list is already here.")
      : T("Åbn League, så dukker din venneliste op her.", "Open League and your friends list shows up here.")}</p>`;
  }
  return html;
}

function drawFriends(d, first) {
  frData = d;
  const n = d.friends.length + d.waiting.length;
  setSub(n ? T(`Du følger ${n} ${n === 1 ? "spiller" : "spillere"}`, `You follow ${n} ${n === 1 ? "player" : "players"}`) : "");
  if (first || !$("#fr-board")) {
    paint(`
      <section class="card rv fr-find">
        <div class="fr-find-row">
          <label class="field grow">${svg("search")}<input id="fr-q" placeholder="${T("Søg på vennelisten – eller skriv et Riot ID (Navn#TAG) og tryk Enter", "Search your friends list – or write a Riot ID (Name#TAG) and press Enter")}" value="${esc(frQ)}" spellcheck="false" autocomplete="off"></label>
          <button class="btn primary" id="fr-add">${T("Slå op", "Look up")}</button>
          <button class="btn" id="fr-refresh" data-tip="${T("Hent alle igen fra League-klienten", "Fetch everyone again from the League client")}">${T("Opdater alle", "Update all")}</button>
        </div>
        <p class="fr-msg" id="fr-msg"></p>
        <div id="fr-sugg"></div>
      </section>
      <div class="sec rv">${T("Kapløbet", "The race")}<small id="fr-note"></small><span class="fr-grow"></span>${seg("fr-metric", FR_METRICS().map(([k, l]) => [l, k]), frM())}</div>
      <section class="card rv fr-board" id="fr-board"></section>
      <p class="hint fr-foot" id="fr-foot"></p>`, first);
    const q = $("#fr-q");
    q.addEventListener("input", () => { frQ = q.value; frMsg = ""; $("#fr-msg").textContent = ""; $("#fr-sugg").innerHTML = suggHTML(frData); });
    q.addEventListener("keydown", e => { if (e.key === "Enter") frLookup(); });
    $("#fr-add").addEventListener("click", frLookup);
    $("#fr-refresh").addEventListener("click", () => frPost({ refresh: "all" }));
    bindSeg("fr-metric", v => { if (isRift()) frMetricRift = v; else frMetric = v; $("#fr-board").innerHTML = boardHTML(frData); hydrate($("#fr-board"), true); });
    $("#fr-sugg").addEventListener("click", async e => {
      const b = e.target.closest("[data-add]"); if (!b) return;
      b.disabled = true; b.classList.add("adding");
      const r = await frPost({ add: b.dataset.add });
      if (!r.ok) { frMsg = frError(r.error); $("#fr-msg").textContent = frMsg; b.disabled = false; }
    });
    $("#fr-board").addEventListener("click", e => {
      const b = e.target.closest("[data-remove]"); if (!b) return;
      e.stopPropagation(); hideTooltip();
      frPost({ remove: b.dataset.remove });
    });
  }
  $("#fr-board").innerHTML = n ? boardHTML(d) : `<div class="rv">${boardHTML(d)}</div><div class="empty fr-empty"><h3>${isRift() ? T("Hvem klatrer højest?", "Who climbs the highest?") : T("Hvem når målet først?", "Who reaches the goal first?")}</h3>
    <p>${isRift() ? T("Følg dine venner, så ser du deres rang og roller, hvem der vinder mest, og hvem der oftest er MVP på Rift. Klik på et navn ovenfor, eller slå et Riot ID op.",
      "Follow your friends to see their rank and roles, who wins the most and who is MVP most often on the Rift. Click a name above, or look up a Riot ID.") : T("Følg dine venner, så ser du, hvem der har flest champions på dit mastery-mål, hvem der vinder mest, og hvem der oftest er MVP. Klik på et navn ovenfor, eller slå et Riot ID op.",
      "Follow your friends to see who has the most champions at your mastery goal, who wins the most and who is MVP most often. Click a name above, or look up a Riot ID.")}</p></div>`;
  hydrate($("#fr-board"), first);
  $("#fr-sugg").innerHTML = suggHTML(d);
  $("#fr-msg").textContent = frMsg;
  $("#fr-refresh").hidden = !n || !d.clientOnline;
  // Hvor mange af dem med appen (dig selv med) er på den nyeste version
  const withApp = [d.me, ...d.friends.filter(r => r.shared)].filter(r => r.version);
  const current = withApp.filter(r => !frOutdated(r.version, d.latest)).length;
  $("#fr-note").textContent = withApp.length > 1 && d.latest
    ? T(`${current} af ${withApp.length} med appen er på den nyeste version (${d.latest})`, `${current} of ${withApp.length} with the app are on the newest version (${d.latest})`) : "";
  $("#fr-foot").textContent = d.clientOnline
    ? isRift() ? T("Venner, der har den nyeste version af appen og deler, viser alle deres Rift-kampe. For alle andre viser klienten kun de seneste 20 kampe på tværs af alle tilstande; appen gemmer dem, så tallene bliver bedre, jo længere du følger nogen.",
      "Friends who have the newest version of the app and share show all their Rift games. For everyone else the client only shows the latest 20 games across all modes; the app saves them, so the numbers get better the longer you follow someone.")
    : T("Spillere med mærket App har selv ARAM Mastery og deler, så du ser hele deres historik. For alle andre viser klienten kun de seneste 20 kampe; appen gemmer dem, så tallene bliver bedre, jo længere du følger nogen.",
      "Players marked App have ARAM Mastery themselves and share, so you see their whole history. For everyone else the client only shows the latest 20 games; the app saves them, so the numbers get better the longer you follow someone.")
    : T("League er lukket, så du ser det, appen sidst hentede. Åbn League for at opdatere eller tilføje spillere.", "League is closed, so you see what the app last fetched. Open League to update or add players.");
}

// Appens version hos en spiller, der deler: grøn når den er den nyeste, gul når den er ældre
const frVer = v => String(v || "").split(".").map(n => parseInt(n, 10) || 0);
function frOutdated(v, latest) {
  if (!v || !latest) return false;
  const a = frVer(v), b = frVer(latest);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) < (b[i] || 0);
  return false;
}
function frVersionTag(v, latest, me) {
  const old = frOutdated(v, latest);
  const tip = me
    ? (old ? T(`Du har version ${v}. Den nyeste er ${latest}.`, `You have version ${v}. The newest is ${latest}.`) : T(`Du har den nyeste version (${v})`, `You have the newest version (${v})`))
    : isRift() && !old ? T(`Har appen${v ? ` (${v})` : ""}`, `Has the app${v ? ` (${v})` : ""}`)
    : !v ? T("Har appen og deler: du ser hele historikken", "Has the app and shares: you see the whole history")
    : old ? T(`Har appen og deler, men er på version ${v}. Den nyeste er ${latest}.`, `Has the app and shares, but is on version ${v}. The newest is ${latest}.`)
    : T(`Har appen og deler, og er på den nyeste version (${v})`, `Has the app and shares, and is on the newest version (${v})`);
  return `<span class="tag hex fr-app${old ? " old" : ""}${me ? " mine" : ""}" data-tip="${esc(tip)}">${me ? "" : "App"}${v ? `<em>${esc(v)}</em>` : ""}${v ? (old ? `<i class="fr-vold">↑</i>` : `<i class="fr-vok">✓</i>`) : ""}</span>`;
}

async function frLookup() {
  const q = frQ.trim();
  if (!q) return;
  // Uden # : er der præcis én på vennelisten, der matcher, så følg den
  let target = q;
  if (!q.includes("#")) {
    const hits = (frData ? frData.suggestions : []).filter(f => f.name.toLowerCase().includes(q.toLowerCase()));
    if (hits.length !== 1) { frMsg = hits.length ? T("Flere matcher – klik på den rigtige nedenfor.", "Several match – click the right one below.") : frError("format"); $("#fr-msg").textContent = frMsg; return; }
    target = hits[0].puuid;
  }
  const btn = $("#fr-add"); btn.disabled = true;
  const r = await frPost({ add: target });
  btn.disabled = false;
  if (!r.ok) { frMsg = frError(r.error); $("#fr-msg").textContent = frMsg; return; }
  frQ = ""; frMsg = "";
  go(`friend/${r.puuid}`);
}

// ---------------------------------------------------------------- en spillers profil

PAGES.friend = {
  title: () => T("Spiller", "Player"),
  render: dataPage("friend", {
    key: id => JSON.stringify([id, S.friendsRev, S.matchesRev, S.target, LANG]),
    wait: () => paint(waitHTML()),
    load: id => getJSON(`/api/friend/${id}`),
    draw: (d, first, id) => drawFriend(d, first, id),
  }),
};

// Én række i sammenligningen: din værdi til venstre, deres til højre, bjælker ud fra midten
function h2hRow(label, mine, theirs, show = fmt, lowerWins = false) {
  if (mine == null || theirs == null) return "";
  const max = Math.max(mine, theirs, 1e-9);
  const meWins = lowerWins ? mine < theirs : mine > theirs, tie = mine === theirs;
  const long = String(show(theirs)).length > 7 || String(show(mine)).length > 7 ? " long" : "";     // fx "Emerald II"
  return { html: `<div class="h2h-row${long}${tie ? "" : meWins ? " mine" : " theirs"}">
      <b class="h2h-v l">${show(mine)}</b>
      <div class="h2h-bar l"><i data-w="${(mine / max * 100).toFixed(1)}"></i></div>
      <span class="h2h-label">${label}</span>
      <div class="h2h-bar r"><i data-w="${(theirs / max * 100).toFixed(1)}"></i></div>
      <b class="h2h-v r">${show(theirs)}</b></div>`, win: tie ? 0 : meWins ? 1 : -1 };
}

function duelHTML(d) {
  const mine = d.me.levels, theirs = d.levels;
  const ids = [...new Set([...Object.keys(mine), ...Object.keys(theirs)])];
  let lead = 0, behind = 0, tie = 0;
  const gaps = ids.map(id => {
    const a = mine[id] || [0, 0], b = theirs[id] || [0, 0];
    if (b[0] > a[0]) lead++; else if (a[0] > b[0]) behind++; else tie++;
    return { id: +id, mine: a, theirs: b, diff: b[1] - a[1] };
  }).filter(g => champ(g.id));
  const top = (rows, cls) => rows.slice(0, 6).map(g => `<div class="duel-row ${cls}" data-champ="${g.id}">
      <div class="av"><img src="${icon(g.id)}" alt="" loading="lazy"></div><b>${esc(champName(g.id))}</b>
      <span class="duel-lv"><em class="you">${g.mine[0]}</em><i>vs</i><em class="them">${g.theirs[0]}</em></span>
      <span class="duel-gap">${g.diff > 0 ? "+" : "−"}${short(Math.abs(g.diff))}</span></div>`).join("");
  const theirsTop = gaps.filter(g => g.diff > 0).sort((a, b) => b.diff - a.diff);
  const mineTop = gaps.filter(g => g.diff < 0).sort((a, b) => a.diff - b.diff);
  const total = Math.max(lead + behind + tie, 1), name = esc(d.profile.name);
  return `<div class="sec rv">${T("Mastery-duellen", "The mastery duel")}<small>${T("champion for champion", "champion by champion")}</small></div>
    <section class="card rv duel">
      <div class="duel-split" data-tip="${T(`Du har højest level på ${behind}, ${name} på ${lead}, og I står lige på ${tie}.`, `You have the higher level on ${behind}, ${name} on ${lead}, and you are tied on ${tie}.`)}">
        <i class="you" style="flex:${behind}"></i><i class="tie" style="flex:${tie}"></i><i class="them" style="flex:${lead}"></i></div>
      <div class="duel-nums"><div class="you"><b class="num" data-count="${behind}">${behind}</b><span>${T("du fører", "you lead")}</span></div>
        <div><b class="num" data-count="${tie}">${tie}</b><span>${T("står lige", "tied")}</span></div>
        <div class="them"><b class="num" data-count="${lead}">${lead}</b><span>${T(`${name} fører`, `${name} leads`)}</span></div></div>
      <div class="duel-cols">
        <div><div class="chip-label">${T("Dine største forspring", "Your biggest leads")}</div>${top(mineTop, "you") || `<p class="muted">${T("Ingen endnu.", "None yet.")}</p>`}</div>
        <div><div class="chip-label">${T(`${name}s største forspring`, `${name}'s biggest leads`)}</div>${top(theirsTop, "them") || `<p class="muted">${T("Ingen endnu.", "None yet.")}</p>`}</div>
      </div>
      <p class="hint">${T(`Tallet til højre er forskellen i mastery-point. ${Math.round(behind / total * 100)}% af champions går til dig.`, `The number on the right is the difference in mastery points. ${Math.round(behind / total * 100)}% of the champions go to you.`)}</p>
    </section>`;
}

function friendCard(t, mine, i) {
  const done = t.level >= S.target, my = mine[t.id] || [0, 0];
  return `<div class="cc tilt ${done ? "done" : "todo"}" data-champ="${t.id}" data-wave="${t.id}" style="--i:${Math.min(i, 30)}"
      data-tip="**${esc(champName(t.id))}**\n${fmt(t.points)} ${T("point", "points")}\n${T("Dig", "You")}: level ${my[0]} · ${fmt(my[1])} ${T("point", "points")}">
    <div class="cc-in">
      <img class="cc-art" src="${art("load", t.id, 0)}" alt="" loading="lazy" onerror="this.src='${icon(t.id)}';this.classList.add('fallback')">
      <div class="cc-shade"></div><div class="cc-glare"></div>
      <div class="cc-top"><img class="cc-crest" src="${crestImg(t.level)}" alt=""><div class="cc-lvl"><small>LVL</small><b>${t.level}</b></div></div>
      <div class="cc-bot"><div class="cc-stat">${T("Dig", "You")}: ${my[0]}</div><div class="cc-name">${esc(champName(t.id))}</div>
        <div class="cc-sub">${short(t.points)} ${T("point", "points")}</div></div>
    </div></div>`;
}

function drawFriend(d, first, id) {
  const p = d.profile || {};
  setHeader(p.name || T("Spiller", "Player"), p.tag ? `#${p.tag}` : "");
  const top = `<div class="detail-top rv"><button class="back" id="back">${svg("back")}${T("Tilbage", "Back")}</button>
    <div class="switcher">${d.loading ? "" : `<button class="btn" id="fr-one" ${d.busy || !(d.clientOnline || d.shared) ? "disabled" : ""}>${d.busy ? T("Opdaterer…", "Updating…") : T("Opdater", "Update")}</button>`}
      <button class="btn ${d.pinned ? "on" : "primary"}" id="fr-pin">${d.pinned ? T("Følger ✓", "Following ✓") : T("Følg", "Follow")}</button></div></div>`;
  const bind = () => {
    $("#back").addEventListener("click", goBack);
    $("#fr-pin").addEventListener("click", () => frPost(d.pinned ? { remove: id } : { add: id }));
    const one = $("#fr-one"); if (one) one.addEventListener("click", () => { one.disabled = true; frPost({ refresh: id }); });
  };
  if (d.loading) {
    paint(`${top}<div class="empty" style="min-height:46vh">${d.busy ? `<div class="spinner"></div>` : ""}
      <h3>${d.busy ? T(`Henter ${esc(p.name || "spilleren")} fra League-klienten…`, `Fetching ${esc(p.name || "the player")} from the League client…`)
        : d.clientOnline ? T("Kunne ikke hente spilleren", "Could not fetch the player") : T("League er lukket", "League is closed")}</h3>
      <p>${d.busy ? T("Mastery, seneste kampe og alle spilleres tal i dem.", "Mastery, latest games and every player's numbers in them.")
        : d.clientOnline ? esc(d.error || "") : T("Åbn League, så henter appen spilleren.", "Open League and the app fetches the player.")}</p></div>`, first);
    bind();
    return;
  }
  const m = d.mastery, me = d.me, s = d.summary, a = d.awards, hero = m.top[0];
  const arch = d.radar ? archetype(d.radar) : null;
  const rift = isRift(), mr = me.rift || {}, dr = d.rift || {}, myRank = rankPoints((me.ranked || {}).SOLO), theirRank = rankPoints((d.ranked || {}).SOLO);
  const rankText = v => tierName(v === myRank ? me.ranked.SOLO : d.ranked.SOLO);
  const rows = [
    rift ? h2hRow(T("Rang i Solo/Duo", "Solo/Duo rank"), myRank, theirRank, rankText) : "",
    h2hRow(T(`Champions på mastery ${S.target}`, `Champions at mastery ${S.target}`), me.mastery.done, m.done),
    h2hRow(T("Mastery-point", "Mastery points"), me.mastery.points, m.points, short),
    ...(rift ? [] : [h2hRow(T("Mastery-levels i alt", "Total mastery levels"), me.mastery.levelSum, m.levelSum),
      h2hRow(T("Champions spillet", "Champions played"), me.mastery.played, m.played)]),
  ];
  const both = s.games >= 3 && me.summary.games >= 3;
  if (both) {
    rows.push(h2hRow("Winrate", me.summary.winrate, s.winrate, pct), h2hRow("KDA", me.summary.kda, s.kda, v => dec(v, 2)),
      h2hRow(T("Skade pr. minut", "Damage per minute"), me.perMin && me.perMin.dmg, d.perMin && d.perMin.dmg),
      h2hRow(T("Dødsfald pr. kamp", "Deaths per game"), me.summary.avgD, s.avgD, v => dec(v, 1), true));
    if (rift) rows.push(h2hRow(T("Minions pr. minut", "Minions per minute"), mr.csMin, dr.csMin, v => dec(v, 1)), h2hRow(T("Vision pr. minut", "Vision per minute"), mr.visionMin, dr.visionMin, v => dec(v, 2)));
    if (a.games && me.awards.games) {
      rows.push(h2hRow(T("Score i snit", "Average score"), me.awards.avgScore, a.avgScore, v => dec(v, 1)),
        h2hRow(T("Bedst på holdet", "Best on the team"), (me.awards.mvp + me.awards.svp) / me.awards.games, (a.mvp + a.svp) / a.games, pct));
    }
  }
  const h2h = rows.filter(Boolean);
  const mineWins = h2h.filter(r => r.win > 0).length, theirWins = h2h.filter(r => r.win < 0).length;
  const tg = d.together;
  const gamesNote = s.games ? T(`Bygger på ${games(s.games)} for ${esc(p.name)} og ${games(me.summary.games)} for dig`, `Built on ${games(s.games)} for ${esc(p.name)} and ${games(me.summary.games)} for you`) : "";
  const played = d.champs.map(c => `<span class="chip" data-champ="${c.champ}" data-tip="${games(c.games)} · ${pct(c.winrate)} winrate · KDA ${dec(c.kda, 2)}"><img src="${icon(c.champ)}" alt="">${esc(champName(c.champ))} <b>${c.games}</b></span>`).join("");
  paint(`${top}
    <section class="card flat rv champ-hero fr-hero">
      ${hero ? `<div class="hero-art parallax" data-depth="26" style="background-image:url('${art("full", hero.id, 0)}')"></div>` : ""}
      <div class="hero-shade"></div>
      <div class="ch-in">
        <div class="fr-hero-who">${frAvatar(p, "big")}
          <div class="ch-left"><span class="kicker">${arch ? esc(arch.name) : T("Spiller", "Player")}${hero ? `  ·  ${T("mest spillede", "most played")}: ${esc(champName(hero.id))}` : ""}</span>
            <h1 class="shine">${esc(p.name || "?")}</h1>
            <div class="chips">${p.tag ? `<span class="chip">#${esc(p.tag)}</span>` : ""}
              ${rift && (d.ranked || {}).SOLO ? `<span class="chip fr-tier ${d.ranked.SOLO.tier.toLowerCase()}"><b>${esc(tierName(d.ranked.SOLO))}</b> ${d.ranked.SOLO.lp} LP</span>` : ""}
              ${s.games ? `<span class="chip">${games(s.games)} · <b class="${s.winrate >= .5 ? "good" : "bad"}">${pct(s.winrate)}</b> winrate</span>` : ""}
              ${a.games ? `<span class="chip fr-aw">${awardTag("mvp")}<b>${a.mvp}</b>${awardTag("svp")}<b>${a.svp}</b></span>` : ""}
              ${tg ? `<span class="chip hot" data-tip="${T("Kampe, hvor I var på samme hold (fra dine gemte kampe)", "Games where you were on the same team (from your saved games)")}">${T(`${games(tg.games)} sammen`, `${games(tg.games)} together`)} · ${pct(tg.winrate)}</span>` : ""}
              ${d.shared && !rift ? `<span class="chip fr-shared" data-tip="${T("Spilleren har selv appen og deler sin profil, så du ser hele historikken", "The player has the app and shares their profile, so you see the whole history")}">${T("Deler via appen", "Shares via the app")}${d.extra && d.extra.version ? ` · ${frOutdated(d.extra.version, d.latest) ? T(`version ${d.extra.version} (nyeste er ${d.latest})`, `version ${d.extra.version} (newest is ${d.latest})`) : T(`nyeste version ${d.extra.version}`, `newest version ${d.extra.version}`)}` : ""}${d.extra && d.extra.achievements && d.extra.achievements[1] ? ` · ${d.extra.achievements[0]}/${d.extra.achievements[1]} achievements` : ""}</span>` : ""}
              ${p.private ? `<span class="chip" data-tip="${T("Spilleren har skjult sin profil, så kampene kan mangle.", "The player has hidden their profile, so games may be missing.")}">${T("Skjult profil", "Private profile")}</span>` : ""}</div></div></div>
        <div class="ch-mastery">
          <div class="ch-mbody">
            <div class="ch-lvl"><small>${T(`Champions på mastery ${S.target}`, `Champions at mastery ${S.target}`)}</small><b>${m.done}<i> / ${m.total}</i></b></div>
            <div class="bar ${m.done >= m.total ? "win" : ""}"><i data-w="${(m.done / Math.max(m.total, 1) * 100).toFixed(1)}"></i></div>
            <div class="ch-pts"><span><b>${fmt(m.points)}</b> ${T("point", "points")}</span><span>${T("gns. level", "avg. level")} <b>${dec(m.avgLevel, 1)}</b></span></div>
          </div>
        </div>
      </div>
    </section>
    <div class="grid12">
      <section class="card s7 rv h2h">
        <div class="h2h-head">
          <div class="h2h-side you">${frAvatar(me.profile)}<div><b>${T("Dig", "You")}</b><span>${esc(me.profile.name || "")}</span></div></div>
          <div class="h2h-score"><b class="${mineWins > theirWins ? "win" : ""}">${mineWins}</b><i>–</i><b class="${theirWins > mineWins ? "win" : ""}">${theirWins}</b>
            <small>${mineWins > theirWins ? T("Du fører", "You lead") : theirWins > mineWins ? T(`${esc(p.name)} fører`, `${esc(p.name)} leads`) : T("Helt lige", "Dead even")}</small></div>
          <div class="h2h-side them"><div><b>${esc(p.name || "?")}</b><span>${p.level ? `Level ${p.level}` : ""}</span></div>${frAvatar(p)}</div>
        </div>
        <div class="h2h-rows">${h2h.map(r => r.html).join("")}</div>
        <p class="hint">${both ? gamesNote + "." : rift ? T("Kamp-tallene kommer med, når appen har set mindst 3 Rift-kampe for jer begge.", "The game numbers join in when the app has seen at least 3 Rift games for both of you.")
          : T("Kamp-tallene kommer med, når appen har set mindst 3 ARAM-kampe for jer begge.", "The game numbers join in when the app has seen at least 3 ARAM games for both of you.")}</p>
      </section>
      <section class="card s5 rv radar-card">
        <div class="card-h"><h3>${T("Spillestil", "Playstyle")}</h3><span class="hint legend"><i class="lg gold"></i>${esc(p.name || "")} <i class="lg hex"></i>${T("dig", "you")}</span></div>
        ${d.radar ? `${radarSVG([{ axes: radarAxes(me.radar), cls: "hex" }, { axes: radarAxes(d.radar), cls: "gold" }], radarLabels(d.radar), 320)}
          <div class="arch"><span class="kicker">${esc(p.name)} ${T("er", "is")}</span><b class="shine">${arch.name}</b><p class="muted">${arch.extra}</p></div>`
          : `<div class="empty"><p>${rift ? T("Ingen Rift-kampe blandt spillerens seneste 20 kampe, så der er ingen spillestil at vise endnu.", "No Rift games among the player's latest 20 games, so there is no playstyle to show yet.")
            : T("Ingen ARAM-kampe blandt spillerens seneste 20 kampe, så der er ingen spillestil at vise endnu.", "No ARAM games among the player's latest 20 games, so there is no playstyle to show yet.")}</p></div>`}
      </section>
    </div>
    ${rift && (d.rift || (d.ranked && Object.keys(d.ranked).length)) ? `<div class="grid12">${d.rift ? rolesCardHTML(d.rift, "s8", T(`${esc(p.name)}s roller`, `${esc(p.name)}'s roles`), false) : ""}${rankedCardHTML(d.ranked, d.rift ? "s4" : "s12", T(`${esc(p.name)}s rang`, `${esc(p.name)}'s rank`))}</div>` : ""}
    ${duelHTML(d)}
    <div class="sec rv">${T(`${esc(p.name)}s bedste champions`, `${esc(p.name)}'s best champions`)}<small>${T("klik for din egen side med championen", "click for your own page for the champion")}</small></div>
    <div class="cgrid fr-cgrid wave-zone rv">${m.top.map((t, i) => friendCard(t, me.levels, i)).join("")}</div>
    ${s.games ? `<div class="sec rv">${rift ? T("Rift-kampe", "Rift games") : T("ARAM-kampe", "ARAM games")}<small>${(rift ? d.riftShared : d.shared) ? T(`${games(s.games)} delt fra spillerens egen app`, `${games(s.games)} shared from the player's own app`) : d.pending ? T(`henter alle spilleres tal fra ${games(d.pending)}…`, `fetching all players' numbers from ${games(d.pending)}…`) : T(`${games(s.games)} set af appen`, `${games(s.games)} seen by the app`)}</small></div>
      <section class="card rv"><div class="mini-stats fr-stats">
        <div class="mini-stat"><span class="kicker">Winrate</span><b class="num ${s.winrate >= .5 ? "good" : "bad"}">${pct(s.winrate)}</b><small>${s.wins}–${s.losses}</small></div>
        <div class="mini-stat"><span class="kicker">KDA</span><b class="num">${dec(s.kda, 2)}</b><small>${dec(s.avgK, 1)} / ${dec(s.avgD, 1)} / ${dec(s.avgA, 1)}</small></div>
        <div class="mini-stat"><span class="kicker">${T("Skade pr. kamp", "Damage per game")}</span><b class="num">${short(s.avgDmg)}</b><small>${d.perMin ? `${fmt(d.perMin.dmg)} /min` : ""}</small></div>
        <div class="mini-stat"><span class="kicker">${T("Score i snit", "Average score")}</span><b class="num">${a.games ? dec(a.avgScore, 1) : "–"}</b><small>${a.games ? T(`plads ${dec(a.avgRank, 1)} på holdet`, `place ${dec(a.avgRank, 1)} on the team`) : ""}</small></div>
        <div class="mini-stat"><span class="kicker">${T("Stime nu", "Current streak")}</span><b class="num">${d.streak.current.length || 0}<i class="${d.streak.current.type === "win" ? "good" : "bad"}"> ${d.streak.current.type === "win" ? T("S", "W") : d.streak.current.type ? T("T", "L") : ""}</i></b><small>${T("længste sejrsrække", "longest win streak")} ${d.streak.longestWin}</small></div>
      </div>
      <div class="chip-label">${T("Mest spillede", "Most played")}</div><div class="chips">${played}</div></section>
      <div class="stack mrl fr-games">${d.games.slice(0, 15).map((g, i) => matchRow(g, i).replace(` data-match="${g.id}"`, "")).join("")}</div>` : ""}
    <p class="hint fr-foot">${d.fetched ? T(`Sidst hentet ${ago(d.fetched * 1000)}.`, `Last fetched ${ago(d.fetched * 1000)}.`) : ""} ${d.riotKnown && !rift ? T(`Ældre almindelige ARAM-kampe hentes fra Riots API (${d.riotKnown} kendt).`, `Older regular ARAM games are fetched from Riot's API (${d.riotKnown} known).`) : ""}</p>`, first);
  bind();
}
