// Mastery-fejring: når en champion stiger i mastery, fylder championens splash vinduet,
// en chokbølge går ud fra midten, mastery-emblemet slår ned med lysstråler og guld-konfetti,
// og level-tallet ruller op. Ekstra fejring, når målet nås. Lyd kan slås til i Indstillinger.

const celQueue = [];
let celActive = false;

function checkCelebrations() {
  const seen = new Set(load("seenCelebrations", { ids: [] }).ids);
  for (const c of (S.celebrations || [])) {
    if (seen.has(c.id) || celQueue.some(q => q.id === c.id)) continue;
    celQueue.push(c);
  }
  // Vent til vinduet er synligt (fx når man skifter tilbage fra spillet), så man ser det hele
  if (!celActive && celQueue.length && document.visibilityState === "visible") showCelebration(celQueue.shift());
}
document.addEventListener("visibilitychange", () => { if (S && document.visibilityState === "visible") checkCelebrations(); });

function showCelebration(c) {
  celActive = true;
  const seen = load("seenCelebrations", { ids: [] });
  seen.ids = [...seen.ids, c.id].slice(-50); save("seenCelebrations", seen);
  const toTarget = Math.max(0, c.target - c.level);
  const el = document.createElement("div");
  el.id = "celebrate";
  el.className = c.reachedTarget ? "cel-goal" : "";
  el.innerHTML = `
    <div class="cel-bg" style="background-image:url('${art("full", c.champ, c.skin)}')"></div>
    <div class="cel-shade"></div>
    <div class="cel-shock"></div><div class="cel-shock s2"></div>
    <canvas class="cel-confetti"></canvas>
    <div class="cel-content">
      <div class="cel-kicker">${c.reachedTarget ? T("Mastery-mål nået", "Mastery goal reached") : T("Mastery level op", "Mastery level up")}</div>
      <div class="cel-crest-wrap"><div class="cel-rays"></div><div class="cel-halo"></div><img class="cel-crest" src="${crestImg(c.level)}" alt=""></div>
      <div class="cel-level"><small>Level</small><b>${c.from || 0}</b></div>
      <h2 class="cel-name shine"></h2>
      <div class="cel-sub">${c.reachedTarget ? T(`Du har nået dit mål på mastery ${c.target} med championen`, `You have reached your goal of mastery ${c.target} with the champion`)
        : c.from ? T(`Fra level ${c.from}${toTarget ? ` · ${toTarget} level til dit mål` : ""}`, `From level ${c.from}${toTarget ? ` · ${toTarget} to your goal` : ""}`)
        : T(`Din første mastery med championen${toTarget ? ` · ${toTarget} level til dit mål` : ""}`, `Your first mastery with the champion${toTarget ? ` · ${toTarget} to your goal` : ""}`)}</div>
      <button class="btn primary cel-btn">${T("Fortsæt", "Continue")}</button>
    </div>`;
  $(".cel-name", el).textContent = champName(c.champ);
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  // Emblemet lander efter ~0,7 s: dér ruller tallet, og konfettien skydes af
  setTimeout(() => {
    if (!el.isConnected) return;
    const b = $(".cel-level b", el);
    b.textContent = c.level; b.classList.add("pop");
    confetti($(".cel-confetti", el), c.reachedTarget ? 280 : 160);
    SFX.fanfare(c.reachedTarget);
  }, 720);
  const close = () => {
    if (!el.isConnected || el.classList.contains("hide")) return;
    el.classList.remove("show"); el.classList.add("hide");
    document.removeEventListener("keydown", onKey, true);
    setTimeout(() => {
      el.remove(); celActive = false;
      if (celQueue.length) showCelebration(celQueue.shift());
    }, 450);
  };
  const onKey = e => { if (e.key === "Escape" || e.key === "Enter") { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true);
  $(".cel-btn", el).addEventListener("click", close);
  el.addEventListener("click", e => { if (e.target === el || e.target.classList.contains("cel-shade")) close(); });
}

// Til test og "Prøv fejringen" i Indstillinger
window.testCelebrate = (champId, level, reachedTarget = false) => {
  const id = champId || S.overview[0];
  const c = champ(id);
  showCelebration({ id: `test-${Date.now()}`, champ: +id, from: Math.max(0, (level || c.level) - 1),
    level: level || Math.max(1, c.level), target: S.target, reachedTarget, skin: favSkin(+id) || 0 });
};
