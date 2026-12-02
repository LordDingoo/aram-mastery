"""Riots officielle API - valgfrit tilskud til Venner-siden.

Uden nøgle bruger appen kun League-klienten (som kender en spillers seneste 20 kampe).
Med en nøgle kan den også hente en vens ældre almindelige ARAM-kampe. Riot udleverer ikke
ARAM: Mayhem-kampe gennem API'et (403), så de kommer altid fra klienten.

Nøglen må ALDRIG ligge i appen eller i repoet. Den læses fra miljøvariablen
ARAM_MASTERY_RIOT_KEY eller fra filen riot_key.txt i appens datamappe.
"""

import json
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

import core

ARAM_QUEUE = 450
# Hvilken klynge match-v5 og account-v1 ligger på for hver platform
CLUSTERS = {"euw1": "europe", "eun1": "europe", "tr1": "europe", "ru": "europe", "me1": "europe",
            "na1": "americas", "br1": "americas", "la1": "americas", "la2": "americas",
            "kr": "asia", "jp1": "asia",
            "oc1": "sea", "sg2": "sea", "tw2": "sea", "vn2": "sea", "ph2": "sea", "th2": "sea"}
MIN_GAP = 1.35            # sekunder mellem kald: holder sig under 100 kald pr. 2 minutter

_lock = threading.Lock()
_last = [0.0]
_blocked_until = [0.0]


def key():
    k = os.environ.get("ARAM_MASTERY_RIOT_KEY", "").strip()
    if k:
        return k
    try:
        with open(os.path.join(core.DATA_DIR, "riot_key.txt"), encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return ""


def available():
    return bool(key()) and time.time() >= _blocked_until[0]


def get(host, path):
    """Ét kald. Venter, så grænsen overholdes. None ved 403/404; kaster ellers ved fejl."""
    k = key()
    if not k:
        raise RuntimeError("ingen Riot-nøgle")
    with _lock:
        wait = _last[0] + MIN_GAP - time.time()
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
    req = urllib.request.Request(f"https://{host}.api.riotgames.com{path}",
                                 headers={"X-Riot-Token": k, "User-Agent": "Mozilla/5.0", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        if e.code == 429:                      # for mange kald: hold pause så længe Riot beder om
            try:
                pause = int(e.headers.get("Retry-After") or 30)
            except ValueError:
                pause = 30
            _blocked_until[0] = time.time() + min(pause, 300)
        elif e.code == 401 or (e.code == 403 and "/match/" not in path):
            _blocked_until[0] = time.time() + 3600      # nøglen er udløbet eller ugyldig
        if e.code in (403, 404):
            return None
        raise


def account(name, tag, cluster="europe"):
    """{puuid, gameName, tagLine} for et Riot ID - eller None."""
    return get(cluster, f"/riot/account/v1/accounts/by-riot-id/{urllib.parse.quote(name)}/{urllib.parse.quote(tag)}")


def aram_ids(puuid, cluster="europe", count=100):
    return get(cluster, f"/lol/match/v5/matches/by-puuid/{puuid}/ids?queue={ARAM_QUEUE}&count={count}") or []


def match(match_id, cluster="europe"):
    """Kampen omsat til samme form som klientens (/lol-match-history/v1/games/{id}), så resten
    af appen kan bruge den uændret. None hvis Riot ikke vil udlevere den."""
    m = get(cluster, f"/lol/match/v5/matches/{match_id}")
    if not m or "info" not in m:
        return None
    info = m["info"]
    parts, idents = [], []
    for i, p in enumerate(info.get("participants", []), 1):
        stats = dict(p, totalTimeCrowdControlDealt=p.get("totalTimeCCDealt", 0))
        parts.append({"participantId": i, "championId": p.get("championId", 0), "teamId": p.get("teamId", 0), "stats": stats})
        idents.append({"participantId": i, "player": {"gameName": p.get("riotIdGameName") or p.get("summonerName") or "",
                                                       "tagLine": p.get("riotIdTagline") or "", "puuid": p.get("puuid"),
                                                       "profileIcon": p.get("profileIcon")}})
    return {"gameId": info.get("gameId"), "gameCreation": info.get("gameCreation", 0),
            "gameDuration": info.get("gameDuration", 0), "gameMode": info.get("gameMode", ""),
            "mapId": info.get("mapId"), "queueId": info.get("queueId"),
            "participants": parts, "participantIdentities": idents}
