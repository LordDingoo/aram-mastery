// Tovtrækker-baren i "I kamp": blå (dit hold) mod rød (modstanderne). Fronten står, hvor
// føringen er, regnet ud fra kills, holdenes guld (vurderet ud fra købte items) og tårne.
// Hver ny hændelse sender et lysbånd fra holdets ende ind mod fronten; når det rammer,
// skubbes fronten. Jo større hændelse (multikill, ace, tårn), jo kraftigere stød.
// Baren tegnes på et canvas, der overlever, at resten af kamp-skærmen tegnes om.

const TUG = {
  canvas: null, ctx: null, W: 0, H: 0, running: false, last: 0, t0: 0,
  front: .5, vel: 0, target: .5, pending: .5, turb: 0, shake: 0, flash: { b: 0, r: 0 },
  waves: [], sparks: [], seen: null, myTeam: null, stats: null,
};
const TUG_SIDE = { b: { c: [61, 139, 255], hi: [190, 225, 255] }, r: { c: [255, 74, 74], hi: [255, 205, 190] } };
const tugRGBA = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

function tugHTML() {
  const tipText = T("Føringen regnes ud fra kills, guld og tårne. Riot sender kun dit eget guld, så holdenes guld vurderes ud fra de items, spillerne har købt.",
    "The lead is calculated from kills, gold and towers. Riot only sends your own gold, so the teams' gold is estimated from the items the players have bought.");
  return `<section class="card rv tug" id="tug">
    <div class="tug-head"><span class="side b">${T("Dit hold", "Your team")}</span><span class="tug-verdict" id="tug-verdict">${T("Lige", "Even")}</span><span class="side r">${T("Modstandere", "Opponents")}</span></div>
    <div class="tug-stage"><canvas id="tug-cv"></canvas><div class="tug-burst" id="tug-burst"></div></div>
    <div class="tug-stats">
      <span class="l"><b id="tug-bk">0</b> kills · <b id="tug-bg">0</b> ${T("guld", "gold")} · <b id="tug-bt">0</b> ${T("tårne", "towers")}</span>
      <span class="m info" data-tip="${tipText}">i</span>
      <span class="r"><b id="tug-rk">0</b> kills · <b id="tug-rg">0</b> ${T("guld", "gold")} · <b id="tug-rt">0</b> ${T("tårne", "towers")}</span>
    </div>
  </section>`;
}

// Kaldes, når kamp-skærmen er tegnet (ny kamp eller ny champion): ny baren starter forfra.
function tugMount() {
  TUG.canvas = $("#tug-cv");
  if (!TUG.canvas) return;
  TUG.ctx = TUG.canvas.getContext("2d");
  TUG.seen = null; TUG.waves = []; TUG.sparks = []; TUG.stats = null;
  tugResize();
  if (!TUG.running) { TUG.running = true; TUG.last = 0; TUG.t0 = performance.now(); requestAnimationFrame(tugFrame); }
}

function tugResize() {
  if (!TUG.canvas) return;
  const dpr = window.devicePixelRatio || 1, r = TUG.canvas.parentNode.getBoundingClientRect();
  TUG.W = r.width; TUG.H = r.height;
  TUG.canvas.width = Math.round(r.width * dpr); TUG.canvas.height = Math.round(r.height * dpr);
  TUG.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  TUG.drawn = false;
}
addEventListener("resize", tugResize);

const TUG_STRENGTH = { 2: [2, "Double kill"], 3: [3.4, "Triple kill"], 4: [5, "Quadra kill"], 5: [8, "PENTAKILL"] };

// Nye live-data: tal, mål for fronten og bølger for nye hændelser.
function tugUpdate(L, me) {
  const card = $("#tug");
  if (card) card.hidden = !L;   // loading screen: ingen tal endnu
  if (!TUG.canvas || !L) return;
  if (!TUG.W) tugResize();
  const mine = (me && me.team) || "ORDER", theirs = mine === "ORDER" ? "CHAOS" : "ORDER";
  const sum = (team, f) => L.players.filter(p => p.team === team).reduce((a, p) => a + (f(p) || 0), 0);
  const st = {
    bk: sum(mine, p => p.k), rk: sum(theirs, p => p.k),
    bg: sum(mine, p => p.worth), rg: sum(theirs, p => p.worth),
    bt: (L.towers || {})[mine] || 0, rt: (L.towers || {})[theirs] || 0,
  };
  // Andele frem for rå forskelle: 25 kills foran betyder mere efter 5 minutter end efter 25.
  const lead = 1.6 * (st.bk - st.rk) / Math.max(30, st.bk + st.rk)
             + 2.5 * (st.bg - st.rg) / Math.max(1, st.bg + st.rg) + .12 * (st.bt - st.rt);
  TUG.pending = .5 + .44 * Math.tanh(lead);   // når aldrig helt ud til kanten

  const first = TUG.seen === null || TUG.myTeam !== mine;
  TUG.myTeam = mine;
  if (first) {
    // Første gang: stil fronten direkte, ingen bølger for gamle hændelser
    TUG.seen = new Set((L.events || []).map(tugKey));
    TUG.front = TUG.target = TUG.pending; TUG.vel = 0;
  } else {
    let delay = 0;
    for (const e of L.events || []) {
      const key = tugKey(e);
      if (TUG.seen.has(key)) continue;
      TUG.seen.add(key);
      const side = e.team === mine ? "b" : e.team === theirs ? "r" : null;
      if (!side) continue;
      let str = 1, label = "";
      if (e.type === "Multikill") [str, label] = TUG_STRENGTH[e.streak] || [2, "Multikill"];
      else if (e.type === "Ace") [str, label] = [4.2, "Ace!"];
      else if (e.type === "TurretKilled") [str, label] = [2.6, T("Tårn faldet", "Tower down")];
      else if (e.type === "InhibKilled") [str, label] = [3, T("Inhibitor faldet", "Inhibitor down")];
      else if (OBJ_EVENT[e.type]) [str, label] = [e.type === "BaronKill" ? 5 : 2.6, OBJ_NAME()[OBJ_EVENT[e.type]]];
      else if (e.type !== "ChampionKill") continue;
      TUG.waves.push({ s: side, x: -delay, str, label, speed: 1.6 + str * .12 });
      delay += .25;   // flere hændelser på én gang kommer lige efter hinanden
    }
  }
  if (!TUG.waves.length) TUG.target = TUG.pending;   // fx guld, der ændrer sig uden en hændelse
  tugStats(st, first);
}
const tugKey = e => e.id != null ? `#${e.id}` : `${e.type}:${e.time}:${e.killer}:${e.victim}:${e.streak}`;

function tugStats(st, first) {
  const g = n => `${dec(n / 1000, 1)}k`;
  const show = { bk: st.bk, rk: st.rk, bg: g(st.bg), rg: g(st.rg), bt: st.bt, rt: st.rt };
  for (const k in show) {
    const el = $(`#tug-${k}`);
    if (!el || el.dataset.v === String(show[k])) continue;
    el.dataset.v = show[k];
    el.innerHTML = first || !TUG.stats ? show[k] : `<span class="pop">${show[k]}</span>`;
  }
  TUG.stats = st;
  const p = TUG.pending, d = Math.abs(p - .5), v = $("#tug-verdict");
  if (v) {
    v.textContent = d < .03 ? T("Lige", "Even")
      : T(`${p > .5 ? "Dit hold" : "Modstanderne"} fører${d > .25 ? " stort" : d > .12 ? "" : " en smule"}`,
          `${p > .5 ? "Your team" : "The opponents"} lead${p > .5 ? "s" : ""}${d > .25 ? " big" : d > .12 ? "" : " slightly"}`);
    v.className = `tug-verdict ${d < .03 ? "" : p > .5 ? "b" : "r"}`;
  }
}

function tugBurst(text, side, str) {
  const el = $("#tug-burst");
  if (!el) return;
  el.textContent = text;
  el.className = `tug-burst ${side}`;
  el.style.fontSize = `${Math.round(14 + str * 1.6)}px`;
  void el.offsetWidth; el.classList.add("show");
}

function tugHit(w) {
  const dir = w.s === "b" ? 1 : -1;
  TUG.target = TUG.pending;
  TUG.vel += dir * (.05 + w.str * .045);
  TUG.turb = Math.min(TUG.turb + w.str * .55, 7);
  TUG.shake = Math.min(TUG.shake + Math.max(0, w.str - 2.5) * 1.1, 9);
  TUG.flash[w.s] = Math.min(.8, .15 + w.str * .07);
  for (let i = 0; i < 3 + w.str * 6; i++) {
    const a = (Math.random() - .5) * Math.PI * (.7 + w.str * .04), sp = 60 + Math.random() * (120 + w.str * 60);
    TUG.sparks.push({ x: TUG.front * TUG.W, y: TUG.H / 2 + (Math.random() - .5) * 16, vx: Math.cos(a) * sp * dir,
      vy: Math.sin(a) * sp, life: 1, decay: .9 + Math.random() * .8, s: w.s, r: 1 + Math.random() * (1.2 + w.str * .15) });
  }
  if (w.label) tugBurst(w.label, w.s, w.str);
}

function tugFrame(now) {
  const T = TUG, ctx = T.ctx;
  if (!T.canvas || !T.canvas.isConnected) { T.running = false; return; }   // kamp-skærmen er lukket
  requestAnimationFrame(tugFrame);
  // Rolig tilstand under kampen: halv billedhastighed, mens der sker noget - og når baren
  // står stille, tegnes den slet ikke.
  const calm = FX.gameCalm;
  if (calm && T.last && now - T.last < 30) return;
  const dt = T.last ? Math.min(.05, (now - T.last) / 1000) : 0, t = (now - T.t0) / 1000;
  T.last = now;
  if (!T.W) tugResize();
  const still = !T.waves.length && !T.sparks.length && T.turb < .02 && T.shake < .4 && T.flash.b + T.flash.r < .01
    && Math.abs(T.vel) < .0005 && Math.abs(T.target - T.front) < .0005;
  if (calm && still && T.drawn) return;
  T.drawn = true;
  const W = T.W, H = T.H, cy = H / 2, HH = 10, R = 10;

  // Fjederen regnes i små skridt: med ét stort skridt løber den løbsk og kaster fronten
  // frem og tilbage mellem kanterne.
  for (let left = dt; left > 1e-6; left -= .01) {
    const h = Math.min(.01, left);
    T.vel += (26 * (T.target - T.front) - 6.5 * T.vel) * h;
    T.front = Math.max(.03, Math.min(.97, T.front + T.vel * h));
  }
  T.turb *= Math.pow(.18, dt); T.shake *= Math.pow(.05, dt);
  T.flash.b *= Math.pow(.08, dt); T.flash.r *= Math.pow(.08, dt);
  for (const w of T.waves) w.x += w.speed * dt;
  for (let i = T.waves.length - 1; i >= 0; i--) if (T.waves[i].x >= 1) { tugHit(T.waves[i]); T.waves.splice(i, 1); }

  const card = $("#tug");
  if (card) card.style.transform = T.shake > .4 ? `translate(${(Math.random() - .5) * T.shake * .35}px, ${(Math.random() - .5) * T.shake * .2}px)` : "";

  const fx = T.front * W;
  const halfH = x => {
    const d = Math.min(x, W - x), base = HH + T.turb * .55 * Math.exp(-((x - fx) ** 2) / 1800);
    return d < R ? base * Math.sqrt(Math.max(0, 1 - ((R - d) / R) ** 2)) : base;
  };
  const a = .35 + T.turb * 1.1;
  const seam = y => fx + Math.sin(y * .22 + t * (2 + T.turb * 2)) * a + Math.sin(y * .57 - t * (3 + T.turb * 3)) * a * .4;

  ctx.clearRect(0, 0, W, H);
  const shape = new Path2D();
  shape.moveTo(0, cy);
  for (let x = 0; x <= W; x += 3) shape.lineTo(x, cy - halfH(x));
  for (let x = W; x >= 0; x -= 3) shape.lineTo(x, cy + halfH(x));
  shape.closePath();

  ctx.save();
  ctx.shadowColor = tugRGBA(TUG_SIDE[T.front >= .5 ? "b" : "r"].c, .3 + Math.abs(T.front - .5));
  ctx.shadowBlur = 12 + T.turb * 2; ctx.fillStyle = "#050810"; ctx.fill(shape);
  ctx.restore();

  ctx.save(); ctx.clip(shape);
  const top = cy - 30, bot = cy + 30;
  const half = side => {
    const p = new Path2D(), edge = side === "b" ? 0 : W;
    p.moveTo(edge, top);
    for (let y = top; y <= bot; y += 2) p.lineTo(seam(y), y);
    p.lineTo(edge, bot); p.closePath();
    return p;
  };
  const blue = half("b"), red = half("r");
  let g = ctx.createLinearGradient(0, 0, Math.max(fx, 1), 0);
  g.addColorStop(0, "#0d2350"); g.addColorStop(.7, "#1f5fd0"); g.addColorStop(1, "#5aa2ff");
  ctx.fillStyle = g; ctx.fill(blue);
  g = ctx.createLinearGradient(fx, 0, W, 0);
  g.addColorStop(0, "#ff6a5a"); g.addColorStop(.3, "#c9262a"); g.addColorStop(1, "#4a0b10");
  ctx.fillStyle = g; ctx.fill(red);

  ctx.globalCompositeOperation = "lighter";
  for (const s of ["b", "r"]) {
    if (T.flash[s] > .01) { ctx.save(); ctx.clip(s === "b" ? blue : red); ctx.fillStyle = tugRGBA(TUG_SIDE[s].hi, T.flash[s] * .22); ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }
  for (const w of T.waves) {
    if (w.x <= 0) continue;
    const wx = w.s === "b" ? w.x * fx : W - w.x * (W - fx), rad = 30 + w.str * 8;
    const al = Math.min(.75, .28 + w.str * .06) * Math.min(1, w.x * 5);
    const wg = ctx.createLinearGradient(wx - rad, 0, wx + rad, 0);
    wg.addColorStop(0, tugRGBA(TUG_SIDE[w.s].hi, 0)); wg.addColorStop(.5, tugRGBA([255, 252, 245], al)); wg.addColorStop(1, tugRGBA(TUG_SIDE[w.s].hi, 0));
    ctx.fillStyle = wg; ctx.fillRect(wx - rad, 0, rad * 2, H);
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.beginPath();
  for (let y = top; y <= bot; y += 2) y === top ? ctx.moveTo(seam(y), y) : ctx.lineTo(seam(y), y);
  ctx.shadowColor = "#fff"; ctx.shadowBlur = 6 + T.turb * 3;
  ctx.strokeStyle = `rgba(255,248,235,${.75 + Math.min(T.turb, 6) * .04})`;
  ctx.lineWidth = 1.5 + Math.min(T.turb, 6) * .3; ctx.stroke(); ctx.shadowBlur = 0;
  g = ctx.createLinearGradient(0, cy - 20, 0, cy + 20);
  g.addColorStop(0, "rgba(255,255,255,.22)"); g.addColorStop(.45, "rgba(255,255,255,.02)"); g.addColorStop(1, "rgba(0,0,0,.25)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  ctx.strokeStyle = "rgba(240,230,210,.18)"; ctx.lineWidth = 1; ctx.stroke(shape);

  ctx.globalCompositeOperation = "lighter";
  for (let i = T.sparks.length - 1; i >= 0; i--) {
    const p = T.sparks[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.pow(.25, dt); p.vy = p.vy * Math.pow(.25, dt) + 40 * dt; p.life -= p.decay * dt;
    if (p.life <= 0) { T.sparks.splice(i, 1); continue; }
    ctx.fillStyle = tugRGBA(p.life > .6 ? [255, 250, 235] : TUG_SIDE[p.s].hi, p.life);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (.6 + p.life * .6), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
}
