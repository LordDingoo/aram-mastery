"""ARAM Mastery.

Viser champions i din ARAM champ select og hvilket mastery-level du har på hver af dem,
statistik og match history pr. champion, og kan lave tilfældige builds.

Brugerfladen er HTML/CSS/JS (mappen web/) i et pywebview-vindue. En lille lokal server
(kun 127.0.0.1) giver siden data og billeder fra League-klienten via core.py.

Start:  python aram_mastery.py                  (rigtig klient)
        python aram_mastery.py --demo           (falske data: champ select)
        python aram_mastery.py --demo --lobby   (falske data: oversigt)
        python aram_mastery.py --demo --ingame  (falske data: i kamp)
"""

import ctypes
import json
import os
import re
import secrets
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer



def unblock_app_files():
    """Fjerner Windows' "hentet fra internettet"-markering (Zone.Identifier) fra appens egne
    filer. Udpakkes zip-filen fra en download, får alle filer markeringen, og så nægter .NET
    at indlæse pythonnets Python.Runtime.dll - vinduet kan ikke åbne. Skal ske før webview
    indlæser .NET. Kun når appen kører som bygget exe."""
    if not getattr(sys, "frozen", False):
        return
    roots = {os.path.dirname(sys.executable), getattr(sys, "_MEIPASS", "")}
    for root in filter(None, roots):
        for base, _, files in os.walk(root):
            for f in files:
                try:
                    os.remove(os.path.join(base, f) + ":Zone.Identifier")
                except OSError:
                    pass          # ingen markering, eller ikke tilladt - exe.config er reserven


unblock_app_files()

import webview  # noqa: E402  (skal importeres efter unblock_app_files)

import core
import stats
import updater

WEB_DIR = os.path.join(getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__))), "web")
CONTENT_TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
                 ".js": "application/javascript; charset=utf-8", ".woff2": "font/woff2",
                 ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml"}


class Backend:
    """Poller klienten i en baggrundstråd og holder den seneste tilstand klar til siden."""

    def __init__(self, source):
        self.source = source
        self.window = None
        self.token = secrets.token_urlsafe(16)
        self.settings = core.load_settings()
        try:
            core.TARGET_LEVEL = max(core.MIN_TARGET, min(core.MAX_TARGET,
                                                         int(self.settings["target_level"])))
        except (KeyError, TypeError, ValueError):
            pass
        source.build_enabled = bool(self.settings.get("build_enabled", False))
        if self.settings.get("build_mode") in ("champ", "random"):
            source.build_mode = self.settings["build_mode"]
        self.state = {"status": "Starter...", "connected": False}
        self.achievements = []        # seneste beregning (til siden)
        self.toasts = []              # nyligt oplåste achievements (notifikation)
        self.celebrations = []        # mastery-stigninger der skal fejres
        self.postgame = None          # den kamp der lige er slut (til "efter kampen")
        self.last_phase = None
        self.ach_key = None
        self.updater = updater.Updater(core.VERSION)
        if not isinstance(source, core.DemoSource):
            self.updater.check_async()
        threading.Thread(target=self.worker, daemon=True).start()

    def worker(self):
        while True:
            try:
                st = self.source.poll()
                self.track_phase(st.get("phase"))
                self.check_mastery_ups()
                self.check_achievements()
                self.state = self.public_state(st)
            except Exception as e:
                self.state = {"status": f"Fejl: {e}", "connected": False}
            time.sleep(core.POLL_SECONDS)

    # ---- kampe og statistik

    def all_matches(self):
        """Alle gemte ARAM-kampe med skin (hvis appen så det), nyeste først."""
        try:
            skins = self.source.load_skins()
        except Exception:
            skins = {}
        games = [dict(m, skin=skins.get(str(m["id"]))) for m in getattr(self.source, "matches", {}).values()]
        return sorted(games, key=lambda m: -m["time"])

    def mastery_levels(self):
        return {cid: self.source.info(cid)[1] for cid in self.source.champs}

    def dashboard(self):
        games = self.all_matches()
        out = stats.dashboard(games)
        levels = self.mastery_levels()
        done = sum(1 for lv in levels.values() if lv >= core.TARGET_LEVEL)
        out["mastery"] = {"done": done, "total": len(levels), "target": core.TARGET_LEVEL}
        try:
            out["rerolls"] = stats.reroll_stats(self.source.champ_selects())
        except Exception:
            out["rerolls"] = None
        out["firstGame"] = min((m["time"] for m in games), default=None)
        try:
            mates = self.source.load_mates()
            out["mates"] = stats.teammates(games, mates)
            failed = getattr(self.source, "mates_failed", set())
            out["matesPending"] = sum(1 for m in games if str(m["id"]) not in mates and str(m["id"]) not in failed)
        except Exception:
            out["mates"], out["matesPending"] = [], 0
        return out

    # ---- achievements

    def ach_path(self):
        puuid = getattr(self.source, "puuid", None)
        if isinstance(self.source, core.DemoSource) or not puuid:
            return None        # demo-data gemmes ikke
        return os.path.join(core.DATA_DIR, f"achievements_{puuid}.json")

    def check_achievements(self):
        """Regner achievements ud igen, når kampe, mastery eller mål har ændret sig."""
        if not self.source.champs:
            return
        mastery = {cid: self.source.info(cid)[1:3] for cid in self.source.champs}   # (level, point)
        try:
            selects = sorted(self.source.champ_selects().values(), key=lambda r: r.get("time", 0))
        except Exception:
            selects = []
        key = (getattr(self.source, "matches_rev", 0), core.TARGET_LEVEL, len(selects),
               tuple(sorted(mastery.items())))
        if key == self.ach_key:
            return
        self.ach_key = key
        path = self.ach_path()
        saved = core.load_json(path) if path else getattr(self, "demo_ach", {})
        # Format 2 (levels). Fra det gamle format flyttes oplåsningerne over, og de nye
        # levels låses op i stilhed, så man ikke får en bunke notifikationer på én gang.
        silent = saved.get("format") != 2
        levels = {k: dict(v) for k, v in saved.get("levels", {}).items()}
        if silent and saved.get("unlocked"):
            for aid, lv in stats.migrate_legacy(saved["unlocked"]).items():
                levels.setdefault(aid, {}).update(lv)
        seen_before = set(levels)                # achievements appen har regnet på før
        self.achievements, new = stats.update_achievements(
            self.all_matches(), mastery, core.TARGET_LEVEL, selects, levels, int(time.time() * 1000))
        # Helt nye achievements (fx efter en opdatering) låses op i stilhed første gang, så
        # man ikke får en notifikation for alt det, man allerede har nået.
        new = [(aid, lvl) for aid, lvl in new if aid in seen_before]
        data = {"format": 2, "levels": levels}
        if path:
            if data != saved:
                core.save_json(path, data)
        else:
            self.demo_ach = data
        if new and not silent:
            by_id = {a["id"]: a for a in self.achievements}
            top = {}
            for aid, lvl in new:                  # flere levels på én gang: vis kun det højeste
                top[aid] = max(lvl, top.get(aid, 0))
            for aid, lvl in top.items():
                a = by_id[aid]
                self.toasts.append({"id": f"{aid}-{lvl}", "name": a["name"], "icon": a["icon"], "level": lvl,
                                    "tier": stats.TIERS[min(lvl, len(stats.TIERS)) - 1],
                                    "ts": int(time.time() * 1000)})
            self.toasts = self.toasts[-8:]
            self.flash()
            if self.postgame and time.time() * 1000 - self.postgame["ended"] < 15 * 60 * 1000:
                for aid, lvl in top.items():
                    a = by_id[aid]
                    self.postgame["achievements"].append({"id": aid, "name": a["name"], "icon": a["icon"], "level": lvl,
                                                          "tier": stats.TIERS[min(lvl, len(stats.TIERS)) - 1]})

    # ---- efter kampen

    def track_phase(self, phase):
        prev, self.last_phase = self.last_phase, phase
        src = self.source
        if phase == "ChampSelect":
            self.postgame = None
        demo_post = isinstance(src, core.DemoSource) and phase == "EndOfGame" and not self.postgame
        if demo_post or (prev in core.IN_GAME and phase and phase not in core.IN_GAME and phase != "ChampSelect"):
            gid = getattr(src, "current_game_id", None)
            if gid:
                self.postgame = {"gameId": gid, "champ": getattr(src, "current_champ", None),
                                 "skin": getattr(src, "current_skin", None), "ended": int(time.time() * 1000),
                                 "achievements": []}
                src.fast_sync_until = time.time() + 600   # hent kampen hurtigt fra match history

    def postgame_details(self):
        pg = self.postgame
        if not pg:
            return {"postgame": None}
        games = self.all_matches()
        m = next((g for g in games if g["id"] == pg["gameId"]), None)
        out = {"postgame": pg, "match": m, "modes": core.MODE_NAMES}
        if not m:
            return out                       # kampen er ikke i match history endnu
        before = [g for g in games if g["id"] != m["id"] and g["time"] < m["time"]]
        same = [g for g in before if g["champ"] == m["champ"]]
        out["average"] = stats.summary(same) if same else None
        out["averageAll"] = stats.summary(before) if before else None
        # Rekorder slået (både med championen og samlet)
        broken = []
        checks = [("kills", "flest kills", lambda g: g["k"]), ("assists", "flest assists", lambda g: g["a"]),
                  ("dmg", "mest skade", lambda g: g["dmg"]), ("kda", "bedste KDA", stats.kda)]
        for key, label, f in checks:
            if before and f(m) > max(f(g) for g in before):
                broken.append({"key": key, "label": label, "scope": "samlet", "value": f(m),
                               "old": max(f(g) for g in before)})
            elif same and f(m) > max(f(g) for g in same):
                broken.append({"key": key, "label": label, "scope": "champion", "value": f(m),
                               "old": max(f(g) for g in same)})
        out["records"] = broken
        mu = getattr(self.source, "last_mastery_update", None)
        if isinstance(self.source, core.DemoSource):
            c = self.source.info(m["champ"])
            mu = {"gameId": m["id"], "champ": m["champ"], "gained": 1840, "before": c[2] - 1840,
                  "levelBefore": c[1], "level": c[1], "until": c[4] or 3200, "grade": "A-"}
        out["mastery"] = mu if mu and mu.get("gameId") == m["id"] else None
        try:
            out["full"] = self.source.game_detail(m["id"])
        except Exception:
            out["full"] = None
        return out

    # ---- mastery-fejring
    #
    # Sidst sete mastery-level pr. champion gemmes i mastery_seen_<puuid>.json. Er en
    # champion steget siden (også mens appen var lukket), fejres det. Første gang appen
    # ser en konto, gemmes levels bare uden fejring.

    def check_mastery_ups(self):
        src = self.source
        if not src.champs or not getattr(src, "mastery", None):
            return
        puuid = getattr(src, "puuid", None)
        demo = isinstance(src, core.DemoSource)
        if not demo and not puuid:
            return
        path = None if demo else os.path.join(core.DATA_DIR, f"mastery_seen_{puuid}.json")
        seen = getattr(self, "demo_seen", None) if demo else core.load_json(path)
        current = {str(cid): m.get("championLevel", 0) for cid, m in src.mastery.items()}
        if seen:
            # En champion man aldrig har spillet står slet ikke på klientens mastery-liste, og
            # dermed heller ikke i "seen" - den tæller som level 0, så 0 -> 1 også fejres.
            ups = [(int(c), seen.get(c, 0), lv) for c, lv in current.items() if lv > seen.get(c, 0)]
            for cid, before, after in ups:
                self.celebrations.append({
                    "id": f"{cid}-{after}-{int(time.time())}", "champ": cid, "from": before, "level": after,
                    "target": core.TARGET_LEVEL, "reachedTarget": before < core.TARGET_LEVEL <= after,
                    "skin": self.favorites().get(cid, 0), "ts": int(time.time() * 1000)})
            if ups:
                self.celebrations = self.celebrations[-5:]
                self.flash()
        if current != seen:
            merged = dict(seen or {}, **current)
            if demo:
                self.demo_seen = merged
            else:
                core.save_json(path, merged)

    def flash(self):
        """Få appen til at blinke i proceslinjen, hvis den ikke er i forgrunden."""
        try:
            hwnd = self.window.native.Handle.ToInt64()

            class FLASHWINFO(ctypes.Structure):
                _fields_ = [("cbSize", ctypes.c_uint), ("hwnd", ctypes.c_void_p), ("dwFlags", ctypes.c_uint),
                            ("uCount", ctypes.c_uint), ("dwTimeout", ctypes.c_uint)]
            # FLASHW_ALL (3) | FLASHW_TIMERNOFG (12): blink til vinduet kommer i forgrunden
            info = FLASHWINFO(ctypes.sizeof(FLASHWINFO), hwnd, 3 | 12, 0, 0)
            ctypes.windll.user32.FlashWindowEx(ctypes.byref(info))
        except Exception:
            pass

    # ---- champ select: team-analyse og anbefalinger

    def champ_select_analysis(self, st):
        sections = dict(st.get("sections", []))
        mine = sections.get("Din champion", []) + []
        options = sections.get("Vælg mellem", [])
        bench = sections.get("Bænken", [])
        team = sections.get("Holdkammerater (kan byttes)", [])
        my_champ = (mine or options[:1] or [None])[0]
        current = getattr(self.source, "cs", None)
        if current and current["rec"].get("final"):
            my_champ = current["rec"]["final"]
        team_ids = [c for c in [my_champ] + team if c]
        return {"team": team_analysis([self.source.champ_class(c) for c in team_ids]),
                "candidates": self.recommendations(list(dict.fromkeys(options + mine + bench + team)),
                                                   given=set(options + mine))}

    def recommendations(self, cands, given=()):
        """Personlige tal for de champions i champ select, og små anbefalingsmærker.

        Mærkerne gives kun til champions, man faktisk kan ende med: dem man har fået
        (eller kan vælge imellem), og bænk/holdkammerater, man selv ejer - man kan ikke
        tage eller bytte til en champion, man ikke ejer."""
        table = stats.champ_table(self.all_matches())
        target = core.TARGET_LEVEL
        out = {}
        for cid in cands:
            name, level, points, owned, until = self.source.info(cid)
            s = table.get(cid, {"games": 0})
            out[cid] = {"games": s["games"], "winrate": s.get("winrate"), "kda": s.get("kda"),
                        "avgDmg": s.get("avgDmg"), "level": level, "owned": owned,
                        "eligible": cid in given or owned,
                        "toTarget": max(0, target - level),
                        # point til næste mastery-level (klientens eget tal) og hvor langt man er
                        "pointsLeft": max(until, 0), "progress": round(self.source.level_progress(cid), 3),
                        "marks": self.source.mastery.get(cid, {}).get("markRequiredForNextLevel", 0),
                        "badges": []}

        pool = [c for c in out if out[c]["eligible"]]

        def give(badge, cands, key):
            if cands:
                out[max(cands, key=key)]["badges"].append(badge)

        # Tættest på næste mastery-level: færrest point tilbage. Level 0 tæller ikke (én kamp
        # giver level 1). Ved lige mange vinder den, du vinder mest med (sejre giver flere point).
        give("Mastery Priority", [c for c in pool if out[c]["level"] >= 1],
             lambda c: (-out[c]["pointsLeft"], shrunk_winrate(out[c])))
        give("Best Win Rate", [c for c in pool if out[c]["games"] >= 3],
             lambda c: (out[c]["winrate"], out[c]["games"]))
        give("Most Played", [c for c in pool if out[c]["games"] >= 1], lambda c: out[c]["games"])
        return out

    def champ_details_extended(self, cid):
        base = self.champ_details(cid)
        games = base["matches"]
        all_games = self.all_matches()
        base["summary"] = stats.summary(games)
        base["records"] = stats.records(games)
        if games:
            base["records"]["longestRun"] = stats.longest_run_with(all_games, cid)
        base["streak"] = stats.streaks(games)
        base["series"] = stats.series(games)
        try:
            sel = self.source.champ_selects().values()
            base["rerolledAway"] = sum(r.get("rerolledAway", []).count(cid) for r in sel)
            base["tracked"] = len(sel)
        except Exception:
            base["rerolledAway"], base["tracked"] = None, 0
        return base

    def match_detail(self, game_id):
        stored = next((m for m in self.all_matches() if m["id"] == game_id), None)
        try:
            full = self.source.game_detail(game_id)
        except Exception:
            full = None
        sel = None
        try:
            sel = self.source.champ_selects().get(str(game_id))
        except Exception:
            pass
        return {"match": stored, "full": full, "champSelect": sel, "modes": core.MODE_NAMES}

    def public_state(self, st):
        ids = list(dict.fromkeys(all_ids(st)))
        champs = {}
        for cid in ids:
            name, level, points, owned, until = self.source.info(cid)
            champs[cid] = {"id": cid, "name": name, "level": level, "points": points,
                           "owned": owned, "until": until, "progress": round(self.source.level_progress(cid), 3),
                           # Riots nye system: mange levels kræver også mastery-mærker (S- eller bedre)
                           "marks": self.source.mastery.get(cid, {}).get("markRequiredForNextLevel", 0)}
        return {
            "status": st.get("status", ""),
            "connected": "overview" in st,
            "champs": champs,
            "overview": st.get("overview", []),
            "sections": st.get("sections", []),
            "build": st.get("build"),
            "target": core.TARGET_LEVEL,
            "matchesRev": getattr(self.source, "matches_rev", 0),
            "matesRev": getattr(self.source, "mates_rev", 0),
            "ambient": self.ambient(),
            "favorites": self.favorites(),
            "champSelect": self.champ_select_analysis(st) if st.get("sections") else None,
            "toasts": self.toasts,
            "celebrations": self.celebrations,
            "phase": st.get("phase"),
            "currentSkin": getattr(self.source, "current_skin", None),
            "live": st.get("live"),
            "postgame": dict(self.postgame, ready=any(m["id"] == self.postgame["gameId"]
                                                       for m in getattr(self.source, "matches", {}).values()))
                        if self.postgame else None,
            # [opnåede levels, levels i alt]
            "achievementCount": [sum(a["level"] for a in self.achievements),
                                 sum(a["maxLevel"] for a in self.achievements)],
            "settings": self.public_settings(),
            "version": core.VERSION,
            "update": self.updater.public(),
            "dataDir": core.DATA_DIR,
        }

    def public_settings(self):
        return {"buildEnabled": self.source.build_enabled, "buildMode": self.source.build_mode,
                "onTop": self.settings.get("ontop", True), "language": self.settings.get("language", "da")}

    def ambient(self):
        """Baggrunden: den champion du har spillet mest, i dit yndlings-skin."""
        counts = {}
        for m in getattr(self.source, "matches", {}).values():
            counts[m["champ"]] = counts.get(m["champ"], 0) + 1
        if not counts:
            return None
        champ = max(counts, key=counts.get)
        try:
            skin = self.source.display_skin(champ)[0]
        except Exception:
            skin = None
        return {"champ": champ, "skin": skin or 0}

    def favorites(self):
        """{champion: mest brugte skin} for de champions hvor appen har set dit skin."""
        try:
            skins = self.source.load_skins()
        except Exception:
            return {}
        counts = {}
        for m in getattr(self.source, "matches", {}).values():
            skin = skins.get(str(m["id"]))
            if skin:
                key = (m["champ"], skin)
                counts[key] = counts.get(key, 0) + 1
        # Først dit nyeste ejede skin, derefter overskrevet af det mest brugte hvor appen
        # kender det (sorteret stigende, så det mest brugte vinder).
        try:
            best = dict(self.source.owned_skins())
        except Exception:
            best = {}
        for (champ, skin), n in sorted(counts.items(), key=lambda kv: kv[1]):
            best[champ] = skin
        return best

    def champ_details(self, cid):
        games = self.source.champ_matches(cid)
        names = {}
        for m in games:
            if m.get("skin") and m["skin"] not in names:
                try:
                    names[m["skin"]] = self.source.skin_info(cid, m["skin"])[1]
                except Exception:
                    names[m["skin"]] = ""
            m["skinName"] = names.get(m.get("skin"), "")
        try:
            fav, learned = self.source.display_skin(cid)
        except Exception:
            fav, learned = None, False
        fav_name = ""
        if fav:
            try:
                fav_name = self.source.skin_info(cid, fav)[1]
            except Exception:
                pass
        return {"matches": games, "favorite": fav or 0, "favoriteName": fav_name,
                "favoriteLearned": learned, "modes": core.MODE_NAMES}

    def quit_for_update(self):
        """Lukker appen, så installeren kan lægge den nye version ind. Lukker vinduet pænt;
        hænger noget, afsluttes processen alligevel efter et par sekunder."""
        threading.Timer(3, lambda: os._exit(0)).start()
        try:
            self.window.destroy()
        except Exception:
            os._exit(0)

    def apply_settings(self, data):
        if "target_level" in data:
            core.TARGET_LEVEL = max(core.MIN_TARGET, min(core.MAX_TARGET, int(data["target_level"])))
            self.settings["target_level"] = core.TARGET_LEVEL
        if "build_enabled" in data:
            self.source.build_enabled = bool(data["build_enabled"])
            self.settings["build_enabled"] = self.source.build_enabled
        if data.get("build_mode") in ("champ", "random"):
            self.source.build_mode = data["build_mode"]
            self.settings["build_mode"] = self.source.build_mode
        if data.get("language") in ("da", "en"):
            self.settings["language"] = data["language"]
        if "ontop" in data:
            self.settings["ontop"] = bool(data["ontop"])
            if self.window:
                self.window.on_top = self.settings["ontop"]
        core.save_settings(self.settings)
        # Siden skal kunne se ændringen med det samme, ikke først ved næste poll.
        self.state = dict(self.state, target=core.TARGET_LEVEL, settings=self.public_settings())


def shrunk_winrate(o):
    """Winrate trukket mod 50 % ved få kampe, så 1 sejr i 1 kamp ikke tæller som 100 %."""
    return ((o["winrate"] or 0) * o["games"] + 2.5) / (o["games"] + 5)


def team_analysis(classes):
    """Holdets sammensætning ud fra klientens champion-data (playstyleInfo m.m.).
    Tallene er 0-1 (andel af det maksimale for 5 champions) og ikke en absolut sandhed."""
    classes = [c for c in classes if c]
    n = len(classes)
    if not n:
        return None
    frontline = sum(1 for c in classes if c["durability"] >= 3 or "tank" in c["roles"])
    ad = sum(c["damage"] * (1 if c["damageType"] == "kPhysical" else .5 if c["damageType"] == "kMixed" else 0)
             for c in classes)
    ap = sum(c["damage"] * (1 if c["damageType"] == "kMagic" else .5 if c["damageType"] == "kMixed" else 0)
             for c in classes)
    dmg_total = max(ad + ap, 1)
    engage = sum(c["crowdControl"] for c in classes) / (3 * n)
    utility = sum(max(c["utility"], 3 if "support" in c["roles"] else 0) for c in classes) / (3 * n)
    tank = sum(c["durability"] for c in classes) / (3 * n)
    advice = []
    if frontline == 0:
        advice.append("mangler frontline")
    if n >= 3 and ap / dmg_total < .25:
        advice.append("har næsten kun AD-skade (fjenden kan nøjes med armor)")
    elif n >= 3 and ad / dmg_total < .25:
        advice.append("har næsten kun AP-skade (fjenden kan nøjes med magic resist)")
    if engage < .4:
        advice.append("har lidt engage og crowd control")
    if utility < .3:
        advice.append("har lidt utility og heal/skjold")
    if advice:
        text = "Jeres hold " + (", ".join(advice[:-1]) + " og " + advice[-1] if len(advice) > 1 else advice[0]) + "."
    else:
        text = "Jeres hold ser balanceret ud."
    if n < 5:
        text += f" (Bygger på {n} af 5 champions.)"
    return {"count": n, "frontline": frontline, "tank": round(tank, 2), "ad": round(ad / dmg_total, 2),
            "ap": round(ap / dmg_total, 2), "engage": round(engage, 2), "utility": round(utility, 2),
            "advice": text}


def all_ids(st):
    ids = [cid for _, section in st.get("sections", []) for cid in section]
    return ids + st.get("overview", [])


def make_handler(backend):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def send(self, body, ctype, cache=False, code=200):
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "max-age=604800" if cache else "no-store")
            self.end_headers()
            self.wfile.write(body)

        def json(self, data):
            self.send(json.dumps(data).encode(), "application/json")

        def do_GET(self):
            path = self.path.split("?")[0]
            try:
                if path == "/api/state":
                    return self.json(backend.state)
                m = re.fullmatch(r"/api/champ/(\d+)", path)
                if m:
                    return self.json(backend.champ_details_extended(int(m[1])))
                if path == "/api/dashboard":
                    return self.json(backend.dashboard())
                if path == "/api/matches":
                    return self.json({"matches": backend.all_matches(), "modes": core.MODE_NAMES})
                m = re.fullmatch(r"/api/match/(\d+)", path)
                if m:
                    return self.json(backend.match_detail(int(m[1])))
                if path == "/api/postgame":
                    return self.json(backend.postgame_details())
                if path == "/api/achievements":
                    return self.json({"achievements": backend.achievements})
                m = re.fullmatch(r"/img/icon/(\d+)", path)
                if m:
                    return self.send(backend.source.icon(int(m[1])), "image/png", cache=True)
                m = re.fullmatch(r"/img/splash/(\d+)/(\d+)", path)
                if m:
                    data = backend.source.splash(int(m[1]), int(m[2]) or None)
                    return self.send(data, "image/jpeg", cache=True)
                m = re.fullmatch(r"/img/item/(\d+)", path)
                if m:
                    return self.send(backend.source.item_icon(m[1]), "image/png", cache=True)
                # Statiske filer fra web/
                name = "index.html" if path == "/" else path.lstrip("/")
                full = os.path.normpath(os.path.join(WEB_DIR, name))
                if full.startswith(WEB_DIR) and os.path.isfile(full):
                    with open(full, "rb") as f:
                        ext = os.path.splitext(full)[1]
                        return self.send(f.read(), CONTENT_TYPES.get(ext, "application/octet-stream"),
                                         cache=ext == ".woff2")
            except Exception:
                pass
            self.send(b"not found", "text/plain", code=404)

        def do_POST(self):
            if self.path not in ("/api/settings", "/api/update", "/api/update-check")                     or self.headers.get("X-Token") != backend.token:
                return self.send(b"forbidden", "text/plain", code=403)
            if self.path == "/api/update-check":
                result = backend.updater.check()
                return self.json({"result": result, "update": backend.updater.public(), "version": core.VERSION})
            if self.path == "/api/update":
                backend.updater.start(backend.quit_for_update)
                return self.json({"update": backend.updater.public()})
            length = int(self.headers.get("Content-Length", 0))
            try:
                backend.apply_settings(json.loads(self.rfile.read(length) or b"{}"))
                self.json(backend.state)
            except Exception as e:
                self.send(str(e).encode(), "text/plain", code=400)

    return Handler


# ---------------------------------------------------------------- kun én app ad gangen
#
# En navngivet mutex i Windows: findes den allerede, kører appen, og så hentes det åbne
# vindue frem i stedet for at åbne et nyt. Efter en opdatering (--after-update) venter den
# nye version i stedet, til den gamle har sluppet mutexen - så der aldrig er to oppe.

MUTEX_NAME = "Local\\ARAMMasteryApp"
_kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
_kernel32.CreateMutexW.restype = ctypes.c_void_p
_kernel32.CloseHandle.argtypes = [ctypes.c_void_p]


def single_instance(wait_seconds=0.0):
    """Returnerer mutex-håndtaget, eller None hvis en anden ARAM Mastery stadig kører."""
    deadline = time.time() + wait_seconds
    while True:
        handle = _kernel32.CreateMutexW(None, False, MUTEX_NAME)
        if ctypes.get_last_error() != 183:          # 183 = ERROR_ALREADY_EXISTS
            return handle
        _kernel32.CloseHandle(handle)
        if time.time() >= deadline:
            return None
        time.sleep(0.25)


def focus_running_app():
    """Henter det åbne ARAM Mastery-vindue frem."""
    user32 = ctypes.windll.user32
    found = []
    proto = ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)

    def visit(hwnd, _):
        n = user32.GetWindowTextLengthW(ctypes.c_void_p(hwnd))
        buf = ctypes.create_unicode_buffer(n + 1)
        user32.GetWindowTextW(ctypes.c_void_p(hwnd), buf, n + 1)
        if user32.IsWindowVisible(ctypes.c_void_p(hwnd)) and re.fullmatch(r"ARAM Mastery \d+\.\d+\.\d+", buf.value):
            found.append(hwnd)
        return True
    user32.EnumWindows(proto(visit), None)
    for hwnd in found[:1]:
        user32.ShowWindow(ctypes.c_void_p(hwnd), 9)          # SW_RESTORE
        user32.SetForegroundWindow(ctypes.c_void_p(hwnd))


def dark_titlebar(window):
    """Mørk titellinje på Windows 10/11, så den passer til appen."""
    try:
        hwnd = window.native.Handle.ToInt64()
        on = ctypes.c_int(1)
        ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(on), 4)
        color = ctypes.c_int(0x170F0B)   # #0b0f17 som COLORREF (0x00BBGGRR)
        ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 35, ctypes.byref(color), 4)
    except Exception:
        pass


def main():
    demo = "--demo" in sys.argv
    if not demo:   # demo-tilstand må gerne køre ved siden af (til udvikling)
        mutex = single_instance(wait_seconds=60 if "--after-update" in sys.argv else 0)
        if mutex is None:
            focus_running_app()
            return
    source = core.DemoSource() if demo else core.LiveSource()
    backend = Backend(source)
    server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(backend))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_address[1]}/?t={backend.token}"
    window = webview.create_window(f"ARAM Mastery {core.VERSION}", url, width=620, height=860,
                                   min_size=(440, 560), background_color="#0b0f17",
                                   on_top=backend.settings.get("ontop", True))
    backend.window = window
    window.events.shown += lambda: dark_titlebar(window)
    webview.start(private_mode=False, storage_path=os.path.join(core.DATA_DIR, "webview"))


if __name__ == "__main__":
    main()
