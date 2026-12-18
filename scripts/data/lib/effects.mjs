// What an item does, in the game's own words (static/client-effects.json: the game's item effects and the text of
// their spells, read from the game's tables), and the picture of an item the open data names none for
// (static/client-icons.json).
//
// Classic's effect texts come from VMaNGOS (patch 1.12) and carry no durations; Forever changed many of those effects,
// and the open simulator's database only names the effects of Forever's own items. Where the game's tables have an
// item's effects, its lines are the game's: the lines that state a stat stay (unless the game's line says the same
// and more), the others are replaced. An item the tables do not list keeps its lines.
import { put } from './items-forever.mjs';
import { readLines } from './wowsims.mjs';

const LABEL = { u: 'Use', e: 'Equip', h: 'Chance on hit' };
// a bonus against one kind of creature, written from the item's own numbers
const WHO = '((?:[A-Z][a-z]+)(?:(?:, | and )[A-Z][a-z]+)*)';
const AGAINST = new RegExp(`^Equip: (?:\\+\\d+ (?:ranged )?Attack Power when fighting |Attack Power increased by \\d+ when fighting |Increases damage done to )${WHO}(?: by magical spells and effects by up to \\d+)?\\.$`);
const kinds = (who) => who.toLowerCase().split(/, | and /).map((w) => w.trim().replace(/s$/, '')).filter(Boolean);

/** The game's lines of an item, or null when one of its effects has no words that could be worked out. */
function gameLines(effects, texts) {
  const lines = [];
  for (const [trigger, text, charges] of effects) {
    if (!LABEL[trigger]) continue;
    if (text === -2) return null;
    if (text < 0) continue;
    const line = `${LABEL[trigger]}: ${texts[text]}`;
    if (lines.at(-1) !== line && !(charges && lines.includes(line))) lines.push(line);
    if (charges) lines.push(`${charges} Charge${charges === 1 ? '' : 's'}`);
  }
  return lines;
}

// Two texts say the same when they differ only by what Classic's data could not print (a duration, a range) and by
// spelling.
const TIMES = / (?:for|over|within|lasts?|lasts? for|for the next|for up to) (?:up to )?[\d.]+ (?:secs?|seconds?|min|hours?|hrs)\b|(?: in a| within)? ?[\d.]+ (?:yards?|yds)(?: radius)?/gi;
const flat = (line) =>
  line
    .replace(/^(Use|Equip|Chance on hit): /, '')
    .replace(TIMES, '')
    .replace(/\blasts?\b|\bseconds\b|\bsec\b/gi, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');

/**
 * Writes the game's effect lines on the items. Returns how many items took them, how many of Classic's read
 * otherwise in the game, and how many kept their own lines for a text that could not be worked out.
 */
export function gameEffects(items, fx, build) {
  const report = { items: 0, changed: 0, kept: 0, reported: 0 };
  for (const it of items) {
    const told = fx.reported?.[it.i];
    const effects = fx.items[it.i];
    if (!effects && !told) continue;
    const lines = effects ? gameLines(effects, fx.texts) : told.fx;
    if (!lines) {
      report.kept++;
      continue;
    }
    const before = it.fx ?? [];
    const { rest } = readLines(before);
    const low = lines.map((l) => l.toLowerCase());
    // a stat's line the game's line repeats, with more to it or not
    const stat = before.filter((l) => !rest.includes(l)).filter((l) => !low.some((g) => g.startsWith(l.toLowerCase().replace(/\.$/, ''))));
    // a bonus against a kind of creature stays unless the game's lines speak of that kind
    const against = rest.filter((l) => {
      const m = AGAINST.exec(l);
      return m && !kinds(m[1]).some((k) => low.some((g) => g.includes(k)));
    });
    const next = [...stat, ...against, ...lines];
    if (JSON.stringify(next) === JSON.stringify(before)) continue;
    if (told && !effects) {
      // only the named effect gives way to what players read
      const named = rest.filter((l) => !AGAINST.test(l));
      it.fx = [...before.filter((l) => !named.includes(l)), ...lines];
      it.fb = [told.by, told.url, told.read];
      if (told.how && !it.sm?.length) it.hw = told.how;
      report.reported++;
      continue;
    }
    if (it.ws || it.gc) it.fx = next.length ? next : undefined;
    else {
      const old = rest.filter((l) => !AGAINST.test(l) && !/^\d+ Charges?$/.test(l));
      const now = lines.filter((l) => !/^\d+ Charges?$/.test(l));
      // Said only where both have words to compare: Classic's data leaves out a text it could not print whole.
      const mine = old.map(flat).sort();
      const theirs = now.map(flat).sort();
      const other = old.length > 0 && now.length > 0 && JSON.stringify(mine) !== JSON.stringify(theirs);
      put(it, 'fx', next.length ? next : undefined);
      if (other) {
        const note = `In the live game (client ${build}) what it does is not what it did in Classic.`;
        if (Array.isArray(it.ch) && it.ch[0] === 'u') it.ch.push(note);
        else if (!it.ch) it.ch = ['u', note];
        it.fr = [...new Set([...(it.fr ?? ''), 'e'])].sort().join('');
        it.chs ??= fx.source;
        report.changed++;
      }
    }
    if (!next.length) delete it.fx;
    it.fg = 1;
    report.items++;
  }
  return report;
}

/** Names the picture of the items that have none. rows: data/minor-items.json's rows, whose third field is the picture. */
export function gamePictures(items, rows, icons) {
  let named = 0;
  for (const it of items) {
    if (it.ic !== 'inv_misc_questionmark' || !icons[it.i]) continue;
    it.ic = icons[it.i];
    named++;
  }
  for (const [id, row] of Object.entries(rows ?? {})) {
    if (row[2] !== 'inv_misc_questionmark' || !icons[id]) continue;
    row[2] = icons[id];
    named++;
  }
  return named;
}
