// Patch notes til Indstillinger → "Se patch notes". Nyeste øverst.
// Hver version har dansk og engelsk tekst; begge ligger i siden, og CSS viser den rigtige
// (html[lang]). Elementerne har data-notr, så oversætteren i i18n.js lader dem være.
// Husk: ny version = ny post øverst her.

const PATCH_NOTES = [
  { v: "4.0.0", date: "2026-12-16",
    da: ["Summoner's Rift: Rift Mastery", [
      "Ny forskærm: vælg mellem ARAM Mastery og Rift Mastery, når appen åbnes. Du kan også skifte øverst i menuen.",
      "Appen vælger selv: går du i lobby, champ select eller kamp, skifter den til den rigtige side. Kan slås fra under Indstillinger → Spiltilstand.",
      "Overblik på Rift: din rang, winrate i hver rolle, minions og vision. Normal, ranked, Swiftplay og Clash gemmes fra nu af, mens appen er åben.",
      "Champ select på Rift: begge hold, bans og dine bedste bud til den rolle, du har fået – ud fra dine egne kampe og din mastery.",
      "I kamp på Rift: drager med deres egne billeder, dragon soul, Elder, Baron, Rift Herald, Voidgrubs og Atakhan for begge hold.",
      "MVP, SVP og score på Rift måles mod det, der er normalt i din rolle, så en support ikke bliver målt på minions.",
      "Rift har sine egne achievements og rangtitler med blandt andet minions, vision, objectives og roller.",
      "Venner på Rift: kapløb om rang, hvilken rolle de spiller mest, og en sammenligning med dig.",
      "Er deling slået til, deles dine Rift-kampe også med dine venner. Det er stadig kun dine egne tal, og det kan slås fra.",
      "Karakteren efter kampen måler nu skade og guld pr. minut, så en kort kamp ikke ser dårlig ud. På Rift tæller minions og vision med.",
      "Champ select og kamp-skærmen blinker ikke længere, når nogen skifter champion.",
      "Den klassiske brugerflade har kun ARAM. Rift Mastery findes i den nye."]],
    en: ["Summoner's Rift: Rift Mastery", [
      "New start screen: choose between ARAM Mastery and Rift Mastery when the app opens. You can also switch at the top of the menu.",
      "The app picks by itself: when you enter a lobby, champ select or a game, it switches to the right side. Can be turned off under Settings → Game mode.",
      "Overview on the Rift: your rank, win rate in every role, minions and vision. Normal, ranked, Swiftplay and Clash games are saved from now on while the app is open.",
      "Champ select on the Rift: both teams, bans and your best picks for the role you were given – from your own games and your mastery.",
      "In game on the Rift: dragons with their own pictures, dragon soul, Elder, Baron, Rift Herald, Voidgrubs and Atakhan for both teams.",
      "MVP, SVP and score on the Rift are measured against what is normal in your role, so a support is not judged on minions.",
      "The Rift has its own achievements and rank titles with minions, vision, objectives and roles among them.",
      "Friends on the Rift: a race for rank, the role they play the most, and a comparison with you.",
      "If sharing is on, your Rift games are shared with your friends too. It is still only your own numbers, and it can be turned off.",
      "The grade after a game now measures damage and gold per minute, so a short game does not look bad. On the Rift, minions and vision count too.",
      "Champ select and the in-game screen no longer flicker when someone changes champion.",
      "The classic interface only has ARAM. Rift Mastery is in the new one."]] },
  { v: "3.5.0", date: "2026-12-10",
    da: ["Profiler, flere League-konti og fejlrapporter", [
      "Profiler: opret en profil med brugernavn og e-mail, eller fortsæt som gæst. Med en profil følger dit brugernavn og dine konti med til en ny computer.",
      "Flere League-konti på samme profil: hver konto, du logger ind på i League, kommer selv med. Skift mellem dem nederst i menuen, træk dem i den rækkefølge du vil, og fjern dem igen med to klik.",
      "Appen viser altid den konto, du er logget ind på i League. Vælger du en anden, ser du dens gemte tal, og appen går selv tilbage, når en kamp starter.",
      "Ny velkomst, når appen åbnes første gang, og når du har oprettet en profil eller er logget ind.",
      "Rapportér en fejl: under Indstillinger → Hjælp og feedback kan du skrive direkte til udvikleren.",
      "Privatliv og Om appen: under Indstillinger står der nu præcis, hvad appen gemmer og sender.",
      "Engelsk er nu standardsproget. Dansk vælges under Settings → Language.",
      "Rerolls er fjernet overalt – de findes ikke længere i ARAM.",
      "Kampene i listerne er ryddet op: \"skade\" står ved skadetallet, og klokkeslættet står under championens navn.",
      "Appens kode ligger nu åbent på GitHub, og appen henter sine opdateringer derfra.",
      "Den klassiske brugerflade har ikke profiler og fejlrapport – de findes kun i den nye."]],
    en: ["Profiles, several League accounts and bug reports", [
      "Profiles: create a profile with a username and email, or continue as a guest. With a profile your username and your accounts follow you to a new computer.",
      "Several League accounts on the same profile: every account you log into in League joins by itself. Switch between them at the bottom of the menu, drag them into the order you like, and remove them again with two clicks.",
      "The app always shows the account you are logged into in League. If you pick another one you see its saved numbers, and the app goes back by itself when a game starts.",
      "A new welcome when the app opens for the first time, and when you have created a profile or signed in.",
      "Report a bug: under Settings → Help and feedback you can write straight to the developer.",
      "Privacy and About: Settings now says exactly what the app saves and sends.",
      "English is now the default language. Danish is chosen under Settings → Language.",
      "Rerolls are removed everywhere – they no longer exist in ARAM.",
      "The games in the lists are tidied up: \"damage\" stands next to the damage number, and the time of day is under the champion's name.",
      "The app's code is now open on GitHub, and the app gets its updates from there.",
      "The classic interface does not have profiles and bug reports – they are only in the new one."]] },
  { v: "3.4.2", date: "2026-12-04",
    da: ["Indstillingerne huskes", [
      "Effekter, rolig under kampen, lyd samt filtre og sortering blev glemt, hver gang appen blev lukket. Nu huskes de.",
      "De skal sættes én gang til efter denne opdatering."]],
    en: ["Settings are remembered", [
      "Effects, calm during the game, sound, and filters and sorting were forgotten every time the app was closed. Now they are remembered.",
      "They need to be set once more after this update."]] },
  { v: "3.4.1", date: "2026-12-04",
    da: ["Tovtrækker-baren hopper ikke længere, og pause under kampen", [
      "Tovtrækker-baren på kamp-skærmen sprang frem og tilbage mellem kanterne i 3.4.0. Nu glider fronten på plads og bliver stående.",
      "Baren tegnes slet ikke, når den står stille under kampen, så appen bruger endnu mindre.",
      "Ny indstilling: Pause under kampen. Til en PC, der er presset under spillet. Appen henter ingen live-tal og står helt stille, mens kampen kører, og henter kampen, når den er slut. Slås til under Indstillinger."]],
    en: ["The tug-of-war bar no longer jumps, and pause during the game", [
      "The tug-of-war bar on the in-game screen jumped back and forth between the edges in 3.4.0. Now the front glides into place and stays there.",
      "The bar is not drawn at all when it stands still during the game, so the app uses even less.",
      "New setting: Pause during the game. For a PC that struggles during the game. The app fetches no live numbers and stands completely still while the game is running, and fetches the game when it is over. Turn it on in Settings."]] },
  { v: "3.4.0", date: "2026-12-04",
    da: ["Ny score og rolig under kampen", [
      "Scoren bag placeringer, MVP og SVP er bygget om, så den ligner den, I kender fra Blitz. Alle starter på 50, som er det forventede for ens champion, og får point lagt til eller trukket fra i fem kategorier: kamp, holdspil, overlevelse, frontlinje og tårne.",
      "Hver champion måles mod, hvad den plejer at lave: en support forventes ikke at lave samme skade som en mage, og en tank bedømmes mere på frontlinje og crowd control. Forventningerne er udledt af rigtige ARAM-kampe.",
      "Hold musen over en spillers placering i en kamp for at se, hvordan scoren fordeler sig, og hvad spilleren var bedst og svagest til.",
      "Placeringer, MVP og SVP i alle gemte kampe er regnet om. Appen henter de ekstra tal til ældre kampe, når League er åbent, så tallene kan flytte sig lidt de første minutter.",
      "Rolig under kampen: mens en kamp kører, slår appen animationer, støvkorn og slør fra, så den ikke tager FPS fra spillet. I den nye brugerflade kan det slås fra under Indstillinger → Effekter og lyd.",
      "Venner, der ikke har opdateret endnu, vises uden score, indtil deres app har sendt kampene igen."]],
    en: ["New score and calm during the game", [
      "The score behind places, MVP and SVP has been rebuilt to resemble the one you know from Blitz. Everyone starts at 50, which is what is expected for your champion, and gains or loses points in five categories: combat, teamplay, survival, frontline and objectives.",
      "Every champion is measured against what it usually does: a support is not expected to deal the same damage as a mage, and a tank is judged more on frontline and crowd control. The expectations are derived from real ARAM games.",
      "Hover a player's place in a game to see how the score breaks down, and what the player was best and worst at.",
      "Places, MVP and SVP in all saved games have been recalculated. The app fetches the extra numbers for older games when League is open, so the numbers may move a little during the first minutes.",
      "Calm during the game: while a game is running, the app turns off animations, motes and blur so it does not take FPS from the game. In the new interface it can be turned off under Settings → Effects and sound.",
      "Friends who have not updated yet are shown without a score until their app has sent the games again."]] },
  { v: "3.3.0", date: "2026-12-04",
    da: ["Alle ti sammenlignes direkte", [
      "Scoren bag placeringer, MVP og SVP sammenligner nu alle ti spillere direkte. Før blev hver spiller målt mod sit eget hold, så den bedste på et svagt hold kunne få 1. pladsen foran en spiller med højere tal på det andet hold.",
      "Skade, kills og assists, skade taget, heal, guld og dødsfald måles nu mod gennemsnittet af alle i kampen. De samme tal giver den samme score, uanset hvilket hold man er på.",
      "Placeringer, MVP og SVP i alle gemte kampe er regnet om med den nye udregning, så dine tal kan have flyttet sig. Det gælder også live-placeringen under kampen.",
      "Venner: du kan nu se, hvilken version af appen hver ven er på, og om det er den nyeste."]],
    en: ["All ten are compared directly", [
      "The score behind places, MVP and SVP now compares all ten players directly. Before, every player was measured against their own team, so the best player on a weak team could take 1st place ahead of a player with higher numbers on the other team.",
      "Damage, kills and assists, damage taken, healing, gold and deaths are now measured against the average of everyone in the game. The same numbers give the same score no matter which team you are on.",
      "Places, MVP and SVP in all saved games have been recalculated with the new score, so your numbers may have moved. This also applies to the live place during the game.",
      "Friends: you can now see which version of the app each friend is on, and whether it is the newest."]] },
  { v: "3.2.0", date: "2026-12-04",
    da: ["Se live, hvem der er carry", [
      "Kamp-skærmen viser nu hver spillers placering fra 1 til 10, mens kampen kører, og hvem der er carry på hvert hold.",
      "Placeringerne dukker op, når begge hold har mindst 3 kills.",
      "Det er et skøn under kampen: Riot sender ikke skade, skade taget og heal, før kampen er slut, så live afgøres det af kills, assists, dødsfald og værdien af spillerens items. Den endelige placering og MVP/SVP efter kampen kan derfor ændre sig."]],
    en: ["See live who the carry is", [
      "The in-game screen now shows every player's place from 1 to 10 while the game is running, and who the carry is on each team.",
      "The places show up when both teams have at least 3 kills.",
      "It is an estimate during the game: Riot does not send damage, damage taken and healing until the game is over, so live it is decided by kills, assists, deaths and the value of the player's items. The final place and MVP/SVP after the game can therefore change."]] },
  { v: "3.1.2", date: "2026-12-03",
    da: ["Kamp-skærmen hopper ikke", [
      "Banneret på kamp-skærmen i den nye brugerflade står nu stille. Før kunne uret hoppe ned på en ny linje og flytte KDA, level, CS og guld, når uret eller tallene blev bredere midt i kampen.",
      "Uret har fået faste pladser til cifrene, så det ikke rykker sig fra sekund til sekund."]],
    en: ["The in-game screen no longer jumps", [
      "The banner on the in-game screen in the new interface now stays still. Before, the clock could drop to a new line and move KDA, level, CS and gold when the clock or the numbers got wider during the game.",
      "The clock has fixed places for its digits, so it does not shift from second to second."]] },
  { v: "3.1.1", date: "2026-12-03",
    da: ["Venners tal matcher", [
      "En ven, der deler via appen, vises nu kun med sine egne kampe fra serveren. Før kunne ældre kampe, som din egen pc havde hentet, blive blandet i, så vennens tal hos dig ikke var de samme, som vennen selv så.",
      "Når en ven begynder at dele, skifter appen selv til vennens egne kampe, næste gang profilen opdateres."]],
    en: ["Friends' numbers match", [
      "A friend who shares via the app is now shown with only their own games from the server. Before, older games fetched by your own PC could be mixed in, so the friend's numbers on your side were not the same as the friend saw.",
      "When a friend starts sharing, the app switches to the friend's own games the next time the profile is updated."]] },
  { v: "3.1.0", date: "2026-12-02",
    da: ["Venner og deling", [
      "Ny side i den nye brugerflade, Venner: følg dine venner og se et kapløb om, hvem der har flest champions på dit mastery-mål, flest point, bedst winrate og flest MVP- og SVP-titler.",
      "Tilføj spillere med ét klik fra din venneliste eller fra dem, du spiller mest med. Du kan også slå et hvilket som helst Riot ID op.",
      "Hver spiller har en profil med en direkte sammenligning mod dig, jeres spillestil oven i hinanden, en mastery-duel champion for champion og spillerens ARAM-kampe.",
      "Deling: din profil deles nu med andre, der bruger ARAM Mastery, så venner med appen kan se hele hinandens historik - også når League er lukket. Appen sender kun dine egne tal (Riot ID, mastery, achievements og gemte ARAM-kampe). Det kan slås fra under Indstillinger → Deling, og så slettes din profil på serveren.",
      "Venner uden appen kan stadig følges: for dem viser League-klienten de seneste 20 kampe, og appen gemmer dem, så historikken vokser."]],
    en: ["Friends and sharing", [
      "New page in the new interface, Friends: follow your friends and see a race for who has the most champions at your mastery goal, the most points, the best win rate and the most MVP and SVP titles.",
      "Add players with one click from your friends list or from the people you play with the most. You can also look up any Riot ID.",
      "Every player has a profile with a head-to-head against you, your playstyles on top of each other, a mastery duel champion by champion and the player's ARAM games.",
      "Sharing: your profile is now shared with others who use ARAM Mastery, so friends with the app can see each other's whole history - also when League is closed. The app only sends your own numbers (Riot ID, mastery, achievements and saved ARAM games). It can be turned off under Settings → Sharing, and then your profile on the server is deleted.",
      "Friends without the app can still be followed: for them the League client shows the latest 20 games, and the app saves them, so the history grows."]] },
  { v: "3.0.1", date: "2026-12-02",
    da: ["MVP, SVP og placering 1-10", [
      "Titlerne har fået nye navne, så de passer med andre apps: MVP (guld) er den bedste spiller på det vindende hold, og SVP (blå) er den bedste på det tabende. Før hed de VIP og MVP. Udregningen er den samme.",
      "Scoreboardet i kampvisningen og efter kampen viser nu hver spillers placering blandt alle 10, med guld, sølv og bronze til de tre bedste.",
      "Kampvisningen roder ikke længere i et smalt vindue: K/D/A dækkes ikke af items, og karakter-ringen bliver i banneret."]],
    en: ["MVP, SVP and places 1-10", [
      "The titles have new names to match other apps: MVP (gold) is the best player on the winning team, and SVP (blue) is the best on the losing team. They used to be called VIP and MVP. The calculation is the same.",
      "The scoreboard in the match view and after the game now shows every player's place among all 10, with gold, silver and bronze for the top three.",
      "The match view no longer gets messy in a narrow window: K/D/A is not covered by items, and the grade ring stays in the banner."]] },
  { v: "3.0.0", date: "2026-12-02",
    da: ["Ny brugerflade", [
      "Appen har fået en helt ny brugerflade med bredt vindue, levende baggrund og champions som kort med dit mest brugte skin. Den er valgt som standard.",
      "Kan du bedre lide den gamle? Skift mellem \"Ny\" og \"Klassisk\" under Indstillinger → Brugerflade. Alle dine data er de samme i begge.",
      "Ny side, Indsigt: din spillestil som radar med en titel, kalender, hvornår på døgnet du vinder, mest købte items, multikills og dem du spiller med.",
      "MVP og SVP: appen henter alle 10 spilleres tal for dine gemte kampe og regner ud, hvem der var bedst på det vindende hold (MVP) og det tabende (SVP). Vises i kamp-historikken, kampvisningen, efter kampen og på Indsigt.",
      "Efter kampen viser tydeligt, hvem der bar dit hold.",
      "Champion-siden har fået et skin-galleri (hvilke du ejer, og hvor meget du har spillet med hvert), spillestil mod dit eget snit og Riots profil.",
      "Appen virker nu også, når League er lukket: den viser dine gemte kampe, statistik, achievements og sidst kendte mastery.",
      "Champ select, kamp-skærmen og efter kampen kan alle ses uden at scrolle i den nye brugerflade.",
      "Søg efter en champion eller en side med Ctrl+K."]],
    en: ["New interface", [
      "The app has a completely new interface with a wide window, a living background and champions as cards with your most used skin. It is selected by default.",
      "Prefer the old one? Switch between \"New\" and \"Classic\" under Settings → Interface. All your data is the same in both.",
      "New page, Insights: your playstyle as a radar with a title, a calendar, what time of day you win, most bought items, multikills and the people you play with.",
      "MVP and SVP: the app fetches all 10 players' numbers for your saved games and works out who was best on the winning team (MVP) and the losing team (SVP). Shown in the match history, the match view, after the game and on Insights.",
      "The after-game screen clearly shows who carried your team.",
      "The champion page has a skin gallery (which ones you own and how much you have played with each), playstyle vs your own average and Riot's profile.",
      "The app now also works when League is closed: it shows your saved games, stats, achievements and last known mastery.",
      "Champ select, the in-game screen and the after-game screen all fit without scrolling in the new interface.",
      "Search for a champion or a page with Ctrl+K."]] },
  { v: "2.9.1", date: "2026-11-30",
    da: ["Rettelse", ["Tovtrækker-baren tæller nu tårne og inhibitorer i ARAM: Mayhem. Riot navngiver tårnene anderledes der, så de blev ikke talt med før."]],
    en: ["Fix", ["The tug-of-war bar now counts towers and inhibitors in ARAM: Mayhem. Riot names the towers differently there, so they weren't counted before."]] },
  { v: "2.9.0", date: "2026-11-30",
    da: ["Ny kamp-skærm og efter kampen", [
      "Tovtrækker-bar i kampen: blå mod rød viser, hvem der fører ud fra kills, guld og tårne. Hver kill sender en lysbølge gennem baren, og multikills, ace og tårne giver et kraftigere stød.",
      "Hele kamp-skærmen kan ses på én gang: lavere banner, build og rekord-jagt i ét kort, holdene side om side og et kortere kill-feed. Tårne og inhibitorer står nu også i kill-feedet.",
      "Efter kampen: en karakter for kampen ud fra dine tal mod dit snit (KDA, skade, guld og dødsfald), med dit stærkeste og svageste punkt.",
      "Mastery-baren tæller op fra før til efter kampen og lyser ved level up. Den viser også, hvor mange kampe som denne der mangler til næste level.",
      "\"Hvem bar kampen\": alle 10 spillere med skade, taget skade, heal eller guld, og en krone til den bedste.",
      "Nye knapper efter kampen: se championen, se hele kampen eller gå til dashboardet. Det hele kan ses uden at scrolle."]],
    en: ["New in-game and after-game screens", [
      "Tug-of-war bar in game: blue vs red shows who's ahead based on kills, gold and towers. Every kill sends a wave of light through the bar, and multikills, aces and towers hit harder.",
      "The whole in-game screen fits at once: a lower banner, build and record hunt in one card, teams side by side and a shorter kill feed. Towers and inhibitors now show in the kill feed too.",
      "After the game: a grade for the game from your stats vs your average (KDA, damage, gold and deaths), with your strongest and weakest point.",
      "The mastery bar counts up from before to after the game and lights up on level up. It also shows how many games like this one you need for the next level.",
      "\"Who carried the game\": all 10 players with damage, damage taken, heal or gold, and a crown for the best.",
      "New buttons after the game: view the champion, view the full game or go to the dashboard. Everything fits without scrolling."]] },
  { v: "2.8.3", date: "2026-11-30",
    da: ["Bedre anbefaling i champ select", [
      "Nyt kort: \"Tættest på næste mastery-level\" viser de 3 champions med færrest point til deres næste level, med fremskridt, manglende mastery-mærker og din winrate.",
      "Anbefalingerne tæller kun champions, du faktisk kan få: dem du har fået, og bænk eller holdkammerater, du selv ejer.",
      "\"Best Overall\" er fjernet."]],
    en: ["Better champ select recommendation", [
      "New card: \"Closest to the next mastery level\" shows the 3 champions with the fewest points to their next level, with progress, missing mastery marks and your win rate.",
      "Recommendations only count champions you can actually get: the ones you were given, and bench or teammates you own yourself.",
      "\"Best Overall\" has been removed."]] },
  { v: "2.8.2", date: "2026-11-22",
    da: ["Oprydning efter opdatering", ["Appen sletter selv de installere, den har hentet til opdateringer, når de er installeret. Gamle installere bliver også ryddet op."]],
    en: ["Cleanup after updating", ["The app deletes the installers it downloaded for updates once they're installed. Old installers are cleaned up too."]] },
  { v: "2.8.1", date: "2026-11-22",
    da: ["Rettelse", ["Scrollbaren i patch notes passer nu til resten af appen."]],
    en: ["Fix", ["The scrollbar in patch notes now matches the rest of the app."]] },
  { v: "2.8.0", date: "2026-11-22",
    da: ["Patch notes", ["Se alle ændringer i appen under Indstillinger → Patch notes, helt tilbage til den første version."]],
    en: ["Patch notes", ["See every change in the app under Settings → Patch notes, all the way back to the first version."]] },
  { v: "2.7.3", date: "2026-11-22",
    da: ["Kun aktive makkere", ["\"Spillet med\" og bedste/værste duo viser kun folk, du har haft på holdet mindst én gang i dine seneste 25 kampe. Tallene tæller stadig alle jeres kampe sammen."]],
    en: ["Only active teammates", ["\"Played with\" and best/worst duo only show people who have been on your team at least once in your last 25 games. The stats still count all your games together."]] },
  { v: "2.7.2", date: "2026-11-22",
    da: ["Bedste og værste duo", ["To nye kort på dashboardet: den person, du har højest winrate med (guld), og den, du har lavest winrate med (rød). Mindst 3 kampe sammen."]],
    en: ["Best and worst duo", ["Two new cards on the dashboard: the person you have the highest win rate with (gold) and the lowest (red). At least 3 games together."]] },
  { v: "2.7.1", date: "2026-11-22",
    da: ["Flottere \"Spillet med\"", [
      "Hver række viser splash art og ikon af den champion, personen oftest spiller med dig.",
      "Lys i winrate-farven: grøn, orange, og guld for din bedste makker.",
      "Navne står i en mere læsbar skrift, og kampe og sejre/tab vises også i appens normale vinduesstørrelse.",
      "Dashboardet hopper ikke længere, når det opdateres."]],
    en: ["Better looking \"Played with\"", [
      "Each row shows splash art and the icon of the champion that person plays most with you.",
      "A glow in the win-rate colour: green, orange, and gold for your best teammate.",
      "Names use a more readable font, and games and wins/losses also show at the app's normal window size.",
      "The dashboard no longer jumps when it updates."]] },
  { v: "2.7.0", date: "2026-11-22",
    da: ["Spillet med", [
      "Ny liste på dashboardet over folk, du har spillet mindst 3 kampe med på samme hold: antal kampe, sejre, tab og winrate. Opdateres efter hver kamp.",
      "Minion-tallet (CS) i kampen vises som fx \"40+\", fordi Riot kun sender det i spring af 10 under kampen. Tallet efter kampen er præcist."]],
    en: ["Played with", [
      "New list on the dashboard of people you've played at least 3 games with on the same team: games, wins, losses and win rate. Updates after every game.",
      "The in-game minion count (CS) shows as e.g. \"40+\", because Riot only sends it in steps of 10 during the game. The number after the game is exact."]] },
  { v: "2.6.3", date: "2026-11-22",
    da: ["Søg efter opdatering", ["Knap i Indstillinger, der tjekker for en ny version med det samme.", "Appen tjekker også selv hver halve time, mens den er åben."]],
    en: ["Check for updates", ["A button in Settings that checks for a new version right away.", "The app also checks by itself every half hour while it's open."]] },
  { v: "2.6.2", date: "2026-11-22",
    da: ["Rettelser", ["Dashboardet prøver selv igen, hvis det ikke kunne hentes, da appen startede.", "Åbner man appen midt i en kamp, vises de gemte kampe med det samme."]],
    en: ["Fixes", ["The dashboard retries by itself if it couldn't load when the app started.", "If you open the app during a game, your saved games show right away."]] },
  { v: "2.6.1", date: "2026-11-22",
    da: ["Test af opdatering", ["Ingen ændringer - bruges til at teste opdatering inde i appen."]],
    en: ["Update test", ["No changes - used to test updating from inside the app."]] },
  { v: "2.6.0", date: "2026-11-22",
    da: ["Opdater i appen", [
      "Når der kommer en ny version, viser appen en bjælke med \"Opdater\". Appen lukker, installerer og starter igen af sig selv.",
      "Baren under championerne viser, hvor langt der er til næste mastery-level.",
      "\"Kræver S-\" under championen, når du har pointene, men mangler et mastery-mærke.",
      "Appen kan kun køre én gang ad gangen.",
      "Rettelser i den engelske oversættelse, især achievements."]],
    en: ["Update from the app", [
      "When a new version is out, the app shows a bar with \"Update\". The app closes, installs and starts again by itself.",
      "The bar under each champion shows how far you are from the next mastery level.",
      "\"Requires S-\" under a champion when you have the points but are missing a mastery mark.",
      "Only one copy of the app can run at a time.",
      "Fixes in the English translation, especially achievements."]] },
  { v: "2.5.4", date: "2026-11-09",
    da: ["Rettelse", ["Appen kunne vise en mastery level-up, når en anden spiller i kampen steg. Nu tæller kun dine egne."]],
    en: ["Fix", ["The app could show a mastery level-up when another player in the game levelled up. Now only your own count."]] },
  { v: "2.5.3", date: "2026-11-09",
    da: ["Installer", ["Appen hentes nu som én Setup-fil, ligger i Startmenuen, og nye versioner installeres oven på den gamle."]],
    en: ["Installer", ["The app now comes as a single Setup file, sits in the Start menu, and new versions install over the old one."]] },
  { v: "2.5.2", date: "2026-11-09",
    da: ["Rettelse", ["Appen kunne ikke åbne, når zip-filen var hentet fra internettet."]],
    en: ["Fix", ["The app couldn't open when the zip file was downloaded from the internet."]] },
  { v: "2.5.1", date: "2026-11-09",
    da: ["Færre antivirus-alarmer", ["Appen udgives som mappe i stedet for én exe-fil og starter ikke længere skjulte processer, så Microsoft Defender ikke fejlagtigt markerer den."]],
    en: ["Fewer antivirus alarms", ["The app ships as a folder instead of a single exe and no longer starts hidden processes, so Microsoft Defender doesn't flag it by mistake."]] },
  { v: "2.5.0", date: "2026-11-09",
    da: ["Engelsk version", ["Vælg Dansk eller English under Indstillinger. Alt er oversat, og det skifter med det samme."]],
    en: ["English version", ["Choose Dansk or English in Settings. Everything is translated, and it switches instantly."]] },
  { v: "2.4.3", date: "2026-11-09",
    da: ["Rettelse", ["Fejringen kommer nu også, når en champion stiger fra mastery 0 til 1."]],
    en: ["Fix", ["The celebration now also shows when a champion goes from mastery 0 to 1."]] },
  { v: "2.4.2", date: "2026-11-09",
    da: ["Rettelser", ["Banneret på kamp-skærmen blinker ikke længere hvert sekund.", "Viser når en champion mangler et mastery-mærke (S- eller bedre) for at stige."]],
    en: ["Fixes", ["The banner on the in-game screen no longer flickers every second.", "Shows when a champion needs a mastery mark (S- or better) to level up."]] },
  { v: "2.4.1", date: "2026-11-09",
    da: ["Notifikationer", ["Achievement-notifikationer glider væk, når du kører musen hen over dem."]],
    en: ["Notifications", ["Achievement notifications slide away when you move the mouse over them."]] },
  { v: "2.4.0", date: "2026-11-09",
    da: ["Kamp-skærm og efter kampen", [
      "I kamp: ur, dine tal, rekord-jagt, scoreboard for begge hold, kill-feed og dit random build.",
      "Efter kampen: dine tal mod dit snit, mastery-point og karakter, slåede rekorder og nye achievements."]],
    en: ["In-game screen and post-game", [
      "In game: clock, your stats, record hunt, scoreboard for both teams, kill feed and your random build.",
      "After the game: your stats vs. your average, mastery points and grade, records broken and new achievements."]] },
  { v: "2.3.0", date: "2026-11-09",
    da: ["Mastery-fejring", ["Splash art, det rigtige mastery-emblem og konfetti, når en champion stiger i mastery.", "Tydelige achievement-notifikationer, og proceslinjen blinker, når der er nyt."]],
    en: ["Mastery celebration", ["Splash art, the right mastery crest and confetti when a champion levels up.", "Clear achievement notifications, and the taskbar flashes when there's something new."]] },
  { v: "2.2.0", date: "2026-11-09",
    da: ["Support og tank", ["Nye achievement-kategorier for support og tank - nu 42 achievements med 225 levels."]],
    en: ["Support and tank", ["New achievement categories for support and tank - now 42 achievements with 225 levels."]] },
  { v: "2.1.1", date: "2026-11-09",
    da: ["Rettelse", ["\"Champion Master\" følger nu dit nuværende mastery-mål."]],
    en: ["Fix", ["\"Champion Master\" now follows your current mastery goal."]] },
  { v: "2.1.0", date: "2026-11-09",
    da: ["Achievements med levels", ["33 achievements med op til 6 levels hver: Bronze, Sølv, Guld, Platin, Diamant og Mester."]],
    en: ["Achievements with levels", ["33 achievements with up to 6 levels each: Bronze, Silver, Gold, Platinum, Diamond and Master."]] },
  { v: "2.0.0", date: "2026-11-09",
    da: ["Den store opdatering", [
      "Dashboard med kampe, winrate, streak, rekorder og ARAM-statistik.",
      "Champion-sider med grafer, achievements, Match History med alle 10 spillere.",
      "Champ select-hjælp: holdanalyse, anbefalinger og reroll-statistik."]],
    en: ["The big update", [
      "Dashboard with games, win rate, streak, records and ARAM stats.",
      "Champion pages with charts, achievements, and Match History with all 10 players.",
      "Champ select help: team analysis, recommendations and reroll stats."]] },
  { v: "1.4.4", date: "2026-11-08",
    da: ["Første udgave på GitHub", ["Appens ikon fylder mere ud i de små størrelser."]],
    en: ["First release on GitHub", ["The app icon fills more of the space at small sizes."]] },
  { v: "1.4.3",
    da: ["Ikon", ["Ikonet står på en mørk baggrund, så det ikke forsvinder på proceslinjen."]],
    en: ["Icon", ["The icon sits on a dark background so it doesn't disappear on the taskbar."]] },
  { v: "1.4.2",
    da: ["Ikon og logo", ["Mastery-emblemet bruges som app-ikon og logo."]],
    en: ["Icon and logo", ["The mastery crest is used as the app icon and logo."]] },
  { v: "1.4.1",
    da: ["Rettelser", ["Titlens glans er rettet, og dit nyeste skin bruges, når appen ikke kender dit mest brugte."]],
    en: ["Fixes", ["Fixed the title shine, and your newest skin is used when the app doesn't know your most used one."]] },
  { v: "1.4.0",
    da: ["Ny brugerflade", ["Hele appen er bygget om med glas-effekter, splash art og animationer."]],
    en: ["New interface", ["The whole app was rebuilt with glass effects, splash art and animations."]] },
  { v: "1.3.0",
    da: ["Skins", ["Splash-bølge, når du holder musen over en champion, og bannere med dine skins."]],
    en: ["Skins", ["A splash wave when you hover a champion, and banners with your skins."]] },
  { v: "1.2.0",
    da: ["Statistik", ["Statistik pr. champion og gemt match history."]],
    en: ["Stats", ["Stats per champion and saved match history."]] },
  { v: "1.1.1",
    da: ["Rettelse", ["Mastery opdateres efter hver kamp, selvom klienten først selv viser det efter en genstart."]],
    en: ["Fix", ["Mastery updates after every game, even though the client only shows it after a restart."]] },
  { v: "1.1.0",
    da: ["Random build", ["Et tilfældigt build, der sendes til shoppen i spillet."]],
    en: ["Random build", ["A random build that is sent to the in-game shop."]] },
  { v: "1.0.1",
    da: ["Dit eget mål", ["Vælg selv hvilket mastery-level, der tæller som klaret."]],
    en: ["Your own goal", ["Choose which mastery level counts as done."]] },
  { v: "1.0.0",
    da: ["Første version", ["Mastery-oversigt og champ select-hjælp."]],
    en: ["First version", ["Mastery overview and champ select help."]] },
];

function patchNotesHTML() {
  const dt = (d, en) => {
    if (!d) return "";
    const [y, m, day] = d.split("-").map(Number);
    return new Date(y, m - 1, day).toLocaleDateString(en ? "en-GB" : "da-DK", { day: "numeric", month: "long", year: "numeric" });
  };
  const side = (n, lang) => `<div class="pn-${lang}">
      <div class="pn-top"><span class="pn-v">${n.v}</span><b>${esc(n[lang][0])}</b>${n.v === S.version ? `<span class="pn-yours">${lang === "en" ? "Your version" : "Din version"}</span>` : ""}
        <span class="pn-date">${dt(n.date, lang === "en")}</span></div>
      <ul>${n[lang][1].map(t => `<li>${esc(t)}</li>`).join("")}</ul></div>`;
  return PATCH_NOTES.map((n, i) => `<article class="pn-item${i === 0 ? " newest" : ""}" style="--i:${Math.min(i, 10)}">${side(n, "da")}${side(n, "en")}</article>`).join("");
}

function openPatchNotes() {
  if ($("#pn")) return;
  const el = document.createElement("div");
  el.id = "pn";
  el.className = "pn-back";
  el.setAttribute("data-notr", "");
  el.innerHTML = `<div class="pn-panel glass" role="dialog" aria-modal="true">
      <div class="pn-head"><h2><span class="pn-da">Patch notes</span><span class="pn-en">Patch notes</span></h2>
        <button class="pn-x" id="pn-x" aria-label="${LANG === "en" ? "Close" : "Luk"}">×</button></div>
      <div class="pn-list">${patchNotesHTML()}</div></div>`;
  document.body.appendChild(el);
  const close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 220); removeEventListener("keydown", esc_); };
  const esc_ = e => { if (e.key === "Escape") close(); };
  addEventListener("keydown", esc_);
  el.addEventListener("click", e => { if (e.target === el) close(); });
  $("#pn-x").addEventListener("click", close);
}
