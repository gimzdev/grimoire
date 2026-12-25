// Forever's items as the live game has them, read from the open simulator's item database.
//
// wowsims/forever (MIT, https://github.com/wowsims/forever) keeps assets/database/db.json: every item a character can
// wear that its simulators know, generated from the game client's own item tables with Blizzard's hotfixes applied
// (its commits name the client build and the day). It gives each item its slot and type, item level, required level,
// quality, the stats the game works out for it, a weapon's damage and speed, its set, who can use it, where it comes
// from (a creature and its zone, a quest, a profession, a vendor, a reputation, PvP) and the names of its effects.
// It does not carry an effect's tooltip text, a drop's chance, or which boss of the first raids drops what.
//
// Two things are taken from it:
//   1. Forever's own items, which Classic's data (VMaNGOS) cannot have: added whole, marked new (ch 'n', av 'n', ws 1).
//   2. The live numbers of the items Forever keeps from Classic: Blizzard rebalanced many of them (Staff of Jordan is
//      item level 40 with 20 Intellect and 10 Spirit, an epic). Where the game's numbers differ from Classic's, the
//      game's are written, and Classic's are kept in cl as scripts/data/lib/items-forever.mjs keeps them.
//
// The game stores hit, critical strike, dodge, parry and block as ratings and prints them as per cent: the simulator
// carries the ratings and how many make one per cent at level 60 (sim/core/base_stats_auto_gen.go, from the game's
// tables): 10 hit, 14 critical strike, 10 haste, 10 expertise, 12 dodge, 15 parry, 5 block.
import { healingLine } from './items-forever.mjs';

/** Ratings for one per cent at level 60. */
export const PER_PERCENT = { hit: 10, crit: 14, haste: 10, expertise: 10, dodge: 12, parry: 15, block: 5 };

// The simulator's stat numbers (proto/common.proto, enum Stat).
const S = {
  str: 0, agi: 1, sta: 2, int: 3, heal: 4, dmg: 5, arcane: 6, fire: 7, frost: 8, holy: 9, nature: 10, shadow: 11, pierce: 12, spi: 13,
  ap: 14, rap: 15, feral: 16, hit: 17, crit: 18, haste: 19, expertise: 21, defense: 22, block: 23, blockValue: 24, dodge: 25, parry: 26,
  armor: 27, bonusArmor: 28, mp5: 31, arcres: 32, firres: 33, frores: 34, natres: 35, shares: 36, hp5: 39,
};
const PRIMARY = [['str', 'Strength'], ['agi', 'Agility'], ['sta', 'Stamina'], ['int', 'Intellect'], ['spi', 'Spirit']];
const RESIST = [['arcres', 'Arcane'], ['firres', 'Fire'], ['frores', 'Frost'], ['natres', 'Nature'], ['shares', 'Shadow']];
const SCHOOL = [['arcane', 'Arcane'], ['fire', 'Fire'], ['frost', 'Frost'], ['holy', 'Holy'], ['nature', 'Nature'], ['shadow', 'Shadow']];
const WEAPON_SKILL = { 1: 'Axes', 2: 'Two-handed Axes', 3: 'Maces', 4: 'Two-handed Maces', 5: 'Swords', 6: 'Two-handed Swords', 7: 'Polearms', 8: 'Staves', 9: 'Daggers', 10: 'Fist Weapons', 11: 'Bows', 12: 'Crossbows', 13: 'Guns' };
const MOB = { 1: 'Beasts', 2: 'Demons', 3: 'Dragonkin', 4: 'Elementals', 5: 'Giants', 6: 'Humanoids', 7: 'Mechanical units', 8: 'Undead' };
// a profession in the simulator's list -> the game's skill line
const SKILL_LINE = { 1: 171, 2: 164, 3: 333, 4: 202, 5: 182, 8: 165, 9: 186, 10: 393, 11: 197 };
const CLASS_BIT = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16, 7: 64, 8: 128, 9: 256, 11: 1024 };
const REP = ['Hated', 'Hostile', 'Unfriendly', 'Neutral', 'Friendly', 'Honored', 'Revered', 'Exalted'];
const ARMOR_SLOT = { 1: 1, 2: 2, 3: 3, 4: 16, 5: 5, 6: 9, 7: 10, 8: 6, 9: 7, 10: 8, 11: 11, 12: 12 };

const round1 = (v) => Math.round(v * 10) / 10;
const num = (v) => String(Math.round(v * 100) / 100);

/** The game's slot, class and subclass of an item (s, c, sc as data/items.json has them); null for what is not gear. */
export function kindOf(w) {
  if (w.type >= 1 && w.type <= 12) return { s: ARMOR_SLOT[w.type], c: 4, sc: [2, 11, 12].includes(w.type) ? 0 : w.type === 4 ? 1 : (w.armorType ?? 0) };
  if (w.type === 13) {
    if (w.weaponType === 7) return { s: 14, c: 4, sc: 6 };
    if (w.weaponType === 5) return { s: 23, c: 4, sc: 0 };
    const two = w.handType === 4;
    const sc = { 1: two ? 1 : 0, 2: 15, 3: 13, 4: two ? 5 : 4, 6: 6, 8: 10, 9: two ? 8 : 7 }[w.weaponType];
    const s = { 1: 21, 2: 13, 3: 22, 4: 17 }[w.handType];
    return sc === undefined || !s ? null : { s, c: 2, sc };
  }
  if (w.type === 14) {
    const r = { 1: [15, 2, 2], 2: [26, 2, 18], 3: [26, 2, 3], 4: [25, 2, 16], 5: [26, 2, 19], 6: [28, 4, 8], 7: [28, 4, 7], 8: [28, 4, 9] }[w.rangedWeaponType];
    return r ? { s: r[0], c: r[1], sc: r[2] } : null;
  }
  return null;
}

/** An item's numbers: primary stats and resistances (st), armor, the weapon's line, and the rest by name. */
export function numbers(w) {
  const o = w.scalingOptions?.['0'] ?? {};
  const s = o.stats ?? {};
  const st = {};
  for (const [k] of PRIMARY) if (s[S[k]]) st[k] = s[S[k]];
  for (const [k] of RESIST) if (s[S[k]]) st[k] = s[S[k]];
  const get = (k) => s[S[k]] ?? 0;
  const armor = get('armor') + get('bonusArmor');
  const weapon = o.weaponDamageMax > 0 && w.weaponSpeed > 0 ? [o.weaponDamageMin, o.weaponDamageMax, w.weaponSpeed, round1((o.weaponDamageMin + o.weaponDamageMax) / 2 / w.weaponSpeed)] : undefined;
  return { st, armor, weapon, get, level: o.ilvl ?? 0, hp5: o.hp5 ?? get('hp5'), skills: o.weaponSkills ?? [], mobs: o.mobTypeStats ?? [] };
}

/** What an item's "Equip:" lines that only state a number give, as { key: value }: from the simulator's stats. */
export function statValues(w, kind) {
  const n = numbers(w);
  const v = {};
  const put = (k, x) => {
    if (x) v[k] = Math.round(x * 100) / 100;
  };
  put('de', n.get('defense'));
  put('dg', n.get('dodge') / PER_PERCENT.dodge);
  put('pa', n.get('parry') / PER_PERCENT.parry);
  put('bk', n.get('block') / PER_PERCENT.block);
  if (!(kind?.s === 14)) put('b', n.get('blockValue'));
  put('ht', n.get('hit') / PER_PERCENT.hit);
  put('cr', n.get('crit') / PER_PERCENT.crit);
  put('hs', n.get('haste') / PER_PERCENT.haste);
  put('ex', n.get('expertise') / PER_PERCENT.expertise);
  const ap = n.get('ap');
  const rap = n.get('rap');
  if (ap && ap === rap) put('ap', ap);
  else {
    put('ap', ap);
    put('ra', rap);
  }
  put('fa', n.get('feral'));
  const heal = n.get('heal');
  const dmg = n.get('dmg');
  if (heal && heal === dmg) put('sp', heal);
  else {
    put('hl', heal);
    put('sd', dmg);
  }
  for (const [k] of SCHOOL) put(`d_${k}`, n.get(k));
  put('pe', n.get('pierce'));
  put('m5', n.get('mp5'));
  put('h5', n.hp5);
  for (const sk of n.skills) if (WEAPON_SKILL[sk.skill]) put(`wk_${sk.skill}`, sk.value);
  return v;
}

/** The same values as the client prints them, in one order. */
export function statLines(v) {
  const out = [];
  const line = (k, f) => {
    if (v[k]) out.push(`Equip: ${f(num(v[k]))}`);
  };
  line('de', (x) => `Increased Defense +${x}.`);
  line('dg', (x) => `Increases your chance to dodge an attack by ${x}%.`);
  line('pa', (x) => `Increases your chance to parry an attack by ${x}%.`);
  line('bk', (x) => `Increases your chance to block attacks with a shield by ${x}%.`);
  line('b', (x) => `Increases the block value of your shield by ${x}.`);
  line('ht', (x) => `Improves your chance to hit by ${x}%.`);
  line('cr', (x) => `Improves your chance to get a critical strike by ${x}%.`);
  line('hs', (x) => `Increases your attack speed and casting speed by ${x}%.`);
  line('ex', (x) => `Reduces chance to be Dodged or Parried by ${x}%.`);
  line('ap', (x) => `+${x} Attack Power.`);
  line('ra', (x) => `+${x} ranged Attack Power.`);
  line('fa', (x) => `+${x} Attack Power in Cat, Bear, and Dire Bear forms only.`);
  line('sp', (x) => `Increases damage and healing done by magical spells and effects by up to ${x}.`);
  if (v.hl && v.sd) out.push(v.sd === Math.round(v.hl / 3) ? healingLine(v.hl) : `Equip: Increases healing done by up to ${num(v.hl)} and damage done by up to ${num(v.sd)} for all magical spells and effects.`);
  else {
    line('hl', (x) => `Increases healing done by spells and effects by up to ${x}.`);
    line('sd', (x) => `Increases damage done by magical spells and effects by up to ${x}.`);
  }
  for (const [k, name] of SCHOOL) line(`d_${k}`, (x) => `Increases damage done by ${name} spells and effects by up to ${x}.`);
  line('pe', (x) => `Decreases the magical resistances of your spell targets by ${x}.`);
  line('m5', (x) => `Restores ${x} mana per 5 sec.`);
  line('h5', (x) => `Restores ${x} health per 5 sec.`);
  for (const [id, name] of Object.entries(WEAPON_SKILL)) line(`wk_${id}`, (x) => `Increased ${name} +${x}.`);
  return out;
}

// The same lines read back, Classic's wordings too ("with spells", "every 5 sec"): what a printed line gives.
const READ = [
  [/^Equip: Increased Defense \+(\d+)\.$/, 'de'],
  [/^Equip: Increases your chance to dodge an attack by ([\d.]+)%\.$/i, 'dg'],
  [/^Equip: Increases your chance to parry an attack by ([\d.]+)%\.$/i, 'pa'],
  [/^Equip: Increases your chance to block attacks with a shield by ([\d.]+)%\.$/i, 'bk'],
  [/^Equip: Increases the block value of your shield by (\d+)\.$/, 'b'],
  [/^Equip: Improves your chance to hit(?: with spells)? by ([\d.]+)%\.$/, 'ht'],
  [/^Equip: Improves your chance to get a critical strike(?: with spells)? by ([\d.]+)%\.$/, 'cr'],
  [/^Equip: Increases your attack speed and casting speed by ([\d.]+)%\.$/, 'hs'],
  [/^Equip: Reduces chance to be Dodged or Parried by ([\d.]+)%\.$/, 'ex'],
  [/^Equip: \+(\d+) Attack Power\.$/, 'ap'],
  [/^Equip: \+(\d+) ranged Attack Power\.$/, 'ra'],
  [/^Equip: \+(\d+) Attack Power in Cat, Bear, and Dire Bear forms only\.$/, 'fa'],
  [/^Equip: Increases damage and healing done by magical spells and effects by up to (\d+)\.$/, 'sp'],
  [/^Equip: Increases healing done by up to (\d+) and damage done by up to (\d+) for all magical spells and effects\.$/, ['hl', 'sd']],
  [/^Equip: Increases healing done by (?:magical )?spells and effects by up to (\d+)\.$/, 'hl'],
  [/^Equip: Increases damage done by magical spells and effects by up to (\d+)\.$/, 'sd'],
  ...SCHOOL.map(([k, name]) => [new RegExp(`^Equip: Increases damage done by ${name} spells and effects by up to (\\d+)\\.$`), `d_${k}`]),
  [/^Equip: Decreases the magical resistances of your spell targets by (\d+)\.$/, 'pe'],
  [/^Equip: Restores (\d+) mana per 5 sec\.$/, 'm5'],
  [/^Equip: Restores (\d+) health (?:per|every) 5 sec\.$/, 'h5'],
  ...Object.entries(WEAPON_SKILL).map(([id, name]) => [new RegExp(`^Equip: Increased ${name} \\+(\\d+)\\.$`), `wk_${id}`]),
];

/** Splits printed lines into what the stat lines give ({ key: value }) and the other lines, in their order. */
export function readLines(fx = []) {
  const values = {};
  const rest = [];
  for (const l of fx) {
    let hit = false;
    for (const [re, key] of READ) {
      const m = re.exec(l);
      if (!m) continue;
      if (Array.isArray(key)) key.forEach((k, i) => (values[k] = (values[k] ?? 0) + Number(m[i + 1])));
      else values[key] = (values[key] ?? 0) + Number(m[1]);
      hit = true;
      break;
    }
    if (!hit) rest.push(l);
  }
  return { values, rest };
}

/** Lines for the bonuses an item gives against one kind of creature. */
function mobLines(n) {
  const out = [];
  for (const m of n.mobs) {
    const who = (m.mobTypes ?? []).map((t) => MOB[t]).filter(Boolean);
    if (!who.length) continue;
    // by the stat's number: an object until December 18, 2026, since then a list under unitStats
    const s = m.stats ?? Object.fromEntries((m.unitStats?.stats ?? []).map((v, k) => [k, v]).filter(([, v]) => v));
    const where = who.length === 1 ? who[0] : `${who.slice(0, -1).join(', ')} and ${who.at(-1)}`;
    if (s[S.ap]) out.push(`Equip: +${s[S.ap]} Attack Power when fighting ${where}.`);
    else if (s[S.rap]) out.push(`Equip: +${s[S.rap]} ranged Attack Power when fighting ${where}.`);
    if (s[S.dmg]) out.push(`Equip: Increases damage done to ${where} by magical spells and effects by up to ${s[S.dmg]}.`);
  }
  return out;
}

// An effect the simulator only names. A name that is a stat spell's ("Increase Spell Dam 14") says nothing more than the
// stat line does and is left out.
const STAT_SPELL = /^(Increase[ds]?|Attack Power|Armor|Stamina|Spirit|Intellect|Strength|Agility|Defense|Block|Dodge|Parry|Hit|Crit|Critical|Spell|Healing|Mana|Health|MP5|Resist|Fire|Frost|Shadow|Nature|Arcane|Holy)\b.*\d/i;
function effectLines(w, kind) {
  const out = [];
  const seen = new Set();
  for (const e of w.itemEffects ?? []) {
    const name = String(e.buffName ?? '').replace(/\s*\(\d+\)$/, '').trim();
    if (!name || STAT_SPELL.test(name) || seen.has(name)) continue;
    seen.add(name);
    if (e.onUse) {
      const cd = e.onUse.cooldownMs > 0 ? e.onUse.cooldownMs / 1000 : 0;
      const wait = cd >= 60 ? `${num(cd / 60)} min` : cd ? `${num(cd)} sec` : '';
      out.push(`Use: ${name}${wait ? ` (${wait} cooldown)` : ''}.`);
    } else if (e.proc) out.push(`${kind?.c === 2 ? 'Chance on hit' : 'Equip'}: ${name}.`);
    else out.push(`Equip: ${name}.`);
  }
  return out;
}

/** White lines: the stats and resistances as the game prints them, a shield's block first. */
function whiteLines(n, kind) {
  const wl = [];
  if (kind?.s === 14 && n.get('blockValue')) wl.push(`${n.get('blockValue')} Block`);
  for (const [k, name] of PRIMARY) if (n.st[k]) wl.push(`${n.st[k] > 0 ? '+' : ''}${n.st[k]} ${name}`);
  for (const [k, name] of RESIST) if (n.st[k]) wl.push(`+${n.st[k]} ${name} Resistance`);
  return wl;
}

/**
 * Where an item comes from, as data/items.json writes it: src codes (1 crafted, 2 drop, 3 PvP, 4 quest, 5 vendor), the
 * sm lines, the vendors, and a reputation it asks for. ctx: npcName(id), zoneOf(npcId), factionName(id).
 */
export function sourcesOf(w, ctx) {
  const src = new Set();
  const sm = [];
  const vendors = [];
  const droppers = [];
  let rep;
  const zone = (z) => (z && ctx.zoneKnown(z) ? z : undefined);
  const drops = [...(w.sources ?? [])].sort((a, b) => Number(Boolean(b.drop?.npcId)) - Number(Boolean(a.drop?.npcId)));
  for (const s of drops) {
    if (s.crafted) {
      src.add(1);
      sm.push({ t: 6, ...(SKILL_LINE[s.crafted.profession] ? { s: SKILL_LINE[s.crafted.profession] } : {}) });
    } else if (s.drop) {
      src.add(2);
      const id = s.drop.npcId;
      const n = id ? ctx.npcName(id) : undefined;
      const z = zone((id && ctx.zoneOf(id)) || s.drop.zoneId);
      if (id) droppers.push(id);
      if (id && n) sm.push({ t: 1, id, n, ...(z ? { z } : {}) });
      else if (z) sm.push({ z });
    } else if (s.quest) {
      src.add(4);
      const z = zone(s.quest.zoneId);
      sm.push({ t: 5, id: s.quest.id, n: s.quest.name, ...(z ? { z } : {}) });
    } else if (s.soldBy) {
      src.add(5);
      const id = s.soldBy.npcId;
      const n = ctx.npcName(id) ?? s.soldBy.npcName;
      const z = zone(ctx.zoneOf(id) || s.soldBy.zoneId);
      if (id) vendors.push(id);
      if (id && n) sm.push({ t: 1, id, n, ...(z ? { z } : {}) });
    } else if (s.rep) {
      const rank = (s.rep.repLevel ?? 0) - 1;
      if (s.rep.repFactionId && rank >= 0 && rank < REP.length) rep = [s.rep.repFactionId, rank];
    } else if (s.pvp) src.add(3);
  }
  // one line for each thing: a creature once, a quest once
  const seen = new Set();
  const lines = sm.filter((x) => {
    const key = `${x.t ?? 'z'}:${x.id ?? x.s ?? x.z}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // a drop's line stands before a vendor's creature line only when the item drops
  return { src: [...src].sort((a, b) => a - b), sm: lines, vendors: [...new Set(vendors)], droppers: [...new Set(droppers)], rep };
}

/** A whole item of Forever's own, as data/items.json keeps items. */
export function newItem(w, ctx) {
  const kind = kindOf(w);
  if (!kind) return null;
  const n = numbers(w);
  const values = statValues(w, kind);
  const fx = [...statLines(values), ...mobLines(n), ...effectLines(w, kind)];
  const wl = whiteLines(n, kind);
  const { src, sm, vendors, droppers, rep } = sourcesOf(w, ctx);
  const cls = (w.classAllowlist ?? []).reduce((m, c) => m | (CLASS_BIT[c] ?? 0), 0);
  const rq = rep ? [`Requires ${ctx.factionName(rep[0]) ?? 'a faction'} - ${REP[rep[1]]}`] : [];
  const it = {
    i: w.id,
    n: w.name,
    q: w.quality,
    l: n.level,
    r: w.reqLvl ?? 0,
    ...kind,
    ic: w.icon || 'inv_misc_questionmark',
    ...(Object.keys(n.st).length ? { st: n.st } : {}),
    ...(n.armor ? { ar: n.armor } : {}),
    ...(n.weapon ? { w: [...n.weapon, 0] } : {}),
    ...(src.length ? { src } : {}),
    ...(sm.length ? { sm } : {}),
    ...(w.setId ? { set: w.setId, setn: w.setName } : {}),
    ...(cls ? { cls } : {}),
    ...(w.factionRestriction === 1 || w.factionRestriction === 2 ? { side: w.factionRestriction } : {}),
    ...(w.unique ? { u: 'Unique', uq: 1 } : {}),
    ...(rep ? { rep } : {}),
    ...(fx.length ? { fx } : {}),
    ...(wl.length ? { wl } : {}),
    ...(rq.length ? { rq } : {}),
    ...(w.reqLvl ? {} : { nr: 1 }),
    ch: 'n',
    av: 'n',
    ws: 1,
  };
  return { item: it, vendors, droppers };
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
const NAMES = { str: 'Strength', agi: 'Agility', sta: 'Stamina', int: 'Intellect', spi: 'Spirit', arcres: 'Arcane Resistance', firres: 'Fire Resistance', frores: 'Frost Resistance', natres: 'Nature Resistance', shares: 'Shadow Resistance', holres: 'Holy Resistance' };
const QUALITY = ['Poor', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];

/**
 * Brings an item Forever keeps from Classic to the live game's numbers. put(it, field, value) sets a field and keeps
 * the old value (items-forever.mjs). Returns what changed, in words, or [] when the game's numbers are the data's.
 */
export function liveNumbers(it, w, put) {
  const kind = kindOf(w);
  if (!kind) return [];
  const n = numbers(w);
  const notes = [];
  // stats: Classic's Holy resistance has no place in the simulator's list and stays
  const st = { ...n.st, ...(it.st?.holres ? { holres: it.st.holres } : {}) };
  const before = it.st ?? {};
  if (!same(sorted(st), sorted(before))) {
    const parts = [];
    for (const k of new Set([...Object.keys(st), ...Object.keys(before)])) {
      if ((st[k] ?? 0) === (before[k] ?? 0)) continue;
      parts.push(`${st[k] ?? 0} ${NAMES[k] ?? k} (Classic: ${before[k] ?? 0})`);
    }
    notes.push(parts.join(', '));
    put(it, 'st', Object.keys(st).length ? st : undefined);
    // the white lines follow: the stats in the order they were printed, new ones after
    const keep = (it.wl ?? []).filter((l) => !/^[+-]?\d+ (Strength|Agility|Stamina|Intellect|Spirit)$/.test(l) && !/^\+\d+ (Arcane|Fire|Frost|Nature|Shadow) Resistance$/.test(l));
    const order = (it.wl ?? []).map((l) => PRIMARY.find(([, name]) => l.endsWith(` ${name}`))?.[0]).filter(Boolean);
    const keys = [...order.filter((k) => st[k]), ...PRIMARY.map(([k]) => k).filter((k) => st[k] && !order.includes(k))];
    const lines = [
      ...keep.filter((l) => / Block$/.test(l)),
      ...keys.map((k) => `${st[k] > 0 ? '+' : ''}${st[k]} ${NAMES[k]}`),
      ...RESIST.filter(([k]) => st[k]).map(([k, name]) => `+${st[k]} ${name} Resistance`),
      ...keep.filter((l) => !/ Block$/.test(l)),
    ];
    put(it, 'wl', lines.length ? lines : undefined);
  }
  if (n.armor !== (it.ar ?? 0)) {
    notes.push(`${n.armor} Armor (Classic: ${it.ar ?? 0})`);
    put(it, 'ar', n.armor || undefined);
  }
  if (n.weapon && it.w && (n.weapon[0] !== it.w[0] || n.weapon[1] !== it.w[1] || n.weapon[2] !== it.w[2])) {
    notes.push(`${n.weapon[0]} - ${n.weapon[1]} damage, speed ${n.weapon[2].toFixed(2)} (Classic: ${it.w[0]} - ${it.w[1]}, ${Number(it.w[2]).toFixed(2)})`);
    put(it, 'w', [...n.weapon, it.w[4] ?? 0]);
  }
  if (n.level && n.level !== it.l) {
    notes.push(`item level ${n.level} (Classic: ${it.l})`);
    put(it, 'l', n.level);
  }
  if (w.quality !== it.q && QUALITY[w.quality]) {
    notes.push(`${QUALITY[w.quality]} now (Classic: ${QUALITY[it.q] ?? it.q})`);
    put(it, 'q', w.quality);
  }
  const req = w.reqLvl ?? 0;
  if (req && (it.nr || req !== it.r)) {
    notes.push(`requires level ${req} (Classic: ${it.nr ? 'none' : it.r})`);
    put(it, 'r', req);
    put(it, 'nr', undefined);
  }
  if (kind.s !== it.s && !(kind.s === 5 && it.s === 20)) {
    const hand = { 13: 'One-Hand', 21: 'Main Hand', 22: 'Off Hand', 17: 'Two-Hand' };
    if (hand[kind.s] && hand[it.s]) {
      notes.push(`${hand[kind.s]} (Classic: ${hand[it.s]})`);
      put(it, 's', kind.s);
    }
  }
  // the lines that state a number: the game's, where what they give differs
  const { values, rest } = readLines(it.fx);
  const live = statValues(w, kind);
  // not the simulator's to say: a shield's own block value (its white line), and a weapon skill it does not carry
  const keep = [];
  for (const k of Object.keys(values)) {
    const mine = (k === 'b' && kind.s === 14) || (k.startsWith('wk_') && !Object.keys(live).some((x) => x.startsWith('wk_')));
    if (!mine) continue;
    live[k] = values[k];
    keep.push(k);
  }
  if (!same(sorted(values), sorted(live))) {
    const label = { de: 'Defense', dg: 'dodge %', pa: 'parry %', bk: 'block %', b: 'block value', ht: 'hit %', cr: 'critical strike %', hs: 'haste %', ex: 'expertise %', ap: 'Attack Power', ra: 'ranged Attack Power', fa: 'Attack Power in forms', sp: 'spell damage and healing', hl: 'healing', sd: 'spell damage', pe: 'spell penetration', m5: 'mana per 5 sec', h5: 'health per 5 sec' };
    const parts = [];
    for (const k of new Set([...Object.keys(live), ...Object.keys(values)])) {
      if ((live[k] ?? 0) === (values[k] ?? 0)) continue;
      const what = label[k] ?? (k.startsWith('d_') ? `${k.slice(2)} damage` : k.startsWith('wk_') ? `${WEAPON_SKILL[k.slice(3)]} skill` : k);
      parts.push(`${num(live[k] ?? 0)} ${what} (was ${num(values[k] ?? 0)})`);
    }
    notes.push(parts.join(', '));
    const kept = (it.fx ?? []).filter((l) => {
      const one = readLines([l]).values;
      return Object.keys(one).length > 0 && Object.keys(one).every((k) => keep.includes(k));
    });
    const mine = Object.fromEntries(Object.entries(live).filter(([k]) => !keep.includes(k)));
    const fx = [...statLines(mine), ...kept, ...rest];
    put(it, 'fx', fx.length ? fx : undefined);
  }
  return notes.filter(Boolean);
}
