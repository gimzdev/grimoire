// Where a class learns the abilities its trainer does not sell.
//
// A class's list of abilities is its spellbook, and a spellbook does not say where a spell comes from. Most are bought
// from the class trainer. These are not, and each is marked with `from`:
//   pet    a hunter's pet skill: the pet has it, learns it from the pet trainer or from a beast that knows it
//   demon  a warlock's demon spell: the demon comes with it or learns it from a Grimoire
//   quest  the first rank a class quest gives: a warrior's stances, a druid's forms, a shaman's first totems
//   book   a rank a book teaches (`book` is the item in data/minor-items.json): the raids' Book of Healing Touch XI,
//          the Codex: Prayer of Fortitude
// Nothing else is marked. Forever may teach another spell somewhere else, and this list cannot know it: the add-on reads
// the trainer's own window for that (Player.lua, ns.ReadTrainer).

/** Hunter pet skills with no Focus cost and no family in their text: the pet trainer's passives. */
const PET_PASSIVES = new Set(['Great Stamina', 'Natural Armor', 'Arcane Resistance', 'Fire Resistance', 'Frost Resistance', 'Nature Resistance', 'Shadow Resistance']);

// The first rank of each comes from a class quest, as in Classic. Forever added the druid's cat form and its first
// three abilities (level 20), and the priests' new race spells. Checked spell by spell against the class pages of
// warcraft.wiki.gg for Forever on December 24, 2026.
const QUEST = {
  warrior: ['Defensive Stance', 'Sunder Armor', 'Taunt', 'Berserker Stance', 'Intercept'],
  paladin: ['Redemption'],
  hunter: ['Tame Beast', 'Call Pet', 'Dismiss Pet', 'Feed Pet', 'Revive Pet'],
  rogue: ['Instant Poison'],
  priest: ['Desperate Prayer', 'Divine Grace', 'Feedback', 'Starshards', "Elune's Grace", 'Confounding Flash', 'Contingency Plan', 'Touch of Weakness', 'Dark Sacrifice', 'Hex of Weakness', 'Shadowguard'],
  shaman: ['Stoneskin Totem', 'Searing Totem', 'Healing Stream Totem'],
  mage: ['Polymorph: Pig'],
  warlock: ['Summon Imp', 'Summon Voidwalker', 'Summon Succubus', 'Summon Incubus', 'Summon Felhunter', 'Inferno', 'Ritual of Doom'],
  druid: ['Bear Form', 'Growl', 'Maul', 'Cure Poison', 'Aquatic Form', 'Teleport: Moonglade', 'Cat Form', 'Claw', 'Prowl', 'Rip'],
};

// The export gives the two other shapes of Polymorph the level of Polymorph itself. Both are learned at 60: the pig from
// a quest, the turtle from a tome that asks for level 60.
const LEVEL = new Map([
  [28272, 60],
  [28271, 60],
]);

const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12, XIII: 13 };
const BOOK = /^(?:Book|Tome|Codex|Manual|Handbook|Tablet|Libram|Guide|Grimoire)(?: of |: )(.+?)(?: ([IVX]+))?$/;

const rankNumber = (rank) => Number(/\d+/.exec(rank ?? '')?.[0] ?? 1);
/** "Fireball" for its ranks; "Polymorph: Pig" for a spell told apart by its second line. */
const title = (a) => (!a.rank || /^Rank \d+$/.test(a.rank) ? a.name : `${a.name}: ${a.rank}`);
const order = (x, y) => x.level - y.level || x.name.localeCompare(y.name) || x.rank.localeCompare(y.rank, 'en', { numeric: true });

/** The books that teach a class spell, by the spell they name. A grey or white one is a leftover no one can get. */
function books(minor) {
  const by = new Map();
  for (const [id, row] of Object.entries(minor)) {
    if (!Array.isArray(row) || row[3] !== 9 || !(row[1] >= 2)) continue;
    const m = BOOK.exec(row[0]);
    if (!m) continue;
    if (!by.has(m[1])) by.set(m[1], []);
    by.get(m[1]).push({ id: Number(id), name: row[0], rank: m[2] ? ROMAN[m[2]] : 0, level: row[6] });
  }
  return by;
}

/**
 * Marks the abilities a class trainer does not sell (`from`, and `book` for a book's item). Runs on the finished list,
 * after the Classic prices are on it (lib/trainers.mjs): a rank a Classic trainer sold is not a book's.
 * @returns {Record<string, number>} how many of each kind
 */
export function addSources(abilities, minor, talents) {
  const byName = books(minor);
  const count = { pet: 0, demon: 0, quest: 0, book: 0 };
  for (const [cls, list] of Object.entries(abilities)) {
    const talentNames = new Set((talents?.[cls]?.trees ?? []).flatMap((t) => t.talents.map((x) => x.name)));
    const quests = new Set(QUEST[cls] ?? []);
    const first = new Map();
    for (const a of list) {
      delete a.from;
      delete a.book;
      if (LEVEL.has(a.id)) a.level = LEVEL.get(a.id);
      const t = title(a);
      if (!first.has(t) || rankNumber(a.rank) < rankNumber(first.get(t).rank)) first.set(t, a);
    }
    for (const a of list) {
      const head = (a.desc ?? '').split('\n')[0];
      if (cls === 'hunter' && (/^\d+ Focus\b/.test(head) || /\bPet: /.test(head) || PET_PASSIVES.has(a.name))) a.from = 'pet';
      else if (cls === 'warlock' && /\bDemon: /.test(head)) a.from = 'demon';
      else if ((quests.has(a.name) || quests.has(title(a))) && first.get(title(a)) === a) a.from = 'quest';
      else if (a.cost == null && a.id < 100000 && a.change !== 'introduced' && a.change !== 'nowTrainable' && a.level > 1 && !talentNames.has(a.name)) {
        // The book of this spell with this rank's number, or that asks for this rank's level: Forever counts some
        // ranks one higher than the book that teaches them (Book of Ferocious Bite V teaches rank 6).
        const mine = byName.get(title(a)) ?? [];
        const n = a.rank ? rankNumber(a.rank) : 0;
        const b = mine.find((x) => x.rank === n || (x.rank === 0 && n <= 1)) ?? mine.find((x) => x.level === a.level);
        if (b) {
          a.from = 'book';
          a.book = b.id;
        }
      }
      if (a.from) count[a.from]++;
    }
    list.sort(order);
  }
  return count;
}
