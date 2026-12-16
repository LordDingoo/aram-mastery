"""Laver riftdata.py: hvad en spiller plejer at lave på Summoner's Rift i hver rolle, målt mod
kampens gennemsnit. Svarer til make_scoredata.py, men på Rift afgør rollen mere end championen:
en support har få kills og næsten ingen minions, uanset hvem der spilles.

    python tools/make_riftdata.py <kampe.json>

kampe.json: en liste af kampe, som klienten giver dem (/lol-match-history/v1/games/{id}).
Spillerne står altid i rækkefølgen top, jungle, mid, bot, support på hvert hold.

Forventningen er rollens snit, trukket mod klassens snit i rollen (en tank i top afbøder mere
end en fighter), jo flere kampe der er (SHRINK kampe vejer lige så meget som rollen).
"""
import collections
import json
import os
import statistics
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import core         # noqa: E402
import insights     # noqa: E402
import scoredata    # noqa: E402

SHRINK = 40


def main():
    data = json.load(open(sys.argv[1], encoding="utf-8"))
    stats = insights.RIFT_STATS
    by_pos = collections.defaultdict(lambda: collections.defaultdict(list))
    by_cls = collections.defaultdict(lambda: collections.defaultdict(list))
    n = 0
    for g in data:
        if core.game_kind(g) != "sr" or len(g["participants"]) != 10 or core.is_remake(g):
            continue
        n += 1
        players = [core.detail_player(p, True) for p in g["participants"]]
        kills = collections.Counter()
        for p in players:
            kills[p["team"]] += p["k"]
        vals = [insights._values(p, kills[p["team"]]) for p in players]
        for s in stats:
            mean = sum(v[s] for v in vals) / 10
            if mean <= 0:
                continue
            for p, v in zip(players, vals):
                by_pos[p["pos"]][s].append(v[s] / mean)
                by_cls[(p["pos"], scoredata.CHAMPS.get(p["champ"], (None,))[0])][s].append(v[s] / mean)
    out = ['"""Hvad en spiller plejer at lave på Summoner\'s Rift i hver rolle, målt mod kampens gennemsnit',
           f'(1.0 = gennemsnittet af de ti). Lavet af tools/make_riftdata.py ud fra {n} kampe - ret ikke i hånden."""',
           "", f"STATS = {stats!r}", "", "# rolle -> (forventning pr. tal, spredning pr. tal)", "ROLES = {"]
    mean_of = {pos: [statistics.mean(by_pos[pos][s]) for s in stats] for pos in core.POSITIONS}
    for pos in core.POSITIONS:
        sd = tuple(round(statistics.pstdev(by_pos[pos][s]), 3) for s in stats)
        out.append(f"    {pos!r}: ({tuple(round(x, 3) for x in mean_of[pos])!r},\n        {sd!r}),")
    out += ["}", "", "# (rolle, championens klasse) -> forventning pr. tal", "CLASSES = {"]
    for (pos, cls), rows in sorted(by_cls.items(), key=lambda kv: (core.POSITIONS.index(kv[0][0]), str(kv[0][1]))):
        if cls:
            exp = tuple(round((sum(rows[s]) + SHRINK * mean_of[pos][i]) / (len(rows[s]) + SHRINK), 3) for i, s in enumerate(stats))
            out.append(f"    ({pos!r}, {cls!r}): {exp!r},")
    out += ["}", ""]
    open(os.path.join(ROOT, "riftdata.py"), "w", encoding="utf-8", newline="\n").write("\n".join(out))
    print("kampe", n)


if __name__ == "__main__":
    main()
