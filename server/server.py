"""ARAM Mastery - delingsserveren.

Appen sender spillerens egne tal hertil (profil, mastery, achievements og ARAM-kampe), så
andre med appen kan se dem på Venner-siden. Kun stdlib og SQLite, Python 3.9.

Kører bag Caddy på 127.0.0.1:PORT. Adgang:
  - En profil oprettes første gang en app melder sig med en konto (puuid). Hver installation
    får sin egen hemmelige nøgle, så den samme konto kan dele fra flere computere (og igen
    efter en geninstallation). Kun en nøgle til kontoen kan ændre eller slette profilen.
    Serveren kan ikke bevise, hvem der ejer en konto - det er en tjeneste til venner.
  - Alle læsninger kræver en gyldig nøgle - altså at man selv har appen og deler.
Serveren gemmer kun det, spilleren selv har sendt, og ingen andre spilleres navne.

Start:  python3 server.py            (PORT og DB kan sættes som miljøvariabler)
"""

import gzip
import hashlib
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("PORT", "8002"))
DB = os.environ.get("DB", os.path.join(os.path.dirname(os.path.abspath(__file__)), "aram.db"))
MAX_BODY = 3 * 1024 * 1024          # efter udpakning
MAX_GAMES = 20000                   # pr. profil
MAX_BATCH = 500                     # kampe pr. kald
MAX_LOOKUP = 400                    # puuid'er pr. opslag
REGISTER_PER_DAY = 20               # nye nøgler pr. IP pr. døgn
MAX_TOKENS = 8                      # installationer pr. konto (den ældste nøgle ryger ud)
PUUID = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")
# Felter i en kamp, serveren gemmer (alt andet smides væk)
GAME_NUM = ("id", "champ", "time", "dur", "map", "k", "d", "a", "dmg", "taken", "heal", "gold", "lvl",
            "double", "triple", "quadra", "penta", "mit", "cc", "ccTime", "healed", "spree", "skin",
            "score", "rank", "of", "place", "players", "kp", "dmgShare", "goldShare", "takenShare")
GAME_BOOL = ("win", "topDmg", "topDmgGame")

lock = threading.Lock()
registrations = {}                  # ip -> [tidspunkter]


def connect():
    db = sqlite3.connect(DB, check_same_thread=False)
    db.execute("PRAGMA journal_mode=WAL")
    db.executescript("""
        CREATE TABLE IF NOT EXISTS players (
            puuid TEXT PRIMARY KEY, token TEXT NOT NULL, created REAL, updated REAL,
            profile TEXT NOT NULL DEFAULT '{}', mastery TEXT NOT NULL DEFAULT '{}', extra TEXT NOT NULL DEFAULT '{}');
        CREATE TABLE IF NOT EXISTS games (
            puuid TEXT NOT NULL, id INTEGER NOT NULL, time INTEGER, json TEXT NOT NULL, PRIMARY KEY (puuid, id));
        CREATE TABLE IF NOT EXISTS tokens (token TEXT PRIMARY KEY, puuid TEXT NOT NULL, created REAL);
        CREATE INDEX IF NOT EXISTS tokens_puuid ON tokens (puuid);
    """)
    # Før lå nøglen på profilen (én pr. konto): flyt dem over
    db.execute("INSERT OR IGNORE INTO tokens (token, puuid, created) SELECT token, puuid, created FROM players WHERE token != ''")
    db.commit()
    return db


db = connect()


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def clean_text(v, n=40):
    return str(v or "")[:n]


def clean_num(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else 0


def clean_game(g):
    if not isinstance(g, dict) or not isinstance(g.get("id"), int):
        return None
    out = {k: clean_num(g[k]) for k in GAME_NUM if g.get(k) is not None}
    out.update({k: bool(g[k]) for k in GAME_BOOL if k in g})
    out["mode"] = clean_text(g.get("mode"), 12)
    out["items"] = [clean_num(i) for i in (g.get("items") or [])[:7]]
    if g.get("award") in ("mvp", "svp"):
        out["award"] = g["award"]
    return out


def clean_profile(p):
    p = p if isinstance(p, dict) else {}
    return {"name": clean_text(p.get("name")), "tag": clean_text(p.get("tag"), 10),
            "icon": clean_num(p.get("icon")), "level": clean_num(p.get("level"))}


def clean_mastery(m):
    out = {}
    for c, v in list((m if isinstance(m, dict) else {}).items())[:400]:
        if str(c).isdigit() and isinstance(v, list) and len(v) == 2:
            out[str(c)] = [clean_num(v[0]), clean_num(v[1])]
    return out


def clean_extra(e):
    e = e if isinstance(e, dict) else {}
    return {"target": clean_num(e.get("target")), "version": clean_text(e.get("version"), 12),
            "achievements": [clean_num(x) for x in (e.get("achievements") or [])[:2]],
            "rank": clean_text(e.get("rank"), 30), "rankEn": clean_text(e.get("rankEn"), 30)}


def summary(row, games):
    """Det korte: bruges i lister. row = (puuid, updated, profile, mastery, extra)"""
    return {"puuid": row[0], "updated": row[1], "profile": json.loads(row[2]), "games": games,
            "extra": json.loads(row[4])}


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "aram-mastery"

    def log_message(self, *args):
        pass

    def reply(self, data, code=200):
        body = json.dumps(data, separators=(",", ":")).encode()
        gz = len(body) > 1024 and "gzip" in (self.headers.get("Accept-Encoding") or "")
        if gz:
            body = gzip.compress(body, 5)
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        if gz:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def fail(self, code, msg):
        self.reply({"error": msg}, code)

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_BODY:
            raise ValueError("for stor")
        raw = self.rfile.read(n) if n else b""
        if self.headers.get("Content-Encoding") == "gzip":
            raw = gzip.GzipFile(fileobj=__import__("io").BytesIO(raw)).read(MAX_BODY + 1)
            if len(raw) > MAX_BODY:
                raise ValueError("for stor")
        data = json.loads(raw or b"{}")
        if not isinstance(data, dict):
            raise ValueError("forkert format")
        return data

    def who(self):
        """puuid for den, nøglen tilhører - eller None."""
        auth = self.headers.get("Authorization") or ""
        if not auth.startswith("Bearer "):
            return None
        row = db.execute("SELECT puuid FROM tokens WHERE token = ?", (digest(auth[7:]),)).fetchone()
        return row[0] if row else None

    def ip(self):
        return (self.headers.get("X-Forwarded-For") or self.client_address[0]).split(",")[0].strip()

    # ---- ruter

    def do_GET(self):
        path = self.path.split("?")[0].rstrip("/")
        try:
            if path == "/health":
                return self.reply({"ok": True})
            me = self.who()
            if not me:
                return self.fail(401, "ingen adgang")
            m = re.fullmatch(r"/profile/(%s)" % PUUID.pattern, path)
            if m:
                row = db.execute("SELECT puuid, updated, profile, mastery, extra FROM players WHERE puuid = ?", (m[1],)).fetchone()
                if not row:
                    return self.fail(404, "findes ikke")
                games = [json.loads(g[0]) for g in db.execute("SELECT json FROM games WHERE puuid = ? ORDER BY time DESC", (m[1],))]
                out = summary(row, len(games))
                out.update(mastery=json.loads(row[3]), gameList=games)
                return self.reply(out)
            if path == "/me":
                ids = [r[0] for r in db.execute("SELECT id FROM games WHERE puuid = ? AND json LIKE '%\"score\"%'", (me,))]
                plain = [r[0] for r in db.execute("SELECT id FROM games WHERE puuid = ? AND json NOT LIKE '%\"score\"%'", (me,))]
                return self.reply({"puuid": me, "scored": ids, "plain": plain})
        except Exception as e:
            return self.fail(400, str(e)[:100])
        self.fail(404, "findes ikke")

    def do_POST(self):
        path = self.path.split("?")[0].rstrip("/")
        try:
            data = self.body()
            if path == "/register":
                return self.register(data)
            me = self.who()
            if not me:
                return self.fail(401, "ingen adgang")
            if path == "/profile":
                with lock:
                    db.execute("UPDATE players SET updated = ?, profile = ?, mastery = ?, extra = ? WHERE puuid = ?",
                               (time.time(), json.dumps(clean_profile(data.get("profile"))),
                                json.dumps(clean_mastery(data.get("mastery"))), json.dumps(clean_extra(data.get("extra"))), me))
                    db.commit()
                return self.reply({"ok": True})
            if path == "/games":
                rows = [g for g in (clean_game(g) for g in (data.get("games") or [])[:MAX_BATCH]) if g]
                with lock:
                    have = db.execute("SELECT COUNT(*) FROM games WHERE puuid = ?", (me,)).fetchone()[0]
                    if have + len(rows) > MAX_GAMES:
                        return self.fail(413, "for mange kampe")
                    db.executemany("INSERT OR REPLACE INTO games (puuid, id, time, json) VALUES (?, ?, ?, ?)",
                                   [(me, g["id"], g.get("time", 0), json.dumps(g, separators=(",", ":"))) for g in rows])
                    db.execute("UPDATE players SET updated = ? WHERE puuid = ?", (time.time(), me))
                    db.commit()
                return self.reply({"ok": True, "saved": len(rows)})
            if path == "/lookup":
                # Hvem af disse har appen? Giver det korte for dem, der har.
                ids = [p for p in (data.get("puuids") or [])[:MAX_LOOKUP] if isinstance(p, str) and PUUID.fullmatch(p)]
                out = []
                for i in range(0, len(ids), 200):
                    part = ids[i:i + 200]
                    marks = ",".join("?" * len(part))
                    counts = dict(db.execute("SELECT puuid, COUNT(*) FROM games WHERE puuid IN (%s) GROUP BY puuid" % marks, part))
                    for row in db.execute("SELECT puuid, updated, profile, mastery, extra FROM players WHERE puuid IN (%s)" % marks, part):
                        out.append(summary(row, counts.get(row[0], 0)))
                return self.reply({"players": out})
        except Exception as e:
            return self.fail(400, str(e)[:100])
        self.fail(404, "findes ikke")

    def do_DELETE(self):
        path = self.path.split("?")[0].rstrip("/")
        me = self.who()
        if not me:
            return self.fail(401, "ingen adgang")
        if path == "/profile":
            with lock:
                db.execute("DELETE FROM games WHERE puuid = ?", (me,))
                db.execute("DELETE FROM tokens WHERE puuid = ?", (me,))
                db.execute("DELETE FROM players WHERE puuid = ?", (me,))
                db.commit()
            return self.reply({"ok": True})
        self.fail(404, "findes ikke")

    def register(self, data):
        puuid = data.get("puuid")
        if not isinstance(puuid, str) or not PUUID.fullmatch(puuid):
            return self.fail(400, "ugyldigt puuid")
        now, ip = time.time(), self.ip()
        with lock:
            recent = [t for t in registrations.get(ip, []) if now - t < 86400]
            if len(recent) >= REGISTER_PER_DAY:
                return self.fail(429, "for mange nye profiler")
            registrations[ip] = recent + [now]
            token = secrets.token_urlsafe(32)
            # Findes profilen allerede (en anden computer eller en geninstallation), får denne
            # installation bare sin egen nøgle til den.
            db.execute("INSERT OR IGNORE INTO players (puuid, token, created, updated, profile) VALUES (?, '', ?, ?, ?)",
                       (puuid, now, now, json.dumps(clean_profile(data.get("profile")))))
            db.execute("INSERT INTO tokens (token, puuid, created) VALUES (?, ?, ?)", (digest(token), puuid, now))
            old = [r[0] for r in db.execute("SELECT token FROM tokens WHERE puuid = ? ORDER BY created DESC", (puuid,))][MAX_TOKENS:]
            db.executemany("DELETE FROM tokens WHERE token = ?", [(t,) for t in old])
            db.commit()
        self.reply({"token": token})


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
