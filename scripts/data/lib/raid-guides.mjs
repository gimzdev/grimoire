// The first raids' bosses as players fight them (scripts/data/static/raid-guides.json): each boss's abilities in words,
// how it is killed, tricks, and Blizzard's changes since the raids opened, put on the boss in data/encounters.json as
// guide. The raid itself gets the day the sources were read, their names, its own changes (trash, all enemies) and
// Blizzard's announced change to the loot. Nothing is copied from a source: the file holds Grimoire's own sentences.
//
// A boss's guide: { is, needs?, who?, abilities?: [{ n, s?, by?, i?, d }], fight: [..], tricks?: [..], changes?: [[day, text]],
// by: [source keys] }. A raid whose bosses are creatures of the world database (Onyxia) keeps its spells; its guide
// adds the fight. A source read on another day than the file's says so (read): a boss written from it carries that day,
// and the raid the latest of them (readLast). An ability's i is the game's own spell of that name (SpellName and SpellMisc on
// wago.tools for the build in static/client-icons.json's way: the id in the raid's own block of ids): the add-on asks
// the game for that spell's icon. Eight are the game's spell under another name: Serrated Barb, Snowlder Toss, Summon
// Corrupted Tear, Crystallize Trigger and the four Summon <element> Totem.

const KEYS = new Set(['enc', 'is', 'needs', 'who', 'abilities', 'fight', 'tricks', 'changes', 'by']);

/**
 * @param guides static/raid-guides.json
 * @param dungeons data/encounters.json's dungeons
 * @returns how many bosses got a guide
 */
export function applyRaidGuides(guides, dungeons) {
  let n = 0;
  for (const [slug, raid] of Object.entries(guides.raids)) {
    const d = dungeons[slug];
    if (!d) throw new Error(`raid-guides.json: no raid ${slug} in the data`);
    const bosses = d.wings.flatMap((w) => w.bosses);
    const used = new Set();
    let readLast = guides.read;
    for (const [name, g] of Object.entries(raid.bosses)) {
      const boss = bosses.find((b) => b.n === name);
      if (!boss) throw new Error(`raid-guides.json: ${slug} has no boss ${name}`);
      for (const k of Object.keys(g)) if (!KEYS.has(k)) throw new Error(`raid-guides.json: ${name} has an unknown field ${k}`);
      if (g.enc && boss.enc !== g.enc) throw new Error(`raid-guides.json: ${name} is ${boss.enc ?? 'not renamed'} in static/encounters.json, ${g.enc} here`);
      if (!g.fight?.length) throw new Error(`raid-guides.json: ${name} has no fight`);
      for (const a of g.abilities ?? []) {
        if (!a.n || !a.d) throw new Error(`raid-guides.json: an ability of ${name} lacks its name or text`);
        // the add-on gives an ability's text eight lines
        if (a.d.length > 330) throw new Error(`raid-guides.json: ${name}, ${a.n}: ${a.d.length} characters (330 at most)`);
        if (a.i !== undefined && !(Number.isInteger(a.i) && a.i > 0)) throw new Error(`raid-guides.json: ${name}, ${a.n}: i must be a spell id`);
      }
      for (const key of g.by) {
        if (!guides.sources[key]) throw new Error(`raid-guides.json: ${name} names an unknown source ${key}`);
        used.add(key);
      }
      boss.guide = {
        ...(g.is ? { is: g.is } : {}),
        ...(g.needs ? { needs: g.needs } : {}),
        ...(g.who ? { who: g.who } : {}),
        ...(g.abilities?.length ? { abilities: g.abilities } : {}),
        fight: g.fight,
        ...(g.tricks?.length ? { tricks: g.tricks } : {}),
        ...(g.changes?.length ? { changes: g.changes } : {}),
        by: g.by.map((key) => guides.sources[key].name),
      };
      const own = g.by.map((key) => guides.sources[key].read).filter(Boolean).sort().at(-1);
      if (own && own !== guides.read) boss.guide.read = own;
      if (own && own > readLast) readLast = own;
      n++;
    }
    for (const b of bosses) if (!raid.bosses[b.n]) delete b.guide;
    if (raid.changes?.length) used.add('blizzard');
    d.guide = {
      read: guides.read,
      ...(readLast !== guides.read ? { readLast } : {}),
      sources: Object.entries(guides.sources)
        .filter(([key]) => used.has(key))
        .map(([, x]) => ({ name: x.name, url: x.url })),
      ...(raid.changes?.length ? { changes: raid.changes } : {}),
      ...(guides.loot && d.loot ? { loot: guides.loot } : {}),
    };
  }
  return n;
}
