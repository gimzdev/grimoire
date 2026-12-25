#!/usr/bin/env node
// Applies the raids' hand-written facts (static/dungeons.json, static/encounters.json) to the finished data/: each raid's
// page facts and, for a raid whose bosses are only named (by guide sites before it opened, or by the game client's own
// encounter list), its list of names, and what players know of the bosses by now (static/raid-guides.json).
// build.mjs does the same from the sources; this runs on data/ alone and keeps
// what items.mjs has put on the bosses' loot lists (run that one after a data build: it fills them).
//
//   node scripts/data/raids.mjs [--data data]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addNamedBosses, syncNewDungeons } from './lib/questiedb-dungeons.mjs';
import { applyRaidGuides } from './lib/raid-guides.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const i = process.argv.indexOf('--data');
const data = path.resolve(i > 0 ? process.argv[i + 1] : path.join(here, '..', '..', 'data'));
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const all = read(path.join(here, 'static', 'dungeons.json'));
const facts = all.filter((d) => d.kind === 'raid');
const named = read(path.join(here, 'static', 'encounters.json'));

const dungeons = read(path.join(data, 'dungeons.json'));
const encounters = read(path.join(data, 'encounters.json'));
let lists = 0;
// the pages' own facts as the data build writes them: what it adds to a page (its quests, its entrances) stays
const before = dungeons.map((d) => JSON.stringify(d));
syncNewDungeons(all, dungeons);
const pages = dungeons.filter((d, n) => d.kind === 'raid' && JSON.stringify(d) !== before[n]).length;
for (const fact of facts) {
  if (!dungeons.some((x) => x.slug === fact.slug)) throw new Error(`data/dungeons.json has no ${fact.slug}`);
  const def = named[fact.slug];
  if (def?.src !== 'sites' && def?.src !== 'game') continue;
  const made = {};
  addNamedBosses({ [fact.slug]: def }, made, null);
  // what items.mjs puts on a raid stays: the bosses' loot, the other creatures' drops and where the lists come from
  const was = encounters.dungeons[fact.slug];
  if (was) {
    const lootOf = new Map(was.wings.flatMap((w) => w.bosses).map((b) => [b.key, b.loot]));
    for (const w of made[fact.slug].wings) for (const b of w.bosses) if (lootOf.get(b.key)?.length) b.loot = lootOf.get(b.key);
    if (was.trash?.length) made[fact.slug].trash = was.trash;
    if (was.loot) made[fact.slug].loot = was.loot;
  }
  if (JSON.stringify(was) !== JSON.stringify(made[fact.slug])) lists++;
  encounters.dungeons[fact.slug] = made[fact.slug];
}
// what players know of the bosses by now: abilities in words, how each is killed, Blizzard's changes
const guided = applyRaidGuides(read(path.join(here, 'static', 'raid-guides.json')), encounters.dungeons);
writeFileSync(path.join(data, 'dungeons.json'), JSON.stringify(dungeons));
writeFileSync(path.join(data, 'encounters.json'), JSON.stringify(encounters));
console.log(`raids: ${facts.length} pages (${pages} changed), ${lists} boss lists rewritten, ${guided} bosses with a guide`);
