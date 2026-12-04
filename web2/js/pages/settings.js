// Indstillinger: mastery-mål, sprog, vindue, effekter og lyd, random build og hvor data ligger.

PAGES.settings = {
  title: () => T("Indstillinger", "Settings"),
  render(fresh) {
    if (!fresh) { updateSettings(); return; }
    const card = (title, body, cls = "") => `<section class="card rv set-card ${cls}"><h3>${title}</h3>${body}</section>`;
    const row = (text, control, sub = "") => `<div class="set-row"><span>${text}${sub ? `<small>${sub}</small>` : ""}</span>${control}</div>`;
    paint(`<div class="settings">
      ${card(T("Mastery-mål", "Mastery goal"), row(T("Hvilket mastery-level tæller som klaret", "Which mastery level counts as done"),
        `<div class="stepper"><button id="st-down" aria-label="−">−</button><b id="st-target"></b><button id="st-up" aria-label="+">+</button></div>`,
        T("Kan også ændres nederst i menuen – rul med musehjulet over tallet", "Can also be changed at the bottom of the menu – scroll the mouse wheel over the number")))}
      ${card(T("Brugerflade", "Interface"), row(T("Den nye eller den klassiske", "The new one or the classic"), seg("st-ui", [[T("Ny", "New"), "new"], [T("Klassisk", "Classic"), "classic"]], "new"),
        T("Den klassiske er det smalle vindue, som appen altid har haft. Alle dine data er de samme.", "The classic one is the narrow window the app has always had. All your data stays the same.")))}
      ${card(T("Opdatering", "Update"),
        row(`${T("Du har version", "You have version")} ${esc(S.version || "")}<small id="st-upd-msg">${T("Appen tjekker selv hver halve time", "The app checks by itself every half hour")}</small>`, `<button class="btn" id="st-upd">${T("Søg efter opdatering", "Check for update")}</button>`)
        + row(`<span class="muted">${T("Alle ændringer i appen, nyeste først", "Every change in the app, newest first")}</span>`, `<button class="btn" id="st-pn">Patch notes</button>`))}
      ${card(T("Deling", "Sharing"),
        row(T("Del min profil med andre, der bruger appen", "Share my profile with others who use the app"), `<label class="switch"><input type="checkbox" id="st-share"><i></i></label>`,
          T("Dine egne tal sendes til ARAM Masterys server: Riot ID, mastery, achievements og dine gemte ARAM-kampe. Så kan dine venner se hele din historik på Venner-siden, og du kan se deres. Slår du det fra, slettes din profil på serveren.",
            "Your own numbers are sent to the ARAM Mastery server: Riot ID, mastery, achievements and your saved ARAM games. Then your friends can see your whole history on the Friends page, and you can see theirs. If you turn it off, your profile on the server is deleted."))
        + row(`<span class="muted" id="st-share-msg"></span>`, ""))}
      ${card(T("Sprog", "Language"), row(T("Appens sprog", "The app's language"), seg("st-lang", [["Dansk", "da"], ["English", "en"]], S.settings.language || "da")))}
      ${card(T("Vindue", "Window"), row(T("Altid øverst over andre vinduer", "Always on top of other windows"), `<label class="switch"><input type="checkbox" id="st-ontop"><i></i></label>`,
        T("Vinduets størrelse huskes til næste gang", "The window size is remembered for next time")))}
      ${card(T("Effekter og lyd", "Effects and sound"),
        row(T("Fulde effekter", "Full effects"), `<label class="switch"><input type="checkbox" id="st-fx"><i></i></label>`,
          T("Nordlys, støvkorn, 3D-vip og sløret glas. Slå fra på en langsom maskine.", "Aurora, motes, 3D tilt and blurred glass. Turn off on a slow machine."))
        + row(T("Rolig under kampen", "Calm during the game"), `<label class="switch"><input type="checkbox" id="st-gamecalm"><i></i></label>`,
          T("Slår animationer, støvkorn og slør fra, mens en kamp kører, så appen ikke tager FPS fra spillet.", "Turns off animations, motes and blur while a game is running, so the app does not take FPS from the game."))
        + row(T("Pause under kampen", "Pause during the game"), `<label class="switch"><input type="checkbox" id="st-gamepause"><i></i></label>`,
          T("Til en PC, der er presset under spillet: appen henter ingen live-tal og står helt stille, mens kampen kører. Kampen hentes, når den er slut.", "For a PC that struggles during the game: the app fetches no live numbers and stands completely still while the game is running. The game is fetched when it is over."))
        + row(T("Lyd ved level up og achievements", "Sound on level up and achievements"), `<label class="switch"><input type="checkbox" id="st-sound"><i></i></label>`)
        + row(`<span class="muted">${T("Se hvordan en mastery-fejring ser ud", "See what a mastery celebration looks like")}</span>`, `<button class="btn" id="st-test-cel">${T("Prøv fejringen", "Try the celebration")}</button>`))}
      ${card("🎲 Random build",
        row(T("Lav et tilfældigt build i champ select", "Make a random build in champ select"), `<label class="switch"><input type="checkbox" id="build-on"><i></i></label>`,
          T("Vises i loading screen og sendes til shoppen i spillet", "Shown in the loading screen and sent to the in-game shop"))
        + row("Items", seg("build-mode", [[T("Passer til champion", "Fits the champion"), "champ"], [T("Total tilfældig", "Totally random"), "random"]], S.settings.buildMode)), "build-panel")}
      ${card("Data", `<p class="muted">${T("Alt gemmes lokalt på din computer: gemte kampe, skins, champ select-registreringer, achievements og indstillinger. Er deling slået til, sendes en kopi af dine egne tal også til serveren.",
          "Everything is saved locally on your computer: saved games, skins, champ select records, achievements and settings. If sharing is on, a copy of your own numbers is also sent to the server.")}</p>
        ${row(`<span class="muted">${T("Mappe", "Folder")}</span>`, `<code id="st-dir"></code>`)}
        ${row(`<span class="muted">${T("Gemte kampe", "Saved games")}</span>`, `<b id="st-games"></b>`)}
        <p class="hint">${T("Champion-klassificeringen til holdanalysen kan rettes i", "The champion classification for the team analysis can be adjusted in")} <code>champion_roles.json</code> ${T("i samme mappe.", "in the same folder.")}</p>`)}
      ${card(T("Genveje", "Shortcuts"), row(T("Søg efter champion eller side", "Search for a champion or a page"), `<span><kbd>Ctrl</kbd> <kbd>K</kbd></span>`) + row(T("Tilbage", "Back"), `<kbd>Esc</kbd>`))}
    </div>
    <p class="hint center rv">ARAM Mastery ${esc(S.version || "")} · ${T("ikke godkendt af Riot Games", "not endorsed by Riot Games")}</p>`);
    bindSeg("st-ui", v => { if (v !== "new") post({ ui: v }); });
    $("#st-upd").addEventListener("click", checkForUpdate);
    $("#st-pn").addEventListener("click", openNotes);
    $("#st-down").addEventListener("click", () => post({ target_level: S.target - 1 }));
    $("#st-up").addEventListener("click", () => post({ target_level: S.target + 1 }));
    $("#st-ontop").addEventListener("change", e => post({ ontop: e.target.checked }));
    $("#st-gamepause").addEventListener("change", e => post({ game_pause: e.target.checked }));
    bindSeg("st-lang", v => post({ language: v }));
    $("#st-share").addEventListener("change", e => post({ share: e.target.checked }));
    $("#build-on").addEventListener("change", e => post({ build_enabled: e.target.checked }));
    bindSeg("build-mode", v => post({ build_mode: v }));
    $("#st-fx").checked = FX.on;
    $("#st-fx").addEventListener("change", e => { ui.fx = e.target.checked ? "full" : "calm"; save("ui", ui); FX.apply(); });
    $("#st-gamecalm").checked = ui.gameCalm !== false;
    $("#st-gamecalm").addEventListener("change", e => { ui.gameCalm = e.target.checked; save("ui", ui); FX.apply(); });
    $("#st-sound").checked = ui.sound === true;
    $("#st-sound").addEventListener("change", e => { ui.sound = e.target.checked; save("ui", ui); if (ui.sound) SFX.chime(); });
    $("#st-test-cel").addEventListener("click", () => {
      const owned = S.overview.filter(id => champ(id) && champ(id).owned && champ(id).level > 0);
      const id = owned[Math.floor(Math.random() * owned.length)] || S.overview[0];
      testCelebrate(id, champ(id).level, champ(id).level >= S.target);
    });
    updateSettings();
  },
};

function updateSettings() {
  if (!$("#st-target")) return;
  $("#st-target").textContent = S.target;
  $("#st-ontop").checked = !!S.settings.onTop;
  $("#st-gamepause").checked = !!S.settings.gamePause;
  const on = !!S.settings.buildEnabled;
  $(".build-panel").classList.toggle("on", on);
  $("#build-on").checked = on;
  selSeg("build-mode", S.settings.buildMode);
  $("#st-dir").textContent = S.dataDir || "";
  $("#st-games").textContent = fmt(S.games || 0);
  const sh = S.share || {};
  $("#st-share").checked = !!sh.enabled;
  $("#st-share").disabled = !!S.demo;
  $("#st-share-msg").textContent = S.demo ? T("Demo-data deles ikke.", "Demo data is not shared.")
    : !sh.enabled ? T("Deling er slået fra. Intet sendes.", "Sharing is off. Nothing is sent.")
    : sh.status === "ok" ? T(`Din profil er delt · ${fmt(sh.games)} kampe sendt`, `Your profile is shared · ${fmt(sh.games)} games sent`)
    : sh.status === "offline" ? T("Kunne ikke kontakte serveren – prøver igen om lidt.", "Could not reach the server – trying again shortly.")
    : T("Starter om et øjeblik…", "Starting in a moment…");
}

async function checkForUpdate() {
  const btn = $("#st-upd"), msg = $("#st-upd-msg");
  btn.disabled = true;
  msg.textContent = T("Søger…", "Checking…");
  let r = null;
  try {
    const res = await fetch("/api/update-check", { method: "POST", headers: { "X-Token": TOKEN } });
    if (res.ok) r = await res.json();
  } catch {}
  if (!$("#st-upd")) return;               // siden er skiftet imens
  btn.disabled = false;
  if (r && r.update) { S.update = r.update; updateShell(); }
  msg.textContent = !r || r.result === "error" ? T("Kunne ikke kontakte GitHub – prøv igen senere", "Could not reach GitHub – try again later")
    : r.result === "available" ? T(`Version ${r.update.version} er klar – se knappen øverst`, `Version ${r.update.version} is ready – see the button at the top`)
    : r.result === "disabled" ? T("Opdatering virker kun i den installerede app", "Updating only works in the installed app")
    : T("Du har den nyeste version", "You have the latest version");
}

// Patch notes: alle versioner, nyeste først. Teksterne ligger i den klassiske brugerflades
// patchnotes.js (PATCH_NOTES), så de kun skal skrives ét sted.
function openNotes() {
  if ($("#notes")) return;
  const en = LANG === "en";
  const date = d => {
    if (!d) return "";
    const [y, m, day] = d.split("-").map(Number);
    return new Date(y, m - 1, day).toLocaleDateString(en ? "en-GB" : "da-DK", { day: "numeric", month: "long", year: "numeric" });
  };
  const el = document.createElement("div");
  el.id = "notes";
  el.innerHTML = `<div class="notes" role="dialog" aria-modal="true">
    <div class="notes-head"><h3>Patch notes</h3><button class="btn round" id="notes-x" aria-label="${T("Luk", "Close")}">✕</button></div>
    <div class="notes-list">${PATCH_NOTES.map((n, i) => { const [title, items] = n[en ? "en" : "da"]; return `<article class="note${i === 0 ? " newest" : ""}">
      <div class="note-top"><span class="tag ${i === 0 ? "gold" : ""}">${n.v}</span><b>${esc(title)}</b>${n.v === S.version ? `<span class="tag hex">${T("Din version", "Your version")}</span>` : ""}<span class="note-date">${date(n.date)}</span></div>
      <ul>${items.map(t => `<li>${esc(t)}</li>`).join("")}</ul></article>`; }).join("")}</div></div>`;
  document.body.appendChild(el);
  const close = () => { el.remove(); document.removeEventListener("keydown", onKey, true); };
  const onKey = e => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true);
  el.addEventListener("click", e => { if (e.target === el) close(); });
  $("#notes-x").addEventListener("click", close);
}
