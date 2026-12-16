<p align="center">
  <img src="assets/icon_1024.png" width="120" alt="ARAM Mastery">
</p>

<h1 align="center">ARAM Mastery</h1>

<p align="center">
  A free companion app for League of Legends, for ARAM and Summoner's Rift.<br>
  Track every game, see how you really play, and get every champion to your mastery goal.
</p>

<p align="center">
  <a href="../../releases/latest"><b>Download for Windows</b></a>
</p>

<p align="center">
  <img src="docs/screenshots/start.jpg" width="820" alt="The start screen: ARAM Mastery or Rift Mastery">
</p>

## What it does

**Two sides in one app.** ARAM Mastery and Rift Mastery each have their own games, statistics, score and achievements. The app switches to the right one by itself when you enter a lobby, champ select or a game.

**Mastery goal.** Pick a level (for example mastery 10) and see how far you are on every champion, who is closest to the next level, and what is still missing.

**Champ select.** Your options, the bench and your teammates with mastery levels. A team analysis (AD/AP split, frontline, engage, utility) and recommendations based on *your own* numbers: best overall, best win rate, most played and closest to the next mastery level.

**Champ select on the Rift.** Both teams, bans and your best picks for the role you were given, based on your own games and your mastery.

**In game.** A live screen built on Riot's official Live Client Data API: K/D/A, gold, a tug-of-war bar between the teams, the scoreboard, and a record hunt that shows which personal records and achievements you can reach in this game. On the Rift also dragons, dragon soul, Baron and the other objectives.

**After the game.** Victory or defeat with your numbers compared to your average on the champion, mastery progress, a score, and who carried.

**MVP and score.** Every player in a game gets a score in five categories, measured against what their champion (on the Rift: their role) normally does. Hover a placement to see how it adds up.

**Insights.** Your playstyle, when you win, your share of the team's damage and gold, and a calendar of your games.

**Achievements.** More than 40 achievements for ARAM and more than 40 for the Rift with up to 6 levels each, unlocked automatically from your games.

**Celebrations.** When a champion reaches a new mastery level, its splash art fills the window and the real mastery crest flies in.

**Friends.** Follow other players and race them to the mastery goal, or for rank on the Rift. People who use the app and share their profile show their whole history.

**Profiles.** Create a profile (or continue as a guest). Every League account you log into joins your profile by itself, and you can switch between them with one click.

**Random build.** Rolls a random build in champ select and sends it to the in-game shop as an item set.

<p align="center">
  <img src="docs/screenshots/dashboard.jpg" width="405" alt="The overview in ARAM Mastery">
  <img src="docs/screenshots/rift-overview.jpg" width="405" alt="The overview in Rift Mastery">
</p>
<p align="center">
  <img src="docs/screenshots/rift-champ-select.jpg" width="405" alt="Champ select on Summoner's Rift">
  <img src="docs/screenshots/rift-in-game.jpg" width="405" alt="In game on Summoner's Rift">
</p>
<p align="center">
  <img src="docs/screenshots/champ-select.jpg" width="405" alt="Champ select">
  <img src="docs/screenshots/in-game.jpg" width="405" alt="In game">
</p>
<p align="center">
  <img src="docs/screenshots/champion.jpg" width="405" alt="A champion page">
  <img src="docs/screenshots/insights.jpg" width="405" alt="Insights">
</p>
<p align="center">
  <img src="docs/screenshots/match.jpg" width="405" alt="A game">
  <img src="docs/screenshots/celebration.jpg" width="405" alt="Mastery celebration">
</p>
<p align="center">
  <img src="docs/screenshots/achievements.jpg" width="405" alt="Achievements">
  <img src="docs/screenshots/friends.jpg" width="405" alt="Friends">
</p>

## Download

Get **`ARAM Mastery Setup X.Y.Z.exe`** from **[Releases](../../releases/latest)** and run it. The app installs for your user only (no administrator needed), and it updates itself from inside the app.

Prefer not to install? Download the zip, unpack it and start `ARAM Mastery.exe` in the folder.

**Requirements**
- Windows 10 or 11. The app uses Edge WebView2, which comes with Windows.
- The League of Legends client. The app also works without it and shows what it has saved.

**If Windows blocks it**
- *"Windows protected your PC"* (SmartScreen) appears because the app is not signed with a paid certificate. Click **More info** and then **Run anyway**.
- If **Microsoft Defender** removes the file as "Trojan ... !ml", it is a false machine-learning alarm that hits many small Python programs. All the code of the app is in this repository. Restore the file under *Windows Security → Protection history*, or report it as a false positive to Microsoft: https://www.microsoft.com/wdsi/filesubmission

## Is it allowed?

The app reads from the League client's local API and Riot's Live Client Data API, the same sources other companion apps use. It does not touch the game's memory and does not automate anything in the game. The only thing it writes is the random build, saved as an ordinary item set.

## Where do the numbers come from?

Everything is calculated from data the League client actually provides. What does not exist is shown as unavailable instead of being guessed.

- **Games.** The client only gives your latest games, so the app saves every ARAM and Rift game itself. Statistics get more precise the longer you use the app.
- **Mastery after a game.** The client only refreshes its mastery numbers when it starts, so the app reads the update after every game and shows the new numbers right away.
- **Skins and bench picks.** The client does not store which skin you used or what happened in champ select. The app records it itself.
- **Your data** is stored locally in `%LOCALAPPDATA%\ARAM Mastery\`.

## Privacy

Short version: your data stays on your computer. If sharing is on, your own numbers are sent to the ARAM Mastery server so friends can see them, and if you create a profile the server stores your username, email and a hash of your password. No ads, no tracking, and you can delete everything from inside the app.

The whole text is in [PRIVACY.md](PRIVACY.md).

## Bugs and ideas

Use **Settings → Help and feedback → Report a bug** in the app, or open an issue here.

## Run from source

```bash
pip install -r requirements.txt
python aram_mastery.py                  # with the real client
python aram_mastery.py --demo --lobby   # fake data: overview
python aram_mastery.py --demo           # fake data: champ select
python aram_mastery.py --demo --ingame  # fake data: in game
python aram_mastery.py --demo --rift    # any of them on Summoner's Rift
```

`python build.py` builds the folder, the zip and (with [Inno Setup](https://jrsoftware.org/isinfo.php) installed) the installer. The version number is `VERSION` in `core.py`.

| File / folder | Contents |
|---|---|
| `core.py` | Everything that talks to the League client: mastery, champ select, match history, skins, live game |
| `stats.py`, `insights.py`, `scoredata.py`, `riftdata.py` | Statistics, records, achievements, the score and the insights |
| `aram_mastery.py` | The window (pywebview) and a small local server on 127.0.0.1 |
| `userprofile.py`, `share.py`, `friends.py` | Profiles, sharing and the Friends page |
| `updater.py` | The in-app update from this repository's releases |
| `web2/` | The interface (plain HTML, CSS and JavaScript) |
| `web/` | The classic, narrow interface (Settings → Interface) |

The code and comments are mostly in Danish. The app itself is in English and Danish.

## License

The source is here so you can see exactly what the app does, and build it yourself. It is not open source: you may not redistribute it, publish modified versions or sell it. See [LICENSE](LICENSE).

## Legal

ARAM Mastery isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

The mastery crest in the icon, the champion images and other game assets belong to Riot Games. The app is free and may not be sold.

The typeface Cinzel is released under the SIL Open Font License (see `web/fonts/OFL-cinzel.txt`).
