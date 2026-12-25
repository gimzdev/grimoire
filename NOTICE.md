# Notices

Grimoire, a fan site for World of Warcraft: Forever
Copyright (C) 2026 gimzdev

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public
License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later
version. This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the
implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License in
`LICENSE` for more details.

Grimoire is not affiliated with or endorsed by Blizzard Entertainment or by any of the projects below.

## Data

`scripts/data/build.mjs` builds every file in `data/` from the sources below and from Grimoire's own facts in
`scripts/data/static/` (dungeons, recommended builds, Legacy ladders and builds). Grimoire copies no World of Warcraft
database site's data set; where a source did, it says so below, and the one thing Grimoire reads from such a site as
reported facts (the first raids' loot by boss) has its own section. Each data file stays under the terms of the source
it was made from.

### talentsforever.com (CC BY 4.0)

Data from talentsforever.com (https://talentsforever.com), under the Creative Commons Attribution 4.0 International
licence (https://creativecommons.org/licenses/by/4.0/): its export of 5 December 2026, read from the Forever client (build
1.60.1.70755) and the server's hotfixes after it, the Druid's rebuilt Balance tree of 25 November and the class tuning of
4 December among them.

- Used for: talents and their ranks, trainer abilities with their levels and tooltips, racials, and the Legacy
  challenges and perk trees; and the spell durations and radii in the text of the bosses' abilities (read off the
  client's tooltips for spells it marks as unchanged since Classic). The Classic side of the talent comparison is
  Classic's own tooltip text, which talentsforever.com took from Wowhead's Classic pages. talentsforever.com reads the
  server's hotfixes from the client's hotfix cache and checks them against Blizzard's notes or Wowhead's tooltips.
- Files: `data/talents.json`, `abilities.json`, `races.json`, `classes.json`, `builds.json`, `legacy.json`, `meta.json`,
  `encounters.json`.
- Changes made by Grimoire: reorganised into Grimoire's own files and ids; tooltip lines joined and shortened;
  Grimoire's builds placed on the trees; the level each rank was taught at in Classic (VMaNGOS) added; the Legacy
  challenges grouped into ladders, with the dungeons each Spelunker challenge lists; and what a class trainer does not
  sell marked (`scripts/data/lib/sources.mjs`): pet skills and demon spells from their tooltips, the ranks books teach
  from the books among VMaNGOS's items, and the first ranks class quests give, a list Grimoire wrote and checked
  against the nine class pages of the Warcraft Wiki for Forever (https://warcraft.wiki.gg/wiki/Druid_abilities_(Forever)
  and its sisters, read December 24, 2026).

### wowforevertalents.com (no licence stated)

Facts about the Forever launch client (build 1.60.1.70707), as published by wowforevertalents.com
(https://wowforevertalents.com), a fan site run by Paul Alexandru. The site states no licence for its data and says its game
data is © Blizzard Entertainment. Grimoire copies no text, tables or design from it, only game facts, and credits it here
and on the site. If its author asks, Grimoire will remove or replace this data.

- Used for: the profession facts in `content/guides/professions.md` that are marked as coming from the client. (Until
  10 November 2026 Grimoire also took the class changes of the client's hotfix cache of 30 October from it; the
  talentsforever.com export carries them since.)

- Since Grimoire 1.0.8, two facts from its patch notes of 18 November 2026 as well: the client build live since the weekly
  maintenance of 17 November, 1.60.1.70959, which `data/meta.json` and `grimoire.sh` name, and that the client's files
  still gave Vampiric Embrace 20% on that day, where Blizzard's notes of 16 November announce 10%.

### Blizzard's development notes and hotfix list

What Blizzard has posted about Forever that the sources above do not carry is written out by Grimoire from Blizzard's own
posts, each named where it is used: the World of Warcraft: Forever beta development notes
(https://us.forums.blizzard.com/en/wow/t/2360696) for three facts no tooltip shows (two poisons' Attack Power, Eureka! in
stealth, Cultivation's level), and the "WoW: Forever Hotfixes" list (https://news.blizzard.com/en-us/article/24315281) for
the changes since launch (5 November to 9 December 2026), with the "Class Tuning Incoming - December 4, 7" post
(https://us.forums.blizzard.com/en/wow/t/2438971) for the tuning of 4 December. `scripts/data/lib/live.mjs` holds them and applies them to
`data/talents.json`, `abilities.json`, `races.json`, `quests.json`, `npcs.json` and `guide.json`. The first raids' facts
(`scripts/data/static/dungeons.json`) come from "World of Warcraft: Forever Raids Go Live December 9"
(https://news.blizzard.com/en-us/article/24320506): the opening, the sizes, the entrances and the weekly reset of each
region.

### The game client

Three things about the first raids are read from the game client itself (build 1.60.1.71346 with the hotfixes it had
received by December 14, 2026), with the table layouts of WoWDBDefs (https://github.com/wowdev/WoWDBDefs): the names and
order of Hyjal Summit's encounters and of four of the Barrow Deeps', the eight kills the Barrow Deeps' Legacy Challenge
counts, and the names and classes of the eighteen Tier 1 tokens. They are written by hand into
`scripts/data/static/encounters.json` and `scripts/data/static/dungeons.json`. That the Brooch of the Wardens opens a
door in the Barrow Deeps is Blizzard's raid video of December 1 as Warcraft Tavern reports it
(https://www.warcrafttavern.com/forever/news/the-barrow-deeps-raid-will-have-reputation-gated-bosses-in-wow-forever/).

**Its item rows.** Since 1.0.14 the client's hotfix cache (the rows of its tables Blizzard has sent it since it
was built, read again on December 17, 2026, from build 1.60.1.71427) gives the items of Forever's own that no database
lists yet:
`scripts/data/client/client-items.py` reads them with WoWDBDefs' layouts and writes
`scripts/data/static/client-items.json`, and `scripts/data/items.mjs` adds what `data/` does not have. These are the
raid versions of Tier 1's gloves, boots, legs and shoulders (the simulator's database keeps one item of a name in a
set), the Tier 1 tokens, items Blizzard sent after the simulator's database was written, new quest rewards, and the
plain rows (name, kind, quality, level) of consumables, recipes and quest items. A gear item's stats are worked out
from its row the way the game does it, with the stat budget of each item level from wowsims/forever
(`assets/db_inputs/RandPropPoints.json`, MIT), armor and weapon damage from the game's own tables by item level (see
below) and a shield's block from the simulator's `ShieldBlockRegular` table; the script proves the method on every
item both have. Only item levels up to 65 are worked out.

**Its tables.** Since the second release of 1.0.15 (December 14, 2026) four things are read from the game's own data
tables for build 1.60.1.71346, as wago.tools (https://wago.tools/db2) serves them, hotfixes applied. Blizzard's tables
are facts about the game; wago.tools is where they were read, with a browser, and nothing of wago.tools' own is
copied.

- What an item does: the effects of every weapon and armor piece (`ItemEffect`, `ItemXItemEffect`) and the text of
  each effect's spell (`Spell`), with the numbers the text asks for put in from `SpellEffect`, `SpellMisc`,
  `SpellDuration`, `SpellRadius`, `SpellAuraOptions`, `SpellRange` and `SpellTargetRestrictions`:
  `scripts/data/static/client-effects.json` (907 texts for 1,361 items). `scripts/data/lib/effects.mjs` writes them on
  the items: 881 items carry the game's words, and 219 of Classic's are marked as doing something else in Forever
  than in Classic. Before, Classic's effect texts were patch 1.12's (VMaNGOS, without durations) and the effects of
  Forever's own items were only named.
- The picture of the items the open data names none for: each item's own icon file (`Item`, or its first appearance
  in `ItemModifiedAppearance` and `ItemAppearance`), named by the community's list of the game's files, wow-listfile
  (https://github.com/wowdev/wow-listfile): `scripts/data/static/client-icons.json` (2,239 items). Blizzard's render
  server has no picture for the art that is new (162 picture names on December 22, 308 of these items among them): the
  site keeps those pictures itself, in `public/img/icons`, taken on December 22 from Wowhead's copies of the game's
  icons (wow.zamimg.com), and `scripts/site/own-icons.mjs` lists them in `src/lib/wow.ts`. One name (the Primitive Robe's) has no picture
  anywhere: the site shows the item's initials there. The add-on shows the game's own icon.
- The picture names of ten raid items the open data names none for (Sonya's Darkened Glaive, Riftbite, Edge of
  Obsession, Drazhuul, Buriza-Do Kyanon, Nightwarden Bindings, Felbrand, Legionmaster's Handgrips and the two Boughs of
  the World Tree), and of the Deepscar Knucklebreaker, are those Wowhead's Forever database gives them, read December 22 (`OWN_PICTURES` in
  `src/lib/data.ts`).
- The armor of an item level, a shield's armor and a weapon's damage per second (`ItemArmorTotal`, `ItemArmorQuality`,
  `ArmorLocation`, `ItemArmorShield`, `ItemDamageOneHand`, `ItemDamageRanged`, `ItemDamageWand`):
  `scripts/data/static/item-tables.json`, which `scripts/data/client/client-items.py` works with. Its `--check` proved
  them on every item the cache and the simulator both have: 3,278 armor pieces, 133 shields and 851 weapons, none
  wrong.
- The Tarnished Undermine Real's item number (226404) and that a character holds 250 at most (`ItemSparse`), for the
  add-on's reminder.

One effect is in no table yet: Taldramir, the Whispering Wood's wisp. Its line is written from the Warcraft Wiki's
page of the item (https://warcraft.wiki.gg/wiki/Taldramir,_the_Whispering_Wood, read December 13, 2026), in
Grimoire's own words, and the item's page says so.

### The first raids' loot by boss, as players report it

Blizzard hides a raid item until a player loots it, and no open project has which boss drops what. For the three raids
that opened on December 9, 2026, `scripts/data/static/raid-loot.json` lists the drops players have reported from each
boss as Wowhead's loot guides for World of Warcraft: Forever list them (https://www.wowhead.com/forever/guides/raids)
and as the boss guides of Warcraft Tavern (https://www.warcrafttavern.com/forever/guides/raids/) and of the guild
Progress on Mobalytics (https://mobalytics.gg/wow-forever/raids) list them; the pages and the day they were read
(December 13, 2026) are in the file: item numbers under each boss, nothing else. No text, picture or number of theirs is
used, and there are no drop chances. The open simulator's item database (above) names a boss for more of the drops
since December 17; where the two differ, the simulator's is the later word. Since December 19 it names a boss on each
Tier 1 piece: the boss drops the piece's token, so that word goes to the token. Sonya's Darkened Glaive becoming
Quel'Shalla, the Perfect Darkness, and the way to Umbrinoth, the hidden ninth boss of the Barrow Deeps, are as Icy Veins
reports them (https://www.icy-veins.com/wow-forever/news/this-warglaive-drop-in-wow-forever-hides-a-secret-quest/,
December 17, 2026). `scripts/data/items.mjs` puts each on its item and on its boss's list
(`data/items.json`, `data/encounters.json`, `data/npc-loot.json`, `data/item-notes.json`), and `data/meta.json` records
the day. Three bosses go by their own names, as the reports and guides use them, with the game's name for the fight
beside them (Anara Chillwind: Priestess of the Eclipse; Elder Minderel: The Restoration of Ala'ro; Sylvestris Dusksong:
Sylvestris and Stormwraith).

### The first raids' bosses, as players fight them

No open database has the spells of the first raids' bosses. What each boss does, how it is killed, the tricks groups
have found and the wings of Hyjal Summit are written by Grimoire, in its own sentences, from three sources read on
December 13, 2026: Warcraft Tavern's boss guides (https://www.warcrafttavern.com/forever/guides/raids/), the boss guides
of the guild Progress's raid team on Mobalytics (https://mobalytics.gg/wow-forever/raids), and Blizzard's hotfix posts
(https://us.forums.blizzard.com/en/wow/t/2403040) for every change since the raids opened, each with its day. The last
three bosses of the Barrow Deeps and Umbrinoth, its hidden ninth, were killed after that day: their fights are written
from Kami Labs' two accounts of the first kills
(https://kami-labs.fr/en/wow-forever/derniers-boss-des-profondeurs-des-saisons-wow-forever/ and
https://kami-labs.fr/en/wow-forever/umbrinoth-boss-cache-wow-forever/, read December 21, 2026), which rest on
Kesslive's video guide and on Umbral Market's reading of public logs. Facts and
ideas only: no sentence, picture or layout of theirs is used. The file is `scripts/data/static/raid-guides.json`;
`scripts/data/lib/raid-guides.mjs` puts each entry on its boss in `data/encounters.json`.

### What the best players run

For each specialization, `scripts/data/static/builds.json` has the talent build most played by its 100 best players on
Warcraft Logs' public raid rankings (https://forever.warcraftlogs.com) of December 9 to 13, 2026, and where the
specialization stands on those rankings, as Kami Labs collected them on December 13
(https://kami-labs.fr/en/tier-list-wow-forever/): the points of each build, the share of those players who run exactly
it, and the rank. Reported facts: nothing else of Kami Labs' or of Warcraft Logs' is used. Such a build is named "most
played" and says what it changes against Grimoire's own build.

### The bosses that give Tarnished Undermine Reals

The add-on's reminder (`addon/GrimoireForever/Real.lua`) starts from the dungeon bosses that give Reals, and how many
each gives, as Method.gg's guide lists them ("Tarnished Undermine Reals in WoW Forever", by Celz, December 1, 2026:
https://www.method.gg/wow-forever/tarnished-undermine-reals-in-wow-forever-how-to-farm-them-and-all-items).
Reported facts: the list, nothing else of the guide. That the Real is a currency of the game, number 3469, with 165 at
most, is from the game's own table of currencies, read on wago.tools.

### foreverchanges.pro (no licence stated)

Two facts read from the Forever client by foreverchanges.pro (https://foreverchanges.pro), as it showed them on
13 November 2026: the live client build of that day, 1.60.1.70938 (`data/meta.json` and `grimoire.sh` named it until
Grimoire 1.0.8), and one change
Blizzard has not posted (Wild Growth's three ranks share one cooldown), which Grimoire labels as client data where it
shows it. Grimoire 1.0.9 adds two more, as the site showed them on 4 December 2026: the live client build 1.60.1.71139,
which it dates 25 November, and its report of a hotfix of 4 December that redesigns nine Tier 1 set bonuses, which
Grimoire names as a report where it shows it. Grimoire 1.0.10 adds three, as the site showed them on 6 December 2026: the
live client build 1.60.1.71309 of 5 December, which carries those set bonuses, the bonuses themselves, and the two times
of the cooldown Strider Kick shares with Aimed Shot and Multi-Shot. The site states no licence; Grimoire takes these
facts, in its own words, and nothing else.

### LibQuestDB (MIT)

LibQuestDB by Pimptasty (https://www.curseforge.com/wow/addons/questdb), version QuestDB-v0.1.0.

- Used for: Forever's quest list (with the quests it marks unobtainable or retired), its quest XP table, Forever's own
  new quests (titles, levels, objectives) and the zone each creature and object stands in. (Until November 14, 2026 the
  leveling routes also took from it where each creature and object stands; QuestieDB gives that since.)
- LibQuestDB's own sources: Classic facts re-expressed from the CMaNGOS world database
  (https://github.com/cmangos/classic-db, GPL-3.0); the quest XP table as wago.tools exports it from the Forever client;
  Forever's quest text from TOGTools' walk of the Forever client.
- Code: the quest XP rounding in `scripts/data/lib/world.mjs` is adapted from `LibQuestDB-1.0.lua`.
- Files: `data/quests.json`, `npcs.json`, `objects.json`, `items.json` (zones), `meta.json`, `guide.json`.
- Changes made by Grimoire (October 2026): read from LibQuestDB's Lua tables into JSON, joined with the VMaNGOS quests
  and kept to what Forever lists.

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
be58060, December 5, 2026), its traces generated on December 3, 2026. Its `QuestieDB.toc` credits the code to Logonz
and the data to Muehe, TheCrux (BreakBB), Drejjmit, Dyaxler, Cheeq, TechnoHunter, Yttrium and everyone else. Its
`LICENSE.md` says the Questie team allows forking and copying it under the GNU General Public License, version 3
(https://www.gnu.org/licenses/gpl-3.0.html; the text is in `LICENSE`), lists the contributors who put their work under
that licence (Muehe, Logon, TheCrux/BreakBB, Drejjmit, Cheeq, TechoHunter, Yttrium), and notes that the content it imported
from Questie (https://github.com/Questie/Questie) is subject to Questie's licensing. Grimoire uses QuestieDB's data on the
GPLv3 terms, keeps it under that licence, and uses neither the Questie name as its own nor its logo.

- Used for: Forever's own quests (names, levels, sides, zones, experience, objectives, who gives and takes them and the
  chains between them), the creatures, objects and items they name, the givers and takers Forever added to Classic's
  quests, the new dungeons' quests and entrances, and, for the leveling routes, where every creature and object stands on
  Forever's zone maps, Forever's map rectangles (`data/Forever/conversion.json`), the quest relations and the places
  exploration quests send you; and, for the maps on the creature, quest and zone pages, where every creature and object
  stands (`data/spawns.json`) and the ground each zone map is drawn around (`data/zone-maps.json`, with VMaNGOS).
- QuestieDB's own sources: Questie's Classic database; traces of real play gathered by Questie's players (206,378 trace
  files on November 13, 2026); a delta-base its authors generated from Wowhead's Forever pages
  (`src/corrections/Forever/generated`); and the Forever client's map data for its coordinates. Grimoire reads
  QuestieDB's files and nothing from those sources directly.
- Files: `data/quests.json`, `npcs.json`, `objects.json`, `minor-items.json`, `dungeons.json` (the new dungeons' quests),
  `meta.json`, `guide.json`, `spawns.json`, `zone-maps.json`.
- Changes made by Grimoire (November 2026): read from QuestieDB's Lua tables through its layers (raw base, inherited
  corrections, delta-base, traces, quest relations, authored fixes) into Grimoire's JSON (`scripts/data/lib/questiedb.mjs`).

### wowsims/forever (MIT)

The open simulator for World of Warcraft: Forever (https://github.com/wowsims/forever), under the MIT License:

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

**Its item database** (`assets/database/db.json`, commit 5bb771a of December 22, 2026) is a source of `data/items.json`
since 1.0.14 (`scripts/data/items.mjs --wowsims`, `scripts/data/lib/wowsims.mjs`). The simulator's own tools generate it
from the game client's item tables with Blizzard's hotfixes (client 1.60.1.71542, hotfixes to December 21, so with
Blizzard's rework of the raids' loot of December 14), and take where
an item comes from partly from the AtlasLoot Classic add-on's lists and from Questie's. From it Grimoire takes Forever's
own items whole (name, slot and type, item level, required level, quality, stats, a weapon's damage and speed, set, who
can wear it, where it comes from and the names of its effects) and, for the items Forever keeps from Classic, the game's
numbers wherever they differ from Classic's. The words of every line are Grimoire's own, written from those numbers in
the wording the game prints; `data/vendors.json`, `data/npc-loot.json`, `data/encounters.json`, `data/sets.json` and
`data/zone-names.json` take from it who sells or drops those items, the new sets' names and the names of a few places.
It gives no drop chance and no effect's text: Grimoire says so where it shows them. Since December 17 it names the boss
of most drops of the first raids, by the boss's creature or the fight's name; `scripts/data/items.mjs` adds those to the
lists players reported (below), under the names Grimoire's raid pages use (`static/raid-loot.json`, `sim`). Its
`assets/db_inputs/RandPropPoints.json` (the stat budget of each item level) is what `scripts/data/client/client-items.py`
works a client-only item's stats out with. `data/meta.json` records the commit, its date and the client build.

**Its talent presets** (commit 22ba5ec of December 6, 2026): Grimoire compares
its level 60 PvE builds with the simulator's talent presets (`ui/specs`). Seven raid builds take their points from its
default presets, two match one point for point and fifteen others say what its preset does differently; each names the
preset among its sources
(`scripts/data/static/builds.json`). Since 1.0.10 Grimoire also states three things the simulator read from the game's
files of build 1.60.1.71309 or measured in game on December 5, each named where it is shown: the off-hand damage of Dual
Wield Specialization, the damage of Deadly Poison IV and Instant Poison VI, and what its hunter presets gained in its
own runs. The notes on every build are Grimoire's own, and no code of the simulator is used.

### VMaNGOS (GPL-2.0-or-later)

The VMaNGOS world database: the dump at https://github.com/brotalnia/database (June 14, 2021) with the VMaNGOS migrations
(https://github.com/vmangos/core) up to 20261203105642 for the leveling routes, the zone maps and, since 1.0.10, the training prices (two of which it corrected: Ice Barrier's second rank and Pyroblast's eighth), and 20260913120518 for the rest of `data/`. The dump has no licence file of its own; VMaNGOS is free software
under the GNU General Public License, version 2 or (at your option) any later version, and Grimoire uses this data on
those terms, under version 3.

- Used for: the Classic world Forever keeps, at Classic's last patch (1.12): quests and their text, creatures, objects,
  items and their stats, loot tables, vendors, trainers, factions and zones; the bosses of each dungeon and raid, their
  spells, scripts and summons; and, for the leveling routes, the flight masters, the class trainers, the transport
  routes, the world positions the routes measure distances in, and what the quests a script completes ask for (read
  from its area triggers, gossip, event and creature scripts, escort paths and item spells by
  `scripts/data/lib/events.mjs`).
- Files: `data/quests.json`, `npcs.json`, `objects.json`, `items.json`, `minor-items.json`, `drops.json`,
  `npc-loot.json`, `vendors.json`, `zones.json`, `zone-names.json`, `factions.json`, `races.json`, `abilities.json`
  (Classic trainer levels and prices, `scripts/data/lib/trainers.mjs`), `encounters.json`, `guide.json`, `sets.json`
  (each set's pieces, from the items' set ids: `scripts/data/lib/sets.mjs`; names are Grimoire's, from the pieces),
  `maps.json`, `zone-maps.json` (the ground beside each zone, the named places of its teleport list as its area table
  spells them, and the capitals' points of interest: `scripts/data/zone-maps.mjs`) and
  `scripts/data/static/boss-scripts.json`.
- The dungeon and raid maps in `data/maps.json` (and the add-on's map textures drawn from them) are Grimoire's own
  drawings: `scripts/data/maps.mjs` traces each instance's floor plan around where VMaNGOS places its creatures, their
  patrol points and its objects, and puts each boss where VMaNGOS spawns it. No game map art is used.
- Also used: the C++ creature scripts of the VMaNGOS core (https://github.com/vmangos/core, commit 4c51bb7,
  GPL-2.0-or-later), from which `scripts/data/boss-scripts.mjs` extracts facts only (the spells each script casts, the
  creatures it summons and whether the creature's own spell list still runs), and its spell overrides (`spell_mod`,
  `spell_effect_mod`), applied to the bosses' abilities; the short texts of fight mechanics in
  `scripts/data/static/encounters.json` describe what that code does, in Grimoire's words. No code is copied.
- The leveling routes in `data/guide.json` are Grimoire's own: `scripts/data/lib/guide.mjs` works them out from this
  data, LibQuestDB's and QuestieDB's (no other guide's route is used).
- Changes made by Grimoire (October 2026): converted from SQL to JSON, kept to what Forever keeps, drop chances worked
  out from the loot tables, item and spell text filled in from the spell data, the bosses' abilities written out at each
  boss's level, each dungeon's notable trash drops chosen (Uncommon or better items whose droppers mostly stand in that
  dungeon), and Classic's dungeons' level ranges worked out from the creatures inside. The order of the bosses and the
  wings are Grimoire's own (`scripts/data/static/encounters.json`). November 2026: the item rules Blizzard has published
  for Forever applied to the items' text (one Hit and one Critical Strike stat, healing that adds a third as much damage),
  plus the few items Blizzard has shown (`scripts/data/lib/items-forever.mjs`, `scripts/data/static/item-changes.json`);
  each changed item keeps Classic's values beside Forever's.

## Fonts

Mona Sans (https://github.com/github/mona-sans), Copyright 2022 The Mona Sans Project Authors, Reserved Font Name
"Mona", and IM FELL English SC, Copyright 2007 Igino Marini, Reserved Font Name "IM FELL English SC", both under the SIL
Open Font License 1.1 (https://openfontlicense.org). The site serves them unmodified from their Fontsource packages. The
add-on ships them unmodified in `addon/GrimoireForever/Media/`, with their licences: Mona Sans 2.027 (the static TTFs
from github.com/github/mona-sans) and IM FELL English SC 3.00 (from Google Fonts).

## Blizzard Entertainment

World of Warcraft, Warcraft and Blizzard Entertainment are trademarks or registered trademarks of Blizzard
Entertainment, Inc. in the U.S. and/or other countries. Game names, text, icons and art are © Blizzard Entertainment,
Inc. All rights reserved. Icons load from Blizzard's own icon server, or from this site for the new art that server
does not have (`public/img/icons`), and the bosses' portraits on the dungeon maps from
Blizzard's own render server (render.worldofwarcraft.com), by each boss's creature display id from VMaNGOS; in the add-on
the game draws them itself. The pictures in `public/img/` are Blizzard's World
of Warcraft: Forever art, some cropped or resized by Grimoire; they are used as a non-commercial fan site and are not
covered by Grimoire's licence.

The add-on's tests run it against a stand-in for the game (`scripts/addon/fake/`). Two of its files are lists of names
only: the methods each kind of frame has (`widget-api.lua`) and the game's events (`events.lua`), as the interface
documentation shipped with the Forever client 1.60.1 (build 71346) lists them. The stand-in itself is Grimoire's own
code.
