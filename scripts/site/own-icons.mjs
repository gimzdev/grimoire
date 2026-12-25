// Icons kept on this site: Blizzard's icon server (render.worldofwarcraft.com) does not have Forever's own art, so a
// picture in public/img/icons/<name>.jpg is served in its place. This writes their names into src/lib/wow.ts, between
// its two marks (wow.ts imports nothing, so the add-on's build can read it alone).
//   node scripts/site/own-icons.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const names = readdirSync(path.join(root, 'public/img/icons'))
  .filter((f) => f.endsWith('.jpg'))
  .map((f) => f.slice(0, -4))
  .sort();
const file = path.join(root, 'src/lib/wow.ts');
const src = readFileSync(file, 'utf8');
const START = '// own-icons:start', END = '// own-icons:end';
const a = src.indexOf(START), b = src.indexOf(END);
if (a < 0 || b < a) throw new Error('src/lib/wow.ts has lost its own-icons marks');
const quote = (n) => `'${n.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const block = `${START}\nexport const OWN_ICONS: ReadonlySet<string> = new Set([\n${names.map((n) => `  ${quote(n)},`).join('\n')}\n]);\n`;
writeFileSync(file, src.slice(0, a) + block + src.slice(b));
console.log(`${names.length} icons kept on this site.`);
