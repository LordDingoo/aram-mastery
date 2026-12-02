// Grafer tegnet som SVG: linje/område og søjler (med sigtekorn og tooltip), radar, ring,
// kalender, gnistlinje og donut. Ingen biblioteker.

document.body.insertAdjacentHTML("beforeend", `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="g-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbeecb"/><stop offset=".5" stop-color="#dcbb72"/><stop offset="1" stop-color="#8d6c30"/></linearGradient>
  <linearGradient id="g-gold-v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbeecb"/><stop offset=".55" stop-color="#dcbb72"/><stop offset="1" stop-color="#8d6c30"/></linearGradient>
  <linearGradient id="g-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dcbb72" stop-opacity=".42"/><stop offset="1" stop-color="#dcbb72" stop-opacity="0"/></linearGradient>
  <linearGradient id="g-area-hex" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#45e3d3" stop-opacity=".36"/><stop offset="1" stop-color="#45e3d3" stop-opacity="0"/></linearGradient>
  <linearGradient id="g-win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ff5c8"/><stop offset="1" stop-color="#1c9c6c"/></linearGradient>
  <linearGradient id="g-loss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff95a2"/><stop offset="1" stop-color="#b3283b"/></linearGradient>
  <radialGradient id="g-radar"><stop offset="0" stop-color="#dcbb72" stop-opacity=".1"/><stop offset="1" stop-color="#dcbb72" stop-opacity=".5"/></radialGradient>
  <radialGradient id="g-radar-hex"><stop offset="0" stop-color="#45e3d3" stop-opacity=".05"/><stop offset="1" stop-color="#45e3d3" stop-opacity=".32"/></radialGradient>
  <filter id="glow"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs></svg>`);

// Linje- eller søjlegraf. pts: [{ y, label, id?, win? }]. Klik på et punkt åbner kampen (id).
function chart(el, pts, o = {}) {
  const W = Math.max(el.clientWidth, 260), H = o.height || 220;
  const m = { l: 44, r: 14, t: 14, b: 26 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const ys = pts.map(p => p.y);
  let lo = o.yMin ?? Math.min(0, ...ys), hi = o.yMax ?? Math.max(...ys) * 1.08;
  if (hi <= lo) hi = lo + 1;
  const n = pts.length, bars = o.kind === "bars";
  const X = i => m.l + (bars ? (i + .5) * iw / n : n === 1 ? iw / 2 : i * iw / (n - 1));
  const Y = v => m.t + ih - (clamp((v - lo) / (hi - lo)) * ih);
  const f = o.yFormat || (v => short(v));
  const ticks = [0, .25, .5, .75, 1].map(t => lo + t * (hi - lo));
  let body = ticks.map(v => `<line class="c-grid" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/>
    <text class="c-lab" x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${f(v)}</text>`).join("");
  if (o.ref != null) body += `<line class="c-ref" x1="${m.l}" x2="${W - m.r}" y1="${Y(o.ref)}" y2="${Y(o.ref)}"/>`;
  if (bars) {
    const bw = Math.max(3, Math.min(26, iw / n - 3));
    body += pts.map((p, i) => `<rect class="c-bar" x="${X(i) - bw / 2}" y="${Y(p.y)}" width="${bw}" height="${Math.max(1, m.t + ih - Y(p.y))}" rx="${Math.min(4, bw / 2)}"
      fill="url(#${p.win === false ? "g-loss" : p.win ? "g-win" : "g-gold-v"})" style="--i:${i};transform-origin:0 ${m.t + ih}px"/>`).join("");
  } else {
    // Blød kurve gennem punkterne
    const d = pts.map((p, i) => {
      if (!i) return `M${X(0)},${Y(p.y)}`;
      const x0 = X(i - 1), y0 = Y(pts[i - 1].y), x1 = X(i), y1 = Y(p.y), cx = (x0 + x1) / 2;
      return `C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
    }).join("");
    const hex = o.color === "hex";
    body += `<path class="c-area" d="${d}L${X(n - 1)},${m.t + ih}L${X(0)},${m.t + ih}Z" fill="url(#${hex ? "g-area-hex" : "g-area"})"/>
      <path class="c-line${hex ? " hex" : ""}" d="${d}" pathLength="1"/>`;
    if (n <= 60) body += pts.map((p, i) => `<circle class="c-dot ${p.win === false ? "l" : p.win ? "w" : ""}" cx="${X(i)}" cy="${Y(p.y)}" r="2.6"/>`).join("");
  }
  const first = pts[0], last = pts[n - 1];
  if (first.axis) body += `<text class="c-lab" x="${m.l}" y="${H - 6}">${esc(first.axis)}</text>`;
  if (last.axis && n > 1) body += `<text class="c-lab" x="${W - m.r}" y="${H - 6}" text-anchor="end">${esc(last.axis)}</text>`;
  body += `<line class="c-cross" y1="${m.t}" y2="${m.t + ih}" style="opacity:0"/><circle class="c-hover" r="5.5" style="opacity:0"/>`;
  el.innerHTML = `<svg class="chart${o.animate === false ? " still" : ""}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${body}</svg>`;
  const svgEl = el.firstChild, cross = $(".c-cross", svgEl), dot = $(".c-hover", svgEl);
  const at = e => {
    const r = svgEl.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width;
    return clamp(Math.round(bars ? (x - m.l) / (iw / n) - .5 : (x - m.l) / (n === 1 ? 1 : iw / (n - 1))), 0, n - 1);
  };
  svgEl.addEventListener("mousemove", e => {
    const i = at(e), p = pts[i];
    cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i)); cross.style.opacity = 1;
    dot.setAttribute("cx", X(i)); dot.setAttribute("cy", Y(p.y)); dot.style.opacity = 1;
    showTooltip(`<b>${f(p.y)}</b><br><span class="tt-k">${esc(p.label || "")}</span>`, e);
  });
  svgEl.addEventListener("mouseleave", () => { cross.style.opacity = 0; dot.style.opacity = 0; hideTooltip(); });
  svgEl.addEventListener("click", e => { const p = pts[at(e)]; if (p.id) openMatch(p.id); });
  svgEl.style.cursor = pts.some(p => p.id) ? "pointer" : "";
}

// Radar: series = [{ axes: [0..1 × n], cls }], labels = [{ name, value }]
function radarSVG(series, labels, size = 300) {
  const c = size / 2, R = size * .33, n = labels.length;
  const pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [c + Math.cos(a) * R * v, c + Math.sin(a) * R * v]; };
  const poly = v => labels.map((_, i) => pt(i, typeof v === "number" ? v : v[i]).map(x => x.toFixed(1)).join(",")).join(" ");
  const grid = [.25, .5, .75, 1].map(v => `<polygon class="r-grid" points="${poly(v)}"/>`).join("") +
    labels.map((_, i) => { const [x, y] = pt(i, 1); return `<line class="r-grid" x1="${c}" y1="${c}" x2="${x}" y2="${y}"/>`; }).join("");
  const shapes = series.filter(s => s && s.axes).map(s => `<g class="r-shape ${s.cls || ""}" style="transform-origin:${c}px ${c}px">
    <polygon points="${poly(s.axes)}"/>${s.axes.map((v, i) => { const [x, y] = pt(i, v); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"/>`; }).join("")}</g>`).join("");
  const labs = labels.map((l, i) => {
    const [x, y] = pt(i, 1.2), anchor = Math.abs(x - c) < 8 ? "middle" : x > c ? "start" : "end";
    return `<text class="r-name" x="${x.toFixed(1)}" y="${(y - 2).toFixed(1)}" text-anchor="${anchor}">${esc(l.name)}</text>
      <text class="r-val" x="${x.toFixed(1)}" y="${(y + 12).toFixed(1)}" text-anchor="${anchor}">${esc(l.value || "")}</text>`;
  }).join("");
  return `<svg class="radar" viewBox="0 0 ${size} ${size}">${grid}${shapes}${labs}</svg>`;
}

// Ring der fyldes (0..1). inner = html i midten.
function ringHTML(p, size = 96, stroke = 8, cls = "", inner = "") {
  const r = (size - stroke) / 2, len = 2 * Math.PI * r;
  return `<div class="ring ${cls}" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}">
    <circle class="track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/>
    <circle class="val" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke-dasharray="${len.toFixed(1)}"
      style="stroke-dashoffset:${len.toFixed(1)}" data-ring="${(len * (1 - clamp(p))).toFixed(1)}"/></svg>
    <div class="ring-in">${inner}</div></div>`;
}

// Gnistlinje (winrate over tid o.l.)
function sparkSVG(values, w = 120, h = 34, cls = "") {
  if (values.length < 2) return "";
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const X = i => 2 + i * (w - 4) / (values.length - 1), Y = v => h - 3 - (v - lo) / span * (h - 6);
  const d = values.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("");
  return `<svg class="spark ${cls}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path class="sp-a" d="${d}L${X(values.length - 1)},${h}L${X(0)},${h}Z"/>
    <path class="sp-l" d="${d}" pathLength="1"/><circle cx="${X(values.length - 1).toFixed(1)}" cy="${Y(values[values.length - 1]).toFixed(1)}" r="2.6"/></svg>`;
}

// Kalender: en kolonne pr. uge (mandag øverst), de seneste `weeks` uger.
function heatmapHTML(days, weeks = 26) {
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const dow = (today.getDay() + 6) % 7;                       // mandag = 0
  const start = new Date(today); start.setDate(today.getDate() - dow - (weeks - 1) * 7);
  const key = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  let cols = "", months = "", lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    let col = "";
    for (let d = 0; d < 7; d++) {
      const day = new Date(start); day.setDate(start.getDate() + w * 7 + d);
      if (day > today) { col += `<i class="hm-x"></i>`; continue; }
      const [g, wins] = days[key(day)] || [0, 0];
      const lv = !g ? 0 : g <= 2 ? 1 : g <= 5 ? 2 : g <= 9 ? 3 : 4;
      const tipText = g ? `**${p2(day.getDate())}. ${MONTHS()[day.getMonth()]}** · ${games(g)}\n${wins} ${T("sejre", "wins")} · ${g - wins} ${T("tab", "losses")} · ${pct(wins / g)}`
        : `**${p2(day.getDate())}. ${MONTHS()[day.getMonth()]}** · ${T("ingen kampe", "no games")}`;
      col += `<i class="hm-${lv}${g && wins / g >= .5 ? " w" : g ? " l" : ""}" data-tip="${esc(tipText)}"></i>`;
    }
    const first = new Date(start); first.setDate(start.getDate() + w * 7);
    const mo = first.getMonth();
    months += `<span>${mo !== lastMonth && first.getDate() <= 7 ? MONTHS()[mo] : ""}</span>`;
    if (first.getDate() <= 7) lastMonth = mo;
    cols += `<div class="hm-col">${col}</div>`;
  }
  const D = DAYS();
  return `<div class="hm" style="--weeks:${weeks}"><div class="hm-days"><span>${D[0]}</span><span></span><span>${D[2]}</span><span></span><span>${D[4]}</span><span></span><span>${D[6]}</span></div>
    <div class="hm-main"><div class="hm-months">${months}</div><div class="hm-grid">${cols}</div></div></div>`;
}

// Donut: parts = [{ value, color, label }]
function donutSVG(parts, size = 120, stroke = 16) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1, r = (size - stroke) / 2, len = 2 * Math.PI * r;
  let off = 0;
  const arcs = parts.map(p => {
    const l = p.value / total * len, s = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${p.color}" stroke-width="${stroke}"
      stroke-dasharray="${Math.max(0, l - 2).toFixed(1)} ${(len - Math.max(0, l - 2)).toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}" data-tip="${esc(p.label)}"/>`;
    off += l; return s;
  }).join("");
  return `<svg class="donut" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg)">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="${stroke}"/>${arcs}</svg>`;
}
