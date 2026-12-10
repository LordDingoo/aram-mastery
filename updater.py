"""Opdatering inde fra appen.

Ved opstart spørger appen GitHub om den nyeste release. Er den nyere end den, der kører,
viser siden en bjælke med "Opdater". Trykker man, hentes installeren ("ARAM Mastery Setup
X.Y.Z.exe") fra releasen, størrelsen tjekkes, og installeren startes synligt med /UPDATE.
Appen lukker sig selv med det samme; installeren lægger den nye version ind og starter den
med --after-update, så den nye venter på, at den gamle er helt lukket (se aram_mastery.py).

Kun når appen kører som installeret exe - ikke fra kildekoden. Til test kan adressen
sættes med miljøvariablen ARAM_UPDATE_URL (så virker det også fra kildekoden).
"""
import json
import os
import re
import sys
import tempfile
import threading
import time
import urllib.request

# Appens eget repo (offentligt fra 3.5.0). Til og med 3.4.2 læste appen fra det gamle
# "aram-mastery-releases", som derfor også fik 3.5.0, så alle kan komme videre herfra.
RELEASES_URL = "https://api.github.com/repos/LordDingoo/aram-mastery/releases/latest"
ASSET_RE = re.compile(r"^ARAM[ .]Mastery[ .]Setup[ .](\d+\.\d+\.\d+)\.exe$")
INSTALLER_ARGS = "/SILENT /SUPPRESSMSGBOXES /NORESTART /CLOSEAPPLICATIONS /UPDATE"
CHECK_EVERY = 30 * 60   # sekunder - så en åben app også opdager en ny version


def version_tuple(v):
    return tuple(int(x) for x in re.findall(r"\d+", v)[:3])


def _get(url, timeout=10):
    req = urllib.request.Request(url, headers={"User-Agent": "aram-mastery-updater",
                                               "Accept": "application/vnd.github+json"})
    return urllib.request.urlopen(req, timeout=timeout)


class Updater:
    def __init__(self, current_version):
        self.current = current_version
        self.url = os.environ.get("ARAM_UPDATE_URL") or RELEASES_URL
        self.enabled = getattr(sys, "frozen", False) or bool(os.environ.get("ARAM_UPDATE_URL"))
        self.info = None          # {"version", "url", "size"} når der er en nyere version
        self.state = "idle"       # idle | available | downloading | installing | error
        self.progress = 0.0
        self.error = ""
        self.lock = threading.Lock()

    # ---- tjek

    def check_async(self):
        """Tjekker nu og derefter hvert CHECK_EVERY sekund, mens appen er åben."""
        if not self.enabled:
            return

        def loop():
            self.cleanup()
            while True:
                self.check()
                time.sleep(CHECK_EVERY)
        threading.Thread(target=loop, daemon=True).start()

    def check(self):
        """Spørger GitHub. Returnerer "available", "latest" eller "error" (til knappen i
        Indstillinger). Rører ikke en opdatering, der allerede er i gang."""
        if not self.enabled:
            return "disabled"
        if self.state in ("downloading", "installing"):
            return "available"
        try:
            with _get(self.url) as r:
                rel = json.loads(r.read())
        except Exception:
            return "error"        # ingen net / GitHub nede: prøv igen ved næste tjek
        if rel.get("draft") or rel.get("prerelease"):
            return "latest"
        for a in rel.get("assets", []):
            m = ASSET_RE.match(a.get("name", ""))
            if m and version_tuple(m.group(1)) > version_tuple(self.current):
                self.info = {"version": m.group(1), "url": a["browser_download_url"], "size": int(a.get("size") or 0)}
                if self.state != "error":
                    self.state = "available"
                return "available"
        return "latest"

    # ---- oprydning

    def cleanup(self, folder=None):
        """Sletter hentede installere, der er installeret nu (samme eller ældre version end den,
        der kører), og halvt hentede .part-filer. Fjerner mappen, hvis den bliver tom.
        Ligger en installer stadig og kører (låst fil), springes den over til næste opstart."""
        folder = folder or os.path.join(tempfile.gettempdir(), "ARAM Mastery Update")
        try:
            names = os.listdir(folder)
        except OSError:
            return 0
        removed = 0
        for name in names:
            m = re.match(r"^ARAM Mastery Setup (\d+\.\d+\.\d+)\.exe(\.part)?$", name)
            if not m or (not m.group(2) and version_tuple(m.group(1)) > version_tuple(self.current)):
                continue
            try:
                os.remove(os.path.join(folder, name))
                removed += 1
            except OSError:
                pass
        try:
            os.rmdir(folder)          # kun hvis den er tom
        except OSError:
            pass
        return removed

    # ---- hent og installer

    def start(self, quit_app):
        """Henter installeren i baggrunden, starter den og kalder quit_app()."""
        with self.lock:
            if self.state not in ("available", "error") or not self.info:
                return False
            self.state, self.progress, self.error = "downloading", 0.0, ""
        threading.Thread(target=self._run, args=(quit_app,), daemon=True).start()
        return True

    def _run(self, quit_app):
        info = self.info
        folder = os.path.join(tempfile.gettempdir(), "ARAM Mastery Update")
        path = os.path.join(folder, f"ARAM Mastery Setup {info['version']}.exe")
        try:
            os.makedirs(folder, exist_ok=True)
            got = 0
            with _get(info["url"], timeout=30) as r, open(path + ".part", "wb") as f:
                total = info["size"] or int(r.headers.get("Content-Length") or 0)
                while chunk := r.read(256 * 1024):
                    f.write(chunk)
                    got += len(chunk)
                    if total:
                        self.progress = min(got / total, 1.0)
            if info["size"] and got != info["size"]:
                raise IOError(f"filen er {got} bytes, men skulle være {info['size']}")
            os.replace(path + ".part", path)
        except Exception as e:
            self.state, self.error = "error", f"Kunne ikke hente opdateringen ({e})"
            return
        self.state = "installing"
        try:
            # Synligt via Windows' almindelige "åbn" (ShellExecute) - ingen skjulte processer.
            os.startfile(path, arguments=INSTALLER_ARGS)
        except Exception as e:
            self.state, self.error = "error", f"Kunne ikke starte installeren ({e})"
            return
        quit_app()

    def public(self):
        if self.state == "idle":
            return None
        return {"state": self.state, "version": (self.info or {}).get("version"),
                "progress": round(self.progress, 3), "error": self.error}
