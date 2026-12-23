# Notices

Grimoire for World of Warcraft: Forever (the GrimoireForever add-on)
Copyright (C) 2026 gimzdev

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public
License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later
version. This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the
implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License in
`LICENSE` for more details.

The source, including the script that builds `Data/` (`scripts/addon/build.mjs`), is at
https://github.com/gimzdev/grimoire.

Grimoire is not affiliated with or endorsed by Blizzard Entertainment or by any of the projects below.

## Data

Every file in `Data/` is generated from Grimoire's data files, which are built from the projects below and from
Grimoire's own work (the recommended builds, the guides, the order of each dungeon's bosses, and the leveling routes,
which Grimoire's own script works out from the data below: `scripts/data/lib/guide.mjs`). Each data file stays under the
terms of the source it was made from.

### talentsforever.com (CC BY 4.0)

Data from talentsforever.com (https://talentsforever.com), under the Creative Commons Attribution 4.0 International
licence (https://creativecommons.org/licenses/by/4.0/), read from the Forever client and the server's hotfixes (which
talentsforever.com reads from the client's hotfix cache and checks against Blizzard's notes or Wowhead's tooltips). Used
for the talents and their ranks, the trainer abilities with the level each rank is learned at, the racials, the Legacy
challenges and perk trees, and the spell durations and radii in the text of the bosses' abilities. Changes made by
Grimoire: reorganised into Grimoire's own tables, tooltip lines shortened, Grimoire's builds placed on the trees, and the
Legacy challenges grouped into ladders with the dungeons each Spelunker challenge lists.

### Blizzard's development notes and hotfix list

What Blizzard has posted about Forever that the sources here do not carry is written out by Grimoire from Blizzard's
own posts: the World of Warcraft: Forever beta development notes (https://us.forums.blizzard.com/en/wow/t/2360696) and
the "WoW: Forever Hotfixes" list (https://news.blizzard.com/en-us/article/24315281), for the rules no tooltip shows and
the changes since launch, each with its date.

### LibQuestDB (MIT)

LibQuestDB by Pimptasty (https://www.curseforge.com/wow/addons/questdb). Used for Forever's quest list and quest names,
and for the zone each creature stands in. LibQuestDB re-expresses its Classic facts from
the CMaNGOS world database (https://github.com/cmangos/classic-db, GPL-3.0), and reads Forever's own quests from the
Forever client (through wago.tools and TOGTools). Changes made by Grimoire (October 2026): read from LibQuestDB's Lua
tables, joined with the VMaNGOS quests and kept to what Forever lists.

```
MIT License

Copyright (c) 2026 Pimptasty

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### QuestieDB (GPLv3)

QuestieDB (https://github.com/Questie/QuestieDB), the database behind Questie's Forever support, version 1.1.10 (commit
be58060), its traces generated on December 3, 2026 from the play of Questie's players. Its `LICENSE.md` puts it under
the GNU General Public License, version 3 (the text is in `LICENSE`); Grimoire uses its data on those terms and keeps it
under that licence. Used for Forever's own quests (who gives and takes them, their zones, objectives, experience and
chains), the creatures, objects and items they name, the new dungeons' quests, and, for the leveling guide, where every
creature and object stands on Forever's zone maps and the places exploration quests send you to. Changes made by
Grimoire (November 2026): read from QuestieDB's Lua tables into Grimoire's data. Grimoire uses neither the Questie name
as its own nor its logo.

### wowsims/forever (MIT)

The open simulator for World of Warcraft: Forever (https://github.com/wowsims/forever). Its item database, which its
tools generate from the game client's item tables with Blizzard's hotfixes, is used for Forever's own items (name, slot
and type, item level, required level, quality, stats, a weapon's damage and speed, set, who can wear them, where they
come from and the names of their effects) and for the live numbers of the items Forever keeps from Classic. The words
of every line are Grimoire's own, written from those numbers in the wording the game prints. It gives no drop chances.

```
MIT License

Copyright (c) 2022 wowsims team

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### The game client

Read from the game client itself (build 1.60.1.71346 with the hotfixes it had received by December 14, 2026; the item
rows again on December 17, from build 1.60.1.71427), with the table layouts of WoWDBDefs
(https://github.com/wowdev/WoWDBDefs): the names of the first raids' encounters, and the items of Forever's own that no
database lists yet (the raid versions of Tier 1's gloves, boots, legs and shoulders, the
Tier 1 tokens and their classes, new quest rewards, and others by name). A gear item's stats are worked out from the
client's row with the stat budget of its item level from wowsims/forever.

From the game's own data tables for build 1.60.1.71346, as wago.tools (https://wago.tools/db2) serves them: what each item
does, in the game's own words (the item's effects and the text of their spells), the icon of the items the open data
names none for (named by the community's list of the game's files, https://github.com/wowdev/wow-listfile), the armor
and weapon damage of each item level, and the Tarnished Undermine Real's item number and the most a character can hold.
Blizzard's tables are facts about the game; nothing of wago.tools' own is copied. The wisp of Taldramir, the
Whispering Wood is in no table yet: its line is written from the Warcraft Wiki's page of the item (read December 13,
2026).

### The first raids' loot by boss, as players report it

Which boss of Hyjal Summit, the Barrow Deeps and Onyxia's Lair drops what is what players have reported, as Wowhead's
loot guides for World of Warcraft: Forever (https://www.wowhead.com/forever/guides/raids) and the boss guides of
Warcraft Tavern and of the guild Progress list it (read December 13, 2026), and as the open simulator's item database
names the boss of a drop (wowsims/forever, MIT, December 22, 2026): the items under each boss, nothing else of theirs,
and no drop chances, which nobody has yet.

### The first raids' bosses, as players fight them

No open database has the spells of the first raids' bosses. What each boss does, how it is killed and the tricks groups
have found are written by Grimoire, in its own sentences, from Warcraft Tavern's boss guides
(https://www.warcrafttavern.com/forever/guides/raids/), the boss guides of the guild Progress's raid team on Mobalytics
(https://mobalytics.gg/wow-forever/raids) and Blizzard's hotfix posts (https://us.forums.blizzard.com/en/wow/t/2403040),
read December 13, 2026, and for the last three bosses of the Barrow Deeps and Umbrinoth from Kami Labs' accounts of the
first kills (https://kami-labs.fr/en/wow-forever/derniers-boss-des-profondeurs-des-saisons-wow-forever/ and
https://kami-labs.fr/en/wow-forever/umbrinoth-boss-cache-wow-forever/), read December 21, 2026. Facts and ideas only:
no text of theirs is used.

### What the best players run

The builds named "most played" are the talent builds most played by each specialization's 100 best players on Warcraft
Logs' public raid rankings (https://forever.warcraftlogs.com) of December 9 to 13, 2026, as Kami Labs collected them on
December 13 (https://kami-labs.fr/en/tier-list-wow-forever/): the points, the share of those players, and the
specialization's rank. Reported facts; nothing else of theirs is used.

### The bosses that give Tarnished Undermine Reals

The reminder starts from the dungeon bosses that give Reals, and how many each gives, as Method.gg's guide lists them
("Tarnished Undermine Reals in WoW Forever", by Celz, December 1, 2026:
https://www.method.gg/wow-forever/tarnished-undermine-reals-in-wow-forever-how-to-farm-them-and-all-items).
Reported facts: the list, nothing else of the guide. That the Real is a currency of the game, number 3469, with 165 at
most, is from the game's own table of currencies, read on wago.tools.

### VMaNGOS (GPL-2.0-or-later)

The VMaNGOS world database (https://github.com/brotalnia/database, with the migrations in
https://github.com/vmangos/core). The dump has no licence file of its own; VMaNGOS is free software under the GNU
General Public License, version 2 or (at your option) any later version, and Grimoire uses this data on those terms,
under version 3. Used for Classic's items, their sources and drop chances, creatures, vendors, dungeons and zones, at
patch 1.12; for the bosses of each dungeon and raid, their abilities, what they summon and their loot, with the server's
spell overrides and facts read from the C++ boss scripts of the VMaNGOS core (spells cast, creatures summoned and what
the fight scripts do, in Grimoire's words; commit 4c51bb7, no code copied); and, for the leveling guide, for the quests
(givers, objectives, chains, experience, and what the quests a script completes ask for, read from its scripts and
escort paths), the flight masters, the class trainers and the boats, and for the world positions the guide's distances
are measured in; and for the dungeon and raid maps, drawn by Grimoire from where its creatures and objects stand. Changes
made by Grimoire (October 2026): converted from SQL, kept to
what Forever keeps, drop chances worked out from the loot tables, the bosses' abilities written out at each boss's
level, and each dungeon's notable trash drops chosen.

## Ideas

- **GearScore.** The score in tooltips (`GearScore.lua`) follows the arithmetic the GearScore add-ons made common
  (GearScore, GearScoreLite, TacoTip): what each kind of slot weighs, and the terms for each quality. The code is
  Grimoire's own; none of theirs is used.
- **Auction tabs.** Shopping, Selling and Cancelling take their idea from Auctionator. They are written from the game's
  own auction functions and drawn with the game's own templates and art; no code of Auctionator is used.
- **Damage meter.** The meter in the chat window (`UI/Meter.lua`) shows the numbers of the game's own Damage Meter
  (`C_DamageMeter`); it counts nothing itself. The code is Grimoire's own.
- **Kill bar.** Its idea comes from Does It Die by JoeGG.

## Fonts and pictures

`Media/` holds two font families, copied unchanged, each under the SIL Open Font License 1.1 (https://openfontlicense.org)
with its licence beside it:

- Mona Sans 2.027 (`MonaSans-Regular.ttf`, `MonaSans-Medium.ttf`, `MonaSans-SemiBold.ttf`), Copyright 2022 The Mona Sans
  Project Authors (https://github.com/github/mona-sans), Reserved Font Name "Mona": `Media/MonaSans-OFL.txt`.
- IM FELL English SC 3.00 (`IMFeENsc28P.ttf`), Copyright 2007 Igino Marini, Reserved Font Name "IM FELL English SC", from
  Google Fonts: `Media/IMFellEnglishSC-OFL.txt`.

The `.tga` pictures in `Media/` are Grimoire's own (rounded shapes, marks and the emblem, and the dungeon maps in
`Media/Maps/`), drawn by `scripts/addon/media.mjs` and `scripts/addon/maps.mjs` in the source, under Grimoire's licence.

## Blizzard Entertainment

World of Warcraft, Warcraft and Blizzard Entertainment are trademarks or registered trademarks of Blizzard
Entertainment, Inc. in the U.S. and/or other countries. Game names, text, icons and art are © Blizzard Entertainment,
Inc. The add-on draws the game's own icons from the game client and ships none of Blizzard's files.
