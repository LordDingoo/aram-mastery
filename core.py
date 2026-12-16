"""ARAM Mastery - backend.

Læser fra League-klientens lokale API (LCU): mastery, champ select, match history,
skins og random builds. Brugerfladerne ligger i aram_mastery.py + web/ (klassisk) og
web2/ (ny).

  * Virker uden League-klienten: champions, mastery, ejede skins og kampdetaljer gemmes på
    disken, og billeder hentes fra CommunityDragon, når klienten ikke kører.
  * Flere billedtyper pr. skin (splash, fuld splash, loading screen-kort og felt).
  * Kampdetaljer (alle 10 spillere) hentes i baggrunden til VIP/MVP.
"""

import base64
import json
import os
import queue
import ssl
import sys
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
import io

VERSION = "4.0.0"
APP_NAME = "ARAM Mastery"
TARGET_LEVEL = 10     # standard - kan ændres i appen og gemmes i SETTINGS_FILE
MIN_TARGET, MAX_TARGET = 1, 100
POLL_SECONDS = 1.5
MASTERY_REFRESH_SECONDS = 5   # lokalt kald til klienten, så det koster næsten intet

DATA_DIR = os.path.join(os.environ.get("LOCALAPPDATA", "."), APP_NAME)
LEGACY_DIR = DATA_DIR      # (fra dengang den nye brugerflade var en selvstændig app med egen mappe)
ICON_CACHE = os.path.join(DATA_DIR, "icons")
LEGACY_ICON_CACHE = os.path.join(LEGACY_DIR, "icons")
SETTINGS_FILE = os.path.join(DATA_DIR, "settings.json")
CDRAGON = "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/"
CHAMP_DATA_DAYS = 3           # så længe gælder en gemt champion-fil, før den hentes igen
FIXES_FILE = os.path.join(DATA_DIR, "mastery_fixes.json")
DEBUG_FILE = os.path.join(os.path.dirname(SETTINGS_FILE), "last_mastery_update.json")


def load_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def save_json(path, data):
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f)
    except OSError:
        pass


APP_DIR = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))


def role_overrides():
    """Lokale rettelser af champion-klassificeringen: {"championId": {"durability": 3, ...}}."""
    out = {}
    for path in (os.path.join(APP_DIR, "champion_roles.json"), os.path.join(DATA_DIR, "champion_roles.json")):
        data = load_json(path)
        out.update({k: v for k, v in data.items() if not k.startswith("_")})
    return out


def load_settings():
    """Indstillingerne. Første gang overtages ARAM Masterys (mål, sprog, random build)."""
    if not os.path.exists(SETTINGS_FILE):
        old = load_json(os.path.join(LEGACY_DIR, "settings.json"))
        if old:
            save_json(SETTINGS_FILE, old)
    return load_json(SETTINGS_FILE)


def update_settings(**values):
    """Ændrer enkelte felter i indstillingsfilen uden at røre resten."""
    data = load_json(SETTINGS_FILE)
    if any(data.get(k) != v for k, v in values.items()):
        data.update(values)
        save_json(SETTINGS_FILE, data)


def load_account(name, puuid):
    """En konto-fil (fx matches_<puuid>.json) med ARAM Masterys indhold flettet ind: alt den
    gamle app har, som denne mangler, kommer med (egne data vinder). Gemmes, hvis noget kom til.
    Returnerer (sti, data)."""
    path = os.path.join(DATA_DIR, f"{name}_{puuid}.json")
    data = load_json(path)
    old = load_json(os.path.join(LEGACY_DIR, f"{name}_{puuid}.json"))
    if isinstance(old, dict) and isinstance(data, dict):
        extra = {k: v for k, v in old.items() if k not in data}
        if extra:
            data = dict(extra, **data)
            save_json(path, data)
    return path, data


def cached_file(rel, fetch):
    """Bytes fra billed-cachen (egen mappe, ellers ARAM Masterys). Findes filen ikke, hentes
    den med fetch() og gemmes."""
    for root in (ICON_CACHE, LEGACY_ICON_CACHE):
        try:
            with open(os.path.join(root, rel), "rb") as f:
                return f.read()
        except OSError:
            pass
    data = fetch()
    path = os.path.join(ICON_CACHE, rel)
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(data)
    except OSError:
        pass
    return data


def cdragon_url(path):
    """Klientens asset-sti -> samme fil hos CommunityDragon (små bogstaver)."""
    p = path.lower()
    prefix = "/lol-game-data/assets/"
    return CDRAGON + (p[len(prefix):] if p.startswith(prefix) else p.lstrip("/"))


def known_puuid(settings):
    """Den konto appen sidst så - eller den med nyeste gemte kampe (også ARAM Masterys)."""
    if settings.get("last_puuid"):
        return settings["last_puuid"]
    best = None
    for root in (DATA_DIR, LEGACY_DIR):
        try:
            for f in os.listdir(root):
                if f.startswith("matches_") and f.endswith(".json"):
                    t = os.path.getmtime(os.path.join(root, f))
                    if not best or t > best[0]:
                        best = (t, f[len("matches_"):-len(".json")])
        except OSError:
            pass
    return best[1] if best else None


def save_settings(settings):
    save_json(SETTINGS_FILE, settings)

LOCKFILE_PATHS = [
    r"C:\Riot Games\League of Legends\lockfile",
    r"D:\Riot Games\League of Legends\lockfile",
]

PHASES = {
    "None": "I klienten - venter på champ select",
    "Lobby": "I lobby - venter på champ select",
    "Matchmaking": "Søger efter kamp...",
    "ReadyCheck": "Kamp fundet!",
    "InProgress": "I kamp",
    "WaitingForStats": "Kampen er slut",
    "EndOfGame": "Kampen er slut",
}



# ---------------------------------------------------------------- LCU-adgang

def find_credentials():
    """Giver mulige (port, password) for klienten - hurtigste kilde først."""
    # 1) Lockfile (name:pid:port:password:protocol). Hurtig, men kan være forældet.
    for path in LOCKFILE_PATHS:
        try:
            with open(path, encoding="utf-8") as f:
                parts = f.read().strip().split(":")
            yield parts[2], parts[3]
        except Exception:
            continue
    # 2) Læs port/token fra LeagueClientUx-processens kommandolinje (altid frisk). Sker direkte
    #    med psutil - tidligere via en skjult PowerShell, som antivirus opfattede som mistænkeligt.
    try:
        import psutil
        for proc in psutil.process_iter(["name"]):
            if (proc.info.get("name") or "").lower() != "leagueclientux.exe":
                continue
            port = token = None
            try:
                args = proc.cmdline()
            except (psutil.AccessDenied, psutil.NoSuchProcess):
                continue
            for part in args:
                part = part.strip('"')
                if part.startswith("--app-port="):
                    port = part.split("=", 1)[1]
                elif part.startswith("--remoting-auth-token="):
                    token = part.split("=", 1)[1]
            if port and token:
                yield port, token
            # League installeret et andet sted end C:/D:? Så ligger lockfilen ved siden af exe'en.
            try:
                lock = os.path.join(os.path.dirname(proc.exe()), "lockfile")
                with open(lock, encoding="utf-8") as f:
                    parts = f.read().strip().split(":")
                yield parts[2], parts[3]
            except Exception:
                pass
    except Exception:
        pass


class LCU:
    def __init__(self, port, password):
        self.base = f"https://127.0.0.1:{port}"
        auth = base64.b64encode(f"riot:{password}".encode()).decode()
        self.headers = {"Authorization": f"Basic {auth}", "Accept": "application/json"}
        # Klienten bruger et selvsigneret certifikat på localhost.
        self.ctx = ssl.create_default_context()
        self.ctx.check_hostname = False
        self.ctx.verify_mode = ssl.CERT_NONE

    def raw(self, path):
        req = urllib.request.Request(self.base + path, headers=self.headers)
        with urllib.request.urlopen(req, context=self.ctx, timeout=5) as r:
            return r.read()

    def get(self, path):
        return json.loads(self.raw(path))

    def put(self, path, body):
        headers = dict(self.headers, **{"Content-Type": "application/json"})
        req = urllib.request.Request(self.base + path, data=json.dumps(body).encode(),
                                     headers=headers, method="PUT")
        with urllib.request.urlopen(req, context=self.ctx, timeout=5) as r:
            return r.read()


# ---------------------------------------------------------------- Random build

DDRAGON = "https://ddragon.leagueoflegends.com"
ARAM_MAP = "12"
BUILD_SIZE = 6
BOOTS_CHANCE = 0.5
ITEM_SET_UID = "aram-mastery-random-build"
ITEM_SET_TITLE = "ARAM Random Build"
IN_GAME = ("GameStart", "InProgress", "Reconnect")

# Items man ikke kan (eller ikke giver mening at) have flere af på én gang.
UNIQUE_GROUPS = [
    {"3074", "3748", "6698", "6631"},           # Hydra
    {"3036", "3033", "6694"},                   # Last Whisper
    {"3156", "3053", "6673"},                   # Lifeline
    {"3078", "3100", "6662", "3508", "2510"},   # Spellblade
    {"3004", "3003", "3119"},                   # Manaflow
    {"3135", "3137"},                           # Blight
]

AD_TAGS = {"Damage", "CriticalStrike", "AttackSpeed", "ArmorPenetration", "LifeSteal"}
AP_TAGS = {"SpellDamage", "MagicPenetration"}
DEF_TAGS = {"Health", "Armor", "SpellBlock"}

# Hvilke boots der passer til hvilken slags champion (bruges kun i "passer til champion").
BOOTS_FOR = {"marksman": {"3006"}, "magic": {"3020"}, "tank": {"3047", "3111"},
             "fighter": {"3047", "3111"}, "any": {"3158", "3009"}}


class BuildMaker:
    """Laver tilfældige builds ud fra Data Dragons item-liste (kun færdige ARAM-items)."""

    def __init__(self):
        self.items = {}   # id -> {"name", "gold", "tags"}
        self.prices = {}  # id -> samlet pris for alle items (bruges til holdenes guld i kampen)
        self.names = {}   # id -> navn for alle items (til tooltips)
        self.boots = []
        self.version = None

    def load(self):
        if self.items:
            return
        self.version = json.loads(http_get(f"{DDRAGON}/api/versions.json"))[0]
        data = json.loads(http_get(f"{DDRAGON}/cdn/{self.version}/data/en_US/item.json"))["data"]
        on_aram = lambda i: data.get(i, {}).get("maps", {}).get(ARAM_MAP)
        self.prices = {int(i): it["gold"]["total"] for i, it in data.items() if i.isdigit()}
        self.names = {int(i): it.get("name", "") for i, it in data.items() if i.isdigit()}
        for iid, it in data.items():
            # Kun normale items (id'er over 10000 er varianter fra andre spiltilstande).
            if not (iid.isdigit() and int(iid) < 10000 and on_aram(iid)):
                continue
            if not (it["gold"].get("purchasable") and it.get("inStore", True) and it.get("from")):
                continue
            if it.get("requiredChampion") or it.get("requiredAlly"):
                continue
            # Færdigt = kan ikke bygges videre til noget der findes i ARAM.
            if any(on_aram(x) for x in it.get("into", [])) and "Boots" not in it["tags"]:
                continue
            tags = set(it.get("tags", []))
            if "Boots" in tags:
                if it.get("depth") != 2:   # tier 2 boots, ikke basis-boots
                    continue
                self.boots.append(iid)
            elif "Consumable" in tags or "Trinket" in tags:
                continue
            self.items[iid] = {"name": it["name"], "gold": it["gold"]["total"], "tags": tags,
                               "rift": bool(it.get("maps", {}).get(str(RIFT_MAP)))}

    def icon_url(self, iid):
        return f"{DDRAGON}/cdn/{self.version}/img/item/{iid}.png"

    @staticmethod
    def suits(tags, profile):
        roles, dmg = profile
        physical, magic = dmg in ("kPhysical", "kMixed"), dmg in ("kMagic", "kMixed")
        if physical and tags & AD_TAGS:
            if "marksman" in roles and not tags & {"CriticalStrike", "AttackSpeed",
                                                   "LifeSteal", "ArmorPenetration"}:
                return False
            return True
        if magic and tags & AP_TAGS:
            # Rene AP-champs skal ikke have AD-items der bare også har lidt AP (fx Terminus).
            return physical or not tags & {"CriticalStrike", "ArmorPenetration"}
        if roles & {"tank", "fighter"} and tags & DEF_TAGS and not tags & (AD_TAGS | AP_TAGS):
            return True
        # Enchanter-items (mana regen). Aura-items til tanks er dækket ovenfor.
        if "support" in roles and "ManaRegen" in tags and not (tags & AD_TAGS and not physical):
            return True
        return False

    def suitable_boots(self, profile):
        roles, dmg = profile
        keys = set(roles) | {"any"} | ({"magic"} if dmg in ("kMagic", "kMixed") else set())
        wanted = set().union(*(BOOTS_FOR.get(k, set()) for k in keys))
        return [b for b in self.boots if b in wanted] or self.boots

    def make(self, profile=None, rift=False):
        """profile = (roles, damageType) for at passe til championen, None = total tilfældigt.
        rift: kun items, der også findes på Summoner's Rift."""
        import random
        self.load()
        ok = lambda i: not rift or self.items[i]["rift"]
        everything = [i for i in self.items if i not in self.boots and ok(i)]
        pool = everything
        boots = self.boots
        if profile:
            pool = [i for i in pool if self.suits(self.items[i]["tags"], profile)] or pool
            boots = self.suitable_boots(profile)
        boots = [b for b in boots if ok(b)]
        build = [random.choice(boots)] if boots and random.random() < BOOTS_CHANCE else []
        random.shuffle(pool)
        backup = [i for i in everything if i not in pool]
        random.shuffle(backup)
        for iid in pool + backup:   # hvis puljen er for lille, fyldes op med andre items
            if len(build) >= BUILD_SIZE:
                break
            if any(iid in g and g & set(build) for g in UNIQUE_GROUPS):
                continue
            build.append(iid)
        return build

    def describe(self, build):
        return [(iid, self.items[iid]["name"], self.items[iid]["gold"],
                 "Boots" in self.items[iid]["tags"]) for iid in build]


def summary_trim(summary):
    """Champion-listen: kun det appen bruger (navn, titel, roller)."""
    return [{"id": c["id"], "name": c["name"], "description": c.get("description", ""),
             "roles": c.get("roles", [])} for c in summary if 0 < c.get("id", 0) < 10000]


def champ_trim(data):
    """En champions data: ~2 KB i stedet for ~100 KB."""
    skins = []
    for sk in data.get("skins", []):
        skins.append({"id": sk["id"], "name": sk.get("name", ""), "base": bool(sk.get("isBase")),
                      "rarity": (sk.get("rarity") or "").replace("kNoRarity", ""),
                      "splash": sk.get("splashPath"), "full": sk.get("uncenteredSplashPath"),
                      "load": sk.get("loadScreenPath"), "tile": sk.get("tilePath"),
                      "chromas": [ch.get("id") for ch in sk.get("chromas") or []]})
    return {"id": data.get("id"), "name": data.get("name", ""), "title": data.get("title", ""),
            "roles": data.get("roles", []), "tacticalInfo": data.get("tacticalInfo") or {},
            "playstyleInfo": data.get("playstyleInfo") or {}, "skins": skins}


MATCH_SYNC_SECONDS = 60
# Kampdetaljer (alle 10 spillere) fik i version 2 også crowd control, skade afbødet og
# tårnskade, som scoren bruger. Ældre filer hentes igen i baggrunden, når klienten er åben.
DETAIL_VERSION = 2


def detail_stats(st):
    """De tal fra en spillers stats, scoren bruger ud over K/D/A, skade, heal og guld."""
    return {"cc": st.get("timeCCingOthers", 0), "mit": st.get("damageSelfMitigated", 0),
            "turret": st.get("damageDealtToTurrets", 0)}

ARAM_MODES = {"ARAM", "KIWI"}   # KIWI = ARAM: Mayhem
MODE_NAMES = {"ARAM": "ARAM", "KIWI": "ARAM: Mayhem", "SOLO": "Ranked Solo/Duo", "FLEX": "Ranked Flex",
              "NORMAL": "Normal", "SWIFT": "Swiftplay", "CLASH": "Clash"}

# ---- Summoner's Rift
#
# Appen har to sider: "aram" og "sr". Hver side har sine egne gemte kampe, statistik og
# achievements; mastery, skins og konti er fælles. Kun almindelige kampe mod andre spillere
# gemmes (ikke bots, custom, URF osv.), og køen bliver kampens "mode".
KINDS = ("aram", "sr")
RIFT_MAP = 11
RIFT_MODES = {"CLASSIC", "SWIFTPLAY", "PRACTICETOOL"}      # det live-visningen skifter til Rift for
RIFT_QUEUES = {400: "NORMAL", 420: "SOLO", 430: "NORMAL", 440: "FLEX", 480: "SWIFT", 490: "NORMAL", 700: "CLASH"}
POSITIONS = ("TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY")
REMAKE_SECONDS = 300


def game_kind(g):
    """Hvilken side en kamp fra match history hører til: "aram", "sr" eller None."""
    if g.get("gameMode") in ARAM_MODES:
        return "aram"
    return "sr" if g.get("mapId") == RIFT_MAP and g.get("queueId") in RIFT_QUEUES else None


def is_remake(g):
    """Kampe, der blev aflyst i starten, tæller ikke (kun på Rift)."""
    return g.get("gameDuration", 0) < REMAKE_SECONDS or any(
        (p.get("stats") or {}).get("gameEndedInEarlySurrender") for p in g.get("participants", []))


def position_of(participant_id):
    """Rollen ud fra spillerens nummer i kampen: klienten giver altid holdet i rækkefølgen top,
    jungle, mid, bot, support. (Felterne "lane" og "role" er derimod tit forkerte.)"""
    return POSITIONS[(participant_id - 1) % 5] if participant_id else None


def rift_stats(s):
    """De tal, der kun giver mening på Rift: minions (også i junglen), vision og objectives."""
    return {"cs": s.get("totalMinionsKilled", 0) + s.get("neutralMinionsKilled", 0), "vision": s.get("visionScore", 0),
            "wards": s.get("wardsPlaced", 0), "turret": s.get("damageDealtToTurrets", 0),
            "obj": s.get("damageDealtToObjectives", 0)}


def detail_player(p, rift):
    """En spillers tal til scoreboardet og scoren (uden navn)."""
    st = p.get("stats", {})
    out = {"champ": p["championId"], "team": p["teamId"], "win": bool(st.get("win")),
           "k": st.get("kills", 0), "d": st.get("deaths", 0), "a": st.get("assists", 0),
           "dmg": st.get("totalDamageDealtToChampions", 0), "taken": st.get("totalDamageTaken", 0),
           "heal": st.get("totalHeal", 0), "gold": st.get("goldEarned", 0),
           "lvl": st.get("champLevel", 0), "items": [st.get(f"item{i}", 0) for i in range(7)], **detail_stats(st)}
    if rift:
        out.update(rift_stats(st), pos=position_of(p.get("participantId")))
    return out


def trim_rift(g):
    """En gemt Rift-kamp: som en ARAM-kamp, plus kø, rolle, minions, vision og objectives."""
    p = g["participants"][0]
    return dict(trim_match(g), mode=RIFT_QUEUES[g["queueId"]], pos=position_of(p.get("participantId")), **rift_stats(p["stats"]))


def trim_match(g):
    """Kun det appen bruger fra en kamp (~300 bytes i stedet for ~4 KB)."""
    p = g["participants"][0]   # endpointet giver kun ens egen spiller
    s = p["stats"]
    return {
        "id": g["gameId"], "champ": p["championId"], "time": g["gameCreation"],
        "dur": g.get("gameDuration", 0), "mode": g.get("gameMode", ""), "map": g.get("mapId"),
        "win": bool(s.get("win")), "k": s.get("kills", 0), "d": s.get("deaths", 0),
        "a": s.get("assists", 0), "dmg": s.get("totalDamageDealtToChampions", 0),
        "taken": s.get("totalDamageTaken", 0), "heal": s.get("totalHeal", 0),
        "gold": s.get("goldEarned", 0), "lvl": s.get("champLevel", 0),
        "items": [s.get(f"item{i}", 0) for i in range(7)],
        "double": s.get("doubleKills", 0), "triple": s.get("tripleKills", 0),
        "quadra": s.get("quadraKills", 0), "penta": s.get("pentaKills", 0),
        **support_tank_stats(s),
    }


def support_tank_stats(s):
    """Support- og tank-tal (tilføjet i 2.2.0; ældre gemte kampe har dem ikke).
    mit = skade afbødet, cc = CC-score (timeCCingOthers), ccTime = samlet CC-tid på fjender,
    healed = antal spillere man har healet (inkl. sig selv), spree = største killing spree."""
    return {"mit": s.get("damageSelfMitigated", 0), "cc": s.get("timeCCingOthers", 0),
            "ccTime": s.get("totalTimeCrowdControlDealt", 0), "healed": s.get("totalUnitsHealed", 0),
            "spree": s.get("largestKillingSpree", 0)}


def _structure_team(name):
    """Holdet der ejede et tårn/inhibitor ud fra navnet. Riot bruger to formater:
    "Turret_T1_C_07_A" (T1 = ORDER, T2 = CHAOS) og fx i ARAM: Mayhem "Turret_TOrder_L1_P3_..."."""
    n = name.lower()
    if "_t1_" in n or "_torder" in n or "order" in n:
        return "ORDER"
    if "_t2_" in n or "_tchaos" in n or "chaos" in n:
        return "CHAOS"
    return None


def _structure_attacker(ev, name_to_team):
    """Holdet der tog et tårn/inhibitor. Ud fra navnet, ellers ud fra hvem der slog det
    (en spiller, eller en minion som "Minion_T100..." / "Minion_T200...")."""
    owner = _structure_team(ev.get("TurretKilled") or ev.get("InhibKilled") or "")
    if owner:
        return "CHAOS" if owner == "ORDER" else "ORDER"
    killer = ev.get("KillerName") or ""
    if killer in name_to_team:
        return name_to_team[killer]
    return "ORDER" if "T100" in killer else "CHAOS" if "T200" in killer else None


# Hændelser fra spillet -> navnet i "objectives"
OBJECTIVE_EVENTS = {"DragonKill": "dragon", "BaronKill": "baron", "HeraldKill": "herald", "HordeKill": "grubs",
                    "AtakhanKill": "atakhan"}


def trim_live(data, by_name, prices=None):
    """Gør Live Client Data mindre og nemmere for siden. by_name: {championnavn (små bogstaver): id}.
    prices: {item-id: samlet pris}. Riot sender kun ens eget guld, så holdenes guld vurderes
    ud fra hvad spillerne har købt ("worth")."""
    prices = prices or {}
    gd = data.get("gameData", {}) or {}
    rift = gd.get("mapNumber") == RIFT_MAP
    me = data.get("activePlayer", {}) or {}
    me_ids = {x for x in (me.get("riotId"), me.get("summonerName"), me.get("riotIdGameName")) if x}
    players, name_to_champ, name_to_team = [], {}, {}
    for pl in data.get("allPlayers", []) or []:
        cid = by_name.get(str(pl.get("championName", "")).lower(), 0)
        ids = {x for x in (pl.get("riotId"), pl.get("summonerName"), pl.get("riotIdGameName")) if x}
        for x in ids:
            name_to_champ[x] = name_to_champ[x.split("#")[0]] = cid
            name_to_team[x] = name_to_team[x.split("#")[0]] = pl.get("team")
        sc = pl.get("scores", {}) or {}
        worth = sum((prices.get(it.get("itemID")) or it.get("price", 0) or 0) * (it.get("count", 1) or 1)
                    for it in pl.get("items", []) or [] if not it.get("consumable"))
        players.append({
            "champ": cid, "name": pl.get("riotIdGameName") or str(pl.get("summonerName", "")).split("#")[0],
            "team": pl.get("team"), "level": pl.get("level", 0), "dead": bool(pl.get("isDead")),
            "respawn": round(pl.get("respawnTimer", 0) or 0), "me": bool(ids & me_ids),
            "k": sc.get("kills", 0), "d": sc.get("deaths", 0), "a": sc.get("assists", 0), "cs": sc.get("creepScore", 0),
            "items": [it.get("itemID", 0) for it in sorted(pl.get("items", []) or [], key=lambda it: it.get("slot", 0))],
            "worth": worth,
            **({"pos": pl.get("position") if pl.get("position") in POSITIONS else None} if rift else {}),
        })
    all_events = (data.get("events", {}) or {}).get("Events", []) or []
    # Tårne og inhibitorer tælles over hele kampen (til tovtrækker-baren)
    towers = {"ORDER": 0, "CHAOS": 0}
    for ev in all_events:
        if ev.get("EventName") in ("TurretKilled", "InhibKilled"):
            team = _structure_attacker(ev, name_to_team)
            if team in towers:
                towers[team] += 1
    # Drager, baron m.m. (kun Rift): også over hele kampen
    objectives = {"ORDER": {}, "CHAOS": {}}
    for ev in all_events:
        key = OBJECTIVE_EVENTS.get(ev.get("EventName"))
        team = name_to_team.get(ev.get("KillerName"))
        if key and team in objectives:
            objectives[team][key] = objectives[team].get(key, 0) + 1
            if key == "dragon":
                objectives[team].setdefault("dragons", []).append(ev.get("DragonType") or "")
    events = []
    for ev in all_events[-14:]:
        name = ev.get("EventName")
        if name not in ("ChampionKill", "Multikill", "FirstBlood", "Ace", "TurretKilled", "InhibKilled") \
                and name not in OBJECTIVE_EVENTS:
            continue
        killer_name = ev.get("KillerName") or ev.get("Recipient") or ev.get("Acer")
        if name in ("TurretKilled", "InhibKilled"):
            team = _structure_attacker(ev, name_to_team)
        else:
            team = ev.get("AcingTeam") or name_to_team.get(killer_name)
        events.append({"type": name, "id": ev.get("EventID"), "time": round(ev.get("EventTime", 0)),
                       "killer": name_to_champ.get(killer_name, 0),
                       "victim": name_to_champ.get(ev.get("VictimName"), 0),
                       "streak": ev.get("KillStreak", 0), "team": team,
                       **({"dragon": ev["DragonType"]} if ev.get("DragonType") else {})})
    return {"time": round(gd.get("gameTime", 0)), "mode": gd.get("gameMode"), "gold": round(me.get("currentGold", 0) or 0),
            "level": me.get("level", 0), "players": players, "events": events[-10:], "towers": towers,
            **({"kind": "sr", "objectives": objectives} if rift else {})}


def http_get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "aram-mastery"})
    with urllib.request.urlopen(req, timeout=10) as r:
        return r.read()


# ---------------------------------------------------------------- Datakilder

def ranked_trim(queue_map):
    """{"SOLO": {tier, division, lp, wins}, "FLEX": ...} for de køer, spilleren har en rang i."""
    out = {}
    for key, name in (("SOLO", "RANKED_SOLO_5x5"), ("FLEX", "RANKED_FLEX_SR")):
        r = queue_map.get(name) or {}
        if r.get("tier") and r["tier"] != "NONE":
            out[key] = {"tier": r["tier"], "division": "" if r.get("division") in (None, "NA") else r["division"],
                        "lp": r.get("leaguePoints", 0), "wins": r.get("wins", 0), "provisional": bool(r.get("isProvisional"))}
    return out


def rift_draft(session):
    """Champ select på Rift: begge hold med roller, bans, ens egen rolle og champion. En champion,
    man kun har holdt frem endnu, har "hover": True."""
    me_cell = session.get("localPlayerCellId")
    picks = [a for group in session.get("actions") or [] for a in group if a.get("type") == "pick"]
    done = {a.get("actorCellId") for a in picks if a.get("completed")}

    def row(p):
        pos = (p.get("assignedPosition") or "").upper()
        champ = max(p.get("championId") or 0, 0)
        return {"champ": champ or max(p.get("championPickIntent") or 0, 0), "pos": pos if pos in POSITIONS else None,
                "hover": bool(picks) and p.get("cellId") not in done, "me": p.get("cellId") == me_cell}

    team = [row(p) for p in session.get("myTeam", [])]
    enemy = [dict(row(p), me=False) for p in session.get("theirTeam", [])]
    bans = session.get("bans") or {}
    ids = lambda key: [c for c in bans.get(key) or [] if c and c > 0]
    me = next((p for p in team if p["me"]), {})
    return {"team": team, "enemy": enemy, "bans": ids("myTeamBans"), "enemyBans": ids("theirTeamBans"),
            "pos": me.get("pos"), "mine": me.get("champ") or 0}


class LiveSource:
    """Henter data fra den rigtige klient."""

    def __init__(self):
        self.lcu = None
        self.champs = {}       # id -> navn
        self.mastery = {}      # id -> dict
        self.owned = set()     # id'er man ejer
        self.mastery_time = 0
        # Random build - build_enabled/build_mode sættes fra UI'et.
        self.build_enabled = False
        self.game_pause = False      # "Pause under kampen": spillet spørges slet ikke om live-tal
        self.build_mode = "champ"    # "champ" = passer til champion, "random" = total tilfældigt
        self.builder = BuildMaker()
        self.build = None            # {"champ", "key", "items", "sent"}
        self.profiles = {}           # champ id -> (roles, damageType)
        self.view_puuid = None       # en anden konto end den, League er logget ind på, vises
        self.account_info = None     # funktion: puuid -> {name, tag, icon, level} (fra profilen)
        self.live_id = self.live_me = None   # den konto League er logget ind på
        self.kind = None             # "aram"/"sr": det man er i gang med lige nu (lobby til kampens slutning)
        self.rift = {}               # gemte Rift-kampe ({id: kamp}) - ARAM-kampene ligger i self.matches
        self.ranked = None           # rang i Solo/Duo og Flex
        self.positions = {}          # champ id -> roller, Riot anbefaler den i

    def connect(self):
        for creds in find_credentials():
            lcu = LCU(*creds)
            try:
                summary = lcu.get("/lol-game-data/assets/v1/champion-summary.json")
                break
            except Exception:
                continue
        else:
            return False
        self.lcu = lcu
        self.set_champions(summary)
        save_json(os.path.join(DATA_DIR, "champions.json"), summary_trim(summary))
        self.mastery_time = 0
        self.puuid = None   # hentes igen - man kan have skiftet konto
        self.offline = False
        self.view_puuid = None       # League er startet: vis altid den konto, man er logget ind på
        self.live_id = self.live_me = None
        return True

    # ---- en anden konto end den, League er logget ind på
    #
    # Profilen kan have flere League-konti. Vælger man en anden end den, klienten er logget
    # ind på (eller er League lukket), vises kontoens gemte data, præcis som uden klienten.
    # Så snart man går i champ select eller i kamp, vises den rigtige konto igen.

    def set_view(self, puuid):
        self.view_puuid = puuid
        self.offline = False                 # indlæs den valgte kontos gemte data forfra
        if puuid is None and isinstance(self.lcu, LCU):
            self.puuid = None                # tilbage til klientens konto: hent den igen
            self.mastery_time = self.match_time = 0

    def live_puuid(self):
        """Den konto klienten er logget ind på (None, hvis ingen er logget ind endnu)."""
        if not self.live_id:
            try:
                self.remember_live(self.lcu.get("/lol-summoner/v1/current-summoner"))
            except Exception:
                return None
        return self.live_id

    def remember_live(self, who):
        self.live_id = who["puuid"]
        self.live_me = {"name": who.get("gameName") or who.get("displayName") or "", "tag": who.get("tagLine") or "",
                        "level": who.get("summonerLevel", 0), "icon": who.get("profileIconId", 0)}

    def set_champions(self, summary):
        # id'er fra 10000+ er specialtilstands-varianter (fx 60001 = Annie igen).
        rows = [c for c in summary if 0 < c["id"] < 10000]
        self.champs = {c["id"]: c["name"] for c in rows}
        self.roles = {c["id"]: c.get("roles", []) for c in rows}
        self.titles = {c["id"]: c.get("description", "") for c in rows}

    # ---- uden klienten
    #
    # Kører League ikke, vises det, appen har gemt: kampe, statistik, achievements og den
    # sidst kendte mastery. Champion-listen ligger i champions.json (hentes fra CommunityDragon,
    # hvis den mangler), mastery i mastery_<puuid>.json.

    def offline_state(self):
        if not getattr(self, "offline", False):
            settings = load_settings()
            puuid = self.view_puuid or known_puuid(settings)
            if not puuid:
                return None
            summary = load_json(os.path.join(DATA_DIR, "champions.json"))
            if not summary:
                if time.time() - getattr(self, "offline_tried", 0) < 60:
                    return None
                self.offline_tried = time.time()
                try:
                    summary = summary_trim(json.loads(http_get(CDRAGON + "v1/champion-summary.json")))
                except Exception:
                    return None
                save_json(os.path.join(DATA_DIR, "champions.json"), summary)
            self.set_champions(summary)
            self.puuid = puuid
            self.me = (self.account_info(puuid) if self.account_info else None) \
                or (settings.get("me") if settings.get("last_puuid") == puuid else None)
            snap = load_json(os.path.join(DATA_DIR, f"mastery_{puuid}.json"))
            if snap:
                self.mastery = {int(k): v for k, v in snap.get("mastery", {}).items()}
                self.owned = set(snap.get("owned", []))
            else:
                # Ingen gemt mastery endnu: brug de levels, appen sidst så (uden point).
                seen = load_account("mastery_seen", puuid)[1]
                self.mastery = {int(c): {"championId": int(c), "championLevel": lv} for c, lv in seen.items()}
                self.owned = set(self.champs)
            self.offline = True
        self.load_saved_matches()
        return {"status": "League-klienten er lukket - viser gemte data", "summary": self.summary(),
                "overview": list(self.champs), "phase": None, "offline": True}

    def save_mastery_snapshot(self):
        snap = {"mastery": {str(k): v for k, v in self.mastery.items()}, "owned": sorted(self.owned)}
        if snap != getattr(self, "mastery_snap", None):
            self.mastery_snap = snap
            save_json(os.path.join(DATA_DIR, f"mastery_{self.puuid}.json"), snap)

    def refresh_mastery(self, force=False):
        if force or time.time() - self.mastery_time > MASTERY_REFRESH_SECONDS:
            data = self.lcu.get("/lol-champion-mastery/v1/local-player/champion-mastery")
            self.mastery = {m["championId"]: m for m in data}
            owned = self.lcu.get("/lol-champions/v1/owned-champions-minimal")
            self.owned = {c["id"] for c in owned if c.get("ownership", {}).get("owned")}
            self.read_game_updates()
            self.apply_fixes()
            self.save_mastery_snapshot()
            self.mastery_time = time.time()

    # ---- rettelser efter kamp
    #
    # Klienten henter kun mastery fra serveren når den starter, så listen ovenfor er
    # forældet efter hver kamp. Efter en kamp får klienten dog en mastery-opdatering
    # (den der vises på end-of-game-skærmen). Den gemmes som en rettelse oven på de
    # gamle tal, indtil klienten selv har de nye tal (efter en genstart).

    def own_level_up(self, raw):
        """levelUpList indeholder ALLE spillere i kampen, der steg i level - ikke kun en selv."""
        cid = raw.get("championId")
        return any(e.get("puuid") == self.puuid and e.get("championId") == cid
                   for e in raw.get("levelUpList") or [])

    def read_game_updates(self):
        if not hasattr(self, "fixes"):
            self.fixes = load_json(FIXES_FILE)
        if not getattr(self, "puuid", None):
            who = self.lcu.get("/lol-summoner/v1/current-summoner")
            self.remember_live(who)
            self.puuid, self.me = self.live_id, dict(self.live_me)
            update_settings(last_puuid=self.puuid, me=self.me)
        updates = []
        try:
            n = self.lcu.get("/lol-champion-mastery/v1/notifications")
            updates.append((n, n.get("championLevel"), n.get("championPointsBeforeGame"),
                            n.get("championPointsGained"),
                            # level-up via mastery-mærke kan stå i levelUpList i stedet for flaget
                            n.get("championLevelUp") or self.own_level_up(n),
                            n.get("championPointsUntilNextLevelAfterGame"),
                            n.get("championPointsSinceLastLevelBeforeGame"),
                            n.get("championPointsUntilNextLevelBeforeGame"),
                            n.get("bonusChampionPointsGained")))
        except Exception:
            pass
        try:   # findes kun mens end-of-game-skærmen er der
            u = self.lcu.get("/lol-end-of-game/v1/champion-mastery-updates")
            updates.append((u, u.get("level"), u.get("pointsBeforeGame"), u.get("pointsGained"),
                            u.get("hasLeveledUp") or self.own_level_up(u), u.get("pointsUntilNextLevelAfterGame"),
                            u.get("pointsSinceLastLevelBeforeGame"), u.get("pointsUntilNextLevelBeforeGame"),
                            u.get("bonusPointsGained")))
        except Exception:
            pass
        changed = False
        for raw, level, before, gained, level_up, until, since_before, until_before, bonus in updates:
            cid, game = raw.get("championId") or 0, raw.get("gameId") or 0
            if not (cid and game) or raw.get("puuid") not in ("", None, self.puuid):
                continue
            key = f"{self.puuid}:{cid}"
            if self.fixes.get(key, {}).get("gameId") == game:
                continue
            client_level = self.mastery.get(cid, {}).get("championLevel", 0)
            level = level or client_level
            if level_up and level <= client_level:
                level = client_level + 1
            self.fixes[key] = {"gameId": game, "level": level,
                               "points": (before or 0) + (gained or 0), "until": until or 0,
                               "since": self.since_after(level_up, since_before, until_before, until,
                                                         (gained or 0) + (bonus or 0))}
            changed = True
            save_json(DEBUG_FILE, raw)   # til fejlfinding: den sidste rå opdatering
            # Til "efter kampen": hvor mange mastery-point kampen gav
            self.last_mastery_update = {"gameId": game, "champ": cid, "before": before or 0, "gained": gained or 0,
                                        "levelBefore": client_level, "level": level, "until": until or 0,
                                        "grade": raw.get("playerGrade") or raw.get("grade") or ""}
        if changed:
            save_json(FIXES_FILE, self.fixes)

    @staticmethod
    def since_after(level_up, since_before, until_before, until_after, gained):
        """Point siden sidste level efter kampen (til bjælken mod næste level)."""
        if since_before is None or until_before is None:
            return None
        if not level_up:     # samme level: spændet er det samme, så det er bare forskellen
            return max(0, since_before + until_before - (until_after or 0))
        return max(0, gained - until_before)

    def apply_fixes(self):
        prefix = f"{self.puuid}:"
        for key, fix in list(self.fixes.items()):
            if not key.startswith(prefix):
                continue
            cid = int(key[len(prefix):])
            m = dict(self.mastery.get(cid, {"championId": cid}))
            if m.get("championPoints", 0) >= fix["points"]:
                del self.fixes[key]          # klienten har selv de nye tal nu
                save_json(FIXES_FILE, self.fixes)
                continue
            same_level = m.get("championLevel", 0) >= fix["level"]
            if fix.get("since") is not None:
                m["championPointsSinceLastLevel"] = fix["since"]
            elif same_level and m.get("championPointsSinceLastLevel") is not None:
                m["championPointsSinceLastLevel"] += m.get("championPointsUntilNextLevel", 0) - fix["until"]
            else:
                m.pop("championPointsSinceLastLevel", None)    # ukendt efter level op
            m["championLevel"] = max(m.get("championLevel", 0), fix["level"])
            m["championPoints"] = fix["points"]
            m["championPointsUntilNextLevel"] = fix["until"]
            self.mastery[cid] = m

    def level_progress(self, champ_id):
        """0..1: hvor langt championen er mod næste mastery-level."""
        m = self.mastery.get(champ_id, {})
        until, since = m.get("championPointsUntilNextLevel", 0), m.get("championPointsSinceLastLevel")
        if until <= 0:      # nok point - mangler kun evt. mastery-mærker
            return 1.0 if m.get("championLevel", 0) else 0.0
        if not since:
            return 0.0
        return since / (since + until)

    def icon(self, champ_id):
        """PNG-bytes for et champion-ikon. Gemmes på disken, så de kun hentes én gang."""
        return cached_file(f"{champ_id}.png",
                           lambda: self.asset_raw(f"/lol-game-data/assets/v1/champion-icons/{champ_id}.png"))

    def profile_icon(self, icon_id):
        return cached_file(os.path.join("profile", f"{icon_id}.jpg"),
                           lambda: self.asset_raw(f"/lol-game-data/assets/v1/profile-icons/{icon_id}.jpg"))

    MODE_ART = {"aram": "aram/img/gameflow-background.jpg", "sr": "classic_sru/img/gameflow-background.jpg",
                "aram-icon": "aram/img/game-select-icon-active.png", "sr-icon": "classic_sru/img/game-select-icon-active.png"}

    def mode_art(self, key):
        """Klientens egne billeder af de to baner (til forskærmen)."""
        rel = self.MODE_ART[key]
        return cached_file(os.path.join("mode", key + os.path.splitext(rel)[1]), lambda: self.asset_raw(
            "/lol-game-data/assets/content/src/leagueclient/gamemodeassets/" + rel))

    def asset_client(self):
        """Klienten, hvis den kører (billeder hentes lokalt og lynhurtigt), ellers None."""
        return self.lcu if isinstance(self.lcu, LCU) else None

    def asset_raw(self, path):
        """Et billede eller en datafil fra klienten - eller fra CommunityDragon uden klient."""
        lcu = self.asset_client()
        if lcu:
            try:
                return lcu.raw(path)
            except Exception:
                pass
        return http_get(cdragon_url(path))

    def poll(self):
        """Returnerer et state-dict til UI'et."""
        if self.lcu is None and not self.connect():
            return self.offline_state() or {"status": "Venter på League-klienten..."}
        try:
            phase = self.lcu.get("/lol-gameflow/v1/gameflow-phase")
        except Exception:
            self.lcu = None
            self.live_id = self.live_me = self.kind = None
            return self.offline_state() or {"status": "Mistede forbindelsen til klienten - prøver igen..."}

        if self.view_puuid:
            if phase == "ChampSelect" or phase in IN_GAME or self.view_puuid == self.live_puuid():
                self.set_view(None)
            else:
                state = self.offline_state()
                if state:
                    return dict(state, viewing=True, status="Viser gemte data for en anden konto")
                self.set_view(None)

        # Hent mastery med det samme når fasen skifter (fx når kampen slutter), i stedet
        # for at vente på næste faste opdatering.
        if phase != getattr(self, "last_phase", None):
            if phase == "ChampSelect":
                self.cs = None            # ny champ select: start en ny registrering
                self.last_options = []
            self.last_phase = phase
            self.kind_game = None
            self.skin_done = False
            self.mastery_time = 0
            self.match_time = 0

        self.kind = self.detect_kind(phase)

        if phase != "ChampSelect":
            self.refresh_mastery()
            if phase not in IN_GAME:
                self.sync_matches()
                self.sync_mates()
                self.sync_details()
                self.sync_ranked()
            else:
                self.load_saved_matches()
            text = PHASES.get(phase, f"Ikke i champ select ({phase})")
            state = {"status": text, "summary": self.summary(), "overview": list(self.champs), "phase": phase}
            if phase in IN_GAME:
                if not getattr(self, "skin_done", False):
                    self.capture_game_skin()
                if self.game_pause:
                    state["live"], state["paused"] = None, True
                else:
                    state["live"] = self.live_game()
                build = self.game_build()
                if build:
                    state["build"] = build
            elif self.build:
                self.clear_build()
            return state

        self.refresh_mastery()
        session = self.lcu.get("/lol-champ-select/v1/session")
        me_cell = session.get("localPlayerCellId")
        mine, team = [], []
        for p in session.get("myTeam", []):
            cid = p.get("championId") or 0
            if cid <= 0:
                continue
            (mine if p.get("cellId") == me_cell else team).append(cid)
            if p.get("cellId") == me_cell and p.get("selectedSkinId"):
                self.current_skin = p["selectedSkinId"]
                if session.get("gameId"):
                    self.remember_skin(session["gameId"], p["selectedSkinId"])
        bench = [b["championId"] for b in session.get("benchChampions", [])]
        if not bench:
            bench = session.get("benchChampionIds", [])  # ældre klientversioner
        status = "Champ select"
        if self.build_enabled and mine:
            status += self.prepare_build(mine[0])
        # ARAM: Mayhem m.fl.: man får 2-3 champions at vælge imellem. De vises først.
        # "Din champion" vises kun ved siden af, hvis den ikke er en af valgmulighederne
        # (fx efter et bytte), så den samme champ ikke står to gange.
        options = self.subset_options(session)
        draft = None
        if self.kind == "sr":
            draft = rift_draft(session)
        else:
            try:
                self.track_champ_select(session, me_cell, options, bench)
            except Exception:
                pass
        sections = [("Vælg mellem", options)] if options else []
        sections += [("Din champion", [c for c in mine if c not in options]),
                     ("Bænken", bench), ("Holdkammerater (kan byttes)", team)]
        return {
            "status": status,
            "phase": phase,
            "sections": sections,
            "draft": draft,
            "summary": self.summary(),
            "overview": list(self.champs),
        }

    # ---- ARAM eller Summoner's Rift?

    def detect_kind(self, phase):
        """"aram" eller "sr" ud fra den kø, man står i: fra lobbyen til kampen er slut. None, når
        man ikke er i gang med noget (eller spiller noget tredje, fx Arena)."""
        if phase in (None, "None"):
            return None
        if phase in IN_GAME and getattr(self, "kind_game", None):
            return self.kind_game[0]              # køen skifter ikke midt i en kamp
        mode = map_id = None
        try:
            s = self.lcu.get("/lol-gameflow/v1/session")
            q = (s.get("gameData") or {}).get("queue") or {}
            m = s.get("map") or {}
            mode, map_id = q.get("gameMode") or m.get("gameMode"), q.get("mapId") or m.get("id")
        except Exception:
            pass
        if not mode:
            try:
                c = self.lcu.get("/lol-lobby/v2/lobby").get("gameConfig") or {}
                mode, map_id = c.get("gameMode"), c.get("mapId")
            except Exception:
                return self.kind              # klienten svarede ikke lige nu: behold det, vi ved
        kind = "aram" if mode in ARAM_MODES else "sr" if map_id == RIFT_MAP and mode in RIFT_MODES else None
        if phase in IN_GAME:
            self.kind_game = (kind,)
        return kind

    def book(self, kind=None):
        """De gemte kampe for "aram" eller "sr" - eller begge, uden kind."""
        aram, rift = getattr(self, "matches", None) or {}, self.rift
        return rift if kind == "sr" else aram if kind == "aram" else {**aram, **rift}

    def sync_ranked(self):
        """Rang i Solo/Duo og Flex (højst hvert minut), til overblikket på Rift."""
        if time.time() - getattr(self, "ranked_time", 0) < 60:
            return
        self.ranked_time = time.time()
        try:
            q = self.lcu.get("/lol-ranked/v1/current-ranked-stats").get("queueMap", {})
        except Exception:
            return
        out = self.ranked = ranked_trim(q)
        path = os.path.join(DATA_DIR, f"ranked_{self.puuid}.json")
        if out != load_json(path):
            save_json(path, out)

    def ranked_stats(self):
        """Rangen for den konto, der vises - gemt fra sidst, hvis klienten er lukket."""
        puuid = getattr(self, "puuid", None)
        if getattr(self, "ranked_for", None) != puuid:
            self.ranked_for, self.ranked_time = puuid, 0
            self.ranked = load_json(os.path.join(DATA_DIR, f"ranked_{puuid}.json")) if puuid else {}
        return self.ranked or {}

    def champ_positions(self):
        """{champ id: [roller]}: hvor Riot anbefaler championen. Gemmes, så det også virker senere."""
        if not self.positions:
            path = os.path.join(DATA_DIR, "positions.json")
            try:
                rows = self.lcu.get("/lol-perks/v1/recommended-champion-positions")
                data = {c: r.get("recommendedPositions", []) for c, r in rows.items()}
                if data != load_json(path):
                    save_json(path, data)
            except Exception:
                data = load_json(path)
            self.positions = {int(c): [p for p in r if p in POSITIONS] for c, r in data.items()}
        return self.positions

    # ---- match history
    #
    # Klienten giver kun de seneste ~20 kampe, så appen gemmer selv hver kamp (beskåret
    # til ~300 bytes) i en fil pr. konto. Så vokser historikken, hver gang appen åbnes.

    def load_saved_matches(self):
        """Indlæser de gemte kampe fra disken (første gang / anden konto). Kræver ikke
        klientens match history, så det sker også, hvis appen startes midt i en kamp."""
        if not getattr(self, "puuid", None):
            return None
        path = os.path.join(DATA_DIR, f"matches_{self.puuid}.json")
        if getattr(self, "matches_path", None) != path:
            self.matches_path = path
            self.matches = load_account("matches", self.puuid)[1]
            self.rift = load_account("rift", self.puuid)[1]
            self.matches_rev = getattr(self, "matches_rev", 0) + 1
        return path

    def sync_matches(self, force=False):
        interval = 10 if time.time() < getattr(self, "fast_sync_until", 0) else MATCH_SYNC_SECONDS
        if not force and time.time() - getattr(self, "match_time", 0) < interval:
            return
        self.match_time = time.time()
        path = self.load_saved_matches()
        if not path:
            return
        try:
            data = self.lcu.get("/lol-match-history/v1/products/lol/current-summoner/"
                                "matches?begIndex=0&endIndex=20")
            games = data["games"]["games"]
        except Exception:
            return
        new, rift = {}, {}
        for g in games:
            gid, kind = str(g.get("gameId")), game_kind(g)
            if kind == "sr" and gid not in self.rift:
                try:
                    if not is_remake(g):
                        rift[gid] = trim_rift(g)
                except (KeyError, IndexError, TypeError):
                    pass
            if kind != "aram":
                continue
            if gid in self.matches:
                # Kampe gemt før 2.2.0 mangler support/tank-tal: fyld dem ind, mens klienten
                # stadig har kampen (kun de seneste ~20). Resten af kampen røres ikke.
                if "mit" not in self.matches[gid]:
                    try:
                        new[gid] = dict(self.matches[gid], **support_tank_stats(g["participants"][0]["stats"]))
                    except (KeyError, IndexError, TypeError):
                        pass
                continue
            try:
                new[gid] = trim_match(g)
            except (KeyError, IndexError, TypeError):
                continue
        if new:
            # Ny dict i stedet for at ændre den gamle: UI-tråden læser den samtidig.
            self.matches = dict(self.matches, **new)
            self.matches_rev += 1
            save_json(path, self.matches)
        if rift:
            self.rift = dict(self.rift, **rift)
            self.matches_rev += 1
            save_json(os.path.join(DATA_DIR, f"rift_{self.puuid}.json"), self.rift)

    # ---- holdkammerater ("Spillet med" på dashboardet)
    #
    # Den gemte kamp har kun ens egen række. Holdkammeraterne hentes fra kampens detaljer
    # (/lol-match-history/v1/games/{id}, virker også for gamle kampe) - et par stykker pr.
    # opdatering i baggrunden - og gemmes i mates_<puuid>.json: {gameId: [{puuid, name, tag}]}.

    MATES_PER_POLL = 3

    def load_mates(self):
        path = os.path.join(DATA_DIR, f"mates_{getattr(self, 'puuid', None)}.json")
        if getattr(self, "mates_path", None) != path:
            self.mates_path = path
            self.mates = load_account("mates", getattr(self, "puuid", None))[1]
            self.mates_failed = set()
            self.mates_rev = getattr(self, "mates_rev", 0) + 1
        return self.mates

    def sync_mates(self):
        if not getattr(self, "puuid", None):
            return
        mates = self.load_mates()
        # Kampe hentet med 2.7.0 mangler championen ("champ") - de hentes igen.
        book = self.book()
        missing = [gid for gid in book
                   if gid not in self.mates_failed and (gid not in mates or any("champ" not in p for p in mates[gid]))]
        if not missing:
            return
        missing.sort(key=lambda gid: -book[gid].get("time", 0))   # nyeste først
        new = {}
        for gid in missing[:self.MATES_PER_POLL]:
            try:
                new[gid] = self.fetch_mates(gid)
            except Exception:
                self.mates_failed.add(gid)    # prøves igen næste gang appen startes
        if new:
            self.mates = dict(mates, **new)
            save_json(self.mates_path, self.mates)
            # Siden hentes kun igen, når alt er hentet (eller for hver 15.), så dashboardet
            # ikke tegnes om hvert sekund under den første indlæsning.
            done = getattr(self, "mates_fetched", 0)
            self.mates_fetched = done + len(new)
            if len(missing) == len(new) or self.mates_fetched // 15 != done // 15:
                self.mates_rev += 1

    def fetch_mates(self, game_id):
        g = self.lcu.get(f"/lol-match-history/v1/games/{game_id}")
        who = {pi["participantId"]: pi.get("player", {}) for pi in g.get("participantIdentities", [])}
        team = {p["participantId"]: p.get("teamId") for p in g.get("participants", [])}
        champ = {p["participantId"]: p.get("championId", 0) for p in g.get("participants", [])}
        mine = next((team.get(pid) for pid, pl in who.items() if pl.get("puuid") == self.puuid), None)
        if mine is None:
            raise ValueError("fandt ikke mig selv i kampen")
        return [{"puuid": pl["puuid"], "name": pl.get("gameName") or pl.get("summonerName") or "",
                 "tag": pl.get("tagLine") or "", "champ": champ.get(pid, 0)}
                for pid, pl in who.items()
                if team.get(pid) == mine and pl.get("puuid") and pl["puuid"] != self.puuid]

    def champ_matches(self, champ_id, kind=None):
        """Gemte kampe med championen, nyeste først. "skin" er det skin man spillede med,
        hvis appen nåede at se det (ellers None = standard-skin)."""
        skins = self.load_skins()
        games = [dict(m, skin=skins.get(str(m["id"]))) for m in
                 self.book(kind).values() if m["champ"] == champ_id]
        return sorted(games, key=lambda m: -m["time"])

    # ---- skins og splash-billeder
    #
    # Match history siger ikke hvilket skin man brugte, så appen noterer det selv i
    # champ select (selectedSkinId) og i kampen (selectedSkinIndex) - pr. gameId.

    def load_skins(self):
        path = os.path.join(DATA_DIR, f"skins_{getattr(self, 'puuid', None)}.json")
        if getattr(self, "skins_path", None) != path:
            self.skins_path = path
            self.skins = load_account("skins", getattr(self, "puuid", None))[1]
        return self.skins

    def remember_skin(self, game_id, skin_id):
        if not getattr(self, "puuid", None):
            return
        skins = self.load_skins()
        if skins.get(str(game_id)) != skin_id:
            self.skins = dict(skins, **{str(game_id): skin_id})
            save_json(self.skins_path, self.skins)

    def capture_game_skin(self):
        try:
            game = self.lcu.get("/lol-gameflow/v1/session").get("gameData", {})
        except Exception:
            return
        for p in game.get("playerChampionSelections", []):
            if p.get("puuid") == getattr(self, "puuid", None) and game.get("gameId"):
                skin = p["championId"] * 1000 + (p.get("selectedSkinIndex") or 0)
                self.remember_skin(game["gameId"], skin)
                self.current_skin = skin
                self.rekey_champ_select(game["gameId"])
                self.current_game_id = game["gameId"]
                self.current_champ = p["championId"]
                self.skin_done = True   # resten af kampen er der ikke mere at hente

    def champ_data(self, champ_id):
        """Championens data (beskåret): titel, roller, spillestil og alle skins med billedstier.
        Gemmes på disken, så det også virker uden klienten."""
        cache = self.__dict__.setdefault("champ_cache", {})
        if champ_id in cache:
            return cache[champ_id]
        path = os.path.join(DATA_DIR, "champdata", f"{champ_id}.json")
        data = load_json(path)
        fresh = data and time.time() - data.get("_saved", 0) < CHAMP_DATA_DAYS * 86400
        if not fresh:
            try:
                data = champ_trim(json.loads(self.asset_raw(f"/lol-game-data/assets/v1/champions/{champ_id}.json")))
                data["_saved"] = time.time()
                save_json(path, data)
            except Exception:
                if not data:
                    raise
        cache[champ_id] = data
        return data

    def skin_entry(self, champ_id, skin_id):
        """Skinnets data - chromas peger på deres eget skin. Ukendt skin giver standard-skinnet."""
        skins = self.champ_data(champ_id).get("skins", [])
        for sk in skins:
            if sk["id"] == skin_id or skin_id in sk.get("chromas", []):
                return sk
        return skins[0] if skins else {"id": champ_id * 1000, "name": ""}

    def skin_info(self, champ_id, skin_id):
        """(skin-id, navn, splash-sti)"""
        sk = self.skin_entry(champ_id, skin_id)
        return sk["id"], sk.get("name", ""), sk.get("splash")

    ART_KINDS = ("splash", "full", "load", "tile")

    def art(self, kind, champ_id, skin_id=None):
        """JPG-bytes for et skins billede. kind: splash (centreret), full (hele splashen),
        load (højt loading screen-kort) eller tile (kvadrat). Gemmes på disken."""
        sk = self.skin_entry(champ_id, skin_id or champ_id * 1000)
        src = sk.get(kind) or sk.get("splash")
        return cached_file(os.path.join(kind, f"{sk['id']}.jpg"), lambda: self.asset_raw(src))

    def splash(self, champ_id, skin_id=None):
        return self.art("splash", champ_id, skin_id)

    def owned_skin_ids(self):
        """Alle skins man ejer (id'er). Hentes højst hvert 10. minut og gemmes på disken,
        så de også kendes uden klienten."""
        puuid = getattr(self, "puuid", None)
        cache = getattr(self, "owned_skin_cache", None)
        if cache and cache[2] != puuid:
            cache = None                     # en anden konto
        if cache and time.time() - cache[0] < 600:
            return cache[1]
        path = os.path.join(DATA_DIR, f"ownedskins_{puuid}.json")
        try:
            if getattr(self, "offline", False):
                raise LookupError            # gemte data: klienten kan være logget ind på en anden konto
            sid = self.lcu.get("/lol-summoner/v1/current-summoner")["summonerId"]
            rows = self.lcu.get(f"/lol-champions/v1/inventories/{sid}/skins-minimal")
            ids = sorted(sk["id"] for sk in rows if not sk.get("isBase") and not sk.get("disabled")
                         and sk.get("ownership", {}).get("owned"))
            if ids != load_json(path).get("ids"):
                save_json(path, {"ids": ids})
        except Exception:
            ids = cache[1] if cache else load_json(path).get("ids", [])
        self.owned_skin_cache = (time.time(), ids, puuid)
        return ids

    def owned_skins(self):
        """{champion: dit nyeste ejede skin} - bruges når appen ikke har set dit skin endnu."""
        best = {}
        for sid in self.owned_skin_ids():
            best[sid // 1000] = max(best.get(sid // 1000, 0), sid)   # højest id = nyeste skin
        return best

    def display_skin(self, champ_id):
        """(skin, lært): mest brugte skin hvis appen kender det, ellers dit nyeste ejede."""
        fav = self.favorite_skin(champ_id)
        if fav:
            return fav, True
        return self.owned_skins().get(champ_id), False

    def favorite_skin(self, champ_id):
        """Det skin man har brugt mest (blandt kampe hvor appen så det)."""
        counts = {}
        for m in self.champ_matches(champ_id):
            if m["skin"]:
                counts[m["skin"]] = counts.get(m["skin"], 0) + 1
        return max(counts, key=counts.get) if counts else None

    # ---- champ select-registrering (rerolls, bænk)
    #
    # Klienten gemmer ikke rerolls i match history, så appen noterer selv under champ
    # select: hvilken champion man startede med, hvor mange rerolls der blev brugt,
    # hvilke champions der blev rerollet væk, og hvilke der blev taget fra bænken.
    # Gemmes pr. gameId i champselect_<puuid>.json (en ny fil - de gamle røres ikke).

    def champ_selects(self):
        path = os.path.join(DATA_DIR, f"champselect_{getattr(self, 'puuid', None)}.json")
        if getattr(self, "cs_path", None) != path:
            self.cs_path = path
            self.cs_data = load_account("champselect", getattr(self, "puuid", None))[1]
        return self.cs_data

    def track_champ_select(self, session, me_cell, options, bench):
        if not getattr(self, "puuid", None):
            return
        me = next((p for p in session.get("myTeam", []) if p.get("cellId") == me_cell), None)
        champ = (me or {}).get("championId") or 0
        rerolls_left = session.get("rerollsRemaining")
        cs = getattr(self, "cs", None)
        if cs is None:
            key = str(session.get("gameId") or f"cs-{int(time.time() * 1000)}")
            cs = self.cs = {"key": key, "prevChamp": 0, "prevBench": [], "prevRerolls": rerolls_left,
                            "rec": {"time": int(time.time() * 1000), "start": 0, "final": 0,
                                    "allowReroll": bool(session.get("allowRerolling")),
                                    "rerollsStart": rerolls_left, "rerolls": 0,
                                    "rerolledAway": [], "fromBench": [], "options": []}}
        rec = cs["rec"]
        if session.get("gameId") and cs["key"].startswith("cs-"):
            self._move_cs_key(cs["key"], str(session["gameId"]))
        if champ and not rec["start"]:
            rec["start"] = champ
        prev = cs["prevChamp"]
        if champ and prev and champ != prev:
            used = (cs["prevRerolls"] or 0) - (rerolls_left or 0)
            if cs["prevRerolls"] is not None and rerolls_left is not None and used > 0:
                rec["rerolledAway"].append(prev)
            elif champ in cs["prevBench"]:
                rec["fromBench"].append(champ)
        if rec["rerollsStart"] is not None and rerolls_left is not None:
            rec["rerolls"] = max(rec["rerolls"], rec["rerollsStart"] - rerolls_left)
        if champ:
            rec["final"] = champ
        if options:
            rec["options"] = options
        cs.update(prevChamp=champ or prev, prevBench=list(bench), prevRerolls=rerolls_left)
        data = self.champ_selects()
        if data.get(cs["key"]) != rec:
            self.cs_data = dict(data, **{cs["key"]: dict(rec)})
            save_json(self.cs_path, self.cs_data)

    def _move_cs_key(self, old, new):
        data = self.champ_selects()
        if old in data:
            data = dict(data)
            data[new] = data.pop(old)
            self.cs_data = data
            save_json(self.cs_path, data)
        if getattr(self, "cs", None) and self.cs["key"] == old:
            self.cs["key"] = new

    def rekey_champ_select(self, game_id):
        cs = getattr(self, "cs", None)
        if cs and cs["key"].startswith("cs-"):
            self._move_cs_key(cs["key"], str(game_id))

    # ---- champion-klassificering (team-analyse)
    #
    # Bygger på klientens egne data: roller, AD/AP og playstyleInfo (holdbarhed, crowd
    # control, utility, skade, 1-3). Kan rettes lokalt i champion_roles.json - enten den
    # der følger med appen eller en i %LOCALAPPDATA%\ARAM Mastery\ (den vinder).

    def champ_class(self, champ_id):
        cache = self.__dict__.setdefault("class_cache", {})
        if champ_id in cache:
            return cache[champ_id]
        try:
            data = self.champ_data(champ_id)
        except Exception:
            return None
        ps = data.get("playstyleInfo") or {}
        info = {"roles": data.get("roles", []),
                "damageType": (data.get("tacticalInfo") or {}).get("damageType", "kMixed"),
                "durability": ps.get("durability", 0), "crowdControl": ps.get("crowdControl", 0),
                "utility": ps.get("utility", 0), "damage": ps.get("damage", 0)}
        info.update(role_overrides().get(str(champ_id), {}))
        cache[champ_id] = info
        return info

    # ---- kampdetaljer (alle 10 spillere), hentes når man åbner en kamp

    # Detaljerne (alle 10 spillere) bruges også til VIP/MVP på alle gemte kampe, så de hentes
    # i baggrunden - et par stykker pr. opdatering - og gemmes som én fil pr. kamp.

    DETAILS_PER_POLL = 3

    def details_known(self):
        """Id'er (som tekst) på de kampe, hvis detaljer ligger på disken."""
        folder = os.path.join(DATA_DIR, "games", f"{getattr(self, 'puuid', None)}")
        if getattr(self, "details_for", None) != folder:
            self.details_for = folder
            try:
                self.details_have = {f[:-5] for f in os.listdir(folder) if f.endswith(".json")}
            except OSError:
                self.details_have = set()
            self.details_failed = set()
            # Filer fra før DETAIL_VERSION mangler tal, scoren bruger: de hentes igen
            self.details_old = {gid for gid in self.details_have
                                if (load_json(os.path.join(folder, f"{gid}.json")) or {}).get("v", 1) < DETAIL_VERSION}
            self.details_rev = getattr(self, "details_rev", 0) + 1
        return self.details_have

    def details_missing(self):
        have = self.details_known()
        return [m["id"] for m in self.book().values()
                if (str(m["id"]) not in have or str(m["id"]) in self.details_old) and m["id"] not in self.details_failed]

    def sync_details(self):
        if not getattr(self, "puuid", None):
            return
        missing = self.details_missing()
        if not missing:
            return
        times = {m["id"]: m.get("time", 0) for m in self.book().values()}
        missing.sort(key=lambda gid: -times.get(gid, 0))            # nyeste først
        got = 0
        for gid in missing[:self.DETAILS_PER_POLL]:
            try:
                self.game_detail(gid, refresh=str(gid) in self.details_old)
                self.details_have.add(str(gid))
                self.details_old.discard(str(gid))
                got += 1
            except Exception:
                self.details_failed.add(gid)       # prøves igen næste gang appen startes
        if got:
            # Siderne tegnes kun om for hver 15. kamp (og når alt er hentet), ikke hvert sekund.
            done = getattr(self, "details_fetched", 0)
            self.details_fetched = done + got
            if len(missing) == got or self.details_fetched // 15 != done // 15:
                self.details_rev += 1

    def detail_cached(self, game_id):
        """Kampens detaljer, hvis de allerede er hentet (hukommelse eller disk) - ellers None.
        Spørger aldrig klienten."""
        cache = self.__dict__.setdefault("game_cache", {})
        if game_id in cache:
            return cache[game_id]
        if str(game_id) not in self.details_known():
            return None
        saved = load_json(os.path.join(self.details_for, f"{game_id}.json"))
        if saved:
            cache[game_id] = saved
        return saved or None

    def game_detail(self, game_id, refresh=False):
        """refresh: hent fra klienten igen, selvom kampen ligger på disken (ældre fil uden alle tal)."""
        cache = self.__dict__.setdefault("game_cache", {})
        path = os.path.join(DATA_DIR, "games", f"{getattr(self, 'puuid', None)}", f"{game_id}.json")
        if not refresh:
            if game_id in cache:
                return cache[game_id]
            saved = load_json(path)
            if saved:
                cache[game_id] = saved
                return saved
        g = self.lcu.get(f"/lol-match-history/v1/games/{game_id}")
        names = {}
        for pi in g.get("participantIdentities", []):
            pl = pi.get("player", {})
            names[pi["participantId"]] = (pl.get("gameName") or pl.get("summonerName") or "",
                                          pl.get("tagLine") or "", pl.get("puuid"))
        rift = game_kind(g) == "sr"
        players = []
        for p in g.get("participants", []):
            name, tag, puuid = names.get(p["participantId"], ("", "", None))
            players.append(dict(detail_player(p, rift), name=name, tag=tag, me=puuid == getattr(self, "puuid", None)))
        out = {"gameId": game_id, "duration": g.get("gameDuration", 0), "mode": RIFT_QUEUES[g["queueId"]] if rift else g.get("gameMode"),
               "time": g.get("gameCreation"), "players": players, "v": DETAIL_VERSION}
        cache[game_id] = out
        save_json(path, out)
        self.details_known().add(str(game_id))
        return out

    # ---- live-data inde i spillet (Riots officielle Live Client Data API, port 2999)

    def live_game(self):
        """Live-tal fra den igangværende kamp: tid, spillere, K/D/A, items og events.
        None hvis spillet ikke svarer (fx i loading screen)."""
        try:
            if not hasattr(self, "live_ctx"):   # laves kun én gang - det koster at lave en ny hver gang
                self.live_ctx = ssl.create_default_context()
                self.live_ctx.check_hostname = False
                self.live_ctx.verify_mode = ssl.CERT_NONE
            with urllib.request.urlopen("https://127.0.0.1:2999/liveclientdata/allgamedata",
                                        context=self.live_ctx, timeout=1.5) as r:
                data = json.loads(r.read())
        except Exception:
            return None
        if not self.builder.prices and not getattr(self, "prices_tried", False):
            self.prices_tried = True   # kun ét forsøg - ellers venter hver opdatering på netværket
            try:
                self.builder.load()    # item-priser til holdenes guld
            except Exception:
                pass
        return trim_live(data, {v.lower(): k for k, v in self.champs.items()}, self.builder.prices)

    def subset_options(self, session):
        """De champions man kan vælge imellem (tom liste i tilstande uden det)."""
        if not session.get("allowSubsetChampionPicks"):
            return []
        try:
            ids = self.lcu.get("/lol-lobby-team-builder/champ-select/v1/subset-champion-list")
            self.last_options = [c for c in ids if c > 0]
        except Exception:
            pass                              # svarede ikke lige nu: behold valgmulighederne
        return getattr(self, "last_options", [])

    # ---- random build

    def profile(self, champ_id):
        """(primær rolle, skadetype) fra klienten, fx ({"marksman"}, "kPhysical").
        Kun den første rolle bruges - ellers får fx Ashe (marksman, support) support-items."""
        if champ_id not in self.profiles:
            data = self.champ_data(champ_id)
            self.profiles[champ_id] = (set(data.get("roles", [])[:1]),
                                       (data.get("tacticalInfo") or {}).get("damageType", "kMixed"))
        return self.profiles[champ_id]

    def prepare_build(self, champ_id):
        """Laver et build til champen (kun når champ eller tilstand skifter) og sender det
        til shoppen. Returnerer en tekst til statuslinjen."""
        key = (champ_id, self.build_mode, self.kind)
        if not self.build or self.build["key"] != key:
            try:
                profile = self.profile(champ_id) if self.build_mode == "champ" else None
                items = self.builder.make(profile, self.kind == "sr")
            except Exception:
                return "  ·  kunne ikke hente items til random build"
            self.build = {"champ": champ_id, "key": key, "items": items, "sent": False}
            try:
                self.push_item_set(champ_id, items)
                self.build["sent"] = True
            except Exception:
                pass
        if self.build["sent"]:
            return "  ·  random build sendt til shoppen"
        return "  ·  random build klar (kunne ikke sendes til shoppen)"

    def game_build(self):
        """Buildet der vises i loading screen / i spillet."""
        if not self.build_enabled:
            return None
        if not self.build:
            # Appen er startet midt i et spil: find championen og lav et build nu.
            try:
                champ_id = self.current_game_champ()
                profile = self.profile(champ_id) if champ_id and self.build_mode == "champ" else None
                items = self.builder.make(profile, self.kind == "sr")
            except Exception:
                return None
            self.build = {"champ": champ_id, "key": None, "items": items, "sent": False}
        b = self.build
        name = self.champs.get(b["champ"], "") if b["champ"] else ""
        return {"champ": name, "champ_id": b["champ"], "sent": b["sent"],
                "skin": getattr(self, "current_skin", None),
                "mode": self.build_mode if b["key"] is None else b["key"][1],
                "items": self.builder.describe(b["items"])}

    def current_game_champ(self):
        me = self.lcu.get("/lol-summoner/v1/current-summoner")
        game = self.lcu.get("/lol-gameflow/v1/session").get("gameData", {})
        for team in ("teamOne", "teamTwo"):
            for p in game.get(team, []):
                if p.get("puuid") == me.get("puuid") and p.get("championId"):
                    return p["championId"]
        return None

    def item_sets_path(self):
        sid = self.lcu.get("/lol-summoner/v1/current-summoner")["summonerId"]
        return f"/lol-item-sets/v1/item-sets/{sid}/sets"

    def push_item_set(self, champ_id, items):
        """Gemmer buildet som et item set, så det kan ses i shoppen inde i spillet
        (samme metode som Blitz m.fl. bruger). Brugerens egne item sets bevares."""
        path = self.item_sets_path()
        data = self.lcu.get(path)
        sets = [s for s in data.get("itemSets", []) if s.get("uid") != ITEM_SET_UID]
        sets.append({
            "uid": ITEM_SET_UID, "title": "Rift Random Build" if self.kind == "sr" else ITEM_SET_TITLE, "type": "custom",
            "map": "any", "mode": "any", "sortrank": 0, "startedFrom": "blank",
            "associatedChampions": [champ_id], "associatedMaps": [RIFT_MAP if self.kind == "sr" else int(ARAM_MAP)],
            "preferredItemSlots": [],
            "blocks": [{"type": "Random build", "hideIfSummonerSpell": "", "showIfSummonerSpell": "",
                        "items": [{"id": i, "count": 1} for i in items]}],
        })
        data["itemSets"] = sets
        self.lcu.put(path, data)

    def clear_build(self):
        """Efter spillet: glem buildet og fjern item settet fra klienten igen."""
        sent, self.build = self.build and self.build["sent"], None
        if not sent:
            return
        try:
            path = self.item_sets_path()
            data = self.lcu.get(path)
            data["itemSets"] = [s for s in data.get("itemSets", []) if s.get("uid") != ITEM_SET_UID]
            self.lcu.put(path, data)
        except Exception:
            pass

    def item_icon(self, iid):
        if not self.builder.version:
            self.builder.load()   # giver Data Dragon-versionen til ikon-adressen
        return cached_file(os.path.join("items", f"{self.builder.version}-{iid}.png"),
                           lambda: http_get(self.builder.icon_url(iid)))

    def summary(self):
        done = sum(1 for m in self.mastery.values() if m.get("championLevel", 0) >= TARGET_LEVEL)
        return done, len(self.champs)

    def info(self, champ_id):
        """(navn, level, point, ejet, point til næste level)"""
        m = self.mastery.get(champ_id, {})
        return (self.champs.get(champ_id, f"#{champ_id}"),
                m.get("championLevel", 0), m.get("championPoints", 0),
                champ_id in self.owned, m.get("championPointsUntilNextLevel", 0))


class DemoSource(LiveSource):
    """Falske data, så man kan se UI'et uden at være i champ select."""

    DEMO_CHAMPS = {1: "Annie", 22: "Ashe", 51: "Caitlyn", 103: "Ahri", 86: "Garen",
                   99: "Lux", 157: "Yasuo", 412: "Thresh", 238: "Zed", 64: "Lee Sin",
                   10: "Kayle", 11: "Master Yi", 12: "Alistar", 13: "Ryze", 14: "Sion"}

    def connect(self):
        # Hele champion-listen (gemt eller fra CommunityDragon), så demoen ligner en rigtig
        # konto. Uden net: de 15 faste.
        summary = load_json(os.path.join(DATA_DIR, "champions.json"))
        if not summary:
            try:
                summary = summary_trim(json.loads(http_get(CDRAGON + "v1/champion-summary.json")))
                save_json(os.path.join(DATA_DIR, "champions.json"), summary)
            except Exception:
                summary = [{"id": i, "name": n, "description": "", "roles": []} for i, n in self.DEMO_CHAMPS.items()]
        self.set_champions(summary)
        import random
        rnd = random.Random(3)
        self.mastery = {}
        for cid in self.champs:
            r = rnd.random()
            if r < .1:
                continue                      # aldrig spillet
            lv = rnd.choice([1, 2, 3, 4, 5, 5, 6, 7, 7, 8, 9, 10, 10, 11, 13]) if r < .93 else rnd.randint(14, 24)
            span = 11000 if lv >= 10 else 3000
            since = rnd.randint(0, span)
            self.mastery[cid] = {"championLevel": lv, "championPoints": lv * 7400 + since,
                                 "championPointsUntilNextLevel": span - since,
                                 "championPointsSinceLastLevel": since,
                                 "markRequiredForNextLevel": 1 if lv >= 4 and rnd.random() < .5 else 0}
        self.mastery.update({
            1: {"championLevel": 12, "championPoints": 140233, "championPointsUntilNextLevel": 3700,
                "championPointsSinceLastLevel": 7300},
            22: {"championLevel": 7, "championPoints": 61200,
                 "championPointsUntilNextLevel": 4800, "championPointsSinceLastLevel": 6200},
            51: {"championLevel": 4, "championPoints": 15000,
                 "championPointsUntilNextLevel": 6600, "championPointsSinceLastLevel": 9000},
            64: {"championLevel": 6, "championPoints": 40000,
                 "championPointsUntilNextLevel": 0, "championPointsSinceLastLevel": 11000,
                 "markRequiredForNextLevel": 1},
            103: {"championLevel": 10, "championPoints": 98000, "championPointsUntilNextLevel": 9000,
                  "championPointsSinceLastLevel": 2000},
            86: {"championLevel": 3, "championPoints": 9100, "championPointsUntilNextLevel": 1500,
                 "championPointsSinceLastLevel": 900},
            99: {"championLevel": 15, "championPoints": 260500, "championPointsUntilNextLevel": 2500,
                 "championPointsSinceLastLevel": 8500},
            157: {"championLevel": 9, "championPoints": 88000, "championPointsUntilNextLevel": 700,
                  "championPointsSinceLastLevel": 2300},
            412: {"championLevel": 5, "championPoints": 33000, "championPointsUntilNextLevel": 1900,
                  "championPointsSinceLastLevel": 1100}})
        for cid in (10, 11, 12, 13, 14, 238):
            self.mastery.pop(cid, None)
        self.owned = set(self.champs) - {238, 13} - {c for c in self.champs if rnd.random() < .06}
        self.puuid = None
        self.me = {"name": "Demo", "tag": "ARAM", "level": 412, "icon": 4568}
        self.lcu = True
        return True

    def refresh_mastery(self, force=False):
        pass

    def asset_client(self):
        """Låner billeder fra klienten, hvis den kører - ellers CommunityDragon."""
        if not hasattr(self, "icon_lcu"):
            try:
                self.icon_lcu = LCU(*next(find_credentials()))
                self.icon_lcu.raw("/lol-game-data/assets/v1/champion-icons/1.png")
            except Exception:
                self.icon_lcu = None
        return self.icon_lcu

    def profile(self, champ_id):
        return ({"marksman"}, "kPhysical")   # Ashe

    def push_item_set(self, champ_id, items):
        pass

    def owned_skin_ids(self):
        # Hver champion "ejer" et par skins, så skin-galleriet har noget at vise.
        return [c * 1000 + n for c in self.DEMO_CHAMPS for n in (1, 2, 3)]

    def load_skins(self):
        return getattr(self, "skins", {})

    def sync_matches(self, force=False):
        """Falske kampe til demoen (samme tal hver gang): 160 kampe over 10 champions med
        forskellige styrker, så dashboard, grafer og achievements har noget at vise."""
        if getattr(self, "matches", None):
            return
        import random
        rnd = random.Random(7)
        items = [3031, 3089, 3157, 6672, 3071, 3053, 3111, 3006, 3020, 3135, 6653, 3046]
        # champion -> (vægt for hvor ofte den spilles, sejrschance)
        pool = {22: (8, .6), 99: (5, .55), 157: (4, .45), 1: (3, .62), 103: (3, .5),
                86: (2, .58), 412: (2, .4), 64: (1, .5), 51: (1, .65), 10: (1, .35)}
        # ... plus et bredt udvalg af andre champions, som i rigtig ARAM
        for c in rnd.sample(sorted(set(self.champs) - set(pool) - {238, 13}), min(45, max(0, len(self.champs) - 12))):
            pool[c] = (rnd.choice([.3, .5, .5, .8, 1.2]), rnd.uniform(.3, .7))
        champs, weights = list(pool), [w for w, _ in pool.values()]
        self.matches = {}
        # Kampene ligger i klumper (aftener med flere kampe og dage uden), så kalender og
        # tidspunkt-grafer ligner noget. Den nyeste er fra i dag.
        when = time.time() * 1000 - 40 * 60000
        for n in range(420):
            c = 22 if n == 0 else rnd.choices(champs, weights)[0]
            win = rnd.random() < pool[c][1] + (.08 if n < 30 else 0)
            k, d, a = rnd.randint(2, 22) + (4 if win else 0), rnd.randint(3, 15) + (0 if win else 3), rnd.randint(5, 35)
            self.matches[str(n)] = {
                "id": n + 1, "champ": c, "time": int(when),
                "dur": rnd.randint(900, 1600), "mode": rnd.choice(["KIWI", "ARAM", "ARAM"]), "map": 12,
                "win": win, "k": k, "d": d, "a": a,
                "dmg": rnd.randint(14000, 62000) + (8000 if win else 0), "taken": rnd.randint(15000, 50000),
                "heal": rnd.randint(2000, 20000), "gold": rnd.randint(9000, 20000),
                "lvl": rnd.randint(14, 18), "items": rnd.sample(items, 6) + [0],
                "double": rnd.randint(0, 3), "triple": rnd.randint(0, 1),
                "quadra": int(rnd.random() < 0.08), "penta": int(rnd.random() < 0.02),
                "mit": rnd.randint(15000, 110000), "cc": rnd.randint(5, 160), "ccTime": rnd.randint(30, 900),
                "healed": rnd.choice([1, 1, 2, 3, 5]), "spree": rnd.randint(0, 12)}
            # næste (ældre) kamp: oftest samme aften, ellers en eller flere dage før
            when -= rnd.choice([28, 31, 35, 40]) * 60000 if rnd.random() < .68 else rnd.uniform(.6, 3.4) * 86400000
        # Skins på 3 af 4 kampe, så bannerne kan ses (resten bruger standard-skin).
        self.skins = {str(m["id"]): m["champ"] * 1000 + rnd.choice([0, 1, 1, 2, 3])
                      for m in self.matches.values() if m["id"] % 4}
        # Champ select-registreringer med rerolls og bænk-valg for de seneste 40 kampe
        bench_pool = [86, 238, 64, 10, 11, 12, 13, 14, 157, 99]
        self.cs_data = {}
        for m in sorted(self.matches.values(), key=lambda m: -m["time"])[:40]:
            rr = rnd.choice([0, 0, 1, 1, 2])
            away = rnd.sample(bench_pool, rr)
            bench = [m["champ"]] if rnd.random() < .3 else []
            self.cs_data[str(m["id"])] = {"time": m["time"] - 120000, "start": (away or [m["champ"]])[0],
                                          "final": m["champ"], "allowReroll": m["mode"] == "ARAM",
                                          "rerollsStart": 2, "rerolls": rr if m["mode"] == "ARAM" else 0,
                                          "rerolledAway": away if m["mode"] == "ARAM" else [],
                                          "fromBench": bench, "options": []}
        self.rift = self.demo_rift()
        self.matches_rev = 1

    def demo_rift(self):
        """Falske Rift-kampe: mest bot og support, lidt af resten."""
        import random
        rnd = random.Random(21)
        pool = {"BOTTOM": [22, 51, 222, 145], "UTILITY": [412, 99, 117], "MIDDLE": [103, 157, 238], "TOP": [86, 122], "JUNGLE": [64, 11]}
        out, when = {}, time.time() * 1000 - 3 * 3600000
        for n in range(140):
            pos = rnd.choices(list(pool), [8, 4, 3, 1.5, 1])[0]
            sup, win, dur = pos == "UTILITY", rnd.random() < (.56 if pos == "BOTTOM" else .49), rnd.randint(1180, 2350)
            mins = dur / 60
            champ = rnd.choice(pool[pos])
            gid = 900001 + n
            out[str(gid)] = {
                "id": gid, "champ": champ, "time": int(when), "dur": dur, "mode": rnd.choice(["SOLO", "SOLO", "SOLO", "FLEX", "NORMAL", "SWIFT"]),
                "map": 11, "win": win, "pos": pos, "k": rnd.randint(0, 4) if sup else rnd.randint(1, 13) + 2 * win, "d": rnd.randint(1, 9),
                "a": rnd.randint(8, 24) if sup else rnd.randint(2, 13), "dmg": int(mins * rnd.randint(260, 480) if sup else mins * rnd.randint(520, 1250)),
                "taken": int(mins * rnd.randint(450, 1000)), "heal": rnd.randint(1500, 9000), "gold": int(mins * (rnd.randint(260, 320) if sup else rnd.randint(360, 480))),
                "lvl": min(18, int(mins / 2) + 2), "items": rnd.sample([3031, 3094, 6672, 3036, 3072, 3006], 5) + [0, 3363],
                "double": rnd.randint(0, 2), "triple": int(rnd.random() < .15), "quadra": int(rnd.random() < .04), "penta": int(rnd.random() < .01),
                "mit": int(mins * rnd.randint(250, 900)), "cc": rnd.randint(5, 45), "ccTime": rnd.randint(30, 300), "healed": 1, "spree": rnd.randint(0, 9),
                "cs": int(mins * (rnd.uniform(.6, 1.6) if sup else rnd.uniform(5.2, 8.8))), "vision": int(mins * (rnd.uniform(1.6, 3) if sup else rnd.uniform(.5, 1.1))),
                "wards": rnd.randint(5, 30), "turret": 0 if sup else rnd.randint(0, 9000), "obj": rnd.randint(0, 22000)}
            when -= rnd.choice([38, 44, 52]) * 60000 if rnd.random() < .6 else rnd.uniform(.6, 3) * 86400000
        self.ranked = {"SOLO": {"tier": "EMERALD", "division": "II", "lp": 64, "wins": 58, "provisional": False},
                       "FLEX": {"tier": "GOLD", "division": "I", "lp": 21, "wins": 12, "provisional": False}}
        return out

    def ranked_stats(self):
        return self.ranked

    def champ_selects(self):
        return getattr(self, "cs_data", {})

    def load_mates(self):
        """Falske holdkammerater: 3 faste venner, der ofte er med, og tilfældige ellers."""
        if not getattr(self, "mates", None):
            import random
            rnd = random.Random(11)
            friends = [("demo-1", "Poro Enjoyer", "EUW", .55), ("demo-2", "Bridge Troll", "1234", .3),
                       ("demo-3", "Snowball King", "EUW", .12), ("demo-4", "Ice Queen", "DK", .04)]
            self.mates = {}
            mains = {"demo-1": [157, 238, 103], "demo-2": [412, 86], "demo-3": [99, 1, 51], "demo-4": [103, 22]}
            pool = list(self.champs)
            for m in self.book().values():
                gid = str(m["id"])
                row = [{"puuid": p, "name": n, "tag": t,
                        "champ": rnd.choice(mains[p]) if rnd.random() < .6 else rnd.choice(pool)}
                       for p, n, t, chance in friends if rnd.random() < chance]
                while len(row) < 4:
                    k = rnd.randint(1, 10 ** 6)
                    row.append({"puuid": f"rnd-{k}", "name": f"Spiller{k % 9000}", "tag": "EUW", "champ": rnd.choice(pool)})
                self.mates[gid] = row
            self.mates_rev = 1
        return self.mates

    details_rev = 1

    def sync_details(self):
        pass

    def details_missing(self):
        return []

    def detail_cached(self, game_id):
        cache = self.__dict__.setdefault("game_cache", {})
        if game_id not in cache:
            cache[game_id] = self.game_detail(game_id)
        return cache[game_id]

    def game_detail(self, game_id):
        """Falske detaljer: din egen række fra den gemte kamp + 9 tilfældige spillere."""
        import random
        m = next(x for x in self.book().values() if x["id"] == game_id)
        if m.get("pos"):
            return self.demo_rift_detail(m)
        rnd = random.Random(game_id)
        others = rnd.sample([c for c in self.champs if c != m["champ"]], 9)
        names = ["Poro Enjoyer", "Snowball King", "Bridge Troll", "Abyss Walker", "Frost Bite",
                 "Mayhem Max", "Ice Queen", "Kite Runner", "Nexus Ninja"]
        players = [{"champ": m["champ"], "team": 100, "name": "Dig", "tag": "DEMO", "me": True, "win": m["win"],
                    **{k: m[k] for k in ("k", "d", "a", "dmg", "taken", "heal", "gold", "lvl", "items")}}]
        for i, c in enumerate(others):
            team = 100 if i < 4 else 200
            players.append({"champ": c, "team": team, "name": names[i], "tag": "EUW", "me": False,
                            "win": m["win"] if team == 100 else not m["win"],
                            "k": rnd.randint(2, 20), "d": rnd.randint(3, 16), "a": rnd.randint(5, 30),
                            "dmg": rnd.randint(12000, 60000), "taken": rnd.randint(15000, 50000),
                            "heal": rnd.randint(2000, 20000), "gold": rnd.randint(9000, 19000),
                            "lvl": rnd.randint(14, 18), "items": rnd.sample([3031, 3089, 3157, 6672, 3071, 3053, 3111, 3006], 6) + [0]})
        return {"gameId": game_id, "duration": m["dur"], "mode": m["mode"], "time": m["time"], "players": players}

    def demo_rift_detail(self, m):
        import random
        rnd = random.Random(m["id"])
        names = ["Baron Buff", "Ward Wizard", "Dive Coach", "Jungle Gap", "Roam Timer", "Cannon Minion", "Blue Trinket", "Topside Tom", "Gank Pls"]
        usual = {"TOP": [122, 86, 54, 92], "JUNGLE": [64, 11, 254, 121], "MIDDLE": [103, 157, 238, 61], "BOTTOM": [22, 51, 222, 145], "UTILITY": [412, 99, 117, 89]}
        used, players, mins = {m["champ"]}, [], m["dur"] / 60
        for team in (100, 200):
            for pos in POSITIONS:
                if team == 100 and pos == m["pos"]:
                    players.append(dict({k: v for k, v in m.items() if k in ("champ", "win", "k", "d", "a", "dmg", "taken", "heal", "gold", "lvl", "items",
                                         "mit", "cc", "turret", "obj", "cs", "vision", "wards", "pos")}, team=100, name="Dig", tag="DEMO", me=True))
                    continue
                c = rnd.choice([x for x in usual[pos] if x not in used and x in self.champs] or [x for x in self.champs if x not in used])
                used.add(c)
                sup, win = pos == "UTILITY", m["win"] == (team == 100)
                players.append({"champ": c, "team": team, "win": win, "pos": pos, "name": names.pop(0), "tag": "EUW", "me": False,
                    "k": rnd.randint(0, 3) if sup else rnd.randint(1, 10) + 2 * win, "d": rnd.randint(2, 9), "a": rnd.randint(8, 20) if sup else rnd.randint(2, 11),
                    "dmg": int(mins * rnd.randint(250, 450) if sup else mins * rnd.randint(500, 1100)), "taken": int(mins * rnd.randint(450, 1000)),
                    "heal": rnd.randint(1000, 9000), "gold": int(mins * (290 if sup else rnd.randint(350, 460))), "lvl": min(18, int(mins / 2) + 2),
                    "items": rnd.sample([3031, 3094, 6672, 3036, 3072, 3157, 3089, 3071], 5) + [0, 3363], "mit": int(mins * rnd.randint(250, 900)),
                    "cc": rnd.randint(5, 45), "turret": 0 if sup else rnd.randint(0, 7000), "obj": rnd.randint(0, 30000) if pos == "JUNGLE" else rnd.randint(0, 9000),
                    "cs": int(mins * (1.2 if sup else rnd.uniform(5, 8.5))), "vision": int(mins * (2.2 if sup else rnd.uniform(.5, 1.1))), "wards": 10})
        return {"gameId": m["id"], "duration": m["dur"], "mode": m["mode"], "time": m["time"], "players": players}

    def demo_draft(self):
        row = lambda c, pos, hover=False, me=False: {"champ": c, "pos": pos, "hover": hover, "me": me}
        return {"team": [row(86, "TOP"), row(64, "JUNGLE"), row(103, "MIDDLE", True), row(0, "BOTTOM", True, True), row(412, "UTILITY")],
                "enemy": [row(122, None), row(254, None), row(238, None), row(0, None, True), row(0, None, True)],
                "bans": [157, 555, 11, 350, 121], "enemyBans": [119, 84, 517, 89, 777], "pos": "BOTTOM", "mine": 0}

    def moving_select(self):
        """--moving: en ARAM champ select, hvor der byttes med bænken hvert andet sekund, som i en
        rigtig. Samme forløb for alle, der spørger på samme tidspunkt."""
        import random
        now = time.time() / 2
        rnd = random.Random(int(now // 40))
        pool = [c for c in (22, 99, 157, 86, 64, 10, 11, 12, 14, 1, 103, 412, 51, 54, 89, 61, 117, 222, 21, 53) if c in self.champs]
        rnd.shuffle(pool)
        options, team, bench = pool[:3], pool[3:7], []
        for step in range(int(now % 40)):
            if len(bench) < 8 and rnd.random() < .45 and len(pool) > 7 + len(bench):
                bench.append(pool[7 + len(bench)])           # en holdkammerat valgte: resten ryger på bænken
            elif bench:
                side = options if rnd.random() < .25 else team
                i, j = rnd.randrange(len(side)), rnd.randrange(len(bench))
                side[i], bench[j] = bench[j], side[i]
        return [("Vælg mellem", options), ("Bænken", bench), ("Holdkammerater (kan byttes)", team)]

    def champ_positions(self):
        data = load_json(os.path.join(DATA_DIR, "positions.json")) or {"22": ["BOTTOM", "UTILITY"], "51": ["BOTTOM"], "222": ["BOTTOM"], "145": ["BOTTOM"], "81": ["BOTTOM"], "202": ["BOTTOM"]}
        return {int(c): r for c, r in data.items()}

    def poll(self):
        self.sync_matches()
        if self.lcu is None:
            self.connect()
        rift = "--rift" in sys.argv
        self.kind = None if "--lobby" in sys.argv and not rift else "sr" if rift else "aram"
        if "--postgame" in sys.argv:
            last = max(self.book("sr" if rift else "aram").values(), key=lambda m: m["time"])
            self.current_game_id, self.current_champ = last["id"], last["champ"]
            return {"status": "Kampen er slut (DEMO)", "summary": self.summary(),
                    "overview": list(self.champs), "phase": "EndOfGame"}
        if "--ingame" in sys.argv:
            self.current_champ = 22
            state = {"status": "I kamp (DEMO)", "summary": self.summary(),
                     "overview": list(self.champs), "phase": "InProgress", "live": demo_live(self.champs, rift)}
            if self.game_pause:
                state["live"], state["paused"] = None, True
            if self.build_enabled:
                if self.build and self.build["key"][1] != self.build_mode:
                    self.build = None
                self.prepare_build(22)
                state["build"] = self.game_build()
            return state
        if "--lobby" in sys.argv:
            return {"status": "I lobby (DEMO)", "summary": self.summary(),
                    "overview": list(self.champs), "phase": "Lobby"}
        if rift:
            return {"status": "Champ select (DEMO)", "phase": "ChampSelect", "draft": self.demo_draft(),
                    "sections": [("Din champion", []), ("Holdkammerater (kan byttes)", [86, 64, 103, 412])],
                    "summary": self.summary(), "overview": list(self.champs)}
        if "--moving" in sys.argv:
            return {"status": "Champ select (DEMO)", "phase": "ChampSelect", "sections": self.moving_select(),
                    "summary": self.summary(), "overview": list(self.champs)}
        return {"status": "Champ select (DEMO)",
                "sections": [("Vælg mellem", [22, 99, 157]),
                             ("Bænken", [86, 238, 64, 10, 11, 12, 13, 14]),
                             ("Holdkammerater (kan byttes)", [1, 103, 412, 51])],
                "summary": self.summary(), "overview": list(self.champs)}


def demo_live(champs, rift=False):
    """Falske live-data til demoen: en kamp der tikker af sted. Hændelserne kommer fra en fast
    strøm (samme seed), så kills, tårne og kill-feed hænger sammen og nye hændelser dukker op
    løbende - præcis som i en rigtig kamp."""
    import random
    epic = rift and "--epic" in sys.argv          # over 100 minutter: tester, at de største tal kan være der
    hour = epic or (rift and "--hour" in sys.argv)    # en kamp på over en time
    late = hour or (rift and "--late" in sys.argv)    # en lang kamp, hvor det ene hold har taget næsten alt
    t = int(time.time()) % 900 + (6120 if epic else 3720 if hour else 2460) if late else int(time.time()) % 1500 + 60
    ids = [22, 1, 103, 412, 51, 99, 157, 86, 238, 64]
    if rift:                              # holdene i rollernes rækkefølge; mig selv i bot
        ids = [86, 64, 103, 22, 412, 122, 254, 238, 51, 99]
    my = 3 if rift else 0
    objectives = {"ORDER": {}, "CHAOS": {}}
    drakes = ["Fire", "Water", "Earth", "Air", "Hextech"]
    names = ["Dig", "Poro Enjoyer", "Snowball King", "Bridge Troll", "Abyss Walker",
             "Frost Bite", "Mayhem Max", "Ice Queen", "Kite Runner", "Nexus Ninja"]
    stream = random.Random(7)
    events, kills, deaths, towers = [], [0] * 10, [0] * 10, {"ORDER": 0, "CHAOS": 0}
    now, eid = 20, 0
    while True:
        now += stream.randint(7, 16) * (3 if late else 1)
        if now >= t:
            break
        side = 0 if stream.random() < .55 else 5
        team = "ORDER" if side == 0 else "CHAOS"
        r = stream.random()
        if r < .08 and towers[team] < 5:   # ARAM har 4 tårne og 1 inhibitor pr. hold
            towers[team] += 1
            events.append({"type": "TurretKilled", "id": eid, "time": now, "killer": 0, "victim": 0, "streak": 0, "team": team})
            eid += 1
            continue
        if rift and .08 <= r < .17:
            kind = "DragonKill" if r < .13 else "BaronKill" if now > 1200 else "HordeKill" if now < 600 else "HeraldKill"
            got = objectives[team]
            ev = {"type": kind, "id": eid, "time": now, "killer": ids[side + 1], "victim": 0, "streak": 0, "team": team}
            if kind == "DragonKill":
                ev["dragon"] = "Elder" if max(o.get("dragon", 0) for o in objectives.values()) >= 4 else drakes[eid % 5]
                got["dragon"] = got.get("dragon", 0) + 1
                got.setdefault("dragons", []).append(ev["dragon"])
            else:
                key = OBJECTIVE_EVENTS[kind]
                got[key] = got.get(key, 0) + 1
            events.append(ev)
            eid += 1
            continue
        n = 1 if r < .74 else 2 if r < .87 else 3 if r < .94 else 4 if r < .98 else 5
        k = side + stream.randint(0, 4)
        for _ in range(n):
            v = (5 - side) + stream.randint(0, 4)
            kills[k] += 1
            deaths[v] += 1
            events.append({"type": "ChampionKill", "id": eid, "time": now, "killer": ids[k], "victim": ids[v], "streak": 0, "team": team})
            eid += 1
        if n > 1:
            events.append({"type": "Multikill", "id": eid, "time": now, "killer": ids[k], "victim": 0, "streak": n, "team": team})
            eid += 1
        if n == 5:
            events.append({"type": "Ace", "id": eid, "time": now, "killer": 0, "victim": 0, "streak": 0, "team": team})
            eid += 1
    team_kills = [sum(kills[:5]), sum(kills[5:])]
    if late:
        objectives = {"ORDER": {"dragon": 2, "dragons": ["Earth", "Air"], "herald": 1},
                      "CHAOS": {"dragon": 6, "dragons": ["Fire", "Earth", "Water", "Hextech", "Elder", "Elder"], "baron": 3, "grubs": 3}}
    if hour:
        objectives = {"ORDER": {"dragon": 5, "dragons": ["Earth", "Air", "Water", "Elder", "Elder"], "baron": 2, "herald": 1},
                      "CHAOS": {"dragon": 8, "dragons": ["Fire", "Earth", "Water", "Hextech"] + ["Elder"] * 4, "baron": 5, "atakhan": 1, "grubs": 3}}
    if epic:
        objectives = {"ORDER": {"dragon": 7, "dragons": ["Earth", "Air", "Water"] + ["Elder"] * 4, "baron": 6, "herald": 1},
                      "CHAOS": {"dragon": 14, "dragons": ["Fire", "Earth", "Water", "Hextech"] + ["Elder"] * 10, "baron": 11, "atakhan": 1, "grubs": 3}}
    rnd = random.Random(t // 20)
    players = []
    for i, cid in enumerate(ids):
        pr = random.Random(i)
        n_items = min(6, 1 + t // 220)
        players.append({"champ": cid, "name": names[i], "team": "ORDER" if i < 5 else "CHAOS",
                        "level": min(18, 6 + t // 120 + pr.randint(-1, 1)), "dead": rnd.random() < .12,
                        "respawn": rnd.randint(5, 30), "me": i == my, "k": kills[i], "d": deaths[i],
                        "a": int(team_kills[i // 5] * .45) + i % 3, "cs": t // (6 if epic else 8 if hour else 18) + pr.randint(-6, 6),
                        "items": pr.sample([3006, 3031, 6672, 3046, 3072, 3036, 3089, 3157, 3020, 3153], 6)[:n_items],
                        "worth": int(t * 5.2 + kills[i] * 300 + pr.randint(0, 400)),
                        **({"pos": POSITIONS[i % 5]} if rift else {})})
    return {"time": t, "mode": "CLASSIC" if rift else "ARAM", "gold": rnd.randint(300, 2500), "level": players[my]["level"],
            "players": players, "events": events[-10:], "towers": towers, **({"kind": "sr", "objectives": objectives} if rift else {})}