"""Tjekker den engelske oversættelse før en release.

    python tools/check_translations.py

Starter appen i demo-tilstand på engelsk (et vindue uden for skærmen), går alle sider igennem
i alle faser (lobby, champ select, i kamp, efter kampen) og samler al synlig tekst og alle
tooltips. Desuden køres alle achievement-beskrivelser på alle levels igennem oversætteren.
Til sidst listes de tekster, der stadig ser danske ud - de skal have en linje i web/js/i18n.js.

En tekst regnes som "ikke oversat", når den indeholder æ/ø/å eller et typisk dansk ord, eller
når oversætteren lod den være uændret og den ikke er et navn (champion, skin, spiller) eller
står i OK_SAME nedenfor. Det er et værktøj til udvikling - det kommer ikke med i appen.
"""
import json
import os
import subprocess
import sys
import tempfile
import threading
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODES = ["lobby", "select", "ingame", "postgame"]
PAGES = ["dashboard", "champions", "achievements", "history", "settings", "live"]

# Tekster, der er ens på dansk og engelsk (og derfor må være uændrede)
OK_SAME = {
    "ARAM", "ARAM Mastery", "ARAM: Mayhem", "Achievements", "Champions", "Champion", "Champ select", "Dashboard",
    "Match History", "Settings", "Mastery", "KDA", "CS", "LVL", "Level", "Build", "Items", "Data", "Support", "Tank",
    "Multikills", "Progression", "Bronze", "Winrate", "Streak", "Assists", "Kills", "English", "Dansk", "Engage",
    "Utility", "Frontline", "Penta / quadra", "Loading screen", "Kill-feed", "Pentakill", "Quadrakill", "Triple Kill",
    "Double Kill", "First Blood", "Damage Dealer", "Unstoppable", "Comeback", "Jack of All Trades", "Specialist",
    "Collector", "Champion Master", "Fashionista", "Veteran", "Triple kill!", "champion_roles.json",
    "Dig",   # spillernavn i demo-data

}
DANISH = (r"[æøåÆØÅ]|(?<![\p{L}])(og|af|på|til|med|ikke|kamp|kampe|sejr|sejre|tab|mål|klik|uden|efter|før|fra|eller|"
          r"dit|din|dine|alle|vis|skjul|siden|timer|minutter|point|næste|låst|gns|mest|flest|ingen|endnu|hold|"
          r"bænk|bænken|skade|guld|mangler|kræver|klaret|ejet|spil|vind|få|tag|brug|saml|nå|lav|tjen|afbød|"
          r"henter|venter|starter|fejl|kunne|er|den|det|de|en|et|som|hvor|når|så|om)(?![\p{L}])")

# Kører i siden. Flagger en tekst, når den stadig indeholder dansk, eller når oversætteren
# lod den være uændret, og den hverken er et navn eller står i OK_SAME (fanger fx et
# achievement-navn uden engelsk oversættelse).
COLLECT = r"""
(() => {
  const DA = new RegExp(%s, "iu");
  const names = new Set(Object.values(S.champs || {}).map(c => c.name));
  // strict: også uændrede tekster tæller (kun for achievement-teksterne, der alle er danske fra start)
  const flag = (orig, now, strict) => {
    now = (now || "").trim(); orig = (orig || now).trim();
    if (!/\p{L}{2,}/u.test(now) || OK_SAME.has(now) || names.has(now)) return false;
    return DA.test(now) || (strict && now === orig);
  };
  const out = {};
  const add = (orig, now, strict) => { if (flag(orig, now, strict)) out[now.trim()] = (orig || now).trim(); };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.currentNode; n; n = w.nextNode()) {
    if (n.nodeType === 3) { if (!/^(SCRIPT|STYLE)$/.test(n.parentNode.tagName)) add(ORIG.get(n), n.data); }
    else for (const a of ["data-tip", "title", "placeholder", "aria-label"])
      if (n.hasAttribute && n.hasAttribute(a)) add((ORIG.get(n) || {})[a], n.getAttribute(a));
  }
  for (const t of EXTRA) add(t, trText(t), true);
  return JSON.stringify(out);
})()
"""


def collect_mode(mode, result_file):
    """Køres i en underproces pr. fase (demo-data vælges ud fra kommandolinjen)."""
    sys.argv = ["x", "--demo", "--ui", "classic"] + ([f"--{mode}"] if mode != "select" else [])
    sys.path.insert(0, ROOT)
    os.chdir(ROOT)
    import aram_mastery as am
    import core
    import webview
    from http.server import ThreadingHTTPServer

    found = {}
    js_ok = "window.OK_SAME = new Set(%s);" % json.dumps(sorted(OK_SAME))
    collect = COLLECT % json.dumps(DANISH)

    def grab(w, page, js, wait=2.0):
        w.evaluate_js(js)
        time.sleep(wait)
        for now, orig in json.loads(w.evaluate_js(collect)).items():
            found.setdefault(now, {"orig": orig, "where": []})["where"].append(f"{mode}/{page}")

    def run(w):
        time.sleep(4)
        import stats
        extra = sorted({t for d in stats.ACH_DEFS for t in [d[1], d[2]] + [stats._describe(d[4], n) for n in d[5]]})
        w.evaluate_js("setLanguage('en');" + js_ok + f"window.EXTRA = {json.dumps(extra, ensure_ascii=False)};")
        time.sleep(1)
        grab(w, "start", "1")
        for page in PAGES:
            grab(w, page, f"setTab('{page}')")
        grab(w, "champion", "ui.filter='all'; openChamp(Object.keys(S.champs)[0])")
        grab(w, "champion-trends", "document.querySelectorAll('.seg button').forEach(b => /Trends/.test(b.textContent) && b.click())")
        grab(w, "match", "setTab('history'); setTimeout(() => { const r = document.querySelector('[data-match]'); r && r.click(); }, 800)", 3)
        grab(w, "celebration", "setTab('settings'); setTimeout(() => { [...document.querySelectorAll('button')].find(b => /Try the celebration/.test(b.textContent))?.click(); }, 500)", 3)
        with open(result_file, "w", encoding="utf-8") as f:
            json.dump(found, f, ensure_ascii=False)
        w.destroy()

    backend = am.Backend(core.DemoSource())
    server = ThreadingHTTPServer(("127.0.0.1", 0), am.make_handler(backend))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_address[1]}/?t={backend.token}"
    w = webview.create_window("translation check", url, width=620, height=860, x=-5000, y=50)
    backend.window = w
    webview.start(run, w, private_mode=True)


def main():
    if len(sys.argv) == 4 and sys.argv[1] == "--mode":
        return collect_mode(sys.argv[2], sys.argv[3])
    found = {}
    with tempfile.TemporaryDirectory() as tmp:
        for mode in MODES:
            print(f"Tjekker {mode} ...", flush=True)
            out = os.path.join(tmp, f"{mode}.json")
            subprocess.run([sys.executable, os.path.abspath(__file__), "--mode", mode, out], timeout=180)
            try:
                with open(out, encoding="utf-8") as f:
                    part = json.load(f)
            except OSError:
                print(f"  ! {mode} gav intet resultat")
                continue
            for now, v in part.items():
                found.setdefault(now, {"orig": v["orig"], "where": []})["where"] += v["where"]
    if not found:
        print("\nAlt ser oversat ud.")
        return 0
    print(f"\n{len(found)} tekster ser ikke oversatte ud:\n")
    for now, v in sorted(found.items()):
        where = ", ".join(sorted(set(v["where"])))[:80]
        print(f"  {now!r}\n      dansk: {v['orig']!r}\n      set:   {where}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
