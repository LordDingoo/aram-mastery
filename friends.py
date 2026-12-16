"""Venner: slå andre spillere op og sammenlign dem med dig selv.

Kilden er League-klienten, som kan vise enhver spillers mastery og seneste 20 kampe (også
ARAM: Mayhem) - og din venneliste. Det kræver ingen nøgle. Appen gemmer vennernes ARAM-kampe,
så historikken vokser, hver gang de bliver opdateret. Findes der en Riot API-nøgle (se
riot.py), hentes ældre almindelige ARAM-kampe også derfra.

Siden findes både på ARAM- og Rift-siden: hver spiller har "games" (ARAM) og "rift" (Summoner's
Rift) og sin rang. Deler spilleren via appen, kommer begge dele fra serveren, og de nyeste
Rift-kampe suppleres fra klienten (en ældre app deler kun ARAM).

Alt hentes i en baggrundstråd; siden får det, der ligger klar, og tegner sig om, når
"friendsRev" i tilstanden stiger.

Filer i %LOCALAPPDATA%/ARAM Mastery/friends/:
  pinned_<mit puuid>.json   {"list": [puuid, ...]}        dem man følger
  p_<puuid>.json            profil, mastery og gemte kampe for én spiller
  games/<gameId>.json       alle 10 spillere i en kamp (til MVP/SVP)
"""

import hashlib
import os
import queue
import random
import threading
import time
import urllib.parse

import core
import insights
import riot
import stats
import updater

FOLDER = os.path.join(core.DATA_DIR, "friends")
STALE_SECONDS = 20 * 60          # så gammel må en vens data være, før den hentes igen
SCORE_SINCE = (3, 4, 0)       # første version med den nuværende score (insights.SCORE_VERSION 3)
RIOT_GAMES_PER_REFRESH = 60      # ældre ARAM-kampe pr. opdatering (ét kald pr. kamp)
ONLINE = ("chat", "away", "dnd", "mobile")


def detail_from(g):
    """Alle spillere i en kamp (klientens format) - som core.game_detail, men med puuid."""
    who = {pi["participantId"]: pi.get("player", {}) for pi in g.get("participantIdentities", [])}
    rift = core.game_kind(g) == "sr"
    players = []
    for p in g.get("participants", []):
        pl = who.get(p["participantId"], {})
        players.append(dict(core.detail_player(p, rift), puuid=pl.get("puuid"),
                            name=pl.get("gameName") or pl.get("summonerName") or "", tag=pl.get("tagLine") or ""))
    return {"gameId": g.get("gameId"), "duration": g.get("gameDuration", 0),
            "mode": core.RIFT_QUEUES[g["queueId"]] if rift else g.get("gameMode"),
            "time": g.get("gameCreation"), "players": players, "v": core.DETAIL_VERSION}


def same_player(p, prof):
    if p.get("puuid") and p["puuid"] == prof.get("puuid"):
        return True
    return bool(p.get("name")) and (p.get("name", "").lower(), p.get("tag", "").lower()) == \
        (prof.get("name", "").lower(), prof.get("tag", "").lower())


class Friends:
    def __init__(self, backend):
        self.b = backend
        self.rev = 0
        self.mem = {}              # puuid -> gemte data
        self.awards = {}           # (puuid, gameId) -> egne tal fra insights.award
        self.full = set()          # gameId'er, hvis detaljer har alle scorens tal
        self.busy = set()
        self.errors = {}
        self.queue = queue.Queue()
        self.chat = (0, [])        # (tidspunkt, vennelisten fra klienten)
        self.riot_queue = queue.Queue()
        threading.Thread(target=self.worker, daemon=True).start()
        threading.Thread(target=self.riot_worker, daemon=True).start()

    # ---- adgang

    def lcu(self):
        if self.b.demo:
            return None
        try:
            return self.b.source.asset_client()
        except Exception:
            return None

    def my_puuid(self):
        return getattr(self.b.source, "puuid", None)

    def bump(self):
        self.rev += 1

    # ---- lager

    def pinned(self):
        if self.b.demo:
            return list(self.demo())
        return list(core.load_json(os.path.join(FOLDER, f"pinned_{self.my_puuid()}.json")).get("list", []))

    def set_pinned(self, items):
        if not self.b.demo and self.my_puuid():
            core.save_json(os.path.join(FOLDER, f"pinned_{self.my_puuid()}.json"), {"list": items})
        self.bump()

    def data(self, puuid):
        if self.b.demo:
            return self.demo().get(puuid)
        if puuid not in self.mem:
            d = core.load_json(os.path.join(FOLDER, f"p_{puuid}.json"))
            if not d:
                return None
            self.mem[puuid] = d
        return self.mem[puuid]

    def store(self, puuid, d):
        self.mem[puuid] = d
        core.save_json(os.path.join(FOLDER, f"p_{puuid}.json"), d)

    def detail(self, game_id):
        return core.load_json(os.path.join(FOLDER, "games", f"{game_id}.json")) or None

    def has_full_detail(self, game_id):
        """Detaljerne er hentet og har alle de tal, scoren bruger (ældre filer mangler nogle)."""
        if game_id in self.full:
            return True
        if (self.detail(game_id) or {}).get("v", 1) >= core.DETAIL_VERSION:
            self.full.add(game_id)
            return True
        return False

    def has_detail(self, game_id):
        return os.path.isfile(os.path.join(FOLDER, "games", f"{game_id}.json"))

    # ---- hentning (baggrundstråd)

    def want(self, puuid, force=False):
        """Sætter en spiller i kø, hvis data mangler eller er gamle."""
        if self.b.demo or not puuid or puuid in self.busy:
            return
        d = self.data(puuid)
        # Hentet før Rift kom med: hent igen, så snart klienten er der
        new = d and "rift" not in d and self.lcu()
        if not force and d and not new and time.time() - d.get("fetched", 0) < STALE_SECONDS:
            return
        if not self.lcu() and not (d and riot.available()) and not self.b.share.can_read():
            return                                  # intet at hente fra lige nu
        self.busy.add(puuid)
        self.queue.put(puuid)
        self.bump()

    def worker(self):
        while True:
            puuid = self.queue.get()
            try:
                self.refresh(puuid)
                self.errors.pop(puuid, None)
            except Exception as e:
                self.errors[puuid] = str(e)
            self.busy.discard(puuid)
            self.bump()

    def refresh(self, puuid):
        lcu = self.lcu()
        d = dict(self.data(puuid) or {"profile": {"puuid": puuid}, "mastery": {}, "games": {}})
        games = dict(d.get("games", {}))
        # Har spilleren selv appen og deler, kommer alt fra delingsserveren: hele historikken,
        # også når League er lukket. Ellers fra klienten (seneste 20 kampe).
        srv = self.b.share.profile(puuid)
        if srv:
            # Kun spillerens egne kampe fra serveren, så tallene er de samme, som spilleren selv
            # ser. Kampe hentet tidligere fra klienten eller Riots API blandes ikke i.
            shared = {str(g["id"]): g for g in srv.get("gameList", [])}
            games = shared or games                  # nyoprettet profil uden kampe endnu: behold de gamle
            d.update(profile=dict(srv["profile"], puuid=puuid), mastery=srv.get("mastery", {}), games=games,
                     fetched=time.time(), shared=True, extra=srv.get("extra") or {}, sharedAt=srv.get("updated"))
            rift = {str(g["id"]): g for g in srv.get("riftList") or []}
            if rift:
                d["rift"] = dict(d.get("rift", {}), **rift)
            d["riftShared"] = bool(rift)
            self.store(puuid, d)
            if lcu:
                self.bump()
                self.refresh_recent(puuid, d, lcu, aram=False)
            return
        d["shared"] = d["riftShared"] = False
        if lcu:
            s = lcu.get(f"/lol-summoner/v2/summoners/puuid/{puuid}")
            d["profile"] = {"puuid": puuid, "name": s.get("gameName") or s.get("displayName") or "",
                            "tag": s.get("tagLine") or "", "icon": s.get("profileIconId"),
                            "level": s.get("summonerLevel"), "private": s.get("privacy") == "PRIVATE"}
            try:
                rows = lcu.get(f"/lol-champion-mastery/v1/{puuid}/champion-mastery")
                d["mastery"] = {str(m["championId"]): [m.get("championLevel", 0), m.get("championPoints", 0)] for m in rows}
            except Exception:
                pass
            d["games"] = games
            self.refresh_recent(puuid, d, lcu)
        self.riot_queue.put(puuid)

    def refresh_recent(self, puuid, d, lcu, aram=True):
        """De seneste 20 kampe fra klienten og spillerens rang. aram=False: spilleren deler via
        appen, så ARAM-kampene kommer fra serveren, og her hentes kun de Rift-kampe, der mangler."""
        games, rift = dict(d.get("games", {})), dict(d.get("rift", {}))
        try:
            recent = lcu.get(f"/lol-match-history/v1/products/lol/{puuid}/matches?begIndex=0&endIndex=19")
            for g in recent["games"]["games"]:
                gid, kind = str(g.get("gameId")), core.game_kind(g)
                try:
                    if kind == "aram" and aram and gid not in games:
                        games[gid] = core.trim_match(g)
                    elif kind == "sr" and gid not in rift and not core.is_remake(g):
                        rift[gid] = core.trim_rift(g)
                except (KeyError, IndexError, TypeError):
                    pass
        except Exception:
            pass                                     # skjult kamphistorik: mastery vises stadig
        try:
            d["ranked"] = core.ranked_trim(lcu.get(f"/lol-ranked/v1/ranked-stats/{puuid}").get("queueMap", {}))
        except Exception:
            pass
        d.update(games=games, rift=rift, fetched=time.time())
        self.store(puuid, d)
        self.bump()
        # Alle 10 spillere i hver kamp (til MVP/SVP), nyeste først
        # (også dem, der blev hentet, før scoren fik brug for flere tal)
        rows = [*(games.values() if aram else ()), *rift.values()]
        missing = sorted((g for g in rows if "score" not in g and not self.has_full_detail(g["id"])), key=lambda g: -g["time"])
        for n, g in enumerate(missing[:40], 1):
            try:
                core.save_json(os.path.join(FOLDER, "games", f"{g['id']}.json"),
                               detail_from(lcu.get(f"/lol-match-history/v1/games/{g['id']}")))
            except Exception:
                continue
            for key in [k for k in self.awards if k[1] == g["id"]]:
                del self.awards[key]                 # scoren regnes om med de nye tal
            if n % 8 == 0:
                self.bump()
        self.bump()

    def riot_worker(self):
        """Riots API er langsomt (ét kald pr. kamp med pause imellem), så det kører i sin egen
        tråd og forsinker ikke hentningen fra klienten."""
        while True:
            puuid = self.riot_queue.get()
            try:
                d = self.data(puuid)
                if d and not d.get("shared") and riot.available() and d["profile"].get("name"):
                    self.riot_backfill(puuid, d)
            except Exception:
                pass
            self.bump()

    def riot_backfill(self, puuid, d):
        """Ældre almindelige ARAM-kampe fra Riots API. Riots puuid er bundet til nøglen, så
        det slås op igen, hvis nøglen er skiftet."""
        prof = d["profile"]
        kh = hashlib.sha1(riot.key().encode()).hexdigest()[:10]
        r = d.get("riot") or {}
        if r.get("key") != kh:
            acc = riot.account(prof["name"], prof["tag"])
            if not acc:
                return
            reg = riot.get("europe", f"/riot/account/v1/region/by-game/lol/by-puuid/{acc['puuid']}") or {}
            r = {"key": kh, "puuid": acc["puuid"], "cluster": riot.CLUSTERS.get(reg.get("region", "euw1"), "europe")}
        games, new = d.get("games", {}), {}
        ids = riot.aram_ids(r["puuid"], r["cluster"])
        todo = [i for i in ids if i.split("_")[-1] not in games][:RIOT_GAMES_PER_REFRESH]
        r["known"] = len(ids)

        def save():
            # Klient-tråden kan have gemt nyt imens: læg kun de nye kampe oven i det nyeste
            cur = dict(self.data(puuid) or d)
            if cur.get("shared"):                    # deler nu via appen: serverens kampe gælder
                return
            cur.update(games=dict(cur.get("games", {}), **new), riot=r)
            self.store(puuid, cur)
            self.bump()
        for n, mid in enumerate(todo, 1):
            if not riot.available():
                break
            g = riot.match(mid, r["cluster"])
            if not g:
                continue
            mine = next((p for p, pi in zip(g["participants"], g["participantIdentities"])
                         if pi["player"].get("puuid") == r["puuid"]), None)
            if not mine:
                continue
            new[str(g["gameId"])] = core.trim_match(dict(g, participants=[mine]))
            if not self.has_detail(g["gameId"]):
                det = detail_from(g)
                for p in det["players"]:             # Riots puuid siger ikke klienten noget
                    p["puuid"] = puuid if p["puuid"] == r["puuid"] else None
                core.save_json(os.path.join(FOLDER, "games", f"{g['gameId']}.json"), det)
            if n % 10 == 0:
                save()
        save()

    # ---- beregning

    def games_of(self, puuid, d, kind="aram"):
        """Spillerens gemte kampe, nyeste først, med score/placering/MVP hvor detaljerne findes."""
        out = []
        for g in d.get("rift" if kind == "sr" else "games", {}).values():
            key = (puuid, g["id"])
            if "score" not in g and key not in self.awards:
                det = self.detail(g["id"])           # ikke hentet endnu: prøves igen næste gang
                if det:
                    players = [dict(p, me=same_player(p, d["profile"])) for p in det["players"]]
                    try:
                        a = insights.award(dict(det, players=players))
                    except Exception:
                        a = None
                    self.awards[key] = a["me"] if a else None
            out.append(dict(g, **(self.awards.get(key) or {})))
        return sorted(out, key=lambda g: -g["time"])

    def mastery_stats(self, levels):
        """levels: {champion (tekst): [level, point]}"""
        target, total = core.TARGET_LEVEL, len(self.b.source.champs) or len(levels)
        rows = sorted(((int(c), lv, pts) for c, (lv, pts) in levels.items()), key=lambda r: -r[2])
        hist = [0] * 11
        for _, lv, _ in rows:
            hist[min(lv, 10)] += 1
        hist[0] += max(0, total - len(rows))
        return {"done": sum(1 for _, lv, _ in rows if lv >= target), "total": total, "target": target,
                "points": sum(p for _, _, p in rows), "played": sum(1 for _, lv, _ in rows if lv >= 1),
                "avgLevel": sum(lv for _, lv, _ in rows) / total if total else 0,
                "levelSum": sum(lv for _, lv, _ in rows), "hist": hist,
                "top": [{"id": c, "level": lv, "points": p} for c, lv, p in rows[:12]]}

    def build(self, profile, levels, games, kind="aram", ranked=None):
        table = stats.champ_table(games)
        champs = sorted(({"champ": c, "games": s["games"], "winrate": s["winrate"], "kda": s["kda"],
                          "avgDmg": s["avgDmg"]} for c, s in table.items()), key=lambda r: (-r["games"], -r["winrate"]))
        mins = sum(g["dur"] for g in games) / 60
        return {"profile": profile, "mastery": self.mastery_stats(levels), "levels": levels,
                "summary": stats.summary(games), "radar": insights.spider(games, kind), "streak": stats.streaks(games),
                "awards": insights.award_stats(games), "champs": champs[:8], "games": games[:40],
                "perMin": {"dmg": sum(g["dmg"] for g in games) / mins, "gold": sum(g.get("gold", 0) for g in games) / mins} if mins else None,
                "form": [bool(g["win"]) for g in games[:12]][::-1],
                "modes": sorted({g.get("mode") or "ARAM" for g in games}),
                **({"rift": insights.rift_summary(games), "ranked": ranked or {}} if kind == "sr" else {})}

    def view(self, puuid):
        d = self.data(puuid)
        if not d:
            return None
        kind = self.b.mode
        saved = d.get("rift" if kind == "sr" else "games", {})
        out = self.build(d["profile"], d.get("mastery", {}), self.games_of(puuid, d, kind), kind, d.get("ranked"))
        # En ven, der deler fra en version før den nuværende score (3.4.0), har scorer i en
        # anden skala. MVP/SVP og placeringer vises stadig, men selve tallene skjules, indtil
        # vennen har opdateret, og appen har sendt kampene igen.
        version = (d.get("extra") or {}).get("version") if d.get("shared") else None
        if kind == "aram" and version and updater.version_tuple(version) < SCORE_SINCE:
            out["awards"] = dict(out["awards"], avgScore=None, avgScoreWin=None, avgScoreLoss=None)
            out["games"] = [dict(g, score=None) if g.get("score") is not None else g for g in out["games"]]
            out["oldScore"] = True
        out.update(fetched=d.get("fetched"), busy=puuid in self.busy, error=self.errors.get(puuid),
                   pending=sum(1 for g in saved.values() if "score" not in g and not self.has_detail(g["id"])) if not self.b.demo else 0,
                   riotKnown=(d.get("riot") or {}).get("known"), together=self.together(puuid),
                   shared=bool(d.get("shared")), riftShared=bool(d.get("riftShared")), extra=d.get("extra") if d.get("shared") else None,
                   sharedAt=d.get("sharedAt") if d.get("shared") else None)
        return out

    def me(self):
        src = self.b.source
        prof = dict(getattr(src, "me", None) or {}, puuid=self.my_puuid(), me=True)
        levels = {str(c): [m.get("championLevel", 0), m.get("championPoints", 0)] for c, m in src.mastery.items()}
        kind = self.b.mode
        return self.build(prof, levels, self.b.all_matches(kind), kind, src.ranked_stats() if kind == "sr" else None)

    def together(self, puuid):
        """Kampe, hvor spilleren var på dit hold (fra dine egne gemte kampe)."""
        try:
            mates = self.b.source.load_mates()
        except Exception:
            return None
        n = w = 0
        champs = {}
        for m in self.b.source.book(self.b.mode).values():
            p = next((p for p in mates.get(str(m["id"]), []) if p.get("puuid") == puuid), None)
            if p:
                n += 1
                w += int(bool(m["win"]))
                if p.get("champ"):
                    champs[p["champ"]] = champs.get(p["champ"], 0) + 1
        if not n:
            return None
        return {"games": n, "wins": w, "winrate": w / n, "topChamp": max(champs, key=champs.get) if champs else 0}

    @staticmethod
    def row(v):
        m, s, a, rift = v["mastery"], v["summary"], v["awards"], v.get("rift") or {}
        roles = rift.get("roles") or {}
        return {"ranked": (v.get("ranked") or {}).get("SOLO"), "csMin": rift.get("csMin"), "visionMin": rift.get("visionMin"),
                "role": max(roles, key=lambda p: roles[p]["games"]) if roles else None,
                "puuid": v["profile"].get("puuid"), "name": v["profile"].get("name", ""), "tag": v["profile"].get("tag", ""),
                "icon": v["profile"].get("icon"), "level": v["profile"].get("level"), "me": bool(v["profile"].get("me")),
                "done": m["done"], "total": m["total"], "points": m["points"], "levelSum": m["levelSum"],
                "played": m["played"], "top": [t["id"] for t in m["top"][:3]],
                "games": s["games"], "winrate": s.get("winrate"), "kda": s.get("kda"), "form": v["form"],
                "mvp": a.get("mvp", 0), "svp": a.get("svp", 0), "avgScore": a.get("avgScore"),
                "busy": v.get("busy", False), "fetched": v.get("fetched"), "together": v.get("together"),
                "shared": v.get("shared", False),
                # Den version af appen, spilleren sidst delte fra (kun dem, der deler)
                "version": (v.get("extra") or {}).get("version") if v.get("shared") else None}

    def latest(self, versions=()):
        """Den nyeste version, appen kender til: sin egen, en opdatering der venter, eller en
        nyere, som en ven allerede kører."""
        known = [core.VERSION, (self.b.updater.info or {}).get("version"), *versions]
        return max((v for v in known if v), key=updater.version_tuple)

    # ---- til siden

    def chat_friends(self):
        """Vennelisten fra klienten (højst hvert 20. sekund)."""
        lcu = self.lcu()
        if not lcu:
            return self.chat[1]
        if time.time() - self.chat[0] > 20:
            try:
                rows = lcu.get("/lol-chat/v1/friends")
                self.chat = (time.time(), [
                    {"puuid": f["puuid"], "name": f.get("gameName") or f.get("name") or "", "tag": f.get("gameTag") or "",
                     "icon": f.get("icon") if (f.get("icon") or 0) >= 0 else None,
                     "online": f.get("availability") in ONLINE, "state": f.get("availability"),
                     "inLol": f.get("product") == "league_of_legends"}
                    for f in rows if f.get("puuid") and f.get("gameName")])
            except Exception:
                self.chat = (time.time(), self.chat[1])
        return self.chat[1]

    def list(self):
        pinned = self.pinned()
        rows, waiting = [], []
        for p in pinned:
            self.want(p)
            v = self.view(p)
            if v:
                rows.append(self.row(v))
            else:
                waiting.append({"puuid": p, "busy": p in self.busy, "error": self.errors.get(p)})
        chat = self.chat_friends()
        names = {f["puuid"]: f for f in chat}
        for w in waiting:
            w.update({k: names.get(w["puuid"], {}).get(k) for k in ("name", "tag", "icon")})
        have = set(pinned)
        try:
            # Folk man spiller med - fra begge sider, så listen er den samme på ARAM og Rift
            mates = stats.teammates(self.b.all_matches("aram") + self.b.all_matches("sr"), self.b.source.load_mates(), min_games=2, recent=10 ** 6)
        except Exception:
            mates = []
        by_name = {}
        try:
            for game in self.b.source.load_mates().values():
                for p in game:
                    by_name[(p.get("name"), p.get("tag"))] = p.get("puuid")
        except Exception:
            pass
        played = [dict(puuid=by_name.get((m["name"], m["tag"])), name=m["name"], tag=m["tag"], games=m["games"],
                       winrate=m["winrate"], topChamp=m["topChamp"]) for m in mates]
        played = [dict(m, online=names.get(m["puuid"], {}).get("online", False))
                  for m in played if m["puuid"] and m["puuid"] not in have][:12]
        shown = {m["puuid"] for m in played}
        # Hvem af dem har appen? De står forrest - dem kan man se hele historikken for.
        app = self.b.share.lookup([f["puuid"] for f in chat] + [m["puuid"] for m in played])
        played = [dict(m, app=m["puuid"] in app) for m in played]
        sugg = sorted((dict(f, app=f["puuid"] in app) for f in chat if f["puuid"] not in have and f["puuid"] not in shown),
                      key=lambda f: (not f["app"], not f["inLol"], not f["online"], f["name"].lower()))
        return {"me": dict(self.row(self.me()), version=core.VERSION), "friends": rows, "waiting": waiting,
                "suggestions": sugg, "played": played, "latest": self.latest(r.get("version") for r in rows),
                "clientOnline": bool(self.lcu()) or self.b.demo, "riotKey": riot.available(), "target": core.TARGET_LEVEL,
                "sharing": self.b.share.can_read()}

    def friend(self, puuid):
        self.want(puuid)
        v = self.view(puuid)
        base = {"pinned": puuid in self.pinned(), "me": self.me(), "clientOnline": bool(self.lcu()) or self.b.demo,
                "latest": self.latest([((v or {}).get("extra") or {}).get("version")])}
        if not v:
            f = next((f for f in self.chat[1] if f["puuid"] == puuid), {})
            return dict(base, loading=True, busy=puuid in self.busy, error=self.errors.get(puuid),
                        profile={"puuid": puuid, "name": f.get("name", ""), "tag": f.get("tag", ""), "icon": f.get("icon")})
        return dict(base, **v)

    def lookup(self, riot_id):
        """puuid for "Navn#TAG" via klienten. Kaster ValueError med en nøgle til fejlteksten."""
        lcu = self.lcu()
        if not lcu:
            raise ValueError("offline")
        name, _, tag = riot_id.strip().partition("#")
        name, tag = name.strip(), tag.strip()
        if not name or not tag:
            raise ValueError("format")
        for f in self.chat[1]:                       # allerede på vennelisten?
            if (f["name"].lower(), f["tag"].lower()) == (name.lower(), tag.lower()):
                return f["puuid"]
        q = urllib.parse.quote
        for path in (f"/lol-summoner/v1/alias/lookup?gameName={q(name)}&tagLine={q(tag)}",
                     f"/lol-summoner/v1/summoners?name={q(name + '#' + tag)}"):
            try:
                s = lcu.get(path)
                if s and s.get("puuid"):
                    return s["puuid"]
            except Exception:
                continue
        raise ValueError("notfound")

    def action(self, data):
        """POST /api/friends: {add: puuid | "Navn#TAG"} | {remove: puuid} | {refresh: puuid | "all"}"""
        if self.b.demo:
            return {"ok": True}
        pinned = self.pinned()
        if data.get("add"):
            who = str(data["add"])
            try:
                puuid = self.lookup(who) if "#" in who else who
            except ValueError as e:
                return {"ok": False, "error": str(e)}
            if puuid == self.my_puuid():
                return {"ok": False, "error": "self"}
            if puuid not in pinned:
                self.set_pinned(pinned + [puuid])
            self.want(puuid)
            return {"ok": True, "puuid": puuid}
        if data.get("remove"):
            self.set_pinned([p for p in pinned if p != data["remove"]])
        if data.get("refresh"):
            for p in (pinned if data["refresh"] == "all" else [data["refresh"]]):
                self.want(p, force=True)
        return {"ok": True}

    # ---- demo: opdigtede venner, så siden kan ses uden klienten

    DEMO_NAMES = [("Bridge Troll", "ARAM"), ("Poro Enjoyer", "EUW"), ("Snowball King", "HIT"),
                  ("Nexus Ninja", "0001"), ("Ice Queen", "FROST"), ("Kite Runner", "ADC")]

    def demo(self):
        if hasattr(self, "demo_data"):
            return self.demo_data
        champs = list(self.b.source.champs)
        out = {}
        for n, (name, tag) in enumerate(self.DEMO_NAMES):
            rnd = random.Random(n + 11)
            skill = rnd.uniform(.35, 1.1)
            levels = {}
            for c in champs:
                if rnd.random() < .12:
                    continue
                lv = min(30, max(1, int(rnd.gauss(6.5 * skill + 1, 3.2))))
                levels[str(c)] = [lv, lv * 7600 + rnd.randint(0, 6000)]
            mains = rnd.sample(champs, 7)
            games, now = {}, int(time.time() * 1000)
            for i in range(rnd.randint(14, 26)):
                win = rnd.random() < .42 + .14 * skill
                k, d, a = rnd.randint(3, 22), rnd.randint(3, 15), rnd.randint(8, 42)
                score = round(rnd.uniform(36, 56) + (6 if win else 0) + rnd.random() * 9, 1)
                rank = max(1, min(5, int(6.2 - (score - 34) / 7)))
                games[str(9000 + n * 100 + i)] = {
                    "id": 9000 + n * 100 + i, "champ": rnd.choice(mains), "time": now - i * rnd.randint(5, 30) * 3600000,
                    "dur": rnd.randint(780, 1500), "mode": rnd.choice(["KIWI", "KIWI", "ARAM"]), "win": win, "k": k, "d": d, "a": a,
                    "dmg": rnd.randint(18000, 72000), "taken": rnd.randint(15000, 70000), "heal": rnd.randint(1500, 26000),
                    "gold": rnd.randint(11000, 22000), "lvl": 18, "items": [3078, 3153, 6333, 3071, 3111, 3026, 0],
                    "double": rnd.randint(0, 3), "triple": int(rnd.random() < .3), "quadra": int(rnd.random() < .08), "penta": 0,
                    "score": score, "rank": rank, "of": 5, "place": max(1, min(10, rank * 2 - int(win))), "players": 10,
                    "award": ("mvp" if win else "svp") if rank == 1 else None, "kp": rnd.uniform(.4, .8),
                    "dmgShare": rnd.uniform(.12, .32), "goldShare": rnd.uniform(.16, .25), "takenShare": rnd.uniform(.1, .32),
                    "topDmg": rank == 1, "topDmgGame": False}
            out[f"demo-{n}"] = {"profile": {"puuid": f"demo-{n}", "name": name, "tag": tag, "icon": 4560 + n * 3, "level": rnd.randint(90, 640)},
                                "mastery": levels, "games": games, "fetched": time.time()}
            # Rift: en hovedrolle, lidt af de andre, og en rang (den sidste har ingen af delene)
            main, tiers = core.POSITIONS[n % 5], ["GOLD", "PLATINUM", "SILVER", "EMERALD", "BRONZE"]
            rift = {}
            for i in range(0 if n == 5 else rnd.randint(6, 18)):
                pos = main if rnd.random() < .7 else rnd.choice(core.POSITIONS)
                sup, win, dur = pos == "UTILITY", rnd.random() < .4 + .16 * skill, rnd.randint(1250, 2300)
                mins, gid, rank = dur / 60, 800000 + n * 100 + i, rnd.randint(1, 5)
                rift[str(gid)] = {
                    "id": gid, "champ": rnd.choice(mains[:4]), "time": now - i * rnd.randint(8, 40) * 3600000, "dur": dur, "map": 11, "pos": pos,
                    "mode": rnd.choice(["SOLO", "SOLO", "FLEX", "NORMAL", "SWIFT"]), "win": win, "k": rnd.randint(0, 12), "d": rnd.randint(1, 9),
                    "a": rnd.randint(8, 20) if sup else rnd.randint(2, 11), "dmg": int(mins * rnd.randint(300, 1100)), "taken": int(mins * 700), "heal": 3000,
                    "gold": int(mins * (300 if sup else rnd.randint(360, 470))), "lvl": 15, "items": [3078, 3153, 6333, 3071, 3111, 0, 3340],
                    "double": rnd.randint(0, 2), "triple": 0, "quadra": 0, "penta": 0, "cs": int(mins * (1.2 if sup else rnd.uniform(5, 8.6))),
                    "vision": int(mins * (2.3 if sup else rnd.uniform(.5, 1.2))), "score": round(rnd.uniform(38, 66) + (4 if win else 0), 1), "rank": rank, "of": 5,
                    "place": max(1, min(10, rank * 2 - int(win))), "players": 10, "award": ("mvp" if win else "svp") if rank == 1 else None,
                    "kp": .5, "dmgShare": .2, "goldShare": .2, "takenShare": .2, "topDmg": rank == 1, "topDmgGame": False}
            out[f"demo-{n}"].update(rift=rift, ranked={} if n == 5 else {
                "SOLO": {"tier": tiers[n], "division": ["II", "IV", "I", "III", "I"][n], "lp": rnd.randint(0, 99), "wins": rnd.randint(8, 90), "provisional": False}})
            if n < 4:                                # fire af dem deler via appen, én på en ældre version
                out[f"demo-{n}"].update(shared=True, extra={"version": "3.1.0" if n == 2 else core.VERSION})
        self.demo_data = out
        return out
