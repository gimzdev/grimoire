#!/usr/bin/env node
// Marks, in the finished data/abilities.json, the abilities a class trainer does not sell: pet skills, demon spells, the
// first ranks class quests give and the ranks books teach (scripts/data/lib/sources.mjs). build.mjs and classes.mjs do
// the same when they build the abilities; this runs on data/ alone.
//
//   node scripts/data/sources.mjs [--data data]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addSources } from './lib/sources.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const here = path.dirname(fileURLToPath(import.meta.url));
const data = path.resolve(arg('--data', path.join(here, '..', '..', 'data')));
const read = (f) => JSON.parse(readFileSync(path.join(data, f), 'utf8'));
const abilities = read('abilities.json');
const n = addSources(abilities, read('minor-items.json'), read('talents.json'));
writeFileSync(path.join(data, 'abilities.json'), JSON.stringify(abilities));
console.log(`sources: ${n.pet} pet skills, ${n.demon} demon spells, ${n.quest} from class quests, ${n.book} from books`);
