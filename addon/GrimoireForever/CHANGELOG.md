# Changelog

<!-- An entry is what CurseForge shows as the description of its file: one line of summary and at most five short
     bullets. The full notes of a release are on the site's news page. -->

## 1.0.18

Gold per hour counts what your drops are worth, and the Abilities tab no longer tells you to train what no trainer
sells.

- **Gold per hour counts your drops.** Each item you loot counts as it drops: at its auction price in your last scan
  when it can be sold there and that beats a vendor, at what a vendor pays for the rest. Sold to a vendor, an item's
  coin takes the place of its worth, so nothing counts twice. Gold taken from the mailbox does not count.
- **Its tooltip** splits coin from loot, names the three drops worth most and says how old your scan is.
- **Abilities: what your trainer sells.** "Train now" showed for ranks no trainer sells. A rank from a book or a
  class quest, a pet skill and a demon spell now say where they come from, and the trainer's own window settles the
  rest.
- **Your build at the trainer.** The line over the trainer's window counts the spells you can learn and their price:
  it said there were none.

## 1.0.17

The Gear tab becomes a Database of items, quests, talents and abilities, a pill counts your experience and gold per
hour, the Damage tab can report, and the data follows Blizzard to the Mage tuning of December 22.

- **Database.** The Gear tab is now Database. Beside your upgrades it lists the items (materials, potions and
  recipes too), every quest with a known start and the way to its giver, and every talent and trainer ability of the
  nine classes. `/grim database` opens it.
- **Per hour.** A small pill with your experience per hour this session. A click turns it to gold per hour and back,
  a right-click begins the count again, and its tooltip has both, with the time to your next level. Options or
  `/grim hour` turns it off; it starts off in Light mode.
- **Damage tab: Report.** Report posts the list you are looking at to chat: say, your party or raid, your guild, or a
  whisper to your target. Click Report and pick where, or type `/grim report`. The game allows it once the fight is
  over.
- **Auction house: Full scan.** It gave up after one minute and kept the old prices. It waits up to five minutes for
  the game's list now, shows the wait, and reads the list whenever it arrives.
- **Raids, classes and items.** The fights of the last three bosses of the Barrow Deeps and of Umbrinoth, its hidden
  ninth, Blizzard's changes to December 18, the Mage tuning of December 22, and 355 raid drops by boss.

## 1.0.16

Tarnished Undermine Reals are counted now, a ring marks your cursor, the Shopping tab of the auction house has the
game's filters, and the raids follow Blizzard's changes to December 16.

- **Tarnished Undermine Real.** 1.0.15 counted none of them: it looked for the Real as an item, and in Forever it is
  a currency. A Real in a boss's loot is now recognised, the day's list fills in, and `/grim real` shows what you hold,
  of 165 at most. The reminder starts from the bosses in Method.gg's guide, with the four of the Shaper's Terrace that
  give Reals since December 15, and still learns from your own loot.
- **Cursor ring.** A thin ring around the mouse cursor, always the same, so you find it at a glance. It hides only
  while the game hides the cursor. Options or `/grim cursor` turns it off; it starts off in Light mode.
- **Shopping.** The game's categories on the left, a level range, a Filter menu for what you can use and for rarity,
  and a click on Name or Price to sort. A category can be searched without typing a name, and a Shift-click on an
  item searches for it.
- **Damage tab.** With more than 16 fights kept, the fight menu drew its lines on top of each other. It lists the ten
  newest now, and the older ones under Earlier fights.
- **The raids and classes.** Every boss of Hyjal Summit, the Barrow Deeps and Onyxia's Lair with Blizzard's changes to
  December 16, the reworked loot with its new item levels, 295 drops by boss, and the class tuning of December 15.
  Iron Will is a talent of 3 points.

## 1.0.15

The raids four days in: every boss with how it is killed, the builds the best players run, a reminder for your
Tarnished Undermine Real, and fixes to the Damage tab and the Sell tab.

- **Raid bosses.** The 18 bosses of Hyjal Summit and the Barrow Deeps that players have killed: what each ability
  does, how the boss is killed, tricks, and Blizzard's changes with the day. Hyjal Summit is listed by wing. Targeting
  a raid boss opens its page. 241 drops have a boss (136 before).
- **Most played builds.** For every spec, the talent build most played by its 100 best players on Warcraft Logs'
  raid rankings of December 9 to 13, and where the spec stands on them.
- **Tarnished Undermine Real.** When a dungeon boss that still holds yours dies, a line and a card remind you until
  it is in your bags. The Dungeons page and `/grim real` show the bosses you have looted today. (Added December 14.)
- **Damage and Sell tabs.** Click a line of the Damage tab for that fighter's abilities, as in the game's own meter;
  right-click goes back. "Current" is the fight being fought, then the last one. The Sell tab offers what is in your
  reagent bag, and selling junk at a vendor reaches it too.
- **Items.** 236 more of Forever's items, 10,795 in all. The item search lists the ones whose source nobody knows
  yet, such as Taldramir, the Whispering Wood. (Updated December 14.)

## 1.0.14

Every item of the game as the game has it on December 10, the first raids' loot by boss, and a Damage tab that lists
your fights.

- **Forever's own items.** 2,808 pieces of gear Classic never had: the new dungeons' drops, quest rewards, crafted,
  sold, reputation and PvP gear, and the first raids' epics. 92 are read from the game itself because no database
  lists them yet, the raid versions of Tier 1's gloves, boots, legs and shoulders among them.
- **Live numbers.** 1,532 of the items Forever keeps from Classic have other stats, damage, item level or quality in
  the game: Grimoire shows the game's.
- **Raids.** Hyjal Summit's thirteen encounters and the Barrow Deeps' eight bosses as the game lists them, each with
  the loot players have reported from it so far (136 drops on December 10), and the Tier 1 tokens with their classes.
  Nobody has drop chances yet.
- **Dungeons.** New dungeons' bosses list what they drop of the new items; no open table has the chances.
- **Damage tab.** The fight menu lists every fight the game has kept since the last reset, after Current and Overall.
  Text no larger than 15, a gap between the bars and a shade that gives them depth.

## 1.0.13

Three things asked from the game after 1.0.12: the auction tabs spaced like the game's own, dropdowns for the Damage
tab's choices, and its text made easy to read.

- **Auction tabs.** Grimoire's three tabs overlapped each other and the tab before them. They now stand 3 apart, as
  the game sets its own, after the last tab under the window, another add-on's included.
- **Damage tab: dropdowns.** "Damage Done" and "Current" in its top line each open the game's own menu to pick from,
  and Reset stands at the right. A right-click on the tab still offers the same.
- **Damage tab: text.** Everything is written in your chat window's font, at the size you picked for the chat, white
  and outlined, on flat bars in a darker class colour: white reads on every class, the priest's and the rogue's too.

## 1.0.12

Two faults of 1.0.11 reported from the game, the Selling page stuck on "Looking it up" and the Damage tab's top line
that took no click, and a third found while fixing them: an auction page built late could sit under Grimoire's panel.

- **Selling: "Looking it up" for ever.** Grimoire asked the auction house about everything with the question the game
  keeps for weapons and armour: cloth, potions and the rest got no answer. Each thing is now asked about the way the
  game's own selling page asks, and the price filled in is the lowest one listed.
- **Gear.** Every item level of a weapon or a piece of armour is listed, and the price comes from its own level, as in
  the game's page.
- **Damage tab.** The words of its top line take their clicks: the meter stands over the chat window, not under it.
  A right-click on the tab offers the same choices.
- **Shopping and Cancelling.** The game lifts its auction window over your bags and back at every click; a page built
  after that could come up blank. Each page now takes its place from the window as it stands.
- **No waiting for nothing.** A question the auction house leaves unanswered, a post or a purchase it refuses: the
  page says so.

## 1.0.11

The auction pages redone in the game's own look, the selling price set to the lowest one listed, and a damage meter in a
tab of the chat window. The pages and the meter are new code, run against a stand-in for the game before release:
Options turns either off, and Grimoire's Discord takes what misbehaves.

- **Auction pages in the game's look.** Real tabs after the game's own, with its buttons, boxes, lists and coins. The
  game's tabs take a click from any page, and nothing of the game's own pages shows through Grimoire's any more.
- **Selling price: the lowest one listed, exactly.** No copper under it. An item's price is no longer divided by the
  number of identical auctions on its line.
- **Right-click to sell.** A right-click on something in your bags picks it on the Selling page. A click on a listed
  price takes that price. The window opens again on the page you closed it on.
- **Damage meter in the chat window.** A tab after the chat's own: damage, healing, damage taken, interrupts and
  dispels, this fight or all of them, from the game's own meter. Any chat tab brings the chat back.

## 1.0.10

Blizzard's class tuning of December 4, no more "blocked" message, GearScore in tooltips and three tabs at the auction
house. The auction pages and GearScore are new code, run against a stand-in for the game before release: Options turns
either off, and Grimoire's Discord takes what misbehaves.

- **Fixed: "Grimoire has been blocked".** The timer for Sayge's fortune read your buffs during fights, which the game
  forbids. It reads them out of combat only now.
- **GearScore.** One line in tooltips, GearScore and item level, on players and on anything you can wear. With another
  GearScore add-on loaded, player tooltips are left to it.
- **Auction house: Shopping, Selling, Cancelling.** Search by name and buy at the game's price, sell as before, and see
  which of your auctions were undercut, to cancel them a click each. Beside Auctionator, one button holds the three.
- **Class tuning of December 4** on every talent and spell page and in the builds: Marksmanship brings its pet back,
  Combat with daggers takes a third point of Aggression, Elemental leveling takes Call of Thunder at 30.
- **Routes** worked out again on QuestieDB's corrections of December 4 and 5, which give 17 quests another faction.

## 1.0.9

Blizzard's hotfixes of November 19 to December 3, the Druid's new Balance tree, raid builds held against the open
simulator, QuestieDB 1.1.10 and the leveling routes worked out again.

- **Hotfixes to December 3** on the spell, talent and quest pages and in the guides (/grim guides): 15 health per point
  of Stamina above 20, five dungeon resets an hour, Alterac Valley's new rewards.
- **Balance Druid:** three builds redone for the tree Blizzard rebuilt on November 25.
- **Raid builds:** compared with the open simulator's presets (wowsims); seven now follow its default.
- **QuestieDB 1.1.10:** 128 more of Forever's own quests, and the ways into four more new dungeons.
- **Routes:** all 56 worked out again on it. A median route takes 81.5 hours (85.6), and they grind 203 levels (288).

## 1.0.8

Maps on the site with the arrow to any point of them in game, Blizzard's hotfixes of November 16 and 17, and the leveling
routes worked out again.

- **/grim go.** Click a point on any map of wowgrimoire.app, then "Copy for the add-on", and paste the line in chat: the
  arrow leads you there. `/grim go off` goes back to your route.
- **Hotfixes of November 16 and 17** on the spell, talent and quest pages and in the guides (/grim guides).
- **QuestieDB 1.1.3:** 67 more of Forever's own quests.
- **Routes:** all 56 worked out again on it. A median route takes 85.6 hours (86.5).

## 1.0.7

Leveling routes that cross to the other continent rather than grind, the cost of training as Blizzard states it, zone
levels worked out from each zone's quests and creatures, the site's heaviest pages at about half their weight, and a
title of its own for every page.

- **Routes that stay across the sea.** Rather than kill its way through more than a third of a level, a leveling route
  now crosses to the other continent when its zones together hold a level of quests or more, and stays there while
  they last. 53 of the 56 routes changed. Together they grind 293.4 levels where they ground 479.7, in 848 grind steps
  (955), 324 of them longer than a third of a level (613). A median route grinds 5.15 levels (8.66) and takes 86.5
  hours (88.7), with 76 visits (62) and 15.5 changes of continent (12). No route takes longer than in 1.0.6 and none
  grinds more. Three routes keep their 1.0.6 steps (Human Warrior, Human Hunter, Orc Mage): every other way worked
  out for them is slower or grinds longer in a row.
- **The Orc and Troll Shaman's 30s.** Hillsbrad at 30, Arathi at 31, Stranglethorn at 32: levels 30 to 33 were 3.1
  levels of grinding and are 0.3.
- **Shen'dralas.** 28 routes go into Shen'dralas at 38 to 44. The way in is the Gelkis's quests in Desolace, which the
  routes now take; the step reads "Kill Magram Clan Centaur (about 50) until your reputation with Gelkis Clan Centaur is
  Friendly". Each route's note says whether it goes in.
- **Route pages.** A level belongs to one page of a route: "10 to 20", then "21 to 29".
- **Add-on.** The add-on carries the same routes. Its code did not change, apart from the version it names.
- **Training costs.** Training every class ability from 1 to 60 costs between 206 and 207 gold, the same for every
  class; a Warlock pays less than that at the trainer, by what the demons' Grimoires are expected to cost (Blizzard's
  development notes of November 2). The site's Trainer abilities page gave Classic's price for each rank, which adds
  up to 131 gold for a Warlock and 220 for a Priest: it now gives Blizzard's total and no price per rank, because no
  open data has Forever's. "Getting started" and the Warlock guide (/grim guides) say where the number comes from. At
  a trainer, the add-on still adds up the trainer's own prices.
- **Zone levels.** On the site's zone ladder a zone runs from where its quests and its ordinary creatures begin to
  where they end, instead of the levels of most of its quests. Felwood is 49 to 55 (was 54 to 55: 61 of its 84 quests
  are level 55, and its creatures start at 47), Silithus 55 to 60 (was 59 to 60), Darkshore 11 to 20 (was 1 to 20, for
  two quests of level 1), Tanaris 41 to 49 (was 45 to 60), Azshara 46 to 55 (was 52 to 60), Hillsbrad Foothills 21 to
  31 (was 24 to 37) and Searing Gorge 44 to 49 (was 48 to 52). 26 zones changed, and Riverglades (35 to 45) and
  Shen'dralas (40 to 43) are on the ladder, which has 43 zones.
- **Lighter pages.** With the same words, links and pictures, the Professions 1 to 300 guide weighs 0.96 MB (was
  1.88), Naxxramas' zone page 0.92 MB (was 1.54), Dire Maul 0.84 MB (was 1.53) and Item sets 0.95 MB (was 1.31). Item
  sets and every item page are kept once built (both were built again on every visit), and the sets' class and level
  filters work in the browser. A page's title and the sentence under it no longer fade in: they are painted with the
  page, and Lighthouse on a phone puts a class guide's largest paint at 1.2 s, where it was 3.5 s.
- **A title of its own.** No two of the site's 20,491 pages share a title or a description. The 1,978 quests, 509
  items and 138 creatures that share a name say which one they are ("Call of Water (quest 1530)", "Legionnaire's Band
  (item level 63)"), an instance's zone page is titled by what it lists and leaves the plain name to its dungeon
  page, and a class's or a profession's quest is "a level 23 Shaman quest", where it was "a quest in Shaman".
- **Fished items.** An item fished in a lake, on a shore or in another part of a zone names the water and the zone
  around it (Crystal Lake, Elwynn Forest): 123 item pages said "Fishing in Unknown". The tooltips of the 72 items
  whose best source is fishing say "Fished in" and the water; three of them named an unrelated object (Raw Rockscale
  Cod: "Drops from Small Thorium Vein"). The 266 names are those of the VMaNGOS database.
- **Every page read before a release.** A crawl of the built site reads every address of the sitemap and every link
  between them, 29,346 pages: each page answers, has one heading, its own title, description and address, shows no
  value that was never filled in and no empty table, and links to no page that is missing. It found the fished items
  above and two dead links, from Husk of Naraxis to Deadwind Pass and from Demonfork to Blackrock Spire: a zone
  without a page is plain text now.

## 1.0.6

Forever as Blizzard's hotfixes of November 13 left it (game build 1.60.1.70938): every build checked and compared with
the guides, Forever's own quests and zones on the routes (from QuestieDB, GPLv3, the database behind Questie, traces of
November 13), the new dungeons' bosses, respec paths and four new guides.

- **Every build checked.** All 84 builds were checked on November 14 against the live trees, the tooltips and Blizzard's
  hotfixes, and every leveling, raid, tank and healing build was compared with the Icy Veins guide and Wowhead's or
  Mobalytics'. A build's card shows who it is for, the day and game build it was checked on, the guides to compare it
  with, and "two guides agree" on the 22 builds where they do.
- **24 builds reordered.**
  - Warrior: Arms leveling takes Deflection at 13, Improved Overpower at 15, Spearing Strike at 25 and Sweeping Strikes
    at 30, without Improved Heroic Strike, and its bar has Spearing Strike on key 0. Protection leveling takes
    Anticipation from 27 instead of Improved Sunder Armor and Improved Shield Wall. Fury raid takes Improved Overpower
    instead of Improved Charge; the Protection tank Deflection instead of Improved Sunder Armor.
  - Paladin: Retribution leveling opens with Deflection and takes Pursuit of Justice at 20. Protection leveling starts
    with Benediction and Pursuit of Justice, then Holy Shield at 42 and Shieldsworn at 52.
  - Hunter: Beast Mastery leveling takes Deadly Aspects at 10 and Pathfinding at 20. Marksmanship takes Mortal Shots
    (leveling at 28, raid at 43) instead of Surefooted.
  - Rogue: Combat leveling takes Riposte at 20, and Cold Blood instead of Vigor.
  - Priest: Shadow leveling takes Mental Strength 5/5 instead of Shadow Reach. Shadow raid takes Improved Shadow Word:
    Pain at 19, Improved Mind Blast 4/5 and Dark Inspiration 5/5.
  - Shaman: Enhancement leveling reaches Rage of the Farseer at 40; Elemental leveling takes Concussion first.
  - Mage: Arcane leveling starts with Wand Specialization. The Frost and Fire raid builds take Arcane Subtlety, Fire
    raid takes Incineration at 23, and Arcane raid takes Ignite and Pyroblast instead of Arcane Geometry and Magic
    Absorption.
  - Warlock: Affliction leveling takes Pandemic at 22 and Malevolence at 27, without Amplify Curse or Curse of
    Exhaustion. Affliction raid takes Improved Shadow Bolt, Destruction raid Aftermath 5/5, Demonology raid Improved
    Sayaad.
  - Druid: Feral leveling takes Nature's Majesty instead of Shredding Attacks; the bear takes Natural Instinct and
    Genesis instead of Furor.
- **Respecs.** Discipline leveling respecs into Shadow leveling at 40, and 21 leveling builds into their raid or tank
  build at 60. The build card says so, and the level-up note at that level gives the respec and its price beside the
  build's next point, which you can still learn. After a reset at your class trainer, Grimoire follows the new build;
  with Secondary Talents, the build each set holds.
- **Hotfixes of November 9 to 13** in the tooltips and guides: Judgement, Frost Nova, Wild Growth, Windfury Totem,
  Volley, Rend and Tear, what works in Shadowform, Flametongue Totem, Siphon Life, Berserker Rage and The Quick and the
  Dead; and a dungeon kill trivial to anyone in the group gives no one experience.
- **Forever's quests on the routes.** The leveling routes take 488 of Forever's own quests, 141 to 239 on each route,
  and auto-accept and turn-in take them like any other route quest.
- **Steps in Forever's zones.** Every route has steps in Riverglades (at 41 to 45) and Mount Hyjal (at 55 to 59), and
  the ten Skyborne routes start on Zephras Isle (1 to 12). There the steps follow QuestieDB's traced places on each
  zone's own map; distances and times are estimates, because no open data gives the size of those maps; and quests
  QuestieDB does not place completely are not on the routes. Shen'dralas has no steps: its way in follows Desolace's
  centaur reputation quests, which the routes leave out.
- **Routes that read better.** A trip through several zones is one step: "Go to Badlands, through Hillsbrad Foothills,
  Arathi Highlands, ...". A grind step says how much of the level is left, and 499 of the 955 offer a dungeon whose
  quests give part of that level. Medians of the 56 routes: 64 "Go to" steps (was 97.5, with every zone crossed as its
  own step), 12 continent changes (was 16), 7 visits that hand in fewer than three quests (was 23), 17 grind steps (was
  19.5) and 88.7 hours (was 101.1). Rather than kill its way through most of a level, a route now crosses the sea to
  the quests of that level: fewer levels of grinding (a median of 8.7, in 17 grind steps), more boats and zeppelins
  (a median of 8 a route) and fewer hours.
- **The new dungeons and raids.** The Dungeons page names 62 bosses of the nine new dungeons, Barrow Deeps and Hyjal
  Summit, where Blizzard names them or two guide sites agree, and says who names each and how many of a raid's bosses
  are named (Hyjal Summit: 13 bosses, 12 named). It says where each new dungeon's
  entrance is, and lists 45 quests for five of them; "Before you go" names the ones to pick up first.
- **Four new guides:** Hunter pets, Professions 1 to 300, Fishing by skill, and Sayge and the Darkmoon Faire (/grim
  guides).
- **Discord.** Options has Grimoire's Discord invite as a link to copy, beside the source's.
- **CurseForge.** Both .toc files name the add-on's CurseForge project, so the CurseForge app recognizes a copy put in
  the AddOns folder by hand.
- **New dungeons guide.** It says where each Ruins of Lordaeron quest starts (the Undercity, Brill, or an item) and
  that the Horde's Titan Relic from Whelgar's Excavation goes to Muln Earthfury in Mulgore.
- **On the site.** Quest pages name the place of the 400 quests that said "Unknown", the first quests of every race
  among them, and a new dungeon's quests and creatures lead to its page. Search finds the 84 builds by name ("frost
  mage", "arms warrior leveling") and a name with a misspelt word ("thunderfurry"). Each class guide ends with what
  Blizzard's hotfixes changed for the class since launch, and a class's guide, builds, calculator, trainer list and
  leveling routes link to each other. The front page says what Grimoire holds in one sentence, and a link to a day's
  hotfixes shows that day's own card.

## 1.0.5

Forever as Blizzard's hotfixes of November 10 left it, with the talent trees read from the game itself.

- **Vendor and auction prices together.** An item's tooltip shows what a vendor pays next to its auction price again.
  1.0.4 left the vendor price out wherever the game knew it but did not print it, which is almost everywhere away from
  a vendor.
- **Talents from the game.** The trees now come from the game's own files and the server's hotfixes
  (talentsforever.com's data of November 10) instead of Grimoire's own reading of the hotfix cache and Blizzard's notes.
  The talents the notes did not place stand where the game puts them: Reckless Swings, Improved Whirlwind and Flurry in
  Fury, Weapon Expertise, Aggression and Flash of Steel in Combat, Subtlety's first row and Improved Lightning Shield.
  Raging Blows is gone since November 3, the Improved Serpent Sting Grimoire showed is not in the game's tree (Improved
  Stings does its work), and the prerequisites are the game's: Nature's Splendor needs two points in Nature's Majesty,
  Boundless Light needs Holy Shock, and Mutilate, Weapon Expertise, Adrenaline Rush, Quick Getaway and Death Mark need
  Venom, Precision, Blade Flurry, Dirty Tricks and Preparation.
- **Your builds and links keep their talents.** The builds you made keep their talents, and a wowgrimoire.app link, or
  a "Copy link" from an earlier Grimoire, opens on the same talents on today's trees. A point in a talent that left the
  trees, or whose new prerequisite the build lacks, comes back to you. Links now say which trees they were made on.
- **Hotfixes of November 10:** a Hunter's pet has 115% health (the 150% was a mistake), Arcane Shot and Summon Hawk cost
  11% of base mana and the hawk hits about 80% harder. Shaman weapon imbues and totems work together, so Windfury
  Weapon and Windfury Totem both proc; Stormstrike deals 100% weapon damage every 8 seconds, Maelstrom Weapon gives 20%
  a stack and Mental Dexterity up to 100%. Warlock demons have about 15% more health, the Imp's Firebolt ranks 1 to 4
  hit harder, Soul Siphon counts only Corruption, Siphon Life and Bane of Agony, Wrack is reworked and Bane of Havoc
  triggers the global cooldown. Nature's Swiftness also makes Wild Growth instant, and Sweeping Strikes keeps its
  charges when no second target is hit.
- **Recommended builds:** the Warrior builds take Impale or Improved Bloodrage where Raging Blows was, Enhancement uses
  Windfury Weapon with Windfury Totem (its leveling bar too), Balance takes Nature's Majesty before Nature's Splendor,
  and the Warlock, Rogue, Paladin and Hunter notes follow the new numbers.
- **Abilities:** Death Mark has four ranks, Mutilate three (at 40, 50 and 60), Holy Shield a fourth and Ferocious Bite a
  sixth.
- **Dungeons, quests and guides:** the nine new dungeons show as open; "Camping 101: Herbalism" is handed in at
  Shen'dar Village; and the class, Leveling, Professions, New dungeons and other guides cover what changed since launch
  (since November 10 most quests from level 48 also reward gold).

## 1.0.4

- **Vendor price on every item.** An item's tooltip shows what a vendor pays wherever the game itself does not print
  its sell price.
- **Auction prices as you browse.** Besides the Full scan and the selling tab, every price the game's own Buy tab shows
  you, and every item you search there, now goes into the tooltips.

## 1.0.3

- **Sayge's fortune timer.** Sayge gives the Darkmoon Faire's two-hour buff again only after four hours played on the same
  character, and time offline or on another character does not count. Grimoire now counts it: when you get a fortune, a
  small timer shows the play time left, a chat note and the alarm clock's ring say when Sayge will read your fortune
  again, and the timer's tooltip lists your other characters' counts, so you know which alt can get one now. The count
  is kept against the character's played time, so a logout, a reload or a crash does not lose it. Drag the timer
  anywhere; right-click hides it until your next fortune. `/grim sayge` prints every count, and the timer has its own
  switch in Options.
- **Selling tab at the auction house.** A Grimoire tab beside Buy, Sell and Auctions: everything in your bags the auction
  house takes, by kind; pick one and it shows what it sells for now, fills in a price a copper under the cheapest
  auction that is not yours, and posts it with the quantity and duration you choose. Like the game's own window, each
  post is one click of yours; nothing buys, bids or cancels.
- **Auction prices.** The tab's Full scan reads every auction at once (the game allows one every 15 minutes) and keeps
  each item's lowest price for your realm and faction; each item you look up keeps its price fresh.
- **Shorter tooltips.** An item's tooltip now adds three lines at most: what a vendor pays, its auction price and its
  drop rate with the creature it drops from. A creature's tooltip lists its three likeliest drops.

## 1.0.2

Blizzard's WoW: Forever hotfixes of November 5, 6 and 9.

- **Dungeons:** every kill in a dungeon pays 50% more experience (November 9). The leveling guide's dungeon note and the
  Leveling and New dungeons guides say so, with the dungeon fixes: Alcaz Prison's Zarla Ober and the Shaper's Terrace
  bosses drop loot, the Drowned City hits as hard as intended, and the Deathless Marrow encounter is softer.
- **Abilities and talents:** Swiftmend's wording is corrected; Incinerate is Destruction only; the Voidwalker has about 40
  more health; Soul Siphon no longer counts Wrack itself; Arcane Concentration splits its chance across Arcane Missiles'
  bolts; Reckless Swings also activates Gore Drinker. Bear Form's and Ravage's tooltips say that Blizzard found their
  numbers wrong.
- **Racials:** Plainsrunning stops in battlegrounds while you carry a flag; Cultivation's cooldown starts when its cast
  completes.
- **Quests:** "Unending Torment" opens at level 15 for the Horde, and "Find Bingles" is filed under Loch Modan.
- **Professions:** the Tanning Rack needs 125 Leatherworking (was 140).

## 1.0.0

Grimoire for the launch of World of Warcraft: Forever on November 4, 2026, with the game as Blizzard's development notes
of November 2 left it.

- **Leveling guide:** your own route to 60 for your race and class (the Skyborne too), class quests included, in a slim
  window with an arrow, the distance, the walking time and the experience each quest gives. Steps tick themselves, and
  the route's quests are taken and handed in for you (hold Shift to do it yourself).
  - **Your pace:** after a few minutes of play the window shows the experience you gain an hour and the time to your
    next level at that rate, from the last 25 minutes you played (breaks and time away don't count).
  - **Notes** about Forever along the way (the boosters, your first Legacy point, riding, the new zones), and
    **optional dungeons** to run once, each with the quests to take first. Skip them, or turn them off in Options.
- **On your world map:** your next places, and a quest mark at every giver with a quest you can take now.
- **Talents:** 84 Grimoire builds on Forever's trees, a leveling, a PvE and a PvP build for every spec, point by point
  from 10 to 60. Follow one and every level-up tells you where the point goes; **Learn next point** spends it for you.
  Make your own from your talents, a wowgrimoire.app link or the planner.
- **Action bars:** each Grimoire build has a bar to go with it, the rotation on 1 to 6, cooldowns on 7 to 0 and
  utility on - and =. **Set up my bars** shows it first, places what you know on the bar your keys press (your stance
  or form bar where you have one), and Undo puts your bar back as it was. When you learn a higher rank of the spell you
  use, it takes the old rank's place on your bars by itself.
- **Trainer:** at your class trainer, the spells your build uses are marked, with what they cost together.
- **Gear:** upgrade scores in every item tooltip, read from the game's own tooltip so they use Forever's real numbers;
  the quest reward to take; your best upgrade for each slot and where it drops.
- **Dungeons and raids:** a map of each one, drawn by Grimoire, with every boss's portrait where it stands: hover one for
  its abilities and loot (your upgrades marked), click it for the rest. Floors and wings get their own map. **Before you
  go** lists the quests to pick up first, ticked from your quest log; click one and the arrow points at its giver.
- **Rare alerts**, and the **kill bar**: a fine line on your target's health that turns gold when your DoTs will
  finish it (the idea comes from Does It Die by JoeGG; Grimoire's code is its own).
- **Raid check** and **Legacy**: your group's buffs, the challenges across your account and a perk planner.
- **Guides:** every Grimoire guide, readable in game.
- **Light or Complete:** just the essentials, or everything. In Options, or `/grim light` and `/grim complete`.

Credits for the game data are in `NOTICE.md`.
