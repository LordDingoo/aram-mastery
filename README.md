<p align="center">
  <img src="assets/icon_1024.png" width="120" alt="ARAM Mastery">
</p>

<h1 align="center">ARAM Mastery</h1>

<p align="center">
  En companion-app til League of Legends, bygget til ARAM. Få overblik over dine kampe, se din udvikling og få alle champions op på dit mastery-mål.
</p>

<p align="center">
  <img src="docs/screenshots/dashboard.png" width="270" alt="Dashboard">
  <img src="docs/screenshots/champ-select.png" width="270" alt="Champ select med holdanalyse og anbefalinger">
  <img src="docs/screenshots/udvikling.png" width="270" alt="Champion-udvikling">
</p>

## Funktioner

**Dashboard.** Antal kampe, winrate, sejre og tab, nuværende streak, din mest spillede og bedst præsterende champion, mastery-fremgang og dine seneste 5 kampe. Personlige rekorder og ARAM-statistik (rerolls og bænk) ligger foldet ind under.

**Champions.** Mastery-oversigten med dit eget mål (fx level 10), søgning, filtre og en splash-bølge, når du holder musen over en champion. Klik på en champion for:
- **Oversigt:** winrate, KDA, skade, varighed og personlige rekorder med championen
- **Udvikling:** grafer over winrate over tid, KDA og skade pr. kamp, plus dine seneste sejre og tab
- **Kampe:** alle gemte kampe med championen, med banner i det skin du brugte

**Achievements med levels.** 42 ARAM-achievements med op til 6 levels hver (Bronze, Sølv, Guld, Platin, Diamant og Mester), i alt 225 levels, fordelt på multikills, kamp, skade, support, tank, sejre, champions, progression og champ select. Fx Pentakill (1, 5, 10, 25 og 50 pentakills), Helbreder (heal i alt), Kontrolfreak (CC-score) og Uigennemtrængelig (afbødet skade). De låses op automatisk ud fra dine kampe, dit mastery og champ select. Hvert level får sin egen dato, og du ser altid fremgangen mod det næste. Heal og skjold på holdkammerater giver klienten ikke, så de er ikke med.

**Fejringer.** Når en champion stiger i mastery, fylder dens splash vinduet, og det rigtige mastery-emblem flyver ind med lysstråler, konfetti og en valgfri fanfare (slået fra som standard). Ekstra fejring, når du når dit mål. Nye achievement-levels vises som en tydelig notifikation øverst, appen blinker i proceslinjen, og fanen viser hvor mange nye du ikke har set.

**Match History.** Alle gemte ARAM-kampe med filter for sejr/tab og champion. Klik på en kamp for at se begge hold med alle 10 spillere, K/D/A, skade og items, og hvad der skete i champ select (rerolls og bænk).

**Champ select.** Dine 2-3 valgmuligheder, bænken og holdkammeraterne med mastery-level. Derudover:
- **Holdanalyse:** AD/AP-fordeling, frontline, engage og utility, med en kort anbefaling som "Jeres hold mangler frontline"
- **Anbefalinger** ud fra *dine egne* tal: Best Overall, Best Win Rate, Most Played og Mastery Priority
- **Sammenligning** af de champions, du kan få

**I kamp.** En live kamp-skærm via Riots officielle Live Client Data API: kamp-ur, din K/D/A, level, CS og guld, rekord-jagt (fx kills mod din rekord med championen og achievements du kan nå i kampen), scoreboard for begge hold med items og respawn-tid, kill-feed og dit random build med flueben ved de items, du har købt.

**Efter kampen.** Sejr eller tab med dine tal sammenlignet med dit snit med championen, mastery-point og karakter, rekorder du slog, achievements du låste op og et link til hele kampen.

**Dansk og engelsk.** Vælg sprog under Settings. Det skifter med det samme, også tekster fra klienten, achievements og holdanalysen, og tal vises i engelsk format.

**Random build.** Laver et tilfældigt build (helt tilfældigt eller tilpasset din champion) i champ select, viser det i loading screen og sender det til shoppen i spillet som et item set.

<p align="center">
  <img src="docs/screenshots/champion.png" width="270" alt="Champion-side">
  <img src="docs/screenshots/kamp.png" width="270" alt="Kampvisning">
  <img src="docs/screenshots/achievements.png" width="270" alt="Achievements">
</p>

## Download

Hent **`ARAM Mastery Setup X.Y.Z.exe`** under **[Releases](../../releases)** og kør den. Appen installeres for din bruger (uden administrator), ligger i Startmenuen og kan afinstalleres under *Indstillinger → Apps*.

**Opdatering:** kør bare den nye Setup-fil. Den erstatter den gamle version, så der kun er én installation, og dine kampe, achievements og indstillinger bliver liggende.

Vil du hellere undgå at installere, kan du hente zip-filen, udpakke den og starte `ARAM Mastery.exe` i mappen.

**Krav**
- Windows 10 eller 11. Appen bruger Edge WebView2, som følger med Windows.
- League of Legends-klienten skal køre. Appen læser fra klientens lokale API og ændrer ikke noget, bortset fra at random build gemmes som et item set.
- Internet første gang, så item-listen og billederne kan hentes. Derefter gemmes de lokalt.

**Hvis Windows blokerer den**
- *"Windows beskyttede din pc"* (SmartScreen) vises, fordi appen ikke er signeret med et betalt certifikat. Tryk på **Flere oplysninger** og derefter **Kør alligevel**.
- Hvis **Microsoft Defender** fjerner filen som "Trojan ... !ml", er det en fejlagtig maskinlærings-alarm, som rammer mange små Python-programmer. Appen indeholder ingen skadelig kode, og al kode ligger her i repoet. Gendan filen under *Windows-sikkerhed → Beskyttelseshistorik*, eller rapportér den som fejlalarm hos Microsoft: https://www.microsoft.com/wdsi/filesubmission

## Hvor kommer tallene fra?

Alt beregnes ud fra data, som League-klienten faktisk leverer. Det, der ikke findes, vises som utilgængeligt i stedet for at blive gættet.

- **Kampe.** Klienten giver kun dine seneste ca. 20 kampe, så appen gemmer selv hver ARAM-kamp. Statistik, grafer og achievements bygger på de gemte kampe og bliver mere præcise, jo længere appen har været i brug.
- **Kampdetaljer** (alle 10 spillere) hentes fra klienten, når du åbner en kamp.
- **Mastery efter en kamp.** Klienten opdaterer kun sine mastery-tal, når den starter. Appen læser derfor mastery-opdateringen efter hver kamp og viser de nye tal med det samme.
- **Skins, rerolls og bænk-valg.** Klienten gemmer ikke, hvilket skin du brugte, eller hvad der skete i champ select. Appen registrerer det selv fra den version, hvor funktionen kom, og frem. Indtil den har set dig spille en champion, bruges dit nyeste ejede skin.
- **Holdanalysen** bygger på klientens egne champion-data (roller, AD/AP og spillestil). Den er vejledende og kan rettes i `champion_roles.json`.
- **Data** ligger lokalt i `%LOCALAPPDATA%\ARAM Mastery\`. Ingen eksterne statistik-tjenester.
- **Deling** (kan slås fra under Indstillinger → Deling): appen sender spillerens egne tal (Riot ID, mastery, achievement-tal og de gemte ARAM-kampe uden andre spilleres navne) til delingsserveren, så andre med appen kan se dem på Venner-siden. Intet sendes, før appen har vist beskeden om det, og slås deling fra, slettes profilen på serveren. Serveren er `server/server.py` (stdlib + SQLite) og kører på `kodeskuret.duckdns.org/aram-mastery`; appens del er `share.py`.
- **Venner-siden** henter spillere uden appen fra League-klienten (mastery og de seneste 20 kampe) i `friends.py`. `riot.py` er et valgfrit tilskud med en Riot API-nøgle (ældre almindelige ARAM-kampe); nøglen ligger aldrig i repoet.

## Kør fra kildekoden

```bash
pip install -r requirements.txt
python aram_mastery.py                  # med den rigtige klient
python aram_mastery.py --demo --lobby   # falske data: dashboard og oversigt
python aram_mastery.py --demo           # falske data: champ select
python aram_mastery.py --demo --ingame  # falske data: random build i kamp
```

### Byg appen

```bash
python build.py
```

Laver mappen `ARAM Mastery X.Y.Z`, zip-filen og, hvis [Inno Setup](https://jrsoftware.org/isinfo.php) er installeret (`winget install JRSoftware.InnoSetup`), installeren `ARAM Mastery Setup X.Y.Z.exe` ud fra `installer.iss`. Appen bygges som mappe og ikke som én selvudpakkende exe, fordi antivirus ofte fejlagtigt markerer den slags.

Versionsnummeret står i `VERSION` i `core.py`.

## Projektet

| Fil / mappe | Indhold |
|---|---|
| `core.py` | Alt der snakker med League-klienten: mastery, champ select, match history, skins, rerolls, kampdetaljer og random builds |
| `stats.py` | Statistik, rekorder, streaks, reroll-statistik og achievements, beregnet ud fra de gemte kampe |
| `aram_mastery.py` | Vinduet (pywebview), en lille lokal server på 127.0.0.1, holdanalyse og anbefalinger |
| `web/` | Brugerfladen: `index.html`, `style.css`, `app.js` (kerne og navigation) og `js/` (én fil pr. side; `i18n.js` er den engelske oversættelse) |
| `champion_roles.json` | Lokale rettelser til holdanalysens champion-klassificering |
| `assets/` | App-ikonet og scriptet der laver det (`make_icon.py`) |

Version 1 (1.4.4) ligger på grenen `version-1`.

## Juridisk

ARAM Mastery er ikke godkendt af Riot Games og afspejler ikke synspunkterne eller holdningerne hos Riot Games eller nogen, der officielt er involveret i at producere eller administrere Riot Games' ejendomme. Riot Games og alle tilknyttede ejendomme er varemærker eller registrerede varemærker tilhørende Riot Games, Inc.

Mastery-emblemet i ikonet og champion-billederne tilhører Riot Games. Appen er gratis og må ikke sælges.

Skrifttypen Cinzel er udgivet under SIL Open Font License (se `web/fonts/OFL-cinzel.txt`).

## To brugerflader (fra 3.0.0)

Appen har to brugerflader, som man skifter imellem under Indstillinger → Brugerflade:

- **Ny** (`web2/`, standard): bredt vindue, Indsigt-siden, MVP/SVP, skin-galleri, søgning med Ctrl+K.
- **Klassisk** (`web/`): det smalle vindue, appen altid har haft.

Begge får data fra den samme backend (`core.py`, `stats.py`, `insights.py`) og bruger de samme
gemte data. Patch notes skrives ét sted (`web/js/patchnotes.js`) og vises i begge.
`python aram_mastery.py --demo --ui classic` eller `--ui new` vælger brugerflade for én kørsel.
Appen virker også uden League-klienten: den viser det gemte, og billeder hentes fra CommunityDragon.
