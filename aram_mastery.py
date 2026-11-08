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

import webview

import core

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
        threading.Thread(target=self.worker, daemon=True).start()

    def worker(self):
        while True:
            try:
                st = self.source.poll()
                self.state = self.public_state(st)
            except Exception as e:
                self.state = {"status": f"Fejl: {e}", "connected": False}
            time.sleep(core.POLL_SECONDS)

    def public_state(self, st):
        ids = list(dict.fromkeys(all_ids(st)))
        champs = {}
        for cid in ids:
            name, level, points, owned, until = self.source.info(cid)
            champs[cid] = {"id": cid, "name": name, "level": level, "points": points,
                           "owned": owned, "until": until}
        return {
            "status": st.get("status", ""),
            "connected": "overview" in st,
            "champs": champs,
            "overview": st.get("overview", []),
            "sections": st.get("sections", []),
            "build": st.get("build"),
            "target": core.TARGET_LEVEL,
            "matchesRev": getattr(self.source, "matches_rev", 0),
            "ambient": self.ambient(),
            "favorites": self.favorites(),
            "settings": self.public_settings(),
            "version": core.VERSION,
        }

    def public_settings(self):
        return {"buildEnabled": self.source.build_enabled, "buildMode": self.source.build_mode,
                "onTop": self.settings.get("ontop", True)}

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
        if "ontop" in data:
            self.settings["ontop"] = bool(data["ontop"])
            if self.window:
                self.window.on_top = self.settings["ontop"]
        core.save_settings(self.settings)
        # Siden skal kunne se ændringen med det samme, ikke først ved næste poll.
        self.state = dict(self.state, target=core.TARGET_LEVEL, settings=self.public_settings())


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
                    return self.json(backend.champ_details(int(m[1])))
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
            if self.path != "/api/settings" or self.headers.get("X-Token") != backend.token:
                return self.send(b"forbidden", "text/plain", code=403)
            length = int(self.headers.get("Content-Length", 0))
            try:
                backend.apply_settings(json.loads(self.rfile.read(length) or b"{}"))
                self.json(backend.state)
            except Exception as e:
                self.send(str(e).encode(), "text/plain", code=400)

    return Handler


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
    source = core.DemoSource() if "--demo" in sys.argv else core.LiveSource()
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
