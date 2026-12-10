// Settings: mastery-mål, vindue, random build og hvor data ligger.

function renderSettings(fresh) {
  if (!fresh) { updateSettings(); return; }
  view.innerHTML = `
    <section class="glass set-card">
      <h3>Mastery-mål</h3>
      <div class="set-row"><span>Hvilket mastery-level tæller som klaret</span>
        <div class="stepper"><button id="st-down" aria-label="Lavere mål">−</button><b id="st-target"></b><button id="st-up" aria-label="Højere mål">+</button></div></div>
    </section>
    <section class="glass set-card">
      <h3>Sprog</h3>
      <div class="set-row"><span>Appens sprog</span>
        ${seg("st-lang", [["Dansk", "da"], ["English", "en"]], S.settings.language || "en")}</div>
    </section>
    <section class="glass set-card">
      <h3>Vindue</h3>
      <div class="set-row"><span>Altid øverst over andre vinduer</span>
        <label class="switch"><input type="checkbox" id="st-ontop"><i></i></label></div>
      <div class="set-row" style="margin-top:8px"><span>Pause under kampen<br><span class="muted small">Til en PC, der er presset under spillet: appen henter ingen live-tal og står helt stille, mens kampen kører.</span></span>
        <label class="switch"><input type="checkbox" id="st-gamepause"><i></i></label></div>
    </section>
    <section class="glass set-card">
      <h3>Fejringer</h3>
      <div class="set-row"><span>Spil en lille fanfare, når en champion stiger i mastery</span>
        <label class="switch"><input type="checkbox" id="st-sound"><i></i></label></div>
      <div class="set-row" style="margin-top:8px"><span class="muted">Se hvordan det ser ud</span>
        <button class="ghost-btn" id="st-test-cel">Prøv fejringen</button></div>
    </section>
    <section class="glass build-panel set-card" id="build-panel">
      <div class="build-head"><h3>🎲 Random build</h3>
        <label class="switch" title="Slå random build til/fra"><input type="checkbox" id="build-on"><i></i></label></div>
      <p>Laver et tilfældigt build i champ select, viser det i loading screen og sender det til shoppen i spillet.</p>
      <div class="build-row"><span class="muted">Items</span>
        ${seg("build-mode", [["Passer til champion", "champ"], ["Total tilfældig", "random"]], S.settings.buildMode)}</div>
    </section>
    <section class="glass set-card">
      <h3>Brugerflade</h3>
      <div class="set-row"><span>Den nye eller den klassiske<br><span class="muted small">Den nye har bredt vindue, Indsigt og MVP/SVP. Alle dine data er de samme.</span></span>
        ${seg("st-ui", [["Ny", "new"], ["Klassisk", "classic"]], "classic")}</div>
    </section>
    <section class="glass set-card">
      <h3>Deling</h3>
      <div class="set-row"><span>Del min profil med andre, der bruger appen<br><span class="muted small">Dine egne tal sendes til ARAM Masterys server: Riot ID, mastery, achievements og dine gemte ARAM-kampe. Så kan dine venner se dem på Venner-siden i den nye brugerflade. Slår du det fra, slettes din profil på serveren.</span></span>
        <label class="switch"><input type="checkbox" id="st-share"><i></i></label></div>
    </section>
    <section class="glass set-card">
      <h3>Opdatering</h3>
      <div class="set-row"><span>Du har version ${esc(S.version || "")}<br><span class="muted small" id="st-upd-msg">Appen tjekker selv hver halve time</span></span>
        <button class="ghost-btn" id="st-upd">Søg efter opdatering</button></div>
    </section>
    <section class="glass set-card">
      <h3>Patch notes</h3>
      <div class="set-row"><span class="muted">Alle ændringer i appen, nyeste først</span>
        <button class="ghost-btn" id="st-pn">Se patch notes</button></div>
    </section>
    <section class="glass set-card">
      <h3>Data</h3>
      <p class="muted">Alt gemmes lokalt på din computer: gemte kampe, skins, champ select-registreringer, achievements og indstillinger. Er deling slået til, sendes en kopi af dine egne tal også til serveren.</p>
      <div class="set-row"><span class="muted">Mappe</span><code id="st-dir"></code></div>
      <p class="muted small">Champion-klassificeringen til holdanalysen kan rettes i <code>champion_roles.json</code> i samme mappe.</p>
    </section>
    <p class="muted small center">ARAM Mastery ${esc(S.version || "")} · ikke godkendt af Riot Games</p>`;
  $("#st-down").addEventListener("click", () => post({ target_level: S.target - 1 }));
  $("#st-up").addEventListener("click", () => post({ target_level: S.target + 1 }));
  $("#st-ontop").addEventListener("change", e => post({ ontop: e.target.checked }));
  $("#st-gamepause").addEventListener("change", e => post({ game_pause: e.target.checked }));
  bindSeg("st-lang", v => post({ language: v }));
  $("#build-on").addEventListener("change", e => post({ build_enabled: e.target.checked }));
  bindSeg("build-mode", v => post({ build_mode: v }));
  $("#st-sound").checked = ui.sound === true;
  $("#st-sound").addEventListener("change", e => { ui.sound = e.target.checked; save("ui", ui); });
  bindSeg("st-ui", v => { if (v !== "classic") post({ ui: v }); });
  $("#st-share").addEventListener("change", e => post({ share: e.target.checked }));
  $("#st-upd").addEventListener("click", checkForUpdate);
  $("#st-pn").addEventListener("click", openPatchNotes);
  $("#st-test-cel").addEventListener("click", () => {
    const owned = S.overview.filter(id => champ(id) && champ(id).owned && champ(id).level > 0);
    const id = owned[Math.floor(Math.random() * owned.length)] || S.overview[0];
    testCelebrate(id, champ(id).level, champ(id).level >= S.target);
  });
  updateSettings();
}

async function checkForUpdate() {
  const btn = $("#st-upd"), msg = $("#st-upd-msg");
  btn.disabled = true;
  msg.textContent = "Søger...";
  let r = null;
  try {
    const res = await fetch("/api/update-check", { method: "POST", headers: { "X-Token": TOKEN } });
    if (res.ok) r = await res.json();
  } catch {}
  if (!$("#st-upd")) return;               // siden er skiftet imens
  btn.disabled = false;
  if (r && r.update) { S.update = r.update; updateBar(); }
  msg.textContent = !r || r.result === "error" ? "Kunne ikke kontakte GitHub - prøv igen senere"
    : r.result === "available" ? `Version ${r.update.version} er klar - se bjælken øverst`
    : r.result === "disabled" ? "Opdatering virker kun i den installerede app"
    : "Du har den nyeste version";
}

function updateSettings() {
  if (!$("#st-target")) return;
  $("#st-target").textContent = S.target;
  $("#st-ontop").checked = !!S.settings.onTop;
  $("#st-gamepause").checked = !!S.settings.gamePause;
  $("#st-share").checked = !!(S.share && S.share.enabled);
  const on = !!S.settings.buildEnabled;
  $("#build-panel").classList.toggle("on", on);
  $("#build-on").checked = on;
  selSeg("build-mode", S.settings.buildMode);
  $("#st-dir").textContent = S.dataDir || "%LOCALAPPDATA%\\ARAM Mastery";
}
