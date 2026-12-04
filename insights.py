"""ARAM Mastery - indsigter, MVP/SVP og engelske tekster til den nye brugerflade.

Alt her regnes ud fra de samme gemte kampe som
stats.py: spillestil (radar), form over tid, kalender, tidspunkter på døgnet, items og
seneste session. Rene funktioner - intet gemmes.
"""

import math
import time

import scoredata
from stats import chrono, kda

# ---------------------------------------------------------------- engelske tekster
#
# Achievements har navn og beskrivelse på begge sprog; brugerfladen vælger.

ACH_EN = {
    "pentakill": ("Pentakill", "Get {n} pentakills in total."),
    "quadrakill": ("Quadrakill", "Get {n} quadra kills in total."),
    "triplekill": ("Triple Kill", "Get {n} triple kills in total."),
    "doublekill": ("Double Kill", "Get {n} double kills in total."),
    "killer": ("First Blood", "Get {n} kills in total."),
    "kill_frenzy": ("Bloodlust", "Get {n} kills in one game."),
    "big_kda": ("Masterclass", "Get a KDA of {n} in one game."),
    "deathless": ("Immortal", "Win {n} games without dying."),
    "spree": ("Monster", "Get a killing spree of {n} in one game."),
    "damage_dealer": ("Damage Dealer", "Deal {n} damage to champions in one game."),
    "damage_total": ("Destroyer", "Deal {n} damage to champions in total."),
    "gold": ("Gold Rush", "Earn {n} gold in one game."),
    "healer": ("Lifegiver", "Heal {n} in one game (incl. yourself)."),
    "heal_total": ("Mender", "Heal {n} in total."),
    "whole_team": ("The Whole Team", "Heal 5 or more players in {n} games."),
    "assists": ("Team Player", "Get {n} assists in total."),
    "assist_frenzy": ("Always There", "Get {n} assists in one game."),
    "cc_game": ("Control Freak", "Get a CC score of {n} in one game."),
    "cc_total": ("Jailer", "Get a CC score of {n} in total."),
    "tank": ("Meat Shield", "Take {n} damage in one game."),
    "taken_total": ("Steel Wall", "Take {n} damage in total."),
    "mitigated": ("Impenetrable", "Mitigate {n} damage in one game."),
    "mitigated_total": ("Bulwark", "Mitigate {n} damage in total."),
    "frontline_win": ("The Frontline", "Win {n} games where you took over 60,000 damage."),
    "unstoppable": ("Unstoppable", "Win {n} games in a row."),
    "comeback": ("Comeback", "Win right after {n} losses in a row."),
    "wins": ("Victor", "Win {n} ARAM games."),
    "speedrun": ("Blitzkrieg", "Win a game in under {n} minutes."),
    "jack": ("Jack of All Trades", "Play {n} different champions in ARAM."),
    "specialist": ("Specialist", "Play {n} ARAM games with one champion."),
    "collector": ("Collector", "Reach mastery level 10 on {n} champions."),
    "target": ("Champion Master", "Reach your mastery goal with {n} champions."),
    "mastery_points": ("Devoted", "Collect {n} mastery points in total."),
    "skins": ("Fashionista", "Play with {n} different skins."),
    "games": ("Veteran", "Play {n} ARAM games."),
    "hours": ("Time Thief", "Play {n} hours of ARAM."),
    "mayhem": ("Chaos Lover", "Play {n} games of ARAM: Mayhem."),
    "classic": ("Classic", "Play {n} games of classic ARAM."),
    "marathon": ("Marathon", "Play a game longer than {n} minutes."),
    "daily": ("Daily Dose", "Play {n} ARAM games in one day."),
    "rerolls": ("Dice Roller", "Use {n} rerolls in total."),
    "bench": ("Lord of the Bench", "Take {n} champions from the bench."),
}
CATEGORY_EN = {"Kamp": "Combat", "Skade": "Damage", "Sejre": "Wins"}
SINGULAR_EN = {"games": "game", "champions": "champion", "pentakills": "pentakill", "quadra kills": "quadra kill",
               "triple kills": "triple kill", "double kills": "double kill", "kills": "kill", "assists": "assist",
               "rerolls": "reroll", "skins": "skin", "hours": "hour", "minutes": "minute", "losses": "loss"}


def describe_en(aid, n):
    desc = ACH_EN.get(aid, ("", ""))[1]
    if n == 1:
        for plural, single in SINGULAR_EN.items():
            desc = desc.replace("{n} " + plural, "{n} " + single)
    if isinstance(n, float) and not n.is_integer():
        text = str(n)
    elif n >= 1000000:
        text = f"{n / 1000000:g}M"
    else:
        text = f"{int(n):,}"
    return desc.replace("{n}", text)


def with_english(achievements):
    """Tilføjer nameEn/descriptionEn/categoryEn til listen fra stats.update_achievements."""
    for a in achievements:
        n = a["next"] if a["next"] is not None else a["tiers"][-1]
        a["nameEn"] = ACH_EN.get(a["id"], (a["name"],))[0]
        a["descriptionEn"] = describe_en(a["id"], n) or a["description"]
        a["categoryEn"] = CATEGORY_EN.get(a["category"], a["category"])
    return achievements


# ---------------------------------------------------------------- spillestil

# Hvad der svarer til "fuldt udslag" på radaren (pr. 10 minutter / pr. minut i ARAM).
RADAR_REF = {"kills": 9.0, "assists": 22.0, "deaths": 8.0, "dmg": 2600.0, "taken": 2800.0, "heal": 900.0}


def radar(games):
    """Spillestil 0-1 på seks akser + de rå tal bag. None uden kampe."""
    mins = sum(m["dur"] for m in games) / 60
    if not games or mins <= 0:
        return None

    def rate(key, per=1):
        return per * sum(m.get(key, 0) or 0 for m in games) / mins

    raw = {"kills": rate("k", 10), "assists": rate("a", 10), "deaths": rate("d", 10),
           "dmg": rate("dmg"), "taken": rate("taken"), "heal": rate("heal")}

    def clamp(v):
        return round(max(0.04, min(1.0, v)), 3)

    axes = {"kills": clamp(raw["kills"] / RADAR_REF["kills"]),
            "dmg": clamp(raw["dmg"] / RADAR_REF["dmg"]),
            "assists": clamp(raw["assists"] / RADAR_REF["assists"]),
            "heal": clamp(raw["heal"] / RADAR_REF["heal"]),
            "taken": clamp(raw["taken"] / RADAR_REF["taken"]),
            "survival": clamp(1.15 - raw["deaths"] / RADAR_REF["deaths"])}
    return {"axes": axes, "raw": {k: round(v, 1) for k, v in raw.items()}, "games": len(games)}


# ---------------------------------------------------------------- overblik

def _day(ms):
    return time.strftime("%Y-%m-%d", time.localtime(ms / 1000))


def insights(games, now_ms=None, item_names=None):
    now_ms = now_ms or int(time.time() * 1000)
    rows = chrono(games)
    if not rows:
        return None
    days, modes, items = {}, {}, {}
    hours, weekdays = [[0, 0] for _ in range(24)], [[0, 0] for _ in range(7)]
    for m in rows:
        lt = time.localtime(m["time"] / 1000)
        w = int(bool(m["win"]))
        for bucket in (days.setdefault(time.strftime("%Y-%m-%d", lt), [0, 0]), hours[lt.tm_hour],
                       weekdays[lt.tm_wday], modes.setdefault(m.get("mode") or "ARAM", [0, 0])):
            bucket[0] += 1
            bucket[1] += w
        for iid in (m.get("items") or [])[:6]:
            if iid:
                it = items.setdefault(iid, [0, 0])
                it[0] += 1
                it[1] += w
    # Form: winrate i et glidende vindue på 20 kampe (kortere i starten), højst 120 punkter
    form, window = [], 20
    wins = [int(bool(m["win"])) for m in rows]
    for i, m in enumerate(rows):
        lo = max(0, i - window + 1)
        form.append({"id": m["id"], "time": m["time"], "win": bool(m["win"]), "champ": m["champ"],
                     "wr": round(sum(wins[lo:i + 1]) / (i + 1 - lo), 3)})
    # De første punkter bygger på meget få kampe og svinger vildt - de springes over
    form = form[(9 if len(form) >= 40 else min(3, max(0, len(form) - 2))):][-120:]
    # Seneste session: kampe i træk med under 90 minutters pause imellem
    session = [rows[-1]]
    for m in reversed(rows[:-1]):
        if session[-1]["time"] - (m["time"] + m["dur"] * 1000) > 90 * 60000:
            break
        session.append(m)
    session.reverse()
    today = days.get(_day(now_ms), [0, 0])
    best_day = max(days.items(), key=lambda kv: (kv[1][0], kv[1][1]))
    names = item_names or {}
    top_items = sorted(items.items(), key=lambda kv: (-kv[1][0], -kv[1][1]))[:12]

    def wr(g):
        return sum(1 for m in g if m["win"]) / len(g) if g else None

    totals = {k: sum(m.get(k, 0) or 0 for m in rows)
              for k in ("k", "d", "a", "dmg", "taken", "heal", "gold", "dur", "double", "triple", "quadra", "penta")}
    return {
        "days": days, "hours": hours, "weekdays": weekdays, "modes": modes, "form": form,
        "radar": radar(rows), "radarRecent": radar(rows[-20:]),
        "items": [{"id": i, "name": names.get(i, ""), "games": g, "wins": w} for i, (g, w) in top_items],
        "today": {"games": today[0], "wins": today[1]},
        "session": {"games": len(session), "wins": sum(1 for m in session if m["win"]),
                    "start": session[0]["time"], "end": session[-1]["time"] + session[-1]["dur"] * 1000,
                    "k": sum(m["k"] for m in session), "d": sum(m["d"] for m in session),
                    "a": sum(m["a"] for m in session), "champs": [m["champ"] for m in session][-12:],
                    "results": [bool(m["win"]) for m in session][-12:]},
        "bestDay": {"day": best_day[0], "games": best_day[1][0], "wins": best_day[1][1]},
        "trend": {"recent": wr(rows[-30:]), "previous": wr(rows[-60:-30])},
        "totals": totals,
        "last20": [{"id": m["id"], "win": bool(m["win"]), "champ": m["champ"], "kda": round(kda(m), 2)}
                   for m in rows[-20:]],
    }


def skin_table(games):
    """{skin-id: [kampe, sejre]} for kampe, hvor appen så skinnet."""
    out = {}
    for m in games:
        if m.get("skin"):
            r = out.setdefault(m["skin"], [0, 0])
            r[0] += 1
            r[1] += int(bool(m["win"]))
    return out


# ---------------------------------------------------------------- MVP og SVP
#
# Hver spiller i en kamp får en score, hvor 50 er det forventede for spillerens champion.
# Scoren er bygget som Blitz' (deres præcise tal er ikke offentlige):
#   1. Hvert tal måles mod gennemsnittet af de ti i kampen (1,0 = gennemsnittet).
#   2. Det sammenlignes med, hvad championen plejer at ligge på (scoredata.py, udledt af
#      rigtige ARAM-kampe): en support forventes at lave mindre skade end en mage, en tank at
#      afbøde mere end en marksman.
#   3. Afstanden til det forventede (i "typiske afstande", højst 2,5) ganges med tallets vægt
#      og lægges til eller trækkes fra de 50.
# Tallene er samlet i fem kategorier, og vægtene afhænger af championens klasse (WEIGHTS).
#   MVP = højeste score på det vindende hold (guld)
#   SVP = højeste score på det tabende hold (blå)
# Kræver kampens detaljer (alle 10 spillere), som appen henter i baggrunden. Mangler et tal
# for hele kampen (ældre gemte kampe, eller under kampen hvor Riot kun sender K/D/A), tæller
# det ikke med.
#
# Version 1 (til 3.2.0) målte mod spillerens eget hold. Version 2 (3.3.0) målte alle ti mod
# hinanden uden hensyn til champion. SCORE_VERSION bruges af delingen til at sende kampene
# igen, når formlen er ændret.
SCORE_VERSION = 3
SCORE_BASE = 50
SCORE_SCALE = 18          # point for at ligge én typisk afstand over det forventede i alt
SCORE_CLAMP = 2.5

# kategori -> [(tal, andel af kategorien)]. "d" (dødsfald) tæller omvendt: færre er bedre.
CATEGORIES = {
    "combat": (("dmg", .30), ("dpg", .16), ("k", .30), ("kda", .24)),
    "teamplay": (("kp", .60), ("cc", .20), ("heal", .20)),
    "survival": (("d", 1.0),),
    "frontline": (("mit", 1.0),),
    "objectives": (("turret", 1.0),),
}
# Støtte- og tank-klasser bedømmes mere på holdspil og frontlinje, og deres holdspil vægter
# heal og crowd control højere.
TEAMPLAY = {"support": (("kp", .40), ("cc", .20), ("heal", .40)), "tank": (("kp", .50), ("cc", .40), ("heal", .10))}
WEIGHTS = {     # klasse -> kategoriens vægt (summen er 1)
    None: {"combat": .46, "teamplay": .27, "survival": .15, "frontline": .07, "objectives": .05},
    "fighter": {"combat": .40, "teamplay": .24, "survival": .13, "frontline": .17, "objectives": .06},
    "tank": {"combat": .25, "teamplay": .30, "survival": .13, "frontline": .27, "objectives": .05},
    "support": {"combat": .22, "teamplay": .50, "survival": .15, "frontline": .08, "objectives": .05},
}
_STAT = {s: i for i, s in enumerate(scoredata.STATS)}


def _values(p, team_kills):
    return {"dmg": p.get("dmg", 0) or 0, "dpg": (p.get("dmg", 0) or 0) / max(p.get("gold", 0) or 0, 1),
            "k": p["k"], "kda": (p["k"] + p["a"]) / max(p["d"], 1), "kp": (p["k"] + p["a"]) / max(team_kills, 1),
            "cc": p.get("cc", 0) or 0, "heal": p.get("heal", 0) or 0, "d": p["d"],
            "mit": p.get("mit", 0) or 0, "turret": p.get("turret", 0) or 0}


def score_breakdown(players):
    """Pr. spiller (samme rækkefølge som players): {"score", "cls", "cats": {kategori: point},
    "best": [tal], "worst": [tal]}."""
    kills = {}
    for p in players:
        kills[p["team"]] = kills.get(p["team"], 0) + p["k"]
    vals = [_values(p, kills[p["team"]]) for p in players]
    n = max(len(players), 1)
    mean = {s: sum(v[s] for v in vals) / n for s in scoredata.STATS}
    out = []
    for p, v in zip(players, vals):
        cls, expected = scoredata.CHAMPS.get(p.get("champ"), (None, None))
        weights = WEIGHTS.get(cls, WEIGHTS[None])
        cats, parts = {}, []
        for cat, stats in CATEGORIES.items():
            if cat == "teamplay":
                stats = TEAMPLAY.get(cls, stats)
            points = 0.0
            for stat, part in stats:
                if mean[stat] <= 0:
                    continue                        # tallet findes ikke for denne kamp
                i = _STAT[stat]
                z = (v[stat] / mean[stat] - (expected[i] if expected else 1.0)) / scoredata.SD[i]
                z = max(-SCORE_CLAMP, min(SCORE_CLAMP, -z if stat == "d" else z))
                pts = SCORE_SCALE * weights[cat] * part * z
                points += pts
                parts.append((pts, stat))
            cats[cat] = round(points, 1)
        parts.sort()
        out.append({"score": round(max(SCORE_BASE + sum(pts for pts, _ in parts), 0), 1), "cls": cls, "cats": cats,
                    "best": [s for pts, s in reversed(parts[-2:]) if pts >= 1],
                    "worst": [s for pts, s in parts[:2] if pts <= -1]})
    return out


def player_scores(players):
    """Score pr. spiller, i samme rækkefølge som players."""
    return [b["score"] for b in score_breakdown(players)]


LIVE_MIN_KILLS = 3      # pr. hold: før det er alle næsten ens, og placeringerne siger ingenting


def live_ranked(live):
    """Kampen lige nu med "score", "place" (1 = bedst af alle) og "carry" (bedst på sit hold)
    på hver spiller. Samme score som MVP/SVP, men Riot sender kun kills, dødsfald og assists
    under kampen, så skade, heal, crowd control, frontlinje og tårne tæller først med
    bagefter. Den endelige placering efter kampen kan derfor blive en anden."""
    players = (live or {}).get("players") or []
    kills = {}
    for p in players:
        kills[p.get("team")] = kills.get(p.get("team"), 0) + p.get("k", 0)
    if len(kills) < 2 or min(kills.values()) < LIVE_MIN_KILLS:
        return live
    scores = player_scores([dict(p, gold=p.get("worth", 0), dmg=0, heal=0, cc=0, mit=0, turret=0) for p in players])
    order = sorted(range(len(players)), key=lambda i: -scores[i])
    places = {i: n + 1 for n, i in enumerate(order)}
    best = {}
    for i in order:
        best.setdefault(players[i]["team"], i)
    return dict(live, players=[dict(p, score=scores[i], place=places[i], carry=best[p["team"]] == i)
                               for i, p in enumerate(players)])


def award(detail):
    """MVP/SVP og ens egne tal for én kamp. None hvis kampen ikke har begge hold med."""
    players = (detail or {}).get("players") or []
    me_i = next((i for i, p in enumerate(players) if p.get("me")), None)
    if me_i is None or len({p["team"] for p in players}) < 2:
        return None
    breakdown = score_breakdown(players)
    scores = [b["score"] for b in breakdown]
    best = {}
    for i, p in enumerate(players):
        side = "mvp" if p.get("win") else "svp"
        if side not in best or scores[i] > scores[best[side]]:
            best[side] = i
    me = players[me_i]
    mates = [i for i, p in enumerate(players) if p["team"] == me["team"]]

    def total(key):
        return sum(players[i].get(key, 0) or 0 for i in mates)

    rank = 1 + sum(1 for i in mates if scores[i] > scores[me_i])
    # Placering blandt alle spillere i kampen (1 = højeste score)
    order = sorted(range(len(players)), key=lambda i: -scores[i])
    places = {i: n + 1 for n, i in enumerate(order)}
    mine = {"score": scores[me_i], "rank": rank, "of": len(mates), "place": places[me_i], "players": len(players),
            "award": next((side for side, i in best.items() if i == me_i), None),
            "kp": round(min((me["k"] + me["a"]) / total("k"), 1), 3) if total("k") else 0,
            "dmgShare": round(me["dmg"] / total("dmg"), 3) if total("dmg") else 0,
            "goldShare": round(me["gold"] / total("gold"), 3) if total("gold") else 0,
            "takenShare": round(me["taken"] / total("taken"), 3) if total("taken") else 0,
            "topDmg": me["dmg"] >= max(players[i]["dmg"] for i in mates),
            "topDmgGame": me["dmg"] >= max(p["dmg"] for p in players)}

    def who(i):
        p = players[i]
        return {"champ": p["champ"], "name": p.get("name", ""), "score": scores[i], "me": bool(p.get("me"))}

    return {"me": mine, "scores": scores, "places": places, "awards": {side: i for side, i in best.items()},
            "breakdown": breakdown,
            "mvp": who(best["mvp"]) if "mvp" in best else None, "svp": who(best["svp"]) if "svp" in best else None}


def annotate(detail):
    """Kampens detaljer med score og evt. "mvp"/"svp" på hver spiller (til scoreboardet)."""
    a = award(detail)
    if not a:
        return detail
    marks = {i: side for side, i in a["awards"].items()}
    players = [dict(p, score=a["scores"][i], place=a["places"][i], award=marks.get(i), bd=a["breakdown"][i])
               for i, p in enumerate(detail["players"])]
    return dict(detail, players=players, me=a["me"])


def award_stats(games):
    """Samlede MVP/SVP-tal for de kampe, hvor detaljerne er hentet (har "score")."""
    rows = [m for m in games if m.get("score") is not None]
    n = len(rows)
    if not n:
        return {"games": 0, "total": len(games)}
    wins = [m for m in rows if m["win"]]
    losses = [m for m in rows if not m["win"]]
    mvp = sum(1 for m in rows if m.get("award") == "mvp")
    svp = sum(1 for m in rows if m.get("award") == "svp")
    ranks = [0] * 5
    for m in rows:
        ranks[min(m.get("rank", 5), 5) - 1] += 1
    champs = {}
    for m in rows:
        if m.get("award"):
            c = champs.setdefault(m["champ"], {"mvp": 0, "svp": 0})
            c[m["award"]] += 1
    best = max(rows, key=lambda m: m["score"])

    def avg(key, src=rows):
        return sum(m.get(key, 0) or 0 for m in src) / len(src) if src else None

    # Længste række af kampe i træk med en titel
    streak = run = 0
    for m in chrono(rows):
        run = run + 1 if m.get("award") else 0
        streak = max(streak, run)
    recent = chrono(rows)[-40:]
    return {
        "games": n, "total": len(games), "mvp": mvp, "svp": svp,
        "mvpRate": mvp / len(wins) if wins else None, "svpRate": svp / len(losses) if losses else None,
        "avgScore": avg("score"), "avgScoreWin": avg("score", wins), "avgScoreLoss": avg("score", losses),
        "avgRank": avg("rank"), "ranks": ranks, "avgKp": avg("kp"), "avgDmgShare": avg("dmgShare"),
        "avgGoldShare": avg("goldShare"), "avgTakenShare": avg("takenShare"),
        "topDmg": sum(1 for m in rows if m.get("topDmg")), "topDmgGame": sum(1 for m in rows if m.get("topDmgGame")),
        "streak": streak,
        "best": {"id": best["id"], "champ": best["champ"], "score": best["score"], "time": best["time"],
                 "k": best["k"], "d": best["d"], "a": best["a"], "win": best["win"]},
        "champs": sorted(({"champ": c, **v, "count": v["mvp"] + v["svp"]} for c, v in champs.items()),
                         key=lambda x: -x["count"])[:6],
        "series": [{"id": m["id"], "score": m["score"], "win": bool(m["win"]), "champ": m["champ"], "time": m["time"],
                    "award": m.get("award")} for m in recent],
    }


# ---------------------------------------------------------------- rang
#
# En titel ud fra hvor mange achievement-levels man har. Ren pynt - men det er rart at
# have noget at stige i.

RANKS = [(0, "Poro", "Poro"), (.08, "Rekrut", "Recruit"), (.18, "Brokæmper", "Bridge Fighter"),
         (.3, "Veteran", "Veteran"), (.45, "Afgrundsvandrer", "Abyss Walker"), (.6, "Mester", "Master"),
         (.75, "Stormester", "Grandmaster"), (.9, "Legende", "Legend")]


def rank(got, total):
    share = got / total if total else 0
    idx = max(i for i, (need, _, _) in enumerate(RANKS) if share >= need)
    nxt = RANKS[idx + 1][0] if idx + 1 < len(RANKS) else None
    lo = RANKS[idx][0]
    return {"index": idx, "count": len(RANKS), "name": RANKS[idx][1], "nameEn": RANKS[idx][2],
            "progress": round((share - lo) / (nxt - lo), 3) if nxt else 1.0,
            "next": RANKS[idx + 1][1] if nxt else None, "nextEn": RANKS[idx + 1][2] if nxt else None,
            "need": max(0, math.ceil(nxt * total - 1e-9) - got) if nxt else 0}
