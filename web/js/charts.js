// Simple SVG-grafer efter dataviz-reglerne: én serie pr. graf (ingen legend - titlen
// siger hvad der vises), 2 px linje, slutpunkt med 2 px ring i baggrundsfarven og
// værdien skrevet ved, tynde ensfarvede gitterlinjer, trådkors + tooltip der hopper
// til nærmeste kamp, og søjler på højst 24 px med 4 px runde ender.

const CHART = { line: "#c8aa6e", surface: "#111824", grid: "rgba(138,147,166,.18)", text: "#8a93a6", strong: "#ece7db" };

function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
const compact = v => v >= 10000 ? `${Math.round(v / 1000)}K` : Math.round(v).toLocaleString("da-DK");

/**
 * points: [{x: indeks, y: værdi, label: tekst til tooltip, id}]
 * opts: {kind: "line"|"bars", yMax, yFormat, ref (referencelinje, fx 0.5), refLabel}
 */
function chartSVG(el, points, opts = {}) {
  const W = Math.max(el.clientWidth, 280), H = 190;
  const pad = { l: 44, r: 46, t: 14, b: 26 };
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const yFmt = opts.yFormat || compact;
  const yMax = opts.yMax ?? niceMax(Math.max(...points.map(p => p.y)) * 1.1);
  const n = points.length;
  const xAt = i => pad.l + (n === 1 ? iw / 2 : (iw * i) / (n - 1));
  const yAt = v => pad.t + ih - (ih * Math.min(v, yMax)) / yMax;

  let s = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(opts.title || "")}">`;
  for (let k = 0; k <= 4; k++) {                       // gitter + y-akse
    const v = (yMax * k) / 4, y = yAt(v);
    s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" stroke="${CHART.grid}" stroke-width="1"/>`;
    s += `<text x="${pad.l - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="${CHART.text}">${yFmt(v)}</text>`;
  }
  if (opts.ref != null) {
    const y = yAt(opts.ref);
    s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" stroke="rgba(236,231,219,.35)" stroke-width="1"/>`;
    if (opts.refLabel) s += `<text x="${W - pad.r + 6}" y="${y + 4}" font-size="10" fill="${CHART.text}">${opts.refLabel}</text>`;
  }
  // x-akse: første og sidste kamp
  s += `<text x="${pad.l}" y="${H - 6}" font-size="10" fill="${CHART.text}">${esc(points[0].axis || "")}</text>`;
  s += `<text x="${W - pad.r}" y="${H - 6}" text-anchor="end" font-size="10" fill="${CHART.text}">${esc(points[n - 1].axis || "")}</text>`;

  if (opts.kind === "bars") {
    const slot = iw / n, bw = Math.min(24, Math.max(3, slot - 2));
    points.forEach((p, i) => {
      const cx = pad.l + slot * i + slot / 2, y = yAt(p.y), h = pad.t + ih - y;
      const r = Math.min(4, bw / 2, h);
      s += `<path d="M${cx - bw / 2},${pad.t + ih} V${y + r} Q${cx - bw / 2},${y} ${cx - bw / 2 + r},${y} H${cx + bw / 2 - r} Q${cx + bw / 2},${y} ${cx + bw / 2},${y + r} V${pad.t + ih} Z" fill="${CHART.line}" class="bar" data-i="${i}"/>`;
    });
  } else {
    const path = points.map((p, i) => `${i ? "L" : "M"}${xAt(i)},${yAt(p.y)}`).join(" ");
    s += `<path d="${path} L${xAt(n - 1)},${pad.t + ih} L${xAt(0)},${pad.t + ih} Z" fill="${CHART.line}" opacity=".1"/>`;
    s += `<path d="${path}" fill="none" stroke="${CHART.line}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const last = points[n - 1];
    s += `<circle cx="${xAt(n - 1)}" cy="${yAt(last.y)}" r="4.5" fill="${CHART.line}" stroke="${CHART.surface}" stroke-width="2"/>`;
    s += `<text x="${xAt(n - 1) + 9}" y="${yAt(last.y) + 4}" font-size="11" font-weight="700" fill="${CHART.strong}">${yFmt(last.y)}</text>`;
  }
  s += `<line class="cross" x1="0" x2="0" y1="${pad.t}" y2="${pad.t + ih}" stroke="rgba(236,231,219,.5)" stroke-width="1" visibility="hidden"/>`;
  s += `<circle class="cross-dot" r="4.5" fill="${CHART.line}" stroke="${CHART.surface}" stroke-width="2" visibility="hidden"/>`;
  s += `<rect class="hit" x="${pad.l}" y="${pad.t}" width="${iw}" height="${ih}" fill="transparent"/></svg>`;
  el.innerHTML = s;

  // Trådkors: hopper til nærmeste kamp; tooltip med værdien først
  const svg = el.querySelector("svg"), cross = svg.querySelector(".cross"), dot = svg.querySelector(".cross-dot");
  const nearest = e => {
    const x = e.clientX - svg.getBoundingClientRect().left;
    if (opts.kind === "bars") return Math.max(0, Math.min(n - 1, Math.floor((x - pad.l) / (iw / n))));
    return Math.max(0, Math.min(n - 1, Math.round(((x - pad.l) / iw) * (n - 1))));
  };
  svg.addEventListener("pointermove", e => {
    const i = nearest(e), p = points[i];
    const x = opts.kind === "bars" ? pad.l + (iw / n) * i + iw / n / 2 : xAt(i);
    cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.setAttribute("visibility", "visible");
    if (opts.kind !== "bars") { dot.setAttribute("cx", x); dot.setAttribute("cy", yAt(p.y)); dot.setAttribute("visibility", "visible"); }
    svg.querySelectorAll(".bar").forEach(b => b.setAttribute("opacity", +b.dataset.i === i ? "1" : ".55"));
    tip.innerHTML = "";
    const b = document.createElement("b"); b.textContent = yFmt(p.y);
    const r = document.createElement("div"); r.className = "tt-row"; r.textContent = p.label;
    tip.append(b, r); tip.classList.add("show"); moveTooltip(e);
  });
  svg.addEventListener("pointerleave", () => {
    cross.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden");
    svg.querySelectorAll(".bar").forEach(b => b.setAttribute("opacity", "1"));
    hideTooltip();
  });
  svg.addEventListener("click", e => { const p = points[nearest(e)]; if (p.id) openMatch(p.id); });
}

/** Sejr/tab-række: firkanter med bogstav (S/T), så farve ikke er eneste kendetegn. */
function streakStrip(games) {
  return `<div class="strip-row">${games.map(m => `
    <span class="wl ${m.win ? "w" : "l"}" data-match="${m.id}"
      data-tip="${m.win ? "Sejr" : "Tab"} · ${m.k}/${m.d}/${m.a} · ${shortDate(m.time)}">${m.win ? (LANG === "en" ? "W" : "S") : (LANG === "en" ? "L" : "T")}</span>`).join("")}</div>`;
}
