# Privacy

ARAM Mastery is a free hobby project made by LordDingoo in Denmark. This page describes what the app saves, what it sends, and how you delete it.

Last updated: 16 December 2026.

## On your computer

- Your games, mastery, achievements, skins, champ select records and settings are saved in `%LOCALAPPDATA%\ARAM Mastery\` on your own computer.
- The app reads them from the League of Legends client while it is running.
- There are no ads, no tracking and no statistics about how you use the app.

## Sharing (can be turned off)

Sharing lets friends who also use the app see your history on the Friends page. Nothing is sent before the app has told you about it, and you can turn it off under **Settings → Sharing**.

When sharing is on, the app sends your own numbers to the ARAM Mastery server:

- your Riot ID, profile icon and level
- your mastery and achievement numbers
- your saved ARAM and Summoner's Rift games, without the names of the other players

Anyone who uses the app can look up a shared profile. If you turn sharing off, all of it is deleted from the server.

## Profile (optional)

You can use the app as a guest. Then no email or password is sent anywhere.

If you create a profile, the server stores:

- your username and your email address
- your password, only as a salted hash (scrypt), never in plain text
- which League accounts belong to the profile (id, name, icon and level)

Your email is only used for the sign-up code, password reset codes and one welcome email. There are no newsletters, and the address is never passed on to anyone. Emails are sent through Gmail (Google).

Delete the profile under **Settings → Profile → Delete profile**. It is removed from the server right away.

## Bug reports

A bug report sent from the app contains your text, the app version, your Windows version, the app language, your username, and your email address if you choose to enter it. Your IP address is not stored with the report.

## Other services the app contacts

- **GitHub**, to check whether there is a new version and to download it.
- **Riot Games** and **CommunityDragon**, to fetch champion images and item data.

These services see your IP address, as any website does. The app sends them nothing about you.

## Where the server is

The ARAM Mastery server runs at Oracle Cloud in the EU (Germany). Connections to it are encrypted (https).

## Your rights and contact

You can ask what is stored about you, have it corrected or have it deleted. Write to **arammastery@gmail.com**.
