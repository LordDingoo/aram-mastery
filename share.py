"""Deling: sender spillerens egne tal til delingsserveren (server/server.py) og henter andres.

Slået til som standard, men intet sendes, før appen har vist beskeden om det
(indstillingen "share_notice"). Slås det fra under Indstillinger, slettes profilen på serveren.

Det, der sendes, er kun spillerens egne tal: Riot ID, ikon, level, mastery pr. champion,
achievement-tal og de gemte ARAM- og Rift-kampe (egne tal og score - ingen andre spilleres navne).
Rift-kampe kom til senere og sendes først, når beskeden om dem er vist ("share_notice_rift").

Nøglen fra serveren ligger i share_<puuid>.json i datamappen sammen med en liste over, hvad
der allerede er sendt.
"""

import gzip
import hashlib
import json
import os
import threading
import time
import urllib.error
import urllib.request

import core
import insights

SERVER = os.environ.get("ARAM_MASTERY_SERVER", "https://kodeskuret.duckdns.org/aram-mastery")
SYNC_SECONDS = 45
BATCH = 300
LOOKUP_SECONDS = 300


class Share:
    def __init__(self, backend):
        self.b = backend
        self.status = "idle"         # idle | ok | offline
        self.sent_games = 0
        self.rift_wait = 0           # tidligst her prøves Rift-kampe igen, hvis serveren ikke kender dem
        self.lookups = {}            # puuid -> (tidspunkt, kort profil eller None)
        self.lock = threading.Lock()
        threading.Thread(target=self.worker, daemon=True).start()

    # ---- tilstand

    def enabled(self):
        s = self.b.settings
        return not self.b.demo and bool(s.get("share", True)) and bool(s.get("share_notice"))

    def puuid(self):
        return getattr(self.b.source, "puuid", None)

    def path(self):
        return os.path.join(core.DATA_DIR, f"share_{self.puuid()}.json")

    def state(self):
        if getattr(self, "state_for", None) != self.puuid():
            self.state_for = self.puuid()
            self.mem = core.load_json(self.path()) or {}
        return self.mem

    def save(self):
        core.save_json(self.path(), self.mem)

    def token(self):
        return self.state().get("token") if self.puuid() else None

    def public(self):
        return {"enabled": bool(self.b.settings.get("share", True)), "notice": bool(self.b.settings.get("share_notice")),
                "riftNotice": bool(self.b.settings.get("share_notice_rift")),
                "status": self.status, "games": self.sent_games}

    # ---- kald

    def call(self, method, path, data=None, token=None, timeout=20):
        headers = {"User-Agent": "aram-mastery/" + core.VERSION, "Accept-Encoding": "gzip"}
        body = None
        if data is not None:
            body = gzip.compress(json.dumps(data, separators=(",", ":")).encode(), 5)
            headers.update({"Content-Type": "application/json", "Content-Encoding": "gzip"})
        if token:
            headers["Authorization"] = "Bearer " + token
        req = urllib.request.Request(SERVER + path, data=body, headers=headers, method=method)
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            if r.headers.get("Content-Encoding") == "gzip":
                raw = gzip.decompress(raw)
            return json.loads(raw)

    # ---- afsendelse (baggrundstråd)

    def worker(self):
        while True:
            time.sleep(8)
            try:
                # Uden navn (en konto, appen kun kender fra gemte filer) sendes intet - ellers
                # blev navnet på serveren overskrevet med et tomt.
                if self.enabled() and self.puuid() and self.b.source.champs and (getattr(self.b.source, "me", None) or {}).get("name"):
                    with self.lock:
                        self.sync()
            except urllib.error.HTTPError as e:
                if e.code == 401:                    # profilen er slettet på serveren: start forfra
                    self.mem = {}
                    self.save()
                self.status = "offline"
            except Exception:
                self.status = "offline"
            time.sleep(SYNC_SECONDS)

    def my_profile(self):
        me = getattr(self.b.source, "me", None) or {}
        return {"name": me.get("name", ""), "tag": me.get("tag", ""), "icon": me.get("icon"), "level": me.get("level")}

    def sync(self):
        st, src = self.state(), self.b.source
        if not st.get("token"):
            # Hver installation får sin egen nøgle til kontoen, så den samme konto kan dele
            # fra flere computere. Hver League-konto har sin egen fil og sin egen profil.
            st.pop("taken", None)
            st["token"] = self.call("POST", "/register", {"puuid": self.puuid(), "profile": self.my_profile()})["token"]
            st["sent"], st["sentRift"] = {}, {}
            self.save()
        token = st["token"]
        rank = self.b.rank() if self.b.achievements else {}
        payload = {"profile": self.my_profile(),
                   "mastery": {str(c): [m.get("championLevel", 0), m.get("championPoints", 0)] for c, m in src.mastery.items()},
                   "extra": {"target": core.TARGET_LEVEL, "version": core.VERSION,
                             "achievements": [sum(a["level"] for a in self.b.achievements), sum(a["maxLevel"] for a in self.b.achievements)],
                             "rank": rank.get("name", ""), "rankEn": rank.get("nameEn", "")}}
        h = hashlib.sha1(json.dumps(payload, sort_keys=True).encode()).hexdigest()
        if h != st.get("profile"):
            self.call("POST", "/profile", payload, token)
            st["profile"] = h
            self.save()
        # Kampe: nye, dem der har fået score, siden de blev sendt (detaljerne hentes bagefter),
        # og dem der blev sendt med en ældre udgave af score-formlen
        self.send_games(st.setdefault("sent", {}), self.b.all_matches("aram"), "/games", token)
        if self.b.settings.get("share_notice_rift") and time.time() >= self.rift_wait:
            try:
                self.send_games(st.setdefault("sentRift", {}), self.b.all_matches("sr"), "/rift", token)
            except urllib.error.HTTPError as e:
                if e.code != 404:
                    raise
                self.rift_wait = time.time() + 3600       # serveren kender ikke Rift endnu: prøv igen senere
        self.sent_games = len(st["sent"]) + len(st.get("sentRift", {}))
        self.status = "ok"

    def send_games(self, sent, games, path, token):
        todo = [g for g in games if str(g["id"]) not in sent or ("score" in g and sent[str(g["id"])] != self.mark(g))]
        for i in range(0, len(todo), BATCH):
            part = todo[i:i + BATCH]
            self.call("POST", path, {"games": part}, token, timeout=40)
            for g in part:
                sent[str(g["id"])] = self.mark(g)
            self.save()

    @staticmethod
    def mark(g):
        """Hvad der blev sendt for en kamp: formlens version og scoren. Ændrer en af dem sig
        (ny formel, eller kampens detaljer er hentet igen med flere tal), sendes kampen igen."""
        return f"{insights.SCORE_VERSION}:{g['score']}" if "score" in g else False

    def stop(self):
        """Deling slået fra: slet profilen på serveren og glem nøglen."""
        def run():
            with self.lock:
                try:
                    if self.token():
                        self.call("DELETE", "/profile", token=self.token())
                except Exception:
                    pass
                if self.puuid():
                    self.mem = {}
                    self.save()
                self.status, self.sent_games = "idle", 0
        threading.Thread(target=run, daemon=True).start()

    # ---- læsning (kræver at man selv deler)

    def can_read(self):
        return self.enabled() and bool(self.token())

    def lookup(self, puuids):
        """{puuid: kort profil} for dem, der har appen. Svar huskes i fem minutter."""
        if not self.can_read():
            return {}
        now = time.time()
        ask = [p for p in puuids if p not in self.lookups or now - self.lookups[p][0] > LOOKUP_SECONDS]
        if ask:
            try:
                found = {p["puuid"]: p for p in self.call("POST", "/lookup", {"puuids": ask[:400]}, self.token(), timeout=8)["players"]}
                for p in ask[:400]:
                    self.lookups[p] = (now, found.get(p))
            except Exception:
                for p in ask:
                    self.lookups.setdefault(p, (now - LOOKUP_SECONDS + 30, None))     # prøv igen om lidt
        return {p: self.lookups[p][1] for p in puuids if p in self.lookups and self.lookups[p][1]}

    def profile(self, puuid):
        """Hele profilen med alle kampe - eller None, hvis spilleren ikke deler."""
        if not self.can_read():
            return None
        try:
            return self.call("GET", f"/profile/{puuid}", token=self.token())
        except urllib.error.HTTPError as e:
            if e.code == 404:
                self.lookups[puuid] = (time.time(), None)
            return None
        except Exception:
            return None
