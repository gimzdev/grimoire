// What Blizzard has changed that the talentsforever.com export does not carry, and what its hotfix list since launch changes in
// the rest of Grimoire's data. The export of 5 December 2026 (client build 1.60.1.70755 with the server's hotfixes, up to
// the class tuning of 4 December for the Druid, Hunter, Paladin, Priest, Rogue and Shaman) already has the class changes a
// tooltip shows. This adds:
//
//   - from Blizzard's "WoW: Forever Hotfixes" list (news.blizzard.com/en-us/article/24315281, the entries of 5 November
//     to 4 December; after 17 November it has 19, 20, 23 and 25 November, 1, 3 and 4 December): the rules no tooltip shows (Incinerate for Destruction only, Nature's Swiftness on Wild Growth, the pets'
//     health, Bane of Havoc on the global cooldown, ranged Judgement, Frost Nova and Blizzard, Wild Growth on the move and the
//     rest), a quest's turn-in, quests' facts, a creature's level, an item and the leveling guide's note on dungeons;
//   - one fact read from the client of 13 November by foreverchanges.pro, which Blizzard has not posted (Wild Growth's ranks
//     share one cooldown), labelled as client data;
//   - from Blizzard's beta development notes, three facts no tooltip carries: how Attack Power adds to two poisons, Eureka! in
//     stealth and the player level Cultivation needs;
//   - from Blizzard's "Class Tuning Incoming - December 4, 7" post (us.forums.blizzard.com/en/wow/t/2438971), what the export's
//     texts do not show: the bear's threat multipliers, the poisons' damage and Death Mark's cap. Client build 1.60.1.71309
//     of 5 December has the tuning in its files (wowsims/forever read them, and measured the Rogue's and the bear's in game
//     that day); Blizzard's hotfix list confirms the Hunter's part on 4 December.
//
// build.mjs calls it before writing; scripts/data/live.mjs and scripts/data/classes.mjs do the same to a finished data/.
// Only what Blizzard states is taken over. Fixes that change nothing Grimoire shows (a respawn, a loot bug, the Cooldown
// Manager) are left out. Every edit looks for what it replaces first, so a second run changes nothing.

export const LIVE = { name: 'Blizzard’s WoW: Forever hotfixes', url: 'https://news.blizzard.com/en-us/article/24315281', date: '2026-12-22' };
/** The live client build the data is checked against: 1.60.1.71542 of 18 December (Blizzard posted no notes for the
 * build; foreverchanges.pro and Blizzard's own interface files carry its number, and the interface files changed
 * nothing but the language settings). wowsims/forever reads its item tables with the hotfixes to 20 December: the
 * items' numbers are that build's. The class data is talentsforever.com's export of 5 December (1.60.1.71309), and the
 * lines below add what Blizzard's list says since, to the fixes of 17 and 18 December, and the Mage tuning Blizzard
 * announced on 21 December for the weekly maintenance of the 22nd. It replaced 1.60.1.71427 (14 December, the day
 * Blizzard reworked the raids' loot). */
export const LIVE_BUILD = '1.60.1.71542';

// The class data writes Blizzard's with a straight apostrophe, the site's notes (quests, the guide) with a curly one.
const HF = (day, month = 'November') => `Blizzard's hotfixes of ${day} ${month}`;
const HF_NOTE = (day, month = 'November') => `Blizzard’s hotfixes of ${day} ${month}`;
const DEC = 'December';
// The Mage tuning of 22 December: announced the day before, applied "with scheduled weekly maintenance in each region".
const MAGE22 = 'the weekly maintenance of 22 December (the 23rd in Europe)';
const NOTES = (date) => `Blizzard's development notes of ${date}`;
/** The "Class Tuning Incoming - December 4, 7" post: live in the game's data since build 1.60.1.71309. */
const TUNING = "Blizzard's class tuning of 4 December";

/** Wordings the list corrects: [class, ability, old piece, new piece]. */
export const SPELL_TEXT = [
  // 6 November: "Fixed the tooltip for Swiftmend to no longer incorrectly mention consuming the effect." (the export has it)
  ['druid', 'Swiftmend', 'the full duration of the periodic effect of the consumed spell.', 'the full duration of the periodic effect.'],
];

/** A line for every rank of an ability: [class, ability, line]. */
export const SPELL_LINES = [
  ['warlock', 'Incinerate', `Destruction only: ${HF(9)} closed it to the other specializations.`],
  ['warlock', 'Summon Imp', `Since ${HF(10)}, the Imp has about 15% more base health, and the first four ranks of its Firebolt deal more base damage.`],
  ['warlock', 'Summon Voidwalker', `Since ${HF(6)}, the Voidwalker has about 40 more base health at every level, and since those of 10 November about 15% more again.`],
  ['warlock', 'Summon Succubus', `Since ${HF(10)}, the Succubus has about 15% more base health.`],
  ['warlock', 'Summon Incubus', `Since ${HF(10)}, the Incubus has about 15% more base health.`],
  ['warlock', 'Bane of Havoc', `Since ${HF(10)}, it triggers the global cooldown.`],
  ['druid', "Nature's Swiftness", `Since ${HF(10)}, it also makes Wild Growth instant.`],
  ['hunter', 'Tame Beast', `Since ${HF(10)}, a pet has 115% of its normal health; it had 150% by mistake.`],
  ['hunter', 'Summon Hawk', `Since ${HF(10)}, the hawks deal about 80% more melee damage.`],
  ['shaman', 'Windfury Totem', `Since ${HF(10)}, it works together with a Shaman's weapon imbue.`],
  ['shaman', 'Flametongue Totem', `Since ${HF(10)}, it works together with a Shaman's weapon imbue.`],
  // The client's tooltips still say the imbue turns the matching totem off for you; the hotfix changed that.
  ['shaman', 'Windfury Weapon', `Since ${HF(10)}, a Windfury Totem works for you as well: your attacks get a chance at both.`],
  ['shaman', 'Flametongue Weapon', `Since ${HF(10)}, a Flametongue Totem works for you as well.`],
  ['warrior', 'Sweeping Strikes', `Since ${HF(10)}, a swing that hits no second target keeps its charge.`],
  // 9 November
  ['priest', 'Shadowform', `Since ${HF(9)}, casting Fear Ward no longer ends it.`],
  ['hunter', 'Tame Beast', `Since ${HF(9)}, Vulgara the Insatiable and the Shrieklings of Zephras belong to the right pet families.`],
  // 11 November
  ['paladin', 'Judgement', `Since ${HF(11)}, it is a ranged attack: it uses your ranged hit chance and no longer triggers melee procs. Since those of 13 November, Judgement of Command is a melee attack again and triggers on-hit effects; the other Judgements stay ranged.`],
  ['paladin', 'Seal of Command', `Since ${HF(13)}, its Judgement is a melee attack again: it uses your melee hit chance and triggers on-hit effects.`],
  ['hunter', 'Volley', `Since ${HF(11)}, it no longer triggers procs and stops when you move.`],
  ['priest', 'Confounding Flash', `Since ${HF(11)}, it can be used in Shadowform.`],
  ['shaman', 'Flametongue Totem', `Rank 2 works since ${HF(11)}.`],
  // 13 November
  ['mage', 'Frost Nova', `Since ${HF(13)}, Blizzard's damage and damage from procs break the freeze too.`],
  ['druid', 'Wild Growth', `Since ${HF(13)}, it cannot be cast while moving, and it gains 6.6% of your healing power (was 3.3%).`],
  ['druid', 'Wild Growth', 'Client data (build 1.60.1.70938, read by foreverchanges.pro on 13 November, not in Blizzard’s notes): its three ranks share one cooldown.'],
  ['shaman', 'Windfury Totem', `Since ${HF(13)}, it triggers from every melee ability: the main-hand strike of an ability can trigger it, the off-hand strike (Whirlwind, Mutilate) cannot.`],
  ['warlock', 'Siphon Life', `Since ${HF(13)}, rank 1 can no longer be cast while silenced.`],
  ['warrior', 'Berserker Rage', `Since ${HF(13)}, it also removes Sap.`],
  ['priest', 'Divine Spirit', `Since ${HF(13)}, the Legacy perk The Quick and the Dead lowers its mana cost as it should.`],
  // 16 November
  ['druid', 'Wild Growth', `Since ${HF(16)}, each of its ranks goes on cooldown as it should.`],
  [
    'priest',
    'Vampiric Embrace',
    "Blizzard's hotfix notes of 16 November, for the weekly maintenance of 17 November (18 in Europe): party members are healed for 10% of your Shadow damage (was 20%), and you receive twice as much from it, so a Priest alone loses nothing. On 18 November the client's own files still read 20% (wowforevertalents.com).",
  ],
  ['rogue', 'Shank', `Since ${HF(16)}, using it on a target without your combo points no longer removes the combo points you have on other targets.`],
  [
    'shaman',
    'Windfury Totem',
    `Since ${HF(16)}, its extra attacks no longer ignore armor, have an internal cooldown and generate Rage; Mutilate and Execute get no second try at it, and Shield Slam, Shield Bash and a Holy Strike empowered by Shieldworn cannot trigger it.`,
  ],
  ['warrior', 'Cleave', `Since ${HF(16)}, it activates Unbridled Wrath and Reckless Swings and no longer uses up Flurry.`],
  ['warrior', 'Heroic Strike', `Since ${HF(16)}, it activates Unbridled Wrath and Reckless Swings and no longer uses up Flurry.`],
  ['rogue', 'Deadly Poison', `Since ${NOTES('2 November')}, Attack Power adds twice as much to it (0.009 per point, was 0.0045).`],
  ['rogue', 'Instant Poison', `Since ${NOTES('2 November')}, Attack Power adds twice as much to it (0.01 per point, was 0.005).`],
  // 19 November to 3 December
  ['hunter', 'Summon Hawk', `Since ${HF(25)}, a hawk attacks the target it is summoned on even with your pet on Passive, goes for your current target when it has none, and leaves with Dismiss Pet or a right-click on its icon.`],
  ['paladin', 'Exorcism', `It can critically strike since ${HF(25)}.`],
  ['rogue', 'Shank', `Blade Flurry carries it to a second target since ${HF(20)}, and Preparation resets its cooldown since those of 3 December.`],
  ['rogue', 'Sap', `Since ${HF(1, DEC)} it no longer raises weapon skill: in Forever it does not break stealth.`],
  ['rogue', 'Blinding Powder', `Bound when picked up since ${HF(25)}, like every Rogue poison, while Blizzard fixes a bug: you cannot trade or mail it.`],
  ['mage', 'Frostfire Bolt', `Arcane Blast's stacks count once for it since ${HF(1, DEC)}; they counted twice.`],
  ['priest', 'Chastise', `Usable in Shadowform since ${HF(23)}.`],
  ['shaman', 'Windfury Totem', `Since ${HF(1, DEC)} its extra attack carries the attack power the tooltip promises.`],
  ['druid', 'Hurricane', `Its last hit lands since ${HF(25)}, and Genesis raises its damage.`],
  // 4 December: the Hunter hotfix, and the class tuning where the tooltip in the data does not show it
  ['hunter', 'Aimed Shot', `Since ${HF(4, DEC)} it shares a cooldown with Strider Kick: a kick keeps it unusable for 8 sec, and it keeps the kick unusable for 6 sec (the times as foreverchanges.pro read them from the game's data).`],
  ['hunter', 'Multi-Shot', `Since ${HF(4, DEC)} it shares a cooldown with Strider Kick: a kick keeps it unusable for 8 sec, and it keeps the kick unusable for 6 sec (the times as foreverchanges.pro read them from the game's data).`],
  ['hunter', 'Summon Hawk', `Since ${HF(4, DEC)} the hawks deal about 25% less damage: an earlier fix had raised pet damage by mistake.`],
  ['hunter', 'Summon Hawk', `${HF(8, DEC)} gave some of it back: the cut had gone too far.`],
  ['hunter', 'Mend Pet', `Since ${HF(8, DEC)} it heals 25% more: pets have a quarter more health.`],
  ['warlock', 'Health Funnel', `Since ${HF(8, DEC)} it heals 25% more: demons have a quarter more health.`],
  ['hunter', 'Arcane Shot', `${HF(4, DEC)} cut its damage by about 30% at every rank.`],
  ['hunter', 'Volley', `It has a 30 sec cooldown since ${HF(4, DEC)}.`],
  // 10 and 11 December
  ['hunter', 'Explosive Trap', `Since ${HF(10, DEC)} it always hits and sets off Entrapment, and several hunters can each have one on the same target.`],
  ['hunter', 'Frost Trap', `Since ${HF(10, DEC)} several hunters can each have one on the same target.`],
  ['mage', 'Ice Barrier', `Since ${HF(11, DEC)} ranks 1 and 2 absorb 20% more than printed here; the top rank is unchanged.`],
  ['mage', 'Mana Shield', `Since ${HF(11, DEC)} ranks 1 to 4 absorb 20% more than printed here; the top rank is unchanged.`],
  ['mage', 'Fire Ward', `Since ${HF(11, DEC)} ranks 1 to 3 absorb 30% more than printed here; the top rank is unchanged.`],
  ['mage', 'Frost Ward', `Since ${HF(11, DEC)} ranks 1 to 3 absorb 30% more than printed here; the top rank is unchanged.`],
  ['priest', 'Power Word: Shield', `Since ${HF(11, DEC)} ranks 1 to 6 absorb 30% more than printed here; the top rank is unchanged.`],
  ['warlock', 'Drain Life', `Since ${HF(11, DEC)} ranks 1 to 4 drain 20% more than printed here; the top rank is unchanged.`],
  // 15 December: the class tuning Blizzard had announced on the 11th. The numbers printed are the export's, from before.
  ['paladin', 'Holy Shock', `Since ${HF(15, DEC)} its base healing is doubled: the healing printed here is the number from before.`],
  ['paladin', 'Oath of Light', `Since ${HF(15, DEC)} it costs no mana and adds up to 600 to Holy Shock and 350 to Flash of Light at level 60 (345 and 175 before).`],
  ['paladin', "Light's Vigil", `Since ${HF(15, DEC)} it costs 20% less mana than printed here.`],
  ['priest', 'Penance', `Since ${HF(15, DEC)} its base healing is doubled: the healing printed here is the number from before.`],
  ['priest', 'Power Infusion', `Since ${HF(15, DEC)} it always applies to the Priest who casts it as well as to the target.`],
  ['priest', 'Power Word: Shield', `Since ${HF(15, DEC)} it gains from Power Infusion.`],
  ['shaman', 'Riptide', `Since ${HF(15, DEC)} its cooldown is 8 sec, each tick gains 20% of your spell power where it gained 10%, it ticks once as it lands, and it adds 50% to Chain Heal.`],
  ['shaman', 'Mana Tide Totem', `Since ${HF(15, DEC)} it restores 25% more mana than printed here.`],
  ['warrior', 'Spearing Strike', `Since ${HF(15, DEC)} it generates 15 Rage where it cost 15, its cooldown is 15 sec, and its extra damage also lands on a target under a Physical absorb such as Ice Barrier, Mana Shield or Power Word: Shield.`],
  ['warrior', 'Mortal Strike', `Since ${HF(15, DEC)} it deals 150% weapon damage, where it dealt 100%.`],
  // 22 December: "Mage Tuning Incoming", base damage only
  ['mage', 'Pyroblast', `Since ${MAGE22} its impact deals 11% more than the number printed here; its damage over time is unchanged.`],
  ['mage', 'Fire Blast', `Since ${MAGE22} it deals 9% more than the number printed here.`],
  ['mage', 'Fireball', `Since ${MAGE22} its impact deals 13% more than the number printed here; its damage over time is unchanged.`],
  ['mage', 'Scorch', `Since ${MAGE22} it deals 12% more than the number printed here.`],
  ['mage', 'Arcane Missiles', `Since ${MAGE22} it deals 13% more than the number printed here.`],
  ['mage', 'Arcane Blast', `Since ${MAGE22} it deals 14% more than the number printed here.`],
  ['mage', 'Arcane Wrath', `Since ${MAGE22} it deals 19% more than the number printed here.`],
  // 17 December
  ['mage', 'Arcane Wrath', `Since ${HF(17, DEC)} it gains from the Gnome racial Eureka! and from the talent Arcane Subtlety.`],
  ['mage', 'Counterspell', `Since ${HF(17, DEC)} it gains from the talent Arcane Subtlety.`],
  ['warlock', 'Rain of Fire', `Since ${HF(17, DEC)} its channel no longer gains from Haste.`],
  ['druid', 'Moonkin Form', `Since ${HF(17, DEC)} its aura no longer stacks with the Camp Chair's camping buff.`],
  ['druid', 'Maul', `${TUNING} multiplies its threat by 1.2; it was 1.75.`],
  ['druid', 'Lacerate', `${TUNING} multiplies the threat of its weapon damage by 1.5 and of its bleed by 2.3; both were 3.33.`],
  ['druid', 'Primal Bite', `${TUNING} multiplies its threat by 2.1; it was 3.`],
  ['rogue', 'Deadly Poison', `${TUNING} raises its damage by 35%: the amount above is the earlier one. The game's files of build 1.60.1.71309 give Deadly Poison IV 96 damage over 12 sec, where it had 72 (wowsims/forever).`],
  ['rogue', 'Instant Poison', `${TUNING} raises its damage by 20%: the amounts above are the earlier ones. The game's files of build 1.60.1.71309 give Instant Poison VI 106 on average, where it had 88 (wowsims/forever).`],
  ['rogue', 'Death Mark', `${TUNING} raises the cap on the stored damage by 50%: the caps above are the earlier ones. Five points of rank 4 now cap at about 2,070.`],
  ['paladin', 'Oath of Light', `The amounts grow with your level. This text has them for level 25, when the talent opens; at level 60 they are 600, 175 and 345, about 50% more than before ${TUNING}.`],
];

/** A sentence added to every rank of a talent: [class, talent, sentence]. */
export const TALENT_LINES = [
  // 6 November: "Fixed the tooltip for Reckless Swings to mention that it activates Gore Drinker."
  ['warrior', 'Reckless Swings', 'Also activates Gore Drinker.'],
  ['warrior', 'Sweeping Strikes', `A swing that hits no second target keeps its charge (${HF(10)}).`],
  [
    'mage',
    'Arcane Concentration',
    `A spell that hits more than once, like Arcane Missiles, splits this chance between its cast and its bolts (${HF(9)}; it gave the full chance on the cast and on every bolt).`,
  ],
  ['druid', "Nature's Swiftness", `It also makes Wild Growth instant (${HF(10)}).`],
  ['paladin', 'Consecrated Ground', `It keeps working after an enemy inside the Consecration dies or despawns (${HF(9)}).`],
  ['druid', 'Rend and Tear', `Pounce's bleed counts (${HF(11)}).`],
  ['priest', 'Twilight Focus', `It works in Shadowform too (${HF(11)}).`],
  ['paladin', 'Unsealed Wrath', `Its stored seals no longer echo from Windfury Totem attacks (${HF(11)}, which call the talent Unsealed Fury).`],
  ['druid', 'Wild Growth', `It cannot be cast while moving and gains 6.6% of your healing power, was 3.3% (${HF(13)}).`],
  ['warlock', 'Siphon Life', `Rank 1 can no longer be cast while silenced (${HF(13)}).`],
  // 16 November
  ['druid', 'Wild Growth', `Each of its ranks goes on cooldown as it should (${HF(16)}).`],
  ['druid', 'Genesis', `It also raises the damage of Pounce's bleed (${HF(16)}).`],
  ['priest', 'Dark Inspiration', `It no longer stacks when several Shadow Priests are in the party (${HF(16)}).`],
  [
    'priest',
    'Vampiric Embrace',
    "Blizzard's hotfix notes of 16 November, for the weekly maintenance of 17 November (18 in Europe): party members are healed for 10%, was 20%, and you receive twice as much, so a Priest alone loses nothing. On 18 November the client's own files still read 20% (wowforevertalents.com).",
  ],
  ['shaman', 'Maelstrom Weapon', `It can no longer benefit two casts (${HF(16)}).`],
  ['shaman', 'Thundering Strikes', `Its critical strike chance no longer needs a weapon equipped (${HF(16)}).`],
  ['warrior', 'Unbridled Wrath', `Cleave and Heroic Strike activate it too (${HF(16)}).`],
  ['warrior', 'Flurry', `Cleave and Heroic Strike no longer use up its stacks (${HF(16)}).`],
  ['warrior', 'Reckless Swings', `Cleave and Heroic Strike activate it too (${HF(16)}).`],
  // 17 November
  ['shaman', 'Flurry', `Windfury Totem attacks no longer use up its stacks (${HF(17)}).`],
  // 19 November to 3 December
  ['paladin', 'Two-Handed Weapon Specialization', `Since ${HF(19)} the Holy damage part works as written.`],
  ['paladin', 'Eye for an Eye', `Since ${HF(3, DEC)} it strikes the enemy that hit you, where it struck your current target, and a critical tick of a heal over time no longer sets it off.`],
  ['rogue', 'Relentless Strikes', `Until ${HF(3, DEC)} one point worked like five; each rank now gives its own chance.`],
  ['warlock', 'Intensity', `It covers Incinerate since ${HF(23)}.`],
  ['warlock', 'Demonic Aegis', `Unlearning your talents removes its effect and Demon Skin (${HF(20)}), and walking through an instance door no longer drops Demon Skin or Demon Armor (those of 3 December).`],
  ['mage', 'Fingers of Frost', `Since ${HF(1, DEC)} Blizzard rolls for it once per wave, where it rolled once for every target hit.`],
  ['priest', 'Shadow Focus', `It also helps Mana Burn land (${HF(1, DEC)}).`],
  ['druid', 'Genesis', `Since ${HF(25)} it also raises Hurricane's damage and Tranquility's healing.`],
  // 4 December
  ['druid', 'Lacerate', `Its threat multipliers since ${TUNING}: 1.5 on the weapon damage and 2.3 on the bleed (both were 3.33).`],
  ['druid', 'Primal Bite', `Its threat is multiplied by 2.1 since ${TUNING} (was 3).`],
  ['rogue', 'Death Mark', `The cap is 50% higher since ${TUNING}: the caps above are the earlier ones, and five points of rank 4 now cap at about 2,070.`],
  ['priest', 'Improved Mind Flay', `Blizzard's post of 4 December says 18/25%; the game's files of build 1.60.1.71309 read 18/35%, as written here (talentsforever.com and wowsims/forever).`],
  ['rogue', 'Dual Wield Specialization', `Blizzard's post of 4 December does not list it: the game's files of build 1.60.1.71309 read 50/100%, where they read 25/50%, and wowsims/forever measured an off hand that hits as hard as the main hand with both points on 5 December.`],
  ['hunter', 'Strider Kick', `A kick keeps Aimed Shot and Multi-Shot unusable for 8 sec, and either of them keeps the kick unusable for 6 sec (foreverchanges.pro's reading of the game's data).`],
  // 14 December
  ['mage', "Winter's Chill", `Since ${HF(14, DEC)} a faster Frostbolt applies it less often: the chance follows the cast time, 40% for a 1 sec Frostbolt with Improved Frostbolt and 50% for a 1.5 sec Frostbolt without it, so five stacks take as long at any rank.`],
  // 15 December: the class tuning. The talents' own numbers below are the export's, from before.
  ['paladin', 'Holy Shock', `Since ${HF(15, DEC)} its base healing is doubled.`],
  ['paladin', 'Oath of Light', `Since ${HF(15, DEC)} it costs no mana and adds up to 600 to Holy Shock and 350 to Flash of Light at level 60.`],
  ['paladin', 'Infusion of Light', `Since ${HF(15, DEC)} it has no charges: every Holy Light cast within its 15 sec is 1 sec faster.`],
  ['paladin', 'Illumination', `Since ${HF(15, DEC)} it returns 70% of the spell's base cost, where it returned 50%.`],
  ['paladin', "Light's Vigil", `Since ${HF(15, DEC)} it costs 20% less mana.`],
  ['priest', 'Soul Warding', `Since ${HF(15, DEC)} it takes 60% off the mana cost of Power Word: Shield, where it took 15%.`],
  ['priest', 'Penance', `Since ${HF(15, DEC)} its base healing is doubled.`],
  ['priest', 'Power Infusion', `Since ${HF(15, DEC)} it always applies to the Priest who casts it as well, and Power Word: Shield gains from it.`],
  ['shaman', 'Riptide', `Since ${HF(15, DEC)} its cooldown is 8 sec, each tick gains 20% of your spell power, it ticks once as it lands, and it adds 50% to Chain Heal.`],
  ['shaman', 'Purification', `Since ${HF(15, DEC)} each point also takes 0.1 sec off the cast time of Healing Wave and Chain Heal.`],
  ['shaman', 'Tidal Focus', `Since ${HF(15, DEC)} each point takes 2% off the mana cost of healing spells, up to 10%.`],
  ['shaman', 'Mana Tide Totem', `Since ${HF(15, DEC)} it restores 25% more mana.`],
  ['warrior', 'Spearing Strike', `Since ${HF(15, DEC)} it generates 15 Rage where it cost 15, its cooldown is 15 sec, and its extra damage also lands on a target under a Physical absorb.`],
  ['warrior', 'Mortal Strike', `Since ${HF(15, DEC)} it deals 150% weapon damage, where it dealt 100%.`],
  // 22 December
  ['mage', 'Arcane Wrath', `Since ${MAGE22} it deals 19% more than the number printed here.`],
  // 21 December: the game's files changed the talent's text; Blizzard posted no note
  ['warrior', 'Bastion', `Its text says Physical damage since 21 December, where it said all damage: the trackers that read the game's files say that is what it raised already.`],
  // 17 December
  ['mage', 'Arcane Wrath', `Since ${HF(17, DEC)} it gains from the Gnome racial Eureka! and from Arcane Subtlety.`],
  ['mage', 'Arcane Subtlety', `Since ${HF(17, DEC)} Arcane Wrath and Counterspell gain from it too.`],
  ['druid', 'Leader of the Pack', `Since ${HF(17, DEC)} it no longer stacks with the Camp Chair's camping buff.`],
  ['druid', 'Moonkin Form', `Since ${HF(17, DEC)} its aura no longer stacks with the Camp Chair's camping buff.`],
  ['warrior', 'Enrage', `Since ${HF(15, DEC)} a critical strike taken always sets it off, for 5% more Physical damage a point, up to 25%; any other hit taken keeps its 30% chance and 2% a point. A fix of 16 December made the larger bonus apply.`],
  // 18 December: "Fixed a bug where Iron Will was failing to grant reduction to fears and stuns."
  ['warrior', 'Iron Will', `A fix of 18 December made it work: until then it shortened neither.`],
];

/** A racial's wording replaced: [racial, old piece, new piece]. */
/** A talent whose number of points changed: [class, talent, the text of each rank now, the sentence that says so]. */
export const TALENT_RANKS = [
  // 15 December: "Iron Will changed to a 3-point talent granting 5/10/15% duration reduction to Fear and Stun effects"
  ['warrior', 'Iron Will', [5, 10, 15].map((n) => `Reduces the duration of Stun and Fear effects inflicted on you by ${n}%.`), `A talent of 3 points since ${HF(15, DEC)}; it took 5 for the same 15%.`],
];

export const RACIAL_TEXT = [
  // Blizzard's notes of 15 October, in place of a remark of the export's about the Mage tooltip.
  ['Eureka!', " The Mage's own tooltip is the one that leaves out non-periodic.", ' It cannot be used in stealth or invisibility.'],
  // Blizzard's notes of 24 September, which the client tooltip does not carry.
  [
    'Cultivation',
    'Each herb may only be cultivated once.',
    "Each herb may only be cultivated once, and only from the player level of the herb's Herbalism requirement divided by 5 (level 60 for herbs that need more than 300 skill).",
  ],
];

/** A sentence added to a racial: [racial, sentence]. */
export const RACIAL_LINES = [
  ['Plainsrunning', `In a battleground it no longer builds up during the preparation phase or while you carry a flag, and picking one up ends it (${HF(5)}).`],
  ['Cultivation', `Since ${HF(9)}, the cooldown starts only once the cast completes.`],
  ['Cultivation', `Since ${HF(17)}, it works on Mageroyal.`],
  ['Cultivation', `Since ${HF(19)}, it succeeds more reliably on herbs you have the Herbalism skill for, and it works on Purple Lotus.`],
  ['Touch of the Grave', `Since ${HF(1, DEC)} it cannot trigger on a target held by a root or by crowd control that breaks on damage, such as Frost Nova.`],
  ['Touch of the Grave', `Since ${HF(8, DEC)} it deals 4% of your maximum health as damage, not 5%, and heals 25% more: the damage it dealt before health went up, and healing to match the new health.`],
  ['Eureka!', `Since ${HF(17, DEC)} the Mage's Arcane Wrath gains from it.`],
];

/** Quest facts the list changes: [quest id, field, old value, new value]. */
export const QUESTS = [
  [2039, 'z', 1537, 38], // 9 November: "Find Bingles" is filed under Loch Modan, not Ironforge
  [97288, 'r', 0, 15], // 6 November: the Baron's Abominable Head offers "Unending Torment" to the Horde from level 15 (was 16)
  // 17 November: "The Battle for Alterac Valley quests now require level 58 to accept." (Classic's asked for 51)
  [1878, 'xp', 380, 0], // 16 November: "The repeatable quest Water Pouch Bounty no longer grants experience."
  [7141, 'r', 51, 58], // The Battle of Alterac
  [7142, 'r', 51, 58], // The Battle for Alterac
];

/** A line in a quest's "What Forever changed" box: [quest id, line]. */
export const QUEST_NOTES = [
  // 18 December
  [99187, `Since ${HF_NOTE(18, DEC)} several players of a party can loot its item in Blackmaw Hold.`], // The Reliquary of Tyr
  [7068, `Since ${HF_NOTE(18, DEC)} the fragments drop for every member of the group.`], // Shadowshard Fragments
  [7070, `Since ${HF_NOTE(18, DEC)} the fragments drop for every member of the group.`], // Shadowshard Fragments
  // "paladins and warlocks who are missing their apprentice riding skill after completing their level 40 class quest"
  [94971, `Since ${HF_NOTE(18, DEC)} Danitha Morr teaches Apprentice Riding for free if finishing it did not.`], // A Paladin's Steed
  ...[1661, 4485, 4486].map((id) => [id, `Since ${HF_NOTE(18, DEC)} Lord Grayson Shadowbreaker in Stormwind’s cathedral teaches Apprentice Riding for free if finishing it did not.`]), // The Tome of Nobility
  ...[3631, 4487, 4488, 4489, 4490].map((id) => [
    id,
    `Since ${HF_NOTE(18, DEC)} Apprentice Riding is free if finishing it did not teach it: from Zevrost in Orgrimmar’s Cleft of Shadow for the Horde, from Ursula Deline at the Slaughtered Lamb in Stormwind for the Alliance.`,
  ]), // Summon Felsteed
  // 17 December
  [94316, `Since ${HF_NOTE(17, DEC)} Archmage Xylem no longer offers it: it starts from the writ itself.`], // Craftsman's Writ: Potion of Demonslaying
  // 4 December
  [6403, `Since ${HF_NOTE(4, DEC)} Reginald Windsor is immune to Sap and effects like it during the quest.`], // The Great Masquerade
  [99435, `Since ${HF_NOTE(4, DEC)} Reginald Windsor is immune to Sap and effects like it during the quest.`], // The Great Masquerade (Forever's own)
  // 3 December
  [4264, `Since ${HF_NOTE(3, DEC)} the note no longer drops for Horde players.`], // A Crumpled Up Note
  // 1 December
  [95198, `Since ${HF_NOTE(1, DEC)} spying on Jaina no longer fails.`], // The Return of the King?
  // 25 November
  [97185, `Since ${HF_NOTE(25)} finishing it teaches Journeyman Riding. If you finished it before, Danitha Morr in Bandarion Keep teaches the skill for free.`], // Justice and Retribution
  [7647, `Since ${HF_NOTE(25)} finishing it teaches Journeyman Riding. If you finished it before, Lord Grayson Shadowbreaker in the Stormwind Cathedral teaches the skill for free.`], // Judgment and Redemption
  [7631, `Since ${HF_NOTE(25)} finishing it teaches Journeyman Riding. If you finished it before, Zevrost in Orgrimmar’s Cleft of Shadow or Ursula Deline at the Slaughtered Lamb in Stormwind teaches the skill for free.`], // Dreadsteed of Xoroth
  [97010, `Since ${HF_NOTE(25)} the Explosive Runeshard no longer multiplies the Felguard Sentinel’s Mortal Strike.`], // Blind Vengeance
  [8318, `Encrypted Twilight Texts drop for it again since ${HF_NOTE(25)}.`], // Secret Communication
  [8323, `Encrypted Twilight Texts drop for it again since ${HF_NOTE(25)}.`], // True Believers
  [8324, `Encrypted Twilight Texts drop for it again since ${HF_NOTE(25)}, and its mail can bring a recipe.`], // Still Believing
  [8319, `Blizzard keeps this repeatable turn-in closed on purpose (${HF_NOTE(25)}): Still Believing is the one to do.`], // Encrypted Twilight Texts
  [7728, `More Dark Iron Steamsmiths stand in the Searing Gorge for it since ${HF_NOTE(25)}.`], // STOLEN: Smithing Tuyere and Lookout's Spyglass
  [5862, `The Scarlet Illusion lasts an hour since ${HF_NOTE(25)}; it lasted 30 minutes.`], // Scarlet Subterfuge
  // 23 November
  [98313, `It has rewards since ${HF_NOTE(23)}.`], // For Further Study
  [299, `It gives Ironforge reputation since ${HF_NOTE(23)}.`], // Uncovering the Past
  [98310, `It gives Ironforge reputation since ${HF_NOTE(23)}.`], // Gleaning Our Future
  [94927, `Dunston Willis runs only near the end of the escort (${HF_NOTE(20)}, then those of 23 November).`], // Dunston Checks Out
  // 20 November
  [98203, `Since ${HF_NOTE(20)} he drops a head for everyone in the group who has the quest.`], // Witch Doctor Ti'ik
  [7738, `Since ${HF_NOTE(20)} the hide no longer drops again while you are on the quest.`], // Perfect Yeti Hide
  [5863, `Gor’marok comes back sooner since ${HF_NOTE(20)}.`], // The Dunemaul Compound
  // 19 November
  [554, `Since ${HF_NOTE(19)} you can get a new Ensorcelled Parchment if you destroyed yours.`], // Stormpike's Deciphering
  [8924, `${HF_NOTE(19)} corrected the kind of creature the ectoplasm comes from.`], // Hunting for Ectoplasm
  // 17 November
  [7141, `Since ${HF_NOTE(17)} it asks for level 58, like the other Battle for Alterac Valley quests.`], // The Battle of Alterac
  [7142, `Since ${HF_NOTE(17)} it asks for level 58, like the other Battle for Alterac Valley quests.`], // The Battle for Alterac
  [6681, `Since ${HF_NOTE(17)} Mathias Shaw has the letter for it again.`], // The Manor, Ravenholdt
  [94483, `Since ${HF_NOTE(17)} it shows on your map as it should.`], // Show Them How It's Done
  [275, `Since ${HF_NOTE(17)} more Fen Creepers are out in the Wetlands for it.`], // Blisters on the Land
  [95183, `Since ${HF_NOTE(17)} its rock piles are tracked by Find Minerals while you are on it (it was Find Treasure).`], // Step One: Rock
  [1153, `Since ${HF_NOTE(17)} more Gravelsnout Diggers and Surveyors are out for it.`], // A New Ore Sample
  [96018, `Since ${HF_NOTE(17)} a pylon you repair counts for party members nearby.`], // Powering the Pylons
  [93125, `Since ${HF_NOTE(17)} Rokren runs more slowly, so he is easier to keep up with.`], // Going Home
  [93604, `Since ${HF_NOTE(17)} it is no longer a dungeon quest: it can be done in the elite area outside Razorfen Downs.`], // Agamaggan's Blood
  [2756, `Since ${HF_NOTE(17)} it gives the Orcish War Leggings plans as an item; if you did not get them or lost them, Sumi in the blacksmithing hut nearby has a replacement once the quest is done.`], // The Old Ways
  [95975, `Since ${HF_NOTE(17)} Find Herbs tracks its wildflowers only while you are on the quest.`], // Her World
  // 16 November
  [80411, `Since ${HF_NOTE(16)} Witch Doctor Zum’rah spawns for it as he should; those of 13 November fixed rogues entering the wrong version of Zul’Farrak.`], // The Talisman of Kazdor
  [94888, `Since ${HF_NOTE(16)} a scout prisoner freed in Twilight’s Shroud counts for the whole party.`], // No Soldier Left Behind
  [3520, `Since ${HF_NOTE(16)} its Vale Screamers are on the coast of the Isle of Dread.`], // Screecher Spirits
  [1878, `Since ${HF_NOTE(16)} this repeatable quest gives no experience.`], // Water Pouch Bounty, the one you can repeat
  [95198, `Since ${HF_NOTE(16)} it can no longer get stuck.`], // The Return of the King?
  [96334, `Since ${HF_NOTE(16)} Blood Red Bandanas drop more often.`], // Blood Red Bandanas
  [97968, `Since ${HF_NOTE(10)} it is handed in at Shen’dar Village, not Valanaar.`], // Camping 101: Herbalism (Zephras Isle)
  // 13 November
  [2987, `Several of its problems were fixed in ${HF_NOTE(13)}.`], // Gordunni Cobalt
  // 11 November
  [5096, `Since ${HF_NOTE(11)} you can use the Command Tent again.`], // Scarlet Diversions
  [2969, `Since ${HF_NOTE(11)} the Cage Door resets as it should.`], // Freedom for All Creatures
  // 10 November
  ...[63, 96, 100, 220, 1103, 1528, 1529, 1530, 1534, 1535, 1536, 2985, 2986, 94494, 94495, 94497, 94499, 94500, 94501, 94502, 94503, 94505].map((id) => [id, `Since ${HF_NOTE(10)} the events at the end of the Call of Water quests play out every time.`]),
  [2842, `Since ${HF_NOTE(10)} Sovik offers it once you pick his gossip option.`], // Chief Engineer Scooty
  [2767, `It could not be started at launch; ${HF_NOTE(10)} fixed that.`], // Rescue OOX-22/FE!
  ...[173, 221, 222, 223].map((id) => [id, `Since ${HF_NOTE(10)} more Nightbane Vile Fangs and Nightbane Tainted Ones are out for these quests.`]), // Worgen in the Woods
  // 9 November
  ...[3631, 4487, 4488, 4489, 4490].map((id) => [id, `Since ${HF_NOTE(9)} finishing it also teaches the riding skill. If you finished it before, summon the Felsteed once to get it.`]), // Summon Felsteed
  [91740, `Since ${HF_NOTE(9)} the head drops for everyone in the party.`], // Croaky’s Head
  [91746, `Since ${HF_NOTE(9)} the head drops for everyone in the party.`], // Elmpaw’s Head
  ...[1886, 1899].map((id) => [id, `Since ${HF_NOTE(9)} mistreating Astor Hadren angers him, so you can fight him.`]), // The Deathstalkers
  [95508, `Since ${HF_NOTE(9)} Terry Longdrink no longer stays alive by mistake during it.`], // Unwelcome Guests
  [1100, `Since ${HF_NOTE(9)} Henrig Lonebrow’s Journal respawns more quickly, so more players can start it.`], // Lonebrow's Journal
  [2478, `Since ${HF_NOTE(9)} it can be restarted if you fail it.`], // Mission: Possible But Not Probable
  // 6 November
  [6641, `Since ${HF_NOTE(6)} Vorsha no longer lashes everyone in the zone.`], // Vorsha the Lasher
  [5321, `Since ${HF_NOTE(6)} Kerlonian Evershade falls asleep less often.`], // The Sleeper Has Awakened
  [91751, `Since ${HF_NOTE(6)} the quest is cancelled if you unlearn Skinning.`], // Rough Wolf Pelts
  [90902, `Since ${HF_NOTE(6)} the people it asks you to heal can always be healed.`], // Rediscovering the Light
  [5541, `Since ${HF_NOTE(6)} its loot shows even right after another player looted.`], // Ammo for Rumbleshot
  [95212, `Since ${HF_NOTE(6)} its creatures and quest items are more plentiful.`], // Never Saddle on Quality
  // 5 November
  [98391, `Its text was corrected in ${HF_NOTE(5)}.`], // The Sisterhood of Elune
  [435, `Since ${HF_NOTE(5)} Deathstalker Erland comes back much sooner after someone else escorted him.`], // Escorting Erland
];

/** Creature levels the list gives: [creature id, old [lo, hi], new [lo, hi]]. */
export const NPCS = [
  [9162, [49, 50], [51, 52]], // 9 November: Young Diemetradons are level 51 to 52 in Forever
];

/** The leveling guide's note on dungeons (lib/forever.mjs writes the new one): [old, new]. */
export const GUIDE_TEXT = [
  [
    'Forever pays most of a dungeon’s experience through its quests, and most of that on the first run. Take all of its quests before you go in, run it once, then carry on questing: a second run is no faster than the world.',
    'Forever pays most of a dungeon’s experience through its quests, and most of that on the first run, though since Blizzard’s hotfixes of 9 November every kill inside pays 50% more. Take all of its quests before you go in, run it once, then carry on questing.',
  ],
  [
    'and most of that on the first run, though since Blizzard’s hotfixes of 9 November every kill inside pays 50% more. Take all of its quests',
    'and most of that on the first run. Since Blizzard’s hotfixes of 9 November every kill inside pays 50% more, and since those of 13 November a kill pays no one when the enemy is trivial to anyone in the group, so a high-level friend can no longer pull you through for experience. Take all of its quests',
  ],
];

const addLine = (desc, line) => (desc.includes(line) ? desc : `${desc}\n\n${line}`);
const addSentence = (desc, s) => (desc.includes(s) ? desc : `${desc} ${s}`);

/** Every string in a JSON value, rewritten by fn. */
function rewrite(value, fn) {
  if (typeof value === 'string') return fn(value);
  if (Array.isArray(value)) return value.map((v) => rewrite(v, fn));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rewrite(v, fn)]));
  return value;
}

/**
 * Applies the lists to the data in place and returns what it changed (nothing the second time).
 * @param d { abilities, talents, races, quests, npcs, guide } as in data/
 */
export function applyLive(d) {
  const done = [];
  const abilities = (cls, name) => {
    const list = d.abilities[cls].filter((a) => a.name === name);
    if (!list.length) throw new Error(`live: ${cls} has no ${name}`);
    return list;
  };
  for (const [cls, name, from, to] of SPELL_TEXT) {
    for (const a of abilities(cls, name)) {
      if (!a.desc.includes(from)) continue;
      a.desc = a.desc.replace(from, to);
      done.push(`${cls}/${name}: wording`);
    }
  }
  for (const [cls, name, line] of SPELL_LINES) {
    for (const a of abilities(cls, name)) {
      const next = addLine(a.desc, line);
      if (next === a.desc) continue;
      a.desc = next;
      done.push(`${cls}/${name}${a.rank ? ` (${a.rank})` : ''}: line`);
    }
  }
  for (const [cls, name, ranks, sentence] of TALENT_RANKS) {
    const t = d.talents[cls].trees.flatMap((tree) => tree.talents).find((x) => x.name === name);
    if (!t) throw new Error(`live: ${cls} has no talent ${name}`);
    if (t.max === ranks.length && t.desc.every((x, i) => x.startsWith(ranks[i]))) continue;
    t.max = ranks.length;
    t.desc = ranks.map((x) => `${x} ${sentence}`);
    if (t.spells) t.spells = t.spells.slice(0, ranks.length);
    done.push(`${cls}/${name}: ${ranks.length} points`);
  }
  for (const [cls, name, sentence] of TALENT_LINES) {
    const t = d.talents[cls].trees.flatMap((tree) => tree.talents).find((x) => x.name === name);
    if (!t) throw new Error(`live: ${cls} has no talent ${name}`);
    const next = t.desc.map((x) => addSentence(x, sentence));
    if (next.every((x, i) => x === t.desc[i])) continue;
    t.desc = next;
    done.push(`${cls}/${name}: talent`);
  }
  const racials = (name) => {
    const found = d.races.flatMap((r) => r.racials).filter((x) => x.name === name);
    if (!found.length) throw new Error(`live: no racial ${name}`);
    return found;
  };
  for (const [name, from, to] of RACIAL_TEXT) {
    for (const x of racials(name)) {
      if (!x.desc.includes(from)) continue;
      x.desc = x.desc.replace(from, to);
      done.push(`racial/${name}: wording`);
    }
  }
  for (const [name, sentence] of RACIAL_LINES) {
    for (const x of racials(name)) {
      const next = addSentence(x.desc, sentence);
      if (next === x.desc) continue;
      x.desc = next;
      done.push(`racial/${name}`);
    }
  }
  const quest = (id) => {
    const q = d.quests.find((x) => x.i === id);
    if (!q) throw new Error(`live: no quest ${id}`);
    return q;
  };
  for (const [id, field, from, to] of QUESTS) {
    const q = quest(id);
    if ((q[field] ?? 0) !== from) continue;
    q[field] = to;
    done.push(`quest ${id} (${q.n}): ${field} ${from} -> ${to}`);
  }
  for (const [id, line] of QUEST_NOTES) {
    const q = quest(id);
    if (q.cl?.includes(line)) continue;
    q.cl = [...(q.cl ?? []), line];
    done.push(`quest ${id} (${q.n}): note`);
  }
  for (const [id, from, to] of NPCS) {
    const n = d.npcs[String(id)];
    if (!n) throw new Error(`live: no creature ${id}`);
    if (n[2] !== from[0] || n[3] !== from[1]) continue;
    [n[2], n[3]] = to;
    done.push(`creature ${id} (${n[0]}): level ${to.join('-')}`);
  }
  if (d.guide) {
    let n = 0;
    const next = rewrite(d.guide, (s) => GUIDE_TEXT.reduce((t, [from, to]) => (t.includes(from) ? (n++, t.replace(from, to)) : t), s));
    if (n) {
      Object.assign(d.guide, next);
      done.push(`guide: ${n} notes on dungeons`);
    }
  }
  return done;
}

/** data/meta.json: the hotfix list as a source, the date the data goes up to and the live client build it was checked on. */
export function liveMeta(meta) {
  meta.sources.hotfixes = { ...LIVE };
  if (meta.extracted < LIVE.date) meta.extracted = LIVE.date;
  // the newer of the export's build and the live one (1.60.1.70755 < 1.60.1.70938)
  const n = (b) => String(b ?? '').split('.').map(Number);
  const newer = n(LIVE_BUILD).some((x, i) => x !== n(meta.build)[i]) && n(LIVE_BUILD).find((x, i) => x !== n(meta.build)[i]) > n(meta.build)[n(LIVE_BUILD).findIndex((x, i) => x !== n(meta.build)[i])];
  if (!meta.build || newer) meta.build = LIVE_BUILD;
}
