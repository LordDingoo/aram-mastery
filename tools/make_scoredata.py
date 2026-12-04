"""Laver scoredata.py: hvad hver champion plejer at lave i ARAM, målt mod kampens gennemsnit.

Bruges af scoren bag placeringer, MVP og SVP (insights.player_scores). Tallene udledes af
rigtige kampe med alle ti spilleres tal:

    python tools/make_scoredata.py <dataset.json> [champdata-mappe]

dataset.json: {kamp-id: {"dur": sekunder, "players": [{"champ", "team", "k", "d", "a", "dmg",
"gold", "heal", "mit", "cc", "turret"}, ...]}}. champdata-mappen er appens cache med klientens
champion-data (roller); som standard %LOCALAPPDATA%/ARAM Mastery/champdata.

For hvert tal regnes spillerens værdi delt med gennemsnittet af de ti i kampen. Forventningen
for en champion er klassens snit, trukket mod championens eget snit, jo flere kampe der er
(SHRINK kampe vejer lige så meget som klassen). SD er spredningen inden for en klasse.
"""
import collections
import glob
import json
import os
import statistics
import sys

STATS = ("dmg", "dpg", "k", "kda", "kp", "cc", "heal", "d", "mit", "turret")
SHRINK = 30
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def values(p, team_kills):
    return {"dmg": p["dmg"], "dpg": p["dmg"] / max(p["gold"], 1), "k": p["k"],
            "kda": (p["k"] + p["a"]) / max(p["d"], 1), "kp": (p["k"] + p["a"]) / max(team_kills, 1),
            "cc": p["cc"], "heal": p["heal"], "d": p["d"], "mit": p["mit"], "turret": p["turret"]}


def main():
    data = json.load(open(sys.argv[1], encoding="utf-8"))
    folder = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.environ["LOCALAPPDATA"], "ARAM Mastery", "champdata")
    classes = {}
    for f in glob.glob(os.path.join(folder, "*.json")):
        d = json.load(open(f, encoding="utf-8"))
        if d.get("id") and d.get("roles"):
            classes[d["id"]] = d["roles"][0]
    by_class = collections.defaultdict(lambda: collections.defaultdict(list))
    by_champ = collections.defaultdict(lambda: collections.defaultdict(list))
    games = 0
    for g in data.values():
        ps = g["players"]
        if len(ps) != 10 or g.get("dur", 0) < 300:
            continue
        games += 1
        kills = collections.Counter()
        for p in ps:
            kills[p["team"]] += p["k"]
        vals = [values(p, kills[p["team"]]) for p in ps]
        for s in STATS:
            mean = sum(v[s] for v in vals) / len(vals)
            if mean <= 0:
                continue
            for p, v in zip(ps, vals):
                if p["champ"] in classes:
                    by_class[classes[p["champ"]]][s].append(v[s] / mean)
                    by_champ[p["champ"]][s].append(v[s] / mean)
    expected = {c: {s: round(statistics.mean(by_class[c][s]), 3) for s in STATS} for c in sorted(by_class)}
    sd = {s: round(statistics.mean(statistics.pstdev(by_class[c][s]) for c in by_class), 3) for s in STATS}
    champs = {}
    for cid in sorted(classes):
        cls = classes[cid]
        if cls not in expected:
            continue
        row = []
        for s in STATS:
            xs = by_champ[cid][s]
            row.append(round((sum(xs) + SHRINK * expected[cls][s]) / (len(xs) + SHRINK), 3))
        champs[cid] = (cls, row)
    out = ['"""Hvad hver champion plejer at lave i ARAM, målt mod kampens gennemsnit (1.0 = gennemsnittet',
           f'af de ti spillere). Lavet af tools/make_scoredata.py ud fra {games} kampe - ret ikke i hånden."""',
           "", f"STATS = {STATS!r}", "",
           "# Klassens forventning (bruges for champions, der ikke står i CHAMPS)",
           "CLASSES = {"]
    out += [f"    {c!r}: {tuple(expected[c][s] for s in STATS)!r}," for c in expected]
    out += ["}", "", "# Spredningen inden for en klasse: så langt fra det forventede ligger en typisk spiller",
            f"SD = {tuple(sd[s] for s in STATS)!r}", "",
            "# champion-id: (klasse, forventning pr. tal i samme rækkefølge som STATS)", "CHAMPS = {"]
    out += [f"    {cid}: ({cls!r}, {tuple(row)!r})," for cid, (cls, row) in champs.items()]
    out += ["}", ""]
    open(os.path.join(ROOT, "scoredata.py"), "w", encoding="utf-8", newline="\n").write("\n".join(out))
    print("games", games, "champions", len(champs), "classes", list(expected))


if __name__ == "__main__":
    main()
