"""ARAM Mastery.

Viser champions i din ARAM champ select og hvilket mastery-level du har på hver af dem,
statistik og match history pr. champion, og kan lave tilfældige builds.

Appen har to brugerflader, som man skifter imellem under Indstillinger:
  web/   den klassiske (smalt vindue)
  web2/  den nye (bredt vindue, Indsigt, MVP/SVP, virker uden League)
Begge er HTML/CSS/JS i et pywebview-vindue og får data og billeder fra den samme lille
lokale server (kun 127.0.0.1) via core.py.

Start:  python aram_mastery.py                  (rigtig klient - eller dine gemte data)
        python aram_mastery.py --demo           (falske data: champ select)
        python aram_mastery.py --demo --lobby   (falske data: oversigt)
        python aram_mastery.py --demo --ingame  (falske data: i kamp)
        python aram_mastery.py --demo --postgame
        ... --moving                            (champ select i ARAM, hvor holdet bytter hele tiden)
        ... --rift                              (demoen er på Summoner's Rift i stedet for ARAM)
        ... --rift --ingame --late              (en lang Rift-kamp med soul, Elder og flere baroner; --hour: over en time, --epic: over 100 minutter)
        ... --ui classic | --ui new             (vælg brugerflade for denne kørsel)
        ... --serve 8777                        (kun serveren, ingen vindue - til udvikling)
"""

import ctypes
import json
import os
import re
import secrets
import sys
import threading
import time
import urllib.error
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def unblock_app_files():
    """Fjerner Windows' "hentet fra internettet"-markering (Zone.Identifier) fra appens egne
    filer, ellers nægter .NET at indlæse pythonnets DLL fra en udpakket zip. Kun som exe."""
    if not getattr(sys, "frozen", False):
        return
    roots = {os.path.dirname(sys.executable), getattr(sys, "_MEIPASS", "")}
    for root in filter(None, roots):
        for base, _, files in os.walk(root):
            for f in files:
                try:
                    os.remove(os.path.join(base, f) + ":Zone.Identifier")
                except OSError:
                    pass


unblock_app_files()

import core      # noqa: E402
import friends   # noqa: E402
import insights  # noqa: E402
import share     # noqa: E402
import stats     # noqa: E402
import updater   # noqa: E402
import userprofile  # noqa: E402

APP_DIR = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
WEB_DIRS = {"classic": os.path.join(APP_DIR, "web"), "new": os.path.join(APP_DIR, "web2")}
SIZES = {"classic": (620, 860), "new": (1280, 860)}
CONTENT_TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
                 ".js": "application/javascript; charset=utf-8", ".woff2": "font/woff2",
                 ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon"}
MIN_SIZE = (440, 560)
PAUSED_POLL_SECONDS = 5
FIXED_PORT = 47631


class Backend:
    """Poller klienten i en baggrundstråd og holder den seneste tilstand klar til siden."""

    def __init__(self, source):
        self.source = source
        self.demo = isinstance(source, core.DemoSource)
        self.window = None
        self.token = secrets.token_urlsafe(16)
        self.settings = core.load_settings()
        self.url = ""
        # Brugerfladen: den nye er standard; --ui vælger for denne kørsel uden at gemme.
        self.ui = arg_after("--ui") or self.settings.get("ui") or "new"
        if self.ui not in WEB_DIRS:
            self.ui = "new"
        try:
            core.TARGET_LEVEL = max(core.MIN_TARGET, min(core.MAX_TARGET,
                                                         int(self.settings["target_level"])))
        except (KeyError, TypeError, ValueError):
            pass
        source.build_enabled = bool(self.settings.get("build_enabled", False))
        source.game_pause = bool(self.settings.get("game_pause", False))
        if self.settings.get("build_mode") in ("champ", "random"):
            source.build_mode = self.settings["build_mode"]
        self.state = {"status": "Starter...", "connected": False}
        # Hvilken side appen viser: "aram" eller "sr" (Summoner's Rift). Skifter selv, når man går
        # i lobby, champ select eller kamp, medmindre det er slået fra. Forskærmen vises, når
        # appen åbnes, og man ikke allerede er i gang med noget.
        self.side = self.settings.get("mode") if self.settings.get("mode") in core.KINDS else "aram"
        self.seen_kind = None         # (det klienten sidst var i gang med, om det var en kamp)
        self.ach = {k: [] for k in core.KINDS}   # seneste beregning pr. side
        self.toasts = []              # nyligt oplåste achievements (notifikation)
        self.celebrations = []        # mastery-stigninger der skal fejres
        self.postgame = None          # den kamp der lige er slut (til "efter kampen")
        self.last_phase = None
        self.ach_keys = {}
        self.updater = updater.Updater(core.VERSION)
        self.share = share.Share(self)
        self.friends = friends.Friends(self)
        self.profile = userprofile.Profile(self)
        source.account_info = self.profile.info
        self.wake = threading.Event()
        if not self.demo:
            self.updater.check_async()
        threading.Thread(target=self.worker, daemon=True).start()

    def worker(self):
        while True:
            try:
                st = self.source.poll()
                src = self.source
                online = "overview" in st and (not st.get("offline") or st.get("viewing"))
                self.profile.track(getattr(src, "live_id", None) if online else None, getattr(src, "live_me", None))
                self.follow_kind(getattr(src, "kind", None), st.get("phase"))
                self.track_phase(st.get("phase"))
                self.check_mastery_ups()
                self.check_achievements()
                self.state = self.public_state(st)
                self.poll_errors = 0
            except Exception as e:
                # Et enkelt svar, der mangler (fx når champ select starter), må ikke rydde siden:
                # den sidste tilstand bliver stående, til det er gået galt nogle gange i træk.
                self.poll_errors = getattr(self, "poll_errors", 0) + 1
                if self.poll_errors > 4 or not self.state.get("connected"):
                    self.state = {"status": f"Fejl: {e}", "connected": False}
            # Pause under kampen: kun et kig på klienten i ny og næ, så kampens slutning opdages
            self.wake.wait(PAUSED_POLL_SECONDS if self.state.get("paused") else core.POLL_SECONDS)
            self.wake.clear()

    def nudge(self):
        """Kig på klienten med det samme (fx når man har skiftet konto)."""
        self.wake.set()

    # ---- ARAM eller Summoner's Rift

    @property
    def mode(self):
        """Den side, der vises. Den klassiske brugerflade har kun ARAM."""
        return "aram" if self.ui == "classic" else self.side

    @property
    def achievements(self):
        """ARAM-achievements (bruges af deling og venner, der kun handler om ARAM)."""
        return self.ach["aram"]

    def follow_kind(self, kind, phase):
        """Skifter side, når man begynder på noget nyt. Kun ved en ændring: vælger man selv den
        anden side bagefter, får man lov at blive der, til champ select eller kampen starter."""
        step = "game" if phase in core.IN_GAME else "select" if phase == "ChampSelect" else "lobby"
        now = (kind, step) if kind else None
        if now and now != self.seen_kind and self.settings.get("mode_auto", True):
            self.set_side(kind)
        self.seen_kind = now

    def set_side(self, side):
        if side in core.KINDS and side != self.side:
            self.side = side
            if not self.demo:
                self.settings["mode"] = side
                self.save_settings()

    # ---- kampe og statistik

    def all_matches(self, kind="aram"):
        """Alle gemte kampe fra "aram" eller "sr" med skin (hvis appen så det), nyeste først."""
        try:
            skins = self.source.load_skins()
        except Exception:
            skins = {}
        awards = self.awards()
        games = []
        for m in self.source.book(kind).values():
            a = awards.get(m["id"])
            games.append(dict(m, skin=skins.get(str(m["id"])), **(a["me"] if a else {})))
        return sorted(games, key=lambda m: -m["time"])

    def awards(self):
        """{gameId: MVP/SVP-udregning} for de kampe, hvis detaljer er hentet. Regnes kun ud
        igen, når kampene eller detaljerne har ændret sig."""
        src = self.source
        key = (getattr(src, "matches_rev", 0), getattr(src, "details_rev", 0), getattr(src, "puuid", None))
        cached = getattr(self, "award_cache", None)
        if cached and cached[0] == key:
            return cached[1]
        out = {}
        for m in list(src.book().values()):
            try:
                a = insights.award(src.detail_cached(m["id"]))
            except Exception:
                a = None
            if a:
                out[m["id"]] = a
        self.award_cache = (key, out)
        return out

    def details_pending(self):
        if getattr(self.source, "offline", False):
            return 0                         # en anden kontos gemte data: intet hentes
        try:
            return len(self.source.details_missing()) if self.source.asset_client() else 0
        except Exception:
            return 0

    def mastery_levels(self):
        return {cid: self.source.info(cid)[1] for cid in self.source.champs}

    def item_names(self):
        """Item-navne til tooltips. Hentes fra Data Dragon i baggrunden første gang."""
        b = self.source.builder
        if not b.names and not getattr(self, "names_started", False):
            self.names_started = True

            def load():
                try:
                    b.load()
                except Exception:
                    pass
            threading.Thread(target=load, daemon=True).start()
        return b.names

    def dashboard(self):
        kind = self.mode
        games = self.all_matches(kind)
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
            if not self.source.asset_client() or getattr(self.source, "offline", False):
                out["matesPending"] = 0        # uden klienten kan resten ikke hentes lige nu
        except Exception:
            out["mates"], out["matesPending"] = [], 0
        out["insights"] = insights.insights(games, item_names=self.item_names(), kind=kind)
        out["mode"] = kind
        if kind == "sr":
            out["rift"] = insights.rift_summary(games)
            out["ranked"] = self.source.ranked_stats()
        out["table"] = stats.champ_table(games)
        by_id = {m["id"]: m for m in games}
        for r in out["recent"]:                       # seneste kampe: MVP/SVP og score med
            m = by_id.get(r["id"], {})
            r.update({k: m[k] for k in ("award", "score", "rank", "place", "players", "penta", "quadra", "triple") if k in m})
        out["awards"] = insights.award_stats(games)
        out["detailsPending"] = self.details_pending()
        return out

    def static(self):
        """Det der ikke ændrer sig, mens appen kører: roller og titler pr. champion."""
        src = self.source
        return {"roles": getattr(src, "roles", {}), "titles": getattr(src, "titles", {}), "version": core.VERSION}

    # ---- achievements

    def ach_path(self, kind="aram"):
        puuid = getattr(self.source, "puuid", None)
        if self.demo or not puuid:
            return None        # demo-data gemmes ikke
        return os.path.join(core.DATA_DIR, f"achievements_{'rift_' if kind == 'sr' else ''}{puuid}.json")

    def check_achievements(self):
        """Regner achievements ud igen, når kampe, mastery eller mål har ændret sig."""
        if not self.source.champs:
            return
        mastery = {cid: self.source.info(cid)[1:3] for cid in self.source.champs}   # (level, point)
        try:
            selects = sorted(self.source.champ_selects().values(), key=lambda r: r.get("time", 0))
        except Exception:
            selects = []
        for kind in core.KINDS:
            key = (getattr(self.source, "matches_rev", 0), core.TARGET_LEVEL, len(selects),
                   tuple(sorted(mastery.items())), getattr(self.source, "puuid", None))
            if key != self.ach_keys.get(kind):
                self.ach_keys[kind] = key
                self.update_achievements(kind, mastery, selects)

    def update_achievements(self, kind, mastery, selects):
        rift = kind == "sr"
        path = self.ach_path(kind)
        if path:
            saved = core.load_json(path)
            if not saved and not rift:      # første gang: overtag ARAM Masterys oplåsninger (med datoer)
                saved = core.load_json(os.path.join(core.LEGACY_DIR, os.path.basename(path)))
        else:
            saved = getattr(self, "demo_ach", {}).get(kind, {})
        # Format 2 (levels). Fra det gamle format flyttes oplåsningerne over, og de nye
        # levels låses op i stilhed, så man ikke får en bunke notifikationer på én gang.
        silent = saved.get("format") != 2
        levels = {k: dict(v) for k, v in saved.get("levels", {}).items()}
        if silent and saved.get("unlocked"):
            for aid, lv in stats.migrate_legacy(saved["unlocked"]).items():
                levels.setdefault(aid, {}).update(lv)
        seen_before = set(levels)                # achievements appen har regnet på før
        achievements, new = stats.update_achievements(
            self.all_matches(kind), mastery, core.TARGET_LEVEL, selects, levels, int(time.time() * 1000),
            defs=stats.RIFT_DEFS if rift else None)
        self.ach[kind] = insights.with_english(achievements, kind)
        # Helt nye achievements (fx efter en opdatering) låses op i stilhed første gang.
        new = [(aid, lvl) for aid, lvl in new if aid in seen_before]
        data = {"format": 2, "levels": levels}
        if path:
            if data != core.load_json(path):
                core.save_json(path, data)
        else:
            self.demo_ach = dict(getattr(self, "demo_ach", {}), **{kind: data})
        if new and not silent:
            by_id = {a["id"]: a for a in self.ach[kind]}
            top = {}
            for aid, lvl in new:                  # flere levels på én gang: vis kun det højeste
                top[aid] = max(lvl, top.get(aid, 0))
            for aid, lvl in top.items():
                a = by_id[aid]
                toast = {"id": f"{'sr-' if rift else ''}{aid}-{lvl}", "ach": aid, "mode": kind, "name": a["name"], "nameEn": a["nameEn"], "icon": a["icon"],
                         "level": lvl, "tier": stats.TIERS[min(lvl, len(stats.TIERS)) - 1],
                         "ts": int(time.time() * 1000)}
                self.toasts.append(toast)
                if self.postgame and time.time() * 1000 - self.postgame["ended"] < 15 * 60 * 1000:
                    self.postgame["achievements"].append(toast)
            self.toasts = self.toasts[-8:]
            self.flash()

    def rank(self, kind="aram"):
        rows = self.ach[kind]
        return insights.rank(sum(a["level"] for a in rows), sum(a["maxLevel"] for a in rows), kind)

    # ---- efter kampen

    def track_phase(self, phase):
        prev, self.last_phase = self.last_phase, phase
        src = self.source
        if phase == "ChampSelect":
            self.postgame = None
        demo_post = self.demo and phase == "EndOfGame" and not self.postgame
        if demo_post or (prev in core.IN_GAME and phase and phase not in core.IN_GAME and phase != "ChampSelect"):
            gid = getattr(src, "current_game_id", None)
            if gid:
                self.postgame = {"gameId": gid, "champ": getattr(src, "current_champ", None),
                                 "skin": getattr(src, "current_skin", None), "ended": int(time.time() * 1000),
                                 "achievements": []}
                src.fast_sync_until = time.time() + 600   # hent kampen hurtigt fra match history

    def kind_of(self, game_id):
        """Hvilken side en gemt kamp hører til (None, hvis den ikke er gemt)."""
        return next((k for k in core.KINDS if str(game_id) in self.source.book(k) or
                     any(m["id"] == game_id for m in self.source.book(k).values())), None)

    def postgame_details(self):
        pg = self.postgame
        if not pg:
            return {"postgame": None}
        kind = self.kind_of(pg["gameId"]) or self.mode
        games = self.all_matches(kind)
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
        if kind == "sr":
            checks += [("cs", "flest minions", lambda g: g.get("cs", 0)), ("vision", "bedste vision score", lambda g: g.get("vision", 0))]
        for key, label, f in checks:
            if before and f(m) > max(f(g) for g in before):
                broken.append({"key": key, "label": label, "scope": "samlet", "value": f(m),
                               "old": max(f(g) for g in before)})
            elif same and f(m) > max(f(g) for g in same):
                broken.append({"key": key, "label": label, "scope": "champion", "value": f(m),
                               "old": max(f(g) for g in same)})
        out["records"] = broken
        mu = getattr(self.source, "last_mastery_update", None)
        if self.demo:
            c = self.source.info(m["champ"])
            mu = {"gameId": m["id"], "champ": m["champ"], "gained": 1840, "before": c[2] - 1840,
                  "levelBefore": c[1], "level": c[1], "until": c[4] or 3200, "grade": "A-"}
        out["mastery"] = mu if mu and mu.get("gameId") == m["id"] else None
        try:
            out["full"] = insights.annotate(self.source.game_detail(m["id"]))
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
        if not src.champs or not getattr(src, "mastery", None) or getattr(src, "offline", False):
            return
        puuid = getattr(src, "puuid", None)
        if not self.demo and not puuid:
            return
        if self.demo:
            path, seen = None, getattr(self, "demo_seen", None)
        else:
            path, seen = core.load_account("mastery_seen", puuid)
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
            if self.demo:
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
                "mine": my_champ,
                "candidates": self.recommendations(list(dict.fromkeys(options + mine + bench + team)),
                                                   given=set(options + mine))}

    def recommendations(self, cands, given=()):
        """Personlige tal for de champions i champ select, og små anbefalingsmærker.

        Mærkerne gives kun til champions, man faktisk kan ende med: dem man har fået
        (eller kan vælge imellem), og bænk/holdkammerater, man selv ejer."""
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

    def rift_select(self, draft):
        """Champ select på Rift: dine bedste bud til den rolle, du har fået. Først champions, du
        har spillet i rollen, derefter dem, Riot anbefaler i rollen, og som du har mest mastery på."""
        src, pos = self.source, draft["pos"]
        games = self.all_matches("sr")
        in_role = stats.champ_table([m for m in games if m.get("pos") == pos]) if pos else {}
        table = stats.champ_table(games)
        lanes = src.champ_positions()
        taken = {p["champ"] for p in draft["team"] + draft["enemy"] if p["champ"] and not p["me"]}
        gone = taken | set(draft["bans"]) | set(draft["enemyBans"])
        rows = []
        for cid in src.champs:
            name, level, points, owned, until = src.info(cid)
            s = in_role.get(cid) or ({} if pos else table.get(cid)) or {}
            fits = not pos or pos in lanes.get(cid, [])
            if cid in gone or not owned or not (s or (fits and points)):
                continue
            n = s.get("games", 0)
            # Egne tal vejer mest; mastery afgør resten (og vejer lidt altid)
            rating = (shrunk_winrate(dict(s, games=n)) - .5 if n else 0) * 6 + min(n, 20) / 10 + min(points, 300000) / 150000
            rows.append({"champ": cid, "games": n, "winrate": s.get("winrate"), "kda": s.get("kda"), "level": level,
                         "points": points, "pointsLeft": max(until, 0), "progress": round(src.level_progress(cid), 3),
                         "rating": rating})
        rows.sort(key=lambda r: -r["rating"])
        # Hele holdet (med det, de andre holder frem) til analysen - enemy for sig
        side = lambda ps: team_analysis([src.champ_class(p["champ"]) for p in ps if p["champ"]])
        return dict(draft, picks=rows[:6], teamInfo=side(draft["team"]), enemyInfo=side(draft["enemy"]),
                    roleGames=sum(s["games"] for s in in_role.values()))

    def champ_details(self, cid):
        src, kind = self.source, self.mode
        games = src.champ_matches(cid, kind)
        try:
            data = src.champ_data(cid)
        except Exception:
            data = {}
        names = {sk["id"]: sk.get("name", "") for sk in data.get("skins", [])}
        for sk in data.get("skins", []):
            for ch in sk.get("chromas", []):
                names[ch] = sk.get("name", "")
        by_award = {gid: a["me"] for gid, a in self.awards().items()}
        for m in games:
            m["skinName"] = names.get(m.get("skin"), "")
            m.update(by_award.get(m["id"], {}))
        try:
            fav, learned = src.display_skin(cid)
        except Exception:
            fav, learned = None, False
        all_games = self.all_matches(kind)
        out = {"matches": games, "favorite": fav or 0, "favoriteName": names.get(fav, ""),
               "favoriteLearned": learned, "title": data.get("title", ""), "modes": core.MODE_NAMES,
               "summary": stats.summary(games), "records": stats.records(games),
               "streak": stats.streaks(games), "series": stats.series(games),
               "overall": stats.summary(all_games),
               "radar": insights.spider(games, kind), "radarAll": insights.spider(all_games, kind),
               "rift": insights.rift_summary(games) if kind == "sr" else None,
               "style": dict(data.get("playstyleInfo") or {}, damageType=(data.get("tacticalInfo") or {}).get("damageType"))}
        if games:
            out["records"]["longestRun"] = stats.longest_run_with(all_games, cid)
        # Skin-galleri: alle skins, hvilke man ejer, og hvor meget man har spillet med hvert
        try:
            owned = set(src.owned_skin_ids())
        except Exception:
            owned = set()
        played = insights.skin_table(games)
        gallery = []
        for sk in data.get("skins", []):
            g, w = played.get(sk["id"], [0, 0])
            for ch in sk.get("chromas", []):     # chromas tæller med under deres skin
                cg, cw = played.get(ch, [0, 0])
                g, w = g + cg, w + cw
            has = sk.get("base") or sk["id"] in owned or any(ch in owned for ch in sk.get("chromas", []))
            gallery.append({"id": sk["id"], "name": sk.get("name", ""), "base": bool(sk.get("base")),
                            "rarity": sk.get("rarity", ""), "owned": bool(has), "games": g, "wins": w})
        out["skins"] = gallery
        out["awards"] = insights.award_stats(games)
        try:
            sel = src.champ_selects().values()
            out["rerolledAway"] = sum(r.get("rerolledAway", []).count(cid) for r in sel)
            out["tracked"] = len(sel)
        except Exception:
            out["rerolledAway"], out["tracked"] = None, 0
        return out

    def match_detail(self, game_id):
        games = self.all_matches(self.kind_of(game_id) or self.mode)
        stored = next((m for m in games if m["id"] == game_id), None)
        if stored and stored.get("skin"):
            try:
                stored["skinName"] = self.source.skin_info(stored["champ"], stored["skin"])[1]
            except Exception:
                pass
        try:
            full = insights.annotate(self.source.game_detail(game_id))
        except Exception:
            full = None
        sel = None
        try:
            sel = self.source.champ_selects().get(str(game_id))
        except Exception:
            pass
        same = [m for m in games if stored and m["champ"] == stored["champ"] and m["id"] != game_id]
        return {"match": stored, "full": full, "champSelect": sel, "modes": core.MODE_NAMES,
                "average": stats.summary(same) if same else None}

    def public_state(self, st):
        src = self.source
        ids = list(dict.fromkeys(all_ids(st)))
        champs = {}
        for cid in ids:
            name, level, points, owned, until = src.info(cid)
            champs[cid] = {"id": cid, "name": name, "level": level, "points": points,
                           "owned": owned, "until": until, "progress": round(src.level_progress(cid), 3),
                           # Riots nye system: mange levels kræver også mastery-mærker (S- eller bedre)
                           "marks": src.mastery.get(cid, {}).get("markRequiredForNextLevel", 0)}
        connected = "overview" in st
        return {
            "status": st.get("status", ""),
            "connected": connected,
            "clientOnline": connected and not st.get("offline"),
            "demo": self.demo,
            "me": getattr(src, "me", None),
            "champs": champs,
            "overview": st.get("overview", []),
            "sections": st.get("sections", []),
            "build": st.get("build"),
            "target": core.TARGET_LEVEL,
            "matchesRev": getattr(src, "matches_rev", 0),
            "matesRev": getattr(src, "mates_rev", 0),
            "detailsRev": getattr(src, "details_rev", 0),
            "friendsRev": self.friends.rev,
            "games": len(src.book(self.mode)),
            "mode": self.mode,
            "playing": getattr(src, "kind", None),       # det, klienten er i gang med lige nu
            "modeGames": {k: self.mode_card(k) for k in core.KINDS},
            "ambient": self.ambient(),
            "favorites": self.favorites(),
            "champSelect": self.champ_select_analysis(st) if st.get("sections") else None,
            "draft": self.rift_select(st["draft"]) if st.get("draft") else None,
            "toasts": [t for t in self.toasts if self.ui != "classic" or t["mode"] == "aram"],
            "celebrations": self.celebrations,
            "phase": st.get("phase"),
            "currentSkin": getattr(src, "current_skin", None),
            "live": insights.live_ranked(st.get("live")),
            "paused": bool(st.get("paused")),
            "postgame": dict(self.postgame, ready=any(m["id"] == self.postgame["gameId"]
                                                       for m in src.book().values()))
                        if self.postgame else None,
            # [opnåede levels, levels i alt]
            "achievementCount": [sum(a["level"] for a in self.ach[self.mode]),
                                 sum(a["maxLevel"] for a in self.ach[self.mode])],
            "rank": self.rank(self.mode) if self.ach[self.mode] else None,
            "settings": self.public_settings(),
            "version": core.VERSION,
            "update": self.updater.public(),
            "share": self.share.public(),
            "profile": self.profile.public(),
            "viewing": bool(st.get("viewing")),
            "dataDir": core.DATA_DIR,
        }

    def public_settings(self):
        return {"buildEnabled": self.source.build_enabled, "buildMode": self.source.build_mode,
                "onTop": self.on_top(), "gamePause": self.source.game_pause,
                "modeAuto": bool(self.settings.get("mode_auto", True)), "modeAsk": bool(self.settings.get("mode_ask", True)), "language": self.settings.get("language", "en"), "ui": self.ui}

    def on_top(self):
        """Altid øverst: brugerens eget valg - ellers til for det lille klassiske vindue og fra
        for det store nye."""
        return bool(self.settings.get("ontop", self.ui == "classic"))

    def window_size(self):
        size = self.settings.get(f"window_{self.ui}") or SIZES[self.ui]
        try:
            return max(MIN_SIZE[0], int(size[0])), max(MIN_SIZE[1], int(size[1]))
        except (TypeError, ValueError, IndexError):
            return SIZES[self.ui]

    def remember_size(self):
        try:
            w = self.window
            if w.width >= MIN_SIZE[0] and w.height >= MIN_SIZE[1]:
                self.settings[f"window_{self.ui}"] = [w.width, w.height]
                self.save_settings()
        except Exception:
            pass

    def switch_ui(self, ui):
        """Skifter mellem den klassiske og den nye brugerflade: vinduet får den brugerflades
        størrelse og indlæser siden igen."""
        self.remember_size()                 # den gamles størrelse, før vi skifter
        self.ui = ui
        self.settings["ui"] = ui
        self.save_settings()
        self.state = dict(self.state, settings=self.public_settings())
        w = self.window
        if not w:
            return

        def go():
            time.sleep(.15)                  # lad svaret på klikket nå frem først
            try:
                w.on_top = self.on_top()
                w.resize(*self.window_size())
                w.load_url(f"{self.url}&ui={ui}&r={int(time.time())}")
            except Exception:
                pass
        threading.Thread(target=go, daemon=True).start()

    def quit_for_update(self):
        """Lukker appen, så installeren kan lægge den nye version ind. Lukker vinduet pænt;
        hænger noget, afsluttes processen alligevel efter et par sekunder."""
        threading.Timer(3, lambda: os._exit(0)).start()
        try:
            self.window.destroy()
        except Exception:
            os._exit(0)

    def mode_card(self, kind):
        """Det korte om en side til forskærmen: antal kampe og sejre."""
        games = self.source.book(kind).values()
        return {"games": len(games), "wins": sum(1 for m in games if m["win"]), "last": max((m["time"] for m in games), default=None)}

    def ambient(self):
        """Baggrunden: den champion du har spillet mest, i dit yndlings-skin."""
        counts = {}
        for m in (self.source.book(self.mode) or self.source.book()).values():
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
        """{champion: mest brugte skin} for de champions hvor appen har set dit skin.
        Regnes kun ud igen, når kampene har ændret sig."""
        key = (getattr(self.source, "matches_rev", 0), getattr(self.source, "puuid", None),
               len(getattr(self.source, "owned_skin_cache", (0, []))[1]))
        cached = getattr(self, "fav_cache", None)
        if cached and cached[0] == key:
            return cached[1]
        try:
            skins = self.source.load_skins()
        except Exception:
            return {}
        counts = {}
        for m in self.source.book().values():
            skin = skins.get(str(m["id"]))
            if skin:
                counts[(m["champ"], skin)] = counts.get((m["champ"], skin), 0) + 1
        # Først dit nyeste ejede skin, derefter overskrevet af det mest brugte hvor appen
        # kender det (sorteret stigende, så det mest brugte vinder).
        try:
            best = dict(self.source.owned_skins())
        except Exception:
            best = {}
        for (champ, skin), n in sorted(counts.items(), key=lambda kv: kv[1]):
            best[champ] = skin
        key = (key[0], key[1], len(getattr(self.source, "owned_skin_cache", (0, []))[1]))
        self.fav_cache = (key, best)
        return best

    def report_bug(self, data):
        """Sender en fejlrapport til serveren. Med følger kun det, siden fortæller om: appens
        version, Windows-versionen, sproget og brugernavnet (hvis man er logget ind)."""
        text = str(data.get("text") or "").strip()
        if len(text) < 10:
            return {"error": "short"}
        if self.demo:
            return {"ok": True}
        win = sys.getwindowsversion()
        info = {"text": text[:4000], "contact": str(data.get("contact") or "").strip()[:200], "version": core.VERSION,
                "ui": str(data.get("ui") or "new")[:10], "lang": self.settings.get("language", "en"),
                "os": "Windows %d.%d.%d" % (win.major, win.minor, win.build),
                "name": self.profile.public().get("name") or ""}
        try:
            self.share.call("POST", "/bug", info, timeout=15)
            return {"ok": True}
        except urllib.error.HTTPError as e:
            return {"error": "limited" if e.code == 429 else "server"}
        except Exception:
            return {"error": "offline"}

    def open_link(self, key):
        """Åbner en af appens faste adresser i brugerens browser (aldrig en adresse fra siden)."""
        url = LINKS.get(key)
        if url:
            webbrowser.open(url)
        return {"ok": bool(url)}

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
        # Deling: slået til som standard, men intet sendes, før beskeden om det er vist
        # ("share_notice"). Slås det fra, slettes profilen på serveren.
        if data.get("share_notice"):
            self.settings["share_notice"] = self.settings["share_notice_rift"] = True      # beskeden nævner begge dele
        if "share" in data:
            self.settings["share"] = bool(data["share"])
            if not self.settings["share"]:
                self.share.stop()
        if "game_pause" in data:
            self.source.game_pause = self.settings["game_pause"] = bool(data["game_pause"])
        if data.get("mode") in core.KINDS:
            self.set_side(data["mode"])
        for k in ("mode_auto", "mode_ask"):
            if k in data:
                self.settings[k] = bool(data[k])
        if "ontop" in data:
            self.settings["ontop"] = bool(data["ontop"])
            if self.window:
                self.window.on_top = self.settings["ontop"]
        self.save_settings()
        # Siden skal kunne se ændringen med det samme, ikke først ved næste poll.
        self.state = dict(self.state, target=core.TARGET_LEVEL, settings=self.public_settings(), share=self.share.public())
        if data.get("mode") in core.KINDS and self.source.champs:      # ny side: alt i tilstanden skifter
            rows = self.ach[self.mode]
            self.state.update(mode=self.mode, games=len(self.source.book(self.mode)), ambient=self.ambient(),
                              achievementCount=[sum(a["level"] for a in rows), sum(a["maxLevel"] for a in rows)],
                              rank=self.rank(self.mode) if rows else None)
        if data.get("ui") in WEB_DIRS and data["ui"] != self.ui:
            self.switch_ui(data["ui"])

    def save_settings(self):
        """Gemmer appens indstillinger uden at overskrive det, core selv lægger i filen
        (sidst sete konto)."""
        disk = core.load_settings()
        for k in ("last_puuid", "me"):
            if k in disk:
                self.settings[k] = disk[k]
        core.save_settings(self.settings)


def shrunk_winrate(o):
    """Winrate trukket mod 50 % ved få kampe, så 1 sejr i 1 kamp ikke tæller som 100 %."""
    return ((o["winrate"] or 0) * o["games"] + 2.5) / (o["games"] + 5)


def team_analysis(classes):
    """Holdets sammensætning ud fra klientens champion-data (playstyleInfo m.m.).
    Tallene er 0-1 (andel af det maksimale for 5 champions) og ikke en absolut sandhed.
    "flags" er rådene som nøgler - brugerfladen skriver teksten på det valgte sprog."""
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
    damage = sum(c["damage"] for c in classes) / (3 * n)
    flags = []
    if frontline == 0:
        flags.append("frontline")
    if n >= 3 and ap / dmg_total < .25:
        flags.append("allAd")
    elif n >= 3 and ad / dmg_total < .25:
        flags.append("allAp")
    if engage < .4:
        flags.append("engage")
    if utility < .3:
        flags.append("utility")
    # Teksten bruges af den klassiske brugerflade; den nye skriver selv ud fra "flags".
    words = {"frontline": "mangler frontline", "allAd": "har næsten kun AD-skade (fjenden kan nøjes med armor)",
             "allAp": "har næsten kun AP-skade (fjenden kan nøjes med magic resist)",
             "engage": "har lidt engage og crowd control", "utility": "har lidt utility og heal/skjold"}
    advice = [words[f] for f in flags]
    if advice:
        text = "Jeres hold " + (", ".join(advice[:-1]) + " og " + advice[-1] if len(advice) > 1 else advice[0]) + "."
    else:
        text = "Jeres hold ser balanceret ud."
    if n < 5:
        text += f" (Bygger på {n} af 5 champions.)"
    return {"count": n, "frontline": frontline, "tank": round(tank, 2), "ad": round(ad / dmg_total, 2),
            "ap": round(ap / dmg_total, 2), "engage": round(engage, 2), "utility": round(utility, 2),
            "damage": round(damage, 2), "flags": flags, "advice": text}


def all_ids(st):
    ids = [cid for _, section in st.get("sections", []) for cid in section]
    return ids + st.get("overview", [])


def make_handler(backend):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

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
            src = backend.source
            try:
                if path == "/api/state":
                    return self.json(backend.state)
                if path == "/api/static":
                    return self.json(backend.static())
                m = re.fullmatch(r"/api/champ/(\d+)", path)
                if m:
                    return self.json(backend.champ_details(int(m[1])))
                if path == "/api/dashboard":
                    return self.json(backend.dashboard())
                if path == "/api/matches":
                    return self.json({"matches": backend.all_matches(backend.mode), "modes": core.MODE_NAMES})
                m = re.fullmatch(r"/api/match/(\d+)", path)
                if m:
                    return self.json(backend.match_detail(int(m[1])))
                if path == "/api/postgame":
                    return self.json(backend.postgame_details())
                if path == "/api/friends":
                    return self.json(backend.friends.list())
                m = re.fullmatch(r"/api/friend/([\w-]+)", path)
                if m:
                    return self.json(backend.friends.friend(m[1]))
                if path == "/api/achievements":
                    return self.json({"achievements": backend.ach[backend.mode], "rank": backend.rank(backend.mode)})
                m = re.fullmatch(r"/img/icon/(\d+)", path)
                if m:
                    return self.send(src.icon(int(m[1])), "image/png", cache=True)
                m = re.fullmatch(r"/img/(splash|full|load|tile)/(\d+)/(\d+)", path)
                if m:
                    return self.send(src.art(m[1], int(m[2]), int(m[3]) or None), "image/jpeg", cache=True)
                m = re.fullmatch(r"/img/mode/(aram|sr|aram-icon|sr-icon)", path)
                if m:
                    return self.send(src.mode_art(m[1]), "image/png" if m[1].endswith("icon") else "image/jpeg", cache=True)
                m = re.fullmatch(r"/img/item/(\d+)", path)
                if m:
                    return self.send(src.item_icon(m[1]), "image/png", cache=True)
                m = re.fullmatch(r"/img/profile/(\d+)", path)
                if m:
                    return self.send(src.profile_icon(int(m[1])), "image/jpeg", cache=True)
                # Patch notes ligger ét sted (i den klassiske mappe) og bruges af begge brugerflader.
                if path == "/shared/patchnotes.js":
                    path = "/js/patchnotes.js"
                    web = WEB_DIRS["classic"]
                else:
                    web = WEB_DIRS[backend.ui]
                # Statiske filer fra den valgte brugerflades mappe
                name = "index.html" if path == "/" else path.lstrip("/")
                full = os.path.normpath(os.path.join(web, name))
                if full.startswith(web) and os.path.isfile(full):
                    with open(full, "rb") as f:
                        ext = os.path.splitext(full)[1]
                        return self.send(f.read(), CONTENT_TYPES.get(ext, "application/octet-stream"),
                                         cache=ext in (".woff2", ".png"))
            except Exception:
                pass
            self.send(b"not found", "text/plain", code=404)

        def do_POST(self):
            length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(length) if length else b""
            if self.path not in ("/api/settings", "/api/update", "/api/update-check", "/api/friends", "/api/profile",
                                 "/api/bug", "/api/open") \
                    or self.headers.get("X-Token") != backend.token:
                return self.send(b"forbidden", "text/plain", code=403)
            if self.path == "/api/friends":
                try:
                    return self.json(backend.friends.action(json.loads(body or b"{}")))
                except Exception as e:
                    return self.send(str(e).encode(), "text/plain", code=400)
            if self.path == "/api/profile":
                try:
                    out = backend.profile.action(json.loads(body or b"{}"))
                    backend.state = dict(backend.state, profile=out["profile"])
                    return self.json(out)
                except Exception as e:
                    return self.send(str(e).encode(), "text/plain", code=400)
            if self.path in ("/api/bug", "/api/open"):
                try:
                    data = json.loads(body or b"{}")
                    return self.json(backend.report_bug(data) if self.path == "/api/bug" else backend.open_link(data.get("link")))
                except Exception as e:
                    return self.send(str(e).encode(), "text/plain", code=400)
            if self.path == "/api/update-check":
                result = backend.updater.check()
                return self.json({"result": result, "update": backend.updater.public(), "version": core.VERSION})
            if self.path == "/api/update":
                backend.updater.start(backend.quit_for_update)
                return self.json({"update": backend.updater.public()})
            try:
                backend.apply_settings(json.loads(body or b"{}"))
                self.json(backend.state)
            except Exception as e:
                self.send(str(e).encode(), "text/plain", code=400)

    return Handler


# ---------------------------------------------------------------- kun én app ad gangen

MUTEX_NAME = "Local\\ARAMMasteryApp"

# Adresser, appen selv må åbne i browseren (se Backend.open_link).
LINKS = {
    "source": "https://github.com/LordDingoo/aram-mastery",
    "privacy": "https://github.com/LordDingoo/aram-mastery/blob/main/PRIVACY.md",
    "releases": "https://github.com/LordDingoo/aram-mastery/releases",
}
_kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
_kernel32.CreateMutexW.restype = ctypes.c_void_p
_kernel32.CloseHandle.argtypes = [ctypes.c_void_p]


def single_instance(wait_seconds=0.0):
    """Returnerer mutex-håndtaget, eller None hvis en anden ARAM Mastery stadig kører.
    Efter en opdatering (--after-update) ventes der, til den gamle version har sluppet den."""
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
    """Mørk titellinje på Windows 10/11 i appens egen baggrundsfarve."""
    try:
        hwnd = window.native.Handle.ToInt64()
        on = ctypes.c_int(1)
        ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(on), 4)
        color = ctypes.c_int(0x100805)   # #050810 som COLORREF (0x00BBGGRR)
        ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 35, ctypes.byref(color), 4)
        text = ctypes.c_int(0x6EAAC8)    # guld titel-tekst (#c8aa6e)
        ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 36, ctypes.byref(text), 4)
    except Exception:
        pass


def arg_after(flag):
    if flag in sys.argv:
        i = sys.argv.index(flag)
        if i + 1 < len(sys.argv):
            return sys.argv[i + 1]
    return None


def main():
    demo = "--demo" in sys.argv
    serve = arg_after("--serve")
    if not demo and not serve:   # demo-tilstand må gerne køre ved siden af (til udvikling)
        if single_instance(wait_seconds=60 if "--after-update" in sys.argv else 0) is None:
            focus_running_app()
            return
    source = core.DemoSource() if demo else core.LiveSource()
    backend = Backend(source)
    if serve:
        # Kun serveren: åbn adressen i en browser. Fast token, så siden kan genindlæses.
        backend.token = "dev"
        server = ThreadingHTTPServer(("127.0.0.1", int(serve)), make_handler(backend))
        print(f"http://127.0.0.1:{serve}/?t=dev", flush=True)
        server.serve_forever()
        return
    import webview
    # Fast port: sidens egne indstillinger (effekter, lyd, filtre) gemmes af browseren pr.
    # adresse, så med en ny tilfældig port ved hver start var de væk igen. Er porten optaget
    # (fx to åbne apps), bruges en tilfældig - så huskes de bare ikke den gang.
    class OnlyOne(ThreadingHTTPServer):
        allow_reuse_address = False   # ellers lader Windows to apps dele den samme port
    try:
        server = OnlyOne(("127.0.0.1", FIXED_PORT), make_handler(backend))
    except OSError:
        server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(backend))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    backend.url = f"http://127.0.0.1:{server.server_address[1]}/?t={backend.token}"
    width, height = backend.window_size()
    window = webview.create_window(f"ARAM Mastery {core.VERSION}", backend.url, width=width, height=height,
                                   min_size=MIN_SIZE, background_color="#050810", on_top=backend.on_top())
    backend.window = window
    window.events.shown += lambda: dark_titlebar(window)
    window.events.closing += backend.remember_size
    webview.start(private_mode=False, storage_path=os.path.join(core.DATA_DIR, "webview"))

if __name__ == "__main__":
    main()
