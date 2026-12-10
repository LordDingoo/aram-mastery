// Opstart: hent det faste (roller, titler), start polling, og løft åbningsskærmen, når den
// første tilstand er kommet (dog tidligst efter åbnings-animationen).

const bootAt = performance.now();
const DEV = new URLSearchParams(location.search);

async function poll() {
  try {
    const text = await (await fetch("/api/state", { cache: "no-store" })).text();
    if (text !== lastJson) {
      lastJson = text; S = JSON.parse(text);
      if (S.connected && !Object.keys(STATIC.roles).length) loadStatic();
      render();
      if (document.body.classList.contains("booting") && (S.connected || performance.now() - bootAt > 5000)) {
        setTimeout(() => { document.body.classList.remove("booting"); profileGate(); }, Math.max(0, (DEV.has("noboot") ? 0 : 1250) - (performance.now() - bootAt)));
      }
    }
  } catch {}
  setTimeout(poll, S && S.paused ? 5000 : 1000);   // pause under kampen: spørg sjældent
}

async function loadStatic() {
  try {
    STATIC = await getJSON("/api/static");
    if (current) { const c = current; current = ""; if (c === "champions") gridKey = ""; render(); }
  } catch {}
}

if (DEV.has("still")) document.body.classList.add("still");
if (DEV.has("tab")) ui.champTab = DEV.get("tab");
parseHash();
buildNav();
FX.apply();
poll();

// Til udvikling og skærmbilleder: ?still (ingen animationer), ?noboot, ?cel=<champion-id>&lvl=10&goal
// (fejringen), ?wave=<kort nr.> (bølgen), ?palette, ?tab=skins og ?measure (skriver rullehøjden på <body>).
if (DEV.has("cel")) setTimeout(() => S && testCelebrate(+DEV.get("cel"), +DEV.get("lvl") || undefined, DEV.has("goal")), 1500);
if (DEV.has("wave")) setTimeout(() => window.testWave(+DEV.get("wave")), 1800);
if (DEV.has("measure")) setTimeout(() => { document.body.dataset.measure = `scroll=${view.scrollHeight} client=${view.clientHeight} inner=${innerWidth}x${innerHeight}`; }, 3500);
if (DEV.has("palette")) setTimeout(openPalette, 1500);
if (DEV.has("acct")) setTimeout(openAccounts, 1500);          // kontolisten nederst i menuen
if (DEV.has("hero")) setTimeout(() => showHero(DEV.get("hero") || "new"), 1500);              // den store velkomst
if (DEV.has("welcome")) setTimeout(() => { openWelcome(true, DEV.get("welcome") || "signup"); if (wel.mode === "verify") { wel.values.email = "dingo@example.com"; drawWelcome(); } }, 1500);
