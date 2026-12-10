"""Profilen: hvem der bruger appen, og hvilke League-konti der hører til.

En profil er enten en gæst (kun på denne computer) eller en rigtig profil med brugernavn,
e-mail og adgangskode på serveren (server/server.py), så navnet og listen af konti følger med
til andre computere. E-mailen bekræftes med en kode, før profilen oprettes. Begge slags kan
have flere League-konti:

  - Den konto, man er logget ind på i League, vælges altid selv - og knyttes til profilen
    første gang, appen ser den.
  - Man kan skifte til en anden konto på listen og se dens gemte data, fjerne en konto fra
    listen og flytte rundt på rækkefølgen.

Alt ligger i profile.json i datamappen: {mode, user, session, accounts, ops, selected}.
"ops" er ændringer, serveren ikke har fået endnu (appen virker også uden net); de sendes i
baggrunden, og serverens svar er derefter sandheden. Selve spildata ligger som altid pr.
konto på computeren og flyttes ikke af profilen.
"""

import json
import os
import re
import threading
import time
import urllib.error

import core

FILE = os.path.join(core.DATA_DIR, "profile.json")
SYNC_SECONDS = 20
PULL_SECONDS = 300
INFO = ("name", "tag", "icon", "level")
EMAIL = re.compile(r"[^@\s]{1,64}@[^@\s]{1,180}\.[^@\s.]{2,24}")
USERNAME = re.compile(r"[A-Za-z0-9_]{3,20}")
ERRORS = ("email", "password", "name", "name_taken", "taken", "wrong", "limited", "nomail", "code")


class Profile:
    def __init__(self, backend):
        self.b = backend
        self.lock = threading.RLock()
        self.live = None              # den konto League er logget ind på lige nu
        self.status = "idle"          # idle | ok | offline
        self.pulled = 0
        self.counts = {}              # puuid -> (mtime, antal gemte kampe)
        self.asked = set()            # konti, klienten er spurgt om navnet på
        self.d = self.demo_data() if backend.demo else self.load()
        if not backend.demo:
            # Den konto, man sidst selv valgte, vises igen - indtil League starter
            if self.d.get("selected") and self.find(self.d["selected"]):
                backend.source.view_puuid = self.d["selected"]
            threading.Thread(target=self.worker, daemon=True).start()

    # ---- gemt tilstand

    def load(self):
        d = core.load_json(FILE)
        if isinstance(d, dict) and "accounts" in d:
            d.setdefault("ops", [])
            return d
        # Første gang: de konti, appen allerede har gemt kampe for, nyeste først
        settings = core.load_settings()
        found = {}
        for root in (core.DATA_DIR, core.LEGACY_DIR):
            try:
                for f in os.listdir(root):
                    if f.startswith("matches_") and f.endswith(".json"):
                        p = f[len("matches_"):-len(".json")]
                        found[p] = max(found.get(p, 0), os.path.getmtime(os.path.join(root, f)))
            except OSError:
                pass
        last = settings.get("last_puuid")
        if last:
            found[last] = time.time()
        accounts = []
        for p in sorted(found, key=lambda p: -found[p]):
            me = settings.get("me") if p == last else None
            accounts.append(dict({k: (me or {}).get(k) for k in INFO}, puuid=p, added=int(found[p])))
        return {"mode": None, "user": None, "session": None, "accounts": accounts, "ops": [], "selected": None}

    def demo_data(self):
        mode = None if "--welcome" in __import__("sys").argv else "guest"
        accs = [("demo-1", "Demo", "ARAM", 4568, 412), ("demo-2", "Poro King", "EUW", 3587, 187), ("demo-3", "Snowball Fan", "EUNE", 5212, 64)]
        return {"mode": mode, "user": None, "session": None, "ops": [], "selected": None,
                "accounts": [{"puuid": p, "name": n, "tag": t, "icon": i, "level": lv, "added": 0} for p, n, t, i, lv in accs]}

    def save(self):
        if not self.b.demo:
            core.save_json(FILE, self.d)

    def find(self, puuid):
        return next((a for a in self.d["accounts"] if a["puuid"] == puuid), None)

    def info(self, puuid):
        """Navn, ikon og level for en konto på listen (til når dens gemte data vises)."""
        a = self.find(puuid)
        return {k: a.get(k) or ("" if k in ("name", "tag") else 0) for k in INFO} if a and a.get("name") else None

    def op(self, **op):
        """En ændring, serveren skal have (kun for rigtige profiler)."""
        if self.d["mode"] == "user":
            self.d["ops"].append(op)

    # ---- hvad League er logget ind på

    def track(self, live, me):
        """Kaldes efter hvert kig på klienten. En ny konto knyttes til profilen; navn, ikon og
        level holdes ved lige."""
        if self.b.demo:
            self.live = "demo-1"
            return
        self.live = live
        if not live or not me:
            return
        with self.lock:
            if self.d.get("selected") and not getattr(self.b.source, "view_puuid", None):
                self.d["selected"] = None        # League kører: dens konto er den valgte
                self.save()
            info = {k: me.get(k) for k in INFO}
            a = self.find(live)
            if not a:
                self.d["accounts"].append(dict(info, puuid=live, added=int(time.time())))
                self.op(op="add", puuid=live, info=info)
                self.save()
            elif any(a.get(k) != info[k] for k in INFO):
                a.update(info)
                self.op(op="info", puuid=live, info=info)
                self.save()

    def games(self, puuid):
        if self.b.demo:
            return {"demo-1": len(getattr(self.b.source, "matches", {}) or {}), "demo-2": 212, "demo-3": 37}.get(puuid, 0)
        best = 0
        for root in (core.DATA_DIR, core.LEGACY_DIR):
            path = os.path.join(root, f"matches_{puuid}.json")
            try:
                mt = os.path.getmtime(path)
            except OSError:
                continue
            if self.counts.get(path, (0, 0))[0] != mt:
                self.counts[path] = (mt, len(core.load_json(path) or {}))
            best = max(best, self.counts[path][1])
        return best

    def active(self):
        return getattr(self.b.source, "puuid", None) or ("demo-1" if self.b.demo else None)

    def public(self):
        d = self.d
        active = getattr(self, "demo_active", None) or self.active()
        accounts = [{"puuid": a["puuid"], "name": a.get("name") or "", "tag": a.get("tag") or "", "icon": a.get("icon") or 0,
                     "level": a.get("level") or 0, "games": self.games(a["puuid"]),
                     "live": a["puuid"] == self.live, "active": a["puuid"] == active} for a in d["accounts"]]
        return {"mode": d["mode"], "name": (d.get("user") or {}).get("name", ""), "email": (d.get("user") or {}).get("email", ""),
                "accounts": accounts, "live": self.live, "active": active,
                "sync": "pending" if d["ops"] and self.status != "offline" else self.status}

    # ---- handlinger fra siden

    def action(self, data):
        """{"do": ...} fra siden. Svarer {"ok": True} eller {"error": kode} - altid med profilen."""
        do = data.get("do")
        self.extra = {}
        fn = {"guest": self.guest, "signup": self.signup, "verify": self.verify, "login": self.login, "logout": self.logout,
              "select": self.select, "remove": self.remove, "order": self.order, "rename": self.rename,
              "password": self.password, "delete": self.delete, "reset-request": self.reset_request,
              "reset": self.reset}.get(do)
        try:
            with self.lock:
                err = fn(data) if fn else "unknown"
        except urllib.error.HTTPError as e:
            try:
                err = json.loads(e.read()).get("error") or "server"
            except Exception:
                err = "server"
            if err not in ERRORS:
                err = "server"
        except Exception:
            err = "offline"
        out = {"error": err} if err else dict(self.extra, ok=True)
        out["profile"] = self.public()
        return out

    def call(self, method, path, data=None, session=None):
        return self.b.share.call(method, path, data, session, timeout=15)

    def guest(self, data):
        self.d.update(mode="guest", user=None, session=None, ops=[])
        self.save()

    def check(self, data, name=False):
        if name and not USERNAME.fullmatch(str(data.get("name") or "").strip()):
            return "name"
        email = str(data.get("email") or "").strip().lower()
        if not EMAIL.fullmatch(email):
            return "email"
        if not 8 <= len(str(data.get("password") or "")) <= 200:
            return "password"

    def my_accounts(self):
        return [{"puuid": a["puuid"], "info": {k: a.get(k) for k in INFO}} for a in self.d["accounts"]]

    def signup(self, data):
        """Opretter profilen - eller beder først om koden fra mailen ("verify")."""
        err = self.check(data, name=True)
        if err:
            return err
        if self.b.demo:
            self.demo_signup = {"email": data["email"].strip().lower(), "name": data["name"].strip()}
            r = {"verify": True}
        else:
            r = self.call("POST", "/account/signup", {"email": data["email"], "password": data["password"],
                                                      "name": data["name"].strip(), "accounts": self.my_accounts()})
        if r.get("verify"):
            self.extra = {"verify": True}
        else:
            self.signed_in(r)

    def verify(self, data):
        """Koden fra mailen: nu oprettes profilen."""
        if self.b.demo:
            r = {"session": "demo", "account": dict(getattr(self, "demo_signup", {"email": "demo@example.com", "name": "Demo"}), id=1, accounts=None)}
        else:
            r = self.call("POST", "/account/verify", {"email": data.get("email"), "code": data.get("code"), "accounts": self.my_accounts()})
        self.signed_in(r)

    def login(self, data):
        """Med e-mail eller brugernavn."""
        who = str(data.get("email") or "").strip()
        if not who or not data.get("password"):
            return "wrong"
        if self.b.demo:
            r = {"session": "demo", "account": {"id": 1, "email": who if "@" in who else who.lower() + "@example.com", "name": who.split("@")[0][:20], "accounts": None}}
        else:
            r = self.call("POST", "/account/login", {"email": who, "password": data["password"]})
        self.signed_in(r, existing=True)

    def signed_in(self, r, existing=False):
        acc = r["account"]
        self.d.update(mode="user", session=r["session"], ops=[], user={k: acc[k] for k in ("id", "email", "name")})
        if acc.get("accounts") is not None:
            self.take(acc)
        # En eksisterende profil får ikke computerens andre konti med (det kunne være en andens
        # computer) - kun den, League er logget ind på nu. Resten kommer, når man logger ind på dem.
        if existing and self.live and not self.find(self.live):
            me = getattr(self.b.source, "live_me", None) or {}
            info = {k: me.get(k) for k in INFO}
            self.d["accounts"].append(dict(info, puuid=self.live, added=int(time.time())))
            self.op(op="add", puuid=self.live, info=info)
        self.status, self.pulled = "ok", time.time()
        self.save()

    def take(self, acc):
        """Serverens udgave af profilen bliver den gældende."""
        self.d["user"] = {k: acc[k] for k in ("id", "email", "name")}
        self.d["accounts"] = [dict({k: a.get(k) for k in INFO}, puuid=a["puuid"], added=int(a.get("added") or 0))
                              for a in acc.get("accounts") or []]

    def logout(self, data):
        session = self.d.get("session")
        self.d.update(mode=None, user=None, session=None, ops=[])
        self.save()
        if session and not self.b.demo:
            threading.Thread(target=lambda: self.quiet("POST", "/account/logout", {}, session), daemon=True).start()

    def quiet(self, *args):
        try:
            self.call(*args)
        except Exception:
            pass

    def select(self, data):
        puuid = data.get("puuid")
        if not self.find(puuid):
            return "unknown"
        self.d["selected"] = puuid
        self.save()
        if self.b.demo:
            self.demo_active = puuid
        else:
            self.b.source.set_view(None if puuid == self.live else puuid)
            self.b.nudge()

    def remove(self, data):
        puuid = data.get("puuid")
        if puuid == self.live:
            return "live"                 # den ville bare blive knyttet til igen med det samme
        if not self.find(puuid):
            return "unknown"
        self.d["accounts"] = [a for a in self.d["accounts"] if a["puuid"] != puuid]
        self.op(op="remove", puuid=puuid)
        if self.d.get("selected") == puuid:
            self.d["selected"] = None
        self.save()
        if getattr(self, "demo_active", None) == puuid:
            self.demo_active = None
        if not self.b.demo and getattr(self.b.source, "view_puuid", None) == puuid:
            rest = self.d["accounts"]
            self.b.source.set_view(None if self.live or not rest else rest[0]["puuid"])
            self.b.nudge()

    def order(self, data):
        want = [p for p in dict.fromkeys(data.get("puuids") or []) if self.find(p)]
        rest = [a["puuid"] for a in self.d["accounts"] if a["puuid"] not in want]
        by = {a["puuid"]: a for a in self.d["accounts"]}
        self.d["accounts"] = [by[p] for p in want + rest]
        self.op(op="order", puuids=want + rest)
        self.save()

    def rename(self, data):
        name = str(data.get("name") or "").strip()
        if not USERNAME.fullmatch(name) or self.d["mode"] != "user":
            return "name"
        if not self.b.demo:
            self.call("POST", "/account/rename", {"name": name}, self.d["session"])     # navnet kan være taget
        self.d["user"]["name"] = name
        self.save()

    def password(self, data):
        if self.d["mode"] != "user":
            return "unknown"
        if not 8 <= len(str(data.get("password") or "")) <= 200:
            return "password"
        if not self.b.demo:
            self.call("POST", "/account/password", {"old": data.get("old"), "password": data["password"]}, self.d["session"])

    def delete(self, data):
        if self.d["mode"] != "user":
            return "unknown"
        if not self.b.demo:
            self.call("POST", "/account/delete", {"old": data.get("old")}, self.d["session"])
        self.d.update(mode=None, user=None, session=None, ops=[])
        self.save()

    def reset_request(self, data):
        if not EMAIL.fullmatch(str(data.get("email") or "").strip().lower()):
            return "email"
        if self.b.demo:
            return "nomail"
        self.call("POST", "/account/reset-request", {"email": data["email"]})

    def reset(self, data):
        err = self.check(data)
        if err:
            return err
        r = self.call("POST", "/account/reset", {"email": data["email"], "password": data["password"], "code": data.get("code")})
        self.signed_in(r, existing=True)

    # ---- baggrunden: send ændringer, hent profilen, find navne

    def worker(self):
        while True:
            time.sleep(4)
            try:
                self.names()
                self.sync()
            except Exception:
                pass
            time.sleep(SYNC_SECONDS)

    def sync(self):
        with self.lock:
            if self.d["mode"] != "user" or not self.d.get("session"):
                return
            ops = list(self.d["ops"])
            session = self.d["session"]
        if not ops and time.time() - self.pulled < PULL_SECONDS:
            return
        try:
            acc = self.call("POST", "/account/sync", {"ops": ops}, session)
        except urllib.error.HTTPError as e:
            if e.code == 401:             # logget ud et andet sted (fx ny adgangskode)
                with self.lock:
                    if self.d.get("session") == session:
                        self.d.update(mode=None, user=None, session=None, ops=[])
                        self.save()
            self.status = "offline"
            return
        except Exception:
            self.status = "offline"
            return
        with self.lock:
            if self.d.get("session") != session:
                return
            self.d["ops"] = self.d["ops"][len(ops):]
            if not self.d["ops"]:
                self.take(acc)
            self.status, self.pulled = "ok", time.time()
            self.save()

    def names(self):
        """Konti uden navn (fra før profilen fandtes): spørg klienten, når den kører."""
        lcu = self.b.source.asset_client()
        if not lcu:
            return
        for a in list(self.d["accounts"]):
            if a.get("name") or a["puuid"] in self.asked:
                continue
            self.asked.add(a["puuid"])
            try:
                s = lcu.get(f"/lol-summoner/v2/summoners/puuid/{a['puuid']}")
                info = {"name": s.get("gameName") or s.get("displayName") or "", "tag": s.get("tagLine") or "",
                        "icon": s.get("profileIconId", 0), "level": s.get("summonerLevel", 0)}
            except Exception:
                continue
            if info["name"]:
                with self.lock:
                    a.update(info)
                    self.op(op="info", puuid=a["puuid"], info=info)
                    self.save()
