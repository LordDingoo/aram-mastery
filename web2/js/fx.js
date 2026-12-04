// Effekterne: baggrunden (splash der skifter blødt + støvkorn der driver), lyset der følger
// musen på kortene, 3D-vip, parallakse, bølgen, konfetti og lyd. Alt kan dæmpes under
// Indstillinger ("Færre effekter") og følger Windows' "reducer bevægelse".

const FX = {
  // Rolig tilstand: mens en kamp kører, står appen helt stille (ingen animationer, støvkorn
  // eller slør), så den ikke tager grafikkort fra spillet. Kan slås fra under Indstillinger.
  inGame: false,
  get gameCalm() { return this.inGame && ui.gameCalm !== false; },
  game(now) { if (now !== this.inGame) { this.inGame = now; this.apply(); } },
  get on() { return !this.gameCalm && (ui.fx || (matchMedia("(prefers-reduced-motion: reduce)").matches ? "calm" : "full")) === "full"; },
  apply() {
    document.body.classList.toggle("calm-fx", !FX.on);
    document.body.classList.toggle("game-calm", FX.gameCalm);
    if (FX.on) motes.start();
  },
};

// ---------------------------------------------------------------- baggrunden

let bdUrl = null, bdFlip = false;
function setBackdrop(kind, arg) {
  let url = null, sharp = false;
  const lk = liveKind();
  if (kind === "live" && lk === "ingame" && myLiveChamp()) { url = art("full", myLiveChamp(), S.currentSkin || favSkin(myLiveChamp())); sharp = true; }
  else if (kind === "live" && lk === "postgame" && S.postgame.champ) url = art("full", S.postgame.champ, S.postgame.skin || favSkin(S.postgame.champ));
  else if (kind === "live" && lk === "select" && S.champSelect && S.champSelect.mine) url = art("full", S.champSelect.mine, favSkin(S.champSelect.mine));
  else if (kind === "champ") { url = art("full", +arg, window.heroSkin ?? favSkin(+arg)); sharp = true; }
  else if (kind === "match" && window.matchAmbient) url = window.matchAmbient;
  else if (S.ambient) url = art("full", S.ambient.champ, S.ambient.skin);
  document.body.classList.toggle("sharp", sharp);
  if (!url || url === bdUrl) return;
  bdUrl = url;
  const pre = new Image();
  pre.onload = () => {
    if (bdUrl !== url) return;
    bdFlip = !bdFlip;
    const a = $(bdFlip ? "#bd-a" : "#bd-b"), b = $(bdFlip ? "#bd-b" : "#bd-a");
    a.style.backgroundImage = `url("${url}")`;
    a.classList.add("on"); b.classList.remove("on");
  };
  pre.src = url;
}

// Støvkorn: små lysende partikler i guld og hextech-blå, der driver opad og blinker.
// De nærmeste er størst og flytter sig mest, når musen bevæger sig.
const motes = {
  cv: $("#motes"), ctx: null, list: [], running: false, mx: 0, my: 0, tx: 0, ty: 0, last: 0,
  start() {
    if (this.running) return;
    this.ctx = this.cv.getContext("2d");
    this.resize();
    this.list = Array.from({ length: 64 }, () => this.spawn(true));
    this.running = true; this.last = 0;
    requestAnimationFrame(t => this.frame(t));
  },
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.W = innerWidth; this.H = innerHeight;
    this.cv.width = this.W * dpr; this.cv.height = this.H * dpr;
    if (this.ctx) this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  },
  spawn(anywhere) {
    const z = Math.random();
    return { x: Math.random() * this.W, y: anywhere ? Math.random() * this.H : this.H + 20, z,
      r: .6 + z * 2.1, vx: (Math.random() - .35) * 9, vy: -(5 + z * 22), ph: Math.random() * 7, sp: .5 + Math.random() * 1.6,
      c: Math.random() < .68 ? [251, 232, 190] : Math.random() < .7 ? [110, 235, 225] : [190, 170, 255] };
  },
  frame(now) {
    if (!FX.on) { this.running = false; this.ctx.clearRect(0, 0, this.W, this.H); return; }
    requestAnimationFrame(t => this.frame(t));
    if (document.hidden) { this.last = 0; return; }
    const dt = this.last ? Math.min(.05, (now - this.last) / 1000) : 0; this.last = now;
    const c = this.ctx;
    this.mx += (this.tx - this.mx) * .04; this.my += (this.ty - this.my) * .04;
    c.clearRect(0, 0, this.W, this.H);
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.ph += p.sp * dt;
      if (p.y < -20 || p.x < -30 || p.x > this.W + 30) { this.list[i] = this.spawn(false); continue; }
      const a = (.18 + .5 * p.z) * (.55 + .45 * Math.sin(p.ph));
      const x = p.x - this.mx * (8 + p.z * 34), y = p.y - this.my * (6 + p.z * 22);
      const g = c.createRadialGradient(x, y, 0, x, y, p.r * 4.5);
      g.addColorStop(0, `rgba(${p.c[0]},${p.c[1]},${p.c[2]},${a})`);
      g.addColorStop(.3, `rgba(${p.c[0]},${p.c[1]},${p.c[2]},${a * .32})`);
      g.addColorStop(1, `rgba(${p.c[0]},${p.c[1]},${p.c[2]},0)`);
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, p.r * 4.5, 0, 7); c.fill();
    }
  },
};
addEventListener("resize", () => motes.resize());

// ---------------------------------------------------------------- musen: lys, vip og parallakse

let ptrRaf = 0, ptrEv = null;
document.addEventListener("pointermove", e => {
  ptrEv = e;
  if (!ptrRaf) ptrRaf = requestAnimationFrame(pointerFrame);
}, { passive: true });

let tiltEl = null;
function pointerFrame() {
  ptrRaf = 0;
  const e = ptrEv; if (!e) return;
  motes.tx = e.clientX / innerWidth - .5; motes.ty = e.clientY / innerHeight - .5;
  const t = e.target instanceof Element ? e.target : null;
  // Lys på kortets kant og flade
  const card = t && t.closest(".card, .spot");
  if (card) {
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - r.left}px`);
    card.style.setProperty("--my", `${e.clientY - r.top}px`);
  }
  if (!FX.on) return;
  // 3D-vip med genskin
  const tilt = t && t.closest(".tilt");
  if (tiltEl && tiltEl !== tilt) resetTilt(tiltEl);
  if (tilt) {
    const r = tilt.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    const k = +tilt.dataset.tilt || 9;
    tilt.style.setProperty("--rx", `${(.5 - py) * k}deg`);
    tilt.style.setProperty("--ry", `${(px - .5) * k}deg`);
    tilt.style.setProperty("--gx", `${px * 100}%`);
    tilt.style.setProperty("--gy", `${py * 100}%`);
    tilt.classList.add("tilting");
    tiltEl = tilt;
  }
  // Parallakse: helte-billeder glider lidt imod musen
  $$(".parallax").forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const k = +el.dataset.depth || 14;
    el.style.setProperty("--px", `${-(e.clientX / innerWidth - .5) * k}px`);
    el.style.setProperty("--py", `${-(e.clientY / innerHeight - .5) * k * .7}px`);
  });
}
function resetTilt(el) {
  el.classList.remove("tilting");
  el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg");
}
document.documentElement.addEventListener("mouseleave", () => { if (tiltEl) resetTilt(tiltEl); tiltEl = null; });

// ---------------------------------------------------------------- bølgen
//
// Hviler musen på en champion, skyller championens splash ud som en bølge bag hele siden.

const HOVER_DELAY = 650;
const wave = { timer: null, champ: null, hideTimer: null };

function showWave(id, el, force = false) {
  const url = art("full", id, favSkin(id));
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
    requestAnimationFrame(() => requestAnimationFrame(() => { layer.style.clipPath = `circle(${reach}px at ${cx}px ${cy}px)`; }));
    // Når denne bølge har dækket det hele, fjernes de ældre lag under den. Kun de ældre:
    // en nyere bølge, der er startet imens, må ikke røres (ellers forsvinder den midt i det hele).
    setTimeout(() => { while (layer.previousElementSibling) layer.previousElementSibling.remove(); }, 950);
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
  if (now) $("#wave").replaceChildren();
  else wave.hideTimer = setTimeout(() => layers.forEach(l => l.remove()), 460);
}

view.addEventListener("mouseover", e => {
  const tile = e.target.closest("[data-wave]");
  if (!tile || tile.contains(e.relatedTarget)) return;
  const id = +tile.dataset.wave;
  clearTimeout(wave.timer);
  if (wave.champ !== id) {
    new Image().src = art("full", id, favSkin(id));   // begynd at hente nu
    wave.timer = setTimeout(() => showWave(id, tile), HOVER_DELAY);
  }
});
view.addEventListener("mouseout", e => {
  const tile = e.target.closest("[data-wave]");
  if (tile && !tile.contains(e.relatedTarget)) clearTimeout(wave.timer);
  const zone = e.target.closest(".wave-zone");
  if (zone && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(".wave-zone"))) hideWave();
});

// ---------------------------------------------------------------- konfetti og lyd

// Guld-konfetti der skyder op fra et punkt og daler ned. Fysikken regnes i 60 Hz-skridt
// ud fra den rigtige tid, så den ser ens ud på 60, 144 og 171 Hz-skærme.
function confetti(canvas, count, ox = .5, oy = .42) {
  const ctx = canvas.getContext("2d");
  const dpr = devicePixelRatio || 1;
  const W = canvas.width = canvas.clientWidth * dpr, H = canvas.height = canvas.clientHeight * dpr;
  const colors = ["#fbeecb", "#dcbb72", "#f3ca5c", "#ffffff", "#45e3d3", "#b08cff", "#4be0a0"];
  const parts = Array.from({ length: count }, () => {
    const a = -Math.PI / 2 + (Math.random() - .5) * 2.1, v = (7 + Math.random() * 11) * dpr;
    return { x: W * ox + (Math.random() - .5) * 60 * dpr, y: H * oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
             r: (3 + Math.random() * 4) * dpr, rot: Math.random() * 6, vr: (Math.random() - .5) * .3, flip: Math.random() * 6,
             c: colors[Math.random() * colors.length | 0], shape: Math.random() < .3 ? "circle" : "rect" };
  });
  let t = 0, last = null;
  const frame = now => {
    const k = last == null ? 1 : Math.min((now - last) / (1000 / 60), 3);
    last = now; t += k / 60;
    ctx.clearRect(0, 0, W, H);
    const drag = Math.pow(.99, k);
    for (const p of parts) {
      p.vy += .24 * dpr * k; p.vx *= drag; p.vy *= drag;
      p.x += p.vx * k; p.y += p.vy * k; p.rot += p.vr * k; p.flip += .14 * k;
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 2.8) / 1.4);
      ctx.fillStyle = p.c;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.flip));
      if (p.shape === "circle") { ctx.beginPath(); ctx.arc(0, 0, p.r * .6, 0, 7); ctx.fill(); }
      else ctx.fillRect(-p.r, -p.r * .45, p.r * 2, p.r * .9);
      ctx.restore();
    }
    if (t < 4.3 && canvas.isConnected) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Små lyde lavet med Web Audio (ingen lydfiler). Slået fra som standard.
const SFX = {
  ac: null,
  play(notes, { type = "triangle", gap = .11, vol = .16, tail = 1.3 } = {}) {
    if (!ui.sound) return;
    try {
      const ac = this.ac || (this.ac = new (window.AudioContext || window.webkitAudioContext)());
      const master = ac.createGain(); master.gain.value = vol; master.connect(ac.destination);
      notes.forEach((f, i) => {
        const t = ac.currentTime + i * gap;
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .02);
        g.gain.exponentialRampToValueAtTime(.001, t + (i === notes.length - 1 ? tail : .35));
        o.connect(g); g.connect(master); o.start(t); o.stop(t + tail + .1);
      });
    } catch {}
  },
  fanfare(big) { this.play(big ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99, 1046.5]); },
  chime() { this.play([880, 1318.5], { gap: .09, vol: .1, tail: .7 }); },
};
