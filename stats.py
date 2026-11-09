"""Statistik, rekorder og achievements beregnet ud fra de lokalt gemte ARAM-kampe.

Alt her er rene funktioner på listen af kamp-dicts fra core (samme format som
matches_<puuid>.json): id, champ, time, dur, mode, win, k, d, a, dmg, taken, heal,
gold, lvl, items, double, triple, quadra, penta. Intet gemmes to gange - tallene
regnes ud fra kampene, når de skal bruges.
"""

def kda(m):
    return (m["k"] + m["a"]) / max(m["d"], 1)


def chrono(games):
    return sorted(games, key=lambda m: m["time"])


def streaks(games):
    """Nuværende streak og længste sejrs-/tabsrække (kampene i tidsorden)."""
    cur_type, cur_len, best_win, best_loss, run_type, run = None, 0, 0, 0, None, 0
    for m in chrono(games):
        if m["win"] == run_type:
            run += 1
        else:
            run_type, run = m["win"], 1
        if m["win"]:
            best_win = max(best_win, run)
        else:
            best_loss = max(best_loss, run)
    if run_type is not None:
        cur_type, cur_len = ("win" if run_type else "loss"), run
    return {"current": {"type": cur_type, "length": cur_len}, "longestWin": best_win,
            "longestLoss": best_loss}


def brief(m):
    """Det UI'et skal bruge for at vise/åbne en kamp i en rekord."""
    return {"id": m["id"], "champ": m["champ"], "time": m["time"], "k": m["k"], "d": m["d"],
            "a": m["a"], "dmg": m["dmg"], "win": m["win"], "skin": m.get("skin")}


def summary(games):
    """Generelle tal for en samling kampe (alle eller én champion)."""
    n = len(games)
    if not n:
        return {"games": 0}
    wins = sum(1 for m in games if m["win"])
    k, d, a = (sum(m[x] for m in games) for x in ("k", "d", "a"))
    return {
        "games": n, "wins": wins, "losses": n - wins, "winrate": wins / n,
        "kda": (k + a) / max(d, 1), "avgK": k / n, "avgD": d / n, "avgA": a / n,
        "avgDmg": sum(m["dmg"] for m in games) / n,
        "avgDur": sum(m["dur"] for m in games) / n,
        "totalDur": sum(m["dur"] for m in games),
        "pentas": sum(m["penta"] for m in games), "quadras": sum(m["quadra"] for m in games),
        "triples": sum(m["triple"] for m in games),
    }


def records(games):
    """Personlige rekorder. Hver rekord peger på kampen, så den kan åbnes."""
    if not games:
        return {}
    best = max(games, key=lambda m: (kda(m), m["k"]))
    return {
        "bestKda": dict(brief(best), value=kda(best)),
        "mostKills": dict(brief(max(games, key=lambda m: (m["k"], -m["d"]))),
                          value=max(m["k"] for m in games)),
        "mostAssists": dict(brief(max(games, key=lambda m: (m["a"], -m["d"]))),
                            value=max(m["a"] for m in games)),
        "mostDamage": dict(brief(max(games, key=lambda m: m["dmg"])),
                           value=max(m["dmg"] for m in games)),
        "longestWinStreak": streaks(games)["longestWin"],
    }


def longest_run_with(all_games, champ):
    """Flest kampe i træk med samme champion (blandt alle kampe i tidsorden)."""
    best = run = 0
    for m in chrono(all_games):
        run = run + 1 if m["champ"] == champ else 0
        best = max(best, run)
    return best


def series(games):
    """Data til graferne for én champion, i tidsorden. Winrate er løbende (alle kampe
    indtil da); KDA og skade er pr. kamp."""
    out, wins = [], 0
    for i, m in enumerate(chrono(games), 1):
        wins += m["win"]
        out.append({"id": m["id"], "time": m["time"], "win": m["win"], "kda": round(kda(m), 2),
                    "dmg": m["dmg"], "winrate": round(wins / i, 3)})
    return out


def by_champ(games):
    groups = {}
    for m in games:
        groups.setdefault(m["champ"], []).append(m)
    return groups


def champ_table(games):
    """{champ: summary} for alle spillede champions."""
    return {c: summary(g) for c, g in by_champ(games).items()}


def most_played(table):
    if not table:
        return None
    c = max(table, key=lambda c: (table[c]["games"], table[c]["winrate"]))
    return {"champ": c, **table[c]}


def best_performing(table):
    """Højeste winrate (KDA ved lighed) blandt champions med nok kampe til at sige noget.
    Kræver mindst 5 kampe, eller 3 hvis ingen har 5. Ellers: utilgængelig (None)."""
    for need in (5, 3):
        pool = {c: s for c, s in table.items() if s["games"] >= need}
        if pool:
            c = max(pool, key=lambda c: (pool[c]["winrate"], pool[c]["kda"]))
            return {"champ": c, "minGames": need, **pool[c]}
    return None


def dashboard(games):
    table = champ_table(games)
    return {
        "summary": summary(games),
        "streak": streaks(games),
        "mostPlayed": most_played(table),
        "bestPerforming": best_performing(table),
        "records": records(games),
        "recent": [brief(m) | {"dur": m["dur"], "items": m["items"], "mode": m["mode"]}
                   for m in sorted(games, key=lambda m: -m["time"])[:5]],
        "champions": len(table),
    }


# ---------------------------------------------------------------- reroll-statistik

def reroll_stats(selects):
    """selects: {gameId: champ select-registrering} (se core.LiveSource.track_champ_select).
    Kun champ selects hvor klienten tillod rerolls tæller med i gennemsnittet."""
    rows = [s for s in selects.values() if s.get("allowReroll")]
    if not selects:
        return None
    away, bench = {}, {}
    for s in selects.values():
        for c in s.get("rerolledAway", []):
            away[c] = away.get(c, 0) + 1
        for c in s.get("fromBench", []):
            bench[c] = bench.get(c, 0) + 1
    used = sum(s.get("rerolls", 0) for s in rows)
    top = lambda d: [{"champ": c, "count": n} for c, n in sorted(d.items(), key=lambda kv: -kv[1])[:5]]
    return {
        "champSelects": len(selects), "withRerolls": len(rows), "used": used,
        "avg": used / len(rows) if rows else None,
        "topRerolledAway": top(away), "fromBenchCount": sum(bench.values()), "topFromBench": top(bench),
    }


# ---------------------------------------------------------------- achievements
#
# Hvert achievement har en progress-funktion, der returnerer (nuværende, mål) og - for
# kamp-baserede - den kamp, der låste det op (så datoen er kampens dato). Mastery-
# baserede achievements får datoen, hvor appen første gang så dem opfyldt.

def _first_game_where(games, pred):
    for m in chrono(games):
        if pred(m):
            return m
    return None


def _nth_game(games, n, pred=lambda m: True):
    count = 0
    for m in chrono(games):
        if pred(m):
            count += 1
            if count == n:
                return m
    return None


def _streak_game(games, length, win=True):
    run = 0
    for m in chrono(games):
        run = run + 1 if m["win"] == win else 0
        if run >= length:
            return m
    return None


def _comeback_game(games, losses=5):
    run = 0
    for m in chrono(games):
        if m["win"] and run >= losses:
            return m
        run = 0 if m["win"] else run + 1
    return None


def _distinct_champ_game(games, n):
    seen = set()
    for m in chrono(games):
        seen.add(m["champ"])
        if len(seen) >= n:
            return m
    return None


def _specialist(games, n):
    counts = {}
    for m in chrono(games):
        counts[m["champ"]] = counts.get(m["champ"], 0) + 1
        if counts[m["champ"]] >= n:
            return m, n
    return None, max(counts.values(), default=0)


ACHIEVEMENTS = [
    # id, kategori, navn, beskrivelse, ikon
    ("first_blood", "Gameplay", "First Blood", "Få dit første kill i en ARAM-kamp.", "blade"),
    ("pentakill", "Gameplay", "Pentakill", "Få en pentakill.", "penta"),
    ("unstoppable", "Gameplay", "Unstoppable", "Vind 10 kampe i træk.", "flame"),
    ("comeback", "Gameplay", "Comeback", "Vind en kamp lige efter 5 tab i træk.", "phoenix"),
    ("damage_dealer", "Gameplay", "Damage Dealer", "Lav 100.000 skade til champions i én kamp.", "burst"),
    ("jack", "Champions", "Jack of All Trades", "Spil 25 forskellige champions i ARAM.", "cards"),
    ("collector", "Champions", "Collector", "Nå mastery level 10 på 25 champions.", "gem"),
    ("specialist", "Champions", "Specialist", "Spil 100 ARAM-kampe med én champion.", "target"),
    ("champion_master", "Champions", "Champion Master", "Nå dit mastery-mål med en champion.", "crown"),
    ("games_100", "Progression", "100 kampe", "Spil 100 ARAM-kampe.", "bridge"),
    ("games_500", "Progression", "500 kampe", "Spil 500 ARAM-kampe.", "bridge2"),
    ("games_1000", "Progression", "1.000 kampe", "Spil 1.000 ARAM-kampe.", "bridge3"),
    ("wins_50", "Progression", "50 sejre", "Vind 50 ARAM-kampe.", "laurel"),
    ("wins_100", "Progression", "100 sejre", "Vind 100 ARAM-kampe.", "laurel2"),
    ("target_10", "Progression", "Ti på toppen", "Nå dit mastery-mål med 10 forskellige champions.", "stars"),
]


def achievement_progress(games, mastery_levels, target):
    """{id: (nuværende, mål, kamp-der-låste-op-eller-None)}.
    mastery_levels: {champ: level} for alle champions."""
    wins = sum(1 for m in games if m["win"])
    at10 = sum(1 for lv in mastery_levels.values() if lv >= 10)
    at_target = sum(1 for lv in mastery_levels.values() if lv >= target)
    spec_game, spec_best = _specialist(games, 100)
    best_dmg = max((m["dmg"] for m in games), default=0)
    longest = streaks(games)["longestWin"]
    longest_loss_before_win = 0
    run = 0
    for m in chrono(games):
        if m["win"]:
            longest_loss_before_win = max(longest_loss_before_win, run)
        run = 0 if m["win"] else run + 1
    return {
        "first_blood": (min(1, sum(m["k"] for m in games)), 1, _first_game_where(games, lambda m: m["k"] > 0)),
        "pentakill": (min(1, sum(m["penta"] for m in games)), 1, _first_game_where(games, lambda m: m["penta"] > 0)),
        "unstoppable": (min(longest, 10), 10, _streak_game(games, 10)),
        "comeback": (min(longest_loss_before_win, 5), 5, _comeback_game(games)),
        "damage_dealer": (min(best_dmg, 100000), 100000, _first_game_where(games, lambda m: m["dmg"] >= 100000)),
        "jack": (min(len({m["champ"] for m in games}), 25), 25, _distinct_champ_game(games, 25)),
        "collector": (min(at10, 25), 25, None),
        "specialist": (min(spec_best, 100), 100, spec_game),
        "champion_master": (min(at_target, 1), 1, None),
        "games_100": (min(len(games), 100), 100, _nth_game(games, 100)),
        "games_500": (min(len(games), 500), 500, _nth_game(games, 500)),
        "games_1000": (min(len(games), 1000), 1000, _nth_game(games, 1000)),
        "wins_50": (min(wins, 50), 50, _nth_game(games, 50, lambda m: m["win"])),
        "wins_100": (min(wins, 100), 100, _nth_game(games, 100, lambda m: m["win"])),
        "target_10": (min(at_target, 10), 10, None),
    }


def update_achievements(games, mastery_levels, target, stored, now_ms):
    """Regner achievements ud og opdaterer stored ({id: unlock_ms}) med nye oplåsninger.
    Returnerer (liste til UI, nye id'er). Når et achievement først er låst op, forbliver
    det låst op - også hvis man fx hæver sit mastery-mål bagefter."""
    progress = achievement_progress(games, mastery_levels, target)
    new, out = [], []
    for aid, cat, name, desc, icon in ACHIEVEMENTS:
        cur, goal, game = progress[aid]
        if cur >= goal and aid not in stored:
            stored[aid] = game["time"] if game else now_ms
            new.append(aid)
        out.append({"id": aid, "category": cat, "name": name, "description": desc, "icon": icon,
                    "progress": cur, "goal": goal, "unlocked": stored.get(aid),
                    "gameId": game["id"] if game and aid in stored else None})
    return out, new
