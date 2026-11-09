// Mastery-fejring: når en champion stiger i mastery, fylder championens splash vinduet,
// det rigtige mastery-emblem flyver ind med lysstråler og guld-konfetti, og der spilles
// en lille fanfare (kan slås fra under Settings). Ekstra fejring når målet nås.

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
  const name = champName(c.champ);
  const crest = `img/mastery/mastery-${Math.max(1, Math.min(10, c.level))}.png`;
  const toTarget = Math.max(0, c.target - c.level);
  const el = document.createElement("div");
  el.id = "celebrate";
  el.className = c.reachedTarget ? "goal" : "";
  el.innerHTML = `
    <div class="cel-bg" style="background-image:url('${splash(c.champ, c.skin)}')"></div>
    <div class="cel-shade"></div>
    <canvas class="cel-confetti"></canvas>
    <div class="cel-content">
      <div class="cel-kicker">${c.reachedTarget ? "Mastery-mål nået" : "Mastery level op"}</div>
      <div class="cel-crest-wrap"><div class="cel-rays"></div><img class="cel-crest" src="${crest}" alt=""></div>
      <div class="cel-level">Level ${c.level}</div>
      <h2 class="cel-name"></h2>
      <div class="cel-sub">${c.reachedTarget ? `Du har nået dit mål på mastery ${c.target} med championen`
        : c.from ? `Fra level ${c.from}${toTarget ? ` · ${toTarget} level til dit mål` : ""}`
        : `Din første mastery med championen${toTarget ? ` · ${toTarget} level til dit mål` : ""}`}</div>
      <button class="cel-btn">Fortsæt</button>
    </div>`;
  $(".cel-name", el).textContent = name;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  confetti($(".cel-confetti", el), c.reachedTarget ? 260 : 150);
  if (load("ui", {}).sound === true) fanfare(c.reachedTarget);   // lyd er slået fra som standard
  const close = () => {
    if (!el.isConnected) return;
    el.classList.remove("show"); el.classList.add("hide");
    document.removeEventListener("keydown", onKey);
    setTimeout(() => {
      el.remove(); celActive = false;
      if (celQueue.length) showCelebration(celQueue.shift());
    }, 450);
  };
  const onKey = e => { if (e.key === "Escape" || e.key === "Enter") close(); };
  document.addEventListener("keydown", onKey);
  $(".cel-btn", el).addEventListener("click", close);
  el.addEventListener("click", e => { if (e.target === el || e.target.classList.contains("cel-shade")) close(); });
}

// Guld-konfetti der skyder op fra midten og daler ned
function confetti(canvas, count) {
  const ctx = canvas.getContext("2d");
  const dpr = devicePixelRatio || 1;
  const W = canvas.width = innerWidth * dpr, H = canvas.height = innerHeight * dpr;
  const colors = ["#f0e6d2", "#c8aa6e", "#e9c46a", "#ffffff", "#8fb3ff", "#d68bff", "#46c97b"];
  const parts = Array.from({ length: count }, () => {
    const a = -Math.PI / 2 + (Math.random() - .5) * 1.9, v = (7 + Math.random() * 9) * dpr;
    return { x: W / 2 + (Math.random() - .5) * 60 * dpr, y: H * .42, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
             r: (3 + Math.random() * 4) * dpr, rot: Math.random() * 6, vr: (Math.random() - .5) * .3,
             c: colors[Math.random() * colors.length | 0], shape: Math.random() < .3 ? "circle" : "rect" };
  });
  // Fysikken regnes i "60 Hz-skridt" ud fra den rigtige tid, så den ser ens ud på 60, 144
  // og 171 Hz-skærme. Skridtet har et loft, så den ikke springer frem efter at have været skjult.
  let t = 0, last = null;
  const frame = now => {
    const k = last == null ? 1 : Math.min((now - last) / (1000 / 60), 3);
    last = now; t += k / 60;
    ctx.clearRect(0, 0, W, H);
    const drag = Math.pow(.99, k);
    for (const p of parts) {
      p.vy += .24 * dpr * k; p.vx *= drag; p.vy *= drag;
      p.x += p.vx * k; p.y += p.vy * k; p.rot += p.vr * k;
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 2.6) / 1.4);
      ctx.fillStyle = p.c;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      if (p.shape === "circle") { ctx.beginPath(); ctx.arc(0, 0, p.r * .6, 0, 7); ctx.fill(); }
      else ctx.fillRect(-p.r, -p.r * .45, p.r * 2, p.r * .9);
      ctx.restore();
    }
    if (t < 4 && canvas.isConnected) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Lille fanfare lavet med Web Audio (ingen lydfiler)
function fanfare(big) {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const master = ac.createGain(); master.gain.value = .18; master.connect(ac.destination);
    const notes = big ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const t = ac.currentTime + i * .11;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = "triangle"; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .02);
      g.gain.exponentialRampToValueAtTime(.001, t + (i === notes.length - 1 ? 1.4 : .35));
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 1.5);
    });
    setTimeout(() => ac.close(), 2500);
  } catch {}
}

// Til test og "Prøv fejringen" i Settings
window.testCelebrate = (champId, level, reachedTarget = false) => {
  const c = champ(champId) || champ(S.overview[0]);
  const id = champId || S.overview[0];
  showCelebration({ id: `test-${Date.now()}`, champ: +id, from: Math.max(0, (level || c.level) - 1),
    level: level || Math.max(1, c.level), target: S.target, reachedTarget, skin: favSkin(+id) || 0 });
};
