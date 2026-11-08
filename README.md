<p align="center">
  <img src="assets/icon_1024.png" width="120" alt="ARAM Mastery">
</p>

<h1 align="center">ARAM Mastery</h1>

<p align="center">
  En lille app til League of Legends, der hjælper dig med at få alle champions op på dit mastery-mål i ARAM.
</p>

<p align="center">
  <img src="docs/screenshots/oversigt.png" width="270" alt="Oversigt">
  <img src="docs/screenshots/boelge.png" width="270" alt="Splash-bølge ved hover">
  <img src="docs/screenshots/champion.png" width="270" alt="Champion-side med statistik">
</p>

## Funktioner

- **Mastery-oversigt.** Se hvor mange champions du har på dit mål (fx level 10), sorter og søg, og se præcis hvor mange levels hver champion mangler. Du vælger selv målet.
- **Champ select.** Når du er i champ select, vises dine 2-3 valgmuligheder, bænken og dine holdkammeraters champions med dit mastery-level. Så kan du se, hvem der er værd at tage.
- **Statistik og match history pr. champion.** Klik på en champion for sejrsrate, KDA, skade, bedste kamp og en liste over dine kampe med items. Hver kamp har et banner med det skin, du spillede med.
- **Random build.** Laver et tilfældigt build (helt tilfældigt eller tilpasset din champion) i champ select, viser det i loading screen og sender det til shoppen i spillet som et item set.
- **Lækker brugerflade.** Din mest spillede champion som baggrund, glas-effekter og en splash-bølge, når du holder musen over en champion.

<p align="center">
  <img src="docs/screenshots/champ-select.png" width="270" alt="Champ select">
  <img src="docs/screenshots/random-build.png" width="270" alt="Random build i kamp">
</p>

## Download

Hent den nyeste `ARAM Mastery X.Y.Z.exe` under **[Releases](../../releases)** og kør den. Der skal ikke installeres noget.

**Krav**
- Windows 10 eller 11. Appen bruger Edge WebView2, som følger med Windows.
- League of Legends-klienten skal køre. Appen læser fra klientens lokale API og ændrer ikke noget, bortset fra at random build gemmes som et item set.
- Internet første gang, så item-listen og billederne kan hentes. Derefter gemmes de lokalt.

> Windows viser måske *"Windows beskyttede din pc"*, fordi exe-filen ikke er signeret. Tryk på **Flere oplysninger** og derefter **Kør alligevel**.

## Godt at vide

- **Mastery efter en kamp.** Klienten opdaterer kun sine mastery-tal, når den starter. Appen læser derfor mastery-opdateringen efter hver kamp og viser de nye tal med det samme, så længe appen er åben, når kampen slutter.
- **Match history.** Klienten giver kun dine seneste ca. 20 kampe, så appen gemmer selv hver ARAM-kamp. Historikken vokser, hver gang appen er åben.
- **Skins.** Klienten husker ikke, hvilke skins du har brugt. Appen noterer det selv fremover. Indtil den har set dig spille en champion, bruges dit nyeste ejede skin.
- **Hvor gemmes data.** Alt ligger lokalt i `%LOCALAPPDATA%\ARAM Mastery\`: indstillinger, gemte kampe, skins og billed-cache.

## Kør fra kildekoden

```bash
pip install -r requirements.txt
python aram_mastery.py                  # med den rigtige klient
python aram_mastery.py --demo --lobby   # falske data: oversigt
python aram_mastery.py --demo           # falske data: champ select
python aram_mastery.py --demo --ingame  # falske data: random build i kamp
```

### Byg exe-filen

```bash
pyinstaller --onefile --noconsole --name "ARAM Mastery 1.4.4" --icon assets/icon.ico --add-data "web;web" aram_mastery.py
```

Versionsnummeret står i `VERSION` i `core.py`.

## Projektet

| Fil / mappe | Indhold |
|---|---|
| `core.py` | Alt der snakker med League-klienten: mastery, champ select, match history, skins og random builds |
| `aram_mastery.py` | Vinduet (pywebview) og en lille lokal server på 127.0.0.1, der giver siden data og billeder |
| `web/` | Brugerfladen: `index.html`, `style.css`, `app.js` og skrifttypen Cinzel |
| `assets/` | App-ikonet og scriptet der laver det (`make_icon.py`) |

## Juridisk

ARAM Mastery er ikke godkendt af Riot Games og afspejler ikke synspunkterne eller holdningerne hos Riot Games eller nogen, der officielt er involveret i at producere eller administrere Riot Games' ejendomme. Riot Games og alle tilknyttede ejendomme er varemærker eller registrerede varemærker tilhørende Riot Games, Inc.

Mastery-emblemet i ikonet og champion-billederne tilhører Riot Games. Appen er gratis og må ikke sælges.

Skrifttypen Cinzel er udgivet under SIL Open Font License (se `web/fonts/OFL-cinzel.txt`).
