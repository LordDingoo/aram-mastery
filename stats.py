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
        "avgGold": sum(m.get("gold", 0) or 0 for m in games) / n,
        "avgDur": sum(m["dur"] for m in games) / n,
        "totalDur": sum(m["dur"] for m in games),
        "pentas": sum(m["penta"] for m in games), "quadras": sum(m["quadra"] for m in games),
        "triples": sum(m["triple"] for m in games),
        # Kun Rift-kampe har minions og vision
        **({"avgCs": sum(m["cs"] for m in games) / n, "avgVision": sum(m.get("vision", 0) for m in games) / n}
           if all("cs" in m for m in games) else {}),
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
                   | {k: m[k] for k in ("pos", "cs", "vision") if k in m}
                   for m in sorted(games, key=lambda m: -m["time"])[:5]],
        "champions": len(table),
    }


def teammates(games, mates, min_games=3, recent=25):
    """Folk man har haft på holdet i mindst min_games af de gemte kampe - og mindst én gang
    blandt ens seneste `recent` kampe (ellers skjules de). Tallene tæller alle kampe sammen.
    mates: {gameId: [{puuid, name, tag}]} (se core.LiveSource.sync_mates).
    Navnet er det nyeste, personen havde (Riot ID kan skiftes)."""
    rows = {}
    ordered = chrono(games)
    cutoff = len(ordered) - recent        # kampe med index >= cutoff er de seneste `recent`
    for n, m in enumerate(ordered):
        for p in mates.get(str(m["id"]), []):
            r = rows.setdefault(p["puuid"], {"games": 0, "wins": 0, "champs": {}})
            r.update(name=p.get("name", ""), tag=p.get("tag", ""), last=m["time"], lastIndex=n)
            r["games"] += 1
            r["wins"] += int(bool(m["win"]))
            if p.get("champ"):
                r["champs"][p["champ"]] = r["champs"].get(p["champ"], 0) + 1
    out = []
    for r in rows.values():
        if r["games"] < min_games or r.pop("lastIndex") < cutoff:
            continue
        champs = r.pop("champs")
        # Mest spillede champion med dig (0 hvis kampene er hentet uden champion).
        top = max(reversed(list(champs.items())), key=lambda kv: kv[1], default=(0, 0))
        out.append(dict(r, losses=r["games"] - r["wins"], winrate=r["wins"] / r["games"],
                        topChamp=top[0], topChampGames=top[1]))
    return sorted(out, key=lambda r: (-r["games"], -r["winrate"], -r["last"]))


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
# Achievements med levels: hvert achievement har en række tærskler (fx 1, 5, 10, 25, 50
# pentakills), og man stiger et level for hver tærskel. Level 1-6 hedder Bronze, Sølv,
# Guld, Platin, Diamant og Mester.
#
# Hver "måling" giver (værdi, when), hvor when(t) er den kamp (eller champ select), der
# fik værdien over tærsklen t - så hvert level får den rigtige dato. Mastery-baserede
# målinger har ingen kamp; de får datoen, hvor appen første gang så dem opfyldt.

TIERS = ["Bronze", "Sølv", "Guld", "Platin", "Diamant", "Mester"]


def _cumulative(games, f):
    rows = chrono(games)
    total = sum(f(m) for m in rows)

    def when(t):
        run = 0
        for m in rows:
            run += f(m)
            if run >= t:
                return m
        return None
    return total, when


def _peak(games, f):
    value = max((f(m) for m in games), default=0)
    return value, lambda t: _first_game_where(games, lambda m: f(m) >= t)


def _first_game_where(games, pred):
    for m in chrono(games):
        if pred(m):
            return m
    return None


def _win_streak(games):
    def when(t):
        run = 0
        for m in chrono(games):
            run = run + 1 if m["win"] else 0
            if run >= t:
                return m
        return None
    return streaks(games)["longestWin"], when


def _comeback(games):
    """Længste tabsrække der blev brudt af en sejr."""
    best, run = 0, 0
    for m in chrono(games):
        if m["win"]:
            best = max(best, run)
        run = 0 if m["win"] else run + 1

    def when(t):
        r = 0
        for m in chrono(games):
            if m["win"] and r >= t:
                return m
            r = 0 if m["win"] else r + 1
        return None
    return best, when


def _distinct(games, key):
    rows = [m for m in chrono(games) if key(m) is not None]
    value = len({key(m) for m in rows})

    def when(t):
        seen = set()
        for m in rows:
            seen.add(key(m))
            if len(seen) >= t:
                return m
        return None
    return value, when


def _specialist(games):
    counts = {}
    for m in games:
        counts[m["champ"]] = counts.get(m["champ"], 0) + 1

    def when(t):
        c = {}
        for m in chrono(games):
            c[m["champ"]] = c.get(m["champ"], 0) + 1
            if c[m["champ"]] >= t:
                return m
        return None
    return max(counts.values(), default=0), when


def _per_day(games):
    import time as _t
    day = lambda m: _t.strftime("%Y-%m-%d", _t.localtime(m["time"] / 1000))
    counts = {}
    for m in games:
        counts[day(m)] = counts.get(day(m), 0) + 1

    def when(t):
        c = {}
        for m in chrono(games):
            c[day(m)] = c.get(day(m), 0) + 1
            if c[day(m)] >= t:
                return m
        return None
    return max(counts.values(), default=0), when


def _fastest_win(games):
    """Hurtigste sejr i minutter (lavere er bedre)."""
    wins = [m for m in games if m["win"] and m["dur"]]
    value = min((m["dur"] / 60 for m in wins), default=None)
    return value, lambda t: _first_game_where(wins, lambda m: m["dur"] / 60 <= t)


def _no_death_wins(games):
    return _cumulative(games, lambda m: 1 if m["win"] and m["d"] == 0 else 0)


def _static(value):
    return value, lambda t: None


# id, kategori, navn, ikon, beskrivelse (med {n}), tærskler, måling, valgfrit {"lower": lavere er
# bedre, "live": level følger den nuværende værdi og gemmes ikke}
ACH_DEFS = [
    # ---- Multikills
    ("pentakill", "Multikills", "Pentakill", "penta", "Få {n} pentakills i alt.", [1, 5, 10, 25, 50],
     lambda g, x: _cumulative(g, lambda m: m["penta"])),
    ("quadrakill", "Multikills", "Quadrakill", "burst", "Få {n} quadra kills i alt.", [1, 10, 25, 50, 100],
     lambda g, x: _cumulative(g, lambda m: m["quadra"])),
    ("triplekill", "Multikills", "Triple Kill", "blade", "Få {n} triple kills i alt.", [5, 25, 50, 100, 250, 500],
     lambda g, x: _cumulative(g, lambda m: m["triple"])),
    ("doublekill", "Multikills", "Double Kill", "blade", "Få {n} double kills i alt.", [10, 50, 100, 250, 500, 1000],
     lambda g, x: _cumulative(g, lambda m: m["double"])),

    # ---- Kamp
    ("killer", "Kamp", "First Blood", "blade", "Få {n} kills i alt.", [1, 100, 500, 1000, 2500, 5000],
     lambda g, x: _cumulative(g, lambda m: m["k"])),
    ("kill_frenzy", "Kamp", "Blodrus", "flame", "Få {n} kills i én kamp.", [10, 15, 20, 25, 30, 40],
     lambda g, x: _peak(g, lambda m: m["k"])),
    ("big_kda", "Kamp", "Mesterklasse", "crown", "Få en KDA på {n} i én kamp.", [5, 8, 12, 16, 20, 30],
     lambda g, x: _peak(g, kda)),
    ("deathless", "Kamp", "Udødelig", "phoenix", "Vind {n} kampe uden at dø.", [1, 3, 5, 10, 25],
     lambda g, x: _no_death_wins(g)),
    ("spree", "Kamp", "Uhyre", "flame", "Få en killing spree på {n} i én kamp.", [5, 8, 10, 15, 20],
     lambda g, x: _peak(g, lambda m: m.get("spree", 0))),

    # ---- Skade og overlevelse
    ("damage_dealer", "Skade", "Damage Dealer", "burst", "Lav {n} skade til champions i én kamp.",
     [40000, 60000, 80000, 100000, 125000, 150000], lambda g, x: _peak(g, lambda m: m["dmg"])),
    ("damage_total", "Skade", "Ødelægger", "flame", "Lav {n} skade til champions i alt.",
     [1000000, 5000000, 10000000, 25000000, 50000000], lambda g, x: _cumulative(g, lambda m: m["dmg"])),
    ("gold", "Skade", "Guldfeber", "stars", "Tjen {n} guld i én kamp.", [15000, 20000, 25000, 30000, 35000],
     lambda g, x: _peak(g, lambda m: m["gold"])),

    # ---- Support (heal inkluderer heal på dig selv; heal/skjold på holdkammerater giver
    # klienten ikke, så det er ikke med)
    ("healer", "Support", "Livgiver", "gem", "Heal {n} i én kamp (inkl. dig selv).", [15000, 25000, 40000, 60000, 80000],
     lambda g, x: _peak(g, lambda m: m["heal"])),
    ("heal_total", "Support", "Helbreder", "gem", "Heal {n} i alt.", [100000, 500000, 1000000, 2500000, 5000000],
     lambda g, x: _cumulative(g, lambda m: m["heal"])),
    ("whole_team", "Support", "Hele holdet", "laurel", "Heal 5 eller flere spillere i {n} kampe.", [1, 10, 25, 50, 100],
     lambda g, x: _cumulative(g, lambda m: 1 if m.get("healed", 0) >= 5 else 0)),
    ("assists", "Support", "Holdspiller", "laurel", "Få {n} assists i alt.", [100, 500, 1000, 2500, 5000, 10000],
     lambda g, x: _cumulative(g, lambda m: m["a"])),
    ("assist_frenzy", "Support", "Altid med", "cards", "Få {n} assists i én kamp.", [20, 30, 40, 50, 60],
     lambda g, x: _peak(g, lambda m: m["a"])),
    ("cc_game", "Support", "Kontrolfreak", "target", "Få en CC-score på {n} i én kamp.", [40, 80, 120, 160, 200, 250],
     lambda g, x: _peak(g, lambda m: m.get("cc", 0))),
    ("cc_total", "Support", "Fangevogter", "target", "Få en CC-score på {n} i alt.", [500, 2500, 5000, 10000, 25000],
     lambda g, x: _cumulative(g, lambda m: m.get("cc", 0))),

    # ---- Tank
    ("tank", "Tank", "Kødskjold", "target", "Tag {n} skade i én kamp.", [40000, 60000, 80000, 100000, 125000],
     lambda g, x: _peak(g, lambda m: m["taken"])),
    ("taken_total", "Tank", "Stålvæg", "bridge", "Tag {n} skade i alt.", [500000, 2500000, 5000000, 10000000, 25000000],
     lambda g, x: _cumulative(g, lambda m: m["taken"])),
    ("mitigated", "Tank", "Uigennemtrængelig", "phoenix", "Afbød {n} skade i én kamp.", [50000, 75000, 100000, 150000, 200000],
     lambda g, x: _peak(g, lambda m: m.get("mit", 0))),
    ("mitigated_total", "Tank", "Bolværk", "bridge2", "Afbød {n} skade i alt.", [500000, 2500000, 5000000, 10000000, 25000000],
     lambda g, x: _cumulative(g, lambda m: m.get("mit", 0))),
    ("frontline_win", "Tank", "Frontlinjen", "crown", "Vind {n} kampe, hvor du tog over 60.000 skade.", [1, 10, 25, 50, 100],
     lambda g, x: _cumulative(g, lambda m: 1 if m["win"] and m["taken"] >= 60000 else 0)),

    # ---- Sejre
    ("unstoppable", "Sejre", "Unstoppable", "flame", "Vind {n} kampe i træk.", [3, 5, 7, 10, 15, 20],
     lambda g, x: _win_streak(g)),
    ("comeback", "Sejre", "Comeback", "phoenix", "Vind lige efter {n} tab i træk.", [3, 5, 7, 10, 15],
     lambda g, x: _comeback(g)),
    ("wins", "Sejre", "Sejrherre", "laurel2", "Vind {n} ARAM-kampe.", [10, 50, 100, 250, 500, 1000],
     lambda g, x: _cumulative(g, lambda m: 1 if m["win"] else 0)),
    ("speedrun", "Sejre", "Lynkrig", "burst", "Vind en kamp på under {n} minutter.", [20, 18, 16, 14, 12],
     lambda g, x: _fastest_win(g), {"lower": True}),

    # ---- Champions
    ("jack", "Champions", "Jack of All Trades", "cards", "Spil {n} forskellige champions i ARAM.",
     [10, 25, 50, 100, 150], lambda g, x: _distinct(g, lambda m: m["champ"])),
    ("specialist", "Champions", "Specialist", "target", "Spil {n} ARAM-kampe med én champion.",
     [10, 25, 50, 100, 250, 500], lambda g, x: _specialist(g)),
    ("collector", "Champions", "Collector", "gem", "Nå mastery level 10 på {n} champions.",
     [1, 5, 10, 25, 50, 100], lambda g, x: _static(sum(1 for lv, _ in x["mastery"].values() if lv >= 10))),
    # "live": følger dit nuværende mastery-mål. Målet kan ændres frit, så levels gemmes ikke
    # permanent (ellers kunne man sætte målet til 1 og låse alt op for altid).
    ("target", "Champions", "Champion Master", "crown", "Nå dit mastery-mål med {n} champions.",
     [1, 10, 25, 50, 100, 150], lambda g, x: _static(sum(1 for lv, _ in x["mastery"].values() if lv >= x["target"])),
     {"live": True}),
    ("mastery_points", "Champions", "Hengiven", "stars", "Saml {n} mastery-point i alt.",
     [250000, 1000000, 2500000, 5000000, 10000000], lambda g, x: _static(sum(p for _, p in x["mastery"].values()))),
    ("skins", "Champions", "Fashionista", "gem", "Spil med {n} forskellige skins.", [5, 10, 25, 50, 100],
     lambda g, x: _distinct(g, lambda m: m.get("skin"))),

    # ---- Progression
    ("games", "Progression", "Veteran", "bridge", "Spil {n} ARAM-kampe.", [10, 100, 250, 500, 1000, 2500],
     lambda g, x: _cumulative(g, lambda m: 1)),
    ("hours", "Progression", "Tidsrøver", "bridge2", "Spil {n} timer ARAM.", [10, 25, 50, 100, 250, 500],
     lambda g, x: _cumulative(g, lambda m: m["dur"] / 3600)),
    ("mayhem", "Progression", "Kaos-elsker", "flame", "Spil {n} kampe ARAM: Mayhem.", [10, 50, 100, 250, 500],
     lambda g, x: _cumulative(g, lambda m: 1 if m["mode"] == "KIWI" else 0)),
    ("classic", "Progression", "Klassiker", "bridge3", "Spil {n} kampe klassisk ARAM.", [10, 50, 100, 250, 500],
     lambda g, x: _cumulative(g, lambda m: 1 if m["mode"] == "ARAM" else 0)),
    ("marathon", "Progression", "Maraton", "bridge2", "Spil en kamp på over {n} minutter.", [25, 30, 35, 40, 45],
     lambda g, x: _peak(g, lambda m: m["dur"] / 60)),
    ("daily", "Progression", "Dagens dosis", "stars", "Spil {n} ARAM-kampe på én dag.", [5, 10, 15, 20, 30],
     lambda g, x: _per_day(g)),

    # ---- Champ select (kun data appen selv har registreret)
    ("bench", "Champ select", "Bænkens herre", "laurel", "Tag {n} champions fra bænken.", [5, 25, 50, 100, 250],
     lambda g, x: _cumulative(x["selects"], lambda r: len(r.get("fromBench", [])))),
]

# ---- Summoner's Rift: de samme målinger, hvor de giver mening, med tærskler der passer til Rift
# (færre kills og mindre skade end i ARAM) - og egne om minions, vision, objectives og roller.

def _rift_defs():
    base = {d[0]: d for d in ACH_DEFS}

    def like(aid, tiers=None, desc=None, name=None):
        d = list(base[aid])
        d[5], d[4], d[2] = tiers or d[5], desc or d[4], name or d[2]
        return tuple(d)

    def role(aid, name, icon, pos, desc):
        return (aid, "Roller", name, icon, desc, [1, 10, 25, 50, 100, 250],
                lambda g, x: _cumulative(g, lambda m: 1 if m["win"] and m.get("pos") == pos else 0))

    per_min = lambda m: round(m.get("cs", 0) / (m["dur"] / 60), 1) if m["dur"] else 0
    return [
        like("pentakill", [1, 2, 5, 10, 25]), like("quadrakill", [1, 5, 10, 25, 50]), like("triplekill", [1, 10, 25, 50, 100, 250]),
        like("doublekill", [5, 25, 50, 100, 250, 500]),
        like("killer"), like("kill_frenzy", [5, 10, 15, 20, 25, 30]), like("big_kda"), like("deathless"), like("spree", [3, 5, 8, 10, 15]),
        like("damage_dealer", [20000, 30000, 40000, 50000, 70000]), like("damage_total", [250000, 1000000, 2500000, 5000000, 10000000]),
        like("gold", [10000, 13000, 16000, 19000, 22000]),
        ("cs_game", "Farm", "Høstkarl", "blade", "Tag {n} minions i én kamp.", [100, 150, 200, 250, 300, 400],
         lambda g, x: _peak(g, lambda m: m.get("cs", 0))),
        ("cs_min", "Farm", "Farm-maskine", "gem", "Tag {n} minions i minuttet i en kamp.", [5, 6, 7, 8, 9, 10],
         lambda g, x: _peak(g, per_min)),
        ("cs_total", "Farm", "Høst", "stars", "Tag {n} minions i alt.", [1000, 5000, 10000, 25000, 50000],
         lambda g, x: _cumulative(g, lambda m: m.get("cs", 0))),
        ("vision_game", "Vision", "Altseende", "target", "Få en vision score på {n} i én kamp.", [20, 35, 50, 75, 100],
         lambda g, x: _peak(g, lambda m: m.get("vision", 0))),
        ("vision_total", "Vision", "Fyrtårnet", "stars", "Få en vision score på {n} i alt.", [250, 1000, 2500, 5000, 10000],
         lambda g, x: _cumulative(g, lambda m: m.get("vision", 0))),
        ("objectives", "Objectives", "Dragedræber", "flame", "Lav {n} skade på objectives i én kamp.", [10000, 20000, 30000, 45000, 60000],
         lambda g, x: _peak(g, lambda m: m.get("obj", 0))),
        ("turrets", "Objectives", "Rambukken", "burst", "Lav {n} skade på tårne i én kamp.", [3000, 6000, 10000, 15000, 20000],
         lambda g, x: _peak(g, lambda m: m.get("turret", 0))),
        like("assists"), like("assist_frenzy", [10, 15, 20, 25, 30]), like("cc_game", [20, 35, 50, 75, 100]),
        like("tank", [25000, 35000, 45000, 60000, 80000]), like("mitigated", [20000, 35000, 50000, 75000, 100000]),
        role("role_top", "Øens konge", "crown", "TOP", "Vind {n} kampe i top."),
        role("role_jungle", "Junglens herre", "phoenix", "JUNGLE", "Vind {n} kampe i junglen."),
        role("role_mid", "Midtpunktet", "penta", "MIDDLE", "Vind {n} kampe i mid."),
        role("role_bot", "Carryen", "blade", "BOTTOM", "Vind {n} kampe i bot."),
        role("role_support", "Skytsenglen", "laurel", "UTILITY", "Vind {n} kampe som support."),
        ("flexible", "Roller", "Vikaren", "cards", "Vind kampe i {n} forskellige roller.", [1, 2, 3, 4, 5],
         lambda g, x: _distinct([m for m in g if m["win"]], lambda m: m.get("pos"))),
        like("unstoppable"), like("comeback"), like("wins", desc="Vind {n} kampe på Summoner's Rift."),
        ("ranked", "Sejre", "Klatreren", "bridge3", "Vind {n} ranked-kampe.", [1, 10, 25, 50, 100, 250],
         lambda g, x: _cumulative(g, lambda m: 1 if m["win"] and m["mode"] in ("SOLO", "FLEX") else 0)),
        like("speedrun", [25, 22, 20, 18, 16]),
        like("jack", [5, 15, 30, 60, 100], "Spil {n} forskellige champions på Summoner's Rift."),
        like("specialist", desc="Spil {n} kampe med én champion."), like("skins"),
        like("games", desc="Spil {n} kampe på Summoner's Rift."), like("hours", desc="Spil {n} timer på Summoner's Rift."),
        like("marathon", [30, 35, 40, 45, 50]), like("daily", [3, 5, 8, 10, 15], "Spil {n} kampe på én dag."),
    ]


RIFT_DEFS = _rift_defs()


# Gamle (1.x/2.0.0) achievement-id'er -> (nyt id, level), så tidligere oplåsninger bevares
LEGACY = {"first_blood": ("killer", 1), "pentakill": ("pentakill", 1), "unstoppable": ("unstoppable", 4),
          "comeback": ("comeback", 2), "damage_dealer": ("damage_dealer", 4), "jack": ("jack", 2),
          "collector": ("collector", 4), "specialist": ("specialist", 4),
          "games_100": ("games", 2), "games_500": ("games", 4), "games_1000": ("games", 5),
          "wins_50": ("wins", 2), "wins_100": ("wins", 3)}   # champion_master/target_10 følger nu målet live


def migrate_legacy(unlocked):
    """{gammelt_id: ms} -> {nyt_id: {level: ms}}."""
    levels = {}
    for old, ms in unlocked.items():
        if old in LEGACY:
            new, lvl = LEGACY[old]
            cur = levels.setdefault(new, {})
            cur[str(lvl)] = min(ms, cur.get(str(lvl), ms))
    return levels


def update_achievements(games, mastery, target, selects, stored, now_ms, defs=None):
    """Regner alle achievements ud og opdaterer stored ({id: {level: ms}}).
    mastery: {champ: (level, point)}; selects: liste af champ select-registreringer (med "time").
    Returnerer (liste til UI, nye [(id, level)]). Et opnået level forsvinder aldrig igen -
    undtagen "live"-achievements, der følger en værdi brugeren selv kan ændre (mastery-målet)."""
    extra = {"mastery": mastery, "target": target, "selects": selects}
    out, new = [], []
    for d in defs or ACH_DEFS:
        aid, cat, name, icon, desc, tiers, measure = d[:7]
        opts = d[7] if len(d) > 7 else {}
        lower, live = opts.get("lower", False), opts.get("live", False)
        value, when = measure(games, extra)
        reached = (lambda t: value is not None and value <= t) if lower else (lambda t: value >= t)
        if live:
            stored.pop(aid, None)                 # ryd evt. gamle permanente levels
            level = sum(1 for t in tiers if reached(t))
            nxt = tiers[level] if level < len(tiers) else None
            out.append({"id": aid, "category": cat, "name": name, "icon": icon, "level": level,
                        "maxLevel": len(tiers), "tiers": tiers, "lower": False, "live": True, "value": value,
                        "next": nxt, "description": _describe(desc, nxt if nxt is not None else tiers[-1]),
                        "dates": {}, "gameId": None})
            continue
        levels = stored.setdefault(aid, {})
        top_game = None
        for i, t in enumerate(tiers, 1):
            if reached(t):
                hit = when(t)
                if hit:
                    top_game = hit
                if str(i) not in levels:
                    levels[str(i)] = int(hit["time"]) if hit and hit.get("time") else now_ms
                    new.append((aid, i))
        level = max((int(k) for k in levels), default=0)
        level = min(level, len(tiers))
        nxt = tiers[level] if level < len(tiers) else None
        out.append({
            "id": aid, "category": cat, "name": name, "icon": icon,
            "level": level, "maxLevel": len(tiers), "tiers": tiers, "lower": bool(lower),
            "value": value, "next": nxt, "description": _describe(desc, nxt if nxt is not None else tiers[-1]),
            "dates": {k: v for k, v in sorted(levels.items(), key=lambda kv: int(kv[0]))},
            "gameId": top_game.get("id") if isinstance(top_game, dict) and "champ" in top_game else None,
        })
    return out, new


SINGULAR = {"kampe": "kamp", "champions": "champion", "pentakills": "pentakill", "quadra kills": "quadra kill",
            "triple kills": "triple kill", "double kills": "double kill", "kills": "kill", "assists": "assist",
            "rerolls": "reroll", "forskellige roller": "rolle", "skins": "skin", "timer": "time", "minutter": "minut"}


def _describe(desc, n):
    """Indsætter tallet i beskrivelsen - i ental, når det er 1 ("Vind 1 kamp")."""
    if n == 1:
        for plural, single in SINGULAR.items():
            desc = desc.replace("{n} " + plural, "{n} " + single)
    return desc.replace("{n}", _fmt_n(n))


def _fmt_n(n):
    if isinstance(n, float) and not n.is_integer():
        return str(n)
    n = int(n)
    if n >= 1000000:
        v = n / 1000000
        return f"{v:g} mio.".replace(".", ",", 1) if not v.is_integer() else f"{v:g} mio."
    return f"{n:,}".replace(",", ".")
