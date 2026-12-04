// Sprog: dansk (standard) eller engelsk. Appen skrives på dansk; når engelsk er valgt,
// oversætter denne fil alt det, der bliver vist - også tekster fra backenden (status,
// holdråd, achievements) - i det øjeblik det kommer på skærmen. Den originale danske tekst
// gemmes, så man kan skifte frem og tilbage uden at genindlæse.
//
// Tre lag: 1) hele tekster (EXACT), 2) mønstre med tal (RULES), 3) ord og fraser (WORDS).
// Nye tekster tilføjes her - resten af koden skal ikke ændres.

let LANG = "da";

const TIERS_EN = { Bronze: "Bronze", Sølv: "Silver", Guld: "Gold", Platin: "Platinum", Diamant: "Diamond", Mester: "Master" };

const EXACT = {
  // skift af brugerflade (3.0.0) og visning uden League
  "Deling": "Sharing", "Del min profil med andre, der bruger appen": "Share my profile with others who use the app",
  "Dine egne tal sendes til ARAM Masterys server: Riot ID, mastery, achievements og dine gemte ARAM-kampe. Så kan dine venner se dem på Venner-siden i den nye brugerflade. Slår du det fra, slettes din profil på serveren.": "Your own numbers are sent to the ARAM Mastery server: Riot ID, mastery, achievements and your saved ARAM games. Then your friends can see them on the Friends page in the new interface. If you turn it off, your profile on the server is deleted.",
  "Alt gemmes lokalt på din computer: gemte kampe, skins, champ select-registreringer, achievements og indstillinger. Er deling slået til, sendes en kopi af dine egne tal også til serveren.": "Everything is saved locally on your computer: saved games, skins, champ select records, achievements and settings. If sharing is on, a copy of your own numbers is also sent to the server.",
  "Din profil deles nu med andre, der bruger ARAM Mastery": "Your profile is now shared with others who use ARAM Mastery",
  "Dine egne tal (mastery, achievements og gemte ARAM-kampe) sendes til appens server, så dine venner kan se dem på Venner-siden i den nye brugerflade. Det kan slås fra under Settings → Deling.": "Your own numbers (mastery, achievements and saved ARAM games) are sent to the app's server, so your friends can see them on the Friends page in the new interface. It can be turned off under Settings → Sharing.",
  "Brugerflade": "Interface", "Den nye eller den klassiske": "The new one or the classic", "Ny": "New", "Klassisk": "Classic",
  "Den nye har bredt vindue, Indsigt og MVP/SVP. Alle dine data er de samme.": "The new one has a wide window, Insights and MVP/SVP. All your data stays the same.",
  "League-klienten er lukket - viser gemte data": "The League client is closed - showing saved data",
  // navigation og top
  "Champ select": "Champ select", "I kamp": "In game", "Efter kampen": "After the game", "Dashboard": "Dashboard",
  "Champions": "Champions", "Achievements": "Achievements", "Match History": "Match History", "Settings": "Settings",
  "Mål: level": "Goal: level", "Hvilket mastery-level tæller som klaret": "Which mastery level counts as done",
  "Lavere mål": "Lower goal", "Højere mål": "Higher goal", "Hovedmenu": "Main menu", "Starter...": "Starting...",
  // status fra klienten
  "Venter på League-klienten...": "Waiting for the League client...",
  "Mistede forbindelsen til klienten - prøver igen...": "Lost connection to the client - retrying...",
  "I klienten - venter på champ select": "In the client - waiting for champ select",
  "I lobby - venter på champ select": "In lobby - waiting for champ select",
  "Søger efter kamp...": "Searching for a game...", "Kamp fundet!": "Game found!", "Kampen er slut": "The game is over",
  "Henter champion-ikoner...": "Loading champion icons...",
  "I lobby (DEMO)": "In lobby (DEMO)", "Champ select (DEMO)": "Champ select (DEMO)", "I kamp (DEMO)": "In game (DEMO)",
  "Kampen er slut (DEMO)": "The game is over (DEMO)", "I kamp": "In game",
  // champions-siden
  "Alle": "All", "Mangler": "Remaining", "Klaret": "Done", "Klaret ✓": "Done ✓", "Sortér efter": "Sort by",
  "Højeste level": "Highest level", "Laveste level": "Lowest level", "Navn": "Name", "Søg champion": "Search champion",
  "Ingen champions matcher": "No champions match", "Ikke ejet": "Not owned", "Gns. level": "Avg. level",
  "point i alt": "points total", "ikke ejet": "not owned", "Klik for statistik og match history": "Click for stats and match history",
  // dashboard
  "Kampe": "Games", "Winrate": "Win rate", "Sejre · tab": "Wins · losses", "Streak": "Streak", "Mest spillet": "Most played",
  "Bedst præsterende": "Best performing", "Utilgængelig": "Unavailable",
  "Utilgængelig, indtil du har spillet mindst 3 kampe med samme champion.": "Unavailable until you've played at least 3 games with the same champion.",
  "Seneste kampe": "Recent games", "Personlige rekorder": "Personal records", "ARAM-statistik": "ARAM stats",
  "Ingen ARAM-kampe gemt endnu": "No ARAM games saved yet", "Åbn champions": "Open champions",
  "Spil en ARAM-kamp med appen åben, så dukker dit overblik op her. Klienten giver kun de seneste ca. 20 kampe, så appen gemmer selv hver kamp fra nu af.":
    "Play an ARAM game with the app open and your overview shows up here. The client only provides the last ~20 games, so the app saves every game itself from now on.",
  "Flest kills": "Most kills", "Mest skade": "Most damage", "Bedste KDA": "Best KDA", "Flest assists": "Most assists",
  "Længste win streak": "Longest win streak", "Flest i træk med den": "Most in a row with it", "Ingen kampe endnu.": "No games yet.",
  "Reroll- og bænk-statistik er utilgængelig endnu. Klienten gemmer ikke rerolls, så appen registrerer dem selv under champ select fra nu af.":
    "Reroll and bench stats are unavailable so far. The client doesn't store rerolls, so the app tracks them itself during champ select from now on.",
  "Champ selects registreret": "Champ selects tracked", "Rerolls brugt": "Rerolls used", "Rerolls pr. kamp": "Rerolls per game",
  "Valgt fra bænken": "Picked from bench", "Oftest rerollet væk": "Most often rerolled away", "Oftest taget fra bænken": "Most often taken from bench",
  "Ingen endnu": "None yet",
  "Ingen af de registrerede champ selects tillod rerolls (fx ARAM: Mayhem), så gennemsnittet er utilgængeligt.":
    "None of the tracked champ selects allowed rerolls (e.g. ARAM: Mayhem), so the average is unavailable.",
  // champion-siden
  "← Tilbage": "← Back", "Forrige champion": "Previous champion", "Næste champion": "Next champion", "Skift champion": "Switch champion",
  "Oversigt": "Overview", "Udvikling": "Trends", "Gns. KDA": "Avg. KDA", "Gns. skade": "Avg. damage", "Gns. varighed": "Avg. duration",
  "til champions": "to champions", "Seneste præstationer": "Recent form", "Winrate over tid": "Win rate over time",
  "KDA pr. kamp": "KDA per game", "Skade til champions pr. kamp": "Damage to champions per game", "Skade": "Damage",
  "Spil mindst 2 kampe med championen for at se udviklingen.": "Play at least 2 games with the champion to see trends.",
  // match history og kampvisning
  "SEJR": "WIN", "TAB": "LOSS", "Sejr": "Win", "Tab": "Loss", "Sejre": "Wins", "Ingen kampe matcher": "No games match",
  "Appen gemmer hver ARAM-kamp, du spiller, mens den er åben, og henter dine seneste ca. 20 kampe fra klienten, når den starter.":
    "The app saves every ARAM game you play while it's open, and loads your last ~20 games from the client when it starts.",
  "Kampen er utilgængelig": "The game is unavailable", "Klienten kunne ikke give detaljer om denne kamp lige nu.": "The client couldn't provide details for this game right now.",
  "Detaljer om de andre spillere er utilgængelige for denne kamp.": "Details about the other players are unavailable for this game.",
  "Dit hold": "Your team", "Modstandere": "Enemies", "Guld": "Gold", "Build": "Build", "skade": "damage",
  // achievements
  "Startet": "Started", "Ikke startet": "Not started", "Ny": "New", "Ingen achievements her.": "No achievements here.",
  "Levels låses op automatisk ud fra dine gemte kampe og dit mastery": "Levels unlock automatically from your saved games and your mastery",
  "Achievements beregnes, når appen har forbindelse til klienten.": "Achievements are calculated when the app is connected to the client.",
  "Achievement låst op": "Achievement unlocked", "Højeste level": "Highest level",
  "Multikills": "Multikills", "Kamp": "Combat", "Support": "Support", "Tank": "Tank", "Progression": "Progression",
  // achievement-navne
  "Holdspiller": "Team Player", "Blodrus": "Bloodlust", "Altid med": "Always There", "Mesterklasse": "Masterclass", "Udødelig": "Immortal",
  "Uhyre": "Monster", "Ødelægger": "Destroyer", "Livgiver": "Lifegiver", "Helbreder": "Healer", "Hele holdet": "Whole Team",
  "Kontrolfreak": "Control Freak", "Fangevogter": "Jailer", "Kødskjold": "Meat Shield", "Stålvæg": "Steel Wall",
  "Uigennemtrængelig": "Impenetrable", "Bolværk": "Bulwark", "Frontlinjen": "The Frontline", "Sejrherre": "Conqueror",
  "Lynkrig": "Blitzkrieg", "Hengiven": "Devoted", "Tidsrøver": "Time Sink", "Kaos-elsker": "Chaos Lover", "Klassiker": "Classicist",
  "Maraton": "Marathon", "Guldfeber": "Gold Rush", "ikke godkendt af Riot Games": "not endorsed by Riot Games", "Dagens dosis": "Daily Dose", "Terningkaster": "Dice Roller", "Bænkens herre": "Bench Boss", "Veteran": "Veteran",
  // live: champ select
  "Vælg mellem": "Choose from", "Din champion": "Your champion", "Bænken": "Bench", "Holdkammerater (kan byttes)": "Teammates (can be swapped)",
  "Holdet": "Your team", "ⓘ vejledende": "ⓘ guidance", "Høj": "High", "Middel": "Medium", "Lav": "Low",
  "Bygger på klientens egne champion-data (roller, AD/AP og spillestil). Det er en tommelfingerregel, ikke en sandhed.":
    "Based on the client's own champion data (roles, AD/AP and play style). It's a rule of thumb, not the truth.",
  "Hvem fører": "Who's ahead", "Hvem bar kampen": "Who carried the game", "Taget": "Taken", "Til dashboard": "To dashboard", "mod snit": "vs avg",
  "▲ Stærkest:": "▲ Strongest:", "▼ Svagest:": "▼ Weakest:", "Dødsfald": "Deaths", "Lige på dit snit hele vejen rundt": "Right on your average across the board",
  "Riots karakter for kampen": "Riot's grade for the game", "Regnet ud fra de point, du fik i denne kamp": "Based on the points you got this game",
  "Siden lukker selv, når næste champ select starter": "This page closes by itself when the next champ select starts",
  "Færre dødsfald end dit snit giver grøn": "Fewer deaths than your average shows green", "Stregen er dit snit": "The line is your average",
  "Kræver også et S- eller bedre": "Also requires an S- or better", "Random build": "Random build", "Lige": "Even", "Tårne": "Towers", "Guld ⓘ": "Gold ⓘ", "Tårn faldet": "Tower down", "Inhibitor faldet": "Inhibitor down",
  "dit hold": "your team", "modstanderne": "the enemy",
  "Føringen regnes ud fra kills, guld og tårne. Riot sender kun dit eget guld, så holdenes guld vurderes ud fra de items, spillerne har købt.": "The lead is based on kills, gold and towers. Riot only sends your own gold, so team gold is estimated from the items players have bought.",
  "Dit hold fører stort": "Your team is way ahead", "Dit hold fører": "Your team is ahead", "Dit hold fører en smule": "Your team is slightly ahead",
  "Modstanderne fører stort": "The enemy is way ahead", "Modstanderne fører": "The enemy is ahead", "Modstanderne fører en smule": "The enemy is slightly ahead",
  "Tættest på næste mastery-level": "Closest to the next mastery level", "Nok point": "Enough points", "ⓘ kan vælges": "ⓘ available to you", "Bedste bud": "Best bet", "Ikke spillet i ARAM endnu": "Not played in ARAM yet",
  "Næste level kræver også S- eller bedre i en kamp": "The next level also requires S- or better in a game",
  "Kun champions du kan ende med: dem du har fået, og bænk eller holdkammerater du selv ejer.":
    "Only champions you can end up with: the ones you were given, and bench or teammates you own yourself.",
  "Højeste personlige winrate (mindst 3 kampe)": "Highest personal win rate (at least 3 games)",
  "Den du har spillet flest ARAM-kampe med": "The one you've played the most ARAM games with", "Tættest på dit mastery-mål": "Closest to your mastery goal",
  "Ingen anbefalinger endnu - spil nogle kampe, så bruger appen dine egne tal.": "No recommendations yet - play some games and the app will use your own stats.",
  "Sammenlign": "Compare", "Skjul sammenligning": "Hide comparison", "Champion": "Champion",
  "Dine egne tal fra gemte ARAM-kampe. Winrate fremhæves først fra 3 kampe. Klik på en række for at åbne championen.":
    "Your own stats from saved ARAM games. Win rate is highlighted from 3 games. Click a row to open the champion.",
  // live: i kamp
  "Loading screen": "Loading screen", "Live-tallene dukker op, så snart kampen er i gang.": "Live stats appear as soon as the game is running.",
  "Rekord-jagt": "Record hunt", "opdateres live": "updates live", "Dit random build": "Your random build",
  "passer til championen": "fits the champion", "total tilfældig": "fully random", "Kill-feed": "Kill feed", "dræbte": "killed",
  "Ligger også i shoppen under item sets som ”ARAM Random Build”.": "Also in the shop under item sets as “ARAM Random Build”.",
  // live: efter kampen
  "Henter kampen fra klienten": "Fetching the game from the client",
  "League lægger kampen i match history lidt efter, den er slut. Det tager normalt under et minut.":
    "League adds the game to match history shortly after it ends. It usually takes less than a minute.",
  "Mastery-point for kampen er utilgængelige (appen var ikke åben, da kampen sluttede).": "Mastery points for the game are unavailable (the app wasn't open when the game ended).",
  "Denne kamp": "This game", "Se hele kampen": "See the full game", "Luk": "Close", "Mastery": "Mastery",
  // fejring
  "Mastery level op": "Mastery level up", "Mastery-mål nået": "Mastery goal reached", "Fortsæt": "Continue",
  "Din første mastery med championen": "Your first mastery with the champion",
  // settings
  "Mastery-mål": "Mastery goal", "Hvilket mastery-level tæller som klaret": "Which mastery level counts as done",
  "Vindue": "Window", "Altid øverst over andre vinduer": "Always on top of other windows",
  "Pause under kampen": "Pause during the game",
  "Til en PC, der er presset under spillet: appen henter ingen live-tal og står helt stille, mens kampen kører.": "For a PC that struggles during the game: the app fetches no live numbers and stands completely still while the game is running.",
  "Appen henter ingen live-tal, mens kampen kører, så den ikke bruger kræfter. Kampen dukker op, når den er slut. Kan slås fra under Indstillinger.": "The app fetches no live numbers while the game is running, so it uses no power. The game shows up when it is over. Can be turned off in Settings.", "Fejringer": "Celebrations",
  "Spil en lille fanfare, når en champion stiger i mastery": "Play a short fanfare when a champion levels up in mastery",
  "Se hvordan det ser ud": "See what it looks like", "Prøv fejringen": "Try the celebration",
  "Laver et tilfældigt build i champ select, viser det i loading screen og sender det til shoppen i spillet.":
    "Makes a random build in champ select, shows it in the loading screen and sends it to the in-game shop.",
  "Items": "Items", "Passer til champion": "Fits champion", "Total tilfældig": "Fully random", "Slå random build til/fra": "Turn random build on/off",
  "Data": "Data", "Mappe": "Folder", "Sprog": "Language", "Appens sprog": "App language",
  "Alt gemmes lokalt på din computer: gemte kampe, skins, champ select-registreringer, achievements og indstillinger.":
    "Everything is stored locally on your computer: saved games, skins, champ select tracking, achievements and settings.",
  "Champion-klassificeringen til holdanalysen kan rettes i": "The champion classification for the team analysis can be edited in",
  "i samme mappe.": "in the same folder.",
  // random build i champ select-status ("Champ select · ...")
  "random build sendt til shoppen": "random build sent to the shop",
  "random build klar (kunne ikke sendes til shoppen)": "random build ready (couldn't be sent to the shop)",
  "kunne ikke hente items til random build": "couldn't load items for random build",
  "Kræver S-": "Requires S-",
  // opdatering
  "Opdater": "Update", "Prøv igen": "Try again", "Opdatering": "Updates", "Søg efter opdatering": "Check for updates",
  "Appen tjekker selv hver halve time": "The app checks by itself every half hour", "Søger...": "Checking...",
  "Kunne ikke kontakte GitHub - prøv igen senere": "Couldn't reach GitHub - try again later",
  "Du har den nyeste version": "You have the latest version",
  "Opdatering virker kun i den installerede app": "Updates only work in the installed app",
  "Installerer - appen lukker og starter igen om lidt": "Installing - the app will close and restart in a moment",
  // holdråd (backend)
  "Jeres hold ser balanceret ud.": "Your team looks balanced.",
  // Spillet med + CS i kampen
  "Spillet med": "Played with", "Bedste duo": "Best duo", "Se patch notes": "View patch notes", "Alle ændringer i appen, nyeste først": "Every change in the app, newest first", "Værste duo": "Worst duo", "Vis færre": "Show fewer",
  "Ingen endnu. Folk, du har spillet mindst 3 kampe med på samme hold, og som har været med i dine seneste 25 kampe, dukker op her.": "No one yet. People you've played at least 3 games with on the same team, who have been in your last 25 games, will show up here.",
  "Riot sender kun minion-tallet i spring af 10 under kampen. Det præcise tal kommer efter kampen.": "Riot only sends the minion count in steps of 10 during the game. The exact number comes after the game.",
};

const plural = (n, one, many) => (String(n).replace(/[.,]/g, "") === "1" ? one : many);

// Mønstre med tal. n er allerede omformateret til engelsk (1,000 og 2.5M).
const RULES = [
  [/^(\d+) kampe sammen$/, "$1 games together"],
  [/^(\d+) (sejr|sejre)$/, (m, n) => `${n} ${plural(n, "win", "wins")}`],
  [/^(\d+) tab$/, (m, n) => `${n} ${plural(n, "loss", "losses")}`],
  [/^Vis alle (\d+)$/, "Show all $1"],
  [/^Se (.+)$/, "View $1"],
  [/^Appens egen karakter: dine tal i denne kamp mod dit snit i (\d+) (kamp|kampe) med (.+)\. Riots karakter står ved mastery-pointene\.$/,
    (m, n, x, c) => `The app's own grade: your stats this game vs your average over ${n} ${plural(n, "game", "games")} with ${c}. Riot's grade is shown next to the mastery points.`],
  [/^Appens egen karakter: dine tal i denne kamp mod dit snit i alle dine (\d+) ARAM-kampe\. Riots karakter står ved mastery-pointene\.$/,
    "The app's own grade: your stats this game vs your average over all your $1 ARAM games. Riot's grade is shown next to the mastery points."],
  [/^([\d.]+) point tilbage$/, "$1 points left"],
  [/^Level (\d+) → (\d+)$/, "Level $1 → $2"],
  [/^\+ (\d+) (mastery-mærke|mastery-mærker)$/, (m, n) => `+ ${n} mastery ${plural(n, "mark", "marks")}`],
  [/^(.+) winrate i (\d+) (kamp|kampe)$/, (m, w, n) => `${w} win rate in ${n} ${plural(n, "game", "games")}`],
  [/^Spiller oftest (.+) med dig \((\d+) (kamp|kampe)\)$/, (m, c, n) => `Plays ${c} most with you (${n} ${plural(n, "game", "games")})`],
  [/^Sidst spillet sammen (.+)$/, "Last played together $1"],
  [/^Henter holdkammerater fra (\d+) (kamp|kampe)\.\.\.$/, (m, n) => `Fetching teammates from ${n} ${plural(n, "game", "games")}...`],
  [/^\/ (\d+)\s+champions på mastery (\d+)$/, "/ $1  champions at mastery $2"],
  [/^ ?\/ (\d+) champions på mastery (\d+)$/, " / $1 champions at mastery $2"],
  [/^Mangler (\d+) level$/, (m, n) => `${n} ${plural(n, "level", "levels")} to go`],
  [/^(\d+) (sejr|sejre) i træk$/, (m, n) => `${n} ${plural(n, "win", "wins")} in a row`],
  [/^(\d+) tab i træk$/, (m, n) => `${n} ${plural(n, "loss", "losses")} in a row`],
  [/^\+(\d+) mere – se alle$/, "+$1 more – see all"],
  [/^Vis flere \((\d+) tilbage\)$/, "Show more ($1 left)"],
  [/^Mest brugte skin: (.+)$/, "Most used skin: $1"],
  [/^Dit nyeste skin: (.+)$/, "Your newest skin: $1"],
  [/^Ingen gemte ARAM-kampe med (.+)$/, "No saved ARAM games with $1"],
  [/^Spil en kamp med (.+) mens appen er åben, så dukker statistik, grafer og match history op her\.$/, "Play a game with $1 while the app is open and stats, charts and match history show up here."],
  [/^Statistikken bygger på (.+) gemte kampe siden (.+) med (\d+) forskellige champions\.$/, "The stats are based on $1 saved games since $2 with $3 different champions."],
  [/^Rerollet væk (\d+) (gang|gange) i (\d+) registrerede champ selects\.$/, (m, a, g, b) => `Rerolled away ${a} ${plural(a, "time", "times")} in ${b} tracked champ selects.`],
  [/^De seneste (\d+) kampe, ældste til venstre\. S = sejr, T = tab\.$/, "The last $1 games, oldest on the left. W = win, L = loss."],
  [/^Følger dit mål: level (\d+)$/, "Follows your goal: level $1"],
  [/^Højeste level nået (.*)$/, "Max level reached $1"],
  [/^Kræver også (\d+) (mastery-mærke|mastery-mærker) \(S- eller bedre i en kamp\) for level (\d+)$/, (m, n, x, l) => `Also requires ${n} mastery ${plural(n, "mark", "marks")} (S- or better in a game) for level ${l}`],
  [/^▲▼ sammenlignet med dit snit i (\d+) tidligere (kamp|kampe) med (.+)\.$/, (m, n, x, c) => `▲▼ compared with your average over ${n} earlier ${plural(n, "game", "games")} with ${c}.`],
  [/^Din første gemte kamp med (.+) – næste gang sammenlignes med dit snit\.$/, "Your first saved game with $1 – next time it's compared with your average."],
  [/^Du har nået dit mål på mastery (\d+) med championen$/, "You've reached your goal of mastery $1 with the champion"],
  [/^Fordeling af holdets skade: (.+)$/, "Team damage split: $1"],
  [/^Ikke i champ select \((.+)\)$/, "Not in champ select ($1)"],
  [/^Fejl: (.+)$/, "Error: $1"],
  [/^Kræver (\d+)× S-$/, "Requires $1× S-"],
  [/^ARAM Mastery (\d+\.\d+\.\d+) er klar$/, "ARAM Mastery $1 is ready"],
  [/^Du har version (\d+\.\d+\.\d+)$/, "You have version $1"],
  [/^Version (\d+\.\d+\.\d+) er klar - se bjælken øverst$/, "Version $1 is ready - see the bar at the top"],
  [/^Henter ARAM Mastery (\d+\.\d+\.\d+)\.\.\.$/, "Downloading ARAM Mastery $1..."],
  [/^Kunne ikke hente opdateringen \((.*)\)$/, "Couldn't download the update ($1)"],
  [/^Kunne ikke starte installeren \((.*)\)$/, "Couldn't start the installer ($1)"],
  [/^Følger dit nuværende mastery-mål \(level (\d+)\)\. Hæver du målet, kan levelet gå ned igen\.$/, "Follows your current mastery goal (level $1). If you raise the goal, the level can go down again."],
  [/^Din første mastery med championen · (\d+) level til dit mål$/, (m, n) => `Your first mastery with the champion · ${n} ${plural(n, "level", "levels")} to your goal`],
  [/^(\d+) kampe · nyeste først$/, "$1 games · newest first"],
  [/^(\d+) t (\d+) min/, "$1 h $2 min"],
  [/^Efter (\d+) kampe/, "After $1 games"],
  // achievement-beskrivelser (fra backenden)
  [/^Få (.+) pentakills? i alt\.$/, (m, n) => `Get ${n} ${plural(n, "pentakill", "pentakills")} in total.`],
  [/^Få (.+) quadra kills? i alt\.$/, (m, n) => `Get ${n} quadra ${plural(n, "kill", "kills")} in total.`],
  [/^Få (.+) triple kills? i alt\.$/, (m, n) => `Get ${n} triple ${plural(n, "kill", "kills")} in total.`],
  [/^Få (.+) double kills? i alt\.$/, (m, n) => `Get ${n} double ${plural(n, "kill", "kills")} in total.`],
  [/^Få (.+) kills? i alt\.$/, (m, n) => `Get ${n} ${plural(n, "kill", "kills")} in total.`],
  [/^Få (.+) assists? i alt\.$/, (m, n) => `Get ${n} ${plural(n, "assist", "assists")} in total.`],
  [/^Få (.+) kills? i én kamp\.$/, "Get $1 kills in one game."],
  [/^Få (.+) assists? i én kamp\.$/, "Get $1 assists in one game."],
  [/^Få en KDA på (.+) i én kamp\.$/, "Get a KDA of $1 in one game."],
  [/^Få en killing spree på (.+) i én kamp\.$/, "Get a killing spree of $1 in one game."],
  [/^Få en CC-score på (.+) i én kamp\.$/, "Get a CC score of $1 in one game."],
  [/^Få en CC-score på (.+) i alt\.$/, "Get a CC score of $1 in total."],
  [/^Vind (.+) (kamp|kampe) uden at dø\.$/, (m, n) => `Win ${n} ${plural(n, "game", "games")} without dying.`],
  [/^Vind (.+) (kamp|kampe), hvor du tog over (.+) skade\.$/, (m, n, x, d) => `Win ${n} ${plural(n, "game", "games")} where you took over ${d} damage.`],
  [/^Vind (.+) (kamp|kampe) i træk\.$/, (m, n) => `Win ${n} ${plural(n, "game", "games")} in a row.`],
  [/^Vind lige efter (.+) tab i træk\.$/, "Win right after $1 losses in a row."],
  [/^Vind (.+) ARAM-kampe?\.$/, (m, n) => `Win ${n} ARAM ${plural(n, "game", "games")}.`],
  [/^Vind en kamp på under (.+) (minut|minutter)\.$/, "Win a game in under $1 minutes."],
  [/^Lav (.+) skade til champions i én kamp\.$/, "Deal $1 damage to champions in one game."],
  [/^Lav (.+) skade til champions i alt\.$/, "Deal $1 damage to champions in total."],
  [/^Tag (.+) skade i én kamp\.$/, "Take $1 damage in one game."],
  [/^Tag (.+) skade i alt\.$/, "Take $1 damage in total."],
  [/^Afbød (.+) skade i én kamp\.$/, "Mitigate $1 damage in one game."],
  [/^Afbød (.+) skade i alt\.$/, "Mitigate $1 damage in total."],
  [/^Heal (.+) i én kamp \(inkl\. dig selv\)\.$/, "Heal $1 in one game (incl. yourself)."],
  [/^Heal (.+) i alt\.$/, "Heal $1 in total."],
  [/^Heal 5 eller flere spillere i (.+) (kamp|kampe)\.$/, (m, n) => `Heal 5 or more players in ${n} ${plural(n, "game", "games")}.`],
  [/^Tjen (.+) guld i én kamp\.$/, "Earn $1 gold in one game."],
  [/^Spil (.+) forskellige champions i ARAM\.$/, "Play $1 different champions in ARAM."],
  [/^Spil (.+) ARAM-kampe? med én champion\.$/, (m, n) => `Play ${n} ARAM ${plural(n, "game", "games")} with one champion.`],
  [/^Spil (.+) ARAM-kampe? på én dag\.$/, (m, n) => `Play ${n} ARAM ${plural(n, "game", "games")} in one day.`],
  [/^Spil (.+) ARAM-kampe?\.$/, (m, n) => `Play ${n} ARAM ${plural(n, "game", "games")}.`],
  [/^Spil (.+) (time|timer) ARAM\.$/, (m, n) => `Play ${n} ${plural(n, "hour", "hours")} of ARAM.`],
  [/^Spil (.+) (kamp|kampe) ARAM: Mayhem\.$/, (m, n) => `Play ${n} ARAM: Mayhem ${plural(n, "game", "games")}.`],
  [/^Spil (.+) (kamp|kampe) klassisk ARAM\.$/, (m, n) => `Play ${n} classic ARAM ${plural(n, "game", "games")}.`],
  [/^Spil en kamp på over (.+) minutter\.$/, "Play a game longer than $1 minutes."],
  [/^Spil med (.+) forskellige skins?\.$/, "Play with $1 different skins."],
  [/^Nå mastery level 10 på (.+) champions?\.$/, (m, n) => `Reach mastery level 10 on ${n} ${plural(n, "champion", "champions")}.`],
  [/^Nå dit mastery-mål med (.+) champions?\.$/, (m, n) => `Reach your mastery goal with ${n} ${plural(n, "champion", "champions")}.`],
  [/^Saml (.+) mastery-point i alt\.$/, "Collect $1 mastery points in total."],
  [/^Brug (.+) rerolls? i alt\.$/, (m, n) => `Use ${n} ${plural(n, "reroll", "rerolls")} in total.`],
  [/^Tag (.+) champions? fra bænken\.$/, (m, n) => `Take ${n} ${plural(n, "champion", "champions")} from the bench.`],
];

// Ord og fraser i sammensatte tekster (længste først)
const WORDS = Object.entries({
  "· random build sendt til shoppen": "· random build sent to the shop",
  "· random build klar (kunne ikke sendes til shoppen)": "· random build ready (couldn't be sent to the shop)",
  "· kunne ikke hente items til random build": "· couldn't load items for random build",
  "har næsten kun AD-skade (fjenden kan nøjes med armor)": "has almost only AD damage (the enemy can just build armor)",
  "har næsten kun AP-skade (fjenden kan nøjes med magic resist)": "has almost only AP damage (the enemy can just build magic resist)",
  "har lidt engage og crowd control": "has little engage and crowd control",
  "har lidt utility og heal/skjold": "has little utility and healing/shielding",
  "mangler frontline": "lacks frontline", "Jeres hold": "Your team", "ser balanceret ud": "looks balanced",
  "Bygger på": "Based on", "skade til champions": "damage to champions", "klik for kampdetaljer": "click for match details",
  "klik for kampen": "click for the game", "Klik for kampen, der låste det op": "Click for the game that unlocked it",
  "achievements startet": "achievements started", "på højeste level": "at max level", "mastery-mærker": "mastery marks",
  "mastery-mærke": "mastery mark", "level til dit mål": "levels to your goal", "til level": "to level", "point til level": "points to level", "tårne": "towers", "mere til level": "more to level", "dræbte": "killed",
  "din rekord med": "your record with", "din rekord i ARAM": "your ARAM record", "Din rekord med": "Your record with", "Din rekord i ARAM": "Your ARAM record", "Ny rekord:": "New record:", "Ny rekord!": "New record!",
  "flest kills": "most kills", "flest assists": "most assists", "mest skade": "most damage", "bedste KDA": "best KDA",
  "længste sejrsrække": "longest win streak", "længste tabsrække": "longest loss streak", "sejr(e) i træk": "win(s) in a row",
  "sejre i træk": "wins in a row", "sejr i træk": "win in a row", "tab i træk": "losses in a row", "1 tab i træk": "1 loss in a row", "startede med": "started with", "fra bænken": "from the bench", "rerollede": "rerolled",
  "Champ select:": "Champ select:", "Låst op": "Unlocked", "Fra level": "From level", "næste:": "next:", "Mastery level": "Mastery level",
  "i alt": "total", "i ARAM": "in ARAM", "kræver": "requires", "købt": "bought", "taget": "taken", "guld": "gold",
  "Sejr": "Win", "Tab": "Loss", "sejre": "wins", "sejr": "win", "kampe": "games", "kamp": "game", "tab": "losses", "point": "points", "Nu:": "Now:",
  "med": "with", "før": "before", "af": "of", "og": "and", "væk": "away", "tog": "took", "ejet": "owned", "ikke": "not",
  ...TIERS_EN,
}).sort((a, b) => b[0].length - a[0].length);
const WORD_RE = new RegExp(`(?<![\\p{L}\\d])(${WORDS.map(([d]) => d.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\p{L}])`, "gu");
const WORD_MAP = Object.fromEntries(WORDS);

// Danske tal -> engelske: 4.398.376 -> 4,398,376 og 2,5 mio. -> 2.5M
function enNumbers(s) {
  return s.replace(/(\d+)(?:,(\d+))? mio\./g, (m, a, b) => `${a}${b ? "." + b : ""}M`)
          .replace(/\b(\d{1,3})((?:\.\d{3})+)\b/g, (m, a, rest) => a + rest.replace(/\./g, ","));
}

function trText(s) {
  if (LANG !== "en" || !s || !/[A-Za-zÆØÅæøå]/.test(s)) return LANG === "en" && s ? enNumbers(s) : s;
  const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
  let core = s.trim().replace(/\s+/g, " ");
  if (EXACT[core] !== undefined) return lead + EXACT[core] + trail;
  core = enNumbers(core);
  if (EXACT[core] !== undefined) return lead + EXACT[core] + trail;
  for (const [re, rep] of RULES) {
    if (re.test(core)) { core = core.replace(re, rep); return lead + core.replace(WORD_RE, w => WORD_MAP[w]) + trail; }
  }
  // Sammensat af dele med " · " (fx "Altid med · Guld"): oversæt hver del for sig, så hele
  // navne og mønstre stadig rammes i stedet for kun enkeltord.
  if (core.includes(" · ")) return lead + core.split(" · ").map(trText).join(" · ") + trail;
  return lead + core.replace(WORD_RE, w => WORD_MAP[w]) + trail;
}

// ---- DOM: oversæt tekst og attributter, og husk originalerne

const ORIG = new WeakMap(), SET = new WeakMap();
const ATTRS = ["data-tip", "title", "placeholder", "aria-label"];

// Elementer med data-notr (fx patch notes, der selv har begge sprog) oversættes ikke.
const skipTr = el => !!(el && el.closest && el.closest("[data-notr]"));

function trNode(node) {
  if (skipTr(node.parentElement)) return;
  if (SET.get(node) !== node.data) ORIG.set(node, node.data);          // ny original tekst
  const out = LANG === "en" ? trText(ORIG.get(node)) : ORIG.get(node);
  if (node.data !== out) node.data = out;
  SET.set(node, node.data);
}
function trEl(el) {
  if (skipTr(el)) return;
  let o = ORIG.get(el); if (!o) { o = {}; ORIG.set(el, o); }
  let st = SET.get(el); if (!st) { st = {}; SET.set(el, st); }
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const v = el.getAttribute(a);
    if (st[a] !== v) o[a] = v;
    const out = LANG === "en" ? trText(o[a]) : o[a];
    if (v !== out) el.setAttribute(a, out);
    st[a] = out;
  }
}
function trTree(root) {
  if (root.nodeType === 3) return trNode(root);
  if (root.nodeType !== 1 || root.tagName === "SCRIPT" || root.tagName === "STYLE") return;
  trEl(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) { if (n.parentNode && !/^(SCRIPT|STYLE)$/.test(n.parentNode.tagName)) trNode(n); }
    else trEl(n);
  }
}

new MutationObserver(muts => {
  for (const m of muts) {
    if (m.type === "characterData") trNode(m.target);
    else if (m.type === "attributes") trEl(m.target);
    else m.addedNodes.forEach(trTree);
  }
}).observe(document.documentElement, { childList: true, subtree: true, characterData: true,
                                         attributes: true, attributeFilter: ATTRS });

function setLanguage(lang) {
  if (lang === LANG) return;
  LANG = lang === "en" ? "en" : "da";
  document.documentElement.lang = LANG;
  trTree(document.body);
}
