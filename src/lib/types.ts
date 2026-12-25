/** Shapes of the datasets in /data, written by scripts/data/build.mjs from talentsforever.com, LibQuestDB, QuestieDB and VMaNGOS. */

export type Role = 'tank' | 'healer' | 'melee' | 'ranged';
export type Faction = 'alliance' | 'horde';

export interface SpecInfo {
  id: number;
  slug: string;
  name: string;
  icon: string;
  role: Role;
}

export interface TalentStats {
  new: number;
  changed: number;
  same: number;
  removed: number;
  moved: number;
  total: number;
}

export interface ClassInfo {
  id: number;
  slug: string;
  name: string;
  color: string;
  resource: string;
  icon: string;
  armor: string[];
  weapons: string[];
  plateAt?: number;
  mailAt?: number;
  specs: SpecInfo[];
  races: string[];
  newRaces: string[];
  talentStats: TalentStats;
  abilityCount: number;
}

export interface Racial {
  id: number;
  name: string;
  icon: string;
  passive: boolean;
  desc: string;
}

export interface RaceInfo {
  id: number;
  slug: string;
  name: string;
  faction: Faction;
  icon: string;
  start: string;
  classes: string[];
  newClasses: string[];
  isNew?: boolean;
  racials: Racial[];
  racialVariants?: Record<string, Racial[]>;
}

export type TalentStatus = 'new' | 'changed' | 'same';

export interface Talent {
  id: number;
  name: string;
  icon: string;
  row: number;
  col: number;
  max: number;
  spells: number[];
  desc: string[];
  req?: { id: number; qty: number };
  status: TalentStatus;
  was?: { max?: number; desc?: string; tree?: string; row?: number; col?: number };
}

export interface TalentTree {
  id: number;
  slug: string;
  name: string;
  icon: string;
  role: Role;
  talents: Talent[];
}

export interface RemovedTalent {
  id: number;
  name: string;
  icon: string;
  tree: string | null;
  max: number;
  desc: string;
}

export interface ClassTalents {
  cls: string;
  trees: TalentTree[];
  removed: RemovedTalent[];
  stats: TalentStats;
  /** The code order older links were written in, by version, when this class's trees moved since (src/lib/talents.ts). */
  layouts?: Record<string, string[][]>;
}

export type AbilityChange = 'introduced' | 'nowTrainable' | 'changedLevels';
/** Where an ability comes from when the class trainer does not sell it (scripts/data/lib/sources.mjs). */
export type AbilitySource = 'pet' | 'demon' | 'quest' | 'book';

export interface Ability {
  id: number;
  name: string;
  rank: string;
  icon: string;
  level: number;
  desc: string;
  change?: AbilityChange;
  /** Classic's price at the trainer, in copper (VMaNGOS, scripts/data/lib/trainers.mjs); absent for spells no trainer sells. */
  cost?: number;
  /** Set when the class trainer does not sell it: a pet skill, a demon spell, a class quest's first rank, a book's rank. */
  from?: AbilitySource;
  /** The book that teaches it, an item of data/minor-items.json, when `from` is 'book'. */
  book?: number;
}

export interface Build {
  id: string;
  cls: string;
  spec: string;
  name: string;
  kind: 'leveling' | 'raid' | 'dungeon' | 'pvp' | 'tank' | 'heal';
  /** 1 on the build listed first in its group (Leveling, PvE or PvP, src/lib/build-groups.ts) for its class. Not shown as a label. */
  pick?: 1;
  code: string;
  order: string;
  points: [number, number, number];
  summary: string;
  notes?: string[];
  /** Who should pick it, in one line. */
  for?: string;
  /** The day it was last checked (YYYY-MM-DD) and the client build it was checked on. */
  checked?: string;
  build?: string;
  /** live: played or measured at those levels by the sources; consensus: two guides make the same main choices and Grimoire's arithmetic agrees; theory: the arithmetic, which no guide confirms point for point. */
  confidence?: 'live' | 'consensus' | 'theory';
  /** Guides to compare with: links, never copied. */
  sources?: { name: string; url: string; date?: string }[];
  /** A respec: at level at, players of this build respec into the build id, whose first at - 9 points are then spent at once and the rest one a level. */
  next?: { id: string; at: number };
}

/** One key of a build's suggested bar (data/bars.json): the spell, its icon and the level it is learned at; null leaves the key free. */
export type BarSlot = { n: string; ic: string; lv?: number } | null;

/** Compact item record (keys kept short: there are ~9,000 of them). */
export interface Item {
  i: number;
  n: string;
  q: number;
  l: number;
  r: number;
  s: number;
  c: number;
  sc: number;
  ic?: string;
  st?: Record<string, number>;
  ar?: number;
  w?: [number, number, number, number, number];
  du?: number;
  sell?: number;
  src?: number[];
  /** Where from: t 1 a creature (id, n, z its zone; v 1 a merchant's line on an item that also drops), 2 an object,
   *  3 inside an item, 5 a quest, 6 a profession (s its skill), 7 made from an item, 8 the first raids' loot (n the raid
   *  or raids, d the raid's page, b the boss players have reported it from; no b and no d: not reported from a boss
   *  yet), 9 a Tier 1 raid piece's token (id, n); z alone: somewhere in that zone. */
  sm?: { t?: number; id?: number; n?: string; z?: number; s?: number; bd?: number; b?: string; d?: string; v?: 1 }[];
  /** 'n' new, 'x' stats unconfirmed, or what Forever changes, in words: ['u', ...] when Blizzard showed the item, ['r', ...] for its published rules only. */
  ch?: 'n' | 'x' | string[];
  /** Classic's value of every field Forever changes (null: Classic did not have it), scripts/data/lib/items-forever.mjs. */
  cl?: Partial<Record<'q' | 'r' | 'nr' | 'st' | 'fx', unknown>>;
  /** What brought it to Forever: b shown by Blizzard, h hit or crit, g healing, w weapon skill, l the live game's numbers,
   *  e what it does reads otherwise in the game's tables than in Classic. */
  fr?: string;
  /** Where Blizzard showed its Forever version: [name, url]. */
  chs?: [string, string];
  set?: number;
  cls?: number;
  race?: number;
  side?: number;
  uq?: number;
  rep?: [number, number];
  sk?: [number, number];
  pop?: number;
  bag?: number;
  /** Green lines exactly as the Forever client prints them: Equip, Use, Chance on hit, charges. */
  fx?: string[];
  /** Binding line, e.g. "Binds when picked up". */
  b?: string;
  /** Flavor text. */
  f?: string;
  /** Uniqueness as printed: "Unique", "Unique (5)", "Unique-Equipped: Artisan's Tier (1)". */
  u?: string;
  /** White stat lines as printed, in the client's order: "+8 Strength", "9 Block", "Restores +3 mana per 5 sec." */
  wl?: string[];
  /** Label above the item level, e.g. "Sanctified" or "Crafted". */
  lb?: string;
  /** Profession, reputation and rank requirements as printed. */
  rq?: string[];
  /** The item starts a quest. */
  bq?: 1;
  /** No level requirement in the game; r is then the level the item is usually found at. */
  nr?: 1;
  races?: string;
  dur?: string;
  /** Availability: n = new in Forever, c = Classic world item, r = Classic raid drop, e = era item without a confirmed source. */
  av?: 'n' | 'c' | 'r' | 'e';
  /** One of Forever's own items, written whole from the open simulator's database (scripts/data/lib/wowsims.mjs). */
  ws?: 1;
  /** One of Classic's items the simulator's database has too: its numbers are the live game's. */
  lv?: 1;
  /** One of Forever's own items that only the game client lists yet, worked out from the client's own row
   *  (scripts/data/client/client-items.py): no effect lines, a hidden one cannot be read from it. */
  gc?: 1;
  /** One of the simulator's items whose row in the game client is newer: the numbers are the client's. */
  gu?: 1;
  /** Its effect lines are the game's own words, from the game's tables (scripts/data/lib/effects.mjs). */
  fg?: 1;
  /** An effect no table lists yet, as players read it in the game: who wrote it, where, and the day it was read. */
  fb?: [by: string, url: string, read: string];
  /** How an item with no source line is come by, as the same players report it. */
  hw?: string;
  /** Its set's name in the game, on Forever's own set pieces. */
  setn?: string;
}

export interface ItemSet {
  id: number;
  n: string;
  q?: number;
  lo?: number;
  hi?: number;
  pieces: number[];
  type?: number;
  pop?: number;
  ch?: 'n' | string[];
  cls?: number;
  bonus?: [number, string][];
  era?: number;
}

export interface Zone {
  id: number;
  n: string;
  cat: number;
  inst: number;
  lo: number;
  hi: number;
  req: number;
  np: number;
  t: number;
  st: 'same' | 'new' | 'updated' | string;
  pop: number;
  lines?: string[];
}

export interface ZonePage {
  elites: string[];
  npcCount: number;
  quests: { id: number; n: string; l?: number; r?: number; side?: number }[];
  questCount: number;
  rewards: number[];
}

export interface Faction2 {
  n: string;
  side?: number;
  new?: boolean;
}

export interface DungeonInfo {
  slug: string;
  name: string;
  kind: 'dungeon' | 'raid' | 'battleground';
  size: number;
  levels: [number, number] | null;
  /** announced: Blizzard's list; creatures: worked out from the creatures inside (Classic's dungeons); classic: Classic's. */
  levelSource: 'beta' | 'announced' | 'classic' | 'creatures';
  location: string;
  zoneId?: number;
  /** Quest categories Classic files some of its quests under besides its zone (Gnomeregan's under 133). */
  questSorts?: number[];
  /** Its quests in level order: filed under it, or with their work inside it (scripts/data/lib/dungeon-quests.mjs). */
  questIds?: number[];
  isNew: boolean;
  status: string;
  summary: string;
  bosses?: string[];
  bossCount?: number;
  opens?: string;
  art?: string;
  notes?: string[];
  /** Where the way in is, as QuestieDB places it on Forever's map of the zone (scripts/data/lib/questiedb-dungeons.mjs). */
  entrances?: { zone: number; x: number; y: number }[];
  /** Where the way in is, in words, as the sites named in waySources agree on it. */
  way?: string;
  waySources?: string[];
}

export interface SpellRecord {
  id: number;
  name: string;
  icon: string;
  rank?: string;
  desc: string;
  kind: 'talent' | 'ability' | 'racial';
  cls?: string;
  talentId?: number;
  level?: number;
}

export interface GuideMeta {
  slug: string;
  title: string;
  description: string;
  category: string;
  cls?: string;
  art?: string;
  icon?: string;
  updated: string;
  readMinutes: number;
  order: number;
}

/* ── Quests, NPCs and loot ───────────────────────────────────────────────────
   Which quests exist in Forever and Forever's quest XP come from LibQuestDB, its own new quests from QuestieDB; the quests
   Forever keeps from Classic, with their text, givers, objectives, rewards and the loot tables, come from VMaNGOS (1.12). */

/** One objective: kill an NPC, use an object, collect an item, free text, or reach a reputation. */
export type QuestReq = [kind: 'n' | 'o' | 'i' | 't' | 'r', id: number | null, text: string | null, count: number];

export interface Quest {
  i: number;
  n: string;
  /** Quest level, required level, side (1 Alliance, 2 Horde, 3 both), zone or category, category group */
  l: number;
  r: number;
  s: number;
  /** The side players meet it as, where the game opens it to both but its people are one side's */
  fs?: number;
  z: number;
  c2: number;
  /** 1 group, 21 life, 41 PvP, 62 raid, 81 dungeon, 82 world event */
  ty?: number;
  rc?: number;
  xp?: number;
  m?: number;
  ir?: [number, number][];
  ic?: [number, number][];
  rp?: [number, number][];
  /** n new in Forever, u changed, x unconfirmed, c as in Classic */
  ch: 'n' | 'u' | 'x' | 'c';
  /** 1 when QuestieDB gives Forever's own quest (scripts/data/lib/questiedb.mjs) */
  qd?: 1;
  cl?: string[];
  pop?: number;
  o?: string;
  rq?: QuestReq[];
  d?: string;
  pg?: string;
  cp?: string;
  st?: ['n' | 'o' | 'i', number][];
  en?: ['n' | 'o', number][];
  pv?: number;
  nx?: number;
  ex?: number;
  pi?: number;
  rep?: 1;
  sk?: [number, number];
  tl?: number;
  gp?: number;
  rr?: number;
  sp?: number;
  ev?: number;
}

/** name, title, min level, max level, rank (1 elite, 2 rare elite, 3 boss, 4 rare), reaction to Alliance then Horde, zone, NPC flags, creature type */
export type Npc = [name: string, title: string, lo: number, hi: number, rank: number, react: string, zone: number, flags: number, type: number];

/** name, zone, object type */
export type WorldObject = [name: string, zone: number, type: number];

/** Items outside the gear database: quest items, consumables, trade goods, recipes, containers. */
export type MinorItem = [name: string, q: number, icon: string, cls: number, sub: number, ilvl: number, req: number, buy: number, stack: number, startQuest: number];

/** What else is known of an item that is not gear (data/item-notes.json): who can use it (cls, the game's class mask),
 *  the raid bosses players have reported it from, and where its row comes from when no world database has it: gc the
 *  game client's own rows, ws the open simulator's list of consumables. */
export interface ItemNote {
  cls?: number;
  from?: { d: string; n: string; b?: string }[];
  gc?: 1;
  ws?: 1;
}

/** Where an item comes from: n NPC, o object, i container item, p pickpocketing, s skinning, f fishing in a zone. */
/** observed: 1 when the chance was measured in Forever rather than read from Classic's loot tables (none are yet). */
export type DropSource = [kind: 'n' | 'o' | 'i' | 'p' | 's' | 'f', id: number, pct: number, quest: 0 | 1, observed?: 1];

export interface Drops {
  /** Every source, even the ones not listed */
  t: number;
  s: DropSource[];
}

/** A Legacy perk: one rank per point, in a 4 by 4 grid (row and col from 1). */
export interface LegacyPerk {
  id: string;
  /** One character in plan links. */
  code: string;
  name: string;
  max: number;
  row: number;
  col: number;
  icon: string;
  /** Points this tree needs in perks with a lower gate before the first point here. */
  gate: number;
  /** The perk that must be at full rank first. */
  req?: string;
  /** Tooltip text of each rank, rank 1 first. */
  ranks: string[];
  /** For a perk you cast: its cast time and cooldown. */
  active?: string[];
}

export interface LegacyTree {
  id: number;
  name: string;
  slug: string;
  icon: string;
  perks: LegacyPerk[];
  /** Slots the game marks "To be added in a future update". */
  slots: { row: number; col: number }[];
}

export interface LegacyFactionPair {
  alliance: { name: string; id?: number };
  horde: { name: string; id?: number };
}

export interface LegacyChallenge {
  key: string;
  name: string;
  desc: string;
  points: number;
  group: 'classes' | 'crafting' | 'pvp' | 'dungeons' | 'other';
  /** Challenges of one kind reached in order: ticking a step ticks the steps before it. */
  ladder?: string;
  step?: number;
  cls?: string;
  level?: number;
  prof?: string;
  profName?: string;
  skill?: number;
  skillLine?: number;
  icon?: string;
  rank?: number;
  week?: number;
  bg?: string;
  bgName?: string;
  factions?: LegacyFactionPair;
  band?: string;
  dungeons?: { slug?: string; either?: string[]; parts?: string }[];
  raid?: string;
}

export interface LegacyData {
  /** Points each character can spend at launch. */
  points: number;
  /** Points the account can earn. */
  total: number;
  source: string;
  trees: LegacyTree[];
  groups: { id: LegacyChallenge['group']; name: string; count: number }[];
  challenges: LegacyChallenge[];
  /** Grimoire's recommended plans. */
  builds: LegacyBuild[];
}

export interface LegacyBuild {
  id: string;
  name: string;
  kind: 'leveling' | 'raid' | 'pvp' | 'crafting';
  summary: string;
  /** The plan code: one character per point, in the order to spend them. */
  code: string;
  /** Points in each tree, in the order of LegacyData.trees. */
  points: number[];
}

/* ── Dungeon and raid encounters (data/encounters.json, built by scripts/data/lib/encounters.mjs) ── */

/** A creature of an encounter. how: spawned in the instance, summoned by a script, or placed by a world event (ev). */
export interface EncounterNpc {
  id: number;
  n: string;
  lv: [number, number];
  /** 1 elite, 2 rare elite, 3 boss, 4 rare */
  r: number;
  /** creature type, as CREATURE_TYPE in lib/zone */
  ty: number;
  how: 'spawned' | 'summoned' | 'event';
  ev?: string;
}

/** A spell the boss casts: id, name, school (0 Physical to 6 Arcane), its text at the boss's level, when it is cast. */
export interface EncounterAbility {
  id: number;
  n: string;
  s: number;
  d?: string;
  t?: string;
  /** the creature of the encounter that casts it, when there are several */
  by?: number;
  /** the boss's own creatures it is cast on (Golemagg's Trust on the Core Ragers), when not on players */
  on?: number[];
}

/** item, chance per kill, flags (1 quest item, 2 recipe, 4 starts a quest), and who drops it (a creature, or -object for a chest) */
export type EncounterLoot = [item: number, pct: number, flags: number, from?: number];

/** A first-raid boss as players fight it (scripts/data/static/raid-guides.json): Grimoire's own sentences, written from
 *  the sources in by. An ability here has no spell id: no open database has these spells. */
export interface BossGuide {
  /** one line: what the fight is */
  is?: string;
  /** the group it asks for */
  needs?: string;
  /** the creatures of the fight by name, when there are several */
  who?: string[];
  abilities?: { n: string; s?: number; by?: string; d: string }[];
  /** how it is killed, in order */
  fight: string[];
  tricks?: string[];
  /** Blizzard's changes since the raids opened: day, what */
  changes?: [day: string, text: string][];
  /** the sources' names */
  by: string[];
  /** the day its sources were read, where that is not the raid's */
  read?: string;
}

/** What a raid's guides rest on, its own changes (all enemies, trash) and Blizzard's announced change to its loot. */
export interface RaidGuide {
  read: string;
  /** the latest day a source of its was read, when some were read later */
  readLast?: string;
  sources: { name: string; url: string }[];
  changes?: [day: string, text: string][];
  loot?: { said: string; due: string; url: string; text: string };
}

export interface Encounter {
  /** anchor on the dungeon page */
  key: string;
  n: string;
  /** the fight's name in the game's own list, where it is not the boss's (Priestess of the Eclipse for Anara Chillwind) */
  enc?: string;
  guide?: BossGuide;
  npcs: EncounterNpc[];
  /** rare, optional, oneOf, quest (summoned with a quest item), summon (players call it up with something in the
   *  instance), summoned (no spawn of its own), event */
  f?: string[];
  note?: string;
  chest?: { id: number; n: string };
  abilities: EncounterAbility[];
  summons?: { npc: number; n: string; t?: string; by?: number; c?: number }[];
  /** "at 15% health" */
  flees?: string;
  loot: EncounterLoot[];
  /** who names it, for a new dungeon's boss (Blizzard, or two sites) */
  src?: string[];
}

export interface DungeonEncounters {
  map: number;
  /** bosses of a normal run: rare spawns, world-event bosses and quest or player summons not counted */
  bosses: number;
  rares: number;
  /** each wing is a run of its own (Scarlet Monastery, Blackrock Spire, Dire Maul): bosses are numbered per wing */
  runs?: boolean;
  wings: { name?: string; bosses: Encounter[] }[];
  /** Notable drops of the regular mobs: item, best chance, the mobs that drop it (best first) and how many more. */
  trash: { i: number; p: number; by: [npc: number, pct: number][]; more?: number }[];
  /** The first raids: the bosses' loot is what players have reported (by: where, read: the day), with no chances. */
  /** Who lists the raid's loot by boss and when it was read; sim: the day of the simulator's database, when it names bosses too. */
  loot?: { read: string; by: string; sim?: string };
  /** A new dungeon's bosses as QuestieDB's traces of that day rank them (questiedb), as Blizzard or two sites name them
   *  (sites, read that day: checked), or as the game client's own encounter list names them (game, the client read
   *  that day): names only, no abilities. ordered: two sources give the same order, or it is the client's. */
  src?: 'questiedb' | 'sites' | 'game';
  date?: string;
  checked?: string;
  ordered?: boolean;
  sources?: { name: string; url: string; updated?: string; launch: boolean; note?: string }[];
  note?: string;
  /** The first raids: what players know of the bosses by now (lib/raid-guides.mjs). */
  guide?: RaidGuide;
}

export interface EncounterData {
  /** names of every creature the encounters mention */
  npcs: Record<string, string>;
  dungeons: Record<string, DungeonEncounters>;
}

/** One wing's map, as scripts/data/maps.mjs writes it (data/maps.json): a box w by h (the longer side 1000), north up;
 *  floors as SVG paths, bosses where they stand (several places for one that may appear in any of them), doors. */
export interface MapView {
  name: string | null;
  w: number;
  h: number;
  floors: { name: string | null; d: string }[];
  bosses: { key: string; npc: number; at: [number, number][]; f: number; dis?: number[]; pd?: number }[];
  doors: [number, number, number][];
}
